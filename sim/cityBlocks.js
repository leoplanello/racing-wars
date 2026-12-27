// Planta da cidade do Rio: prédios, casas, árvores e carros parados. A física, a TV, o editor e o celular leem daqui.
import { onStreet } from './streetkit.js';
import { bigSites } from './bigactions.js';
import { buildSites } from './traps.js';

const hash = (a, b) => { let h = (Math.imul(Math.round(a * 8), 374761393) + Math.imul(Math.round(b * 8), 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function cityBlocks(track) {
  if (track._city) return track._city;
  const buildings = [], colliders = [], trees = [], cars = [], T = track.terrain, L = track.length, near = track.newNear();
  const grid = new Map(), G = 24, key = (x, z) => `${Math.floor(x / G)},${Math.floor(z / G)}`;
  const ground = (x, z) => T.heightAt(x, z);
  const clear = (x, z, r, slack = 0.5) => {
    track.nearest(x, z, -1, near);
    if (near.dist < track.edgeAt(near.idx) + r + slack) return false;
    for (const s of track._bigFoot) if (Math.hypot(s.x - x, s.z - z) < s.r + r) return false;
    return !track.branchAt(x, z, r + 1.5);
  };
  const crowded = (x, z, r, row = false) => { // `row`: lote geminado da quadra, que já se encaixa nos vizinhos da mesma quadra
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const p of grid.get(key(x + a * G, z + b * G)) || []) if (!(row && p.row) && Math.hypot(p.x - x, p.z - z) < (p.radius + r) * 0.76) return true;
    return false;
  };
  // pés das estruturas que caem e do Palace, dos Arcos e do Cristo: nada por cima
  track._bigFoot = (track.def.bigActions || []).map((d) => { const p = track.pointAt(((d.from + d.to) / 2) * L), o = (d.side || 0) * (track.edgeAt(p.idx) + 14); return { x: p.x + p.nx * o, z: p.z + p.nz * o, r: d.side ? 15 : 0 }; });
  const palace = track.def.landmarks.find((a) => a.kind === 'palace'), pp = track.pointAt(palace.at * L);
  for (const o of [-34, 0, 34]) track._bigFoot.push({ x: pp.x + pp.tx * o + pp.nx * palace.d, z: pp.z + pp.tz * o + pp.nz * palace.d, r: 21 });
  const lapa = track.def.landmarks.find((a) => a.kind === 'lapa'), lp = track.pointAt(lapa.at * L);
  for (let o = -110; o <= 110; o += 12) if (Math.abs(o) > 14) track._bigFoot.push({ x: lp.x + lp.nx * o, z: lp.z + lp.nz * o, r: 6 });
  const cr = track.def.landmarks.find((a) => a.kind === 'cristo'), cp = track.pointAt(cr.at * L);
  track._bigFoot.push({ x: cp.x + cp.nx * cr.d, z: cp.z + cp.nz * cr.d, r: 24 });

  // por onde a câmera da TV passa, atrás do pelotão: nada mais alto que a linha de visão ali
  const eye = new Map(), look = (x, z, y) => { const k = key(x, z), l = eye.get(k); l ? l.push([x, z, y]) : eye.set(k, [[x, z, y]]); };
  for (let s = 0; s < L; s += 5) { const p = track.pointAt(s); for (const b of [10, 17, 24, 31, 38, 45]) for (const o of [-5, 5]) look(p.x - p.tx * b + p.nx * o, p.z - p.tz * b + p.nz * o, track.elevAt(s) + Math.min(13, Math.max(1, b - 25))); }
  // e da câmera até a pista à frente: a curva aparece SIGHT u antes de chegar
  const SIGHT = 100;
  for (let s = 0; s < L; s += 5) {
    const c = track.pointAt((s - 16 + L) % L), cx = c.x, cz = c.z, cy = track.elevAt((s - 16 + L) % L) + 13;
    for (let k = 30; k <= SIGHT; k += 10) {
      const q = track.pointAt((s + k) % L), y = track.elevAt((s + k) % L) + 1, D = Math.hypot(q.x - cx, q.z - cz);
      for (let r = 12; r < D; r += 6) { const f = r / D, x = cx + (q.x - cx) * f, z = cz + (q.z - cz) * f; track.nearest(x, z, -1, near); if (near.dist > track.edgeAt(near.idx)) look(x, z, cy + (y - cy) * f); }
    }
  }
  const blocks = (x, z, r, top) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (eye.get(key(x + a * G, z + b * G))?.some((e) => top > e[2] && Math.hypot(e[0] - x, e[1] - z) < r + 2)) return true; return false; };

  // malha de ruas do bairro: avenidas paralelas à praia (z) e transversais (x), só onde o chão é plano e a rota deixa
  const HW = 5.5, AV = [95, 152, 210, 260, 315, 370, 425], ST = Array.from({ length: 23 }, (_, k) => -298 + k * 66), roads = [];
  const roadOk = (x, z, nx, nz) => {
    for (const o of [-HW, 0, HW]) {
      const a = x + nx * o, b = z + nz * o;
      if (!T.contains(a, b) || T.waterAt(a, b)) return false;
      const y = ground(a, b); if (y < -0.4 || y > 9) return false;
      if (Math.hypot(ground(a + 4, b) - ground(a - 4, b), ground(a, b + 4) - ground(a, b - 4)) > 1.7) return false;
      if (!clear(a, b, 0, 1.5) || track.branchAt(a, b, 3)) return false;
    }
    return !onStreet(track, x, z, 0.2);
  };
  for (const [list, ew, from, to] of [[AV, true, -300, 1156], [ST, false, 13, 440]]) for (const c of list) {
    let a = null;
    for (let q = from; q <= to + 3; q += 3) {
      const ok = q <= to && (ew ? roadOk(q, c, 0, 1) : roadOk(c, q, 1, 0));
      if (ok) a ??= q; else if (a !== null) { if (q - 3 - a >= 24) roads.push({ ew, c, a, b: q - 3 }); a = null; }
    }
  }
  /** (x, z) a menos de m u de uma rua da malha? */
  const onGrid = (x, z, m) => roads.some((r) => Math.abs((r.ew ? z : x) - r.c) < HW + m && (r.ew ? x : z) > r.a - m && (r.ew ? x : z) < r.b + m);

  /** Lote: yaw = direção da rua; w ao longo dela, depth para dentro. */
  function lot(x, z, yaw, w, depth, h, kind, slack, row = null) {
    const radius = Math.hypot(w, depth) / 2, r = Math.max(w, depth) / 2;
    if (!T.contains(x, z) || T.waterAt(x, z) || onStreet(track, x, z, (row ? depth / 2 : r) + 0.5) || crowded(x, z, radius, !!row) || !clear(x, z, r, slack)) return null;
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (a, b) => [x + a * c - b * s, z + a * s + b * c];
    // o contorno inteiro fora da pista e dos desvios (só o centro e o raio deixavam a quina dentro da garagem)
    for (let a = -1; a <= 1; a += 0.25) for (const [p, q] of [[a, -1], [a, 1], [-1, a], [1, a]]) { const [px, pz] = at((p * w) / 2, (q * depth) / 2); track.nearest(px, pz, -1, near); if (near.dist < track.edgeAt(near.idx) + 0.5 || track.branchAt(px, pz, 2.5) || (kind !== 'casa' && onGrid(px, pz, 2.6))) return null; }
    let lo = Infinity, hi = -Infinity;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) { const y = ground(...at((a * w) / 2, (b * depth) / 2)); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (lo < -0.5 || hi - lo > (kind === 'casa' ? 12 : 5)) return null;
    if (kind === 'casa' && blocks(x, z, radius, hi + h)) h = 3.2; // na frente da curva, casa térrea
    if ((kind !== 'predio' || row) && blocks(x, z, radius, hi + h + (kind === 'sobrado' ? 3 : 0))) return null;
    const b = { x, z, y: lo, base: hi - lo, yaw, w, depth, h: h + hi - lo, radius, kind, seed: hash(x, z), ...row };
    buildings.push(b);
    (grid.get(key(x, z)) || grid.set(key(x, z), []).get(key(x, z))).push(b);
    const cr = Math.min(w, depth) / 4;
    for (const a of [-1, 1]) for (const q of [-1, 1]) { const [cx, cz] = at((a * w) / 4, (q * depth) / 4); colliders.push({ x: cx, z: cz, r: cr, top: lo + b.h, kind: 'facade', ref: b, dead: false, beh: { immune: true } }); }
    return b;
  }

  const rails = [];
  const rail = (kind, x, z, y, yaw) => {
    const o = { kind, x, z, y, yaw };
    rails.push(o);
    colliders.push({ x, z, r: 1.3, top: y + 2.6, kind: 'facade', ref: o, dead: false, beh: { immune: true } });
  };
  for (const r of track.def.rails || []) for (let s = r.from * L; s <= r.to * L; s += 2.4) for (const side of r.side ? [r.side] : [-1, 1]) {
    const p = track.pointAt(s), d = side * (track.edgeAt(p.idx) + 0.6), x = p.x + p.nx * d, z = p.z + p.nz * d, y = track.elevAt(s);
    if (track.branchAt(x, z, 1.5)) continue;
    rail(r.kind, x, z, y, Math.atan2(p.tz, p.tx));
  }
  // mureta onde a beira cai logo ao lado (rampa da garagem, encosta das casas): sem ela o carro despencava do trecho alto
  const steep = (x, z, nx, nz, y) => y - Math.min(ground(x + nx * 3, z + nz * 3), ground(x + nx * 7, z + nz * 7)) > 2;
  const lip = track.def.landing;
  for (let s = 0; s < L; s += 2.4) for (const side of [-1, 1]) {
    const p = track.pointAt(s), d = side * (track.edgeAt(p.idx) + 0.6), x = p.x + p.nx * d, z = p.z + p.nz * d, y = track.elevAt(s);
    if ((lip && s >= lip.from * L - 4 && s <= lip.to * L) || track.hardWall(p.idx, d) || !steep(x, z, p.nx * side, p.nz * side, y) || track.branchAt(x, z, 1.5) || rails.some((o) => Math.hypot(o.x - x, o.z - z) < 2)) continue;
    rail('laje', x, z, y, Math.atan2(p.tz, p.tx));
  }
  for (const b of track.branches) if (b.cover === 'casas') for (let l = 0; l <= b.len; l += 2.4) for (const side of [-1, 1]) {
    const q = track.branchPoint(b, l / b.len, {}), d = side * (b.hw + 1.4), nx = -q.tz * side, nz = q.tx * side, x = q.x - q.tz * d, z = q.z + q.tx * d, y = ground(q.x, q.z);
    track.nearest(x, z, -1, near);
    if (near.dist > track.edgeAt(near.idx) + 3 && steep(x, z, nx, nz, y)) rail('laje', x, z, y, Math.atan2(q.tz, q.tx));
  }

  // paredes da galeria, da garagem e do túnel: sólidas onde o desenho as mostra (render/rio.js usa os mesmos afastamentos)
  const WALL = { galeria: 1.4, garagem: 0.9, tunel: 2.2, escada: 0.5 }, wn = track.newNear(); // escada: a mureta vermelha, baixa
  for (const b of track.branches) if (WALL[b.cover]) for (let l = 0; l <= b.len; l += 1.1) {
    const q = track.branchPoint(b, l / b.len, {});
    track.nearest(q.x, q.z, -1, wn);
    if (wn.dist < track.edgeAt(wn.idx) + b.hw + 1) continue; // boca aberta para a rua
    for (const e of [-1, 1]) {
      const d = e * (b.hw + WALL[b.cover] + 0.3), o = e * (b.hw + 5.2);
      if (b.cover === 'tunel') { track.nearest(q.x - q.tz * o, q.z + q.tx * o, -1, wn); if (wn.dist < track.edgeAt(wn.idx) + 4) continue; } // na boca nao ha rocha do lado da rua
      colliders.push({ x: q.x - q.tz * d, z: q.z + q.tx * d, r: 0.6, top: ground(q.x, q.z) + (b.cover === 'escada' ? 1.2 : 5), kind: 'facade', ref: b, dead: false, beh: { immune: true } });
    }
  }

  const zoneOf = (f) => track.def.districts.find((d) => (d.from < d.to ? f >= d.from && f <= d.to : f >= d.from || f <= d.to))?.kind;
  // fileiras coladas na rua: sobrados na Lapa, casas no morro (os hotéis da orla entram com as quadras)
  for (let i = 0; i < L; i += 4) {
    const p = track.pointAt(i), kind = zoneOf(i / L), yaw = Math.atan2(p.tz, p.tx), e = track.edgeAt(p.idx);
    for (const side of [-1, 1]) {
      const put = (d, w, dep, h, k) => lot(p.x + p.nx * side * (e + d + dep / 2), p.z + p.nz * side * (e + d + dep / 2), side > 0 ? yaw : yaw + Math.PI, w, dep, h, k, -9);
      const v = hash(p.x, p.z + side);
      if (kind === 'centro') put(5, 12 + v * 5, 13, 10 + v * 6, 'sobrado');
      else if (kind === 'morro') for (let r = 0; r < 3; r++) put(1 + r * 9, 7 + v * 2.5, 8, 5 + hash(p.x + r, p.z) * 6, 'casa');
    }
  }
  // desvios: a galeria corta o quarteirão e a rota do incêndio passa rente às casas
  for (const b of track.branches) for (let k = 0; k < b.pts.length - 1; k += 2) {
    const p = b.pts[k], q = b.pts[k + 1], l = Math.hypot(q.x - p.x, q.z - p.z), tx = (q.x - p.x) / l, tz = (q.z - p.z) / l, yaw = Math.atan2(tz, tx);
    if (b.cover !== 'casas') continue;
    for (const s of [-1, 1]) for (let r = 0; r < 3; r++) lot(p.x - tz * s * (b.hw + 7 + r * 9.5), p.z + tx * s * (b.hw + 7 + r * 9.5), s > 0 ? yaw : yaw + Math.PI, 7 + hash(p.x, p.z) * 2.5, 8, 5 + hash(p.x, r) * 6, 'casa');
  }
  // quadras: fileiras geminadas de frente para as avenidas; uma ou outra vira praça, estacionamento, galpão ou terreno murado
  const plots = [], WALK = 3.2;
  const plot = (kind, x, z, w, d) => {
    let lo = Infinity, hi = -Infinity;
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const px = x + (a * w) / 2, pz = z + (b * d) / 2; if (!T.contains(px, pz) || T.waterAt(px, pz) || !clear(px, pz, 1, 2) || onGrid(px, pz, 1) || onStreet(track, px, pz, 1) || crowded(px, pz, 1)) return false; const y = ground(px, pz); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (hi - lo > 1.6 || lo < -0.4) return false;
    plots.push({ kind, x, z, w, d, y: hi, seed: hash(x, z) });
    return true;
  };
  const LOOK = ['pastel', 'azulejo', 'vidro', 'escalonado', 'pastel', 'tijolo'];
  const fill = (x0, x1, z, depth, yaw, low) => { // uma fileira da quadra, lote a lote
    for (let x = x0; x < x1 - 8;) {
      const v = hash(x, z), q = hash(z, x + 7), town = q < (low ? 0.6 : 0.26), w = Math.min(x1 - x, town ? 10 + v * 4 : 15 + v * 8), look = LOOK[Math.floor(hash(x + 3, z) * LOOK.length)], c = x + w / 2;
      if (q > 0.95) plot('terreno', c, z, w - 1, depth);
      else if (town) lot(c, z, yaw, w - 0.3, depth, 7 + v * 6, 'sobrado', 3, { row: true, roof: ['telha', 'platibanda', 'metal', 'telha'][Math.floor(hash(x, z + 5) * 4)] });
      else lot(c, z, yaw, w - 0.3, depth, look === 'vidro' ? 34 + v * 26 : look === 'tijolo' ? 13 + v * 12 : 17 + v * 26, 'predio', 5, { row: true, look });
      x += w;
    }
  };
  for (let i = 0; i < ST.length - 1; i++) for (let j = -1; j < AV.length - 1; j++) {
    const x0 = ST[i] + HW + WALK, x1 = ST[i + 1] - HW - WALK, z0 = j < 0 ? 46 : AV[j] + (j ? HW : 7) + WALK, z1 = AV[j + 1] - (j < 0 ? 7 : HW) - WALK, v = hash(ST[i], AV[j + 1]), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, dep = Math.min(17, (z1 - z0) / 2 - 1.5);
    if (j < 0) for (const q of [-1, 1]) { const w = (x1 - x0) / 2, hx = cx + (q * w) / 2; lot(hx, 32.5, 0, w - 0.5, 18, 26 + hash(hx, 3) * 24, 'hotel', 0, { row: true }); }
    if (j < 0) { fill(x0, x1, z1 - 8.5, 17, Math.PI, false); continue; } // fundos da orla, de frente para a Barata Ribeiro
    if (v < 0.1 && plot('praca', cx, cz, x1 - x0, z1 - z0)) continue;
    if (v > 0.93 && plot('estacionamento', cx, cz, x1 - x0, z1 - z0)) continue;
    if (v > 0.84 && v <= 0.93) { for (const q of [-1, 1]) for (const s2 of [-1, 1]) lot(cx + (q * (x1 - x0)) / 4, s2 < 0 ? z0 + dep / 2 : z1 - dep / 2, s2 < 0 ? 0 : Math.PI, (x1 - x0) / 2 - 1, dep, 6.5 + hash(cx + q, cz + s2) * 3, 'galpao', 3, { row: true }); continue; }
    fill(x0, x1, z0 + dep / 2, dep, 0, j > 4); fill(x0, x1, z1 - dep / 2, dep, Math.PI, j > 4);
  }
  // encosta entre a orla e o platô da Lapa: a malha não cabe no declive, então sobrados em degraus de frente para a rota
  const HILL = { x0: 700, x1: 964, z0: 60, z1: 345 };
  for (let i = 0; i < L; i += 3) {
    const p = track.pointAt(i); if (p.x < HILL.x0 || p.x > HILL.x1 || p.z < HILL.z0 || p.z > HILL.z1) continue;
    for (const side of [-1, 1]) for (let r = 0; r < 4; r++) {
      const v = hash(p.x + r, p.z + side), w = 9 + v * 4, d = side * (track.edgeAt(p.idx) + 10 + r * 13.5);
      lot(p.x + p.nx * d, p.z + p.nz * d, Math.atan2(p.tz, p.tx) + (side > 0 ? 0 : Math.PI), w, 10, 6 + v * 6 + r * 1.5, 'sobrado', 0, { roof: ['telha', 'platibanda', 'telha', 'metal'][Math.floor(hash(p.z, p.x + r) * 4)] });
    }
  }
  // o que sobra do declive vira jardim: `green` guarda, a cada 4 u, se o ponto é verde (1) ou piso (0)
  const green = { ...HILL, step: 4, nx: (HILL.x1 - HILL.x0) / 4 + 1, w: [] }, hillTrees = [];
  for (let z = HILL.z0; z <= HILL.z1; z += 4) for (let k = 0; k < green.nx; k++) {
    const x = HILL.x0 + k * 4;
    const free = clear(x, z, 0, 6) && !track.branchAt(x, z, 3.5) && !onGrid(x, z, 4) && !onStreet(track, x, z, 2) && !plots.some((p) => Math.abs(p.x - x) < p.w / 2 + 1 && Math.abs(p.z - z) < p.d / 2 + 1)
      && !buildings.some((b) => { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw); return Math.abs(dx * c + dz * s) < b.w / 2 + 1 && Math.abs(-dx * s + dz * c) < b.depth / 2 + 1; });
    green.w.push(free ? 1 : 0);
    const y = ground(x, z);
    if (free && hash(x, z) < 0.3 && clear(x, z, 2, 6) && !crowded(x, z, 2) && !blocks(x, z, 3, y + 6) && !hillTrees.some((o) => Math.hypot(o.x - x, o.z - z) < 6)) {
      hillTrees.push({ kind: 'arvore', x, z, y, yaw: 0, seed: hash(z, x), far: near.dist >= 45 });
      if (near.dist < 45) colliders.push({ x, z, r: 0.45, top: y + 5, kind: 'facade', ref: hillTrees.at(-1), dead: false, beh: { immune: true } });
    }
  }
  // casario que sobe a encosta em volta do morro
  for (let z = 420; z < 940; z += 10) for (let x = 150; x < 850; x += 10.5) {
    const y = ground(x, z), gx = ground(x + 5, z) - ground(x - 5, z), gz = ground(x, z + 5) - ground(x, z - 5);
    if (y > 2 && Math.hypot(gx, gz) < 14) lot(x + (hash(x, z) - 0.5) * 3, z + (hash(z, x) - 0.5) * 3, Math.hypot(gx, gz) > 0.4 ? Math.atan2(gz, gx) - Math.PI / 2 : 0, 7.5, 7.5, 5 + hash(x + 1, z) * 6, 'casa');
  }
  // mata fechada do Corcovado e verde no pé do morro
  for (let z = -90; z < 1160; z += 10.5) for (let x = -950; x < 330; x += 10.5) {
    const px = x + (hash(x, z) - 0.5) * 8, pz = z + (hash(z, x) - 0.5) * 8, y = ground(px, pz);
    if (y < 9 || crowded(px, pz, 3) || !clear(px, pz, 3.2, 1) || blocks(px, pz, 4, y + 9)) continue;
    const dc = Math.hypot(px - cp.x - cp.nx * cr.d, pz - cp.z - cp.nz * cr.d), gx2 = (ground(px + 5, pz) - ground(px - 5, pz)) / 10, gz2 = (ground(px, pz + 5) - ground(px, pz - 5)) / 10;
    if (dc < 42 || (dc < 230 && Math.hypot(gx2, gz2) > 0.42)) continue; // paredão de pedra do Cristo à mostra, como na foto
    trees.push({ x: px, z: pz, y, s: 0.8 + hash(px, z) * 0.75, seed: hash(px, pz), d: near.dist });
  }
  // carros parados junto ao meio-fio (sólidos) e nas ruas que seguem depois dos bloqueios
  const car = (x, z, yaw, solid = true) => {
    const o = { x, z, y: ground(x, z), yaw, seed: hash(x, z), far: !solid }; // `far`: rua afastada da rota, sem colisão nem sombra
    cars.push(o);
    if (solid) for (const a of [-1.3, 1.3]) colliders.push({ x: x + Math.cos(yaw) * a, z: z + Math.sin(yaw) * a, r: 1.15, top: o.y + 1.8, kind: 'traffic', ref: o, dead: false, beh: { immune: true } });
  };
  for (const s of track.def.streets) for (let k = 1; k < s.pts.length; k++) {
    const [ax, az] = s.pts[k - 1], [bx, bz] = s.pts[k], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l, lanes = s.hw > 9 ? [-7.5, -2.5, 2.5, 7.5] : [-3.5, 3.5];
    for (let d = 6; d < l; d += s.hw > 9 ? 6.4 : 8.5) for (const o of lanes) {
      const x = ax + tx * d - tz * o, z = az + tz * d + tx * o;
      const jam = az === 0 && bz === 0 && x > 120 && x < 420; // a avenida travada atrás do ônibus
      if ((!jam && hash(x, z) < 0.35) || !clear(x, z, 3, 3) || (track.def.blocks || []).some((b) => Math.hypot(b.at[0] - x, b.at[1] - z) < 14) || crowded(x, z, 1)) continue;
      car(x, z, Math.atan2(tz, tx) + (o < 0 ? Math.PI : 0));
    }
  }
  // ruas da malha: carros junto ao meio-fio, árvores, postes e lixeiras na calçada; longe da rota nada disso precisa de colisão
  const street = [...hillTrees], traffic = [];
  for (const r of roads) {
    const at = (q, o) => (r.ew ? [q, r.c + o] : [r.c + o, q]), yaw = r.ew ? 0 : Math.PI / 2, crossing = (q, m) => roads.some((k) => k.ew !== r.ew && Math.abs(k.c - q) < HW + m && r.c > k.a - HW && r.c < k.b + HW);
    let far = true;
    for (let q = r.a + 5, k = 0; q < r.b - 5; q += 7, k++) for (const side of [-1, 1]) {
      const [x, z] = at(q, side * 4.35), h = hash(x, z);
      track.nearest(x, z, -1, near); const d = near.dist - track.edgeAt(near.idx);
      if (d < 9) far = false;
      if (crossing(q, 5)) continue;
      if (h < 0.3 && d < 170 && d > 6 && !track.branchAt(x, z, 4)) car(x, z, yaw + (side < 0 ? Math.PI : 0), d < 45);
      const [tx, tz] = at(q + 3, side * (HW + 1)), what = side < 0 && k % 4 === 0 ? 'poste' : h > 0.62 && d < 220 ? 'arvore' : h > 0.55 && d < 90 ? 'lixeira' : null;
      if (!what || crossing(q + 3, 2.5) || !clear(tx, tz, 1, 3) || onStreet(track, tx, tz, 0.5) || crowded(tx, tz, 0.2)) continue;
      const o = { kind: what, x: tx, z: tz, y: ground(tx, tz), yaw, seed: hash(tx, tz), run: r, far: d >= 45 };
      street.push(o);
      if (d < 45 && what !== 'lixeira') colliders.push({ x: tx, z: tz, r: 0.45, top: o.y + 5, kind: 'facade', ref: o, dead: false, beh: { immune: true } });
    }
    if (far && r.b - r.a > 110) traffic.push(r);
  }
  // ---- o que a TV desenha ao alcance do carro e segura o carro: pilares, fachadas inteiras, quiosques, postes, troncos
  const put = (x, z, r, top, ref = {}) => colliders.push({ x, z, r, top, kind: 'facade', ref, dead: false, beh: { immune: true } });
  /** Retangulo cheio na beirada: circulos encostados por dentro da parede, sem passar dela. */
  const outline = (x, z, yaw, w, d, top, ref, r = 1.1) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), a = w / 2 - r, b = d / 2 - r, at = (p, q) => put(x + p * c - q * s, z + p * s + q * c, r, top, ref);
    for (let k = 0, n = Math.ceil((2 * a) / 1.8); k <= n; k++) for (const e of [-b, b]) at(-a + (2 * a * k) / n, e);
    for (let k = 1, n = Math.ceil((2 * b) / 1.8); k < n; k++) for (const e of [-a, a]) at(e, -b + (2 * b * k) / n);
  };
  const REACH = 40; // u alem da borda: mais longe que isso o carro ja explodiu ou voltou para a pista
  const reach = (x, z, m = 0) => { track.nearest(x, z, -1, near); return near.dist < track.edgeAt(near.idx) + REACH + m || !!track.branchAt(x, z, 8 + m); };
  for (const b of buildings) if (reach(b.x, b.z, b.radius)) outline(b.x, b.z, b.yaw, b.w, b.depth, b.y + b.h, b); // os quatro circulos do lote deixavam as quinas e o meio da fachada abertos
  for (const t of trees) if (reach(t.x, t.z)) put(t.x, t.z, 0.4, t.y + 6, t);
  const kiosks = [];
  for (let x = -110; x < 1100; x += 74) { track.nearest(x, -24, -1, near); if (near.dist > track.edgeAt(near.idx) + 4 && !track.branchAt(x, -24, 4)) { const o = { x, z: -24, y: ground(x, -24) }; kiosks.push(o); outline(x, -24, 0, 3.6, 2.6, o.y + 3.2, o); } }
  // Arcos da Lapa: um pilar entre cada dois vaos e os dois macicos das pontas (vaos em render/rio.js)
  for (const s of [-1, 1]) for (const o of [14.65, ...[0, 1, 2, 3, 4, 5, 6].map((k) => 26.5 + k * 12), 110.5, 114.2]) for (const q of [-1.35, 0, 1.35]) put(lp.x + lp.nx * o * s + lp.tx * q, lp.z + lp.nz * o * s + lp.tz * q, o < 20 ? 1.6 : 1.8, 30);
  { // Palace: corpo e colunas da entrada
    const x = pp.x + pp.nx * palace.d, z = pp.z + pp.nz * palace.d, yaw = Math.atan2(pp.tz, pp.tx);
    outline(x, z, yaw, 98, 25, 40);
    for (const [a, q, w, d] of [[0, -1.6, 30, 25], [-44, -1.2, 14, 26], [44, -1.2, 14, 26]]) outline(x + pp.tx * a + pp.nx * q, z + pp.tz * a + pp.nz * q, yaw, w, d, 40); // corpo central e torreoes, um pouco a frente
    for (let k = -16; k <= 16; k += 4) put(x + pp.tx * k - pp.nx * 18, z + pp.tz * k - pp.nz * 18, 0.5, 8);
  }
  { // Cristo: degraus do pedestal e balaustrada da praca, aberta para a estrada
    const x = cp.x + cp.nx * cr.d, z = cp.z + cp.nz * cr.d, y = ground(x, z), R = 23;
    put(x, z, 12, y + 60);
    for (let k = 0; k < 150; k++) { const a = (k / 150) * Math.PI * 2, px = x + Math.cos(a) * R, pz = z + Math.sin(a) * R; track.nearest(px, pz, -1, near); if (near.dist >= track.edgeAt(near.idx) + 5) put(px, pz, 0.5, y + 1.5); }
  }
  { const g = track.pointAt(9), o = track.edgeAt(0) + 2.5; for (const s of [-1, 1]) put(g.x + g.nx * o * s, g.z + g.nz * o * s, 0.9, track.elevAt(9) + 10); } // pernas do portico da largada
  for (const [x, z] of [[152, -10.7], [153, 12]]) car(x, z, Math.PI / 2); // fecham as pontas do bloqueio do onibus, que segurava o carro sem nada desenhado
  // viaduto: muro de concreto do vale ate o tabuleiro, dos dois lados. Sem ele, quem entrava embaixo aparecia em cima da ponte
  const viaduct = [];
  for (const b of track.def.bridges || []) {
    const cut = (track.def.bigActions || []).find((a) => a.kind === 'bridge'), s0 = b.from * L, s1 = b.to * L;
    for (let s = s0; s <= s1; s += 1.1) for (const side of [-1, 1]) {
      const p = track.pointAt(s), d = side * (track.edgeAt(p.idx) + 0.9), x = p.x + p.nx * d, z = p.z + p.nz * d, y = track.elevAt(s), falls = s > cut.from * L && s < cut.to * L, o = { x, z, y, ground: ground(x, z), yaw: Math.atan2(p.tz, p.tx), side, s: s - s0, falls };
      viaduct.push(o); put(x, z, 0.7, falls ? y - 0.4 : y + 1.3, o); // no trecho que cai, a parte de cima some com o tabuleiro
    }
  }
  delete track._bigFoot;
  track._city = { buildings, trees, cars, rails, colliders, blocks, roads, plots, street, traffic, green, onGrid, HW, kiosks, viaduct };
  for (const l of powerLines(track)) for (const n of l.nodes) put(n.x, n.z, 0.35, n.y + 9, n);
  return track._city;
}

