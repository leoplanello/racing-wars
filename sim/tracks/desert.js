// Death Mountain: cidade de beira de estrada no estilo Rota 66 (largada), deserto aberto com areia fofa, cactos e
// redemoinhos que levantam o carro, VIADUTO de pedra (a pista passa por cima da estrada da mina), serra vermelha com
// abismo e desmoronamento, PONTE BAMBA de tabuas (2 carros) sobre a ravina, arco natural, CANION de paredoes altos,
// TUNEL dentro da montanha, patio da mina com dinamite, a estrada da mina passando POR BAIXO do viaduto, manada de
// cavalos selvagens atravessando a pista e a planicie dos cowboys, que cavalgam ao lado dos carros atirando.
import { SURF } from '../track.js';

const points = [
  [20, 560],    // 0  largada na rua principal da cidade (Rota 66)
  [300, 560],   // 1  saida leste da cidade
  [520, 500],   // 2  deserto aberto: areia fofa e cactos
  [650, 360],   // 3  curva para o norte (redemoinho)
  [665, 190],   // 4  rampa de subida do viaduto
  [665, 20],    // 5  VIADUTO de pedra por cima da estrada da mina
  [665, -150],  // 6  descida do viaduto
  [580, -370],  // 7  subida rumo a crista
  [410, -520],  // 8  plato alto da serra vermelha
  [180, -560],  // 9  grampo aberto no cume
  [20, -410],   // 10 S sobre o abismo (desmoronamento)
  [-170, -550], // 11 curva alta oeste
  [-410, -510], // 12 descida rapida para a ravina
  [-590, -360], // 13 entrada da reta da ravina
  [-640, -200], // 14 cabeceira da ponte bamba
  [-640, -40],  // 15 ponte bamba de tabuas (2 carros) sobre a ravina
  [-640, 120],  // 16 fim da ponte
  [-560, 280],  // 17 arco natural / entrada do canion alto
  [-420, 200],  // 18 serpente entre paredoes altos
  [-300, 60],   // 19 saida do canion
  [-160, 20],   // 20 boca do tunel na montanha
  [60, 20],     // 21 tunel dentro da montanha
  [260, 20],    // 22 patio da mina (dinamite, carrinhos)
  [470, 20],    // 23 reta para baixo do viaduto
  [860, 20],    // 24 passa SOB o viaduto (x = 665)
  [960, 200],   // 25 curva para o sul
  [900, 560],   // 26 reta da manada de cavalos selvagens
  [760, 760],   // 27 entrada da planicie dos cowboys
  [400, 800],   // 28 cowboys cavalgando dos dois lados
  [0, 800],     // 29
  [-360, 760],  // 30 acampamento
  [-480, 640],  // 31 retorno para a cidade
  [-260, 560],  // 32 alinhamento atras da grade de largada
];

// alturas por ponto de controle (o viaduto soma uma colina de 11 u sobre isso)
const profile = [
  [0, 0], [5, 0], [6, 3], [8, 18], [10, 22], [12, 14], [13, 6], [14, 2], [16, 2], [17, 0], [32, 0],
];

const zones = [
  { from: 0.0, to: 0.15, mode: 'hill', slope: 0.55 },
  { from: 0.16, to: 0.345, mode: 'ridge', slope: 0.7 },
  { from: 0.455, to: 0.555, mode: 'cut', slope: 1.0 },
  { from: 0.56, to: 1.0, mode: 'hill', slope: 0.5 },
];

const peaks = [
  { x: 160, z: -760, r1: 240, h: 68, power: 1.15, plateau: 75 }, // grande mesa norte
  { x: -500, z: -720, r1: 200, h: 58, power: 1.2, plateau: 55 }, // pinaculo noroeste
  { x: 660, z: -600, r1: 200, h: 54, power: 1.25, plateau: 50 }, // torrao nordeste
  { x: 860, z: -300, r1: 140, h: 48, power: 1.3 },               // butte leste do viaduto
  { x: 430, z: -220, r1: 110, h: 38, power: 1.3 },               // butte interno
  { x: -120, z: -200, r1: 140, h: 44, power: 1.2, plateau: 40 }, // mesa central norte
  { x: -40, z: 20, r1: 150, h: 48, power: 1.05, plateau: 60 },   // MONTANHA do tunel
  { x: -470, z: 230, r1: 120, h: 58, power: 0.9, plateau: 70 },  // paredoes do canion alto
  { x: -330, z: 110, r1: 110, h: 52, power: 0.9, plateau: 60 },
  { x: -880, z: 120, r1: 220, h: 62, power: 1.2, plateau: 60 },  // serra oeste alem da ravina
  { x: 250, z: 300, r1: 150, h: 45, power: 1.2, plateau: 50 },   // grande mesa no meio do circuito
  { x: -170, z: 340, r1: 110, h: 40, power: 1.25, plateau: 35 },
  { x: 1060, z: 520, r1: 160, h: 50, power: 1.2, plateau: 40 },  // serra leste da manada
  { x: 300, z: 1000, r1: 220, h: 52, power: 1.2, plateau: 60 },  // mesas ao sul dos cowboys
  { x: -300, z: 1000, r1: 200, h: 46, power: 1.25, plateau: 50 },
];

