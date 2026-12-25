// Rio de Janeiro: cidade, praia, Arcos, morro, laje do baile, mata, mirante e baía. A planta (o que é sólido) vem de
// sim/cityBlocks.js; aqui só o desenho. Janelas e ondas do calçadão são textura; o que se repete é instanciado por setor.
import * as THREE from 'three';
import { arrowSpot, pulseArrow, routeArrow } from './arrows.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '/sim/rng.js';
import { cityBlocks } from '/sim/cityBlocks.js';
import { bigSites } from '/sim/bigactions.js';
import { buildSites } from '/sim/traps.js';
import { colored } from './colored.js';
import { tileInstances, farShape, FAR } from './tiles.js';
import { cristoGeometry } from './cristo.js';
import { FX } from './fx.js';
import { buildRioLife } from './riolife.js';
import { buildRioStreets } from './rioStreets.js';

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
let lite = 0;
/** O mesmo modelo para longe (nivel 1) ou muito longe (2): as mesmas pecas, com menos lados e sem as tampas dos cilindros compridos. */
export const farOf = (make, level) => { lite = level; try { return make(); } finally { lite = 0; } };
export const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, lite ? Math.min(n, lite > 1 ? 4 : 5) : n, 1, lite > 0 && h > 3 * Math.max(a, b)); // o Three so fecha as tampas com `false` exato (0 deixava aberto)
/** Tufo, flor, fruta: 20 faces de perto; de longe, 8 faces com o mesmo volume. */
export const blob = (r) => (lite > 1 || (lite && r < 0.5) ? new THREE.OctahedronGeometry(r * 1.18, 0) : new THREE.IcosahedronGeometry(r, 0));
export const P = (g, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const c = colored(g, hex);
  if (rz) c.rotateZ(rz); if (rx) c.rotateX(rx); if (ry) c.rotateY(ry);
  return c.translate(x, y, z);
};
export const join = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
export const pick = (list, k) => list[Math.floor(k * 997) % list.length];
export const frac = (v) => v - Math.floor(v);

export function tex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/**
 * Fachada para caixas instanciadas: a textura tem 4 x 4 vãos e se repete pelo tamanho da instância (bay x floor em metros),
 * sempre em número inteiro de janelas. `draw(g, x, y, s, r, e)` pinta um vão; `e` é a luz acesa por trás do vidro.
 */
export function facadeMat(bay, floor, draw, seed, glow = 0.55) {
  const rng = makeRng(seed), S = 128, em = document.createElement('canvas');
  em.width = em.height = 512;
  const e = em.getContext('2d'); e.fillStyle = '#000'; e.fillRect(0, 0, 512, 512);
  const map = tex(512, 512, (g) => { for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) draw(g, a * S, b * S, S, rng, e); });
  const emissiveMap = new THREE.CanvasTexture(em); emissiveMap.colorSpace = THREE.SRGBColorSpace; emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshLambertMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: glow });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRoof;').replace('#include <uv_vertex>', `#include <uv_vertex>
      vRoof = step(0.5, abs(normal.y));
      #ifdef USE_INSTANCING
        vec3 iS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec2 dim = abs(normal.x) > 0.5 ? iS.zy : iS.xy;
        vec2 rep = max(vec2(1.0), floor(dim / vec2(${bay.toFixed(2)}, ${floor.toFixed(2)}) + 0.5)) / 4.0;
        vec2 fuv = uv * rep + floor(fract(instanceMatrix[3].xz * 0.137) * 4.0) / 4.0;
        vMapUv = fuv; vEmissiveMapUv = fuv;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRoof;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (vRoof > 0.5) diffuseColor.rgb = diffuse * vec3(0.55, 0.53, 0.5);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - vRoof;');
  };
  mat.customProgramCacheKey = () => `rio-facade-${bay}-${floor}`;
  return mat;
}
/** Vidro: escuro com reflexo do céu ou aceso. */
export function pane(g, e, x, y, w, h, r, lit) {
  const on = r() < lit, gr = g.createLinearGradient(x, y, x + w, y + h);
  if (on) { gr.addColorStop(0, '#ffd98a'); gr.addColorStop(1, '#c98a3a'); e.fillStyle = '#ffae4a'; e.fillRect(x, y, w, h); } else { gr.addColorStop(0, '#7f9db4'); gr.addColorStop(0.5, '#26394a'); gr.addColorStop(1, '#40586c'); }
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}
const FACADES = {
  hotel: () => facadeMat(4.2, 3.4, (g, x, y, s, r, e) => { // art déco: varanda corrida, guarda-corpo e porta de vidro
    g.fillStyle = '#f4efe6'; g.fillRect(x, y, s, s);
    g.fillStyle = 'rgba(70,55,45,.32)'; g.fillRect(x, y + 12, s, 78);
    pane(g, e, x + 14, y + 22, s - 28, 68, r, 0.3);
    g.fillStyle = '#ece5d8'; g.fillRect(x + s / 2 - 3, y + 20, 6, 70);
    if (r() < 0.45) { g.fillStyle = 'rgba(255,248,232,.75)'; g.fillRect(x + 14, y + 22, 20 + r() * 30, 68); } // cortina
    g.fillStyle = '#fffaf0'; g.fillRect(x, y + 84, s, 36); g.fillStyle = 'rgba(90,70,60,.3)'; g.fillRect(x, y + 118, s, 10);
  }, 3),
  predio: () => facadeMat(3.6, 3.3, (g, x, y, s, r, e) => {
    g.fillStyle = '#ece6da'; g.fillRect(x, y, s, s);
    g.fillStyle = 'rgba(80,70,60,.22)'; g.fillRect(x, y + s - 6, s, 6);
    pane(g, e, x + 24, y + 28, s - 48, 62, r, 0.22);
    g.strokeStyle = '#faf6ee'; g.lineWidth = 5; g.strokeRect(x + 24, y + 28, s - 48, 62);
    g.fillStyle = '#faf6ee'; g.fillRect(x + s / 2 - 2, y + 28, 4, 62);
    if (r() < 0.35) { g.fillStyle = '#c4c4bf'; g.fillRect(x + 78, y + 92, 34, 22); g.fillStyle = '#8b8d8c'; g.fillRect(x + 82, y + 96, 26, 14); } // ar-condicionado
    g.fillStyle = 'rgba(90,70,50,.10)'; g.fillRect(x + 20 + r() * 60, y + 90, 10, 38);
  }, 5),
  vidro: () => facadeMat(3, 3.6, (g, x, y, s, r, e) => { // torre de escritórios: pele de vidro com montantes finos
    const q = g.createLinearGradient(x, y, x + s, y + s), k = r(); q.addColorStop(0, k < 0.5 ? '#a9c8d8' : '#8fb4c8'); q.addColorStop(0.55, '#4d7389'); q.addColorStop(1, '#6d95aa'); g.fillStyle = q; g.fillRect(x, y, s, s);
    if (r() < 0.16) { g.fillStyle = '#ffe2a4'; g.fillRect(x + 8, y + 26, s - 12, 74); e.fillStyle = '#b07a30'; e.fillRect(x + 8, y + 26, s - 12, 74); }
    if (r() < 0.3) { g.fillStyle = 'rgba(240,244,240,.35)'; g.fillRect(x + 8, y + 26, s - 12, 20 + r() * 40); }
    g.fillStyle = '#35505f'; g.fillRect(x, y + 106, s, 22); g.fillStyle = '#dfe6e8'; g.fillRect(x, y, 5, s); g.fillRect(x, y + 104, s, 3);
  }, 21, 0.4),
  azulejo: () => facadeMat(3.8, 3.2, (g, x, y, s, r, e) => { // anos 60: faixa de pastilha colorida e janela corrida
    g.fillStyle = '#f7f3ea'; g.fillRect(x, y, s, s);
    for (let j = 0; j < 5; j++) for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(${40 + r() * 30},${90 + r() * 50},${120 + r() * 50},${0.5 + r() * 0.35})`; g.fillRect(x + i * 8, y + 88 + j * 8, 7, 7); }
    pane(g, e, x, y + 22, s, 62, r, 0.24); g.fillStyle = '#f7f3ea'; for (const k of [0, 42, 84]) g.fillRect(x + k, y + 22, 4, 62);
    if (r() < 0.4) { g.fillStyle = pick(['#d9b48a', '#c8d4cf', '#e9d9b8'], r()); g.fillRect(x + 46, y + 22, 36, 62); }
  }, 22),
  tijolo: () => facadeMat(3.7, 3.2, (g, x, y, s, r, e) => { // conjunto de tijolinho com moldura branca
    g.fillStyle = '#b4694a'; g.fillRect(x, y, s, s);
    for (let j = 0; j < 16; j++) for (let i = -1; i < 9; i++) { g.fillStyle = `rgba(${90 + r() * 90},${40 + r() * 40},${20 + r() * 30},.28)`; g.fillRect(x + Math.max(0, i * 16 + (j % 2) * 8), y + j * 8, 14, 6.5); }
    g.fillStyle = '#efe6d8'; g.fillRect(x + 24, y + 24, 80, 72); g.fillRect(x, y + s - 7, s, 7); pane(g, e, x + 31, y + 30, 66, 60, r, 0.26); g.fillStyle = '#efe6d8'; g.fillRect(x + 62, y + 30, 4, 60);
    if (r() < 0.3) { g.fillStyle = '#4a7a3a'; g.fillRect(x + 28, y + 88, 72, 9); g.fillStyle = '#d84a5a'; for (let k = 0; k < 5; k++) g.fillRect(x + 32 + r() * 60, y + 86, 5, 5); }
  }, 23),
  galpao: () => facadeMat(6, 7, (g, x, y, s, r) => { // galpão e oficina: chapa ondulada, porta de enrolar
    g.fillStyle = '#e6e2d8'; g.fillRect(x, y, s, s); g.fillStyle = 'rgba(60,60,60,.14)'; for (let k = 0; k < s; k += 8) g.fillRect(x + k, y, 3, s);
    const c = pick(['#3f6f8f', '#8f3f30', '#6f7678', '#3f7a52'], r()); g.fillStyle = c; g.fillRect(x + 20, y + 34, 88, 94); g.fillStyle = 'rgba(0,0,0,.22)'; for (let k = 34; k < 128; k += 8) g.fillRect(x + 20, y + k, 88, 2.5);
    g.fillStyle = c; g.fillRect(x + 8, y + 10, 112, 15); g.fillStyle = 'rgba(80,50,20,.18)'; for (let k = 0; k < 6; k++) g.fillRect(x + r() * s, y + 60 + r() * 30, 3, 40);
  }, 24, 0),
  sobrado: () => facadeMat(3.4, 4.2, (g, x, y, s, r, e) => { // colonial: janela alta em arco, veneziana e sacada de ferro
    g.fillStyle = '#f1e9da'; g.fillRect(x, y, s, s);
    g.fillStyle = '#fffaf0'; g.fillRect(x + 26, y + 20, 76, 92); g.beginPath(); g.arc(x + 64, y + 26, 38, Math.PI, 0); g.fill();
    pane(g, e, x + 40, y + 24, 48, 78, r, 0.35);
    g.fillStyle = pick(['#2f6b57', '#2f5b86', '#7a3a2a', '#446a3a'], r()); g.fillRect(x + 30, y + 24, 14, 78); g.fillRect(x + 84, y + 24, 14, 78);
    g.strokeStyle = '#2b2624'; g.lineWidth = 2; for (let k = 24; k <= 104; k += 8) { g.beginPath(); g.moveTo(x + k, y + 82); g.lineTo(x + k, y + 108); g.stroke(); }
    g.fillStyle = '#2b2624'; g.fillRect(x + 20, y + 80, 88, 4); g.fillStyle = '#fffaf0'; g.fillRect(x, y + 118, s, 10);
  }, 7, 0.65),
  casa: () => facadeMat(3.6, 2.9, (g, x, y, s, r, e) => { // autoconstrução: tijolo aparente, viga de concreto e janela torta
    g.fillStyle = '#f0e6dc'; g.fillRect(x, y, s, s);
    for (let j = 0; j < 11; j++) for (let i = -1; i < 6; i++) { g.fillStyle = `rgba(${100 + r() * 60},${60 + r() * 30},${40 + r() * 20},${0.12 + r() * 0.2})`; g.fillRect(x + Math.max(0, i * 24 + (j % 2) * 12), y + j * 11 + 1, 22, 9); }
    g.fillStyle = '#b8afa4'; g.fillRect(x, y + s - 10, s, 10); g.fillRect(x, y, 7, s);
    if (r() < 0.75) { const w = 34 + r() * 26, x0 = x + 24 + r() * 26; g.fillStyle = '#f7f2e8'; g.fillRect(x0 - 5, y + 32, w + 10, 54); pane(g, e, x0, y + 37, w, 44, r, 0.42); g.fillStyle = '#e8e2d6'; g.fillRect(x0 + w / 2 - 2, y + 37, 4, 44); }
    else { g.fillStyle = pick(['#3f7fb0', '#8a5a34', '#4a8a5a', '#c9c3b8'], r()); g.fillRect(x + 44, y + 34, 38, 84); }
  }, 11, 0.7),
  barraco: () => facadeMat(3.4, 2.8, (g, x, y, s, r, e) => { // barraco: tábuas desencontradas, remendo de zinco, janela de folha
    g.fillStyle = '#3a2a1e'; g.fillRect(x, y, s, s);
    for (let i = 0, w; i < s; i += w) { w = Math.min(s - i, 11 + r() * 9); const l = 48 + r() * 34; g.fillStyle = `hsl(${22 + r() * 14},${18 + r() * 24}%,${l}%)`; const top = r() < 0.2 ? r() * 10 : 0; g.fillRect(x + i, y + top, w - 1.6, s - top); g.fillStyle = 'rgba(40,24,12,.28)'; for (let k = 0; k < 5; k++) g.fillRect(x + i + r() * w * 0.8, y + r() * s, 1.2, 10 + r() * 30); g.fillStyle = '#4a4038'; g.fillRect(x + i + w / 2 - 1, y + 14, 2, 2); g.fillRect(x + i + w / 2 - 1, y + 112, 2, 2); }
    g.fillStyle = 'rgba(35,22,12,.35)'; g.fillRect(x, y + s - 14, s, 14); // lama no pé
    const q = r();
    if (q < 0.45) { const x0 = x + 34 + r() * 20; g.fillStyle = '#5a3c24'; g.fillRect(x0 - 5, y + 34, 50, 44); pane(g, e, x0, y + 39, 40, 34, r, 0.4); g.fillStyle = pick(['#2f7fa0', '#8a5a34', '#4a8a5a', '#b04a34'], r()); g.fillRect(x0 - 22, y + 36, 18, 42); }
    else if (q < 0.7) { g.fillStyle = pick(['#3f7f9a', '#7a5230', '#58804a', '#a8553a'], r()); g.fillRect(x + 42, y + 30, 42, 98); g.fillStyle = 'rgba(0,0,0,.3)'; for (let k = 0; k < 4; k++) g.fillRect(x + 42 + k * 11, y + 30, 1.5, 98); g.fillStyle = '#d8c8a0'; g.fillRect(x + 76, y + 78, 4, 4); }
    else if (q < 0.85) { g.fillStyle = pick(['#9aa0a2', '#a8673e', '#7f8f98'], r()); g.fillRect(x + 20, y + 40, 74, 58); g.fillStyle = 'rgba(0,0,0,.22)'; for (let k = 0; k < 74; k += 7) g.fillRect(x + 20 + k, y + 40, 3, 58); }
  }, 17, 0.7),
  palace: () => facadeMat(4.6, 4.6, (g, x, y, s, r, e) => {
    g.fillStyle = '#ffffff'; g.fillRect(x, y, s, s);
    g.fillStyle = '#e4ddd0'; g.fillRect(x + 30, y + 16, 68, 98); g.fillStyle = '#ffffff'; g.fillRect(x + 35, y + 20, 58, 92);
    pane(g, e, x + 42, y + 30, 44, 78, r, 0.6);
    g.fillStyle = '#fffdf6'; g.fillRect(x + 62, y + 30, 4, 78); g.fillRect(x + 42, y + 54, 44, 4);
    g.beginPath(); g.moveTo(x + 26, y + 20); g.lineTo(x + 64, y + 4); g.lineTo(x + 102, y + 20); g.fill();
    g.fillStyle = 'rgba(120,100,80,.35)'; g.fillRect(x, y + s - 7, s, 4); g.fillRect(x + 26, y + 20, 76, 3);
  }, 13, 0.75),
};

const SHOPS = [['PADARIA', '#f4e2bd', '#9c2f1c'], ['BOTEQUIM', '#1f6b45', '#ffe9b0'], ['FARMÁCIA', '#ffffff', '#1c8a4c'], ['SUCOS', '#ff8a1e', '#ffffff'], ['LANCHES', '#ffd02e', '#b8231c'], ['LIVRARIA', '#27496d', '#ffe9b0'], ['CHAVEIRO', '#c9362a', '#ffffff'], ['CAFÉ', '#5a3420', '#ffe3b0']];
export function shopMat(SHOP = SHOPS, key = 'rio-shop', wall = '#d8cdbb') {
  const t = tex(1024, 512, (g) => SHOP.forEach(([name, bg, fg], k) => {
    const x = (k % 4) * 256, y = (k >> 2) * 256;
    g.fillStyle = wall; g.fillRect(x, y, 256, 256);
    g.fillStyle = bg; g.fillRect(x + 6, y + 14, 244, 62); g.fillStyle = fg; g.textAlign = 'center'; g.font = 'bold 44px sans-serif'; g.fillText(name, x + 128, y + 61, 230);
    const gr = g.createLinearGradient(0, y + 90, 0, y + 250); gr.addColorStop(0, '#ffe0a0'); gr.addColorStop(1, '#8a5a34');
    g.fillStyle = gr; g.fillRect(x + 12, y + 90, 150, 160); g.fillStyle = '#3a2a22'; g.fillRect(x + 172, y + 90, 70, 166);
    for (let i = 0; i < 14; i++) { g.fillStyle = `hsl(${(i * 67 + k * 40) % 360},55%,50%)`; g.fillRect(x + 18 + (i % 7) * 20, y + 150 + Math.floor(i / 7) * 46, 15, 34); }
    g.fillStyle = '#f7f2e6'; for (const q of [12, 86, 160]) g.fillRect(x + q, y + 88, 4, 164);
  }));
  const m = new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.28 });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    #ifdef USE_INSTANCING
      float shopK = floor(fract(instanceMatrix[3].x * 0.371 + instanceMatrix[3].z * 0.173) * 8.0);
      vMapUv = (uv + vec2(mod(shopK, 4.0), floor(shopK / 4.0))) / vec2(4.0, 2.0); vEmissiveMapUv = vMapUv;
    #endif`); };
  m.customProgramCacheKey = () => key;
  return m;
}

