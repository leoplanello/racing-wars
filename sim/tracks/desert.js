// Death Mountain (refeita na 0.6.0): tudo em areia e terra, sem asfalto e sem perigo com hora marcada.
// Vila do garimpo na largada (tiroteio de faroeste entre bandidos e o xerife, so cenario), dunas com a manada de cavalos
// selvagens sempre galopando e redemoinhos que levantam o carro, subida da mesa e RAMPA na borda que joga o pelotao no
// fundo do CANION (leito seco), que passa POR BAIXO da ponte bamba; estrada que sobe a parede do canion ate a borda norte,
// PONTE BAMBA de tabuas por cima do leito onde os carros cairam, descida para a MINA (tunel dentro da montanha) e a
// ferrovia: o trem a vapor sai de um tunel, cruza a pista numa passagem de nivel (sino e fumaca) e entra em outro.
import { SURF } from '../track.js';

const points = [
  [0, 600],      // 0  largada na rua de terra da vila do garimpo
  [200, 600],    // 1  saida leste da vila
  [380, 580],    // 2  primeiras dunas
  [520, 520],    // 3  crista de duna
  [630, 420],    // 4  vale entre dunas (a manada cruza)
  [700, 290],    // 5  crista
  [720, 150],    // 6  vale
  [690, 20],     // 7  ultima duna, pe da mesa
  [610, -110],   // 8  subida da mesa
  [500, -200],   // 9  topo da mesa
  [390, -255],   // 10 borda do canion: RAMPA de salto
  [262, -291],   // 11 encosta de pouso (o carro voa da borda e pousa na descida)
  [170, -300],   // 12 fundo do canion (leito seco)
  [60, -300],    // 13 leito seco
  [-120, -295],  // 14 passa POR BAIXO da ponte bamba
  [-300, -300],  // 15 acampamento dos garimpeiros
  [-440, -330],  // 16 curva do leito
  [-520, -430],  // 17 estrada sobe a parede do canion
  [-450, -540],  // 18 grampo no alto
  [-300, -575],  // 19 borda norte
  [-170, -520],  // 20 curva para o sul
  [-125, -420],  // 21 cabeceira norte da ponte bamba
  [-120, -300],  // 22 PONTE BAMBA por cima do leito
  [-118, -190],  // 23 cabeceira sul
  [-110, -60],   // 24 descida da mesa
  [-130, 80],    // 25 boca do tunel da mina
  [-140, 220],   // 26 saida do tunel
  [-180, 360],   // 27 passagem de nivel da ferrovia
  [-240, 490],   // 28 estacao de trem
  [-150, 590],   // 29 alinhamento atras da grade de largada
];

const RIM = 27; // altura da borda do canion (o leito fica em 0)

// alturas por ponto de controle: dunas ondulando, mesa na altura da borda, leito do canion em 0
const profile = [
  [0, 0], [1, 0], [2, 2], [3, 6], [4, 1.5], [5, 7], [6, 2], [7, 5], [8, 16], [9, RIM], [10, RIM], [11, 4], [12, 0],
  [16, 0], [17, 13], [18, RIM], [23, RIM], [24, 15], [25, 6], [26, 6], [27, 1], [28, 0], [29, 0],
];

const peaks = [
  // MESA onde o canion e cortado (a borda da pista fica um pouco acima do topo)
  { x: -60, z: -420, r1: 520, h: 24, power: 0.35, plateau: 420 },
  { x: 500, z: -230, r1: 220, h: 24, power: 0.4, plateau: 110 },
  // buttes de arenito colados no canion: as paredes do leito sobem ate eles (40-50 u)
  { x: 120, z: -195, r1: 95, h: 50, power: 0.8, plateau: 40 },
  { x: 100, z: -420, r1: 95, h: 52, power: 0.8, plateau: 40 },
  { x: -300, z: -405, r1: 80, h: 46, power: 0.8, plateau: 30 },
  { x: -300, z: -195, r1: 80, h: 44, power: 0.8, plateau: 30 },
  { x: 290, z: -400, r1: 70, h: 48, power: 0.8, plateau: 25 },
  // montanha da mina (tunel)
  { x: -135, z: 150, r1: 170, h: 52, power: 1.0, plateau: 70 },
  // morro com o tunel leste da ferrovia
  { x: 230, z: 300, r1: 170, h: 40, power: 1.1, plateau: 60 },
  // serra oeste com o tunel oeste da ferrovia
  { x: -820, z: 380, r1: 240, h: 60, power: 1.1, plateau: 80 },
  // horizonte: mesas e pinaculos
  { x: 1000, z: 300, r1: 220, h: 55, power: 1.2, plateau: 60 },
  { x: 950, z: -420, r1: 200, h: 62, power: 1.2, plateau: 55 },
  { x: -900, z: -250, r1: 240, h: 64, power: 1.2, plateau: 70 },
  { x: 300, z: 980, r1: 220, h: 50, power: 1.2, plateau: 60 },
  { x: -380, z: 960, r1: 200, h: 46, power: 1.25, plateau: 50 },
];

