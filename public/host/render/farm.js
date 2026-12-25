import { tileInstances } from './tiles.js';
// Farm Jump (theme.kind === 'farm'): lavouras (milho, trigo, girassol, terra arada, pasto com vacas), celeiro, silos,
// moinho girando, casa da fazenda, tratores, fardos de feno, espantalhos e cercas do pasto. Tudo procedural.
// Posicoes: lavouras em `track.fields` (sim/farm.js) e estruturas em `track.scenery.props` (colisao na simulacao).
// Eixos dos modelos: +x ao longo da pista, +z em direcao a estrada (como os props urbanos).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '/sim/rng.js';
import * as TX from './textures.js';
import { animalGeo, animalMaterial, animalTint, APOSE } from './animals.js';

// ------------------------------------------------------------------ texturas (canvas)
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

/** Cascalho da estrada (SURF.STONE na fazenda): pedrinhas cinza e bege sobre terra. */
export function gravelTexture() {
  return once('gravel', () => {
    const rng = makeRng(23);
    const [c, g] = canvas(256, 256);
    g.fillStyle = '#9a8a72'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = 110 + rng() * 110, warm = rng() * 18;
      g.fillStyle = `rgb(${v + warm | 0},${v + warm * 0.5 | 0},${v - 6 | 0})`;
      const r = 0.8 + rng() * 2.4;
      g.beginPath(); g.ellipse(rng() * 256, rng() * 256, r, r * (0.6 + rng() * 0.4), rng() * 3, 0, 6.3); g.fill();
    }
    g.globalAlpha = 0.25;
    for (let i = 0; i < 500; i++) { g.fillStyle = rng() < 0.5 ? '#5d5143' : '#ddd2bd'; g.fillRect(rng() * 256, rng() * 256, 1.5, 1.5); }
    return toTex(c);
  });
}

const soilTexture = () => once('soil', () => {
  // terra arada: sulcos escuros correndo no eixo v
  const rng = makeRng(31);
  const [c, g] = canvas(128, 256);
  g.fillStyle = '#6e4a2e'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = rng() < 0.5 ? 'rgba(60,38,22,0.5)' : 'rgba(140,100,66,0.45)'; g.fillRect(rng() * 128, rng() * 256, 2 + rng() * 3, 2 + rng() * 3); }
  const grd = g.createLinearGradient(0, 0, 128, 0);
  grd.addColorStop(0, 'rgba(40,24,12,0.55)'); grd.addColorStop(0.35, 'rgba(40,24,12,0)'); grd.addColorStop(0.6, 'rgba(170,125,85,0.25)'); grd.addColorStop(1, 'rgba(40,24,12,0.55)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 256);
  return toTex(c);
});

const cornTexture = () => once('corn', () => {
  // fileira de milho vista de lado: colmos, folhas arqueadas e pendoes dourados (fundo transparente)
  const rng = makeRng(41);
  const [c, g] = canvas(256, 256);
  for (let k = 0; k < 9; k++) {
    const x = 14 + k * 28 + (rng() - 0.5) * 10, top = 22 + rng() * 22;
    g.strokeStyle = '#6f8d2e'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(x, 256); g.lineTo(x + (rng() - 0.5) * 6, top); g.stroke();
    for (let j = 0; j < 7; j++) { // folhas
      const y = 230 - j * 28 - rng() * 10, sg = j % 2 ? 1 : -1, len = 34 + rng() * 24;
      g.strokeStyle = ['#557a22', '#6a9130', '#7ea13a', '#4c6e1d'][(j + k) % 4]; g.lineWidth = 7 - j * 0.5;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + sg * len * 0.6, y - 26, x + sg * len, y + 6 + rng() * 14); g.stroke();
    }
    g.fillStyle = '#d8b452'; // espiga (palha)
    g.beginPath(); g.ellipse(x + 6, 150 + rng() * 20, 4, 13, 0.3, 0, 6.3); g.fill();
    g.strokeStyle = '#e6c46a'; g.lineWidth = 2; // pendao
    for (let j = 0; j < 5; j++) { g.beginPath(); g.moveTo(x, top); g.lineTo(x + (j - 2) * 5, top - 16 - rng() * 8); g.stroke(); }
  }
  return toTex(c);
});

const wheatTopTexture = () => once('wheatTop', () => {
  const rng = makeRng(43);
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#c9a24a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const v = rng();
    g.fillStyle = v < 0.4 ? '#e2c071' : v < 0.7 ? '#b38a35' : v < 0.85 ? '#f0d99a' : '#9b7a30';
    g.fillRect(rng() * 256, rng() * 256, 1.5 + rng() * 2, 3 + rng() * 4);
  }
  g.globalAlpha = 0.18; // fileiras
  for (let x = 0; x < 256; x += 16) { g.fillStyle = '#7d5f22'; g.fillRect(x, 0, 3, 256); }
  return toTex(c);
});

const wheatSideTexture = () => once('wheatSide', () => {
  const rng = makeRng(47);
  const [c, g] = canvas(256, 64);
  for (let i = 0; i < 260; i++) {
    const x = rng() * 256, top = 6 + rng() * 14;
    g.strokeStyle = rng() < 0.5 ? '#c79e45' : '#dcbb68'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x, 64); g.lineTo(x + (rng() - 0.5) * 6, top); g.stroke();
    g.fillStyle = '#e8cc7c'; g.beginPath(); g.ellipse(x, top, 1.6, 4, 0, 0, 6.3); g.fill();
  }
  return toTex(c);
});

export const sunflowerStemTexture = () => once('sfStem', () => {
  const rng = makeRng(53);
  const [c, g] = canvas(256, 128);
  for (let k = 0; k < 8; k++) {
    const x = 16 + k * 32 + (rng() - 0.5) * 8;
    g.strokeStyle = '#5c7f2a'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x, 128); g.lineTo(x, 10); g.stroke();
    for (let j = 0; j < 4; j++) {
      const y = 110 - j * 24, sg = j % 2 ? 1 : -1;
      g.fillStyle = ['#4f7a24', '#628f2d', '#3f6a1c'][j % 3];
      g.beginPath(); g.ellipse(x + sg * 11, y, 12, 7, sg * 0.5, 0, 6.3); g.fill();
    }
  }
  return toTex(c);
});

export const sunflowerHeadTexture = () => once('sfHead', () => {
  const [c, g] = canvas(128, 128);
  g.translate(64, 64);
  for (let i = 0; i < 22; i++) {
    g.rotate((Math.PI * 2) / 22);
    g.fillStyle = i % 2 ? '#f5c518' : '#f0b20c';
    g.beginPath(); g.ellipse(0, -42, 9, 22, 0, 0, 6.3); g.fill();
  }
  const grd = g.createRadialGradient(0, 0, 4, 0, 0, 30);
  grd.addColorStop(0, '#3a2210'); grd.addColorStop(0.8, '#5b3517'); grd.addColorStop(1, '#7a4a1e');
  g.fillStyle = grd; g.beginPath(); g.arc(0, 0, 30, 0, 6.3); g.fill();
  return toTex(c);
});

