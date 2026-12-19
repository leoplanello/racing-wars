// Ilha do Vulcão (estilo Havaí, meio-dia): largada na praia, selva com cachoeira e atalho atrás dela, plantação de
// abacaxi e vila, viaduto sobre o vale de lava, subida pela encosta preta até a borda da cratera, descida para o vale
// com canais de lava sempre acesos (pontes de pedra), bombas de lava com sombra crescendo, tubo de lava e volta à praia.
// Na última volta a lava transborda e derruba metade da ponte larga do vale (o pelotão desvia pela outra metade).
import { SURF } from '../track.js';

const points = [
  [0, 545],     // 0  largada na praia (para leste)
  [240, 560],   // 1  bar de praia e guarda-sóis
  [460, 510],   // 2  curva da praia
  [600, 350],   // 3  entra na selva
  [650, 150],   // 4  estrada de terra entre árvores grandes
  [610, -40],   // 5  CACHOEIRA: pista larga dividida por uma rocha (atalho por dentro, junto do lago)
  [490, -200],  // 6  sai da selva
  [300, -270],  // 7  plantação de abacaxi (trator)
  [110, -240],  // 8  vila de casas coloridas e mercado
  [-60, -150],  // 9  sobe o aterro do viaduto
  [-230, -80],  // 10 VIADUTO por cima do vale de lava
  [-420, -10],  // 11 desce para oeste
  [-620, -40],  // 12 pé da encosta
  [-720, -220], // 13 sobe a encosta preta
  [-640, -430], // 14 encosta alta
  [-460, -540], // 15 borda da cratera (abismo à esquerda)
  [-260, -520], // 16 borda leste
  [-130, -380], // 17 começa a descer
  [-150, -230], // 18 desce para o vale
  [-205, -40],  // 19 vale de lava: passa POR BAIXO do viaduto
  [-250, 130],  // 20 ponte larga sobre o canal de lava (metade cai na última volta)
  [-300, 280],  // 21 bombas de lava
  [-260, 420],  // 22 tubo de lava
  [-140, 520],  // 23 sai do tubo na praia
];

// rocha que divide a cachoeira em duas faixas (dentro: mais curta e colada no lago; fora: larga)
const objs = [];
for (let f = 0.222; f <= 0.245; f += 0.0045) objs.push({ type: 'mossRock', at: [f, -6.5] });
// ruinas de pedra na selva, dos dois lados da estrada: colunas e blocos com musgo
for (const [f, d] of [[0.165, 17], [0.171, 19], [0.177, 17], [0.168, -18], [0.176, -20], [0.183, -18], [0.19, 18]]) objs.push({ type: 'pillar', at: [f, d] });
for (const [f, d] of [[0.168, 22], [0.174, -23], [0.181, 21], [0.186, -22]]) objs.push({ type: 'mossRock', at: [f, d] });

// costa da ilha (volta fechada): praia ao sul, o vulcao quase encostando no mar ao norte
const COAST = [[-880, 650], [-450, 640], [0, 606], [240, 610], [450, 572], [880, 650], [940, 350], [930, 0], [950, -350], [900, -700],
  [700, -1000], [300, -1120], [-200, -1160], [-650, -1120], [-930, -900], [-960, -500], [-940, -100], [-920, 300], [-880, 650]];

const RIM = 30;
const profile = [
  [0, 0], [2, 0], [3, 1.5], [5, 3], [7, 3], [8, 4], [11, 3], [12, 3], [13, 12], [14, 24],
  [15, RIM], [16, RIM], [17, 18], [18, 5], [19, 0], [23, 0],
];

