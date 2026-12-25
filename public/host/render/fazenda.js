// Fazenda: celeiro, silos, cidade, ferrovia, ponte, barragem, lago, flores e portal. A planta (o que e solido) vem de
// sim/fazendaPlan.js; aqui so o desenho. O que se repete e instanciado por setor; as lavouras e o milharal sao de farm.js,
// os bichos e as pessoas de critters.js. As quedas grandes ficam em fazendaBig.js e as pequenas em fazendaTraps.js.
import * as THREE from 'three';
import { makeRng } from '/sim/rng.js';
import { fazendaPlan, hash, PASS } from '/sim/fazendaPlan.js';
import { makeWaterMaterial, LAKE } from './water.js';
import { gravelTexture } from './farm.js';
import { Routes } from '/sim/routes.js';
import { onStreet } from '/sim/streetkit.js';
import { box, cyl, P, join, pick, frac, tex, facadeMat, pane, instancer } from './rio.js';
import { pulseArrow, routeArrow } from './arrows.js';
import { tileInstances } from './tiles.js';
import { buildFazendaLife } from './fazendaLife.js';

export const UPPER = 2.7; // nivel da agua represada, acima da barragem; so desenho: na simulacao o rio continua no nivel do lago
export const RED = 0xa8281e, WHITE = 0xf4f0e6, WOOD = 0x9a7048, WOODD = 0x6e4c30, STEEL = 0xb9c0c6, IRON = 0x3a3f45, HAY = 0xdcb24a, STONE = 0x9c948a, BLUE = 0x2f6fae;
export const wheels = (xs, w, r, t = 0.4) => xs.flatMap((x) => [-w, w].flatMap((z) => [P(cyl(r, r, t, 14).rotateX(Math.PI / 2), 0x1b1c1f, x, r, z), P(cyl(r * 0.5, r * 0.5, t + 0.06, 10).rotateX(Math.PI / 2), 0xd8c23a, x, r, z)]));

// ------------------------------------------------------------------ texturas
const boards = (base, dark, vertical = true) => tex(256, 256, (g) => { const r = makeRng(5); g.fillStyle = base; g.fillRect(0, 0, 256, 256); for (let k = 0; k < 16; k++) { const v = r(); g.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.03 + v * 0.2})` : `rgba(255,255,255,${(v - 0.5) * 0.16})`; vertical ? g.fillRect(k * 16, 0, 16, 256) : g.fillRect(0, k * 16, 256, 16); g.fillStyle = dark; vertical ? g.fillRect(k * 16, 0, 1.6, 256) : g.fillRect(0, k * 16, 256, 1.8); } for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(40,20,10,${r() * 0.12})`; vertical ? g.fillRect(r() * 256, r() * 256, 1.5, 20 + r() * 60) : g.fillRect(r() * 256, r() * 256, 20 + r() * 60, 1.5); } });
const ribs = (base) => tex(128, 128, (g) => { g.fillStyle = base; g.fillRect(0, 0, 128, 128); for (let k = 0; k < 8; k++) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(k * 16, 0, 4, 128); g.fillStyle = 'rgba(0,0,0,.24)'; g.fillRect(k * 16 + 9, 0, 5, 128); } g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, 0, 128, 2); g.fillStyle = 'rgba(120,70,40,.10)'; for (let k = 0; k < 14; k++) g.fillRect((k * 37) % 128, (k * 53) % 128, 9, 30); });
const shingles = () => tex(256, 256, (g) => { const r = makeRng(9); g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 256, 256); for (let j = 0; j < 16; j++) for (let i = -1; i < 12; i++) { const c = 170 + r() * 70; g.fillStyle = `rgb(${c},${c},${c})`; g.fillRect(i * 22 + (j % 2) * 11, j * 16, 21, 14.5); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(i * 22 + (j % 2) * 11, j * 16 + 13.6, 21, 2); } });
const WALLS = {
  tijolo: () => facadeMat(3.6, 3.8, (g, x, y, s, r, e) => {
    for (let j = 0; j < 16; j++) for (let i = -1; i < 9; i++) { const c = 205 + r() * 50; g.fillStyle = `rgb(${c},${c * 0.97},${c * 0.94})`; g.fillRect(x + i * 16 + (j % 2) * 8, y + j * 8, 15, 7); }
    g.fillStyle = '#fbf7ee'; g.fillRect(x + 34, y + 18, 60, 84); pane(g, e, x + 40, y + 26, 48, 68, r, 0); g.fillStyle = '#fbf7ee'; g.fillRect(x + 62, y + 26, 4, 68); g.fillRect(x + 40, y + 58, 48, 4); g.fillRect(x + 28, y + 98, 72, 8);
  }, 7, 0),
  tabua: () => facadeMat(3.4, 3.4, (g, x, y, s, r, e) => {
    g.fillStyle = '#fbfaf6'; g.fillRect(x, y, s, s); for (let j = 0; j < 14; j++) { g.fillStyle = 'rgba(70,70,80,.20)'; g.fillRect(x, y + j * 9.15 + 7.4, s, 1.7); }
    g.fillStyle = '#ffffff'; g.fillRect(x + 38, y + 20, 52, 80); pane(g, e, x + 43, y + 25, 42, 70, r, 0); g.fillStyle = '#fff'; g.fillRect(x + 62, y + 25, 4, 70); g.fillRect(x + 43, y + 58, 42, 4);
    g.fillStyle = '#3d5a4c'; g.fillRect(x + 22, y + 20, 14, 80); g.fillRect(x + 92, y + 20, 14, 80);
  }, 11, 0),
  chapa: () => facadeMat(4, 6, (g, x, y, s) => { g.fillStyle = '#eef1f2'; g.fillRect(x, y, s, s); for (let k = 0; k < 10; k++) { g.fillStyle = 'rgba(30,40,50,.18)'; g.fillRect(x + k * 12.8 + 8, y, 3, s); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x + k * 12.8 + 2, y, 2, s); } }, 13, 0),
};
const SHOPS = [['MERCADO', '#2f6b3c', '#fff4d8'], ['BARBEARIA', '#a8281e', '#ffffff'], ['FERRAGENS', '#d8a02a', '#3a2412'], ['LANCHES', '#c23a2a', '#fff2cc'], ['CORREIO', '#27486e', '#ffffff'], ['ARMAZÉM', '#7a4a28', '#ffe9b0'], ['FARMÁCIA', '#2f7a72', '#ffffff'], ['BANCO', '#4a4f58', '#ffe9b0']];
/** Frente de loja: letreiro, vitrine com moldura branca, porta; 4 x 2 lojas na textura, escolhida pela posicao. */
function storefront() {
  const map = tex(1024, 512, (g) => SHOPS.forEach(([name, bg, fg], k) => {
    const x = (k % 4) * 256, y = (k >> 2) * 256; g.fillStyle = '#f3ecdc'; g.fillRect(x, y, 256, 256);
    g.fillStyle = bg; g.fillRect(x + 6, y + 8, 244, 60); g.strokeStyle = '#fff4d8'; g.lineWidth = 3; g.strokeRect(x + 11, y + 13, 234, 50); g.fillStyle = fg; g.textAlign = 'center'; g.font = '900 40px Georgia, serif'; g.fillText(name, x + 128, y + 52, 220);
    for (const [a, w] of [[14, 88], [154, 88]]) { const q = g.createLinearGradient(0, y + 84, 90, y + 220); q.addColorStop(0, '#9ec0d2'); q.addColorStop(0.5, '#2f4452'); q.addColorStop(1, '#56707e'); g.fillStyle = q; g.fillRect(x + a, y + 84, w, 126); g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(x + a, y + 84, w, 126); g.fillStyle = bg; g.fillRect(x + a - 3, y + 214, w + 6, 36); for (let i = 0; i < 6; i++) { g.fillStyle = `hsl(${(i * 61 + k * 47) % 360},50%,48%)`; g.fillRect(x + a + 8 + i * 13, y + 176, 10, 30); } }
    g.fillStyle = bg; g.fillRect(x + 108, y + 84, 40, 172); g.fillStyle = '#24323c'; g.fillRect(x + 115, y + 94, 26, 84); g.fillStyle = '#e8c860'; g.fillRect(x + 140, y + 190, 5, 8);
  }), false);
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.75 });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    #ifdef USE_INSTANCING
      float kS = floor(fract(sin(instanceMatrix[3].x * 12.9 + instanceMatrix[3].z * 78.2) * 437.5) * 8.0);
      vMapUv = (uv + vec2(mod(kS, 4.0), 1.0 - floor(kS / 4.0))) / vec2(4.0, 2.0);
    #endif`); };
  m.customProgramCacheKey = () => 'faz-shop';
  return m;
}

// ------------------------------------------------------------------ formas
/** Telhado de duas aguas 1 x 1 x 1 com cumeeira em x; as pontas fecham (cor do telhado). */
const gable = () => {
  const v = [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], [-0.5, 1, 0], [0.5, 1, 0]], f = [[3, 2, 5], [3, 5, 4], [1, 0, 4], [1, 4, 5]], uv = [[0, 0], [6, 0], [6, 2], [0, 0], [6, 2], [0, 2], [0, 0], [6, 0], [6, 2], [0, 0], [6, 2], [0, 2]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap((i) => v[i]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.flat(), 2)); g.computeVertexNormals(); return g;
};
const gableEnd = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1, 0, 0, 1, 0, 0.5, 1], 2)); g.computeVertexNormals(); return g; };
export const pickup = () => join([P(box(5.2, 0.7, 2), 0xffffff, 0, 1, 0), P(box(1.8, 0.95, 1.86), 0xffffff, 0.35, 1.75, 0), P(box(1.84, 0.62, 1.6), 0x2a3c48, 0.35, 1.82, 0), P(box(1.4, 0.62, 1.9), 0x2a3c48, 0.35, 1.82, 0), P(box(2, 0.1, 1.7), 0x4a4238, -1.55, 1.3, 0), P(box(2.1, 0.45, 0.14), 0xffffff, -1.55, 1.55, 0.93), P(box(2.1, 0.45, 0.14), 0xffffff, -1.55, 1.55, -0.93), P(box(0.14, 0.45, 1.9), 0xffffff, -2.55, 1.55, 0), P(box(0.12, 0.3, 1.9), 0xd8dcde, 2.62, 0.75, 0), P(box(0.08, 0.24, 1.6), 0xfff2c8, 2.62, 1.12, 0), ...wheels([-1.6, 1.65], 0.9, 0.48, 0.32)]);
export const tractor = (c = 0x3f7a2e) => join([P(box(2.6, 1, 1.1), c, 1, 1.7, 0), P(box(0.3, 0.8, 1), 0x2a2c2e, 2.35, 1.65, 0), P(box(1.5, 0.5, 1.5), c, -0.9, 1.5, 0), P(box(1.4, 0.12, 1.6), c, -0.8, 3.7, 0), ...[-1.4, -0.2].flatMap((x) => [-0.7, 0.7].map((z) => P(box(0.1, 1.9, 0.1), 0x2a2c2e, x, 2.75, z))), P(box(0.5, 0.7, 0.8), 0x1f2022, -1, 2.1, 0), P(cyl(0.09, 0.09, 1.4, 6), 0x2a2c2e, 1.3, 2.8, 0.35),
  ...[-1, 1].flatMap((z) => [P(cyl(1.25, 1.25, 0.7, 16).rotateX(Math.PI / 2), 0x1b1c1f, -1, 1.25, z * 1.15), P(cyl(0.66, 0.66, 0.74, 12).rotateX(Math.PI / 2), 0xe8c23a, -1, 1.25, z * 1.15), P(cyl(0.65, 0.65, 0.5, 14).rotateX(Math.PI / 2), 0x1b1c1f, 1.7, 0.65, z * 0.95), P(cyl(0.34, 0.34, 0.54, 10).rotateX(Math.PI / 2), 0xe8c23a, 1.7, 0.65, z * 0.95)])]);