// ------------------------------------------------------------------ modelos (cor por vértice; branco = recebe a cor da instância)
const wheels = (xs, z, r = 0.38) => xs.flatMap((x) => [-z, z].map((q) => P(lite ? box(r * 1.8, 0.3, r * 1.8) : cyl(r, r, 0.3, 10), 0x17171a, x, r, q, Math.PI / 2)));
const carFar = () => join([P(box(4.3, 0.9, 1.85), 0xffffff, 0, 0.67, 0), P(box(2.3, 0.62, 1.62), 0xffffff, -0.2, 1.42, 0), P(box(2.36, 0.44, 1.66), 0x2c4152, -0.2, 1.4, 0)]);
export const carModel = () => (lite ? carFar() : join([P(box(4.3, 0.72, 1.85), 0xffffff, 0, 0.76, 0), P(box(2.3, 0.62, 1.62), 0xffffff, -0.2, 1.42, 0), P(box(2.36, 0.46, 1.5), 0x2c4152, -0.2, 1.4, 0), P(box(1.9, 0.44, 1.66), 0x2c4152, -0.2, 1.4, 0),
  ...wheels([-1.35, 1.35], 0.86), P(box(0.05, 0.2, 1.5), 0xfff2c8, 2.16, 0.82, 0), P(box(0.05, 0.18, 1.5), 0xb3231a, -2.16, 0.82, 0)]));
export const taxiModel = () => join([carModel(), P(box(4.32, 0.18, 1.88), 0x24509c, 0, 0.82, 0), P(box(0.5, 0.22, 0.9), 0xfff4d0, -0.2, 1.84, 0)]);
export const busModel = () => join([P(box(11.5, 2.5, 2.6), 0x2a69b8, 0, 1.9, 0), P(box(11.52, 0.4, 2.62), 0xf2f2ee, 0, 1.15, 0), P(box(11.2, 0.95, 2.64), 0x21323f, 0, 2.35, 0), P(box(0.05, 1.2, 2.3), 0x21323f, 5.77, 2.2, 0), P(box(0.06, 0.32, 1.7), 0xffb02e, 5.78, 2.98, 0), P(box(10, 0.15, 2.2), 0xe8e8e2, 0, 3.2, 0), ...wheels([-3.7, 3.7], 1.15, 0.55)]);
function palmModel() {
  const parts = [];
  for (let k = 0; k < 6; k++) parts.push(P(cyl(0.24 - k * 0.015, 0.29 - k * 0.015, 1.85, 7), k % 2 ? 0x9a7a55 : 0x86684a, 0.05 * k * k, 0.9 + k * 1.75, 0, 0, 0, -0.03 * k));
  for (let k = 0; k < 17; k++) { // folha arqueada em dois lances, com quilha
    const a = k * 2.399, up = 0.75 - (k / 17) * 0.95, col = [0x4a8f36, 0x5f9f3e, 0x37782f][k % 3];
    for (const [r0, y0, tilt, len, w] of [[1.1 * Math.cos(up), 0.3 + 1.15 * Math.sin(up), up, 2.4, 0.62], [2.3 * Math.cos(up) + 1.15, 0.3 + 2.3 * Math.sin(up) - 0.62, up - 0.95, 2.6, 0.4]]) for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(len, w).rotateX(-Math.PI / 2 + s * 0.45).translate(0, 0, s * w * 0.42).rotateZ(tilt).translate(r0, y0, 0).rotateY(a);
      parts.push(P(g, col, 1.25, 11, 0));
    }
  }
  for (let k = 0; k < 4; k++) parts.push(P(blob(0.28), 0x6b4a24, 1.25 + Math.cos(k * 1.6) * 0.35, 10.7, Math.sin(k * 1.6) * 0.35));
  return join(parts);
}
const gores = (odd) => [0, 2, 4, 6].map((k) => P(new THREE.ConeGeometry(1.9, 0.8, 2, 1, true, ((k + odd) / 8) * Math.PI * 2, Math.PI / 4), 0xffffff, 0, 2.7, 0));
const umbrellaColor = () => join([...gores(0), ...[-1, 1].map((s) => P(box(0.78, 0.09, 1.0), 0xffffff, s * 1.15, 0.45, -0.6))]);
function umbrellaModel() { // gomos brancos (os coloridos vêm de umbrellaColor), haste e duas cadeiras
  const parts = [P(cyl(0.05, 0.05, 2.7, 5), 0xe8e0d0, 0, 1.35, 0), ...gores(1)];
  for (const s of [-1, 1]) parts.push(P(box(0.75, 0.08, 1.5), 0xf3ead6, s * 1.15, 0.42, -0.7), P(box(0.75, 0.9, 0.08), 0xf3ead6, s * 1.15, 0.75, 0.15, 0.4)  );
  return join(parts);
}
const tentModel = () => join([...[[-2.2, -1.8], [2.2, -1.8], [-2.2, 1.8], [2.2, 1.8]].map(([x, z]) => P(cyl(0.07, 0.07, 2.6, 5), 0xd8d2c4, x, 1.3, z)), P(new THREE.ConeGeometry(3.6, 1.5, 4).rotateY(Math.PI / 4), 0xfdf8ec, 0, 3.3, 0), P(box(5, 0.35, 4.2), 0xfdf8ec, 0, 2.55, 0),
  P(box(4, 1, 0.7), 0xa87444, 0, 0.5, -1.3), P(box(3.8, 0.5, 0.5), 0xd8452e, 0, 1.2, -1.3), P(box(1, 0.8, 0.8), 0x2d6fb8, 1.4, 0.4, 0.8)]);
const kioskModel = () => join([P(box(5, 0.25, 4), 0xb8a78c, 0, 0.12, 0), P(box(3.4, 2.5, 2.4), 0xffffff, 0, 1.45, 0), P(box(3.42, 0.9, 1.8), 0x3a2a22, 0, 1.75, 0), P(box(5.4, 0.22, 4.4), 0xf6efe0, 0, 2.95, 0), P(box(4.2, 0.5, 0.2), 0xffffff, 0, 3.3, -1.6),
  ...[-2, 2].flatMap((x) => [P(cyl(0.5, 0.5, 0.08, 10), 0xf0e8d8, x * 1.7, 0.85, -1), P(cyl(0.06, 0.06, 0.8, 5), 0x777777, x * 1.7, 0.42, -1)])]);
