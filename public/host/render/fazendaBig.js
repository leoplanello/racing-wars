// Fazenda: as cinco destruições e os cinco acontecimentos sorteados (sim/bigactions.js). Cada cena é um conjunto de peças
// rígidas com poses marcadas no tempo (`keys`), para o que cai continuar reconhecível: o silo deita, o trem sai dos trilhos,
// as colheitadeiras se enroscam. O que bate na simulação são os círculos de `site.rubble`; `cover` desenha uma peça em cada um.
// Mesma interface de Structure (bigactions.js): group, t, down, start, advance, snapDown, reset.
import * as THREE from 'three';
import { box, cyl, P, join } from './rio.js';
import { animalGeo, animalMaterial, animalMatrix, animalTint, APOSE } from './animals.js';
import { boxcar, combine, diesel, hopperCar, roundBale, trussPanel, UPPER, wheels } from './fazenda.js';
import { hash } from '/sim/fazendaPlan.js';
import { EFX } from './bigactions.js';

const YEL = 0xf2c020, RED = 0xb8322a, WHITE = 0xf4f0e6, STEEL = 0xc4ccd2, IRON = 0x3a3f45, WOOD = 0x9a7048, DARK = 0x5e4430, GRAIN = 0xe4b440, EARTH = 0x6e4e30;
const V = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }), M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.4, side: THREE.DoubleSide });
const WATER = new THREE.MeshStandardMaterial({ color: 0x5a8a9a, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 });
const MUD = new THREE.MeshStandardMaterial({ color: 0x6e4e30, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), C = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const rnd = (a, b) => a + Math.random() * (b - a), lerp = (a, b, k) => a + (b - a) * k, clamp = (x) => Math.max(0, Math.min(1, x));
const EASE = { in: (k) => k * k, out: (k) => 1 - (1 - k) * (1 - k), lin: (k) => k };
const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);

// ---- peças que cobrem o entulho (raio 1)
const mound = () => ico(1.25, 2).scale(1, 0.62, 1), paint = (g, c) => P(g, c);
const COVER = {
  earth: () => [paint(mound(), 0xffffff), V], grain: () => [paint(mound().scale(1.25, 1, 1.25), 0xffffff), V],
  bale: () => [roundBale().translate(0, -1.25, 0).scale(0.8, 0.8, 0.8).translate(0, 0.9, 0), V],
  scrap: () => [join([P(box(1.7, 0.16, 1.1), 0xffffff, 0, 0.45, 0, 0.3, 0.2, 0.25), P(box(1.2, 0.9, 0.14), 0xffffff, 0.2, 0.6, 0.3, -0.5, 0.8, 0), P(box(1.6, 0.18, 0.18), IRON, 0, 0.9, -0.2, 0, 0.6, 0.5), P(box(0.7, 0.6, 0.6), 0xffffff, -0.5, 0.3, -0.5, 0.2, 0.5, 0.1), P(cyl(0.12, 0.12, 1.7, 6), IRON, 0.2, 0.7, 0.1, 1.1, 0.3, 0.6)]), M],
  planks: () => [join(Array.from({ length: 7 }, (_, k) => P(box(1.9, 0.14, 0.34), k % 3 ? 0xffffff : 0xd0c0b0, (k % 3 - 1) * 0.2, 0.2 + k * 0.17, (k % 4 - 1.5) * 0.35, (k % 2 - 0.5) * 0.4, k * 0.9, (k % 3 - 1) * 0.3))), V],
};

