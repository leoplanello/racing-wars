// Pequenos acontecimentos do Rio: ciclista que se desequilibra e cai, carrinho de picolé solto, músico que tropeça com o
// violão, bola descendo com o menino atrás, revoada e rajada de folhas. Só visual (a simulação não conhece); carro que
// encosta joga tudo para o alto. Sorteio em incidents.js.
// shortcut: TV e celular sorteiam cada um o seu; se um dia precisarem ser iguais, mandar o sorteio no estado da câmera.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { colored } from './colored.js';
import { FX } from './fx.js';
import { ACT, OUTFITS, SKINS, material as peopleMat, personGeo } from './people.js';
import { IncidentClock, SLOTS } from './incidents.js';

const P = (g, hex, x = 0, y = 0, z = 0) => colored(g, hex).translate(x, y, z);
const join = (l) => mergeGeometries(l);
const bar = (x0, y0, x1, y1, r, hex, z = 0) => { const l = Math.hypot(x1 - x0, y1 - y0); return P(new THREE.CylinderGeometry(r, r, l, 6).rotateZ(Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2), hex, (x0 + x1) / 2, (y0 + y1) / 2, z); };
const wheel = (x, y, r) => [P(new THREE.TorusGeometry(r, 0.055, 6, 18), 0x16161a, x, y, 0), ...[0, 1, 2].map((k) => P(new THREE.BoxGeometry(r * 1.9, 0.03, 0.03).rotateZ((k * Math.PI) / 3), 0xc8ccd0, x, y, 0))];
const bikeGeo = () => join([...wheel(-0.78, 0.5, 0.5), ...wheel(0.78, 0.5, 0.5),
  bar(-0.78, 0.5, -0.3, 1.12, 0.05, 0xe23b2c), bar(-0.78, 0.5, -0.1, 0.45, 0.05, 0xe23b2c), bar(-0.1, 0.45, -0.32, 1.2, 0.05, 0xe23b2c), bar(-0.28, 1.08, 0.55, 1.14, 0.05, 0xe23b2c), bar(-0.1, 0.45, 0.55, 1.1, 0.05, 0xe23b2c), bar(0.78, 0.5, 0.52, 1.35, 0.05, 0xd8dcde),
  P(new THREE.BoxGeometry(0.42, 0.1, 0.22), 0x1a1a1e, -0.34, 1.24, 0), P(new THREE.BoxGeometry(0.08, 0.08, 0.8), 0x1a1a1e, 0.5, 1.38, 0), P(new THREE.BoxGeometry(0.44, 0.3, 0.4), 0xb98a4c, 0.86, 1.25, 0)]); // cestinha
const cartGeo = () => join([P(new THREE.BoxGeometry(1.7, 0.95, 1), 0xf6f2e6, 0, 1.05, 0), P(new THREE.BoxGeometry(1.74, 0.3, 1.04), 0x2a86c8, 0, 0.85, 0), P(new THREE.BoxGeometry(0.7, 0.1, 0.6), 0xd8402c, 0.2, 1.58, 0), ...[-0.55, 0.55].flatMap((z) => wheel(0.3, 0.42, 0.42).map((g) => g.translate(0, 0, z))),
  bar(-0.85, 1.2, -1.45, 1.45, 0.05, 0x9aa0a4, 0.4), bar(-0.85, 1.2, -1.45, 1.45, 0.05, 0x9aa0a4, -0.4), bar(0.5, 1.5, 0.5, 3.1, 0.04, 0xd8dcde), P(new THREE.ConeGeometry(1.35, 0.55, 8), 0xf2c12e, 0.5, 3.2, 0)]);
