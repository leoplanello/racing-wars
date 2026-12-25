// Planta da cidade do Rio: prédios, casas, árvores e carros parados. A física, a TV, o editor e o celular leem daqui.
import { onStreet } from './streetkit.js';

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
  const crowded = (x, z, r) => {
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const p of grid.get(key(x + a * G, z + b * G)) || []) if (Math.hypot(p.x - x, p.z - z) < (p.radius + r) * 0.76) return true;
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
  const eye = [];
  for (let s = 0; s < L; s += 5) { const p = track.pointAt(s); for (const b of [10, 17, 24, 31, 38, 45]) for (const o of [-5, 5]) eye.push([p.x - p.tx * b + p.nx * o, p.z - p.tz * b + p.nz * o, track.elevAt(s) + Math.min(13, Math.max(1, b - 25))]); }
  const blocks = (x, z, r, top) => eye.some((e) => Math.abs(e[0] - x) < r + 2 && Math.abs(e[1] - z) < r + 2 && top > e[2] && Math.hypot(e[0] - x, e[1] - z) < r + 2);

  /** Lote: yaw = direção da rua; w ao longo dela, depth para dentro. */
  function lot(x, z, yaw, w, depth, h, kind, slack) {
    const radius = Math.hypot(w, depth) / 2, r = Math.max(w, depth) / 2;
    if (!T.contains(x, z) || T.waterAt(x, z) || onStreet(track, x, z, r + 0.5) || crowded(x, z, radius) || !clear(x, z, r, slack)) return null;
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (a, b) => [x + a * c - b * s, z + a * s + b * c];
    // o contorno inteiro fora da pista e dos desvios (só o centro e o raio deixavam a quina dentro da garagem)
    for (let a = -1; a <= 1; a += 0.25) for (const [p, q] of [[a, -1], [a, 1], [-1, a], [1, a]]) { const [px, pz] = at((p * w) / 2, (q * depth) / 2); track.nearest(px, pz, -1, near); if (near.dist < track.edgeAt(near.idx) + 0.5 || track.branchAt(px, pz, 2.5)) return null; }
    let lo = Infinity, hi = -Infinity;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) { const y = ground(...at((a * w) / 2, (b * depth) / 2)); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (lo < -0.5 || hi - lo > (kind === 'casa' ? 12 : 5)) return null;
    if (kind !== 'predio' && blocks(x, z, radius, hi + h + (kind === 'sobrado' ? 3 : 0))) return null;
    const b = { x, z, y: lo, base: hi - lo, yaw, w, depth, h: h + hi - lo, radius, kind, seed: hash(x, z) };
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
  const WALL = { galeria: 1.4, garagem: 0.9, tunel: 2.2 }, wn = track.newNear();
  for (const b of track.branches) if (WALL[b.cover]) for (let l = 0; l <= b.len; l += 2.4) {
    const q = track.branchPoint(b, l / b.len, {});
    track.nearest(q.x, q.z, -1, wn);
    if (wn.dist < track.edgeAt(wn.idx) + b.hw + 1) continue; // boca aberta para a rua
    for (const e of [-1, 1]) { const d = e * (b.hw + WALL[b.cover] + 1); colliders.push({ x: q.x - q.tz * d, z: q.z + q.tx * d, r: 1.3, top: ground(q.x, q.z) + 5, kind: 'facade', ref: b, dead: false, beh: { immune: true } }); }
  }

  const zoneOf = (f) => track.def.districts.find((d) => (d.from < d.to ? f >= d.from && f <= d.to : f >= d.from || f <= d.to))?.kind;
  // fileiras coladas na rua: hotéis na orla, sobrados na Lapa, casas no morro
  for (let i = 0; i < L; i += 4) {
    const p = track.pointAt(i), kind = zoneOf(i / L), yaw = Math.atan2(p.tz, p.tx), e = track.edgeAt(p.idx);
    for (const side of kind === 'orla' ? [1] : [-1, 1]) {
      const put = (d, w, dep, h, k) => lot(p.x + p.nx * side * (e + d + dep / 2), p.z + p.nz * side * (e + d + dep / 2), side > 0 ? yaw : yaw + Math.PI, w, dep, h, k, -9);
      const v = hash(p.x, p.z + side);
      if (kind === 'orla') put(9, 20 + v * 8, 18, 30 + v * 20, 'hotel');
      else if (kind === 'centro') put(5, 12 + v * 5, 13, 10 + v * 6, 'sobrado');
      else if (kind === 'morro') for (let r = 0; r < 3; r++) put(1 + r * 9, 7 + v * 2.5, 8, 5 + hash(p.x + r, p.z) * 6, 'casa');
    }
  }
  // desvios: a galeria corta o quarteirão e a rota do incêndio passa rente às casas
  for (const b of track.branches) for (let k = 0; k < b.pts.length - 1; k += 2) {
    const p = b.pts[k], q = b.pts[k + 1], l = Math.hypot(q.x - p.x, q.z - p.z), tx = (q.x - p.x) / l, tz = (q.z - p.z) / l, yaw = Math.atan2(tz, tx);
    if (b.cover !== 'casas') continue;
    for (const s of [-1, 1]) for (let r = 0; r < 3; r++) lot(p.x - tz * s * (b.hw + 7 + r * 9.5), p.z + tx * s * (b.hw + 7 + r * 9.5), s > 0 ? yaw : yaw + Math.PI, 7 + hash(p.x, p.z) * 2.5, 8, 5 + hash(p.x, r) * 6, 'casa');
  }
  for (let x = -300; x < -170; x += 25) lot(x, 36, 0, 21, 18, 26 + hash(x, 3) * 22, 'hotel'); // orla ao lado do pouso
  // miolo do bairro (atrás da orla e da Lapa) e casario que sobe a encosta em volta do morro
  for (let z = 112; z < 480; z += 25) for (let x = -120; x < 1160; x += 27) if (x > 300 || z < 190) lot(x, z, 0, 19 + hash(x, z) * 5, 17, 16 + hash(z, x) * 30, 'predio');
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
    const o = { x, z, y: ground(x, z), yaw, seed: hash(x, z) };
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
  delete track._bigFoot;
  return (track._city = { buildings, trees, cars, rails, colliders, blocks });
}
