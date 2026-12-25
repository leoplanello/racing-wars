// Europa: modelos e movimento das ações pequenas (sim/traps.js). Cada tipo é uma peça que tomba (`fall`), escorrega (`slide`),
// despenca (`drop`), espalha pedaços (`scatter`) ou deixa poça, nuvem ou rampa na rua (`soft`). Local: +z aponta para a pista.
import * as THREE from 'three';
import { box, cyl, P, join } from './rio.js';

const IRON = 0x2b3634, WOOD = 0x8a5a34, CREAM = 0xf3e8d2, RED = 0xb8283c, STONE = 0xe2d2b4, GREEN = 0x2f6b52, BRASS = 0xd8b050;
const ico = (r) => new THREE.IcosahedronGeometry(r, 0), wheels = (l, w, r) => [-l, l].flatMap((x) => [-w, w].map((z) => P(cyl(r, r, 0.22, 12).rotateX(Math.PI / 2), 0x1c1c20, x, r, z)));
const cart = (c, w = 3) => join([P(box(w, 0.25, 1.6), c, 0, 0.8, 0), P(box(0.12, 1.3, 1.6), BRASS, w / 2, 1.4, 0), ...wheels(w * 0.36, 0.7, 0.4)]);
const panel = (h, w, c, extra = []) => join([P(box(w, h, 0.22), c, 0, h / 2, 0), P(box(w + 0.3, 0.3, 0.34), BRASS, 0, h, 0), P(box(0.3, h, 0.34), IRON, -w / 2, h / 2, 0), P(box(0.3, h, 0.34), IRON, w / 2, h / 2, 0), ...extra]);
const bars = (h, w) => join([P(box(w, 0.2, 0.2), IRON, 0, h, 0), P(box(w, 0.2, 0.2), IRON, 0, 0.4, 0), ...Array.from({ length: Math.round(w / 0.5) + 1 }, (_, k) => P(cyl(0.06, 0.06, h + 0.5, 5), IRON, -w / 2 + k * 0.5, h / 2 + 0.2, 0)), ...Array.from({ length: Math.round(w / 0.5) + 1 }, (_, k) => P(new THREE.ConeGeometry(0.13, 0.4, 5), BRASS, -w / 2 + k * 0.5, h + 0.6, 0))]);
const truck = (c, body) => join([P(box(5.6, 0.4, 2.2), 0x25282c, 0, 0.8, 0), P(box(1.7, 2, 2.1), c, 2, 1.9, 0), P(box(0.7, 0.9, 1.9), 0x26343f, 2.6, 2.2, 0), ...body, ...wheels(1.9, 1.05, 0.55)]);
const frame = (w, h) => [P(box(0.35, h, 0.35), IRON, -w / 2, h / 2, 0), P(box(0.35, h, 0.35), IRON, w / 2, h / 2, 0), P(box(w + 0.6, 0.4, 0.5), IRON, 0, h, 0)];
const crane = (h) => [P(box(1.3, h, 1.3), 0xe0a020, 0, h / 2, -1), P(box(0.8, 0.8, 12), 0xe0a020, 0, h, 4), P(box(1.8, 1.6, 2.2), 0x33383c, 0, h, -3)];
const flag = join([P(box(2.6, 9, 0.12), RED, 0, 5, 0), P(box(0.7, 9.02, 0.14), BRASS, 0, 5, 0), P(box(3, 0.22, 0.22), WOOD, 0, 9.6, 0)]);
const plank = () => { const parts = []; for (let k = 0; k < 9; k++) parts.push(P(box(0.86, 0.22, 6.6), k % 2 ? 0xb88a58 : 0xa67a4c, -3.7 + k * 0.92, 1 - Math.abs(k - 4) * 0.02 + (k < 7 ? k * 0.16 : 1.1 - (k - 6) * 0.45) - 0.9, 0, 0, 0, k < 7 ? 0.17 : -0.42)); return join(parts); };
const RAMP = plank;

