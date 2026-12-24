// Europa: quarteirões de hotéis, centro antigo, casas de enxaimel, vinhedos, cais e tudo o que muda com as rotas. A planta
// (o que é sólido) vem de sim/europaCity.js; os monumentos ficam em europaMarks.js; céu e água, em europaSky.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '/sim/rng.js';
import { europaCity, PLACES, styleAt } from '/sim/europaCity.js';
import { onStreet } from '/sim/streetkit.js';
import { Routes } from '/sim/routes.js';
import { box, cyl, P, join, pick, frac, tex, facadeMat, pane, shopMat, carModel, farOf, taxiModel, hipRoof, crownModel, arrowModel, instancer } from './rio.js';
import { buildMarks } from './europaMarks.js';
import { buildSky, buildWater } from './europaSky.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const STONE = 0xe6d8bf, IRON = 0x25302e, SLATE = 0x4d5c80, TILE = [0xe87848, 0xd86a3e, 0xf08a58, 0xcc6640, 0xe08050];

// ------------------------------------------------------------------ texturas de parede (um vão por célula de 128 px)
const flowers = (g, x, y, w, r, n = 16) => { for (let k = 0; k < n; k++) { g.fillStyle = pick(['#e0457f', '#f27aa6', '#c92f5f', '#f4c6d4', '#4f7a38', '#3f6a30', '#5f8a40'], r()); g.fillRect(x + r() * w, y + (r() - 0.5) * 9, 5, 5); } };
const joints = (g, x, y, s, r, h = 16, a = 0.13) => { for (let j = 0; j * h < s; j++) { g.fillStyle = `rgba(90,70,50,${a})`; g.fillRect(x, y + j * h, s, 1.5); for (let i = 0; i < 3; i++) g.fillRect(x + ((i * 43 + (j % 2) * 21) % s), y + j * h, 1.5, h); if (r() < 0.6) { g.fillStyle = `rgba(${r() < 0.5 ? '255,240,215' : '110,85,60'},.09)`; g.fillRect(x + r() * s * 0.7, y + j * h, 34, h); } } };
export const WALLS = {
  hotel: () => facadeMat(3.5, 3.7, (g, x, y, s, r, e) => { // Haussmann: pedra clara, porta-janela alta, sacada de ferro florida
    g.fillStyle = '#f3e7d0'; g.fillRect(x, y, s, s); joints(g, x, y, s, r);
    g.fillStyle = '#fff6e4'; g.fillRect(x + 32, y + 12, 64, 96); g.fillStyle = 'rgba(95,72,50,.42)'; g.fillRect(x + 32, y + 106, 64, 3); g.fillRect(x + 94, y + 14, 3, 94);
    pane(g, e, x + 41, y + 20, 46, 88, r, 0.42);
    g.fillStyle = '#f7f1e4'; g.fillRect(x + 62, y + 20, 4, 88); g.fillRect(x + 41, y + 46, 46, 3);
    g.fillStyle = '#fff3dc'; g.fillRect(x + 26, y + 8, 76, 7); g.fillStyle = 'rgba(80,60,42,.4)'; g.fillRect(x + 26, y + 15, 76, 2.5);
    g.fillStyle = '#1f2624'; g.fillRect(x + 24, y + 80, 80, 3); g.fillRect(x + 24, y + 110, 80, 3); for (let k = 26; k < 104; k += 6) g.fillRect(x + k, y + 82, 1.8, 28);
    if (r() < 0.62) flowers(g, x + 24, y + 80, 76, r, 26);
    g.fillStyle = '#fff3dc'; g.fillRect(x, y + 118, s, 7); g.fillStyle = 'rgba(80,60,42,.38)'; g.fillRect(x, y + 125, s, 3);
  }, 3, 0.35),
  palazzo: () => facadeMat(3.5, 3.8, (g, x, y, s, r, e) => { // centro antigo: reboco pintado, veneziana, cimalha
    g.fillStyle = '#f2e6d2'; g.fillRect(x, y, s, s); for (let k = 0; k < 9; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '120,80,50' : '255,245,225'},.07)`; g.fillRect(x + r() * 90, y + r() * 90, 20 + r() * 40, 14 + r() * 40); }
    g.fillStyle = '#fbf0dc'; g.fillRect(x + 38, y + 22, 52, 82); g.fillRect(x + 32, y + 16, 64, 7); g.fillRect(x + 34, y + 102, 60, 6); g.fillStyle = 'rgba(80,55,38,.35)'; g.fillRect(x + 34, y + 108, 60, 3);
    pane(g, e, x + 45, y + 28, 38, 74, r, 0.36); g.fillStyle = '#efe6d2'; g.fillRect(x + 62, y + 28, 4, 74); g.fillRect(x + 45, y + 60, 38, 3);
    g.fillStyle = pick(['#4f6b52', '#7a5238', '#48606e', '#6d4a3a'], r()); if (r() < 0.8) { g.fillRect(x + 20, y + 26, 20, 78); g.fillRect(x + 88, y + 26, 20, 78); g.fillStyle = 'rgba(0,0,0,.22)'; for (let k = 30; k < 102; k += 5) { g.fillRect(x + 21, y + k, 18, 1.5); g.fillRect(x + 89, y + k, 18, 1.5); } }
    if (r() < 0.3) flowers(g, x + 36, y + 102, 54, r, 18);
    g.fillStyle = 'rgba(255,248,230,.8)'; g.fillRect(x, y + 121, s, 5);
  }, 5, 0.35),
  enxaimel: () => facadeMat(3.1, 3, (g, x, y, s, r, e) => { // madeira escura sobre cal, janela pequena e floreira
    g.fillStyle = '#f6ecd8'; g.fillRect(x, y, s, s); const b = '#472d20', w = 9; g.fillStyle = b; g.strokeStyle = b; g.lineWidth = w;
    g.fillRect(x, y, s, 11); g.fillRect(x, y + 58, s, 7); g.fillRect(x, y, w, s); g.fillRect(x + 119, y, w, s);
    const q = r(); g.beginPath(); if (q < 0.4) { g.moveTo(x + 6, y + 124); g.lineTo(x + 36, y + 62); g.moveTo(x + 122, y + 124); g.lineTo(x + 92, y + 62); } else if (q < 0.7) { g.moveTo(x + 6, y + 62); g.lineTo(x + 34, y + 124); g.moveTo(x + 122, y + 62); g.lineTo(x + 94, y + 124); } g.stroke();
    g.fillStyle = b; g.fillRect(x + 36, y + 24, 56, 68); pane(g, e, x + 42, y + 29, 44, 56, r, 0.5); g.fillStyle = '#f3e8d2'; g.fillRect(x + 62, y + 29, 4, 56); g.fillRect(x + 42, y + 55, 44, 3);
    if (r() < 0.6) { g.fillStyle = '#6a4630'; g.fillRect(x + 34, y + 92, 60, 9); flowers(g, x + 34, y + 90, 56, r, 26); }
  }, 7, 0.45),
  porto: () => facadeMat(4, 4, (g, x, y, s, r, e) => { // armazém de tijolo com janela em arco
    g.fillStyle = '#b8755a'; g.fillRect(x, y, s, s); for (let j = 0; j < 16; j++) for (let i = -1; i < 6; i++) { g.fillStyle = `rgba(${90 + r() * 110},${50 + r() * 50},${36 + r() * 34},.3)`; g.fillRect(x + Math.max(0, i * 24 + (j % 2) * 12), y + j * 8, 22, 6.5); }
    g.fillStyle = '#ecdcc0'; g.fillRect(x + 30, y + 34, 68, 74); g.beginPath(); g.arc(x + 64, y + 36, 34, Math.PI, 0); g.fill();
    pane(g, e, x + 38, y + 36, 52, 70, r, 0.4); g.fillStyle = '#33403c'; for (const k of [54, 72]) g.fillRect(x + k, y + 36, 3, 70); for (const k of [58, 82]) g.fillRect(x + 38, y + k, 52, 3);
    g.fillStyle = '#e9d6b6'; g.fillRect(x, y + 120, s, 8);
  }, 11, 0.35),
  classico: () => facadeMat(5, 8.4, (g, x, y, s, r, e) => { // estação e grande hotel: arcada alta de pedra
    g.fillStyle = '#f6ead2'; g.fillRect(x, y, s, s); joints(g, x, y, s, r, 10); g.fillStyle = '#fff8e8'; g.fillRect(x + 24, y + 38, 80, 74); g.beginPath(); g.arc(x + 64, y + 42, 40, Math.PI, 0); g.fill();
    g.save(); g.beginPath(); g.arc(x + 64, y + 44, 31, Math.PI, 0); g.lineTo(x + 95, y + 110); g.lineTo(x + 33, y + 110); g.clip(); pane(g, e, x + 33, y + 12, 62, 98, r, 0.85); g.restore();
    g.fillStyle = '#5a4a38'; for (const k of [48, 63, 78]) g.fillRect(x + k, y + 14, 2.5, 96); g.fillRect(x + 33, y + 44, 62, 3); g.fillRect(x + 33, y + 78, 62, 2.5);
    g.fillStyle = '#fff4dc'; g.fillRect(x, y + 116, s, 6); g.fillRect(x + 4, y + 4, 9, 112); g.fillRect(x + 115, y + 4, 9, 112); g.fillStyle = 'rgba(80,60,40,.35)'; g.fillRect(x, y + 122, s, 3); g.fillRect(x + 13, y + 6, 2, 108);
  }, 13, 0.55),
  gotico: () => facadeMat(5.4, 12, (g, x, y, s, r, e) => { // lancetas com vitral, rendilhado e contraforte
    g.fillStyle = '#efe2c8'; g.fillRect(x, y, s, s); joints(g, x, y, s, r, 7, 0.16); const arch = (cx, w, y0, y1) => { g.beginPath(); g.moveTo(cx - w, y1); g.lineTo(cx - w, y0 + w); g.quadraticCurveTo(cx - w, y0 + w * 0.2, cx, y0 - w * 0.5); g.quadraticCurveTo(cx + w, y0 + w * 0.2, cx + w, y0 + w); g.lineTo(cx + w, y1); g.closePath(); };
    g.fillStyle = '#fff6e0'; arch(x + 64, 38, y + 24, y + 116); g.fill(); g.fillStyle = 'rgba(70,50,36,.5)'; arch(x + 64, 32, y + 28, y + 114); g.fill();
    for (const c of [49, 79]) { arch(x + c, 12, y + 46, y + 112); g.save(); g.clip(); e.save(); for (let j = 0; j < 9; j++) for (let i = 0; i < 3; i++) { const col = pick(['#4b6fc0', '#c04b5a', '#d99a3c', '#3f8f78', '#7a55b0'], r()); g.fillStyle = col; g.fillRect(x + c - 12 + i * 8, y + 38 + j * 9, 7, 8); e.fillStyle = col; e.fillRect(x + c - 10 + i * 7, y + 48 + j * 7, 6, 6); } e.restore(); g.restore(); }
    g.fillStyle = '#d99a3c'; g.beginPath(); g.arc(x + 64, y + 38, 8, 0, 7); g.fill(); e.fillStyle = '#d98a3c'; e.beginPath(); e.arc(x + 64, y + 38, 7, 0, 7); e.fill();
    g.fillStyle = '#fbf0d8'; g.fillRect(x, y, 10, s); g.fillStyle = 'rgba(80,58,40,.4)'; g.fillRect(x + 10, y, 3, s); g.fillStyle = '#fff3da'; g.fillRect(x, y + 120, s, 5);
  }, 17, 0.4),
  castelo: () => facadeMat(9, 9, (g, x, y, s, r, e) => { // cantaria irregular com seteira
    g.fillStyle = '#e8d6b6'; g.fillRect(x, y, s, s); for (let j = 0; j < 10; j++) for (let i = 0, a = -r() * 12; a < s; i++) { const w = 13 + r() * 14, c = 176 + r() * 54; g.fillStyle = `rgba(${c},${c * 0.88},${c * 0.7},.7)`; g.fillRect(x + Math.max(0, a), y + j * 12.8, Math.min(w - 1.5, s - Math.max(0, a)), 11.4); a += w; }
    if (r() < 0.4) { g.fillStyle = '#5a4a3a'; g.fillRect(x + 58, y + 36, 12, 40); if (r() < 0.6) { e.fillStyle = '#ffae4a'; e.fillRect(x + 60, y + 40, 8, 32); g.fillStyle = '#ffcf80'; g.fillRect(x + 60, y + 40, 8, 32); } }
  }, 19, 0.5),
  liso: () => facadeMat(6, 6, (g, x, y, s, r) => { g.fillStyle = '#efe0c6'; g.fillRect(x, y, s, s); joints(g, x, y, s, r, 16, 0.2); for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(90,75,55,.09)'; g.fillRect(x + r() * 100, y, 5 + r() * 14, s); } }, 23, 0),
};

// ------------------------------------------------------------------ telhados e peças
const roofGeo = (rings) => { // cada anel: [meia largura x, meia largura z, y]; o último pode ser uma cumeeira
  const pos = [], uv = [], c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let k = 1; k < rings.length; k++) for (let j = 0; j < 4; j++) {
    const [a, b] = [rings[k - 1], rings[k]], p = c[j], q = c[(j + 1) % 4], A = [p[0] * a[0], a[2], p[1] * a[1]], B = [q[0] * a[0], a[2], q[1] * a[1]], D = [p[0] * b[0], b[2], p[1] * b[1]], F = [q[0] * b[0], b[2], q[1] * b[1]], u = (v) => (j % 2 ? v[2] : v[0]) * 5;
    for (const v of [A, D, F, A, F, B]) { pos.push(...v); uv.push(u(v), v[1] * 3); }
  }
  const t = rings[rings.length - 1]; if (t[0] && t[1]) for (const v of [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]]) { pos.push(v[0] * t[0], t[2], v[1] * t[1]); uv.push(v[0] * 2, v[1] * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
};
export const mansard = () => roofGeo([[0.52, 0.52, 0], [0.45, 0.42, 0.68], [0.38, 0.2, 1]]);
/** Duas águas com a cumeeira para a rua (eixo z) e as empenas recuadas. */
const gable = () => { const g = roofGeo([[0.56, 0.55, -0.06], [0.0001, 0.55, 1]]); return g; };
const gableEnd = () => { const pos = [], uv = []; for (const [z, s] of [[-0.5, -1], [0.5, 1]]) { for (const [x, y] of s > 0 ? [[-0.5, 0], [0.5, 0], [0, 0.92]] : [[0.5, 0], [-0.5, 0], [0, 0.92]]) { pos.push(x, y, z); uv.push(x + 0.5, y); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; };
const gableTex = () => tex(256, 256, (g) => { g.fillStyle = '#f6ecd8'; g.fillRect(0, 0, 256, 256); g.strokeStyle = g.fillStyle = '#472d20'; g.lineWidth = 15; g.beginPath(); g.moveTo(0, 248); g.lineTo(256, 248); g.moveTo(0, 150); g.lineTo(256, 150); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(0, 256); g.lineTo(128, 0); g.lineTo(256, 256); g.moveTo(76, 256); g.lineTo(110, 150); g.moveTo(180, 256); g.lineTo(146, 150); g.stroke(); g.fillRect(98, 168, 60, 62); g.fillStyle = '#ffce7a'; g.fillRect(106, 176, 44, 46); g.fillStyle = '#472d20'; g.fillRect(126, 176, 4, 46); }, false);
export const slateTex = () => tex(256, 256, (g) => { const r = makeRng(31); g.fillStyle = '#c9ccd4'; g.fillRect(0, 0, 256, 256); for (let j = 0; j < 16; j++) for (let i = -1; i < 16; i++) { const v = 170 + r() * 85; g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(i * 16 + (j % 2) * 8, j * 16, 15, 14.5); g.fillStyle = 'rgba(30,30,46,.4)'; g.fillRect(i * 16 + (j % 2) * 8, j * 16 + 14, 15, 2); } });
export const tileTex = () => tex(256, 256, (g) => { const r = makeRng(37); g.fillStyle = '#b8b0a8'; g.fillRect(0, 0, 256, 256); for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { const v = 168 + r() * 87; const q = g.createLinearGradient(i * 21.3, 0, i * 21.3 + 21, 0); q.addColorStop(0, `rgb(${v * 0.62},${v * 0.55},${v * 0.5})`); q.addColorStop(0.45, `rgb(${v},${v},${v})`); q.addColorStop(1, `rgb(${v * 0.62},${v * 0.55},${v * 0.5})`); g.fillStyle = q; g.fillRect(i * 21.3, j * 21.3, 21.3, 21.3); g.fillStyle = 'rgba(50,16,8,.4)'; g.fillRect(i * 21.3, j * 21.3 + 18, 21.3, 3); } });
const dormer = () => join([P(box(1.5, 2, 1.7), 0xf3e8d2, 0, 1, 0), P(box(0.95, 1.4, 0.1), 0x2e4254, 0, 1, -0.86), P(box(0.1, 1.4, 0.14), 0xfaf2e0, 0, 1, -0.88), P(new THREE.CylinderGeometry(0.95, 0.95, 1.9, 8, 1, false, 0, Math.PI).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2).scale(1, 0.6, 1), 0x5a6888, 0, 2, 0), P(box(1.8, 0.16, 1.9), 0xf7edd8, 0, 2, 0)]);
const chimney = () => join([P(box(3.2, 3.6, 1.1), 0xe2d2b4, 0, 1.8, 0), P(box(3.5, 0.3, 1.4), 0xf2e6cc, 0, 3.7, 0), ...[-1.2, -0.4, 0.4, 1.2].flatMap((x, i) => [P(cyl(0.2, 0.27, 0.8 + (i % 2) * 0.3, 4), 0xc4552f, x, 4.25 + (i % 2) * 0.15, 0)])]);
const awning = () => { // toldo listrado com babado
  const parts = [], n = 8; for (let k = 0; k < n; k++) { const x = -2.75 + (k + 0.5) * (5.5 / n), c = k % 2 ? 0xffffff : 0xfff2dc; parts.push(P(box(5.5 / n, 0.09, 2.5), k % 2 ? 0xffffff : 0xf3e9da, x, 0, 0), P(box(5.5 / n - 0.03, 0.42, 0.06), c, x, -0.22, -1.25)); }
  return join(parts);
};
const cafe = () => join([P(cyl(0.05, 0.05, 2.7, 5), 0x7a5a3a, 0, 1.35, 0), P(new THREE.ConeGeometry(1.85, 0.75, 8), 0xffffff, 0, 2.85, 0), P(cyl(0.55, 0.55, 0.07, 10), 0xf4ead6, 0, 0.78, 0), P(cyl(0.2, 0.3, 0.76, 6), 0x33302c, 0, 0.38, 0), ...[0, 1.57, 3.14, 4.71].flatMap((a) => { const x = Math.cos(a) * 1.05, z = Math.sin(a) * 1.05; return [P(box(0.45, 0.08, 0.45), 0x9a6a3c, x, 0.5, z), P(box(0.08, 0.6, 0.45).rotateY(-a), 0x9a6a3c, x * 1.2, 0.8, z * 1.2), P(box(0.3, 0.5, 0.3), 0x5a4028, x, 0.25, z)]; })]);
export const lampPost = () => join([P(cyl(0.3, 0.46, 0.9, 8), IRON, 0, 0.45, 0), P(cyl(0.1, 0.17, 5.6, 8), IRON, 0, 3.4, 0), P(cyl(0.24, 0.24, 0.16, 8), IRON, 0, 2, 0), P(box(2.1, 0.1, 0.1), IRON, 0, 5.7, 0), P(cyl(0.09, 0.09, 1, 6), IRON, 0, 6.4, 0), ...[[-1, 5.75], [1, 5.75], [0, 6.85]].flatMap(([x, y]) => [P(cyl(0.2, 0.12, 0.18, 6), IRON, x, y, 0), P(new THREE.ConeGeometry(0.36, 0.34, 6), IRON, x, y + 0.92, 0)])]);
export const lampGlow = () => join([[-1, 6.2], [1, 6.2], [0, 7.3]].map(([x, y]) => P(cyl(0.33, 0.22, 0.6, 6), 0xffffff, x, y, 0)));
const planter = () => { const parts = [P(box(2, 0.7, 0.8), 0xcdb99a, 0, 0.35, 0)], r = makeRng(9); for (let k = 0; k < 13; k++) parts.push(P(new THREE.IcosahedronGeometry(0.27 + r() * 0.16, 0), [0x4f8a3a, 0x3f7a34, 0xe2558c, 0xf08ab0, 0xd8356c][k % 5], -0.85 + r() * 1.7, 0.85 + r() * 0.3, (r() - 0.5) * 0.6)); return join(parts); };
const ivy = () => { const parts = [], r = makeRng(12); for (let k = 0; k < 16; k++) { const d = r(); parts.push(P(new THREE.IcosahedronGeometry(0.42 + r() * 0.4, 0).scale(1, 0.8, 0.5), k % 5 === 4 ? 0xe05590 : [0x3f6f32, 0x52873c, 0x6b9a44][k % 3], (r() - 0.5) * 3.4 * (1 - d * 0.6), -d * 3.6 + 0.4, 0)); } return join(parts); };
const bench = () => join([P(box(2.2, 0.1, 0.6), 0x7a4e2e, 0, 0.5, 0), P(box(2.2, 0.5, 0.08), 0x7a4e2e, 0, 0.95, 0.3), ...[-0.9, 0.9].map((x) => P(box(0.1, 0.5, 0.6), IRON, x, 0.25, 0))]);
const cypress = () => { const f = (list) => new THREE.LatheGeometry(list.map(([r, y]) => new THREE.Vector2(r, y)), 7); return join([P(cyl(0.16, 0.24, 1.4, 4), 0x5a4030, 0, 0.7, 0), P(f([[0.05, 0.8], [1.02, 2], [1.28, 4.2], [1.12, 6]]), 0x3d6b30, 0, 0, 0), P(f([[1.14, 5.9], [0.8, 8.2], [0.36, 10.4], [0, 11.8]]), 0x558a3e, 0, 0, 0)]); };
const tuft = () => join([P(new THREE.IcosahedronGeometry(3.6, 0).scale(1.2, 1, 1.2), 0xd8d8c0, 0, 6.2, 0), P(new THREE.IcosahedronGeometry(2.4, 0), 0xffffff, 1.2, 8.6, 0.6)]);
const vine = () => { const parts = [P(cyl(0.06, 0.08, 1.2, 4), 0x6a4a30, 0, 0.6, 0)], r = makeRng(3); for (let k = 0; k < 3; k++) parts.push(P(new THREE.IcosahedronGeometry(0.66 + r() * 0.15, 0).scale(1.6, 0.95, 0.76), [0xb4d24c, 0x9cc044, 0xc6de5e][k], -1.02 + k * 1.02, 1.15 + (k % 2) * 0.16, 0)); return join(parts); };
/** Canteiro de 20 x 10: meio-fio de pedra, grama em dois tons, cerca viva baixa nas pontas e flores no meio. */
const lawnModel = () => {
  const r = makeRng(23), parts = [P(box(20.6, 0.3, 10.6), 0xe9dfcd, 0, 0.08, 0), P(box(19.6, 0.36, 9.6), 0x7fa548, 0, 0.1, 0)];
  for (let k = 0; k < 5; k++) parts.push(P(box(2, 0.02, 9.6), 0x91b655, -7.9 + k * 3.95, 0.3, 0));
  for (const x of [-9, 9]) parts.push(P(box(1.1, 0.95, 8.8), 0x4c7a36, x, 0.7, 0), P(box(0.9, 0.12, 8.6), 0x6b9a48, x, 1.2, 0));
  for (let k = 0; k < 34; k++) { const a = r() * 6.28, q = Math.sqrt(r()); parts.push(P(new THREE.IcosahedronGeometry(0.34 + r() * 0.2, 0), [0xe2558c, 0xf6c945, 0xffffff, 0xd8356c, 0x5a8f3c, 0xf08ab0][k % 6], Math.cos(a) * q * 4.6, 0.5, Math.sin(a) * q * 2.4)); }
  return join(parts);
};
const stall = () => { // banca do mercado: caixotes de flores e frutas sob lona listrada
  const parts = [], r = makeRng(14); for (const x of [-1.9, 1.9]) for (const z of [-1.1, 1.1]) parts.push(P(box(0.1, 2.6, 0.1), 0x6a4a30, x, 1.3, z));
  for (let k = 0; k < 8; k++) parts.push(P(box(0.52, 0.08, 2.9).rotateX(0.16), k % 2 ? 0xffffff : 0xf0e6d4, -1.82 + k * 0.52, 2.75, 0)); parts.push(P(box(3.9, 0.8, 1.3), 0x9a6c42, 0, 0.45, 0));
  for (let k = 0; k < 22; k++) parts.push(P(new THREE.IcosahedronGeometry(0.21, 0), pick([0xe2558c, 0xf5c542, 0xd83a2c, 0xf08a2c, 0xffffff, 0x8a5ac0, 0x5a9a3c], r()), -1.75 + (k % 11) * 0.35, 1, -0.35 + Math.floor(k / 11) * 0.7)); return join(parts);
};
const glowTex = () => tex(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 1, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.4, 'rgba(255,255,255,.4)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }, false);
const SHOP = [['CAFÉ', '#7d1f2b', '#ffe9b0'], ['PÂTISSERIE', '#f4e2c4', '#8a3a24'], ['FLEURS', '#2f6b4a', '#ffd6e4'], ['LIBRAIRIE', '#27405f', '#ffe9b0'], ['BISTRO', '#1f2f2a', '#ffd98a'], ['VINS', '#5a1f38', '#ffe0c0'], ['GELATO', '#f2d8c0', '#b0402f'], ['HOTEL', '#26303c', '#ffe3a8']];

// ------------------------------------------------------------------ pisos (usados por world.js)
/** Paralelepípedo em leque, com juntas, remendos e brilho de uso. */
export const setts = () => tex(512, 512, (g) => { const r = makeRng(61); g.fillStyle = '#6d6259'; g.fillRect(0, 0, 512, 512); for (let j = 0; j < 26; j++) for (let i = 0; i < 24; i++) { const c = 128 + r() * 58, x = i * 21.4 + (j % 2) * 10.7, y = j * 19.7 + Math.sin((i / 24) * Math.PI * 4) * 5; g.fillStyle = `rgb(${c + 6},${c * 0.95},${c * 0.88})`; for (const [ox, oy] of [[0, 0], [-512, 0], [0, -512]]) { g.beginPath(); g.roundRect(x + ox, y + oy, 19, 17, 5); g.fill(); } g.fillStyle = 'rgba(255,244,224,.14)'; g.fillRect(x + 3, y + 2, 11, 4); } });
/** Lajes claras das praças e das varandas. */
export const slabs = () => tex(512, 512, (g) => { const r = makeRng(67); for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) { const c = 188 + r() * 36; g.fillStyle = `rgb(${c},${c * 0.93},${c * 0.84})`; g.fillRect(i * 128 + (j % 2) * 64, j * 64, 127, 63); g.fillStyle = 'rgba(80,64,50,.42)'; g.fillRect(i * 128 + (j % 2) * 64, j * 64, 128, 2); g.fillRect(i * 128 + (j % 2) * 64, j * 64, 2, 64); } for (let k = 0; k < 3000; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,250,240' : '70,55,45'},.09)`; g.fillRect(r() * 512, r() * 512, 3, 3); } });
/** Saibro claro da estrada dos vinhedos, com trilhas de roda. */
export const gravel = () => tex(512, 512, (g) => { const r = makeRng(71); g.fillStyle = '#c0a483'; g.fillRect(0, 0, 512, 512); for (const x of [120, 340]) for (let y = 0; y < 512; y += 6) { g.fillStyle = 'rgba(150,118,86,.32)'; g.fillRect(x + Math.sin((y / 512) * Math.PI * 2) * 12, y, 58 + r() * 12, 7); } for (let k = 0; k < 6500; k++) { const c = 130 + r() * 110; g.fillStyle = `rgba(${c},${c * 0.88},${c * 0.72},.5)`; g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3); } });
export const asphalt = () => tex(512, 512, (g) => { const r = makeRng(73); g.fillStyle = '#63616a'; g.fillRect(0, 0, 512, 512); for (let k = 0; k < 9000; k++) { const c = 70 + r() * 80; g.fillStyle = `rgba(${c},${c},${c + 6},.35)`; g.fillRect(r() * 512, r() * 512, 2, 2); } for (let k = 0; k < 7; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '70,68,74' : '122,118,120'},.35)`; g.fillRect(r() * 440, r() * 440, 40 + r() * 90, 30 + r() * 100); } g.strokeStyle = 'rgba(40,38,44,.55)'; g.lineWidth = 1.5; for (let k = 0; k < 6; k++) { let x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 8; q++) { x += (r() - 0.5) * 60; y += r() * 30; g.lineTo(x, y); } g.stroke(); } });

/** Piso da rota por lugar: avenida e porto de asfalto, centro de paralelepípedo, praças de laje e vinhedo de saibro. */
export function floorAt(track, i) {
  const x = track.X[i], z = track.Z[i];
  if (z < -515 && x > 800) return 'dirt';
  if (z < -740) return 'cement';
  if (x > 762 && z < -350 && z > -470) return 'cement';
  if (z < -384 && x > -270 && x < 110) return 'cement';
  if (z < -330 && x < 712) return 'cobble';
  if (track.BRIDGE[i] && x < 0) return 'cobble';
  return 'asphalt';
}

export function buildEuropa(track, parent, { fast = false, low = false } = {}) {
  const root = new THREE.Group(); root.name = 'europa'; parent.add(root);
  const T = track.terrain, def = track.def, L = track.length, city = europaCity(track), rng = makeRng(2026), near = track.newNear();
  const gy = (x, z) => (T.contains(x, z) ? T.heightAt(x, z) : -4), C = new THREE.Color(), { inst: put, mesh } = instancer(root, low);
  const near2 = track.newNear();
  // setores grandes (menos chamadas de desenho), com as pecas em ordem de vizinhanca: o Culler as testa em blocos de 16
  const cell = (o) => { let a = Math.floor(o.x / 45) + 64, b = Math.floor(o.z / 45) + 64, k = 0; for (let i = 0; i < 7; i++) k |= (((a >> i) & 1) << (2 * i)) | (((b >> i) & 1) << (2 * i + 1)); return k; };
  const inst = (geo, mat, items, o = {}) => put(geo, mat, items.map((it) => [cell(it), it]).sort((a, b) => a[0] - b[0]).map((e) => e[1]), { ...o, size: 640, reach: o.reach ?? (o.detail ? o.detail * 1.5 : 0) });
  const V = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), V2 = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), PL = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const free = (x, z, m) => { track.nearest(x, z, -1, near); return near.dist > track.edgeAt(near.idx) + m && !track.branchAt(x, z, m); };
  const unit = box(1, 1, 1).translate(0, 0.5, 0), loc = (b, a, q) => ({ x: b.x + a * Math.cos(b.yaw) - q * Math.sin(b.yaw), z: b.z + a * Math.sin(b.yaw) + q * Math.cos(b.yaw), yaw: b.yaw });
  const night = [], glow = (m, a, b, prop = 'emissiveIntensity') => { night.push([m, prop, a, b]); return m; }; // [material, propriedade, tarde, noite]
  const W = {}, wall = (k) => (W[k] ||= glow(WALLS[k](), k === 'liso' ? 0 : 0.34, k === 'liso' ? 0 : k === 'gotico' ? 0.95 : 1.15));
  const slate = new THREE.MeshStandardMaterial({ map: slateTex(), roughness: 0.62 }), tiles = new THREE.MeshStandardMaterial({ map: tileTex(), roughness: 0.85 });
  const lampMat = glow(new THREE.MeshStandardMaterial({ color: 0xfff0cc, emissive: 0xffb347, emissiveIntensity: 1 }), 0.9, 3.2);
  const halo = glowTex(), pool = glow(new THREE.MeshBasicMaterial({ map: halo, color: 0xffa648, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 0.05, 0.42, 'opacity');
  const kit = { track, root, T, L, gy, inst, mesh, unit, loc, V, V2, PL, wall, slate, tiles, glow, lampMat, free, near, rng, low, city, halo, C, mansard };

  // ---------------------------------------------------------------- quarteirões
  const TONE = { hotel: [0xffffff, 0xfff0d4, 0xf6e4c4, 0xf2f4fa, 0xffe6d6], palazzo: [0xffe0a0, 0xf4b79a, 0xfff2da, 0xf2c878, 0xcfe0d8, 0xf7d3c4, 0xe8b088, 0xd4dcec, 0xffeccc], enxaimel: [0xffffff, 0xfff0d6, 0xffe2c0, 0xf4e6d8], porto: [0xffffff, 0xffd8b8, 0xf6b8a0, 0xd8d4cc, 0xffe8c8] };
  const by = { hotel: [], palazzo: [], enxaimel: [], porto: [] }, trim = [], mans = [], hips = [], gab = [], ends = [], dorm = [], chim = [], shop = [], awn = [];
  for (const b of city.buildings) {
    const v = b.seed, top = b.y + b.h, tone = pick(TONE[b.kind], v), at = { x: b.x, z: b.z, yaw: b.yaw }; track.nearest(b.x, b.z, -1, near); const d = near.dist;
    by[b.kind].push({ ...at, y: b.y - 1.5, sx: b.w, sy: b.h + 1.5, sz: b.depth, c: tone });
    if (b.kind === 'hotel') {
      const h = 4.6 + frac(v * 7) * 1.4; trim.push({ ...at, y: top - 0.35, sx: b.w + 1.1, sy: 0.7, sz: b.depth + 1.1, c: 0xfff4de });
      if (d < 130) trim.push({ ...at, y: b.y + b.base + 4.1, sx: b.w + 0.7, sy: 0.4, sz: b.depth + 0.7, c: 0xfff4de });
      mans.push({ ...at, y: top + 0.3, sx: b.w, sy: h, sz: b.depth, c: [0x5a6a92, 0x52618a, 0x64739a, 0x4c5a80][Math.floor(v * 4)] });
      if (d < 260) for (const s of [-1, 1]) for (let a = -b.w / 2 + 2.6; a < b.w / 2 - 1.6; a += 3.9) dorm.push({ ...loc(b, a, (s * b.depth) / 2 - s * 0.95), yaw: b.yaw + (s > 0 ? Math.PI : 0), y: top + 0.6 });
      for (const a of v < 0.5 ? [-0.46, 0.46] : [-0.46, 0.02, 0.46]) chim.push({ ...loc(b, a * b.w, 0.6), yaw: b.yaw + Math.PI / 2, y: top + h * 0.45, s: 1.05 });
    } else if (b.kind === 'enxaimel') {
      const h = b.w * (0.62 + v * 0.18); gab.push({ ...at, y: top, sx: b.w, sy: h, sz: b.depth, c: pick(TILE, v) }); ends.push({ ...at, y: top, sx: b.w, sy: h, sz: b.depth, c: tone });
      if (v < 0.5) chim.push({ ...loc(b, b.w * 0.24, 1), y: top + h * 0.3, s: 0.62 });
    } else if (b.kind === 'palazzo') {
      trim.push({ ...at, y: top - 0.3, sx: b.w + 0.9, sy: 0.5, sz: b.depth + 0.9, c: 0xfbeed6 }); hips.push({ ...at, y: top + 0.1, sx: b.w + 1.6, sy: 3.2 + v * 1.4, sz: b.depth + 1.6, c: pick(TILE, frac(v * 5)) });
      if (v < 0.6) chim.push({ ...loc(b, b.w * 0.22, 1.4), y: top + 1, s: 0.72 });
    } else gab.push({ ...at, yaw: b.yaw + Math.PI / 2, y: top, sx: b.depth, sy: 3.6, sz: b.w, c: pick([0xb8694a, 0xd87a4c, 0x9a6a5c, 0xe09060, 0x8c8490], v) });
    if (d < 62 && b.kind !== 'enxaimel') for (let a = -b.w / 2 + 3.2; a < b.w / 2 - 2.4; a += 6.2) {
      const y = b.y + b.base; shop.push({ ...loc(b, a, -b.depth / 2 - 0.09), y, yaw: b.yaw + Math.PI });
      if (frac(v * 13 + a) < 0.78) awn.push({ ...loc(b, a, -b.depth / 2 - 1.25), y: y + 3.7, rx: -0.28, c: pick([0xf6ead0, 0xb8283c, 0xf6ead0, 0x2f6b52, 0xd8742c, 0xf6ead0], frac(v * 7 + a)) });
    }
  }
  for (const [k, items] of Object.entries(by)) inst(unit, wall(k), items);
  inst(unit, PL, trim, { cast: false }); inst(mansard(), slate, mans); inst(hipRoof(), tiles, hips); inst(gable(), Object.assign(tiles.clone(), { side: THREE.DoubleSide }), gab); inst(gableEnd(), glow(new THREE.MeshStandardMaterial({ map: gableTex(), roughness: 0.9 }), 0, 0), ends, { cast: false });
  inst(dormer(), V, dorm, { far: farOf(dormer), cast: false, detail: 260 }); inst(chimney(), V, chim, { far: farOf(chimney), detail: 340, cast: false });
  inst(new THREE.PlaneGeometry(6, 4.2).translate(0, 2.1, 0), glow(shopMat(SHOP, 'eu-shop', '#efe2ca'), 0.4, 1.1), shop, { cast: false }); inst(awning(), V, awn);

  // ---------------------------------------------------------------- cais, muros e parapeitos
  {
    const cap = join([P(box(2.42, 1.1, 0.55), 0xffffff, 0, 0.55, 0), P(box(2.44, 0.22, 0.85), 0xfff6e4, 0, 1.18, 0)]), bal = join([P(box(2.24, 0.2, 0.55), 0xffffff, 0, 1.2, 0), P(box(2.24, 0.16, 0.5), 0xffffff, 0, 0.08, 0), ...[-0.85, -0.3, 0.3, 0.85].map((x) => P(new THREE.CylinderGeometry(0.12, 0.18, 1.1, 5, 1, true), 0xffffff, x, 0.6, 0))]);
    const R = (k) => city.rails.filter((r) => r.kind === k), covers = { cozinha: 0xe8ece8, museu: 0xd8c4a4, galeria: 0x8a7e72, adega: 0xb09070, vitrais: 0xd8c8a8, correio: 0xa86a4c, jardim: 0xe2d3b8, descida: 0xc4b294, escada: 0xe2d3b8, alfandega: 0xc8a888 };
    inst(cap, V, R('cais').map((r) => ({ ...r, c: STONE })));
    inst(unit, wall('liso'), R('muralha').map((r) => ({ ...r, y: r.y - 2, sx: 2.6, sy: r.h + 2, sz: 1.1, c: 0xd8c6a6 }))); inst(unit, PL, R('muralha').filter((_, k) => k % 2).map((r) => ({ ...r, y: r.y + r.h - 0.05, sx: 1.3, sy: 0.55, sz: 1.15, c: 0xd8c6a6 })));
    inst(unit, wall('liso'), R('mureta').map((r) => ({ ...r, y: r.y - 1.5, sx: 2.6, sy: r.h + 1.5, sz: 0.9, c: 0xccb898 })));
    inst(unit, wall('liso'), R('parede').map((r) => ({ ...r, y: r.y - 1, sx: 2.4, sy: r.h + 1, sz: 0.7, c: covers[r.br.cover] || 0xd8c8a8 })));
    kit.balustrade = bal;
    // muro do cais, com hera florida pendurada
    const pos = [], uv = [], idx = [], hang = [], qmat = new THREE.MeshStandardMaterial({ map: wall('liso').map, color: 0xd9c8aa, roughness: 0.95, side: THREE.DoubleSide });
    for (const [z, back] of [[-57.6, 5], [-312.4, -5]]) for (let x = -960; x < 1420; x += 4) {
      const b = pos.length / 3; for (const q of [x, x + 4]) { const y = Math.max(1, gy(q, z + back)); pos.push(q, y + 0.05, z, q, -9.5, z); uv.push(q / 24, y / 24, q / 24, -9.5 / 24); }
      idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); if (frac(Math.sin(x * 3.1 + z) * 437) < 0.5 && !track.branchAt(x, z, 4)) hang.push({ x, z: z - Math.sign(back) * 0.35, y: Math.max(1, gy(x, z + back)) + 0.5, yaw: back > 0 ? 0 : Math.PI, s: 0.8 + frac(x * 0.37) * 0.6 });
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); mesh(g, qmat); inst(ivy(), V2, hang, { cast: false, detail: 420 });
  }

  // ---------------------------------------------------------------- rua: postes, mesas, floreiras, bancos e carros
  {
    const lamps = [], tables = [], pots = [], benches = [], inTown = (x, z, y) => y < 8 || z < -770;
    const lamp = (x, z, yaw) => { if (free(x, z, 0.4)) lamps.push({ x, z, y: gy(x, z), yaw }); };
    for (let x = -900; x < 1390; x += 27) { lamp(x, -52, 0); lamp(x + 9, -319, 0); }
    for (let s = 0, k = 0; s < L; s += 21, k++) {
      const p = track.pointAt(s), y = track.elevAt(s), sg = k % 2 ? 1 : -1, d = sg * (track.edgeAt(p.idx) + 1.2), x = p.x + p.nx * d, z = p.z + p.nz * d; if (track.BRIDGE[p.idx] || !inTown(x, z, y) && k % 3) continue;
      if (Math.abs(gy(x, z) - y) < 2.5) lamp(x, z, Math.atan2(p.tz, p.tx));
    }
    for (let s = 0; s < L; s += 4.4) {
      const p = track.pointAt(s), y = track.elevAt(s), e = track.edgeAt(p.idx), kind = styleAt(p.x, p.z); if (track.BRIDGE[p.idx] || y > 7 || p.x > 640 && p.z < -340) continue;
      for (const sg of [-1, 1]) {
        const v = frac(Math.sin(s * 1.37 + sg) * 4375.5), d = sg * (e + 2.6 + v * 1.8), x = p.x + p.nx * d, z = p.z + p.nz * d; if (!free(x, z, 1.5) || onStreet(track, x, z, 2) || Math.abs(gy(x, z) - y) > 1.2) continue;
        if (v < (kind === 'porto' ? 0.12 : 0.46)) tables.push({ x, z, y: gy(x, z), yaw: v * 6, c: pick([0xfff6e4, 0xfff6e4, 0xc22f40, 0x2f7a5a, 0xf2b04a], frac(v * 31)) }); else if (v < 0.72) pots.push({ x, z, y: gy(x, z), yaw: Math.atan2(p.tz, p.tx) }); else if (v < 0.8) benches.push({ x, z, y: gy(x, z), yaw: Math.atan2(p.tz, p.tx) + (sg > 0 ? 0 : Math.PI) });
      }
    }
    for (let x = -640; x < 330; x += 9) for (const z of [-44, -34]) if (free(x, z, 1.5)) (frac(x * 0.137 + z) < 0.4 ? benches : pots).push({ x, z, y: gy(x, z), yaw: 0 });
    for (let x = -262; x < 62; x += 11) for (let z = -496; z < -404; z += 11) { // miolo da praca: canteiros, bancos e mesas em volta da fonte
      const v = frac(x * 0.173 + z * 0.291), q = Math.hypot(x + 110, z + 455); if (q < 15 || v > 0.62 || !free(x, z, 8) || Math.abs(gy(x, z)) > 0.4) continue;
      const o = { x: x + (v - 0.3) * 6, z: z + (frac(v * 37) - 0.5) * 6, y: gy(x, z), yaw: v * 6 }; if (v < 0.2) pots.push(o); else if (v < 0.36) benches.push(o); else if (v < 0.52) tables.push({ ...o, c: pick([0xfff6e4, 0xc22f40, 0x2f7a5a, 0xf2b04a], frac(v * 31)) }); else lamps.push(o);
    }
    // canteiros gramados onde sobra calcada: margem do rio, praca e largos
    const lawns = [], heavy = city.buildings.filter((b) => track.nearest(b.x, b.z, -1, near).dist < 130), clear = (x, z, r) => !onStreet(track, x, z, r) && !heavy.some((b) => Math.hypot(b.x - x, b.z - z) < b.radius + r * 0.8);
    const lawn = (x, z, yaw) => {
      const c = Math.cos(yaw), s = Math.sin(yaw), y = gy(x, z); if (y > 8 || y < -0.4 || lawns.some((l) => Math.hypot(l.x - x, l.z - z) < 17) || Math.hypot(x - 151, z - 47) < 58 || Math.hypot(x + 90, z + 462) < 20 || !clear(x, z, 8)) return;
      for (const a of [-9, 0, 9]) for (const b of [-4.6, 4.6]) { const px = x + a * c - b * s, pz = z + a * s + b * c; if (!free(px, pz, 2.6) || Math.abs(gy(px, pz) - y) > 0.25) return; }
      lawns.push({ x, z, y, yaw, sx: 1, sy: 1, sz: 1 });
    };
    for (let x = -890; x < 1370; x += 23) for (const z of [-42, -29, -335, -350]) lawn(x, z, 0);
    for (let x = 335; x < 760; x += 24) lawn(x, -33.4, 0);
    for (let x = -240; x < 60; x += 27) for (const z of [-486, -470, -440, -424]) lawn(x, z, 0);
    for (let s = 0; s < L; s += 7) { const p = track.pointAt(s); for (const sg of [-1, 1]) for (const o of [15, 28, 41]) { const d = sg * (track.edgeAt(p.idx) + o); lawn(p.x + p.nx * d, p.z + p.nz * d, Math.atan2(p.tz, p.tx)); } }
    inst(lawnModel(), V, lawns, { detail: 300, cast: false });
    inst(lampPost(), V, lamps, { far: farOf(lampPost), detail: 420 }); inst(lampGlow(), lampMat, lamps, { cast: false }); kit.lamps = lamps;
    inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), pool, lamps.map((l) => ({ x: l.x, z: l.z, y: l.y + 0.16, sx: 19, sz: 19, sy: 1 })), { cast: false });
    inst(cafe(), V, tables, { far: farOf(cafe), detail: 300, cast: false }); inst(new THREE.ConeGeometry(1.8, 0.7, 6).translate(0, 2.84, 0), V, tables, { detail: 300 }); inst(planter(), V, pots, { detail: 280, cast: false }); inst(bench(), V, benches, { detail: 240, cast: false });
    const cars = [], taxi = []; for (const c of city.cars) (c.seed > 0.82 ? taxi : cars).push({ ...c, c: c.seed > 0.82 ? 0xf2f2ee : pick([0xf2f2ee, 0xb9bec4, 0x23272d, 0x9a2430, 0x2a4a78, 0xe8dcc4, 0x4f6a5a], frac(c.seed * 917)) });
    const carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25 }); inst(carModel(), carMat, cars, { far: farOf(carModel), detail: 420 }); inst(taxiModel(), carMat, taxi, { far: farOf(taxiModel), detail: 420 });
  }

  // ---------------------------------------------------------------- árvores, vinhedos e colinas do horizonte
  if (!fast) {
    const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    if (!low) leaf.onBeforeCompile = (sh) => { // folhas: celulas de 0,55 u com tom proprio e vao escuro entre elas; ao longe vira cor lisa (sem cintilar)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLeaf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vLeaf;
        vec3 lh(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        float lk = 1.0 - smoothstep(45.0, 120.0, vViewPosition.z);
        if (lk > 0.0 && vLeaf.y > 2.0) {
          vec3 q = vLeaf * 1.8, c0 = floor(q), f = fract(q); float d1 = 9.0, id = 0.0;
          for (int i = 0; i < 8; i++) { vec3 o = vec3(i & 1, (i >> 1) & 1, i >> 2) + step(0.5, f) - 1.0, h = lh(c0 + o); float d = length(o + 0.2 + h * 0.6 - f); if (d < d1) { d1 = d; id = h.x; } }
          diffuseColor.rgb *= mix(1.0, (0.72 + 0.62 * id) * (1.12 - 0.75 * smoothstep(0.3, 0.75, d1)), lk);
        }`);
    };
    const pl = [[], []], cy = [], far = [];
    for (const t of city.trees) {
      const o = { x: t.x, z: t.z, y: t.y - 0.3, yaw: t.seed * 6.28, s: t.s };
      if (t.kind === 'cipreste') cy.push(o); else if (t.kind === 'platano') pl[t.seed < 0.5 ? 0 : 1].push({ ...o, s: t.s * 0.95, c: C.setHSL(0.13 + frac(t.seed * 37) * 0.1, 0.62, 0.42 + frac(t.seed * 11) * 0.1).getHex() }); else far.push({ ...o, c: C.setHSL(0.18 + frac(t.seed * 37) * 0.12, 0.45, 0.27 + frac(t.seed * 11) * 0.12).getHex() });
    }
    pl.forEach((l, k) => inst(crownModel(51 + k, 9), leaf, l, { detail: 640 })); inst(cypress(), leaf, cy, { size: 130, detail: 420 }); const deep = far.map((o) => (track.nearest(o.x, o.z, -1, near2), near2.dist > 150)); // mata longe da rua: copa de um tufo
    inst(crownModel(60, 4), leaf, far.filter((_, k) => !deep[k]), { detail: 420, reach: 1400, cast: false }); inst(tuft(), leaf, far.filter((_, k) => deep[k]), { detail: 900, reach: 1400, cast: false });
    const rows = []; // fileiras de videira que seguem a curva de nível
    for (let z = -812; z < -478; z += 5.2) for (let x = 806; x < 1296; x += 3.05) {
      const y = gy(x, z); if (y < 10 || !free(x, z, 3.2) || frac(Math.floor(x / 74) * 0.37 + Math.floor(z / 60) * 0.71) < 0.1 || (x % 74 < 5) || Math.hypot(gy(x + 3, z) - gy(x - 3, z), gy(x, z + 3) - gy(x, z - 3)) / 6 > 1.15) continue;
      rows.push({ x, z, y, yaw: 0, rz: Math.atan2(gy(x + 1.5, z) - gy(x - 1.5, z), 3), s: 0.92 + frac(x * 0.31 + z) * 0.24 });
    }
    inst(vine(), leaf, rows, { size: 110, detail: 400, cast: false });
    // serras em camadas azuis e lilases atrás de tudo
    const hill = (r0, h, seed, col) => { const pos = [], c = [], idx = [], n = 120, a = new THREE.Color(col); for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2, y = h * (0.55 + 0.25 * Math.sin(t * 5 + seed) + 0.16 * Math.sin(t * 11 + seed * 2) + 0.08 * Math.sin(t * 23 + seed)), x = 280 + Math.cos(t) * r0 * 1.15, z = -330 + Math.sin(t) * r0; const gap = Math.min(1, Math.max(0, (Math.abs(z + 185) - 120) / 160)); pos.push(x, -30, z, x, Math.max(6, y * (0.25 + 0.75 * gap)), z); c.push(a.r * 0.8, a.g * 0.8, a.b * 0.85, a.r, a.g, a.b); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = mesh(g, hillMat); m.castShadow = m.receiveShadow = false; m.userData.noCull = true; m.frustumCulled = false; };
    const hillMat = glow(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: false }), 1, 0.22, 'bright');
    hill(1330, 210, 1.3, 0x8a5f86); hill(1230, 150, 3.7, 0x6d4f78); hill(1140, 95, 5.9, 0x54476a);
  }

  const marks = buildMarks(kit);
  inst(stall(), V, kit.stalls, { far: farOf(stall) }); inst(lampPost(), V, kit.bridgeLamps, { far: farOf(lampPost) }); inst(lampGlow(), lampMat, kit.bridgeLamps, { cast: false });
  const sky = buildSky(root), water = buildWater(track, root, def.flood || 0);

  // ---------------------------------------------------------------- desvios e atalhos
  const covers = [], decks = [], floats = [], gates = [], doors = [], arrows = [];
  const along = (b, step, fn) => { const n = Math.max(1, Math.floor(b.len / step)); for (let k = 0; k <= n; k++) { const f = k / n, q = track.branchPoint(b, f, {}), j = Math.min(b.y.length - 1, Math.round(f * (b.y.length - 1))); track.nearest(q.x, q.z, -1, near); fn({ x: q.x, z: q.z, yaw: Math.atan2(q.tz, q.tx), tx: q.tx, tz: q.tz, y: b.deck ? b.y[j] : gy(q.x, q.z), g: gy(q.x, q.z), j, out: near.dist > track.edgeAt(near.idx) + b.hw + 1, off: near.dist > track.edgeAt(near.idx), k, n }); } };
  const side = (q, d, y) => ({ x: q.x - q.tz * d, z: q.z + q.tx * d, y: q.y + y, yaw: q.yaw });
  const deckMat = { terraco: slabs(), varanda: slabs(), arcada: slabs(), nave: slabs(), mezanino: slabs(), claustro: setts(), cais: slabs(), telhados: slabs() };
  const wood = tex(256, 256, (g) => { const r = makeRng(8); for (let j = 0; j < 8; j++) { const c = 150 + r() * 50; g.fillStyle = `rgb(${c},${c * 0.74},${c * 0.52})`; g.fillRect(0, j * 32, 256, 31); g.fillStyle = 'rgba(60,34,18,.5)'; g.fillRect(0, j * 32 + 30, 256, 2); for (let k = 0; k < 14; k++) { g.fillStyle = 'rgba(70,40,22,.16)'; g.fillRect(r() * 200, j * 32 + r() * 28, 30 + r() * 60, 1.5); } } });
  const plank = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.85 });
  for (const b of track.branches) {
    const g = new THREE.Group(), roof = new THREE.Group(), S = [], under = [], arc = [], R = []; root.add(g); g.add(roof);
    if (b.deck && b.float) { // balsas: pontões que sobem com a água
      const im = new THREE.InstancedMesh(join([P(box(5.6, 0.35, b.hw * 2 + 1.6), 0xffffff, 0, -0.18, 0), P(box(5.2, 1.5, 2), 0x8a4a34, 0, -1, b.hw * 0.6), P(box(5.2, 1.5, 2), 0x8a4a34, 0, -1, -b.hw * 0.6), ...[-1, 1].flatMap((s) => [P(box(0.18, 1.2, 0.18), 0x5a4030, -2.6, 0.6, s * (b.hw + 0.7)), P(box(5.8, 0.12, 0.12), 0xe8dcc0, 0, 1.15, s * (b.hw + 0.7)), P(cyl(0.5, 0.5, 0.35, 10).rotateX(Math.PI / 2), 0xd83a2c, 0, 0.6, s * (b.hw + 0.9))])]), V, 200);
      im.userData.noCull = true; im.frustumCulled = false; im.receiveShadow = true; g.add(im); floats.push({ b, im, at: [], all: [] }); along(b, 5.8, (q) => floats[floats.length - 1].all.push(q));
    } else if (b.deck) {
      const pos = [], uv = [], idx = [], P0 = b.pts; let v = 0;
      const W = 10; // colunas: sobre a rua o tabuleiro afunda, e a emenda segue a borda da calcada
      P0.forEach((p, k) => {
        const q = P0[Math.min(P0.length - 1, k + 1)], o = P0[Math.max(0, k - 1)], l = Math.hypot(q.x - o.x, q.z - o.z) || 1, nx = -(q.z - o.z) / l, nz = (q.x - o.x) / l; if (k) v += Math.hypot(p.x - o.x, p.z - o.z);
        for (let c = 0; c <= W; c++) {
          const d = (c / W * 2 - 1) * (b.hw + 1.4), x = p.x + nx * d, z = p.z + nz * d; track.nearest(x, z, -1, near);
          pos.push(x, b.y[k] + (Math.abs(b.y[k] - track.elevAt(near.s)) < 1.2 ? Math.max(-0.4, Math.min(0.07, (near.dist - track.edgeAt(near.idx)) * 0.12)) : 0.07), z); uv.push(d / 9, v / 9);
          if (k && c) { const a = k * (W + 1) + c, e = a - W - 1; idx.push(e - 1, e, a - 1, e, a, a - 1); }
        }
      });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const m = mesh(geo, b.cover === 'conves' ? plank : new THREE.MeshStandardMaterial({ map: deckMat[b.cover], roughness: 0.88, side: THREE.DoubleSide }), 0, 0, 0, 0, g); m.castShadow = false;
      const warm = { terraco: 'hotel', varanda: 'palazzo', arcada: 'palazzo', claustro: 'palazzo', telhados: 'porto', cais: 'porto', mezanino: 'classico', nave: 'liso' }[b.cover];
      along(b, 6, (q) => { // embaixo: arcada de lojas; na rampa, maciço de pedra; sobre rua, só pilares
        if (!q.out || b.cover === 'conves') return; const h = q.y - q.g; if (h < 0.5) return;
        const road = onStreet(track, q.x, q.z, b.hw) || track.branchAt(q.x, q.z, 2, {}, track.branches.filter((o) => o !== b && !o.deck)), w = b.hw * 2 + 2.8;
        S.push({ ...side(q, 0, -0.75), sx: 6.3, sy: 0.8, sz: w + 0.5, c: 0xf2e4c8 });
        if (road || b.cover === 'mezanino') { if (q.k % 2) for (const s of [-1, 1]) S.push({ ...side(q, s * b.hw, -h - 1), sx: 1, sy: h + 0.4, sz: 1, c: 0xe2d2b4 }); }
        else { under.push({ ...side(q, 0, -h - 1.5), sx: 6.3, sy: h + 0.8, sz: w - 0.6, c: h > 5 ? 0xffffff : 0xe8dac0, liso: h <= 5 }); if (h > 4.4) for (const s of [-1, 1]) arc.push({ ...side(q, s * (w / 2 - 0.2), -h), yaw: q.yaw + (s > 0 ? 0 : Math.PI) + 0 }); }
      });
      inst(unit, wall(warm || 'liso'), under.filter((o) => !o.liso), { to: g }); inst(unit, wall('liso'), under.filter((o) => o.liso), { to: g });
      if (arc.length && b.cover !== 'nave') inst(new THREE.PlaneGeometry(6, 4.2).translate(0, 2.1, 0), shopMat(SHOP, "eu-shop", "#efe2ca"), arc, { cast: false, to: g });
      inst(kit.balustrade, V, city.rails.filter((r) => r.kind === 'deck' && r.br === b).map((r) => ({ ...r, c: b.cover === 'conves' ? 0xffffff : 0xf0e2c6 })), { to: g, cast: false, detail: 420 });
      if (['terraco', 'varanda', 'telhados'].includes(b.cover)) { const t = []; along(b, 7, (q) => { if (q.out && q.y - q.g > 4) for (const s of [-1, 1]) t.push({ ...side(q, s * (b.hw + 2.6), -0.9), c: pick([0xfff6e4, 0xc22f40, 0xf2b04a], frac(q.k * 0.37 + s)) }); }); inst(cafe(), V, t.filter((q) => !onStreet(track, q.x, q.z, 1) && free(q.x, q.z, 0) && !track.branchAt(q.x, q.z, 0.8)), { to: g }); }
    } else {
      const H = { cozinha: 4, museu: 5.6, galeria: 5.4, adega: 5.2, vitrais: 5, correio: 4.6 }[b.cover], light = [], stuff = [];
      along(b, 3, (q) => {
        if (!q.out) return; const e = b.hw + 0.55, s = q.k % 2 ? 1 : -1;
        if (H) { roof_(q, H, R, b); if (q.k % 3 === 1) light.push({ ...side(q, 0, H - 0.7), sx: 1.4, sy: 0.2, sz: 0.5 }); }
        if (b.cover === 'cozinha') { S.push({ ...side(q, s * e, 0), sx: 2.8, sy: 1.05, sz: 0.7, c: 0xc9d0d2 }); stuff.push({ ...side(q, s * e, 1.05), s: 0.55, c: pick([0xd86a2c, 0xc0c6c8, 0xb84a34], frac(q.k * 0.37)) }); }
        if (b.cover === 'museu') S.push({ ...side(q, s * e, 1.5), sx: 2, sy: 1.9, sz: 0.2, c: 0xc99a3c }, { ...side(q, s * (e - 0.12), 1.7), sx: 1.6, sy: 1.5, sz: 0.2, c: pick([0x4a6a8a, 0x8a4a3a, 0x5a7a4a, 0xb08a5a], frac(q.k * 0.41)) });
        if (b.cover === 'galeria') S.push({ ...side(q, s * e, 2.8), sx: 3.1, sy: 0.35, sz: 0.35, c: 0xb0422c }, { ...side(q, -s * e, 3.4), sx: 3.1, sy: 0.25, sz: 0.25, c: 0x5a6a72 });
        if (b.cover === 'adega') stuff.push({ ...side(q, s * (e - 0.1), 1.1), s: 1.05, c: 0xa8683c }, { ...side(q, s * (e - 0.1), 3.1), s: 0.95, c: 0x96582f });
        if (b.cover === 'correio') S.push({ ...side(q, s * e, 0), sx: 3, sy: 0.8, sz: 0.8, c: 0x3a4046 }, { ...side(q, s * e, 0.8), sx: 1.1, sy: 0.8, sz: 0.6, c: pick([0xb8864a, 0x7a4a34, 0x2f5f8a, 0xa83a34], frac(q.k * 0.41)) });
        if (b.cover === 'jardim') { S.push({ ...side(q, s * e, 0), sx: 2.4, sy: 0.7, sz: 0.7, c: 0x5f8a3c }); if (q.k % 4 === 0) { for (const w of [-1, 1]) S.push({ ...side(q, w * (b.hw + 1), 0), sx: 0.35, sy: 5.2, sz: 0.35, c: 0xf0e4cc }); S.push({ ...side(q, 0, 5.2), sx: 0.35, sy: 0.35, sz: b.hw * 2 + 3, c: 0xf0e4cc }); } stuff.push({ ...side(q, s * e, 0.9), s: 0.7, c: pick([0xe2558c, 0xf08ab0, 0xf6e0ea], frac(q.k * 0.31)) }); }
        if (b.cover === 'alfandega') S.push({ ...side(q, s * (e + 0.4), 0), sx: 2, sy: 1.5 + (q.k % 3) * 0.5, sz: 1, c: pick([0xb8864a, 0x9a6c42, 0x2f5f8a], frac(q.k * 0.43)) });
        if (b.cover === 'descida' && q.k % 5 === 0) S.push({ ...side(q, s * (b.hw + 1.3), 1), sx: 1.4, sy: 2.4, sz: 1.4, c: 0xd8c6a6 });
      });
      if (b.cover === 'escada') along(b, 1.4, (q) => { if (q.out) S.push({ ...side(q, 0, -0.48), sx: 0.75, sy: 0.6, sz: b.hw * 2, c: q.k % 2 ? 0xe6d8bc : 0xd2c0a0 }); else if (0) S.push(q); });
      if (b.cover === 'escada') along(b, 5, (q) => { if (q.out) for (const s of [-1, 1]) stuff.push({ ...side(q, s * (b.hw + 0.4), 0.8), s: 0.9, c: pick([0xe2558c, 0xf5c542, 0xf08ab0, 0x5f9a44], frac(q.k * 0.39 + s)) }); });
      inst(['adega', 'cozinha'].includes(b.cover) ? cyl(0.5, 0.5, 1, 10).rotateX(b.cover === 'adega' ? Math.PI / 2 : 0).scale(1, 1, 1) : new THREE.IcosahedronGeometry(1, 0), PL, stuff, { to: g, detail: 260 });
      if (light.length) inst(unit, lampMat, light, { cast: false, to: g });
      if (b.cover === 'vitrais') { const pan = []; along(b, 3, (q) => { if (q.out) for (const s of [-1, 1]) pan.push({ ...side(q, s * (b.hw + 0.7), 0.6), sx: 2.6, sy: 3.2, sz: 0.2, c: pick([0x4b6fc0, 0xc04b5a, 0xd99a3c, 0x3f8f78, 0x7a55b0], frac(q.k * 0.39 + s * 0.2)) }); }); inst(unit, glow(new THREE.MeshStandardMaterial({ roughness: 0.25, emissive: 0x6a5a48 }), 0.5, 1.4), pan, { cast: false, to: g }); }
    }
    inst(unit, PL, S, { to: g });
    if (R.length) { inst(unit, b.cover === 'cozinha' || b.cover === 'correio' ? slate : tiles, R, { to: roof, cast: false }); covers.push({ b, g: roof }); }
    decks.push({ b, g });
  }
  function roof_(q, H, R, b) { R.push({ ...side(q, 0, H), sx: 3.15, sy: 0.35, sz: b.hw * 2 + 3, c: b.cover === 'galeria' ? 0x8a7e72 : b.cover === 'cozinha' ? SLATE : 0xb0553a }); }

  // portões: grade e tapume com motivo; somem quando a rota existe e está aberta
  kit.routes = null;
  const gateGeo = join([P(box(2.5, 0.16, 0.16), 0xffffff, 0, 2.7, 0), P(box(2.5, 0.16, 0.16), 0xffffff, 0, 0.35, 0), ...[-1, -0.6, -0.2, 0.2, 0.6, 1].flatMap((x) => [P(cyl(0.05, 0.05, 2.9, 5), 0xffffff, x, 1.5, 0), P(new THREE.ConeGeometry(0.1, 0.3, 5), 0xd8b050, x, 3.05, 0)]), P(cyl(0.16, 0.16, 3.2, 6), 0xffffff, 1.25, 1.6, 0)]);
  const doorGeo = join([P(box(2.5, 2.9, 0.25), 0xffffff, 0, 1.5, 0), ...[-0.8, 0, 0.8].map((x) => P(box(0.62, 2.5, 0.32), 0xf4dcb4, x, 1.5, 0)), P(cyl(0.12, 0.12, 0.4, 8).rotateX(Math.PI / 2), 0xd8b050, 0.95, 1.4, 0)]);
  const placeGates = (R) => R.gates.forEach((list, i) => {
    const b = track.branches[i], g = new THREE.Group(); root.add(g);
    const items = list.map((c, k) => { const n = list[k + 1] || list[k - 1]; return n ? { x: c.x, z: c.z, y: b.deck ? Math.max(c.y ?? -99, gy(c.x, c.z)) : gy(c.x, c.z), yaw: Math.atan2(n.z - c.z, n.x - c.x), c: b.door ? 0x8a4a2c : 0x2f3b38 } : null; }).filter(Boolean);
    inst(b.door ? doorGeo : gateGeo, V, items, { to: g }); gates.push({ b, g, items });
  });

  // seta gigante nos bloqueios da rua e na boca da rota obrigatória
  const arrowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, side: THREE.DoubleSide }), aGeo = arrowModel();
  const arrow = (x, y, z, dx, dz, s, b) => { const m = mesh(aGeo, arrowMat, x, y, z, Math.atan2(dz, dx)); m.castShadow = m.receiveShadow = false; m.userData = { noCull: true, x, y, z, dx, dz, s }; arrows.push({ m, b }); };
  for (const b of def.blocks) if (b.arrow) { const l = Math.hypot(...b.dir), fx = b.dir[0] / l, fz = b.dir[1] / l, sg = b.arrow === 'R' ? 1 : -1, dx = -fz * sg, dz = fx * sg, x = b.at[0] - fx * 9 + dx * 5, z = b.at[1] - fz * 9 + dz * 5; arrow(x, gy(x, z) + 6.6, z, dx, dz, 0.85); }
  for (const b of track.branches) if (b.route) { const q = track.branchPoint(b, Math.min(0.5, 26 / b.len), {}), p = track.pointAt(b.sFrom + 34), e = Math.sign((q.x - p.x) * p.nx + (q.z - p.z) * p.nz) || 1; arrow(q.x - p.nx * e * 3, track.elevAt(b.sFrom) + 7, q.z - p.nz * e * 3, p.nx * e * 0.8 + p.tx * 0.6, p.nz * e * 0.8 + p.tz * 0.6, 0.9, b); }

  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3();
  let lvl = null, key = '';
  const api = {
    kit, marks,
    /** `R` = sim/routes.js (na TV, o da partida; no celular, a cópia): mostra o que existe agora e o nível da água. */
    sync(R, t = 0) {
      if (!gates.length) placeGates(R);
      if (R.level !== lvl) {
        lvl = R.level; water.level = lvl;
        for (const f of floats) { f.at = f.all.filter((q) => (q.off && q.y > q.g - 0.3) || (R.level > 1 && q.out)); f.im.count = f.at.length; /* onde a rampa sai do chao; na rua, so com a cidade alagada */ f.at.forEach((q, i) => { const y = f.b.y[q.j], n = f.at[i + 1] || q, o = f.at[i - 1] || q, e = Math.hypot(n.x - o.x, n.z - o.z) || 1; f.im.setMatrixAt(i, M4.compose(pv.set(q.x, y + 0.02, q.z), Q.setFromEuler(E.set(0, -q.yaw, Math.atan2(f.b.y[n.j] - f.b.y[o.j], e), 'YXZ')), one)); f.im.setColorAt(i, C.set([0xc9a274, 0xb88f62, 0xd4b088][i % 3])); }); f.im.instanceMatrix.needsUpdate = true; if (f.im.instanceColor) f.im.instanceColor.needsUpdate = true; }
      }
      const k = R.d.map(Number).join('') + [...R.doors].map(([n]) => n + R.doorOpen(n)).join();
      if (k === key) return; key = k;
      for (const x of gates) x.g.visible = !track.branches.some((b) => (b === x.b || b.cover === x.b.cover) && R.open(b));
      for (const x of decks) if (x.b.cover === 'conves') x.g.visible = R.exists(x.b);
      for (const a of arrows) if (a.b) a.m.visible = R.isRoute(a.b);
      if (api.span) api.span.visible = !R.d[0];
      water.flow = R.d[2] ? 1 : 0; marks.setDown?.(R.d);
    },
    /** 0 = pôr do sol, 1 = noite fechada. */
    set mood(k) { sky.k = k; for (const [m, prop, a, b] of night) { const v = a + (b - a) * smooth(0.1, 0.75, k); if (prop === 'bright') m.color.setScalar(v); else m[prop] = v; } marks.mood?.(k); },
    update(t, cars) {
      sky.t = t % 5000; marks.update?.(t, cars);
      for (const { m } of arrows) if (m.visible) { const u = m.userData, k = 0.5 + 0.5 * Math.sin(t * 5 + u.x); m.position.set(u.x + u.dx * k * 1.8, u.y, u.z + u.dz * k * 1.8); m.scale.setScalar(u.s * (0.96 + 0.08 * k)); }
      for (const c of covers) c.g.visible = !cars.some((q) => q.alive !== false && track.branchAt(q.x, q.z, 1, {}, [c.b]));
    },
  };
  api.mood = 0; api.sync(new Routes(track));
  return api;
}
