// Farm Jump (compacta e viva): ~5,4 mil u (~2 min/volta), meio-dia de sol forte.
// Maior parte fora de estrada marcada: atravessa campo de girassóis derrubáveis, pasto largo com galinhas ragdoll,
// campo de flores silvestres, milharal alto com música de órgão, ponte estreita de tábuas sobre o açude e corredores
// apertados de feno (1-2 carros). Celeiro e estruturas ficam ao lado do terreiro (sem atravessar o celeiro).
const S = 2.25; // escala compacta (antes 3.1)
const SC = S / 3.1;
const scPt = (p) => [Math.round(p[0] * SC), Math.round(p[1] * SC)];

// estruturas solidas da fazenda ao lado da pista + slalom de tratores nas curvas fechadas (sem celeiro atravessavel)
const yard = [
  { type: 'barn', at: [0.598, -40] },
  { type: 'silo', at: [0.613, -36] },
  { type: 'silo', at: [0.619, -42] },
  { type: 'windmill', at: [0.553, -34] },
  { type: 'farmhouse', at: [0.575, 42] },
  { type: 'tractor', at: [0.6, 28], yaw: 0.5 },
  { type: 'tractor', at: [0.168, 36], yaw: -0.3 },
  // area de tratores ao redor das curvas fechadas (0.46..0.54 e 0.84..0.89)
  { type: 'tractor', at: [0.465, -24], yaw: 0.35 },
  { type: 'tractor', at: [0.482, 24], yaw: -0.4 },
  { type: 'tractor', at: [0.505, -25], yaw: 0.25 },
  { type: 'tractor', at: [0.525, 25], yaw: -0.55 },
  { type: 'tractor', at: [0.845, -24], yaw: 0.4 },
  { type: 'tractor', at: [0.872, 24], yaw: -0.35 },
];
// fardos de feno: barreiras nas curvas + corredor estreito quebravel
const bales = [];
const baleRow = (from, to, side, n) => { for (let i = 0; i < n; i++) bales.push({ type: 'hay', at: [from + ((to - from) * i) / Math.max(1, n - 1), side], inset: 1 }); };
baleRow(0.118, 0.134, 'L', 6);
baleRow(0.296, 0.326, 'L', 7);
baleRow(0.455, 0.485, 'L', 5); // corredor estreito de feno (lado esquerdo)
baleRow(0.455, 0.485, 'R', 5); // corredor estreito de feno (lado direito)
baleRow(0.656, 0.676, 'L', 6);
baleRow(0.885, 0.9, 'L', 5);
for (const [f, d] of [[0.59, -26], [0.592, -26], [0.594, -26], [0.606, 25], [0.608, 25], [0.562, 27]]) bales.push({ type: 'hay', at: [f, d] });

