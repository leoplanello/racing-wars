// Water Hill: orla tropical ao meio-dia, ~5,5 mil u (~2 min/volta). Volta horaria; o mar fica ao sul.
// Avenida da orla na largada, depois quase tudo fora de estrada marcada: praia leste larga com ONDAS GIGANTES que
// varrem a faixa perto da agua (aviso: o mar recua), cabo do farol subindo pelo penhasco (sem grade; cair = mar),
// túnel de vidro sob a enseada, praia oeste do surfe com outra onda, porto com corredor de conteineres,
// vila de pescadores com barcos na areia e mangue raso. Golfinhos, baleia, gaivotas, caranguejos e tartarugas.
const S = 2.4;
const w = (pts) => pts.map(([x, z]) => [Math.round(x * S), Math.round(z * S)]);

// porto: corredor estreito de conteineres (1-2 carros), guindaste ao lado do cais
const objs = [];
for (let k = 0; k < 40; k++) {
  const f = 0.739 + k * 0.00135; // um conteiner a cada ~7 u: parede continua dos dois lados
  objs.push({ type: 'container', at: [f, -10.2], h: k % 3 }, { type: 'container', at: [f, 10.2], h: (k + 1) % 3 });
}
// vila de pescadores: casas, barcos na areia, barris e caixotes no meio do caminho
for (let k = 0; k < 12; k++) { // casas coloridas dos dois lados da rua de areia
  const f = 0.812 + k * 0.0055;
  objs.push({ type: 'hut', at: [f, (k % 2 ? 1 : -1) * (27 + (k % 3) * 3)], yaw: (k % 2 ? 0.1 : -0.1) });
}
objs.push(
  { type: 'boat', at: [0.818, 12], yaw: 0.6 }, { type: 'boat', at: [0.83, -10], yaw: -0.5 }, { type: 'boat', at: [0.842, 4], yaw: 1.4 },
  { type: 'boat', at: [0.853, -13], yaw: 0.3 }, { type: 'boat', at: [0.865, 9], yaw: 1.2 }, { type: 'boat', at: [0.874, -3], yaw: -1.1 },
  { type: 'barrel', at: [0.824, -4] }, { type: 'barrel', at: [0.8245, -2.5] }, { type: 'barrel', at: [0.848, 13] }, { type: 'barrel', at: [0.849, 14.5] },
  { type: 'barrel', at: [0.86, -1] }, { type: 'crate', at: [0.836, 2] }, { type: 'crate', at: [0.87, 15] }, { type: 'crate', at: [0.857, -16] },
);
// praias: guarda-vidas, quiosques e guarda-sois (tombam)
objs.push(
  { type: 'lifeguard', at: [0.335, 19] }, { type: 'lifeguard', at: [0.69, 18] },
  { type: 'hut', at: [0.3, 34] }, { type: 'hut', at: [0.375, 34] }, { type: 'hut', at: [0.665, 33] },
);
for (const [a, b, n] of [[0.285, 0.4, 12], [0.652, 0.712, 8]]) for (let k = 0; k < n; k++) {
  const f = a + ((k + 0.5) / n) * (b - a);
  objs.push({ type: 'umbrella', at: [f, 19 + (k % 3) * 4] });
}

// margem do mar: acompanha o lado esquerdo da pista (praia leste, cabo, praia oeste e cais) e sai do mapa nas pontas
const SHORE = [[1150,284], [582,284], [565,303], [546,319], [526,332], [506,342], [485,351], [465,359], [446,366], [426,372], [405,378], [383,383], [362,387], [342,390], [321,392], [301,394], [281,396], [259,398], [238,399], [218,399], [197,399], [178,399], [159,400], [140,401], [120,402], [100,404], [81,405], [63,408], [46,411], [32,415], [19,421], [6,430], [-5,440], [-15,451], [-23,463], [-35,474], [-45,488], [-48,506], [-50,525], [-51,544], [-52,564], [-44,584], [-47,603], [-49,622], [-48,642], [-48,661], [-46,681], [-45,700], [-43,720], [-41,737], [-37,755], [-32,775], [-28,795], [-25,818], [-24,842], [-27,865], [-31,887], [-38,909], [-46,931], [-55,954], [-69,978], [-90,998], [-113,1010], [-136,1018], [-161,1024], [-186,1027], [-213,1026], [-238,1021], [-262,1013], [-284,1003], [-306,990], [-326,973], [-345,950], [-354,923], [-358,898], [-363,876], [-366,855], [-368,835], [-370,816], [-372,794], [-373,772], [-373,751], [-374,731], [-374,712], [-375,694], [-366,674], [-368,654], [-370,634], [-372,615], [-375,596], [-379,578], [-378,559], [-385,541], [-392,524], [-401,509], [-411,495], [-427,491], [-444,491], [-460,488], [-476,484], [-494,481], [-513,479], [-532,477], [-549,476], [-567,477], [-586,478], [-606,479], [-626,481], [-647,482], [-669,482], [-689,481], [-710,481], [-730,480], [-752,478], [-774,476], [-796,471], [-817,459], [-832,441], [-852,432], [-870,423], [-887,408], [-903,394], [-918,380], [-932,363], [-944,345], [-952,326], [-960,306], [-966,287], [-971,267], [-975,247], [-979,227], [-981,206], [-983,186], [-984,165], [-984,145], [-984,125], [-985,105], [-1300,65]];

