// Fazenda: modelos das ações pequenas que só existem neste mapa (sim/traps.js, FAZENDA_KINDS). O movimento é o de
// europaTraps.js (`fall`, `slide`, `drop`, `scatter`, `soft`); aqui só entram as peças. Local: +z aponta para a pista.
import * as THREE from 'three';
import { box, cyl, P, join } from './rio.js';
import { MODEL } from './europaTraps.js';
import { boxcar, squareBale, roundBale, wheels } from './fazenda.js';

const WOOD = 0x9a7048, DARK = 0x6e4c30, STEEL = 0xaab4ba, IRON = 0x3a3f45, RED = 0xb8322a, WHITE = 0xf4f0e6, BLUE = 0x2f6fae, GRAIN = 0xe0b040;
const ico = (r) => new THREE.IcosahedronGeometry(r, 0), wagon = (c, w = 5, d = 2.4) => [P(box(w, 0.3, d), DARK, 0, 1, 0), P(box(w, 1, 0.16), c, 0, 1.6, d / 2), P(box(w, 1, 0.16), c, 0, 1.6, -d / 2), P(box(0.16, 1, d), c, w / 2, 1.6, 0), P(box(0.16, 1, d), c, -w / 2, 1.6, 0), ...wheels([-w * 0.32, w * 0.32], d * 0.52, 0.65, 0.26)];
const dyed = (g, c) => { const a = g.getAttribute('color'), k = new THREE.Color(c); for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * k.r, a.getY(i) * k.g, a.getZ(i) * k.b); return g; };
const post = (h, extra = []) => join([P(cyl(0.18, 0.24, h, 8), DARK, 0, h / 2, 0), ...extra]);
const gantry = (h, w, c = IRON) => [P(box(0.5, h, 0.5), c, -w / 2, h / 2, 0), P(box(0.5, h, 0.5), c, w / 2, h / 2, 0), P(box(w + 0.8, 0.6, 0.6), c, 0, h, 0), P(box(0.4, 0.4, 5), c, 0, h, 2)];
const leafy = (c = 0x5f8f38) => [0, 1, 2, 3, 4].map((k) => P(ico(1 + (k % 2) * 0.35), k % 2 ? c : 0x4a7a2c, (k % 3 - 1) * 0.8, 0.7 + (k % 2) * 0.4, (k - 2) * 1.1));

