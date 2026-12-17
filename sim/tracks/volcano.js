// Vulcao: rocha negra basaltica, cinza vulcanica, lago de lava incandescente sob ponte de basalto estreita sem guarda-corpo,
// erupcoes com bombas e pocas brilhantes, lingua de lava, colunas hexagonais, tubo de lava, rampa da cratera e estacao vulcanologica.
import { SURF } from '../track.js';

const points = [
  [20, 540],    // 0  largada/chegada junto a estacao vulcanologica
  [270, 540],   // 1  reta leste da estacao (jipe e equipamentos)
  [490, 500],   // 2  entrada na planicie larga de cinza
  [650, 340],   // 3  curva sul-leste da planicie
  [660, 140],   // 4  inicio da reta norte da planicie de cinza
  [660, -140],  // 5  fim da reta norte (rampa 1)
  [570, -370],  // 6  subida para a borda da caldeira
  [400, -520],  // 7  flanco alto (floresta queimada e fumarolas)
  [170, -560],  // 8  crista norte da caldeira (lingua de lava)
  [10, -420],   // 9  curva em S acima do abismo
  [-180, -550], // 10 curva alta oeste
  [-420, -500], // 11 descida rapida para o lago de lava
  [-590, -350], // 12 aproximacao da ponte de basalto
  [-640, -180], // 13 cabeceira norte da ponte de basalto
  [-640, 20],   // 14 ponte de basalto reta sem guarda-corpo sobre lava
  [-640, 210],  // 15 saida da ponte rumo ao campo de basalto
  [-530, 360],  // 16 entrada do campo de colunas hexagonais
  [-390, 230],  // 17 slalom de basalto e corredor estreito
  [-180, 345],  // 18 sai do corredor e passa POR BAIXO do viaduto (~0.647) rumo a reta das salamandras
  [140, 350],   // 19 reta das salamandras e cabras (rampa da cratera)
  [330, 280],   // 20 curva larga leste
  [320, 130],   // 21 desce para o sul (lingua de lava escorrendo pela esquerda)
  [90, 105],    // 22 entrada do tubo de lava (para oeste)
  [-210, 105],  // 23 saida do tubo de lava
  [-290, 150],  // 24 curva para o norte: rampa de terra do viaduto
  [-300, 330],  // 25 VIADUTO de basalto por cima do trecho 17-18 (~0.912)
  [-290, 470],  // 26 descida para a estacao
  [-180, 545],  // 27 alinhamento reto atras da grade
];

const profile = [
  [0, 0], [3, 0], [5, 4], [7, 17], [9, 21], [11, 14], [12, 5],
  [13, 2.4], [15, 2.4], [16, 4], [18, 3], [21, 0], [25, 0],
];

const zones = [
  { from: 0.0, to: 0.229, mode: 'hill', slope: 0.55 },
  { from: 0.239, to: 0.477, mode: 'ridge', slope: 0.72 },
  { from: 0.553, to: 0.632, mode: 'cut', slope: 0.85 },
  { from: 0.632, to: 0.82, mode: 'hill', slope: 0.5 },
  { from: 0.82, to: 0.876, mode: 'cut', slope: 0.85 },
  { from: 0.876, to: 1.0, mode: 'hill', slope: 0.5 },
];

const peaks = [
  { x: 160, z: -760, r1: 240, h: 86, power: 1.15, plateau: 60 },  // cone vulcanico norte
  { x: -500, z: -710, r1: 200, h: 66, power: 1.2, plateau: 40 },  // pico noroeste
  { x: 640, z: -590, r1: 210, h: 62, power: 1.25, plateau: 45 },  // macico nordeste
  { x: 460, z: -220, r1: 120, h: 40, power: 1.3 },                // agulha de obsidiana
  { x: -120, z: -180, r1: 150, h: 48, power: 1.2, plateau: 35 },  // caldeira interna
  { x: -340, z: -80, r1: 115, h: 44, power: 1.25 },
  { x: 860, z: 100, r1: 230, h: 64, power: 1.2, plateau: 55 },
  { x: -860, z: 120, r1: 220, h: 68, power: 1.2, plateau: 50 },
  { x: 520, z: 710, r1: 210, h: 52, power: 1.25, plateau: 45 },
];

