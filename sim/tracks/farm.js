// Farm Jump 2.0: estradas rurais de verdade (municipal de asfalto, estradas de terra e de cascalho em grade, como os
// acessos de um bairro rural). A rota anda pelas estradas e, em cada trecho, um bloqueio visivel fecha a estrada (carga
// derramada, obra, trator tombado, porteira fechada, arvore caida, carroca de feno tombada) e obriga uma curva fechada
// para dentro de uma lavoura ou do terreiro: trigo, girassol, flores, milharal e o terreiro da sede com o curral. A
// estrada continua do outro lado e a rota volta para ela. Cruzamentos e ruas laterais fechados com cones e cavaletes.
// Coordenadas de mundo (scale 1); fracoes da volta saem de `at(x, z)` (sim/streetkit.js), entao mudar a rota nao
// desloca nada. Desenho das ruas, bloqueios, setas, cercas e postes em public/host/render/streetkit.js.
import { makeRoute, blockObjects, roadsideDecor, decorObjects } from '../streetkit.js';
import { makeRng } from '../rng.js';

// ------------------------------------------------------------------ rota: [x, z, raio da curva]
// sentido horario na tela (z para baixo): municipal para o leste, S2 para o sul, S3 para o oeste, S4 para o norte
const ROUTE = [
  [-170, -400], // largada na estrada municipal, em frente a venda
  [60, -400, 28], [60, -540, 30], [260, -540, 30], [260, -400, 28], // carga derramada: volta pelo trigal
  [520, -400, 30], // obra no cruzamento: vira para o sul na estrada de terra
  [520, -150, 28], [380, -150, 30], [380, 60, 30], [520, 60, 28], // trator tombado: volta pelo girassol
  [520, 420, 35], // cruzamento: estrada de terra para o oeste
  [180, 420, 26], [180, 330, 26], [-20, 330, 26], [-20, 420, 26], // porteira fechada: atravessa o plantio de flores
  [-480, 420, 35], // cruzamento com a estrada de cascalho: para o norte
  [-480, 280, 28], [-620, 280, 30], [-620, -60, 30], [-480, -60, 28], // arvore caida: volta pelo milharal
  [-480, -160, 26], [-360, -160, 26], // carroca de feno tombada: entra no terreiro da sede
  [-360, -400, 30], // sai do terreiro pela porteira aberta e volta a municipal
];
const R = makeRoute(ROUTE);
const at = R.at;

// ------------------------------------------------------------------ ruas (o que a rota nao cobre continua desenhado)
const streets = [
  { name: 'Estrada Municipal', pts: [[-1150, -400], [1150, -400]], hw: 9, surf: 'asphalt' },
  { name: 'Estrada do Leste', pts: [[520, -1050], [520, 950]], hw: 8, surf: 'dirt' },
  { name: 'Estrada do Acude', pts: [[-1150, 420], [1150, 420]], hw: 8, surf: 'dirt' },
  { name: 'Estrada do Cascalho', pts: [[-480, -1050], [-480, 950]], hw: 8, surf: 'gravel' },
  { name: 'Ramal do Norte', pts: [[-60, -400], [-60, -1050]], hw: 6, surf: 'dirt' },
  { name: 'Ramal do Vizinho', pts: [[60, 420], [60, 950]], hw: 6, surf: 'dirt' },
];

