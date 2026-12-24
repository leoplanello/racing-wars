// Ponte do Rio 2.0: uma vila cortada por um rio. A rota anda pelas ruas de verdade (Rua do Comercio de asfalto, Rua da
// Igreja, Estrada do Rio e Estrada do Mirante, de terra) e, em cada trecho, um bloqueio visivel fecha a rua e obriga
// uma curva fechada para fora dela: a feira fecha o Comercio (volta pela praca de paralelepipedo), a obra fecha a Rua
// da Igreja (volta pelo camping), a arvore caida fecha a Estrada do Rio (volta pelo pasto das cabras) e o caminhao de
// mudanca fecha a Estrada do Mirante (volta pelos quintais). Largada na ponte velha; a Estrada do Rio cruza o rio
// numa segunda ponte, estreita; o mirante alto, sem cerca, fica antes da ultima curva. Mesmo molde da Farm Jump
// (sim/tracks/farm.js): coordenadas de mundo, fracoes por `at(x, z)`. O tracado antigo, que os testes de simulacao
// usam, esta congelado em test/fixtures/testcircuit.js.
import { makeRoute, blockObjects, roadsideDecor, decorObjects } from '../streetkit.js';
import { makeRng } from '../rng.js';

// ------------------------------------------------------------------ rota: [x, z, raio da curva] (sentido horario)
const ROUTE = [
  [40, -300], // largada no meio da ponte velha, para o leste
  [180, -300, 24], [180, -190, 24], [320, -190, 24], [320, -300, 24], // feira no Comercio: volta pela praca
  [540, -300, 30], // esquina da igreja: para o sul
  [540, -130, 26], [420, -130, 28], [420, 60, 28], [540, 60, 26], // obra na Rua da Igreja: volta pelo camping
  [540, 330, 32], // esquina da Estrada do Rio: para o oeste
  [400, 330, 26], [400, 450, 26], [240, 450, 26], [240, 330, 26], // arvore caida: volta pelo pasto das cabras
  [-480, 330, 32], // segunda ponte e o posto; esquina do Mirante: para o norte
  [-480, 230, 26], [-600, 230, 28], [-600, 40, 28], [-480, 40, 26], // caminhao de mudanca: volta pelos quintais
  [-480, -300, 30], // mirante; esquina do Comercio: para o leste, de volta a ponte
];
const R = makeRoute(ROUTE);
const at = R.at;

// ------------------------------------------------------------------ ruas
const streets = [
  { name: 'Rua do Comercio', pts: [[-1100, -300], [1100, -300]], hw: 9, surf: 'asphalt' },
  { name: 'Rua da Igreja', pts: [[540, -1000], [540, 1000]], hw: 8, surf: 'dirt' },
  { name: 'Estrada do Rio', pts: [[-1100, 330], [1100, 330]], hw: 8, surf: 'dirt' },
  { name: 'Estrada do Mirante', pts: [[-480, -1000], [-480, 1000]], hw: 8, surf: 'gravel' },
  { name: 'Rua da Praca', pts: [[250, -300], [250, -1000]], hw: 6, surf: 'asphalt' },
  { name: 'Rua do Porto', pts: [[-250, -300], [-250, 330]], hw: 6, surf: 'dirt' },
  { name: 'Travessa do Moinho', pts: [[120, 330], [120, 1000]], hw: 6, surf: 'dirt' },
];

