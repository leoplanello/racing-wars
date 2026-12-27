// Planta da Europa: quarteirões, árvores, carros parados, parapeitos e o que é sólido. A física, a TV e o celular leem daqui.
// Mesmo formato de sim/cityBlocks.js (Rio); aqui o estilo do lote sai do lugar no mapa, e não do trecho da pista.
import { onStreet } from './streetkit.js';

const hash = (a, b) => { let h = (Math.imul(Math.round(a * 8), 374761393) + Math.imul(Math.round(b * 8), 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Construções próprias (render/europa.js as desenha): retângulos onde não entra lote nem árvore. [x0, z0, x1, z1] */
export const PLACES = {
  hotel: [-58, 24, 62, 70], praca: [96, 20, 205, 74], mercado: [-586, -530, -384, -480], largo: [-262, -541, 128, -386], catedral: [-178, -712, -42, -566],
  estacao: [772, -462, 946, -358], trilhos: [770, -476, 1330, -426], castelo: [455, -880, 730, -776], terminal: [770, 52, 850, 84],
};
export const FOUNTAIN = { x: -90, z: -462, r: 10 };
const SOLID = { immune: true };

/** Estilo dos quarteirões por lugar. */
export function styleAt(x, z) {
  if (z > -58) return x > 330 ? 'porto' : 'hotel';
  if (x > 650) return 'hotel';
  if (x > 185) return 'enxaimel';
  return 'palazzo';
}

export function europaCity(track) {
  if (track._city) return track._city;
  const T = track.terrain, L = track.length, near = track.newNear();
  const buildings = [], colliders = [], trees = [], cars = [], rails = [];
  const grid = new Map(), G = 24, key = (x, z) => `${Math.floor(x / G)},${Math.floor(z / G)}`;
  const ground = (x, z) => T.heightAt(x, z), places = Object.values(PLACES);
  const feet = (track.def.bigActions || []).filter((d) => d.side).map((d) => { const p = track.pointAt(((d.from + d.to) / 2) * L), o = d.side * (track.edgeAt(p.idx) + 11); return { x: p.x + p.nx * o, z: p.z + p.nz * o, r: d.kind === 'fortress' || d.kind === 'ship' ? 26 : 12 }; });
  const inPlace = (x, z, r) => places.some(([a, b, c, d]) => x > a - r && x < c + r && z > b - r && z < d + r) || feet.some((f) => Math.hypot(f.x - x, f.z - z) < f.r + r);
  const clear = (x, z, r, slack = 0.5) => { track.nearest(x, z, -1, near); return near.dist >= track.edgeAt(near.idx) + r + slack && !track.branchAt(x, z, r + 1.5); };
  const crowded = (x, z, r) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const p of grid.get(key(x + a * G, z + b * G)) || []) if (Math.hypot(p.x - x, p.z - z) < (p.radius + r) * 0.72) return true; return false; };
  // por onde a câmera da TV passa, atrás do pelotão: nada mais alto que a linha de visão ali
  const eye = [], line = (at, elev, len) => { for (let s = 0; s < len; s += 6) { const p = at(s), y = elev(s); for (const b of [10, 18, 26, 34, 42]) for (const o of [-5, 5]) eye.push([p.x - p.tx * b - p.tz * o, p.z - p.tz * b + p.tx * o, y + Math.min(13, Math.max(1, b - 25))]); } };
  line((s) => ({ ...track.pointAt(s) }), (s) => track.elevAt(s), L);
  for (const b of track.branches) if (b.route) line((s) => track.branchPoint(b, s / b.len, {}), (s) => b.y[Math.min(b.y.length - 1, Math.round((s / b.len) * (b.y.length - 1)))], b.len);
  const eg = new Map(); for (const e of eye) { const k = key(e[0], e[1]); (eg.get(k) || eg.set(k, []).get(k)).push(e); }
  const blocks = (x, z, r, top) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const e of eg.get(key(x + a * G, z + b * G)) || []) if (top > e[2] && Math.hypot(e[0] - x, e[1] - z) < r + 2) return true; return false; };

  /** Lote: yaw = direção da rua; w ao longo dela, depth para dentro. */
  function lot(x, z, yaw, w, depth, h, kind, slack = 0.5) {
    const radius = Math.hypot(w, depth) / 2, r = Math.max(w, depth) / 2;
    if (!T.contains(x, z) || inPlace(x, z, r * 0.9) || onStreet(track, x, z, r + 0.5) || crowded(x, z, radius) || !clear(x, z, r, slack)) return null;
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (a, b) => [x + a * c - b * s, z + a * s + b * c];
    let lo = Infinity, hi = -Infinity;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) { const y = ground(...at((a * w) / 2, (b * depth) / 2)); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (lo < -0.5 || hi - lo > 7 || blocks(x, z, radius, hi + h)) return null;
    const b = { x, z, y: lo, base: hi - lo, yaw, w, depth, h: h + hi - lo, radius, kind, seed: hash(x, z) };
    buildings.push(b);
    (grid.get(key(x, z)) || grid.set(key(x, z), []).get(key(x, z))).push(b);
    if (near.dist < 70) { // contorno inteiro da fachada: quatro circulos de canto deixavam o meio das faces aberto
      const r = 1.1, ha = w / 2 - r, hb = depth / 2 - r, put = (p, q) => { const [cx, cz] = at(p, q); colliders.push({ x: cx, z: cz, r, top: lo + b.h, kind: 'facade', ref: b, dead: false, beh: SOLID }); };
      for (let k = 0, n = Math.ceil((2 * ha) / 1.8); k <= n; k++) for (const e of [-hb, hb]) put(-ha + (2 * ha * k) / n, e);
      for (let k = 1, n = Math.ceil((2 * hb) / 1.8); k < n; k++) for (const e of [-ha, ha]) put(e, -hb + (2 * hb * k) / n);
    }
    return b;
  }
  const SIZE = { hotel: (v) => [17 + v * 7, 15, 17 + v * 8], palazzo: (v) => [12 + v * 6, 13, 11 + v * 7], enxaimel: (v) => [8 + v * 3, 10, 8 + v * 5], porto: (v) => [15 + v * 8, 13, 8 + v * 6] };
  const put = (x, z, yaw, slack) => { const k = styleAt(x, z), [w, d, h] = SIZE[k](hash(x, z)); return lot(x, z, yaw, w, d, h, k, slack); };

  // -------------------------------------------------------------- parapeitos
  const rail = (kind, x, z, y, yaw, h = 1.4, ref = {}, hard = false) => {
    const o = { kind, x, z, y, yaw, h, ...ref };
    rails.push(o);
    if (hard) colliders.push({ x, z, r: 1.3, top: y + h, kind: 'facade', ref: o, dead: false, beh: SOLID });
  };
  const onRoad = (x, z, m = 0) => { track.nearest(x, z, -1, near); return near.dist < track.edgeAt(near.idx) + m; };
  // guarda-corpo dos desvios e muros da subida: aqui só o desenho; a parede contínua é de sim/track.js (`b.wall`, `def.walls`)
  const WALLED = { cozinha: 3.2, museu: 5, galeria: 5, adega: 5, vitrais: 4, correio: 4, jardim: 1.4, descida: 1.4, escada: 1.4, alfandega: 1.4 };
  for (const b of track.branches) {
    const hgt = b.deck ? 1.5 : WALLED[b.cover];
    for (let l = 0; l <= b.len; l += 2.2) {
      const q = track.branchPoint(b, l / b.len, {}), k = Math.min(b.pts.length - 1, Math.round((l / b.len) * (b.pts.length - 1)));
      for (const e of [-1, 1]) {
        if (!(b.wall[k] & (e > 0 ? 2 : 1))) continue;
        const d = e * (b.hw + 1.2), x = q.x - q.tz * d, z = q.z + q.tx * d;
        rail(b.deck ? 'deck' : 'parede', x, z, b.deck ? b.y[k] : ground(q.x, q.z), Math.atan2(q.tz, q.tx), hgt, { br: b, e });
      }
    }
  }
  // cais: parapeito nas duas margens, aberto onde passa ponte ou desvio
  for (const z of [-57, -313]) for (let x = -955; x < 1395; x += 2.4) if (!onRoad(x, z, 1.5) && !track.branchAt(x, z, 2)) rail('cais', x, z, ground(x, z > -100 ? z + 6 : z - 6), 0, 1.4, {}, true);
  // muros de pedra: subida, castelo e vinhedos (baixos), dos dois lados da pista
  const at = (x, z) => { track.nearest(x, z, -1, near); return near.s; };
  const wall = (kind, s0, s1, h, sides = [-1, 1]) => { for (let s = s0; s < s1; s += 2.4) for (const e of sides) {
    const p = track.pointAt(s), d = e * (track.edgeAt(p.idx) + 1.3), x = p.x + p.nx * d, z = p.z + p.nz * d;
    if (track.hardWall(p.idx, e)) rail(kind, x, z, track.elevAt(s), Math.atan2(p.tz, p.tx), h, { s, e });
  } };
  const sc = at(470, -700);
  wall('muralha', at(430, -400), sc, 1.6); wall('muralha', sc, at(800, -693), 1.6); wall('mureta', at(800, -693), at(735, -486), 1.2);

  wall('mureta', at(-389, -300), at(-384, -325), 1.4); wall('mureta', at(967, -60), at(967, -44), 1.4); // cabeceiras das pontes

  // -------------------------------------------------------------- quarteirões
  // primeira fileira colada nas ruas (a da corrida e as laterais)
  for (let i = 0; i < L; i += 4) {
    const p = track.pointAt(i), yaw = Math.atan2(p.tz, p.tx), e = track.edgeAt(p.idx), y = track.elevAt(i);
    if (y > 9 || track.BRIDGE[p.idx]) continue;
    for (const side of [-1, 1]) for (const back of [5, 21]) {
      const x0 = p.x + p.nx * side * (e + back + 7), z0 = p.z + p.nz * side * (e + back + 7);
      if ((z0 > -72 && z0 < (x0 > 720 ? -34 : 4)) || (z0 < -300 && z0 > -326)) continue; // calçadão do rio
      put(x0, z0, side > 0 ? yaw : yaw + Math.PI, -3);
    }
  }
  for (const s of track.def.streets) for (let k = 1; k < s.pts.length; k++) {
    const [ax, az] = s.pts[k - 1], [bx, bz] = s.pts[k], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l, yaw = Math.atan2(tz, tx);
    if (s.surf === 'dirt') continue;
    for (let d = 4; d < l; d += 5) for (const e of [-1, 1]) for (const b of [0, 15]) { const o = e * (s.hw + 13 + b), x = ax + tx * d - tz * o, z = az + tz * d + tx * o; if (z > -330 && z < -50) continue; put(x, z, e > 0 ? yaw : yaw + Math.PI, 0.5); }
  }
  // miolo: enche até o fundo do quadro, com pátios de sobra entre as fileiras
  for (let z = -1010; z < 450; z += 17) for (let x = -950; x < 1390; x += 19) {
    const px = x + (hash(x, z) - 0.5) * 5, pz = z + (hash(z, x) - 0.5) * 4;
    if (pz > -330 && pz < -34) continue;
    if (pz < -330 && (px > 430 && pz < -455 || px > 1010 || px > 180 && pz < -760 || ground(px, pz) > 14)) continue; // morro, castelo e vinhedos
    put(px, pz, hash(px, pz) < 0.5 ? 0 : Math.PI, 0.5);
  }

  // casario nas encostas: aldeias soltas entre o bosque, com os telhados descendo o morro
  for (let z = -1010; z < -455; z += 13) for (let x = 190; x < 1380; x += 13) {
    const px = x + (hash(x, z) - 0.5) * 6, pz = z + (hash(z, x) - 0.5) * 6, y = ground(px, pz);
    if (y < 9 || y > 95 || hash(Math.floor(x / 78), Math.floor(z / 78)) > 0.4 || (px > 800 && px < 1290 && pz > -800 && pz < -480)) continue;
    const v = hash(px, pz); lot(px, pz, Math.atan2(ground(px, pz + 5) - ground(px, pz - 5), ground(px + 5, pz) - ground(px - 5, pz)) + Math.PI / 2, 8 + v * 3, 9, 6 + v * 4, 'enxaimel', 6);
  }

  // -------------------------------------------------------------- árvores
  const tree = (kind, x, z, s, solid) => {
    if (inPlace(x, z, 1) || onStreet(track, x, z, 1) || crowded(x, z, 1) || !clear(x, z, 1.6, 0.3)) return;
    const y = ground(x, z); if (y < -0.5 || blocks(x, z, 3, y + (kind === 'cipreste' ? 11 : 9) * s && y + 5)) return;
    const o = { kind, x, z, y, s, seed: hash(x, z) };
    trees.push(o);
    if (solid) colliders.push({ x, z, r: 0.7, top: y + 7, kind: 'facade', ref: o, dead: false, beh: SOLID });
  };
  for (let x = -900; x < 1380; x += 13) for (const z of [-50, -321]) tree('platano', x, z, 0.85 + hash(x, z) * 0.3, true); // calçadões
  for (let x = -640; x < 330; x += 15) for (const z of [16, -14, 60]) tree('platano', x, z, 0.8 + hash(x, z) * 0.3, true);
  for (let i = at(430, -400); i < at(760, -486); i += 9) { const p = track.pointAt(i); for (const e of [-1, 1]) { const d = e * (track.edgeAt(p.idx) + 6 + hash(i, e) * 5), x = p.x + p.nx * d, z = p.z + p.nz * d; if (hash(x, z) < 0.55) tree('cipreste', x, z, 0.8 + hash(z, x) * 0.45); } }
  // bosque das colinas do fundo; os vinhedos ficam limpos (render/europa.js planta as fileiras)
  for (let z = -1150; z < 440; z += 11) for (let x = -950; x < 1510; x += 11) {
    const px = x + (hash(x, z) - 0.5) * 9, pz = z + (hash(z, x) - 0.5) * 9, y = ground(px, pz);
    if (y < 9 || (px > 800 && px < 1290 && pz > -800 && pz < -480)) continue;
    if (Math.hypot((ground(px + 5, pz) - ground(px - 5, pz)) / 10, (ground(px, pz + 5) - ground(px, pz - 5)) / 10) > 0.95) continue;
    tree(hash(px, pz) < 0.3 ? 'cipreste' : 'copa', px, pz, 0.8 + hash(px, z) * 0.6);
  }

  // -------------------------------------------------------------- carros parados e monumentos sólidos
  for (const s of track.def.streets) for (let k = 1; k < s.pts.length; k++) {
    const [ax, az] = s.pts[k - 1], [bx, bz] = s.pts[k], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l, lanes = s.hw > 8 ? [-7, -2.6, 2.6, 7] : [-3.4, 3.4];
    if (s.surf === 'dirt') continue;
    for (let d = 6; d < l; d += 7) for (const o of lanes) {
      const x = ax + tx * d - tz * o, z = az + tz * d + tx * o, jam = (track.def.blocks || []).some((b) => { const m = Math.hypot(b.at[0] - x, b.at[1] - z); return m > 9 && m < 120; });
      if (hash(x, z) < (jam ? 0.18 : 0.62) || !clear(x, z, 2.6, 2) || inPlace(x, z, 2) || (track.def.blocks || []).some((b) => Math.hypot(b.at[0] - x, b.at[1] - z) < 9)) continue;
      const c = { x, z, y: ground(x, z), yaw: Math.atan2(tz, tx) + (o < 0 ? Math.PI : 0), seed: hash(x, z) };
      cars.push(c);
      for (const a of [-1.3, 1.3]) colliders.push({ x: x + Math.cos(c.yaw) * a, z: z + Math.sin(c.yaw) * a, r: 1.15, top: c.y + 1.8, kind: 'traffic', ref: c, dead: false, beh: SOLID });
    }
  }
  const post = (x, z, r, top = 8) => { if (clear(x, z, r, -0.2)) colliders.push({ x, z, r, top: ground(x, z) + top, kind: 'facade', ref: {}, dead: false, beh: SOLID }); };
  post(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.r, 5);
  for (const [k, n] of [['hotel', 9], ['catedral', 12]]) { const [a, b, c, d] = PLACES[k]; for (let x = a + 6; x < c; x += n) for (let z = b + 6; z < d; z += n) post(x, z, n * 0.6, 40); }
  for (let x = -578; x < -386; x += 16) for (const z of [-528, -491.5, -518.5, -482]) post(x, z, 0.6);
  for (let x = 780; x < 942; x += 16) for (const z of [-442, -385, -415]) post(x, z, 0.6);
  return (track._city = { buildings, trees, cars, rails, colliders, blocks });
}