const plankTexture = (base, groove, seed) => once('plank' + base, () => {
  // tabuas verticais (celeiro)
  const rng = makeRng(seed);
  const [c, g] = canvas(256, 256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16; i++) {
    g.globalAlpha = 0.12 + rng() * 0.12; g.fillStyle = rng() < 0.5 ? '#000' : '#fff';
    g.fillRect(i * 16, 0, 16, 256);
    g.globalAlpha = 0.9; g.fillStyle = groove; g.fillRect(i * 16, 0, 2, 256);
  }
  g.globalAlpha = 0.15;
  for (let i = 0; i < 300; i++) { g.fillStyle = '#000'; g.fillRect(rng() * 256, rng() * 256, 1, 6 + rng() * 20); }
  return toTex(c);
});

const sidingTexture = () => once('siding', () => {
  // ripas horizontais brancas (casa da fazenda)
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#f1ece0'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) { g.fillStyle = '#c9c1ae'; g.fillRect(0, y + 13, 128, 3); g.fillStyle = '#fbf8f1'; g.fillRect(0, y, 128, 2); }
  return toTex(c);
});

const metalTexture = (tone) => once('metal' + tone, () => {
  // chapa ondulada (telhado, silo)
  const [c, g] = canvas(128, 64);
  const grd = g.createLinearGradient(0, 0, 16, 0);
  grd.addColorStop(0, tone); grd.addColorStop(0.5, '#ffffff'); grd.addColorStop(1, tone);
  for (let x = 0; x < 128; x += 16) { g.save(); g.translate(x, 0); g.fillStyle = grd; g.globalAlpha = 1; g.fillRect(0, 0, 16, 64); g.restore(); }
  g.globalAlpha = 0.6; g.fillStyle = tone; g.fillRect(0, 0, 128, 64);
  g.globalAlpha = 0.25; g.fillStyle = '#000'; g.fillRect(0, 62, 128, 2);
  return toTex(c);
});

const strawTexture = () => once('straw', () => {
  const rng = makeRng(61);
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#d2ad5a'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { g.strokeStyle = ['#e7c87c', '#b48c3c', '#f1dd9f', '#a37b31'][i % 4]; g.lineWidth = 1; const x = rng() * 128, y = rng() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8 + rng() * 10, y + (rng() - 0.5) * 3); g.stroke(); }
  return toTex(c);
});

const stalkTexture = () => once('stalk', () => {
  // um pe de milho alto (milharal da estrada): colmo, folhas compridas, espiga e pendao
  const rng = makeRng(71);
  const [c, g] = canvas(128, 256);
  const light = g.createLinearGradient(0, 30, 0, 256);
  light.addColorStop(0, '#c2db4d');
  light.addColorStop(0.45, '#74b735');
  light.addColorStop(1, '#175438');
  g.strokeStyle = light; g.lineWidth = 8;
  g.beginPath(); g.moveTo(64, 256); g.lineTo(62, 26); g.stroke();
  for (let j = 0; j < 11; j++) {
    const y = 240 - j * 19, sign = j % 2 ? 1 : -1, len = 45 + rng() * 17 - j * 1.45;
    const end = y + 10 + rng() * 12;
    g.save();
    g.translate(64, 0); g.scale(sign, 1);
    g.fillStyle = light;
    g.beginPath(); g.moveTo(0, y);
    g.quadraticCurveTo(len * 0.7, y - 41, len, end);
    g.quadraticCurveTo(len * 0.67, y - 14, 0, y + 14);
    g.fill();
    g.fillStyle = 'rgba(16,74,50,0.38)';
    g.beginPath(); g.moveTo(0, y + 6);
    g.quadraticCurveTo(len * 0.68, y - 29, len, end);
    g.quadraticCurveTo(len * 0.67, y - 14, 0, y + 14);
    g.fill();
    g.restore();
  }
  g.fillStyle = '#ffaf29'; g.beginPath(); g.ellipse(75, 130, 8, 21, 0.35, 0, 6.3); g.fill();
  g.fillStyle = '#fff187'; g.beginPath(); g.ellipse(73, 127, 3, 15, 0.35, 0, 6.3); g.fill();
  g.strokeStyle = '#ffdd74'; g.lineWidth = 3;
  for (let j = 0; j < 7; j++) { g.beginPath(); g.moveTo(62, 28); g.lineTo(62 + (j - 3) * 7, 4 + rng() * 10); g.stroke(); }
  return toTex(c);
});