// ------------------------------------------------------------------ bloqueios (dir = sentido de quem chega)
const E = [1, 0], W = [-1, 0], S = [0, 1], N = [0, -1];
const blocks = [
  { kind: 'spill', at: [86, -400], dir: E, hw: 9, arrow: 'L' }, // caminhao de feno tombado: entra no trigal
  { kind: 'works', at: [546, -400], dir: E, hw: 9, arrow: 'R' }, // obra na municipal depois do cruzamento
  { kind: 'tractor', at: [520, -124], dir: S, hw: 8, arrow: 'R' }, // trator tombado: entra no girassol
  { kind: 'gate', at: [154, 420], dir: W, hw: 8, arrow: 'R' }, // porteira fechada: entra nas flores
  { kind: 'tree', at: [-480, 254], dir: N, hw: 8, arrow: 'L' }, // arvore caida: entra no milharal
  { kind: 'wagon', at: [-480, -186], dir: N, hw: 8, arrow: 'R' }, // carroca de feno tombada: entra no terreiro
  // ruas laterais e continuacoes dos cruzamentos
  { kind: 'cones', at: [520, -462], dir: N, hw: 8 },
  { kind: 'cones', at: [-60, -452], dir: N, hw: 6 },
  { kind: 'cones', at: [520, 482], dir: S, hw: 8 },
  { kind: 'cones', at: [585, 420], dir: E, hw: 8 },
  { kind: 'cars', at: [-548, 420], dir: W, hw: 8 },
  { kind: 'cones', at: [-480, 485], dir: S, hw: 8 },
  { kind: 'cones', at: [-425, -400], dir: W, hw: 9 },
  { kind: 'cones', at: [60, 470], dir: S, hw: 6 },
];
// placas de seta uns 100 u antes de cada curva fechada (no acostamento, do lado de dentro da curva), grandes para a camera da TV
const signs = [
  { at: [-20, -414], dir: E, arrow: 'L' },
  { at: [420, -414], dir: E, arrow: 'R' },
  { at: [534, -245], dir: S, arrow: 'R' },
  { at: [290, 406], dir: W, arrow: 'R' },
  { at: [-466, 360], dir: N, arrow: 'L' },
  { at: [-466, -100], dir: N, arrow: 'R' },
].map((s) => ({ ...s, scale: 2.2 }));
// placa larga de chevrons em toda curva fechada (entradas e saidas das lavouras): logo depois da borda de fora, de frente
// para quem chega, apontando para onde a rota vira (sinal do produto vetorial entrada x saida: + = direita)
for (let i = 1; i < ROUTE.length; i++) {
  const [x, z, r] = ROUTE[i];
  if (!r) continue;
  const p = ROUTE[i - 1], n = ROUTE[(i + 1) % ROUTE.length], li = Math.hypot(x - p[0], z - p[1]);
  const dx = (x - p[0]) / li, dz = (z - p[1]) / li, turn = dx * (n[1] - z) - dz * (n[0] - x);
  signs.push({ at: [x + dx * 19, z + dz * 19], dir: [dx, dz], arrow: turn > 0 ? 'R' : 'L', board: true, scale: 1.2 });
}

// ------------------------------------------------------------------ desvios e acoes grandes
const branches = [
  { from: at(520, 138), to: at(520, 335), bow: 30, hw: 7, name: 'desvio do silo pelo pasto' },
  { from: at(-100, 420), to: at(-395, 420), bow: -42, hw: 7, name: 'desvio do posto pela roca' },
];
const bigActions = [
  { kind: 'silo', name: 'Silo da cooperativa', from: at(520, 226), to: at(520, 252), branch: 0, side: -1, d: 11 },
  { kind: 'gasstation', name: 'Posto da estrada', from: at(-238, 420), to: at(-268, 420), branch: 1, side: 1, d: 12 },
];

