// Kit de ruas reais (2.0, onda 3): desenha o que sim/streetkit.js define na pista.
//  - ruas (def.streets) onde a rota nao passa: asfalto gasto, terra com trilhas de pneu ou cascalho, apoiadas no relevo;
//  - acostamento com mascara de ruido (terra que entra no capim aos poucos, sem borda reta), na rota e nas ruas;
//  - trilhas de pneu nas lavouras invadidas (trechos `unmarked` da rota);
//  - bloqueios (def.blocks): obra, trator tombado, porteira fechada, arvore caida, carga derramada, carroca tombada,
//    cones e cavaletes, carros atravessados; placas de seta (def.signs e a placa de cada bloqueio com `arrow`);
//  - cercas de arame e postes com fios ao longo das ruas.
// Tudo estatico: uma malha com cor por vertice para os bloqueios e placas, instancias para cercas e postes.
import * as THREE from 'three';
import { weld } from './tiles.js';
import { desertGravelTexture } from './desert.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '/sim/rng.js';
import { streetLines } from '/sim/streetkit.js';
import { asphaltTexture, sidewalkTexture } from './textures.js';
import { colored } from './colored.js';
import { busModel } from './rio.js';
import { arrowGeo } from './arrows.js';
import { bigSites } from '/sim/bigactions.js';

// ------------------------------------------------------------------ texturas
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function toTex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const cache = {};
const once = (k, fn) => cache[k] || (cache[k] = fn());
// ruido de valor 2D periodico (para as texturas emendarem sem costura)
function noise2(rng, w, h, cell) {
  const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell), g = new Float32Array(gw * gh).map(() => rng());
  const sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = x / cell, fy = y / cell, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
    const v = (i, j) => g[(((j % gh) + gh) % gh) * gw + (((i % gw) + gw) % gw)];
    return (v(x0, y0) * (1 - tx) + v(x0 + 1, y0) * tx) * (1 - ty) + (v(x0, y0 + 1) * (1 - tx) + v(x0 + 1, y0 + 1) * tx) * ty;
  };
}

/** Estrada de terra batida: duas trilhas de pneu mais escuras e lisas, capim ralo no meio e nas bordas, pedrinhas. u = largura. */
export const dirtRoadTexture = () => once('dirtRoad', () => {
  const W = 256, H = 512, rng = makeRng(911);
  const [c, g] = canvas(W, H);
  const img = g.createImageData(W, H), d = img.data;
  const n1 = noise2(rng, W, H, 32), n2 = noise2(rng, W, H, 8);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // u = x / W, repete a cada 12,8 u; centro da estrada em u = 0 (x = 0 e x = W); trilhas em u ~ +-0,27
    const u = x / W, du = Math.min(u, 1 - u); // distancia ao centro (0..0,5)
    const rut = Math.exp(-(((du - 0.27) / 0.075) ** 2));
    const mid = Math.exp(-((du / 0.06) ** 2)); // capim do meio
    const a = n1(x, y), b = n2(x, y);
    let r = 150 + a * 40 + b * 18, gg = 112 + a * 30 + b * 14, bb = 76 + a * 22 + b * 10;
    r -= rut * 32; gg -= rut * 26; bb -= rut * 18; // trilha mais escura e compactada
    const grass = Math.max(0, mid * (0.6 + a * 0.6) - 0.25) * 1.4;
    r += (96 - r) * grass; gg += (118 - gg) * grass; bb += (52 - bb) * grass;
    const i = (y * W + x) * 4;
    d[i] = r; d[i + 1] = gg; d[i + 2] = bb; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (let k = 0; k < 900; k++) { // pedrinhas
    const v = 120 + rng() * 90;
    g.fillStyle = `rgb(${v | 0},${(v * 0.92) | 0},${(v * 0.8) | 0})`;
    g.fillRect(rng() * W, rng() * H, 1 + rng() * 2.2, 1 + rng() * 2);
  }
  return toTex(c);
});

/** Asfalto rural gasto: cinza com manchas, remendos escuros e fissuras. */
export const ruralAsphaltTexture = () => once('ruralAsphalt', () => {
  const W = 256, H = 512, rng = makeRng(913);
  const [c, g] = canvas(W, H);
  const img = g.createImageData(W, H), d = img.data;
  const n1 = noise2(rng, W, H, 48), n2 = noise2(rng, W, H, 6);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = n1(x, y), b = n2(x, y), u = x / W, du = Math.min(u, 1 - u);
    const wheel = Math.exp(-(((du - 0.2) / 0.08) ** 2)) * 10; // faixa mais clara onde os pneus passam
    const v = 78 + a * 26 + b * 16 + wheel;
    const i = (y * W + x) * 4;
    d[i] = v; d[i + 1] = v; d[i + 2] = v + 4; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (let k = 0; k < 4; k++) { // remendos (so um pouco mais escuros, bordas suaves)
    const x = rng() * W, y = rng() * H, w = 30 + rng() * 60, h = 20 + rng() * 60;
    const gr = g.createRadialGradient(x + w / 2, y + h / 2, 2, x + w / 2, y + h / 2, Math.max(w, h) * 0.6);
    gr.addColorStop(0, 'rgba(50,52,56,0.22)'); gr.addColorStop(1, 'rgba(50,52,56,0)');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  }
  g.strokeStyle = 'rgba(30,30,32,0.35)'; g.lineWidth = 1;
  for (let k = 0; k < 10; k++) { // fissuras
    let x = rng() * W, y = rng() * H;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 6; s++) { x += (rng() - 0.5) * 18; y += 4 + rng() * 12; g.lineTo(x, y); }
    g.stroke();
  }
  return toTex(c);
});