const objs = [
  // estacao vulcanologica e jipe abandonado perto da largada (hw=16 -> borda 19 u)
  { type: 'volcStation', at: [0.015, 25], yaw: 0, onTerrain: true },
  { type: 'volcStation', at: [0.036, -24], yaw: 0, onTerrain: true },
  { type: 'jeep', at: [0.025, 21.5], yaw: 0.25 },
  { type: 'jeep', at: [0.985, -21], yaw: -0.2 },
  { type: 'crate', at: [0.008, 20.5] },
  { type: 'crate', at: [0.042, 20.5] },
  // campo de colunas hexagonais de basalto (slalom e corredores: alternando nos lados e longe da linha central em gargalos)
  { type: 'basalt', at: [0.577, 8.5] },
  { type: 'basalt', at: [0.584, -9.0] },
  { type: 'basalt', at: [0.591, 4.5] },
  { type: 'basalt', at: [0.597, -5.0] },
  { type: 'basalt', at: [0.604, 9.0] },
  { type: 'basalt', at: [0.611, -8.5] },
  { type: 'basalt', at: [0.632, 9.5] },
  { type: 'basalt', at: [0.639, -9.5] },
  { type: 'basalt', at: [0.653, -9.2] },
];

export default {
  id: 'volcano',
  name: 'Vulcão',
  scale: 1,
  halfWidth: 10.5,
  verge: 3,
  openLand: true,
  bridgeWalls: false, // ponte estreita de basalto sem guarda-corpo sobre lago de lava
  bridgeDeathCause: 'lava', // cair da ponte derrete na lava
  bridgeDepth: -2.8,
  bridgeCeiling: 8,
  riverHalf: 36,
  baseSurface: SURF.DIRT,
  points,
  profile,
  boxGroups: [0.048, 0.21, 0.38, 0.563, 0.70, 0.80],
  laps: 3,
  wallStyle: 'none',
  scenery: { trees: 0, rocks: 110, houses: 0 },
  objects: objs,
  widths: [
    { from: 0.945, to: 0.052, hw: 17, blend: 45 }, // reta da estacao vulcanologica
    { from: 0.072, to: 0.224, hw: 24, blend: 55 }, // planicie larga de cinzas
    { from: 0.496, to: 0.542, hw: 6.5, blend: 35 }, // ponte estreita de basalto sobre lava
    { from: 0.573, to: 0.620, hw: 16, blend: 40 }, // campo largo de slalom de basalto
    { from: 0.625, to: 0.658, hw: 6.8, blend: 30 }, // corredor estreito entre colunas de basalto
    { from: 0.668, to: 0.73, hw: 20, blend: 50 }, // planicie das cabras e salamandras
    { from: 0.902, to: 0.922, hw: 9, blend: 30 }, // viaduto de basalto
  ],
  surfaces: [
    { from: 0.067, to: 0.234, type: SURF.GRAVEL }, // cinza vulcanica e cascalho solto
    { from: 0.573, to: 0.660, type: SURF.STONE },  // lajes de basalto no campo e corredor
    { from: 0.824, to: 0.874, type: SURF.STONE },  // tubo de lava
    { from: 0.665, to: 0.73, type: SURF.GRAVEL }, // cinza na reta das salamandras
  ],
  // > 60% fora de estrada marcada
  unmarked: [
    { from: 0.057, to: 0.496 },
    { from: 0.542, to: 0.625 },
    { from: 0.632, to: 0.82 },
  ],
  bridges: [
    { from: 0.504, to: 0.534, surface: SURF.STONE },
    { from: 0.9055, to: 0.9185, overpass: true, surface: SURF.STONE }, // viaduto: a pista passa por cima do trecho 0.647
  ],
  hills: [
    // rampa 1: reta norte da planicie de cinzas
    { from: 0.164, to: 0.175, height: 3.5, rise: 22, fall: 0, rails: false, add: true },
    // rampa 2: rampa da cratera na reta das salamandras
    { from: 0.684, to: 0.694, height: 4.0, rise: 22, fall: 0, rails: false, add: true },
    // viaduto: aterro sobe 13 u, tabuleiro de basalto por cima do trecho anterior e desce
    { from: 0.9045, to: 0.9195, height: 13, rise: 120, fall: 120, rails: false },
  ],
  bridgeEndClear: 40,
  chasms: [
    // abismo da caldeira na serra
    { from: 0.277, to: 0.463, side: -1, width: 70, gap: 1.5 },
  ],
  solidWalls: [
    { from: 0.267, to: 0.472, side: 1 }, // paredao de obsidiana/basalto da caldeira
    { from: 0.628, to: 0.641, side: 0 }, // paredao do corredor estreito de basalto (termina antes do viaduto)
  ],
  hazards: [
    // erupcao 1: jato + bombas deixando 3 pocas incandescentes na faixa direita da planicie de cinza
    { kind: 'lava', from: 0.105, to: 0.126, d: [-4, 18], period: 13, warn: 1.6, active: 2.1, pools: 3, safe: -13 },
    // lingua de lava que varre a pista na curva alta (vem do paredao direito e volta)
    { kind: 'lava', from: 0.329, to: 0.353, d: [10.5, -2.5], period: 12, warn: 1.7, active: 2.4, sweep: true, safe: -7 },
    // LAVA ESCORRENDO pelo lado da pista: desce do paredao da caldeira e ocupa a faixa direita (quem passa queima)
    { kind: 'lava', from: 0.398, to: 0.438, d: [14, 3.5], period: 11, warn: 1.8, active: 3.4, sweep: true, safe: -5 },
    // LAVA ESCORRENDO pela esquerda na descida para o tubo
    { kind: 'lava', from: 0.788, to: 0.818, d: [-15, -3.5], period: 12, warn: 1.8, active: 3.4, sweep: true, safe: 5 },
    // erupcao 2: planicie das salamandras (lado esquerdo)
    { kind: 'lava', from: 0.703, to: 0.722, d: [-18, 2], period: 14, warn: 1.6, active: 2.1, pools: 3, safe: 11 },
  ],
  lavaTube: { from: 0.828, to: 0.87 },
  living: {
    burnedTrees: [
      { from: 0.262, to: 0.439, count: 34 },
      { from: 0.668, to: 0.735, count: 22 },
    ],
    fumaroles: [
      { from: 0.286, to: 0.420, count: 10 },
      { from: 0.668, to: 0.73, count: 7 },
    ],
    birds: [{ from: 0.095, to: 0.138, count: 7 }, { from: 0.725, to: 0.76, count: 6 }],
    goats: [{ from: 0.277, to: 0.448, side: 1, count: 8 }, { from: 0.67, to: 0.73, side: 1, count: 6 }],
    salamanders: [{ from: 0.668, to: 0.73, count: 12 }],
    people: [
      { from: 0.955, to: 0.05, count: 16, outfit: 'scientist', d0: 1.5, d1: 8 },
      { from: 0.085, to: 0.2, count: 8, outfit: 'scientist', d0: 3, d1: 12 },
      { from: 0.67, to: 0.73, count: 8, outfit: 'tourist', d0: 3, d1: 11 },
      { from: 0.93, to: 0.955, count: 6, outfit: 'camper', d0: 2, d1: 8 },
    ],
  },
  breakables: [
    { from: 0.955, to: 0.05, count: 34, types: ['smallcrate', 'tires', 'lantern', 'trashcan', 'woodsign'], d0: 0.3, d1: 5, road: 0.08 },
    { from: 0.07, to: 0.23, count: 30, types: ['smallcrate', 'woodsign', 'tires', 'lantern'], d0: 0.3, d1: 7, road: 0.1 },
    { from: 0.665, to: 0.78, count: 30, types: ['smallcrate', 'lantern', 'woodsign', 'tires'], d0: 0.3, d1: 7, road: 0.1 },
    { from: 0.876, to: 0.9, count: 8, types: ['woodsign', 'smallcrate'], d0: 0.3, d1: 4 },
  ],
  terrain: {
    box: [-980, -860, 980, 860],
    cell: 8,
    reach: 80,
    noise: 5,
    lavaLake: true, // lago de lava sob a ponte de basalto (mata com causa 'lava' e usa shader de magma)
    rolling: { scale: 160, amp: 8 },
    peaks,
    zones,
  },
  theme: {
    kind: 'volcano',
    sky: ['#1f1419', '#8f3018', '#e86a24'],
    fog: [0x6e2816, 230, 1220],
    hemi: [0xff9e66, 0x3b150e, 0.95],
    sun: [0xffbe80, 2.45, 110, 95, 65],
    exposure: 1.08,
  },
};