// ------------------------------------------------------------------ construcoes, carros parados, arvores
const route = R.points;
const nearRoute = (x, z) => { let m = Infinity; for (const [px, pz] of route) m = Math.min(m, Math.hypot(x - px, z - pz)); return m; };
const objects = [
  // terreiro da sede (a rota sobe por ele de z -160 a -400 em x -360)
  { type: 'barn', x: -420, z: -300, yaw: Math.PI / 2 },
  { type: 'silo', x: -318, z: -238 }, { type: 'silo', x: -312, z: -262 },
  { type: 'windmill', x: -425, z: -195 },
  { type: 'farmhouse', x: -300, z: -335, yaw: Math.PI / 2 },
  { type: 'tractor', x: -398, z: -360, yaw: 0.4 }, { type: 'tractor', x: -326, z: -192, yaw: -1.2 },
  // venda e posto na largada
  { type: 'store', x: -240, z: -428 },
  { type: 'gasstation', x: -5, z: -373 },
  { type: 'oldcar', x: -205, z: -384, yaw: 0.05 }, { type: 'jeep', x: -276, z: -385, yaw: -0.08 },
  { type: 'oldcar', x: -160, z: -415.5, yaw: Math.PI }, { type: 'oldcar', x: 8, z: -357, yaw: Math.PI / 2 },
  // carros parados nas estradas
  { type: 'oldcar', x: 536, z: 600, yaw: Math.PI / 2 }, { type: 'jeep', x: 506, z: -620, yaw: -Math.PI / 2 },
  { type: 'oldcar', x: -700, z: 404, yaw: 0 }, { type: 'oldcar', x: 820, z: -386, yaw: Math.PI },
  { type: 'tractor', x: 498, z: 700, yaw: Math.PI / 2 }, { type: 'oldcar', x: -464, z: -640, yaw: -Math.PI / 2 },
  // casas dos vizinhos (de frente para a estrada)
  ...[[-640, -436, 0], [-800, -440, 0], [-930, -436, 0], [700, -436, 0], [880, -440, 0], [-660, 456, 0], [-860, 452, 0], [760, 456, 0],
    [940, 456, 0], [562, -720, Math.PI / 2], [558, 760, Math.PI / 2], [-520, 700, Math.PI / 2], [-522, -760, Math.PI / 2], [96, 640, Math.PI / 2],
    [-100, -740, Math.PI / 2], [24, 760, Math.PI / 2]].map(([x, z, yaw]) => ({ type: 'house', x, z, yaw })),
  { type: 'farmhouse', x: 700, z: 130, yaw: 0 }, { type: 'barn', x: 720, z: 60, yaw: 0 }, { type: 'silo', x: 760, z: 110 },
  { type: 'farmhouse', x: -760, z: 120, yaw: Math.PI / 2 }, { type: 'barn', x: -790, z: 40, yaw: Math.PI / 2 },
  { type: 'farmhouse', x: 210, z: -700, yaw: 0 }, { type: 'barn', x: 290, z: -720, yaw: 0 }, { type: 'windmill', x: 160, z: -660 },
  ...blockObjects(blocks),
];
// eucaliptos e arvores enfileirados na beira das estradas, fora da rota, dos bloqueios e das construcoes
{
  const rng = makeRng(2027);
  const busy = objects.filter((o) => o.type !== 'container').map((o) => [o.x, o.z]);
  for (const s of streets) {
    const [[ax, az], [bx, bz]] = s.pts, len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    for (let d = 10; d < len; d += 13 + rng() * 16) {
      const sg = rng() < 0.5 ? -1 : 1, lat = sg * (s.hw + 8 + rng() * 6);
      const x = ax + ux * d - uz * lat, z = az + uz * d + ux * lat;
      if (nearRoute(x, z) < 30 || busy.some(([px, pz]) => Math.hypot(px - x, pz - z) < 16)) continue;
      if (blocks.some((b) => Math.hypot(b.at[0] - x, b.at[1] - z) < 26)) continue;
      objects.push({ type: 'tree', x, z, s: 0.9 + rng() * 0.6, sy: 1.1 + rng() * 0.7, yaw: rng() * 6.28 });
    }
  }
}
// construcoes miudas da beira da estrada (galpoes, casebres, caixas d'agua, lenha), com colisao
const FIELDS = [
  { x: 160, z: -470, w: 140, d: 76, crop: 'wheat' }, { x: 160, z: -640, w: 280, d: 120, crop: 'wheat' },
  { x: -185, z: -500, w: 180, d: 106, crop: 'wheat' }, { x: 380, z: -480, w: 170, d: 100, crop: 'plowed' },
  { x: 450, z: -45, w: 76, d: 150, crop: 'sunflower' }, { x: 290, z: -60, w: 104, d: 156, crop: 'sunflower' },
  { x: 430, z: -275, w: 96, d: 150, crop: 'sunflower' }, { x: 310, z: -275, w: 100, d: 150, crop: 'corn' },
  { x: 80, z: 225, w: 200, d: 90, crop: 'plowed' }, { x: -230, z: 280, w: 280, d: 160, crop: 'corn' },
  { x: -770, z: 110, w: 130, d: 300, crop: 'corn' }, { x: -240, z: -250, w: 90, d: 130, crop: 'pasture' },
  { x: 680, z: -240, w: 200, d: 200, crop: 'pasture' }, { x: 680, z: 260, w: 200, d: 220, crop: 'wheat' },
];
const decor = roadsideDecor({
  streets, route, blocks, seed: 77, rects: FIELDS,
  avoid: [
    ...objects.filter((o) => o.type !== 'container' && o.type !== 'tree').map((o) => [o.x, o.z, o.type === 'house' || o.type === 'barn' || o.type === 'farmhouse' ? 16 : 8]),
    [330, 560, 60], [300, 655, 70], // corrego e acude
    // desvios das acoes grandes (corda com barriga): nada construido em cima
    ...Array.from({ length: 9 }, (_, k) => [520 - 46 * Math.sin((Math.PI * k) / 8), 110 + (262 * k) / 8, 22]),
    ...Array.from({ length: 9 }, (_, k) => [-75 - (350 * k) / 8, 420 + 48 * Math.sin((Math.PI * k) / 8), 22]),
  ],
});
objects.push(...decorObjects(decor));
for (let k = objects.length - 1; k >= 0; k--) { // arvores enfileiradas nao ficam dentro das construcoes miudas
  const o = objects[k];
  if (o.type === 'tree' && decor.some((d) => Math.hypot(d.x - o.x, d.z - o.z) < 9)) objects.splice(k, 1);
}
// fardos de feno no terreiro e na beira do trigal (quebram)
for (const [x, z] of [[-338, -215], [-341, -222], [-382, -330], [-385, -336], [-379, -342], [40, -455], [34, -462], [290, -470]]) objects.push({ type: 'hay', x, z });

