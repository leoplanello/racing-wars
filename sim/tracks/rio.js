// Rio de Janeiro de dia. Traçado do estudo do dono (6 trechos): orla, Lapa, morro, laje do baile, mata do Corcovado e o voo
// de volta à praia. x cresce para a direita do estudo invertido (a largada anda em +x); o mar fica em z negativo.
import { makeRoute, blockObjects } from '../streetkit.js';

const R = makeRoute([
  [0, 0], [112, 0, 60], [172, -46, 60], [330, -46, 60], [395, 0, 60], // Palace, ônibus atravessado, areia, avenida
  [880, 0, 45], [880, 130, 60], [805, 210, 60], [805, 320, 60], [880, 395, 60], // viaduto e entrada dos Arcos
  [880, 520, 42], [740, 530, 70], [620, 560, 60], [500, 590, 38], [505, 678, 38], // ladeira
  [690, 668, 40], [690, 778, 40], // última curva (a escadaria corta)
  [240, 780, 55], [205, 650, 50], [60, 610, 60], // laje do baile e descida para a mata
  [-110, 605, 36], [-130, 520, 36], [-45, 480, 32], [-60, 390, 32], // curvas em S da serra
  [-190, 350, 60], [-360, 285, 60], [-480, 160, 60], [-500, 20, 45], [-485, -46, 30], // subida final ao mirante
  [-416, -46], [-160, -46, 60], [-95, 0, 60], // voo e areia do pouso
]);
const at = R.at;
/** Índice do ponto da rota mais perto de (x, z), para o perfil de altura. */
const near = (x, z) => R.points.reduce((b, p, i) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(R.points[b][0] - x, R.points[b][1] - z) ? i : b), 0);
const LIP = at(-416, -46), TOP = 230; // o lábio do salto e a altura do mirante
const u = (d) => d / R.length;
// Rampa do mirante: mesma subida para todos (`vy`), só o impulso que faltar e câmera lenta na TV quando o pelotão chega ao lábio.
const EDGE = at(-423, -46), RISE = 4.5, LEAP = { from: EDGE, to: EDGE + u(8), speed: 38, cap: 42, vy: 16, g: 24, slow: 0.32, ahead: 9 };

const shore = [[-1100, -260], [-760, -170], [-600, -112], [-470, -100], [-200, -98], [0, -96], [200, -112], [400, -104], [640, -108], [860, -122], [1000, -170], [1500, -420]];

const branches = [
  { name: 'Galeria do Palace', from: at(470, 0), to: at(772, 0), via: [[532, 68, 40], [706, 68, 40]], hw: 7.5, cover: 'galeria' },
  { name: 'Garagem subterrânea', from: at(880, 92), to: at(880, 428), via: [[880, 150], [880, 370]], hw: 7.5, dip: 5, dipFrom: 62, cover: 'garagem' },
  { name: 'Casas em chamas', from: at(775, 528), to: at(112, 624), via: [[640, 503, 70], [440, 482, 70], [300, 520, 70], [205, 592, 50]], hw: 8.5, cover: 'casas' },
  { name: 'Túnel de manutenção', from: at(78, 615), to: at(-120, 372), via: [[24, 580, 45], [34, 428, 60]], hw: 7, flush: true, cover: 'tunel' },
].map((b) => ({ ...b, grade: true, sync: true, gate: true, botChance: 0 }));
branches.push({ name: 'Escadaria', from: at(585, 673), to: at(560, 778), via: [[640, 699, 32], [640, 753, 32]], hw: 7.5, grade: true, flush: true, sync: true, botChance: 0.55, cover: 'escada' });