export const FAZENDA_MODEL = Object.assign(MODEL, {
  haybale: () => ({ mode: 'slide', roll: true, body: join([dyed(roundBale(), 0xe2bc58).scale(1.35, 1.35, 1.35)]) }),
  tireswing: () => ({ mode: 'scatter', base: post(7, [P(box(0.3, 0.3, 5), DARK, 0, 6.8, 2), P(cyl(0.05, 0.05, 4, 5), 0xd8c8a0, 0, 4.8, 3.6)]), piece: new THREE.TorusGeometry(0.62, 0.28, 8, 14), pal: [0x232427, 0x2c2d31] }),
  stakes: () => ({ mode: 'scatter', piece: join([P(cyl(0.09, 0.12, 2.6, 6), 0xc89a60, 0, 0, 0), P(ico(0.45), 0xffffff, 0, 1, 0), P(ico(0.4), 0x5a9a38, 0.1, 0.4, 0)]), pal: [0xe85048, 0xffc81e, 0x9a5fe0, 0xf06aa4] }),
  haystack: () => ({ mode: 'scatter', piece: join([squareBale().translate(0, -0.5, 0)]), pal: [0xe2bc58, 0xd2a844] }),
  feedsacks: () => ({ mode: 'scatter', piece: join([P(new THREE.SphereGeometry(0.62, 8, 6).scale(1.35, 0.62, 0.85), 0xffffff, 0, 0, 0), P(box(0.7, 0.5, 0.5), 0xc23a2a, 0, 0.16, 0)]), pal: [0xe8dcc0, 0xd8c49a] }),
  hoist: () => ({ mode: 'drop', h: 7, base: join(gantry(9.5, 5, DARK)), body: join([dyed(squareBale(), 0xe2bc58).scale(1.4, 1.4, 1.4), P(cyl(0.05, 0.05, 3, 5), 0xd8c8a0, 0, 2.8, 0), P(box(0.5, 0.5, 0.4), IRON, 0, 4.2, 0)]) }),
  compressor: () => ({ mode: 'soft', fog: 0.9, col: 0xe4e0d4, body: join([P(cyl(0.75, 0.75, 2.8, 12).rotateZ(Math.PI / 2), 0xd8432a, 0, 1.1, 0), P(box(1.2, 0.9, 0.9), IRON, 0, 2.1, 0), P(cyl(0.45, 0.45, 0.2, 12).rotateX(Math.PI / 2), 0xd8dcde, 0.4, 2.2, 0.5), ...wheels([-0.8, 0.8], 0.7, 0.35, 0.2)]) }),
  trough: () => ({ mode: 'soft', col: 0x6a8a90, body: join([P(cyl(1, 1, 4.4, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI), STEEL, 0, 1.2, 0), P(box(4.2, 0.1, 1.7), 0x5a90a8, 0, 1.1, 0), ...[-1.7, 1.7].map((x) => P(box(0.2, 1.1, 1.6), DARK, x, 0.55, 0))]) }),
  hopper: () => ({ mode: 'soft', col: GRAIN, base: join([...[-1.6, 1.6].flatMap((x) => [-1.6, 1.6].map((z) => P(box(0.24, 6, 0.24), IRON, x, 3, z))), P(new THREE.CylinderGeometry(2.5, 0.5, 2.8, 4).rotateY(Math.PI / 4), STEEL, 0, 5.4, 0), P(box(3.7, 1.8, 3.7), STEEL, 0, 7.6, 0), P(box(1, 0.8, 2.6), IRON, 0, 3.6, 1.4, 0.6)]) }),
  conveyor: () => ({ mode: 'fall', base: join([P(box(1.8, 1.4, 1.8), RED, 0, 0.7, -0.8)]), body: (h) => join([P(box(1.3, h, 0.4), STEEL, 0, h / 2, 0), ...[-0.7, 0.7].map((x) => P(box(0.16, h, 0.7), RED, x, h / 2, 0)), ...Array.from({ length: Math.floor(h) }, (_, k) => P(box(1.2, 0.14, 0.56), IRON, 0, k + 0.5, 0))]) }),
  graincart: () => ({ mode: 'slide', body: join([...wagon(RED), P(ico(1).scale(2.2, 0.7, 1.05), GRAIN, 0, 2, 0)]) }),
  wagondoor: () => ({ mode: 'scatter', base: join([dyed(boxcar(), 0xa8482c).scale(1, 1, 0.9).translate(0, 0, -1.6), P(box(2.4, 2.8, 0.2), 0x3a2418, 0, 3, -0.18)]), piece: join([P(box(1.7, 1.3, 1.5), 0xffffff, 0, 0, 0), P(box(1.8, 0.2, 1.6), 0x7a5232, 0, 0.45, 0), P(box(1.8, 0.2, 1.6), 0x7a5232, 0, -0.45, 0)]), pal: [0xc89a60, 0xb08048, 0xd8b078] }),
  shopsign: () => ({ mode: 'fall', body: (h) => join([...[-2, 2].map((x) => P(box(0.45, h * 0.86, 0.45), DARK, x, h * 0.43, 0)), P(box(5.4, h * 0.34, 0.4), BLUE, 0, h * 0.7, 0), P(box(4.8, h * 0.34 - 0.6, 0.5), WHITE, 0, h * 0.7, 0), P(new THREE.TorusGeometry(0.7, 0.24, 6, 12), BLUE, -1.2, h * 0.7, 0.2), P(box(2.4, 0.4, 0.6), BLUE, 0.6, h * 0.7, 0), P(box(5.8, 0.3, 0.8), DARK, 0, h * 0.88, 0)]) }),
  pricesign: () => ({ mode: 'fall', body: (h) => join([...[-1.5, 1.5].map((x) => P(box(0.4, h, 0.4), STEEL, x, h / 2, 0)), P(box(4.4, h * 0.5, 0.5), WHITE, 0, h * 0.74, 0), P(box(4.4, h * 0.13, 0.56), RED, 0, h * 0.93, 0), ...[0.56, 0.68, 0.8].map((q) => P(box(3.4, h * 0.075, 0.6), 0x23282c, 0, h * q, 0))]) }),
  valve: () => ({ mode: 'soft', jet: 9, col: 0x5a8a98, body: join([P(cyl(0.6, 0.6, 3.4, 12).rotateZ(Math.PI / 2), BLUE, 0, 0.9, 0), P(cyl(0.78, 0.78, 0.3, 12).rotateZ(Math.PI / 2), IRON, -1, 0.9, 0), P(cyl(0.78, 0.78, 0.3, 12).rotateZ(Math.PI / 2), IRON, 1, 0.9, 0), P(cyl(0.12, 0.12, 1.2, 6), IRON, 0, 1.9, 0), P(new THREE.TorusGeometry(0.6, 0.11, 6, 14).rotateX(Math.PI / 2), RED, 0, 2.4, 0)]) }),
  logs: () => ({ mode: 'scatter', piece: join([P(cyl(0.55, 0.6, 4.2, 10).rotateZ(Math.PI / 2), 0xffffff, 0, 0, 0), P(cyl(0.46, 0.46, 4.26, 10).rotateZ(Math.PI / 2), 0xf4dcae, 0, 0, 0)]), pal: [0x9a6a40, 0x85572f, 0xa87a4c] }),
  branches: () => ({ mode: 'fall', base: post(4.4), body: (h) => join([P(cyl(0.22, 0.5, h, 8), 0x6b4a30, 0, h / 2, 0), ...[0.45, 0.6, 0.75, 0.9].flatMap((q, k) => leafy().map((g) => g.scale(0.8, 0.8, 0.5).translate((k % 2 ? 1 : -1) * 1, h * q, 0)))]) }),
  pump: () => ({ mode: 'soft', jet: 8, col: 0x4f8290, body: join([P(box(2.6, 1.5, 1.6), 0x3f7a5c, 0, 1, 0), P(cyl(0.7, 0.7, 0.8, 12).rotateX(Math.PI / 2), STEEL, -0.6, 1.2, 1), P(cyl(0.28, 0.28, 1.6, 8), IRON, 0.8, 2.4, 0), P(cyl(0.34, 0.34, 2.6, 8).rotateX(Math.PI / 2), IRON, -0.6, 0.6, 1.8), P(box(3.2, 0.3, 2), DARK, 0, 0.15, 0)]) }),
  winch: () => ({ mode: 'fall', base: join([P(box(2.4, 1, 1.8), DARK, 0, 0.5, -0.6), P(cyl(0.7, 0.7, 1.8, 12).rotateZ(Math.PI / 2), STEEL, 0, 1.5, -0.6)]), body: (h) => join([...[-1, 1].map((x) => P(box(0.35, h, 0.35), 0xe0a020, x * 0.8, h / 2, 0)), ...Array.from({ length: Math.floor(h / 1.3) }, (_, k) => P(box(1.6, 0.18, 0.18), 0xe0a020, 0, 0.8 + k * 1.3, 0, 0, 0, k % 2 ? 0.5 : -0.5)), P(cyl(0.5, 0.5, 0.4, 12).rotateX(Math.PI / 2), IRON, 0, h, 0)]) }),
  cart: () => ({ mode: 'slide', body: join([P(box(3, 1.5, 1.6), RED, 0, 1.3, 0), ...[0.8, 1.25, 1.7].map((y) => P(box(2.7, 0.1, 1.7), 0xd8dcde, 0, y, 0)), P(box(0.12, 0.9, 1.5), IRON, -1.7, 2, 0), ...wheels([-1, 1], 0.7, 0.4, 0.2)]) }),
  pumpkins: () => ({ mode: 'scatter', base: join(wagon(WOOD)), piece: join([P(new THREE.SphereGeometry(0.72, 10, 7).scale(1, 0.78, 1), 0xffffff, 0, 0, 0), P(cyl(0.09, 0.14, 0.4, 5), 0x5a7a30, 0, 0.62, 0)]), pal: [0xf08a1e, 0xe0741a, 0xf6a030] }),
  seedboxes: () => ({ mode: 'scatter', piece: join([P(box(1.5, 0.75, 1), 0xffffff, 0, 0, 0), P(box(1.3, 0.2, 0.8), 0x5a3a1c, 0, 0.36, 0), ...[-0.4, 0, 0.4].map((x) => P(ico(0.24), 0x6aa83a, x, 0.6, 0))]), pal: [0xc89a60, 0xb08048, 0xd8b078] }),
  petals: () => ({ mode: 'fall', body: (h) => join([P(cyl(0.16, 0.3, h * 0.82, 8), WHITE, 0, h * 0.41, 0), ...Array.from({ length: 12 }, (_, k) => P(box(0.62, h * 0.2, 0.1).translate(0, h * 0.13, 0), [RED, WHITE, 0xf2b820][k % 3], 0, h * 0.8, 0.3, 0, 0, (k / 12) * 6.283)), P(cyl(0.35, 0.35, 0.6, 10).rotateX(Math.PI / 2), RED, 0, h * 0.8, 0.2)]) }),
});