// cidade Rota 66 (largada), mina e destrocos (fora da faixa da pista; `ground` = assenta no relevo)
const objs = [
  // cidade: rua principal 0.955..0.035 (hw 14 -> borda ~17 u). d < 0 = lado norte, d > 0 = lado sul
  { type: 'gasstation', at: [0.008, -26], ground: true },
  { type: 'pump', at: [0.006, -19.2] },
  { type: 'pump', at: [0.011, -19.2] },
  { type: 'motel', at: [0.022, 24], ground: true },
  { type: 'diner', at: [0.982, 24], ground: true },
  { type: 'garage', at: [0.972, -24], ground: true },
  { type: 'saloon', at: [0.029, -24], ground: true },
  { type: 'watertower', at: [0.962, 26], ground: true },
  { type: 'windpump', at: [0.044, -26], ground: true },
  { type: 'oldcar', at: [0.003, 19.5], yaw: 0.3, ground: true },
  { type: 'oldcar', at: [0.016, -19.5], yaw: -0.2, ground: true },
  { type: 'oldcar', at: [0.978, -19.5], yaw: 2.8, ground: true },
  { type: 'oldcar', at: [0.989, 19.5], yaw: 0.1, ground: true },
  { type: 'neonsign', at: [0.014, 19], ground: true },
  { type: 'neonsign', at: [0.966, -19], ground: true },
  { type: 'skull', at: [0.06, -24] },
  { type: 'skull', at: [0.89, 22] },
  // mina abandonada e dinamites em cadeia (patio 0.555..0.60, hw 10.5)
  { type: 'minecart', at: [0.562, 12], yaw: 0.04 },
  { type: 'minecart', at: [0.574, -12], yaw: -0.04 },
  { type: 'minecart', at: [0.592, 12.5], yaw: 0.08 },
  { type: 'dynamite', at: [0.570, 10.2] },
  { type: 'dynamite', at: [0.578, 10.4] },
  { type: 'dynamite', at: [0.586, 10.2] },
  { type: 'dynamite', at: [0.576, -10.1] },
  { type: 'dynamite', at: [0.584, -10] },
  { type: 'crate', at: [0.589, 11.6] },
  { type: 'barrel', at: [0.566, -12.2] },
  { type: 'watertower', at: [0.598, -26], ground: true },
];

