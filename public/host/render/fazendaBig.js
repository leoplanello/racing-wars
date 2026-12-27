// Fazenda: as cinco destruições e os cinco acontecimentos sorteados (sim/bigactions.js). Cada cena é um conjunto de peças
// rígidas com poses marcadas no tempo (`keys`), para o que cai continuar reconhecível: o silo deita, o trem sai dos trilhos,
// as colheitadeiras se enroscam. Nada se solta antes do impacto (`S.hit`): os pedacos saem nele e pousam ate `site.dur`,
// quando o entulho passa a bater. O que bate na simulação são os círculos de `site.rubble`; `cover` desenha uma peça em cada um.
// Mesma interface de Structure (bigactions.js): group, t, down, start, advance, snapDown, reset.
import * as THREE from 'three';
import { box, cyl, P, join, tex } from './rio.js';
import { animalGeo, animalMaterial, animalMatrix, animalTint, APOSE } from './animals.js';
import { trussPanel, UPPER } from './fazenda.js';
import { boxcar, combine, diesel, header, hayTrailer, HAY_DECK, hopperCar, planeParts, roundBale, semi } from './farmMachines.js';
import { hash } from '/sim/fazendaPlan.js';
import { EFX } from './bigactions.js';
import { duster, flyDuster, FIELD } from './duster.js';
import { chargeAt } from '/sim/bigactions.js';