// ------------------------------------------------------------------ bloqueios (dir = sentido de quem chega)
const E = [1, 0], W = [-1, 0], S = [0, 1], N = [0, -1];
const blocks = [
  { kind: 'market', at: [205, -300], dir: E, hw: 9, arrow: 'R' }, // feira: barracas e caixotes no meio do Comercio
  { kind: 'works', at: [540, -105], dir: S, hw: 8, arrow: 'R' }, // obra na Rua da Igreja
  { kind: 'tree', at: [375, 330], dir: W, hw: 8, arrow: 'L' }, // arvore caida na Estrada do Rio
  { kind: 'moving', at: [-480, 205], dir: N, hw: 8, arrow: 'L' }, // caminhao de mudanca tombado
  // continuacoes das esquinas e ruas laterais
  { kind: 'cones', at: [540, -362], dir: N, hw: 8 },
  { kind: 'cones', at: [605, -300], dir: E, hw: 9 },
  { kind: 'cones', at: [540, 395], dir: S, hw: 8 },
  { kind: 'cones', at: [605, 330], dir: E, hw: 8 },
  { kind: 'cars', at: [-548, 330], dir: W, hw: 8 },
  { kind: 'cones', at: [-480, 395], dir: S, hw: 8 },
  { kind: 'cones', at: [-480, -362], dir: N, hw: 8 },
  { kind: 'cones', at: [-545, -300], dir: W, hw: 9 },
  { kind: 'cones', at: [250, -352], dir: N, hw: 6 },
  { kind: 'cones', at: [-250, -250], dir: S, hw: 6 },
  { kind: 'cones', at: [-250, 280], dir: N, hw: 6 },
  { kind: 'cones', at: [120, 382], dir: S, hw: 6 },
];
// placas de seta uns 80-100 u antes de cada curva fechada, do lado de dentro
const signs = [
  { at: [95, -286], dir: E, arrow: 'R' },
  { at: [445, -286], dir: E, arrow: 'R' },
  { at: [526, -225], dir: S, arrow: 'R' },
  { at: [527, 272], dir: S, arrow: 'R' },
  { at: [-385, 316], dir: W, arrow: 'R' },
  { at: [-494, 300], dir: N, arrow: 'L' },
  { at: [-466, -250], dir: N, arrow: 'R' },
];

// ------------------------------------------------------------------ desvios e acoes grandes
const branches = [
  { from: at(540, 136), to: at(540, 250), bow: 24, hw: 7, name: 'desvio da caixa d agua pelo quintal da igreja' },
  { from: at(-115, 330), to: at(-395, 330), bow: -40, hw: 7, name: 'desvio do posto pela beira do rio' },
];
const bigActions = [
  { kind: 'tower', name: 'Caixa d agua da vila', from: at(540, 186), to: at(540, 200), branch: 0, side: -1, d: 10 },
  { kind: 'gasstation', name: 'Posto do Rio', from: at(-235, 330), to: at(-265, 330), branch: 1, side: 1, d: 12 },
];