const baleEndTexture = () => once('baleEnd', () => {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#d6b264'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#9e7a34'; g.lineWidth = 2;
  g.beginPath();
  for (let a = 0; a < 40; a += 0.1) { const r = a * 1.55; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
  g.stroke();
  return toTex(c);
});

// ------------------------------------------------------------------ geometria
const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), ps = new THREE.Vector3(), scv = new THREE.Vector3();
function matrix(x, y, z, yaw, s = 1, sy = s) {
  eu.set(0, -yaw, 0, 'YXZ');
  qt.setFromEuler(eu);
  return m4.compose(ps.set(x, y, z), qt, scv.set(s, sy, s)).clone();
}
/** Pedaco com cor por vertice (para juntar varias pecas numa malha so). */
function part(geo, hex, x = 0, y = 0, z = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.translate(x, y, z);
  const c = new THREE.Color(hex), n = g.getAttribute('position').count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
const vcol = () => std({ vertexColors: true, flatShading: true });

/** Faixas verticais (fileiras) que seguem o chao: lista de [x0,z0,x1,z1,h] -> geometria com uv (u ao longo, v na altura). */
function rowsGeometry(rows, gy, seg, uLen) {
  const pos = [], uv = [], idx = [];
  let vi = 0;
  for (const [x0, z0, x1, z1, h] of rows) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(len / seg));
    for (let k = 0; k <= n; k++) {
      const f = k / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, y = gy(x, z) - 0.05;
      pos.push(x, y, z, x, y + h, z);
      uv.push((f * len) / uLen, 0, (f * len) / uLen, 1);
      if (k) idx.push(vi - 2, vi, vi - 1, vi - 1, vi, vi + 1, vi - 2, vi - 1, vi, vi - 1, vi + 1, vi); // as duas faces (sem DoubleSide: ele inverteria a normal atras)
      vi += 2;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // normais para cima: as fileiras recebem a luz como o chao (sem lado escuro)
  const nn = new Float32Array(pos.length);
  for (let i = 1; i < nn.length; i += 3) nn[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  return g;
}

/** Placa (grade) que segue o chao sobre o retangulo do campo, `lift` acima dele. uv em unidades do mundo / uvScale. */
function patchGeometry(list, gy, lift, step, uvScale) {
  const geos = [];
  for (const f of list) {
    const nx = Math.max(2, Math.ceil(f.w / step)), nz = Math.max(2, Math.ceil(f.d / step));
    const g = new THREE.PlaneGeometry(f.w, f.d, nx, nz).rotateX(-Math.PI / 2);
    const p = g.getAttribute('position'), uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      const x = f.x + p.getX(i), z = f.z + p.getZ(i);
      p.setXYZ(i, x, gy(x, z) + lift, z);
      // sulcos no sentido das fileiras do campo
      if (f.alongX) uv.setXY(i, z / uvScale[0], x / uvScale[1]); else uv.setXY(i, x / uvScale[0], z / uvScale[1]);
    }
    g.computeVertexNormals();
    geos.push(g);
  }
  return geos.length ? mergeGeometries(geos) : null;
}

// ------------------------------------------------------------------ modelos
function barnModel() {
  const g = new THREE.Group();
  const red = std({ map: plankTexture('#a3291f', '#5e130d', 3) });
  red.map.repeat.set(3, 1);
  const L = 26, D = 14, H = 7;
  const walls = new THREE.Mesh(box(L, H, D).translate(0, H / 2, 0), red);
  g.add(walls);
  // empena em mansarda (gambrel) nas duas pontas
  const prof = [[-7, 0], [-5.4, 3.9], [0, 6.2], [5.4, 3.9], [7, 0]];
  const sh = new THREE.Shape(prof.map(([z, y]) => new THREE.Vector2(z, y)));
  const gable = new THREE.ExtrudeGeometry(sh, { depth: L, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-L / 2, H, 0);
  g.add(new THREE.Mesh(gable, red));
  // telhado de chapa escura sobre as quatro aguas
  const roofM = std({ map: metalTexture('#4a4f57'), metalness: 0.3, roughness: 0.6 });
  roofM.map.repeat.set(8, 1);
  for (let i = 0; i < 4; i++) {
    const [z0, y0] = prof[i], [z1, y1] = prof[i + 1];
    const len = Math.hypot(z1 - z0, y1 - y0) + 0.5;
    const slab = new THREE.Mesh(box(L + 1.2, 0.3, len), roofM);
    slab.position.set(0, H + (y0 + y1) / 2 + 0.2, (z0 + z1) / 2 * 1.04);
    slab.rotation.x = -Math.atan2(y1 - y0, z1 - z0);
    g.add(slab);
  }
  // acabamentos brancos, portas com X e janela do paiol
  const white = std({ color: 0xf4f1e8 });
  const trim = (w, h, d, x, y, z, rz = 0) => { const m = new THREE.Mesh(box(w, h, d), white); m.position.set(x, y, z); m.rotation.z = rz; g.add(m); };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) trim(0.5, H, 0.5, sx * (L / 2), H / 2, sz * (D / 2));
  trim(L + 0.4, 0.45, 0.45, 0, H, D / 2); trim(L + 0.4, 0.45, 0.45, 0, H, -D / 2);
  const door = (x, z, w, h, rotY) => {
    const d = new THREE.Group();
    d.position.set(x, 0, z); d.rotation.y = rotY;
    const panel = new THREE.Mesh(box(w, h, 0.2), std({ map: plankTexture('#8c2219', '#4f0f0a', 5) }));
    panel.position.y = h / 2; d.add(panel);
    for (const [bw, bh, bx, by, rz] of [[w, 0.35, 0, h, 0], [w, 0.35, 0, 0.2, 0], [0.35, h, -w / 2, h / 2, 0], [0.35, h, w / 2, h / 2, 0], [0.3, 0.35, 0, h / 2, 0]]) {
      const b = new THREE.Mesh(box(bw, bh, 0.3), white); b.position.set(bx, by, 0.12); b.rotation.z = rz; d.add(b);
    }
    const diag = Math.hypot(w, h);
    for (const sg of [-1, 1]) { const b = new THREE.Mesh(box(diag, 0.3, 0.3), white); b.position.set(0, h / 2, 0.14); b.rotation.z = sg * Math.atan2(h, w); d.add(b); }
    g.add(d);
  };
  door(L / 2 + 0.1, 0, 6, 6, Math.PI / 2); // portao da ponta
  door(-L / 2 - 0.1, 0, 6, 6, -Math.PI / 2);
  door(0, D / 2 + 0.1, 4.5, 5, 0); // porta da frente (virada para a estrada)
  for (const sx of [-1, 1]) { // janela do paiol nas empenas
    const w = new THREE.Mesh(box(0.3, 2.2, 2.2), std({ color: 0x2c1a12 }));
    w.position.set(sx * (L / 2 + 0.12), H + 3, 0); g.add(w);
    const f = new THREE.Mesh(box(0.25, 2.7, 2.7), white); f.position.set(sx * (L / 2 + 0.05), H + 3, 0); g.add(f);
  }
  // lanternim (cupula) no espigao
  const cup = new THREE.Mesh(box(2.4, 2, 2.4), white); cup.position.set(0, H + 7.2, 0); g.add(cup);
  const cr = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.6, 4).rotateY(Math.PI / 4), roofM); cr.position.set(0, H + 9, 0); g.add(cr);
  const vane = new THREE.Mesh(box(0.1, 1.6, 0.1), std({ color: 0x222222 })); vane.position.set(0, H + 10.4, 0); g.add(vane);
  const arrow = new THREE.Mesh(box(1.6, 0.12, 0.12), std({ color: 0x222222 })); arrow.position.set(0, H + 10.9, 0); g.add(arrow);
  return g;
}

function siloModel(tall) {
  const g = new THREE.Group();
  if (tall) { // silo alto de concreto com cupula
    const m = std({ map: metalTexture('#cfc8b8') });
    m.map.repeat.set(10, 7);
    const body = new THREE.Mesh(cyl(3.6, 3.6, 18, 20).translate(0, 9, 0), m);
    g.add(body);
    for (let y = 1.5; y < 18; y += 2.2) { const r = new THREE.Mesh(new THREE.TorusGeometry(3.62, 0.08, 4, 24).rotateX(Math.PI / 2), std({ color: 0x6b6a66, metalness: 0.5 })); r.position.y = y; g.add(r); }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3.7, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x8f2a22, roughness: 0.6 }));
    dome.position.y = 18; g.add(dome);
    const chute = new THREE.Mesh(box(0.9, 16, 0.9).translate(0, 9, 0), std({ color: 0xa8a294 }));
    chute.position.set(0, 0, 3.7); g.add(chute);
  } else { // tulha de chapa galvanizada com telhado conico
    const m = std({ map: metalTexture('#a9b3ba'), metalness: 0.4, roughness: 0.5 });
    m.map.repeat.set(12, 4);
    g.add(new THREE.Mesh(cyl(3.8, 3.8, 9, 24).translate(0, 4.5, 0), m));
    g.add(new THREE.Mesh(new THREE.ConeGeometry(4.1, 3.2, 24).translate(0, 10.6, 0), std({ color: 0xbfc7cc, metalness: 0.45, roughness: 0.45 })));
    g.add(new THREE.Mesh(cyl(0.7, 0.9, 0.8).translate(0, 12.5, 0), std({ color: 0x8d969c })));
    const ladder = new THREE.Mesh(box(0.7, 11, 0.15).translate(0, 5.5, 0), std({ color: 0x5c6166 }));
    ladder.position.set(1.4, 0, 3.75); g.add(ladder);
  }
  return g;
}

