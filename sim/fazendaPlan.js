// Planta da Fazenda: o que e solido (construcoes, silos, arvores, carros parados) e onde. A simulacao usa os `colliders`
// (sim/scenery.js); o desenho (public/host/render/fazenda.js) le as mesmas listas. Convencao: yaw = rumo da largura `w`;
// a frente (porta) olha para +z local. Construcao que os carros atravessam (`PASS`) nao tem colisor: a parede e a do desvio.
import { onStreet } from './streetkit.js';
import { cropBand } from './farm.js';

const SOLID = { solid: true, immune: true };
export const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const NORTH = Math.PI, SOUTH = 0, EAST = -Math.PI / 2, WEST = Math.PI / 2; // para onde a frente olha

/** Construcoes atravessadas pela corrida: [x0, z0, x1, z1] (o telhado some quando ha carro dentro). */
export const PASS = {
  celeiro: [-428, -373, -344, -305], oficina: [90, -741, 152, -711], estufa: [-471, -118, -457, -28], garagem: [128, 14, 172, 42],
};
export const ROUND = new Set(['silo', 'moinho', 'coreto']); // planta redonda: o contorno retangular viraria parede invisivel nas quinas
// [tipo, x, z, largura, fundo, altura, frente, cor]
export const LANDMARKS = [
  // sede, estabulo e galpoes da fazenda
  ['sede', 214, -2, 24, 15, 9, SOUTH], ['estabulo', -286, -250, 52, 14, 6, NORTH], ['galpao', -205, -292, 20, 14, 6, NORTH], ['galpao', -560, -330, 24, 15, 7, EAST],
  ['silo', -447, -391, 12, 12, 26, 0, 'red'], ['silo', -330, -594, 15, 15, 24, 0], ['silo', -312, -596, 15, 15, 24, 0], ['silo', -376, -596, 15, 15, 24, 0], ['silo', -395, -592, 13, 13, 19, 0], ['silo', -366, -616, 13, 13, 21, 0],
  ['elevador', -346, -613, 8, 8, 34, 0], ['galpao', -214, -606, 26, 16, 7, SOUTH], ['galpao', -360, -528, 26, 12, 6, NORTH],
  ['moinho', -28, -840, 7, 7, 25, 0], ['moinho', 84, -46, 6, 6, 17, 0], ['armazem', -330, -716, 30, 18, 9, NORTH],
  // cidade
  ['igreja', 78, -842, 16, 30, 12, EAST], ['coreto', 168, -846, 11, 11, 6, 0], ['escola', 246, -850, 34, 16, 9, SOUTH], ['lanchonete', 214, -722, 20, 14, 5.5, NORTH],
  // cooperativa e ferrovia
  ['cooperativa', 345, -673, 56, 25, 12, SOUTH], ['cooperativa', 487, -676, 60, 25, 12, SOUTH], ['silo', 398, -674, 14, 14, 25, 0], ['silo', 414, -674, 14, 14, 25, 0], ['elevador', 406, -688, 8, 8, 33, 0],
  ['doca', 374, -622, 48, 13, 7, SOUTH], ['tribunal', 562, -760, 54, 35, 22, WEST],
  ['estacao', 396, -540, 40, 11, 6, NORTH], ['galpao', 492, -540, 36, 14, 7, NORTH], ['posto', 560, -556, 22, 12, 6, NORTH],
  // lago
  ['barracao', 586, 18, 16, 11, 6, EAST], ['barracao', 1008, -190, 18, 12, 6, WEST], ['cabana', 1118, -300, 14, 10, 6, WEST], ['casabomba', 716, -470, 10, 8, 5, EAST],
  ['apiario', 400, 34, 10, 7, 4, NORTH],
];