/** Colheitadeira com a plataforma de corte na frente (+x). ~10 x 11. */
export const combine = (c = 0x2f8038) => join([P(box(6.4, 2.6, 3.4), c, -1, 3, 0), P(box(4.4, 1.3, 3), 0x3a4238, -1.4, 4.9, 0), P(box(4.6, 0.3, 3.5), 0xe8c23a, -1.2, 3, 0), P(box(2, 2.1, 2.8), 0x26343f, 2.6, 4, 0), P(box(2.2, 0.25, 3), c, 2.6, 5.2, 0), P(box(0.5, 0.5, 5.4), c, -1.5, 5.2, 3.2, 0, 0.3), P(box(1.8, 1.2, 1.8), c, 3.6, 1.6, 0), P(box(1.4, 1.4, 11), c, 5.2, 1, 0), P(cyl(0.95, 0.95, 10.6, 6, 1).rotateX(Math.PI / 2), 0x34383a, 6.2, 1.35, 0),
  ...Array.from({ length: 13 }, (_, k) => P(box(1.3, 0.16, 0.16), 0xd8dcde, 6.4, 0.3, -5.2 + k * 0.87)), ...[-1, 1].flatMap((z) => [P(cyl(1.55, 1.55, 1.1, 16).rotateX(Math.PI / 2), 0x1b1c1f, 1.6, 1.55, z * 2.1), P(cyl(0.8, 0.8, 1.14, 12).rotateX(Math.PI / 2), 0xe8c23a, 1.6, 1.55, z * 2.1), P(cyl(0.9, 0.9, 0.8, 14).rotateX(Math.PI / 2), 0x1b1c1f, -3.2, 0.9, z * 1.8)])]);
export const roundBale = () => join([P(cyl(1.25, 1.25, 1.9, 16).rotateX(Math.PI / 2), 0xffffff, 0, 1.25, 0), P(cyl(0.9, 0.9, 1.94, 14).rotateX(Math.PI / 2), 0xe8dcb8, 0, 1.25, 0), P(cyl(0.45, 0.45, 1.98, 12).rotateX(Math.PI / 2), 0xc8a868, 0, 1.25, 0)]);
export const squareBale = () => join([P(box(2.2, 1.05, 1.1), 0xffffff, 0, 0.53, 0), P(box(0.07, 1.08, 1.13), 0xb08a48, -0.5, 0.53, 0), P(box(0.07, 1.08, 1.13), 0xb08a48, 0.5, 0.53, 0)]);
export const boxcar = () => join([P(box(13, 3.4, 3), 0xffffff, 0, 3, 0), ...Array.from({ length: 13 }, (_, k) => P(box(0.18, 3.4, 3.14), 0xd8d0c8, -6.2 + k * 1.03, 3, 0)), P(box(2.6, 3, 3.2), 0xe8e0d6, 0, 2.95, 0), P(box(13.3, 0.3, 3.2), 0x7a746c, 0, 4.8, 0), P(box(12.6, 0.5, 2.4), IRON, 0, 1.1, 0), ...[-4.4, 4.4].flatMap((x) => [-0.9, 0.9].flatMap((d) => [-1, 1].map((z) => P(cyl(0.5, 0.5, 0.24, 12).rotateX(Math.PI / 2), 0x25272a, x + d, 0.5, z)))), P(box(14.4, 0.24, 0.4), IRON, 0, 1, 0)]);
export const hopperCar = () => join([P(box(11.6, 2.6, 3), 0xffffff, 0, 3.4, 0), P(box(3.6, 1.2, 2.4), 0xe0dcd4, -3, 1.7, 0), P(box(3.6, 1.2, 2.4), 0xe0dcd4, 3, 1.7, 0), P(box(11, 0.5, 2.4), 0xd8ae48, 0, 4.7, 0), P(box(12.6, 0.4, 2.4), IRON, 0, 1.1, 0), ...Array.from({ length: 7 }, (_, k) => P(box(0.2, 2.6, 3.16), 0xd0ccc4, -5.4 + k * 1.8, 3.4, 0)), ...[-4.4, 4.4].flatMap((x) => [-0.9, 0.9].flatMap((d) => [-1, 1].map((z) => P(cyl(0.5, 0.5, 0.24, 12).rotateX(Math.PI / 2), 0x25272a, x + d, 0.5, z)))), P(box(14.4, 0.24, 0.4), IRON, 0, 1, 0)]);
export const diesel = (B = BLUE) => join([P(box(15, 1, 3), IRON, 0, 1.4, 0), P(box(10.4, 2.7, 2.4), B, -1.8, 3.2, 0), P(box(3, 3.6, 3), B, 4.2, 3.6, 0), P(box(2.8, 1.8, 2.8), B, 6.6, 2.7, 0), P(box(3.04, 1, 2.6), 0x20303c, 4.4, 4.5, 0), P(box(2.4, 1, 3.04), 0x20303c, 4.2, 4.5, 0), P(box(3.2, 0.3, 3.2), 0xf2c230, 4.2, 5.5, 0), P(box(14.6, 0.5, 3.06), 0xf2c230, 0, 2, 0), P(box(0.2, 0.5, 1.4), 0xfff2c8, 8.02, 3.2, 0), P(box(0.7, 1.1, 3.1), 0xf2c230, 7.7, 1.1, 0), ...[-5, -2, 1].map((x) => P(cyl(0.6, 0.6, 0.4, 12), 0x24272b, x, 4.7, 0)), ...[-4.8, 4.8].flatMap((x) => [-1.4, 0, 1.4].flatMap((d) => [-1, 1].map((z) => P(cyl(0.6, 0.6, 0.26, 12).rotateX(Math.PI / 2), 0x25272a, x + d, 0.6, z))))]);
const rowboat = () => { const parts = []; for (const s of [-1, 1]) { parts.push(P(box(4.4, 0.8, 0.14), 0xffffff, 0, 0.35, s * 0.82, s * 0.24), P(box(1.4, 0.8, 0.14), 0xffffff, 2.7, 0.4, s * 0.45, s * 0.2, s * 0.62)); } parts.push(P(box(5, 0.14, 1.4), WOODD, 0.1, 0.05, 0), P(box(0.14, 0.8, 1.7), 0xffffff, -2.2, 0.35, 0), ...[-1.1, 0.6].map((x) => P(box(0.5, 0.1, 1.6), 0xc89a60, x, 0.6, 0)), P(cyl(0.05, 0.05, 3.6, 5).rotateX(Math.PI / 2), 0xc89a60, -0.2, 0.75, 0, 0, 0.7)); return join(parts); };
/** Copa de carvalho: tufos de baixa contagem com base escura e topo claro (normais para fora). */
function crown(seed, n, cone) {
  const rng = makeRng(seed), parts = [];
  for (let q = 0; q < n; q++) {
    const e = q / (n - 1), a = q * 2.399, R = cone ? 3.3 * (1 - e) + 0.3 : 3.5 * Math.sqrt(1 - (e * 0.94) ** 2) * (q ? 1 : 0), r = cone ? 1 : 1.9 + rng() * 0.9, x = Math.cos(a) * R, z = Math.sin(a) * R, y = cone ? 0 : 5.4 + e * 4.6 + rng() * 0.5;
    const g = cone ? new THREE.ConeGeometry(3.9 - e * 3, 4.2, 8, 1).rotateY(q).translate(0, 4 + e * 9.6, 0) : new THREE.IcosahedronGeometry(r, 0).rotateY(rng() * 6).rotateX(rng() * 6).scale(1.2, 0.85, 1.2).translate(x, y, z);
    const s = g.index ? g.toNonIndexed() : g, p = s.getAttribute('position'), c = new Float32Array(p.count * 3), nr = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), l = Math.hypot(px, py - 5, pz) || 1, k = cone ? 0.5 + 0.5 * ((py - (1.9 + e * 9.6)) / 4.2 < 0.3 ? 0.35 : 1) + rng() * 0.12 : Math.min(1, Math.max(0, (py - 3.8) / 7)) * 0.75 + 0.32 + rng() * 0.18; c.set([k, k, k * 0.9], i * 3); nr.set([px / l, Math.max(0.15, (py - 5) / l), pz / l], i * 3); }
    s.deleteAttribute('uv'); s.setAttribute('color', new THREE.BufferAttribute(c, 3)); s.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); parts.push(s);
  }
  return join(parts);
}

