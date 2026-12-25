// Fazenda, parte viva: faixas de flores, cercas que os carros quebram, curral, a manada e a colheitadeira que fecham a rua,
// moveis de rua e os pequenos acontecimentos (IncidentClock, incidents.js). Chamado por fazenda.js, que passa o `kit`.
import * as THREE from 'three';
import { onStreet } from '/sim/streetkit.js';
import { hash, PASS } from '/sim/fazendaPlan.js';
import { box, cyl, P, join, pick, frac, tex } from './rio.js';
import { animalGeo, animalMaterial, animalMatrix, animalTint, APOSE } from './animals.js';
import { IncidentClock } from './incidents.js';
import { sunflowerHeadTexture, sunflowerStemTexture } from './farm.js';
import { combine, pickup, roundBale, squareBale } from './fazenda.js';

const WHITE = 0xf4f0e6;
const FLOWERS = ['#e23b34', '#ffc81e', '#8a4fd0', '#fbf6ee', '#f06aa4']; // vermelho, amarelo, roxo, branco, rosa
const blossom = (col, k) => tex(128, 128, (g) => { // touceira: hastes, folhas e flores redondas
  let s = 7 + k * 31; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.clearRect(0, 0, 128, 128); g.lineCap = 'round';
  for (let i = 0; i < 46; i++) { const x = r() * 128, h = 36 + r() * 60; g.strokeStyle = pick(['#3f7a2c', '#5a9a38', '#2f6424'], r()); g.lineWidth = 2 + r() * 2.5; g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + (r() - 0.5) * 12, 128 - h * 0.6, x + (r() - 0.5) * 22, 128 - h); g.stroke(); }
  for (let i = 0; i < 30; i++) { const x = 6 + r() * 116, y = 8 + r() * 64, q = 5.5 + r() * 4.5; g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.arc(x + 1, y + 2, q, 0, 7); g.fill(); g.fillStyle = col; for (let a = 0; a < 6; a++) { g.beginPath(); g.arc(x + Math.cos(a * 1.05) * q * 0.6, y + Math.sin(a * 1.05) * q * 0.6, q * 0.52, 0, 7); g.fill(); } g.fillStyle = k === 1 ? '#8a5a10' : '#ffe27a'; g.beginPath(); g.arc(x, y, q * 0.32, 0, 7); g.fill(); }
}, false);
const carpet = (col) => tex(256, 256, (g) => {
  let s = 99; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#3f6e2a'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 700; i++) { g.fillStyle = pick(['#2f5a20', '#5a8f36', '#4a7c2e'], r()); g.fillRect(r() * 256, r() * 256, 3, 7); }
  for (let i = 0; i < 1500; i++) { const x = r() * 256, y = r() * 256, q = 1.6 + r() * 2.8; g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, y + q, q * 2, 1.5); g.fillStyle = col; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }
});

// o verso da folha recebe a mesma luz da frente (com DoubleSide o Three inverte a normal e ele sai preto)
const petal = (map) => { const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1 }); m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);'); }; m.customProgramCacheKey = () => 'faz-petal'; return m; };