export default {
  id: 'volcano',
  name: 'Vulcão',
  scale: 1,
  halfWidth: 11,
  verge: 3,
  openLand: true,
  bridgeWalls: false, // pontes de pedra baixas sobre a lava, sem guarda-corpo
  bridgeDeathCause: 'lava', // toda ponte desta pista passa sobre lava
  bridgeDepth: -2.6,
  bridgeCeiling: 6,
  riverHalf: 14,
  baseSurface: SURF.DIRT,
  points,
  profile,
  laps: 3,
  wallStyle: 'none',
  scenery: { trees: 0, rocks: 40, houses: 0 },
  objects: objs,
  widths: [
    { from: 0.955, to: 0.06, hw: 15, blend: 45 },  // praia larga na largada
    { from: 0.212, to: 0.254, hw: 23, blend: 30 },  // cachoeira: duas faixas separadas pela rocha
    { from: 0.3, to: 0.345, hw: 14, blend: 30 },    // plantação
    { from: 0.6, to: 0.745, hw: 9.5, blend: 40 },   // encosta e borda da cratera (estreito)
    { from: 0.858, to: 0.882, hw: 20, blend: 30 },  // ponte larga sobre o canal de lava
    { from: 0.924, to: 0.952, hw: 9, blend: 25 },   // tubo de lava
  ],
  surfaces: [
    { from: 0.955, to: 0.12, type: SURF.SAND },   // praia
    { from: 0.6, to: 0.79, type: SURF.GRAVEL },   // cinza e cascalho preto da encosta
    { from: 0.924, to: 0.952, type: SURF.STONE }, // tubo de lava
  ],
  unmarked: [{ from: 0, to: 1 }],
  bridges: [
    { from: 0.4265, to: 0.4395, overpass: true, surface: SURF.STONE }, // viaduto: passa por cima do vale (0.819)
    { from: 0.842, to: 0.858, surface: SURF.STONE },  // ponte de pedra sobre o canal de lava 1
    { from: 0.86, to: 0.88, surface: SURF.STONE },  // ponte larga (metade cai na última volta)
  ],
  bridgeEndClear: 30,
  hills: [
    { from: 0.4255, to: 0.4405, height: 13, rise: 110, fall: 110, rails: false }, // aterro e viaduto
    { from: 0.034, to: 0.042, height: 3, rise: 18, fall: 0, rails: false, add: true }, // duna da praia (pulo na reta)
  ],
  chasms: [{ from: 0.655, to: 0.735, side: -1, width: 70, gap: 1.5 }], // borda da cratera: abismo do lado do vulcão
  solidWalls: [
    { from: 0.6, to: 0.755, side: 1, slope: 1.3 },  // paredão de rocha preta do lado de fora da encosta
    { from: 0.922, to: 0.954, side: 0, slope: 3 },  // tubo de lava
  ],
  hazards: [
    // bombas de lava: a sombra cresce no chão (aviso) e o impacto deixa crateras acesas por alguns segundos
    { kind: 'lava', from: 0.892, to: 0.918, d: [-10, 10], period: 7, warn: 1.8, active: 0.5, pools: 4, bombs: true },
    { kind: 'lava', from: 0.79, to: 0.81, d: [-9, 9], period: 9, warn: 1.8, active: 0.5, pools: 3, bombs: true },
    // última volta: a lava transborda pela metade oeste da ponte larga (na volta anterior o canal ferve e solta vapor)
    { kind: 'lava', from: 0.861, to: 0.879, d: [1, 26], finalLap: true, safe: -9 },
  ],
  lavaTube: { from: 0.924, to: 0.952 },
  waterfall: { x: 545, z: -20, top: 36, width: 26, yaw: 1.45 }, // cai do penhasco no lago, ao lado do atalho
  pineapples: { from: 0.296, to: 0.348 },
  village: { from: 0.35, to: 0.4 },
  living: {
    boats: [{ at: 0.018, lat: 116 }, { at: 0.055, lat: 111 }],
    kiosks: [0.021, 0.042],
    people: [
      { from: 0.955, to: 0.06, count: 22, outfit: 'tourist', d0: 1.5, d1: 9 },
      { from: 0.33, to: 0.375, count: 14, outfit: 'farmer', d0: 1.5, d1: 7 },
      { from: 0.35, to: 0.4, count: 12, outfit: 'townsfolk', d0: 1.5, d1: 8 },
      { from: 0.79, to: 0.83, count: 6, outfit: 'scientist', d0: 3, d1: 9 },
      { from: 0.955, to: 0.06, count: 10, outfit: 'surfer', d0: 3, d1: 10 },
      { from: 0.35, to: 0.4, count: 8, outfit: 'vendor', d0: 1, d1: 4 }, // mercado da vila
    ],
    crabs: [{ from: 0.96, to: 0.1, count: 18 }],
    turtles: [{ from: 0.97, to: 0.08, count: 6 }],
    gulls: [{ from: 0.0, to: 0.1, count: 10 }],
    goats: [{ from: 0.58, to: 0.65, side: 1, count: 6 }],
    fumaroles: [{ from: 0.6, to: 0.78, count: 9 }],
    birds: [{ from: 0.15, to: 0.3, count: 16 }, { from: 0.0, to: 0.08, count: 6 }], // papagaios na selva
    monkeys: [{ from: 0.16, to: 0.29, count: 14 }],
    salamanders: [{ from: 0.8, to: 0.9, count: 8 }],
    extra: [{ sp: 'toucan', from: 0.15, to: 0.3, count: 14, d0: 1, d1: 8, walkR: 0 }],
  },
  breakables: [
    { from: 0.955, to: 0.06, count: 40, types: ['beachchair', 'umbrella', 'smallcrate', 'lantern'], d0: 0.3, d1: 6, road: 0.12 },
    { from: 0.3, to: 0.4, count: 36, types: ['smallcrate', 'pot', 'woodfence', 'mailbox', 'tires'], d0: 0.3, d1: 6, road: 0.12 },
    { from: 0.79, to: 0.84, count: 14, types: ['smallcrate', 'lantern', 'woodsign'], d0: 0.3, d1: 6, road: 0.08 },
  ],
  terrain: {
    box: [-1150, -1250, 1150, 950],
    cell: 8,
    reach: 80,
    noise: 4,
    rolling: { scale: 160, amp: 7 },
    peaks: [
      { x: -430, z: -780, r1: 330, h: 120, power: 1.1, plateau: 40 }, // o vulcão (marco visível de todo lugar)
      { x: 495, z: -20, r1: 62, h: 40, power: 0.7, plateau: 24 },     // penhasco da cachoeira (oeste do lago)
      { x: -265, z: 430, r1: 80, h: 22, power: 0.8, plateau: 25 },    // morro de rocha do tubo de lava
      { x: 820, z: 120, r1: 200, h: 40, power: 1.2 },                 // morros verdes a leste
    ],
    zones: [
      { from: 0.58, to: 0.77, mode: 'ridge', slope: 0.7 },
      { from: 0.92, to: 0.956, mode: 'cut', slope: 3 },
    ],
    ocean: { shore: COAST, polygon: [[-1400, 650], [-1400, 1200], [1400, 1200], [1400, -1500], [-1400, -1500], [-1400, 650], ...COAST] }, // mar em volta da ilha inteira
    rivers: [
      // lago da cachoeira, colado na faixa de dentro do atalho (cair nele = afundar)
      { points: [[560, 40], [548, -20], [535, -80]], width: 34, bank: 10, depth: 2 },
      // canais de lava do vale: sempre acesos (mesma máscara mata no sim e brilha no render)
      { points: [[-360, 75], [-280, 52], [-200, 30], [-120, 22], [-60, 40]], width: 22, bank: 12, depth: 2.6, lava: true },
      { points: [[-470, 210], [-400, 175], [-320, 140], [-240, 118], [-160, 110], [-90, 125]], width: 24, bank: 12, depth: 2.6, lava: true },
      { points: [[-470, 330], [-445, 260], [-420, 215]], width: 60, bank: 16, depth: 2.6, lava: true }, // lago de lava ao lado
    ],
  },
  theme: {
    kind: 'volcano',
    sky: ['#2f7fd0', '#7cc4f2', '#d8f0ff'],
    fog: [0xbfe3f5, 420, 1500],
    hemi: [0xdff2ff, 0x5a6b3a, 1.0],
    sun: [0xfff4dc, 2.6, 60, 160, 40],
    exposure: 1.0,
  },
};