// Ruas que continuam depois de cada curva, com o motivo do desvio atravessado nelas.
const streets = [
  { pts: [[84, 0], [422, 0]], hw: 12, surf: 'asphalt', name: 'Avenida Atlântica' },
  { pts: [[-300, 0], [-66, 0]], hw: 12, surf: 'asphalt', name: 'Avenida Atlântica' },
  { pts: [[840, 0], [1160, 0]], hw: 12, surf: 'asphalt', name: 'Avenida Atlântica' },
  { pts: [[880, 480], [880, 760]], hw: 10, surf: 'asphalt', name: 'Rua do Riachuelo' },
  { pts: [[760, 210], [560, 210], [560, 60]], hw: 7, surf: 'asphalt', name: 'Rua da Glória' },
  { pts: [[930, 260], [1160, 260]], hw: 7, surf: 'asphalt', name: 'Avenida Mem de Sá' },
  { pts: [[300, 95], [770, 95]], hw: 7, surf: 'asphalt', name: 'Rua Barata Ribeiro' },
  { pts: [[-60, 95], [240, 95]], hw: 7, surf: 'asphalt', name: 'Rua Barata Ribeiro' },
];
const blocks = [
  { kind: 'bus', at: [152, 0], dir: [1, 0], hw: 13, wing: 1, arrow: 'L' },
  { kind: 'jam', at: [948, 0], dir: [1, 0], hw: 13, wing: 1, arrow: 'R' },
  { kind: 'jam', at: [880, 588], dir: [0, 1], hw: 10, wing: 1, arrow: 'R' },
  { kind: 'works', at: [1010, 260], dir: [1, 0], hw: 7, wing: 1, arrow: null },
];

const TR = (name, x, z, kind, side) => ({ at: at(x, z), name, kind, side });
const traps = [
  // orla
  TR('Banca de jornal', -62, 0, 'newsstand', 1), TR('Barraca de praia', 215, -46, 'beachtent', -1),
  TR('Quiosque', 300, -46, 'kiosk', 1), TR('Poste da orla', 432, 0, 'lamppost', -1), TR('Carro estacionado', 545, 0, 'parkedcar', 1),
  TR('Letreiro do hotel', 690, 0, 'shopsign', 1), TR('Andaime', 806, 0, 'scaffold', 1),
  // Lapa
  TR('Táxi', 880, 62, 'taxi', -1), TR('Poste da Lapa', 840, 175, 'lamppost', -1), TR('Marquise', 818, 338, 'marquee', 1),
  TR('Banca da Lapa', 873, 382, 'newsstand', -1), TR('Letreiro do bar', 880, 446, 'shopsign', 1), TR('Caixotes da feira', 880, 511, 'crates', -1),
  // morro
  TR('Portão', 690, 542, 'gate', 1), TR("Caixa-d'água", 620, 560, 'rooftank', -1), TR('Carrinho de feira', 550, 578, 'cart', 1), TR('Barraca do morro', 495, 640, 'stall', 1),
  TR('Tapume', 560, 675, 'hoarding', 1), TR('Caixotes do morro', 632, 671, 'crates', -1), TR('Poste do morro', 693, 720, 'pole', -1), TR('Andaime do morro', 610, 778, 'scaffold', 1),
  // baile
  TR('Paredão de som', 528, 778, 'speakers', 1), TR('Refletor', 455, 779, 'spotlight', -1), TR('Estrutura do palco', 378, 779, 'truss', 1), TR('Gerador', 300, 780, 'generator', -1),
  // Corcovado
  TR('Árvore da mata', 140, 632, 'tree', 1), TR('Rochas', -20, 607, 'rocks', 1), TR('Poste da serra', -105, 500, 'pole', -1),
  TR('Caminhonete', -130, 368, 'pickup', 1), TR('Pinheiro', -265, 312, 'pine', -1), TR('Grade lateral', -490, 90, 'railing', 1),
];

const big = (kind, name, x, z, half, branch, more = {}) => ({ kind, name, from: at(x, z) - u(half), to: at(x, z) + u(half), branch, ...more });
// Altura do voo, do lábio ao pouso, para pendurar as duas fileiras de caixas na trajetória.
const airY = (d) => { const t = (d + 8) / 37.8; return TOP + RISE + LEAP.vy * t - (LEAP.g / 2) * t * t; };
const boxes = [28, 72, 112, 150, 179].flatMap((d) => [[5.5, 0], [-9, 1]].map(([lat, outer]) => ({ at: [LIP + u(d), lat], h: airY(d) - 1.5, outer })));