// ------------------------------------------------------------------ mapa
export function buildFazenda(track, parent, { fast = false, low = false } = {}) {
  const root = new THREE.Group(); root.name = 'fazenda'; parent.add(root);
  const T = track.terrain, def = track.def, L = track.length, plan = fazendaPlan(track), rng = makeRng(1776), { inst, mesh } = instancer(root, low);
  const gy = (x, z) => (T.contains(x, z) ? T.heightAt(x, z) : 0), { roadD } = plan;
  const V = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), V2 = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), METAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.45 });
  const redB = new THREE.MeshStandardMaterial({ map: boards('#b8342a', 'rgba(50,8,4,.55)'), roughness: 0.85, side: THREE.DoubleSide }), roofM = new THREE.MeshStandardMaterial({ map: ribs('#c9ced2'), roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide }), shingle = new THREE.MeshStandardMaterial({ map: shingles(), roughness: 0.9, side: THREE.DoubleSide });
  const plank = new THREE.MeshStandardMaterial({ map: boards('#b08a5c', 'rgba(40,24,10,.6)'), roughness: 0.9, side: THREE.DoubleSide }), PL = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const unit = box(1, 1, 1).translate(0, 0.5, 0), loc = (b, a, q, dy = 0) => ({ x: b.x + a * Math.cos(b.yaw) - q * Math.sin(b.yaw), z: b.z + a * Math.sin(b.yaw) + q * Math.cos(b.yaw), y: b.y + dy, yaw: b.yaw });
  def.farm.cornfield.clear = (x, z) => plan.buildings.some((b) => Math.abs(b.x - x) < b.radius + 2 && Math.hypot(b.x - x, b.z - z) < b.radius + 2) || (z > -622 && x > -420 && x < -290); // patio dos silos sem milho
  const W = {}, wall = (k) => (W[k] ||= WALLS[k]()), spin = [];
  const kit = { tile: (im, far) => tileInstances(root, im, 60, null, 0, 300, far), track, root, T, L, gy, inst, mesh, unit, loc, V, V2, METAL, PL, plank, redB, roofM, plan, rng, low, spin, roadD };
  /** Peca unica com textura cujo desenho repete em metros. */
  const slab = (w, h, d, m, x, y, z, to = root, k = 5, yaw = 0) => { const g = box(w, h, d), uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const a = Math.abs(n.getY(i)) > 0.5 ? [p.getX(i), p.getZ(i)] : Math.abs(n.getX(i)) > 0.5 ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)]; uv.setXY(i, a[0] / k, a[1] / k); } return mesh(g, m, x, y, z, yaw, to); };
  kit.slab = slab;

  // ---------------------------------------------------------------- construcoes repetidas
  const by = (k) => plan.buildings.filter((b) => b.kind === k), walls = { tijolo: [], tabua: [], chapa: [] }, roofs = [], ends = [], endsT = [], metals = [], trims = [], fronts = [], awn = [], posts = [], chim = [], doors = [], porch = [];
  const body = (k, b, c, h = b.h) => walls[k].push({ x: b.x, z: b.z, yaw: b.yaw, y: b.y - b.foot, sx: b.w, sy: h + b.foot, sz: b.d, c });
  const roof = (b, h, c, m = roofs, o = 0.9, turn = false) => { m.push({ x: b.x, z: b.z, y: b.y + b.h, yaw: b.yaw + (turn ? Math.PI / 2 : 0), sx: (turn ? b.d : b.w) + o * 2, sy: h, sz: (turn ? b.w : b.d) + o * 2, c }); };
  const end = (b, h, c, m = ends, turn = false) => m.push({ x: b.x, z: b.z, y: b.y + b.h - 0.02, yaw: b.yaw + (turn ? Math.PI / 2 : 0), sx: turn ? b.d : b.w, sy: h * 0.96, sz: turn ? b.w : b.d, c });
  for (const b of by('loja')) {
    const v = b.seed, brick = v < 0.62, c = brick ? pick([0xb4553c, 0x9c4632, 0xc2694a, 0xe0c8a4, 0xa85a44], frac(v * 7)) : pick([0xf4ead4, 0xdfe8e4, 0xf2dcb4, 0xc8d8dc], frac(v * 5));
    body(brick ? 'tijolo' : 'tabua', b, c); const cap = brick ? 0xe8dcc4 : pick([0x8a3a2c, 0x3d5a4c, 0x2f4a66], frac(v * 11));
    trims.push({ ...loc(b, 0, 0, b.h), sx: b.w + 0.2, sy: 0.5, sz: b.d + 0.2, c: 0x6a645c }, { ...loc(b, 0, b.d / 2 - 0.3, b.h), sx: b.w + 0.3, sy: 1.6 + (v > 0.5 ? 0.8 : 0), sz: 0.7, c }, { ...loc(b, 0, b.d / 2 - 0.2, b.h + 1.5 + (v > 0.5 ? 0.8 : 0)), sx: b.w + 0.9, sy: 0.4, sz: 1.2, c: cap }, { ...loc(b, 0, b.d / 2 - 0.1, 4.7), sx: b.w + 0.2, sy: 0.35, sz: 0.7, c: cap });
    for (const e of [-1, 1]) trims.push({ ...loc(b, (e * b.w) / 2, 0, b.h), sx: 0.5, sy: 1.1, sz: b.d, c }); // platibanda e caixas no telhado: a camera da TV passa por cima
    trims.push({ ...loc(b, 0, -b.d / 2, b.h), sx: b.w, sy: 1.1, sz: 0.5, c }, { ...loc(b, b.w * (v - 0.5) * 0.5, -2.5, b.h + 0.4), sx: 2.4, sy: 1.5, sz: 2, c: 0xb4bcc0 }, { ...loc(b, b.w * (0.3 - v * 0.5), 2.2, b.h + 0.4), sx: 1.4, sy: 0.9, sz: 1.4, c: 0x8c969c }, { ...loc(b, b.w * (0.24 - v * 0.2), -4.6, b.h + 0.4), sx: 0.9, sy: 2.4, sz: 0.9, c: 0x9c5a44 });
    if (v > 0.6) trims.push({ ...loc(b, 0, b.d / 2 - 0.3, b.h + 2), sx: b.w * 0.42, sy: 1.5, sz: 0.6, c: cap });
    fronts.push({ ...loc(b, 0, b.d / 2 + 0.08), sx: b.w * 0.97, sy: 4.6, sz: 1 });
    awn.push({ ...loc(b, 0, b.d / 2 + 1.35, 3.5), sx: b.w * 0.94, c: pick([0xb8322a, 0x2f6b3c, 0x27588e, 0xe0a030, 0x8a3a2c], frac(v * 13)) }); for (const e of [-1, 1]) posts.push({ ...loc(b, e * b.w * 0.45, b.d / 2 + 2.6), sx: 0.18, sy: 3.3, sz: 0.18, c: WHITE });
  }
  for (const b of [...by('casa'), ...by('sede'), ...by('escola'), ...by('cabana'), ...by('estacao'), ...by('lanchonete')]) {
    const v = b.seed, own = { sede: 0xffffff, escola: 0xb4553c, cabana: 0xa87850, estacao: 0xe8d8b0, lanchonete: 0xf4efe6 }[b.kind], c = own ?? pick([0xffffff, 0xf6ecd4, 0xdce8ec, 0xf0dcc0, 0xe4ecd8, 0xf4d8cc], frac(v * 9));
    body(b.kind === 'escola' ? 'tijolo' : 'tabua', b, c); const rh = Math.min(6.5, b.d * 0.42), rc = b.kind === 'lanchonete' ? 0xb8322a : pick([0x6a5a52, 0x4c5a66, 0x7a4238, 0x5c6458], frac(v * 17));
    roof(b, rh, rc); end(b, rh, c); chim.push({ ...loc(b, b.w * 0.26, 0.8, b.h + rh * 0.35), sx: 1.1, sy: rh * 0.9, sz: 1.1, c: 0x9c5a44 });
    doors.push({ ...loc(b, b.w * 0.1, b.d / 2 + 0.06), c: pick([0x7a2f24, 0x2f5a48, 0x2f4a72], frac(v * 23)) });
    if (b.kind === 'sede' || v < 0.55 || b.kind === 'estacao') porch.push(b);
  }
  for (const b of porch) { const n = Math.max(3, Math.round(b.w / 4)); trims.push({ ...loc(b, 0, b.d / 2 + 1.6, 3.1), sx: b.w * 0.98, sy: 0.25, sz: 3.6, c: 0x75665c }, { ...loc(b, 0, b.d / 2 + 1.6, -0.5), sx: b.w * 0.96, sy: 0.7, sz: 3.2, c: 0xc8b89c }); for (let k = 0; k < n; k++) posts.push({ ...loc(b, (k / (n - 1) - 0.5) * b.w * 0.92, b.d / 2 + 3), sx: 0.24, sy: 3.2, sz: 0.24, c: WHITE }); }
  for (const b of by('sede')) { const g = { ...b, ...loc(b, -5, 3.5), y: b.y, w: 9, d: 11 }; walls.tabua.push({ x: g.x, z: g.z, yaw: b.yaw, y: b.y - b.foot, sx: 9, sy: b.h + b.foot, sz: 10, c: 0xffffff }); roof(g, 5, 0x6a5a52, roofs, 0.7, true); end(g, 5, 0xffffff, ends, true); }
  for (const k of ['galpao', 'estabulo', 'armazem', 'barracao', 'cooperativa', 'posto', 'casabomba', 'apiario']) for (const b of by(k)) {
    const red = ['galpao', 'estabulo', 'barracao'].includes(k) && b.seed < 0.75, c = red ? 0xb03428 : k === 'cooperativa' ? 0xdde2e0 : pick([0xd8d2c4, 0xc4ccc8, 0xe4dcc8], b.seed), rh = k === 'cooperativa' ? 5 : b.d * 0.3;
    body('chapa', b, c); roof(b, rh, k === 'cooperativa' ? 0x3f7a5c : red ? 0xd4d8da : 0x9aa4a8, metals); end(b, rh, c);
    trims.push({ ...loc(b, 0, b.d / 2 + 0.05), sx: Math.min(6, b.w * 0.4), sy: b.h * 0.78, sz: 0.2, c: red ? 0x8a2018 : 0x7e8a90 }, { ...loc(b, 0, b.d / 2 + 0.08, b.h * 0.78), sx: Math.min(6.8, b.w * 0.46), sy: 0.4, sz: 0.3, c: WHITE });
    for (const e of [-1, 1]) trims.push({ ...loc(b, (e * b.w) / 2, b.d / 2 + 0.02), sx: 0.4, sy: b.h, sz: 0.3, c: WHITE });
    if (k === 'cooperativa') { trims.push({ ...loc(b, 0, b.d / 2 + 2.4, -0.4), sx: b.w * 0.94, sy: 1.5, sz: 4.6, c: 0xa8a298 }, { ...loc(b, 0, b.d / 2 + 2.6, 5.4), sx: b.w * 0.94, sy: 0.25, sz: 5, c: 0x3f7a5c }); for (let a = -b.w / 2 + 5; a < b.w / 2 - 2; a += 9) trims.push({ ...loc(b, a, b.d / 2 + 0.1, 1.1), sx: 5, sy: 4, sz: 0.2, c: 0x5c6a72 }); }
    if (k === 'estabulo') for (let a = -b.w / 2 + 4; a < b.w / 2 - 2; a += 5.5) trims.push({ ...loc(b, a, b.d / 2 + 0.1), sx: 2.8, sy: 3.4, sz: 0.2, c: 0x4a2a1c }, { ...loc(b, a, b.d / 2 + 0.16), sx: 2.8, sy: 1.6, sz: 0.2, c: WHITE });
  }
  for (const [k, items] of Object.entries(walls)) inst(unit, wall(k), items);
  inst(gable(), shingle, roofs); inst(gable(), roofM, metals); inst(gableEnd(), PL, ends); inst(unit, PL, trims, { cast: false }); inst(unit, PL, posts, { detail: 260 }); inst(unit, PL, chim);
  inst(join([P(box(1.5, 2.6, 0.1), 0xffffff, 0, 1.3, 0), P(box(0.8, 0.9, 0.14), 0x33454f, 0, 1.9, 0)]), V, doors, { detail: 240, cast: false });
  inst(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), storefront(), fronts, { cast: false });
  inst(join(Array.from({ length: 12 }, (_, k) => P(box(1 / 12, 0.1, 2.8), k % 2 ? 0xffffff : 0xfff6e4, -0.5 + (k + 0.5) / 12, 0, 0, 0.24))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), awn);
  // calcada de tabuas e de cimento diante das lojas
  inst(unit, PL, by('loja').map((b) => ({ ...loc(b, 0, b.d / 2 + 2.2, -b.foot + 0.05), sx: b.w + 0.5, sy: b.foot + 0.16, sz: 4.4, c: 0xc4bcae })), { cast: false });

  { // calcada de cimento continua dos dois lados da rua principal
    const w = [], s0 = track.nearest(8, -760, -1, track.newNear()).s, s1 = track.nearest(275, -625, -1, track.newNear()).s;
    for (let s = s0; s < s1; s += 3) { const q = track.pointAt(s), e = track.edgeAt(q.idx); for (const k of [-1, 1]) { const o = k * (e + 2.6), x = q.x + q.nx * o, z = q.z + q.nz * o; if (track.branchAt(x, z, 2.4) || onStreet(track, x, z, 1)) continue; w.push({ x, z, y: gy(x, z) - 0.5, yaw: Math.atan2(q.tz, q.tx), sx: 3.3, sy: 0.64, sz: 4.4, c: Math.floor(s / 3) % 2 ? 0xc4bcae : 0xbab2a4 }); } }
    inst(unit, PL, w, { cast: false });
  }

  // ---------------------------------------------------------------- silos, elevadores, moinhos e igreja
  const silo = join([P(cyl(0.5, 0.5, 1, 22).translate(0, 0.5, 0), 0xffffff), ...Array.from({ length: 9 }, (_, k) => P(cyl(0.507, 0.507, 0.012, 22), 0xaab2b8, 0, 0.1 * (k + 1), 0)), ...Array.from({ length: 11 }, (_, k) => P(box(0.018, 1, 0.03), 0xc8ced2, Math.cos(k * 0.571) * 0.503, 0.5, Math.sin(k * 0.571) * 0.503))]);
  inst(silo, METAL, by('silo').map((b) => ({ x: b.x, z: b.z, y: b.y - b.foot, sx: b.w, sy: b.h + b.foot - b.w * 0.24, sz: b.w, c: b.tone === 'red' ? 0xb8382c : 0xdfe5e8 })));
  inst(join([P(new THREE.ConeGeometry(0.53, 0.24, 22).translate(0, 0.12, 0), 0xffffff), P(cyl(0.07, 0.07, 0.06, 10), 0x9aa4aa, 0, 0.25, 0)]), METAL, by('silo').map((b) => ({ x: b.x, z: b.z, y: b.y + b.h - b.w * 0.24, s: b.w, c: b.tone === 'red' ? 0xe8e4da : 0xd4dade })));
  for (const b of by('elevador')) { // torre de esteira: treliça, casa de maquinas e dutos ate os silos vizinhos
    const p = [], H = b.h; for (const a of [-1, 1]) for (const c of [-1, 1]) p.push(P(box(0.35, H, 0.35), 0x8b959c, a * 2.6, H / 2, c * 2.6));
    for (let y = 3; y < H; y += 4) for (const a of [-1, 1]) p.push(P(box(5.4, 0.2, 0.2), 0x8b959c, 0, y, a * 2.6), P(box(0.2, 0.2, 5.4), 0x8b959c, a * 2.6, y, 0), P(box(6.4, 0.16, 0.16), 0x9aa4aa, 0, y - 2, a * 2.6, 0, 0, 0.62));
    p.push(P(box(1.6, H, 1.6), 0xd8dcde, 0, H / 2, 0), P(box(6, 3.4, 5), 0xb8322a, 0, H + 1.6, 0), P(box(6.6, 0.4, 5.6), WHITE, 0, H + 3.4, 0)); mesh(join(p), METAL, b.x, b.y - 0.5, b.z);
    for (const s of by('silo')) { const dx = s.x - b.x, dz = s.z - b.z, d = Math.hypot(dx, dz); if (d > 40) continue; const y0 = b.y + H - 1, y1 = s.y + s.h + 0.6, m = mesh(P(box(1, 0.9, 0.9), 0xc8d0d4), METAL, b.x + dx / 2, (y0 + y1) / 2, b.z + dz / 2); m.rotation.order = 'YXZ'; m.rotation.set(0, -Math.atan2(dz, dx), Math.atan2(y1 - y0, d)); m.scale.x = Math.hypot(d, y1 - y0); }
  }
  for (const b of by('moinho')) { // cata-vento de fazenda: torre de treliça, roda de pas e leme
    const p = [], H = b.h, w = (y) => 2.6 - (y / H) * 2; for (const a of [-1, 1]) for (const c of [-1, 1]) p.push(P(cyl(0.12, 0.16, H * 1.01, 5), 0xd8d4c8, a * (w(0) + w(H)) / 2, H / 2, c * (w(0) + w(H)) / 2, c * -0.076, 0, a * 0.076));
    for (let y = 2; y < H - 1; y += 3) for (const a of [-1, 1]) p.push(P(box(w(y) * 2, 0.12, 0.12), 0xc8c4b8, 0, y, a * w(y)), P(box(0.12, 0.12, w(y) * 2), 0xc8c4b8, a * w(y), y, 0), P(box(w(y) * 2.3, 0.09, 0.09), 0xc8c4b8, 0, y + 1.4, a * w(y + 1.4), 0, 0, a * 0.6));
    p.push(P(cyl(2.3, 2.3, 1.6, 16), 0x8b959c, 5, 0.8, 0), P(cyl(2.1, 2.1, 0.1, 16), 0x4a7a92, 5, 1.55, 0)); mesh(join(p), V, b.x, b.y - 0.4, b.z);
    const f = new THREE.Group(), blades = join([...Array.from({ length: 16 }, (_, k) => { const a = (k / 16) * Math.PI * 2; return P(box(0.75, 2.5, 0.08).translate(0, 2.1, 0).rotateY(0.45), k % 4 ? 0xe8e6de : 0xb8322a, 0, 0, 0, 0, 0, a); }), P(new THREE.TorusGeometry(2.1, 0.07, 5, 24), 0x9aa4aa), P(cyl(0.45, 0.45, 0.7, 10).rotateX(Math.PI / 2), 0xb8322a)]);
    const wheel = new THREE.Mesh(blades, V2); wheel.castShadow = !low; wheel.userData.noBatch = true; wheel.position.z = 1.3; f.add(wheel, new THREE.Mesh(join([P(box(0.16, 0.16, 5), 0x8b959c, 0, 0, -1.2), P(box(0.1, 1.7, 2.2), 0xb8322a, 0, 0.1, -3.8)]), V)); f.position.set(b.x, b.y + H + 0.3, b.z); f.rotation.y = 0.5; f.scale.setScalar(H / 22); root.add(f); spin.push([wheel, 1.6]);
  }
  for (const b of by('tribunal')) { // fecha a rua principal: portico de colunas, frontao e cupula branca
    const K = 1.6, S0 = 0xd8c49e, { w, d, h: H } = { w: b.w / K, d: b.d / K, h: b.h / K }, p = [P(box(w, H, d), S0, 0, H / 2, 0), P(box(w + 1.4, 0.9, d + 1.4), WHITE, 0, H, 0), P(box(w + 0.8, 1.6, d + 0.8), 0xa89878, 0, 0.6, 0), P(box(w - 3, 1.6, d - 3), 0x7c7468, 0, H + 1.1, 0)], f = d / 2;
    for (let k = 0; k < 5; k++) p.push(P(box(17 - k * 0.6, 0.5, 6 - k), 0xc8c0b0, 0, 0.25 + k * 0.4, f + 3 - k * 0.4)); for (let k = 0; k < 6; k++) p.push(P(cyl(0.55, 0.65, H - 3.4, 10), WHITE, -7 + k * 2.8, H / 2 + 0.6, f + 3)); p.push(P(box(17, 1.2, 4.4), WHITE, 0, H - 0.6, f + 1.8), P(cyl(9.6, 9.6, 4.2, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(1, 0.34, 1), WHITE, 0, H + 1.6, f + 1.8), P(box(3, 5, 0.4), 0x4a3020, 0, 4.4, f + 0.1));
    for (const s of [-1, 1]) for (const x of [10.4, 14]) for (const y of [4, 9.6]) p.push(P(box(2.2, 3.4, 0.3), WHITE, s * x, y, f + 0.05), P(box(1.6, 2.8, 0.36), 0x2c3c48, s * x, y, f + 0.08)); for (const s of [-1, 1]) for (const z of [-6, 0, 6]) for (const y of [4, 9.6]) p.push(P(box(0.36, 2.8, 1.6), 0x2c3c48, s * (w / 2 + 0.02), y, z));
    p.push(P(box(11, 2.4, 11), S0, 0, H + 2.6, 0), P(cyl(4.6, 4.6, 5, 16), WHITE, 0, H + 6, 0), ...Array.from({ length: 8 }, (_, k) => P(box(1.2, 3, 1.2), 0x2c3c48, Math.cos(k * 0.785) * 4.2, H + 6, Math.sin(k * 0.785) * 4.2, 0, -k * 0.785)), P(cyl(5.2, 5.2, 0.6, 16), WHITE, 0, H + 8.7, 0), P(new THREE.SphereGeometry(4.7, 18, 8, 0, 6.2832, 0, Math.PI / 2).scale(1, 1.15, 1), 0xf0ece0, 0, H + 9, 0), P(cyl(1, 1.1, 2.2, 10), WHITE, 0, H + 15, 0), P(new THREE.ConeGeometry(1.2, 2, 10), 0xc8a048, 0, H + 17, 0)); mesh(join(p).scale(K, K, K), V, b.x, b.y, b.z, b.yaw);
  }
  for (const b of by('doca')) { // galpao aberto da cooperativa, rente a rua: paletes de sacos brancos e empilhadeira
    const p = [], W0 = b.w / 2, D0 = b.d / 2, H = b.h; for (let x = -W0; x <= W0 + 0.1; x += b.w / 4) p.push(P(box(0.4, H, 0.4), STEEL, x, H / 2, D0 - 0.4), P(box(0.4, H - 0.8, 0.4), STEEL, x, (H - 0.8) / 2, -D0 + 0.4), P(box(0.7, 1.3, 0.7), 0xe8c23a, x, 0.65, D0 + 0.5));
    p.push(P(box(b.w + 1, 0.5, 0.3), 0x5c6a72, 0, H - 0.1, D0 + 0.6), P(box(b.w, 3, 0.2), 0xc4ccce, 0, 1.5, -D0 + 0.2), P(box(b.w + 1, 0.3, b.d + 2), 0xa8a298, 0, 0, 0)); mesh(join(p), V, b.x, b.y, b.z, b.yaw); slab(b.w + 2, 0.22, b.d + 2.6, roofM, b.x, b.y + H, b.z).rotation.x = 0.06;
    const pal = [], sacks = []; for (let x = -W0 + 3.4; x < W0 - 2; x += 4.6) for (const z of [2.6, -2.2]) { const n = 2 + Math.floor(hash(x, z) * 3); pal.push({ ...loc(b, x, z, 0.15) }); for (let j = 0; j < n; j++) for (const [a, c] of [[-0.8, -0.65], [0.8, -0.65], [-0.8, 0.65], [0.8, 0.65]]) sacks.push({ ...loc(b, x + a, z + c, 0.75 + j * 0.62), c: j % 2 ? 0xf6f2e8 : 0xe8e2d4 }); }
    inst(join([0, 1, 2, 3].map((k) => P(box(3.4, 0.14, 0.6), 0xb08a5c, 0, 0.3, -1.2 + k * 0.8)).concat([-1.4, 0, 1.4].map((x) => P(box(0.3, 0.24, 3), 0x8a6a44, x, 0.12, 0)))), V, pal); inst(new THREE.SphereGeometry(1, 8, 5).scale(0.84, 0.36, 0.68), PL, sacks);
    const Y = 0xf0b41c, fk = join([P(box(2.6, 1.1, 1.6), Y, 0, 1, 0), P(box(0.7, 1, 1.5), 0x2a2c2e, -1.2, 1.5, 0), P(box(0.7, 0.3, 0.8), 0x25282c, -0.3, 1.7, 0), ...[-0.65, 0.65].flatMap((z) => [P(box(0.12, 1.7, 0.12), 0x2a2c2e, -0.9, 2.5, z), P(box(0.12, 1.7, 0.12), 0x2a2c2e, 0.7, 2.5, z), P(box(0.2, 3.6, 0.2), 0x3a3f45, 1.5, 1.9, z * 0.8), P(box(1.7, 0.1, 0.24), 0x3a3f45, 2.4, 0.3, z * 0.6)]), P(box(2, 0.12, 1.6), 0x2a2c2e, -0.1, 3.35, 0), ...[-0.85, 0.85].flatMap((x) => [-0.8, 0.8].map((z) => P(cyl(0.45, 0.45, 0.3, 12).rotateX(Math.PI / 2), 0x1b1c1f, x, 0.45, z)))]).scale(1.5, 1.5, 1.5);
    for (const [x, z, a] of [[W0 + 6, 1, 0.5], [6, 4.6, 2.9]]) { const o = loc(b, x, z); mesh(fk, V, o.x, gy(o.x, o.z) + (x < W0 ? 0.15 : 0), o.z, a); }
  }
  for (const b of by('igreja')) { // ripas brancas, telhado cinza, torre com campanario na frente
    body('tabua', b, 0xffffff); roof(b, 9, 0x5c646c, roofs, 0.6, true); end(b, 9, 0xffffff, ends, true); const q = loc(b, 0, b.d / 2 + 1), p = [];
    p.push(P(box(6, 20, 6), 0xffffff, 0, 10, 0), P(box(7, 0.6, 7), 0xe4e4de, 0, 20, 0), ...[-1, 1].flatMap((a) => [-1, 1].map((c) => P(box(0.8, 4, 0.8), 0xffffff, a * 2.4, 22, c * 2.4))), P(box(6.4, 0.5, 6.4), 0xe4e4de, 0, 24.2, 0), P(new THREE.ConeGeometry(4.4, 12, 4).rotateY(Math.PI / 4), 0x5c646c, 0, 30.4, 0), P(box(0.25, 3, 0.25), 0xd8b050, 0, 37.4, 0), P(box(1.5, 0.25, 0.25), 0xd8b050, 0, 37.8, 0), P(cyl(0.6, 1.1, 1.6, 12), 0xb8862e, 0, 22, 0), P(box(2.6, 4, 0.2), 0x7a3a28, 0, 2, 3.05), P(cyl(1.2, 1.2, 0.2, 18).rotateX(Math.PI / 2), 0x35506e, 0, 14, 3.05));
    mesh(join(p), V, q.x, b.y - 0.4, q.z, b.yaw);
  }
  for (const b of by('coreto')) { const p = [P(cyl(5.4, 5.8, 1, 8), 0xc4bcae, 0, 0.5, 0), P(new THREE.ConeGeometry(6.4, 3.4, 8), 0xb8322a, 0, 7, 0), P(cyl(1.2, 1.4, 1, 8), WHITE, 0, 8.6, 0), P(new THREE.ConeGeometry(1.7, 1.6, 8), 0xb8322a, 0, 9.8, 0), P(cyl(5.6, 5.6, 0.4, 8), WHITE, 0, 5.3, 0)]; for (let k = 0; k < 8; k++) { const a = (k + 0.5) * Math.PI / 4; p.push(P(box(0.3, 4.4, 0.3), WHITE, Math.cos(a) * 4.9, 3.2, Math.sin(a) * 4.9), P(box(3.6, 0.14, 0.14), WHITE, Math.cos(a + 0.39) * 4.6, 1.9, Math.sin(a + 0.39) * 4.6, 0, -a - 0.39 + Math.PI / 2)); } mesh(join(p), V, b.x, b.y, b.z); }
  for (const b of by('posto')) { const p = [P(box(20, 0.8, 11), 0xf4f0e6, 0, 6.4, 0), P(box(20.4, 0.9, 11.4), 0xc23a2a, 0, 6.1, 0), ...[-7, 7].map((x) => P(cyl(0.35, 0.35, 6, 8), 0xe8e4da, x, 3, 0)), ...[-4, 4].flatMap((x) => [P(box(1.3, 2.2, 0.9), 0xc23a2a, x, 1.4, 0), P(box(1.34, 0.6, 0.94), 0xf4f0e6, x, 2.2, 0), P(cyl(0.45, 0.45, 0.3, 12).rotateX(Math.PI / 2), 0xf4f0e6, x, 2.9, 0)])], q = loc(b, 0, b.d / 2 + 9); if (roadD(q.x, q.z) > 6) mesh(join(p), V, q.x, b.y, q.z, b.yaw); }

  // ---------------------------------------------------------------- celeiro de dois andares (a corrida passa por dentro)
  {
    const [x0, z0, x1, z1] = PASS.celeiro, w = x1 - x0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, D = z1 - z0, Y = 2, H = 13, top = new THREE.Group(); root.add(top);
    const prof = [[0, H], [0.2, H + 9], [0.5, H + 14], [0.8, H + 9], [1, H]]; // mansarda: [fracao do fundo, altura]
    const front = (holes) => { const s = new THREE.Shape([[-D / 2, -1.5], [D / 2, -1.5], [D / 2, H], [D * 0.3, H + 9], [0, H + 14], [-D * 0.3, H + 9], [-D / 2, H]].map(([a, b]) => new THREE.Vector2(a, b))); for (const h of holes) s.holes.push(new THREE.Path(h.map(([a, b]) => new THREE.Vector2(a - cz, b)))); const g = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false }), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 6, uv.getY(i) / 6); return g; };
    const door = (a, b, y0, y1) => [[a, y0], [a, y1], [b, y1], [b, y0]], LOFT = [[-350.5, 12.2], [-350.5, 19], [-344.5, 23.5], [-335.5, 23.5], [-329.5, 19], [-329.5, 12.2]], main = [[-351.5, -1], [-351.5, 8], [-347, 10.5], [-333, 10.5], [-328.5, 8], [-328.5, -1]];
    // local x da forma = z do mundo: rotacao de -90 graus leva +x local para +z
    mesh(front([main, door(-371.5, -358.5, 9.6, 17), LOFT]), redB, x0, Y, cz, Math.PI / 2, top); mesh(front([main, door(-321, -307, -1, 7), [[-372, 9], [-371, 18], [-367, 21.5], [-363, 17.5], [-360, 20], [-357.5, 14], [-358, 9]], LOFT]), redB, x1, Y, cz, Math.PI / 2, top); 
    const zr = (f) => z0 - 1.2 + f * (D + 2.4), yr = (f) => { let k = 0; while (k < 3 && f > prof[k + 1][0]) k++; const [p, a] = prof[k], [q, b] = prof[k + 1]; return Y + a + ((b - a) * (f - p)) / (q - p); };
    const slope = (f0, f1, W, H2, m, x, dy = 0) => { const a = zr(f0), b = zr(f1), ya = yr(f0), yb = yr(f1), o = slab(W, H2, Math.hypot(b - a, yb - ya) + 0.3, m, x, (ya + yb) / 2 + dy, (a + b) / 2, top, 8); o.rotation.order = 'YXZ'; o.rotation.x = -Math.atan2(yb - ya, b - a); o.material = m; return o; };
    for (const [f0, f1] of [[0, 0.2], [0.2, 0.33], [0.67, 0.8], [0.8, 1]]) slope(f0, f1, w + 4, 0.5, roofM, cx); // telhado fixo: aberto no meio, onde passam os carros
    for (let x = x0 + 0.5; x <= x1; x += 7) for (const [f0, f1] of [[0, 0.2], [0.2, 0.5], [0.5, 0.8], [0.8, 1]]) slope(f0, f1, 0.42, 0.6, plank, x, -0.5);
    for (const f of [0.36, 0.41, 0.46, 0.5, 0.54, 0.59, 0.64]) slab(w + 3, 0.22, 0.3, plank, cx, yr(f) - 0.1, zr(f), top, 5);
    for (const z of [z0, z1]) slab(w, H + 1.5, 0.6, redB, cx, Y + H / 2 - 0.7, z, root, 6);
    const tr = [], put = (a, b, c, d, e, f, col) => tr.push(P(box(a, b, c), col, d, e, f)); // arremates brancos, janelas e cupulas
    for (const z of [z0 - 0.4, z1 + 0.4]) { for (let x = x0 + 8; x < x1 - 4; x += 12) { put(3, 3.4, 0.3, x, Y + 7, z, WHITE); put(2.3, 2.7, 0.4, x, Y + 7, z, 0x2c3a44); put(0.2, 2.7, 0.5, x, Y + 7, z, WHITE); put(2.3, 0.2, 0.5, x, Y + 7, z, WHITE); } put(w, 0.6, 0.4, cx, Y + H, z, WHITE); }
    for (const x of [x0, x1]) for (const z of [z0, z1]) put(1, H + 1, 1, x, Y + H / 2, z, WHITE);
    mesh(join(tr), V); const tt = [], pt = (a, b, c, d, e, f, col, rx = 0) => tt.push(P(box(a, b, c), col, d, e, f, rx));
    for (const x of [x0 - 0.4, x1 + 0.9]) { for (const z of [-352, -328]) pt(0.5, 9, 1, x, Y + 4.4, z, WHITE); pt(0.5, 1, 15, x, Y + 11, cz, WHITE); for (const s of [-1, 1]) { pt(0.5, 0.9, 16.6, x, Y + H + 4.6, cz + s * 27.4, WHITE, s * 0.58); pt(0.5, 0.9, 21.5, x, Y + H + 11.6, cz + s * 10.2, WHITE, s * 0.24); } for (const e of [-1, 1]) { pt(0.5, 7.4, 0.7, x, Y + 15.6, cz + e * 10.8, WHITE); pt(0.5, 0.7, 7.8, x, Y + 21.4, cz + e * 7.6, WHITE, e * 0.64); } pt(0.5, 0.7, 9.6, x, Y + 23.7, cz, WHITE); }
    for (const x of [x0 + 5, x1 - 5]) { pt(4, 4, 4, x, Y + H + 15, cz, WHITE); pt(3, 2.2, 4.2, x, Y + H + 15, cz, 0x3a4a54); tt.push(P(new THREE.ConeGeometry(3.7, 3, 4).rotateY(Math.PI / 4), 0x7a2018, x, Y + H + 18.4, cz), P(cyl(0.08, 0.08, 2.4, 5), 0xd8b050, x, Y + H + 20.6, cz)); }
    // portas de correr abertas, com o X branco
    for (const z of [-359, -321]) { pt(0.4, 10, 11, x0 - 0.8, Y + 4.6, z, RED); for (const e of [-1, 1]) pt(0.5, 0.6, 13.5, x0 - 0.95, Y + 4.6, z, WHITE, e * 0.74); for (const y of [0, 9.4]) pt(0.5, 0.6, 11, x0 - 0.95, Y + y, z, WHITE); }
    mesh(join(tt), V, 0, 0, 0, 0, top);
    // dentro: piso de tabuas, colunas, vigas, mezanino da caçamba e fardos
    const ins = [], ip = (a, b, c, d, e, f, col) => ins.push(P(box(a, b, c), col, d, e, f)); slab(w - 1, 0.3, D - 1, plank, cx, Y - 0.08, cz, root, 6);
    for (let x = x0 + 2; x <= x1; x += 13.5) { for (const z of [-353, -327]) ip(0.8, H, 0.8, x, Y + H / 2, z, WOODD); for (const [z, d] of [[-363, 20], [-316, 21]]) ip(0.6, 0.8, d, x, Y + H - 0.6, z, WOODD); }
    for (const z of [-353, -327]) ip(w, 0.8, 0.7, cx, Y + H - 0.4, z, WOODD); 
    const hay = [];
    for (const [za, zb, e] of [[-359.6, -353, 1], [-327, -319, -1]]) { // dois mezaninos com guarda-corpo, maos-francesas e fardos empilhados
      const zc = (za + zb) / 2, edge = e > 0 ? zb : za; slab(w - 14, 0.4, zb - za, plank, cx + 2, Y + 7.4, zc, root, 5); ip(w - 14, 0.7, 0.4, cx + 2, Y + 7.1, edge, WOODD);
      for (const y of [8.4, 9.3]) ip(w - 14, 0.18, 0.16, cx + 2, Y + y, edge, WOOD); for (let x = x0 + 9; x < x1 - 4; x += 3) ip(0.22, 2, 0.22, x, Y + 8.4, edge, WOOD);
      for (let x = x0 + 2 + 13.5; x < x1 - 4; x += 13.5) for (const s of [-1, 1]) ins.push(P(box(0.4, 4.6, 0.4), WOODD, x + s * 1.6, Y + 5.6, edge, 0, 0, -s * 0.78));
      for (let x = x0 + 12; x < x1 - 7; x += 2.35) for (let r = 0; r < 4; r++) for (let q = 0; q < 2; q++) { const v = hash(x, zc + r * 5 + q); if (v > 0.14 + r * 0.17) hay.push({ x, y: Y + 7.62 + r * 1.06, z: zc - e * (1.6 - q * 1.2), yaw: (v - 0.5) * 0.25, c: v < 0.55 ? 0xe2bc58 : 0xd2a844 }); }
    }
    mesh(join(ins), V); for (let x = x0 + 5; x < x1 - 3; x += 2.35) for (let r = 0; r < 4; r++) for (let q = 0; q < 2; q++) { const v = hash(x, r * 7 + q); if (v < 0.12 + r * 0.13) continue; hay.push({ x, y: Y + 0.05 + r * 1.06, z: -356 - q * 1.2, yaw: (v - 0.5) * 0.2, c: v < 0.5 ? 0xe2bc58 : 0xd2a844 }); if (x > -394 && x < -350 && r < 3) hay.push({ x, y: Y + 0.05 + r * 1.06, z: -323.6 + q * 1.2, yaw: (v - 0.5) * 0.16, c: v < 0.5 ? 0xe2bc58 : 0xd2a844 }); }
    inst(squareBale(), V, hay, { size: 60 });
    kit.barn = { x0, x1, z0, z1, Y };
  }

  // ---------------------------------------------------------------- oficina azul, estufa e garagem (desvio e atalhos por dentro)
  /** Telhado de duas aguas fixo e vazado no meio: chapas nas bordas, caibros, tercas e cumeeira. `w` ao longo da cumeeira. */
  const openRoof = (g, x, y, z, w, d, h, m, yaw = 0) => {
    const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = -yaw; g.add(o); const a = Math.atan2(h, d / 2), L2 = Math.hypot(h, d / 2);
    for (const e of [-1, 1]) { const at = (f, W, H2, len, mt) => { const s = slab(W, H2, len, mt, 0, h * f, e * (d / 2) * (1 - f), o, 5); s.rotation.x = e * a; return s; }; at(0.15, w, 0.3, L2 * 0.3, m); for (const f of [0.45, 0.65, 0.85]) at(f, w, 0.2, 0.25, plank); for (let q = -w / 2 + 0.4; q <= w / 2; q += 5.2) at(0.5, 0.35, 0.45, L2, plank).position.x = q; }
    slab(w, 0.4, 0.4, plank, 0, h, 0, o, 5);
  };
  const shed = (key, H, m) => {
    const [x0, z0, x1, z1] = PASS[key], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = gy(cx, cz), g = new THREE.Group(); root.add(g);
    const alongX = x1 - x0 > z1 - z0; openRoof(g, cx, y + H, cz, (alongX ? x1 - x0 : z1 - z0) + 2.4, (alongX ? z1 - z0 : x1 - x0) + 2.4, H * 0.55, m, alongX ? 0 : Math.PI / 2);
    return { x0, z0, x1, z1, cx, cz, y, g };
  };
  {
    const q = shed('oficina', 8.4, roofM), p = [], b = (a, h, d, x, y, z, c) => p.push(P(box(a, h, d), c, x, q.y + y, z));
    slab(q.x1 - q.x0, 8.6, 0.5, new THREE.MeshStandardMaterial({ map: ribs('#3f86c8'), roughness: 0.6 }), q.cx, q.y + 4.2, q.z1, root, 6);
    for (let k = 0; k < 4; k++) b(3, 8.6, 0.8, q.x0 + 1.5 + k * ((q.x1 - q.x0 - 3) / 3), 4.2, q.z0, 0x2f6fae); b(q.x1 - q.x0, 2.4, 0.9, q.cx, 7.5, q.z0, 0x2f6fae); b(30, 1.7, 0.4, q.cx, 7.5, q.z0 - 0.6, WHITE);
    for (let k = 0; k < 3; k++) { const x = q.x0 + 1.5 + (k + 0.5) * ((q.x1 - q.x0 - 3) / 3); b(15.8, 1.1, 0.3, x, 5.8, q.z0 - 0.1, 0xd8dcde); b(7, 0.9, 0.4, x + 2, 0.45, -714, 0xc23a2a); b(2.4, 1.8, 1.2, x - 5, 0.9, -713.4, 0xd8a030); b(0.3, 6, 0.3, x - 7.4, 3, -736.5, 0xe8c23a); }
    for (const x of [q.x0, q.x1]) for (const z of [q.z0, -735.5, -718.5, q.z1]) b(0.7, 8.6, 0.7, x, 4.2, z, 0x2a4a6a); slab(q.x1 - q.x0, 0.24, q.z1 - q.z0, PL, q.cx, q.y + 0.06, q.cz, root).material = new THREE.MeshStandardMaterial({ color: 0x8d8f90, roughness: 0.8 });
    const sign = tex(512, 64, (g) => { g.fillStyle = '#f4f0e6'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#23507e'; g.font = '900 50px Arial'; g.textAlign = 'center'; g.fillText('OFICINA', 256, 51); }, false); const sm = mesh(new THREE.PlaneGeometry(28, 1.6), new THREE.MeshStandardMaterial({ map: sign }), q.cx, q.y + 7.5, q.z0 - 0.85); sm.rotation.y = Math.PI; mesh(join(p), V);
    for (const [x, c] of [[104, 0xd8a030], [138, 0xb8322a]]) { const m = mesh(pickup(), new THREE.MeshStandardMaterial({ vertexColors: true, color: c, roughness: 0.5 }), x, q.y + 0.2, -715.4); m.castShadow = true; }
  }
  {
    const glass = new THREE.MeshStandardMaterial({ color: 0xe8f4ee, transparent: true, opacity: 0.32, roughness: 0.3, side: THREE.DoubleSide, depthWrite: false }), q = shed('estufa', 5.4, glass), p = [];
    for (let z = q.z0; z <= q.z1; z += 6) { for (const x of [q.x0, q.x1]) p.push(P(box(0.22, 5.6, 0.22), WHITE, x, q.y + 2.7, z)); }
    for (const x of [q.x0, q.x1]) for (const y of [0.4, 2.8, 5.4]) p.push(P(box(0.16, 0.16, q.z1 - q.z0), WHITE, x, q.y + y, q.cz)); for (const x of [q.x0 + 1.1, q.x1 - 1.1]) p.push(P(box(1.6, 0.9, q.z1 - q.z0 - 3), WOOD, x, q.y + 0.5, q.cz)); mesh(join(p), V);
    const arcs = []; for (let z = q.z0; z <= q.z1; z += 6) for (const s of [-1, 1]) arcs.push(P(box(7.8, 0.18, 0.18), WHITE, q.cx + s * 3.6, q.y + 6.9, z, 0, 0, -s * 0.41)); const am = mesh(join(arcs), V, 0, 0, 0, 0, q.g); am.userData.noBatch = true;
    kit.estufa = q;
  }
  {
    const b = track.branches.find((q) => q.cover === 'garagem'), m = track.branchPoint(b, 0.42, {}), yaw = Math.atan2(m.tz, m.tx), g = new THREE.Group(), y = gy(m.x, m.z); g.position.set(m.x, y, m.z); g.rotation.y = -yaw; root.add(g);
    const p = [], w = 22, d = b.hw * 2 + 3; for (const s of [-1, 1]) p.push(P(box(w, 5.4, 0.4), WHITE, 0, 2.5, (s * d) / 2), P(box(w, 1.4, 0.7), 0x8a5a38, 0, 0.8, s * (d / 2 - 0.6))); mesh(join(p), V, 0, 0, 0, 0, g); openRoof(g, 0, 5.2, 0, w + 1.6, d + 1.8, 3.4, shingle);
  }

  // ---------------------------------------------------------------- desvios: tabuleiros, cercas e porteiras
  const along = (b, step, fn) => { for (let l = 0, k = 0; l <= b.len; l += step, k++) { const q = track.branchPoint(b, l / b.len, {}), j = Math.min(b.y.length - 1, Math.round((l / b.len) * (b.y.length - 1))); fn({ x: q.x, z: q.z, tx: q.tx, tz: q.tz, yaw: Math.atan2(q.tz, q.tx), y: b.deck ? b.y[j] : gy(q.x, q.z), g: gy(q.x, q.z), j, k, l, w: b.wall0[j], d: roadD(q.x, q.z) }); } };
  const side = (q, o, dy = 0) => ({ x: q.x - q.tz * o, z: q.z + q.tx * o, y: q.y + dy, yaw: q.yaw });
  /** Fita do tabuleiro: topo, bordas e fundo, do ponto em que sai do chao ate o labio. */
  const ribbon = (b, m, thick, j0 = 0, j1 = b.lip ?? b.pts.length) => {
    const pos = [], uv = [], idx = []; let v = 0, n = 0;
    for (let k = j0; k < j1; k++) { const p = b.pts[k], q = b.pts[Math.min(b.pts.length - 1, k + 1)], o = b.pts[Math.max(0, k - 1)], l = Math.hypot(q.x - o.x, q.z - o.z) || 1, nx = -(q.z - o.z) / l, nz = (q.x - o.x) / l, e = b.hw + 1.2; if (k > j0) v += Math.hypot(p.x - o.x, p.z - o.z);
      for (const [s, dy] of [[-1, -thick], [-1, 0.04], [1, 0.04], [1, -thick]]) { pos.push(p.x + nx * s * e, b.y[k] + dy, p.z + nz * s * e); uv.push(v / 5, (s * e) / 5 + (dy < 0 ? s * 0.3 : 0)); } if (n) { const a = (n - 1) * 4; for (const t of [0, 1, 2]) idx.push(a + t, a + t + 4, a + t + 1, a + t + 1, a + t + 4, a + t + 5); } n++; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return mesh(f, m);
  };
  const yardM = new THREE.MeshStandardMaterial({ map: gravelTexture(), color: 0xc8b490, roughness: 1, side: THREE.DoubleSide });
  const S = [], rails = [], soft = [], bars = [], conc = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.9, side: THREE.DoubleSide }), redM = new THREE.MeshStandardMaterial({ color: 0xb02c20, roughness: 0.55, side: THREE.DoubleSide });
  for (const b of track.branches) {
    if (b.deck) {
      const dam = b.cover === 'barragem', twin = track.branches.find((o) => o.cover === b.cover) !== b; if (twin) continue; // os dois finais da barragem sao o mesmo tabuleiro
      const out = b.pts.findIndex((p, k) => roadD(p.x, p.z) > b.hw * 0.4 || b.y[k] - gy(p.x, p.z) > 0.5); // na boca, o piso e o da rua
      if (b.cover === 'patio') { // chao de cascalho, rampa sobre os trilhos e chao de novo
        const high = (p, k) => b.y[k] - gy(p.x, p.z) > 0.6, far = (p) => roadD(p.x, p.z) > b.hw * 0.4, last = (fn) => b.pts.reduce((r, p, k) => (fn(p, k) ? k : r), 0), up = b.pts.findIndex(high), dn = last(high);
        ribbon(b, plank, 0.6, up - 1, dn + 2); for (const m of [ribbon(b, yardM, 0.3, b.pts.findIndex(far), up), ribbon(b, yardM, 0.3, dn + 1, last(far) + 1)]) { m.castShadow = false; m.position.y = 0.1; }
      } else { let j1 = b.lip ?? b.pts.length; if (dam) while (j1 > 2 && roadD(b.pts[j1 - 1].x, b.pts[j1 - 1].z) < b.hw + 1.4) j1--; ribbon(b, dam ? conc : plank, dam ? 1 : 0.6, Math.max(0, out), j1); }
      along(b, dam ? 5 : 6, (q) => {
        if (b.lip && q.j >= b.lip - 1) return; const h = q.y - q.g; if (h < 0.7) return;
        if (dam) return;
        for (const s of [-1, 1]) S.push({ ...side(q, s * (b.hw + 0.3)), y: q.g - 1, sx: 0.55, sy: h + 0.6, sz: 0.55, c: b.cover === 'basculante' && q.l < 46 ? 0x8a2018 : WOODD }); S.push({ ...side(q, 0), y: q.y - 1.1, sx: 0.5, sy: 0.5, sz: b.hw * 2 + 1.6, c: WOODD });
      });
      if (b.cover === 'basculante') { // carreta vermelha de caçamba inclinada: a rampa ate o segundo andar
        const j1 = b.pts.findIndex((p, k) => b.y[k] > 10.4); for (const s of [-1, 1]) for (let k = 2; k < j1; k += 1) { const p = b.pts[k], q = b.pts[k + 1], l = Math.hypot(q.x - p.x, q.z - p.z), nx = -(q.z - p.z) / l, nz = (q.x - p.x) / l; if (b.y[k] - gy(p.x, p.z) > 1) S.push({ x: (p.x + q.x) / 2 + nx * s * (b.hw + 1.3), z: (p.z + q.z) / 2 + nz * s * (b.hw + 1.3), y: b.y[k] - 0.8, yaw: Math.atan2(q.z - p.z, q.x - p.x), sx: l + 0.5, sy: 2.6, sz: 0.3, c: 0xb8322a }); } const m = ribbon(b, redM, 0.9, Math.max(2, out), j1 + 1); m.position.y = 0.05; }
      if (b.cover === 'vagoes' || b.cover === 'patio') along(b, 2.4, (q) => { if ((!b.lip || q.j < b.lip) && q.y - q.g > 1 && q.w) for (const s of [-1, 1]) rails.push({ ...side(q, s * (b.hw + 1.1), 0.05), c: b.cover === 'patio' ? 0x8a8f96 : 0xb08a5c }); });
      if (b.cover === 'patio') along(b, 11, (q) => { if (q.y - q.g > 3) for (const s of [-1, 1]) bars.push({ ...side(q, s * (b.hw + 0.3)), y: q.g + (q.y - q.g) * 0.5, sx: Math.hypot(11, q.y - q.g), sy: 0.3, sz: 0.3, rz: s * Math.atan2(q.y - q.g - 1, 11), c: WOODD }); });
      continue;
    }
    if (b.open) continue; // campo aberto
    along(b, 2.4, (q) => { // cerca de madeira onde ha parede
      if (q.d < 1.5 || ['estufa', 'garagem', 'oficina'].includes(b.cover) && Object.values(PASS).some(([a, c, d, e]) => q.x > a - 1 && q.x < d + 1 && q.z > c - 1 && q.z < e + 1)) return;
      for (const s of [-1, 1]) if (q.w & (s > 0 ? 2 : 1)) { const o = side(q, s * (b.hw + 1.2)); if (roadD(o.x, o.z) > 0.6) (b.soft ? soft : rails).push({ ...o, y: gy(o.x, o.z), c: b.soft ? WHITE : 0xb08a5c }); }
    });
  }
  const railGeo = join([P(box(0.24, 1.6, 0.24), 0xffffff, 0, 0.7, 0), P(box(2.5, 0.2, 0.1), 0xffffff, 0, 1.3, 0.12), P(box(2.5, 0.2, 0.1), 0xf0f0f0, 0, 0.75, 0.12)]);
  kit.railGeo = railGeo; kit.softRails = soft; // as brancas quebram (fazendaLife.js)
  inst(railGeo, V, rails, { cast: false, detail: 380 }); inst(unit, PL, S); inst(unit, PL, bars, { cast: false });

  // ---------------------------------------------------------------- barragem: paredao, vertedouro com comportas e guarda-corpo
  {
    const b = track.branches.find((q) => q.cover === 'barragem'), cap = [], gates = [], butt = [], froth = [], wp = [], wu = [], fp = [], fu = [], e = b.hw + 1.2;
    const quad = (P0, U0, a, c, ua, uc, y0, y1, o0, o1, s, v0, v1) => { const w = (q, o, y) => [q.x - q.tz * s * o, y, q.z + q.tx * s * o], A = w(a, o0, y0(a)), B = w(c, o0, y0(c)), D = w(a, o1, y1), F = w(c, o1, y1); for (const [p, u, v] of s > 0 ? [[A, ua, v0], [D, ua, v1], [B, uc, v0], [B, uc, v0], [D, ua, v1], [F, uc, v1]] : [[A, ua, v0], [B, uc, v0], [D, ua, v1], [B, uc, v0], [F, uc, v1], [D, ua, v1]]) { P0.push(...p); U0.push(u, v); } };
    const crest = (q) => q.y + 0.05, sheet = (q) => UPPER + 0.5; let last = null;
    along(b, 3, (q) => {
      if (q.x < 716 || q.g > 2.6 || q.x > 1000) { last = null; return; } for (const s of [-1, 1]) cap.push({ ...side(q, s * (e + 0.05)), sx: 3.1, sy: 1.15, sz: 0.55, c: 0xcac4b8 });
      if (last) { quad(wp, wu, last, q, last.l / 26, q.l / 26, crest, -7, e + 0.3, e + 0.5, -1, 1, 0); quad(wp, wu, last, q, last.l / 26, q.l / 26, crest, -7, e + 0.3, e + 4.2, 1, 1, 0); // face de jusante com talude
        if (q.x > 826 && q.x < 882) { let y = UPPER + 0.5, o = e + 1.1; for (let k = 1; k <= 5; k++) { const y2 = UPPER + 0.5 - (k / 5) ** 2 * 4.4, o2 = e + 1.1 + (k / 5) * 5.4; quad(fp, fu, last, q, last.l / 9, q.l / 9, () => y, y2, o, o2, 1, 1 - (k - 1) / 5, 1 - k / 5); y = y2; o = o2; } if (q.k % 3) gates.push({ ...side(q, e + 0.9), y: UPPER + 0.3, sx: 3.1, sy: 2, sz: 0.7, c: 0x26343a }); else gates.push({ ...side(q, e + 1.2), y: UPPER - 0.4, sx: 1, sy: 3.4, sz: 2, c: 0xc0baae }); for (let k = 0; k < 7; k++) froth.push({ ...side(q, e + 5.4 + hash(k, q.k) * 5.5), y: -1.25, sx: 1 + hash(q.k, k) * 1.3, sy: 0.35 + hash(k, q.k + 3) * 0.9 * (k < 3 ? 1 : 0.4), sz: 1.1 }); } }
      if (q.k % 5 === 0 && (q.x < 816 || q.x > 892) && q.g < 0) butt.push({ ...side(q, e + 5), y: -7, sx: 1.7, sy: q.y + 6.6, sz: 10 });
      last = q;
    });
    const face = (p, u, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.computeVertexNormals(); return mesh(g, m); };
    const wallT = tex(512, 256, (g) => { g.fillStyle = '#b9b2a4'; g.fillRect(0, 0, 512, 256); for (let k = 0; k < 420; k++) { const x = hash(k, 1) * 512, y = hash(k, 2) ** 2 * 200, h = 20 + hash(k, 3) * 150; g.fillStyle = `rgba(${hash(k, 4) < 0.6 ? '70,66,58' : '226,220,206'},${0.05 + hash(k, 5) * 0.12})`; g.fillRect(x, y, 1 + hash(k, 6) * 7, h); } g.fillStyle = 'rgba(60,56,50,.45)'; for (let x = 0; x < 512; x += 128) g.fillRect(x, 0, 2, 256); g.fillStyle = 'rgba(60,56,50,.25)'; for (let y = 40; y < 256; y += 44) g.fillRect(0, y, 512, 2); g.fillStyle = 'rgba(52,66,48,.5)'; g.fillRect(0, 206, 512, 50); });
    face(wp, wu, new THREE.MeshStandardMaterial({ map: wallT, roughness: 0.92, side: THREE.DoubleSide })); inst(unit, PL, cap, { cast: false }); inst(unit, PL, gates); { const g = unit.clone(), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.5 && p.getZ(i) > 0) p.setZ(i, -0.36); g.computeVertexNormals(); inst(g, PL, butt.map((o) => ({ ...o, c: 0xb4aea2 }))); } // contrafortes a jusante
    const fall = tex(128, 128, (g) => { g.fillStyle = 'rgba(196,226,236,.72)'; g.fillRect(0, 0, 128, 128); for (let k = 0; k < 240; k++) { const x = hash(k, 5) * 128, y = hash(5, k) * 128, h = 18 + hash(k, k) * 50; g.fillStyle = `rgba(255,255,255,${0.3 + hash(k, 9) * 0.6})`; for (const o of [0, -128]) g.fillRect(x, y + o, 1 + hash(9, k) * 3, h); } });
    const fm = kit.fall = new THREE.MeshStandardMaterial({ map: fall, transparent: true, depthWrite: false, roughness: 0.5, side: THREE.DoubleSide }); const fs = face(fp, fu, fm); fs.castShadow = false; fs.userData.noBatch = true;
    inst(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xf4fbfd, transparent: true, opacity: 0.82, roughness: 1 }), froth, { cast: false });
    kit.lake = makeWaterMaterial({ depth: false, flat: 5, tone: LAKE }); const up = new THREE.Mesh(new THREE.PlaneGeometry(210, 520, 42, 1).rotateX(-Math.PI / 2), kit.lake); up.position.set(880, UPPER, -455 - 260); { const p = up.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) { const x = p.getX(i) + 880, n = b.pts.reduce((m, q) => (Math.abs(q.x - x) < Math.abs(m.x - x) ? q : m)); p.setZ(i, n.z + 715); } } up.receiveShadow = true; up.userData.noBatch = true; root.add(up);
  }

  // ---------------------------------------------------------------- ponte de treliça de madeira (o vao do meio e da acao grande)
  {
    const B = def.bigActions.find((a) => a.kind === 'bridge'), p = [];
    for (let s = 0; s < L; s += 8) { const q = track.pointAt(s); if (!track.BRIDGE[q.idx] || (s > B.from * L - 5 && s < B.to * L - 3)) continue; trussPanel(p, q, track.elevAt(s), track.HW[q.idx] + track.verge + 0.4, gy(q.x, q.z)); }
    if (p.length) mesh(join(p), V);
  }

  // ---------------------------------------------------------------- rampa do salto em cavaletes de madeira
  {
    const lp = def.leap, sl = lp.from * L, p = [], q = track.pointAt(sl), e = track.edgeAt(q.idx), yaw = Math.atan2(q.tz, q.tx), Y = track.elevAt(sl - 1), pos = [], uv = [], idx = []; let n = 0;
    for (let s = sl - 46; s <= sl + 0.01; s += 2) { const o = track.pointAt(Math.min(s, sl - 0.6)), y = track.elevAt(Math.min(s, sl - 0.6)); for (const k of [-1, 1]) { pos.push(o.x + o.nx * k * (e + 0.6), y + 0.12, o.z + o.nz * k * (e + 0.6)); uv.push(s / 5, (k * e) / 5); } if (n++) { const a = n * 2 - 4; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); mesh(g, plank);
    const rl = []; for (let s = sl - 46; s < sl; s += 2.4) { const o = track.pointAt(s); for (const k of [-1, 1]) rl.push({ x: o.x + o.nx * k * (e + 0.8), z: o.z + o.nz * k * (e + 0.8), y: track.elevAt(s) + 0.1, yaw: Math.atan2(o.tz, o.tx), c: 0xc89a60 }); } inst(railGeo, V, rl, { cast: false });
    const R = [], qy = (a) => ({ x: q.x + q.nx * a, z: q.z + q.nz * a }); // frente: pilares, travessas e X ate a agua
    for (let d = 0; d <= 18; d += 6) for (let a = -e; a <= e + 0.1; a += e / 3) { const o = qy(a), x = o.x - q.tx * d, z = o.z - q.tz * d, g0 = Math.min(gy(x + q.tx * (d ? 0 : 6), z + q.tz * (d ? 0 : 6)), gy(x, z)); R.push({ x, z, y: g0 - 1, yaw, sx: 0.7, sy: Math.max(0.5, track.elevAt(sl - Math.max(0.6, d)) - g0 + 0.9), sz: 0.7, c: d ? WOODD : WOOD }); }
    for (let y = 4; y < Y; y += 5) R.push({ x: q.x, z: q.z, y: Y - y, yaw, sx: 0.5, sy: 0.6, sz: e * 2 + 1, c: WOOD }); inst(unit, PL, R); inst(unit, PL, [{ x: q.x, z: q.z, y: Y - 0.7, yaw, sx: 1, sy: 0.8, sz: e * 2 + 1.6, c: 0xf2c230 }]);
  }

  // ---------------------------------------------------------------- ferrovia: lastro, dormentes, trilhos, cancelas, desvio com vagoes e boca do tunel
  {
    const X = 442, Z0 = -1078, Z1 = -238, ys = []; for (let z = Z0; z <= Z1; z += 4) ys.push(Math.max(1, gy(X, z))); for (let r = 0; r < 14; r++) for (let k = 1; k < ys.length - 1; k++) if (Math.abs(Z0 + k * 4 + 600) > 16) ys[k] = (ys[k - 1] + ys[k] * 2 + ys[k + 1]) / 4;
    const railY = (z) => { const f = Math.max(0, Math.min(ys.length - 1.001, (z - Z0) / 4)), k = Math.floor(f); return ys[k] + (ys[k + 1] - ys[k]) * (f - k); }; kit.railY = railY; kit.railX = X;
    const bed = [], tie = [], rl = [], bz = (x, z0, z1) => { for (let z = z0; z < z1; z += 4) { const y = railY(z + 2), cross = Math.abs(z + 602) < 18; if (!cross) bed.push({ x, z: z + 2, y: y - 1.6, sx: 5.2, sy: 1.95, sz: 4.1, c: 0x8a8278 }); for (let q = 0.6; q < 4; q += 1.33) if (!cross) tie.push({ x, z: z + q, y: y + 0.32, sx: 3.2, sy: 0.18, sz: 0.42, c: 0x5a4230 }); for (const s of [-1, 1]) rl.push({ x: x + s * 1, z: z + 2, y: y + (cross ? 0.06 : 0.48), sx: 0.16, sy: 0.2, sz: 4.1, c: 0xb0a8a0 }); } };
    bz(X, Z0, Z1); bz(X + 13, -1010, -668); mesh(diesel(0xe2a81e), V, X + 13, railY(-683) + 0.55, -683, Math.PI / 2); inst(unit, PL, bed, { cast: false }); inst(unit, PL, tie, { cast: false, detail: 320 }); inst(unit, PL, rl, { cast: false });
    const wagons = []; for (let k = 0; k < 9; k++) if (k !== 4) wagons.push({ x: X + 13, z: -712 - k * 15.4, y: railY(-712 - k * 15.4) + 0.6, yaw: Math.PI / 2, c: pick([0xa8482c, 0x7a3a28, 0x4a6a7a, 0xb8862e, 0x5a6a4a], hash(k, 3)) }); inst(boxcar(), V, wagons.filter((_, k) => k % 3)); inst(hopperCar(), V, wagons.filter((_, k) => k % 3 === 0));
    const sig = join([P(cyl(0.16, 0.2, 5, 8), 0xe8e8e4, 0, 2.5, 0), P(box(0.14, 0.4, 3), WHITE, 0, 4.4, 0, 0.78), P(box(0.14, 0.4, 3), WHITE, 0, 4.4, 0, -0.78), P(box(0.3, 0.3, 2.4), 0x25282c, 0, 3.1, 0), ...[-0.95, 0.95].map((z) => P(cyl(0.42, 0.42, 0.3, 12).rotateZ(Math.PI / 2), 0x25282c, 0, 3.1, z)), ...[-0.95, 0.95].map((z) => P(cyl(0.3, 0.3, 0.36, 12).rotateZ(Math.PI / 2), 0xd8281c, 0, 3.1, z)), P(box(1, 1.2, 1), 0xb8bcc0, 0, 0.6, 0)]);
    inst(sig, V, [[-9, 14.6], [9, -14.6]].map(([a, c]) => ({ x: X + a, z: -600 + c, y: gy(X + a, -600 + c), yaw: a < 0 ? Math.PI : 0 })));
    const y = railY(Z1), t = []; for (const s of [-1, 1]) t.push(P(box(3, 9, 4), STONE, s * 4.6, 4, 0), P(box(6, 7, 1.4), STONE, s * 8.6, 2.4, 0.5)); t.push(P(box(13, 2.4, 4), 0xa8a094, 0, 9.4, 0), P(box(6.2, 8, 0.3), 0x0c0c0e, 0, 3.8, 1.6)); mesh(join(t), V, X, y, Z1 + 0.5);
  }

  // ---------------------------------------------------------------- portal de toras na largada: base de pedra, mao-francesa, tesoura e lanternas
  {
    const q = track.pointAt(9), e = track.edgeAt(q.idx) + 2.2, y = track.elevAt(9), yaw = Math.atan2(q.tz, q.tx), p = [], LOG = 0xb87c4a, LOG2 = 0x96623a;
    for (const k of [-1, 1]) {
      p.push(P(box(3.2, 3.6, 3.2), 0xa49a8c, 0, 1.4, k * e), P(box(3.7, 0.45, 3.7), 0xc4bcae, 0, 3.4, k * e), P(box(1.7, 7.2, 1.7), LOG, 0, 7, k * e), P(box(2.1, 0.5, 2.1), LOG2, 0, 10.6, k * e));
      for (let j = 0; j < 12; j++) p.push(P(box(3.34, 0.62, 0.9), [0x8c8478, 0xb0a698, 0x988e80][j % 3], 0, 0.2 + Math.floor(j / 4) * 0.84, k * e + ((j % 4) - 1.5) * 0.84 + (Math.floor(j / 4) % 2 ? 0.2 : -0.1)));
      p.push(P(box(0.9, 5, 0.9), LOG2, 0, 8.2, k * (e - 2.2), k * -0.78), P(box(0.12, 1.4, 0.12), 0x25282c, -0.6, 8.6, k * (e - 3.6)), P(box(0.8, 1.1, 0.8), 0x25282c, -0.6, 7.6, k * (e - 3.6)), P(box(0.6, 0.8, 0.84), 0xffd890, -0.6, 7.6, k * (e - 3.6)), P(box(0.84, 0.8, 0.6), 0xffd890, -0.6, 7.6, k * (e - 3.6)));
      const r = e + 2.4, sl = Math.hypot(r, 4.6), a = Math.atan2(4.6, r); p.push(P(box(1.1, 0.9, sl), LOG, 0, 13.2, k * r / 2, k * a), P(box(2.6, 0.3, sl + 0.6), 0x7a4a30, 0, 13.85, k * r / 2, k * a), P(box(0.6, 3, 0.6), LOG2, 0, 12.4, k * e * 0.42), P(box(0.6, 4.4, 0.6), LOG2, 0, 12.7, k * e * 0.21, k * -0.7));
    }
    p.push(P(box(1.3, 1.2, e * 2 + 4.4), LOG, 0, 11, 0), P(box(0.7, 4.6, 0.7), LOG2, 0, 13.4, 0)); mesh(join(p), V, q.x, y, q.z, yaw);
    const t = tex(1024, 220, (g) => { g.fillStyle = '#6a3f20'; g.fillRect(0, 0, 1024, 220); for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? 'rgba(255,220,170,.10)' : 'rgba(0,0,0,.14)'; g.fillRect(0, k * 37, 1024, 35); } g.strokeStyle = '#f2dca4'; g.lineWidth = 10; g.strokeRect(12, 12, 1000, 196); g.fillStyle = '#fbeec6'; g.textAlign = 'center'; g.font = '900 140px Georgia, serif'; g.fillText('FAZENDA', 512, 158); });
    const sg = new THREE.Group(); sg.position.set(q.x, y + 9.1, q.z); sg.rotation.y = -yaw; root.add(sg); mesh(join([P(box(0.4, 2.5, 11.4), 0x5c361a, 0, 0, 0), ...[-4, 4].map((z) => P(box(0.14, 1, 0.14), 0x25282c, 0, 1.6, z))]), V, 0, 0, 0, 0, sg);
    const sm = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.4 }); for (const k of [-1, 1]) { const m = mesh(new THREE.PlaneGeometry(11.2, 2.4), sm, k * 0.22, 0, 0, 0, sg); m.rotation.y = (k * Math.PI) / 2; }
    kit.portal = { x: q.x, z: q.z };
  }

  // ---------------------------------------------------------------- lago: piers, barcos e roda de pas
  {
    const pl = [], po = [], boats = []; for (const [x, z, yaw, len] of [[612, -34, 0, 34], [610, 34, 0.1, 30], [796, -112, Math.PI, 28], [700, -300, 0.25, 26], [634, -196, 0.1, 22], [812, -640, 0, 24]]) { const c = Math.cos(yaw), s = Math.sin(yaw); for (let d = -8; d < len; d += 1.05) pl.push({ x: x + c * d, z: z + s * d, y: 0.2, yaw, sx: 0.96, sy: 0.18, sz: 4, c: hash(d, x) < 0.5 ? 0xb08a5c : 0x9c7448 }); for (let d = -6; d < len; d += 5) for (const e of [-1.8, 1.8]) po.push({ x: x + c * d - s * e, z: z + s * d + c * e, y: -5, sx: 0.4, sy: 6.6, sz: 0.4, c: WOODD }); for (const d of [8, 16, 23]) for (const e of [-3.4, 3.4]) if (hash(d * e, x) < 0.75) boats.push({ x: x + c * d - s * e, z: z + s * d + c * e, y: -1.15, yaw: yaw + (hash(d, e) - 0.5) * 0.5, c: pick([0xb8322a, 0x2f6fae, 0xe8e0cc, 0x3f7a5c, 0xe0a030], hash(d, x + e)) }); }
    for (const [x, z, a] of [[690, -60, 0.6], [742, -40, 2], [664, 60, 1.1], [760, -380, 0.4], [846, -700, 1.4], [704, 90, 2.6]]) boats.push({ x, z, y: -1.15, yaw: a, c: pick([0xb8322a, 0x2f6fae, 0xe8e0cc], hash(x, z)) });
    inst(unit, PL, pl, { cast: false, detail: 420 }); inst(unit, PL, po, { cast: false }); inst(rowboat(), V2, boats, { cast: false }); kit.boats = boats;
  }

  // ---------------------------------------------------------------- arvores e veiculos
  {
    const kinds = { carvalho: [crown(3, 17), crown(8, 16)], macieira: [crown(5, 11)], pinheiro: [crown(1, 5, true)] }, trunk = join([P(cyl(0.42, 0.75, 6.5, 7), 0x6b4a30, 0, 3.1, 0), P(cyl(0.16, 0.3, 3.4, 5), 0x6b4a30, 1.1, 5.4, 0, 0, 0, -0.8), P(cyl(0.16, 0.3, 3.4, 5), 0x6b4a30, -0.9, 5.2, 0.5, 0.4, 0, 0.8)]), LM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const leaf = tex(256, 256, (g) => { g.fillStyle = '#4c4c4c'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 1500; i++) { const v = Math.round(80 + (i / 1500) * 120 + hash(i, 4) * 55), x = hash(i, 1) * 256, y = hash(i, 2) * 256; g.fillStyle = `rgb(${v},${v},${v})`; for (const a of [0, -256]) for (const b of [0, -256]) { g.beginPath(); g.ellipse(x + a + 6, y + b + 6, 7, 3.6, hash(i, 3) * 6.3, 0, 7); g.fill(); } } });
    LM.onBeforeCompile = (sh) => { // folhas pintadas pelo eixo dominante: sem uv e sem mais triangulos
      sh.uniforms.leafMap = { value: leaf }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP; varying vec3 vLN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position; vLN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D leafMap; varying vec3 vLP; varying vec3 vLN;').replace('#include <color_fragment>', '#include <color_fragment>\nvec3 lA = abs( vLN ); vec2 lU = lA.y > max( lA.x, lA.z ) ? vLP.xz : lA.x > lA.z ? vLP.zy : vLP.xy; diffuseColor.rgb *= 0.3 + 1.35 * texture2D( leafMap, lU * 0.24 ).r;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3( 0.2, 0.22, 0.12 );'); // luz que atravessa a folha: copa contra o sol nao fica preta
    }; LM.customProgramCacheKey = () => 'faz-leaf';
    for (const [k, geos] of Object.entries(kinds)) { const items = plan.trees.filter((t) => t.kind === k); geos.forEach((g, j) => inst(g, LM, items.filter((t) => Math.floor(t.seed * 997) % geos.length === j).map((t) => ({ ...t, y: t.y - 0.3, yaw: t.seed * 6.28, sx: t.s * (0.9 + frac(t.seed * 7) * 0.25), sy: t.s * (0.9 + frac(t.seed * 13) * 0.3), sz: t.s, c: k === 'pinheiro' ? pick([0x3f6e3a, 0x4a7c40, 0x356234], t.seed) : pick([0x74a038, 0x628f34, 0x82a840, 0x548432], t.seed) })))); }
    inst(trunk, V, plan.trees.map((t) => ({ ...t, y: t.y - 0.3, yaw: t.seed * 6, s: t.s })), { detail: 420 });
    const apple = plan.trees.filter((t) => t.kind === 'macieira').flatMap((t) => Array.from({ length: 14 }, (_, k) => { const a = k * 2.4 + t.seed * 6, r = 3.6 + frac(k * 0.37) * 0.8, y = 5 + frac(k * 0.61 + t.seed) * 4; return { x: t.x + Math.cos(a) * r * t.s, z: t.z + Math.sin(a) * r * t.s, y: t.y + y * t.s, s: 0.24, c: 0xd8281c }; })); inst(new THREE.IcosahedronGeometry(1, 0), PL, apple, { cast: false, detail: 160 });
    const col = (k) => plan.cars.filter((c) => c.kind === k).map((c) => ({ ...c, c: k === 'pickup' ? pick([0xb8322a, 0x2f6fae, 0xe8e4da, 0x3f7a5c, 0xe0a030, 0x6a7078, 0x8fb8c8], c.seed) : 0xffffff })); inst(pickup(), V, col('pickup')); inst(tractor(), V, col('trator').filter((c) => c.seed < 0.5)); inst(tractor(0xb8322a), V, col('trator').filter((c) => c.seed >= 0.5)); inst(combine(), V, col('colheitadeira'));
  }

  const life = buildFazendaLife(kit);

  // ---------------------------------------------------------------- porteiras dos desvios fechados, setas e estado
  const gates = [], arrows = [];
  const gateGeo = join([...[0.5, 1, 1.5, 2].map((y) => P(box(2.5, 0.2, 0.14), 0xffffff, 0, y, 0)), P(box(2.7, 0.18, 0.18), 0xf0f0f0, 0, 1.25, 0.08, 0, 0, 0.62), P(box(0.3, 2.5, 0.3), 0xe0e0e0, 1.25, 1.2, 0)]), doorGeo = join([P(box(2.5, 3, 0.25), 0xb8322a, 0, 1.5, 0), P(box(2.5, 0.3, 0.36), WHITE, 0, 0.3, 0), P(box(2.5, 0.3, 0.36), WHITE, 0, 2.8, 0), P(box(3.4, 0.28, 0.36), WHITE, 0, 1.55, 0, 0, 0, 0.8)]);
  const placeGates = (R) => R.gates.forEach((list, i) => { const b = track.branches[i]; if (!b.door && track.branches.some((o) => o.door && o.cover === b.cover)) return; const g = new THREE.Group(); root.add(g); const items = list.map((c, k) => { const n = list[k + 1] || list[k - 1]; return n ? { x: c.x, z: c.z, y: b.deck ? Math.max(c.y ?? -99, gy(c.x, c.z)) : gy(c.x, c.z), yaw: Math.atan2(n.z - c.z, n.x - c.x), c: b.door ? 0xffffff : WHITE } : null; }).filter(Boolean); inst(b.door ? doorGeo : gateGeo, V, items, { to: g }); gates.push({ b, g, items }); });
  const arrow = (x, y, z, dx, dz, s, b) => { const m = routeArrow(x, y, z, dx, dz, s); m.userData.noBatch = true; root.add(m); arrows.push({ m, b }); };
  for (const b of def.blocks) if (['herd', 'combine'].includes(b.kind)) { const l = Math.hypot(...b.dir), fx = b.dir[0] / l, fz = b.dir[1] / l, sg = b.arrow === 'R' ? 1 : -1, dx = -fz * sg, dz = fx * sg, x = b.at[0] - fx * 9 + dx * 5, z = b.at[1] - fz * 9 + dz * 5; arrow(x, gy(x, z) + 7.6, z, dx, dz, 0.8); }
  for (const b of track.branches) if (b.route) { const q = track.branchPoint(b, Math.min(0.5, 26 / b.len), {}), p = track.pointAt(b.sFrom + 34), e = Math.sign((q.x - p.x) * p.nx + (q.z - p.z) * p.nz) || 1; arrow(q.x - p.nx * e * 3, track.elevAt(b.sFrom) + 7, q.z - p.nz * e * 3, p.nx * e * 0.8 + p.tx * 0.6, p.nz * e * 0.8 + p.tz * 0.6, 0.85, b); }

  let key = '', smashed = null;
  const api = {
    kit, broke: life.broke,
    /** `R` = sim/routes.js (na TV, o da partida; no celular, a copia): mostra o que existe agora. */
    sync(R) {
      if (!gates.length) placeGates(R);
      const k = R.d.map(Number).join('') + [...R.doors].map(([n]) => n + R.doorOpen(n)).join() + [...R.broken].map((b) => b.name); if (k === key) return; key = k;
      for (const x of gates) if (smashed && R.broken.has(x.b) && !smashed.has(x.b)) for (const o of x.items) life.broke.push({ x: o.x, z: o.z, y: o.y, kind: 'wood', dx: Math.sin(o.yaw), dz: -Math.cos(o.yaw), speed: 30 }); // cerca branca do desvio: as tabuas voam
      smashed = new Set(R.broken);
      for (const x of gates) x.g.visible = !track.branches.some((b) => (b === x.b || b.cover === x.b.cover) && R.open(b));
      for (const a of arrows) if (a.b) a.m.visible = R.isRoute(a.b);
      life.sync?.(R);
    },
    update(t, cars) {
      for (const [m, v] of spin) m.rotation.z = -t * v;
      kit.lake.userData.uTime.value = t;
      kit.fall.map.offset.y = (t * 0.9) % 1;
      for (const { m } of arrows) pulseArrow(m, t);
      life.update(t, cars);
    },
  };
  api.sync(new Routes(track));
  return api;
}

