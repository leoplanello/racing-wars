// Fazenda, parte viva: faixas de flores, cercas que os carros quebram, curral, a manada e a colheitadeira que fecham a rua,
// moveis de rua e os pequenos acontecimentos (IncidentClock, incidents.js). Chamado por fazenda.js, que passa o `kit`.
import * as THREE from 'three';
import { onStreet } from '/sim/streetkit.js';
import { bigSites } from '/sim/bigactions.js';
import { hash, PASS } from '/sim/fazendaPlan.js';
import { box, cyl, P, join, pick, frac, tex } from './rio.js';
import { animalGeo, animalMaterial, animalMatrix, animalTint, APOSE } from './animals.js';
import { IncidentClock } from './incidents.js';
import { cropBand } from '/sim/farm.js';
import { crushField, sunflowerHeadTexture } from './farm.js';
import { baleShade, combine, painted, pickup, roundBale, shadeMat, squareBale } from './farmMachines.js';

const WHITE = 0xf4f0e6;
const FLOWERS = ['#e23b34', '#ffc81e', '#8a4fd0', '#fbf6ee', '#f06aa4']; // vermelho, amarelo, roxo, branco, rosa
/** Touceira: hastes e folhas verdes, petalas quase brancas (a cor vem de cada instancia, `tinted`). */
const blossom = () => tex(128, 128, (g) => {
  let s = 38; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.clearRect(0, 0, 128, 128); g.lineCap = 'round';
  for (let i = 0; i < 46; i++) { const x = r() * 128, h = 36 + r() * 60; g.strokeStyle = pick(['#3f7a2c', '#5a9a38', '#2f6424'], r()); g.lineWidth = 2 + r() * 2.5; g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + (r() - 0.5) * 12, 128 - h * 0.6, x + (r() - 0.5) * 22, 128 - h); g.stroke(); }
  for (let i = 0; i < 34; i++) { const x = 8 + r() * 112, y = 9 + r() * 66, q = 6 + r() * 5; g.fillStyle = '#8c8c8c'; g.beginPath(); g.arc(x + 1, y + 2, q, 0, 7); g.fill(); g.fillStyle = pick(['#ffffff', '#ececec', '#dcdcdc'], r()); for (let a = 0; a < 6; a++) { g.beginPath(); g.arc(x + Math.cos(a * 1.05) * q * 0.6, y + Math.sin(a * 1.05) * q * 0.6, q * 0.52, 0, 7); g.fill(); } g.fillStyle = '#e0a020'; g.beginPath(); g.arc(x, y, q * 0.3, 0, 7); g.fill(); }
}, false);
/** Pe de girassol num atlas: metade esquerda haste e folhas, metade direita a flor. */
const sunAtlas = () => tex(256, 256, (g) => {
  g.clearRect(0, 0, 256, 256); g.strokeStyle = '#5c7f2a'; g.lineWidth = 9; g.beginPath(); g.moveTo(64, 256); g.lineTo(62, 6); g.stroke();
  for (let j = 0; j < 9; j++) { const y = 236 - j * 25, e = j % 2 ? 1 : -1; g.fillStyle = ['#4f7a24', '#6b9a31', '#3f6a1c'][j % 3]; g.beginPath(); g.ellipse(64 + e * 29, y, 31, 14, e * 0.45, 0, 7); g.fill(); g.strokeStyle = '#8fb04a'; g.lineWidth = 2; g.beginPath(); g.moveTo(64, y - 6); g.lineTo(64 + e * 52, y + 6); g.stroke(); }
  g.drawImage(sunflowerHeadTexture().image, 128, 0, 128, 128);
}, false);
const carpet = (col) => tex(256, 256, (g) => {
  let s = 99; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#3f6e2a'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 700; i++) { g.fillStyle = pick(['#2f5a20', '#5a8f36', '#4a7c2e'], r()); g.fillRect(r() * 256, r() * 256, 3, 7); }
  for (let i = 0; i < 1500; i++) { const x = r() * 256, y = r() * 256, q = 1.6 + r() * 2.8; g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, y + q, q * 2, 1.5); g.fillStyle = col; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }
});

/** So a parte sem cor (petala) recebe a cor da instancia: um material e um lote para todas as faixas. */
const tinted = (map) => {
  const m = new THREE.MeshBasicMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide }); map.anisotropy = 1;
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
    float sat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
    float lit = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
    diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, max(1.0 - smoothstep(0.03, 0.08, sat), smoothstep(0.36, 0.5, lit)));
  #endif`); };
  m.customProgramCacheKey = () => 'faz-petal2'; return m;
};