function windmillModel() {
  const g = new THREE.Group();
  const steel = std({ color: 0x9aa1a8, metalness: 0.5, roughness: 0.5 });
  const H = 13, b = 2.2, t = 0.45;
  const legs = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const top = new THREE.Vector3(sx * t, H, sz * t), bot = new THREE.Vector3(sx * b, 0, sz * b);
    legs.push([bot, top]);
    const len = bot.distanceTo(top), m = new THREE.Mesh(box(0.22, len, 0.22), steel);
    m.position.copy(bot).add(top).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(bot).normalize());
    g.add(m);
  }
  // travessas horizontais e diagonais
  for (let k = 1; k <= 4; k++) {
    const f = k / 5, y = H * f, w = b + (t - b) * f;
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(box(w * 2, 0.12, 0.12), steel);
      m.position.set(i === 1 ? w : i === 3 ? -w : 0, y, i === 0 ? -w : i === 2 ? w : 0);
      m.rotation.y = i % 2 ? Math.PI / 2 : 0;
      g.add(m);
    }
  }
  const plat = new THREE.Mesh(box(2, 0.2, 2), std({ color: 0x6b4a2e })); plat.position.y = H; g.add(plat);
  const headM = std({ color: 0x7d8790, metalness: 0.5, roughness: 0.45 });
  const head = new THREE.Group(); head.position.y = H + 0.8; g.add(head);
  head.add(new THREE.Mesh(box(0.8, 0.8, 2.2), headM));
  // cata-vento: cauda virada para tras, roda de pas virada para a estrada (+z)
  const tail = new THREE.Mesh(box(0.1, 2.4, 3.4), std({ color: 0xc23b2c })); tail.position.set(0, 0.6, -3.4); head.add(tail);
  const boom = new THREE.Mesh(box(0.12, 0.12, 3.2), headM); boom.position.set(0, 0, -2); head.add(boom);
  const fan = new THREE.Group(); fan.position.z = 1.4; head.add(fan);
  const bladeM = std({ color: 0xe9ecef, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide });
  const bladeG = box(0.7, 2.4, 0.06).translate(0, 2.2, 0);
  for (let i = 0; i < 18; i++) { const p = new THREE.Group(); p.rotation.z = (i / 18) * Math.PI * 2; const bl = new THREE.Mesh(bladeG, bladeM); bl.rotation.y = 0.35; p.add(bl); fan.add(p); } // pas torcidas
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.07, 4, 32), headM); fan.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.07, 4, 20), headM); fan.add(ring2);
  fan.add(new THREE.Mesh(cyl(0.35, 0.35, 0.5).rotateX(Math.PI / 2), headM));
  // caixa d'agua de madeira ao lado
  const tank = new THREE.Mesh(cyl(2, 2, 2.4, 16).translate(0, 1.2, 0), std({ map: plankTexture('#7a5634', '#4a3220', 9) }));
  tank.position.set(4.5, 0, -1); g.add(tank);
  g.userData.fan = fan;
  return g;
}

function farmhouseModel() {
  const g = new THREE.Group();
  const L = 18, D = 10, H = 7.4;
  const wall = std({ map: sidingTexture() });
  wall.map.repeat.set(4, 3);
  g.add(new THREE.Mesh(box(L, H, D).translate(0, H / 2, 0), wall));
  // telhado de duas aguas (cumeeira ao longo de x)
  const roofM = std({ map: TX.roofTexture(), color: 0x7a7f88 });
  const rh = 4.2, half = D / 2 + 0.8, sl = Math.hypot(half, rh);
  for (const sg of [-1, 1]) {
    const s = new THREE.Mesh(box(L + 1.6, 0.35, sl), roofM);
    s.position.set(0, H + rh / 2, sg * half / 2);
    s.rotation.x = sg * Math.atan2(rh, half);
    g.add(s);
  }
  const tri = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, rh - 0.2)]);
  for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.ShapeGeometry(tri), wall); m.rotation.y = sx * Math.PI / 2; m.position.set(sx * (L / 2), H, 0); g.add(m); }
  const brick = std({ map: TX.brickTexture() });
  const ch = new THREE.Mesh(box(1.4, 5, 1.4), brick); ch.position.set(-L / 2 + 3, H + 3, -1.5); g.add(ch);
  // janelas e porta (frente = +z, virada para a estrada) e varanda
  const winM = std({ map: TX.windowTexture(), roughness: 0.4 });
  const shutter = std({ color: 0x2f5d3a });
  for (const [x, y] of [[-6, 2.2], [-2.6, 2.2], [5.5, 2.2], [-6, 5.4], [-2.2, 5.4], [2.2, 5.4], [6, 5.4]]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.9), winM); w.position.set(x, y, D / 2 + 0.03); g.add(w);
    for (const sg of [-1, 1]) { const s = new THREE.Mesh(box(0.6, 1.9, 0.1), shutter); s.position.set(x + sg * 1.15, y, D / 2 + 0.05); g.add(s); }
  }
  const door = new THREE.Mesh(box(1.6, 2.8, 0.15), std({ color: 0x7a2e22 })); door.position.set(1.6, 1.4, D / 2 + 0.05); g.add(door);
  const deck = new THREE.Mesh(box(L - 2, 0.5, 3.2), std({ map: TX.woodTexture() })); deck.position.set(0, 0.25, D / 2 + 1.6); g.add(deck);
  const pr = new THREE.Mesh(box(L - 1.6, 0.25, 3.8), roofM); pr.position.set(0, 3.7, D / 2 + 1.8); pr.rotation.x = 0.18; g.add(pr);
  const white = std({ color: 0xf6f3ea });
  for (let x = -L / 2 + 1.5; x <= L / 2 - 1.4; x += 3.7) { const p = new THREE.Mesh(box(0.25, 3.4, 0.25), white); p.position.set(x, 2, D / 2 + 3.1); g.add(p); }
  const rail = new THREE.Mesh(box(L - 2, 0.15, 0.12), white); rail.position.set(0, 1.3, D / 2 + 3.1); g.add(rail);
  return g;
}

function tractorModel() {
  // trator vermelho parado: capo, cabine com vidro, rodas traseiras grandes
  const red = 0xb3261e, dark = 0x1b1b1d, rim = 0xe8c23a;
  const geo = mergeGeometries([
    part(box(3.2, 1.2, 1.3), red, 0.9, 1.5, 0), // capo
    part(box(0.2, 1.0, 1.2), 0x333333, 2.55, 1.45, 0), // grade
    part(box(1.8, 0.5, 1.8), red, -0.9, 1.1, 0), // base da cabine
    part(box(1.8, 0.2, 2.0), red, -0.9, 3.65, 0), // teto
    part(cyl(0.09, 0.09, 1.4), 0x2b2b2b, 1.8, 2.6, 0.4), // escapamento
    ...[[-1.75, 0.9], [-0.05, 0.9], [-1.75, -0.9], [-0.05, -0.9]].map(([x, z]) => part(box(0.12, 2.3, 0.12), dark, x, 2.4, z)),
    part(cyl(1.35, 1.35, 0.7, 16).rotateX(Math.PI / 2), dark, -1.1, 1.35, 1.25),
    part(cyl(1.35, 1.35, 0.7, 16).rotateX(Math.PI / 2), dark, -1.1, 1.35, -1.25),
    part(cyl(0.7, 0.7, 0.74, 12).rotateX(Math.PI / 2), rim, -1.1, 1.35, 1.25),
    part(cyl(0.7, 0.7, 0.74, 12).rotateX(Math.PI / 2), rim, -1.1, 1.35, -1.25),
    part(cyl(0.7, 0.7, 0.45, 12).rotateX(Math.PI / 2), dark, 1.8, 0.7, 0.85),
    part(cyl(0.7, 0.7, 0.45, 12).rotateX(Math.PI / 2), dark, 1.8, 0.7, -0.85),
    part(cyl(0.38, 0.38, 0.48, 10).rotateX(Math.PI / 2), rim, 1.8, 0.7, 0.85),
    part(cyl(0.38, 0.38, 0.48, 10).rotateX(Math.PI / 2), rim, 1.8, 0.7, -0.85),
    part(box(1.2, 0.1, 1.0), dark, -1.1, 2.75, 1.25), part(box(1.2, 0.1, 1.0), dark, -1.1, 2.75, -1.25), // paralamas
  ]);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, vcol()));
  const glass = new THREE.Mesh(box(1.6, 2.0, 1.7), std({ color: 0x9fc7d8, transparent: true, opacity: 0.35, roughness: 0.1 }));
  glass.position.set(-0.9, 2.45, 0); g.add(glass);
  return g;
}