import { blockObjects, roadsideDecor, decorObjects, toMapUnits } from '../streetkit.js';

const def = {
  id: 'water',
  name: 'Water Hill',
  scale: S,
  halfWidth: 13,
  verge: 1.5,
  boundary: 'wall',
  baseSurface: 8, // areia
  openLand: true,
  wallStyle: 'none',
  bridgeWalls: false, // a própria parede do túnel segura o carro
  points: [
    // 0-3 avenida da orla (largada), indo para leste
    [-110, -190], [-20, -192], [70, -190], [150, -182],
    // 4-7 descida pelas dunas ate a praia leste
    [215, -150], [250, -90], [262, -20], [255, 50],
    // 8-13 praia leste para oeste (mar a esquerda)
    [228, 112], [175, 140], [115, 150], [55, 152], [5, 160], [-25, 190],
    // 14-21 cabo do farol: sobe pelo lado leste, contorna a ponta e volta pelo lado oeste
    [-32, 240], [-30, 300], [-22, 352], [-40, 396], [-85, 410], [-128, 388], [-140, 338], [-142, 285],
    // 22-26 pier estreito e praia oeste do surfe
    [-150, 232], [-172, 196], [-220, 184], [-280, 186], [-335, 180],
    // 27-30 porto (conteineres) subindo para o norte, cais com o mar a esquerda
    [-382, 152], [-402, 100], [-405, 40], [-400, -20],
    // 31-34 vila de pescadores e mangue, de volta a avenida
    [-385, -80], [-350, -132], [-300, -168], [-210, -188],
  ],
  // cabo do farol: sobe ate ~16 u no penhasco e desce do outro lado
  profile: [[13, 0], [14, 3], [15, 9], [16, 14], [17, 16], [18, 16.5], [19, 15], [20, 10], [21, 4.5], [22, 0]],
  surfaces: [
    { from: 0.95, to: 0.115, type: 0 }, // avenida de asfalto (largada)
    { from: 0.43, to: 0.6, type: 3 }, // trilha de pedra do cabo
    { from: 0.725, to: 0.8, type: 3 }, // concreto do cais
    { from: 0.885, to: 0.915, type: 9 }, // mangue raso (agua na canela: freia e espirra)
  ],
  // maior parte sem estrada marcada: dunas, praias, mirante do farol, vila e mangue
  unmarked: [
    { from: 0.115, to: 0.43 },
    { from: 0.505, to: 0.555 },
    { from: 0.6, to: 0.725 },
    { from: 0.8, to: 0.95 },
  ],
  bridgeDepth: -17,
  bridges: [{ from: 0.624, to: 0.641, dip: 13, surface: 3 }], // passagem submersa
  hills: [
    { from: 0.42, to: 0.61, height: 0.01, rise: 1, fall: 1, rails: false }, // penhasco sem grade
    { from: 0.205, to: 0.205, height: 3.4, rise: 18, fall: 0, rails: true }, // rampa sobre as dunas
    { from: 0.682, to: 0.682, height: 3.4, rise: 18, fall: 0, rails: true }, // rampa da praia do surfe
    { from: 0.845, to: 0.858, height: 2.6, rise: 32, fall: 32, rails: false }, // lombada da vila
  ],
  // largas (praias, mirante, vila) e gargalos de 1-2 carros (trilha do penhasco, pier, conteineres)
  widths: [
    { from: 0.13, to: 0.245, hw: 17 }, // dunas
    { from: 0.28, to: 0.405, hw: 25 }, // praia leste bem larga
    { from: 0.44, to: 0.495, hw: 7 }, // trilha estreita no penhasco
    { from: 0.51, to: 0.55, hw: 21 }, // mirante do farol
    { from: 0.624, to: 0.641, hw: 6.5, blend: 20 }, // pier estreito
    { from: 0.65, to: 0.715, hw: 24 }, // praia do surfe
    { from: 0.737, to: 0.795, hw: 6.8, blend: 25 }, // corredor de conteineres
    { from: 0.81, to: 0.878, hw: 21 }, // vila de pescadores
    { from: 0.885, to: 0.915, hw: 15 }, // mangue
  ],
  // ondas gigantes: varrem a faixa do mar da praia (o lado de terra fica seguro)
  hazards: [
    { kind: 'wave', tide: 3, from: 0.288, to: 0.338, d: [-38, -3], period: 11, warn: 2, active: 2.6, sweep: true },
    { kind: 'wave', tide: 3, from: 0.348, to: 0.398, d: [-38, -1], period: 13, warn: 2, active: 2.6, sweep: true },
    { kind: 'wave', tide: 3, from: 0.655, to: 0.71, d: [-37, -2], period: 12, warn: 2, active: 2.6, sweep: true },
  ],
  boxGroups: [0.035, 0.09, 0.16, 0.235, 0.3, 0.37, 0.46, 0.53, 0.585, 0.67, 0.73, 0.82, 0.87, 0.93],
  objects: objs,
  scenery: { trees: 150, rocks: 110, houses: 0 },
  current: { from: 0.562, to: 0.611, width: 6 },
  living: {
    kiosks: [0.016, 0.033, 0.05],
    goats: [{ from: 0.51, to: 0.55, count: 8 }],
    canopy: { from: 0.624, to: 0.641, radius: 8, marine: true },
    crabs: [{ from: 0.285, to: 0.4, count: 26 }, { from: 0.652, to: 0.712, count: 16 }],
    turtles: [{ from: 0.3, to: 0.39, count: 8 }],
    gulls: [{ from: 0.15, to: 0.4, count: 18 }, { from: 0.81, to: 0.88, count: 14 }],
    castles: [{ from: 0.285, to: 0.4, count: 10 }, { from: 0.652, to: 0.712, count: 6 }],
    lighthouse: { at: 0.53, lat: 48 },
    dolphins: [{ at: 0.632, lat: 0, crossing: true }, { at: 0.33, lat: -110 }, { at: 0.69, lat: -105 }, { at: 0.5, lat: -95 }],
    whale: { at: 0.36, lat: -82 },
    waterfall: { at: 0.585, lat: -24 },
    boats: [{ at: 0.31, lat: -190 }, { at: 0.53, lat: -200 }, { at: 0.7, lat: -170 }, { at: 0.77, lat: -80 }],
    crane: { at: 0.765, lat: -18 },
    mangrove: [{ from: 0.885, to: 0.915 }],
    extra: [
      { sp: 'dog', from: 0.29, to: 0.4, count: 8, d0: 1, d1: 9, walkR: 4 },
      { sp: 'dog', from: 0.98, to: 0.05, count: 5, d0: 1, d1: 6, walkR: 3 },
    ],
    // gente perto da pista: banhistas nas praias, pescadores e moradores na vila, campistas no cabo
    people: [
      { from: 0.4, to: 0.6, count: 18, outfit: 'camper', d0: 2, d1: 8 }, // 0.6.7: mais gente na estrada do farol e na saida da orla
      { crowd: true, from: 0.13, to: 0.25, count: 20, outfit: 'tourist', d0: 2, d1: 8 },
      { crowd: true, from: 0.98, to: 0.05, count: 26, outfit: 'tourist', d0: 2, d1: 8 },
      { crowd: true, from: 0.29, to: 0.4, count: 26, outfit: 'tourist', d0: 1.5, d1: 9 },
      { crowd: true, from: 0.652, to: 0.712, count: 16, outfit: 'tourist', d0: 1.5, d1: 8 },
      { crowd: true, from: 0.74, to: 0.8, count: 18, outfit: 'townsfolk', d0: 1.2, d1: 6 },
      { from: 0.05, to: 0.14, count: 10, outfit: 'townsfolk', d0: 2, d1: 7 },
      { from: 0.45, to: 0.55, count: 8, outfit: 'camper', d0: 2, d1: 8 },
      { crowd: true, from: 0.29, to: 0.4, count: 10, outfit: 'surfer', d0: 2, d1: 9 },
      { crowd: true, from: 0.98, to: 0.05, count: 8, outfit: 'cyclist', d0: 1.5, d1: 5, walkR: 3 }, // calcadao
      { crowd: true, from: 0.745, to: 0.795, count: 12, outfit: 'vendor', d0: 1, d1: 4 }, // feira de peixe no porto
      { crowd: true, from: 0.745, to: 0.795, count: 6, outfit: 'fisher', d0: 2, d1: 7 },
    ],
  },
  // destrutiveis espalhados na beira da pista (quebram e voam, quase sem atrasar)
  breakables: [
    { from: 0.13, to: 0.28, count: 30, types: ['trashcan', 'smallcrate', 'mailbox', 'pot'], d0: 0.8, d1: 5 }, // 0.6.7
    { from: 0.007, to: 0.1, count: 36, types: ['umbrella', 'beachchair', 'smallcrate'], d0: 1.2, d1: 7 },
    { from: 0.29, to: 0.4, count: 34, types: ['beachchair', 'trashcan', 'smallcrate'], d0: 1.2, d1: 7 },
    { from: 0.652, to: 0.712, count: 18, types: ['beachchair', 'trashcan'], d0: 1.2, d1: 6 },
    { from: 0.73, to: 0.81, count: 30, types: ['smallcrate', 'trashcan', 'tires', 'woodfence', 'pot'], d0: 1.0, d1: 6 },
    { from: 0.02, to: 0.16, count: 26, types: ['mailbox', 'trashcan', 'pot', 'woodsign'], d0: 0.8, d1: 5 },
    { from: 0.42, to: 0.6, count: 20, types: ['woodfence', 'woodsign', 'lantern'], d0: 0.8, d1: 5 },
  ],
  terrain: {
    box: [-1250, -800, 1100, 1350],
    cell: 5.5,
    reach: 60,
    noise: 2.5,
    rolling: { amp: 6, scale: 220 },
    peaks: [
      { x: -82 * S, z: 335 * S, h: 18, plateau: 28 * S, r1: 62 * S, power: 1.2 }, // macico do cabo
      { x: 120 * S, z: -300 * S, h: 60, r1: 130 * S, power: 1.2 }, // morros verdes ao norte
      { x: -430 * S, z: -280 * S, h: 50, r1: 110 * S, power: 1.2 },
    ],
    zones: [{ from: 0.41, to: 0.62, mode: 'ridge', slope: 1.25 }],
    ocean: { shore: SHORE, polygon: [...SHORE, [-1300, 1400], [1150, 1400]] },
    rivers: [
      { points: w([[-325, -100], [-345, -150], [-365, -210], [-380, -270]]), width: 26, bank: 12, depth: 1.4 }, // canal do mangue
    ],
  },
  theme: {
    kind: 'coast',
    sky: ['#3386da', '#88dafa', '#fffce5'],
    fog: [0xcceafa, 240, 1300],
    hemi: [0xfff7e7, 0x4f6a72, 1.05],
    sun: [0xfff6de, 2.6, -45, 98, 40],
    exposure: 1.05,
  },
};