export function buildFazendaLife(kit) {
  const { track, root, T, L, gy, inst, mesh, unit, V, PL, plan, low, roadD } = kit, M4 = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const inPass = (x, z, m = 2) => Object.values(PASS).some(([a, b, c, d]) => x > a - m && x < c + m && z > b - m && z < d + m);
  const free = (x, z, m) => roadD(x, z) > m && !track.branchAt(x, z, m) && !onStreet(track, x, z, m) && !inPass(x, z) && !plan.buildings.some((b) => Math.hypot(b.x - x, b.z - z) < b.radius + 0.5) && T.contains(x, z) && T.heightAt(x, z) > -0.4;
  const FV = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });

  // ---------------------------------------------------------------- lavouras que os carros atravessam: flores em faixas e girassois
  const crops = [], near = track.newNear();
  {
    const quad = new THREE.PlaneGeometry(2.3, 1).translate(0, 0.5, 0), clump = join([quad, quad.clone().rotateY(Math.PI / 2)].map((g) => g.toNonIndexed())), C = new THREE.Color(), flower = tinted(blossom());
    const color = (st) => C.set(FLOWERS[st.k]).multiplyScalar(0.86 + hash(st.x, st.z) * 0.2), stripe = (x) => ((Math.floor((x + 520) / 8) % 5) + 5) % 5; // cinco faixas de 8 u, na direcao da corrida, dentro da largura da pista
    const floor = (x, z) => { track.nearest(x, z, -1, near); return near.dist <= track.edgeAt(near.idx) ? track.elevAt(near.s) : gy(x, z); };
    const traps = track.def.traps.map((t) => { const q = track.pointAt(t.at * L), o = t.side * (track.edgeAt(q.idx) + 2.5); return [q.x + q.nx * o, q.z + q.nz * o]; }), open = (x, z) => !inPass(x, z) && !traps.some(([a, b]) => Math.hypot(a - x, b - z) < 4.5) && !plan.buildings.some((b) => Math.hypot(b.x - x, b.z - z) < b.radius + 1) && !plan.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.5) && !plan.cars.some((t) => Math.hypot(t.x - x, t.z - z) < 4) && T.contains(x, z) && T.heightAt(x, z) > -0.3;
    const inBand = (b) => (c) => { const f = c.near.s / L; return f > b.from - 0.01 && f < b.to + 0.01; }, [bf, bs] = track.def.farm.bands;
    // terra e folhagem embaixo: e o que aparece no rastro
    const soilT = tex(256, 256, (g) => { g.fillStyle = '#7a5a38'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { g.fillStyle = pick(['rgba(94,66,40,.5)', 'rgba(150,118,78,.45)', 'rgba(74,100,44,.55)', 'rgba(96,126,58,.45)'], hash(i, 1)); g.beginPath(); g.ellipse(hash(i, 2) * 256, hash(i, 3) * 256, 1.5 + hash(i, 4) * 5, 1 + hash(i, 5) * 2, hash(i, 6) * 3, 0, 7); g.fill(); } });
    const soil = (cells) => { const p = [], u = []; for (const [x, z, s] of cells) { const v = (a, b) => { p.push(a, floor(a, b) + 0.07, b); u.push(a / 9, b / 9); }; v(x, z); v(x, z + s); v(x + s, z); v(x + s, z); v(x, z + s); v(x + s, z + s); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.computeVertexNormals(); mesh(g, new THREE.MeshStandardMaterial({ map: soilT, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })).castShadow = false; };
    const X0 = -540, X1 = -472, Z0 = -296, Z1 = -20, st = low ? 2.4 : 1.6, plants = [], cells = [];
    for (let x = X0; x < X1; x += 4) for (let z = Z0; z < Z1; z += 4) if (!inPass(x + 2, z + 2)) cells.push([x, z, 4]);
    for (let x = X0; x < X1; x += st) for (let z = Z0; z < Z1; z += st) { const px = x + (hash(x, z) - 0.5) * st * 0.7, pz = z + (hash(z, x) - 0.5) * st * 0.7; if (!open(px, pz) || onStreet(track, px, pz, 1)) continue; plants.push({ x: px, z: pz, y: floor(px, pz), yaw: hash(px, pz) * 3, h: 1 + hash(pz, px) * 0.45, s: 0.85 + hash(px, 7) * 0.35, k: stripe(px), state: 0, t0: 0, dx: 1, dz: 0 }); }
    soil(cells); crops.push(crushField(root, plants, { geo: clump, mat: flower, low, gy, bits: FLOWERS, color, zone: inBand(bf), half: 1.7, back: 3, still: true }));
    // as mesmas faixas seguem para fora do alcance dos carros, ja paradas
    const areas = [[-644, -310, X0, -18], [X1, -300, -388, -18]], bands = [], flat = FLOWERS.map(() => ({ p: [], u: [] })), S = 4;
    for (const [x0, z0, x1, z1] of areas) for (let x = x0; x < x1; x += S) for (let z = z0; z < z1; z += S) {
      const c = stripe(x + 2); if (!free(x + 2, z + 2, 2.4) || plan.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 3)) continue;
      const f = flat[c], v = (a, b) => { f.p.push(a, gy(a, b) + 0.12, b); f.u.push(a / 7, b / 7); }; v(x, z); v(x, z + S); v(x + S, z); v(x + S, z); v(x, z + S); v(x + S, z + S);
      for (let q = 0; q < (low ? 1 : roadD(x, z) < 62 ? 4 : 2); q++) { const px = x + hash(x + q, z) * S, pz = z + hash(z, x + q) * S; bands.push({ x: px, z: pz, y: gy(px, pz) - 0.05, yaw: hash(px, pz) * 3, sx: 1.3, sy: 1.05 + hash(pz, q) * 0.5, sz: 1.3, c: FLOWERS[c] }); }
    }
    FLOWERS.forEach((col, k) => { if (!flat[k].p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(flat[k].p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(flat[k].u, 2)); g.computeVertexNormals(); mesh(g, new THREE.MeshStandardMaterial({ map: carpet(col), roughness: 1 })).castShadow = false; });
    inst(clump, flower, bands, { cast: false, size: 90, detail: 230 });
    // pasto: flores miudas e so o rastro das rodas (sem estrada)
    const wild = []; for (let k = 0; k < (low ? 260 : 1100); k++) { const h = k % 40, x = -470 + hash(h, 81) * 225 + (hash(k, 85) - 0.5) * 26, z = 14 + hash(h, 82) * 104 + (hash(k, 86) - 0.5) * 18; if (roadD(x, z) > 60) continue; wild.push({ x, z, y: floor(x, z) - 0.04, yaw: hash(k, 83) * 3, sx: 0.15, sy: 0.22 + hash(k, 84) * 0.12, sz: 0.15, c: pick([0xf4f2e6, 0xf2c838, 0xf2c838, 0xb488d8], hash(h, 89)) }); } for (let k = 0; k < (low ? 200 : 700); k++) { const q = track.pointAt(3640 + hash(k, 101) * 270), o = (k % 2 ? 1 : -1) * (track.edgeAt(q.idx) + 1.2 + hash(k, 102) ** 1.6 * 16), x = q.x + q.nx * o, z = q.z + q.nz * o; if (free(x, z, 1)) wild.push({ x, z, y: gy(x, z), yaw: k, c: pick([0xf4f2e6, 0xf2c838, 0xf2c838, 0xf4f2e6], hash(k, 103)) }); } // flores da subida
    inst(join([0, 1, 2, 3, 4, 5].map((k) => new THREE.CircleGeometry(0.1 + hash(k, 87) * 0.07, 6).rotateX(-Math.PI / 2).translate(Math.cos(k * 2.4) * (0.15 + k * 0.17), 0.2 + hash(k, 88) * 0.12, Math.sin(k * 2.4) * (0.15 + k * 0.17)).toNonIndexed())), new THREE.MeshStandardMaterial({ roughness: 1 }), wild.map((o) => ({ ...o, sx: 1, sy: 1, sz: 1 })), { cast: false, size: 90, detail: 160 });
    const rutT = tex(64, 256, (g) => { g.clearRect(0, 0, 64, 256); for (let i = 0; i < 2600; i++) { const a = hash(i, 5), y = hash(i, 7) * 256, w = 1 - Math.abs(a - 0.5) * 2, k = 0.55 + 0.45 * Math.sin(y * 0.0491 + 1); g.fillStyle = `rgba(${128 + hash(i, 6) * 44},${98 + hash(i, 6) * 34},${58 + hash(i, 6) * 20},${w * 0.75 * k})`; g.beginPath(); g.ellipse(a * 64, y, 2 + hash(i, 8) * 3, 3 + hash(i, 9) * 6, 0, 0, 7); g.fill(); } }), rp = [], ru = [], ri = [], s0 = track.nearest(-255, 70, -1, track.newNear()).s, s1 = track.nearest(-500, -16, -1, track.newNear()).s;
    for (const o of [-6.6, -4, 2.8, 5.4]) { let n = 0; for (let s = s0; s < s1; s += 3) { const q = track.pointAt(s), d = o + Math.sin(s * 0.021 + (o > 0 ? 2 : 0)) * 3; for (const e of [-1, 1]) { const x = q.x + q.nx * (d + e), z = q.z + q.nz * (d + e); rp.push(x, floor(x, z) + 0.05, z); ru.push(e > 0 ? 1 : 0, s / 22); } if (n++) { const a = rp.length / 3 - 4; ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(ru, 2)); rg.setIndex(ri); rg.computeVertexNormals(); const rm = mesh(rg, new THREE.MeshStandardMaterial({ map: rutT, transparent: true, depthWrite: false, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })); rm.castShadow = false;
    // girassois: comecam na margem, cobrem o pouso e seguem dos dois lados ate a ultima curva, virados para quem chega
    const H = 2.5, stem = new THREE.PlaneGeometry(1.5, 2.2).translate(0, 1.1, 0), half = (g, k) => { const a = g.getAttribute('uv'); for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * 0.5 + k * 0.5, k ? 0.5 + a.getY(i) * 0.5 : a.getY(i)); return g; };
    const sun = join([half(stem.clone(), 0), half(stem.clone(), 0).rotateY(Math.PI / 2), ...[[0, 2.3, 0.1, 1.75], [0.35, 1.85, -0.75, 1.4]].map(([x, y, z, r]) => half(new THREE.PlaneGeometry(r, r), 1).rotateX(-0.5).rotateY(Math.PI / 2).translate(x + 0.2, y, z))].map((g) => (g.index ? g.toNonIndexed() : g))); sun.scale(1, 1 / H, 1);
    const rows = [], scell = [], sA = bs.from * L, sB = bs.to * L, d = low ? 2.6 : 1.9;
    for (let s = sA; s < sB; s += d) { const q = track.pointAt(s), wild = track.UNMARKED[q.idx], e = track.edgeAt(q.idx); for (let o = -bs.width; o <= bs.width; o += d) { if (!wild && Math.abs(o) < e + 1.6) continue; const oo = o + (hash(s, o) - 0.5) * d * 0.7, x = q.x + q.nx * oo, z = q.z + q.nz * oo; track.nearest(x, z, -1, near); if (Math.abs(near.dist - Math.abs(oo)) > 3 || !open(x, z) || onStreet(track, x, z, 1)) continue; rows.push({ x, z, y: floor(x, z), yaw: Math.atan2(q.tz, -q.tx) + (hash(x, z) - 0.5) * 0.5, h: H * (0.86 + hash(z, x) * 0.24), s: 0.9 + hash(x, 3) * 0.25, state: 0, t0: 0, dx: 1, dz: 0 }); } }
    for (const r of new Map(rows.map((r) => [Math.floor(r.x / 2) + ',' + Math.floor(r.z / 2), r])).values()) scell.push([Math.floor(r.x / 2) * 2, Math.floor(r.z / 2) * 2, 2]);
    soil(scell); const sm = new THREE.MeshBasicMaterial({ map: sunAtlas(), alphaTest: 0.42, side: THREE.DoubleSide }); sm.map.anisotropy = 1;
    crops.push(crushField(root, rows, { geo: sun, mat: sm, low, gy, bits: ['#ffc81e', '#f0b20c', '#6b9a31'], color: (r) => C.setScalar(0.82 + hash(r.x, r.z) * 0.18), zone: inBand(bs), half: 2.3, back: 5.5, still: true }));
  }

  // ---------------------------------------------------------------- cercas que quebram (so visual: quem passa por cima arrebenta)
  track.stampeding = false;
  const gap = [], broke = [], grid = new Map(), CELL = 6, key = (x, z) => Math.floor(x / CELL) * 7919 + Math.floor(z / CELL);
  {
    const list = [], line = (x0, z0, x1, z1, c, m = 1.4) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 2.4)), yaw = Math.atan2(z1 - z0, x1 - x0); for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f; if (roadD(x, z) < m || track.branchAt(x, z, 1.2) || onStreet(track, x, z, 1) || gy(x, z) < 0) continue; list.push({ x, z, y: gy(x, z), yaw, sx: l / n / 2.4, c }); } };
    const pen = (x0, z0, x1, z1, c) => { line(x0, z0, x1, z0, c); line(x1, z0, x1, z1, c); line(x1, z1, x0, z1, c); line(x0, z1, x0, z0, c); };
    for (const s of [-1, 1]) { line(92, s * 16.4, -178, s * 16.4, WHITE); } // portal
    line(-236, 16.4, -258, 46, WHITE); line(120, 58, 300, 40, WHITE); line(98, 96, 250, 100, WHITE); // chegada
    for (let x = -338; x < -232; x += 26) { pen(x, -386, x + 25, -360, 0xb08a5c); pen(x, -424, x + 25, -388, 0xb08a5c); } for (let x = -300; x < -150; x += 30) pen(x, -322, x + 29, -294, 0xb08a5c); // curral
    line(-250, -625, -120, -760, 0xb08a5c); line(-20, -742, -178, -742, WHITE); line(-20, -778, -20, -742, WHITE); // pomar
    for (const b of plan.buildings) if (b.kind === 'casa' && b.seed > 0.3) { const q = b.w / 2 + 3, r = b.d / 2 + 6, at = (a, c) => { const o = kit.loc(b, a, c); return [o.x, o.z]; }; for (const [a, c] of [[[-q, r], [-2, r]], [[2, r], [q, r]], [[q, r], [q, -r + 3]], [[-q, r], [-q, -r + 3]]]) line(...at(...a), ...at(...c), WHITE, 2.4); }
    list.push(...kit.softRails); // cerca branca dos desvios
    const s = bigSites(track).find((q) => q.kind === 'stampede'); // cerca da boiada: `gap` = vao que ela abre (fazendaBig.js)
    if (s) {
      const o = track.pointAt(s.s), sg = s.detour ? Math.sign((s.detour.lx - o.x) * s.nx + (s.detour.lz - o.z) * s.nz) || 1 : -s.side, d = sg * (s.hw + 4);
      for (let k = -12; k <= 12; k++) { const a = 6 + k * 3, x = o.x + s.tx * a + s.nx * d, z = o.z + s.tz * a + s.nz * d; list.push({ x, z, y: gy(x, z), yaw: Math.atan2(s.tz, s.tx), sx: 1.25, c: WHITE, gap: Math.abs(k) <= 2 }); }
    }
    const slots = inst(kit.railUp, FV, list, { cast: false, size: 120, detail: 380 }); list.forEach((o, i) => { const k = key(o.x, o.z); if (!grid.has(k)) grid.set(k, []); const f = { ...o, ...slots[i] }; grid.get(k).push(f); if (o.gap) gap.push(f); });
  }

  {
    const y = kit.barn.Y + 0.05, bales = [], boards = [], add = (list, x, z, kind, o) => list.push({ x, z, y: Math.max(y, gy(x, z)), yaw: hash(x, z) * 6, kind, ...o });
    for (let k = 0; k < 46; k++) { const x = -420 + hash(k, 91) * 190, z = -349 + hash(k, 92) * 18; if (hash(k, 93) < 0.62) add(bales, x, z, 'hay', { c: hash(k, 94) < 0.5 ? 0xe2bc58 : 0xd2a844, s: 0.85 }); else add(boards, x, z, 'rustic', { c: 0xb08a5c }); }
    for (const x of [-398, -372]) for (const [a, b] of [[-352, -346.5], [-333.5, -328]]) for (let z = a + 1.2; z < b; z += 2.4) add(boards, x, z, 'rustic', { yaw: Math.PI / 2, rail: 1, c: 0x9a7048 }); // divisorias de baia: sobra o corredor do meio
    const put = (geo, list) => inst(geo, FV, list, { size: 120, detail: 260 }).forEach((o, i) => { const k = key(list[i].x, list[i].z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push({ ...list[i], ...o }); });
    put(squareBale(), bales); put(kit.railGeo, boards.filter((o) => o.rail)); put(join([0, 1, 2].map((k) => P(box(2.6, 0.12, 0.34), 0xffffff, k * 0.3 - 0.3, 0.08 + k * 0.1, (k - 1) * 0.3, 0, k * 0.7))), boards.filter((o) => !o.rail));
  }

  // ---------------------------------------------------------------- bichos parados: manada no asfalto, currais e pastos do caminho
  const fieldAt = (x, z) => track.def.farm.fields.some((f) => f.crop !== 'pasture' && Math.abs(x - f.x) < f.w / 2 && Math.abs(z - f.z) < f.d / 2);
  const beasts = {}, beast = (sp, x, z, yaw, s = 1.15, pose = 'stand') => (beasts[sp] ||= []).push({ x, z, yaw, s, pose, y: gy(x, z) });
  {
    const herd = []; for (let k = 0; k < (low ? 160 : 420); k++) { const x = -330 + hash(k, 41) * 138, z = -14 + hash(k, 42) * 28; if (track.branchAt(x, z, 2) || herd.some((o) => Math.hypot(o[0] - x, o[1] - z) < 2.7)) continue; herd.push([x, z]); beast(['longhorn', 'cow', 'cowB', 'longhorn'][k % 4], x, z, (hash(k, 44) < 0.5 ? 0 : Math.PI) + (hash(k, 43) - 0.5) * 1.5, 1.28); } // a manada toma a estrada inteira
    for (const [x, z, a] of [[-193, -12, 2.4], [-190, 6, 3.4], [-240, -16, 0.6], [-262, 15, 3.6], [-290, -17, 0.2]]) { beast('horse', x, z, a, 1.2); rider(x, z, a); }
    const pens = [['pig', 9], ['sheep', 10], ['cow', 6], ['pig', 9], ['goat', 8]]; let n = 0; for (let x = -338; x < -232; x += 26) for (const z of [-373, -406]) { const [sp, c] = pens[n++ % 5]; for (let k = 0; k < c; k++) { const px = x + 3 + hash(x + k, z) * 19, pz = z - 9 + hash(z, x + k) * 18; if (!track.branchAt(px, pz, 1)) beast(sp, px, pz, hash(px, k) * 6.3, 1.1, hash(k, px) < 0.5 ? 'graze' : 'stand'); } }
    for (let x = -300, j = 0; x < -150; x += 30, j++) for (let k = 0; k < 7; k++) beast(['cow', 'sheep', 'horse', 'pig', 'cowB'][j % 5], x + 4 + hash(x + k, 3) * 21, -318 + hash(k, x) * 20, hash(k, x + 5) * 6.3, 1.1, k % 2 ? 'graze' : 'stand');
    for (let k = 0; k < (low ? 120 : 420); k++) { const g = k % 14, a = hash(k, 66) * 6.3, r = 4 + hash(k, 67) * 24, x = -478 + hash(g, 61) * 330 + Math.cos(a) * r, z = (g % 3 ? 128 + hash(g, 62) * 60 : 24 + hash(g, 62) * 16) + Math.sin(a) * r; if (free(x, z, 5) && !fieldAt(x, z)) beast(pick(['cow', 'cow', 'cowB', 'horse', 'sheep'], hash(k, 63)), x, z, hash(k, 64) * 6.3, 1.15, hash(k, 65) < 0.65 ? 'graze' : 'stand'); }
    for (const [sp, items] of Object.entries(beasts)) { // sombra e pose pela matriz (render/animals.js); longe do carro ninguem precisa fugir
      const { mat, depth } = animalMaterial(sp), geo = animalGeo(sp), tint = new THREE.Color(), im = new THREE.InstancedMesh(geo.near, mat, items.length); items.forEach((o, i) => { im.setMatrixAt(i, animalMatrix(M4, o.x, o.y, o.z, o.yaw, o.s, APOSE[o.pose])); im.setColorAt(i, animalTint(i, 7, tint)); }); im.castShadow = !low; im.receiveShadow = true; im.customDepthMaterial = depth; kit.tile(im, [[geo.far, 60]]);
    }
    function rider(x, z, a) { mesh(join([P(box(0.5, 0.75, 0.55), 0x2f6fae, 0, 2.95, 0), P(new THREE.IcosahedronGeometry(0.27, 1), 0xd8a078, 0, 3.55, 0), P(cyl(0.5, 0.5, 0.06, 12), 0xc9a46a, 0, 3.72, 0), P(cyl(0.26, 0.3, 0.3, 10), 0xc9a46a, 0, 3.86, 0), ...[-1, 1].flatMap((s) => [P(box(0.24, 0.9, 0.24), 0x3c4f7a, 0.1, 2.15, s * 0.5), P(box(0.62, 0.17, 0.17), 0x2f6fae, 0.35, 2.95, s * 0.35, 0, s * 0.3)])]), FV, x, gy(x, z), z, a); }
  }

  // ---------------------------------------------------------------- palha dos currais, pocas do pasto e pedras (pasto, encosta, margens)
  {
    const disc = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), straw = [], pools = [], rocks = [], rock = (x, z, s) => { if (free(x, z, 3.5) && !cropBand(track, x, z) && !fieldAt(x, z)) rocks.push({ x, z, y: gy(x, z) - s * 0.25, yaw: hash(x, z) * 6, sx: s * (0.9 + hash(z, x) * 0.5), sy: s * (0.55 + hash(x, 2) * 0.4), sz: s, c: pick([0xa8a196, 0x938c82, 0xb8b0a2], hash(x, z + 1)) }); };
    for (let k = 0; k < 260; k++) { const x = -340 + hash(k, 51) * 195, z = k % 3 ? -424 + hash(k, 52) * 66 : -322 + hash(k, 52) * 28; if (track.branchAt(x, z, 1) || roadD(x, z) < 1) continue; straw.push({ x, z, y: gy(x, z) + 0.05 + k * 0.00012, sx: 2 + hash(k, 53) * 3, sz: 1.6 + hash(k, 54) * 2.4, yaw: hash(k, 55) * 3, c: pick([0xc8a45a, 0xb89048, 0x9a7a4a], hash(k, 56)) }); }
    const fm = new THREE.MeshStandardMaterial({ roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); inst(disc, fm, straw, { cast: false, detail: 260 });
    for (const [x, z, a, b] of [[-292, 92, 5, 2.6], [-346, 98, 6.5, 3], [-404, 88, 4.4, 2.4], [-452, 60, 5.4, 2.6], [-322, 46, 5, 2.4], [-476, 24, 3.6, 2]]) pools.push({ x, z, y: gy(x, z) + 0.09, sx: a, sz: b, yaw: hash(x, z) * 3 });
    const pool = new THREE.CircleGeometry(1, 30).rotateX(-Math.PI / 2), pp = pool.getAttribute('position'); for (let i = 1; i < pp.count; i++) { const a = ((i - 1) / 30) * 6.2832, r = 1 + 0.16 * Math.sin(a * 3 + 1) + 0.09 * Math.sin(a * 7); pp.setXYZ(i, pp.getX(i) * r, 0, pp.getZ(i) * r); } // contorno irregular
    inst(pool, new THREE.MeshStandardMaterial({ color: 0x6e5a40, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), pools.map((p) => ({ ...p, y: p.y - 0.02, sx: p.sx * 1.25, sz: p.sz * 1.35 })), { cast: false });
    inst(pool, new THREE.MeshStandardMaterial({ color: 0x86a9c4, roughness: 0.08, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), pools, { cast: false });
    for (const t of plan.trees) if (t.kind === 'carvalho' && t.s > 1.4) for (let k = 0; k < 7; k++) { const a = hash(k, t.x) * 6.3, r = 3 + hash(t.z, k) * 6; rock(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r, 0.7 + hash(k, t.z) * 1.4); }
    for (let k = 0; k < 420; k++) { const s = hash(k, 31) * L, q = track.pointAt(s); if (!(q.x > 560 || (q.x < -240 && q.z < -640) || (q.z > -20 && q.x < -200))) continue; const o = (hash(k, 32) < 0.5 ? -1 : 1) * (track.edgeAt(q.idx) + 5 + hash(k, 33) ** 2 * 46); rock(q.x + q.nx * o, q.z + q.nz * o, 0.6 + hash(k, 34) ** 3 * 3.4); }
    for (let k = 0; k < 90; k++) { const s = 3700 + hash(k, 35) * 215, q = track.pointAt(s), g = k % 3 ? 1 : -1, o = g * (track.edgeAt(q.idx) + 7 + hash(k, 36) * 20); rock(q.x + q.nx * o, q.z + q.nz * o, 2 + hash(k, 37) * 3.4); } // costao da encosta do salto
    for (const [x, z] of [[768, -436], [956, -438]]) for (let k = 0; k < 16; k++) { const a = x + (hash(k, x) - 0.5) * 40, b = z + (hash(x, k) - 0.2) * 24; if (free(a, b, 3)) rocks.push({ x: a, z: b, y: Math.max(-1.6, gy(a, b)) - 0.4, yaw: k, sx: 2 + hash(k, 3) * 2.6, sy: 1.6 + hash(k, 4) * 2.2, sz: 2 + hash(k, 5) * 2, c: pick([0xa8a196, 0x938c82, 0xb8b0a2], hash(k, 6)) }); } // ombreiras da barragem
    inst(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), rocks);
  }

  // ---------------------------------------------------------------- colheitadeira atravessada na porta do celeiro, em manutencao
  {
    const y = gy(-500, -386), g = new THREE.Group(); g.position.set(-500, y, -389); root.add(g); mesh(combine(), FV, 1, 0, 0, 0.12, g).scale.setScalar(1.35);
    mesh(join([P(box(2.6, 0.4, 1.2), 0x8a4a2a, -5, 1.2, 6), ...[-1, 1].flatMap((s) => [P(box(0.14, 1.2, 0.9), 0x6a5a48, -5 + s, 0.6, 6)]), P(box(0.9, 0.7, 0.5), 0xc23a2a, 3, 0.35, 5.5), P(cyl(0.4, 0.4, 1.1, 10), 0x2f6fae, 5.4, 0.55, 5.4), P(cyl(0.4, 0.4, 1.1, 10), 0xb8322a, 6.4, 0.55, 5.1), P(box(0.12, 3.4, 0.5), 0xd8c23a, -2, 1.7, 3.2, 0.32), P(box(0.12, 3.4, 0.5), 0xd8c23a, -1.2, 1.7, 3.2, 0.32), ...[-8, -5.6, 7.5, 9.6].flatMap((x) => [P(new THREE.ConeGeometry(0.42, 1.1, 10), 0xff6a1a, x, 0.55, 7.6), P(cyl(0.24, 0.3, 0.2, 10), 0xffffff, x, 0.62, 7.6)])]), FV, 0, 0, 0, 0, g);
  }

  // ---------------------------------------------------------------- moveis: postes, bancos, floreiras, caixotes, fardos, tambores, tochas de sinalizacao
  {
    const lamp = join([P(cyl(0.1, 0.16, 5, 8), 0x2a2f33, 0, 2.5, 0), P(box(1.8, 0.1, 0.1), 0x2a2f33, 0, 4.8, 0), ...[-0.85, 0.85].flatMap((x) => [P(cyl(0.3, 0.2, 0.5, 8), 0xfff4d6, x, 4.5, 0), P(new THREE.ConeGeometry(0.4, 0.3, 8), 0x2a2f33, x, 4.9, 0)]), P(cyl(0.3, 0.36, 0.5, 8), 0x2a2f33, 0, 0.25, 0)]);
    const bench = join([P(box(2.2, 0.12, 0.6), 0x9a6a3c, 0, 0.55, 0), P(box(2.2, 0.5, 0.1), 0x9a6a3c, 0, 0.95, -0.3), ...[-0.9, 0.9].map((x) => P(box(0.1, 0.55, 0.5), 0x2a2f33, x, 0.28, 0))]);
    const planter = join([P(cyl(0.7, 0.5, 0.8, 10), 0x8a5a34, 0, 0.4, 0), ...Array.from({ length: 9 }, (_, k) => P(new THREE.IcosahedronGeometry(0.3, 0), [0xe23b34, 0xffc81e, 0xf06aa4, 0x5a9a38][k % 4], Math.cos(k * 2.4) * 0.42, 0.95 + (k % 3) * 0.14, Math.sin(k * 2.4) * 0.42))]);
    const A = { lamp: [], bench: [], planter: [], bale: [], sq: [], drum: [], crate: [] };
    for (let s = 0; s < L; s += 17) { const q = track.pointAt(s), town = q.z < -590 && q.x > 0 && q.x < 640 && s < L * 0.95; if (!town || track.BRIDGE[q.idx]) continue; for (const e of [-1, 1]) { const o = e * (track.edgeAt(q.idx) + 1.4), x = q.x + q.nx * o, z = q.z + q.nz * o, yaw = Math.atan2(q.nz, q.nx); if (!free(x, z, 1)) continue; A.lamp.push({ x, z, y: gy(x, z), yaw }); const b = { x: x + q.tx * 6, z: z + q.tz * 6 }; if (free(b.x, b.z, 1)) (hash(s, e) < 0.5 ? A.bench : A.planter).push({ ...b, y: gy(b.x, b.z), yaw: Math.atan2(q.tz, q.tx) + (e > 0 ? Math.PI : 0) }); } }
    for (const f of track.def.farm.fields) if (f.crop === 'plowed' || (f.crop === 'wheat' && hash(f.x, f.z) < 0.35)) for (let k = 0; k < 7; k++) { const x = f.x + (hash(k, f.x) - 0.5) * (f.w - 6), z = f.z + (hash(f.z, k) - 0.5) * (f.d - 6); A.bale.push({ x, z, y: gy(x, z), yaw: hash(x, z) * 3, s: 1.15, c: 0xe0b850 }); }
    for (let k = 0; k < 90; k++) { const x = -455 + hash(k, 71) * 300, z = -440 + hash(k, 72) * 170; if (!free(x, z, 2.2) || x > -345 && x < -205 && z < -354 && z > -430) continue; const y = gy(x, z), v = hash(k, 73), yaw = v * 9; if (v < 0.35) A.bale.push({ x, z, y, yaw, s: 1, c: 0xe0b850 }); else if (v < 0.6) for (let q = 0; q < 5; q++) A.sq.push({ x: x + (q % 3) * 2.3 * Math.cos(yaw) + (q > 2 ? 1.1 * Math.cos(yaw) : 0), z: z + (q % 3) * 2.3 * Math.sin(yaw) + (q > 2 ? 1.1 * Math.sin(yaw) : 0), y: y + (q > 2 ? 1.06 : 0), yaw, c: 0xe2bc58 }); else (v < 0.8 ? A.drum : A.crate).push({ x, z, y, yaw, c: pick([0x2f6fae, 0xb8322a, 0x3f7a5c], frac(v * 31)) }); }
    for (let x = 322, k = 0; x < 386; x += 4.6, k++) for (let q = 0; q < 1 + (hash(x, 3) * 3 | 0); q++) for (const z of [-653.5, -621 + (x - 322) * 0.02]) if (z < -640 || (k % 4 === 0 && x > 345)) { const y = gy(x, z); if (k % 3) A.crate.push({ x, z, y: y + q * 1.35, yaw: hash(q, x) * 0.3, s: 1.35 }); else A.sq.push({ x, z, y: y + 0.3 + q * 0.62, yaw: hash(q, x) * 0.2, s: 1.2, c: 0xe0b850 }); } // patio da cooperativa
    inst(lamp, FV, A.lamp, { detail: 420 }); inst(bench, FV, A.bench, { detail: 260 }); inst(planter, FV, A.planter, { detail: 260 }); inst(roundBale(), FV, A.bale, { detail: 420, cast: false }); inst(baleShade(), shadeMat(), A.bale, { detail: 420 }); inst(squareBale(), FV, A.sq, { detail: 320 });
    inst(join([P(cyl(0.5, 0.5, 1.4, 12), 0xffffff, 0, 0.7, 0), P(cyl(0.53, 0.53, 0.08, 12), 0xd0d0d0, 0, 0.5, 0), P(cyl(0.53, 0.53, 0.08, 12), 0xd0d0d0, 0, 0.95, 0)]), FV, A.drum, { detail: 260 });
    inst(join([P(box(1.3, 1, 1.3), 0xa8784a, 0, 0.5, 0), P(box(1.36, 0.14, 1.36), 0x7a5230, 0, 0.1, 0), P(box(1.36, 0.14, 1.36), 0x7a5230, 0, 0.92, 0)]), FV, A.crate.map((o) => ({ ...o, c: undefined })), { detail: 260 });
    // trilha dupla amarela no asfalto do portal
    const q0 = track.nearest(80, 0, -1, track.newNear()).s, y = []; for (let s = q0; s < q0 + 250; s += 4) { const q = track.pointAt(s); for (const e of [-0.24, 0.24]) y.push({ x: q.x + q.nx * e, z: q.z + q.nz * e, y: track.elevAt(s) + 0.045, yaw: Math.atan2(q.tz, q.tx), sx: 4.1, sy: 0.02, sz: 0.2, c: 0xf2b820 }); }
    inst(unit, PL, y, { cast: false });
  }

  // ---------------------------------------------------------------- pequenos acontecimentos: um a cada 9 a 16 s perto do pelotao
  const N = 60, birds = new THREE.InstancedMesh(join([P(new THREE.ConeGeometry(0.1, 0.62, 5).rotateZ(-Math.PI / 2), 0x4a4038, 0, 0, 0), ...[-1, 1].map((s) => P(new THREE.ConeGeometry(0.14, 0.62, 3).scale(1, 1, 0.2).rotateX(s * 1.25), 0x6a5c4e, -0.05, 0.1, s * 0.3))]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), N), petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }), 160), C = new THREE.Color();
  for (const im of [birds, petals]) { im.userData.noCull = true; im.frustumCulled = false; im.count = 0; im.castShadow = false; root.add(im); }
  for (let i = 0; i < 160; i++) petals.setColorAt(i, C.set(FLOWERS[i % 5]));
  const dogs = new THREE.InstancedMesh(animalGeo('dog').near, animalMaterial('dog').mat, 1), van = new THREE.Mesh(painted(pickup(), 0x3f7a5c), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
  dogs.userData.noCull = true; dogs.frustumCulled = false; van.userData.noBatch = true; dogs.visible = van.visible = false; van.castShadow = dogs.castShadow = !low; root.add(dogs, van);
  const clock = new IncidentClock(), D = new THREE.Object3D(); let ev = null, lastT = null;
  const KIND = (s) => { const q = track.pointAt(s); return q.x < -380 && q.z > -330 && q.z < 0 ? ['petalas', 'cachorro'] : q.x > 560 && q.z > -330 ? ['aves'] : q.z < -560 && q.x > 0 ? ['picape', 'cachorro', 'aves'] : ['aves', 'cachorro']; };
  const start = (cars) => {
    const lead = cars.reduce((a, c) => (c.alive !== false && c.progress > (a?.progress ?? -1) ? c : a), null); if (!lead) return;
    const s = ((((lead.s ?? lead.progress) + 85) % L) + L) % L, lp = track.def.leap; if (s > lp.from * L - 120 && s < lp.to * L + 60) return; // nada na aterrissagem
    const slot = Math.floor((s / L) * 16); if (slot === clock.slot) return; const kinds = KIND(s).filter((k) => k !== clock.last), kind = pick(kinds.length ? kinds : KIND(s), Math.random()), q = track.pointAt(s), e = track.edgeAt(q.idx), sd = Math.random() < 0.5 ? -1 : 1;
    ev = { kind, t: 0, q, e, sd, y: track.elevAt(s), s }; clock.used(kind, slot);
  };
  const step = (dt) => {
    const { q, e, sd } = ev; ev.t += dt; const t = ev.t, at = (a, b) => [q.x + q.tx * a + q.nx * b * sd, q.z + q.tz * a + q.nz * b * sd], yaw = Math.atan2(q.tz, q.tx); birds.count = petals.count = 0; dogs.visible = van.visible = false;
    if (ev.kind === 'aves') { birds.count = 34; for (let i = 0; i < 34; i++) { const h = hash(i, 5), k = Math.max(0, t - h * 0.8), [x, z] = at((h - 0.5) * 26 + k * 9, e + 5 + hash(i, 6) * 14 + k * 8); D.position.set(x, Math.max(ev.y, 0) + 0.3 + k * (4 + h * 2.4), z); D.rotation.set(Math.sin(t * 22 + i) * 0.7 * (k ? 1 : 0), -yaw - 0.7 * sd, 0); D.scale.setScalar(0.9 + h * 0.4); D.updateMatrix(); birds.setMatrixAt(i, D.matrix); } birds.instanceMatrix.needsUpdate = true; }
    if (ev.kind === 'petalas') { petals.count = 160; for (let i = 0; i < 160; i++) { const h = hash(i, 8), k = t - h * 2, [x, z] = at((hash(i, 9) - 0.5) * 60 + k * 2, e + 8 - k * 9), f = Math.max(0, Math.min(1, k)) * Math.max(0, Math.min(1, 4 - k)); D.position.set(x, ev.y + 1 + h * 5 + Math.sin(k * 3 + i) * 0.8, z); D.rotation.set(k * 4 + i, k * 3, i); D.scale.setScalar(f || 0.001); D.updateMatrix(); petals.setMatrixAt(i, D.matrix); } petals.instanceMatrix.needsUpdate = true; }
    if (ev.kind === 'cachorro') { dogs.visible = true; const a = -20 + t * 11, [x, z] = at(a, e + 2.2 + Math.sin(t * 2) * 0.5); dogs.setMatrixAt(0, animalMatrix(M4, x, gy(x, z), z, yaw, 1.15, APOSE.run)); dogs.instanceMatrix.needsUpdate = true; }
    if (ev.kind === 'picape') { van.visible = true; const k = Math.min(1, t / 3), [x, z] = at(-6 + k * 12, e + 9 - Math.sin(k * 1.57) * 6.2); van.position.set(x, gy(x, z), z); van.rotation.y = -(yaw + sd * (1 - k) * -0.9); }
    if (t > 6) { ev = null; birds.count = petals.count = 0; dogs.visible = van.visible = false; }
  };

  return {
    broke, big: false,
    update(t, cars) {
      for (const f of crops) f.update(t, cars);
      if (track.stampeding && gap.length) for (const f of gap.splice(0)) if (!f.off) { f.off = true; f.mesh.setMatrixAt(f.slot, ZERO); f.mesh.instanceMatrix.needsUpdate = true; } // a boiada leva o vao da cerca
      const dt = lastT === null ? 0 : Math.max(0, Math.min(0.1, t - lastT)); lastT = t;
      if (ev) step(dt); else if (cars.length && clock.tick(dt, this.big)) start(cars);
      for (const c of cars) { if (!(c.alive || c.state === 'wreck') || c.speed < 3) continue; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const f of grid.get(key(c.x + a * CELL, c.z + b * CELL)) || []) { if (f.off || Math.hypot(f.x - c.x, f.z - c.z) > 2.6 || Math.abs((c.y ?? f.y) - f.y) > 2.4) continue; f.off = true; f.mesh.setMatrixAt(f.slot, ZERO); f.mesh.instanceMatrix.needsUpdate = true; broke.push({ x: f.x, z: f.z, y: f.y, kind: f.kind || 'wood', dx: c.vx / (c.speed || 1), dz: c.vz / (c.speed || 1), speed: c.speed, car: c.id }); } }
    },
  };
}