function scarecrowGeometry() {
  return mergeGeometries([
    part(box(0.18, 3.4, 0.18), 0x6b4a2a, 0, 1.7, 0), // poste
    part(box(2.6, 0.14, 0.14), 0x6b4a2a, 0, 2.5, 0), // braco
    part(box(0.9, 1.2, 0.5), 0x3d5f9a, 0, 2.3, 0), // camisa xadrez
    part(box(0.9, 0.18, 0.52), 0x9b3a2a, 0, 2.0, 0),
    part(box(1.5, 0.5, 0.36), 0x3d5f9a, 0, 2.55, 0), // mangas
    part(new THREE.SphereGeometry(0.38, 8, 6), 0xdcc18a, 0, 3.25, 0), // cabeca de saco
    part(cyl(0.75, 0.75, 0.06, 12), 0xc9a24a, 0, 3.58, 0), // aba do chapeu
    part(cyl(0.32, 0.4, 0.45, 10), 0xc9a24a, 0, 3.8, 0),
    part(box(0.2, 0.3, 0.2), 0xe2c071, 0.85, 2.3, 0), part(box(0.2, 0.3, 0.2), 0xe2c071, -0.85, 2.3, 0), // palha nas mangas
  ]);
}

export function cowGeometry(spots) {
  const body = spots ? 0xf2f0ea : 0x8a5a36, patch = spots ? 0x222222 : 0x6a4026;
  return mergeGeometries([
    part(box(2.4, 1.1, 1.0), body, 0, 1.35, 0),
    part(box(0.9, 0.7, 1.02), patch, -0.4, 1.5, 0),
    part(box(0.5, 0.5, 1.02), patch, 0.7, 1.3, 0),
    part(box(0.75, 0.6, 0.6), body, 1.45, 1.55, 0), // cabeca
    part(box(0.3, 0.35, 0.55), 0xe7b9a5, 1.85, 1.4, 0), // focinho
    part(box(0.1, 0.12, 0.35), 0xe8e0c8, 1.35, 1.95, 0.2), part(box(0.1, 0.12, 0.35), 0xe8e0c8, 1.35, 1.95, -0.2),
    ...[[0.85, 0.35], [0.85, -0.35], [-0.85, 0.35], [-0.85, -0.35]].map(([x, z]) => part(box(0.24, 0.85, 0.24), body, x, 0.42, z)),
    part(box(0.08, 0.8, 0.08), body, -1.22, 1.2, 0), // rabo
  ]);
}

function baleGeometry() {
  // fardo redondo deitado (eixo ao longo de x): lado de palha, pontas em espiral
  const g = new THREE.CylinderGeometry(1.25, 1.25, 1.6, 18, 1).rotateZ(Math.PI / 2).translate(0, 1.2, 0);
  return g;
}

