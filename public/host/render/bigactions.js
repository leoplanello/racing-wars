// Acoes grandes (1.1.0), desenho: a estrutura (ponte, predio, torre, silo, conteineres) feita de pecas soltas que,
// na demolicao, voam e caem com fisica simples. As cargas explodem uma a uma no tempo da simulacao (sim/bigactions.js:
// BIG.lead + k * BIG.gap) e a ultima derruba tudo. A mesma linha do tempo roda na TV e no celular (render/phone.js),
// que so recebe o inicio (indice e tempo decorrido): nao precisa de evento por carga.
import * as THREE from 'three';
import { BIG, bigSites } from '/sim/bigactions.js';

const G = 26; // gravidade das pecas (u/s^2)
const RUBBLE_GEO = []; // formas do entulho (dodecaedros irregulares), compartilhadas
const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();

function mat(color, rough = 0.85, metal = 0.05, map = null) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map });
}

const MATS = {};
function mats() {
  if (MATS.ok) return MATS;
  Object.assign(MATS, {
    ok: true,
    deck: mat(0x8a6a48, 0.9), beam: mat(0x5b4632, 0.9), steel: mat(0x55606b, 0.45, 0.6), concrete: mat(0xa8a39a, 0.95),
    brick: mat(0xa55a3c, 0.9), brickDark: mat(0x7e432d, 0.9), glass: mat(0x2c3e50, 0.2, 0.3), roof: mat(0x3b3f46, 0.8),
    tank: mat(0x7d8a93, 0.5, 0.5), silo: mat(0xc9cdd1, 0.5, 0.55), charge: new THREE.MeshStandardMaterial({ color: 0xd22c1f, emissive: 0xff2a10, emissiveIntensity: 0.6, roughness: 0.6 }),
    cont: [0xc0392b, 0x1f6fb2, 0x2e8b57, 0xe67e22, 0xd4ac0d, 0x8e44ad].map((c) => mat(c, 0.7, 0.35)),
  });
  return MATS;
}

/**
 * Uma estrutura: grupo com pecas { mesh, rest: {p, q}, v, w, delay, settled }.
 * `ground(x, z)` = altura do chao (terreno; no vao da ponte, o fundo da ravina).
 */