export function buildFazendaLife(kit) {
  const { track, root, T, L, gy, inst, mesh, unit, V, PL, plan, low, roadD } = kit, M4 = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const inPass = (x, z, m = 2) => Object.values(PASS).some(([a, b, c, d]) => x > a - m && x < c + m && z > b - m && z < d + m);
  const free = (x, z, m) => roadD(x, z) > m && !track.branchAt(x, z, m) && !onStreet(track, x, z, m) && !inPass(x, z) && !plan.buildings.some((b) => Math.hypot(b.x - x, b.z - z) < b.radius + 0.5) && T.contains(x, z) && T.heightAt(x, z) > -0.4;
  const FV = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });

  // ---------------------------------------------------------------- flores em faixas de cor, dos dois lados da reta (x = -500)
  {
    const quad = new THREE.PlaneGeometry(3.4, 1.7).translate(0, 0.78, 0), clump = join([quad, quad.clone().rotateY(Math.PI / 2)].map((g) => { const n = g.toNonIndexed(), c = n.getAttribute('normal'); for (let i = 0; i < c.count; i++) c.setXYZ(i, 0, 1, 0); return n; }));
    const areas = [[-642, -310, -516, -18], [-484, -300, -388, -18]], bands = FLOWERS.map(() => []), flat = FLOWERS.map(() => ({ p: [], u: [] })), S = 4;
    for (const [x0, z0, x1, z1] of areas) for (let x = x0; x < x1; x += S) for (let z = z0; z < z1; z += S) {
      const k = Math.floor((x - x0 + 5 * Math.sin(z * 0.045)) / 13.5); if (k < 0) continue; const c = k % 5, path = (((x - x0 + 5 * Math.sin(z * 0.045)) % 13.5) + 13.5) % 13.5 < 1.6;
      if (path || !free(x + 2, z + 2, 2.4) || plan.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 3)) continue;
      const f = flat[c], v = (a, b) => { f.p.push(a, gy(a, b) + 0.12, b); f.u.push(a / 7, b / 7); }; v(x, z); v(x, z + S); v(x + S, z); v(x + S, z); v(x, z + S); v(x + S, z + S);
      const near = roadD(x, z) < 62; for (let q = 0; q < (low ? 1 : near ? 4 : 2); q++) { const px = x + hash(x + q, z) * S, pz = z + hash(z, x + q) * S; bands[c].push({ x: px, z: pz, y: gy(px, pz), yaw: hash(px, pz) * 3, sx: 0.85 + hash(q, px) * 0.4, sy: 0.75 + hash(pz, q) * 0.5, sz: 0.85 + hash(px, q) * 0.4 }); }
    }
    FLOWERS.forEach((col, k) => {
      const g = new THREE.BufferGeometry(); if (!flat[k].p.length) return; g.setAttribute('position', new THREE.Float32BufferAttribute(flat[k].p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(flat[k].u, 2)); g.computeVertexNormals();
      mesh(g, new THREE.MeshStandardMaterial({ map: carpet(col), roughness: 1 })).castShadow = false;
      const map = blossom(col, k); map.anisotropy = 1; inst(clump, petal(map), bands[k], { cast: false, size: 90, detail: 230 });
    });
    // pasto sem estrada: flores miudas onde os carros passam
    const wild = [[], []];
    for (let k = 0; k < (low ? 260 : 700); k++) { const x = -445 + hash(k, 81) * 200, z = 34 + hash(k, 82) * 84; if (track.branchAt(x, z, 2) || roadD(x, z) > 60) continue; wild[k % 2].push({ x, z, y: gy(x, z) - 0.1, yaw: hash(k, 83) * 3, sx: 0.4, sy: 0.32 + hash(k, 84) * 0.2, sz: 0.4 }); }
    wild.forEach((w, k) => inst(clump, petal(blossom(FLOWERS[k ? 1 : 3], k ? 1 : 3)), w, { cast: false, size: 90, detail: 200 }));
    // girassois rentes a estrada, do pouso do salto ate a ultima curva, virados para quem chega
    const at = (x, z) => track.nearest(x, z, -1, track.newNear()).s, sB = at(300, 62), row = [], keep = track.def.traps.map((t) => ({ s: t.at * L, side: t.side })); // as acoes pequenas ficam a vista
    for (let s = at(585, -128); s < sB; s += low ? 3.4 : 2.3) for (const e of [-1, 1]) {
      const q = track.pointAt(s), o0 = track.edgeAt(q.idx) + 5; if (keep.some((t) => t.side === e && Math.abs(t.s - s) < 9)) continue;
      for (let j = 0; j < 9; j++) { const o = e * (o0 + j * 2.3 + hash(s, j) * 0.8), x = q.x + q.nx * o + hash(j, s) * 1.2, z = q.z + q.nz * o; if (free(x, z, 2) && !plan.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2)) row.push({ x, z, y: gy(x, z) - 0.1, yaw: (hash(x, z) - 0.5) * 0.5, s: 0.82 + hash(z, x) * 0.3 }); }
    }
    const hm = sunflowerHeadTexture(), stem = new THREE.PlaneGeometry(2.4, 2.2).translate(0, 1.1, 0), uv = stem.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.4);
    const heads = join([[0, 2.35, 0.1, 0.95], [0.75, 1.95, -0.65, 0.8], [0.6, 2.05, 0.95, 0.85]].map(([x, y, z, r]) => new THREE.CircleGeometry(r, 9).rotateX(-0.45).rotateY(Math.PI / 2).translate(x, y, z)));
    inst(heads, new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, alphaTest: 0.42, map: hm, emissive: 0xffffff, emissiveMap: hm, emissiveIntensity: 0.4 }), row, { cast: false, size: 70, detail: 240, reach: 420 });
    inst(join([stem, stem.clone().rotateY(Math.PI / 2)]), new THREE.MeshStandardMaterial({ map: sunflowerStemTexture(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1 }), row, { cast: false, size: 70, detail: 200, reach: 260 });
  }

  // ---------------------------------------------------------------- cercas que quebram (so visual: quem passa por cima arrebenta)
  const broke = [], grid = new Map(), CELL = 6, key = (x, z) => Math.floor(x / CELL) * 7919 + Math.floor(z / CELL);
  {
    const list = [], line = (x0, z0, x1, z1, c, m = 1.4) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 2.4)), yaw = Math.atan2(z1 - z0, x1 - x0); for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f; if (roadD(x, z) < m || track.branchAt(x, z, 1.2) || onStreet(track, x, z, 1) || gy(x, z) < 0) continue; list.push({ x, z, y: gy(x, z), yaw, sx: l / n / 2.4, c }); } };
    const pen = (x0, z0, x1, z1, c) => { line(x0, z0, x1, z0, c); line(x1, z0, x1, z1, c); line(x1, z1, x0, z1, c); line(x0, z1, x0, z0, c); };
    for (const s of [-1, 1]) { line(92, s * 16.4, -178, s * 16.4, WHITE); line(-486 + (s > 0 ? 0 : -28), -20, -486 + (s > 0 ? 0 : -28), -300, WHITE); } // portal e reta das flores
    line(-236, 16.4, -258, 46, WHITE); line(120, 58, 300, 40, WHITE); line(98, 96, 250, 100, WHITE); // chegada
    for (let x = -338; x < -232; x += 26) { pen(x, -386, x + 25, -360, 0xb08a5c); pen(x, -424, x + 25, -388, 0xb08a5c); } for (let x = -300; x < -150; x += 30) pen(x, -322, x + 29, -294, 0xb08a5c); // curral
    line(-250, -625, -120, -760, 0xb08a5c); line(-20, -742, -178, -742, WHITE); line(-20, -778, -20, -742, WHITE); // pomar
    for (const b of plan.buildings) if (b.kind === 'casa' && b.seed > 0.3) { const q = b.w / 2 + 3, r = b.d / 2 + 6, at = (a, c) => { const o = kit.loc(b, a, c); return [o.x, o.z]; }; for (const [a, c] of [[[-q, r], [-2, r]], [[2, r], [q, r]], [[q, r], [q, -r + 3]], [[-q, r], [-q, -r + 3]]]) line(...at(...a), ...at(...c), WHITE, 2.4); }
    list.push(...kit.softRails); // cerca branca dos desvios
    const slots = inst(kit.railGeo, FV, list, { cast: false, size: 120, detail: 380 }); list.forEach((o, i) => { const k = key(o.x, o.z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push({ ...o, ...slots[i] }); });
  }

  // ---------------------------------------------------------------- bichos parados: manada no asfalto, currais e pastos do caminho
  const beasts = {}, beast = (sp, x, z, yaw, s = 1.15, pose = 'stand') => (beasts[sp] ||= []).push({ x, z, yaw, s, pose, y: gy(x, z) });
  {
    for (let k = 0; k < 34; k++) { const x = -218 + hash(k, 41) * 26, z = -13 + hash(k, 42) * 26; if ((beasts.longhorn || []).concat(beasts.cowB || []).some((o) => Math.hypot(o.x - x, o.z - z) < 2.5)) continue; beast(k % 3 ? 'longhorn' : 'cowB', x, z, Math.PI * 0.5 + (hash(k, 43) - 0.5) * 1.6, 1.28); }
    for (const [x, z, a] of [[-193, -12, 2.4], [-190, 6, 3.4], [-222, -8, 0.6]]) { beast('horse', x, z, a, 1.2); rider(x, z, a); }
    const pens = [['pig', 9], ['sheep', 10], ['cow', 6], ['pig', 9], ['goat', 8]]; let n = 0; for (let x = -338; x < -232; x += 26) for (const z of [-373, -406]) { const [sp, c] = pens[n++ % 5]; for (let k = 0; k < c; k++) { const px = x + 3 + hash(x + k, z) * 19, pz = z - 9 + hash(z, x + k) * 18; if (!track.branchAt(px, pz, 1)) beast(sp, px, pz, hash(px, k) * 6.3, 1.1, hash(k, px) < 0.5 ? 'graze' : 'stand'); } }
    for (let x = -300, j = 0; x < -150; x += 30, j++) for (let k = 0; k < 7; k++) beast(['cow', 'sheep', 'horse', 'pig', 'cowB'][j % 5], x + 4 + hash(x + k, 3) * 21, -318 + hash(k, x) * 20, hash(k, x + 5) * 6.3, 1.1, k % 2 ? 'graze' : 'stand');
    for (let k = 0; k < 150; k++) { const x = -470 + hash(k, 61) * 300, z = 16 + hash(k, 62) * 140; if (free(x, z, 5)) beast(pick(['cow', 'cow', 'cowB', 'horse', 'sheep'], hash(k, 63)), x, z, hash(k, 64) * 6.3, 1.15, hash(k, 65) < 0.65 ? 'graze' : 'stand'); }
    for (const [sp, items] of Object.entries(beasts)) { // sombra e pose pela matriz (render/animals.js); longe do carro ninguem precisa fugir
      const { mat, depth } = animalMaterial(sp), geo = animalGeo(sp), tint = new THREE.Color(), im = new THREE.InstancedMesh(geo.near, mat, items.length); items.forEach((o, i) => { im.setMatrixAt(i, animalMatrix(M4, o.x, o.y, o.z, o.yaw, o.s, APOSE[o.pose])); im.setColorAt(i, animalTint(i, 7, tint)); }); im.castShadow = !low; im.receiveShadow = true; im.customDepthMaterial = depth; kit.tile(im);
    }
    function rider(x, z, a) { mesh(join([P(box(0.5, 0.75, 0.55), 0x2f6fae, 0, 2.95, 0), P(new THREE.IcosahedronGeometry(0.27, 1), 0xd8a078, 0, 3.55, 0), P(cyl(0.5, 0.5, 0.06, 12), 0xc9a46a, 0, 3.72, 0), P(cyl(0.26, 0.3, 0.3, 10), 0xc9a46a, 0, 3.86, 0), ...[-1, 1].flatMap((s) => [P(box(0.24, 0.9, 0.24), 0x3c4f7a, 0.1, 2.15, s * 0.5), P(box(0.62, 0.17, 0.17), 0x2f6fae, 0.35, 2.95, s * 0.35, 0, s * 0.3)])]), FV, x, gy(x, z), z, a); }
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
    inst(lamp, FV, A.lamp, { detail: 420 }); inst(bench, FV, A.bench, { detail: 260 }); inst(planter, FV, A.planter, { detail: 260 }); inst(roundBale(), FV, A.bale, { detail: 420 }); inst(squareBale(), FV, A.sq, { detail: 320 });
    inst(join([P(cyl(0.5, 0.5, 1.4, 12), 0xffffff, 0, 0.7, 0), P(cyl(0.53, 0.53, 0.08, 12), 0xd0d0d0, 0, 0.5, 0), P(cyl(0.53, 0.53, 0.08, 12), 0xd0d0d0, 0, 0.95, 0)]), FV, A.drum, { detail: 260 });
    inst(join([P(box(1.3, 1, 1.3), 0xa8784a, 0, 0.5, 0), P(box(1.36, 0.14, 1.36), 0x7a5230, 0, 0.1, 0), P(box(1.36, 0.14, 1.36), 0x7a5230, 0, 0.92, 0)]), FV, A.crate.map((o) => ({ ...o, c: undefined })), { detail: 260 });
    // trilha dupla amarela no asfalto do portal
    const q0 = track.nearest(80, 0, -1, track.newNear()).s, y = []; for (let s = q0; s < q0 + 250; s += 4) { const q = track.pointAt(s); for (const e of [-0.24, 0.24]) y.push({ x: q.x + q.nx * e, z: q.z + q.nz * e, y: track.elevAt(s) + 0.045, yaw: Math.atan2(q.tz, q.tx), sx: 4.1, sy: 0.02, sz: 0.2, c: 0xf2b820 }); }
    inst(unit, PL, y, { cast: false });
  }

  // ---------------------------------------------------------------- pequenos acontecimentos: um a cada 9 a 16 s perto do pelotao
  const N = 60, birds = new THREE.InstancedMesh(join([P(box(0.9, 0.12, 0.2), 0xffffff, 0, 0, 0), P(new THREE.BoxGeometry(0.3, 0.05, 1.7), 0xe8e8e4, 0, 0.05, 0)]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), N), petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }), 160), C = new THREE.Color();
  for (const im of [birds, petals]) { im.userData.noCull = true; im.frustumCulled = false; im.count = 0; im.castShadow = false; root.add(im); }
  for (let i = 0; i < 160; i++) petals.setColorAt(i, C.set(FLOWERS[i % 5]));
  const dogs = new THREE.InstancedMesh(animalGeo('dog').near, animalMaterial('dog').mat, 1), van = new THREE.Mesh(pickup(), new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x3f7a5c, roughness: 0.55 }));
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
    if (ev.kind === 'aves') { birds.count = 34; for (let i = 0; i < 34; i++) { const h = hash(i, 5), k = Math.max(0, t - h * 0.8), [x, z] = at((h - 0.5) * 26 + k * 9, e + 3 + hash(i, 6) * 14 - k * 8); D.position.set(x, Math.max(ev.y, 0) + 0.3 + k * (4 + h * 2.4), z); D.rotation.set(Math.sin(t * 22 + i) * 0.7 * (k ? 1 : 0), -yaw + 0.7 * sd, 0); D.scale.setScalar(0.9 + h * 0.4); D.updateMatrix(); birds.setMatrixAt(i, D.matrix); } birds.instanceMatrix.needsUpdate = true; }
    if (ev.kind === 'petalas') { petals.count = 160; for (let i = 0; i < 160; i++) { const h = hash(i, 8), k = t - h * 2, [x, z] = at((hash(i, 9) - 0.5) * 60 + k * 2, e + 8 - k * 9), f = Math.max(0, Math.min(1, k)) * Math.max(0, Math.min(1, 4 - k)); D.position.set(x, ev.y + 1 + h * 5 + Math.sin(k * 3 + i) * 0.8, z); D.rotation.set(k * 4 + i, k * 3, i); D.scale.setScalar(f || 0.001); D.updateMatrix(); petals.setMatrixAt(i, D.matrix); } petals.instanceMatrix.needsUpdate = true; }
    if (ev.kind === 'cachorro') { dogs.visible = true; const a = -20 + t * 11, [x, z] = at(a, e + 2.2 + Math.sin(t * 2) * 0.5); dogs.setMatrixAt(0, animalMatrix(M4, x, gy(x, z), z, yaw, 1.15, APOSE.run)); dogs.instanceMatrix.needsUpdate = true; }
    if (ev.kind === 'picape') { van.visible = true; const k = Math.min(1, t / 3), [x, z] = at(-6 + k * 12, e + 9 - Math.sin(k * 1.57) * 6.2); van.position.set(x, gy(x, z), z); van.rotation.y = -(yaw + sd * (1 - k) * -0.9); }
    if (t > 6) { ev = null; birds.count = petals.count = 0; dogs.visible = van.visible = false; }
  };

  return {
    broke, big: false,
    update(t, cars) {
      const dt = lastT === null ? 0 : Math.max(0, Math.min(0.1, t - lastT)); lastT = t;
      if (ev) step(dt); else if (cars.length && clock.tick(dt, this.big)) start(cars);
      for (const c of cars) { if (!(c.alive || c.state === 'wreck') || c.speed < 3) continue; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const f of grid.get(key(c.x + a * CELL, c.z + b * CELL)) || []) { if (f.off || Math.hypot(f.x - c.x, f.z - c.z) > 2.6 || Math.abs((c.y ?? f.y) - f.y) > 2.4) continue; f.off = true; f.mesh.setMatrixAt(f.slot, ZERO); f.mesh.instanceMatrix.needsUpdate = true; broke.push({ x: f.x, z: f.z, y: f.y, kind: 'wood', dx: c.vx / (c.speed || 1), dz: c.vz / (c.speed || 1), speed: c.speed }); } }
    },
  };
}