const zones = [
  { from: 0.95, to: 0.30, mode: 'hill', slope: 0.35 },  // vila e dunas: relevo suave em volta
  { from: 0.30, to: 0.356, mode: 'ridge', slope: 0.6 }, // subida e topo da mesa
  // 0.357..0.612: canion (corte com paredes dos dois lados)
  { from: 0.615, to: 0.766, mode: 'ridge', slope: 0.55 }, // borda norte e ponte
  // 0.768..0.862: descida cortada e tunel
  { from: 0.876, to: 0.95, mode: 'hill', slope: 0.4 },
];

// vila do garimpo (largada), estacao de trem e garimpo: fora da faixa da pista; `ground` = assenta no relevo
// d < 0 = lado esquerdo (norte na vila), d > 0 = direito
const objs = [];
// rua principal continua dos dois lados (fachadas de faroeste lado a lado), com carrocas, bebedouros e palanques na frente
{
  const row = ['saloon', 'store', 'sheriff', 'store', 'saloon', 'store'];
  let n = 0;
  for (let f = 0.958; f < 1.034; f += 0.0052, n++) {
    const at = f % 1;
    if (Math.abs(at) < 0.004 || Math.abs(at - 1) < 0.004) continue; // vao do portico de largada
    for (const sg of [-1, 1]) {
      objs.push({ type: row[(n + (sg > 0 ? 3 : 0)) % row.length], at: [at, 24 * sg], ground: true });
      const ex = ['wagon', 'trough', 'hitchrail', null][(n * 3 + (sg > 0 ? 1 : 0)) % 4];
      if (ex) objs.push({ type: ex, at: [(at + 0.0024) % 1, 18.6 * sg], yaw: ex === 'wagon' ? 0.1 * sg : 0, ground: true });
    }
  }
  objs.push({ type: 'watertower', at: [0.952, -26], ground: true }, { type: 'windpump', at: [0.04, 27], ground: true });
}
objs.push(
  // estacao de trem ao lado da passagem de nivel
  { type: 'station', at: [0.915, 24], ground: true },
  { type: 'watertower', at: [0.925, 24], ground: true },
  // garimpo no leito do canion (clareira do acampamento)
  { type: 'minecart', at: [0.514, 13], yaw: 0.04 },
  { type: 'minecart', at: [0.531, -13], yaw: -0.04 },
  { type: 'tent', at: [0.517, -14], ground: true },
  { type: 'tent', at: [0.528, 14], ground: true },
  // boca da mina (dinamite que explode)
  { type: 'dynamite', at: [0.832, 9.6] },
  { type: 'dynamite', at: [0.833, -9.6] },
  { type: 'crate', at: [0.829, -10.5] },
);
// 1.0.0: explosivos na beira da trilha para a acao pequena (detonar a distancia): caixotes de dinamite do garimpo e
// barris de combustivel dos ranchos, sempre na borda (fora da linha de pouso das rampas)
for (const [f, side, type] of [[0.075, 'L', 'fuelbarrel'], [0.078, 'L', 'fuelbarrel'], [0.2, 'R', 'dynamite'], [0.285, 'L', 'fuelbarrel'], [0.288, 'L', 'fuelbarrel'],
  [0.47, 'R', 'dynamite'], [0.62, 'L', 'fuelbarrel'], [0.623, 'L', 'fuelbarrel'], [0.705, 'R', 'dynamite'], [0.78, 'L', 'fuelbarrel'], [0.955, 'R', 'dynamite'], [0.958, 'R', 'fuelbarrel']]) {
  objs.push({ type, at: [f, side], inset: 1.2 });
}

import { blockObjects, roadsideDecor, decorObjects } from '../streetkit.js';

