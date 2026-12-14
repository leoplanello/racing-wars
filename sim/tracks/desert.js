// Death Mountain: desfiladeiro vermelho, planalto de cascalho, ponte de corda sobre ravina seca,
// canon estreito, arco natural, mina abandonada com dinamite e cidade fantasma.
import { SURF } from '../track.js';

const points = [
  [20, 540],    // 0  largada/chegada na rua principal (Death Mountain Saloon)
  [270, 540],   // 1  saida da cidade fantasma (reta leste)
  [490, 500],   // 2  inicio do planalto aberto de cascalho
  [650, 350],   // 3  curva larga para o norte
  [660, 150],   // 4  inicio da reta norte do planalto
  [660, -150],  // 5  fim da reta norte (rampa 1 no meio)
  [580, -370],  // 6  subida rumo a crista da montanha
  [410, -520],  // 7  plato alto da serra vermelha
  [180, -560],  // 8  grampo aberto no cume
  [20, -410],   // 9  S sobre o abismo (desmoronamento 1 na parede)
  [-170, -550], // 10 curva alta oeste
  [-410, -510], // 11 descida rapida rumo ao desfiladeiro seco
  [-590, -360], // 12 entrada da reta sul do desfiladeiro
  [-640, -180], // 13 cabeceira da ponte de corda
  [-640, 20],   // 14 ponte de corda reta sobre o desfiladeiro seco
  [-640, 220],  // 15 arco natural de pedra logo depois da ponte
  [-520, 370],  // 16 entrada do canon estreito
  [-380, 220],  // 17 serpente no canon estreito (parede dos dois lados)
  [-240, 120],  // 18 saida do canon / entrada reta da mina
  [0, 120],     // 19 tunel da mina abandonada (reta leste)
  [240, 120],   // 20 patio da mina com caixas de dinamite e carrinhos
  [350, 240],   // 21 curva larga para planicie dos coiotes
  [170, 340],   // 22 inicio da reta oeste da planicie
  [-130, 340],  // 23 fim da reta oeste (rampa 2 no meio)
  [-310, 440],  // 24 retorno amplo para a cidade fantasma
  [-220, 540],  // 25 alinhamento reto atras da grade de largada
];

// alturas alinhadas aos pontos de controle (26 indices)
const profile = [
  [0, 0], [3, 0], [5, 4], [7, 18], [9, 22], [11, 14], [12, 6],
  [13, 2], [15, 3], [16, 5], [18, 3], [20, 1], [21, 0], [25, 0],
];

// zonas de relevo ao redor da estrada (cut no canon, encosta aberta nos abismos)
const zones = [
  { from: 0.0, to: 0.24, mode: 'hill', slope: 0.55 },
  { from: 0.25, to: 0.49, mode: 'ridge', slope: 0.7 },
  { from: 0.58, to: 0.78, mode: 'cut', slope: 1.0 },
  { from: 0.79, to: 1.0, mode: 'hill', slope: 0.5 },
];

// picos vermelhos e mesas planas fora do corredor da pista
const peaks = [
  { x: 160, z: -740, r1: 240, h: 68, power: 1.15, plateau: 75 }, // grande mesa norte
  { x: -500, z: -700, r1: 200, h: 58, power: 1.2, plateau: 55 }, // pinaculo noroeste
  { x: 640, z: -580, r1: 210, h: 54, power: 1.25, plateau: 50 }, // torrao nordeste
  { x: 460, z: -220, r1: 120, h: 38, power: 1.3 },               // butte interno
  { x: -120, z: -180, r1: 150, h: 44, power: 1.2, plateau: 40 }, // mesa central do canon
  { x: -340, z: -80, r1: 120, h: 42, power: 1.25 },              // paredao do canon oeste
  { x: 860, z: 100, r1: 230, h: 56, power: 1.2, plateau: 70 },   // serra leste fora da pista
  { x: -860, z: 120, r1: 220, h: 62, power: 1.2, plateau: 60 },  // serra oeste alem da ravina
  { x: 520, z: 700, r1: 210, h: 48, power: 1.25, plateau: 55 },  // formacao sul-leste
];

// cidade fantasma (largada), patio da mina e destrocos do deserto (todos fora da faixa da pista)
const objs = [
  // cidade fantasma (rua principal ~0.945..0.055, hw=22 -> borda ~25 u)
  { type: 'saloon', at: [0.008, 31], yaw: 0, onTerrain: true },
  { type: 'saloon', at: [0.032, -31], yaw: 0, onTerrain: true },
  { type: 'watertower', at: [0.972, -30], onTerrain: true },
  { type: 'windpump', at: [0.044, 30], onTerrain: true },
  { type: 'barrel', at: [0.985, 22] },
  { type: 'barrel', at: [0.992, 22] },
  { type: 'crate', at: [0.022, 23] },
  { type: 'skull', at: [0.06, -22] },
  { type: 'skull', at: [0.14, 26] },
  { type: 'skull', at: [0.89, -24] },
  // mina abandonada e dinamites em cadeia (patio reto 0.748..0.778, hw=11.5 -> borda ~14.5 u)
  { type: 'minecart', at: [0.715, 11.5], yaw: 0.04 },
  { type: 'minecart', at: [0.752, -11.5], yaw: -0.04 },
  { type: 'minecart', at: [0.774, 12], yaw: 0.08 },
  { type: 'dynamite', at: [0.750, 9.8] },
  { type: 'dynamite', at: [0.758, 10.1] },
  { type: 'dynamite', at: [0.766, 9.8] },
  { type: 'dynamite', at: [0.756, -9.8] },
  { type: 'dynamite', at: [0.764, -9.6] },
  { type: 'crate', at: [0.770, 11.2] },
  { type: 'barrel', at: [0.748, -11.8] },
  { type: 'watertower', at: [0.785, -24], onTerrain: true },
];