const lampModel = () => join([P(cyl(0.12, 0.2, 7.6, 7), 0x4a4640, 0, 3.8, 0), P(cyl(0.34, 0.42, 0.7, 8), 0x4a4640, 0, 0.35, 0), P(box(1.9, 0.12, 0.12), 0x4a4640, 0, 7.4, 0)]);
const lampGlow = () => join([-0.9, 0.9].map((x) => P(lite ? new THREE.OctahedronGeometry(0.5, 0) : new THREE.SphereGeometry(0.42, 8, 6), 0xffd58a, x, 7.05, 0)));
const tankModel = () => join([P(cyl(0.85, 0.7, 1.35, 12), 0x2f74c4, 0, 0.95, 0), P(cyl(0.9, 0.9, 0.16, 12), 0x3f86d8, 0, 1.68, 0), P(box(1.7, 0.28, 1.7), 0x9b9287, 0, 0.14, 0)]);
const dishModel = () => join([P(cyl(0.04, 0.04, 1.2, 4), 0x9a9a9a, 0, 0.6, 0), P(new THREE.ConeGeometry(0.62, 0.3, 10, 1, true), 0xd8d8d4, 0.1, 1.3, 0, 0, 0, 2.2)]);
export const hipRoof = () => { // telhado de quatro águas, 1 x 1 x 1
  const p = [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], [-0.22, 1, 0], [0.22, 1, 0]], f = [[0, 4, 5], [0, 5, 1], [2, 5, 4], [2, 4, 3], [1, 5, 2], [3, 4, 0]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap((i) => p[i]), 3)); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(f.flat().flatMap((i) => [p[i][0] * 4, p[i][1] * 2 + p[i][2] * 2]), 2));
  return g;
};
export function crownModel(seed, tufts = 10) { // copa tropical: tufos com a base escura e o topo claro
  const rng = makeRng(seed), parts = [P(new THREE.CylinderGeometry(0.3, 0.5, 5, 5, 1, true), 0x5c412c, 0, 2.5, 0)]; // sem tampas: ficam no chão e dentro da copa
  for (let q = 0; q < tufts; q++) {
    const a = q * 2.399, e = q / (tufts - 1), rad = 3.1 * Math.sqrt(1 - (e * 0.95) ** 2) * (q ? 1 : 0), x = Math.cos(a) * rad, z = Math.sin(a) * rad, y = 5.1 + e * 4.4 + rng() * 0.5, r = (1.8 + rng() * 0.85) * (tufts < 10 ? 1.45 : 1);
    const g = blob(r).rotateY(rng() * 6).rotateX(rng() * 6).scale(1.15, 0.8, 1.15).translate(x, y, z), pos = g.getAttribute('position'), n = pos.count, c = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i), l = Math.hypot(px, py - 5, pz) || 1, k = Math.min(1, Math.max(0, (py - 3.5) / 7)) * 0.85 + 0.22 + rng() * 0.22;
      c.set([k * 0.92, k, k * 0.72], i * 3); nor.set([px / l, (py - 5) / l, pz / l], i * 3); // normais para fora: copa macia
    }
    for (let i = n; i < 60; i++) rng(); // a versao de longe tem menos cantos: o sorteio dos proximos tufos nao pode mudar
    g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    parts.push(g);
  }
  return join(parts);
}
const boatModel = () => join([P(box(6, 0.8, 1.9), 0xfaf6ec, 0, 0.3, 0), P(new THREE.ConeGeometry(0.95, 2.2, 4).rotateZ(-Math.PI / 2), 0xfaf6ec, 4, 0.35, 0), P(cyl(0.07, 0.09, 9, 5), 0xd8cdb8, 0.4, 5, 0), ...[1, -1].map((s) => P(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0.2, 0), new THREE.Vector2(-3.2, 0.2), new THREE.Vector2(0.2, 8)])), 0xffffff, 0.1, 1.1, s * 0.04)), P(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(2.8, 0), new THREE.Vector2(0, 6.4)])), 0xffe9c8, 0.6, 1.1, 0)]);
/** Caminhonete do DJ: caçamba com paredão de caixas de som, mesa e o DJ. Frente em +x. */
function djTruck() {
  const red = 0xa8281e, parts = [P(box(7.4, 0.5, 2.7), 0x1c1c20, 0, 0.85, 0), P(box(2, 0.95, 2.6), red, 2.9, 1.5, 0), P(box(1.7, 1.3, 2.4), red, 1.3, 2.35, 0), P(box(1.74, 0.75, 2.1), 0x26343f, 1.32, 2.5, 0), P(box(1.4, 0.75, 2.44), 0x26343f, 1.3, 2.5, 0), P(box(1.7, 1, 2.6), red, 1.3, 1.5, 0), P(box(0.1, 0.4, 1.9), 0xc9ccd0, 3.92, 1.45, 0), P(box(0.12, 0.3, 0.4), 0xfff2c8, 3.92, 1.5, 1), P(box(0.12, 0.3, 0.4), 0xfff2c8, 3.92, 1.5, -1), P(box(4.1, 0.16, 2.6), 0x4a3a2c, -1.7, 1.2, 0), ...[-1.25, 1.25].map((z) => P(box(4.1, 0.7, 0.12), red, -1.7, 1.5, z)), ...wheels([-2.3, 2.6], 1.25, 0.62)];
  for (const z of [-0.78, 0.78]) for (let k = 0; k < 3; k++) { // paredão virado para trás e para os lados
    const y = 2 + k * 1.42; parts.push(P(box(1.5, 1.38, 1.5), 0x17171b, -2.9, y, z));
    for (const [r, h, c] of [[0.56, 0.06, 0x3a3a42], [0.42, 0.1, 0x0c0c0e], [0.16, 0.16, 0x9a9aa2]]) parts.push(P(cyl(r, r, h, 16).rotateZ(Math.PI / 2), c, -3.68, y, z), P(cyl(r, r, h, 16).rotateX(Math.PI / 2), c, -2.9, y, z + Math.sign(z) * 0.78));
  }
  parts.push(P(box(0.9, 1, 2), 0x2a2a30, -0.35, 1.8, 0), ...[-0.5, 0.5].flatMap((z) => [P(cyl(0.36, 0.36, 0.08, 16), 0x111114, -0.35, 2.36, z), P(cyl(0.1, 0.1, 0.1, 8), 0xd8402c, -0.35, 2.4, z)]));
  parts.push(P(box(0.45, 0.95, 0.75), 0x1f6fb8, -1.35, 2.75, 0), P(box(0.42, 1, 0.6), 0x2a2f3a, -1.35, 1.8, 0), P(new THREE.SphereGeometry(0.33, 10, 8), 0x7a4a30, -1.35, 3.55, 0), P(cyl(0.35, 0.35, 0.2, 10), 0xf2f2ee, -1.35, 3.75, 0), P(new THREE.TorusGeometry(0.36, 0.06, 6, 12, Math.PI).rotateY(Math.PI / 2), 0x111111, -1.35, 3.6, 0), ...[-1, 1].flatMap((q) => [P(box(0.8, 0.17, 0.17), 0x7a4a30, -0.9, 2.7, q * 0.42, 0, 0, -0.35), P(cyl(0.12, 0.12, 0.12, 8).rotateX(Math.PI / 2), 0xd8402c, -1.35, 3.55, q * 0.37)]));
  return join(parts);
}
export const submarineModel = () => join([P(new THREE.CapsuleGeometry(2.7, 30, 6, 14).rotateZ(Math.PI / 2), 0x20252b, 0, 0, 0), P(box(26, 0.5, 2.4), 0x2b3138, 0, 2.5, 0), P(box(6.4, 4.6, 1.9), 0x20252b, 2, 4.6, 0), P(cyl(0.95, 0.95, 6.4, 10).rotateZ(Math.PI / 2), 0x20252b, 2, 6.9, 0), P(cyl(0.12, 0.12, 4.5, 5), 0x50585f, 3, 9, 0), P(cyl(0.09, 0.09, 3.2, 5), 0x50585f, 1.4, 8.4, 0), P(box(3, 0.25, 7), 0x20252b, 3.4, 5.2, 0), P(box(3, 5, 0.3), 0x20252b, -16.5, 1.5, 0), P(box(3, 0.3, 8), 0x20252b, -16, 0, 0), ...[-7, -4.4, -1.8].map((x) => P(cyl(0.9, 0.9, 0.15, 12), 0x3a424a, x, 2.8, 0))]);

function waves() {
  return tex(256, 256, (g) => {
    g.fillStyle = '#efe9dc'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#26262a';
    for (let y = -64; y < 320; y += 64) { // faixas onduladas pretas e brancas do calçadão de Copacabana
      g.beginPath(); for (let x = 0; x <= 256; x += 4) g.lineTo(x, y + 26 * Math.sin((x / 128) * Math.PI));
      for (let x = 256; x >= 0; x -= 4) g.lineTo(x, y + 30 + 26 * Math.sin((x / 128) * Math.PI + 0.5)); g.fill();
    }
    const r = makeRng(8); for (let k = 0; k < 2600; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},.07)`; g.fillRect(r() * 256, r() * 256, 3, 3); } // pedrinhas
  });
}

/** Beco do morro: barro batido, restos de cimento, buracos com poça e remendos. Sem linhas. */
export function alleyTexture() {
  return tex(1024, 1024, (g) => {
    const r = makeRng(77), W = 1024; g.fillStyle = '#8a6a4c'; g.fillRect(0, 0, W, W);
    const blob = (x, y, rad, fill, wob = 0.3) => { const pts = [], n = 14; for (let k = 0; k < n; k++) pts.push(rad * (1 - wob + r() * wob * 2)); for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) { if (x + ox < -rad * 2 || x + ox > W + rad * 2 || y + oy < -rad * 2 || y + oy > W + rad * 2) continue; g.fillStyle = fill; g.beginPath(); pts.forEach((q, k) => { const a = (k / n) * Math.PI * 2; g.lineTo(x + ox + Math.cos(a) * q, y + oy + Math.sin(a) * q * 0.8); }); g.fill(); } };
    for (let k = 0; k < 260; k++) blob(r() * W, r() * W, 14 + r() * 60, `rgba(${90 + r() * 70},${66 + r() * 50},${44 + r() * 36},.22)`);
    for (let k = 0; k < 5; k++) { const x = r() * W, y = r() * W, q = 90 + r() * 90; blob(x + 4, y + 5, q, 'rgba(50,34,22,.35)', 0.22); blob(x, y, q, `rgba(${142 + r() * 14},${126 + r() * 12},${106 + r() * 10},.8)`, 0.22); }
    for (const x of [300, 720]) for (let y = 0; y < W; y += 8) { g.fillStyle = 'rgba(62,42,28,.28)'; g.fillRect(x + Math.sin((y / W) * Math.PI * 2) * 26 + (r() - 0.5) * 8, y, 74 + r() * 14, 9); } // cimento que sobrou
    for (let k = 0; k < 9; k++) { const x = r() * W, y = r() * W, q = 26 + r() * 40; blob(x, y, q * 1.3, 'rgba(160,130,98,.5)'); blob(x + 2, y + 3, q, '#3c2a1c', 0.22); blob(x + 4, y + 6, q * 0.78, r() < 0.5 ? '#6f8494' : '#54402c', 0.18); if (r() < 0.5) blob(x + q * 0.1, y - q * 0.05, q * 0.25, 'rgba(220,234,240,.6)'); } // buracos, alguns com poça
    for (let k = 0; k < 2600; k++) { const c = 60 + r() * 150; g.fillStyle = `rgba(${c},${c * 0.88},${c * 0.74},.5)`; const q = 1.5 + r() * 4; g.fillRect(r() * W, r() * W, q, q); }
  });
}
/** Estrada do Corcovado: placas de cimento com junta, trinca e mancha de umidade. */
export function slabTexture() {
  return tex(512, 512, (g) => {
    const r = makeRng(23); for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const c = 172 + r() * 22; g.fillStyle = `rgb(${c},${c * 0.97},${c * 0.91})`; g.fillRect(a * 256, b * 256, 256, 256); }
    for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(${80 + r() * 60},${82 + r() * 50},${70 + r() * 40},.07)`; g.beginPath(); g.ellipse(r() * 512, r() * 512, 12 + r() * 50, 10 + r() * 34, r() * 3, 0, 7); g.fill(); }
    for (let k = 0; k < 5200; k++) { const c = r() < 0.5 ? 255 : 40; g.fillStyle = `rgba(${c},${c},${c},.07)`; g.fillRect(r() * 512, r() * 512, 2, 2); }
    g.strokeStyle = 'rgba(70,66,58,.6)'; g.lineWidth = 1.6; for (let k = 0; k < 5; k++) { let x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 9; q++) { x += (r() - 0.5) * 50; y += r() * 26; g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = 'rgba(58,56,50,.85)'; g.fillRect(0, 0, 512, 5); g.fillRect(0, 256, 512, 5); g.fillRect(254, 0, 4, 512);
  });
}

const FAR2 = 500; // u: a 300 as copas do morro do Rio ainda mostravam pontas diferentes
const shapes = new WeakMap();
const shapeOf = (geo, down) => { const k = down ? 'a' : 'b', s = shapes.get(geo) || {}; shapes.set(geo, s); return (s[k] ||= farShape(geo, down)); };
/** Ferramentas de montagem de um grupo: `inst` (malhas instanciadas por setor) e `mesh` (avulsa). */
export function instancer(root, low) {
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color();
  /** Itens { x, y, z, yaw, s | sx/sy/sz, c } em malhas instanciadas por setor. */
  const inst = (geo, mat, items, { cast = true, detail = 0, size = detail ? 170 : 400, reach = 0, to = root, make = null } = {}) => {
    if (!items.length) return [];
    // versoes de longe quando o lote pesa (cada uma e mais uma chamada de desenho); `make` monta o modelo com menos lados
    const tris = (geo.index || geo.attributes.position).count / 3, load = tris * items.length;
    const far = geo.getAttribute('color') && tris >= 40 && load > 15000 && !mat.transparent ? [[shapeOf(make ? farOf(make, 1) : geo, !cast), FAR]] : null;
    if (far && make && load > 60000) far.push([shapeOf(farOf(make, 2), !cast), FAR2]);
    const im = new THREE.InstancedMesh(geo, mat, items.length), out = [];
    items.forEach((o, i) => {
      im.setMatrixAt(i, M4.compose(new THREE.Vector3(o.x, o.y, o.z), Q.setFromEuler(E.set(o.rx || 0, -(o.yaw || 0), o.rz || 0, 'YXZ')), new THREE.Vector3(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1)));
      if (o.c !== undefined) im.setColorAt(i, C.set(o.c));
    });
    im.castShadow = cast && !low; im.receiveShadow = true;
    tileInstances(to, im, size, (id, mesh, slot) => { out[id] = { mesh, slot }; if (reach) mesh.userData.reach = reach; }, 0, detail, far);
    return out;
  };
  const mesh = (geo, mat, x = 0, y = 0, z = 0, yaw = 0, to = root) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = -yaw; m.castShadow = !low; m.receiveShadow = true; to.add(m); return m; };
  return { inst, mesh };
}

const landmarkAt = (track, kind) => { const a = track.def.landmarks.find((l) => l.kind === kind), p = track.pointAt(a.at * track.length); return { a, p, x: p.x + p.nx * a.d, z: p.z + p.nz * a.d, y: track.elevAt(a.at * track.length) }; };

const ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
export function buildRio(track, parent, { fast = false, low = false } = {}) {
  const root = new THREE.Group(); root.name = 'rio'; parent.add(root);
  const T = track.terrain, def = track.def, L = track.length, city = cityBlocks(track), rng = makeRng(2016), near = track.newNear();
  const gy = (x, z) => (T.contains(x, z) ? T.heightAt(x, z) : -4);
  const V = new THREE.MeshLambertMaterial({ vertexColors: true }), V2 = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const G = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const C = new THREE.Color(), { inst, mesh } = instancer(root, low);
  const free = (x, z, m) => { track.nearest(x, z, -1, near); return near.dist > track.edgeAt(near.idx) + m && !track.branchAt(x, z, m); };
  const unit = box(1, 1, 1).translate(0, 0.5, 0);
  /** Ponto local de um prédio: a = ao longo da rua, b = para dentro do lote (a frente é -z local). */
  const loc = (b, a, q) => ({ x: b.x + a * Math.cos(b.yaw) - q * Math.sin(b.yaw), z: b.z + a * Math.sin(b.yaw) + q * Math.cos(b.yaw), yaw: b.yaw });

  // ---------------------------------------------------------------- míssil: a onda apaga a favela do centro para fora e deixa a ruína
  const favela = new THREE.Group(), nets = new THREE.Group(), blastR = { value: 0 }, hub = bigSites(track)[def.baile.action] || { x: 0, z: 0 }; root.add(favela, nets);
  const [bx0, bx1, bz0, bz1] = def.baile.ruin, clock = { value: 0 };
  /** Queima o que ficou depois da onda, em coordenadas do mundo: fuligem em leque a partir do impacto, cinza e frestas em brasa. */
  const charred = (mat) => {
    const own = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, r) => {
      own.call(mat, sh, r); sh.uniforms.uChar = blastR; sh.uniforms.uCharT = clock;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vChar;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 cw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ncw = instanceMatrix * cw;\n#endif\nvChar = (modelMatrix * cw).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vChar; uniform float uChar, uCharT;
float chH(vec2 p){ p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.0); }
float chN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(chH(i), chH(i + vec2(1, 0)), f.x), mix(chH(i + vec2(0, 1)), chH(i + vec2(1, 1)), f.x), f.y); }
float chF(vec2 p){ return chN(p) * 0.55 + chN(p * 2.13 + 7.0) * 0.3 + chN(p * 4.7 + 3.0) * 0.15; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
vec3 chGlow = vec3(0.0);
if (uChar > 0.0) {
  vec2 cp = vChar.xz + vChar.y * vec2(0.73, 0.61), cd = vChar.xz - vec2(${hub.x.toFixed(1)}, ${hub.z.toFixed(1)}); float cr = length(cd);
  vec2 ce = min(vChar.xz - vec2(${bx0.toFixed(1)}, ${bz0.toFixed(1)}), vec2(${bx1.toFixed(1)}, ${bz1.toFixed(1)}) - vChar.xz);
  float n1 = chF(cp * 0.05), burn = smoothstep(uChar, uChar - 25.0, cr) * smoothstep(-6.0, 34.0, min(ce.x, ce.y) + (n1 - 0.5) * 50.0);
  if (burn > 0.0) {
    float n2 = chF(cp * 0.42), n3 = chF(cp * 1.9), fan = chN(vec2(atan(cd.y, cd.x) * 46.0, cr * 0.025));
    float soot = smoothstep(0.3, 0.68, n1 * 0.45 + n2 * 0.33 + fan * 0.22), ash = smoothstep(0.52, 0.7, n2 * 0.45 + n3 * 0.55) * (1.0 - soot * 0.55);
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    vec3 cc = mix(mix(diffuseColor.rgb, vec3(lum), 0.55) * vec3(0.5, 0.45, 0.41), vec3(0.03, 0.026, 0.024) + lum * 0.12, soot * 0.85);
    cc = mix(cc, vec3(0.21, 0.2, 0.19) * (0.6 + 0.6 * n3), ash * 0.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, cc, burn);
    chGlow = vec3(1.0, 0.24, 0.03) * burn * smoothstep(0.03, 0.0, abs(chF(cp * 0.8 + 5.0) - 0.5)) * smoothstep(0.62, 0.74, n1 * 0.6 + n2 * 0.4) * soot * (1.0 - smoothstep(0.04, 0.16, fwidth(cp.x) + fwidth(cp.y))) * (0.7 + 0.5 * sin(uCharT * 1.7 + n1 * 40.0));
  }
}`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += chGlow;');
    };
    mat.customProgramCacheKey = () => `${key}-charred`;
    return mat;
  };
  /** O que está de pé some quando a onda passa; a ruína (`ruin`) só aparece depois dela. */
  const swept = (mat, ruin = false) => {
    const own = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, r) => { own.call(mat, sh, r); sh.uniforms.uBlast = blastR; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBlast;').replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\nif (distance(instanceMatrix[3].xz, vec2(${hub.x.toFixed(1)}, ${hub.z.toFixed(1)})) ${ruin ? '>' : '<'} uBlast) transformed *= 0.0;\n#endif`); };
    mat.customProgramCacheKey = () => `${key}-swept-${ruin}`;
    return mat;
  };

  // ---------------------------------------------------------------- prédios
  const TONE = { vidro: [0xffffff, 0xdfeef0, 0xf4efe0, 0xd2e2ea], azulejo: [0xffffff, 0xf6e6d0, 0xe4efe6, 0xf3e0d8], tijolo: [0xffffff, 0xf0dcc8, 0xe8c8b4, 0xf6e8d8], galpao: [0xffffff, 0xe8dcc4, 0xcfd8dc, 0xe0d4d0], hotel: [0xf6efe2, 0xf2e2c4, 0xe9efe9, 0xf3dcc8, 0xbfdcd2, 0xefe6da], predio: [0xf4eee4, 0xe2d6c4, 0xcfcac2, 0xf3d9ae, 0xc6d3d6, 0xe6b99c, 0xb9cdbd, 0xf0c9b4], sobrado: [0xf4cf82, 0xf2a98a, 0xa9d3c4, 0xf6efe0, 0xe8b7b0, 0xb9cfe6, 0xf0dca0], barraco: [0xffffff, 0xe8d8c4, 0xd8c0a4, 0xb8d8d8, 0xf0d8a8, 0xe8c0b0, 0xc8d8b0, 0xc8b8a8], casa: [0xd98a62, 0xd07f58, 0xe09a70, 0xc9744e, 0xe2a57e, 0xd98a62, 0xf2c14a, 0x4fb8b0, 0xe8788c, 0x7fa8d8, 0xf0e6d4, 0x9ac46a] };
  const roofTile = new THREE.MeshLambertMaterial({ map: tex(128, 128, (g) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128); for (let x = 0; x < 128; x += 16) { const q = g.createLinearGradient(x, 0, x + 16, 0); q.addColorStop(0, 'rgba(60,15,5,.45)'); q.addColorStop(0.5, 'rgba(255,220,190,.15)'); q.addColorStop(1, 'rgba(60,15,5,.45)'); g.fillStyle = q; g.fillRect(x, 0, 16, 128); } }) });
  const slabs = [], roofs = [], hutSlabs = [], hutRoofs = [], huts = [], tanks = [], dishes = [], shops = [], awn = [];
  const by = { hotel: [], predio: [], sobrado: [], casa: [], barraco: [], vidro: [], azulejo: [], tijolo: [], galpao: [] }, zinc = [], metal = [], pools = [], roofTanks = [];
  for (const b of city.buildings) {
    const v = b.seed, wood = b.kind === 'casa' && frac(v * 41) < 0.68, kind = wood ? 'barraco' : FACADES[b.look] ? b.look : b.kind, tone = pick(TONE[kind], v), top = b.y + b.h, body = { x: b.x, y: b.y - 1, z: b.z, yaw: b.yaw, sx: b.w, sy: b.h + 1, sz: b.depth, c: tone, b };
    by[kind].push(body);
    if (b.kind === 'casa') huts.push(b);
    if (wood) { // telhado de zinco torto, com pedras em cima para o vento não levar
      zinc.push({ x: b.x, z: b.z, yaw: b.yaw + (frac(v * 7) - 0.5) * 0.08, y: top + 0.35, rx: (frac(v * 29) < 0.5 ? 1 : -1) * (0.08 + frac(v * 3) * 0.1), rz: (frac(v * 11) - 0.5) * 0.1, sx: b.w + 1.3, sy: 1, sz: b.depth + 1.3, c: pick([0xb9bfc0, 0xa8623c, 0x8f979a, 0xc08a60, 0x9aa8a4], frac(v * 61)) });
      if (frac(v * 13) < 0.3) tanks.push({ ...loc(b, (v - 0.5) * 3, 1), y: top + 0.6 });
      if (frac(v * 31) < 0.35) dishes.push({ ...loc(b, -2, -2), y: top + 0.5 });
      continue;
    }
    if (b.kind === 'hotel') { // varandas em balanço, marquise e casa de máquinas
      for (let y = b.y + 7.4; y < top - 2; y += 3.4) slabs.push({ ...loc(b, 0, -b.depth / 2 - 0.45), y, sx: b.w * 0.94, sy: 0.55, sz: 1.3, c: tone });
      slabs.push({ x: b.x, z: b.z, yaw: b.yaw, y: top, sx: b.w + 0.7, sy: 0.9, sz: b.depth + 0.7, c: 0xfaf4e8 }, { ...loc(b, b.w * 0.15, 2), y: top + 0.8, sx: b.w * 0.4, sy: 3.2, sz: b.depth * 0.45, c: tone });
    } else if (b.kind === 'predio') {
      const cap = (h, c, w = 0.4) => slabs.push({ x: b.x, z: b.z, yaw: b.yaw, y: top, sx: b.w + w, sy: h, sz: b.depth + w, c }), room = (a, q, w, h, d, c, y = 0.6) => slabs.push({ ...loc(b, a, q), y: top + y, sx: w, sy: h, sz: d, c });
      if (b.look === 'vidro') { cap(1.3, 0xd8dee0, 0.1); room(0, 0, b.w * 0.55, 3.4, b.depth * 0.5, 0xaab4b8); room(b.w * 0.2, 1, 0.25, 9, 0.25, 0x8a9094); }
      else if (b.look === 'escalonado') { cap(0.7, 0xf4ead8); by[kind].push({ ...body, y: top, sx: b.w * 0.72, sy: 7.2, sz: b.depth * 0.68 }); room(0, 0, b.w * 0.76, 0.6, b.depth * 0.72, 0xf4ead8, 7.2); for (const q of [-1, 1]) room(q * b.w * 0.42, 0, b.w * 0.1, 1.1, b.depth * 0.8, 0x4f8a44); }
      else { cap(0.7, 0xe8e0d2); room((v - 0.5) * 6, 1, 5.5, 2.8, 4.6, 0xcfc6b8); }
      const extra = frac(v * 47); // cobertura: piscina, jardim, caixas-d'água ou laje vazia
      if (b.look !== 'vidro' && b.look !== 'escalonado') {
        if (extra < 0.24) { room(-b.w * 0.24, -b.depth * 0.2, b.w * 0.42, 0.5, b.depth * 0.42, 0xb98a5a); pools.push({ ...loc(b, -b.w * 0.24, -b.depth * 0.2), y: top + 1.14, sx: b.w * 0.3, sy: 1, sz: b.depth * 0.26 }); }
        else if (extra < 0.46) room(-b.w * 0.26, 0, b.w * 0.4, 1.2, b.depth * 0.7, 0x5f9248, 0.3);
        else if (extra < 0.8) for (const q of [0, 1]) roofTanks.push({ ...loc(b, -b.w * 0.3 + q * 3, b.depth * 0.22), y: top + 0.7, s: 1.5 });
      }
    } else if (b.kind === 'galpao') metal.push({ x: b.x, z: b.z, yaw: b.yaw, y: top, sx: b.w + 1, sy: 2.4, sz: b.depth + 1, c: pick([0xb9c2c6, 0x9a5a44, 0x8fa3ad, 0xd0d2cc], v) });
    else if (b.kind === 'sobrado' && b.roof === 'platibanda') { slabs.push({ x: b.x, z: b.z, yaw: b.yaw, y: top - 0.2, sx: b.w + 0.3, sy: 1.5, sz: b.depth + 0.3, c: 0xfff6e6 }, { ...loc(b, 0, -b.depth / 2 - 0.1), y: top + 1, sx: b.w * 0.4, sy: 1.1, sz: 0.5, c: tone }); if (v < 0.6) roofTanks.push({ ...loc(b, b.w * 0.2, 3), y: top + 1.2, s: 1.3 }); }
    else if (b.kind === 'sobrado' && b.roof === 'metal') { metal.push({ x: b.x, z: b.z, yaw: b.yaw, y: top, sx: b.w + 1, sy: 1.8, sz: b.depth + 1, c: pick([0x8f9ea4, 0x5f7f74, 0xa86a4c], v) }); slabs.push({ x: b.x, z: b.z, yaw: b.yaw, y: top - 0.4, sx: b.w + 0.7, sy: 0.5, sz: b.depth + 0.7, c: 0xfff6e6 }); }
    else if (b.kind === 'sobrado') { roofs.push({ x: b.x, z: b.z, yaw: b.yaw, y: top, sx: b.w + 1.4, sy: 3, sz: b.depth + 1.4, c: pick([0xc8553a, 0xd86a48, 0x9a4632, 0xb0745a, 0x7a4438], frac(v * 19)) }); slabs.push({ x: b.x, z: b.z, yaw: b.yaw, y: top - 0.4, sx: b.w + 0.7, sy: 0.5, sz: b.depth + 0.7, c: 0xfff6e6 }); }
    else {
      hutSlabs.push({ x: b.x, z: b.z, yaw: b.yaw, y: top - 0.1, sx: b.w + 0.5, sy: 0.35, sz: b.depth + 0.5, c: 0xb5aca0 });
      if (v < 0.55) tanks.push({ ...loc(b, (v - 0.3) * 5, 1.2), y: top + 0.2 });
      if (frac(v * 31) < 0.3) dishes.push({ ...loc(b, -2, -2), y: top + 0.2 });
      if (frac(v * 17) < 0.3) hutSlabs.push({ ...loc(b, 1.2, 1), y: top + 0.2, sx: b.w * 0.55, sy: 2.4, sz: b.depth * 0.6, c: pick(TONE.casa, frac(v * 53)) }); // puxadinho
      else if (frac(v * 23) < 0.25) hutRoofs.push({ x: b.x, z: b.z, yaw: b.yaw, y: top + 0.2, sx: b.w + 0.6, sy: 1.4, sz: b.depth + 0.6, c: 0xb8593c });
    }
    if (b.kind === 'hotel' || b.kind === 'sobrado' || (b.look && b.look !== 'vidro')) for (let a = -b.w / 2 + 3.2; a < b.w / 2 - 2; a += 6.2) {
      shops.push({ ...loc(b, a, -b.depth / 2 - 0.08), y: b.y + b.base, yaw: b.yaw + Math.PI });
      if (frac(v * 13 + a) < 0.7) awn.push({ ...loc(b, a, -b.depth / 2 - 1.1), y: b.y + b.base + 3.1, rx: -0.3, c: pick([0xd8402c, 0x2a7a4c, 0xf2b52e, 0x2f6fb8, 0xf4ecd8], frac(v * 7 + a)) });
    }
  }
  for (const [kind, items] of Object.entries(by)) { const hut = kind === 'casa' || kind === 'barraco', m = FACADES[kind](); inst(unit, hut ? swept(m) : m, items, { to: hut ? favela : root }); }
  inst(unit, new THREE.MeshLambertMaterial(), slabs);
  inst(hipRoof(), roofTile, roofs); inst(tankModel(), V, roofTanks, { cast: false, size: 400, detail: 260, reach: 500 });
  inst(hipRoof(), new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.35 }), metal, { size: 400 }); inst(box(1, 0.1, 1), new THREE.MeshStandardMaterial({ color: 0x3fc0d8, roughness: 0.12 }), pools, { cast: false, size: 400, reach: 600 });
  const streets = buildRioStreets({ track, city, root, gy, inst, mesh, V, V2, low, crown: () => crownModel(34, 4), car: carModel, taxi: taxiModel, bus: busModel });
  inst(unit, swept(new THREE.MeshLambertMaterial()), hutSlabs, { to: favela }); inst(hipRoof(), swept(roofTile.clone()), hutRoofs, { to: favela });
  inst(box(1, 0.16, 1), swept(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.25, map: tex(128, 128, (g) => { for (let x = 0; x < 128; x += 8) { const q = g.createLinearGradient(x, 0, x + 8, 0); q.addColorStop(0, '#7a7a7a'); q.addColorStop(0.5, '#ffffff'); q.addColorStop(1, '#7a7a7a'); g.fillStyle = q; g.fillRect(x, 0, 8, 128); } const r = makeRng(6); for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(130,62,24,${0.15 + r() * 0.3})`; g.fillRect(r() * 128, r() * 128, 6 + r() * 26, 4 + r() * 30); } }) })), zinc, { to: favela });
  inst(tankModel(), swept(V.clone()), tanks, { cast: false, to: favela, make: tankModel }); inst(dishModel(), swept(V2.clone()), dishes, { cast: false, detail: 200, to: favela });
  inst(new THREE.PlaneGeometry(6, 4.2).translate(0, 2.1, 0), shopMat(), shops, { cast: false, size: 400, reach: 450 });
  inst(box(5.4, 0.1, 2.3), new THREE.MeshLambertMaterial(), awn, { cast: false, size: 400, reach: 450 });

  // ---------------------------------------------------------------- Palace: corpo central, alas, torreões e arcada acesa
  {
    const { p, x, z, y } = landmarkAt(track, 'palace'), yaw = Math.atan2(p.tz, p.tx), c = 0xfffaf0, b = { x, z, yaw }, W = [], S = [];
    for (const [a, q, w, h, d] of [[0, 0, 98, 27, 24], [0, -1.6, 30, 33, 25], [-44, -1.2, 14, 30, 26], [44, -1.2, 14, 30, 26], [0, 3, 18, 39, 14]]) {
      W.push({ ...loc(b, a, q), y: y - 1, sx: w, sy: h + 1, sz: d, c });
      S.push({ ...loc(b, a, q), y: y + h, sx: w + 1.6, sy: 0.9, sz: d + 1.6, c }, { ...loc(b, a, q), y: y + h - 4.6, sx: w + 0.8, sy: 0.4, sz: d + 0.8, c });
      for (let k = -w / 2 + 1; k < w / 2; k += 2.2) S.push({ ...loc(b, a + k, q - d / 2 - 0.4), y: y + h + 0.9, sx: 0.5, sy: 1.2, sz: 0.5, c });
      S.push({ ...loc(b, a, q - d / 2 - 0.4), y: y + h + 2, sx: w, sy: 0.3, sz: 0.6, c });
    }
    S.push({ ...loc(b, 0, -14.8), y: y - 0.5, sx: 40, sy: 0.8, sz: 6, c: 0xe8dfce }, { ...loc(b, 0, -16), y: y + 6.6, sx: 34, sy: 0.7, sz: 5, c });
    for (let k = -16; k <= 16; k += 4) S.push({ ...loc(b, k, -18), y, sx: 0.8, sy: 6.8, sz: 0.8, c });
    inst(unit, FACADES.palace(), W, { size: 400 }); inst(unit, new THREE.MeshStandardMaterial({ roughness: 0.7 }), S, { size: 400 });
    const arc = tex(1024, 128, (g) => { g.fillStyle = '#fff8ec'; g.fillRect(0, 0, 1024, 128); for (let k = 0; k < 16; k++) { const q = g.createLinearGradient(0, 20, 0, 128); q.addColorStop(0, '#ffb95a'); q.addColorStop(1, '#ffe2a6'); g.fillStyle = q; g.beginPath(); g.arc(32 + k * 64, 52, 22, Math.PI, 0); g.lineTo(54 + k * 64, 128); g.lineTo(10 + k * 64, 128); g.fill(); g.fillStyle = '#7a4a24'; g.fillRect(30 + k * 64, 32, 4, 96); } }, false);
    for (const [a, q, w] of [[-26, -12.2, 22], [26, -12.2, 22], [0, -14.3, 29], [-44, -14.4, 13], [44, -14.4, 13]]) {
      const t = arc.clone(); t.repeat.x = w / 72; t.needsUpdate = true; const l = loc(b, a, q);
      mesh(new THREE.PlaneGeometry(w, 5.6), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffc070, emissiveIntensity: 0.55 }), l.x, y + 2.8, l.z, yaw + Math.PI);
    }
    const sign = tex(1024, 96, (g) => { g.fillStyle = '#fff8ec'; g.fillRect(0, 0, 1024, 96); g.fillStyle = '#8a6a2a'; g.font = 'bold 72px serif'; g.textAlign = 'center'; g.fillText('COPACABANA PALACE', 512, 74); }, false), l = loc(b, 0, -14.4);
    mesh(new THREE.PlaneGeometry(26, 2.4), new THREE.MeshStandardMaterial({ map: sign }), l.x, y + 25.2, l.z, yaw + Math.PI);
    for (const a of [-9, 0, 9]) { const f = loc(b, a, 3); mesh(join([P(cyl(0.1, 0.12, 7, 5), 0xd8d2c4, 0, 3.5, 0), P(box(3, 1.8, 0.06), a ? 0xf7f1e4 : 0x1f9a4a, 1.6, 6, 0)]), V, f.x, y + 39, f.z, yaw); }
  }

  // ---------------------------------------------------------------- Arcos da Lapa e o bonde
  let tram = null;
  {
    const { p, x, z, y } = landmarkAt(track, 'lapa'), yaw = Math.atan2(p.nz, p.nx), half = 116, H = 24, bay = 12;
    const shape = new THREE.Shape([new THREE.Vector2(-half, -9), new THREE.Vector2(half, -9), new THREE.Vector2(half, H), new THREE.Vector2(-half, H)]);
    const arch = (cx, w, y0, y1) => { const h = new THREE.Path(), r = w / 2; h.moveTo(cx - r, y0); h.lineTo(cx - r, y1); h.absellipse(cx, y1, r, Math.min(r, 4.5), Math.PI, 0, true); h.lineTo(cx + r, y0); h.closePath(); shape.holes.push(h); };
    arch(0, 26, -8.6, 8.6); // o vão por onde a rua passa
    for (let k = 0; k < 8; k++) for (const s of [-1, 1]) arch(s * (20.5 + k * bay), 8.4, -8.6, 7.4);
    for (let o = -108; o <= 108; o += bay) arch(o, 7.6, 15, 18.4);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 6, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -3);
    const lime = new THREE.MeshLambertMaterial({ color: 0xfffaf0, map: tex(256, 256, (q) => { q.fillStyle = '#fbf6ea'; q.fillRect(0, 0, 256, 256); const r = makeRng(4); for (let k = 0; k < 900; k++) { q.fillStyle = `rgba(120,100,70,${r() * 0.06})`; q.fillRect(r() * 256, r() * 256, 6 + r() * 20, 2 + r() * 22); } }) });
    lime.map.repeat.set(0.05, 0.05);
    mesh(g, lime, x, y, z, yaw);
    const trim = []; for (const [h, d] of [[13, 6.8], [H, 7]]) trim.push(P(box(half * 2, 0.7, d), 0xffffff, 0, h, 0)); for (const s of [-1, 1]) trim.push(P(box(half * 2, 1, 0.5), 0xffffff, 0, H + 0.8, s * 3), P(box(half * 2, 0.14, 0.14), 0x5a4a3c, 0, H + 0.45, s * 0.7));
    for (let o = -108; o <= 108; o += 24) trim.push(P(cyl(0.12, 0.15, 6.5, 6), 0x3c3c40, o, H + 3.5, 2.7), P(box(0.12, 0.12, 3), 0x3c3c40, o, H + 6.4, 1.3)); trim.push(P(box(half * 2, 0.05, 0.05), 0x222222, 0, H + 6.2, 0));
    mesh(join(trim), V, x, y, z, yaw);
    const yel = 0xf6bd22; tram = mesh(join([P(box(10, 0.5, 2.8), 0x3a2a22, 0, 0.75, 0), P(box(10.4, 1, 2.9), yel, 0, 1.4, 0), P(box(10.8, 0.35, 3.3), yel, 0, 3.7, 0), P(box(9.6, 0.25, 2.4), 0xf4ecd8, 0, 3.98, 0), P(box(9.6, 1.3, 2.4), 0x5a3a28, 0, 2.6, 0), ...[-5, -3, -1, 1, 3, 5].flatMap((a) => [-1.35, 1.35].map((q) => P(box(0.24, 1.7, 0.24), yel, a, 2.7, q))), P(cyl(0.05, 0.05, 2.4, 4), 0x333333, 0, 5, 0, 0, 0, 0.4), ...wheels([-3.2, 3.2], 0.8, 0.42)]), V, x, y + H + 0.35, z, yaw);
    tram.userData = { noCull: true, x, z, dx: p.nx, dz: p.nz };
  }

  // ---------------------------------------------------------------- Cristo e mirante
  {
    const { x, z } = landmarkAt(track, 'cristo'), base = gy(x, z), K = 1.3, yaw = Math.PI + 0.35, rail = 0xf8f2e4, R = 23.4, parts = [], floor = []; // de frente para quem sobe
    const stone = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x4a463e }), statue = mesh(cristoGeometry(low ? 0.32 : 0.22), stone, x, base + 9.4 * K, z, yaw); statue.scale.setScalar(K);
    for (let k = 0; k < 4; k++) parts.push(P(cyl(9.4 - k * 0.8, 9.4 - k * 0.8, 0.32, 40), k % 2 ? 0xd9d1c0 : 0xe6decd, 0, 0.16 + k * 0.32, 0)); // degraus em volta do pedestal
    parts.push(P(cyl(6.2, 6.6, 0.7, 8).rotateY(Math.PI / 8), 0x3a393f, 0, 1.6, 0), P(cyl(4.6, 5.3, 7.2, 8).rotateY(Math.PI / 8), 0x1d1c20, 0, 5.5, 0), P(cyl(5, 5, 0.7, 8).rotateY(Math.PI / 8), 0x34333a, 0, 9.1, 0), P(box(1.7, 2.6, 0.3), 0x6a4a2c, 0, 3.2, -4.95)); // pedestal de granito preto com a capela, apoiado nos degraus
    mesh(join(parts), stone, x, base, z, yaw).scale.setScalar(K);
    // piso do mirante: disco de cimento assentado no patio nivelado (`pads` em sim/tracks/rio.js), saia de pedra que entra no morro e balaustrada do lado do vale
    floor.push(P(cyl(R, R, 0.5, 64), 0xd6cebd, 0, -0.19, 0), P(cyl(R + 0.3, R + 1.6, 9, 48), 0x8d8173, 0, -4.7, 0), P(cyl(R - 5, R - 5, 0.04, 64), 0xc4bba9, 0, 0.08, 0), P(cyl(R - 5.6, R - 5.6, 0.04, 64), 0xd6cebd, 0, 0.1, 0));
    for (let k = 0, n = 150; k < n; k++) {
      const a = (k / n) * Math.PI * 2, c = Math.cos(a) * (R - 0.4), q = Math.sin(a) * (R - 0.4); track.nearest(x + c, z + q, -1, near);
      if (near.dist < track.edgeAt(near.idx) + 5) continue; // aberto para a estrada
      floor.push(P(cyl(0.16, 0.24, 1.3, 6), rail, c, 0.7, q)); for (const [h, w] of [[1.4, 0.5], [0.16, 0.55]]) floor.push(P(box(w, 0.24, 1.02).rotateY(-a), rail, c, h, q));
    }
    mesh(join(floor), stone, x, base, z);
  }
  // rampa do salto: laje de cimento em balanco, com setas pintadas, vigas embaixo e testeira listrada
  if (def.leap) {
    const sl = def.leap.from * L, h = def.hills[0], q = track.pointAt(sl - 1), e = track.edgeAt(q.idx), yaw = Math.atan2(q.tz, q.tx), OUT = 5, pos = [], uv = [], idx = [], y0 = track.elevAt(sl - h.rise - 2), len = h.rise + OUT;
    const up = (d) => y0 + h.height * (d / h.rise) ** 2; // mesma curva da colina, prolongada alem do labio
    for (let k = 0; k <= 22; k++) { const d = (k / 22) * len, o = track.pointAt(sl - h.rise), f = d; for (const g of [-1, 1]) { pos.push(o.x + q.tx * f + q.nx * g * e, up(d) + 0.1, o.z + q.tz * f + q.nz * g * e); uv.push(g > 0 ? 1 : 0, d / len); } if (k) { const a = k * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const map = tex(512, 768, (c) => {
      const r = makeRng(41); c.fillStyle = '#c9c1b0'; c.fillRect(0, 0, 512, 768);
      for (let k = 0; k < 2600; k++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '60,52,44'},.08)`; c.fillRect(r() * 512, r() * 768, 2 + r() * 5, 2 + r() * 5); }
      c.fillStyle = 'rgba(70,64,56,.7)'; for (let y = 96; y < 768; y += 96) c.fillRect(0, y, 512, 3);
      c.strokeStyle = 'rgba(244,190,40,.92)'; c.lineWidth = 34; for (const y of [250, 420, 590]) { c.beginPath(); c.moveTo(120, y + 90); c.lineTo(256, y); c.lineTo(392, y + 90); c.stroke(); }
      for (const x of [118, 200, 312, 394]) { c.fillStyle = 'rgba(28,26,26,.2)'; c.fillRect(x - 13, 0, 26, 768); } // borracha de quem ja saltou
      for (let k = 0; k < 16; k++) { c.fillStyle = k % 2 ? '#f4efe4' : '#c8372a'; c.fillRect(k * 32, 0, 32, 26); }
    });
    mesh(g, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }));
    const beam = [], tip = track.pointAt(sl - h.rise), px = (d, a) => ({ x: tip.x + q.tx * d + q.nx * a, z: tip.z + q.tz * d + q.nz * a, yaw });
    for (let d = h.rise - 3; d <= len + 0.01; d += 2) for (const a of [-e * 0.96, -e / 3, e / 3, e * 0.96]) beam.push({ ...px(d - 1, a), y: up(d - 1) - 1.5, sx: 2.3, sy: 1.5, sz: 0.7, c: 0xa89f90 });
    for (let k = 0; k < 10; k++) beam.push({ ...px(len, -e + (k + 0.5) * (e / 5)), y: up(len) - 0.75, sx: 0.4, sy: 0.85, sz: e / 5, c: k % 2 ? 0xf4efe4 : 0xc8372a });
    inst(unit, new THREE.MeshLambertMaterial(), beam, { size: 400 });
  }
  {
    const post = join([P(cyl(0.16, 0.22, 1, 6), 0xffffff, -0.8, 0.5, 0), P(cyl(0.16, 0.22, 1, 6), 0xffffff, 0, 0.5, 0), P(cyl(0.16, 0.22, 1, 6), 0xffffff, 0.8, 0.5, 0), P(box(2.5, 0.24, 0.5), 0xffffff, 0, 1.12, 0), P(box(2.5, 0.18, 0.55), 0xffffff, 0, 0.06, 0)]);
    inst(post, V, city.rails.filter((r) => r.kind === 'mirante').map((r) => ({ ...r, c: 0xfbf5e8 })));
    inst(unit, charred(new THREE.MeshLambertMaterial()), city.rails.filter((r) => r.kind === 'laje').map((r) => ({ ...r, y: r.y - 0.4, sx: 2.5, sy: 1.5, sz: 0.45, c: pick([0xc9744e, 0xd98a62, 0xbdb3a6], frac(r.x * 0.31)) })));
  }

  // ---------------------------------------------------------------- calçadão, praia e mar
  const shore = def.terrain.ocean.shore, shoreZ = (x) => { let k = 1; while (k < shore.length - 1 && shore[k][0] < x) k++; const [a, b] = [shore[k - 1], shore[k]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
  {
    const strip = (z0, z1, x0, x1, map, du) => { // faixa reta ao longo da avenida, interrompida onde a pista cruza
      const pos = [], uv = [], idx = [], cols = 4, st = 3;
      for (let x = x0; x <= x1; x += st) for (let j = 0; j <= cols; j++) { const z = z0 + ((z1 - z0) * j) / cols; pos.push(x, gy(x, z) + 0.05, z); uv.push(x / du, z / du); }
      for (let i = 0; i < Math.floor((x1 - x0) / st); i++) for (let j = 0; j < cols; j++) {
        const x = x0 + (i + 0.5) * st, z = z0 + ((z1 - z0) * (j + 0.5)) / cols; const ok = free(x, z, -1.5) || (near.dist > track.edgeAt(near.idx) - 1.5 && track.branchAt(x, z, -1.5)?.b.cover === 'galeria'); if (!ok && !(track.UNMARKED[near.idx] && Math.abs(z) > 13)) continue; // o calçadão passa inteiro na frente da galeria
        const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1; idx.push(a, b, c, b, d, c);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const n = g.getAttribute('normal'); for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
      const m = mesh(g, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 })); m.castShadow = false;
    };
    strip(-27, -14, -300, 1160, waves(), 11); strip(14, 23, -300, 1160, waves(), 7);
  }
  const slots = new Map(), keep = (list, at) => list.forEach((p, i) => { if (!at[i]) return; const { mesh, slot } = at[i], m = new THREE.Matrix4(); mesh.getMatrixAt(slot, m); if (!slots.has(p.idx)) slots.set(p.idx, []); slots.get(p.idx).push({ mesh, slot, m }); });
  const palms = [], lamps = [], umb = [], tents = [], kiosks = [], parked = [], taxis = [];
  for (const p of track.scenery.props) if (p.type === 'orlapalm') palms.push(p); else if (p.type === 'orlalamp') lamps.push(p); // posicao e colisao em sim/scenery.js
  for (let x = -110; x < 1100; x += 74) if (free(x, -24, 4)) kiosks.push({ x, z: -24, y: gy(x, -24), c: pick([0x2a8a6a, 0xd8482e, 0x2f6fb8], frac(x * 0.013)) });
  for (let x = -340; x < 1050; x += 6.5) for (let z = shoreZ(x) + 14; z < -30; z += 7) {
    const px = x + (rng() - 0.5) * 5, pz = z + (rng() - 0.5) * 5; if (rng() < 0.42 || !free(px, pz, 0.5)) continue;
    if (rng() < 0.05) tents.push({ x: px, z: pz, y: gy(px, pz), yaw: rng() * 0.6 }); else umb.push({ x: px, z: pz, y: gy(px, pz), yaw: rng() * 0.8 - 0.4, rz: (rng() - 0.5) * 0.12, s: 0.95 + rng() * 0.2, c: pick([0xe23c2e, 0x2560c4, 0xf4b72a, 0xe23c2e, 0x1f9a5c, 0xff7a3a], rng()) });
  }
  for (const c of city.cars) (c.seed > 0.72 ? taxis : parked).push({ ...c, c: c.seed > 0.72 ? 0xffc928 : pick([0xf2f2ee, 0xb9bec4, 0x23272d, 0xa8231d, 0x27508c, 0xe8e2d4, 0x5c646c], frac(c.seed * 9173.7)) });
  keep(palms, inst(palmModel(), V2, palms, { make: palmModel })); keep(lamps, inst(lampModel(), V, lamps, { cast: false, make: lampModel })); { const f = def.baile.ruin, hill = (o) => o.x > f[0] && o.x < f[1] && o.z > f[2] && o.z < f[3]; for (const [l, o] of [[lamps.filter((o) => !hill(o)), {}], [lamps.filter(hill), { to: nets }]]) keep(l, inst(lampGlow(), G, l, { cast: false, make: lampGlow, ...o })); } // na favela a luz apaga com o míssil
  inst(kioskModel(), V, kiosks); inst(tentModel(), V2, tents); inst(umbrellaColor(), V2, umb, { detail: 380 }); inst(umbrellaModel(), V2, umb.map(({ c, ...o }) => o), { detail: 380, cast: false });
  {
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25 }), car = [carModel(), farOf(carModel, 1)], taxi = [taxiModel(), farOf(taxiModel, 1)]; // rua afastada: só o modelo simples
    for (const far of [false, true]) { const o = { reach: 450, cast: !far }; inst(car[+far], paint, parked.filter((c) => c.far === far), { ...o, make: carModel }); inst(taxi[+far], V, taxis.filter((c) => c.far === far), { ...o, make: taxiModel }); }
  }

  if (!fast) { // mata: três copas e palmeiras altas misturadas
    const lots = [[], [], []], wild = [], back = []; // longe da rota: copa de quatro tufos, sem sombra
    for (const t of city.trees) { const o = { x: t.x, z: t.z, y: t.y - 0.4, yaw: t.seed * 6.28, s: t.s, c: C.setHSL(0.25 + frac(t.seed * 37) * 0.1, 0.45 + frac(t.seed * 11) * 0.2, 0.25 + frac(t.seed * 71) * 0.15).getHex() }; if (t.d > 44) back.push(o); else if (frac(t.seed * 7) < 0.13) wild.push({ ...o, s: t.s * 1.05, c: undefined }); else lots[Math.floor(t.seed * 3)].push(o); }
    const leaf = charred(new THREE.MeshLambertMaterial({ vertexColors: true })); // a mata dentro da favela queima com o míssil
    const crowns = (make, list, o) => inst(make(), leaf, list, { size: 130, detail: 420, make, ...o });
    crowns(() => crownModel(40, 4), back, { cast: false });
    lots.forEach((l, k) => crowns(() => crownModel(31 + k), l)); inst(palmModel(), charred(V2.clone()), wild, { size: 130, detail: 420, make: palmModel });
  }

  // ---------------------------------------------------------------- baía: Pão de Açúcar, bondinho, veleiros e submarino
  const rockHill = (x, z, r, h, pow, granite, seed) => {
    const g = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(), pos = g.getAttribute('position'), n = pos.count, c = new Float32Array(n * 3), a = new THREE.Color(0x3a6a32), b = new THREE.Color(0x9a7a6c), k = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i), w = 1 + 0.09 * Math.sin(px * 7 + seed) * Math.cos(pz * 6 - seed) + 0.04 * Math.sin(px * 17 + pz * 13), rr = Math.pow(Math.max(0, 1 - py * py), pow);
      const l = Math.hypot(px, pz) || 1; pos.setXYZ(i, (px / l) * rr * w * r, py * h * w, (pz / l) * rr * w * r);
      const st = granite * Math.max(0, Math.min(1, (py - 0.12) * 4)) * (0.7 + 0.3 * Math.sin(Math.atan2(pz, px) * 23 + py * 4));
      k.copy(a).lerp(b, st).multiplyScalar(0.85 + 0.25 * frac(Math.sin(i * 12.9) * 4375)); c.set([k.r, k.g, k.b], i * 3);
    }
    g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv');
    const m = mesh(g, V, x, -3, z); m.castShadow = false; return m;
  };
  rockHill(1420, -330, 120, 215, 0.42, 1, 1); rockHill(1180, -330, 105, 92, 0.5, 0.75, 2); rockHill(1310, -230, 130, 42, 0.6, 0.1, 3);
  for (const [x, z, r, h, s] of [[1750, -40, 260, 150, 4], [1650, 420, 300, 210, 5], [1450, 900, 330, 240, 6], [700, 1420, 420, 260, 7], [-100, 1450, 380, 250, 8], [-900, 1150, 380, 260, 9], [-1300, 500, 330, 210, 10], [-1350, -120, 260, 130, 11]]) rockHill(x, z, r, h, 0.62, 0.35, s);
  const A = new THREE.Vector3(1180, 92, -330), B = new THREE.Vector3(1420, 212, -330), cable = [];
  for (let k = 0; k < 24; k++) for (const q of [k, k + 1]) { const t = q / 24, v = A.clone().lerp(B, t); cable.push(v.x, v.y - Math.sin(Math.PI * t) * 14, v.z); }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cable, 3)); root.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0x33302e })));
  const gondola = mesh(join([P(box(7, 4, 4), 0xf4f0e4, 0, -5, 0), P(box(7.1, 1.6, 4.1), 0x27404f, 0, -4.6, 0), P(box(0.4, 4, 0.4), 0x444444, 0, -1.6, 0)]), V, A.x, A.y, A.z); gondola.userData.noCull = true;
  const boats = [];
  for (let k = 0; k < 16; k++) { const x = -400 + rng() * 1500; boats.push({ x, z: shoreZ(x) - 110 - rng() * 330, y: -1, yaw: rng() * 6.28, s: 1.2 + rng() }); }
  inst(boatModel(), V2, boats, { size: 500 });
  const sub = def.bigActions.find((b) => b.launch)?.launch;
  if (sub) { const s = mesh(submarineModel(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35 }), sub[0], -0.9, sub[1], 0.12); s.userData.sub = true; }

  // ---------------------------------------------------------------- desvios: portões, galeria, garagem, casas, túnel e escadaria
  const gates = [];
  const along = (b, step, fn) => { const n = Math.floor(b.len / step); for (let k = 0; k <= n; k++) { const q = track.branchPoint(b, k / n, {}); track.nearest(q.x, q.z, -1, near); fn({ x: q.x, z: q.z, tx: q.tx, tz: q.tz, yaw: Math.atan2(q.tz, q.tx), y: gy(q.x, q.z), out: near.dist > track.edgeAt(near.idx) + b.hw + 1 }, k, n); } };
  for (const b of track.branches) {
    const g = new THREE.Group(), out = [], glass = [], lights = []; root.add(g);
    const sideAt = (q, d, y) => ({ x: q.x - q.tz * d, z: q.z + q.tx * d, y: q.y + y, yaw: q.yaw });
    if (b.cover === 'galeria') {
      const wall = [];
      along(b, 6, (q, k) => { if (!q.out) return; for (const s of [-1, 1]) { const w = sideAt(q, s * (b.hw + 1.4), 0); wall.push({ ...w, yaw: q.yaw + (s > 0 ? Math.PI : 0) }); out.push({ ...w, sx: 0.6, sy: 6, sz: 0.6, c: 0x3a5a4c }); } out.push({ ...sideAt(q, 0, 6.4), sx: 0.3, sy: 0.3, sz: (b.hw + 1.6) * 2, c: 0x3a5a4c }); glass.push({ ...sideAt(q, 0, 6.7), sx: 6, sy: 0.08, sz: (b.hw + 1.4) * 2 }); if (k % 2) lights.push({ ...sideAt(q, 0, 5.8), sx: 0.8, sy: 0.5, sz: 0.8 }); });
      inst(new THREE.PlaneGeometry(6, 4.4).translate(0, 2.2, 0), shopMat(), wall, { cast: false });
    } else if (b.cover === 'garagem') {
      along(b, 5, (q, k) => { if (!q.out) return; for (const s of [-1, 1]) { out.push({ ...sideAt(q, s * (b.hw + 0.9), 0), sx: 5.2, sy: 5, sz: 0.7, c: 0xb9b3a8 }, { ...sideAt(q, s * (b.hw + 0.5), 1), sx: 5.2, sy: 0.5, sz: 0.14, c: k % 2 ? 0xf2b51a : 0x26262a }); if (k % 2) out.push({ ...sideAt(q, s * (b.hw + 0.2), 0), sx: 0.9, sy: 5, sz: 0.9, c: 0xd8d0c2 }); lights.push({ ...sideAt(q, s * (b.hw - 0.6), 4.4), sx: 2.4, sy: 0.12, sz: 0.3 }); } });
      const roof = []; along(b, 5, (q) => { if (q.out) roof.push({ ...sideAt(q, 0, 5), sx: 1.5, sy: 0.5, sz: (b.hw + 1.6) * 2, c: 0xa8a197 }); });
      const rg = new THREE.Group(); root.add(rg); inst(unit, new THREE.MeshLambertMaterial(), roof, { cast: false, to: rg });
      // boca de verdade nas duas pontas: pilares, verga listrada e letreiro, fora da rua
      const mouth = []; along(b, 5, (q) => { if (q.out) mouth.push(q); });
      const name = tex(512, 96, (c) => { c.fillStyle = '#1f4f8a'; c.fillRect(0, 0, 512, 96); c.fillStyle = '#ffffff'; c.font = 'bold 66px sans-serif'; c.textAlign = 'center'; c.fillText('GARAGEM', 256, 72); }, false);
      for (const [q, f] of [[mouth[0], -1], [mouth.at(-1), 1]]) {
        for (const s of [-1, 1]) out.push({ ...sideAt(q, s * (b.hw + 1.3), -1), sx: 1.8, sy: 7.4, sz: 1.8, c: 0xd8d0c2 });
        for (let k = 0; k < 10; k++) out.push({ ...sideAt(q, -b.hw - 1.8 + (k + 0.5) * (b.hw + 1.8) / 5, 5.4), sx: 1.3, sy: 0.7, sz: (b.hw + 1.8) / 5, c: k % 2 ? 0xf2b51a : 0x26262a });
        const m = mesh(new THREE.PlaneGeometry(9, 1.7), new THREE.MeshStandardMaterial({ map: name, side: THREE.DoubleSide }), q.x + q.tx * f * 0.8, q.y + 7, q.z + q.tz * f * 0.8, q.yaw + (f < 0 ? Math.PI / 2 : -Math.PI / 2), g); m.castShadow = false;
      }
    } else if (b.cover === 'tunel') {
      const rg = new THREE.Group(), rock = []; root.add(rg);
      along(b, 5, (q, k) => { if (!q.out) return; for (const s of [-1, 1]) rock.push({ ...sideAt(q, s * (b.hw + 2.2), 0), yaw: k * 1.7 + s, sx: 3.6, sy: 3.4 + frac(k * 0.37) * 1.4, sz: 3.6, c: 0x7a6a60 }); if (k % 2) for (const s of [-1, 1]) lights.push({ ...sideAt(q, s * (b.hw - 0.4), 2.6), sx: 1.2, sy: 0.25, sz: 0.25 }); });
      inst(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial(), rock);
      const arch = []; along(b, 5, (q, k) => { if (q.out && k % 5 === 0) /* vaos: a TV ve os carros */ for (let j = 0; j < 5; j++) { const a = (j / 4) * Math.PI; arch.push({ ...sideAt(q, Math.cos(a) * (b.hw + 1.6), 1.5 + Math.sin(a) * 6.4), yaw: k + j, sx: 3.9, sy: 2.6, sz: 4.2, c: 0x84746a }); } });
      inst(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial(), arch, { to: rg });
    } else if (b.cover === 'escada') { // degraus de azulejo colorido (Escadaria Selarón)
      along(b, 1.3, (q, k) => { if (!q.out) return; out.push({ ...sideAt(q, 0, -0.42), sx: 0.7, sy: 0.55, sz: b.hw * 2, c: pick([0xc9302a, 0xf2c12e, 0x2a8a5a, 0x2f66b4, 0xe8e0d0, 0xc9302a], frac(k * 0.381)) }); if (k % 3 === 0) for (const s of [-1, 1]) out.push({ ...sideAt(q, s * (b.hw + 0.5), -0.3), sx: 4, sy: 1.5, sz: 0.6, c: 0xb8302a }); });
    }
    inst(unit, charred(new THREE.MeshLambertMaterial()), out, { to: g });
    if (glass.length) inst(unit, new THREE.MeshStandardMaterial({ color: 0xbfe4ea, transparent: true, opacity: 0.2, roughness: 0.1, depthWrite: false }), glass, { cast: false, to: g });
    if (lights.length) inst(unit, new THREE.MeshBasicMaterial({ color: 0xffe0a0, toneMapped: false }), lights, { cast: false, to: g });
  }

  // ---------------------------------------------------------------- baile: feixes, gambiarra e luz roxa; em ruínas, fogo e casas queimadas
  const party = new THREE.Group(), ruins = new THREE.Group(); root.add(party, ruins); ruins.visible = false;
  const beams = [], bz = def.baile;
  if (bz.lights) { // feixes e luz colorida no chão: só se a pista pedir
    const bm = new THREE.MeshBasicMaterial({ color: 0xc04aff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const cone = cyl(0.25, 2.6, 26, 12).toNonIndexed().translate(0, 13, 0), spots = [];
    for (let k = 0; k < 8; k++) { const p = track.pointAt((bz.from + ((k + 0.5) / 8) * (bz.to - bz.from)) * L), s = k % 2 ? 1 : -1, d = s * (track.edgeAt(p.idx) + 2), m = new THREE.Mesh(cone, k % 3 ? bm : bm.clone()); if (!(k % 3)) m.material.color.set(0x35d8ff); m.position.set(p.x + p.nx * d, track.elevAt(p.idx * track.ds), p.z + p.nz * d); m.userData.noCull = true; party.add(m); beams.push(m); }
    const glow = tex(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }, false);
    for (let s = bz.from * L + 8, k = 0; s < bz.to * L; s += 15, k++) { const p = track.pointAt(s), d = (k % 2 ? 1 : -1) * 5; spots.push({ x: p.x + p.nx * d, z: p.z + p.nz * d, y: track.elevAt(s) + 0.12, sx: 24, sz: 24, sy: 1, c: [0x9a2aff, 0xff2a9a, 0x2a8aff][k % 3] }); }
    const pool = new THREE.MeshBasicMaterial({ map: glow, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }); inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), pool, spots, { cast: false, to: party }); party.userData.pool = pool;
  }
  {
    const bulbs = [], pads = [], cord = [];
    for (let s = bz.from * L; s < bz.to * L; s += 13) { const p = track.pointAt(s), y = track.elevAt(s), w = track.edgeAt(p.idx) + 1; for (let q = -10; q <= 10; q++) bulbs.push({ x: p.x + (p.nx * q * w) / 10, z: p.z + (p.nz * q * w) / 10, y: y + 8.5 - 2.2 * (1 - (q / 10) ** 2), s: 0.09, c: bz.lights ? [0xffd23a, 0xff3fae, 0x35d8ff, 0x7dff5a][(q + 40) % 4] : 0xfff0cc }); for (const g of [-1, 1]) { const x = p.x + p.nx * g * w, z = p.z + p.nz * g * w, g0 = Math.min(y, gy(x, z)) - 0.5; pads.push({ x, z, y: g0, sx: 0.2, sy: y + 8.6 - g0, sz: 0.2, c: 0x33333a }); }
      for (let q = -10; q < 10; q++) for (const j of [q, q + 1]) cord.push(p.x + (p.nx * j * w) / 10, y + 8.6 - 2.2 * (1 - (j / 10) ** 2), p.z + (p.nz * j * w) / 10); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cord, 3)); party.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0x1c1a1a }))); // o cabo das lâmpadas
    inst(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs, { cast: false, to: party }); inst(unit, new THREE.MeshStandardMaterial({ roughness: 0.7 }), pads, { cast: false, to: party });
    const o = def.objects.find((q) => q.type === 'djtruck');
    if (o) mesh(djTruck(), V, o.x, track.elevAt(near.s = track.nearest(o.x, o.z, -1, near).s) + 0.02, o.z, o.yaw, party);
  }
  const ageU = { value: 0 }, flame = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
    vertexShader: '#include <common>\nvarying vec2 vU; varying float vS; void main(){\n#include <begin_vertex>\nvU = uv; vec4 o = instanceMatrix * vec4(0.,0.,0.,1.); vS = fract(o.x * 0.37 + o.z * 0.21); float s = length(instanceMatrix[1].xyz) * step(.001, dot(transformed, transformed)); vec4 p = viewMatrix * modelMatrix * o; p.xy += vec2((uv.x - .5) * s * .7, uv.y * s); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform float t; varying vec2 vU; varying float vS; void main(){ float y = vU.y, w = sin(y * 9. - t * 9. + vS * 40.) * .12 * y + sin(y * 21. - t * 15. + vS * 9.) * .05; float d = abs(vU.x - .5 + w) * 2.; float a = smoothstep(1. - y, .0, d) * smoothstep(1., .35, y + .15 * sin(t * 7. + vS * 30.)); vec3 c = mix(vec3(1., .22, .03), vec3(1., .85, .35), a * (1. - y)); gl_FragColor = vec4(c * a * 1.4, a); }' });
  // favela depois do míssil: alicerce queimado, paredes quebradas, entulho, focos de fogo, colunas de fumaça e o cogumelo
  const hot = track.branches.find((b) => b.cover === 'casas'), front = huts.map((b) => ({ b, d: Math.hypot(b.x - hub.x, b.z - hub.z) })).sort((a, b) => a.d - b.d);
  {
    const roadD = (b) => { track.nearest(b.x, b.z, -1, near); return near.dist; }, base = [], wrecks = [[], [], []], fires = [], cols = [];
    for (const b of huts) {
      const v = b.seed, dark = 0.55 + frac(v * 73) * 0.6, top = b.y + b.base;
      base.push({ x: b.x, z: b.z, yaw: b.yaw, y: b.y - 1, sx: b.w, sy: b.base + 1.3, sz: b.depth, c: C.setRGB(0.09 * dark, 0.07 * dark, 0.06 * dark).getHex() });
      wrecks[Math.floor(frac(v * 47) * 3)].push({ x: b.x, z: b.z, y: top + 0.2, yaw: b.yaw + (frac(v * 5) < 0.5 ? Math.PI : 0), sx: b.w, sy: 2 + frac(v * 19) * 3.6, sz: b.depth, c: C.setScalar(dark).getHex() });
      let h = 1e9; if (hot) for (let k = 0; k < hot.pts.length; k += 3) h = Math.min(h, Math.hypot(hot.pts[k].x - b.x, hot.pts[k].z - b.z));
      if (frac(v * 19) < (h < 34 ? 0.4 : 0.09)) fires.push({ x: b.x, z: b.z, y: top + 0.2, s: 5 + v * 8 });
      if (frac(v * 83) < 0.013 && h > 40 && roadD(b) > 36) cols.push(b);
    }
    inst(unit, swept(charred(new THREE.MeshLambertMaterial()), true), base, { to: ruins });
    const wreck = (seed) => { const r = makeRng(seed), l = [], c = () => pick([0x8a5a44, 0x6b5a50, 0x9a8a7c, 0x4a3e38], r()); // 1 x 1 x 1: escala da casa
      for (const [ax, z] of [[1, -0.47], [1, 0.47], [0, -0.47], [0, 0.47]]) for (let k = 0; k < 2; k++) { if (r() < 0.15) continue; const h = 0.12 + r() * r() * 0.95, o = -0.25 + k * 0.5, w = 0.3 + r() * 0.2; l.push(P(ax ? box(w, h, 0.05) : box(0.05, h, w), c(), ax ? o : z, h / 2, ax ? z : o)); }
      for (let k = 0; k < 4; k++) l.push(P(box(0.2 + r() * 0.3, 0.14 + r() * 0.16, 0.16 + r() * 0.22), c(), (r() - 0.5) * 0.7, 0.08 + r() * 0.12, (r() - 0.5) * 0.7, r() * 0.7, r() * 3, r() * 0.7));
      for (let k = 0; k < 2; k++) l.push(P(box(0.04, 0.8, 0.04), 0x14100d, (r() - 0.5) * 0.6, 0.35, (r() - 0.5) * 0.6, (r() - 0.5) * 1.6, 0, (r() - 0.5) * 1.6)); // viga carbonizada
      return join(l); };
    const wm = swept(charred(new THREE.MeshLambertMaterial({ vertexColors: true })), true); wrecks.forEach((l, k) => inst(wreck(300 + k), wm, l, { to: ruins, detail: 420, cast: false }));
    for (const o of fires.length ? inst(new THREE.PlaneGeometry(1, 1), swept(flame, true), fires, { cast: false, to: ruins }).map((r) => r.mesh) : []) { o.receiveShadow = false; o.userData.noCull = true; }
    // fumaça: cada bolha sobe em ciclo; o cogumelo (matriz = [alvo, tamanho/semente, -, base]) sobe uma vez e se desfaz
    const puff = tex(64, 64, (g) => { const r = makeRng(3); for (let k = 0; k < 26; k++) { const a = r() * 6.28, d = r() * 17, x = 32 + Math.cos(a) * d, y = 32 + Math.sin(a) * d, q = g.createRadialGradient(x, y, 0, x, y, 7 + r() * 8); q.addColorStop(0, 'rgba(255,255,255,.4)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); } }, false);
    const smoke = (list, body, color) => {
      const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: flame.uniforms.t, age: ageU, map: { value: puff } },
        vertexShader: `uniform float t, age; varying vec2 vU; varying float vK, vA; void main(){ vU = uv; vec3 o = instanceMatrix[3].xyz; float s, k, a; ${body} vec4 p = viewMatrix * vec4(o, 1.); a *= smoothstep(30., 75., -p.z); if (a < .02) s = 0.; vK = k; vA = a; float r = o.x * .3 + o.z * .2 + t * .06; vec2 q = uv - .5; p.xy += mat2(cos(r), sin(r), -sin(r), cos(r)) * q * s; gl_Position = projectionMatrix * p; }`,
        fragmentShader: `uniform sampler2D map; varying vec2 vU; varying float vK, vA; void main(){ float a = texture2D(map, vU).a * vA; if (a < .01) discard; vec3 c = ${color}; gl_FragColor = vec4(c * (.75 + .5 * vU.y), a); }` }), list.length);
      list.forEach((e, i) => m.setMatrixAt(i, new THREE.Matrix4().fromArray(e))); m.frustumCulled = false; m.userData.noCull = true; m.renderOrder = 3; ruins.add(m);
    };
    const rising = []; for (const b of cols) { const h = 90 + b.seed * 80, z = 30 + frac(b.seed * 7) * 18; for (let k = 0; k < 11; k++) rising.push([z, h, 0, 0, k / 11 + b.seed * 0.1, 0, 0, 0, 0, 0, 1, 0, b.x, b.y + b.base, b.z, 1]); }
    smoke(rising, 'float h = instanceMatrix[0].y; k = fract(t * .07 + instanceMatrix[1].x); s = instanceMatrix[0].x * (.5 + 1.8 * k); o.y += k * h; o.x += k * k * h * .35; a = smoothstep(0., .1, k) * (1. - smoothstep(.5, 1., k)) * .7 * smoothstep(1.5, 5., age);', 'mix(vec3(.85, .3, .06), vec3(.075, .065, .06), smoothstep(0., .14, vK))');
    const mush = [], r = makeRng(41), hy = hub.y || 0;
    for (let k = 0; k < 26; k++) mush.push([(r() - 0.5) * 22, (k / 26) * 118, (r() - 0.5) * 22, 0, 26 + r() * 16, r(), 0, 0, 0, 0, 1, 0, hub.x, hy, hub.z, 1]);
    for (let k = 0; k < 54; k++) { const a = r() * 6.28, q = 24 + r() * 46; mush.push([Math.cos(a) * q, 128 + (r() - 0.35) * 34 * (1.2 - q / 90), Math.sin(a) * q, 0, 44 + r() * 26, r(), 0, 0, 0, 0, 1, 0, hub.x, hy, hub.z, 1]); }
    smoke(mush, 'float g = 1. - exp(-age * .75); vec3 e = instanceMatrix[0].xyz; o += vec3(e.x, 0., e.z) * (.35 + .65 * g) * (1. + age * .012) + vec3(age * .9, e.y * g + age * .8, 0.); s = instanceMatrix[1].x * (.45 + .75 * g + age * .015); k = clamp((age - instanceMatrix[1].y * 1.4) / 4.5, 0., 1.); a = smoothstep(0., .2, age) * (1. - smoothstep(10., 24., age)) * .85;', 'mix(vec3(1., .5, .12), mix(vec3(.4, .12, .04), vec3(.11, .09, .08), smoothstep(.35, 1., vK)), smoothstep(.0, .4, vK))');
  }
  // céu de fumaça e luz abafada enquanto o pelotão atravessa as ruínas (a cor base volta sozinha na saída)
  const pall = { value: 0 }, dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, uniforms: { k: pall },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 100., 1.); gl_Position = vec4(p.xy, p.w * .99999, p.w); }',
    fragmentShader: 'uniform float k; varying vec3 vP; void main(){ float h = normalize(vP).y; gl_FragColor = vec4(mix(vec3(.56, .27, .13), vec3(.15, .11, .1), smoothstep(-.02, .5, h)), k * .94); }' }));
  dome.frustumCulled = false; dome.renderOrder = -5; dome.userData.noCull = true; dome.visible = false; root.add(dome);
  let scene = null, blastT = null, fired = 0, prevT = 0;
  const HAZE = new THREE.Color(0x9a5a38), FAV = def.baile.ruin, inFavela = (x, z) => x > FAV[0] && x < FAV[1] && z > FAV[2] && z < FAV[3];
  const relight = (k) => {
    if (!scene) { for (scene = root; scene.parent;) scene = scene.parent; }
    const u = scene.userData;
    if (k > 0 && !u.rioLight) { const l = []; scene.traverse((o) => { if (o.isDirectionalLight || o.isHemisphereLight) l.push([o, o.intensity]); }); u.rioLight = { l, fog: scene.fog?.color.clone() }; }
    if (!u.rioLight) return;
    for (const [o, i] of u.rioLight.l) o.intensity = i * (1 - (o.isDirectionalLight ? 0.36 : 0.08) * k);
    scene.fog?.color.copy(u.rioLight.fog).lerp(HAZE, k);
    if (k <= 0) delete u.rioLight;
  };
  /** Avança a destruição: a onda, as explosões na frente dela, cinza caindo e o céu. */
  function doom(t, cars) {
    clock.value = t; const dt = Math.min(0.05, Math.max(0, t - prevT)), fx = FX.current, R0 = blastR.value; prevT = t;
    let age = 99;
    if (ruins.visible) {
      blastT ??= t; age = t - blastT; ageU.value = age; blastR.value = age * 270; favela.visible = age < 3; flame.uniforms.t.value = t;
      if (fx && age < 3) for (let big = 0; fired < front.length && front[fired].d < blastR.value; fired++) {
        const { b } = front[fired], y = b.y + b.base; if (front[fired].d < R0 - 40) continue;
        if (b.seed < 0.04 && !big++) fx.explosion(b.x, b.z, 2.4, y);
        if (fired % 5 === 0) fx.emit({ x: b.x, z: b.z, y: y + 2, vx: (b.x - hub.x) * 0.06, vz: (b.z - hub.z) * 0.06, vy: 8 + b.seed * 10, life: 1.1 + b.seed * 1.1, s0: 12 + b.seed * 12, s1: 40, c0: [1, 0.62, 0.2], c1: [0.16, 0.12, 0.1], a0: 0.95, a1: 0, drag: 1.2 });
      }
    }
    const live = cars.filter((c) => c.alive !== false), here = live.filter((c) => inFavela(c.x, c.z)), want = ruins.visible && (age < 5 || here.length > live.length / 2) ? 1 : 0;
    const k = Math.abs(want - pall.value) < 0.01 ? want : pall.value + (want - pall.value) * Math.min(1, dt * (age < 5 ? 2.5 : 0.9));
    if (k !== pall.value || (!k && !scene)) { pall.value = k; dome.visible = k > 0; relight(k); }
    if (fx && ruins.visible && here.length && Math.random() < dt * 40) { const c = here[0], x = c.x + (Math.random() - 0.4) * 60, z = c.z + (Math.random() - 0.5) * 60, hot2 = Math.random() < 0.25; fx.emit({ x, z, y: (c.y || 0) + 8 + Math.random() * 8, vx: 2, vz: Math.random() * 2 - 1, vy: -2, life: 4, s0: 0.35, s1: 0.3, c0: hot2 ? [1, 0.45, 0.1] : [0.62, 0.6, 0.58], a0: 0.9, a1: 0.2, drag: 0 }); } // cinza e brasa
  }

  // portões dos desvios fechados: tapume e tela; somem quando a estrutura cai
  for (const s of bigSites(track)) {
    const g = new THREE.Group(); root.add(g); gates.push(g);
    s.gate.forEach((c, k) => { const n = s.gate[k + 1] || s.gate[k - 1]; if (n) mesh(join([P(box(2.7, 3, 0.2), k % 2 ? 0xd9812c : 0xe9e2d2, 0, 1.5, 0), P(box(2.7, 0.35, 0.26), 0x2a2a2e, 0, 2.2, 0), P(box(0.2, 3.4, 0.4), 0x6b5a48, 1.3, 1.7, 0)]), V, c.x, gy(c.x, c.z), c.z, Math.atan2(n.z - c.z, n.x - c.x), g); });
  }
  // seta virtual gigante em cada bloqueio da rota: aponta para onde o caminho segue
  const arrows = [], bsites = bigSites(track);
  for (const b of def.blocks) if (b.arrow) {
    const l = Math.hypot(...b.dir), fx = b.dir[0] / l, fz = b.dir[1] / l, sg = b.arrow === 'R' ? 1 : -1, dx = -fz * sg, dz = fx * sg, first = !arrows.length;
    const { x, z } = arrowSpot(track, city.buildings, b.at[0] - fx * 9 + dx * 5, b.at[1] - fz * 9 + dz * 5), s = track.nearest(x, z, -1, near).s, m = routeArrow(x, Math.max(gy(x, z), track.elevAt(s)) + 7.4, z, dx, dz, first ? 1.2 : 1);
    m.userData.off = bsites.filter((t) => t.br && s > t.br.sFrom - 10 && s < t.br.sTo).map((t) => t.i); // trecho fechado quando a estrutura cai: a seta some
    root.add(m); arrows.push(m);
  }
  // rede elétrica do morro e da serra: postes de concreto em fila, fio de poste em poste e ramal até as casas; entulho no beco
  {
    const m = def.districts[2], junk = [], lampRange = (f) => buildSites(track).filter((t) => t.kind === 'pole' && t.s > f[0] && t.s < f[1]);
    let pts, poles, arms; const wire = (a, b, sag) => { for (let k = 0; k < 8; k++) for (const j of [k, k + 1]) { const t = j / 8; pts.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * sag, a[2] + (b[2] - a[2]) * t); } };
    const inHouse = (x, z) => city.buildings.some((b) => { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), n = Math.sin(b.yaw); return Math.abs(dx * c + dz * n) < b.w / 2 + 0.5 && Math.abs(-dx * n + dz * c) < b.depth / 2 + 0.5; });
    for (const [f0, f1, sg] of [[m.from, def.baile.from, -1], [def.districts[3].from, track.nearest(-372, 278, -1, near).s / L, -1]]) {
      const own = lampRange([f0 * L, f1 * L]).filter((t) => { const p = track.pointAt(t.s); return ((t.bx - p.x) * p.nx + (t.bz - p.z) * p.nz) * sg > 0; }), nodes = [];
      for (let s = Math.ceil((f0 * L) / 26) * 26 + 13; s < f1 * L; s += 26) if (!own.some((t) => Math.abs(t.s - s) < 34)) nodes.push({ s });
      for (const t of own) for (const o of [-22, 22]) nodes.push({ s: t.s + o, trap: t, cut: o > 0 }); // os vizinhos do poste que cai já existem: a rede emenda neles
      nodes.sort((p, q) => p.s - q.s);
      let prev = null; pts = []; poles = []; arms = [];
      for (const q of nodes) {
        const p = track.pointAt(q.s), e = track.edgeAt(p.idx), y = track.elevAt(q.s);
        let d = q.trap ? e + 4 : [4, 2.6, 1.5].map((o) => e + o).find((o) => { const x = p.x + p.nx * o * sg, z = p.z + p.nz * o * sg; return !inHouse(x, z) && !track.branchAt(x, z, 1) && !track.bigSites?.some((b) => Math.hypot(b.x - x, b.z - z) < 13); });
        if (d === undefined) continue; // sem lugar: o fio passa direto para o poste seguinte
        const x = p.x + p.nx * d * sg, z = p.z + p.nz * d * sg, top = y + (q.trap ? Math.max(10, q.trap.len + 1.5) - 1.65 : 8.6), tops = [-1.4, 0, 1.4].map((o) => [x + p.nx * o, top, z + p.nz * o]);
        if (!q.trap) {
          const g0 = Math.min(gy(x, z), y) - 0.6;
          poles.push({ x, z, y: g0, sy: y + 9.4 - g0, sx: 1, sz: 1 }); arms.push({ x, z, y: top - 0.25, yaw: Math.atan2(p.nz, p.nx), sx: 3.2, sy: 0.2, sz: 0.2 });
          huts.map((b) => [Math.hypot(b.x - x, b.z - z), b]).filter((h) => h[0] < 24 && h[1].y + h[1].h < top + 3).sort((a, b) => a[0] - b[0]).slice(0, 3).forEach(([l, b], k) => { const w = Math.min(b.w, b.depth) / 2; wire([x, top - 0.4 - k * 0.25, z], [b.x + ((x - b.x) / l) * w, b.y + b.h - 0.4, b.z + ((z - b.z) / l) * w], 0.7); });
        }
        if (prev && !(prev.cut === false && q.cut) && Math.hypot(x - prev.x, z - prev.z) < 85) tops.forEach((t, k) => wire(prev.tops[k], t, Math.hypot(x - prev.x, z - prev.z) * 0.03));
        prev = { x, z, tops, cut: q.trap ? q.cut : undefined };
      }
      const hill = f0 === m.from, to = hill ? nets : root, post = cyl(0.2, 0.3, 1, 8).translate(0, 0.5, 0), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      to.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x1c1a1a })));
      inst(post, new THREE.MeshLambertMaterial({ color: 0xa9a49a }), poles, { to }); inst(unit, new THREE.MeshLambertMaterial({ color: 0x6b5a48 }), arms, { cast: false, to });
      if (hill) inst(post, swept(new THREE.MeshLambertMaterial({ color: 0x2a2522 }), true), poles.map((o) => ({ ...o, sy: o.sy * (0.35 + frac(o.x) * 0.6), rx: (frac(o.x * 7) - 0.5) * 0.9, rz: (frac(o.z * 7) - 0.5) * 0.9 })), { to: ruins }); // tortos e queimados
    }
    for (let s = m.from * L; s < def.baile.from * L; s += 13) {
      const p = track.pointAt(s), v = frac(Math.sin(s) * 437.5);
      const sg = v < 0.5 ? -1 : 1, o = sg * (track.edgeAt(p.idx) + 0.3), x = p.x + p.nx * o, z = p.z + p.nz * o;
      if (!track.branchAt(x, z, 2)) for (let q = 0; q < 4; q++) junk.push({ x: x + Math.sin(s + q * 2) * 0.9, z: z + Math.cos(s * 2 + q) * 0.9, y: gy(x, z) - 0.05, yaw: s + q, rz: (v - 0.5) * 0.6, sx: 0.5 + frac(v * 7 + q * 0.3), sy: 0.25 + frac(v * 3 + q * 0.4) * 0.7, sz: 0.5 + frac(v * 11 + q * 0.2) * 0.7, c: pick([0x7a5a3c, 0x9a9184, 0xa8573a, 0x4a4a4a, 0x2f6f9a, 0xc9b898], frac(v * 19 + q * 0.17)) });
    }
    inst(unit, new THREE.MeshLambertMaterial(), junk, { cast: false, detail: 220 });
  }
  let state = '', quiet = false; // quiet: acabou de cair algo grande, a cidade para 15 s
  const cell = new Map(), ck = (x, z) => Math.floor(x / 30) * 1000 + Math.floor(z / 30); for (const b of city.buildings) for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const k = ck(b.x + i * 30, b.z + j * 30); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(b); }
  const inside = (x, z) => (cell.get(ck(x, z)) || []).some((b) => { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), n = Math.sin(b.yaw); return Math.abs(dx * c + dz * n) < b.w / 2 + 1 && Math.abs(-dx * n + dz * c) < b.depth / 2 + 1; });
  const sites = fast ? [] : buildSites(track).map((s) => [s.bx, s.bz, 5]).concat(bigSites(track).map((s) => [s.x, s.z, 45]), def.blocks.map((b) => [b.at[0], b.at[1], 12]));
  const life = fast ? null : buildRioLife(track, root, { low, blocked: (x, z) => inside(x, z) || !!track.branchAt(x, z, 2) || T.waterAt(x, z) || (ruins.visible && inFavela(x, z)) || sites.some((s) => Math.hypot(s[0] - x, s[1] - z) < s[2]) });
  return {
    charred, life,
    /** Palmeira ou poste quebrado por um carro (índice em scenery.props); sem índice, tudo volta. */
    hideProp(idx) { for (const o of slots.get(idx) || []) { o.mesh.setMatrixAt(o.slot, ZERO_M); o.mesh.instanceMatrix.needsUpdate = true; } },
    restoreProps() { for (const l of slots.values()) for (const o of l) { o.mesh.setMatrixAt(o.slot, o.m); o.mesh.instanceMatrix.needsUpdate = true; } },
    /** Estruturas já derrubadas (índices de def.bigActions): abre os portões e, na laje, troca a festa pelas ruínas. */
    setDown(down) {
      const key = down.join(); if (key === state) return; state = key; quiet = true;
      gates.forEach((g, i) => { g.visible = !down.includes(i); });
      for (const m of arrows) m.visible = !m.userData.off.some((i) => down.includes(i));
      const over = down.includes(bz.action); if (over !== ruins.visible) { blastT = null; fired = 0; blastR.value = 0; favela.visible = true; }
      party.visible = nets.visible = !over; ruins.visible = over;
    },
    update(t, cars) {
      if (tram) { const u = tram.userData, o = 96 * Math.sin(t * 0.055); tram.position.x = u.x + u.dx * o; tram.position.z = u.z + u.dz * o; }
      const k = 0.5 - 0.5 * Math.cos(t * 0.06); gondola.position.lerpVectors(A, B, k); gondola.position.y -= Math.sin(Math.PI * k) * 14;
      if (party.visible && bz.lights) { beams.forEach((m, i) => m.rotation.set(Math.sin(t * 1.3 + i * 2) * 0.55, 0, Math.cos(t * 1.1 + i) * 0.5)); party.userData.pool.opacity = 0.3 + 0.35 * Math.max(0, Math.sin(t * 13.6)); }
      doom(t, cars);
      life?.update(t, cars, quiet); quiet = false; streets.update(t);
      for (const m of arrows) pulseArrow(m, t);
    },
  };
}