class Structure {
  constructor(site, track, ground) {
    this.site = site; this.track = track; this.ground = ground;
    this.group = new THREE.Group();
    this.pieces = [];
    this.charges = [];
    this.t = -1; // tempo desde o inicio da demolicao (-1 = de pe)
    this.k = 0;
    this.down = false;
    const pt = track.pointAt(site.s);
    this.dir = { x: pt.tx, z: pt.tz }; // rumo da pista
    this.n = { x: pt.nx, z: pt.nz };
    (BUILD[site.kind] || BUILD.building)(this, site, track, pt);
    // 1.1.3: um pedaco de entulho por circulo da simulacao (site.rubble), no tamanho do circulo. Fica escondido ate a queda,
    // voa da estrutura e pousa exatamente onde a simulacao o colocou: o que se ve e o que bate (sem parede invisivel).
    this.chunks = [];
    if (!site.bridge) {
      const M = mats(), kindMat = { building: [M.brick, M.concrete, M.brickDark], tower: [M.tank, M.concrete, M.steel], silo: [M.silo, M.steel, M.concrete], containers: M.cont };
      const pool = kindMat[site.kind] || kindMat.building;
      if (!RUBBLE_GEO.length) for (let k = 0; k < 4; k++) RUBBLE_GEO.push(new THREE.DodecahedronGeometry(1, k % 2));
      site.rubble.forEach((r, i) => {
        const sd = r.seed ?? 0.5, m = new THREE.Mesh(RUBBLE_GEO[i % RUBBLE_GEO.length], pool[Math.floor(sd * 997) % pool.length]);
        const flat = site.kind === 'containers' ? 0.75 : 0.55 + sd * 0.25;
        m.scale.set(r.r * 1.02, r.r * flat * 1.1, r.r * 0.96);
        m.rotation.set(sd * 2.1, sd * 6.28, (sd - 0.5) * 0.6);
        m.castShadow = true; m.receiveShadow = true; m.visible = false;
        this.group.add(m);
        const gy = Math.max(ground(r.x, r.z), r.y ?? -1e9);
        this.chunks.push({ mesh: m, to: new THREE.Vector3(r.x, gy + r.r * flat * 0.45, r.z), v: new THREE.Vector3(), t: 0, T: 0, live: false, w: (sd - 0.5) * 5 });
      });
    }
    for (const c of site.charges) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.6), mats().charge);
      m.position.set(c.x, c.y + 0.3, c.z);
      this.group.add(m);
      this.charges.push(m);
    }
  }

  add(geo, material, x, y, z, yaw = 0, o = {}) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.rotation.set(o.rx || 0, yaw, o.rz || 0);
    m.castShadow = true; m.receiveShadow = true;
    this.group.add(m);
    const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
    this.pieces.push({ mesh: m, rest: { p: m.position.clone(), q: m.quaternion.clone() }, v: new THREE.Vector3(), w: new THREE.Vector3(), delay: 0, live: false, settled: false, half: size.y / 2, sink: o.sink || false, color: o.color ?? material.color?.getHex?.() ?? 0x888888 });
    return m;
  }

  reset() {
    this.t = -1; this.k = 0; this.down = false;
    for (const p of this.pieces) { p.mesh.position.copy(p.rest.p); p.mesh.quaternion.copy(p.rest.q); p.mesh.visible = true; p.live = false; p.settled = false; }
    for (const c of this.charges) c.visible = true;
    for (const c of this.chunks) { c.mesh.visible = false; c.live = false; }
  }

  start(elapsed = 0) { if (this.t < 0) { this.t = 0; this.k = 0; this.advance(elapsed, null, true); } }

  /** Derrubada sem animacao (quem entra no meio da partida ou abre o celular depois). */
  snapDown() {
    this.t = 99; this.down = true; this.k = this.charges.length;
    for (const c of this.charges) c.visible = false;
    for (const c of this.chunks) { c.live = false; c.mesh.visible = true; c.mesh.position.copy(c.to); }
    for (const p of this.pieces) {
      p.live = false; p.settled = true;
      if (p.sink || this.site.bridge) { p.mesh.visible = false; continue; }
      const g = this.ground(p.mesh.position.x + this.n.x * -this.site.side * 8, p.mesh.position.z + this.n.z * -this.site.side * 8);
      p.mesh.position.x -= this.n.x * this.site.side * (6 + Math.random() * 10);
      p.mesh.position.z -= this.n.z * this.site.side * (6 + Math.random() * 10);
      p.mesh.position.y = g + p.half * 0.6;
      p.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      if (this.onRoad(p.mesh.position.x, p.mesh.position.z)) p.mesh.visible = false; // 1.1.3: na pista so o entulho de verdade
    }
  }

  /** Solta as pecas: cada uma ganha velocidade conforme o tipo de queda. */
  collapse(fx, debris) {
    this.down = true;
    const s = this.site, side = s.side || 1;
    // entulho: tiro balistico do alto da estrutura ate o lugar exato de cada pedaco (chega em ~0,5 a 0,9 s)
    this.chunks.forEach((c, i) => {
      const T = 0.5 + ((i * 37) % 10) * 0.04;
      c.mesh.visible = true; c.live = true; c.t = 0; c.T = T;
      c.mesh.position.set(s.x + (Math.random() - 0.5) * 6, s.y + 6 + Math.random() * 8, s.z + (Math.random() - 0.5) * 6);
      c.v.set((c.to.x - c.mesh.position.x) / T, (c.to.y - c.mesh.position.y + 0.5 * G * T * T) / T, (c.to.z - c.mesh.position.z) / T);
    });
    for (const p of this.pieces) {
      const pos = p.mesh.position;
      const h = Math.max(0, pos.y - s.y);
      p.live = true; p.settled = false;
      if (s.bridge) {
        // o tabuleiro cede pelo meio: as pecas do centro caem primeiro, girando para os lados
        const u = (pos.x - s.x) * this.dir.x + (pos.z - s.z) * this.dir.z;
        p.delay = Math.min(0.5, Math.abs(u) * 0.012) + Math.random() * 0.08;
        p.v.set((Math.random() - 0.5) * 4, -1 - Math.random() * 2, (Math.random() - 0.5) * 4);
        p.w.set((Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 2.4);
      } else {
        // tomba para o lado da pista: quanto mais alto, mais rapido (como um corpo rigido girando na base)
        const out = s.kind === 'containers' ? 9 : 1.35;
        const k = s.kind === 'containers' ? 1 : h * out * 0.55;
        p.delay = (s.kind === 'building' ? Math.max(0, 0.35 - h * 0.02) : 0) + Math.random() * 0.12;
        p.v.set(-this.n.x * side * (k + Math.random() * 3), 1 + Math.random() * 3, -this.n.z * side * (k + Math.random() * 3));
        p.v.x += this.dir.x * (Math.random() - 0.5) * 5; p.v.z += this.dir.z * (Math.random() - 0.5) * 5;
        p.w.set((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 3);
      }
    }
    // poeira e fumaca grandes onde a estrutura estava
    if (fx) for (let i = 0; i < 8; i++) {
      const a = Math.random() * 6.28, r = Math.random() * 10;
      fx.dust(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, [0.62, 0.58, 0.52], s.y);
      fx.smoke(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, 1.5, s.y + 2);
    }
    if (debris) for (let i = 0; i < 40; i++) this.chunk(debris, s.x + (Math.random() - 0.5) * 12, s.y + 2 + Math.random() * 8, s.z + (Math.random() - 0.5) * 12, 14);
  }

  chunk(debris, x, y, z, sp = 12) {
    const a = Math.random() * 6.28, sz = 0.3 + Math.random() * 0.9;
    const c = this.site.bridge ? (Math.random() < 0.5 ? 0x8a6a48 : 0x5b4632) : this.site.kind === 'containers' ? [0xc0392b, 0x1f6fb2, 0xe67e22][(Math.random() * 3) | 0] : this.site.kind === 'building' ? (Math.random() < 0.6 ? 0xa55a3c : 0xa8a39a) : 0x8b959c;
    debris.piece({ x, y, z, vx: Math.cos(a) * sp * Math.random(), vy: 6 + Math.random() * sp, vz: Math.sin(a) * sp * Math.random(), sx: sz, sy: sz * 0.7, sz: sz * 1.2, color: c, life: 3 + Math.random() * 2 });
  }

  /** (x,z) esta na pista (largura + acostamento)? */
  onRoad(x, z) {
    const tr = this.track;
    if (!tr.nearest) return false;
    const n = this._near || (this._near = tr.newNear ? tr.newNear() : {});
    tr.nearest(x, z, -1, n);
    return Math.abs(n.d) < tr.HW[n.idx] + tr.verge + 0.5;
  }

  /** Avanca a linha do tempo. `quiet`: so posiciona (sem efeitos), para quem entra no meio. Devolve eventos de som. */
  advance(dt, ctx, quiet = false) {
    if (this.t < 0) return null;
    const out = [];
    this.t += dt;
    const n = this.charges.length;
    // cargas piscando ate explodir
    for (let i = this.k; i < n; i++) this.charges[i].material.emissiveIntensity = 0.4 + 0.6 * (Math.sin(this.t * 18) > 0 ? 1 : 0);
    while (this.k < n && this.t >= BIG.lead + this.k * BIG.gap) {
      const c = this.site.charges[this.k], m = this.charges[this.k];
      m.visible = false;
      if (!quiet && ctx) {
        ctx.fx?.explosion(c.x, c.z, 1.15, c.y - 0.5);
        if (ctx.debris) for (let i = 0; i < 14; i++) this.chunk(ctx.debris, c.x, c.y + 0.5, c.z, 16);
        // as pecas mais perto da carga ja se soltam e saltam
        for (const p of this.pieces) {
          if (p.live) continue;
          const d = p.mesh.position.distanceTo(tmpV.set(c.x, c.y, c.z));
          if (d < 4.5) { p.live = true; p.delay = 0; p.v.set((p.mesh.position.x - c.x) * 2, 7 + Math.random() * 5, (p.mesh.position.z - c.z) * 2); p.w.set(Math.random() * 6 - 3, Math.random() * 4 - 2, Math.random() * 6 - 3); }
        }
        out.push({ type: 'charge', k: this.k, x: c.x, y: c.y, z: c.z });
      }
      this.k++;
    }
    if (!this.down && this.t >= BIG.lead + n * BIG.gap + BIG.fall) {
      this.collapse(quiet ? null : ctx?.fx, quiet ? null : ctx?.debris);
      if (!quiet) out.push({ type: 'collapse' });
      if (quiet) this.snapDown();
    }
    // entulho em voo: pousa exatamente no alvo e fica parado
    for (const c of this.chunks) {
      if (!c.live) continue;
      c.t += dt;
      const m = c.mesh;
      if (c.t >= c.T) {
        c.live = false; m.position.copy(c.to);
        if (!quiet && ctx?.fx) ctx.fx.dust(c.to.x, c.to.z, [0.6, 0.55, 0.48], c.to.y);
        continue;
      }
      c.v.y -= G * dt;
      m.position.addScaledVector(c.v, dt);
      m.rotation.y += c.w * dt; m.rotation.x += c.w * 0.6 * dt;
    }
    // fisica das pecas soltas
    for (const p of this.pieces) {
      if (!p.live || p.settled || !p.mesh.visible) continue;
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.v.y -= G * dt;
      const m = p.mesh;
      m.position.addScaledVector(p.v, dt);
      tmpQ.setFromEuler(tmpE.set(p.w.x * dt, p.w.y * dt, p.w.z * dt));
      m.quaternion.premultiply(tmpQ);
      const g = this.ground(m.position.x, m.position.z);
      if (m.position.y - p.half * 0.5 <= g) {
        if (this.site.bridge || p.sink) { // caiu no fundo da ravina: afunda e some
          m.position.y -= dt * 3;
          if (m.position.y < g - 4) m.visible = false;
          if (!quiet && ctx?.fx && Math.random() < 0.08) ctx.fx.splash?.(m.position.x, m.position.z);
          continue;
        }
        // 1.1.3: peca da estrutura que cai na pista some na poeira (na pista so fica o entulho que bate de verdade)
        if (!this.site.bridge && this.onRoad(m.position.x, m.position.z)) {
          m.visible = false;
          if (!quiet && ctx?.fx && Math.random() < 0.5) ctx.fx.dust(m.position.x, m.position.z, [0.6, 0.55, 0.48], g);
          continue;
        }
        m.position.y = g + p.half * 0.5;
        if (Math.abs(p.v.y) > 6 && !quiet && ctx?.fx && Math.random() < 0.3) ctx.fx.dust(m.position.x, m.position.z, [0.6, 0.55, 0.48], g);
        p.v.y = Math.abs(p.v.y) * 0.25;
        p.v.x *= 0.55; p.v.z *= 0.55; p.w.multiplyScalar(0.5);
        if (p.v.lengthSq() < 1.5) p.settled = true;
      }
    }
    return out;
  }
}

// ------------------------------------------------------------------ modelos (todas as pecas sao caixas/cilindros soltos)
const BUILD = {
  bridge(S, s, track) {
    const M = mats();
    const step = 5;
    for (let sk = s.sFrom; sk < s.sTo; sk += step) {
      const q = track.pointAt(sk + step / 2), y = track.elevAt(sk + step / 2), hw = track.HW[q.idx] + 1.2, yaw = -Math.atan2(q.tz, q.tx);
      S.add(new THREE.BoxGeometry(step + 0.05, 0.55, hw * 2), M.deck, q.x, y - 0.28, q.z, yaw);
      for (const sg of [-1, 1]) {
        S.add(new THREE.BoxGeometry(step, 0.9, 0.5), M.beam, q.x + q.nx * sg * hw, y - 0.9, q.z + q.nz * sg * hw, yaw); // longarina
        S.add(new THREE.BoxGeometry(0.35, 1.3, 0.35), M.beam, q.x + q.nx * sg * (hw - 0.2), y + 0.65, q.z + q.nz * sg * (hw - 0.2), yaw); // poste
        S.add(new THREE.BoxGeometry(step, 0.22, 0.25), M.beam, q.x + q.nx * sg * (hw - 0.2), y + 1.2, q.z + q.nz * sg * (hw - 0.2), yaw); // corrimao
      }
    }
    // pilares sob cada carga
    for (const c of s.charges) {
      const g = S.ground(c.x, c.z), h = Math.max(2, c.y - g + 1);
      S.add(new THREE.BoxGeometry(1.6, h, 1.6), M.concrete, c.x, g + h / 2 - 0.5, c.z, 0, { sink: true });
    }
  },
  building(S, s, track) {
    const M = mats();
    const yaw = -Math.atan2(S.dir.z, S.dir.x), W = 16, D = 12, FH = 4, floors = 4;
    const g = S.ground(s.x, s.z);
    const ux = S.dir.x, uz = S.dir.z, vx = S.n.x, vz = S.n.z;
    const at = (a, b) => [s.x + ux * a + vx * b, s.z + uz * a + vz * b];
    for (let f = 0; f < floors; f++) {
      const y = g + f * FH + FH / 2;
      for (let a = -W / 2 + 2; a < W / 2; a += 4) for (const b of [-D / 2, D / 2]) { // fachadas da frente e de tras
        const [x, z] = at(a, b);
        S.add(new THREE.BoxGeometry(4, FH, 0.6), (f + a) % 8 ? M.brick : M.brickDark, x, y, z, yaw);
        const [wx, wz] = at(a, b + Math.sign(b) * 0.32);
        S.add(new THREE.BoxGeometry(1.6, 1.6, 0.1), M.glass, wx, y + 0.3, wz, yaw);
      }
      for (let b = -D / 2 + 2; b < D / 2; b += 4) for (const a of [-W / 2, W / 2]) { // laterais
        const [x, z] = at(a, b);
        S.add(new THREE.BoxGeometry(0.6, FH, 4), M.brick, x, y, z, yaw);
      }
      const [cx, cz] = at(0, 0);
      S.add(new THREE.BoxGeometry(W, 0.4, D), f === floors - 1 ? M.roof : M.concrete, cx, g + (f + 1) * FH, cz, yaw); // laje
    }
  },
  tower(S, s) {
    const M = mats();
    const g = S.ground(s.x, s.z), H = 18;
    for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) S.add(new THREE.BoxGeometry(0.6, H, 0.6), M.steel, s.x + a, g + H / 2, s.z + b);
    for (let k = 1; k < 4; k++) for (const r of [0, Math.PI / 2]) S.add(new THREE.BoxGeometry(6.6, 0.3, 0.3), M.steel, s.x, g + (k * H) / 4, s.z, r);
    for (let k = 0; k < 4; k++) S.add(new THREE.CylinderGeometry(5, 5, 2.4, 20), M.tank, s.x, g + H + 1.2 + k * 2.4, s.z);
    S.add(new THREE.ConeGeometry(5.4, 3, 20), M.roof, s.x, g + H + 11.2, s.z);
  },
  silo(S, s) {
    const M = mats();
    const g = S.ground(s.x, s.z);
    for (let k = 0; k < 8; k++) S.add(new THREE.CylinderGeometry(4.2, 4.2, 3, 24), M.silo, s.x, g + 1.5 + k * 3, s.z);
    S.add(new THREE.SphereGeometry(4.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.silo, s.x, g + 24, s.z);
  },
  containers(S, s) {
    const M = mats();
    const g = S.ground(s.x, s.z), yaw = -Math.atan2(S.dir.z, S.dir.x);
    let i = 0;
    for (let lvl = 0; lvl < 3; lvl++) for (let a = -1; a <= 1; a++) for (const b of [-1.4, 1.4]) {
      if (lvl === 2 && a !== 0) continue;
      const x = s.x + S.dir.x * a * 6.4 + S.n.x * b, z = s.z + S.dir.z * a * 6.4 + S.n.z * b;
      S.add(new THREE.BoxGeometry(6.1, 2.6, 2.5), M.cont[i++ % M.cont.length], x, g + 1.3 + lvl * 2.6, z, yaw);
    }
  },
};

export class BigView {
  /** `ground(x, z)`: altura do chao no ponto (terreno). */
  constructor(track, parent, ground) {
    this.list = [];
    const sites = bigSites(track);
    for (const s of sites) {
      const st = new Structure(s, track, ground);
      parent.add(st.group);
      this.list.push(st);
    }
  }
  start(i, elapsed = 0) { this.list[i]?.start(elapsed); }
  snapDown(i) { const st = this.list[i]; if (st && !st.down) st.snapDown(); }
  rebuild() { for (const st of this.list) st.reset(); }
  /** Avanca as demolicoes; devolve [{i, type, ...}] para o som. */
  update(dt, ctx) {
    let out = null;
    for (const st of this.list) {
      const ev = st.advance(dt, ctx);
      if (ev?.length) for (const e of ev) (out ||= []).push({ i: st.site.i, ...e });
    }
    return out;
  }
}