// ------------------------------------------------------------------ construcoes
const route = R.points;
const nearRoute = (x, z) => { let m = Infinity; for (const [px, pz] of route) m = Math.min(m, Math.hypot(x - px, z - pz)); return m; };
// os dois desvios (corda com barriga, como em sim/track.js): nada construido em cima
const BRANCH_PTS = [
  ...Array.from({ length: 13 }, (_, k) => [540 - 24 * Math.sin((Math.PI * k) / 12), 136 + (114 * k) / 12]),
  ...Array.from({ length: 13 }, (_, k) => [-115 - (280 * k) / 12, 330 + 40 * Math.sin((Math.PI * k) / 12)]),
];
const nearBranch = (x, z) => { let m = Infinity; for (const [px, pz] of BRANCH_PTS) m = Math.min(m, Math.hypot(x - px, z - pz)); return m; };
const objects = [
  // praca: chafariz no meio, banca e postes em volta
  { type: 'fountain', x: 250, z: -245 },
  { type: 'kiosk', x: 222, z: -222 }, { type: 'kiosk', x: 282, z: -266 },
  ...[[205, -275], [295, -275], [205, -213], [295, -213]].map(([x, z]) => ({ type: 'lamp', x, z })),
  // comercio da rua principal
  { type: 'store', x: -160, z: -330 }, { type: 'diner', x: 400, z: -332 }, { type: 'garage', x: 480, z: -268, yaw: Math.PI },
  { type: 'busstop', x: -310, z: -285 }, { type: 'busstop', x: 140, z: -315, yaw: Math.PI },
  // camping: barracas, casinha da recepcao e carros de quem acampa
  ...[[470, -100], [492, -64], [458, -30], [500, 4], [466, 30], [378, -98], [366, -50], [384, -6], [360, 34]].map(([x, z], i) => ({ type: 'tent', x, z, yaw: i * 1.3 })),
  { type: 'hut', x: 480, z: -160 }, { type: 'oldcar', x: 512, z: -34, yaw: Math.PI / 2 }, { type: 'jeep', x: 392, z: 80, yaw: 0.3 },
  // pasto das cabras: cocho e feno
  { type: 'trough', x: 320, z: 395 }, { type: 'haybale', x: 290, z: 410 }, { type: 'haybale', x: 352, z: 382 },
  // quintais: casas de fundos viradas para a rota (a carroca fecha a rua da frente e o pelotao corta pelos quintais)
  ...[[-660, 70], [-662, 120], [-658, 172], [-545, 95], [-548, 150]].map(([x, z]) => ({ type: 'house', x, z, yaw: Math.PI / 2 })),
  { type: 'oldcar', x: -632, z: 205, yaw: 1.4 }, { type: 'tractor', x: -560, z: 60, yaw: 0.2 },
  // mirante: banca e postes no alto
  { type: 'kiosk', x: -456, z: -130 }, { type: 'lamp', x: -505, z: -100 }, { type: 'lamp', x: -505, z: -160 },
  // carros parados nas ruas
  { type: 'oldcar', x: -380, z: -314, yaw: 0 }, { type: 'jeep', x: 556, z: 560, yaw: Math.PI / 2 }, { type: 'oldcar', x: 700, z: -286, yaw: Math.PI },
  { type: 'oldcar', x: -700, z: 344, yaw: 0 }, { type: 'oldcar', x: -464, z: -560, yaw: -Math.PI / 2 }, { type: 'jeep', x: 236, z: -560, yaw: -Math.PI / 2 },
  ...blockObjects(blocks),
];
// casas da vila dos dois lados das ruas (fora da rota, do rio, da praca e dos bloqueios)
{
  const rng = makeRng(4041);
  const busy = () => objects.filter((o) => o.type !== 'container').map((o) => [o.x, o.z]);
  const rows = [
    { s: [-460, -300], e: [520, -300], ns: [0, 1] }, // Comercio (os dois lados)
    { s: [540, -260], e: [540, 300], ns: [1, 0] }, // Rua da Igreja
    { s: [520, 330], e: [-460, 330], ns: [0, 1] }, // Estrada do Rio
    { s: [-480, 300], e: [-480, -270], ns: [1, 0] }, // Mirante
    { s: [-250, -270], e: [-250, 300], ns: [1, 0] }, // Rua do Porto
    { s: [250, -330], e: [250, -900], ns: [1, 0] }, // Rua da Praca
    { s: [120, 360], e: [120, 900], ns: [1, 0] }, // Travessa do Moinho
  ];
  for (const r of rows) {
    const len = Math.hypot(r.e[0] - r.s[0], r.e[1] - r.s[1]), ux = (r.e[0] - r.s[0]) / len, uz = (r.e[1] - r.s[1]) / len;
    for (let d = 0; d < len; d += 34 + rng() * 14) {
      for (const sg of [-1, 1]) {
        const lat = sg * (25 + rng() * 4), x = r.s[0] + ux * d + r.ns[0] * lat, z = r.s[1] + uz * d + r.ns[1] * lat;
        if (Math.abs(x) < 120 || nearRoute(x, z) < 24 || nearBranch(x, z) < 24) continue; // rio, rota e desvios
        if (x > 160 && x < 340 && z > -320 && z < -170) continue; // praca
        if (busy().some(([px, pz]) => Math.hypot(px - x, pz - z) < 18)) continue;
        if (blocks.some((b) => Math.hypot(b.at[0] - x, b.at[1] - z) < 26)) continue;
        objects.push({ type: 'house', x, z, yaw: r.ns[0] ? Math.PI / 2 : 0 });
      }
    }
  }
  // arvores enfileiradas na beira das ruas de terra e na margem do rio
  for (const s of streets) {
    if (s.surf === 'asphalt') continue;
    const [[ax, az], [bx, bz]] = s.pts, len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    for (let d = 10; d < len; d += 16 + rng() * 18) {
      const lat = (rng() < 0.5 ? -1 : 1) * (s.hw + 9 + rng() * 5), x = ax + ux * d - uz * lat, z = az + uz * d + ux * lat;
      if (Math.abs(x) < 70 || nearRoute(x, z) < 26 || nearBranch(x, z) < 18) continue;
      if (busy().some(([px, pz]) => Math.hypot(px - x, pz - z) < 14) || blocks.some((b) => Math.hypot(b.at[0] - x, b.at[1] - z) < 26)) continue;
      objects.push({ type: 'tree', x, z, s: 0.9 + rng() * 0.6, sy: 1.1 + rng() * 0.6, yaw: rng() * 6.28 });
    }
  }
  for (let z = -900; z < 900; z += 22 + rng() * 20) { // margens do rio
    for (const sg of [-1, 1]) {
      const x = sg * (52 + rng() * 10);
      if (nearRoute(x, z) < 30) continue;
      objects.push({ type: 'tree', x, z, s: 0.9 + rng() * 0.5, sy: 1.2 + rng() * 0.5, yaw: rng() * 6.28 });
    }
  }
}
// galpoes, casebres, caixas d'agua e lenha nos fundos dos quintais, com colisao
const RECTS = [{ x: 250, z: -245, w: 150, d: 120 }, { x: 0, z: 0, w: 130, d: 2000 }]; // praca e rio
const decor = roadsideDecor({
  streets, route, blocks, seed: 91, rects: RECTS,
  avoid: [
    ...objects.filter((o) => o.type !== 'container' && o.type !== 'tree').map((o) => [o.x, o.z, o.type === 'house' ? 15 : 8]),
    ...BRANCH_PTS.map(([x, z]) => [x, z, 20]),
  ],
});
objects.push(...decorObjects(decor));
for (let k = objects.length - 1; k >= 0; k--) {
  const o = objects[k];
  if (o.type === 'tree' && decor.some((d) => Math.hypot(d.x - o.x, d.z - o.z) < 9)) objects.splice(k, 1);
}

