// Europa: os monumentos. Ponte dos Reis, mercado de ferro e vidro, catedral, fonte, castelo, grande hotel, Estação Central,
// Ponte de Ferro, coreto, barragem e barcos. Medidas casadas com PLACES e os sólidos de sim/europaCity.js.
import * as THREE from 'three';
import { makeRng } from '/sim/rng.js';
import { PLACES, FOUNTAIN } from '/sim/europaCity.js';
import { box, cyl, P, join, pick, frac, tex } from './rio.js';

const STONE = 0xead9ba, PALE = 0xf6ead2, IRON = 0x2f4a40, SLATE = 0x4a5c88;
/** Arcos da Ponte dos Reis: altura da face de baixo em `s`, com pilares a cada BAY (compartilhado com a ponte que cai). */
export const BAY = 40;
export function archUnder(s0, s, deck) { const u = ((((s - s0) % BAY) + BAY) % BAY) - BAY / 2, h = BAY / 2 - 3.6; return Math.abs(u) >= h ? -10 : -3.4 + (deck - 1.5 + 3.4) * Math.sqrt(1 - (u / h) ** 2); }
export const statue = (c = 0xe8dcc4) => join([P(box(2.2, 0.5, 2.2), c, 0, 0.25, 0), P(box(1.7, 2.2, 1.7), c, 0, 1.5, 0), P(box(2.1, 0.3, 2.1), c, 0, 2.7, 0), P(cyl(0.42, 0.75, 2.4, 9), c, 0, 4, 0), P(new THREE.SphereGeometry(0.62, 9, 7).scale(1, 1.05, 0.72), c, 0, 5.35, 0), P(new THREE.SphereGeometry(0.3, 9, 7), c, 0, 6.2, 0), P(cyl(0.14, 0.17, 1.5, 6), c, 0.75, 5.9, 0, 0, 0, -0.7), P(cyl(0.14, 0.16, 1.3, 6), c, -0.65, 5, 0.2, 0.4, 0, 0.3), P(cyl(0.05, 0.05, 3.4, 5), c, 1.3, 5.6, 0), P(new THREE.ConeGeometry(0.62, 1.4, 6).scale(1, 1, 0.4), c, 0, 4.9, 0.35)]);
/** Torre redonda com cone azul e bandeira. */
export const turret = (r, h, roof = SLATE, flag = true, c = 0xe6d4b2) => {
  const p = [P(cyl(r, r * 1.05, h, 14), c, 0, h / 2, 0), P(cyl(r * 1.18, r * 1.02, 1.4, 14), 0xf0dfbe, 0, h, 0), P(new THREE.ConeGeometry(r * 1.3, r * 2.6, 14), roof, 0, h + 0.7 + r * 1.3, 0)];
  for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283; p.push(P(box(r * 0.36, 1.1, 0.5).rotateY(-a + Math.PI / 2), 0xe0ccaa, Math.cos(a) * r * 1.12, h + 1.2, Math.sin(a) * r * 1.12)); }
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.4; p.push(P(box(0.25, 1.7, 0.6).rotateY(-a), k % 2 ? 0xffc46a : 0x4a3a30, Math.cos(a) * r * 1.02, h * (0.45 + (k % 3) * 0.17), Math.sin(a) * r * 1.02)); }
  if (flag) p.push(P(cyl(0.06, 0.08, 4.4, 5), 0xd8c8a8, 0, h + r * 2.6 + 2.4, 0), P(box(2.6, 1.3, 0.06), 0xc22230, 1.35, h + r * 2.6 + 3.8, 0));
  return join(p);
};

