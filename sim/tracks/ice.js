// Geleira (compacta e viva): ~5,5 mil u (~2 min/volta). Volta horaria.
// Maior parte em neve aberta sem estrada marcada (com balizas, colônias de pinguins com ragdoll, iglus/fogueiras
// e bonecos de neve quebráveis), alternando clareiras largas e gargalos estreitos de 1-2 carros (cânion de seracs
// de gelo azul e estreitamento no cume). Gelo liso bem mais curto: só uma travessia rápida no lago e uma língua na geleira.
const SC = 0.74; // fator de compactacao em relacao ao tracado original (2.5 -> 1.85)
const scPt = (p) => [Math.round(p[0] * SC), Math.round(p[1] * SC)];

import { blockObjects, roadsideDecor, decorObjects, toMapUnits } from '../streetkit.js';

const def = {
  id: 'ice',
  name: 'Geleira',
  scale: 1.85,
  halfWidth: 14,
  verge: 1.5,
  boundary: 'wall',
  baseSurface: 2, // neve compactada
  openLand: true,
  points: [
    [-60, -300], [20, -300], [100, -298], [170, -286],
    [225, -250], [252, -190], [258, -120], [260, -50],
    [262, 30], [252, 115], [222, 185], [168, 225],
    [100, 238], [30, 240], [-30, 248], [-75, 280],
    [-115, 325], [-165, 340], [-205, 305], [-195, 255],
    [-150, 230], [-125, 190], [-145, 145], [-190, 120],
    [-240, 112], [-290, 104], [-330, 70], [-342, 0],
    [-345, -100], [-342, -220], [-330, -350], [-305, -460],
    [-262, -545], [-190, -598], [-100, -610], [-25, -585],
    [-15, -540], [-55, -500], [-105, -450], [-148, -400],
    [-150, -345], [-115, -308],
  ],
  profile: [[15, 0], [22, 14], [27, 14], [32, 30], [34, 30], [41, 0]],
  // gelo liso curto e marcante (lago e geleira)
  surfaces: [
    { from: 0.155, to: 0.205, type: 7 }, // travessia curta do lago congelado
    { from: 0.645, to: 0.705, type: 7 }, // lingua curta de geleira
  ],
  // maior parte do mapa sem estrada marcada (neve aberta, colonias de pinguins, canion de seracs, vila alpina)
  unmarked: [
    { from: 0.03, to: 0.15 },
    { from: 0.215, to: 0.505 },
    { from: 0.545, to: 0.64 },
    { from: 0.71, to: 0.965 },
  ],
  bridges: [{ from: 0.512, to: 0.537 }], // ponte estreita sobre o desfiladeiro
  hills: [
    { from: 0.306, to: 0.306, height: 2.9, rise: 18, fall: 0, rails: true }, // rampa 1 (0.9.0: 3,4 -> 2,9, salto do mesmo tamanho a 48 u/s)
    { from: 0.906, to: 0.906, height: 2.9, rise: 18, fall: 0, rails: true, add: true }, // rampa 2
  ],
  chasms: [
    { from: 0.395, to: 0.43, side: -1, gap: 8, width: 45 },
    { from: 0.465, to: 0.482, side: 1, gap: 8, width: 42 },
    { from: 0.645, to: 0.695, side: 1, gap: 14, width: 38 }, // fenda da geleira
    { from: 0.858, to: 0.884, side: -1, gap: 8, width: 45 },
  ],
  solidWalls: [{ from: 0.62, to: 0.73, side: -1 }],
  // variedade forte de larguras: clareiras bem largas (22-24 u) + gargalos apertados de 1-2 carros (6-6.5 u)
  widths: [
    { from: 0.04, to: 0.14, hw: 22 }, // clareira da colonia de pinguins 1
    { from: 0.155, to: 0.205, hw: 16 }, // travessia do lago
    { from: 0.22, to: 0.29, hw: 24 }, // planicie larga de neve + pinguins 2
    { from: 0.345, to: 0.382, hw: 6.8 }, // gargalo estreito entre paredoes de gelo azul (1-2 carros)
    { from: 0.512, to: 0.537, hw: 7.5 }, // ponte estreita
    { from: 0.55, to: 0.63, hw: 21 }, // vila alpina / iglus
    { from: 0.79, to: 0.835, hw: 6.5 }, // gargalo estreito na descida (1-2 carros)
    { from: 0.915, to: 0.96, hw: 22 }, // clareira final de pinguins
  ],
  boxGroups: [0.04, 0.11, 0.18, 0.25, 0.32, 0.44, 0.56, 0.68, 0.77, 0.86, 0.94],
  boxRows: [{ from: 0.645, to: 0.705, every: 60, side: 'R', inset: 4 }],
  // vida do mapa (critters.js + setpieces.js): pinguins ragdoll, fontes termais com geiseres, estacao de esqui com teleferico e slalom, canion de arcos de gelo, chales e bolas de neve
  living: {
    canopy: { from: 0.345, to: 0.382, radius: 10 },
    iceFall: { at: 0.525, lat: -22 },
    penguins: [
      { from: 0.045, to: 0.14, count: 22, spread: 8 },
      { from: 0.225, to: 0.29, count: 16, spread: 8 },
      { from: 0.915, to: 0.96, count: 14, spread: 6 },
    ],
    snowmen: [
      { from: 0.05, to: 0.14, count: 5 },
      { from: 0.55, to: 0.63, count: 5 },
    ],
    iceCanyon: [{ from: 0.345, to: 0.382 }],
    hotSprings: [
      { at: 0.235, lat: -28, r: 12, geyser: true },
      { at: 0.26, lat: 29, r: 13, geyser: true },
      { at: 0.285, lat: -26, r: 10, geyser: false },
    ],
    skiLift: { at: 0.036, height: 12, span: 38, cabins: 8 }, // teleferico baixo cruzando por cima da pista
    // vila esquimo colada na pista (clareira dos pinguins): iglus, varais de peixe, caiaques, buracos de pesca, trenos com caes
    eskimoVillage: { from: 0.555, to: 0.63, count: 14 },
    // focas na beira do lago, raposas e alces na floresta de pinheiros
    extra: [
      { sp: 'seal', from: 0.155, to: 0.205, count: 12, d0: 1, d1: 7, walkR: 0.6 },
      { sp: 'fox', from: 0.39, to: 0.46, count: 7, d0: 2, d1: 12, walkR: 3 },
      { sp: 'moose', from: 0.39, to: 0.46, count: 5, d0: 7, d1: 18, walkR: 1.2 },
    ],
    people: [
      { crowd: true, from: 0.3, to: 0.5, count: 20, outfit: 'skier', d0: 2, d1: 10 }, // 0.6.7: mais esquiadores e turistas
      { from: 0.7, to: 0.8, count: 16, outfit: 'snowboarder', d0: 2, d1: 9 },
      { crowd: true, from: 0.0, to: 0.05, count: 14, outfit: 'tourist', d0: 2, d1: 9 },
      { from: 0.045, to: 0.135, count: 18, outfit: 'skier', d0: 1.5, d1: 10 },
      { crowd: true, from: 0.555, to: 0.63, count: 16, outfit: 'eskimo', d0: 1.5, d1: 9 },
      { from: 0.225, to: 0.29, count: 10, outfit: 'tourist', d0: 3, d1: 12 },
      { from: 0.915, to: 0.96, count: 8, outfit: 'eskimo', d0: 2, d1: 9 },
      { from: 0.155, to: 0.205, count: 12, outfit: 'skater', d0: 1, d1: 7, walkR: 3 }, // patinadores no lago congelado
      { from: 0.16, to: 0.2, count: 6, outfit: 'fisher', d0: 4, d1: 10 }, // pescadores nos buracos do gelo
      { from: 0.045, to: 0.135, count: 10, outfit: 'snowboarder', d0: 2, d1: 10 },
    ],
    chalets: [
      { at: 0.012, lat: -27 },
      { at: 0.035, lat: 28 },
      { at: 0.058, lat: -26 },
    ],
    slalom: [{ from: 0.913, to: 0.982, count: 14 }],
    camps: [
      { at: 0.08, lat: -26 },
      { at: 0.93, lat: 26 },
    ],
  },
  terrain: {
    box: [-1200, -1720, 1060, 1120],
    cell: 5.5,
    reach: 65,
    noise: 3.5,
    rolling: { amp: 6, scale: 210 },
    rivers: [
      { points: [[640, -420], [660, -150], [665, 100], [640, 320], [580, 520]].map(scPt), width: 220, bank: 40, depth: 3 },
      { points: [[-560, -300], [-610, 0], [-640, 280], [-660, 560], [-720, 900], [-800, 1300]].map(scPt), width: 34, bank: 15, depth: 3 },
    ],
    peaks: [
      { x: -890, z: -410, h: 120, r1: 360, power: 1.1, spire: 40, spireH: 15 },
      { x: -780, z: -925, h: 105, r1: 300, power: 1.2, spire: 32, spireH: 12 },
      { x: -335, z: -1590, h: 115, r1: 340, power: 1.1, spire: 36, spireH: 14 },
      { x: 260, z: -1480, h: 90, r1: 290, power: 1.2 },
      { x: 665, z: -890, h: 90, r1: 290, power: 1.2, spire: 28, spireH: 10 },
      { x: 815, z: -220, h: 80, plateau: 60, r1: 250, power: 1.3 },
      { x: 405, z: 890, h: 72, r1: 240, power: 1.2 },
      { x: -185, z: 1000, h: 64, r1: 225, power: 1.2 },
      { x: -320, z: 280, h: 14, plateau: 74, r1: 165, power: 0.6 },
      { x: -650, z: 180, h: 14, plateau: 82, r1: 195, power: 0.6 },
    ],
    zones: [{ from: 0.8, to: 0.97, mode: 'ridge', slope: 0.6 }],
  },
  // geiseres funcionais no meio da planicie das fontes termais: borbulham e jorram para cima jogando os carros para o alto
  geysers: [
    { at: 0.232, d: -7, offset: 0 },
    { at: 0.247, d: 8, offset: 2.3 },
    { at: 0.262, d: 0, offset: 4.6 },
    { at: 0.277, d: -9, offset: 1.2 },
  ],
  // AVALANCHES na descida: ronco e neve caindo do morro; empurram e enterram (lento ~2 s), sem matar
  movers: [
    { kind: 'penguin', path: [[0.158, -17], [0.164, 16], [0.171, 19], [0.165, -18]], count: 10, spacing: 9, speed: 11, kick: 4, slow: 0.91 },
    { kind: 'reindeer', path: [[0.406, 20], [0.426, -16], [0.445, -20], [0.438, 20]], count: 7, spacing: 7, speed: 5, slow: 0.9, kick: 5 },
    { kind: 'sled', path: [[0.4, 17], [0.435, 18], [0.458, 17], [0.45, 27], [0.412, 26]], count: 6, spacing: 3, speed: 16, effect: 'none' },
    ...[0.75, 0.81, 0.86].map((at, i) => ({
      kind: 'snowball', path: [[at, i === 1 ? 42 : -42], [at + 0.004, i === 1 ? -42 : 42]],
      open: true, gap: 48, phase: i / 3, speed: 20, r: 2.2, effect: 'bury',
    })),
  ],
  hazards: [
    { kind: 'ice', from: 0.177, to: 0.193, d: [-16, 1], finalLap: true, safe: 9 },
    { kind: 'avalanche', from: 0.742, to: 0.762, d: [-26, 26], period: 17, warn: 2.4, active: 3.0, sweep: true, band: 12 },
    { kind: 'avalanche', from: 0.838, to: 0.852, d: [24, -24], period: 21, warn: 2.4, active: 3.0, sweep: true, band: 12 },
  ],
  breakables: [
    { from: 0.3, to: 0.5, count: 30, types: ['snowman', 'iceblock', 'lantern', 'smallcrate'], d0: 0.8, d1: 6 }, // 0.6.7
    { from: 0.045, to: 0.135, count: 34, types: ['snowman', 'iceblock', 'smallcrate', 'lantern'], d0: 0.8, d1: 6 },
    { from: 0.555, to: 0.63, count: 30, types: ['snowman', 'lantern', 'woodfence', 'woodsign', 'smallcrate'], d0: 0.8, d1: 5 },
    { from: 0.22, to: 0.29, count: 18, types: ['iceblock', 'snowman'], d0: 0.8, d1: 6 },
    { from: 0.71, to: 0.79, count: 20, types: ['iceblock', 'woodsign', 'snowman'], d0: 0.8, d1: 4 },
    { from: 0.915, to: 0.96, count: 18, types: ['snowman', 'iceblock', 'smallcrate'], d0: 0.8, d1: 6 },
  ],
  scenery: { trees: 480, rocks: 190, houses: 0 },
  theme: {
    kind: 'snow',
    sky: ['#4f78a6', '#a6c2dc', '#eef3f8'],
    fog: [0xd6e2ec, 160, 760],
    hemi: [0xe2eeff, 0x8a96a8, 1.15],
    sun: [0xffdcb4, 2.3, -120, 48, 70],
    exposure: 1.0,
  },
};