export default {
  id: 'desert',
  name: 'Death Mountain',
  scale: 1,
  halfWidth: 10.5,
  verge: 3,
  openLand: true,
  bridgeWater: false, // desfiladeiro seco sob a ponte de corda (sem agua; queda = precipicio)
  bridgeWalls: false, // ponte de corda sem guarda-corpo
  bridgeDepth: -26,
  bridgeCeiling: 9,
  riverHalf: 34,
  baseSurface: SURF.DIRT,
  points,
  profile,
  boxGroups: [0.05, 0.22, 0.40, 0.59, 0.75, 0.89],
  laps: 3,
  wallStyle: 'none',
  scenery: { trees: 0, rocks: 120, houses: 0 }, // cactos ficam em living.cacti; so rochas e props do deserto
  objects: objs,
  widths: [
    { from: 0.945, to: 0.055, hw: 22, blend: 45 }, // rua larga da cidade fantasma
    { from: 0.085, to: 0.235, hw: 24, blend: 55 }, // planalto largo de cascalho
    { from: 0.524, to: 0.568, hw: 6.8, blend: 35 }, // gargalo da ponte de corda
    { from: 0.610, to: 0.688, hw: 6.6, blend: 35 }, // canon estreito entre paredoes
    { from: 0.818, to: 0.922, hw: 22, blend: 50 }, // planicie ampla do retorno
  ],
  surfaces: [
    { from: 0.080, to: 0.245, type: SURF.GRAVEL }, // cascalho solto no planalto
    { from: 0.290, to: 0.500, type: SURF.GRAVEL }, // cascalho na serra
    { from: 0.575, to: 0.695, type: SURF.SAND },   // areia vermelha no canon
    { from: 0.800, to: 0.935, type: SURF.GRAVEL }, // cascalho na planicie final
  ],
  // > 60% sem marcacao de pista (~74%)
  unmarked: [
    { from: 0.060, to: 0.525 }, // 46.5% (planalto + serra)
    { from: 0.568, to: 0.608 }, // 4.0% (arco natural)
    { from: 0.692, to: 0.940 }, // 24.8% (mina + planicie)
  ],
  bridges: [{ from: 0.530, to: 0.562, surface: SURF.WOOD }],
  hills: [
    // rampa 1: reta norte do planalto [0.1554..0.2073] (larga, reta antes e depois)
    { from: 0.172, to: 0.183, height: 3.4, rise: 22, fall: 0, rails: false, add: true },
    // rampa 2: reta oeste da planicie [0.8447..0.8967]
    { from: 0.862, to: 0.873, height: 3.6, rise: 22, fall: 0, rails: false, add: true },
  ],
  chasms: [
    // abismo lateral aberto na subida da montanha (fora da parede direita)
    { from: 0.285, to: 0.485, side: -1, width: 70, gap: 1.5 },
    // desfiladeiro seco dos dois lados sob a ponte de corda
    { from: 0.530, to: 0.562, side: 0, width: 34, gap: 0.5 },
  ],
  solidWalls: [
    { from: 0.275, to: 0.495, side: 1 }, // encosta rochosa na direita da serra
    { from: 0.610, to: 0.688, side: 0 }, // paredoes nos dois lados do canon estreito
  ],
  hazards: [
    // desmoronamento 1 na serra (sai da parede direita para a faixa direita/central, esquerda fica livre)
    { kind: 'rock', from: 0.340, to: 0.365, d: [10, -2], period: 13, warn: 1.6, active: 2.3, stones: 4, safe: -6.5 },
    // desmoronamento 2 na entrada reta da mina (pedras rolam da esquerda, direita fica livre)
    { kind: 'rock', from: 0.698, to: 0.716, d: [-9.5, 3.5], period: 14, warn: 1.6, active: 2.3, stones: 4, safe: 6.5 },
  ],
  dustDevils: [
    { from: 0.105, to: 0.140, d: -5, ampS: 38, ampD: 12, r: 9.5, force: 22, spin: 2.2 },
    { from: 0.200, to: 0.232, d: 6, ampS: 30, ampD: 12, r: 9.0, force: 20, spin: -2.1 },
    { from: 0.825, to: 0.855, d: -2, ampS: 30, ampD: 11, r: 9.0, force: 21, spin: 2.0 },
  ],
  arch: { at: 0.580 },
  mineTunnel: { from: 0.722, to: 0.748 },
  living: {
    cacti: [
      { from: 0.085, to: 0.240, count: 42 },
      { from: 0.805, to: 0.925, count: 36 },
    ],
    tumbleweeds: [
      { from: 0.100, to: 0.235, count: 6 },
      { from: 0.820, to: 0.915, count: 5 },
    ],
    coyotes: [{ from: 0.810, to: 0.920, count: 7 }],
    lizards: [{ from: 0.575, to: 0.688, count: 10 }],
    vultures: [{ from: 0.290, to: 0.520, count: 6 }, { from: 0.800, to: 0.930, count: 5 }],
    horses: [{ from: 0.830, to: 0.905, side: 1, count: 5 }],
  },
  terrain: {
    box: [-980, -860, 980, 860],
    cell: 8,
    reach: 80,
    noise: 5,
    noWater: true,
    rolling: { scale: 160, amp: 8 },
    peaks,
    zones,
  },
  theme: {
    kind: 'desert',
    sky: ['#38649e', '#e59a62', '#f7cda0'],
    fog: [0xe6a876, 260, 1350],
    hemi: [0xffe4c2, 0x6b3a22, 1.05],
    sun: [0xffdfa8, 2.75, 130, 105, 70],
    exposure: 1.06,
  },
};