/** Penhasco em degraus: blocos de sete lados com parede quase vertical, cada um recuado, girado e com o seu tom. */
const crag = () => join([[1, -1, 0.75], [0.9, -0.3, 0.5], [0.74, 0.18, 0.42], [0.55, 0.58, 0.36], [0.32, 0.92, 0.26]].map(([r, y, h], k) => {
  const g = cyl(r * 0.9, r, h, 7), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const a = Math.round(Math.atan2(p.getZ(i), p.getX(i)) * 1.114), q = Math.hypot(p.getX(i), p.getZ(i)) < 0.01 ? 0 : 0.78 + 0.36 * frac(Math.sin(a * 7.3 + k * 3.1) * 91.7); p.setX(i, p.getX(i) * q); p.setZ(i, p.getZ(i) * q); }
  return P(g.rotateY(k * 1.1), [0xb8b0aa, 0xe2d8cc, 0xc4bab2, 0xf0e6d8, 0xd0c6bc][k], (frac(k * 0.37) - 0.5) * 0.3, y + h / 2, (frac(k * 0.61) - 0.5) * 0.3);
}));
export function buildMarks(kit) {
  const { track, root, gy, inst, mesh, unit, loc, V, V2, PL, wall, slate, tiles, glow, lampMat, C, low } = kit, T = track.terrain;
  const near = track.newNear(), rng = makeRng(414), covers = [], spin = [];
  const glass = glow(new THREE.MeshStandardMaterial({ color: 0xa9c6d4, emissive: 0xffa94d, emissiveIntensity: 0.2, transparent: true, opacity: 0.42, roughness: 0.12, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }), 0.16, 0.5);
  const box3 = (list, b, a, q, y, w, h, d, c) => list.push({ ...loc(b, a, q), y, sx: w, sy: h, sz: d, c });

  // ---------------------------------------------------------------- pontes
  const spanOf = (i0) => { let a = i0, b = i0; while (track.BRIDGE[(a - 1 + track.N) % track.N]) a--; while (track.BRIDGE[(b + 1) % track.N]) b++; return [a * track.ds, b * track.ds]; };
  const mid = (x, z) => { track.nearest(x, z, -1, near); return near.idx; }, big = track.def.bigActions[0];
  {
    const [s0, s1] = spanOf(mid(-414, -195)), cut = [big.from * track.length, big.to * track.length], gone = (s) => s > cut[0] - 0.5 && s < cut[1] + 0.5, body = [], rail = [], post = [], lamps = [], piers = [];
    for (let s = s0 - 6; s < s1 + 6; s += 1.6) {
      if (gone(s)) continue; const p = track.pointAt(s), y = track.elevAt(s), w = track.edgeAt(p.idx) * 2 + 2.6, u = Math.min(y - 1.5, archUnder(s0, s, y)), yaw = Math.atan2(p.tz, p.tx);
      body.push({ x: p.x, z: p.z, yaw, y: u, sx: 1.75, sy: y - 0.12 - u, sz: w, c: 0xffffff });
    }
    for (let s = s0 - 4; s < s1 + 4; s += 2.2) { if (gone(s)) continue; const p = track.pointAt(s), y = track.elevAt(s), d = track.edgeAt(p.idx) + 0.7; for (const e of [-1, 1]) rail.push({ x: p.x + p.nx * d * e, z: p.z + p.nz * d * e, y, yaw: Math.atan2(p.tz, p.tx), c: 0xf6e9cf }); }
    for (let s = s0, k = 0; s < s1 + 4; s += BAY / 2, k++) { if (gone(s)) continue; const p = track.pointAt(s), y = track.elevAt(s), d = track.edgeAt(p.idx) + 1.5, yaw = Math.atan2(p.tz, p.tx); for (const e of [-1, 1]) { const o = { x: p.x + p.nx * d * e, z: p.z + p.nz * d * e, y: y - 0.3, yaw: yaw + (e > 0 ? Math.PI : 0) }; if (k % 2) lamps.push({ ...o, y: y + 0.9 }); else post.push(o); if (k % 2 === 0) piers.push({ x: p.x + p.nx * (d + 1.2) * e, z: p.z + p.nz * (d + 1.2) * e, y: -10, yaw, sx: 7.6, sy: 14.5, sz: 5.4, c: 0xf2e2c4 }); } }
    inst(unit, wall('liso'), body); inst(kit.balustrade, V, rail); inst(statue(), V, post); inst(unit, wall('liso'), piers);
    kit.bridgeLamps = lamps;
  }
  {
    const [s0, s1] = spanOf(mid(980, -180)), B = [], G = 0x4d6b50, beams = [], floor = [];
    const q = new THREE.Quaternion(), top = [], up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), beam = (a, b, t, list = beams) => { v.subVectors(b, a); const l = v.length(); list.push(m4.compose(a.clone().add(b).multiplyScalar(0.5), q.setFromUnitVectors(up, v.divideScalar(l)), new THREE.Vector3(t, l, t)).clone()); };
    const at = (s, e, h) => { const p = track.pointAt(s), d = (track.edgeAt(p.idx) + 1.1) * e; return new THREE.Vector3(p.x + p.nx * d, track.elevAt(s) + h, p.z + p.nz * d); };
    const a0 = s0 + 14, a1 = s1 - 14, n = Math.round((a1 - a0) / 11), st = (a1 - a0) / n, H = (k) => (k === 0 || k === n ? 0 : 11.5 + 2.5 * Math.sin((k / n) * Math.PI));
    for (let k = 0; k < n; k++) { const s = a0 + k * st, t = s + st; for (const e of [-1, 1]) { beam(at(s, e, H(k)), at(t, e, H(k + 1)), 0.95); beam(at(s, e, -0.4), at(t, e, -0.4), 0.95); beam(at(s, e, 1.3), at(t, e, 1.3), 0.22); if (k) beam(at(s, e, -0.4), at(s, e, H(k)), 0.6); if (k && k < n - 1) { beam(at(s, e, -0.2), at(t, e, H(k + 1)), 0.42); beam(at(s, e, H(k)), at(t, e, -0.2), 0.42); } } if (k > 1 && k < n - 1) { beam(at(s, -1, H(k)), at(s, 1, H(k)), 0.45, top); beam(at(s, -1, H(k)), at(t, 1, H(k + 1)), 0.28, top); } }
    const iron = new THREE.MeshStandardMaterial({ color: G, roughness: 0.55, metalness: 0.35 });
    for (const list of [beams, top]) { const im = new THREE.InstancedMesh(box(1, 1, 1), iron, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = !low; im.receiveShadow = true; im.computeBoundingSphere(); root.add(im); if (list === top) covers.push({ m: im, x0: 930, x1: 1030, z0: -335, z1: -30 }); } // as travessas de cima somem com carro na ponte
    for (let s = s0 - 6; s < s1 + 6; s += 4) { const p = track.pointAt(s), y = track.elevAt(s), w = track.edgeAt(p.idx) * 2 + 2; B.push({ x: p.x, z: p.z, yaw: Math.atan2(p.tz, p.tx), y: y - 1.5, sx: 4.2, sy: 1.35, sz: w, c: 0x566e58 }); }
    for (const s of [s0 + 4, s0 + (s1 - s0) * 0.35, s0 + (s1 - s0) * 0.65, s1 - 4]) { const p = track.pointAt(s), y = track.elevAt(s); floor.push({ x: p.x, z: p.z, yaw: Math.atan2(p.tz, p.tx), y: -10, sx: 9, sy: y + 8.4, sz: track.edgeAt(p.idx) * 2 + 7, c: 0xe8d8b8 }); }
    inst(unit, PL, B); inst(unit, wall('castelo'), floor);
  }

  // ---------------------------------------------------------------- Mercado das Flores: nave de ferro e vidro sobre a rua
  {
    const [x0, z0, x1, z1] = PLACES.mercado, cz = (z0 + z1) / 2, W = (z1 - z0) / 2, len = x1 - x0, g = new THREE.Group(); root.add(g);
    const floor = (x) => { track.nearest(x, -505, -1, near); return track.elevAt(near.s); }, base = 0, prof = []; // perfil: abas baixas, nave alta e lanterna
    for (let k = 0; k <= 10; k++) { const a = Math.PI * (k / 10); prof.push([-Math.cos(a) * W, 12 + Math.sin(a) * 13]); }
    const rib = (y0) => { const p = []; for (let k = 1; k < prof.length; k++) { const [a, b] = [prof[k - 1], prof[k]], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy); p.push(P(box(0.45, 0.5, l + 0.2).rotateX(-Math.atan2(dy, dz)), IRON, 0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2)); const q = 0.86, c = [(a[0] + b[0]) / 2 * q, 12 + ((a[1] + b[1]) / 2 - 12) * q]; p.push(P(box(0.2, 0.2, l * q).rotateX(-Math.atan2(dy, dz)), IRON, 0, c[1], c[0])); } for (const s of [-1, 1]) p.push(P(cyl(0.34, 0.42, 12, 8), IRON, 0, 6, s * W), P(cyl(0.62, 0.7, 1.4, 8), IRON, 0, 0.7, s * W), P(box(0.9, 0.5, 0.9), 0xc9a24a, 0, 11.8, s * W), P(box(0.3, 0.3, 5).rotateX(s * 0.75), IRON, 0, 11, s * (W - 1.8))); return join(p); };
    const ribs = []; for (let x = x0; x <= x1 + 0.1; x += 16.8) ribs.push({ x, y: base, z: cz }); inst(rib(), V, ribs, { to: g });
    const purl = []; for (const [z, y] of prof) purl.push({ x: (x0 + x1) / 2, y, z: cz + z, sx: len, sy: 0.24, sz: 0.24, c: IRON }); purl.push({ x: (x0 + x1) / 2, y: 27.6, z: cz - 5, sx: len, sy: 0.3, sz: 0.3, c: IRON }, { x: (x0 + x1) / 2, y: 27.6, z: cz + 5, sx: len, sy: 0.3, sz: 0.3, c: IRON }); inst(unit, PL, purl, { to: g });
    const pos = [], idx = []; const quad = (a, b, c, d) => { const i = pos.length / 3; pos.push(...a, ...b, ...c, ...d); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    for (let k = 1; k < prof.length; k++) if (k !== 5 && k !== 6) quad([x0, prof[k - 1][1], cz + prof[k - 1][0]], [x1, prof[k - 1][1], cz + prof[k - 1][0]], [x1, prof[k][1], cz + prof[k][0]], [x0, prof[k][1], cz + prof[k][0]]);
    for (const s of [-1, 1]) { quad([x0, 24.4, cz + s * 5.5], [x1, 24.4, cz + s * 5.5], [x1, 27.8, cz + s * 5.2], [x0, 27.8, cz + s * 5.2]); quad([x0, 27.8, cz + s * 5.2], [x1, 27.8, cz + s * 5.2], [x1, 30, cz], [x0, 30, cz]); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setIndex(idx); pg.computeVertexNormals(); const roof = mesh(pg, glass, 0, 0, 0, 0, g); roof.castShadow = false; roof.renderOrder = 3;
    covers.push({ m: roof, x0: x0 - 6, x1: x1 + 42, z0: z0 - 4, z1: z1 + 4 });
    const fan = tex(512, 256, (q) => { q.clearRect(0, 0, 512, 256); q.fillStyle = 'rgba(255,190,96,.55)'; q.beginPath(); q.ellipse(256, 256, 250, 246, 0, Math.PI, 0); q.fill(); q.strokeStyle = '#2f4a40'; q.lineWidth = 9; q.stroke(); q.lineWidth = 5; for (let k = 1; k < 12; k++) { const a = (k / 12) * Math.PI; q.beginPath(); q.moveTo(256, 256); q.lineTo(256 - Math.cos(a) * 250, 256 - Math.sin(a) * 246); q.stroke(); } for (const r of [0.4, 0.7]) { q.beginPath(); q.ellipse(256, 256, 250 * r, 246 * r, 0, Math.PI, 0); q.stroke(); } }, false);
    for (const x of [x0, x1]) { const m = mesh(new THREE.PlaneGeometry(W * 2, 13), glow(new THREE.MeshStandardMaterial({ map: fan, emissiveMap: fan, emissive: 0xffc070, transparent: true, side: THREE.DoubleSide, depthWrite: false }), 0.4, 1.1), x, 18.5, cz, Math.PI / 2, g); m.castShadow = false; m.renderOrder = 3; }
    const st = [], lamps = []; for (let x = x0 + 5; x < x1; x += 6.4) for (const [z, f] of [[z0 + 5, 1], [z1 - 5, -1], [z0 - 5, 1]]) if (kit.free(x, z, 2.2) && frac(x * 0.713 + z) < 0.9) st.push({ x, z, y: gy(x, z), yaw: f > 0 ? Math.PI : 0, c: pick([0xffffff, 0xf6d8c8, 0xd84a4a, 0xf2c04a, 0x5f9a6a], frac(x * 0.317 + z * 0.1)) });
    kit.stalls = st; for (let x = x0 + 8; x < x1; x += 12) for (const s of [-1, 0, 1]) lamps.push({ x, z: cz + s * 13, y: 10.6 + (s ? 0 : 4), sx: 1, sy: 0.7, sz: 1 }); inst(cyl(0.24, 0.6, 1, 8), lampMat, lamps, { cast: false, to: g });
    const sign = tex(1024, 128, (q) => { q.fillStyle = '#2f4a40'; q.fillRect(0, 0, 1024, 128); q.strokeStyle = '#d8b050'; q.lineWidth = 8; q.strokeRect(8, 8, 1008, 112); q.fillStyle = '#ffe3a0'; q.font = 'bold 74px serif'; q.textAlign = 'center'; q.fillText('MERCADO DAS FLORES', 512, 90); }, false), sm = glow(new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: 0xffffff }), 0.25, 0.8);
    mesh(new THREE.PlaneGeometry(26, 3.2), sm, x0 - 0.6, 13.6, cz, Math.PI / 2, g); mesh(new THREE.PlaneGeometry(26, 3.2), sm, x1 + 0.6, 13.6, cz, -Math.PI / 2, g);
  }

  // ---------------------------------------------------------------- Catedral
  {
    const b = { x: -110, z: -600, yaw: 0 }, y0 = 0, W = [], S = [], c = 0xffffff, R = [], parts = [], hide = new THREE.Group(); root.add(hide);
    // torres gêmeas de três andares, com pináculos e agulha vazada
    for (const s of [-1, 1]) {
      const a = s * 17; for (const [w, h, y] of [[14, 30, 0], [12, 22, 30], [9.6, 13, 52]]) { box3(W, b, a, 24, y0 + y, w, h, w, c); box3(S, b, a, 24, y0 + y + h - 0.6, w + 1.4, 1, w + 1.4, PALE); for (const i of [-1, 1]) for (const j of [-1, 1]) { box3(S, b, a + (i * w) / 2, 24 + (j * w) / 2, y0 + y, 1.9, h + 1, 1.9, 0xeedfc2); parts.push(P(new THREE.ConeGeometry(1.15, 6.4, 4).rotateY(Math.PI / 4), STONE, a + (i * w) / 2, y0 + y + h + 4, 24 + (j * w) / 2)); } }
      parts.push(P(new THREE.ConeGeometry(5.4, 34, 8), 0xe2d2b2, a, y0 + 82, 24), P(cyl(0.12, 0.16, 4, 5), 0xd8b050, a, y0 + 100.6, 24), P(box(1.8, 0.24, 0.24), 0xd8b050, a, y0 + 101.4, 24));
      for (let k = 0; k < 7; k++) for (let j = 0; j < 8; j++) { const e = (j / 8) * 6.283, r = 5.4 * (1 - (k + 0.6) / 7.6); parts.push(P(new THREE.ConeGeometry(0.42, 1.5, 4), PALE, a + Math.cos(e) * r, y0 + 66.4 + k * 4.4, 24 + Math.sin(e) * r)); }
    }
    box3(W, b, 0, 22, y0, 21, 42, 12, c); box3(S, b, 0, 22, y0 + 42, 22, 1, 13, PALE); parts.push(P(new THREE.ConeGeometry(9, 13, 4).rotateY(Math.PI / 4).scale(1.1, 1, 0.45), STONE, 0, y0 + 48.6, 27)); // empena
    for (let k = -9; k <= 9; k += 2.25) parts.push(P(box(0.5, 6, 0.5), PALE, k, y0 + 37.6, 28.6)); parts.push(P(box(21, 0.7, 1), PALE, 0, y0 + 41, 28.6), P(box(21, 0.7, 1), PALE, 0, y0 + 34.6, 28.6)); // galeria dos reis
    const rose = tex(512, 512, (g, w) => { g.clearRect(0, 0, w, w); g.translate(256, 256); g.fillStyle = '#f6ead0'; g.beginPath(); g.arc(0, 0, 254, 0, 7); g.fill(); for (let q = 0; q < 16; q++) { g.save(); g.rotate((q / 16) * Math.PI * 2); g.fillStyle = ['#5a7ad8', '#d8566a', '#e8a840', '#58a88c'][q % 4]; g.beginPath(); g.ellipse(172, 0, 58, 25, 0, 0, 7); g.fill(); g.fillStyle = ['#e8a840', '#7a62c8', '#d8566a', '#5a7ad8'][q % 4]; g.beginPath(); g.ellipse(82, 0, 30, 12, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(0, 0, 38, 0, 7); g.fill(); }, false);
    const rm = mesh(new THREE.CircleGeometry(7.2, 40), glow(new THREE.MeshStandardMaterial({ map: rose, emissiveMap: rose, emissive: 0xffffff, roughness: 0.6 }), 0.55, 1.4), b.x, y0 + 25.6, b.z + 28.2); rm.castShadow = false;
    parts.push(P(new THREE.TorusGeometry(7.4, 0.7, 6, 40), PALE, 0, y0 + 25.6, 28.3));
    for (const [a, w, h] of [[-17, 5, 11], [0, 7.4, 14], [17, 5, 11]]) { // portais em ogiva com arquivoltas
      const z = Math.abs(a) > 1 ? 31.1 : 28.1; for (let k = 0; k < 4; k++) { const sh = new THREE.Shape(), r = w / 2 + 1.7 - k * 0.55, q = h + 1.6 - k * 0.8; sh.moveTo(-r, 0); sh.lineTo(-r, q * 0.55); sh.quadraticCurveTo(-r, q * 0.9, 0, q); sh.quadraticCurveTo(r, q * 0.9, r, q * 0.55); sh.lineTo(r, 0); sh.closePath(); parts.push(P(new THREE.ExtrudeGeometry(sh, { depth: 1.6 - k * 0.3, bevelEnabled: false, curveSegments: 6 }), [PALE, 0xd8c6a4, PALE, 0x5a3422][k], a, y0, z)); } parts.push(P(new THREE.ConeGeometry(w * 0.85, w * 1.05, 4).rotateY(Math.PI / 4).scale(1, 1, 0.3), STONE, a, y0 + h + 3.4, z + 0.8));
    }
    // corpo: nave, transepto por onde passa o desvio (y 7) e coro, com contrafortes e arcobotantes
    for (const [q0, q1] of [[-7, 16], [-90, -37]]) { const m = (q0 + q1) / 2, d = q1 - q0; box3(W, b, 0, m, y0, 20, 33, d, c); for (const s of [-1, 1]) box3(W, b, s * 15.5, m, y0, 11, 15, d, c); box3(S, b, 0, m, y0 + 33, 21, 0.8, d + 0.6, PALE); R.push({ x: b.x, z: b.z + m, y: y0 + 33.6, sx: d, sy: 12, sz: 21.5, yaw: Math.PI / 2, c: SLATE });
      for (let z = q0 + 3; z < q1; z += 8) for (const s of [-1, 1]) { box3(S, b, s * 24, z, y0, 2.4, 24, 1.7, 0xeedfc2); parts.push(P(new THREE.ConeGeometry(1.2, 5, 4).rotateY(Math.PI / 4), STONE, s * 24, y0 + 26.4, z), P(box(14.6, 1, 1).rotateZ(-s * 0.5), PALE, s * 17, y0 + 25, z)); } }
    const TZ = -22; // eixo do transepto (z -622)
    for (const s of [-1, 1]) for (const a of [-35, 35]) box3(W, b, a, TZ + s * 13, y0, 50, 32, 3, c);
    for (const s of [-1, 1]) { const g2 = (a, q, w, h, y) => hideW.push({ x: b.x + a, z: b.z + q, y, sx: 3, sy: h, sz: w, c, yaw: 0 }); if (s < 0) var hideW = []; g2(s * 60, TZ - 11.4, 5, 32, y0); g2(s * 60, TZ + 11.4, 5, 32, y0); g2(s * 60, TZ, 26, 11, y0 + 21); }
    inst(unit, wall('gotico'), hideW, { to: hide }); const RT = [{ x: b.x, z: b.z + TZ, y: y0 + 32, sx: 124, sy: 13, sz: 29, yaw: 0, c: SLATE }];
    const ridge = new THREE.BufferGeometry(); { const p = [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], [-0.5, 1, 0], [0.5, 1, 0]], f = [[0, 4, 5], [0, 5, 1], [2, 5, 4], [2, 4, 3], [1, 5, 2], [3, 4, 0]].flat(); ridge.setAttribute('position', new THREE.Float32BufferAttribute(f.flatMap((i) => p[i]), 3)); ridge.setAttribute('uv', new THREE.Float32BufferAttribute(f.flatMap((i) => [p[i][0] * 10, p[i][1] * 3 + p[i][2]]), 2)); ridge.computeVertexNormals(); }
    inst(ridge, slate, R); inst(ridge, slate, RT, { to: hide }); covers.push({ m: hide, x0: -200, x1: -20, z0: -650, z1: -596 });
    parts.push(P(new THREE.ConeGeometry(2.6, 26, 8), SLATE, 0, y0 + 56, -46), P(cyl(17, 17, 24, 12, 1), STONE, 0, y0 + 12, -92), P(new THREE.ConeGeometry(18, 11, 12), SLATE, 0, y0 + 29.5, -92));
    const cand = []; for (let a = -52; a <= 52; a += 8) for (const s of [-1, 1]) { box3(S, b, a, TZ + s * 10.6, y0 + 6, 1.4, 26, 1.4, PALE); cand.push({ x: b.x + a + 4, z: b.z + TZ + s * 10.6, y: y0 + 12, sx: 0.5, sy: 0.9, sz: 0.5 }); } inst(unit, lampMat, cand, { cast: false });
    inst(unit, wall('gotico'), W, { size: 400 }); inst(unit, PL, S, { size: 400 }); mesh(join(parts), V, b.x, 0, b.z);
  }

  // ---------------------------------------------------------------- fonte monumental da praça
  let water = null;
  {
    const { x, z } = FOUNTAIN, y = gy(x, z), s = 0xf0e2c8;
    mesh(join([P(cyl(9.6, 9.9, 1.3, 40), s, 0, 0.65, 0), P(cyl(9.95, 9.95, 0.3, 40), 0xfff4de, 0, 1.4, 0), P(cyl(1.9, 2.6, 3, 12), s, 0, 2.4, 0), P(cyl(4.6, 1.6, 0.9, 24), s, 0, 4.2, 0), P(cyl(0.9, 1.3, 2.4, 10), s, 0, 5.6, 0), P(cyl(2.7, 0.9, 0.7, 20), s, 0, 7, 0), P(cyl(0.4, 0.7, 1.8, 8), s, 0, 8.2, 0), ...[0, 1, 2, 3].flatMap((k) => { const a = k * 1.57 + 0.78; return [P(new THREE.SphereGeometry(0.75, 8, 6).scale(1, 1.4, 1), s, Math.cos(a) * 4.8, 2.6, Math.sin(a) * 4.8), P(new THREE.SphereGeometry(0.4, 8, 6), s, Math.cos(a) * 4.8, 3.9, Math.sin(a) * 4.8)]; })]), V, x, y, z);
    const pondM = glow(new THREE.MeshStandardMaterial({ color: 0x3fa0a8, emissive: 0x7fe0e0, roughness: 0.1 }), 0.12, 0.6); for (const [r, h] of [[9.2, 1.25], [4.3, 4.6], [2.5, 7.3]]) mesh(new THREE.CircleGeometry(r, 30).rotateX(-Math.PI / 2), pondM, x, y + h, z).castShadow = false;
    const jet = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float t, k; varying vec2 u; void main() { float n = fract(sin(floor(u.x * 44.) * 91.7) * 4375.5), d = fract(u.y * 1.6 + t * 1.5 + n); float a = smoothstep(.75, .1, d) * step(.25, n) * (0.35 + .5 * u.y); gl_FragColor = vec4(mix(vec3(1., .93, .88), vec3(.72, .9, 1.), k), a * .75); }' });
    const lathe = (pts) => new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), 40), arc = (r0, y1, r1, y2, up) => Array.from({ length: 9 }, (_, i) => { const e = i / 8; return [r0 + (r1 - r0) * e, y1 + (y2 - y1) * e + up * 4 * e * (1 - e)]; }).reverse();
    for (const p of [arc(0.2, 9.4, 2.3, 7.4, 2), arc(2.6, 7.2, 4.2, 4.7, 0.8), arc(4.5, 4.5, 7.6, 1.3, 1.1)]) { const m = mesh(lathe(p), jet, x, y, z); m.castShadow = m.receiveShadow = false; m.renderOrder = 4; } water = jet;
  }

  // ---------------------------------------------------------------- castelo sobre o penhasco
  {
    const y = gy(590, -790), W = [], S = [], b = { x: 592, z: -828, yaw: 0 }, c = 0xffffff, mn = [], rf = [], tw = [];
    const curtain = (a0, q0, a1, q1, h = 13) => { const l = Math.hypot(a1 - a0, q1 - q0), yaw = Math.atan2(q1 - q0, a1 - a0), mx = b.x + (a0 + a1) / 2, mz = b.z + (q0 + q1) / 2; W.push({ x: mx, z: mz, y: y - 14, yaw, sx: l, sy: h + 14, sz: 3.4, c }); for (let k = 1.4; k < l - 1; k += 2.8) S.push({ x: b.x + a0 + ((a1 - a0) * k) / l, z: b.z + q0 + ((q1 - q0) * k) / l, yaw, y: y + h, sx: 1.5, sy: 1.4, sz: 3.6, c: 0xeedcba }); };
    curtain(-128, 46, -24, 46); curtain(24, 46, 128, 46); curtain(-128, 46, -128, -40); curtain(128, 46, 128, -40); curtain(-128, -40, 128, -40, 16);
    for (const [a, q, r, h] of [[-128, 46, 6.5, 24], [128, 46, 6.5, 24], [-128, -40, 7, 28], [128, -40, 7, 28], [-24, 46, 5.4, 25], [24, 46, 5.4, 25], [-76, 46, 4.6, 19], [76, 46, 4.6, 19]]) tw.push([b.x + a, y - 14, b.z + q, r, h + 14]);
    W.push({ x: b.x, z: b.z + 46, y: y + 9, sx: 46, sy: 9, sz: 8, c }, { x: b.x - 13, z: b.z + 46, y: y - 14, sx: 18, sy: 23, sz: 8, c }, { x: b.x + 13, z: b.z + 46, y: y - 14, sx: 18, sy: 23, sz: 8, c }); // portão
    for (const [a, q, w, h, d, r] of [[0, 0, 62, 27, 26, 13], [-44, -6, 34, 21, 24, 10], [44, -4, 36, 23, 26, 11], [0, -16, 28, 38, 22, 15], [-20, 12, 14, 32, 14, 11], [22, 14, 14, 30, 13, 10]]) { W.push({ x: b.x + a, z: b.z + q, y: y - 2, sx: w, sy: h + 2, sz: d, c }); S.push({ x: b.x + a, z: b.z + q, y: y + h, sx: w + 1.4, sy: 0.9, sz: d + 1.4, c: PALE }); rf.push({ x: b.x + a, z: b.z + q, y: y + h + 0.8, sx: w, sy: r, sz: d, c: SLATE }); }
    for (const [a, q, r, h] of [[-32, 14, 4.6, 40], [32, 15, 4.6, 42], [-62, 6, 5, 33], [63, 8, 5, 34], [-14, -28, 5.6, 58], [15, -26, 5, 54], [0, 16, 3.6, 46], [-9, 18, 2.6, 40], [9, 18, 2.6, 40]]) tw.push([b.x + a, y, b.z + q, r, h]);
    inst(unit, wall('castelo'), W, { size: 400 }); inst(unit, PL, S, { size: 200, detail: 420 }); inst(new THREE.ConeGeometry(0.707, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), rf, { size: 400 });
    mesh(join(tw.map(([x, yy, z, r, h]) => turret(r, h).translate(x - b.x, yy, z - b.z))), V, b.x, 0, b.z);
    const win = []; for (const [a, q, w, h, n] of [[0, 13.1, 56, 27, 9], [-44, 6.1, 30, 21, 5], [44, 9.1, 32, 23, 5]]) for (let k = 0; k < n; k++) for (const f of [0.28, 0.62]) win.push({ x: b.x + a - w / 2 + ((k + 0.5) / n) * w, z: b.z + q, y: y + h * f, sx: 1.5, sy: 3.4, sz: 0.25 }); inst(unit, glow(new THREE.MeshStandardMaterial({ color: 0x6a5238, emissive: 0xffab4a }), 0.5, 1.7), win, { cast: false, size: 400 });
    const gate = new THREE.Shape([new THREE.Vector2(-4.4, 0), new THREE.Vector2(4.4, 0)]); gate.lineTo(4.4, 5); gate.absarc(0, 5, 4.4, 0, Math.PI); gate.closePath(); mesh(new THREE.ShapeGeometry(gate), new THREE.MeshStandardMaterial({ color: 0x3a2418 }), b.x, y, b.z + 50.2);
    const cliff = [], cr = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }); // penhasco: o relevo sozinho fica liso
    for (let k = 0; k < 520; k++) { const a = rng() * 6.283, r = 108 + rng() * 150, x = 600 + Math.cos(a) * r * 1.15, z = -775 + Math.sin(a) * r * 0.86, h = gy(x, z), g = Math.hypot(gy(x + 4, z) - gy(x - 4, z), gy(x, z + 4) - gy(x, z - 4)) / 8; if (g < 0.42 || h < 8 || !kit.free(x, z, 5)) continue; const s = 3 + rng() * 6; cliff.push({ x, z, y: h - s * 0.35, yaw: rng() * 6, rx: rng(), sx: s, sy: s * (0.9 + rng() * 0.9), sz: s, c: pick([0xc4aa9a, 0xb09a90, 0xd2bca6, 0xa08c84], rng()) }); }
    inst(new THREE.DodecahedronGeometry(1, 0), cr, cliff);
  }

  // ---------------------------------------------------------------- grande hotel da avenida
  {
    const [x0, z0, x1, z1] = PLACES.hotel, y = gy(0, 40), b = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, yaw: Math.PI }, W = [], S = [], M = [], c = 0xffffff, w = x1 - x0, d = z1 - z0, parts = [];
    for (const [a, q, ww, h, dd] of [[0, 0, w - 4, 25, d - 6], [-w / 2 + 11, -1, 20, 29, d - 2], [w / 2 - 11, -1, 20, 29, d - 2], [0, -1.5, 24, 30, d - 2]]) { W.push({ ...loc(b, a, q), y: y - 1, sx: ww, sy: h + 1, sz: dd, c }); S.push({ ...loc(b, a, q), y: y + h - 0.4, sx: ww + 1.4, sy: 0.9, sz: dd + 1.4, c: PALE }); M.push({ ...loc(b, a, q), y: y + h + 0.4, sx: ww, sy: 8, sz: dd, c: 0x56668f }); }
    inst(unit, wall('hotel'), W, { size: 400 }); inst(unit, PL, S, { size: 400 }); inst(kit.mansard(), slate, M, { size: 400 });
    for (const a of [-w / 2 + 11, w / 2 - 11, 0]) { const p = loc(b, a, a ? -14 : -15), h = a ? 37 : 39; mesh(join([P(cyl(4.6, 4.9, h - 6, 16), 0xf4e6cc, 0, (h - 6) / 2, 0), P(cyl(5.3, 5.3, 0.8, 16), PALE, 0, h - 6, 0), P(new THREE.SphereGeometry(4.7, 16, 10, 0, 6.3, 0, 1.6).scale(1, 1.25, 1), SLATE, 0, h - 5.6, 0), P(cyl(1, 1.1, 1.8, 8), PALE, 0, h + 1, 0), P(new THREE.ConeGeometry(1.2, 2.4, 8), 0xd8b050, 0, h + 3, 0), ...[0, 1, 2, 3].flatMap((f) => [0, 1, 2, 3, 4, 5].map((k) => { const e = Math.PI + (k - 2.5) * 0.5; return P(box(0.2, 3, 1.3).rotateY(-e - Math.PI / 2 + Math.PI / 2), 0xffcf80, Math.sin(e) * 4.72, 5 + f * 6.4, Math.cos(e) * 4.72); }))]), V, p.x, y, p.z, 0); }
    const sign = tex(1024, 128, (q) => { q.fillStyle = '#1c2536'; q.fillRect(0, 0, 1024, 128); q.fillStyle = '#ffdc8a'; q.font = 'bold 84px serif'; q.textAlign = 'center'; q.fillText('GRAND HÔTEL EUROPA', 512, 94); }, false), l = loc(b, 0, -24.6); mesh(new THREE.PlaneGeometry(30, 3.6), glow(new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: 0xffffff }), 0.6, 1.6), l.x, y + 7.2, l.z, 0).rotation.y = Math.PI;
    const can = []; for (let a = -45; a <= 45; a += 6) can.push({ ...loc(b, a, -25.2), y: y + 4.4, rx: -0.2, c: a % 12 ? 0xb02a3c : 0xf6ead0 }); inst(box(5.8, 0.12, 3.2), PL, can);
  }

  // ---------------------------------------------------------------- jardim do cais: coreto, estátua, canteiros e a árvore rosa
  {
    const [x0, z0, x1, z1] = PLACES.praca, x = (x0 + x1) / 2, z = (z0 + z1) / 2, y = gy(x, z), grass = new THREE.MeshStandardMaterial({ color: 0x6f9a42, roughness: 0.95 }), beds = [], blossom = [];
    for (const [a, q, r, e] of [[-32, -6, 17, 1.1], [30, 7, 18, 1], [0, 16, 13, 0.6], [2, -18, 14, 0.5]]) { const m = mesh(new THREE.CylinderGeometry(r, r + 0.3, 0.5, 30).scale(1, 1, e), grass, x + a, y + 0.1, z + q); m.castShadow = false; for (let k = 0; k < 26; k++) { const t = (k / 26) * 6.283; beds.push({ x: x + a + Math.cos(t) * (r - 1), z: z + q + Math.sin(t) * (r - 1) * e, y: y + 0.6, s: 0.5 + frac(k * 0.37) * 0.4, c: pick([0xe2558c, 0xf5c542, 0xf6f0f0, 0xb84ac0, 0xd83a4c], frac(k * 0.61)) }); } }
    inst(new THREE.IcosahedronGeometry(1, 0), PL, beds, { cast: false });
    const g = [P(cyl(5.6, 6, 1.1, 8), 0xe8dcc4, 0, 0.55, 0), P(new THREE.ConeGeometry(6.6, 3, 8), SLATE, 0, 7.3, 0), P(cyl(0.9, 1.2, 1.2, 8), PALE, 0, 9, 0), P(new THREE.ConeGeometry(1, 1.4, 8), SLATE, 0, 10.2, 0), P(new THREE.TorusGeometry(5.4, 0.16, 5, 8).rotateX(Math.PI / 2), 0x24302c, 0, 5.8, 0), P(new THREE.TorusGeometry(5.2, 0.1, 5, 8).rotateX(Math.PI / 2), 0x24302c, 0, 2.1, 0)]; for (let k = 0; k < 8; k++) g.push(P(cyl(0.13, 0.16, 4.8, 6), 0x24302c, Math.cos(k * 0.785) * 5.2, 3.5, Math.sin(k * 0.785) * 5.2)); mesh(join(g), V, x - 8, y, z - 2); mesh(statue(0xf6eedc), V, x + 22, y, z - 6).scale.setScalar(1.4);
    for (let k = 0; k < 60; k++) { const a = k * 2.399, e = k / 60; blossom.push({ x: x - 26 + Math.cos(a) * 4.8 * Math.sqrt(1 - (e * 0.9) ** 2), z: z + 10 + Math.sin(a) * 4.8 * Math.sqrt(1 - (e * 0.9) ** 2), y: y + 5 + e * 5, s: 1.3 + frac(k * 0.37) * 0.8, c: pick([0xf29ac4, 0xe878ae, 0xf8bcd8, 0xd8649c], frac(k * 0.71)) }); } inst(new THREE.IcosahedronGeometry(1, 0), PL, blossom); mesh(join([P(cyl(0.4, 0.7, 6, 7), 0x5a3a2c, 0, 3, 0), P(cyl(0.2, 0.3, 3.4, 5), 0x5a3a2c, 1.2, 5.4, 0, 0, 0, -0.7), P(cyl(0.2, 0.3, 3.4, 5), 0x5a3a2c, -1.2, 5.4, 0.4, 0, 0, 0.7)]), V, x - 26, y, z + 10);
  }

  // ---------------------------------------------------------------- Estação Central: cabeceira com cúpula, abóbada de vidro e trens
  {
    const [x0, z0, x1, z1] = PLACES.estacao, W = [], S = [], c = 0xffffff, cz = -400, front = new THREE.Group(); root.add(front);
    const add = (list, x, z, y, w, h, d, cc = c) => list.push({ x, z, y, sx: w, sy: h, sz: d, c: cc });
    for (const [z, w] of [[-440, 44], [-372, 26]]) { add(W, x0 + 10, z, -1, 22, 19, w); add(S, x0 + 10, z, 18, 23.6, 1, w + 1.6, PALE); }
    const f = []; f.push({ x: x0 + 10, z: cz, y: 17, sx: 22, sy: 10, sz: 34, c }); inst(unit, wall('classico'), f, { to: front }); inst(unit, wall('classico'), W, { size: 400 }); inst(unit, PL, S, { size: 400 });
    mesh(join([P(cyl(11, 11.6, 5, 20), PALE, 0, 29.5, 0), ...Array.from({ length: 20 }, (_, k) => P(box(0.7, 4, 0.7), 0xffc878, Math.cos(k * 0.314) * 11.4, 29.6, Math.sin(k * 0.314) * 11.4)), P(cyl(12.2, 12.2, 0.8, 20), PALE, 0, 32.2, 0), P(new THREE.SphereGeometry(11, 24, 12, 0, 6.3, 0, 1.58).scale(1, 0.98, 1), 0x5a74a0, 0, 32.4, 0), ...Array.from({ length: 12 }, (_, k) => P(new THREE.TorusGeometry(11.1, 0.22, 4, 12, 1.5).rotateY(k * 0.5236), PALE, 0, 32.4, 0)), P(cyl(1.6, 2, 3, 10), PALE, 0, 44.4, 0), P(new THREE.ConeGeometry(1.9, 3.4, 10), 0x5a74a0, 0, 47.4, 0), ...[-1, 1].flatMap((s) => [P(box(4, 26, 4), PALE, -9.5, 13, s * 16.8), P(new THREE.ConeGeometry(3, 5, 4).rotateY(0.785), 0x5a74a0, -9.5, 28.5, s * 16.8)])]), V, x0 + 10, 0, cz, 0, front);
    const clk = clockTex(), cm = glow(new THREE.MeshStandardMaterial({ map: clk, emissiveMap: clk, emissive: 0xffffff }), 0.35, 1); const cl = mesh(new THREE.CircleGeometry(2.8, 28), cm, x0 - 1.2, 22, cz, 0, front); cl.rotation.y = -Math.PI / 2;
    const name = tex(1024, 96, (q) => { q.fillStyle = '#f6ead2'; q.fillRect(0, 0, 1024, 96); q.fillStyle = '#5a3a20'; q.font = 'bold 66px serif'; q.textAlign = 'center'; q.fillText('ESTAÇÃO CENTRAL', 512, 72); }, false); const nm = mesh(new THREE.PlaneGeometry(26, 2.5), glow(new THREE.MeshStandardMaterial({ map: name, emissiveMap: name, emissive: 0xffd9a0 }), 0.2, 0.6), x0 - 1.1, 18.2, cz, 0, front); nm.rotation.y = -Math.PI / 2;
    covers.push({ m: front, x0: x0 - 8, x1: x0 + 78, z0: -420, z1: -380 });
    // abóbada
    const zA = z0 + 2, zB = z1 - 2, R = (zB - zA) / 2, zc = (zA + zB) / 2, sx0 = x0 + 21, len = x1 - sx0, prof = Array.from({ length: 15 }, (_, k) => { const a = (Math.PI * k) / 14; return [-Math.cos(a) * R, 13 + Math.sin(a) * 23]; }), rib = [], G = 0x3a4f5a;
    for (let k = 1; k < 15; k++) { const [a, b] = [prof[k - 1], prof[k]], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy); rib.push(P(box(0.7, 0.9, l + 0.3).rotateX(-Math.atan2(dy, dz)), G, 0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2)); } for (const s of [-1, 1]) rib.push(P(cyl(0.5, 0.65, 13, 8), G, 0, 6.5, s * R), P(box(1.6, 0.9, 1.6), 0xc9a24a, 0, 12.8, s * R));
    const ribs = []; for (let x = sx0; x <= x1 + 0.1; x += len / 9) ribs.push({ x, y: 0, z: zc }); inst(join(rib), V, ribs); inst(unit, PL, prof.map(([z, y]) => ({ x: sx0 + len / 2, y, z: zc + z, sx: len, sy: 0.25, sz: 0.25, c: G })));
    const pos = [], idx = []; prof.forEach(([z, y], k) => { pos.push(sx0, y, zc + z, x1, y, zc + z); if (k) { const a = k * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const roof = mesh(g, glass); roof.castShadow = false; roof.renderOrder = 3; covers.push({ m: roof, x0: x0 - 4, x1: x1 + 44, z0: -470, z1: -340 });
    // vias, plataformas e trens vermelhos e brancos
    const rails = [], sleep = [], plat = []; for (const z of [-470, -463, -452, -445, -434]) { for (const o of [-0.8, 0.8]) rails.push({ x: 1050, z: z + o, y: 0.35, sx: 560, sy: 0.22, sz: 0.16, c: 0x8a8a90 }); for (let x = 772; x < 1330; x += 2.2) sleep.push({ x, z, y: 0.12, sx: 0.8, sy: 0.24, sz: 2.8, c: 0x5a4638 }); }
    for (const z of [-457.5, -439.6]) plat.push({ x: 880, z, y: 0, sx: 180, sy: 1.1, sz: 5, c: 0xd8c8ac }, { x: 880, z: z + 2.3, y: 1.1, sx: 180, sy: 0.06, sz: 0.4, c: 0xf2c84a }); inst(unit, PL, rails, { cast: false, size: 900 }); inst(unit, PL, sleep, { cast: false, detail: 300 }); inst(unit, PL, plat, { cast: false });
    const cars = [], loco = [], tg = trainCar(), lg = locomotive(); for (const [x, z, n] of [[840, -470, 9], [990, -452, 8], [1120, -445, 6]]) for (let k = 0; k < n; k++) (k ? cars : loco).push({ x: x + (k ? k * 19 : 1), z, y: 0.45 }); inst(tg, V, cars); inst(lg, V, loco); const ex = mesh(join([lg, ...[1, 2, 3, 4].map((k) => tg.clone().translate(k * 19, 0, 0))]), V, 1000, 0.45, -434); ex.userData = { noCull: true }; spin.push((t) => { ex.position.x = 1210 + 130 * Math.sin(t * 0.07); });
  }

  // ---------------------------------------------------------------- terminal, vale da barragem e barcos
  {
    const [x0, z0, x1, z1] = PLACES.terminal, y = gy(810, 68), W = [{ x: (x0 + x1) / 2, z: (z0 + z1) / 2, y, sx: x1 - x0 - 6, sy: 12, sz: z1 - z0 - 6, c: 0xffffff }]; inst(unit, wall('classico'), W); inst(kit.mansard(), slate, [{ ...W[0], y: y + 12, sy: 5, c: 0x56668f }]);
    const rock = [], dam = track.def.bigActions[2].pos; // paredões que abraçam a represa
    for (let k = 0; k < 230; k++) { const s = k % 2 ? 1 : -1, x = dam[0] - 60 + rng() * 150, u = rng(), z = -185 + s * (124 + u * 74), r = 11 + rng() * 11; rock.push({ x, z, y: rng() * (26 + u * 26) - 6, yaw: rng() * 6, rx: (rng() - 0.5) * 0.16, sx: r * 1.2, sy: r * 1.5, sz: r * 1.2, c: pick([0xc4aa9a, 0xb09a90, 0xd2bca6, 0xa08c84], rng()) }); } inst(crag(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), rock, { size: 600 });
    const lake = mesh(new THREE.PlaneGeometry(900, 330).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f6f86, roughness: 0.12, metalness: 0.2 }), dam[0] + 456, 34, -185); lake.castShadow = false; spin.lake = lake;
    const casc = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { t: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float t, k; varying vec2 u; float h(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.2))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); } void main() { float v = u.y, w = n(vec2(u.x * 60., v * 5. + t * 3.4)) * .6 + n(vec2(u.x * 140., v * 13. + t * 6.)) * .4; vec3 c = mix(vec3(.16, .44, .48), vec3(1., .95, .92), smoothstep(.3, .72, w + (1. - v) * .25)); c *= mix(1., .28, k); gl_FragColor = vec4(c, smoothstep(0., .06, u.x) * smoothstep(1., .94, u.x) * (.75 + .25 * w)); }' });
    const cp = new THREE.PlaneGeometry(150, 1, 30, 14), cpos = cp.getAttribute('position'); for (let i = 0; i < cpos.count; i++) { const e = cpos.getY(i) + 0.5, d = 1 - e; cpos.setXYZ(i, dam[0] - 4 - d * d * 46, -4 + 38 * (1 - d * d), -185 + cpos.getX(i)); } cp.computeVertexNormals(); const cas = mesh(cp, casc); cas.castShadow = cas.receiveShadow = false; cas.visible = false; cas.renderOrder = 3; spin.cascade = cas; spin.casc = casc;
    const boat = join([P(box(13, 1.5, 4), 0xf6f0e4, 0, 0.6, 0), P(new THREE.ConeGeometry(2, 4, 4).rotateY(0.785).rotateZ(-Math.PI / 2), 0xf6f0e4, 8, 0.7, 0), P(box(12.6, 0.35, 4.1), 0xb83040, 0, 1.2, 0), P(box(8, 1.8, 3.2), 0xffffff, -0.6, 2.2, 0), P(box(8.1, 0.8, 3.3), 0xffcf80, -0.6, 2.4, 0), P(box(9, 0.2, 3.8), 0xf6ead0, -0.6, 3.3, 0), P(cyl(0.05, 0.05, 2.4, 5), 0x8a7a5a, -5, 4.4, 0)]);
    const fleet = []; for (const [x, z, v] of [[-250, -140, 9], [180, -230, -7], [520, -165, 8], [-700, -210, 6], [330, -110, -8]]) { const m = mesh(boat, V, x, -3.7, z, v > 0 ? 0 : Math.PI); m.userData = { noCull: true }; fleet.push({ m, x, z, v }); } spin.push((t, lvl) => { for (const f of fleet) { f.m.position.x = -850 + ((((f.x + 850 + t * f.v) % 2150) + 2150) % 2150); f.m.position.y = lvl + 0.2 + Math.sin(t * 1.3 + f.x) * 0.15; f.m.rotation.z = Math.sin(t * 0.9 + f.x) * 0.025; } });
  }
  void V2; void T; void C;

  let level = -4;
  return {
    
    mood(k) { water.uniforms.k.value = spin.casc.uniforms.k.value = k; spin.lake.material.color.setHex(k > 0.5 ? 0x14283c : 0x2f6f86); },
    update(t, cars) {
      water.uniforms.t.value = spin.casc.uniforms.t.value = t % 1000; level += ((track.water ?? -4) - level) * 0.1; spin.cascade.visible = level > -3.95; for (const f of spin) f(t, level);
      for (const c of covers) c.m.visible = !cars.some((q) => q.alive !== false && q.x > c.x0 && q.x < c.x1 && q.z > c.z0 && q.z < c.z1);
    },
  };
}