export default {
  id: 'farm',
  name: 'Farm Jump',
  scale: S,
  halfWidth: 14,
  verge: 1.5,
  boundary: 'wall',
  baseSurface: 2,
  openLand: true,
  wallStyle: 'none',
  points: [
    [-60, -160], [20, -160], [100, -160], [180, -160], [245, -152], [288, -118], [300, -60], [300, 0],
    [300, 60], [300, 120], [290, 190], [250, 245], [180, 270], [110, 272], [40, 272], [-30, 272],
    [-100, 272], [-160, 262], [-200, 225], [-200, 172], [-160, 134], [-100, 130], [-40, 130], [20, 130],
    [70, 115], [100, 72], [85, 22], [30, 0], [-35, 15], [-90, -10], [-135, -22], [-185, -5],
    [-232, 12], [-275, -10], [-292, -60], [-282, -112], [-240, -150], [-170, -162], [-110, -161],
  ],
  surfaces: [
    { from: 0.55, to: 0.635, type: 3 }, // terreiro de cascalho
    { from: 0.87, to: 0.94, type: 3 }, // cascalho no morro oeste
  ],
  // maior parte da fazenda sem estrada marcada: girassois, pasto com galinhas, flores silvestres e milharal
  unmarked: [
    { from: 0.095, to: 0.355 },
    { from: 0.425, to: 0.545 },
    { from: 0.64, to: 0.865 },
  ],
  bridges: [{ from: 0.401, to: 0.418 }], // ponte estreita de madeira sobre o acude
  hills: [
    { from: 0.075, to: 0.075, height: 3.4, rise: 18, fall: 0, rails: true }, // rampa 1
    { from: 0.126, to: 0.14, height: 4.5, rise: 50, fall: 50, rails: false },
    { from: 0.205, to: 0.205, height: 3.4, rise: 18, fall: 0, rails: true }, // rampa 2
    { from: 0.262, to: 0.276, height: 6, rise: 58, fall: 58, rails: false },
    { from: 0.365, to: 0.365, height: 3.4, rise: 18, fall: 0, rails: true }, // rampa 3
    { from: 0.47, to: 0.478, height: 3.5, rise: 42, fall: 42, rails: false },
    { from: 0.585, to: 0.585, height: 3.4, rise: 18, fall: 0, rails: true }, // rampa 4
    { from: 0.662, to: 0.69, height: 7, rise: 65, fall: 65, rails: false },
    { from: 0.8, to: 0.82, height: 7.5, rise: 72, fall: 65, rails: false },
    { from: 0.905, to: 0.912, height: 4.5, rise: 50, fall: 50, rails: false },
  ],
  // variedade forte de largura: pastos/campos bem largos (24-26 u) + gargalos estreitos (6.5-7.5 u)
  widths: [
    { from: 0.10, to: 0.19, hw: 24 }, // campo largo de girassois
    { from: 0.22, to: 0.34, hw: 26 }, // pasto aberto com vacas/porcos + trigo
    { from: 0.401, to: 0.418, hw: 7.5 }, // ponte estreita sobre o acude (1-2 carros)
    { from: 0.45, to: 0.49, hw: 6.5 }, // corredor estreito de fardos de feno (1-2 carros)
    { from: 0.635, to: 0.685, hw: 24 }, // plantio de flores enfileiradas em terra molhada
    { from: 0.69, to: 0.84, hw: 24 }, // milharal longo e aberto
    { from: 0.845, to: 0.88, hw: 8.5 }, // estreitamento nos tratores
  ],
  boxGroups: [0.035, 0.115, 0.175, 0.25, 0.33, 0.445, 0.53, 0.63, 0.705, 0.785, 0.86, 0.94],
  objects: [...yard, ...bales],
  scenery: { trees: 380, rocks: 55, houses: 0 },
  living: {
    sunflowers: [{ from: 0.10, to: 0.19, extra: 16, gap: 2.3 }], // campo bem denso de girassois apontados para o sol
    // pastos lotados: vacas, porcos e ovelhas no meio do caminho
    pasture: [
      { from: 0.205, to: 0.29, cows: 70, pigs: 80, sheep: 80 },
      { from: 0.49, to: 0.545, cows: 18, pigs: 26, sheep: 36 },
      { from: 0.555, to: 0.63, cows: 10, pigs: 22, sheep: 18 },
    ],
    wheat: [{ from: 0.285, to: 0.355, extra: 10 }], // plantacao de trigo dourado sem cercas
    flowerFarm: [{ from: 0.635, to: 0.685, extra: 8, along: 0.55 }], // plantio de flores: fileiras densas em terra molhada
    chickens: [
      { from: 0.035, to: 0.075, count: 24 },
      { from: 0.205, to: 0.29, count: 90 },
      { from: 0.49, to: 0.545, count: 50 },
      { from: 0.555, to: 0.635, count: 60 },
    ],
    scarecrows: [
      { from: 0.11, to: 0.19, count: 4 },
      { from: 0.29, to: 0.35, count: 4 },
    ],
    // fazendeiros e visitantes na beira da pista (pulam quando os carros passam)
    people: [
      { from: 0.3, to: 0.48, count: 16, outfit: 'farmer', d0: 2, d1: 9 }, // 0.6.7: mais gente na roca
      { crowd: true, from: 0.7, to: 0.8, count: 16, outfit: 'tourist', d0: 2, d1: 8 },
      { crowd: true, from: 0.02, to: 0.1, count: 16, outfit: 'townsfolk', d0: 2, d1: 8 },
      { from: 0.49, to: 0.54, count: 18, outfit: 'farmer' },
      { from: 0.96, to: 0.06, count: 14, outfit: 'farmer', d0: 2, d1: 9 },
      { from: 0.11, to: 0.19, count: 8, outfit: 'farmer', d0: 2, d1: 8 },
      { from: 0.205, to: 0.29, count: 8, outfit: 'farmer', d0: 3, d1: 10 },
      { crowd: true, from: 0.635, to: 0.685, count: 10, outfit: 'tourist', d0: 2, d1: 8 },
      { from: 0.82, to: 0.93, count: 10, outfit: 'townsfolk', d0: 2, d1: 9 },
    ],
  },
  breakables: [
    { from: 0.7, to: 0.82, count: 30, types: ['haybale', 'smallcrate', 'tires', 'woodfence'], d0: 0.8, d1: 6 }, // 0.6.7
    { from: 0.18, to: 0.63, count: 45, types: ['smallcrate', 'pot', 'tires'], d0: 0.8, d1: 5 },
    { from: 0.96, to: 0.06, count: 30, types: ['woodfence', 'mailbox', 'smallcrate', 'tires', 'pot'], d0: 0.8, d1: 5 },
    { from: 0.10, to: 0.19, count: 18, types: ['woodfence', 'woodsign', 'smallcrate'], d0: 0.8, d1: 4 },
    { from: 0.29, to: 0.48, count: 30, types: ['woodfence', 'smallcrate', 'tires', 'woodsign', 'mailbox'], d0: 0.8, d1: 6 },
    { from: 0.635, to: 0.685, count: 16, types: ['pot', 'smallcrate', 'woodsign'], d0: 0.8, d1: 4 },
    { from: 0.82, to: 0.95, count: 30, types: ['woodfence', 'smallcrate', 'tires', 'trashcan', 'mailbox'], d0: 0.8, d1: 6 },
  ],
  terrain: {
    box: [-1100, -840, 1140, 1060],
    cell: 5.5,
    reach: 72,
    noise: 2,
    rolling: { amp: 5, scale: 230 },
    zones: [{ from: 0, to: 1, mode: 'hill', slope: 0.3 }],
    rivers: [
      { points: [[30, 770], [80, 760]].map(scPt), width: 74, bank: 20, depth: 2.6 },
      { points: [[180, 610], [130, 680], [95, 760], [70, 800]].map(scPt), width: 34, bank: 18, depth: 2.4 },
      { points: [[40, 890], [30, 960], [90, 1060], [60, 1180], [120, 1320], [100, 1450]].map(scPt), width: 22, bank: 12, depth: 2 },
    ],
  },
  farm: {
    cornfield: { from: 0.7, to: 0.81, width: 58 }, // encurtado: cada passagem cabe com folga na faixa (cornfield.mp3, ~84 s), sem repetir
    fields: [],
  },
  theme: {
    kind: 'farm',
    // meio-dia: ceu azul limpo, sol alto e branco, sombras curtas
    sky: ['#2f79d0', '#79b6ec', '#dcefff'],
    fog: [0xcfe4f4, 300, 1500],
    hemi: [0xeaf4ff, 0x6f8f4a, 1.2],
    sun: [0xfff4e2, 3.1, -28, 135, 22],
    exposure: 1.0,
  },
};