const flowerZone = { from: at(150, 330), to: at(10, 330) };

export default {
  id: 'farm',
  name: 'Farm Jump',
  scale: 1,
  halfWidth: 9,
  verge: 1.5,
  boundary: 'wall',
  baseSurface: 2,
  openLand: true,
  wallStyle: 'none',
  brakePlan: true, // bots freiam antes das curvas fechadas (sim/ai.js)
  points: R.points,
  streets,
  blocks,
  signs,
  decor,
  surfaces: [
    { from: at(-345, -400), to: at(45, -400), type: 0 }, // municipal de asfalto (largada)
    { from: at(275, -400), to: at(505, -400), type: 0 }, // municipal depois do trigal
  ],
  // lavouras e terreiro invadidos: sem estrada marcada (o chao e a lavoura)
  unmarked: [
    { from: at(60, -400), to: at(260, -400) },
    { from: at(520, -150), to: at(520, 60) },
    { from: at(180, 420), to: at(-20, 420) },
    { from: at(-480, 280), to: at(-480, -60) },
    { from: at(-480, -160), to: at(-360, -400) }, // terreiro de chao batido
  ],
  bridges: [{ from: at(362, 420), to: at(298, 420) }], // ponte estreita de tabuas sobre o corrego
  hills: [
    { from: at(398, -400), to: at(398, -400), height: 3.4, rise: 18, fall: 0, rails: true }, // rampa na municipal
    { from: at(520, -282), to: at(520, -282), height: 3.4, rise: 18, fall: 0, rails: true }, // rampa na estrada de terra
    { from: at(-140, 420), to: at(-140, 420), height: 3.4, rise: 18, fall: 0, rails: true }, // rampa na estrada do acude, antes do posto
    { from: at(380, -90), to: at(380, -60), height: 3.5, rise: 40, fall: 40, rails: false }, // lombada no girassol
    { from: at(-620, 150), to: at(-620, 150), height: 3.4, rise: 18, fall: 0, rails: true }, // rampa de terra no meio do milharal
    { from: at(150, -540), to: at(170, -540), height: 3, rise: 35, fall: 35, rails: false }, // lombada no trigal
  ],
  widths: [
    { from: at(-330, -400), to: at(20, -400), hw: 11, blend: 30 }, // largada larga (grade de 2 colunas)
    { from: at(60, -470), to: at(260, -470), hw: 13, blend: 25 }, // trigal
    { from: at(450, -150), to: at(450, 60), hw: 13, blend: 25 }, // girassol
    { from: at(362, 420), to: at(298, 420), hw: 7, blend: 15 }, // ponte estreita
    { from: at(180, 380), to: at(-20, 380), hw: 11, blend: 20 }, // flores
    { from: at(-550, 280), to: at(-550, -60), hw: 13, blend: 25 }, // milharal
    { from: at(-420, -160), to: at(-360, -260), hw: 8, blend: 20 }, // portao do terreiro (aperta)
    // cruzamentos e entradas das lavouras: a curva fechada ganha largura (boca da estrada e acostamento batido)
    ...ROUTE.filter((p) => p[2]).map(([x, z, r]) => {
      const f = at(x, z), d = (r * 0.7 + 4) / R.length;
      return { from: (f - d + 1) % 1, to: (f + d) % 1, hw: 12, blend: 14 };
    }),
  ],
  branches,
  bigActions,
  boxGroups: [at(-100, -400), at(160, -540), at(400, -400), at(520, -280), at(380, -80), at(520, 160), at(420, 420), at(80, 330), at(-150, 420), at(-620, 60), at(-360, -260)].sort((a, b) => a - b),
  objects,
  scenery: { trees: 260, rocks: 45, houses: 0 },
  living: {
    sunflowers: [{ from: at(452, -150), to: at(452, 60), extra: 16, gap: 2.3 }],
    wheat: [{ from: at(60, -470), to: at(260, -470), extra: 16 }],
    flowerFarm: [{ ...flowerZone, extra: 8, along: 0.55 }],
    pasture: [
      { from: at(-360, -200), to: at(-360, -380), cows: 14, pigs: 16, sheep: 10 }, // curral e terreiro
    ],
    chickens: [
      { from: at(-360, -170), to: at(-360, -390), count: 40 },
      { from: at(-300, -400), to: at(-120, -400), count: 14 },
    ],
    scarecrows: [
      { from: at(60, -480), to: at(260, -480), count: 3 },
      { from: at(400, -130), to: at(400, 40), count: 3 },
    ],
    people: [
      { crowd: true, from: at(-300, -400), to: at(-120, -400), count: 18, outfit: 'townsfolk', d0: 3, d1: 9 }, // venda da largada
      { from: at(-360, -180), to: at(-360, -390), count: 12, outfit: 'farmer', d0: 3, d1: 10 }, // terreiro
      { from: at(500, -400), to: at(520, -360), count: 6, outfit: 'miner', d0: 4, d1: 10 }, // operarios da obra
      { from: at(150, 420), to: at(-10, 330), count: 8, outfit: 'farmer', d0: 3, d1: 9 }, // colhendo flores
      { from: at(-150, 420), to: at(-350, 420), count: 8, outfit: 'townsfolk', d0: 4, d1: 10 }, // posto
      { from: at(520, 100), to: at(520, 380), count: 6, outfit: 'farmer', d0: 4, d1: 12 }, // cooperativa
    ],
  },
  breakables: [
    { from: at(-330, -400), to: at(40, -400), count: 22, types: ['mailbox', 'trashcan', 'smallcrate', 'pot', 'woodsign'], d0: 1, d1: 6 },
    { from: at(290, -400), to: at(500, -400), count: 14, types: ['woodsign', 'tires', 'smallcrate'], d0: 1, d1: 5 },
    { from: at(520, 90), to: at(520, 390), count: 18, types: ['haybale', 'smallcrate', 'tires', 'mailbox'], d0: 1, d1: 6 },
    { from: at(500, 420), to: at(200, 420), count: 14, types: ['mailbox', 'woodsign', 'haybale'], d0: 1, d1: 5 },
    { from: at(-45, 420), to: at(-450, 420), count: 20, types: ['tires', 'trashcan', 'smallcrate', 'mailbox'], d0: 1, d1: 6 },
    { from: at(-480, 400), to: at(-480, 300), count: 8, types: ['mailbox', 'haybale', 'woodsign'], d0: 1, d1: 5 },
    { from: at(-360, -180), to: at(-360, -390), count: 18, types: ['haybale', 'smallcrate', 'tires', 'pot'], d0: 1, d1: 7 },
  ],
  terrain: {
    box: [-1300, -1150, 1300, 1100],
    cell: 6,
    reach: 60,
    noise: 2,
    rolling: { amp: 5, scale: 230 },
    zones: [{ from: 0, to: 1, mode: 'hill', slope: 0.3 }],
    rivers: [
      { points: [[350, 120], [335, 300], [330, 420], [312, 560], [300, 700], [330, 860], [320, 1050]], width: 30, bank: 14, depth: 2.4 }, // corrego
      { points: [[230, 640], [300, 660], [380, 650]], width: 90, bank: 22, depth: 2.8 }, // acude
      { points: [[336, 370], [326, 470]], width: 64, bank: 16, depth: 2.6 }, // poco largo sob a ponte
    ],
  },
  // zonas de camera: no milharal (e no girassol alto) o carro some entre os pes; a camera da TV sobe e olha mais de cima
  camZones: [
    { from: at(-560, 280), to: at(-540, -60), h: 24, pitch: 9 }, // milharal
    { from: at(470, -150), to: at(460, 60), h: 17, pitch: 5 }, // girassol
  ],
  farm: {
    cornfield: { from: at(-620, 250), to: at(-620, -30), width: 58 },
    // lavouras fixas em volta das invasoes (a rota passa nas plantas que caem; estas ficam paradas a 30 u dela)
    fields: FIELDS,
  },
  theme: {
    kind: 'farm',
    sky: ['#2f79d0', '#79b6ec', '#dcefff'],
    fog: [0xcfe4f4, 300, 1500],
    hemi: [0xeaf4ff, 0x6f8f4a, 1.2],
    sun: [0xfff4e2, 3.1, -28, 135, 22],
    exposure: 1.0,
  },
};