class FarmScene {
  constructor(site, track, ground) {
    Object.assign(this, { site, track, ground, t: -1, down: false, clock: hash(site.i, 3) * 9, parts: [], covers: [], marks: [], burns: [], done: new Set() });
    this.group = new THREE.Group(); this.group.name = 'big-' + site.kind;
    this.yaw = Math.atan2(site.tz, site.tx); this.p0 = track.pointAt(site.s); this.road = track.elevAt(site.s);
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
  on(t, fn) { (this.cues ||= []).push([t, fn]); }

  place(t) {
    const td = this.site.dur;
    for (const p of this.parts) {
      const K = p.keys; let i = 0; while (i < K.length - 1 && t >= K[i + 1][0]) i++;
      const a = K[i], b = K[Math.min(K.length - 1, i + 1)], k = b === a ? 0 : EASE[b[2]](clamp((t - a[0]) / (b[0] - a[0]))), q = a[1], r = b[1];
      p.m.position.set(lerp(q.x, r.x, k), lerp(q.y, r.y, k) + (b[1].arc || 0) * Math.sin(Math.PI * k), lerp(q.z, r.z, k)); p.m.rotation.set(lerp(q.rx, r.rx, k), -lerp(q.yaw, r.yaw, k), lerp(q.rz, r.rz, k)); p.m.scale.setScalar(lerp(q.s, r.s, k));
      p.m.visible = t >= (p.from ?? -Infinity) && t < (p.to ?? Infinity);
    }
    for (const c of this.covers) {
      const vis = t > td - 0.75; if (!vis && c.off) continue; if (c.set && t > td + 0.5) continue; c.off = !vis; c.set = t > td + 0.5;
      c.list.forEach((q, i) => { const k = clamp((t - (td - 0.75) - q.d * 0.5) / 0.62), e = EASE.out(k); c.im.setMatrixAt(i, k <= 0 ? ZERO : M4.compose(P3.set(lerp(c.src.x, q.x, e), lerp(c.src.y, q.y, e) + Math.sin(Math.PI * k) * 5, lerp(c.src.z, q.z, e)), Q.setFromEuler(E.set((1 - k) * 4, q.yaw, (1 - k) * 3)), S3.setScalar(q.s * (0.4 + 0.6 * k)))); }); c.im.instanceMatrix.needsUpdate = true;
    }
    for (const q of this.marks) { const k = clamp((t - td + 0.3) / 2.2); q.m.visible = k > 0; q.m.scale.setScalar(Math.max(0.01, q.r * EASE.out(k))); }
  }
  reset() { this.t = -1; this.down = false; this.done.clear(); for (const c of this.covers) c.off = c.set = false; this.place(-1); this.idle?.(0, null); }
  start(elapsed = 0) { if (this.t >= 0) return; this.begin?.(); this.t = 0; if (elapsed >= this.site.dur) this.snapDown(elapsed); else if (elapsed > 0) this.advance(elapsed, null); }
  snapDown(t = 99) { if (this.t < 0) this.begin?.(); this.t = t; this.down = true; (this.cues || []).forEach((_, i) => this.done.add(i)); for (const c of this.covers) c.off = c.set = false; this.place(t); this.idle?.(0, null); }
  advance(dt, ctx) {
    this.clock += dt; const fx = ctx?.fx, was = this.t;
    if (was < 0) { this.idle?.(dt, fx); return null; }
    this.t += dt; if (this.t < this.site.dur + 4 || this.live) this.place(this.t);
    (this.cues || []).forEach(([t, fn], i) => { if (this.t >= t && !this.done.has(i)) { this.done.add(i); if (fx) fn(fx); } });
    const out = []; if (!this.down && this.t >= this.site.dur) { this.down = true; out.push({ type: 'collapse' }); }
    if (fx && this.down) for (const b of this.burns) { const w = this.t < 14 ? 1 : 0.45; if (b.fire && Math.random() < dt * 24 * w) EFX.fire(fx, b.x, b.y, b.z, b.fire); if (b.smoke && Math.random() < dt * 5 * w) EFX.smoke(fx, b.x, b.y + 1.5, b.z, b.smoke, b.dark ?? 0.2); if (b.jet && Math.random() < dt * 34) spray(fx, b); }
    this.idle?.(dt, fx);
    return out;
  }
}
const spray = (fx, b) => { for (let i = 0; i < 2; i++) { const a = rnd(0, 6.28); fx.emit({ x: b.x, z: b.z, y: b.y, vx: Math.cos(a) * rnd(1, 5) + (b.vx || 0), vz: Math.sin(a) * rnd(1, 5) + (b.vz || 0), vy: rnd(0.75, 1) * b.jet, g: 22, life: rnd(1, 1.5), s0: 1.3, s1: 2.8, c0: [0.86, 0.94, 1], a0: 0.75, a1: 0 }); } };
const DIRT = [0.62, 0.5, 0.34], DRY = [0.82, 0.7, 0.42];

// ------------------------------------------------------------------ cenas
const planeParts = () => ({
  body: join([P(cyl(0.95, 0.8, 6.6, 12).rotateZ(Math.PI / 2), YEL, 0.8, 0, 0), P(cyl(0.78, 0.35, 4, 10).rotateZ(Math.PI / 2), YEL, -4.2, 0.15, 0), P(cyl(1.02, 1.02, 1.1, 12).rotateZ(Math.PI / 2), IRON, 4.2, 0, 0), P(box(1.8, 1, 1.1), 0x2a3c48, 0.2, 1, 0), P(box(5.4, 0.3, 1.98), 0x2f6fae, 0.6, -0.1, 0), P(box(0.12, 4.2, 0.34), 0x1d1f22, 4.9, 0, 0, 0, 0, 0), ...[-1, 1].flatMap((s) => [P(cyl(0.5, 0.5, 0.3, 12).rotateX(Math.PI / 2), 0x1b1c1f, 1.6, -1.7, s * 1.3), P(box(0.14, 1.3, 0.14), IRON, 1.6, -1.2, s * 0.9, s * 0.5)])]),
  wing: (s) => join([P(box(2.3, 0.22, 7.2), YEL, 0, 0, s * 3.6), P(box(2.34, 0.24, 1.2), 0x2f6fae, 0, 0, s * 6.4), P(box(0.12, 0.12, 6.2), 0xd8dcde, -1.3, -0.3, s * 3.6)]),
  tail: join([P(box(1.4, 0.16, 4.6), YEL, 0, 0, 0), P(box(1.5, 2.1, 0.18), YEL, -0.1, 1, 0), P(box(1.52, 0.6, 0.2), 0x2f6fae, -0.1, 1.7, 0)]),
});
const flat = (w = 13) => join([P(box(w, 0.5, 3), 0x8a5a34, 0, 1.6, 0), P(box(w - 0.6, 0.5, 2.4), IRON, 0, 1.1, 0), ...[-4.4, 4.4].flatMap((x) => [-0.9, 0.9].flatMap((d) => [-1, 1].map((z) => P(cyl(0.5, 0.5, 0.24, 12).rotateX(Math.PI / 2), 0x25272a, x + d, 0.5, z))))]);
const tint = (c) => { const m = V.clone(); m.color.set(c); return m; };

const SCENE = {
  plane(S, s) {
    const G = planeParts(), td = s.dur, c = S.at(-46, s.side * 46), end = S.at(0, 0, 1.6);
    const parts = [[G.body, 0, 0, 0, S.at(-4.5, 1, 2.7), { rz: -0.14, rx: 0.3, yaw: S.yaw + 1.15 }], [G.wing(-1), 0.6, 0.35, -0.6, S.at(-5, -8, 2.2), { rx: 0.25, rz: 0.3, yaw: S.yaw - 0.4 }], [G.wing(1), 0.6, 0.35, 0.6, S.at(-3, 9, 2.4), { rx: -0.3, rz: -0.35, yaw: S.yaw + 1.1 }], [G.tail, -5.8, 0.4, 0, S.at(3, 5, 3.2), { rz: 0.4, rx: 0.4, yaw: S.yaw + 2 }]].map(([g, x, y, z, to, q]) => ({ off: [x, y, z], p: S.part(g, M, [[0, { ...to, ...q }]]) }));
    let from = null;
    const pose = (x, y, z, yaw, pitch, roll) => { E.set(roll, -yaw, pitch, 'YXZ'); Q.setFromEuler(E); for (const { off, p } of parts) { P3.set(...off).applyQuaternion(Q); p.m.position.set(x + P3.x, y + P3.y, z + P3.z); p.m.quaternion.copy(Q); p.m.visible = true; } };
    const orbit = (k) => { const a = k * 0.42; return [c.x + Math.cos(a) * 95, S.road + 40 + Math.sin(k * 0.7) * 4, c.z + Math.sin(a) * 95, a + Math.PI / 2, 0, 0.42]; };
    S.begin = () => { from = orbit(S.clock); };
    S.idle = (dt, fx) => {
      if (S.t < 0) { const o = orbit(S.clock); pose(...o); if (fx && Math.sin(S.clock * 0.5) > 0.3 && Math.random() < dt * 14) fx.emit({ x: o[0], y: o[1] - 1, z: o[2], vx: rnd(-1, 1), vz: rnd(-1, 1), vy: -4, life: 1.8, s0: 1.5, s1: 6, c0: [0.95, 0.96, 0.9], a0: 0.3, a1: 0, drag: 0.6 }); return; }
      if (S.t >= td) return; const k = S.t / td, q = 1 - k, b = S.at(-95, 6), by = S.road + 24, w = [q * q, 2 * q * k, k * k], x = from[0] * w[0] + b.x * w[1] + end.x * w[2], y = from[1] * w[0] + by * w[1] + end.y * w[2], z = from[2] * w[0] + b.z * w[1] + end.z * w[2];
      const vx = 2 * q * (b.x - from[0]) + 2 * k * (end.x - b.x), vy = 2 * q * (by - from[1]) + 2 * k * (end.y - by), vz = 2 * q * (b.z - from[2]) + 2 * k * (end.z - b.z); pose(x, y, z, Math.atan2(vz, vx), Math.atan2(vy, Math.hypot(vx, vz)), Math.sin(k * 14) * 0.4 * k); if (fx) EFX.smoke(fx, x, y, z, 0.7, 0.16);
    };
    S.cover('scrap', [YEL, YEL, 0x2f6fae, STEEL], end, (r) => r.seed < 0.42); S.cover('earth', [EARTH, 0x5a3f28, 0x7a5836], end, (r) => r.seed >= 0.42);
    S.on(td, (fx) => { fx.explosion(end.x, end.z, 2.4, S.road); EFX.dustWall(fx, end.x, S.road, end.z, 14, DIRT); fx.scorch(end.x, end.z, 11, S.road + 0.06); });
    S.burns.push({ ...S.at(-4, 6, 3.4), fire: 1.5, smoke: 1.3 }, { ...S.at(4, 6, 1.4), fire: 0.9, smoke: 0.8 }, { ...S.at(-3, -6, 1.2), fire: 0.8 });
  },
  grain(S, s) {
    const R = 5.6, H = 21, td = s.dur, t0 = 0.45 + 0.64, foot = { x: s.x, z: s.z, y: S.ground(s.x, s.z) }, sg = -s.side, yaw = Math.atan2(s.nz * sg, s.nx * sg), piv = { x: s.x + s.nx * sg * R, z: s.z + s.nz * sg * R, y: foot.y + 2 };
    const geo = join([P(cyl(R, R, H, 24), 0xdfe5e8, -R, H / 2, 0), ...Array.from({ length: 10 }, (_, k) => P(cyl(R * 1.012, R * 1.012, 0.24, 24), 0xa8b0b6, -R, 1 + k * 2.1, 0)), P(new THREE.ConeGeometry(R * 1.06, 3.4, 24), 0xc8d0d6, -R, H + 1.7, 0), P(cyl(0.9, 0.9, 0.9, 10), 0x9aa4aa, -R, H + 3.4, 0), ...Array.from({ length: 12 }, (_, k) => P(box(0.9, 0.1, 0.1), IRON, 0.12, 1 + k * 1.6, 0)), P(box(0.1, H, 0.08), IRON, 0.14, H / 2, -0.45), P(box(0.1, H, 0.08), IRON, 0.14, H / 2, 0.45), P(box(0.06, 5, 5.6), RED, 0.03, H * 0.68, 0), P(box(0.1, 1.3, 4.4), WHITE, 0.06, H * 0.68, 0)]);
    S.part(geo, M, [[t0, { ...piv, yaw }], [td, { ...piv, y: foot.y + 0.9, yaw, rz: -1.5 }, 'in'], [td + 0.22, { ...piv, y: foot.y + 0.9, yaw, rz: -1.43 }, 'out'], [td + 0.5, { ...piv, y: foot.y + 0.9, yaw, rz: -1.5 }, 'in']]);
    S.part(join([P(cyl(R + 0.7, R + 0.9, 2, 20), 0xb0aaa0, 0, 1, 0), ...[0, 1, 2, 3, 4, 5].map((k) => P(box(0.5, 1.5, 0.5), IRON, Math.cos(k * 1.047) * R, 2, Math.sin(k * 1.047) * R))]), V, [[0, { ...foot, y: foot.y - 0.6 }]]);
    const c = S.at(0, 0, 6); S.cover('grain', [GRAIN, 0xe0ac38, 0xeec054], c); S.spill(new THREE.MeshStandardMaterial({ color: 0xd8a838, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), S.p0.x, S.p0.z, S.site.hw + 5, S.road + 0.07);
    S.on(td, (fx) => { for (let i = -2; i <= 2; i++) { const q = S.at(0, i * 5); EFX.dustWall(fx, q.x, S.road, q.z, 8, DRY, 14); } for (let i = 0; i < 40; i++) fx.emit({ x: c.x + rnd(-9, 9), z: c.z + rnd(-9, 9), y: S.road + rnd(1, 5), vx: rnd(-9, 9), vz: rnd(-9, 9), vy: rnd(4, 13), g: 20, life: rnd(0.8, 1.5), s0: 0.7, s1: 0.4, c0: [0.95, 0.75, 0.28], a0: 1, a1: 0.4 }); });
    S.idle = (dt, fx) => { if (fx && S.down && S.t < 30 && Math.random() < dt * 4) { const q = S.at(rnd(-6, 6), rnd(-12, 12), 2); fx.dust(q.x, q.z, DRY, q.y); } };
  },
  watertower(S, s) {
    const H = 19, R = 4.6, td = s.dur, t0 = (s.lead ?? 0.45) + 0.96, y = S.ground(s.x, s.z), sg = -s.side, yaw = Math.atan2(s.nz * sg, s.nx * sg), w = 3.6, piv = { x: s.x + s.nx * sg * w, z: s.z + s.nz * sg * w, y };
    const legs = [], tank = [P(cyl(R, R, 6.4, 20), 0xffffff, 0, 3.2, 0), P(new THREE.ConeGeometry(R * 1.12, 3.2, 20), 0xffffff, 0, 8, 0), P(cyl(R, 1.2, 1.8, 20), 0xe0d8d0, 0, -0.9, 0), ...[0.3, 3.2, 6.1].map((q) => P(cyl(R * 1.015, R * 1.015, 0.26, 20), 0xd0a8a0, 0, q, 0))];
    for (const a of [-1, 1]) for (const b of [-1, 1]) legs.push(P(cyl(0.28, 0.34, H, 7), 0x8a3028, -w + a * w * 0.86, H / 2, b * w * 0.86, b * -0.045, 0, a * 0.045));
    for (let q = 3; q < H; q += 5) for (const a of [-1, 1]) legs.push(P(box(w * 1.8, 0.2, 0.2), 0x8a3028, -w, q, a * w * 0.85), P(box(0.2, 0.2, w * 1.8), 0x8a3028, -w + a * w * 0.85, q, 0), P(box(w * 2.3, 0.13, 0.13), STEEL, -w, q + 2.5, a * w * 0.85, 0, 0, 0.75), P(box(w * 2.3, 0.13, 0.13), STEEL, -w, q + 2.5, a * w * 0.85, 0, 0, -0.75));
    legs.push(P(cyl(0.5, 0.5, H, 8), STEEL, -w, H / 2, 0), P(cyl(R + 0.9, R + 0.9, 0.3, 20), 0x7a4a34, -w, H, 0));
    S.part(join(legs), M, [[t0, { ...piv, yaw }], [td, { ...piv, y: y + 0.5, yaw, rz: -1.5 }, 'in'], [td + 0.4, { ...piv, y: y + 0.6, yaw, rz: -1.52 }]]);
    const rot = (th, a, b) => { const c = Math.cos(th), q = Math.sin(th), u = a * c + b * q, v = -a * q + b * c; return { x: piv.x + s.nx * sg * u, z: piv.z + s.nz * sg * u, y: y + v }; }, red = M.clone(); red.color.set(0xc2362a); red.metalness = 0.15; red.roughness = 0.55;
    const K = [[t0, { ...rot(0, -w, H), yaw }]]; for (let k = 1; k <= 8; k++) { const th = 1.42 * (k / 8) ** 2; K.push([t0 + ((td - t0) * k) / 8, { ...rot(th, -w, H), yaw, rz: -th }]); } const c = S.at(0, 0), rest = S.at(-1, -s.side * 7, 3.6);
    K.push([td + 0.7, { ...rest, yaw: yaw + 0.5, rz: -1.75, rx: 0.3, arc: 1.4 }, 'out']); S.part(join(tank), red, K);
    S.cover('planks', [0xa85a44, 0x9a7048, 0x8a5a3c], { ...c, y: S.road + 6 }, (r) => r.seed < 0.5); S.cover('scrap', [0xc2362a, 0xc2362a, STEEL], { ...c, y: S.road + 6 }, (r) => r.seed >= 0.5);
    for (const [a, d, r] of [[0, 0, 15], [16, 3, 11], [-15, -3, 12], [27, -2, 7], [-27, 4, 6]]) { const q = S.at(a, d); S.spill(WATER, q.x, q.z, r, S.track.elevAt(s.s + a) + 0.1 + a * 0.0004); }
    S.on(td, (fx) => { for (const [a, d] of [[0, 0], [5, 5], [-5, -5], [8, -3], [-8, 4]]) { const q = S.at(a, d); EFX.splash(fx, q.x, q.z, 1.7, S.road); } }); S.burns.push({ ...S.at(2, s.side * 9, 2), jet: 7, vx: s.nx * -s.side * 3, vz: s.nz * -s.side * 3 });
  },
  derail(S, s) {
    const X = 442, td = s.dur, y = S.road, V0 = 38, rail = (z) => Math.max(y, S.ground(X, z)) + 0.45, run = (z1, t1) => [[0, { x: X, z: z1 - V0 * t1, y: rail(z1 - V0 * t1), yaw: Math.PI / 2 }], [t1, { x: X, z: z1, y: y + 0.1, yaw: Math.PI / 2 }]];
    const add = (geo, m, z1, t1, end, e = 0.8) => { const k = run(z1, t1); k.push([t1 + e, { yaw: Math.PI / 2, ...end, arc: 0.9 }, 'out']); S.part(geo, m, k, { from: 0 }); };
    add(diesel(), V, -588, td - 0.75, { x: 446, z: -566, y: S.ground(446, -566) + 0.4, yaw: 1.2, rz: -0.06, rx: 0.16 }, 1.1);
    add(boxcar(), tint(0xa8482c), -603, td - 0.75, { x: 443, z: -593, y: y + 1.5, yaw: 2.15, rx: 1.45 }); add(hopperCar(), tint(0xb8862e), -618, td - 0.75, { x: 440.5, z: -606.5, y: y + 1.3, yaw: 0.95, rx: -1.35 });
    add(boxcar(), tint(0x4a6a7a), -633, td - 0.75, { x: 446, z: -622, y: S.ground(446, -622) + 0.4, yaw: 2, rx: 0.25, rz: 0.1 }); add(flat(), V, -648, td - 0.75, { x: 440, z: -637, y: S.ground(440, -637) + 0.3, yaw: 1.3 }); add(hopperCar(), tint(0x7a3a28), -663, td - 0.75, { x: 442, z: -652, y: S.ground(442, -652) + 0.4, yaw: 1.62 });
    const c = S.at(0, 0, 4); S.cover('grain', [GRAIN, 0xe0ac38], c, (r) => r.seed < 0.4, 0.86); S.cover('scrap', [0xa8482c, 0xb8862e, STEEL], c, (r) => r.seed >= 0.4 && r.seed < 0.75); S.cover('planks', [0x8a5a34, 0x9a7048], c, (r) => r.seed >= 0.75);
    S.on(td - 0.75, (fx) => { for (let i = 0; i < 8; i++) fx.sparks(X + rnd(-2, 2), -603 + i * 3, 10, 0, 1, y); }); S.on(td, (fx) => { EFX.dustWall(fx, c.x, y, c.z, 16, DIRT, 44); fx.explosion(446, -570, 1.3, y); }); S.burns.push({ x: 449, y: y + 3, z: -561, fire: 0.8, smoke: 1.1 }, { x: 442, y: y + 2, z: -606, smoke: 0.6, dark: 0.5 });
  },
  bridge(S, s) {
    const n = 11, len = (s.sTo - s.sFrom) / n, T = S.track, td = s.dur, wood = 0xa87c50;
    for (let i = 0; i < n; i++) {
      const q = T.pointAt(s.sFrom + i * len), y = T.elevAt(s.sFrom + i * len), p = [], hw = s.hw; trussPanel(null, q, y, hw + 0.4, 0, (sx, sy, sz, a, h, b, c, rz = 0) => p.push(P(box(sx, sy, sz), c, a - len / 2, h, b, 0, 0, rz)));
      for (let k = 0; k < 8; k++) p.push(P(box(0.94, 0.34, hw * 2 + 0.8), k % 3 ? wood : 0x96693f, -3.5 + k, -0.14, 0)); p.push(P(box(len, 0.4, 0.5), DARK, 0, -0.6, -hw * 0.6), P(box(len, 0.4, 0.5), DARK, 0, -0.6, hw * 0.6));
      const x = q.x + (q.tx * len) / 2, z = q.z + (q.tz * len) / 2, d = Math.abs(i - 5), t0 = td - 0.55 + d * 0.13, sg = i < 5 ? -1 : 1, yaw = Math.atan2(q.tz, q.tx), edge = i === 0 || i === n - 1, h = hash(i, 7);
      S.part(join(p), V, [[t0 - 0.75, { x, y, z, yaw }], [t0, { x, y: y - (edge ? 0 : 1.6 - d * 0.25), z, yaw, rz: edge ? 0 : sg * 0.12 }, 'in'], edge ? [t0 + 0.7, { x: x + sg * -0.4, y: y - 3.4, z, yaw, rz: sg * 0.72, rx: (h - 0.5) * 0.12 }, 'in'] : [t0 + 0.95, { x: x + (h - 0.5) * 3, y: -0.6 - h * 1.8, z: z + (h - 0.5) * 8, yaw: yaw + (h - 0.5) * 0.7, rz: (h - 0.5) * 1.1, rx: (hash(i, 9) - 0.5) * 1.5 }, 'in']]);
      if (!edge) S.on(t0 + 0.7, (fx) => { EFX.splash(fx, x, z, 1.5, UPPER); EFX.splash(fx, x, z + (i % 2 ? 7 : -7), 1, UPPER); });
    }
    S.burns.push({ ...S.at(-45, 5, 1), smoke: 0.7, dark: 0.5 }, { ...S.at(45, -5, 1), smoke: 0.7, dark: 0.5 });
  },
  stampede(S, s) {
    const n = 34, sg = s.side, mats = ['longhorn', 'cowB', 'cow'].map((sp) => { const { mat, depth } = animalMaterial(sp), im = new THREE.InstancedMesh(animalGeo(sp).near, mat, n); im.count = 0; im.customDepthMaterial = depth; im.castShadow = im.receiveShadow = true; im.userData.noCull = true; im.boundingSphere = new THREE.Sphere(new THREE.Vector3(s.x, S.road, s.z), 140); S.group.add(im); return im; }), K = new THREE.Color();
    const herd = Array.from({ length: n }, (_, i) => { const h = hash(i, 1), g = hash(i, 2), e = hash(i, 4), a0 = (h - 0.5) * 38, d0 = sg * (S.site.hw + 9 + g * 24), a1 = a0 * 0.8 + (e - 0.5) * 16 + 12, d1 = -sg * (S.site.hw + 12 + g * 26 + e * 10); return { i, a0, d0, a1, d1, t0: 0.15 + g * 0.9, v: 17 + e * 5, im: mats[i % 3], slot: (i / 3) | 0, h }; });
    herd.forEach((o) => { o.im.setColorAt(o.slot, animalTint(o.i, 5, K)); o.im.count = Math.max(o.im.count, o.slot + 1); });
    S.idle = (dt, fx) => { // correm pela cerca aberta, atravessam e param do outro lado
      if (S.still && (S.t < 0 || S.t > 12)) return; S.still = S.t < 0 || S.t > 12;
      for (const o of herd) { const len = Math.hypot(o.a1 - o.a0, o.d1 - o.d0), k = S.t < 0 ? 0 : clamp(((S.t - o.t0) * o.v) / len), q = S.at(lerp(o.a0, o.a1, k), lerp(o.d0, o.d1, k)), run = k > 0 && k < 1, dir = Math.atan2(s.tz * (o.a1 - o.a0) + s.nz * (o.d1 - o.d0), s.tx * (o.a1 - o.a0) + s.nx * (o.d1 - o.d0)); o.im.setMatrixAt(o.slot, animalMatrix(M4, q.x, q.y, q.z, run ? dir : dir + (o.h - 0.5) * 3, 1.25, run ? APOSE.run : o.h < 0.5 ? APOSE.graze : APOSE.stand)); if (fx && run && Math.random() < dt * 5) fx.dust(q.x, q.z, DIRT, q.y); }
      for (const im of mats) im.instanceMatrix.needsUpdate = true;
    };
    const re = S.reset.bind(S); S.reset = () => { S.still = false; re(); };
    // cerca arrebentada dos dois lados
    for (const e of [-1, 1]) S.part(join(Array.from({ length: 11 }, (_, k) => P(box(2.6, 0.2, 0.14), k % 2 ? WHITE : 0xe0dccf, (k - 5) * 2.3, 0.2 + (k % 3) * 0.3, (k % 4 - 1.5) * 0.7, 0.2 * (k % 3), (k % 5 - 2) * 0.35, (k % 3 - 1) * 0.4))), V, [[0, S.at(0, e * (S.site.hw + 3.6), 0.1)]], { from: 0.8 });
  },
  harvesters(S, s) {
    const td = s.dur, g = combine().scale(1.32, 1.32, 1.32), dir = (e) => Math.atan2(-e * s.nz, -e * s.nx);
    for (const e of [-1, 1]) S.part(g, e > 0 ? V : tint(0xffe0c0), [[0, { ...S.at(e * -3, e * 44), yaw: dir(e) }], [td - 0.1, { ...S.at(e * 1.2, e * 10.2), yaw: dir(e) + 0.12 }, 'lin'], [td + 0.15, { ...S.at(e * 1.6, e * 8.6, 0.25), yaw: dir(e) + 0.3, rx: e * 0.05, rz: 0.05 }, 'out']]);
    const c = S.at(0, 0, 3); S.cover('bale', [0xe0b850, 0xd2a844], c, (r) => r.seed < 0.45, 0.92); S.cover('earth', [0xd8b050, 0xc89c40, 0x8a6a3c], c, (r) => r.seed >= 0.45, 0.8);
    S.on(td, (fx) => { EFX.dustWall(fx, c.x, S.road, c.z, 12, DRY); fx.sparks(c.x, c.z, 26, 0, 0, S.road + 1); }); S.burns.push({ ...S.at(1, 11, 5.5), smoke: 1.1, dark: 0.3 }, { ...S.at(-1, -11, 5.5), smoke: 1.1, dark: 0.3 }, { ...S.at(0, 1, 2), fire: 0.6 });
    S.idle = (dt, fx) => { if (fx && S.t >= 0 && !S.down) for (const e of [-1, 1]) { const q = S.at(e, e * lerp(46, 14, S.t / td)); fx.dust(q.x, q.z, DRY, q.y); } };
  },
  haytruck(S, s) {
    const td = s.dur;
    const geo = join([P(box(2.6, 2.9, 2.7), 0xc42c22, 5.6, 2.3, 0), P(box(2.2, 1.7, 2.5), 0xc42c22, 7.8, 1.7, 0), P(box(1.2, 1.1, 2.74), 0x26343f, 6, 3, 0), P(box(0.12, 1.1, 2.3), 0x26343f, 6.95, 3, 0), P(box(0.2, 1, 2), STEEL, 8.95, 1.6, 0), P(box(13, 0.45, 2.7), DARK, -2, 1.2, 0), P(cyl(0.14, 0.14, 3, 8), STEEL, 4.3, 3.6, 1.2), P(cyl(0.14, 0.14, 3, 8), STEEL, 4.3, 3.6, -1.2), ...wheels([-7, -5.4, 3.6, 7.6], 1.2, 0.62, 0.4)]);
    const end = S.at(-6.4, -1, 1.5), y1 = S.yaw + 1.05;
    const key = [[0, { ...S.at(92, -4, 0.05), yaw: S.yaw + Math.PI }], [td - 0.8, { ...S.at(17, -4, 0.05), yaw: S.yaw + Math.PI - 0.2 }], [td, { ...end, yaw: y1 + 0.5, rx: 1.3, arc: 0.8 }, 'in'], [td + 0.35, { ...end, yaw: y1 + 0.35, rx: 1.48 }, 'out']];
    S.part(geo, V, key, { from: 0 }); S.part(join(Array.from({ length: 10 }, (_, k) => roundBale().scale(1, 1, 1.25).translate(-7 + (k % 5) * 2.5, 1.4 + Math.floor(k / 5) * 2.15, 0))), tint(0xe6c060), key.slice(0, 3), { from: 0, to: td - 0.25 });
    S.cover('bale', [0xe6c060, 0xdab04c, 0xeccb70], { ...S.at(4, -3), y: S.road + 4 }, (r) => r.row > 0 || Math.abs((r.x - S.p0.x) * s.nx + (r.z - S.p0.z) * s.nz) > 9, 1.02);
    S.on(td, (fx) => { EFX.dustWall(fx, end.x, S.road, end.z, 13, DRY, 40); }); S.burns.push({ ...S.at(2, 6, 2), smoke: 0.7, dark: 0.45 });
  },
  pipe(S, s) {
    const td = s.dur, y = S.ground(s.x, s.z), sg = -s.side, yaw = Math.atan2(s.nz * sg, s.nx * sg);
    S.part(join([P(cyl(0.55, 0.65, 6.6, 12), 0x2f6fae, 0, 3.3, 0), P(cyl(0.8, 0.8, 0.4, 12), IRON, 0, 6.4, 0), P(cyl(0.8, 0.8, 0.4, 12), IRON, 0, 2, 0), P(box(3, 0.6, 3), 0xb0aaa0, 0, 0.2, 0), P(cyl(0.5, 0.5, 9, 10).rotateZ(Math.PI / 2), 0x2f6fae, -5, 1, 0), P(new THREE.TorusGeometry(0.7, 0.12, 6, 14), RED, 0, 3.6, 0.8), ...[-1, 1].map((k) => P(box(0.24, 7, 0.24), STEEL, 0, 3.5, k * 1.3, k * 0.12))]), M, [[0, { x: s.x, z: s.z, y, yaw }]]);
    S.part(join([P(cyl(0.5, 0.5, 10, 10).rotateZ(Math.PI / 2), 0x2f6fae, 5, 0, 0), ...[3, 6, 9].map((x) => P(cyl(0.16, 0.24, 1.2, 8), IRON, x, -0.7, 0)), P(cyl(0.7, 0.7, 0.4, 10).rotateZ(Math.PI / 2), IRON, 0.4, 0, 0)]), M, [[td - 0.9, { x: s.x, z: s.z, y: y + 6.6, yaw }], [td, { ...S.at(3, s.side * (s.hw + 1.5), 0.7), yaw: yaw + 1.2, rz: 0.04, arc: 1.5 }, 'in']]);
    for (const p of S.track.sandPatches || []) S.spill(MUD, p.x, p.z, p.r * 0.95, S.track.elevAt(S.track.nearest(p.x, p.z, -1, S.track.newNear()).s) + 0.08); for (const [a, d, r] of [[0, s.side * 7, 6], [9, s.side * 9, 4.5], [-11, s.side * 8, 5]]) { const q = S.at(a, d); S.spill(WATER, q.x, q.z, r, q.y + 0.13); }
    S.on(td - 0.9, (fx) => { for (let i = 0; i < 3; i++) EFX.splash(fx, s.x, s.z, 1.2, y + 5); }); S.burns.push({ x: s.x, z: s.z, y: y + 6.6, jet: 15, vx: s.nx * sg * 4, vz: s.nz * sg * 4 });
  },
  freight(S, s) {
    const X = 442, td = s.dur, v = 30, end = td + s.pass, y = S.road, gy = (z) => Math.max(z > -618 && z < -582 ? y - 0.4 : 1, S.ground(X, z)) + 0.62, front = (t) => -613 + (t - td) * v, L0 = front(0), n = Math.floor(((end - td) * v - 14) / 15.4), cars = [diesel(), ...Array.from({ length: n }, (_, k) => (k % 3 ? boxcar() : hopperCar()))], col = [0xffffff, 0xa8482c, 0x4a6a7a, 0xb8862e, 0x7a3a28, 0x5a6a4a];
    const list = cars.map((g, k) => { const m = new THREE.Mesh(g, k ? tint(col[1 + (k % 5)]) : V); m.castShadow = m.receiveShadow = true; m.userData.noBatch = true; m.rotation.y = -Math.PI / 2; S.group.add(m); return m; });
    S.live = true; S.idle = (dt, fx) => {
      const f = S.t < 0 ? L0 : front(S.t); list.forEach((m, k) => { const z = f - 8 - k * 15.4; m.position.set(X, (gy(z - 5) + gy(z + 5)) / 2, z); m.visible = z < -232 && !S.gone; });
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