// ------------------------------------------------------------------ montagem
/** track.fields e track.scenery.props ja existem. propsView: liga os fardos (com colisao) ao esconder/restaurar. */
export function buildFarm(track, parent, { low = false, propsView = null } = {}) {
  const group = new THREE.Group();
  parent.add(group);
  const rng = makeRng(517);
  const T = track.terrain;
  const gy = (x, z) => (T ? T.heightAt(x, z) : 0);
  const fields = track.fields || [];
  const props = track.scenery?.props || [];
  const { N, X, Z } = track;
  const near = (x, z) => { let m = Infinity; for (let i = 0; i < N; i += 12) m = Math.min(m, Math.hypot(x - X[i], z - Z[i])); return m; };
  for (const f of fields) { f.alongX = f.alongX ?? rng() < 0.5; f.near = near(f.x, f.z); }
  const shade = (o) => { o.castShadow = !low; o.receiveShadow = true; return o; };

  // ---- chao dos campos (terra arada sob as plantas)
  const soilM = std({ map: soilTexture(), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const soilG = patchGeometry(fields.filter((f) => f.crop !== 'pasture' && f.crop !== 'wheat'), gy, 0.06, 12, [2.8, 9]);
  if (soilG) group.add(Object.assign(new THREE.Mesh(soilG, soilM), { receiveShadow: true }));

  // ---- milho: fileiras verticais com textura (dupla face)
  const rowsOf = (f, spacing, inset = 2) => {
    const out = [];
    if (f.alongX) for (let z = f.z - f.d / 2 + inset; z <= f.z + f.d / 2 - inset; z += spacing) out.push([f.x - f.w / 2 + inset, z, f.x + f.w / 2 - inset, z]);
    else for (let x = f.x - f.w / 2 + inset; x <= f.x + f.w / 2 - inset; x += spacing) out.push([x, f.z - f.d / 2 + inset, x, f.z + f.d / 2 - inset]);
    return out;
  };
  {
    const rows = [];
    for (const f of fields) if (f.crop === 'corn') for (const r of rowsOf(f, low ? 4.2 : 2.7)) rows.push([...r, 3.3 + rng() * 0.5]);
    if (rows.length) {
      const m = std({ map: cornTexture(), alphaTest: 0.45, roughness: 0.9 });
      const mesh = new THREE.Mesh(rowsGeometry(rows, gy, 14, 7), m);
      mesh.castShadow = !low; // sem receber sombra: as fileiras escureceriam umas as outras
      group.add(mesh);
    }
  }
  // ---- trigo: tapete dourado a ~1 u do chao + bordas
  {
    const wf = fields.filter((f) => f.crop === 'wheat');
    const top = patchGeometry(wf, gy, 1.05, 12, [10, 10]);
    if (top) group.add(Object.assign(new THREE.Mesh(top, std({ map: wheatTopTexture(), roughness: 1 })), { receiveShadow: true }));
    const edges = [];
    for (const f of wf) {
      const x0 = f.x - f.w / 2, x1 = f.x + f.w / 2, z0 = f.z - f.d / 2, z1 = f.z + f.d / 2;
      edges.push([x0, z0, x1, z0, 1.15], [x1, z0, x1, z1, 1.15], [x1, z1, x0, z1, 1.15], [x0, z1, x0, z0, 1.15]);
    }
    if (edges.length) group.add(new THREE.Mesh(rowsGeometry(edges, gy, 12, 6), std({ map: wheatSideTexture(), alphaTest: 0.4, roughness: 1 })));
  }
  // ---- girassol: fileiras de caules + cabecas (instancias) viradas para o sol
  {
    const sf = fields.filter((f) => f.crop === 'sunflower');
    const rows = [], heads = [];
    const sp = low ? 4 : 2.8;
    for (const f of sf) for (const r of rowsOf(f, sp)) {
      rows.push([...r, 2.3]);
      if (f.near > (low ? 260 : 420)) continue; // cabecas so nos campos perto da estrada
      const len = Math.hypot(r[2] - r[0], r[3] - r[1]);
      for (let d = 0.8; d < len; d += sp * 0.8) {
        const k = d / len, x = r[0] + (r[2] - r[0]) * k + (rng() - 0.5) * 0.6, z = r[1] + (r[3] - r[1]) * k + (rng() - 0.5) * 0.6;
        heads.push([x, gy(x, z) + 2.1 + rng() * 0.5, z, 0.85 + rng() * 0.3]);
      }
    }
    if (rows.length) group.add(Object.assign(new THREE.Mesh(rowsGeometry(rows, gy, 14, 8), std({ map: sunflowerStemTexture(), alphaTest: 0.45 })), { castShadow: !low }));
    if (heads.length) {
      const hg = new THREE.CircleGeometry(0.9, 8);
      // face olhando exatamente para a direcao do sol (theme.sun = [cor, int, sx, sy, sz])
      const sn = track.def.farm?.face || track.theme?.sun || [0, 0, -95, 62, 55]; // face: para onde olham (na Fazenda, para quem chega)
      const sunYaw = Math.atan2(sn[4], sn[2]); // angulo no plano XZ apontando para o sol
      const sunElev = Math.atan2(sn[3], Math.hypot(sn[2], sn[4]));
      hg.rotateX(-Math.min(0.55, sunElev * 0.65)); // inclina para cima, olhando o sol (limitado ao meio-dia)
      hg.rotateY(Math.PI / 2 - sunYaw); // normal (+Z do CircleGeometry) aponta para (sx, sz)
      const im = new THREE.InstancedMesh(hg, std({ map: sunflowerHeadTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8, ...(track.def.farm?.face && { emissive: 0xffffff, emissiveMap: sunflowerHeadTexture(), emissiveIntensity: 0.5 }) }), heads.length);
      heads.forEach(([x, y, z, s], i) => im.setMatrixAt(i, matrix(x, y, z, (rng() - 0.5) * 0.14, s)));
      im.castShadow = !low;
      const reach = track.def.farm?.face ? 430 : 0; // Fazenda: do celeiro nao da para ver flor a 500 u
      tileInstances(group, im, 160, reach ? (i, mesh) => { mesh.userData.reach = reach; } : null, 0, 260);
    }
  }
  // ---- pasto: cerca de madeira em volta, vacas e alguns fardos
  const decoBales = [];
  const fence = { list: [], slots: [] }; // cerca do pasto: world.js a quebra quando um carro passa (slots: mourao e duas reguas por trecho)
  {
    const pf = fields.filter((f) => f.crop === 'pasture');
    const posts = [], rails = [];
    for (const f of pf) {
      if (f.near > 520) continue;
      const x0 = f.x - f.w / 2 + 1, x1 = f.x + f.w / 2 - 1, z0 = f.z - f.d / 2 + 1, z1 = f.z + f.d / 2 - 1;
      for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) {
        const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 4.5), yaw = Math.atan2(bz - az, bx - ax);
        for (let k = 0; k < n; k++) {
          const xa = ax + ((bx - ax) * k) / n, za = az + ((bz - az) * k) / n, xb = ax + ((bx - ax) * (k + 1)) / n, zb = az + ((bz - az) * (k + 1)) / n;
          const ya = gy(xa, za), yb = gy(xb, zb), seg = Math.hypot(xb - xa, zb - za);
          posts.push(matrix(xa, ya + 0.75, za, yaw, 1));
          fence.list.push({ x: (xa + xb) / 2, z: (za + zb) / 2, y: (ya + yb) / 2 });
          for (const h of [0.6, 1.25]) {
            const mt = matrix((xa + xb) / 2, (ya + yb) / 2 + h, (za + zb) / 2, yaw, 1);
            mt.multiply(new THREE.Matrix4().makeRotationZ(Math.atan2(yb - ya, seg))).multiply(new THREE.Matrix4().makeScale(seg + 0.1, 1, 1));
            rails.push(mt);
          }
        }
      }
    }
    const woodM = std({ map: TX.woodTexture(), color: 0xb08a66 });
    const pg = box(0.25, 1.5, 0.25), rg = box(1, 0.16, 0.08);
    const pi = new THREE.InstancedMesh(pg, woodM, Math.max(1, posts.length)), ri = new THREE.InstancedMesh(rg, woodM, Math.max(1, rails.length));
    posts.forEach((m, i) => pi.setMatrixAt(i, m)); rails.forEach((m, i) => ri.setMatrixAt(i, m));
    pi.count = posts.length; ri.count = rails.length;
    pi.castShadow = ri.castShadow = !low;
    tileInstances(group, pi, 160, (i, mesh, slot) => { fence.slots[i * 3] = { mesh, slot }; }, 0, 260);
    tileInstances(group, ri, 160, (i, mesh, slot) => { fence.slots[(i >> 1) * 3 + 1 + (i & 1)] = { mesh, slot }; }, 0, 260);
    // vacas
    const cows = [[], []];
    for (const f of pf) {
      if (f.near > 480) continue;
      const n = 3 + Math.floor(rng() * 5);
      for (let k = 0; k < n; k++) {
        const x = f.x + (rng() - 0.5) * (f.w - 12), z = f.z + (rng() - 0.5) * (f.d - 12);
        cows[rng() < 0.65 ? 0 : 1].push(matrix(x, gy(x, z), z, rng() * 6.28, 1.15, 1.15 * (1 + 0.01 * APOSE.graze))); // pastando (render/animals.js)
      }
      if (rng() < 0.6) for (let k = 0; k < 3; k++) { const x = f.x + (rng() - 0.5) * (f.w - 10), z = f.z + (rng() - 0.5) * (f.d - 10); decoBales.push(matrix(x, gy(x, z), z, rng() * 6.28)); }
    }
    cows.forEach((list, j) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(animalGeo(j === 0 ? 'cow' : 'cowB').far, /* pastos cercados ficam longe da estrada: modelo simples */ animalMaterial(j === 0 ? 'cow' : 'cowB').mat, list.length);
      const tint = new THREE.Color();
      list.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, animalTint(i, 90 + j, tint)); });
      im.castShadow = !low;
      tileInstances(group, im, 160, null, 0, 260);
    });
  }
  // fardos espalhados no restolho das lavouras aradas
  for (const f of fields) if (f.crop === 'plowed' && f.near < 420 && rng() < 0.5) {
    for (let k = 0; k < 4 + rng() * 5; k++) { const x = f.x + (rng() - 0.5) * (f.w - 8), z = f.z + (rng() - 0.5) * (f.d - 8); decoBales.push(matrix(x, gy(x, z), z, rng() * 6.28)); }
  }
  // ---- espantalhos nos campos de milho e trigo perto da estrada
  {
    const list = [];
    for (const f of fields) if ((f.crop === 'corn' || f.crop === 'wheat') && f.near < 380 && rng() < 0.45) {
      const x = f.x + (rng() - 0.5) * f.w * 0.5, z = f.z + (rng() - 0.5) * f.d * 0.5;
      list.push(matrix(x, gy(x, z) + (f.crop === 'corn' ? 0.6 : 0), z, rng() * 6.28, 1.15));
    }
    if (list.length) {
      const im = new THREE.InstancedMesh(scarecrowGeometry(), vcol(), list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = !low;
      group.add(im);
    }
  }

  // ---- fardos de feno: os da pista (colisao, quebram) + decorativos
  const baleSide = std({ map: strawTexture() }), baleEnd = std({ map: baleEndTexture() });
  const baleMats = [baleSide, baleEnd, baleEnd]; // cilindro: lado, topo, base
  {
    const hay = props.filter((p) => p.type === 'hay');
    if (hay.length) {
      const im = shade(new THREE.InstancedMesh(baleGeometry(), baleMats, hay.length));
      im.frustumCulled = false;
      hay.forEach((p, i) => {
        const mtx = matrix(p.x, p.y || gy(p.x, p.z), p.z, p.yaw + (i % 3 ? 0 : Math.PI / 2));
        im.setMatrixAt(i, p.dead ? new THREE.Matrix4().makeScale(0, 0, 0) : mtx);
        if (propsView) propsView.slot[p.idx] = { mesh: im, i, mtx }; // esconder ao bater / voltar na rodada nova
      });
      group.add(im);
    }
    if (decoBales.length) {
      const im = shade(new THREE.InstancedMesh(baleGeometry(), baleMats, decoBales.length));
      decoBales.forEach((m, i) => im.setMatrixAt(i, m));
      group.add(im);
    }
  }

  // ---- estruturas (celeiro, silos, moinho, casa, tratores) nas posicoes dos colisores
  const fans = [];
  let silo = 0;
  for (const p of props) {
    let m = null;
    if (p.type === 'barn') m = barnModel();
    else if (p.type === 'silo') m = siloModel(silo++ % 2 === 0);
    else if (p.type === 'windmill') { m = windmillModel(); fans.push(m.userData.fan); }
    else if (p.type === 'farmhouse') m = farmhouseModel();
    else if (p.type === 'tractor') m = tractorModel();
    if (!m) continue;
    const foot = p.type === 'barn' || p.type === 'farmhouse' ? 7 : p.type === 'silo' ? 3 : 1.5;
    const baseY = Math.min(gy(p.x, p.z), gy(p.x + foot, p.z + foot), gy(p.x - foot, p.z - foot), gy(p.x + foot, p.z - foot), gy(p.x - foot, p.z + foot)) - 0.15;
    m.position.set(p.x, baseY, p.z);
    m.rotation.y = -p.yaw;
    m.traverse((o) => { if (o.isMesh) { o.castShadow = !low; o.receiveShadow = true; } });
    group.add(m);
  }

  const corn = cornfield(track, group, { low, rng, gy });
  return {
    fence,
    group,
    /** Algum carro dentro do milharal (a musica de orgao toca). */
    get occupied() { return corn?.occupied || false; },
    update(t, cars = []) {
      for (const f of fans) f.rotation.z = -t * 2.2;
      corn?.update(t, cars);
    },
    /** Rodada nova: o milharal volta a ficar de pe. */
    restore() { corn?.restore(); },
  };
}