export default {
  id: 'desert',
  name: 'Death Mountain',
  scale: 1,
  halfWidth: 10.5,
  verge: 3,
  openLand: true,
  bridgeWater: false, // ravina seca sob a ponte bamba (sem agua; queda = precipicio)
  bridgeWalls: false, // ponte bamba sem guarda-corpo (o viaduto tem mureta: ponte `overpass`)
  bridgeDepth: -26,
  bridgeCeiling: 9,
  bridgeEndClear: 50, // a ravina comeca 50 u depois das cabeceiras: a ponte apoia em terra firme
  riverHalf: 30,
  deckHeight: 1.2,
  rampLength: 20,
  baseSurface: SURF.DIRT,
  points,
  profile,
  boxGroups: [0.05, 0.2, 0.36, 0.5, 0.62, 0.78, 0.9],
  laps: 3,
  wallStyle: 'none',
  scenery: { trees: 0, rocks: 140, houses: 0 },
  objects: objs,
  widths: [
    { from: 0.955, to: 0.035, hw: 14, blend: 40 }, // rua principal asfaltada da cidade
    { from: 0.045, to: 0.105, hw: 20, blend: 45 }, // deserto aberto
    { from: 0.126, to: 0.144, hw: 9.5, blend: 30 }, // viaduto
    { from: 0.396, to: 0.431, hw: 3.6, blend: 26 }, // ponte bamba: cabem 2 carros lado a lado
    { from: 0.463, to: 0.518, hw: 7.2, blend: 30 }, // canion alto
    { from: 0.523, to: 0.552, hw: 8.5, blend: 25 }, // tunel
    { from: 0.69, to: 0.73, hw: 16, blend: 40 }, // reta da manada
    { from: 0.765, to: 0.905, hw: 22, blend: 50 }, // planicie dos cowboys
  ],
  surfaces: [
    { from: 0.955, to: 0.035, type: SURF.ASPHALT }, // Rota 66: asfalto com faixa amarela na cidade
    { from: 0.040, to: 0.110, type: SURF.SAND },   // areia no deserto aberto (com manchas de areia fofa)
    { from: 0.160, to: 0.345, type: SURF.GRAVEL }, // cascalho na serra
    { from: 0.455, to: 0.52, type: SURF.SAND },    // areia vermelha no canion
    { from: 0.67, to: 0.74, type: SURF.SAND },     // trilha da manada
    { from: 0.76, to: 0.91, type: SURF.GRAVEL },   // planicie dos cowboys
  ],
  // manchas de areia fofa (~25% mais lento): dunas cortando metade da pista, sempre com um lado livre
  sandPatches: [
    { at: 0.050, d: -9, r: 9 }, { at: 0.060, d: 8, r: 8 }, { at: 0.072, d: -6, r: 10 }, { at: 0.084, d: 9, r: 8.5 },
    { at: 0.094, d: -10, r: 8 }, { at: 0.104, d: 4, r: 7 },
    { at: 0.676, d: 6, r: 7 }, { at: 0.694, d: -7, r: 8 }, { at: 0.712, d: 7, r: 7.5 },
    { at: 0.79, d: -10, r: 9 }, { at: 0.83, d: 9, r: 9 }, { at: 0.87, d: -8, r: 8.5 },
  ],
  unmarked: [
    { from: 0.035, to: 0.115 }, // deserto aberto (sem estrada: areia)
    { from: 0.160, to: 0.392 }, // serra
    { from: 0.437, to: 0.52 },  // arco + canion
    { from: 0.60, to: 0.62 },
    { from: 0.66, to: 0.955 },  // manada + cowboys + acampamento
  ],
  bridges: [
    { from: 0.1294, to: 0.1410, overpass: true, surface: SURF.STONE }, // viaduto de pedra sobre a estrada da mina
    { from: 0.399, to: 0.428, surface: SURF.WOOD },                     // ponte bamba de tabuas
  ],
  wobblyBridge: { from: 0.399, to: 0.428, sway: 1.6, push: 7 }, // balanca com o peso e a velocidade dos carros
  hills: [
    // viaduto: rampa de terra sobe 11 u, tabuleiro de pedra por cima da estrada da mina e desce
    { from: 0.1285, to: 0.1420, height: 11, rise: 120, fall: 120, rails: false },
    // rampa de salto no deserto aberto (reta)
    { from: 0.035, to: 0.040, height: 3.2, rise: 20, fall: 0, rails: false, add: true },
    // rampa de salto na planicie dos cowboys
    { from: 0.842, to: 0.848, height: 3.6, rise: 22, fall: 0, rails: false, add: true },
  ],
  chasms: [
    { from: 0.19, to: 0.335, side: -1, width: 70, gap: 1.5 }, // abismo aberto na serra
    { from: 0.405, to: 0.422, side: 0, width: 30, gap: 0.5 },  // ravina dos dois lados da ponte bamba
  ],
  solidWalls: [
    { from: 0.185, to: 0.345, side: 1 },             // encosta rochosa na direita da serra
    { from: 0.462, to: 0.52, side: 0, slope: 3.2 },  // CANION: paredoes quase verticais dos dois lados
    { from: 0.522, to: 0.553, side: 0, slope: 3.5 }, // tunel: rocha dos dois lados (teto em render/desert.js)
  ],
  tunnel: { from: 0.523, to: 0.552, roof: 14 }, // tunel dentro da montanha: teto some na camera de cima quando ha carro dentro
  hazards: [
    // desmoronamento na serra (sai da parede direita; esquerda livre)
    { kind: 'rock', from: 0.262, to: 0.282, d: [10, -2], period: 13, warn: 1.6, active: 2.3, stones: 4, safe: -6.5 },
    // desmoronamento na saida do canion
    { kind: 'rock', from: 0.506, to: 0.517, d: [7, -3], period: 15, warn: 1.6, active: 2.3, stones: 3, safe: -5 },
    // MANADA de cavalos selvagens atravessa a reta: tranco forte, sem matar (aviso de poeira e galope antes)
    { kind: 'herd', from: 0.695, to: 0.712, d: [-24, 24], period: 16, warn: 2.2, active: 3.2, sweep: true, band: 10 },
    { kind: 'herd', from: 0.80, to: 0.815, d: [28, -28], period: 19, warn: 2.2, active: 3.4, sweep: true, band: 10 },
  ],
  // cowboys a cavalo ao lado da pista: acompanham os carros e atiram; tiro que acerta da um tranco e tira velocidade
  cowboys: [
    { from: 0.765, to: 0.905, side: 1, count: 3, gap: 8 },
    { from: 0.765, to: 0.905, side: -1, count: 2, gap: 8 },
    { from: 0.045, to: 0.105, side: 1, count: 1, gap: 7 },
  ],
  dustDevils: [
    // redemoinhos (tornados): empurram, giram e LEVANTAM o carro, soltando-o sem matar
    { from: 0.055, to: 0.100, d: -4, ampS: 40, ampD: 12, r: 9.5, force: 22, spin: 2.2, lift: 15 },
    { from: 0.79, to: 0.83, d: 6, ampS: 34, ampD: 13, r: 9.0, force: 20, spin: -2.1, lift: 14 },
    { from: 0.865, to: 0.9, d: -3, ampS: 30, ampD: 12, r: 9.0, force: 21, spin: 2.0, lift: 15 },
  ],
  arch: { at: 0.452 },
  mineTunnel: { from: 0.553, to: 0.559 },
  living: {
    cacti: [
      { from: 0.040, to: 0.115, count: 70 },
      { from: 0.66, to: 0.95, count: 110 },
      { from: 0.0, to: 0.035, count: 10 },
    ],
    tumbleweeds: [
      { from: 0.045, to: 0.105, count: 8 },
      { from: 0.77, to: 0.9, count: 8 },
      { from: 0.96, to: 0.03, count: 4 },
    ],
    coyotes: [{ from: 0.91, to: 0.95, count: 6 }, { from: 0.6, to: 0.65, count: 4 }],
    lizards: [{ from: 0.463, to: 0.52, count: 12 }, { from: 0.045, to: 0.1, count: 8 }],
    vultures: [{ from: 0.19, to: 0.34, count: 7 }, { from: 0.77, to: 0.9, count: 6 }],
    horses: [{ from: 0.67, to: 0.73, side: 1, count: 6 }, { from: 0.77, to: 0.9, side: -1, count: 5 }],
    camp: { at: 0.918, lat: 34 },
    // areia trazida pelo vento nas duas pontas do asfalto da cidade e nas bordas da rua (so visual)
    sandDrifts: [
      { at: 0.9555, d: 0, r: 17 }, { at: 0.952, d: 9, r: 10 }, { at: 0.958, d: -10, r: 9 }, { at: 0.949, d: -5, r: 8 },
      { at: 0.0345, d: 0, r: 17 }, { at: 0.038, d: -9, r: 10 }, { at: 0.032, d: 10, r: 9 }, { at: 0.041, d: 5, r: 8 },
      { at: 0.965, d: 14, r: 5 }, { at: 0.978, d: -14, r: 5 }, { at: 0.995, d: 14, r: 4.5 }, { at: 0.012, d: -14, r: 5 }, { at: 0.024, d: 14, r: 5 },
    ],
    people: [
      { from: 0.958, to: 0.032, count: 26, outfit: 'townsfolk', d0: 1.0, d1: 6 },
      { from: 0.97, to: 0.02, count: 8, outfit: 'cowboy', d0: 1.0, d1: 6 },
      { from: 0.555, to: 0.6, count: 7, outfit: 'scientist', d0: 2, d1: 7 },
      { from: 0.908, to: 0.928, count: 9, outfit: 'camper', d0: 3, d1: 12 },
    ],
  },
  breakables: [
    { from: 0.957, to: 0.033, count: 40, types: ['trashcan', 'mailbox', 'tires', 'smallcrate', 'woodsign', 'pot'], d0: 0.3, d1: 5, road: 0.06 },
    { from: 0.04, to: 0.115, count: 30, types: ['smallcactus', 'woodfence', 'woodsign', 'tires'], d0: 0.3, d1: 6, road: 0.12 },
    { from: 0.555, to: 0.62, count: 22, types: ['smallcrate', 'tires', 'lantern', 'woodfence'], d0: 0.3, d1: 4, road: 0.1 },
    { from: 0.66, to: 0.95, count: 60, types: ['smallcactus', 'woodfence', 'woodsign', 'smallcrate', 'tires'], d0: 0.3, d1: 7, road: 0.08 },
    { from: 0.16, to: 0.34, count: 14, types: ['woodsign', 'smallcrate'], d0: 0.3, d1: 3 },
  ],
  terrain: {
    box: [-980, -880, 1120, 1040],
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