const caseGeo = () => join([P(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 12).rotateX(Math.PI / 2), 0x1c1a1c, -0.45, 0, 0), P(new THREE.CylinderGeometry(0.32, 0.32, 0.26, 12).rotateX(Math.PI / 2), 0x1c1a1c, 0.05, 0, 0), P(new THREE.BoxGeometry(1, 0.2, 0.22), 0x1c1a1c, 0.7, 0, 0), P(new THREE.BoxGeometry(0.3, 0.06, 0.1), 0xc9a24a, -0.1, 0.4, 0)]);
const ballGeo = () => { const g = colored(new THREE.IcosahedronGeometry(0.36, 1), 0xf6f4ee), c = g.getAttribute('color'); for (let i = 0; i < c.count; i++) if (Math.floor(i / 3) % 5 === 0) c.setXYZ(i, 0.03, 0.03, 0.04); return g; };
const wingGeo = (hex) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0.28, 0, 0, -0.24, 0, 0, -0.1, 0, 1], 3)); g.computeVertexNormals(); return P(g, hex); };

export function buildRioLife(track, root, { blocked, low = false }) {
  const def = track.def, L = track.length, group = new THREE.Group(), clock = new IncidentClock(), gt = { y: 0, nx: 0, ny: 1, nz: 0 };
  root.add(group);
  const V = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  const mesh = (geo) => { const m = new THREE.Mesh(geo, V); m.castShadow = !low; m.visible = false; m.userData.noCull = true; m.rotation.order = 'YZX'; group.add(m); return m; };
  /** Pessoa com o esqueleto de people.js: `set(estado, fase)`. */
  const person = (outfit, v) => {
    const [shirt, pants, hatC, hat] = OUTFITS[outfit][v], m = new THREE.InstancedMesh(personGeo(shirt, pants, hatC, hat, SKINS[0], { rig: true, woman: v % 2 === 1, style: outfit }), peopleMat, 1);
    m.setMatrixAt(0, new THREE.Matrix4()); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array([shirt, 0, 0]), 3);
    m.frustumCulled = false; m.castShadow = !low; m.visible = false; m.userData.noCull = true; m.rotation.order = 'YZX'; group.add(m);
    m.set = (st, ph) => { const a = m.instanceColor.array; a[1] = st * 17 + 256 * 255; a[2] = ph; m.instanceColor.needsUpdate = true; };
    return m;
  };
  const ride = OUTFITS.cyclist[0], rider = mesh(personGeo(ride[0], ride[1], ride[2], ride[3], SKINS[1], { style: 'cyclist', pose: { arm: [0.95, 0.05, 0.25], leg: [1.05, 0.06, 1.2] } }));
  const cast = { bike: mesh(bikeGeo()), rider, faller: person('cyclist', 0), cart: mesh(cartGeo()), vendor: person('vendor', 0), music: person('townsfolk', 0), box: mesh(caseGeo()), ball: mesh(ballGeo()), kid: person('resident', 2) };
  cast.kid.scale.setScalar(0.72);
  const flock = Array.from({ length: 16 }, (_, k) => {
    const g = new THREE.Group(), body = new THREE.Mesh(P(new THREE.OctahedronGeometry(0.3).scale(1.5, 0.7, 0.7), 0x8a90a0), V), w = [1, -1].map((s) => { const q = new THREE.Mesh(wingGeo(0xb4bac6), V); q.scale.z = s; q.position.y = 0.08; g.add(q); return q; });
    g.add(body); g.visible = false; for (const o of [body, ...w]) o.userData.noCull = true; group.add(g); return { g, body, w, k };
  });
  const tone = (hexes) => flock.forEach((b, k) => { const c = new THREE.Color(hexes[k % hexes.length]); for (const o of [b.body, ...b.w]) { const a = o.geometry.getAttribute('color'); for (let i = 0; i < a.count; i++) a.setXYZ(i, c.r, c.g, c.b); a.needsUpdate = true; } });

  /** Ponto da calçada: s ao longo da volta, d a partir da borda da pista, do lado sg. */
  const spot = (s, d, sg) => { const p = track.pointAt(((s % L) + L) % L), o = sg * (track.edgeAt(p.idx) + d), x = p.x + p.nx * o, z = p.z + p.nz * o; return { x, z, y: track.groundAt(x, z, p.idx, gt).y, yaw: Math.atan2(p.tz, p.tx), elev: track.elevAt(((s % L) + L) % L) }; };
  /** Faixa livre de `len` u a partir de s: fora de casa, desvio, armadilha e ação grande. */
  function lane(s, len, offs) {
    for (const d of offs) for (const sg of clock.rnd() < 0.5 ? [1, -1] : [-1, 1]) {
      let ok = true;
      for (let q = -4; q <= len + 4 && ok; q += 4) { const p = spot(s + q, d, sg); ok = !track.BRIDGE?.[track.pointAt((((s + q) % L) + L) % L).idx] && Math.abs(p.y - p.elev) < 1.6 && !blocked(p.x, p.z); }
      if (ok) return (a) => spot(s + a, d, sg);
    }
    return null;
  }
  const place = (m, p, lift = 0, roll = 0, pitch = 0, yaw = 0) => { m.visible = true; m.position.set(p.x, p.y + lift, p.z); m.rotation.set(roll, -(p.yaw + yaw), pitch); };
  const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /** Tombo de quem ia a pé ou pedalando: voa para a frente, fica no chão, levanta e olha em volta. Devolve true de pé. */
  function tumble(m, at, a, dist) {
    const p = at(dist + 3.4 * ease(0, 0.6, a)), up = ease(3, 3.8, a), lie = ease(0.05, 0.5, a) * (1 - up);
    m.set(up > 0.5 ? ACT.idle : a < 0.5 ? ACT.fly : ACT.down, up > 0.5 ? 0 : m.t0);
    place(m, p, Math.sin(Math.PI * Math.min(1, a / 0.55)) * 0.7 + 0.3 * lie, 0, -1.5 * lie);
    return up >= 1;
  }

  const ACTS = {
    bike(s) { // pedala, a roda bambeia cada vez mais, tomba; a pessoa voa, levanta e empurra a bicicleta
      const at = lane(s, 34, [3.5, 6, 1.5]); if (!at) return null;
      const fall = 2.6, sp = 7, stop = fall * sp;
      return { at: at(stop), end: 13, parts: [cast.bike, rider, cast.faller], step(a, t) {
        if (a < fall) {
          const w = ease(0.7, fall, a), roll = Math.sin(a * 9) * 0.3 * w + ease(fall - 0.3, fall, a) * 0.5, p = at(a * sp);
          place(cast.bike, p, 0, roll, 0, Math.sin(a * 9 + 1) * 0.28 * w); place(rider, p, 0.32, roll, 0, Math.sin(a * 9 + 1) * 0.28 * w); cast.faller.t0 = t;
          return;
        }
        const b = a - fall, up = ease(6, 6.8, b), go = Math.max(0, b - 7) * 1.6;
        rider.visible = false;
        if (b < 0.12 && FX.current) { const p = at(stop); FX.current.dust(p.x, p.z, [0.8, 0.74, 0.62], p.y); }
        place(cast.bike, at(stop + 1.6 * ease(0, 0.5, b) + go), 0.1 * (1 - up), 0.5 + 1.02 * ease(0, 0.28, b) - 1.52 * up);
        if (tumble(cast.faller, at, b, stop) && b > 4.4) { // volta até a bicicleta e sai empurrando
          const k = ease(4.4, 6, b), p = at(stop + 3.4 - 2.2 * k + go);
          cast.faller.set(k < 1 || go ? ACT.walk : ACT.idle, b * 6); place(cast.faller, p, 0, 0, 0, k > 0 && k < 1 ? Math.PI : 0); cast.faller.position.x -= Math.sin(p.yaw) * 0.7 * k; cast.faller.position.z += Math.cos(p.yaw) * 0.7 * k;
        }
      } };
    },
    cart(s) { // o carrinho escapa, o vendedor corre atrás e ele vira
      const at = lane(s, 40, [3.5, 6, 2]); if (!at) return null;
      return { at: at(24), end: 11, parts: [cast.cart, cast.vendor], step(a) {
        const run = Math.min(a, 4.2), x = run * run * 1.55, tip = ease(4.2, 4.7, a), wob = Math.sin(a * 11) * 0.05 * Math.min(1, a);
        place(cast.cart, at(x), 0.5 * tip, wob + 1.5 * tip, 0, Math.sin(a * 4) * 0.08);
        if (a > 4.3 && a < 4.45 && FX.current) for (let k = 0; k < 6; k++) FX.current.emit({ x: cast.cart.position.x, z: cast.cart.position.z, y: cast.cart.position.y + 1, vx: (Math.random() - 0.5) * 9, vz: (Math.random() - 0.5) * 9, vy: 4 + Math.random() * 4, g: 18, life: 1.2, s0: 0.7, s1: 0.5, c0: [[1, 0.4, 0.5], [0.5, 0.9, 0.5], [1, 0.8, 0.3]][k % 3], a0: 1, a1: 0.6 });
        const v = Math.min(Math.max(0, a - 0.8) * 6.6, 25), moving = v > 0 && v < 25;
        cast.vendor.set(moving ? ACT.panic : a < 0.8 ? ACT.idle : ACT.cheer, a * 13); place(cast.vendor, at(v - 2));
      } };
    },
    music(s) { // vai andando com o estojo do violão, tropeça e o estojo sai deslizando
      const at = lane(s, 26, [2.5, 4, 1]); if (!at) return null;
      const trip = 3.4, sp = 2.4;
      return { at: at(trip * sp), end: 11, parts: [cast.music, cast.box], step(a, t) {
        const b = a - trip, d0 = trip * sp;
        if (b < 0) { const p = at(a * sp); cast.music.set(ACT.walk, a * sp * 3.9); cast.music.t0 = t; place(cast.music, p); place(cast.box, p, 1.25, 0.15, 1.2); cast.box.position.x += Math.sin(p.yaw) * 0.45; cast.box.position.z -= Math.cos(p.yaw) * 0.45; return; }
        place(cast.box, at(d0 + 7 * ease(0, 1.1, b)), 0.16 + 1.1 * (1 - ease(0, 0.4, b)) + Math.sin(Math.PI * Math.min(1, b / 0.5)) * 0.8, 1.5 * ease(0, 0.4, b), 1.2 * (1 - ease(0, 0.4, b)), b < 1.1 ? b * 3 : 3.3);
        if (tumble(cast.music, at, b, d0) && b > 4.2) { const k = Math.min(3, (b - 4.2) * 2.4); cast.music.set(k < 3 ? ACT.walk : ACT.idle, k * 3.9); place(cast.music, at(d0 + 3.4 + k)); }
      } };
    },
    ball(s) { // a bola escapa quicando e o menino corre atrás
      const at = lane(s, 40, [2.5, 5, -1.5]); if (!at) return null;
      return { at: at(16), end: 7, parts: [cast.ball, cast.kid], step(a) {
        const x = 34 * (1 - Math.exp(-a * 0.55)), v = Math.max(0, Math.min(x - 1.2, (a - 0.5) * 6));
        place(cast.ball, at(x), 0.36 + Math.abs(Math.sin(a * 4.2)) * 2.2 * Math.exp(-a * 0.55), 0, -x / 0.36);
        cast.kid.set(a > 0.5 && x - v > 1.3 ? ACT.run : ACT.idle, v * 2.4); place(cast.kid, at(v));
      } };
    },
    birds(s, kind) { // bando no chão que se assusta com os carros
      const at = lane(s, 6, [3, 6, 0]); if (!at) return null;
      const c = at(3), dir = clock.rnd() * 6.28; let up = -1;
      tone(kind === 'mata' ? [0x1f9a3a, 0xd8321e, 0x1f6fd0, 0xf2c12e] : [0x8a90a0, 0x6d7484, 0xd8dade]);
      return { at: c, end: 12, parts: flock.map((b) => b.g), step(a, t, cars) {
        if (up < 0 && (a > 5 || cars.some((q) => q.alive && Math.hypot(q.x - c.x, q.z - c.z) < 30))) up = a;
        for (const b of flock) {
          const an = b.k * 2.4, r = 0.5 + Math.sqrt(b.k) * 0.7, f = up < 0 ? 0 : Math.max(0, a - up - b.k * 0.035), h = dir + Math.sin(b.k * 5) * 0.5;
          b.g.visible = f < 6;
          b.g.position.set(c.x + Math.cos(an) * r + Math.cos(h) * f * 9, c.y + 0.25 + f * 5.2 + Math.sin(f * 2 + b.k) * 0.4, c.z + Math.sin(an) * r + Math.sin(h) * f * 9);
          b.g.rotation.set(0, f ? -h : an, f ? 0.25 : Math.max(0, Math.sin(a * 5 + b.k * 2)) * -0.5);
          const fl = f ? Math.sin(t * 26 + b.k) * 0.9 : -0.6; b.w[0].rotation.x = -fl; b.w[1].rotation.x = fl; b.w[0].scale.z = f ? 1 : 0.32; b.w[1].scale.z = f ? -1 : -0.32; // no chão, asa fechada
        }
      } };
    },
    leaves(s) { // rajada de vento atravessando a estrada
      const c = spot(s + 6, -6, 1); let n = 0;
      return { at: c, end: 2.4, parts: [], step(a) { while (n < a * 14 && n < 26) { n++; const p = spot(s + (n % 9) * 2.5, -n * 0.7, n % 2 ? 1 : -1); FX.current?.leaves(p.x, p.z, 0.5, false, p.y + 2 + (n % 3)); } } };
    },
  };

  let cur = null, prev = 0;
  const stop = () => { if (cur) for (const m of cur.parts) m.visible = false; cur = null; };
  const kindAt = (f) => def.districts.find((q) => (q.from < q.to ? f >= q.from && f < q.to : f >= q.from || f < q.to))?.kind;
  function start(name, s) { const e = ACTS[name](s, kindAt((((s % L) + L) % L) / L)); if (!e) return false; stop(); cur = { ...e, name, t0: null, fly: null }; return true; }
  const api = {
    get current() { return cur && { name: cur.name, x: cur.at.x, y: cur.at.y, z: cur.at.z }; }, start,
    update(t, cars, big) {
      const dt = Math.min(0.05, Math.max(0, t - prev)); prev = t;
      if (cur) {
        cur.t0 ??= t; const a = t - cur.t0;
        if (cur.fly) { // atropelado: tudo para o alto
          cur.fly.t += dt; for (const o of cur.fly.list) { o.v.y -= 24 * dt; o.m.position.addScaledVector(o.v, dt); o.m.rotation.x += o.w * dt; o.m.rotation.z += o.w * 0.7 * dt; }
          if (cur.fly.t > 2.2) stop();
        } else {
          cur.step(a, t, cars);
          if (cur.name !== 'birds') for (const c of cars) {
            if (!c.alive || c.speed < 8) continue;
            const hit = cur.parts.filter((m) => m.visible && Math.hypot(m.position.x - c.x, m.position.z - c.z) < 2.9 && Math.abs(m.position.y - c.y) < 3);
            if (!hit.length) continue;
            for (const m of hit) m.set?.(ACT.fly, t);
            cur.fly = { t: 0, list: hit.map((m) => ({ m, w: 5 + Math.random() * 8, v: new THREE.Vector3(c.vx * 1.1 + (Math.random() - 0.5) * 8, 12 + Math.random() * 7, c.vz * 1.1 + (Math.random() - 0.5) * 8) })) }; break;
          }
          if (a > cur.end) stop();
        }
      }
      if (!clock.tick(dt, big) || cur) return;
      let lead = null; for (const c of cars) if (c.alive && (!lead || c.progress > lead.progress)) lead = c;
      if (!lead || !Number.isFinite(lead.progress)) return;
      const s = lead.progress + 55 + Math.min(60, (lead.speed || 0) * 1.3), f = (((s % L) + L) % L) / L, slot = Math.floor(f * SLOTS);
      for (const name of clock.choices(kindAt(f), slot)) if (start(name, s)) { clock.used(name, slot); return; }
      clock.wait = 1; // sem lugar livre aqui: tenta de novo adiante
    },
  };
  globalThis.__life = api; // tools: dispara um acontecimento
  return api;
}
