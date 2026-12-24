// Cristo Redentor: uma superfície contínua (campo de distância + surface nets), para o manto, as mangas e o rosto se fundirem
// como na pedra-sabão. Medidas reais: 30 m de altura e 28 m de mão a mão. Os pés ficam em y = 0 e a frente é -z.
import * as THREE from 'three';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k); return b + (a - b) * h - k * h * (1 - h); };
const table = (rows, y) => { let k = 1; while (k < rows.length - 1 && rows[k][0] < y) k++; const a = rows[k - 1], b = rows[k], t = ss(a[0], b[0], y); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
const ell = (x, y, z, a, b, c) => { const q = Math.hypot(x / a, y / b, z / c), g = Math.hypot(x / (a * a), y / (b * b), z / (c * c)); return g < 1e-6 ? -Math.min(a, b, c) : (q * (q - 1)) / g; };
const cap = (x, y, z, ax, ay, az, bx, by, bz, r) => { const ux = bx - ax, uy = by - ay, uz = bz - az, t = clamp(((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz)); return Math.hypot(x - ax - ux * t, y - ay - uy * t, z - az - uz * t) - r; };

const BODY = [[0, 2.75, 2.15], [1, 2.6, 2], [6, 2.4, 1.85], [12, 2.45, 1.8], [17, 2.6, 1.75], [21, 2.8, 1.65], [23.2, 2.75, 1.45], [24.4, 1.8, 1.1], [25.3, 0.85, 0.8], [26.4, 0.7, 0.7]];
const SLEEVE = [[1, 18.6, 1.15], [3.5, 20, 1.05], [7, 21, 0.95], [10, 20.9, 0.95], [11.6, 20.4, 1]]; // |x|: barra de baixo da manga e meia espessura

function body(x, y, z) {
  const [rx, rz] = table(BODY, y), a = Math.atan2(x / rx, -z / rz), front = ss(-0.1, 0.5, Math.cos(a));
  let d = (Math.hypot(x / rx, z / rz) - 1) * Math.min(rx, rz);
  const hem = 7.6 - x * 0.95 * front, over = ss(hem - 0.15, hem + 0.15, y); // barra do manto, em diagonal na frente
  d -= (1 - over) * 0.17 * Math.cos(a * 15); // túnica em pregas retas até os pés
  d -= over * ss(25, 23.5, y) * 0.3;
  d -= over * ss(19, 15, y) * 0.11 * Math.sin((y * 0.85 - x * 1.25) * 2.1); // o pano puxado em diagonal
  d -= front * ss(16.5, 18, y) * ss(24.6, 23.4, y) * 0.15 * Math.sin((y - 0.3 * x * x) * 3.4); // pregas em U no peito
  const fall = (cx, w, y0, y1) => front * ss(w + 0.2, w - 0.1, Math.abs(x - cx)) * ss(y0 - 0.15, y0 + 0.15, y) * ss(y1, y1 - 1.5, y); // pontas do manto que caem dos braços
  d -= 0.34 * fall(1.95, 0.55, 8.2, 22.5) + 0.3 * fall(-2.05, 0.45, 11.5, 22);
  return Math.max(d, -y, y - 26.6);
}
function arm(ax, y, z) { // ax = |x|
  const [yb, hz] = table(SLEEVE, clamp(ax, 1, 11.6)), yt = 24.25 - 0.03 * ax, cy = (yt + yb) / 2, hy = (yt - yb) / 2, w = hz * (0.55 + 0.45 * ss(yb, yt, y)), r = 0.42;
  const qy = Math.abs(y - cy) - hy + r, qz = Math.abs(z) - w + r;
  let d = Math.hypot(Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qy, qz), 0) - r;
  d -= 0.12 * ss(yt - 0.3, yb + 0.8, y) * Math.sin(ax * 2.3 + (y - 22) * 1.3);
  d = Math.max(d, ax - 11.4, 0.4 - ax);
  d = Math.max(d, -Math.max(ell(ax - 11.6, (y - 22.2) * 0.62, z, 1.1, 0.95, 0.62), 0 - ax)); // boca da manga
  let h = Math.min(cap(ax, y, z, 9.8, 23.1, 0, 12.5, 23.25, -0.05, 0.47), ell(ax - 13, y - 23.25, z + 0.1, 0.85, 0.27, 0.6));
  for (let k = 0; k < 4; k++) h = smin(h, cap(ax, y, z, 13.3, 23.25, -0.5 + k * 0.32, 14.35 - Math.abs(k - 1.3) * 0.17, 23.2, -0.58 + k * 0.37, 0.17), 0.08);
  h = smin(h, cap(ax, y, z, 12.7, 23.3, -0.5, 13.3, 23.5, -0.95, 0.18), 0.12);
  return Math.min(d, h);
}
function head(x, y, z) {
  y -= 0.25; z += 0.28; const ax = Math.abs(x); // levemente à frente, olhando para baixo
  let d = ell(x, y - 27.5, z, 1.02, 1.5, 1.15);
  d = smin(d, ell(x, y - 26.45, z + 0.62, 0.68, 0.72, 0.5), 0.3); // barba
  d = smin(d, cap(x, y, z, 0, 27.75, -1.1, 0, 27.2, -1.36, 0.14), 0.16); // nariz
  d = smin(d, cap(ax, y, z, 0.1, 27.95, -1.12, 0.62, 27.95, -0.93, 0.1), 0.16); // sobrancelhas
  d = Math.max(d, -(ell(ax - 0.42, y - 27.68, z + 1.13, 0.24, 0.14, 0.2))); // olhos
  d = Math.max(d, -(ell(x, y - 26.83, z + 1.2, 0.34, 0.05, 0.16))); // boca
  let h = Math.max(ell(x, y - 27.7, z - 0.2, 1.3, 1.62, 1.3), -(ell(x, y - 27.25, z + 1.15, 0.86, 1.35, 0.95))); // cabelo repartido, aberto no rosto
  h = smin(h, cap(ax, y, z, 1.02, 27.3, 0.05, 1.12, 24.9, 0.1, 0.42), 0.3);
  h = smin(h, cap(x, y, z, 0, 27.3, 0.85, 0, 24.8, 0.75, 0.75), 0.3);
  h -= 0.05 * Math.sin(ax * 9 + y * 2.2);
  if (ax < 0.12) h += (0.12 - ax) * 0.5 * ss(28.4, 29.2, y);
  return smin(d, h, 0.08);
}
function sdf(x, y, z) {
  const ax = Math.abs(x);
  if (y < 17.5) return body(x, y, z);
  let d = ax < 4.5 ? body(x, y, z) : 9;
  if (y > 17.5 && y < 26) d = smin(d, arm(ax, y, z), ax < 4.5 ? 0.7 : 0.01);
  if (y > 24 && ax < 2.6) d = smin(d, head(x, y, z), 0.25);
  return d;
}

/** Malha da estátua com cor e oclusão por vértice. */
export function cristoGeometry(cell = 0.22) {
  const x0 = -15, y0 = -0.5, z0 = -3, nx = Math.ceil(30 / cell), ny = Math.ceil(30.6 / cell), nz = Math.ceil(6 / cell), sx = nx + 1, sy = ny + 1, S = new Float32Array(sx * sy * (nz + 1)), at = (i, j, k) => i + sx * (j + sy * k);
  for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) { const y = y0 + j * cell; for (let i = 0; i <= nx; i++) { const x = x0 + i * cell; S[at(i, j, k)] = Math.abs(x) > 4.6 && (y < 19.6 || y > 25.2) ? 1 : sdf(x, y, z0 + k * cell); } }
  const id = new Int32Array(S.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let px = 0, py = 0, pz = 0, n = 0;
    for (let e = 0; e < 12; e++) { // cruzamentos nas 12 arestas da célula
      const ax = e >> 2, u = e & 1, v = (e >> 1) & 1, a = ax === 0 ? [0, u, v] : ax === 1 ? [u, 0, v] : [u, v, 0], b = a.slice(); b[ax] = 1;
      const p = S[at(i + a[0], j + a[1], k + a[2])], q = S[at(i + b[0], j + b[1], k + b[2])]; if (p < 0 === q < 0) continue;
      const t = p / (p - q); px += a[0] + (ax === 0 ? t : 0); py += a[1] + (ax === 1 ? t : 0); pz += a[2] + (ax === 2 ? t : 0); n++;
    }
    if (n) { id[at(i, j, k)] = pos.length / 3; pos.push(x0 + (i + px / n) * cell, y0 + (j + py / n) * cell, z0 + (k + pz / n) * cell); }
  }
  const quad = (a, b, c, d, flip) => { if (Math.min(a, b, c, d) >= 0) idx.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); };
  for (let k = 1; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {
    const s = S[at(i, j, k)] < 0;
    if (s !== S[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== S[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== S[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const n = pos.length / 3, nor = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color(), stone = new THREE.Color(0xf1ece0), shade = new THREE.Color(0x8f8a80), h = 0.12;
  for (let q = 0; q < n; q++) {
    const x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2];
    let gx = sdf(x + h, y, z) - sdf(x - h, y, z), gy = sdf(x, y + h, z) - sdf(x, y - h, z), gz = sdf(x, y, z + h) - sdf(x, y, z - h); const l = Math.hypot(gx, gy, gz) || 1;
    gx /= l; gy /= l; gz /= l; nor.set([gx, gy, gz], q * 3);
    const open = clamp(sdf(x + gx * 0.7, y + gy * 0.7, z + gz * 0.7) / 0.7), g = Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5; // reentrância escurece
    c.copy(shade).lerp(stone, 0.25 + 0.75 * open).multiplyScalar(0.97 + 0.06 * (g - Math.floor(g))); col.set([c.r, c.g, c.b], q * 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx);
  return geo;
}
