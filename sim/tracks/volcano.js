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
  [-240, 120],  // 18 entrada reta do tubo de lava
  [10, 120],    // 19 saida do tubo de lava para rampa da cratera
  [240, 120],   // 20 aterrissagem da rampa da cratera
  [350, 240],   // 21 curva larga de retorno
  [170, 340],   // 22 reta das salamandras e cabras de montanha
  [-130, 340],  // 23 fim da reta oeste
  [-310, 440],  // 24 retorno para a estacao
  [-220, 540],  // 25 alinhamento reto atras da grade
];

const profile = [
  [0, 0], [3, 0], [5, 4], [7, 17], [9, 21], [11, 14], [12, 5],
  [13, 2.4], [15, 2.4], [16, 4], [18, 3], [21, 0], [25, 0],
];

const zones = [
  { from: 0.0, to: 0.24, mode: 'hill', slope: 0.55 },
  { from: 0.25, to: 0.50, mode: 'ridge', slope: 0.72 },
  { from: 0.58, to: 0.78, mode: 'cut', slope: 0.85 },
  { from: 0.79, to: 1.0, mode: 'hill', slope: 0.5 },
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
  { type: 'basalt', at: [0.605, 8.5] },
  { type: 'basalt', at: [0.612, -9.0] },
  { type: 'basalt', at: [0.619, 4.5] },
  { type: 'basalt', at: [0.626, -5.0] },
  { type: 'basalt', at: [0.633, 9.0] },
  { type: 'basalt', at: [0.640, -8.5] },
  { type: 'basalt', at: [0.647, 10.5] },
  { type: 'basalt', at: [0.654, -10.5] },
  { type: 'basalt', at: [0.662, 9.5] },
  { type: 'basalt', at: [0.670, -9.5] },
  { type: 'basalt', at: [0.678, 9.2] },
  { type: 'basalt', at: [0.684, -9.2] },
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
  boxGroups: [0.05, 0.22, 0.40, 0.59, 0.74, 0.89],
  laps: 3,
  wallStyle: 'none',
  scenery: { trees: 0, rocks: 110, houses: 0 },
  objects: objs,
  widths: [
    { from: 0.945, to: 0.055, hw: 17, blend: 45 }, // reta da estacao vulcanologica
    { from: 0.075, to: 0.235, hw: 24, blend: 55 }, // planicie larga de cinzas
    { from: 0.520, to: 0.568, hw: 6.5, blend: 35 }, // ponte estreita de basalto sobre lava
    { from: 0.600, to: 0.650, hw: 16, blend: 40 }, // campo largo de slalom de basalto
    { from: 0.655, to: 0.690, hw: 6.8, blend: 30 }, // corredor estreito entre colunas de basalto
    { from: 0.820, to: 0.925, hw: 22, blend: 50 }, // planicie das cabras e salamandras
  ],
  surfaces: [
    { from: 0.070, to: 0.245, type: SURF.GRAVEL }, // cinza vulcanica e cascalho solto
    { from: 0.600, to: 0.755, type: SURF.STONE },  // lajes de basalto no campo e tubo
    { from: 0.805, to: 0.935, type: SURF.GRAVEL }, // cinza na reta de retorno
  ],
  // > 60% fora de estrada marcada (~75%)
  unmarked: [
    { from: 0.060, to: 0.520 },
    { from: 0.568, to: 0.655 },
    { from: 0.692, to: 0.942 },
  ],
  bridges: [{ from: 0.528, to: 0.560, surface: SURF.STONE }],
  hills: [
    // rampa 1: reta norte da planicie de cinzas (~0.155..0.207)
    { from: 0.172, to: 0.183, height: 3.5, rise: 22, fall: 0, rails: false, add: true },
    // rampa 2: rampa da cratera na saida do tubo de lava (reta leste ~0.695..0.778)
    { from: 0.742, to: 0.753, height: 4.0, rise: 22, fall: 0, rails: false, add: true },
  ],
  chasms: [
    // abismo da caldeira na serra
    { from: 0.290, to: 0.485, side: -1, width: 70, gap: 1.5 },
  ],
  solidWalls: [
    { from: 0.280, to: 0.495, side: 1 }, // paredao de obsidiana/basalto da caldeira
    { from: 0.658, to: 0.688, side: 0 }, // paredao do corredor estreito de basalto
  ],
  hazards: [
    // erupcao 1: jato + bombas deixando 3 pocas incandescentes na faixa direita da planicie de cinza
    { kind: 'lava', from: 0.110, to: 0.132, d: [-4, 18], period: 13, warn: 1.6, active: 2.1, pools: 3, safe: -13 },
    // lingua de lava que varre a pista na curva alta (vem do paredao direito e volta)
    { kind: 'lava', from: 0.345, to: 0.370, d: [10.5, -2.5], period: 12, warn: 1.7, active: 2.4, sweep: true, safe: -7 },
    // erupcao 2: planicie final das salamandras (lado esquerdo)
    { kind: 'lava', from: 0.855, to: 0.876, d: [-18, 2], period: 14, warn: 1.6, active: 2.1, pools: 3, safe: 11 },
  ],
  lavaTube: { from: 0.702, to: 0.735 },
  living: {
    burnedTrees: [
      { from: 0.275, to: 0.460, count: 34 },
      { from: 0.800, to: 0.910, count: 22 },
    ],
    fumaroles: [
      { from: 0.300, to: 0.440, count: 10 },
      { from: 0.820, to: 0.900, count: 7 },
    ],
    birds: [{ from: 0.100, to: 0.145, count: 7 }, { from: 0.840, to: 0.890, count: 6 }],
    goats: [{ from: 0.290, to: 0.470, side: 1, count: 8 }],
    salamanders: [{ from: 0.810, to: 0.920, count: 10 }],
  },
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