// ------------------------------------------------------------------ 2.0: estradas da estacao de esqui
// O tracado (neve aberta, lago, canion de seracs, ponte, geleira, gêiseres e avalanches) fica como estava: os testes cobrem ele.
// Por cima entram as estradas limpas pelo removedor de neve, retas, que a rota deixa: as quatro estao fechadas por um monte
// de neve com o removedor atolado, e a rota segue pela neve aberta (colonia de pinguins, termas, encosta das avalanches e descida
// final). Na vila alpina caem a torre do teleferico e o hotel da estacao; o desvio passa pelo estacionamento. Coordenadas de mundo; fracoes medidas em buildTrack.
const streets = [
  { name: 'Estrada do Lago', pts: [[109, -555], [433, -439]], hw: 8, surf: 'asphalt' },
  { name: 'Estrada das Termas', pts: [[480, 124], [327, 409]], hw: 8, surf: 'asphalt' },
  { name: 'Estrada da Encosta', pts: [[-558, -868], [-319, -1117]], hw: 8, surf: 'asphalt' },
  { name: 'Estrada da Vila', pts: [[-268, -752], [-207, -567]], hw: 8, surf: 'asphalt' },
];
const blocks = [
  { kind: 'snowbank', at: [231, -511], dir: [0.94, 0.34], hw: 8, arrow: 'R' }, // estrada do lago fechada: a rota contorna a colonia de pinguins
  { kind: 'snowbank', at: [422, 232], dir: [-0.47, 0.88], hw: 8, arrow: 'L' },
  { kind: 'snowbank', at: [-507, -921], dir: [0.69, -0.72], hw: 8, arrow: 'L' },
  { kind: 'snowbank', at: [-249, -694], dir: [0.31, 0.95], hw: 8, arrow: 'R' },
];
const route = [];
for (let i = 0; i < def.points.length; i++) {
  const [ax, az] = def.points[i], [bx, bz] = def.points[(i + 1) % def.points.length], S = def.scale;
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) * S / 5);
  for (let k = 0; k < n; k++) route.push([(ax + ((bx - ax) * k) / n) * S, (az + ((bz - az) * k) / n) * S]);
}
const decor = roadsideDecor({ streets, route, blocks, seed: 31, every: [40, 80], clear: 26, kinds: ['shed', 'shack', 'woodpile'] });
Object.assign(def, {
  streets, blocks, decor,
  signs: [ // curvas fechadas do canion e da descida
    { at: [-310, 607], dir: [-0.91, -0.41], arrow: 'R' },
    { at: [-291, 412], dir: [0.75, -0.66], arrow: 'L' },
    { at: [-55, -1064], dir: [0.7, 0.71], arrow: 'R' },
  ],
  objects: [...(def.objects || []), ...toMapUnits([...blockObjects(blocks), ...decorObjects(decor)], def.scale)],
  // 2.0: estrada de neve batida marcada na volta toda; sem estrada so onde a rota sai da estrada fechada e corta pela neve
  unmarked: [{ from: 0.0453, to: 0.1013 }, { from: 0.2157, to: 0.268 }, { from: 0.749, to: 0.805 }, { from: 0.9469, to: 0.9772 }],
  wallStyle: 'none', // sem cerca de pista: balizas e montes de neve na beira
  branches: [
    { from: 0.552, to: 0.605, bow: 30, hw: 7, botChance: 0, name: 'desvio da vila pelo estacionamento' }, // bots so entram com a estrutura no chao,
  ],
  // um desvio so: na neve aberta um segundo atalho espalhava os bots pela planicie (40 resgates contra 28 em 6 sementes)
  bigActions: [
    { kind: 'pylon', name: 'Torre do teleferico', from: 0.561, to: 0.564, branch: 0, side: -1, d: 10 },
    { kind: 'building', name: 'Hotel da estacao', from: 0.578, to: 0.583, branch: 0, side: -1, d: 14 },
  ],
});

export default def;