/** Painel de 8 u da ponte de treliça: banzos, montantes e diagonais dos dois lados, pilar ate o fundo. */
export function trussPanel(p, q, y, hw, bed, add) {
  const yaw = -Math.atan2(q.tz, q.tx), put = add || ((sx, sy, sz, a, h, b, c, rz = 0) => p.push(P(box(sx, sy, sz), c, a, h, b, 0, 0, rz).rotateY(yaw).translate(q.x, y, q.z)));
  for (const e of [-hw, hw]) {
    put(8.1, 0.7, 0.6, 4, 7.6, e, WOOD); put(8.1, 0.7, 0.6, 4, 0.2, e, WOOD); put(0.6, 7.4, 0.6, 0, 3.9, e, 0xa87a4c);
    put(10.4, 0.45, 0.4, 4, 3.9, e + 0.1, 0x8a6240, 0.74); put(10.4, 0.45, 0.4, 4, 3.9, e - 0.1, 0x8a6240, -0.74); put(8.1, 0.3, 0.3, 4, 1.5, e * 0.97, 0xb08a5c);
  }
  put(0.6, 0.7, hw * 2, 0, -0.9, 0, WOODD); if (!add) for (const e of [-hw * 0.8, hw * 0.8]) p.push(P(box(1, y - bed + 1, 1), WOODD, 0, (bed - y) / 2 - 0.4, e).rotateY(yaw).translate(q.x, y, q.z));
}