const def = {
  // 1.1.2: postes, caixa d'agua, outdoor, pneus, fachada, andaime e guindaste (sim/traps.js, KINDS_BY_TRACK)
  id: 'desert',
  name: 'Death Mountain',
  barrels: false, // ja tem dinamite; nos canions o barril ficaria na linha de pouso das rampas
  scale: 1,
  halfWidth: 11,
  verge: 3,
  openLand: true,
  bridgeWater: false,
  bridgeWalls: false,  // ponte bamba sem guarda-corpo: cair dela e morte
  bridgeCeiling: -6,   // nao escava ravina sob a ponte: o vao e o proprio canion (a pista de baixo passa ali)
  bridgeEndClear: 0,
  riverHalf: 20,
  deckHeight: 1.2,
  rampLength: 16,
  baseSurface: SURF.DIRT, // trilha de areia batida (mesma aderencia e velocidade da areia solta: SURF_MU/SURF_SPEED)
  points,
  profile,
  boxGroups: [0.05, 0.17, 0.33, 0.47, 0.6, 0.74, 0.88],
  laps: 3,
  wallStyle: 'none',
  scenery: { trees: 0, rocks: 120, houses: 0 },
  objects: objs,
  widths: [
    { from: 0.955, to: 0.035, hw: 13, blend: 40 },  // rua da vila
    { from: 0.06, to: 0.25, hw: 17, blend: 50 },    // dunas largas
    { from: 0.345, to: 0.40, hw: 11, blend: 25 },   // rampa e queda para o canion
    { from: 0.40, to: 0.505, hw: 10, blend: 30 },   // leito do canion
    { from: 0.51, to: 0.535, hw: 15, blend: 25 },   // clareira do acampamento no leito
    { from: 0.545, to: 0.555, hw: 10, blend: 25 },
    { from: 0.565, to: 0.612, hw: 8.5, blend: 30 }, // estrada que sobe a parede
    { from: 0.731, to: 0.753, hw: 3.6, blend: 20 }, // ponte bamba: cabem 2 carros lado a lado
    { from: 0.836, to: 0.861, hw: 8.5, blend: 24 }, // tunel
  ],
  surfaces: [],  // areia em tudo (a rua da vila e o leito so mudam de cor no desenho)
  unmarked: [{ from: 0.0, to: 1.0 }], // sem faixa pintada: trilha na areia
  bridges: [
    { from: 0.731, to: 0.753, surface: SURF.WOOD }, // ponte bamba de tabuas por cima do leito do canion
  ],
  wobblyBridge: { from: 0.731, to: 0.753, sway: 1.6, push: 7, fall: true }, // balanca com o peso; cair dela e morte
  hills: [
    { from: 0.3555, to: 0.3556, height: 3.6, rise: 22, fall: 0, rails: false, add: true }, // RAMPA da borda: voo para o leito
    { from: 0.143, to: 0.148, height: 2.6, rise: 20, fall: 0, rails: false, add: true }, // rampa de duna
    { from: 0.905, to: 0.91, height: 2.2, rise: 18, fall: 0, rails: false, add: true },  // lombada depois dos trilhos
  ],
  solidWalls: [
    { from: 0.357, to: 0.612, side: 0, slope: 1.35 }, // CANION: paredes de rocha em camadas dos dois lados
    { from: 0.768, to: 0.83, side: 0, slope: 1.2 },   // descida cortada na mesa
    { from: 0.835, to: 0.862, side: 0, slope: 3.5 },  // tunel: rocha dos dois lados (teto em render/desert.js)
    { from: 0.862, to: 0.874, side: 0, slope: 1.6 },  // encosta da montanha na boca de saida
  ],
  tunnel: { from: 0.836, to: 0.861, roof: 14 }, // tunel da mina: o teto some na camera de cima quando ha carro dentro
  dustDevils: [
    // redemoinhos vagando pelas dunas (sempre visiveis): empurram, giram e LEVANTAM o carro, soltando-o sem matar
    { from: 0.07, to: 0.13, d: -4, ampS: 50, ampD: 13, r: 9.5, force: 22, spin: 2.2, lift: 15 },
    { from: 0.18, to: 0.24, d: 5, ampS: 44, ampD: 13, r: 9.0, force: 20, spin: -2.1, lift: 14 },
  ],
  movers: [
    // MANADA de cavalos selvagens: galopando bem visivel ao lado da pista e cruzando as dunas na diagonal
    { kind: 'horse', path: [[0.065, -34], [0.115, -20], [0.16, 4], [0.205, 24], [0.245, 36], [0.21, 48], [0.135, 38], [0.065, 18]],
      count: 30, spacing: 2.6, spread: 6.5, speed: 21, r: 1.5, effect: 'jolt', kick: 13, slow: 0.5 },
    { kind: 'horse', path: [[0.065, -34], [0.115, -20], [0.16, 4], [0.205, 24], [0.245, 36], [0.21, 48], [0.135, 38], [0.065, 18]],
      count: 14, spacing: 2.8, spread: 5, speed: 21, r: 1.5, effect: 'jolt', kick: 13, slow: 0.5, phase: 0.5 },
    // cowboys a cavalo correndo bem perto da vila (visiveis na camera principal)
    { kind: 'rider', path: [[0.94, -30], [0.975, -28], [0.025, -28], [0.065, -32], [0.065, -46], [0.0, -48], [0.94, -44]],
      count: 10, spacing: 5.5, spread: 2.5, speed: 17, effect: 'none' },
    // segundo bando do outro lado da vila, no sentido contrario
    { kind: 'rider', path: [[0.94, 34], [0.0, 48], [0.06, 46], [0.06, 32], [0.025, 28], [0.975, 28], [0.94, 30]],
      count: 9, spacing: 5.5, spread: 2.5, speed: 19, effect: 'none', phase: 0.3 },
    // bando no planalto do mirante, galopando colado na trilha
    { kind: 'rider', path: [[0.27, 22], [0.31, 24], [0.34, 30], [0.31, 42], [0.27, 36]],
      count: 7, spacing: 6, spread: 2.5, speed: 18, effect: 'none' },
    // TREM a vapor: sai do tunel oeste, cruza a pista na passagem de nivel e entra no tunel leste (tranco forte, sem matar)
    { kind: 'train', world: [[-650, 396], [-420, 384], [-180, 362], [0, 344], [118, 324]], open: true, gap: 560, smoothY: 40,
      count: 5, spacing: 10, speed: 26, r: 2.6, effect: 'jolt', kick: 24, slow: 0.2 },
  ],
  // tiroteio de faroeste (so cenario): bandidos contra o xerife, perto da pista para ficar bem visivel
  gunfight: [
    { at: 0.978, side: -1, a: 18, b: 33 },
    { at: 0.018, side: 1, a: 18, b: 33 },
    { at: 0.048, side: -1, a: 19, b: 34 },
    { at: 0.30, side: -1, a: 20, b: 35 },
    { at: 0.925, side: -1, a: 18, b: 32 },
  ],
  living: {
    cacti: [
      { from: 0.05, to: 0.3, count: 150 },
      { from: 0.865, to: 0.95, count: 60 },
      { from: 0.29, to: 0.35, count: 30 },
      { from: 0.62, to: 0.73, count: 30 },
    ],
    tumbleweeds: [
      { from: 0.06, to: 0.26, count: 12 },
      { from: 0.96, to: 0.04, count: 5 },
      { from: 0.40, to: 0.55, count: 6 },
    ],
    coyotes: [{ from: 0.62, to: 0.72, count: 5 }, { from: 0.87, to: 0.95, count: 4 }],
    lizards: [{ from: 0.40, to: 0.555, count: 16 }, { from: 0.06, to: 0.26, count: 10 }],
    vultures: [{ from: 0.40, to: 0.56, count: 8 }, { from: 0.72, to: 0.77, count: 5 }],
    horses: [{ from: 0.97, to: 0.03, side: -1, count: 6 }, { from: 0.92, to: 0.945, side: 1, count: 4 }],
    camp: { at: 0.522, lat: 15 },
    // cascaveis enroladas nas dunas, papa-leguas correndo no planalto e gado de chifre longo perto da vila
    extra: [
      { sp: 'snake', from: 0.06, to: 0.26, count: 12, d0: 1, d1: 7, walkR: 0.4 },
      { sp: 'roadrunner', from: 0.40, to: 0.55, count: 10, d0: 1, d1: 8, walkR: 4.5 },
      { sp: 'longhorn', from: 0.87, to: 0.95, count: 10, d0: 6, d1: 18, walkR: 1.5 },
    ],
    people: [
      { crowd: true, from: 0.87, to: 0.95, count: 20, outfit: 'townsfolk', d0: 1.2, d1: 7 }, // 0.6.7: estacao e acampamento mais cheios
      { from: 0.62, to: 0.73, count: 10, outfit: 'miner', d0: 1, d1: 5 },
      { crowd: true, from: 0.958, to: 0.032, count: 34, outfit: 'townsfolk', d0: 1.0, d1: 6 },
      { crowd: true, from: 0.965, to: 0.03, count: 12, outfit: 'cowboy', d0: 1.0, d1: 6 },
      { from: 0.41, to: 0.55, count: 16, outfit: 'miner', d0: 0.5, d1: 3 },
      { crowd: true, from: 0.92, to: 0.945, count: 12, outfit: 'tourist', d0: 1.5, d1: 7 },
      { from: 0.826, to: 0.834, count: 6, outfit: 'miner', d0: 0.5, d1: 2 },
      { from: 0.33, to: 0.348, count: 8, outfit: 'tourist', d0: 1, d1: 5 }, // mirante na borda, olhando o salto
    ],
  },
  breakables: [
    { from: 0.25, to: 0.35, count: 24, types: ['woodsign', 'skull', 'barrel', 'smallcactus'], d0: 0.8, d1: 6 }, // 0.6.7
    // nas bordas da rua e da trilha: barris, caixotes, fardos, cercas e cactos pequenos (fora da faixa de corrida)
    { from: 0.957, to: 0.033, count: 50, types: ['barrel', 'smallcrate', 'haybale', 'woodsign', 'pot', 'woodfence'], d0: 0.8, d1: 6 },
    { from: 0.05, to: 0.29, count: 70, types: ['smallcactus', 'woodfence', 'woodsign', 'haybale', 'skull'], d0: 0.8, d1: 8 },
    { from: 0.40, to: 0.61, count: 46, types: ['smallcrate', 'barrel', 'lantern', 'woodfence', 'smallcactus'], d0: 0.8, d1: 4 },
    { from: 0.62, to: 0.73, count: 22, types: ['woodsign', 'smallcactus', 'barrel', 'skull'], d0: 0.8, d1: 5 },
    { from: 0.865, to: 0.955, count: 40, types: ['barrel', 'smallcrate', 'haybale', 'woodfence', 'mailbox'], d0: 0.8, d1: 6 },
  ],
  terrain: {
    box: [-1000, -900, 1120, 1040],
    cell: 6,
    reach: 80,
    noise: 4,
    noWater: true,
    rolling: { scale: 120, amp: 10 }, // dunas suaves por todo lado
    peaks,
    zones,
  },
  theme: {
    kind: 'desert',
    sky: ['#2f6fc0', '#8fc2ea', '#f4dcb0'],
    fog: [0xf0cfa0, 320, 1450],
    hemi: [0xfff0d6, 0x8a5a36, 1.1],
    sun: [0xfff1d0, 3.0, 90, 160, 60],
    exposure: 1.08,
  },
};

