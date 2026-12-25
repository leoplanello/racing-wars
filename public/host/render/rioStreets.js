// Ruas, calçadas, praças, estacionamentos, mobiliário e trânsito do bairro do Rio. A planta (o que fica onde) vem de
// sim/cityBlocks.js: `roads`, `plots`, `street`, `traffic`. O trânsito só anda em rua que a rota não toca.
import * as THREE from 'three';
import { box, cyl, blob, P, join, pick, frac, tex, farOf } from './rio.js';
import { sidewalkTexture } from './textures.js';
import { makeRng } from '/sim/rng.js';

const asphalt = (g, w, h, seed) => {
  const r = makeRng(seed); g.fillStyle = '#55555a'; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 5200; k++) { const c = 60 + r() * 70; g.fillStyle = `rgba(${c},${c},${c + 4},.4)`; g.fillRect(r() * w, r() * h, 2, 2); }
  for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(38,38,42,${0.18 + r() * 0.2})`; g.fillRect(r() * w * 0.8, r() * h, 30 + r() * 70, 20 + r() * 50); }
};
/** Rua de mão dupla: faixa amarela tracejada no meio, trilhas de pneu e bueiros. u atravessa a rua, v anda com ela (12 u). */
const roadTexture = () => tex(256, 256, (g) => {
  asphalt(g, 256, 256, 5);
  g.fillStyle = 'rgba(25,25,28,.16)'; for (const x of [70, 112, 144, 186]) g.fillRect(x - 9, 0, 18, 256);
  g.fillStyle = '#e8b93a'; g.fillRect(125, 20, 6, 130);
  g.fillStyle = 'rgba(235,235,230,.5)'; g.fillRect(43, 0, 3, 256); g.fillRect(210, 0, 3, 256); // limite da vaga
  g.fillStyle = '#303034'; g.beginPath(); g.arc(90, 200, 9, 0, 7); g.fill();
});
const zebra = () => tex(256, 64, (g) => { asphalt(g, 256, 64, 6); g.fillStyle = '#ecebe4'; for (let k = 0; k < 9; k++) g.fillRect(8 + k * 28, 4, 15, 56); }, false);

export function buildRioStreets({ track, city, root, gy, inst, mesh, V, V2, crown, car, taxi, bus }) {
  const { roads, plots, street, traffic, onGrid, HW } = city;
  const at = (r, q, o) => (r.ew ? [q, r.c + o] : [r.c + o, q]);
  // ---- faixas apoiadas no relevo, juntas numa malha por material
  const sheet = () => ({ pos: [], uv: [], idx: [] });
  /** `cols` = [afastamento, altura, u]; `skip(x, z)` abre a calçada nas esquinas. */
  const ribbon = (S, r, cols, dv, skip) => {
    const n = Math.max(1, Math.round((r.b - r.a) / 4)), base = S.pos.length / 3, W = cols.length;
    for (let k = 0; k <= n; k++) { const q = r.a + ((r.b - r.a) * k) / n; for (const [o, h, u] of cols) { const [x, z] = at(r, q, o); S.pos.push(x, gy(x, z) + h, z); S.uv.push(u, q / dv); } }
    for (let k = 0; k < n; k++) for (let j = 0; j < W - 1; j++) {
      if (skip) { const [x, z] = at(r, r.a + ((r.b - r.a) * (k + 0.5)) / n, (cols[j][0] + cols[j + 1][0]) / 2); if (skip(x, z, r)) continue; }
      const a = base + k * W + j, b = a + 1, c = a + W, d = c + 1; if ((cols[W - 1][0] > cols[0][0]) === r.ew) S.idx.push(a, b, c, b, d, c); else S.idx.push(a, c, b, b, c, d); // face para cima
    }
  };
  const lay = (S, mat, order = 0) => { // as faixas entram antes do chão, da mais alta para a mais baixa
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(S.uv, 2)); g.setIndex(S.idx);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(S.pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const m = mesh(g, mat); m.castShadow = false; m.renderOrder = order; m.userData.noCull = true; return m; // inteira, em 1 chamada: em pedaços eram 34
  };
  const flat = (o) => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, ...o });
  const near = track.newNear();
  const busy = (x, z, r) => roads.some((k) => k !== r && Math.abs((k.ew ? z : x) - k.c) < HW + 0.1 && (k.ew ? x : z) > k.a && (k.ew ? x : z) < k.b) || (track.nearest(x, z, -1, near), near.dist < track.edgeAt(near.idx) + 1.2) || !!track.branchAt(x, z, 1.5);
  const way = [sheet(), sheet()], walk = sheet();
  for (const r of roads) {
    ribbon(way[r.ew ? 0 : 1], r, [[-HW, 0.1, 0], [0, 0.12, 0.5], [HW, 0.1, 1]].map(([o, h, u]) => [o, h + (r.ew ? 0 : 0.03), u]), 12);
    for (const s of [-1, 1]) ribbon(walk, r, [[s * HW, 0.02, 0], [s * HW, 0.24, 0.03], [s * (HW + 3.2), 0.22, 1], [s * (HW + 3.2), -0.3, 1.1]], 3.2, busy);
  }
  const road = roadTexture(); way.forEach((S, k) => S.idx.length && lay(S, flat({ map: road, polygonOffsetFactor: -1 - k }), k ? -1.7 : -1.6));
  if (walk.idx.length) lay(walk, flat({ map: sidewalkTexture() }), -1.5);
  // jardim da encosta da Lapa: relva colada no relevo, que some aos poucos no cimento (alfa por vértice)
  {
    const { x0, z0, step, nx, w } = city.green, nz = w.length / nx, S = sheet(), col = [], full = [], r = makeRng(41), W = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? 0 : w[j * nx + i]);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * step, z = z0 + j * step, k = 0.75 + r() * 0.35; S.pos.push(x, gy(x, z) + 0.12, z); S.uv.push(x / 9, z / 9);
      col.push(0.3 * k, 0.46 * k, 0.17 * k, W(i, j) * Math.min(1, (W(i - 1, j) + W(i + 1, j) + W(i, j - 1) + W(i, j + 1)) / 3));
      if (i && j && W(i, j) + W(i - 1, j) + W(i, j - 1) + W(i - 1, j - 1)) { const d = j * nx + i, c = d - 1, b = d - nx, a = b - 1; ([a, b, c, d].every((q) => col[q * 4 + 3] >= 1) ? full : S.idx).push(a, c, b, b, c, d); }
    }
    if (S.idx.length) { const m = lay(S, flat({ vertexColors: true, transparent: true, depthWrite: false })); m.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); m.geometry.computeVertexNormals();
      // miolo todo verde: opaco e antes do chão; só a borda precisa de transparência
      const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) g.setAttribute(k, m.geometry.getAttribute(k)); g.setAttribute('color', new THREE.Float32BufferAttribute(col.filter((_, i) => i % 4 < 3), 3)); g.setIndex(full);
      const core = mesh(g, flat({ vertexColors: true })); core.castShadow = false; core.renderOrder = -1.4; }
  }
  // ---- esquinas: miolo sem faixa e travessias de pedestre
  const cores = [], bars = [];
  for (const h of roads) if (h.ew) for (const v of roads) if (!v.ew && v.c > h.a - HW && v.c < h.b + HW && h.c > v.a - HW && h.c < v.b + HW) {
    cores.push({ x: v.c, z: h.c, y: gy(v.c, h.c) + 0.16, sx: HW * 2, sz: HW * 2, sy: 1 });
    for (const s of [-1, 1]) {
      const a = v.c + s * (HW + 2), b = h.c + s * (HW + 2);
      if (a > h.a && a < h.b) bars.push({ x: a, z: h.c, y: gy(a, h.c) + 0.17, yaw: Math.PI / 2, sx: HW * 2, sz: 2.8, sy: 1 });
      if (b > v.a && b < v.b) bars.push({ x: v.c, z: b, y: gy(v.c, b) + 0.17, sx: HW * 2, sz: 2.8, sy: 1 });
    }
  }
  const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  inst(quad, flat({ map: tex(128, 128, (g) => asphalt(g, 128, 128, 7), false), polygonOffsetFactor: -3 }), cores, { cast: false, size: 400, order: -1.8 });
  inst(quad, flat({ map: zebra(), polygonOffsetFactor: -4 }), bars, { cast: false, size: 400, reach: 600, order: -1.9 });

  // ---- praças, estacionamentos e terrenos murados
  const unit = box(1, 1, 1).translate(0, 0.5, 0), stone = [], lawn = [], lots = [], dirt = [], walls = [], trees = [], benches = [], parked = [], fountains = [], play = [];
  for (const p of plots) {
    const put = (a, b, o) => ({ x: p.x + a, z: p.z + b, y: p.y, ...o }), r = makeRng(Math.floor(p.seed * 1e6));
    const wall = (gap) => { for (const s of [-1, 1]) { walls.push(put((s * p.w) / 2, 0, { sx: 0.35, sy: 2.4, sz: p.d }), put(0, p.d / 2, { sx: p.w, sy: 2.4, sz: 0.35 })); walls.push(put(s * (p.w / 4 + gap / 4), -p.d / 2, { sx: p.w / 2 - gap / 2, sy: 2.4, sz: 0.35 })); } };
    if (p.kind === 'praca') {
      stone.push(put(0, 0, { y: p.y - 0.7, sx: p.w, sy: 0.9, sz: p.d, c: 0xd9cdb6 }));
      for (const a of [-1, 1]) for (const b of [-1, 1]) lawn.push(put((a * p.w) / 4 + a, (b * p.d) / 4 + b, { y: p.y - 0.6, sx: p.w / 2 - 5, sy: 0.95, sz: p.d / 2 - 5, c: 0x6fa04a }));
      if (p.seed < 0.5) fountains.push(put(0, 0, { y: p.y + 0.2 })); else play.push(put(0, 0, { y: p.y + 0.2 }));
      for (let k = 0; k < 12; k++) trees.push(put((k % 2 ? 1 : -1) * (6 + r() * (p.w / 2 - 8)), (k % 4 < 2 ? 1 : -1) * (5 + r() * (p.d / 2 - 7)), { yaw: r() * 6, s: 0.55 + r() * 0.3, c: pick([0x4f8a38, 0x5f9a40, 0x41762f], r()) }));
      for (const a of [-1, 1]) for (const b of [-7, 7]) benches.push(put(a * 2.6, b, { y: p.y + 0.2, yaw: (a * Math.PI) / 2 }));
    } else if (p.kind === 'estacionamento') {
      lots.push(put(0, 0, { y: p.y - 0.6, sx: p.w, sy: 0.8, sz: p.d })); wall(10);
      for (let a = -p.w / 2 + 4; a < p.w / 2 - 3; a += 3.1) for (const b of [-1, 1]) if (r() < 0.75) parked.push(put(a, b * (p.d / 2 - 4.2), { y: p.y + 0.2, yaw: (b * Math.PI) / 2, c: pick([0xf2f2ee, 0xb9bec4, 0x23272d, 0xa8231d, 0x27508c], r()) }));
    } else {
      dirt.push(put(0, 0, { y: p.y - 0.7, sx: p.w, sy: 0.78, sz: p.d, c: 0xa8875e })); wall(0);
      for (let k = 0; k < 4; k++) trees.push(put((r() - 0.5) * p.w * 0.7, (r() - 0.5) * p.d * 0.6, { yaw: r() * 6, s: 0.35 + r() * 0.2, c: 0x6a8a3c }));
    }
  }
  const matte = new THREE.MeshLambertMaterial();
  inst(unit, matte, [...stone, ...lawn, ...dirt], { cast: false, size: 400 });
  inst(unit, new THREE.MeshLambertMaterial({ map: tex(256, 256, (g) => { asphalt(g, 256, 256, 9); g.fillStyle = '#e8e6de'; for (let x = 6; x < 256; x += 15) { g.fillRect(x, 6, 2, 66); g.fillRect(x, 184, 2, 66); } }, false) }), lots, { cast: false, size: 400 });
  inst(unit, new THREE.MeshLambertMaterial({ map: tex(1024, 96, (g) => { // muro caiado com letreiro pintado e grafite
    const r = makeRng(12); g.fillStyle = '#e9dfcc'; g.fillRect(0, 0, 1024, 96); g.fillStyle = 'rgba(90,70,50,.25)'; g.fillRect(0, 78, 1024, 18);
    for (let k = 0; k < 9; k++) { g.strokeStyle = `hsl(${r() * 360},65%,${40 + r() * 20}%)`; g.lineWidth = 6 + r() * 6; g.beginPath(); let x = 40 + k * 108; g.moveTo(x, 60); for (let q = 0; q < 5; q++) g.quadraticCurveTo(x + r() * 40, 15 + r() * 20, (x += 16), 40 + r() * 30); g.stroke(); }
  }, false) }), walls, { size: 400 });
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25 });
  inst(car(), paint, parked, { cast: false, size: 400, reach: 450, make: car });
  inst(join([P(box(1.9, 0.12, 0.55), 0x7a5434, 0, 0.5, 0), P(box(1.9, 0.5, 0.1), 0x7a5434, 0, 0.85, 0.27), P(box(0.12, 0.5, 0.5), 0x33343a, -0.75, 0.25, 0), P(box(0.12, 0.5, 0.5), 0x33343a, 0.75, 0.25, 0)]), V, benches, { cast: false, size: 400, detail: 200, reach: 200 });
  inst(join([P(cyl(3.4, 3.6, 0.7, 20), 0xe6dece, 0, 0.35, 0), P(cyl(3, 3, 0.1, 20), 0x4aa8c0, 0, 0.7, 0), P(cyl(0.4, 0.6, 2.2, 10), 0xe6dece, 0, 1.4, 0), P(cyl(1.4, 0.5, 0.4, 14), 0xe6dece, 0, 2.5, 0), P(cyl(1.1, 1.1, 0.06, 14), 0x7fd0de, 0, 2.72, 0)]), V, fountains, { size: 400, reach: 600 });
  inst(join([...[0, 1, 2, 3, 4, 5].map((k) => P(cyl(0.14, 0.14, 3.2, 6), 0xf4efe2, Math.cos(k * 1.047) * 3, 2.2, Math.sin(k * 1.047) * 3)), P(cyl(3.6, 3.8, 0.7, 6), 0xd8c8a8, 0, 0.35, 0), P(cyl(0.3, 4.2, 1.7, 6), 0xb04a34, 0, 4.6, 0)]), V, play, { size: 400, reach: 600 }); // coreto

  // ---- mobiliário da calçada e fiação
  const of = (k) => street.filter((o) => o.kind === k).map((o) => ({ ...o, y: o.y + 0.2 }));
  const leaf = new THREE.MeshLambertMaterial({ vertexColors: true });
  const green = [...trees, ...of('arvore').map((o) => ({ ...o, yaw: o.seed * 6.28, s: 0.42 + o.seed * 0.16, c: pick([0x4f8a38, 0x5f9a40, 0x41762f, 0x7a9a3c], frac(o.seed * 31)) }))], copa = crown();
  for (const far of [false, true]) inst(copa, leaf, green.filter((o) => !!o.far === far), { size: far ? 400 : 130, detail: 420, cast: !far, make: crown });
  inst(join([P(cyl(0.28, 0.24, 1, 8), 0xe0701e, 0, 0.7, 0), P(cyl(0.3, 0.3, 0.1, 8), 0x33343a, 0, 1.22, 0)]), V, of('lixeira'), { cast: false, size: 400, detail: 160, reach: 160 });
  const poles = of('poste'), wire = [];
  inst(join([P(cyl(0.14, 0.2, 9, 6), 0xa8a49b, 0, 4.5, 0), P(box(0.16, 0.16, 2.4), 0x6a5038, 0, 8.4, 0), P(box(0.14, 0.14, 2.6), 0x8a8e92, 0, 7, 1.2), P(box(0.4, 0.2, 0.9), 0xf0ead8, 0, 6.95, 2.5), P(cyl(0.3, 0.3, 0.9, 8), 0x7d838c, 0.4, 7.2, -0.3)]), V, poles, { size: 400, detail: 420, reach: 500, cast: false });
  for (let i = 1; i < poles.length; i++) {
    const a = poles[i - 1], b = poles[i]; if (a.run !== b.run || Math.hypot(a.x - b.x, a.z - b.z) > 62) continue;
    for (const o of [-1, 0, 1]) { const dx = a.run.ew ? 0 : -o, dz = a.run.ew ? o : 0, pt = (t) => [a.x + (b.x - a.x) * t + dx, a.y + (b.y - a.y) * t + 8.5 - 3.2 * t * (1 - t), a.z + (b.z - a.z) * t + dz]; for (let k = 0; k < 4; k++) wire.push(...pt(k / 4), ...pt((k + 1) / 4)); }
  }
  if (wire.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x24221f }))); }

  // ---- trânsito: cada rua é um circuito fechado (vai por uma mão, faz o retorno e volta pela outra)
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), S1 = new THREE.Vector3(1, 1, 1), at3 = new THREE.Vector3(), C = new THREE.Color(), fleets = [], runs = [];
  const RISE = 3, rise = (r, u) => { const q = Math.min(r.lane.length - 1.001, Math.max(0, (u - r.a) / RISE)), i = Math.floor(q); return r.lane[i] + (r.lane[i + 1] - r.lane[i]) * (q - i); }; // altura da rua guardada: ler o relevo por carro e por quadro pesava
  traffic.forEach((r, i) => { r.lane = Float32Array.from({ length: Math.ceil((r.b - r.a) / RISE) + 2 }, (_, k) => gy(...at(r, r.a + k * RISE, 0))); const len = r.b - r.a - 12, lap = 2 * len + 2 * Math.PI * 1.9, n = Math.min(4, Math.max(1, Math.round(lap / 130))); for (let k = 0; k < n; k++) runs.push({ r, len, lap, s0: ((k + frac(i * 0.37)) / n) * lap, v: 8 + frac(i * 0.61) * 4, kind: (i + k) % 7 === 3 ? 2 : (i + k) % 4 === 1 ? 1 : 0 }); });
  [car, taxi, bus].map((f) => farOf(f, 1)).forEach( // só passam longe da rota: bastam as rodas de poucos lados
   (geo, kind) => {
    const list = runs.filter((q) => q.kind === kind); if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, kind ? V : paint, list.length); im.userData.noCull = true; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true;
    list.forEach((q, k) => im.setColorAt(k, C.set(kind === 0 ? pick([0xf2f2ee, 0xb9bec4, 0x3a4048, 0xa8231d, 0x27508c], frac(k * 0.377)) : kind === 1 ? 0xffc928 : 0xffffff)));
    root.add(im); fleets.push({ im, list });
  });
  return {
    update(t) {
      const R = 1.9;
      for (const { im, list } of fleets) {
        list.forEach((q, i) => {
          const s = (q.s0 + t * q.v) % q.lap, turn = Math.PI * R; let along, o, yaw; // o = afastamento do eixo; yaw no rumo +along
          if (s < q.len) { along = s; o = R; yaw = 0; } else if (s < q.len + turn) { const a = (s - q.len) / R; along = q.len + Math.sin(a) * R; o = Math.cos(a) * R; yaw = -a; } else if (s < 2 * q.len + turn) { along = 2 * q.len + turn - s; o = -R; yaw = Math.PI; } else { const a = (s - 2 * q.len - turn) / R; along = -Math.sin(a) * R; o = -Math.cos(a) * R; yaw = Math.PI - a; }
          const u = q.r.a + 6 + along, side = q.r.ew ? o : -o, [x, z] = at(q.r, u, side);
          im.setMatrixAt(i, M.compose(at3.set(x, rise(q.r, u) + 0.12, z), Q.setFromAxisAngle(UP, -(yaw + (q.r.ew ? 0 : Math.PI / 2))), S1));
        });
        im.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