/** Ajustes só da Fazenda: suporte na medida da distância `l` até a carga e da altura `h` dela, e pilha encostada [base, passo]. */
const cable = (x, z, y0, y1) => P(cyl(0.07, 0.07, y1 - y0, 5), IRON, x, (y0 + y1) / 2, z);
export const FAZENDA_OWN = {
  rig: {
    cargonet: (l, h) => { const H = h + 6; return join([P(box(1.3, H, 1.3), 0xe0a020, 0, H / 2, -1), P(box(0.8, 0.8, l + 4), 0xe0a020, 0, H, (l - 1) / 2), P(box(1.8, 1.6, 2.2), IRON, 0, H, -3), P(box(0.9, 0.7, 0.9), IRON, 0, H - 0.6, l), cable(-0.35, l, h + 2.5, H - 0.6), cable(0.35, l, h + 2.5, H - 0.6)]); },
    hoist: (l, h) => { const H = h + 4.5; return join([...[-2.5, 2.5].map((x) => P(box(0.5, H, 0.5), DARK, x, H / 2, 0)), P(box(5.8, 0.6, 0.6), DARK, 0, H, 0), P(box(0.5, 0.5, l + 1.5), DARK, 0, H, l / 2 + 0.4)]); },
    awning: (l, h) => join([-3.5, 3.5].flatMap((x) => [P(box(0.35, h + 0.3, 0.35), IRON, x, (h + 0.3) / 2, 0), P(box(0.2, 0.2, l + 2), IRON, x, h + 0.2, l / 2 + 0.9)])),
  },
  pile: { toolcart: [1.13, 0.41] },
};