/** kind -> { mode, base?: peça que fica de pé, body?: a que cai, piece?: pedaço(s), pal?: cores, col?: cor da poça ou nuvem }. */
export const MODEL = {
  awning: () => ({ mode: 'drop', h: 6, base: join(frame(7, 6)), body: join(Array.from({ length: 10 }, (_, k) => P(box(0.8, 0.14, 4), k % 2 ? RED : CREAM, -3.6 + k * 0.8, 0.4, 0, 0.12)).concat([P(box(8, 0.2, 0.2), BRASS, 0, 0.3, 2)])) }),
  luggage: () => ({ mode: 'scatter', base: cart(RED), piece: join([P(box(1.4, 0.9, 0.6), 0xffffff, 0, 0, 0), P(box(0.16, 0.92, 0.64), BRASS, -0.4, 0, 0), P(box(0.16, 0.92, 0.64), BRASS, 0.4, 0, 0), P(box(0.5, 0.14, 0.14), 0x3a2a20, 0, 0.52, 0)]), pal: [0x8a4a2c, 0x35506e, 0x7a2434, 0xc49a5c] }),
  hydrant: () => ({ mode: 'soft', jet: 9, col: 0x4a8a98, body: join([P(cyl(0.42, 0.5, 1.5, 10), 0xc82f2f, 0, 0.75, 0), P(new THREE.SphereGeometry(0.44, 10, 6), 0xc82f2f, 0, 1.55, 0), P(cyl(0.2, 0.2, 1.4, 8).rotateZ(Math.PI / 2), BRASS, 0, 1, 0)]) }),
  taxigate: () => ({ mode: 'fall', base: join([P(box(1.3, 1.8, 1), 0xe8c020, 0, 0.9, -0.8)]), body: (h) => join(Array.from({ length: 8 }, (_, k) => P(box(0.5, h / 8, 0.3), k % 2 ? 0xffffff : 0xd0303a, 0, (k + 0.5) * (h / 8), 0))) }),
  van: () => ({ mode: 'slide', body: truck(CREAM, [P(box(3.8, 2.5, 2.2), CREAM, -0.9, 2.2, 0), P(box(3.82, 0.5, 2.24), RED, -0.9, 1.7, 0)]) }),
  cartload: () => MODEL.luggage(),
  tourpanel: () => ({ mode: 'fall', body: (h) => panel(h, 4.6, 0x2a5f86, [P(box(4, h * 0.6, 0.28), 0xf0e4c4, 0, h * 0.62, 0), P(box(3, h * 0.2, 0.32), 0x5fa0b8, 0, h * 0.6, 0)]) }),
  cargonet: () => ({ mode: 'drop', h: 11, base: join(crane(12)), body: join([P(box(3.2, 1.5, 2.4), 0xb8864a, 0, 0.8, 0), P(box(2, 1.2, 1.8), 0x8a5a34, 0.2, 2, 0), ...[-1.2, 0, 1.2].map((x) => P(box(0.1, 3, 2.7), 0xd8c8a0, x, 1.4, 0))]) }),
  hump: () => ({ mode: 'soft', ramp: true, base: join([...[-2, 2].flatMap((x) => [-0.8, 0.8].map((z) => P(cyl(0.1, 0.1, 6, 5), 0xc9a040, x, 3, z))), P(box(4.6, 0.2, 2), 0xb88a58, 0, 2, 0), P(box(4.6, 0.2, 2), 0xb88a58, 0, 4.4, 0)]) }),
  crates: () => ({ mode: 'scatter', piece: join([P(box(1.3, 0.8, 0.9), 0xffffff, 0, 0, 0), ...[-0.3, 0, 0.3].map((x) => P(ico(0.24), [0xe05030, 0xf0b030, 0x6a9a3a][Math.round(x / 0.3) + 1], x, 0.45, 0))]), pal: [0xb8864a, 0xa07040, 0xc89a60] }),
  shutter: () => ({ mode: 'fall', body: (h) => panel(h, 5, 0x6a7a80, Array.from({ length: 9 }, (_, k) => P(box(5, 0.12, 0.34), 0x94a4a8, 0, (k + 0.5) * (h / 9), 0))) }),
  coldroom: () => ({ mode: 'soft', fog: 1, col: 0xdcecf4, body: join([P(box(5, 3.6, 2.6), 0xd8e2e6, 0, 1.8, 0), P(box(1.8, 3, 0.2), 0x9ab0ba, 0, 1.6, 1.35), P(box(0.2, 0.9, 0.3), 0x3a444a, 0.6, 1.6, 1.5)]) }),
  flowercart: () => ({ mode: 'scatter', base: cart(GREEN), piece: join([P(cyl(0.42, 0.3, 0.6, 8), 0xb05a34, 0, 0, 0), ...Array.from({ length: 6 }, (_, k) => P(ico(0.27), 0xffffff, Math.cos(k * 1.05) * 0.3, 0.5, Math.sin(k * 1.05) * 0.3)), P(ico(0.4), 0x4f8a3a, 0, 0.35, 0)]), pal: [0xe2558c, 0xf5c542, 0xf6e8f0, 0xc84ab0] }),
  pallets: () => ({ mode: 'soft', ramp: true, base: join(Array.from({ length: 7 }, (_, k) => P(box(3, 0.24, 2.4), k % 2 ? 0xb88a58 : 0x9a7044, (k % 3) * 0.08, 0.2 + k * 0.42, 0))) }),
  jets: () => ({ mode: 'soft', fog: 0.7, jet: 8, col: 0xe4f2f6, body: join([P(cyl(1.2, 1.4, 0.7, 14), STONE, 0, 0.35, 0), P(cyl(0.2, 0.3, 1.1, 8), BRASS, 0, 1, 0)]) }),
  tables: () => ({ mode: 'scatter', piece: join([P(cyl(0.75, 0.75, 0.1, 12), 0xffffff, 0, 0.35, 0), P(cyl(0.08, 0.1, 0.9, 6), IRON, 0, -0.1, 0), P(cyl(0.4, 0.4, 0.08, 8), IRON, 0, -0.5, 0)]), pal: [CREAM, 0xc8463a, CREAM, 0x9a6a3c] }),
  gate: () => ({ mode: 'fall', body: (h) => bars(h, 5) }), opengate: () => MODEL.gate(), terminalgate: () => MODEL.gate(),
  bell: () => ({ mode: 'slide', roll: true, base: join([...[-2.4, 2.4].map((x) => P(box(0.5, 7, 0.5), WOOD, x, 3.5, 0)), P(box(5.6, 0.6, 0.6), WOOD, 0, 7, 0)]), body: join([P(cyl(0.9, 2, 2.8, 16), 0xb8862e, 0, 1.7, 0), P(cyl(2.05, 2.15, 0.4, 16), 0xd8a840, 0, 0.35, 0), P(new THREE.SphereGeometry(0.92, 12, 6), 0xb8862e, 0, 3.1, 0), P(new THREE.TorusGeometry(0.4, 0.13, 6, 12), 0x8a6420, 0, 4.1, 0)]) }),
  fabric: () => ({ mode: 'scatter', base: join([P(box(4, 0.2, 1.4), WOOD, 0, 0.9, 0), P(box(4, 0.2, 1.4), WOOD, 0, 2.3, 0), ...[-1.9, 1.9].map((x) => P(box(0.2, 3, 1.4), WOOD, x, 1.5, 0))]), piece: cyl(0.55, 0.55, 2.6, 12).rotateZ(Math.PI / 2), pal: [0xb8283c, 0x2f5f9a, 0xe0a030, 0x7a4a9a, 0x2f8a6a] }),
  marquee: () => ({ mode: 'drop', h: 6.5, base: join(frame(7.4, 6.6)), body: join([P(box(7, 0.6, 3.4), 0x4a5c80, 0, 0.3, 0), P(box(7.1, 1.1, 0.3), 0xffc860, 0, 0.5, 1.75), P(box(6.4, 0.6, 0.36), RED, 0, 0.5, 1.78)]) }),
  workshopdoor: () => ({ mode: 'fall', body: (h) => panel(h, 4.4, 0x7a4a2c, [-1.4, 0, 1.4].map((x) => P(box(1, h * 0.86, 0.3), 0x96603a, x, h / 2, 0))) }),
  toolcart: () => ({ mode: 'scatter', base: cart(0xc84030), piece: join([P(box(1.1, 0.16, 0.24), 0x9aa2a8, 0, 0, 0), P(box(0.3, 0.4, 0.4), 0xffffff, 0.55, 0, 0)]), pal: [0xd8a030, 0xc03a2a, 0x4a5a64] }),
  woodcart: () => ({ mode: 'slide', body: join([P(box(5, 0.35, 2.3), WOOD, 0, 1, 0), ...wheels(1.6, 1.2, 0.7), ...Array.from({ length: 9 }, (_, k) => P(cyl(0.38, 0.38, 4.6, 8).rotateZ(Math.PI / 2), k % 2 ? 0xa8743f : 0x8a5a30, 0, 1.6 + Math.floor(k / 3) * 0.7, -0.75 + (k % 3) * 0.75))]) }),
  rocks: () => ({ mode: 'scatter', piece: new THREE.DodecahedronGeometry(1.05, 0), pal: [0xa8988a, 0x8f8076, 0xb8a898] }),
  mixer: () => ({ mode: 'soft', col: 0x8f8a84, body: truck(0xe8a020, [P(cyl(1.1, 0.7, 3.6, 12).rotateZ(1.25), 0xd8dcde, -0.9, 2.5, 0), P(cyl(1.15, 1.15, 0.5, 12).rotateZ(1.25), RED, -0.6, 2.6, 0)]) }),
  jib: () => ({ mode: 'drop', h: 12, base: join(crane(13)), body: join([P(box(4.4, 1.6, 2.4), 0xb8a68c, 0, 0.8, 0), P(box(4.5, 0.2, 2.5), IRON, 0, 0.4, 0), P(box(4.5, 0.2, 2.5), IRON, 0, 1.3, 0)]) }),
  crane: () => ({ mode: 'drop', h: 12, base: join(crane(13)), body: join([P(box(6.6, 2.6, 2.6), 0x2a6f9a, 0, 1.3, 0), ...Array.from({ length: 11 }, (_, k) => P(box(0.16, 2.4, 2.72), 0x1f5a80, -3 + k * 0.6, 1.3, 0))]) }),
  hoarding: () => ({ mode: 'fall', body: (h) => panel(h, 7, 0xd8a24a, [-2.4, -0.8, 0.8, 2.4].map((x) => P(box(0.7, h * 0.9, 0.28), 0xf4ead0, x, h / 2, 0, 0, 0, 0.18))) }),
  servicecar: () => ({ mode: 'soft', ramp: true, body: truck(0xe8e4da, [P(box(3.4, 0.9, 2.1), 0xe0a020, -0.9, 1.4, 0)]) }),
  banner: () => ({ mode: 'soft', cloth: true, col: 0xa82a3a, base: join([P(cyl(0.22, 0.3, 11, 8), 0x8a6a48, -1.8, 5.5, 0), P(new THREE.SphereGeometry(0.4, 8, 6), BRASS, -1.8, 11.2, 0)]), body: flag }),
  ashlar: () => ({ mode: 'scatter', piece: box(1.9, 1.2, 1.3), pal: [0xe6d6b6, 0xd4c2a0, 0xc8b898] }),
  casks: () => ({ mode: 'scatter', piece: join([P(new THREE.LatheGeometry([[0, -0.95], [0.62, -0.95], [0.86, 0], [0.62, 0.95], [0, 0.95]].map(([a, b]) => new THREE.Vector2(a, b)), 12), 0xffffff, 0, 0, 0), ...[-0.6, 0.6].map((y) => P(cyl(0.79, 0.79, 0.16, 12), 0x3a3c40, 0, y, 0))]), pal: [0xa0643a, 0x8a5430, 0xb07444] }),
  sprinkler: () => ({ mode: 'soft', jet: 5, col: 0x5a7a50, body: join([P(cyl(0.12, 0.12, 2, 6), 0x9aa2a8, 0, 1, 0), P(box(3, 0.16, 0.16), 0x9aa2a8, 0, 2, 0)]) }),
  grapes: () => ({ mode: 'soft', col: 0x5a2358, body: join([P(box(5, 1.4, 2.4), WOOD, 0, 1.5, 0), ...wheels(1.6, 1.25, 0.7), ...Array.from({ length: 26 }, (_, k) => P(ico(0.42), k % 2 ? 0x6a2a6a : 0x4a1c4c, -2.1 + (k % 9) * 0.52, 2.25, -0.8 + Math.floor(k / 9) * 0.8))]) }),
  vinefence: () => ({ mode: 'scatter', base: join([P(box(6, 0.16, 0.16), WOOD, 0, 1.6, 0)]), piece: join([P(box(0.24, 1.9, 0.24), 0xffffff, 0, 0, 0), P(ico(0.55), 0x7a9a3a, 0, 0.5, 0)]), pal: [0x8a5a34, 0xa06a40] }),
  press: () => ({ mode: 'soft', fog: 0.8, col: 0xe8dccc, body: join([P(cyl(1.7, 1.7, 2.2, 14), WOOD, 0, 1.3, 0), P(cyl(1.76, 1.76, 0.2, 14), IRON, 0, 0.8, 0), P(cyl(1.76, 1.76, 0.2, 14), IRON, 0, 1.9, 0), ...[-2, 2].map((x) => P(box(0.4, 4.4, 0.4), WOOD, x, 2.2, 0)), P(box(4.6, 0.5, 0.6), WOOD, 0, 4.4, 0), P(cyl(0.22, 0.22, 2.4, 8), 0x9aa2a8, 0, 3.4, 0)]) }),
  board: () => ({ mode: 'drop', h: 8, base: join(frame(8, 9)), body: join([P(box(6.6, 2.6, 0.6), 0x1c2430, 0, 1.4, 0), ...Array.from({ length: 5 }, (_, k) => P(box(5.8, 0.24, 0.66), k % 2 ? 0xffc850 : 0xf4ead0, 0, 0.6 + k * 0.42, 0)), P(cyl(0.5, 0.5, 0.7, 14).rotateX(Math.PI / 2), 0xffffff, 0, 3, 0)]) }),
  lockers: () => ({ mode: 'fall', body: (h) => panel(h, 4.4, 0x3a5a78, Array.from({ length: 8 }, (_, k) => P(box(1.9, h / 4 - 0.2, 0.32), 0x6a90b0, k % 2 ? 1.05 : -1.05, (Math.floor(k / 2) + 0.5) * (h / 4), 0))) }),
  steam: () => ({ mode: 'soft', fog: 1.1, col: 0xf0eae4, body: join([P(cyl(0.5, 0.5, 5, 10).rotateZ(Math.PI / 2), 0x9a5a3a, 0, 1, 0), P(cyl(0.6, 0.6, 0.4, 10).rotateZ(Math.PI / 2), BRASS, 1.2, 1, 0), P(new THREE.TorusGeometry(0.5, 0.1, 6, 12), 0xc82f2f, 0, 1.9, 0)]) }),
  cleaning: () => ({ mode: 'slide', body: join([P(box(2.6, 1.3, 1.5), 0xe8b820, 0, 1.1, 0), P(cyl(0.45, 0.35, 0.8, 10), 0x3a78b0, -0.6, 2.1, 0), P(cyl(0.05, 0.05, 2.4, 5), 0xd8c8a0, 0.9, 2.6, 0, 0, 0, 0.2), ...wheels(0.9, 0.7, 0.35)]) }),
  gangway: () => ({ mode: 'soft', ramp: true, base: join([P(box(1.4, 3, 1.4), 0xf2b02a, 0, 1.5, -0.6), P(box(3, 0.24, 1.8), 0x9aa2a8, 0, 3, 0)]) }),
  hose: () => ({ mode: 'soft', jet: 7, col: 0x4a7a8a, body: join([P(cyl(1.1, 1.1, 0.9, 14).rotateX(Math.PI / 2), 0xc82f2f, 0, 1.4, 0), P(box(2.6, 0.3, 1.2), IRON, 0, 0.15, 0), P(cyl(0.3, 0.3, 1.2, 8).rotateX(Math.PI / 2), BRASS, 0, 1.4, 0.4)]) }),
};
export const EU_KINDS = new Set(Object.keys(MODEL));