// ------------------------------------------------------------------ milharal que os carros derrubam
// so cai o pe que a carroceria encosta (caixa do carro: meia largura HALF_W, de BACK atras do centro ate a frente);
// FALL_T curto: o pe deita no instante em que o para-choque encosta
const CELL = 7, HALF_W = 1.45, BACK = 2.2, FRONT = 2.3, FALL_T = 0.06, PARTS = 700;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const UP = new THREE.Vector3(0, 1, 0), AX = new THREE.Vector3();

/** Pes de milho (instancias) na faixa `def.farm.cornfield`, inclusive sobre a pista. */
function cornfield(track, group, { low, rng, gy }) {
  const cf = track.def.farm?.cornfield;
  if (!cf) return null;
  const { N, X, Z, NX, NZ, ELEV } = track;
  const a = Math.floor(cf.from * N), b = Math.ceil(cf.to * N), step = low ? 2.2 : 1.5;
  // grade em (s, deslocamento lateral) com jitter: pes na estrada e alem dela
  const stalks = [];
  for (let i = a; i <= b; i += Math.max(1, Math.round(step / track.ds))) {
    for (let o = -cf.width; o <= cf.width; o += step) {
      const k = i % N, oo = o + (rng() - 0.5) * step * 0.8, along = (rng() - 0.5) * step * 0.8;
      const x = X[k] + NX[k] * oo - NZ[k] * along, z = Z[k] + NZ[k] * oo + NX[k] * along;
      if (track.terrain?.waterAt(x, z) || cf.clear?.(x, z)) continue;
      const onRoad = Math.abs(oo) <= track.HW[k] + track.verge;
      // nas bordas do milharal o milho rareia (sem degrau reto)
      if (Math.abs(oo) > cf.width - 12 && rng() < (Math.abs(oo) - (cf.width - 12)) / 12) continue;
      stalks.push({ x, z, y: onRoad ? ELEV[k] : gy(x, z), yaw: rng() * 6.28, h: (4.2 + rng() * 1.2) * (cf.high ?? 1), s: 0.9 + rng() * 0.3, state: 0, t0: 0, dx: 1, dz: 0 });
    }
  }
  // Cor e sombra das folhas pintadas na textura. O verso usa a mesma luz.
  const plane = new THREE.PlaneGeometry(2.35, 1).translate(0, 0.5, 0);
  const geo = mergeGeometries([plane, plane.clone().rotateY(Math.PI / 2)]);
  const mat = new THREE.MeshBasicMaterial({ map: stalkTexture(), alphaTest: 0.42, side: THREE.DoubleSide });
  // Folhas recortadas e sobrepostas: filtragem trilinear evita o custo
  // de oito amostras anisotropicas por camada.
  mat.map.anisotropy = 1;
  const tint = new THREE.Color();
  return crushField(group, stalks, {
    geo, mat, low, gy, bits: [0xd9b85c, 0x6f9530, 0x6f9530], ...(cf.trail && { half: cf.trail, back: 7, still: true }),
    color: (st) => { const band = Math.sin(st.x * 0.18 + Math.sin(st.z * 0.12) * 2 + st.z * 0.06); return tint.setHSL(0.11 + rng() * 0.13, 0.5, 0.56 + rng() * 0.18 + band * 0.15); },
    zone: (c) => { const f = c.near.idx / N; return f >= cf.from - 0.004 && f <= cf.to + 0.004 && Math.abs(c.near.d) <= cf.width; },
  });
}

/**
 * Plantas instanciadas { x, y, z, yaw, h, s } que cada carro derruba ao tocar e que ficam no chao (milho, flores, girassois).
 * `half`/`back`: meia largura do rastro e quanto ele alcanca atras do carro; `zone(c)`: o carro esta na lavoura?
 */
