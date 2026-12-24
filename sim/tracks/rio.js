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
  [-190, 350, 60], [-330, 280, 60], [-430, 160, 60], [-450, 20, 45], [-435, -46, 30], // subida final ao mirante
  [-366, -46], [-160, -46, 60], [-95, 0, 60], // voo e areia do pouso
]);
const at = R.at;
/** Índice do ponto da rota mais perto de (x, z), para o perfil de altura. */
const near = (x, z) => R.points.reduce((b, p, i) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(R.points[b][0] - x, R.points[b][1] - z) ? i : b), 0);
const LIP = at(-366, -46);
const u = (d) => d / R.length;

const shore = [[-1100, -260], [-760, -170], [-560, -112], [-420, -100], [-200, -98], [0, -96], [200, -112], [400, -104], [640, -108], [860, -122], [1000, -170], [1500, -420]];

const branches = [
  { name: 'Galeria do Palace', from: at(470, 0), to: at(772, 0), via: [[532, 68, 40], [706, 68, 40]], hw: 7.5, cover: 'galeria' },
  { name: 'Garagem subterrânea', from: at(880, 92), to: at(880, 428), via: [[880, 150], [880, 370]], hw: 7.5, dip: 5, cover: 'garagem' },
  { name: 'Casas em chamas', from: at(775, 528), to: at(112, 624), via: [[640, 503, 70], [440, 482, 70], [300, 520, 70], [205, 592, 50]], hw: 7.5, cover: 'casas' },
  { name: 'Túnel de manutenção', from: at(78, 615), to: at(-120, 372), via: [[24, 580, 45], [34, 428, 60]], hw: 7, cover: 'tunel' },
].map((b) => ({ ...b, grade: true, sync: true, gate: true, botChance: 0 }));
branches.push({ name: 'Escadaria', from: at(585, 673), to: at(560, 778), via: [[640, 699, 32], [640, 753, 32]], hw: 6.5, grade: true, sync: true, botChance: 0.55, cover: 'escada' });

// Ruas que continuam depois de cada curva, com o motivo do desvio atravessado nelas.
const streets = [
  { pts: [[60, 0], [430, 0]], hw: 13, surf: 'asphalt', name: 'Avenida Atlântica' },
  { pts: [[-190, 0], [-60, 0]], hw: 13, surf: 'asphalt', name: 'Avenida Atlântica' },
  { pts: [[840, 0], [1160, 0]], hw: 13, surf: 'asphalt', name: 'Avenida Atlântica' },
  { pts: [[880, 480], [880, 760]], hw: 10, surf: 'asphalt', name: 'Rua do Riachuelo' },
  { pts: [[760, 210], [560, 210], [560, 60]], hw: 7, surf: 'asphalt', name: 'Rua da Glória' },
  { pts: [[930, 260], [1160, 260]], hw: 7, surf: 'asphalt', name: 'Avenida Mem de Sá' },
  { pts: [[300, 95], [1160, 95]], hw: 7, surf: 'asphalt', name: 'Rua Barata Ribeiro' },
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
  TR('Banca de jornal', -62, 0, 'newsstand', 1), TR('Coqueiro', 62, 0, 'palm', -1), TR('Barraca de praia', 215, -46, 'beachtent', -1),
  TR('Quiosque', 300, -46, 'kiosk', 1), TR('Poste da orla', 432, 0, 'lamppost', -1), TR('Carro estacionado', 545, 0, 'parkedcar', 1),
  TR('Letreiro do hotel', 690, 0, 'shopsign', 1), TR('Andaime', 806, 0, 'scaffold', 1),
  // Lapa
  TR('Táxi', 880, 62, 'taxi', -1), TR('Poste da Lapa', 840, 175, 'lamppost', 1), TR('Marquise', 818, 338, 'marquee', 1),
  TR('Banca da Lapa', 873, 392, 'newsstand', -1), TR('Letreiro do bar', 880, 462, 'shopsign', 1), TR('Caixotes da feira', 830, 524, 'crates', -1),
  // morro
  TR('Portão', 690, 542, 'gate', 1), TR("Caixa-d'água", 620, 560, 'rooftank', -1), TR('Carrinho de feira', 550, 578, 'cart', 1), TR('Barraca do morro', 495, 640, 'stall', 1),
  TR('Tapume', 560, 675, 'hoarding', 1), TR('Caixotes do morro', 632, 671, 'crates', -1), TR('Poste do morro', 693, 720, 'pole', -1), TR('Andaime do morro', 610, 778, 'scaffold', 1),
  // baile
  TR('Paredão de som', 528, 778, 'speakers', 1), TR('Refletor', 455, 779, 'spotlight', -1), TR('Estrutura do palco', 378, 779, 'truss', 1), TR('Gerador', 300, 780, 'generator', -1),
  // Corcovado
  TR('Árvore da mata', 140, 632, 'tree', 1), TR('Rochas', -20, 607, 'rocks', 1), TR('Poste da serra', -105, 500, 'pole', -1),
  TR('Caminhonete', -130, 368, 'pickup', 1), TR('Pinheiro', -265, 312, 'pine', -1), TR('Grade lateral', -440, 90, 'railing', 1),
];