/** Faixa de acostamento: terra que vira capim. Alfa cai de 1 (u = 0, borda da estrada) a 0 (u = 1) com ruido, sem linha reta. */
const shoulderTexture = () => once('shoulder', () => {
  const W = 128, H = 512, rng = makeRng(917);
  const [c, g] = canvas(W, H);
  const img = g.createImageData(W, H), d = img.data;
  const n1 = noise2(rng, W, H, 24), n2 = noise2(rng, W, H, 6);
  const sm = (e0, e1, t) => { const k = Math.max(0, Math.min(1, (t - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / (W - 1), a = n1(x, y), b = n2(x, y);
    const edge = 0.32 + (a - 0.5) * 0.55 + (b - 0.5) * 0.18; // onde a terra acaba (muda ao longo)
    const al = 1 - sm(edge - 0.18, edge + 0.12, u);
    const i = (y * W + x) * 4;
    d[i] = 128 + a * 30; d[i + 1] = 104 + a * 22; d[i + 2] = 70 + a * 14;
    d[i + 3] = Math.max(0, Math.min(255, al * 255 * (0.82 + b * 0.18)));
  }
  g.putImageData(img, 0, 0);
  return toTex(c);
});

/** Trilha de pneus na lavoura: duas faixas de terra amassada, bordas desfiadas. u atravessa a trilha. */
const rutsTexture = () => once('ruts', () => {
  const W = 128, H = 256, rng = makeRng(919);
  const [c, g] = canvas(W, H);
  const img = g.createImageData(W, H), d = img.data;
  const n1 = noise2(rng, W, H, 16), n2 = noise2(rng, W, H, 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / (W - 1), a = n1(x, y), b = n2(x, y);
    const k = Math.max(Math.exp(-(((u - 0.22) / 0.09) ** 2)), Math.exp(-(((u - 0.78) / 0.09) ** 2)));
    const al = Math.max(0, k * (0.75 + a * 0.5) - 0.25 + (b - 0.5) * 0.3);
    const i = (y * W + x) * 4;
    d[i] = 92 + a * 20; d[i + 1] = 70 + a * 14; d[i + 2] = 46 + a * 10; d[i + 3] = Math.min(255, al * 255);
  }
  g.putImageData(img, 0, 0);
  return toTex(c);
});

/** Materiais da estrada da pista (render/world.js) nas pistas com ruas reais. */
export function streetRoadMaterials() {
  return {
    dirt: new THREE.MeshStandardMaterial({ map: dirtRoadTexture(), roughness: 1, side: THREE.DoubleSide }),
    asphalt: new THREE.MeshStandardMaterial({ map: ruralAsphaltTexture(), roughness: 0.9, side: THREE.DoubleSide }),
    verge: new THREE.MeshStandardMaterial({ map: dirtRoadTexture(), color: 0x9c9868, roughness: 1, side: THREE.DoubleSide }), // terra com capim (o acostamento com ruido cobre a emenda)
  };
}

// ------------------------------------------------------------------ pecas (cor por vertice; local: x atravessa, z para quem chega)
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
const P = (geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const g = colored(geo, hex);
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  return g.translate(x, y, z);
};
/** Junta pecas e aplica uma pose local (para montar objetos compostos). */
const group = (parts, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const g = mergeGeometries(parts);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  return g.translate(x, y, z);
};

function sawhorse(x, z, len = 2.6, yaw = 0) {
  const parts = [];
  for (const s of [-1, 1]) for (const t of [-1, 1]) parts.push(P(box(0.08, 1.15, 0.08), 0x6b5a48, s * (len / 2 - 0.25), 0.55, t * 0.22, t * 0.28, 0, 0));
  const n = 6;
  for (let k = 0; k < n; k++) parts.push(P(box(len / n, 0.32, 0.06), k % 2 ? 0xffffff : 0xd8261c, -len / 2 + (k + 0.5) * (len / n), 1.0, 0.0));
  for (let k = 0; k < n; k++) parts.push(P(box(len / n, 0.22, 0.06), k % 2 ? 0xd8261c : 0xffffff, -len / 2 + (k + 0.5) * (len / n), 0.5, 0.0));
  return group(parts, x, 0, z, 0, yaw, 0);
}
function cone(x, z) {
  return group([P(box(0.62, 0.06, 0.62), 0x1d1d1f, 0, 0.03, 0), P(cyl(0.05, 0.3, 0.78, 8), 0xff6a14, 0, 0.45, 0), P(cyl(0.16, 0.21, 0.14, 8), 0xf4f4f4, 0, 0.5, 0)], x, 0, z);
}
function jersey(x, z, len = 3) {
  const parts = [P(box(len, 0.55, 0.62), 0xbab6ad, 0, 0.28, 0), P(box(len, 0.5, 0.34), 0xc4c0b6, 0, 0.8, 0)];
  for (let k = 0; k < 4; k++) parts.push(P(box(len / 8, 0.32, 0.02), 0xd8261c, -len / 2 + (k * 2 + 0.5) * (len / 8), 0.8, 0.18));
  for (let k = 0; k < 4; k++) parts.push(P(box(len / 8, 0.32, 0.02), 0xffffff, -len / 2 + (k * 2 + 1.5) * (len / 8), 0.8, 0.18));
  return group(parts, x, 0, z);
}
/** Placa de seta avulsa em todas as pistas: o tamanho vem daqui (a camera da TV fica alta e longe), a posicao do mapa. */
const SIGN_SCALE = 2.2;
/** Placa de seta (1.5.0): painel escuro de moldura branca com a mesma seta laranja da rota (dir +1 = direita de quem chega). */
export function arrowBoard(x, z, dir, { w = 7, h = 2.4, y = 1.6, posts = true } = {}) {
  const parts = [P(box(w + 0.3, h + 0.3, 0.1), 0xf4f4f0, 0, y + h / 2, -0.03), P(box(w, h, 0.12), 0x1d1d1f, 0, y + h / 2, 0)];
  if (posts) for (const s of [-1, 1]) parts.push(P(box(0.14, y + h, 0.14), 0x8a8f96, s * w * 0.35, (y + h) / 2, -0.12));
  const a = arrowGeo().clone().scale(w / 16.5, h / 11.5, 0.12);
  parts.push((dir < 0 ? a.rotateY(Math.PI) : a).translate(w * 0.01 * dir, y + h / 2, 0.08));
  return group(parts, x, 0, z);
}
/** Placa de aviso de curva: a mesma, menor. */
const turnSign = (dir) => [arrowBoard(0, 0, dir, { w: 3.6, h: 2.1, y: 1.6 })];
function tractorGeo() {
  const red = 0x2f7d32, dark = 0x1b1b1d, rim = 0xe8c23a;
  return mergeGeometries([
    P(box(3.2, 1.2, 1.3), red, 0.9, 1.5, 0), P(box(0.2, 1.0, 1.2), 0x333333, 2.55, 1.45, 0), P(box(1.8, 0.5, 1.8), red, -0.9, 1.1, 0),
    P(box(1.8, 0.2, 2.0), red, -0.9, 3.65, 0), P(cyl(0.09, 0.09, 1.4), 0x2b2b2b, 1.8, 2.6, 0.4),
    ...[[-1.75, 0.9], [-0.05, 0.9], [-1.75, -0.9], [-0.05, -0.9]].map(([x, z]) => P(box(0.12, 2.3, 0.12), dark, x, 2.4, z)),
    ...[1.25, -1.25].flatMap((z) => [P(cyl(1.35, 1.35, 0.7, 14), dark, -1.1, 1.35, z, Math.PI / 2), P(cyl(0.7, 0.7, 0.74, 10), rim, -1.1, 1.35, z, Math.PI / 2)]),
    ...[0.85, -0.85].flatMap((z) => [P(cyl(0.7, 0.7, 0.45, 12), dark, 1.8, 0.7, z, Math.PI / 2), P(cyl(0.38, 0.38, 0.48, 10), rim, 1.8, 0.7, z, Math.PI / 2)]),
  ]);
}
function carGeo(hex) {
  return mergeGeometries([
    P(box(4.2, 0.8, 1.8), hex, 0, 0.75, 0), P(box(2.3, 0.7, 1.6), hex, -0.2, 1.5, 0), P(box(2.1, 0.55, 1.62), 0x9cc4d8, -0.2, 1.5, 0),
    ...[[1.35, 0.85], [1.35, -0.85], [-1.35, 0.85], [-1.35, -0.85]].map(([x, z]) => P(cyl(0.38, 0.38, 0.3, 10), 0x18181a, x, 0.38, z, Math.PI / 2)),
    P(box(0.06, 0.25, 1.4), 0xf2f2e8, 2.12, 0.85, 0), P(box(0.06, 0.2, 1.4), 0xc0392b, -2.12, 0.85, 0),
  ]);
}
const bale = (x, z, y = 0.9, ry = 0, rz = Math.PI / 2) => P(cyl(0.9, 0.9, 1.4, 12), 0xd6b25a, x, y, z, 0, ry, rz);
const sqBale = (x, y, z, ry = 0) => P(box(1.2, 0.5, 0.55), 0xdcbd6a, x, y, z, 0, ry, 0);
const crate = (x, y, z, ry = 0) => P(box(1.1, 1.0, 1.1), 0x9c7448, x, y, z, 0, ry, 0);

/** Pecas de cada tipo de bloqueio (local: x atravessa a rua, -z = sentido de quem chega; o carro vem de +z). */
function blockParts(b, rng) {
  const hw = b.hw ?? 8, W = hw + 3, dir = b.arrow === 'R' ? 1 : b.arrow === 'L' ? -1 : 0, out = [];
  const board = () => { if (dir) out.push(arrowBoard(-dir * hw * 0.25, 4.5, dir)); };
  if (b.kind === 'works') {
    for (let x = -W + 1.5; x <= W - 1.5; x += 3.05) out.push(jersey(x, 0));
    for (const x of [-hw * 0.55, hw * 0.55]) out.push(sawhorse(x, 3));
    for (let k = 0; k < 9; k++) out.push(cone(dir * (-hw + 1 + k * 1.1), 6 + k * 3.2)); // taper empurrando para o lado da curva
    out.push(arrowBoard(0, 1.2, dir, { y: 1.3 }));
    // escavadeira e monte de terra atras da barreira
    out.push(group([P(box(3.2, 1.3, 2.4), 0xf2b51a, 0, 1.4, 0), P(box(1.4, 1.5, 1.6), 0xf2b51a, -0.6, 2.8, 0.3), P(box(1.2, 1.1, 1.4), 0x9cc4d8, -0.6, 2.85, 0.32),
      P(box(3.8, 0.8, 0.7), 0x2a2a2c, 0, 0.4, 1.0), P(box(3.8, 0.8, 0.7), 0x2a2a2c, 0, 0.4, -1.0),
      P(box(3.4, 0.4, 0.4), 0xf2b51a, 2.4, 3.2, 0, 0, 0, 0.6), P(box(2.6, 0.35, 0.35), 0xf2b51a, 4.1, 2.6, 0, 0, 0, -0.9), P(box(0.9, 0.8, 1.0), 0x3a3a3c, 4.7, 1.3, 0)], hw * 0.3, 0, -9, 0, 0.6, 0));
    out.push(P(new THREE.IcosahedronGeometry(3.2, 1).scale(1.4, 0.55, 1), 0x8a6440, -hw * 0.4, 0.4, -7));
    out.push(P(box(5, 0.05, 3), 0x3a2c22, 0, 0.03, -3)); // buraco aberto (mancha escura)
  } else if (b.kind === 'bus') { // onibus atravessado na avenida, com o transito parado atras dele
    out.push(group([busModel()], -hw * 0.2, 0, -1, 0, 0.12, 0), group([carGeo(0xffc928)], hw * 0.62, 0, 2.5, 0, 0.9, 0));
    for (let k = 0; k < 7; k++) out.push(cone(-hw + 1 + k * 3.9, 7));
    board();
  } else if (b.kind === 'jam') { // fila de carros parados, buzinando, sem ninguem conseguir passar
    const cores = [0xf2f2ee, 0xffc928, 0x23272d, 0xa8231d, 0x27508c, 0xb9bec4];
    for (let r = 0; r < 4; r++) for (let x = -hw + 2; x <= hw - 1; x += 3.6) out.push(group([carGeo(cores[Math.floor(rng() * 6)])], x + rng() * 0.5, 0, -r * 6 - rng(), 0, Math.PI / 2 + (rng() - 0.5) * 0.3, 0));
    for (const x of [-hw * 0.6, 0, hw * 0.6]) out.push(sawhorse(x, 4.5));
    board();
  } else if (b.kind === 'tractor') {
    out.push(group([tractorGeo().scale(1.5, 1.5, 1.5)], 0.5, 1.9, -1, Math.PI / 2, 0.5, 0)); // tombado de lado (trator grande de lavoura)
    out.push(P(new THREE.IcosahedronGeometry(2.2, 1).scale(1.6, 0.35, 1.1), 0x6e4e30, -hw * 0.5, 0.2, 1.5)); // terra que veio junto
    for (let k = 0; k < 4; k++) out.push(bale(-hw + 2 + rng() * hw * 2 - 2, -3 + rng() * 6, 0.9, rng() * 3));
    out.push(sawhorse(dir * hw * 0.6, 5));
    board();
  } else if (b.kind === 'gate') {
    const wood = 0x9a7650, post = 0x6e5236;
    for (const s of [-1, 1]) out.push(P(cyl(0.3, 0.34, 2.6, 8), post, s * (hw + 0.6), 1.3, 0));
    for (const s of [-1, 1]) { // duas folhas fechadas
      const x0 = s * (hw + 0.4), x1 = 0;
      const cx = (x0 + x1) / 2, len = Math.abs(x1 - x0);
      for (const y of [0.5, 0.9, 1.3, 1.7]) out.push(P(box(len, 0.16, 0.1), wood, cx, y, 0));
      out.push(P(box(0.16, 1.5, 0.12), wood, s * 0.15, 1.1, 0));
      out.push(P(box(Math.hypot(len, 1.2), 0.14, 0.1), wood, cx, 1.1, 0.02, 0, 0, s * Math.atan2(1.2, len)));
    }
    out.push(P(box(0.35, 0.3, 0.2), 0x2b2b2d, 0, 1.15, 0.12)); // cadeado e corrente
    for (const s of [-1, 1]) for (let x = hw + 3.6; x < hw + 30; x += 3) { // cerca de cada lado
      out.push(P(cyl(0.12, 0.14, 1.7, 6), post, s * x, 0.85, 0));
      for (const y of [0.6, 1.2]) out.push(P(box(3, 0.12, 0.08), wood, s * (x - 1.5), y, 0));
    }
    board();
  } else if (b.kind === 'tree') {
    const len = 2 * hw + 12;
    out.push(group([P(cyl(0.65, 0.95, len, 9), 0x5a3d22, 0, 0, 0, 0, 0, Math.PI / 2),
      P(cyl(2.3, 2.3, 0.6, 10), 0x5b4630, -len / 2 - 0.2, 0.8, 0, 0, 0, Math.PI / 2), // raizes com terra
      P(new THREE.IcosahedronGeometry(1.4, 0).scale(0.6, 1.2, 1.2), 0x6e5236, -len / 2 - 0.4, 0.6, 0),
      ...[0, 1, 2, 3, 4].map((k) => P(new THREE.IcosahedronGeometry(2.4 + (k % 2) * 0.8, 1), [0x3f7d2c, 0x4f8f33, 0x376f27][k % 3], len / 2 - 1 + k * 1.4, 1.2 + (k % 2), (k - 2) * 1.6)),
      P(cyl(0.2, 0.3, 4, 6), 0x5a3d22, len * 0.15, 1.1, 1.2, 0.9, 0, 0.3), P(cyl(0.2, 0.3, 4, 6), 0x5a3d22, len * 0.3, 1.2, -1.3, -0.9, 0, -0.2)], 0, 0.85, 0, 0, 0.18, 0));
    out.push(P(cyl(0.95, 1.1, 1.0, 9), 0x6b4a2a, -hw - 7, 0.5, -3)); // toco
    board();
  } else if (b.kind === 'spill') {
    out.push(group([P(box(6.5, 2.2, 2.4), 0xd9d2c0, -1.2, 0, 0), P(box(2.2, 2.0, 2.4), 0x2f5fa8, 3.3, -0.1, 0), P(box(0.1, 1.0, 2.0), 0x9cc4d8, 4.42, 0.3, 0),
      ...[[-3.4], [-0.8], [3.3]].flatMap(([x]) => [P(cyl(0.55, 0.55, 0.4, 10), 0x18181a, x, -1.3, 1.1, Math.PI / 2), P(cyl(0.55, 0.55, 0.4, 10), 0x18181a, x, -1.3, -1.1, Math.PI / 2)])],
    0, 1.2, -1.5, Math.PI / 2, 0.25, 0).scale(1.35, 1.35, 1.35)); // caminhao de feno tombado de lado
    for (let k = 0; k < 9; k++) out.push(bale(-hw + 1 + rng() * (hw * 2 - 2), 1 + rng() * 9, 0.9, rng() * 3));
    for (let k = 0; k < 4; k++) out.push(crate(-hw * 0.6 + rng() * hw * 1.2, 0.5, -4 + rng() * 2, rng()));
    board();
  } else if (b.kind === 'wagon') {
    out.push(group([P(box(5.4, 0.3, 2.6), 0x8a6a44, 0, 0, 0), P(box(5.4, 0.9, 0.12), 0x8a6a44, 0, 0.5, 1.25), P(box(0.12, 0.9, 2.6), 0x8a6a44, 2.65, 0.5, 0),
      ...[[-1.8, 1.4], [-1.8, -1.4], [1.8, 1.4], [1.8, -1.4]].map(([x, z]) => P(cyl(0.7, 0.7, 0.2, 12), 0x5a4128, x, -0.3, z, Math.PI / 2)),
      P(box(3.2, 0.12, 0.12), 0x6b5236, 4.2, -0.2, 0)], -0.5, 1.4, -1.5, 0.9, 0.3, 0)); // carroca tombada
    for (let k = 0; k < 18; k++) out.push(sqBale(-hw + 1 + rng() * (hw * 2 - 2), 0.25 + (k % 3 === 0 ? 0.5 : 0), -2 + rng() * 10, rng() * 3));
    board();
  } else if (b.kind === 'market') { // feira: barracas com toldo listrado atravessando a rua, bancas de fruta e caixotes
    const stripes = [[0xc0392b, 0xf4efe4], [0x2f6fb0, 0xf4efe4], [0x2f8f4a, 0xf2d24a], [0xe08a1e, 0xf4efe4]];
    const fruit = [0xd8402a, 0xf2a71e, 0x6fae3a, 0xe8d24a, 0x8e3a8a];
    const n = Math.max(3, Math.round((2 * W) / 6.2)), step = (2 * W) / n;
    for (let k = 0; k < n; k++) {
      const x = -W + step * (k + 0.5), [c0, c1] = stripes[k % 4], parts = [];
      for (const [px, pz] of [[-2.6, -1.6], [2.6, -1.6], [-2.6, 1.6], [2.6, 1.6]]) parts.push(P(cyl(0.08, 0.08, 2.6, 6), 0x7a7a7e, px, 1.3, pz));
      for (let s = 0; s < 6; s++) parts.push(P(box(0.92, 0.12, 3.8), s % 2 ? c1 : c0, -2.3 + s * 0.92, 2.75, 0.1, 0.16, 0, 0)); // toldo listrado
      parts.push(P(box(5.2, 0.12, 1.6), 0xb08a5a, 0, 0.95, 0.6), P(box(5.0, 0.85, 0.1), 0xf4efe4, 0, 0.5, 1.38)); // banca e saia
      for (let f = 0; f < 6; f++) parts.push(P(box(0.75, 0.32, 0.6), fruit[(k + f) % 5], -2.0 + f * 0.8, 1.17, 0.55));
      out.push(group(parts, x, 0, 0, 0, (rng() - 0.5) * 0.25, 0));
    }
    for (let k = 0; k < 10; k++) out.push(crate(-W + 1 + rng() * (2 * W - 2), 0.5, 2.5 + rng() * 5, rng() * 3));
    for (let k = 0; k < 5; k++) out.push(crate(-W + 1 + rng() * (2 * W - 2), 1.5, 2.5 + rng() * 4, rng() * 3));
    out.push(group([carGeo(0x6e8fa8)], dir * hw * 0.55, 0, -8, 0, 0.3, 0)); // picape do feirante
    board();
  } else if (b.kind === 'moving') { // caminhao de mudanca tombado, com moveis e caixas pela rua
    out.push(group([P(box(6.8, 3.4, 2.8), 0xeeeeea, -1.4, 0, 0), P(box(6.9, 0.5, 2.85), 0x2f6fb0, -1.4, 1.0, 0), P(box(2.4, 2.4, 2.8), 0x2f6fb0, 3.4, -0.5, 0), P(box(0.1, 1.1, 2.3), 0x9cc4d8, 4.62, 0.1, 0),
      ...[[-3.6], [-1.2], [3.4]].flatMap(([x]) => [P(cyl(0.6, 0.6, 0.45, 10), 0x18181a, x, -1.75, 1.2, Math.PI / 2), P(cyl(0.6, 0.6, 0.45, 10), 0x18181a, x, -1.75, -1.2, Math.PI / 2)])],
    0, 1.4, -2, Math.PI / 2, 0.3, 0).scale(1.3, 1.3, 1.3));
    const furniture = [
      () => [P(box(2.4, 0.5, 1.0), 0x7a3b2e, 0, 0.45, 0), P(box(2.4, 0.8, 0.3), 0x7a3b2e, 0, 0.9, -0.4), P(box(0.3, 0.6, 1.0), 0x6a3226, 1.2, 0.6, 0), P(box(0.3, 0.6, 1.0), 0x6a3226, -1.2, 0.6, 0)], // sofa
      () => [P(box(1.3, 2.2, 0.6), 0x9c7448, 0, 1.1, 0), P(box(0.05, 2.0, 0.02), 0x5a4128, 0, 1.1, 0.31)], // armario em pe
      () => [P(box(2.0, 0.25, 1.5), 0xe8e4f0, 0, 0.13, 0)], // colchao
      () => [P(box(1.4, 0.08, 0.9), 0x8a6a44, 0, 0.75, 0), ...[[-0.6, -0.35], [0.6, -0.35], [-0.6, 0.35], [0.6, 0.35]].map(([x, z]) => P(box(0.08, 0.72, 0.08), 0x6b5236, x, 0.36, z))], // mesa
    ];
    for (let k = 0; k < 7; k++) out.push(group(furniture[k % 4](), -hw + 1.5 + rng() * (2 * hw - 3), 0, 1 + rng() * 9, rng() < 0.3 ? Math.PI / 2 : 0, rng() * 6.28, 0));
    for (let k = 0; k < 14; k++) out.push(P(box(0.8, 0.6, 0.7), 0xc49a5c, -hw + 1 + rng() * (2 * hw - 2), 0.3 + (k % 4 === 0 ? 0.6 : 0), -1 + rng() * 11, 0, rng() * 3, 0)); // caixas de papelao
    board();
  } else if (b.kind === 'slide') { // deslizamento de encosta: lama, pedras, uma arvore arrastada e a placa de desvio
    out.push(P(new THREE.IcosahedronGeometry(4.2, 1).scale(W / 3.6, 0.55, 1.3), 0x6e5236, 0, 0.6, 0)); // lingua de lama
    out.push(P(new THREE.IcosahedronGeometry(3, 1).scale(W / 4, 0.5, 1.1), 0x7d6040, dir * hw * 0.3, 1.2, -3));
    for (let k = 0; k < 14; k++) {
      const r = 0.7 + rng() * 1.5;
      out.push(P(new THREE.IcosahedronGeometry(r, 0), [0x8a8580, 0x6f6a66, 0x9b958c][k % 3], -W + 1 + rng() * (2 * W - 2), r * 0.6 + 0.6, -4 + rng() * 8, rng() * 3, rng() * 3, rng() * 3));
    }
    out.push(group([P(cyl(0.45, 0.7, 2 * hw, 8), 0x5a3d22, 0, 0, 0, 0, 0, Math.PI / 2),
      ...[0, 1, 2].map((k) => P(new THREE.IcosahedronGeometry(2 + k * 0.5, 1), [0x3f6d2c, 0x4f7f33, 0x2f5f27][k], hw - 1 + k * 1.3, 1, (k - 1) * 1.5))], -1, 2.2, 1.5, 0, 0.35, 0.12)); // arvore arrastada
    for (let k = 0; k < 5; k++) out.push(cone(-hw + 1.5 + k * hw * 0.45, 7));
    board();
  } else if (b.kind === 'snowbank') { // estrada fechada pela neve: monte de neve de borda a borda e o removedor atolado nele
    out.push(P(new THREE.IcosahedronGeometry(4.5, 1).scale(W / 3.8, 0.6, 1.4), 0xf2f6fa, 0, 0.9, 0));
    out.push(P(new THREE.IcosahedronGeometry(3, 1).scale(W / 5, 0.55, 1.2), 0xe6eef6, -dir * hw * 0.4, 1.6, -3));
    out.push(group([P(box(4.6, 2.2, 2.4), 0xe8731e, 0, 1.6, 0), P(box(1.8, 1.6, 2.3), 0xe8731e, 1.6, 3.4, 0), P(box(1.7, 1.0, 2.32), 0x9cc4d8, 1.6, 3.5, 0),
      P(box(0.4, 1.6, 3.6), 0xf2c230, 3.3, 1.0, 0, 0, 0, -0.25), P(box(0.3, 0.4, 0.4), 0xf2c230, 1.0, 4.4, 0),
      ...[[-1.4, 1.25], [-1.4, -1.25], [1.6, 1.25], [1.6, -1.25]].map(([x, z]) => P(cyl(0.75, 0.75, 0.5, 12), 0x18181a, x, 0.75, z, Math.PI / 2))],
    dir * hw * 0.35, 0, 3.5, 0, dir * 0.6 + Math.PI / 2, 0.08)); // removedor de neve atolado, de lado
    for (let k = 0; k < 5; k++) out.push(cone(-hw + 1.5 + k * hw * 0.45, 7.5));
    board();
  } else if (b.kind === 'cars') {
    out.push(group([carGeo(0xc0392b)], -hw * 0.45, 0, 0, 0, 0.15, 0), group([carGeo(0xe8e2d0)], hw * 0.5, 0, -1.5, 0, -0.2, 0));
    for (let k = 0; k < 5; k++) out.push(cone(-hw + 2 + k * hw * 0.45, 4));
  } else if (b.kind === 'herd' || b.kind === 'combine') { // manada e colheitadeira da Fazenda: render/fazendaLife.js
  } else { // cones e cavaletes (rua lateral fechada)
    for (const x of [-hw * 0.5, hw * 0.5]) out.push(sawhorse(x, 0));
    for (let x = -hw + 0.8; x <= hw - 0.8; x += 2.1) out.push(cone(x, 2.4));
  }
  return out;
}

/** Modelos das construcoes miudas (def.decor): frente em +z local (para a rua). `lite`: a versao de longe, com cilindros de menos lados e sem as nervuras do zinco. */
function decorGeo(kind, lite = false) {
  const sides = (n) => (lite ? Math.ceil(n / 2) : n);
  const wood = 0x8a6a46, dark = 0x5e4630;
  if (kind === 'shed') { // galpao aberto: esteios, telhado de zinco caido para tras, parede do fundo, fardos e lenha dentro
    const parts = [];
    for (const x of [-5, 0, 5]) for (const z of [-3, 3]) parts.push(P(box(0.35, z > 0 ? 4.2 : 3.4, 0.35), dark, x, z > 0 ? 2.1 : 1.7, z));
    parts.push(P(box(11.6, 0.18, 7.8), 0x8f979e, 0, 3.85, 0, -0.11, 0, 0)); // zinco
    for (let k = 0; k < 10 && !lite; k++) parts.push(P(box(0.08, 0.06, 7.8), 0x737b82, -5.4 + k * 1.2, 3.95, 0, -0.11, 0, 0));
    parts.push(P(box(10.4, 3.2, 0.2), 0x9a7650, 0, 1.6, -3.1)); // parede do fundo
    parts.push(P(cyl(0.9, 0.9, 1.4, sides(12)), 0xd6b25a, -2.5, 0.9, -1, 0, 0, Math.PI / 2), P(cyl(0.9, 0.9, 1.4, sides(12)), 0xd6b25a, -2.5, 2.5, -1.2, 0, 0, Math.PI / 2));
    parts.push(P(box(2.6, 1.1, 1.6), 0x3a6fb0, 2.6, 0.55, -1.2)); // caixa de ferramentas / maquina
    return mergeGeometries(parts);
  }
  if (kind === 'shack') { // casebre caiado com telha, porta, janela azul e varanda
    const parts = [
      P(box(7, 3, 5.6), 0xefe8da, 0, 1.5, 0), P(box(7.1, 0.35, 5.7), 0xb8a888, 0, 0.17, 0),
      P(box(7.8, 0.22, 3.4), 0xb5532f, 0, 3.75, 1.45, 0.5, 0, 0), P(box(7.8, 0.22, 3.4), 0xa24a2a, 0, 3.75, -1.45, -0.5, 0, 0),
      P(box(5.6, 1.4, 0.2), 0xefe8da, 0, 3.6, 2.6).scale(1, 1, 1), // oitao (aproximado)
      P(box(1.1, 2.1, 0.08), 0x6b4a2a, -1.6, 1.05, 2.82), P(box(1.2, 1.0, 0.08), 0x3f78c0, 1.6, 1.7, 2.82), P(box(1.0, 0.8, 0.1), 0xcfe4f0, 1.6, 1.7, 2.84),
      P(box(7, 0.12, 2.2), 0x9a7650, 0, 0.35, 3.9), ...[-3.2, 3.2].map((x) => P(box(0.18, 2.6, 0.18), dark, x, 1.3, 4.9)), P(box(7.4, 0.14, 2.6), 0xa24a2a, 0, 2.7, 4.0, 0.25, 0, 0),
    ];
    return mergeGeometries(parts);
  }
  if (kind === 'tank') { // caixa d'agua azul numa torre de madeira
    const parts = [];
    for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) parts.push(P(box(0.3, 6, 0.3), dark, x, 3, z));
    for (const y of [1.8, 4.0]) { parts.push(P(box(3.4, 0.16, 0.16), wood, 0, y, 1.6), P(box(3.4, 0.16, 0.16), wood, 0, y, -1.6), P(box(0.16, 0.16, 3.4), wood, 1.6, y, 0), P(box(0.16, 0.16, 3.4), wood, -1.6, y, 0)); }
    parts.push(P(box(4.2, 0.3, 4.2), wood, 0, 6.1, 0), P(cyl(1.9, 1.7, 2.6, sides(14)), 0x2f6fb5, 0, 7.55, 0), P(cyl(1.95, 1.95, 0.3, sides(14)), 0x2a5f9c, 0, 8.9, 0));
    return mergeGeometries(parts);
  }
  // pilha de lenha
  const parts = [];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 6 - r; k++) parts.push(P(cyl(0.3, 0.3, 1.6, sides(7)), k % 2 ? 0x7a5634 : 0x8c6440, -1.5 + k * 0.62 + r * 0.31, 0.3 + r * 0.52, 0, Math.PI / 2, 0, 0));
  parts.push(P(box(0.14, 1.8, 0.14), dark, -2, 0.9, 0), P(box(0.14, 1.8, 0.14), dark, 2, 0.9, 0));
  return mergeGeometries(parts);
}

// ------------------------------------------------------------------ montagem
/** Pistas com `def.streets`: ruas, acostamentos, trilhas, bloqueios, placas, cercas e postes. */
export function buildStreetKit(track, parent, { low = false } = {}) {
  const root = new THREE.Group();
  parent.add(root);
  const def = track.def, T = track.terrain, rng = makeRng(4049), signs = []; // signs: placas avulsas, que quebram (world.js)
  const gy = (x, z) => (T ? T.heightAt(x, z) : 0);
  const { N, X, Z, NX, NZ, HW, ELEV, UNMARKED, BRIDGE } = track;
  // grade da rota: distancia ate a linha central e meia largura ali
  const G = 24, grid = new Map(), key = (a, b) => a * 73856093 ^ b * 19349663;
  for (let i = 0; i < N; i++) { const k = key(Math.floor(X[i] / G), Math.floor(Z[i] / G)); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  const routeNear = (x, z) => {
    let best = Infinity, bi = -1;
    const cx = Math.floor(x / G), cz = Math.floor(z / G);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const i of grid.get(key(cx + a, cz + b)) || []) {
      const d = Math.hypot(x - X[i], z - Z[i]);
      if (d < best) { best = d; bi = i; }
    }
    return { d: best, i: bi };
  };
  const onRoute = (x, z, m = 0) => { const r = routeNear(x, z); return r.i >= 0 && r.d < HW[r.i] + m; };
  const branches = track.branches || [];
  const onBranch = (x, z, m) => branches.length > 0 && !!track.branchAt(x, z, m);

  // ---- faixa sobre o chao ao longo de uma polilinha (ruas, acostamentos, trilhas)
  const ribbon = (pts, a0, a1, yOff, uScale, vScale, { across = 2, follow = gy } = {}) => {
    const pos = [], uv = [], idx = [];
    let v = 0;
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k], q = pts[Math.min(pts.length - 1, k + 1)], o = pts[Math.max(0, k - 1)];
      const tx = q.x - o.x, tz = q.z - o.z, l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l;
      if (k) v += Math.hypot(p.x - pts[k - 1].x, p.z - pts[k - 1].z);
      const A0 = typeof a0 === 'function' ? a0(p) : a0, A1 = typeof a1 === 'function' ? a1(p) : a1;
      for (let j = 0; j <= across; j++) {
        const lat = A0 + ((A1 - A0) * j) / across, x = p.x + nx * lat, z = p.z + nz * lat;
        pos.push(x, follow(x, z, p) + yOff, z);
        uv.push(uScale ? lat / uScale : j / across, v / vScale);
      }
      if (k) {
        const r = (k - 1) * (across + 1), up = A1 > A0; // faces para cima: com a0 > a1 (lado esquerdo) a ordem inverte
        for (let j = 0; j < across; j++) {
          const a = r + j, b = r + j + 1, c = r + across + 1 + j, d = r + across + 2 + j;
          if (up) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const n = g.getAttribute('normal');
    for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    return g;
  };
  const rio = track.theme?.kind === 'rio'; // cidade: a rua tem o mesmo asfalto da pista e meio-fio de pedra
  const mats = {
    curb: rio && new THREE.MeshStandardMaterial({ map: sidewalkTexture(), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    asphalt: new THREE.MeshStandardMaterial({ map: rio ? asphaltTexture() : ruralAsphaltTexture(), roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    dirt: new THREE.MeshStandardMaterial({ map: track.theme?.kind === 'desert' ? desertGravelTexture() : dirtRoadTexture(), color: track.theme?.kind === 'desert' ? 0xd8a07a : 0xffffff, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), // deserto: terra vermelha, sem a faixa de grama
    gravel: new THREE.MeshStandardMaterial({ map: dirtRoadTexture(), color: 0xc8c0b0, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    shoulder: new THREE.MeshStandardMaterial({ map: shoulderTexture(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    ruts: new THREE.MeshStandardMaterial({ map: rutsTexture(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    paint: new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
  };
  const add = (g, m, receive = true) => { const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = receive; root.add(mesh); return mesh; };
  const shoulders = [], curbs = [], streetGeo = { asphalt: [], dirt: [], gravel: [] }, paint = [], yellow = [];

  // ---- ruas: so os pedacos fora da rota (onde a rota passa, a pista e a rua)
  const lines = streetLines(track);
  for (const s of lines) {
    const runs = [];
    let cur = null;
    for (const p of s.pts) {
      const free = !onRoute(p.x, p.z, -0.5) || (rio && UNMARKED[routeNear(p.x, p.z).i]);
      if (free) { if (!cur) { cur = []; runs.push(cur); } cur.push(p); } else if (cur) { cur.push(p); cur = null; } // 1 ponto a mais entra sob a pista
    }
    for (const run of runs) {
      if (run.length < 2) continue;
      streetGeo[s.surf || 'dirt'].push(ribbon(run, -s.hw, s.hw, 0.06, rio ? 6.4 : 12.8, rio ? 6.4 : s.surf === 'asphalt' ? 25.6 : 12.8, { across: 4 }));
      if (rio) for (const [a0, a1] of [[-s.hw - 2, -s.hw], [s.hw, s.hw + 2]]) curbs.push(ribbon(run, a0, a1, 0.07, 12.8, 6.4, { across: 1 }));
      else for (const sg of [-1, 1]) shoulders.push(ribbon(run, sg * (s.hw - 1.2), sg * (s.hw + 3.6), 0.09, 0, 18, { across: 2 }));
      if (s.surf === 'asphalt') {
        for (const sg of [-1, 1]) paint.push(ribbon(run, sg * (s.hw - 1.2), sg * (s.hw - 0.8), 0.1, 0, 4, { across: 1 }));
        // faixa central tracejada
        let acc = 0;
        for (let k = 1; k < run.length; k++) {
          const a = run[k - 1], b = run[k], l = Math.hypot(b.x - a.x, b.z - a.z);
          if (Math.floor((acc + l) / 6) % 2 === 0) yellow.push(ribbon([a, b], -0.18, 0.18, 0.1, 0, 4, { across: 1 }));
          acc += l;
        }
      }
    }
  }
  if (rio) for (const g of [...streetGeo.asphalt, ...curbs, ...paint, ...yellow]) { // o canto da rua larga nao aparece em cima da ladeira
    const P = g.getAttribute('position'), A = g.getIndex().array, keep = [];
    for (let t = 0; t < A.length; t += 3) {
      const T = [A[t], A[t + 1], A[t + 2]];
      if (!T.some((v) => { const r = routeNear(P.getX(v), P.getZ(v)); return r.i >= 0 && ELEV[r.i] > 1 && r.d < track.edgeAt(r.i); })) keep.push(...T);
    }
    g.setIndex(keep);
  }
  for (const [k, list] of Object.entries(streetGeo)) if (list.length) add(mergeGeometries(list), mats[k]);
  if (curbs.length) add(mergeGeometries(curbs), mats.curb);
  if (paint.length) add(mergeGeometries(paint), mats.paint, false);
  if (yellow.length) add(mergeGeometries(yellow), mats.yellow, false);

  // ---- acostamento da rota (trechos marcados) e trilhas de pneu nas lavouras invadidas
  {
    const runOf = (pred) => {
      const out = [];
      let cur = null;
      for (let i = 0; i <= N; i += 2) {
        const k = i % N;
        if (pred(k)) { if (!cur) out.push(cur = []); cur.push(k); } else cur = null;
      }
      return out;
    };
    const follow = (x, z, p) => Math.max(gy(x, z), ELEV[p.k] - 0.6);
    const pts = (run) => run.map((k) => ({ x: X[k], z: Z[k], k }));
    const kind = track.theme?.kind, rural = !kind || kind === 'farm' || def.ruralRoad; // acostamento de terra e trilhas so em estrada rural
    for (const run of runOf((k) => rural && !UNMARKED[k] && !BRIDGE[k] && ELEV[k] < 0.3)) {
      if (run.length < 3) continue;
      const P0 = pts(run);
      for (const sg of [-1, 1]) shoulders.push(ribbon(P0, (p) => sg * (HW[p.k] + track.verge - 1.6), (p) => sg * (HW[p.k] + track.verge + 3.4), 0.08, 0, 18, { follow }));
    }
    const ruts = [];
    for (const run of runOf((k) => rural && UNMARKED[k] && ELEV[k] < 0.3)) {
      if (run.length < 3) continue;
      const P0 = pts(run);
      for (const off of [-3.6, 3.4]) ruts.push(ribbon(P0, off - 1.5, off + 1.5, 0.12, 0, 9, { follow, across: 1 }));
    }
    if (ruts.length) add(mergeGeometries(ruts), mats.ruts);
    // capim alto nos trechos invadidos fora da fazenda (pasto, quintais, camping): o plantio de critters.js e so do tema
    // farm; aqui a invasao fica visivel como mato que o pelotao atravessa (so visual, instanciado)
    if (!kind || kind === 'mountain') { // neve, deserto e orla tem o chao proprio
      const spots = [];
      const step = Math.max(1, Math.round(2.2 / track.ds));
      for (let k = 0; k < N; k += step) {
        if (!UNMARKED[k] || BRIDGE[k]) continue;
        const nx = track.NX[k], nz = track.NZ[k], w = HW[k] + 16;
        for (let lat = -w; lat <= w; lat += 2.1) {
          const l = lat + (rng() - 0.5) * 1.6, x = X[k] + nx * l + (rng() - 0.5) * 1.5, z = Z[k] + nz * l + (rng() - 0.5) * 1.5;
          if (Math.abs(Math.abs(l) - 3.5) < 1.1 && rng() < 0.8) continue; // trilha de pneu mais rala
          if (T && T.waterAt?.(x, z)) continue;
          spots.push([x, z]);
        }
      }
      if (spots.length) {
        const blades = [];
        for (let b = 0; b < 5; b++) {
          const a = (b / 5) * 6.28, g = new THREE.ConeGeometry(0.16, 1.5 + (b % 3) * 0.35, 3, 1, true); // sem a tampa, que fica enterrada
          g.translate(0, 0.75, 0).rotateZ(Math.cos(a) * 0.35).rotateX(Math.sin(a) * 0.35).translate(Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25);
          blades.push(g.toNonIndexed());
        }
        const im = new THREE.InstancedMesh(weld(mergeGeometries(blades)), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), spots.length);
        const mt = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), col = new THREE.Color();
        spots.forEach(([x, z], i) => {
          const s = 0.7 + rng() * 0.7;
          ee.set(0, rng() * 6.28, 0); qq.setFromEuler(ee);
          im.setMatrixAt(i, mt.compose(new THREE.Vector3(x, gy(x, z) - 0.05, z), qq, new THREE.Vector3(s, s * (0.8 + rng() * 0.5), s)));
          im.setColorAt(i, col.setHSL(0.17 + rng() * 0.08, 0.45 + rng() * 0.2, 0.3 + rng() * 0.14));
        });
        im.receiveShadow = true;
        im.computeBoundingSphere();
        root.add(im);
      }
    }
  }
  if (shoulders.length) add(mergeGeometries(shoulders), mats.shoulder);

  // ---- bloqueios e placas (malha unica com cor por vertice)
  {
    const geos = [];
    const place = (parts, at, dir) => {
      const [dx, dz] = (() => { const l = Math.hypot(dir[0], dir[1]) || 1; return [dir[0] / l, dir[1] / l]; })();
      const nx = -dz, nz = dx, th = Math.atan2(-nz, nx); // local +x -> direita de quem chega; local +z -> de volta para quem chega
      const y = gy(at[0], at[1]);
      for (const g of parts) { g.rotateY(th); g.translate(at[0], y, at[1]); geos.push(g); }
    };
    for (const b of def.blocks || []) place(blockParts(b, rng), b.at, b.dir);
    const near = track.newNear(), smat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true });
    for (const s of def.signs || []) {
      const at = track.nearest(s.at[0], s.at[1], -1, near).s, shut = bigSites(track).filter((b) => b.br && at > b.br.sFrom - 5 && at < b.br.sTo), own = geos.length;
      place(turnSign(s.arrow === 'R' ? 1 : -1).map((g) => g.scale(SIGN_SCALE, SIGN_SCALE, SIGN_SCALE)), s.at, s.dir);
      const m = new THREE.InstancedMesh(mergeGeometries(geos.splice(own)), smat, 1); m.setMatrixAt(0, new THREE.Matrix4()); m.castShadow = !low; root.add(m);
      signs.push({ x: s.at[0], z: s.at[1], y: gy(s.at[0], s.at[1]), mesh: m, slot: 0, r: 4.5 }); // r: a placa tem 7,9 u de largura
      if (shut.length) { m.userData.shut = shut.map((b) => b.i); } // trecho que fecha: a placa some quando a estrutura cai (render/bigactions.js)
    }
    if (geos.length) {
      const m = add(mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true }));
      m.castShadow = !low;
    }
  }

  // ---- construcoes miudas (def.decor, colisao na simulacao) e moitas na beira das ruas
  {
    const by = {};
    for (const o of def.decor || []) (by[o.kind] ||= []).push(o);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    const vmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true });
    for (const [kind, list] of Object.entries(by)) {
      const im = new THREE.InstancedMesh(decorGeo(kind), vmat, list.length);
      if (list.length >= 20 && kind !== 'shack') im.userData.farGeos = [[decorGeo(kind, true), 200]]; // poucas pecas: a chamada a mais custaria mais que os triangulos; o casebre e so caixas
      list.forEach((o, i) => {
        const [w, d] = [6, 6], y = Math.min(gy(o.x, o.z), gy(o.x + w / 2, o.z + d / 2), gy(o.x - w / 2, o.z - d / 2)) - 0.1;
        e.set(0, -o.yaw + Math.PI / 2, 0); q.setFromEuler(e); // frente (+z local) para a rua
        im.setMatrixAt(i, mtx.compose(new THREE.Vector3(o.x, y, o.z), q, one));
      });
      im.castShadow = !low; im.receiveShadow = true;
      im.computeBoundingSphere();
      root.add(im);
    }
    // moitas e capim alto entre a cerca e a lavoura (so visual)
    const spots = [], deco = def.decor || [], green = !['snow', 'desert', 'rio', 'europa'].includes(track.theme?.kind); // moitas verdes so onde ha mato
    for (const s of green ? lines : []) for (let k = 0; k < s.pts.length; k += 2) {
      const p = s.pts[k], q2 = s.pts[Math.min(s.pts.length - 1, k + 1)], l = Math.hypot(q2.x - p.x, q2.z - p.z) || 1, nx = -(q2.z - p.z) / l, nz = (q2.x - p.x) / l;
      if (rng() > 0.55) continue;
      const sg = rng() < 0.5 ? -1 : 1, lat = sg * (s.hw + 6.5 + rng() * 9), x = p.x + nx * lat, z = p.z + nz * lat;
      if (onRoute(x, z, 5) || onBranch(x, z, 2) || routeNear(x, z).d > 380 || (T && T.waterAt?.(x, z))) continue;
      if (deco.some((o) => Math.abs(o.x - x) < 9 && Math.abs(o.z - z) < 9) || (def.blocks || []).some((b) => Math.hypot(b.at[0] - x, b.at[1] - z) < 12)) continue;
      spots.push([x, z]);
    }
    const bush = new THREE.IcosahedronGeometry(1, 0);
    const im = new THREE.InstancedMesh(bush, new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), spots.length);
    const col = new THREE.Color();
    spots.forEach(([x, z], i) => {
      const sxz = 1.2 + rng() * 1.8, sy = 0.7 + rng() * 0.9;
      e.set(0, rng() * 6.28, 0); q.setFromEuler(e);
      im.setMatrixAt(i, mtx.compose(new THREE.Vector3(x, gy(x, z) + sy * 0.4, z), q, new THREE.Vector3(sxz, sy, sxz * (0.7 + rng() * 0.5))));
      im.setColorAt(i, col.setHSL(0.22 + rng() * 0.1, 0.45 + rng() * 0.2, 0.22 + rng() * 0.12));
    });
    im.castShadow = !low; im.receiveShadow = true;
    if (spots.length) { im.computeBoundingSphere(); root.add(im); }
  }

  // ---- cercas de arame (mourao a cada 4 u, 3 fios) e postes com fios ao longo das ruas
  {
    const busy = (track.scenery?.props || []).filter((p) => p.type !== 'container' && p.render !== false).map((p) => [p.x, p.z]).concat((track.scenery?.houses || []).map((h) => [h.x, h.z]));
    const blocked = (x, z, m) => busy.some(([bx, bz]) => Math.abs(bx - x) < m && Math.abs(bz - z) < m && Math.hypot(bx - x, bz - z) < m);
    const nearBlock = (x, z) => (def.blocks || []).some((b) => Math.hypot(b.at[0] - x, b.at[1] - z) < (b.kind === 'gate' ? 34 : 14));
    const posts = [], wires = [], poles = [], lineW = [];
    const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    for (const s of ['rio', 'europa'].includes(track.theme?.kind) ? [] : lines) { // cidade: calcada no lugar de cerca de arame
      const P0 = s.pts, total = P0.length;
      let acc = 0;
      const along = [];
      for (let k = 0; k < total; k++) { if (k) acc += Math.hypot(P0[k].x - P0[k - 1].x, P0[k].z - P0[k - 1].z); along.push(acc); }
      const at = (d) => { let k = 0; while (k < total - 2 && along[k + 1] < d) k++; const t = (d - along[k]) / (along[k + 1] - along[k] || 1); const a = P0[k], b = P0[k + 1]; const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / l, tz: (b.z - a.z) / l }; };
      for (const sg of [-1, 1]) {
        const off = sg * (s.hw + 5.5);
        let prev = null;
        for (let d = 2; d < acc - 2; d += 4) {
          const p = at(d), x = p.x - p.tz * off, z = p.z + p.tx * off;
          const ok = !onRoute(x, z, 6) && !onBranch(x, z, 3) && !blocked(x, z, 9) && !nearBlock(x, z) && !(T && T.waterAt?.(x, z)) && routeNear(x, z).d < 420;
          if (!ok) { prev = null; continue; }
          const y = gy(x, z);
          e.set(0, -Math.atan2(p.tz, p.tx), (rng() - 0.5) * 0.08); q.setFromEuler(e);
          posts.push(mt.compose(new THREE.Vector3(x, y, z), q, one).clone());
          if (prev) for (const h of [0.55, 0.95, 1.35]) lineW.push(prev.x, prev.y + h, prev.z, x, y + h, z);
          prev = { x, y, z };
        }
      }
      if (s.surf === 'asphalt' || s.name?.includes('Acude')) { // postes da rede eletrica, de um lado so
        const off = -(s.hw + 3.2);
        let prev = null;
        for (let d = 15; d < acc - 5; d += 42) {
          const p = at(d), x = p.x - p.tz * off, z = p.z + p.tx * off;
          if (onRoute(x, z, 3) || onBranch(x, z, 3) || blocked(x, z, 6) || nearBlock(x, z) || routeNear(x, z).d > 480) { prev = null; continue; }
          const y = gy(x, z), yaw = Math.atan2(p.tz, p.tx);
          e.set(0, -yaw, 0); q.setFromEuler(e);
          poles.push(mt.compose(new THREE.Vector3(x, y, z), q, one).clone());
          const tops = [-0.9, 0, 0.9].map((o) => [x - p.tz * o, y + 8.6, z + p.tx * o]);
          if (prev) for (let j = 0; j < 3; j++) { // fio com barriga (4 trechos)
            const [ax, ay, az] = prev[j], [bx, by, bz] = tops[j];
            let px = ax, py = ay, pz = az;
            for (let t = 1; t <= 4; t++) {
              const f = t / 4, sag = Math.sin(Math.PI * f) * 0.9;
              const nx2 = ax + (bx - ax) * f, ny2 = ay + (by - ay) * f - sag, nz2 = az + (bz - az) * f;
              wires.push(px, py, pz, nx2, ny2, nz2);
              px = nx2; py = ny2; pz = nz2;
            }
          }
          prev = tops;
        }
      }
    }
    const inst = (geo, mat, list, cast) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = cast && !low; im.receiveShadow = true;
      im.computeBoundingSphere();
      root.add(im);
    };
    inst(new THREE.CylinderGeometry(0.09, 0.12, 1.7, 5).translate(0, 0.85, 0), new THREE.MeshStandardMaterial({ color: 0x7a5c3e, roughness: 0.95 }), posts, false);
    inst(mergeGeometries([colored(new THREE.CylinderGeometry(0.16, 0.22, 9.4, 6).translate(0, 4.7, 0), 0x6e5438), colored(new THREE.BoxGeometry(0.18, 0.16, 2.4).translate(0, 8.5, 0), 0x5e4630),
      ...[-0.9, 0, 0.9].map((o) => colored(new THREE.CylinderGeometry(0.07, 0.07, 0.25, 5).translate(0, 8.68, o), 0xdcdcd4))]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), poles, true);
    const lineMat = new THREE.LineBasicMaterial({ color: 0x3a3a3a });
    if (lineW.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lineW, 3)); root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x8c8c86, transparent: true, opacity: 0.7 }))); }
    if (wires.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); root.add(new THREE.LineSegments(g, lineMat)); }
  }
  return { group: root, signs };
}