/** Postes da rede eletrica do morro e da serra: [{ hill, nodes: [{ s, x, z, y, p, trap, cut }] }]. `trap`: vizinho do poste que cai, desenhado por render/traps.js. */
export function powerLines(track) {
  if (track._power) return track._power;
  const { def, length: L } = track, city = track._city, m = def.districts[2], big = bigSites(track), traps = buildSites(track).filter((t) => t.kind === 'pole');
  const inHouse = (x, z) => city.buildings.some((b) => { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), n = Math.sin(b.yaw); return Math.abs(dx * c + dz * n) < b.w / 2 + 0.5 && Math.abs(-dx * n + dz * c) < b.depth / 2 + 0.5; });
  return (track._power = [[m.from, def.baile.from], [def.districts[3].from, track.nearest(-372, 278, -1, track.newNear()).s / L]].map(([f0, f1], i) => {
    const sg = -1, nodes = [], own = traps.filter((t) => { const p = track.pointAt(t.s); return t.s > f0 * L && t.s < f1 * L && ((t.bx - p.x) * p.nx + (t.bz - p.z) * p.nz) * sg > 0; });
    for (let s = Math.ceil((f0 * L) / 26) * 26 + 13; s < f1 * L; s += 26) if (!own.some((t) => Math.abs(t.s - s) < 34)) nodes.push({ s });
    for (const t of own) for (const o of [-22, 22]) nodes.push({ s: t.s + o, trap: t, cut: o > 0 }); // os vizinhos do poste que cai ja existem: a rede emenda neles
    nodes.sort((p, q) => p.s - q.s);
    for (const q of nodes) {
      const p = track.pointAt(q.s), e = track.edgeAt(p.idx);
      const d = q.trap ? e + 4 : [4, 2.6, 1.5].map((o) => e + o).find((o) => { const x = p.x + p.nx * o * sg, z = p.z + p.nz * o * sg; return !inHouse(x, z) && !track.branchAt(x, z, 1) && !big.some((b) => Math.hypot(b.x - x, b.z - z) < 13); });
      if (d !== undefined) Object.assign(q, { p, x: p.x + p.nx * d * sg, z: p.z + p.nz * d * sg, y: track.elevAt(q.s) });
    }
    return { hill: i === 0, nodes: nodes.filter((q) => q.p) }; // sem lugar: o fio passa direto para o poste seguinte
  }));
}