const V = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), PM = new Map(), rnd = (a, b) => a + Math.random() * (b - a);
const paint = (c) => { if (!PM.has(c)) PM.set(c, new THREE.MeshStandardMaterial({ color: c, vertexColors: true, roughness: 0.8 })); return PM.get(c); };
const white = (g) => { if (!g.getAttribute('color')) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3)); return g; };
const puddleGeo = (() => { const p = [], i = [], n = 26; p.push(0, 0, 0); for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, r = 1 + 0.13 * Math.sin(a * 3 + 1) + 0.09 * Math.sin(a * 7); p.push(Math.cos(a) * r, 0, Math.sin(a) * r); i.push(0, 1 + ((k + 1) % n), 1 + k); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(i); g.computeVertexNormals(); return g; })();

/** Uma ação pequena da Europa; devolve um item de traps.js com `update` próprio. `api` = { parent, groundY, hooks, fxOf }. */
export function europaTrap(t, gy, icon, { parent, groundY, hooks, fxOf, own }) {
  const g = new THREE.Group(), def = t.kind === 'door' ? null : MODEL[t.kind](), it = { t, icon, gy, prev: 'idle', pivot: { position: { y: gy } }, special: 'europa' };
  parent.add(g); icon.position.set(t.bx, gy + 6, t.bz); icon.userData.h0 = def?.mode === 'drop' ? 4 : 6;
  if (!def) { it.update = () => {}; return it; }
  const C = t.circles, c0 = C[0], c1 = C[C.length - 1], mx = (c0.x + c1.x) / 2, mz = (c0.z + c1.z) / 2;
  let dx = mx - t.bx, dz = mz - t.bz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const yaw = Math.atan2(dx, dz), my = groundY(mx, mz), far = Math.max(...C.map((c) => Math.hypot(c.x - t.bx, c.z - t.bz)));
  const put = (geo, x, y, z, mat = V, ry = yaw) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.order = 'YXZ'; m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const base = own?.rig[t.kind]?.(l, my + def.h - gy) || def.base, [low, step] = own?.pile[t.kind] || [def.base ? 1.3 : 0.6, 0.85]; if (base) put(base, t.bx, gy, t.bz);
  let body = null; const pile = [], puddles = [], home = new THREE.Vector3(t.bx, gy, t.bz), to = new THREE.Vector3(mx, my, mz);
  if (def.mode === 'scatter') C.forEach((c, i) => { const m = put(white(def.piece), 0, 0, 0, paint(def.pal[i % def.pal.length])), a = (i % 3) - 1, q = Math.floor(i / 3); m.userData.h = new THREE.Vector3(t.bx + dz * a * 1.25, gy + low + q * step, t.bz - dx * a * 1.25); if (own && !base) m.userData.h.y += Math.min(0, groundY(m.userData.h.x, m.userData.h.z) - gy); m.userData.to = new THREE.Vector3(c.x, groundY(c.x, c.z) + 0.5, c.z); m.position.copy(m.userData.h); pile.push(m); });
  else if (def.mode === 'drop') { home.set(mx, my + def.h, mz); body = put(def.body, home.x, home.y, home.z); icon.position.set(mx, my + def.h, mz); it.pivot.position.y = my + def.h; }
  else if (def.mode === 'fall') body = put(def.body(Math.max(5, far + 0.8)), t.bx, gy, t.bz);
  else if (def.body) body = put(def.body, t.bx, gy, t.bz);
  if (def.mode === 'soft' && !def.ramp && !def.fog) { const m = new THREE.MeshStandardMaterial({ color: def.col, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.78, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10, depthWrite: false }); C.forEach((c) => { const q = put(puddleGeo, c.x, groundY(c.x, c.z) + 0.13, c.z, m, c.x); q.castShadow = false; q.visible = false; puddles.push(q); }); }
  let ramp = null; if (def.ramp) { ramp = put(RAMP(), mx, my, mz, V, -Math.atan2(t.fz ?? dx, t.fx ?? -dz)); ramp.visible = false; }
  let e = 0, landed = false;
  const chips = (fx, x, z, y, n = 12) => { for (let i = 0; i < n; i++) fx.chunk({ x: x + rnd(-1, 1), y: y + rnd(0.4, 2), z: z + rnd(-1, 1), vx: dx * rnd(1, 7) + rnd(-4, 4), vy: rnd(2, 8), vz: dz * rnd(1, 7) + rnd(-4, 4), sx: rnd(0.1, 0.5), sy: rnd(0.06, 0.2), sz: rnd(0.1, 0.4), color: [0x9a7248, 0x7a5636, 0xc8b898][i % 3], life: rnd(0.9, 1.8), gy: my }); };
  const land = (fx) => { landed = true; hooks.land?.(t, 6); if (fx) { chips(fx, mx, mz, my); for (let i = 0; i < 5; i++) fx.dust(mx + rnd(-3, 3), mz + rnd(-3, 3), undefined, my); } };
  const pose = () => {
    if (def.mode === 'scatter') pile.forEach((m, i) => { const h = m.userData.h, q = m.userData.to, k = 1 - (1 - e) * (1 - e); m.position.set(h.x + (q.x - h.x) * k, h.y + (q.y - h.y) * k + Math.sin(Math.PI * k) * (3 + (i % 3)), h.z + (q.z - h.z) * k); m.rotation.set(k * (i % 2 ? 6.28 : 7.8), yaw + i * k * 1.3, k * (i % 3) * 1.57); });
    else if (def.mode === 'fall') body.rotation.x = Math.min(1.53, e * e * 1.6 - (e > 0.92 ? Math.sin((e - 0.92) * 39) * 0.03 : 0));
    else if (def.mode === 'drop') { body.position.y = home.y + (to.y - home.y) * e * e; body.rotation.z = 0.1 * e; }
    else if (def.mode === 'slide') { const k = 1 - (1 - e) * (1 - e); body.position.lerpVectors(home, to, k); body.position.y += Math.sin(Math.PI * k) * 0.8 + (def.roll ? 1.6 : 1) * k; body.rotation.x = (def.roll ? 1.57 + 6.28 : 1.5) * k; body.rotation.y = yaw + (def.roll ? 0 : 0.35 * k); }
    else if (def.cloth) { body.position.lerpVectors(home, to, e); body.position.y = home.y + (to.y + 0.25 - home.y) * e + Math.sin(Math.PI * e) * 3; body.rotation.x = 1.55 * e; body.scale.set(1 + 2 * e, 1, 1); }
    else for (const p of puddles) { p.visible = e > 0.02; p.scale.setScalar(Math.max(0.01, e) * t.circles[0].r * 1.15); }
    if (ramp) { ramp.visible = e > 0.02; ramp.position.y = my + (1 - e) * 3; ramp.rotation.x = (1 - e) * 0.9; }
  };
  it.update = (dt, time) => {
    const st = t.state, fx = fxOf();
    if (st === 'warn') { const k = Math.min(1, t.t); const m = body || pile[pile.length - 1]; if (m) { m.position.x = (def.mode === 'scatter' ? m.userData.h.x : home.x) + Math.sin(time * 42) * 0.07 * k; if (fx && Math.random() < dt * 6) fx.dust(t.bx, t.bz, undefined, gy); } }
    else if (st === 'down') {
      if (it.prev !== 'down') { e = t.t > 5 ? 1 : 0; landed = e === 1; if (fx && !landed) chips(fx, t.bx, t.bz, gy, 8); pose(); }
      if (e < 1) { e = Math.min(1, e + dt / (def.mode === 'soft' ? (puddles.length ? 1.8 : 0.7) : 0.75)); pose(); if (e >= 1 && !landed) land(fx); }
      if (fx && t.t < 24) {
        if (def.jet && Math.random() < dt * 45) fx.emit({ x: t.bx, z: t.bz, y: gy + 1.4, vx: dx * rnd(1, 5) + rnd(-1.5, 1.5), vz: dz * rnd(1, 5) + rnd(-1.5, 1.5), vy: def.jet + rnd(-1, 3), g: 16, life: 1.2, s0: 0.5, s1: 1.3, c0: [0.8, 0.92, 0.98], c1: [0.6, 0.76, 0.86], a0: 0.55, a1: 0 });
        if (def.fog && Math.random() < dt * 16 * def.fog) { const c = C[(Math.random() * C.length) | 0], q = new THREE.Color(def.col); fx.emit({ x: t.bx + (c.x - t.bx) * rnd(0, 1.1), z: t.bz + (c.z - t.bz) * rnd(0, 1.1), y: my + rnd(0.4, 1.6), vx: dx * rnd(0, 2), vz: dz * rnd(0, 2), vy: rnd(0.4, 1.4), life: 2.6, s0: 2, s1: 6.5, c0: [q.r, q.g, q.b], c1: [q.r * 0.9, q.g * 0.9, q.b * 0.92], a0: 0.4, a1: 0 }); }
      }
    } else if (it.prev !== st || e) { e = 0; landed = false; pose(); if (body) { body.position.copy(home); body.rotation.set(0, yaw, 0); body.scale.set(1, 1, 1); } }
  };
  pose();
  return it;
}