export default {
  id: 'test',
  name: 'Ponte do Rio',
  scale: 1,
  halfWidth: 9,
  verge: 1.5,
  boundary: 'wall',
  baseSurface: 2,
  openLand: true,
  wallStyle: 'none',
  brakePlan: true,
  points: R.points,
  streets,
  blocks,
  signs,
  decor,
  surfaces: [
    { from: at(-450, -300), to: at(180, -300), type: 0 }, // Comercio de asfalto (largada e ponte)
    { from: at(180, -300), to: at(320, -300), type: 3 }, // praca de paralelepipedo
    { from: at(320, -300), to: at(525, -300), type: 0 },
  ],
  unmarked: [
    { from: at(540, -130), to: at(540, 60) }, // camping
    { from: at(400, 330), to: at(240, 330) }, // pasto das cabras
    { from: at(-480, 230), to: at(-480, 40) }, // quintais
  ],
  bridges: [
    { from: at(-75, -300), to: at(75, -300) }, // ponte velha (largada)
    { from: at(70, 330), to: at(-70, 330) }, // ponte estreita da Estrada do Rio
  ],
  hills: [
    { from: at(-380, -300), to: at(-380, -300), height: 3.4, rise: 18, fall: 0, rails: true }, // rampa no Comercio, antes da ponte
    { from: at(-600, 185), to: at(-600, 185), height: 3.4, rise: 18, fall: 0, rails: true }, // rampa de terra nos quintais
    { from: at(420, -70), to: at(420, -40), height: 3, rise: 32, fall: 32, rails: false }, // lombada no camping
    { from: at(-480, -70), to: at(-480, -190), height: 9, rise: 46, fall: 46, rails: false }, // mirante alto, sem cerca
  ],
  widths: [
    { from: at(-120, -300), to: at(120, -300), hw: 11, blend: 30 }, // ponte velha e grade de largada
    { from: at(250, -190), to: at(250, -190), hw: 12, blend: 30 }, // praca
    { from: at(420, -130), to: at(420, 60), hw: 12, blend: 25 }, // camping
    { from: at(400, 450), to: at(240, 450), hw: 12, blend: 25 }, // pasto
    { from: at(70, 330), to: at(-70, 330), hw: 7.5, blend: 15 }, // ponte estreita
    { from: at(-600, 230), to: at(-600, 40), hw: 11, blend: 25 }, // quintais
    ...ROUTE.filter((p) => p[2]).map(([x, z, r]) => {
      const f = at(x, z), d = (r * 0.7 + 4) / R.length;
      return { from: (f - d + 1) % 1, to: (f + d) % 1, hw: 12, blend: 14 };
    }),
  ],
  branches,
  bigActions,
  boxGroups: [at(-300, -300), at(250, -190), at(440, -300), at(420, -40), at(540, 180), at(320, 450), at(-200, 330), at(-600, 140), at(-480, -230)].sort((a, b) => a - b),
  objects,
  scenery: { trees: 160, rocks: 25, houses: 0 },
  living: {
    goats: [{ from: at(400, 330), to: at(240, 330), count: 16 }],
    people: [
      { crowd: true, from: at(-180, -300), to: at(140, -300), count: 26, outfit: 'tourist', d0: 3, d1: 9 }, // ponte velha
      { crowd: true, from: at(180, -300), to: at(320, -300), count: 22, outfit: 'townsfolk', d0: 3, d1: 10 }, // feira e praca
      { from: at(540, -130), to: at(540, 60), count: 18, outfit: 'camper', d0: 4, d1: 12 }, // camping
      { from: at(540, 100), to: at(540, 300), count: 8, outfit: 'townsfolk', d0: 4, d1: 10 }, // igreja
      { from: at(-130, 330), to: at(-380, 330), count: 8, outfit: 'townsfolk', d0: 4, d1: 10 }, // posto
      { from: at(-480, -70), to: at(-480, -190), count: 10, outfit: 'tourist', d0: 4, d1: 10 }, // mirante
    ],
  },
  breakables: [
    { from: at(-450, -300), to: at(-120, -300), count: 20, types: ['mailbox', 'trashcan', 'smallcrate', 'pot', 'woodsign'], d0: 1, d1: 6 },
    { from: at(180, -300), to: at(320, -300), count: 22, types: ['smallcrate', 'pot', 'trashcan', 'tires'], d0: 1, d1: 7 }, // feira
    { from: at(540, -130), to: at(540, 60), count: 14, types: ['smallcrate', 'tires', 'woodsign'], d0: 1, d1: 7 },
    { from: at(540, 100), to: at(540, 300), count: 12, types: ['mailbox', 'trashcan', 'pot'], d0: 1, d1: 5 },
    { from: at(500, 330), to: at(100, 330), count: 14, types: ['haybale', 'woodsign', 'mailbox'], d0: 1, d1: 6 },
    { from: at(-100, 330), to: at(-450, 330), count: 16, types: ['tires', 'trashcan', 'smallcrate', 'mailbox'], d0: 1, d1: 6 },
    { from: at(-480, 230), to: at(-480, 40), count: 14, types: ['pot', 'smallcrate', 'mailbox', 'tires'], d0: 1, d1: 6 },
    { from: at(-600, 220), to: at(-600, 50), count: 26, types: ['woodfence', 'woodfence', 'pot', 'trashcan'], d0: 0.5, d1: 4, road: 0.5 }, // cercas dos quintais, metade no caminho
  ],
  terrain: {
    box: [-1200, -1100, 1200, 1100],
    lowland: true, // o ponto mais alto e o aterro do mirante: sem rocha nem neve por altura (render/terrain.js)
    cell: 6,
    reach: 60,
    noise: 1.5,
    rolling: { amp: 3.5, scale: 240 },
    zones: [{ from: 0, to: 1, mode: 'hill', slope: 0.3 }],
    rivers: [{ points: [[18, -1100], [0, -600], [-6, -300], [8, 0], [0, 330], [-12, 700], [6, 1100]], width: 74, bank: 16, depth: 2.8 }],
  },
  theme: {},
};