// ------------------------------------------------------------------ 2.0: estradas de terra da cidade do faroeste
// O tracado (vila, dunas, canion, ponte bamba, tunel da mina, trem, manada e cavaleiros) fica como estava: os testes cobrem ele.
// Por cima entram as estradas retas que a rota deixa: no canto da vila uma carroca tombada fecha a rua e a rota corta pelo
// terreiro; a Rua da Igreja sai da vila fechada por uma carroca de feno. A estrada da caixa d'agua e o desvio quando a
// caixa d'agua e o outdoor da beira da estrada caem nas dunas (bots so entram nele com a estrutura no chao).
const streets = [
  { name: 'Rua da Igreja', pts: [[60, 600], [60, 430]], hw: 6, surf: 'dirt' },
  { name: 'Rua do Saloon', pts: [[-238, 500], [-20, 600]], hw: 7, surf: 'dirt' },
];
const blocks = [
  { kind: 'wagon', at: [60, 570], dir: [0, -1], hw: 6 },
  { kind: 'wagon', at: [-204, 515], dir: [0.91, 0.42], hw: 7, arrow: 'R' },
];
const route = [];
for (let i = 0; i < def.points.length; i++) {
  const [ax, az] = def.points[i], [bx, bz] = def.points[(i + 1) % def.points.length], S = def.scale || 1;
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) * S / 5);
  for (let k = 0; k < n; k++) route.push([(ax + ((bx - ax) * k) / n) * S, (az + ((bz - az) * k) / n) * S]);
}
const decor = roadsideDecor({ streets, route, blocks, seed: 53, every: [40, 80], clear: 26 });
Object.assign(def, {
  streets, blocks, decor,
  unmarked: [{ from: 0.9344, to: 0.9953 }], // 2.0: estrada de terra marcada; so o corte pelo terreiro (Rua do Saloon fechada) fica sem estrada
  signs: [{ at: [-190, 413], dir: [-0.53, 0.85], arrow: 'L' }], // curva fechada da entrada da vila
  objects: [...(def.objects || []), ...blockObjects(blocks), ...decorObjects(decor)],
  branches: [...(def.branches || []), { from: 0.1803, to: 0.275, bow: 15, hw: 8, botChance: 0, name: "estrada da caixa d'agua" }],
  bigActions: [...(def.bigActions || []),
    { kind: 'tower', name: "Caixa d'agua do rancho", from: 0.205, to: 0.209, side: 1, d: 11 },
    { kind: 'billboard', name: 'Outdoor da estrada', from: 0.236, to: 0.24, side: 1, d: 10 },
  ],
});
def.bigActions.slice(-2).forEach((a) => { a.branch = def.branches.length - 1; });

export default def;