export default {
  id: 'rio', name: 'Rio de Janeiro', scale: 1, halfWidth: 12, verge: 2,
  boundary: 'wall', wallStyle: 'none', openLand: true, baseSurface: 0, brakePlan: true, laps: 3,
  points: R.points,
  widths: [
    { from: at(840, 0), to: at(880, 60), hw: 11 }, { from: at(880, 100), to: at(880, 480), hw: 10 },
    { from: at(850, 522), to: at(640, 778), hw: 9.5 }, // ladeira: estreita à vista, com folga para dois carros lado a lado
    { from: at(590, 778), to: at(262, 780), hw: 13 }, { from: at(225, 730), to: at(-496, 60), hw: 10.5 },
    { from: at(-490, -30), to: LIP, hw: 10 }, { from: LIP + u(4), to: at(-160, -46), hw: 17, blend: 12 },
  ],
  dirtVerge: false,
  surfaces: [{ from: LIP + u(4), to: at(-133, -27), type: 8 }, { from: at(147, -27), to: at(357, -27), type: 8 }, { from: at(846, 522), to: at(590, 778), type: 2 }],
  unmarked: [{ from: LIP + u(4), to: at(-74, 0) }, { from: at(90, 0), to: at(416, 0) }], // a praia não tem pista: o asfalto segue reto na avenida; a rota sobe o meio-fio, cruza o calçadão e entra na areia
  cement: { from: at(262, 780), to: LIP + u(4) }, // a subida ao Cristo é de placas de cimento
  climbEase: 0.35, botReverse: true, // ladeiras de verdade: o motor sente um terço da subida
  // areia fofa: castiga quem pousa na trajetória da fileira externa sem corrigir, e a beira da praia no desvio do ônibus
  sandPatches: [
    ...[200, 214, 228].map((d) => ({ at: LIP + u(d), d: -12, r: 6 })),
    { at: at(215, -46), d: -11, r: 6 }, { at: at(262, -46), d: 10, r: 5 }, { at: at(310, -46), d: -10, r: 6 },
  ],
  bridges: [{ from: at(805, 212), to: at(805, 318), surface: 0 }],
  riverHalf: 13, bridgeDepth: -0.9, bridgeCeiling: 12, bridgeWater: false, bridgeSides: true, deckHeight: 0, bridgeDeathCause: 'chasm',
  profile: [
    [0, 0], [near(860, 0), 0], [near(880, 88), 6], [near(878, 500), 6], [near(800, 525), 10], [near(740, 530), 19], [near(620, 560), 41], [near(560, 575), 45], [near(500, 600), 56], [near(505, 660), 64], [near(560, 675), 71], [near(675, 669), 92],
    [near(690, 725), 102], [near(660, 778), 111], [near(560, 778), 114], [near(240, 780), 117], [near(205, 660), 121], [near(60, 610), 142], [near(0, 608), 146], [near(-110, 600), 164],
    [near(-60, 487), 182], [near(-60, 400), 187], [near(-190, 350), 207], [near(-340, 292), 211], [near(-480, 160), 227], [near(-498, 10), 229], [near(-470, -46), TOP], [near(-422, -46), TOP],
  ],
  terrain: {
    box: [-1000, -560, 1240, 1200], cell: 5, reach: 57, noise: 2.4,
    pads: [{ x: -461.5, z: 34.9, r: 25, y: 228.6 }], // piso do mirante
    ocean: { shore, polygon: [...shore, [1500, -900], [-1100, -900]] },
    zones: [{ from: at(880, 20), to: LIP, mode: 'hill', slope: 0.55 }, { from: at(-190, 350), to: LIP, mode: 'cut' }],
    peaks: [
      { x: 880, z: 290, h: 6, plateau: 210, r1: 285 }, // platô da Lapa: a garagem cabe embaixo da rua
      { x: 470, z: 740, h: 104, plateau: 70, r1: 300 }, { x: 250, z: 690, h: 116, plateau: 70, r1: 300 }, { x: 690, z: 735, h: 100, plateau: 35, r1: 235 }, { x: 540, z: 660, h: 74, plateau: 45, r1: 220 }, { x: 420, z: 890, h: 170, plateau: 20, r1: 230 }, // morro
      { x: 0, z: 500, h: 170, plateau: 90, r1: 340 }, { x: -330, z: 420, h: 250, plateau: 30, r1: 330 }, // Corcovado
      { x: -461, z: 35, h: 228.4, plateau: 24, r1: 100, power: 0.7 }, // o morro embaixo do Cristo
      { x: -550, z: 90, h: 226, plateau: 46, r1: 175, power: 0.8 }, { x: -690, z: 420, h: 250, r1: 330 }, { x: 60, z: 980, h: 210, r1: 330 }, { x: 900, z: 1000, h: 180, r1: 330 },
    ],
  },
  music: '05.mp3', // Floral Fury (Cuphead)
  leap: LEAP, hills: [{ from: EDGE, to: EDGE, height: RISE, rise: 28, fall: 0, add: true }], // o salto do Corcovado
  landing: { from: LIP, to: at(-160, -46), limit: 118 },
  streets, blocks, traps, branches,
  signs: [{ at: [94, 18], dir: [1, 0], arrow: 'L' }, { at: [842, -18], dir: [1, 0], arrow: 'R' }, { at: [897, 470], dir: [0, 1], arrow: 'R' }],
  // view: enquadramentos próprios da cena: `hit` = [câmera, alvo] da fase 1, `way` = entrada do desvio (câmera em cy + 8)
  bigActions: [
    big('worksite', 'Prédio em obras', 618, 0, 9, 0, { side: 1, brief: true }),
    big('bridge', 'Viaduto da Lapa', 805, 265, 36, 1, { street: true, brief: true, view: { way: { cx: 868, cy: 30, cz: 168, lx: 880, ly: 2, lz: 172 } } }),
    big('landslide', 'Encosta do Corcovado', -124, 560, 8, 3, { side: -1, brief: true, view: { way: { cx: 62, cy: 144, cz: 612, lx: 28, ly: 150, lz: 556 } } }),
    big('laje', 'Laje do baile', 430, 779, 9, 2, { side: 1, launch: [430, -190], fall: 0.45, brief: true, view: { hit: [360, 205, 490, 445, 98, 748], way: { cx: 815, cy: 18, cz: 520, lx: 700, ly: 22, lz: 517 } } }), // de onde sai o missil do submarino
  ],
  boxGroups: [at(20, 0), at(250, -46), at(500, 0), at(880, 40), at(850, 370), at(720, 535), at(560, 675), at(480, 779), at(20, 608), at(-180, 354), at(-455, 188)],
  boxes,
  barrels: false, scenery: { trees: 0, rocks: 0, houses: 0 },
  objects: [...blockObjects(blocks), { type: 'djtruck', x: 486, z: 779, yaw: Math.PI, y: 114.8, render: false }],
  // guarda-sóis fincados no caminho da praia: derrubam sem quase atrasar
  breakables: [{ from: at(150, -30), to: at(356, -34), types: ['umbrella'], count: 70, road: 0.85, d0: 0, d1: 6 }],
  landmarks: [
    { kind: 'palace', at: at(-30, 0), d: 44, height: 34 },
    { kind: 'lapa', at: at(880, 452), d: 0, height: 24 },
    { kind: 'cristo', at: at(-498, 40), d: 36, height: 47 },
  ],
  // trechos do cenário (render/rio.js e sim/cityBlocks.js)
  districts: [
    { kind: 'orla', from: LIP + u(250), to: at(880, 0) }, { kind: 'centro', from: at(880, 0), to: at(880, 520) },
    { kind: 'morro', from: at(880, 520), to: at(205, 690) }, { kind: 'mata', from: at(205, 690), to: LIP },
  ],
  // muretas sólidas: parapeito da laje e balaustrada do mirante (a da frente, no lábio, é a que o carro rompe)
  rails: [
    { kind: 'laje', from: at(570, 778), to: at(262, 780), side: 0 }, { kind: 'mirante', from: at(-499, 60), to: EDGE, side: 0 },
    { kind: 'laje', from: at(790, 526), to: at(596, 778), side: 0 }, { kind: 'mirante', from: at(-372, 278), to: at(-499, 58), side: -1 }, { kind: 'mirante', from: at(-120, 372) + u(12), to: at(-372, 278), side: 1 }, // muros do beco e guarda-corpo da serra
  ],
  baile: { from: at(590, 778), to: at(262, 780), action: 3, ruin: [95, 890, 412, 950] }, // ruin: [x0, x1, z0, z1] da favela que o míssil arrasa
  living: { people: [
    // praia e calçadão
    { from: LIP + u(225), to: at(-10, 0), count: 70, outfit: 'bather', d0: 1, d1: 26, side: -1 }, { from: at(-60, 0), to: at(100, 0), count: 60, outfit: 'tourist', d0: 1, d1: 14, side: -1, act: 'cheer' },
    { from: at(-60, 0), to: at(100, 0), count: 55, outfit: 'resident', d0: 1, d1: 9, side: 1, act: 'cheer' }, { from: at(160, -40), to: at(345, -46), count: 90, outfit: 'bather', d0: 2, d1: 26, side: -1 },
    { from: at(160, -40), to: at(345, -46), count: 40, outfit: 'surfer', d0: 1, d1: 16, side: -1 }, { from: at(395, 0), to: at(850, 0), count: 110, outfit: 'bather', d0: 14, d1: 60, side: -1 },
    { from: at(395, 0), to: at(850, 0), count: 80, outfit: 'tourist', d0: 1, d1: 13, side: -1 }, { from: at(395, 0), to: at(850, 0), count: 80, outfit: 'resident', d0: 1, d1: 8, side: 1 },
    { from: at(395, 0), to: at(850, 0), count: 18, outfit: 'vendor', d0: 1, d1: 6 }, { from: at(560, 0), to: at(680, 0), count: 14, outfit: 'worker', d0: 1, d1: 6, side: 1 },
    { from: at(150, -30), to: at(356, -34), count: 90, outfit: 'bather', d0: -15, d1: 0, street: true }, { from: at(150, -30), to: at(356, -34), count: 26, outfit: 'surfer', d0: -15, d1: 0, street: true }, // no meio do caminho
    // Lapa
    { from: at(880, 50), to: at(880, 440), count: 120, outfit: 'resident', d0: 0.8, d1: 4.5 }, { from: at(880, 50), to: at(880, 510), count: 60, outfit: 'tourist', d0: 0.8, d1: 4.5 }, { from: at(880, 100), to: at(880, 510), count: 12, outfit: 'police', d0: 0.8, d1: 3 },
    // morro e baile
    { from: at(850, 522), to: at(620, 778), count: 150, outfit: 'resident', d0: 0.6, d1: 3 }, { from: at(850, 522), to: at(620, 778), count: 16, outfit: 'vendor', d0: 0.6, d1: 3 },
    { from: at(588, 778), to: at(262, 780), count: 260, outfit: 'dancer', d0: -16, d1: -0.5, act: 'dance', street: true }, { from: at(588, 778), to: at(262, 780), count: 140, outfit: 'clubber', d0: -16, d1: -0.5, act: 'dance', street: true },
    { from: at(558, 778), to: at(496, 779), count: 470, outfit: 'dancer', d0: -16, d1: -0.4, act: 'dance', street: true }, { from: at(558, 778), to: at(496, 779), count: 170, outfit: 'clubber', d0: -16, d1: -0.4, act: 'dance', street: true },
    { from: at(496, 779), to: at(476, 779), count: 110, outfit: 'dancer', d0: -13, d1: -0.4, act: 'dance', street: true }, { from: at(476, 779), to: at(425, 779), count: 400, outfit: 'dancer', d0: -16, d1: -0.4, act: 'dance', street: true }, // ombro a ombro em volta da caminhonete
    // mirante e chegada
    { from: at(-499, 60), to: at(-497, 0), count: 45, outfit: 'tourist', d0: 1.5, d1: 11, side: 1, act: 'cheer' }, { from: at(60, 610), to: at(-480, 160), count: 26, outfit: 'tourist', d0: 0.6, d1: 3 },
    // orla e avenida mais cheias; no fim da lista para o sorteio dos outros não mudar
    { from: at(395, 0), to: at(850, 0), count: 80, outfit: 'resident', d0: 1, d1: 9, side: 1 }, { from: at(395, 0), to: at(850, 0), count: 80, outfit: 'tourist', d0: 1, d1: 13, side: -1 },
    { from: at(395, 0), to: at(850, 0), count: 80, outfit: 'bather', d0: 14, d1: 40, side: -1 }, { from: at(395, 0), to: at(850, 0), count: 80, outfit: 'resident', d0: 1, d1: 9, side: 1 },
  ] },
  theme: {
    kind: 'rio', sky: ['#2f7fcb', '#8fc6ea', '#efe2cd'], fog: [0xe6dccb, 520, 3400], hemi: [0xdcecff, 0xb89a74, 1.15],
    sun: [0xffdfa8, 3.1, -110, 95, -60], exposure: 1,
  },
};
