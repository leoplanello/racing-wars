// Farm Jump: estrada de terra batida entre plantacoes, ~3,3 min por volta (~7,4 mil u), fim de tarde.
// Volta horaria. Reta de largada ao norte com a 1a rampa; curva nordeste por cima de um morro; reta leste com a 2a rampa;
// reta sul com a 3a rampa e a PONTE de madeira sobre o acude; volta pelo oeste e entra no miolo da fazenda: reta do
// TERREIRO (cascalho) com a 4a rampa passando entre o celeiro, os silos, o moinho e a casa; grampo no morro, retorno pelo
// meio das lavouras (atravessando o MILHARAL alto, que os carros derrubam) e cascalho no morro oeste ate a largada. As rampas de salto ficam sempre em reta.
// Lavouras (milho, trigo, girassol, terra arada, pasto) sao retangulos fixos (`farm.fields`, coordenadas do mundo): a
// simulacao nao poe arvores nem pedras dentro delas (`keepOut`) e o render (public/host/render/farm.js) desenha as plantas.
const S = 3.1; // escala dos pontos

// estruturas solidas da fazenda: posicao na pista [fracao, deslocamento] (negativo = esquerda); o render desenha o modelo
const yard = [
  { type: 'barn', at: [0.598, -50] },
  { type: 'silo', at: [0.6115, -44] },
  { type: 'silo', at: [0.616, -50] },
  { type: 'windmill', at: [0.553, -40] },
  { type: 'farmhouse', at: [0.575, 52] },
  { type: 'tractor', at: [0.6, 34], yaw: 0.5 },
  { type: 'tractor', at: [0.168, 40], yaw: -0.3 },
];
// fardos de feno: barreiras do lado de fora das curvas (na berma: quebram ao toque) e pilhas no terreiro
const bales = [];
const baleRow = (from, to, side, n) => { for (let i = 0; i < n; i++) bales.push({ type: 'hay', at: [from + ((to - from) * i) / Math.max(1, n - 1), side], inset: 1 }); };
baleRow(0.118, 0.134, 'L', 7); // curva nordeste
baleRow(0.296, 0.326, 'L', 9); // curva sudeste
baleRow(0.488, 0.504, 'L', 6); // curva sudoeste
baleRow(0.656, 0.676, 'L', 7); // grampo do morro
baleRow(0.885, 0.9, 'L', 6); // curva noroeste
for (const [f, d] of [[0.59, -32], [0.5915, -32], [0.593, -32], [0.5915, -35], [0.606, 30], [0.6075, 30], [0.62, -34], [0.5625, 34], [0.564, 34]]) bales.push({ type: 'hay', at: [f, d] });

export default {
  id: 'farm',
  name: 'Farm Jump',
  scale: S,
  halfWidth: 14,
  verge: 1.5,
  boundary: 'wall',
  baseSurface: 2, // terra batida
  openLand: true, // da para sair da estrada e cortar pelas lavouras (muro solido so na ponte)
  wallStyle: 'none', // sem grade na beira: a cerca de madeira fica no pasto, a alguns metros (render)
  points: [
    [-60, -160], [20, -160], [100, -160], [180, -160], [245, -152], [288, -118], [300, -60], [300, 0],
    [300, 60], [300, 120], [290, 190], [250, 245], [180, 270], [110, 272], [40, 272], [-30, 272],
    [-100, 272], [-160, 262], [-200, 225], [-200, 172], [-160, 134], [-100, 130], [-40, 130], [20, 130],
    [70, 115], [100, 72], [85, 22], [30, 0], [-35, 15], [-90, -10], [-135, -22], [-185, -5],
    [-232, 12], [-275, -10], [-292, -60], [-282, -112], [-240, -150], [-170, -162], [-110, -161],
  ],
  surfaces: [
    { from: 0.545, to: 0.64, type: 3 }, // terreiro de cascalho
    { from: 0.855, to: 0.95, type: 3 }, // cascalho no morro oeste
  ],
  bridges: [{ from: 0.401, to: 0.418 }], // ponte de madeira sobre o acude
  hills: [
    { from: 0.075, to: 0.075, height: 3.6, rise: 20, fall: 0, rails: true }, // rampa 1 (reta de largada)
    { from: 0.126, to: 0.14, height: 5, rise: 60, fall: 60, rails: false }, // morro da curva nordeste
    { from: 0.205, to: 0.205, height: 3.6, rise: 20, fall: 0, rails: true }, // rampa 2 (reta leste)
    { from: 0.262, to: 0.276, height: 7, rise: 70, fall: 70, rails: false }, // lombada leste
    { from: 0.365, to: 0.365, height: 3.6, rise: 20, fall: 0, rails: true }, // rampa 3 (reta sul, antes da ponte)
    { from: 0.47, to: 0.478, height: 4, rise: 50, fall: 50, rails: false },
    { from: 0.585, to: 0.585, height: 3.6, rise: 20, fall: 0, rails: true }, // rampa 4 (terreiro)
    { from: 0.662, to: 0.69, height: 8, rise: 80, fall: 80, rails: false }, // morro do grampo
    { from: 0.8, to: 0.82, height: 9, rise: 90, fall: 80, rails: false }, // morro oeste
    { from: 0.905, to: 0.912, height: 5, rise: 60, fall: 60, rails: false },
  ],
  boxGroups: [0.035, 0.112, 0.168, 0.24, 0.33, 0.45, 0.53, 0.63, 0.705, 0.785, 0.86, 0.94],
  objects: [...yard, ...bales],
  scenery: { trees: 520, rocks: 70, houses: 0 },
  terrain: {
    box: [-1500, -1150, 1550, 1450],
    cell: 6,
    reach: 90, // faixa plana larga ao redor da estrada (terreiro, lavouras); os morros ficam alem
    noise: 2,
    rolling: { amp: 5.5, scale: 300 },
    zones: [{ from: 0, to: 1, mode: 'hill', slope: 0.3 }], // morros da estrada com encosta suave (sem barranco)
    // corrego que desce do norte, enche o acude sob a ponte e segue para o sul
    rivers: [
      { points: [[30, 770], [80, 760]], width: 96, bank: 26, depth: 2.6 }, // o acude (ao norte da ponte)
      { points: [[180, 610], [130, 680], [95, 760], [70, 800]], width: 44, bank: 22, depth: 2.4 },
      { points: [[40, 890], [30, 960], [90, 1060], [60, 1180], [120, 1320], [100, 1450]], width: 26, bank: 14, depth: 2 },
    ],
  },
  farm: {
    // MILHARAL: a estrada atravessa um milharal alto (pes na pista e ate `width` u da linha central); os carros derrubam
    // cada pe ao passar (so visual, render/farm.js) e entra a musica de orgao (audio.js)
    cornfield: { from: 0.715, to: 0.775, width: 62 },
    // lavouras: {x, z, w, d, yaw, crop: corn|wheat|sunflower|plowed|pasture} (coordenadas do mundo; preenchido abaixo)
    fields: [],
  },
  theme: {
    kind: 'farm',
    sky: ['#4a64a0', '#e9a467', '#ffdca6'], // fim de tarde: azul la em cima, laranja e dourado no horizonte
    fog: [0xe8c49c, 260, 1400],
    hemi: [0xffd9b0, 0x5f5236, 1.0],
    sun: [0xffb877, 2.8, -95, 62, 55], // sol baixo a oeste: sombras compridas
    exposure: 1.05,
  },
};