const big = (kind, name, x, z, half, branch, more = {}) => ({ kind, name, from: at(x, z) - u(half), to: at(x, z) + u(half), branch, ...more });
// Altura do voo, do lábio ao pouso, para pendurar as duas fileiras de caixas na trajetória.
const airY = (d) => 98 - 13 * (d / 48) ** 2;
const boxes = [28, 54, 80, 104, 122].flatMap((d) => [[5.5, 0], [-9, 1]].map(([lat, outer]) => ({ at: [LIP + u(d), lat], h: airY(d) - 1.5, outer })));

export default {
  id: 'rio', name: 'Rio de Janeiro', scale: 1, halfWidth: 12, verge: 2,
  boundary: 'wall', wallStyle: 'none', openLand: true, baseSurface: 0, brakePlan: true, laps: 3,
  points: R.points,
  widths: [
    { from: at(840, 0), to: at(880, 60), hw: 11 }, { from: at(880, 100), to: at(880, 480), hw: 10 },
    { from: at(850, 522), to: at(690, 700), hw: 8.5 }, { from: at(690, 740), to: at(640, 778), hw: 9 },
    { from: at(590, 778), to: at(262, 780), hw: 13 }, { from: at(225, 730), to: at(-446, 60), hw: 8.5 },
    { from: at(-440, -30), to: LIP, hw: 10 }, { from: LIP + u(4), to: at(-160, -46), hw: 17, blend: 12 },
  ],
  dirtVerge: false,
  surfaces: [{ from: LIP + u(4), to: at(-125, -22), type: 8 }, { from: at(142, -23), to: at(362, -23), type: 8 }, { from: at(840, 522), to: at(690, 700), type: 3 }],
  // areia fofa: castiga quem pousa na trajetória da fileira externa sem corrigir, e a beira da praia no desvio do ônibus
  sandPatches: [
    ...[134, 148, 162].map((d) => ({ at: LIP + u(d), d: -12, r: 6 })),
    { at: at(215, -46), d: -11, r: 6 }, { at: at(262, -46), d: 10, r: 5 }, { at: at(310, -46), d: -10, r: 6 },
  ],
  bridges: [{ from: at(805, 212), to: at(805, 318), surface: 0 }],
  riverHalf: 13, bridgeDepth: -0.9, bridgeCeiling: 12, bridgeWater: false, deckHeight: 0, bridgeDeathCause: 'chasm',
  profile: [
    [0, 0], [near(860, 0), 0], [near(880, 88), 6], [near(878, 500), 6], [near(740, 530), 10], [near(500, 600), 21], [near(560, 675), 27], [near(675, 669), 31],
    [near(690, 725), 38], [near(660, 778), 43], [near(560, 778), 45], [near(240, 780), 47], [near(205, 660), 51], [near(60, 610), 58], [near(-110, 600), 65],
    [near(-60, 487), 73], [near(-60, 400), 78], [near(-190, 350), 84], [near(-430, 160), 93], [near(-448, 10), 97], [near(-420, -46), 98], [near(-372, -46), 98],
  ],
  terrain: {
    box: [-1000, -560, 1240, 1200], cell: 5, reach: 57, noise: 2.4,
    ocean: { shore, polygon: [...shore, [1500, -900], [-1100, -900]] },
    zones: [{ from: at(880, 20), to: LIP, mode: 'hill', slope: 0.17 }, { from: at(-190, 350), to: LIP, mode: 'cut' }],
    peaks: [
      { x: 880, z: 290, h: 6, plateau: 210, r1: 285 }, // platô da Lapa: a garagem cabe embaixo da rua
      { x: 520, z: 700, h: 34, plateau: 120, r1: 330 }, { x: 420, z: 860, h: 96, plateau: 20, r1: 230 }, // morro
      { x: 0, z: 510, h: 60, plateau: 120, r1: 330 }, { x: -330, z: 400, h: 128, plateau: 30, r1: 300 }, // Corcovado
      { x: -500, z: 90, h: 96, plateau: 46, r1: 170 }, { x: -640, z: 420, h: 190, r1: 330 }, { x: 60, z: 980, h: 210, r1: 330 }, { x: 900, z: 1000, h: 180, r1: 330 },
    ],
  },
  landing: { from: LIP, to: at(-160, -46), limit: 79 },
  streets, blocks, traps, branches,
  signs: [{ at: [94, 18], dir: [1, 0], arrow: 'L' }, { at: [842, -18], dir: [1, 0], arrow: 'R' }, { at: [897, 470], dir: [0, 1], arrow: 'R' }],
  bigActions: [
    big('worksite', 'Prédio em obras', 618, 0, 9, 0, { side: 1 }),
    big('bridge', 'Viaduto da Lapa', 805, 265, 36, 1),
    big('landslide', 'Encosta do Corcovado', -124, 560, 8, 3, { side: -1 }),
    big('laje', 'Laje do baile', 430, 779, 9, 2, { side: 1, launch: [430, -190] }), // de onde sai o missil do submarino
  ],
  boxGroups: [at(20, 0), at(250, -46), at(500, 0), at(880, 40), at(850, 370), at(720, 535), at(560, 675), at(480, 779), at(20, 608), at(-180, 354), at(-410, 184)],
  boxes,
  barrels: false, scenery: { trees: 0, rocks: 0, houses: 0 },
  objects: blockObjects(blocks),
  landmarks: [
    { kind: 'palace', at: at(-30, 0), d: 44, height: 34 },
    { kind: 'lapa', at: at(880, 452), d: 0, height: 24 },
    { kind: 'cristo', at: at(-446, 40), d: 34, height: 44 },
  ],
  // trechos do cenário (render/rio.js e sim/cityBlocks.js)
  districts: [
    { kind: 'orla', from: LIP + u(200), to: at(880, 0) }, { kind: 'centro', from: at(880, 0), to: at(880, 520) },
    { kind: 'morro', from: at(880, 520), to: at(205, 690) }, { kind: 'mata', from: at(205, 690), to: LIP },
  ],
  // muretas sólidas: parapeito da laje e balaustrada do mirante (a da frente, no lábio, é a que o carro rompe)
  rails: [
    { kind: 'laje', from: at(570, 778), to: at(262, 780), side: 0 }, { kind: 'mirante', from: at(-452, 60), to: LIP - u(2), side: 0 },
  ],
  baile: { from: at(590, 778), to: at(262, 780), action: 3 },
  living: { people: [
    // praia e calçadão
    { from: LIP + u(170), to: at(-10, 0), count: 70, outfit: 'bather', d0: 1, d1: 26, side: -1 }, { from: at(-60, 0), to: at(100, 0), count: 60, outfit: 'tourist', d0: 1, d1: 14, side: -1, act: 'cheer' },
    { from: at(-60, 0), to: at(100, 0), count: 55, outfit: 'resident', d0: 1, d1: 9, side: 1, act: 'cheer' }, { from: at(160, -40), to: at(345, -46), count: 90, outfit: 'bather', d0: 2, d1: 26, side: -1 },
    { from: at(160, -40), to: at(345, -46), count: 40, outfit: 'surfer', d0: 1, d1: 16, side: -1 }, { from: at(395, 0), to: at(850, 0), count: 110, outfit: 'bather', d0: 14, d1: 60, side: -1 },
    { from: at(395, 0), to: at(850, 0), count: 80, outfit: 'tourist', d0: 1, d1: 13, side: -1 }, { from: at(395, 0), to: at(850, 0), count: 80, outfit: 'resident', d0: 1, d1: 8, side: 1 },
    { from: at(395, 0), to: at(850, 0), count: 18, outfit: 'vendor', d0: 1, d1: 6 }, { from: at(560, 0), to: at(680, 0), count: 14, outfit: 'worker', d0: 1, d1: 6, side: 1 },
    // Lapa
    { from: at(880, 50), to: at(880, 440), count: 120, outfit: 'resident', d0: 0.8, d1: 4.5 }, { from: at(880, 50), to: at(880, 510), count: 60, outfit: 'tourist', d0: 0.8, d1: 4.5 }, { from: at(880, 100), to: at(880, 510), count: 12, outfit: 'police', d0: 0.8, d1: 3 },
    // morro e baile
    { from: at(850, 522), to: at(620, 778), count: 150, outfit: 'resident', d0: 0.6, d1: 3 }, { from: at(850, 522), to: at(620, 778), count: 16, outfit: 'vendor', d0: 0.6, d1: 3 },
    { from: at(588, 778), to: at(262, 780), count: 190, outfit: 'dancer', d0: -2.6, d1: -0.6, act: 'dance', street: true }, { from: at(470, 779), to: at(330, 779), count: 40, outfit: 'clubber', d0: -3, d1: -0.6, act: 'dance', street: true },
    // mirante e chegada
    { from: at(-452, 60), to: at(-440, 0), count: 45, outfit: 'tourist', d0: 1.5, d1: 11, side: 1, act: 'cheer' }, { from: at(60, 610), to: at(-430, 160), count: 26, outfit: 'tourist', d0: 0.6, d1: 3 },
  ] },
  theme: {
    kind: 'rio', sky: ['#2f7fcb', '#8fc6ea', '#ffe3bb'], fog: [0xe6dccb, 520, 3400], hemi: [0xdcecff, 0xb89a74, 1.15],
    sun: [0xffdfa8, 3.1, -110, 95, -60], exposure: 1,
  },
};