const YEL = 0xf2c020, WHITE = 0xf4f0e6, STEEL = 0xc4ccd2, IRON = 0x3a3f45, WOOD = 0x9a7048, DARK = 0x5e4430, GRAIN = 0xe4b440, EARTH = 0x6e4e30;
const V = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }), M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.4, side: THREE.DoubleSide });
const FOAM = tex(256, 256, (g) => { g.fillStyle = '#4d6c7e'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${hash(i, 1) < 0.6 ? '240,248,250' : '66,84,92'},${0.12 + hash(i, 2) * 0.4})`; g.lineWidth = 1 + hash(i, 3) * 2.4; const x = hash(i, 4) * 256, y = hash(i, 5) * 256, w = 10 + hash(i, 6) * 34; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y + (hash(i, 7) - 0.5) * 22, x + w, y + (hash(i, 8) - 0.5) * 12); g.stroke(); } });
const WATER = new THREE.MeshStandardMaterial({ map: FOAM, roughness: 0.14, metalness: 0.1, transparent: true, opacity: 0.74, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 });
const MUD = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), C = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const LAND = 0.5; // s que os destrocos tem para pousar
const rnd = (a, b) => a + Math.random() * (b - a), lerp = (a, b, k) => a + (b - a) * k, clamp = (x) => Math.max(0, Math.min(1, x));
const EASE = { in: (k) => k * k, out: (k) => 1 - (1 - k) * (1 - k), lin: (k) => k };
const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);

// ---- peças que cobrem o entulho (raio 1)
const mound = () => ico(1.25, 2).scale(1, 0.62, 1), paint = (g, c) => P(g, c);
const COVER = {
  earth: () => [paint(mound(), 0xffffff), V], grain: () => [paint(mound().scale(1.25, 1, 1.25), 0xffffff), V],
  scrap: () => [join([P(box(1.7, 0.16, 1.1), 0xffffff, 0, 0.45, 0, 0.3, 0.2, 0.25), P(box(1.2, 0.9, 0.14), 0xffffff, 0.2, 0.6, 0.3, -0.5, 0.8, 0), P(box(1.6, 0.18, 0.18), IRON, 0, 0.9, -0.2, 0, 0.6, 0.5), P(box(0.7, 0.6, 0.6), 0xffffff, -0.5, 0.3, -0.5, 0.2, 0.5, 0.1), P(cyl(0.12, 0.12, 1.7, 6), IRON, 0.2, 0.7, 0.1, 1.1, 0.3, 0.6)]), M],
  planks: () => [join(Array.from({ length: 7 }, (_, k) => P(box(1.9, 0.14, 0.34), k % 3 ? 0xffffff : 0xd0c0b0, (k % 3 - 1) * 0.2, 0.2 + k * 0.17, (k % 4 - 1.5) * 0.35, (k % 2 - 0.5) * 0.4, k * 0.9, (k % 3 - 1) * 0.3))), V],
};

class FarmScene {
  constructor(site, track, ground) {
    Object.assign(this, { site, track, ground, t: -1, down: false, clock: hash(site.i, 3) * 9, parts: [], covers: [], marks: [], burns: [], done: new Set() });
    this.group = new THREE.Group(); this.group.name = 'big-' + site.kind;
    this.yaw = Math.atan2(site.tz, site.tx); this.p0 = track.pointAt(site.s); this.road = track.elevAt(site.s);
    this.hit = site.dur - LAND; // impacto
    this.t0 = site.charges.length ? chargeAt(site, site.charges.length - 1) : site.lead ?? 0; // comeca a cair na ultima carga
    this.free = site.detour ? Math.sign((site.detour.lx - this.p0.x) * site.nx + (site.detour.lz - this.p0.z) * site.nz) || 1 : -site.side; // lado do desvio
    SCENE[site.kind](this, site);
    this.reset();
  }
  /** a = ao longo da pista, d = lateral (+ = direita de quem corre), h = altura acima do chão dali. */
  at(a, d, h = 0) { const s = this.site, q = this.p0, x = q.x + s.tx * a + s.nx * d, z = q.z + s.tz * a + s.nz * d; return { x, z, y: (Math.abs(d) < s.hw ? this.road : this.ground(x, z)) + h }; }
  /** Peça com poses [t, {x,y,z,yaw,rx,rz,s}]; `from`/`to` = só aparece entre esses tempos. */
  part(geo, mat, keys, o = {}) {
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = !o.flat; m.userData.noBatch = m.userData.noCull = true; m.rotation.order = 'YXZ'; this.group.add(m);
    const p = { m, keys: keys.map(([t, q, e]) => [t, { yaw: this.yaw, rx: 0, rz: 0, s: 1, ...q }, e || 'lin']), ...o }; this.parts.push(p); return p;
  }
  /** Uma peça por círculo de entulho; voa de `src` e pousa no lugar no impacto. */
  cover(kind, colors, src, filter = () => true, k = 1) {
    const list = this.site.rubble.filter(filter); if (!list.length) return; const [geo, mat] = COVER[kind](), im = new THREE.InstancedMesh(geo, mat, list.length);
    im.castShadow = im.receiveShadow = true; im.userData.noCull = true; im.boundingSphere = new THREE.Sphere(new THREE.Vector3(this.site.x, this.road, this.site.z), 70); this.group.add(im);
    list.forEach((r, i) => im.setColorAt(i, C.set(colors[Math.floor(r.seed * 97) % colors.length])));
    this.covers.push({ im, src, list: list.map((r) => ({ x: r.x, z: r.z, y: Math.max(r.y, this.ground(r.x, r.z)) - 0.25, s: r.r * k * (0.9 + r.seed * 0.2), yaw: kind === 'grain' ? 0 : r.seed * 6.3, d: r.seed * 0.35 })) });
  }
  /** Mancha no chão que cresce (água, lama). */
  spill(mat, x, z, r, y) { const g = []; const n = 26; for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832; g.push(new THREE.Vector2(Math.cos(a) * (1 + 0.13 * Math.sin(a * 3 + x) + 0.08 * Math.sin(a * 7)), Math.sin(a) * (1 + 0.13 * Math.sin(a * 3 + x) + 0.08 * Math.sin(a * 7)))); } const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(g)).rotateX(-Math.PI / 2), mat); m.position.set(x, y, z); m.receiveShadow = true; m.userData.noBatch = true; this.group.add(m); this.marks.push({ m, r }); }
  /** Monte contínuo (grão, terra): um relevo só, que cobre os círculos do entulho e desce do ponto `src` {a, d, h, r}. */
  heap(mat, src, o = {}) {
    const { a0 = -14, a1 = 14, d0 = -this.site.hw - 4, d1 = this.site.hw + 4, filter = () => true, k = 0.85, t0 = this.hit, grow = 1 } = o, s = this.site, st = 0.9, na = Math.ceil((a1 - a0) / st), nd = Math.ceil((d1 - d0) / st);
    const list = s.rubble.filter(filter).map((r) => ({ a: (r.x - this.p0.x) * s.tx + (r.z - this.p0.z) * s.tz, d: (r.x - this.p0.x) * s.nx + (r.z - this.p0.z) * s.nz, r: r.r })), pos = [], uv = [], idx = [], H = [];
    for (let i = 0; i <= na; i++) for (let j = 0; j <= nd; j++) {
      const a = a0 + i * st, d = d0 + j * st; let v = 0; for (const r of list) { const q = Math.hypot(r.a - a, r.d - d) / (r.r * 1.15); if (q < 1.6) v += (r.r * k * Math.exp(-q * q * 1.1)) ** 3; }
      for (const c of src) { const q = Math.hypot(c.a - a, c.d - d) / c.r; if (q < 1) v += (c.h * (1 - q) ** 1.15) ** 3; }
      const h = Math.cbrt(v) - 0.22 + (hash(i, j) - 0.5) * 0.12, p = this.at(a, d); H.push(h); pos.push(p.x, p.y - this.road + Math.max(-0.2, h), p.z); uv.push(a / 5, d / 5);
    }
    for (let i = 0; i < na; i++) for (let j = 0; j < nd; j++) { const q = i * (nd + 1) + j, w = q + nd + 1; if (Math.max(H[q], H[q + 1], H[w], H[w + 1]) > 0) idx.push(q, w, q + 1, w, w + 1, q + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.position.y = this.road; m.castShadow = m.receiveShadow = true; m.userData.noBatch = m.userData.noCull = true; this.group.add(m); (this.heaps ||= []).push({ m, t0, grow });
  }
  /** Água em arco de `p` a `q` (subida `rise`), com a textura correndo; aparece em `from`. */
  flow(p, q, rise, r0, r1, from) {
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const k = i / 12; return new THREE.Vector3(lerp(p.x, q.x, k), lerp(p.y, q.y, k) + rise * 4 * k * (1 - k), lerp(p.z, q.z, k)); })), n = 26;
    for (const w of [1.15, 0.8, 0.45]) {
      const g = new THREE.TubeGeometry(curve, n, 1, 10), a = g.getAttribute('position'), c = new THREE.Vector3(); for (let i = 0; i <= n; i++) { curve.getPointAt(i / n, c); const r = lerp(r0, r1, (i / n) ** 1.4) * w; for (let j = 0; j <= 10; j++) { const v = i * 11 + j; a.setXYZ(v, c.x + (a.getX(v) - c.x) * r, c.y + (a.getY(v) - c.y) * r, c.z + (a.getZ(v) - c.z) * r); } } g.computeVertexNormals();
      const m = new THREE.Mesh(g, FLOW()); m.userData.noBatch = m.userData.noCull = true; m.renderOrder = 3; this.group.add(m); (this.flows ||= []).push({ m, from });
    }
    this.jets = [...(this.jets || []), { curve, r0, r1, from }];
  }
  on(t, fn) { (this.cues ||= []).push([t, fn]); }

  place(t) {
    const hit = this.hit, td = this.site.dur;
    for (const p of this.parts) {
      const K = p.keys; let i = 0; while (i < K.length - 1 && t >= K[i + 1][0]) i++;
      const a = K[i], b = K[Math.min(K.length - 1, i + 1)], k = b === a ? 0 : EASE[b[2]](clamp((t - a[0]) / (b[0] - a[0]))), q = a[1], r = b[1];
      p.m.position.set(lerp(q.x, r.x, k), lerp(q.y, r.y, k) + (b[1].arc || 0) * Math.sin(Math.PI * k), lerp(q.z, r.z, k)); p.m.rotation.set(lerp(q.rx, r.rx, k), -lerp(q.yaw, r.yaw, k), lerp(q.rz, r.rz, k)); p.m.scale.setScalar(lerp(q.s, r.s, k));
      p.m.visible = t >= (p.from ?? -Infinity) && t < (p.to ?? Infinity);
    }
    for (const c of this.covers) {
      const vis = t > hit; if (!vis && c.off) continue; if (c.set && t > td + 0.5) continue; c.off = !vis; c.set = t > td + 0.5;
      c.list.forEach((q, i) => { const k = clamp((t - hit - q.d * 0.28) / 0.4), e = EASE.out(k); c.im.setMatrixAt(i, k <= 0 ? ZERO : M4.compose(P3.set(lerp(c.src.x, q.x, e), lerp(c.src.y, q.y, e) + Math.sin(Math.PI * k) * 2.4, lerp(c.src.z, q.z, e)), Q.setFromEuler(E.set((1 - k) * 4, q.yaw, (1 - k) * 3)), S3.setScalar(q.s * (0.4 + 0.6 * k)))); }); c.im.instanceMatrix.needsUpdate = true;
    }
    for (const h of this.heaps || []) { const k = clamp((t - h.t0) / h.grow); h.m.visible = k > 0; h.m.scale.y = Math.max(0.01, EASE.out(k)); }
    for (const f of this.flows || []) { const k = clamp((t - f.from) / 0.45); f.m.visible = k > 0; f.m.geometry.setDrawRange(0, Math.floor((f.m.geometry.index.count / 60) * k) * 60); } // a agua avanca ao longo do arco
    for (const q of this.marks) { const k = clamp((t - (this.wet ?? hit)) / 2); q.m.visible = k > 0; q.m.scale.setScalar(Math.max(0.01, q.r * EASE.out(k))); }
  }
  reset() { this.t = -1; this.down = false; this.done.clear(); for (const c of this.covers) c.off = c.set = false; this.place(-1); this.idle?.(0, null); }
  start(elapsed = 0) { if (this.t >= 0) return; this.begin?.(); this.t = 0; if (elapsed >= this.site.dur) this.snapDown(elapsed); else if (elapsed > 0) this.advance(elapsed, null); }
  snapDown(t = 99) { if (this.t < 0) this.begin?.(); this.t = t; this.down = true; (this.cues || []).forEach((_, i) => this.done.add(i)); for (const c of this.covers) c.off = c.set = false; this.place(t); this.idle?.(0, null); }
  advance(dt, ctx) {
    this.clock += dt; const fx = ctx?.fx, was = this.t;
    if (was < 0) { this.idle?.(dt, fx, ctx); return null; }
    this.t += dt; if (this.t < this.site.dur + 4 || this.live) this.place(this.t);
    (this.cues || []).forEach(([t, fn], i) => { if (this.t >= t && !this.done.has(i)) { this.done.add(i); if (fx) fn(fx); } });
    const out = []; if (was < this.hit && this.t >= this.hit) out.push({ type: 'collapse' }); if (this.t >= this.site.dur) this.down = true;
    if (fx && this.down) for (const b of this.burns) { const w = this.t < 14 ? 1 : 0.45; if (b.fire && Math.random() < dt * 24 * w) EFX.fire(fx, b.x, b.y, b.z, b.fire); if (b.smoke && Math.random() < dt * 5 * w) EFX.smoke(fx, b.x, b.y + 1.5, b.z, b.smoke, b.dark ?? 0.2); if (b.jet && Math.random() < dt * 34) spray(fx, b); }
    if (FLOWMAP) FLOWMAP.offset.x = -(this.clock * 1.7) % 1;
    if (fx) for (const j of this.jets || []) if (this.t >= j.from + 0.45) for (let n = dt * 150; n > 0; n--) if (Math.random() < n) { const k = Math.random() < 0.45 ? 1 : Math.random(), p = j.curve.getPoint(k), r = lerp(j.r0, j.r1, k), q = j.curve.getTangent(k); fx.emit({ x: p.x + rnd(-r, r), z: p.z + rnd(-r, r), y: p.y + (k === 1 ? 0.3 : rnd(-r, r)), vx: q.x * 7 + rnd(-3, 3), vz: q.z * 7 + rnd(-3, 3), vy: k === 1 ? rnd(3, 8) : q.y * 7 + rnd(0, 2), g: 18, life: rnd(0.4, 0.9), s0: 0.7, s1: 2.6, c0: [0.95, 0.98, 1], a0: 0.62, a1: 0 }); }
    this.idle?.(dt, fx);
    return out;
  }
}
const spray = (fx, b) => { for (let i = 0; i < 2; i++) { const a = rnd(0, 6.28); fx.emit({ x: b.x, z: b.z, y: b.y, vx: Math.cos(a) * rnd(1, 5) + (b.vx || 0), vz: Math.sin(a) * rnd(1, 5) + (b.vz || 0), vy: rnd(0.75, 1) * b.jet, g: 22, life: rnd(1, 1.5), s0: 1.3, s1: 2.8, c0: [0.86, 0.94, 1], a0: 0.75, a1: 0 }); } };
let FLOWMAP = null;
const FLOW = () => {
  FLOWMAP ||= tex(256, 128, (g) => { g.fillStyle = 'rgba(214,234,244,.22)'; g.fillRect(0, 0, 256, 128); for (let i = 0; i < 190; i++) { g.fillStyle = `rgba(${hash(i, 1) < 0.7 ? '255,255,255' : '196,222,236'},${0.35 + hash(i, 2) * 0.6})`; const x = hash(i, 3) * 256, w = 24 + hash(i, 5) * 70, y = hash(i, 4) * 126; g.fillRect(x, y, w, 1 + hash(i, 6) * 3); g.fillRect(x - 256, y, w, 2); } });
  return new THREE.MeshBasicMaterial({ map: FLOWMAP, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
};
const speck = (base, list, n = 2600) => tex(256, 256, (g) => { g.fillStyle = base; g.fillRect(0, 0, 256, 256); for (let i = 0; i < n; i++) { g.fillStyle = list[i % list.length]; g.beginPath(); g.ellipse(hash(i, 11) * 256, hash(i, 12) * 256, 1.6 + hash(i, 13) * 2, 1.2 + hash(i, 14), hash(i, 15) * 3, 0, 7); g.fill(); } });
let STRAWM = null, GRAINM = null, SOILM = null;
const grainMat = () => (GRAINM ||= new THREE.MeshStandardMaterial({ map: speck('#e2ac34', ['#f4c950', '#cf9322', '#ffd96c', '#b87c1a']), roughness: 0.85, side: THREE.DoubleSide }));
const strawMat = () => (STRAWM ||= new THREE.MeshStandardMaterial({ map: speck('#c89f4c', ['#e2c070', '#a87e34', '#f0d68c', '#8e6a2c']), roughness: 1, side: THREE.DoubleSide }));
const soilMat = () => (SOILM ||= new THREE.MeshStandardMaterial({ map: speck('#5a3f28', ['#74563a', '#432d1b', '#8a6a48', '#38261a'], 900), roughness: 1, side: THREE.DoubleSide }));
const DIRT = [0.62, 0.5, 0.34], DRY = [0.82, 0.7, 0.42];

// ------------------------------------------------------------------ cenas
const flat = (w = 13) => join([P(box(w, 0.5, 3), 0x8a5a34, 0, 1.6, 0), P(box(w - 0.6, 0.5, 2.4), IRON, 0, 1.1, 0), ...[-4.4, 4.4].flatMap((x) => [-0.9, 0.9].flatMap((d) => [-1, 1].map((z) => P(cyl(0.5, 0.5, 0.24, 12).rotateX(Math.PI / 2), 0x25272a, x + d, 0.5, z))))]);
const tint = (c) => { const m = V.clone(); m.color.set(c); return m; };

const SCENE = {
  // 1: o motor em chamas enterrado no meio da pista, uma asa de cada lado; os carros passam entre a fuselagem e a asa solta
  plane(S, s) {
    const G = planeParts(), K = 1.75, td = S.hit, f = S.free, end = S.at(0, 0, 2.9);
    for (const g of [G.body, G.tail]) g.scale(K, K, K); const wings = [-1, 1].map((k) => G.wing(k).scale(K, K, K));
    const parts = [G.body, ...wings, G.tail].map((g, i) => ({ p: S.part(g, V, [[td, end]]), off: [[0, 0, 0], [1, 0.6, -1], [1, 0.6, 1], [-10.1, 0.7, 0]][i] }));
    const burn = [{ q: 6, h: 2.6, fire: 1.2, smoke: 1.7, dark: 0.08 }, { q: 4.4, h: 3.8, fire: 0.6, smoke: 1, dark: 0.1 }]; S.burns.push(...burn);
    let from = null, b = null;
    // cai para a frente (e = 1, no sentido da corrida) ou, se ja passou do ponto, voltando (e = -1); as asas se soltam de onde estavam no impacto
    const aim = (e, d) => {
      const nose = Math.atan2(e * s.tz + s.nz * f * 1.1, e * s.tx + s.nx * f * 1.1), fus = { rz: -0.2, rx: 0.12, yaw: nose }, tl = { x: end.x - Math.cos(nose) * 9.9, z: end.z - Math.sin(nose) * 9.9, y: end.y + 2.6 };
      b = { ...S.at(-e * Math.min(62, d * 0.5), 4), y: S.road + 24 };
      const to = [[end, fus], [S.at(5, -f * (s.hw - 3), 1.5), { rx: 0.1, rz: 0.12, yaw: S.yaw + 0.5 }], [S.at(-9, f * (s.hw + 22), 1.4), { rx: -0.1, rz: -0.14, yaw: S.yaw + 1 }], [tl, fus]];
      const yaw = nose + Math.atan2(Math.sin(Math.atan2(end.z - b.z, end.x - b.x) - nose), Math.cos(Math.atan2(end.z - b.z, end.x - b.x) - nose)), pitch = Math.atan2(end.y - b.y, Math.hypot(end.x - b.x, end.z - b.z)), roll = Math.sin(14) * 0.4;
      Q.setFromEuler(E.set(roll, -yaw, pitch, 'YXZ'));
      parts.forEach(({ p, off }, i) => { P3.set(...off).applyQuaternion(Q); const wing = i === 1 || i === 2; p.keys = [[td, { s: 1, x: end.x + P3.x, y: end.y + P3.y, z: end.z + P3.z, yaw, rz: pitch, rx: roll }, 'lin'], [td + (wing ? 0.75 : 0.4), { s: 1, ...to[i][0], ...to[i][1], arc: wing ? 3.4 : 0.5 }, 'out']]; });
      for (const k of burn) Object.assign(k, { x: end.x + Math.cos(nose) * k.q, z: end.z + Math.sin(nose) * k.q, y: S.road + k.h });
    };
    aim(1, 124);
    const pose = (x, y, z, yaw, pitch, roll) => { E.set(roll, -yaw, pitch, 'YXZ'); Q.setFromEuler(E); for (const { off, p } of parts) { P3.set(...off).applyQuaternion(Q); p.m.position.set(x + P3.x, y + P3.y, z + P3.z); p.m.quaternion.copy(Q); p.m.visible = true; } };
    const fly = duster(S.clock), start = S.track.nearest(-500, -FIELD.a0, -1, S.track.newNear()).s; let puff = 0;
    // o carro mais adiantado entre a chegada ao pasto e o fim das flores
    const leader = (cars) => { let best = null; for (const c of cars) { if (!c.alive || !c.near) continue; const L = S.track.length, d = ((c.near.s - start + L * 1.5) % L) - L / 2; if (d > -800 && d < 300 && (!best || d > best.d)) best = { d, v: Math.hypot(c.vx || 0, c.vz || 0) }; } return best; };
    S.begin = () => { from = [fly.x, fly.y, fly.z]; const a = (fly.x - S.p0.x) * s.tx + (fly.z - S.p0.z) * s.tz; aim(a > 12 ? -1 : 1, Math.max(24, Math.abs(a))); };
    S.idle = (dt, fx, ctx) => {
      if (S.t < 0) {
        flyDuster(fly, dt, ctx?.cars ? leader(ctx.cars) : null, ctx?.cam && { a: -ctx.cam.z, h: ctx.cam.y - S.road }); const y = S.road + fly.y; pose(fly.x, y, fly.z, fly.yaw, fly.pitch, fly.roll);
        if (fx && fly.dust) for (puff += dt * 70; puff > 0; puff--) fx.emit({ x: fly.x + rnd(-11, 11), y: y - 0.6, z: fly.z + 3 + rnd(0, 1), vx: rnd(-1.5, 1.5), vz: -fly.v * 0.25, vy: rnd(-5, -3), life: rnd(1.3, 2), s0: 0.8, s1: 4.6, c0: [0.98, 0.96, 0.8], a0: 0.34, a1: 0, drag: 1.4 });
        return;
      }
      if (S.t >= td || !from) return; const k = S.t / td, q = 1 - k, w = [q * q, 2 * q * k, k * k], x = from[0] * w[0] + b.x * w[1] + end.x * w[2], y = from[1] * w[0] + b.y * w[1] + end.y * w[2], z = from[2] * w[0] + b.z * w[1] + end.z * w[2];
      const vx = 2 * q * (b.x - from[0]) + 2 * k * (end.x - b.x), vy = 2 * q * (b.y - from[1]) + 2 * k * (end.y - b.y), vz = 2 * q * (b.z - from[2]) + 2 * k * (end.z - b.z); pose(x, y, z, Math.atan2(vz, vx), Math.atan2(vy, Math.hypot(vx, vz)), Math.sin(k * 14) * 0.4 * k); if (fx) EFX.smoke(fx, x, y, z, 0.7, 0.16);
    };
    S.heap(soilMat(), [{ a: -3, d: 0, h: 1.6, r: 11 }], { a0: -13, a1: 13, k: 0.62, grow: 0.35, t0: td });
    S.cover('scrap', [YEL, YEL, STEEL, 0x2b2d30], end, (r) => r.seed < 0.2, 0.62);
    S.on(td, (fx) => { fx.explosion(end.x, end.z, 2.4, S.road); EFX.dustWall(fx, end.x, S.road, end.z, 14, DIRT); fx.scorch(end.x, end.z, 13, S.road + 0.06); });
  },
  // 2: o silo deita rasgado, a chapa aberta para quem chega, e o grao desce num monte so por cima da pista
  grain(S, s) {
    const R = 7.4, H = 22, td = S.hit, foot = { x: s.x, z: s.z, y: S.ground(s.x, s.z) }, sg = -s.side, yaw = Math.atan2(s.nz * sg, s.nx * sg), piv = { x: s.x + s.nx * sg * R, z: s.z + s.nz * sg * R, y: foot.y + 2 };
    const z = Math.sign(-Math.sin(yaw) * -s.tx + Math.cos(yaw) * -s.tz) || 1, wall = 0xdfe5e8, rib = 0xa8b0b6; // z local que olha para quem chega
    const deco = [P(new THREE.ConeGeometry(R * 1.06, 3.4, 24), 0xc8d0d6, -R, H + 1.7, 0), P(cyl(0.9, 0.9, 0.9, 10), 0x9aa4aa, -R, H + 3.4, 0), ...Array.from({ length: 12 }, (_, k) => P(box(0.9, 0.1, 0.1), IRON, 0.12, 1 + k * 1.6, 0)), P(box(0.1, H, 0.08), IRON, 0.14, H / 2, -0.45), P(box(0.1, H, 0.08), IRON, 0.14, H / 2, 0.45)];
    const whole = join([P(cyl(R, R, H, 24), wall, -R, H / 2, 0), ...Array.from({ length: 20 }, (_, k) => P(cyl(R * 1.012, R * 1.012, 0.14, 24), rib, -R, 0.6 + k * 1.05, 0)), ...deco]);
    const gap = 1.5, tube = (r, h, y, n) => P(new THREE.CylinderGeometry(r, r, h, n, 1, true, (z > 0 ? 0 : Math.PI) + gap / 2, 6.2832 - gap), wall, -R, y, 0); // rasgo ao longo do corpo
    const torn = join([P(cyl(R, R, 0.2, 24), 0x8a9298, -R, 0.1, 0), P(new THREE.CylinderGeometry(R, R, 5, 24, 1, true), wall, -R, 2.5, 0), tube(R, H - 5, 5 + (H - 5) / 2, 20), ...Array.from({ length: 20 }, (_, k) => (k < 4 ? P(new THREE.CylinderGeometry(R * 1.012, R * 1.012, 0.14, 24, 1, true), rib, -R, 0.6 + k * 1.05, 0) : (() => { const g = tube(R * 1.012, 0.14, 0.6 + k * 1.05, 20), a = g.getAttribute('color'), c = new THREE.Color(rib); for (let i = 0; i < a.count; i++) a.setXYZ(i, c.r, c.g, c.b); return g; })())),
      ...Array.from({ length: 16 }, (_, k) => { const e = k % 2 ? 1 : -1, a = e * gap / 2, y = 5.9 + (k >> 1) * 2.1, w = 1.3 + hash(k, 4) * 1.3, q = a - e * (0.1 + hash(k, 5) * 0.7); return P(box(0.08, 2.1, w), k % 3 ? 0xcfd6da : 0x9aa4aa, -R + Math.sin(a) * R + Math.sin(q) * w * 0.45, y, z * (Math.cos(a) * R + Math.cos(q) * w * 0.45), 0, Math.atan2(Math.sin(q), z * Math.cos(q)), 0); }), ...deco]);
    const pose = { ...piv, y: foot.y + 0.9, yaw }, K = [[S.t0, { ...piv, yaw }], [td, { ...pose, rz: -1.5 }, 'in'], [td + 0.22, { ...pose, rz: -1.43 }, 'out'], [td + 0.5, { ...pose, rz: -1.5 }, 'in']];
    S.part(whole, M, K, { to: td - 0.02 }); S.part(torn, V, K, { from: td - 0.02 }); { const g = new THREE.SphereGeometry(1, 40, 24), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const n = 0.94 + 0.06 * Math.sin(p.getY(i) * 5 + 1); p.setXYZ(i, p.getX(i) * R * 0.6 * n, p.getY(i) * H * 0.44, p.getZ(i) * R * 0.98); } const uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 7, uv.getY(i) * 5); g.computeVertexNormals(); S.part(g.translate(-R * 0.12, H * 0.5, z * R * 0.42), grainMat(), K, { from: td - 0.02 }); } // grao dentro do rasgo
    S.part(join([P(cyl(R + 0.7, R + 0.9, 2, 20), 0xb0aaa0, 0, 1, 0), ...[0, 1, 2, 3, 4, 5].map((k) => P(box(0.5, 1.5, 0.5), IRON, Math.cos(k * 1.047) * R, 2, Math.sin(k * 1.047) * R))]), V, [[0, { ...foot, y: foot.y - 0.6 }]]);
    // passarela e trelica da correia: vem junto e fica retorcida ao lado do corpo
    const truss = join([...[-0.7, 0.7].flatMap((a) => [-0.7, 0.7].map((b) => P(box(13, 0.16, 0.16), 0x8d959b, 0, a, b))), ...Array.from({ length: 10 }, (_, k) => P(box(1.95, 0.12, 0.12), 0x9aa3a9, -5.8 + k * 1.3, 0, k % 2 ? 0.7 : -0.7, 0, 0, k % 2 ? 0.8 : -0.8))]);
    for (const [a, d, h, y0, r] of [[-8, s.hw * 0.55, 1, 0.5, 0.1], [9, -s.hw * 0.4, 1.1, -0.35, -0.12], [-10, -s.hw - 2, 0.9, 1.3, 0.05]]) S.part(truss, M, [[td, { ...S.at(a * 0.7, d * 0.7, 5), yaw: S.yaw + y0 * 0.4 }], [td + 0.45, { ...S.at(a, d, h), yaw: S.yaw + y0, rz: r, rx: 0.4 }, 'in']], { from: td }); // solta do corpo quando ele bate
    S.heap(grainMat(), [{ a: -4, d: 0, h: 4.6, r: 12 }, { a: -4.5, d: s.side * 6, h: 4.2, r: 10 }, { a: -5, d: -s.side * 7, h: 3, r: 9 }], { a0: -20, a1: 13, k: 0.8 }); S.cover('scrap', [STEEL, 0xdfe5e8, 0x9aa4aa], S.at(0, 0, 7), (r) => r.seed < 0.2, 0.7);
    const c = S.at(0, 0, 6);
    S.on(td, (fx) => { for (let i = -2; i <= 2; i++) { const q = S.at(0, i * 5); EFX.dustWall(fx, q.x, S.road, q.z, 8, DRY, 14); } for (let i = 0; i < 60; i++) { const v = rnd(2, 14); fx.emit({ x: c.x + rnd(-9, 9), z: c.z + rnd(-9, 9), y: S.road + rnd(2, 7), vx: -s.tx * v + rnd(-4, 4), vz: -s.tz * v + rnd(-4, 4), vy: rnd(2, 9), g: 20, life: rnd(0.8, 1.5), s0: 0.7, s1: 0.4, c0: [0.95, 0.75, 0.28], a0: 1, a1: 0.4 }); } });
    S.idle = (dt, fx) => { if (fx && S.down && S.t < 30 && Math.random() < dt * 4) { const q = S.at(rnd(-6, 6), rnd(-12, 12), 2); fx.dust(q.x, q.z, DRY, q.y); } };
  },
  // 3: o reservatorio vermelho cai deitado sobre a trelica amassada e despeja a agua na rua
  watertower(S, s) {
    const H = 19, R = 4.8, td = S.hit, t0 = S.t0, y = S.ground(s.x, s.z), sg = -s.side, yaw = Math.atan2(s.nz * sg, s.nx * sg), w = 3.6, piv = { x: s.x + s.nx * sg * w, z: s.z + s.nz * sg * w, y }, RUST = 0x8a3028;
    const legs = [], staves = Array.from({ length: 28 }, (_, k) => P(box(0.1, 6.5, 0.92), k % 3 ? 0xffffff : 0xdccac4, Math.cos((k / 28) * 6.2832) * R, 3.2, Math.sin((k / 28) * 6.2832) * R, 0, -(k / 28) * 6.2832)), side = P(new THREE.CylinderGeometry(R * 0.985, R * 0.985, 6.4, 24, 1, true), 0xb8a8a4, 0, 3.2, 0), hoops = [0.3, 1.8, 3.2, 4.8, 6.1].map((q) => P(new THREE.TorusGeometry(R * 1.02, 0.12, 5, 28).rotateX(Math.PI / 2), 0x9a8a86, 0, q, 0)), floor = P(cyl(R, R, 0.3, 24), 0xe0d8d0, 0, 0, 0);
    for (const a of [-1, 1]) for (const b of [-1, 1]) legs.push(P(cyl(0.3, 0.36, H, 7), RUST, -w + a * w * 0.86, H / 2, b * w * 0.86, b * -0.045, 0, a * 0.045));
    for (let q = 3; q < H; q += 5) for (const a of [-1, 1]) legs.push(P(box(w * 1.8, 0.24, 0.24), RUST, -w, q, a * w * 0.85), P(box(0.24, 0.24, w * 1.8), RUST, -w + a * w * 0.85, q, 0), P(box(w * 2.3, 0.18, 0.18), RUST, -w, q + 2.5, a * w * 0.85, 0, 0, 0.75), P(box(w * 2.3, 0.18, 0.18), RUST, -w, q + 2.5, a * w * 0.85, 0, 0, -0.75));
    legs.push(P(cyl(0.5, 0.5, H, 8), STEEL, -w, H / 2, 0), P(cyl(R + 0.9, R + 0.9, 0.3, 20), 0x7a4a34, -w, H, 0));
    S.part(join(legs), V, [[t0, { ...piv, yaw }], [td, { ...piv, y: y + 0.4, yaw, rz: -1.42 }, 'in'], [td + 0.4, { ...S.at(12, s.side * (s.hw - 2), 0.4), yaw: yaw + 0.5 * Math.sign(s.nx * s.tz - s.nz * s.tx || 1), rz: -1.5 }, 'out']]);
    const rot = (th, a, b) => { const c = Math.cos(th), q = Math.sin(th), u = a * c + b * q, v = -a * q + b * c; return { x: piv.x + s.nx * sg * u, z: piv.z + s.nz * sg * u, y: y + v }; }, red = V.clone(); red.color.set(0xb02c20); red.roughness = 0.62;
    // deitado, a boca vira para quem chega e fica um pouco para baixo
    const back = Math.atan2(-s.tz + s.nz * S.free * 0.5, -s.tx + s.nx * S.free * 0.5), rest = S.at(3, -S.free * 4, 0), K = [[t0, { ...rot(0, -w, H), yaw }]]; for (let k = 1; k <= 8; k++) { const th = 1.42 * (k / 8) ** 2; K.push([t0 + ((td - t0) * k) / 8, { ...rot(th, -w, H), yaw, rz: -th }]); }
    const end = { ...rest, y: S.road + R + 1.9 }, Z = td + 0.7; S.part(join([...staves, side, ...hoops, floor, P(new THREE.ConeGeometry(R * 1.12, 3.2, 20), 0xffffff, 0, 8, 0)]), red, K, { to: td });
    let y1 = back; while (y1 - yaw > Math.PI) y1 -= 6.2832; while (y1 - yaw < -Math.PI) y1 += 6.2832;
    S.part(join([...staves, side, ...hoops, floor]), red, [K[8], [Z, { ...end, yaw: y1, rz: -1.82, arc: 1.6 }, 'out']], { from: td }); S.part(P(new THREE.ConeGeometry(R * 1.12, 3.2, 20, 1, true), 0xffffff), red, [[td, rot(1.42, -w, H + 8)], [Z, { ...S.at(-6, -S.free * (s.hw + 1), 1.4), rx: 0.5, rz: 2.5, arc: 3 }, 'out']], { from: td });
    const mouth = { x: end.x + Math.cos(back) * 6.2, z: end.z + Math.sin(back) * 6.2, y: end.y - 3.6 }; S.flow(mouth, { x: end.x + Math.cos(back) * 14, z: end.z + Math.sin(back) * 14, y: S.road + 0.2 }, 1, 3.2, 5, Z);
    S.cover('planks', [0x8a3a2a, 0x9a7048, 0x7a4a34], { ...S.at(0, 0), y: S.road + 6 }, (r) => r.seed < 0.5, 0.9); S.cover('scrap', [RUST, 0xb02c20, 0x6a3028], { ...S.at(0, 0), y: S.road + 6 }, (r) => r.seed >= 0.5, 0.9);
    for (const [a, d, r] of [[0, 0, 15], [-13, 0, 13], [-27, 2, 11], [15, -2, 11], [-40, -1, 8], [27, 2, 7]]) { const q = S.at(a, d); S.spill(WATER, q.x, q.z, r, S.track.elevAt(s.s + a) + 0.1 + a * 0.0004); }
    S.on(td, (fx) => { for (const [a, d] of [[0, 0], [5, 5], [-5, -5], [8, -3], [-8, 4]]) { const q = S.at(a, d); EFX.splash(fx, q.x, q.z, 1.7, S.road); } });
  },
  // 4: vagoes marrons tombados com o grao saindo pela porta; a prancha do trem vira a rampa do desvio
  derail(S, s) {
    const X = 442, td = S.hit, hit = S.t0 + 0.1, y = S.road, V0 = 38, rail = (z) => Math.max(y, S.ground(X, z)) + 0.45, run = (z1, t1) => [[0, { x: X, z: z1 - V0 * t1, y: rail(z1 - V0 * t1), yaw: Math.PI / 2 }], [t1, { x: X, z: z1, y: y + 0.1, yaw: Math.PI / 2 }]];
    const add = (geo, m, z1, end, e = td - hit) => { const k = run(z1, hit); k.push([hit + e, { yaw: Math.PI / 2, ...end, arc: 0.9 }, 'out']); S.part(geo, m, k, { from: 0 }); }, BR = tint(0xa85038), BR2 = tint(0x96422c), open = () => join([boxcar(), ...[-1, 1].map((k) => P(box(2.9, 2.7, 0.1), 0x1c100a, 0, 2.95, k * 1.63))]);
    add(diesel(0xa82a20), V, -588, { x: 446, z: -566, y: S.ground(446, -566) + 0.4, yaw: 1.2, rz: -0.06, rx: 0.16 }, td - hit + 0.3);
    add(open(), BR, -603, { x: 443, z: -593, y: y + 1.5, yaw: 2.15, rx: 1.3 }); add(open(), BR2, -618, { x: 440.5, z: -607, y: y + 1.3, yaw: 1.1, rx: -1.2 });
    add(boxcar(), BR, -633, { x: 446, z: -622, y: S.ground(446, -622) + 0.4, yaw: 2, rx: 0.25, rz: 0.1 }); add(flat(), V, -648, { x: 440, z: -637, y: S.ground(440, -637) + 0.3, yaw: 1.3 }); add(boxcar(), BR2, -663, { x: 442, z: -652, y: S.ground(442, -652) + 0.4, yaw: 1.62 });
    const c = S.at(0, 0, 4); S.heap(grainMat(), [{ a: -5, d: 3, h: 2.8, r: 8 }, { a: -5, d: -5, h: 2.4, r: 7 }], { k: 0.72 }); S.cover('planks', [0x7a3020, 0x8a5a34, 0x5e4430], c, (r) => r.seed < 0.35, 0.75); S.cover('scrap', [0x8e3a26, 0x6a3a28, STEEL], c, (r) => r.seed > 0.8, 0.75);
    S.on(hit, (fx) => { for (let i = 0; i < 8; i++) fx.sparks(X + rnd(-2, 2), -603 + i * 3, 10, 0, 1, y); }); S.on(td, (fx) => { EFX.dustWall(fx, c.x, y, c.z, 16, DIRT, 44); fx.explosion(446, -570, 1.3, y); }); S.burns.push({ x: 449, y: y + 3, z: -561, fire: 0.8, smoke: 1.1 }, { x: 442, y: y + 2, z: -606, smoke: 0.6, dark: 0.5 });
  },
  bridge(S, s) {
    S.hit = s.dur;
    const n = 11, len = (s.sTo - s.sFrom) / n, T = S.track, td = s.dur, wood = 0xa87c50;
    for (let i = 0; i < n; i++) {
      const q = T.pointAt(s.sFrom + i * len), y = T.elevAt(s.sFrom + i * len), p = [], hw = s.hw; trussPanel(null, q, y, hw + 0.4, 0, (sx, sy, sz, a, h, b, c, rz = 0) => p.push(P(box(sx, sy, sz), c, a - len / 2, h, b, 0, 0, rz)));
      for (let k = 0; k < 8; k++) p.push(P(box(0.94, 0.34, hw * 2 + 0.8), k % 3 ? wood : 0x96693f, -3.5 + k, -0.14, 0)); p.push(P(box(len, 0.4, 0.5), DARK, 0, -0.6, -hw * 0.6), P(box(len, 0.4, 0.5), DARK, 0, -0.6, hw * 0.6));
      const x = q.x + (q.tx * len) / 2, z = q.z + (q.tz * len) / 2, d = Math.abs(i - 5), t0 = td - 0.55 + d * 0.13, sg = i < 5 ? -1 : 1, yaw = Math.atan2(q.tz, q.tx), edge = i === 0 || i === n - 1, h = hash(i, 7);
      S.part(join(p), V, [[t0 - 0.75, { x, y, z, yaw }], [t0, { x, y: y - (edge ? 0 : 1.6 - d * 0.25), z, yaw, rz: edge ? 0 : sg * 0.12 }, 'in'], edge ? [t0 + 0.7, { x: x + sg * -0.4, y: y - 3.4, z, yaw, rz: sg * 0.72, rx: (h - 0.5) * 0.12 }, 'in'] : [t0 + 0.95, { x: x + (h - 0.5) * 3, y: UPPER + (d > 3 ? 0.9 : -13), z: z + (h - 0.5) * 8, yaw: yaw + (h - 0.5) * 0.7, rz: d > 3 ? sg * 0.42 : (h - 0.5) * 0.5, rx: (hash(i, 9) - 0.5) * 0.4 }, 'in']]);
      if (!edge) S.on(t0 + 0.7, (fx) => { EFX.splash(fx, x, z, 1.5, UPPER); EFX.splash(fx, x, z + (i % 2 ? 7 : -7), 1, UPPER); });
    }
    S.part(join(Array.from({ length: 46 }, (_, k) => { const q = S.at((hash(k, 21) - 0.5) * 84, (hash(k, 22) - 0.5) * 40); return P(box(2 + hash(k, 23) * 4, 0.24, 0.5), k % 3 ? wood : 0x7a5636, q.x, UPPER + 0.08, q.z, (hash(k, 24) - 0.5) * 0.3, hash(k, 25) * 6, (hash(k, 26) - 0.5) * 0.12); })), V, [[0, { x: 0, y: 0, z: 0, yaw: 0 }]], { from: td + 0.3 });
    S.burns.push({ ...S.at(-45, 5, 1), smoke: 0.7, dark: 0.5 }, { ...S.at(45, -5, 1), smoke: 0.7, dark: 0.5 });
  },
  // 6: a boiada sai da estrada, arrebenta a cerca branca e some pasto adentro pela mesma abertura do desvio
  stampede(S, s) {
    const n = 34, sg = S.free, D = s.hw + 4, ga = 6, mats = ['longhorn', 'cowB', 'cow'].map((sp) => { const { mat, depth } = animalMaterial(sp), im = new THREE.InstancedMesh(animalGeo(sp).near, mat, n); im.count = 0; im.customDepthMaterial = depth; im.castShadow = im.receiveShadow = true; im.userData.noCull = true; im.boundingSphere = new THREE.Sphere(new THREE.Vector3(s.x, S.road, s.z), 170); S.group.add(im); return im; }), K = new THREE.Color();
    // de tras do gado, pela brecha (a = ga) e para a frente no pasto
    const herd = Array.from({ length: n }, (_, i) => { const h = hash(i, 1), g = hash(i, 2), e = hash(i, 4); return { i, p: [[-34 + g * 26, -sg * (s.hw + 6 + h * 14)], [ga + (h - 0.5) * 12, sg * D], [ga + 26 + e * 34, sg * (D + 6 + h * 16)]], t0: 0.05 + (1 - g) * 0.7, v: 20 + e * 5, im: mats[i % 3], slot: (i / 3) | 0, h }; });
    for (const o of herd) { const l = [0, 1].map((k) => Math.hypot(o.p[k + 1][0] - o.p[k][0], o.p[k + 1][1] - o.p[k][1])); o.l = l; o.im.setColorAt(o.slot, animalTint(o.i, 5, K)); o.im.count = Math.max(o.im.count, o.slot + 1); }
    S.idle = (dt, fx) => {
      if (S.still && (S.t < 0 || S.t > 14)) return; S.still = S.t < 0 || S.t > 14;
      for (const o of herd) {
        const go = S.t < 0 ? 0 : Math.max(0, (S.t - o.t0) * o.v), leg = go < o.l[0] ? 0 : 1, k = clamp((go - (leg ? o.l[0] : 0)) / o.l[leg]), A = o.p[leg], B = o.p[leg + 1], q = S.at(lerp(A[0], B[0], k), lerp(A[1], B[1], k)), run = go > 0 && !(leg && k >= 1), da = B[0] - A[0], dd = B[1] - A[1], dir = Math.atan2(s.tz * da + s.nz * dd, s.tx * da + s.nx * dd);
        o.im.setMatrixAt(o.slot, animalMatrix(M4, q.x, q.y, q.z, run ? dir : dir + (o.h - 0.5) * 3, 1.3, run ? APOSE.run : o.h < 0.5 ? APOSE.graze : APOSE.stand)); if (fx && run && Math.random() < dt * 6) fx.dust(q.x, q.z, DIRT, q.y);
      }
      for (const im of mats) im.instanceMatrix.needsUpdate = true;
    };
    const re = S.reset.bind(S); S.reset = () => { S.still = false; re(); };
    // cerca branca em pe: fazendaLife.js (quebra ao toque); aqui, so as tabuas do vao de 15 u voando quando a boiada sai
    S.begin = () => { S.track.stampeding = true; };
    const panel = () => [...[0.55, 1.05, 1.55].map((h) => P(box(3.1, 0.24, 0.12), WHITE, 0, h, 0)), P(box(0.26, 1.9, 0.26), WHITE, -1.5, 0.95, 0)], P0 = join(panel());
    const t0 = Math.min(...herd.map((o) => o.t0 + o.l[0] / o.v)); // o primeiro boi chega na cerca
    for (let k = -2; k <= 2; k++) { const a = ga + k * 3, q = S.at(a, sg * D), h = hash(k + 9, 3), e = S.at(a + (h - 0.5) * 9, sg * (D + 2 + h * 5), 0.12), t = t0 + Math.abs(k) * 0.09; S.part(P0, V, [[t, q], [t + 0.6, { ...e, yaw: S.yaw + (h - 0.5) * 2.4, rx: 1.5, arc: 1.2 }, 'out']], { from: 0 }); }
    S.hit = t0; S.on(t0, (fx) => { const q = S.at(ga, sg * D); EFX.dustWall(fx, q.x, q.y, q.z, 9, DIRT, 18); });
  },
  // 7: duas colheitadeiras de frente, plataformas enroscadas no meio da pista e fumaca cinza
  harvesters(S, s) {
    const td = S.hit, K = 1.6, cx = 5.8, g = combine(0x2f7a30, false).scale(K, K, K), head = header().translate(-cx, -0.9, 0).scale(K, K, K), dir = (e) => Math.atan2(-e * s.nz, -e * s.nx);
    for (const e of [-1, 1]) {
      const y0 = dir(e), nose = (d, a = 0) => S.at(e * (1.4 - 4.4 * a), e * (d - cx * K), 0.9 * K), [a, d, yw, rx, rz, h] = e > 0 ? [-1.2, 3, 0.24, 0.3, 0.3, 2.1] : [1.6, -3, -0.26, -0.32, 0.36, 2.5];
      S.part(g, V, [[0, { ...S.at(e * -3, e * 48), yaw: y0 }], [td, { ...S.at(e * 1.4, e * 12.4), yaw: y0 }], [td + 0.16, { ...S.at(e * 1.7, e * 11.6, 0.1), yaw: y0 + 0.1, rx: e * 0.04, rz: -0.07 }, 'out'], [td + 0.5, { ...S.at(e * 2, e * 12.1), yaw: y0 + 0.2, rx: e * 0.03, rz: 0.02 }, 'out']]); // freia de bico e assenta
      S.part(head, V, [[0, { ...nose(48, 1), yaw: y0 }], [td, { ...nose(12.4), yaw: y0 }], [td + 0.34, { ...S.at(a, d, h), yaw: y0 + yw, rx, rz, arc: 0.8 }, 'out'], [td + 0.5, { ...S.at(a, d, h - 0.25), yaw: y0 + yw, rx: rx * 0.9, rz: rz * 0.9 }, 'in']]); // a plataforma da propria maquina arranca e sobe na outra
    }
    const c = S.at(0, 0, 3); S.heap(soilMat(), [], { a0: -11, a1: 11, k: 0.42, grow: 0.3, t0: td }); S.cover('scrap', [0x2f7a30, 0x25692e, 0xe8c23a, IRON], c, (r) => r.seed < 0.5, 0.8); S.cover('planks', [0x2c3033, 0x2f8038, 0x4a4f52], c, (r) => r.seed >= 0.5, 0.75);
    S.on(td, (fx) => { EFX.dustWall(fx, c.x, S.road, c.z, 12, DRY); fx.sparks(c.x, c.z, 26, 0, 0, S.road + 1); }); S.burns.push({ ...S.at(0, 0, 3), smoke: 1.5, dark: 0.42 }, { ...S.at(1, 5, 5), smoke: 1, dark: 0.45 }, { ...S.at(0, -2, 1.6), fire: 0.5 });
    S.idle = (dt, fx) => { if (fx && S.t >= 0 && S.t < td) for (const e of [-1, 1]) { const q = S.at(e, e * lerp(48, 16, S.t / td)); fx.dust(q.x, q.z, DRY, q.y); } };
  },
  // 8: a carreta desvia, a roda de dentro perde o chao, tomba de lado, bate, desliza ate a beira e so ai a carga se solta
  haytruck(S, s) {
    const f = S.free, back = S.yaw + Math.PI, T0 = 0.95, T1 = 2.1, T2 = s.dur - 0.35, V0 = 27, V1 = 15, half = Math.PI / 2, hill = (x, k) => (x < 0 ? 0 : x > 1 ? 1 : x ** k), st = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
    S.hit = T1;
    // inclinacao: demora a sair do lugar, despenca, quica uma vez e assenta
    const roll = (t) => { if (t < T0) return 0.03 * Math.sin(t * 9) * clamp(t * 2); if (t < T1) { const u = (t - T0) / (T1 - T0); return half * (0.17 * st(u * 1.6) + 0.83 * hill(u, 3.4)); } const q = (t - T1) / 0.34; return half - (q < 1 ? 0.13 * 4 * q * (1 - q) : q < 1.6 ? 0.03 * Math.sin(((q - 1) / 0.6) * Math.PI) : 0); };
    const D1 = ((V1 + 2) * (T2 - T1)) / 2, along = (t) => (t < T0 ? V0 * t : t < T1 ? V0 * T0 + V0 * (t - T0) + ((V1 - V0) * (t - T0) ** 2) / (2 * (T1 - T0)) : V0 * T0 + ((V0 + V1) / 2) * (T1 - T0) + D1 * (1 - (1 - clamp((t - T1) / (T2 - T1))) ** 2)), A0 = along(T2) - 2;
    const HULL = [[0, 1.87], [0.4, 1.95], [2.1, 2.17], [4.7, 2]], low = (th) => Math.max(...HULL.flatMap(([y, z]) => [-(y * Math.cos(th) - z * Math.sin(th)), -(y * Math.cos(th) + z * Math.sin(th))])); // altura da origem para o canto mais baixo encostar no chao
    const lat = (t) => { const w = 1.9 * (1 - Math.cos(roll(t))); return -f * (3.4 + 1.1 * st((t - T0) / 0.8) + w + (s.hw - 8.4) * (1 - (1 - clamp((t - T1) / (T2 - T1))) ** 2)); };
    const yawT = (t) => back + f * (0.1 * st((t - 0.55) / 0.7) + 0.1 * st((t - T1) / (T2 - T1))), yawC = (t) => yawT(t) + f * (0.16 * st((t - 0.5) / 0.6) + 0.3 * st((t - T1 + 0.3) / (T2 - T1))), PIN = 1.62;
    const trailer = (t) => { const th = roll(t), q = S.at(A0 - along(t), lat(t)); return { x: q.x, z: q.z, y: S.road + low(th) + 0.03, yaw: yawT(t), rx: f * th }; };
    const local = (o, x, y, z) => { Q.setFromEuler(E.set(o.rx, -o.yaw, 0, 'YXZ')); return P3.set(x, y, z).applyQuaternion(Q); };
    const tractor = (t) => { const o = trailer(t), p = local(o, 0, PIN, 0).clone(), q = { yaw: yawC(t), rx: o.rx * (t < T1 ? 0.94 : 0.94 + 0.06 * st((t - T1) / 0.2)) }, v = local(q, -3.2, PIN, 0); return { ...q, x: o.x + p.x - v.x, y: o.y + p.y - v.y, z: o.z + p.z - v.z }; };
    const times = [0]; for (let t = 0.15; t < T2; t += t > T0 && t < T1 + 0.6 ? 0.04 : 0.12) times.push(t); times.push(T2);
    S.part(semi(), V, times.map((t) => [t, tractor(t)])); S.part(hayTrailer(), V, times.map((t) => [t, trailer(t)]));
    // sombra de contato enquanto a carreta esta alem do alcance da sombra do sol
    S.part(new THREE.PlaneGeometry(26, 4.8).rotateX(-Math.PI / 2).translate(-6.4 + 3.2, 0, 0), new THREE.MeshBasicMaterial({ color: 0x0c0e10, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), times.filter((t) => t <= T1).map((t) => { const q = trailer(t); return [t, { x: q.x, z: q.z, y: S.road + 0.07, yaw: q.yaw }]; }), { flat: true, to: T1 });
    // carga: dois por fileira embaixo e outra camada encaixada em cima; cada fardo da carreta e um dos que ficam na estrada
    const R = 1.25 * 1.32, load = []; for (let k = 0; k < 5; k++) for (const z of [-1, 1]) load.push([-1.2 - k * 3.34, HAY_DECK + R, z * 1.24, 0]); for (let k = 0; k < 4; k++) for (const z of [-1, 1]) load.push([-2.87 - k * 3.34, HAY_DECK + R * 2.72, z * 1.24, 1]);
    const free = s.rubble.filter((r) => ((r.x - S.p0.x) * s.nx + (r.z - S.p0.z) * s.nz) * f > 6 - s.hw), step = free.length / load.length, im = new THREE.InstancedMesh(roundBale().translate(0, -1.25, 0).scale(1.32, 1.32, 1.32), V, load.length), spin = new THREE.Quaternion(), q1 = new THREE.Quaternion(), AX = new THREE.Vector3(0, 0, 1), pos = new THREE.Vector3();
    im.castShadow = im.receiveShadow = true; im.userData.noCull = im.userData.noBatch = true; im.boundingSphere = new THREE.Sphere(new THREE.Vector3(s.x, S.road, s.z), 130); S.group.add(im);
    const bales = load.map(([x, y, z, top], i) => { im.setColorAt(i, C.set([0xe0b454, 0xd4a444, 0xe8c068][i % 3])); const r = free[Math.floor(i * step)], t0 = T1 + 0.05 + (top ? 0 : 0.16) + hash(i, 31) * 0.28, o = trailer(t0), p = local(o, x, y, z), a = { x: o.x + p.x, y: o.y + p.y, z: o.z + p.z }, q0 = Q.clone(), l = Math.hypot(r.x - a.x, r.z - a.z), g = Math.max(r.y, S.track.elevAt(s.s)) + R - 0.08; q1.setFromEuler(E.set(0, -Math.atan2(r.z - a.z, r.x - a.x), 0, 'YXZ')); return { x, y, z, t0, a, q0, q1: q1.clone(), to: r, l, g, dur: Math.min(s.dur - t0, 0.95 + hash(i, 32) * 0.4) }; });
    const pose = () => { bales.forEach((b, i) => {
      const t = Math.min(S.t, T2);
      if (S.t < b.t0) { const o = trailer(Math.max(0, t)); local(o, b.x, b.y, b.z); pos.set(o.x + P3.x, o.y + P3.y, o.z + P3.z); M4.compose(pos, Q, S3.setScalar(S.t < 0 ? 0 : 1)); }
      else { const u = clamp((S.t - b.t0) / b.dur), k = 1 - (1 - u) ** 2, fall = 0.42, y = u < fall ? lerp(b.a.y, b.g, (u / fall) ** 2) + Math.sin((Math.PI * u) / fall) * 0.7 : b.g + Math.abs(Math.sin(((u - fall) / (1 - fall)) * Math.PI * 2)) * 0.75 * (1 - u); // cai, quica duas vezes e para rolando
        spin.setFromAxisAngle(AX, (b.l * (1 - k)) / R); Q.copy(b.q0).slerp(b.q1, clamp(u / fall)).multiply(spin); M4.compose(pos.set(lerp(b.a.x, b.to.x, k), y, lerp(b.a.z, b.to.z, k)), Q, S3.setScalar(1)); }
      im.setMatrixAt(i, M4); }); im.instanceMatrix.needsUpdate = true; };
    let still = false; const re = S.reset.bind(S); S.reset = () => { still = false; re(); }; for (const p of S.parts) p.from ??= 0;
    S.heap(strawMat(), [], { k: 0.5, t0: T1 + 0.7, grow: 0.9, filter: (r) => free.includes(r) }); // palha solta em volta dos fardos
    S.idle = (dt, fx) => {
      const end = S.t < 0 || S.t > s.dur + 0.2; if (!(end && still)) pose(); still = end; if (!fx || S.t < 0) return;
      const o = trailer(Math.min(S.t, T2)), tail = local(o, -7 - Math.random() * 9, 0.5, f * 2), x = o.x + tail.x, z = o.z + tail.z;
      if (S.t > T0 && S.t < T1 && Math.random() < dt * 40) EFX.smoke(fx, x, S.road + 0.3, z, 0.35, 0.75); // pneu cantando
      if (S.t > T1 && S.t < T2) { if (Math.random() < dt * 60) fx.sparks(x, z, 3, 0, 0, S.road + 0.2); if (Math.random() < dt * 40) fx.dust(x, z, DRY, S.road); for (let n = dt * 90; n > 0; n--) if (Math.random() < n) fx.emit({ x: x + rnd(-3, 3), z: z + rnd(-3, 3), y: S.road + rnd(0.5, 4), vx: rnd(-3, 3) - s.tx * 4, vz: rnd(-3, 3) - s.tz * 4, vy: rnd(1, 5), g: 5, drag: 1.2, life: rnd(0.9, 1.8), s0: 0.3, s1: 0.22, c0: [0.9, 0.76, 0.4], a0: 1, a1: 0.2 }); }
    };
    S.on(T1, (fx) => { const q = S.at(A0 - along(T1) + 8, lat(T1) - f * 3); EFX.dustWall(fx, q.x, S.road, q.z, 13, DRY, 40); fx.sparks(q.x, q.z, 30, 0, 0, S.road + 0.5); });
  },
  // 9: cano enferrujado deitado na beira; o flange estoura e a agua cruza a estrada em arco; lama no meio, lados secos
  pipe(S, s) {
    MUD.map ||= speck('#5e432c', ['#7a5c3e', '#46301d', '#6b5038', '#8a6c4c'], 1400);
    const td = s.dur, sd = s.side, y = S.ground(s.x, s.z), e0 = S.at(0, sd * (s.hw + 2.5)), h = 2.1, yaw = Math.atan2(-s.nz * sd, -s.nx * sd), ST = 0x9a9690, RU = 0x7c4426, hit = td - 0.9; S.hit = hit; S.wet = hit + 0.45;
    S.part(join([P(cyl(0.95, 0.95, 24, 16).rotateZ(Math.PI / 2), ST, -13, h, 0), ...[-3.4, -9, -15, -21].map((x) => P(cyl(1.02, 1.02, 0.5, 16).rotateZ(Math.PI / 2), RU, x, h, 0)), ...[-6, -13, -20].flatMap((x) => [P(box(0.9, 1.6, 0.3), RU, x, 0.6, 1.0, -0.4), P(box(0.9, 1.6, 0.3), RU, x, 0.6, -1.0, 0.4), P(box(1.3, 0.3, 3.2), 0x8a847a, x, 0.05, 0)]),
      P(cyl(1.55, 1.55, 0.5, 16).rotateZ(Math.PI / 2), RU, -0.8, h, 0), ...Array.from({ length: 8 }, (_, k) => P(cyl(0.16, 0.16, 1, 6).rotateZ(Math.PI / 2), 0x4a2c1c, -0.7, h + Math.cos(k * 0.785) * 1.25, Math.sin(k * 0.785) * 1.25)), P(box(1.4, 2, 0.4), RU, -1.2, 0.8, 1.3, -0.35), P(box(1.4, 2, 0.4), RU, -1.2, 0.8, -1.3, 0.35)]), V, [[0, { ...e0, yaw }]]);
    S.part(join([P(cyl(1.55, 1.55, 0.5, 16).rotateZ(Math.PI / 2), RU, 0, 0, 0), P(new THREE.SphereGeometry(1, 12, 8).scale(0.6, 1, 1), RU, 0.4, 0, 0)]), V, [[hit, { ...e0, x: e0.x - s.nx * sd * -0.1, y: e0.y + h, yaw }], [td + 0.3, { ...S.at(9, sd * (s.hw + 1), 0.6), yaw: yaw + 1, rz: 1.2, arc: 6 }, 'in']]);
    S.flow({ x: e0.x, z: e0.z, y: e0.y + h }, S.at(1, -sd * s.hw * 0.7, 0.2), 6.5, 0.9, 3.4, hit);
    for (const p of S.track.sandPatches || []) S.spill(MUD, p.x, p.z, p.r * 0.95, S.track.elevAt(S.track.nearest(p.x, p.z, -1, S.track.newNear()).s) + 0.08); for (const [a, d, r] of [[0, -sd * 5, 5.5], [-9, -sd * 1.5, 3.4], [-17, 0, 3], [9, -sd * 2, 3.6], [-25, sd, 2.4]]) { const q = S.at(a, d); S.spill(WATER, q.x, q.z, r, q.y + 0.13); }
    S.on(hit, (fx) => { for (let i = 0; i < 3; i++) EFX.splash(fx, e0.x, e0.z, 1.2, y + 2); });
  },
  // 10: locomotiva vermelha e vagoes de grao no cruzamento com as cancelas baixas; a corrida contorna pelo patio
  freight(S, s) {
    S.hit = s.dur;
    const X = 442, td = s.dur, v = 30, end = td + s.pass, y = S.road, gy = (z) => Math.max(z > -618 && z < -582 ? y - 0.4 : 1, S.ground(X, z)) + 0.62, front = (t) => -613 + (t - td) * v, L0 = front(0), n = Math.floor(((end - td) * v - 14) / 15.4), cars = [diesel(0xa82a20), diesel(0xa82a20), ...Array.from({ length: n - 1 }, () => hopperCar())], col = [0xc8c0b0, 0xb4ac9e, 0xd4ccbc];
    const list = cars.map((g, k) => { const m = new THREE.Mesh(g, k > 1 ? tint(col[k % 3]) : V); m.castShadow = m.receiveShadow = true; m.userData.noBatch = true; m.rotation.y = -Math.PI / 2; S.group.add(m); return m; });
    // cancelas: braco listrado que desce sobre a pista dos dois lados do trilho
    const arm = join([...Array.from({ length: 12 }, (_, k) => P(box(0.26, 0.36, 1.05), k % 2 ? WHITE : 0xd02a20, 0, 0, 0.9 + k * 1.05)), P(box(0.5, 0.7, 1.8), 0x3a3f45, 0, 0, -0.9)]), arms = [[-9, 14.6, -1], [9, -14.6, 1]].map(([a, c, k]) => { const m = new THREE.Mesh(arm, V); m.position.set(X + a, S.ground(X + a, -600 + c) + 1.5, -600 + c); m.rotation.order = 'YXZ'; m.rotation.y = k < 0 ? Math.PI : 0; m.castShadow = true; m.userData.noBatch = m.userData.noCull = true; S.group.add(m); return m; });
    S.live = true; S.idle = (dt, fx) => {
      const f = S.t < 0 ? L0 : front(S.t), a = S.t < 0 ? 0 : clamp(S.t / 0.6) * (1 - clamp((S.t - end) / 1.2)); for (const m of arms) m.rotation.x = -1.4 * (1 - a);
      list.forEach((m, k) => { const z = f - 8 - k * 15.4; m.position.set(X, (gy(z - 5) + gy(z + 5)) / 2, z); m.visible = z < -232 && !S.gone; });
      if (S.t > end + 5) S.down = false; if (fx && f < -240 && !S.gone && Math.random() < dt * (S.t < 0 ? 3 : 12)) EFX.smoke(fx, X, gy(f - 8) + 6, f - 8, 0.6, 0.35);
    };
  },
};
export const FARM_KINDS = new Set(Object.keys(SCENE).filter((k) => k !== 'bridge'));
/** Cena da Fazenda para `site`; ao descarrilar, o trem que esperava na linha é o mesmo que tomba. */
export function farmScene(site, track, ground, list) {
  const S = new FarmScene(site, track, ground);
  if (site.kind === 'derail') S.begin = () => { const f = list.find((o) => o.site.kind === 'freight'); if (f) { f.gone = true; f.idle(0, null); } };
  return S;
}