export const clockTex = () => tex(256, 256, (g) => { g.fillStyle = '#2a3040'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#fff2cc'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.strokeStyle = '#c99a3c'; g.lineWidth = 10; g.stroke(); g.fillStyle = '#2a2018'; g.font = 'bold 30px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, k) => { const a = (k / 12) * Math.PI * 2; g.fillText(n, 128 + Math.sin(a) * 92, 130 - Math.cos(a) * 92); }); g.lineCap = 'round'; g.strokeStyle = '#2a2018'; g.lineWidth = 9; g.beginPath(); g.moveTo(128, 128); g.lineTo(84, 92); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(152, 48); g.stroke(); }, false);
export const trainCar = () => join([P(box(18.4, 2.6, 2.9), 0xf4efe6, 0, 2.4, 0), P(box(18.42, 0.9, 2.94), 0xb8202c, 0, 1.5, 0), P(box(17, 0.9, 2.96), 0x2a3a48, 0, 2.9, 0), P(box(18, 0.35, 2.5), 0xd8d4cc, 0, 3.85, 0), P(box(18.42, 0.16, 2.95), 0xb8202c, 0, 3.5, 0), ...[-6.4, 6.4].map((x) => P(box(3.4, 0.8, 2.2), 0x24262a, x, 0.6, 0)), ...[-7, -5.8, 5.8, 7].flatMap((x) => [-1, 1].map((z) => P(cyl(0.45, 0.45, 0.2, 10).rotateX(Math.PI / 2), 0x3a3c42, x, 0.45, z)))]);
export const locomotive = () => join([P(box(16, 3, 2.9), 0xb8202c, 1, 2.5, 0), P(new THREE.CylinderGeometry(1.5, 2.1, 3, 4).rotateY(0.785).scale(1, 1, 0.97).rotateZ(Math.PI / 2), 0xb8202c, -8.2, 2.4, 0), P(box(2.2, 1, 2.3), 0x22303c, -7.6, 3.4, 0), P(box(16.1, 0.5, 2.95), 0xf4efe6, 1, 2.2, 0), P(box(0.2, 0.4, 1.8), 0xffe6a0, -9.7, 1.7, 0), P(box(9, 0.8, 2), 0x8a1822, 2, 4.2, 0), ...[-5.6, 5.8].map((x) => P(box(4, 0.8, 2.2), 0x24262a, x, 0.6, 0))]);