export function crushField(group, stalks, { geo, mat, low, gy, bits, color, zone, half = HALF_W, back = BACK, still = false }) {
  const im = new THREE.InstancedMesh(geo, mat, stalks.length);
  const tint = new THREE.Color();
  const q = new THREE.Quaternion(), qy = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const mtx = new THREE.Matrix4();
  // pe em pe (ang = 0) ou tombando/caido na direcao (dx, dz)
  const place = (st, ang, height = 1) => {
    qy.setFromAxisAngle(UP, st.yaw);
    if (ang > 0) { AX.set(st.dz, 0, -st.dx); q.setFromAxisAngle(AX, ang).multiply(qy); } else q.copy(qy);
    const width = st.s * (1 - ang * 0.31);
    p.set(st.x, st.y - 0.05 - (ang > 1 ? 0.25 : 0), st.z);
    st.mesh.setMatrixAt(st.slot, mtx.compose(p, q, sc.set(width, st.h * height, width)));
  };
  stalks.forEach((st, i) => {
    st.mesh = im; st.slot = i;
    place(st, 0);
    im.setColorAt(i, color(st));
  });
  // A planta inclinada pode ultrapassar o limite do setor em ate 6 unidades.
  tileInstances(group, im, 48, (i, mesh, slot) => {
    stalks[i].mesh = mesh;
    stalks[i].slot = slot;
  }, 6, 170);
  // grade espacial
  const grid = new Map();
  const key = (cx, cz) => cx * 73856093 ^ cz * 19349663;
  stalks.forEach((st, i) => { const k = key(Math.floor(st.x / CELL), Math.floor(st.z / CELL)); let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(i); });

  // folhas e palha voando (pool de instancias)
  const pg = new THREE.PlaneGeometry(0.5, 0.18);
  const pim = new THREE.InstancedMesh(pg, std({ side: THREE.DoubleSide, roughness: 1 }), PARTS);
  pim.frustumCulled = false;
  const parts = Array.from({ length: PARTS }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0 }));
  for (let i = 0; i < PARTS; i++) { pim.setMatrixAt(i, ZERO); pim.setColorAt(i, tint.set(bits[i % bits.length])); }
  group.add(pim);
  let pNext = 0, livePart = 0;
  const spawn = (st, sp) => {
    for (let n = 0; n < (low ? 1 : 3); n++) {
      const pp = parts[pNext]; pNext = (pNext + 1) % PARTS;
      if (pp.life <= 0) livePart++;
      pp.life = 0.9 + Math.random() * 0.7;
      pp.x = st.x + (Math.random() - 0.5); pp.y = st.y + (0.25 + Math.random() * 0.5) * st.h; pp.z = st.z + (Math.random() - 0.5);
      const k = 0.25 + Math.random() * 0.35;
      pp.vx = st.dx * sp * k + (Math.random() - 0.5) * 4; pp.vz = st.dz * sp * k + (Math.random() - 0.5) * 4; pp.vy = 2 + Math.random() * 4;
      pp.r = Math.random() * 6; pp.w = (Math.random() - 0.5) * 14;
    }
  };

  const falling = new Set();
  let last = null;
  const touched = [], dirty = new Set();
  const flush = () => {
    for (const mesh of dirty) mesh.instanceMatrix.needsUpdate = true;
    dirty.clear();
  };
  pim.visible = false;
  const view = {
    occupied: false,
    update(t, cars) {
      const dt = last === null ? 0 : Math.min(0.1, Math.max(0, t - last));
      last = t;
      view.occupied = false;
      for (const c of cars) {
        if (!c.alive || !c.near) continue;
        if (!zone(c)) continue;
        view.occupied = true;
        const sp = Math.hypot(c.vx || 0, c.vz || 0);
        if ((c.y || 0) > gy(c.x, c.z) + 2.6) continue; // no ar por cima do milho
        // contato pelo para-choque: segmento do centro ate a frente do carro (mais o que ele anda neste quadro)
        const hx = Math.cos(c.h), hz = Math.sin(c.h);
        const reach = FRONT + Math.max(0, (c.vx || 0) * hx + (c.vz || 0) * hz) * Math.max(dt, 1 / 60) * 1.5;
        const mx = c.x + hx * reach * 0.5, mz = c.z + hz * reach * 0.5;
        const cx = Math.floor(mx / CELL), cz = Math.floor(mz / CELL);
        for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) {
          const l = grid.get(key(cx + da, cz + db));
          if (l) for (const i of l) {
            const st = stalks[i];
            if (st.state === 2) continue;
            const dx = st.x - c.x, dz = st.z - c.z;
            const along = dx * hx + dz * hz, lateral = Math.abs(dx * hz - dz * hx);
            if (st.state || (sp < 0.4 && !still) || along < -back || along > reach || lateral > half) continue;
            st.state = 1; st.t0 = t; st.dx = sp > 1 ? c.vx / sp : hx; st.dz = sp > 1 ? c.vz / sp : hz;
            st.fallTo = 1.37 + Math.random() * 0.08;
            falling.add(i); touched.push(i);
            spawn(st, sp);
          }
        }
      }
      for (const i of falling) {
        const st = stalks[i], u0 = Math.min(1, (t - st.t0) / FALL_T);
        // ease-out: ja no primeiro quadro o pe esta quase deitado (sem atraso atras do carro)
        const u = Math.max(0.75, 1 - (1 - u0) * (1 - u0));
        // A palha se dobra sob o pneu e fica rente ao solo.
        const height = 1 - u + 0.64 * u;
        place(st, st.fallTo * u, height);
        if (u >= 1) { st.state = 2; falling.delete(i); }
        dirty.add(st.mesh);
      }
      flush();
      if (livePart > 0 && dt > 0) {
        livePart = 0;
        for (let i = 0; i < PARTS; i++) {
          const pp = parts[i];
          if (pp.life <= 0) continue;
          pp.life -= dt;
          if (pp.life <= 0) { pim.setMatrixAt(i, ZERO); continue; }
          livePart++;
          pp.vy -= 9 * dt; pp.vx *= 1 - 1.5 * dt; pp.vz *= 1 - 1.5 * dt;
          pp.x += pp.vx * dt; pp.y = Math.max(gy(pp.x, pp.z) + 0.05, pp.y + pp.vy * dt); pp.z += pp.vz * dt; pp.r += pp.w * dt;
          eu.set(pp.r, pp.r * 0.7, pp.r * 0.3);
          pim.setMatrixAt(i, mtx.compose(p.set(pp.x, pp.y, pp.z), q.setFromEuler(eu), sc.set(1, 1, 1)));
        }
        pim.visible = livePart > 0;
        pim.instanceMatrix.needsUpdate = true;
      }
    },
    restore() {
      falling.clear();
      for (const i of touched) {
        const st = stalks[i];
        st.state = 0;
        place(st, 0);
        dirty.add(st.mesh);
      }
      touched.length = 0;
      flush();
      last = null;
      view.occupied = pim.visible = false;
      for (let i = 0; i < PARTS; i++) { parts[i].life = 0; pim.setMatrixAt(i, ZERO); }
      livePart = 0;
      pim.instanceMatrix.needsUpdate = true;
    },
    count: stalks.length,
  };
  return view;
}