// ------------------------------------------------------------------ 2.0: ruas da cidade de praia
// O tracado (orla, dunas, praias, cabo do farol, pier submerso, porto, vila e mangue) fica como estava: os testes cobrem ele.
// Por cima entram as ruas retas do bairro, do lado de dentro (o mar fica a esquerda): onde a rota desce para a areia a rua
// segue reta e esta fechada (obra na saida da avenida, feira no fim da praia leste), e uma rua lateral da avenida tem cones.
// No porto uma pilha de conteineres desaba no corredor e no fim da vila o posto da orla cai na estrada; cada um tem desvio
// pelas ruas de dentro (bots so entram com a estrutura no chao: na areia aberta um atalho a mais espalha o pelotao).
const streets = [
  { name: 'Rua das Dunas', pts: [[306, -447], [578, -271]], hw: 8, surf: 'asphalt' },
  { name: 'Rua do Mercado', pts: [[623, 61], [466, 320]], hw: 8, surf: 'asphalt' },
  { name: 'Travessa da Orla', pts: [[-3, -449], [-3, -280]], hw: 6, surf: 'asphalt' },
];
const blocks = [
  { kind: 'works', at: [370, -406], dir: [0.84, 0.54], hw: 8, arrow: 'R' },
  { kind: 'market', at: [583, 128], dir: [-0.52, 0.85], hw: 8, arrow: 'R' },
  { kind: 'cones', at: [-3, -432], dir: [0, 1], hw: 6 },
];
const route = [];
for (let i = 0; i < def.points.length; i++) {
  const [ax, az] = def.points[i], [bx, bz] = def.points[(i + 1) % def.points.length];
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) * S / 5);
  for (let k = 0; k < n; k++) route.push([(ax + ((bx - ax) * k) / n) * S, (az + ((bz - az) * k) / n) * S]);
}
const decor = roadsideDecor({ streets, route, blocks, seed: 41, every: [36, 70], clear: 26 });
Object.assign(def, {
  streets, blocks, decor,
  objects: [...(def.objects || []), ...toMapUnits([...blockObjects(blocks), ...decorObjects(decor)], def.scale)],
  branches: [
    { from: 0.7095, to: 0.763, bow: 1, hw: 7, botChance: 0, name: 'desvio do porto pela rua dos armazens' },
    { from: 0.8797, to: 0.9485, bow: 1, hw: 8, botChance: 0, name: 'desvio do posto pela rua do mangue' },
  ],
  bigActions: [
    { kind: 'containers', name: 'Contêineres do porto', from: 0.742, to: 0.747, branch: 0, side: -1, d: 10 },
    { kind: 'gasstation', name: 'Posto da orla', from: 0.928, to: 0.933, branch: 1, side: -1, d: 13 },
  ],
});

export default def;