export function fazendaPlan(track) {
  if (track._plan) return track._plan;
  const T = track.terrain, near = track.newNear(), L = track.length;
  const ground = (x, z) => (T.contains(x, z) ? T.heightAt(x, z) : 0);
  const buildings = [], colliders = [], trees = [], cars = [];
  const passes = Object.values(PASS), fields = track.def.farm.fields;
  const solid = (x, z, r, top, ref) => colliders.push({ x, z, r, top, kind: 'facade', ref, dead: false, beh: SOLID });
  const roadD = (x, z) => { track.nearest(x, z, -1, near); return near.dist - track.edgeAt(near.idx); };
  const clear = (x, z, r) => roadD(x, z) >= r && !track.branchAt(x, z, r + 1.3);

  /** Construcao; devolve null (e nao entra) se alguma quina invade rua, desvio ou vizinho. */
  function add(kind, x, z, w, d, h, yaw, tone, must) {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (a, b) => [x + a * c - b * s, z + a * s + b * c];
    let lo = Infinity, hi = -Infinity;
    for (let a = -1; a <= 1; a += 0.5) for (let b = -1; b <= 1; b += 0.5) {
      const q = at((a * w) / 2, (b * d) / 2), y = ground(...q);
      if (!must && (!clear(q[0], q[1], 1.5) || onStreet(track, q[0], q[1], 1.5) || y < -0.5)) return null;
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    const radius = Math.hypot(w, d) / 2;
    if (!must && (hi - lo > 4 || buildings.some((o) => Math.hypot(o.x - x, o.z - z) < (o.w + w) / 2 * 0.98 && Math.hypot(o.x - x, o.z - z) < o.radius + radius) || passes.some(([a, b, e, f]) => x > a - w && x < e + w && z > b - w && z < f + w))) return null;
    const o = { kind, x, z, y: hi, foot: hi - lo + 0.6, w, d, h, yaw, tone, radius, seed: hash(x, z) };
    buildings.push(o);
    if (roadD(x, z) < 90) {
      if (ROUND.has(kind)) solid(x, z, Math.min(w, d) / 2, hi + h, o);
      else { // contorno inteiro, como no Rio e na Europa: circulos cobrindo a planta deixavam as quinas abertas
        const r = 1.1, a = w / 2 - r, b = d / 2 - r, put = (p, q) => solid(...at(p, q), r, hi + h, o);
        for (let k = 0, n = Math.ceil((2 * a) / 1.8); k <= n; k++) for (const e of [-b, b]) put(-a + (2 * a * k) / n, e);
        for (let k = 1, n = Math.ceil((2 * b) / 1.8); k < n; k++) for (const e of [-a, a]) put(e, -b + (2 * b * k) / n);
      }
    }
    return o;
  }
  for (const [kind, x, z, w, d, h, yaw, tone] of LANDMARKS) add(kind, x, z, w, d, h, yaw, tone, true);

  // rua principal: lojas de parede-meia dos dois lados, com a rua lateral do coreto e a esquina abertas
  const row = (x0, x1, z, yaw, fixedX) => { for (let q = x0, k = 0; q < x1; k++) {
    const v = hash(q, z), w = 13 + Math.round(v * 6), h = 7.5 + Math.round(hash(z, q) * 3) * 1.4;
    const c = q + w / 2; add('loja', fixedX ?? c, fixedX !== undefined ? c : z, w, 15, h, yaw); q += w + 0.4;
  } };
  row(8, 102, -786, SOUTH); row(136, 262, -786, SOUTH); row(280, 520, -778.5, SOUTH); row(4, 44, -733.5, NORTH); row(312, 520, -741.5, NORTH);
  row(-747, -664, 0, WEST, 296.5); row(-682, -618, 0, EAST, 252.5);
  // casas de tabua em volta, com quintal
  const house = (x, z, yaw) => add('casa', x, z, 11 + hash(x, z) * 3, 9.5, 5.6 + hash(z, x) * 1.6, yaw);
  for (let x = 58; x < 250; x += 22) { house(x, -624, SOUTH); house(x, -578, NORTH); house(x + 6, -676, SOUTH); }
  for (let z = -944; z < -790; z += 23) { house(92, z, EAST); house(132, z, WEST); house(56, z + 8, SOUTH); }
  for (let x = 148; x < 300; x += 24) { house(x, -905, SOUTH); house(x + 8, -935, NORTH); }
  for (let x = 300; x < 520; x += 25) { house(x, -806, SOUTH); if (x > 350) house(x, -712, NORTH); }
  for (const [x, z, yaw] of [[-690, 34, NORTH], [-740, -30, SOUTH], [360, 240, WEST], [1160, -560, WEST], [-60, 130, NORTH], [40, 120, NORTH], [-560, -470, EAST]]) house(x, z, yaw);

  // arvores: carvalhos soltos no campo, macieiras no pomar, pinheiros na encosta do lago
  const tree = (kind, x, z, s, m = 3) => {
    const y = ground(x, z);
    if (!T.contains(x, z) || y < 0 || !clear(x, z, m) || onStreet(track, x, z, 2) || cropBand(track, x, z) || fields.some((f) => Math.abs(x - f.x) < f.w / 2 + 2 && Math.abs(z - f.z) < f.d / 2 + 2)) return;
    if (buildings.some((b) => Math.hypot(b.x - x, b.z - z) < b.radius + 3) || passes.some(([a, b, c, d]) => x > a - 5 && x < c + 5 && z > b - 5 && z < d + 5) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 4.5 * s)) return;
    const o = { kind, x, z, y, s, seed: hash(x, z) }; trees.push(o);
    if (roadD(x, z) < 60) solid(x, z, kind === 'pinheiro' ? 0.9 : 1, y + 6, o);
  };
  for (let x = -178; x < -20; x += 9.5) for (let z = -776; z < -742; z += 9.5) tree('macieira', x, z, 0.55, 2.2);
  for (let k = 0; k < 900; k++) { // bosque do lado do lago e colinas do fundo
    const x = 900 + hash(k, 1) * 370, z = -720 + hash(k, 2) * 660; if (x < 1075 && z < -440 && z > -580) continue;
    if (x - 900 < (z + 300) * 0.5 && z > -240) continue;
    tree(hash(k, 3) < 0.15 ? 'pinheiro' : 'carvalho', x, z, 0.8 + hash(k, 4) * 0.6, 7);
  }
  for (let k = 0; k < 2300; k++) { // capoes: a densidade vem de um ruido largo, para formar grupos e clareiras
    const x = -810 + hash(k, 11) * 1700, z = -1070 + hash(k, 12) * 1430, g = Math.sin(x * 0.013 + 1.3) * Math.sin(z * 0.017 - 0.4) + 0.5 * Math.sin(x * 0.031 - z * 0.023);
    const far = roadD(x, z) > 70; if (g < (far ? 0.1 : 0.42) || (x > 560 && z > -500 && z < 60)) continue;
    tree(hash(k, 13) < 0.96 ? 'carvalho' : 'pinheiro', x, z, 0.75 + hash(k, 14) * 0.5, 7);
  }
  for (const [x, z, s] of [[-440, 122, 2.1], [-352, 14, 1.9], [-300, 128, 1.8], [-232, 34, 1.5], [-486, 118, 1.5], [-392, 150, 1.7], [-250, 118, 1.6], [-150, 34, 1.5], [-120, -46, 1.5], [96, -26, 1.4], [-452, -318, 1.2], [-300, -870, 1.6], [-560, -700, 1.7], [-380, -640, 1.3], [980, -250, 1.4], [660, -640, 1.4], [236, 14, 0.95], [180, -26, 1.05], [-90, 44, 1], [-30, -42, 0.95], [66, 44, 0.9], [150, -862, 0.8], [186, -862, 0.8], [150, -828, 0.8], [188, -830, 0.8], [-196, -420, 1.1], [-80, -520, 1.1]]) tree('carvalho', x, z, s, 4);

  // rua principal e quintais: arvores na calcada, uma a cada 24 u de cada lado, e copas entre as casas
  for (let s = track.nearest(16, -760, -1, near).s, end = track.nearest(275, -625, -1, near).s, j = 0; s < end; s += 12, j++) {
    const q = track.pointAt(s), o = (j % 2 ? 1 : -1) * (track.edgeAt(q.idx) + 3.3), x = q.x + q.nx * o, z = q.z + q.nz * o;
    if (track.branchAt(x, z, 2.5) || onStreet(track, x, z, 2) || passes.some(([a, b, c, d]) => x > a - 3 && x < c + 3 && z > b - 5 && z < d + 5) || track.def.traps.some((t) => { const p = track.pointAt(t.at * L); return Math.hypot(p.x - q.x, p.z - q.z) < 7; })) continue;
    const t = { kind: 'carvalho', x, z, y: ground(x, z), s: 0.52 + hash(x, z) * 0.1, seed: hash(z, x) }; trees.push(t); solid(x, z, 0.6, t.y + 5, t);
  }
  for (let k = 0; k < 420; k++) tree('carvalho', 20 + hash(k, 101) * 540, -960 + hash(k, 102) * 400, 0.55 + hash(k, 103) * 0.45, 4);

  // carros e tratores parados junto do meio-fio e nos patios
  const car = (x, z, yaw, kind) => { if (!clear(x, z, 1.6) || buildings.some((b) => Math.hypot(b.x - x, b.z - z) < Math.min(b.w, b.d) / 2 + 1.5)) return; const o = { x, z, y: ground(x, z), yaw, kind, seed: hash(x, z) }; cars.push(o); if (roadD(x, z) < 40) for (const e of [-1.3, 1.3]) solid(x + Math.cos(yaw) * e, z + Math.sin(yaw) * e, 1.2, o.y + 2.2, o); };
  for (let x = 292; x < 520; x += 9) for (const z of [-767, -753]) if (hash(x, z) < 0.5) car(x, z, hash(z, x) < 0.5 ? 0 : Math.PI, 'pickup');
  for (let x = 56; x < 250; x += 13) if (hash(x, 5) < 0.6) car(x, -611, 0, 'pickup');
  for (const [x, z, yaw, kind] of [[-84, 23, 0.1, 'pickup'], [-112, 24, -0.1, 'pickup'], [-60, -20, 3.1, 'pickup'], [22, 22, 0, 'trator'], [-120, -22, 0.2, 'trator'], [-330, -238, 1.2, 'trator'], [-246, -262, 0.4, 'trator'], [-236, -590, 0, 'trator'], [-420, -532, 0, 'colheitadeira'], [-176, -300, 0.6, 'pickup'], [-545, -352, 1.5, 'colheitadeira'],
    [236, -12, 1.5, 'pickup'], [318, -648, 0, 'pickup'], [372, -654, 0, 'pickup'], [464, -656, 0, 'pickup'], [520, -655, 0, 'trator'], [420, -528, 0, 'pickup'], [566, -543, 0, 'pickup'], [600, 34, 0.4, 'pickup'], [1000, -176, 2, 'pickup'], [-300, -700, 0.5, 'trator'], [82, -700, 0, 'pickup'], [104, -701, 0, 'pickup'], [136, -701, 0, 'trator']]) car(x, z, yaw, kind);

  return (track._plan = { buildings, colliders, trees, cars, ground, clear, roadD });
}
