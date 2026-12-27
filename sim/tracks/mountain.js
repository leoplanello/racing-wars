// Passo da Montanha: serra de terra e pedra, ~3,4 min por volta (~7,9 mil u).
// Mesmo estilo da pista de teste (terra, rampas de salto, platô alto) e, no fim da volta, tres trechos novos:
// uma PRAIA com o mar a esquerda; a MONTANHA A, com pico, que a estrada sobe em espiral (2 voltas, montanha a esquerda, queda a direita,
// caixas na beirada); uma PONTE alta, por cima das voltas de baixo, ate a MONTANHA B, que tem uma rampa de salto e uma descida reta
// ate a largada. As rampas de salto ficam sempre em reta: o carro decola reto e pousa na estrada.
// A volta e horaria; a espiral curva a esquerda. O relevo (`terrain`) e a altura do piso (`profile`) sao coerentes: a estrada fica
// em cima da montanha (ver sim/terrain.js).
import { blockObjects, roadsideDecor, decorObjects } from '../streetkit.js';
import { makeRng } from '../rng.js';

const def = {
  id: 'mountain',
  name: 'Passo da Montanha',
  scale: 2.3,
  halfWidth: 14,
  verge: 1.5,
  boundary: 'wall',
  baseSurface: 2, // terra
  openLand: true, // em terra da para sair da estrada (muros solidos so na ponte e na parede da montanha)
  points: [
    [0, -110], [80, -112], [160, -104], [228, -70],
    [250, -10], [226, 50], [176, 82], [210, 124],
    [250, 168], [226, 214], [166, 238], [105, 234],
    [44, 233], [-16, 228], [-72, 218], [-128, 206],
    [-180, 170], [-212, 112], [-204, 48], [-222, -10],
    [-226.1, -56.5], [-227, -126.1], [-225.2, -191.3], [-223.9, -243.5],
    [-211.2, -274.2], [-180.4, -287], [-130.4, -287], [-87, -287],
    [-47.5, -296], [-14.1, -317.6], [9.4, -348.7], [20.6, -385.4],
    [18.5, -422.9], [4, -456.9], [-20.7, -483.3], [-52.4, -499.2],
    [-87, -503.3], [-120.1, -495.4], [-147.9, -477], [-167.3, -450.7],
    [-176.3, -420.1], [-174.3, -389], [-161.9, -361.1], [-141.3, -339.6],
    [-115.2, -326.8], [-87, -323.9], [-60.1, -330.7], [-37.9, -345.9],
    [-22.6, -367.2], [-15.8, -391.8], [-17.9, -416.5], [-28, -438.4],
    [-44.5, -455], [-65.1, -464.5], [-87, -466.3], [-107.4, -460.6],
    [-124.1, -448.7], [-135.3, -432.2], [-139.9, -413.7], [-137.9, -395.4],
    [-129.9, -379.5], [-117.5, -367.9], [-102.5, -361.6], [-87, -360.9],
    [-34.8, -360.9], [34.8, -360.9], [108.7, -360.9], [173.9, -360.9],
    [204.7, -348.1], [217.4, -317.4], [204.7, -286.6], [173.9, -273.9],
    [65.2, -242.6], [-42.8, -211.5], [-66.6, -195], [-77.9, -168.3],
    [-73.2, -139.7], [-53.9, -118.1], [-26.1, -110],
  ],
  // altura do piso por ponto de controle [indice, altura]: linear entre eles (a espiral segue o cone da montanha A)
  profile: [[27, 0], [27, 0], [28, 1.1], [29, 2.4], [30, 3.8], [31, 5.1], [32, 6.6], [33, 8], [34, 9.5], [35, 11], [36, 12.6], [37, 14.1], [38, 15.7], [39, 17.2], [40, 18.8], [41, 20.4], [42, 22], [43, 23.7], [44, 25.3], [45, 26.9], [46, 28.6], [47, 30.2], [48, 31.9], [49, 33.6], [50, 35.3], [51, 36.9], [52, 38.6], [53, 40.3], [54, 42.1], [55, 43.8], [56, 45.5], [57, 47.2], [58, 49], [59, 50.7], [60, 52.4], [61, 54.2], [62, 56], [63, 57.7], [64, 57.7], [65, 57.7], [66, 58.2], [67, 58.2], [68, 56.6], [69, 55], [70, 53.3], [71, 51.7], [72, 34], [73, 10], [74, 8], [75, 6], [76, 4], [77, 2], [78, 0]],
  surfaces: [
    { from: 0.3695, to: 0.4254, type: 8 }, // praia: areia
    { from: 0.1856, to: 0.2621, type: 3 }, // trecho de pedra nos grampos
    { from: 0.4713, to: 0.7751, type: 3 }, // pedra na espiral da montanha A (2.0: a descida da B e estrada de terra)
  ],
  bridges: [
    { from: 0.9911, to: 0.0442 }, // ponte de madeira sobre o desfiladeiro, passa pela largada
    { from: 0.7751, to: 0.8488 }, // ponte alta: do cume da montanha A ate o topo da B
  ],
  hills: [
    { from: 0.1327, to: 0.168, height: 7, rise: 80, fall: 40, rails: false }, // subida da serra ate um patamar
    { from: 0.2237, to: 0.2237, height: 3.6, rise: 20, fall: 0, rails: true }, // rampa de salto (em reta)
    { from: 0.2604, to: 0.2604, height: 3.6, rise: 20, fall: 0, rails: true }, // rampa de salto (em reta)
    { from: 0.3198, to: 0.3593, height: 12, rise: 70, fall: 70, rails: false }, // platô do cume
    { from: 0.9165, to: 0.9165, height: 3.6, rise: 20, fall: 0, rails: true, add: true }, // rampa de salto da montanha B (em reta, sobre a descida)
  ],
  // precipicios sem cerca: nas curvas de serra e o MAR a esquerda da praia
  chasms: [
    { from: 0.0707, to: 0.1193, side: -1, gap: 8, width: 60 },
    { from: 0.1944, to: 0.2188, side: 1, gap: 8, width: 55 },
    { from: 0.2808, to: 0.4242, side: -1, gap: 12, width: 60, water: true }, // costa oeste: mar a esquerda
  ],
  solidWalls: [{ from: 0.4713, to: 0.7675, side: -1 }], // a montanha: parede solida a esquerda da subida
  widths: [{ from: 0.0442, to: 0.0752, hw: 11 }], // garganta estreita depois da ponte
  boxGroups: [0.031, 0.0884, 0.1415, 0.1987, 0.2519, 0.3021, 0.3939, 0.9315],
  boxRows: [{ from: 0.4904, to: 0.7624, every: 110, side: 'R', inset: 4 }], // caixas na beirada da queda
  // relevo: montanha A (cone com pico) e montanha B (cupula achatada); a estrada fica embutida (sim/terrain.js)
  terrain: {
    box: [-1300, -1700, 1000, 800], // cobre todo o mapa visivel (o chao do mundo so aparece alem, sob a nevoa)
    cell: 5,
    reach: 70,
    noise: 4,
    rolling: { amp: 6, scale: 260 }, // colinas suaves nas planicies
    // o mar cobre todo o lado oeste do mapa; a margem (shore) acompanha a pista a ~27 u da linha central
    ocean: {
      shore: [[-305.1, 499.1], [-316.7, 493.8], [-328.2, 488.1], [-339.5, 482.2], [-350.6, 475.9], [-361.5, 469.2], [-372.3, 462.3], [-382.9, 454.9], [-393.3, 447.2], [-403.5, 439.1], [-413.4, 430.5], [-423, 421.4], [-432.3, 411.8], [-440.9, 402], [-449.1, 392.1], [-456.9, 381.9], [-464.5, 371.5], [-471.7, 360.8], [-478.6, 349.9], [-485.1, 338.7], [-491.3, 327.2], [-497.1, 315.4], [-502.3, 303.2], [-507, 290.6], [-511.1, 277.5], [-514.4, 264], [-516.5, 248.6], [-516.7, 233.6], [-515.5, 219.4], [-513.5, 205.9], [-510.8, 193.1], [-508, 180.9], [-505, 169.1], [-502.3, 157.8], [-499.8, 146.8], [-497.9, 136.4], [-496.7, 126.4], [-496.4, 117.2], [-497.1, 108.1], [-498.7, 98.3], [-501.1, 88.3], [-504.1, 78], [-507.6, 67.6], [-511.6, 56.9], [-515.8, 46], [-520.2, 34.9], [-524.7, 23.4], [-529.1, 11.5], [-533.3, -1.1], [-536.9, -14.5], [-539.5, -27.4], [-541.7, -40.1], [-543.4, -53], [-544.7, -65.8], [-545.5, -78.5], [-546.1, -91], [-546.6, -103.1], [-547, -115], [-547.4, -126.9], [-547.9, -139], [-548.3, -151.2], [-548.6, -163.3], [-548.9, -175.4], [-549.1, -187.5], [-549.3, -199.6], [-549.5, -211.7], [-549.6, -223.8], [-549.6, -235.9], [-549.7, -247.9], [-549.7, -260], [-549.7, -272.1], [-549.6, -284.1], [-549.5, -296.3], [-549.4, -308.4], [-549.2, -320.6], [-548.9, -332.7], [-548.6, -344.8], [-548.2, -356.8], [-547.8, -368.9], [-547.4, -380.9], [-547, -392.9], [-546.6, -404.9], [-546.2, -416.8], [-545.8, -428.8], [-545.5, -440.6], [-545.2, -452.2], [-545.2, -463.9], [-545.3, -475.7], [-545.4, -487.6], [-545.5, -499.7], [-545.5, -512], [-545.4, -524.5], [-544.9, -537.4], [-543.9, -550.6], [-542.1, -564.3], [-543, -640], [-560, -760], [-700, -900], [-860, -1000], [-900, -1250], [-880, -1640]],
      polygon: [[-305.1, 499.1], [-316.7, 493.8], [-328.2, 488.1], [-339.5, 482.2], [-350.6, 475.9], [-361.5, 469.2], [-372.3, 462.3], [-382.9, 454.9], [-393.3, 447.2], [-403.5, 439.1], [-413.4, 430.5], [-423, 421.4], [-432.3, 411.8], [-440.9, 402], [-449.1, 392.1], [-456.9, 381.9], [-464.5, 371.5], [-471.7, 360.8], [-478.6, 349.9], [-485.1, 338.7], [-491.3, 327.2], [-497.1, 315.4], [-502.3, 303.2], [-507, 290.6], [-511.1, 277.5], [-514.4, 264], [-516.5, 248.6], [-516.7, 233.6], [-515.5, 219.4], [-513.5, 205.9], [-510.8, 193.1], [-508, 180.9], [-505, 169.1], [-502.3, 157.8], [-499.8, 146.8], [-497.9, 136.4], [-496.7, 126.4], [-496.4, 117.2], [-497.1, 108.1], [-498.7, 98.3], [-501.1, 88.3], [-504.1, 78], [-507.6, 67.6], [-511.6, 56.9], [-515.8, 46], [-520.2, 34.9], [-524.7, 23.4], [-529.1, 11.5], [-533.3, -1.1], [-536.9, -14.5], [-539.5, -27.4], [-541.7, -40.1], [-543.4, -53], [-544.7, -65.8], [-545.5, -78.5], [-546.1, -91], [-546.6, -103.1], [-547, -115], [-547.4, -126.9], [-547.9, -139], [-548.3, -151.2], [-548.6, -163.3], [-548.9, -175.4], [-549.1, -187.5], [-549.3, -199.6], [-549.5, -211.7], [-549.6, -223.8], [-549.6, -235.9], [-549.7, -247.9], [-549.7, -260], [-549.7, -272.1], [-549.6, -284.1], [-549.5, -296.3], [-549.4, -308.4], [-549.2, -320.6], [-548.9, -332.7], [-548.6, -344.8], [-548.2, -356.8], [-547.8, -368.9], [-547.4, -380.9], [-547, -392.9], [-546.6, -404.9], [-546.2, -416.8], [-545.8, -428.8], [-545.5, -440.6], [-545.2, -452.2], [-545.2, -463.9], [-545.3, -475.7], [-545.4, -487.6], [-545.5, -499.7], [-545.5, -512], [-545.4, -524.5], [-544.9, -537.4], [-543.9, -550.6], [-542.1, -564.3], [-543, -640], [-560, -760], [-700, -900], [-860, -1000], [-900, -1250], [-880, -1640], [-1290, -1690], [-1290, 790], [-305.1, 790]],
    },
    // rio da planicie noroeste: nasce junto a montanha A e desagua no mar
    rivers: [{ points: [[-560, -1000], [-620, -1040], [-690, -1010], [-760, -1055], [-830, -1020], [-900, -1050], [-960, -1030]], width: 34, bank: 16, depth: 2.6 }],
    peaks: [
      { x: -200, z: -930, h: 96, r1: 270, power: 1.1, spire: 45, spireH: 14 },
      { x: 400, z: -730, h: 58.4, plateau: 100, r1: 330, power: 1.3 },
    ],
    zones: [{ from: 0.8438, to: 0.9494, mode: 'ridge', slope: 0.7 }], // descida da B: cumeeira
  },
  scenery: { trees: 650, rocks: 260, houses: 0 },
  living: {
    goats: [{ from: 0.32, to: 0.55, count: 14 }],
    people: [
      { crowd: true, from: 0.0, to: 0.1, count: 24, outfit: 'tourist', d0: 2, d1: 8 }, // 0.6.7: ponte, praia e montanha B cheias
      { from: 0.37, to: 0.425, count: 26, outfit: 'surfer', d0: 2, d1: 8 },
      { from: 0.85, to: 0.95, count: 18, outfit: 'camper', d0: 2, d1: 8 },
      { from: 0.125, to: 0.18, count: 12, outfit: 'tourist' }, { from: 0.48, to: 0.63, count: 22, outfit: 'camper' }],
  },
  breakables: [
    { from: 0.372, to: 0.423, count: 40, types: ['umbrella', 'beachchair', 'smallcrate'], d0: 1.2, d1: 7 }, // 0.6.7: praia
    { from: 0.78, to: 0.95, count: 40, types: ['smallcrate', 'tires', 'woodsign', 'pot'], d0: 0.8, d1: 5 },
    { from: 0.13, to: 0.72, count: 60, types: ['woodsign', 'smallcrate', 'tires', 'pot'], d0: 0.8, d1: 5 },
  ],
  theme: {
    kind: 'mountain',
    sky: ['#3d6fb0', '#8fb8e0', '#e6f0f7'],
    fog: [0xc3d6e6, 170, 780],
    hemi: [0xd8e8ff, 0x5c6068, 1.1],
    sun: [0xfff4e0, 2.5, -50, 95, 35],
    exposure: 1.05,
  },
};

// ------------------------------------------------------------------ 2.0: estrada de serra de verdade
// O tracado (pontos, perfil, espiral, ponte alta, praia) fica como estava: os testes de test/mountain.test.js cobrem ele.
// Por cima entram as ruas que a rota deixa: nas duas curvas fechadas do fim da volta a estrada reta segue em frente e um
// deslizamento a fecha; a rota contorna pelo mato do acampamento (trecho sem estrada marcada, com capim alto). A Estrada
// da Pedreira, reta no fim da praia, e o atalho e o desvio do guindaste da pedreira; a torre de alta tensao do lado do mar
// cai na estrada depois da segunda rampa e o desvio sobe o morro. Ruas laterais fechadas com cones e uma vila serrana
// na descida para a largada. Coordenadas de mundo (scale 2.3 ja aplicado); fracoes medidas com tools (tmp) em buildTrack.
const S = def.scale;
const E = (x, z, ux, uz, a, b) => [[x + ux * a, z + uz * a], [x + ux * b, z + uz * b]];
const streets = [
  { name: 'Estrada do Cume', pts: [[492, -766], [394, -628]], hw: 8, surf: 'dirt' }, // fechada pelo deslizamento
  { name: 'Estrada Velha', pts: [[-49, -502], [-178, -355]], hw: 8, surf: 'dirt' }, // fechada pelo deslizamento
  { name: 'Rua do Mirante', pts: E(21, 531, 0.09, -1, 12, 190), hw: 6, surf: 'dirt' },
  { name: 'Rua da Garganta', pts: E(478, -196, -0.49, 0.87, 12, 180), hw: 6, surf: 'dirt' },
  { name: 'Rua da Vila', pts: E(-116, -267, -0.43, 0.9, 12, 200), hw: 7, surf: 'asphalt' },
];
const blocks = [
  { kind: 'slide', at: [475, -741], dir: [-0.58, 0.82], hw: 8, arrow: 'L' }, // deslizamento no cume: contorna pelo mato
  { kind: 'slide', at: [-83, -463], dir: [-0.66, 0.75], hw: 8, arrow: 'R' }, // deslizamento na estrada velha: acampamento
  { kind: 'cones', at: [24, 501], dir: [0.09, -1], hw: 6 },
  { kind: 'cones', at: [463, -170], dir: [-0.49, 0.87], hw: 6 },
  { kind: 'cones', at: [-129, -240], dir: [-0.43, 0.9], hw: 7 },
];
const signs = [
  { at: [490, 159], dir: [-0.9, 0.44], arrow: 'L' }, // grampo de raio 22 antes da subida
  { at: [504, 331], dir: [0.76, 0.65], arrow: 'R' },
];
// rota densa (linear entre os pontos de controle) para afastar a decoracao da estrada
const route = [];
for (let i = 0; i < def.points.length; i++) {
  const [ax, az] = def.points[i], [bx, bz] = def.points[(i + 1) % def.points.length];
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) * S / 5);
  for (let k = 0; k < n; k++) route.push([(ax + ((bx - ax) * k) / n) * S, (az + ((bz - az) * k) / n) * S]);
}
const nearRoute = (x, z) => { let m = Infinity; for (const [px, pz] of route) m = Math.min(m, Math.hypot(x - px, z - pz)); return m; };
const objects = [...blockObjects(blocks)];
{ // vila serrana: casas dos dois lados da Rua da Vila e na beira da Estrada Velha
  const rng = makeRng(5150);
  for (const s of streets.slice(1)) {
    const [[ax, az], [bx, bz]] = s.pts, len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    for (let d = 20; d < len; d += 30 + rng() * 16) for (const sg of [-1, 1]) {
      const lat = sg * (s.hw + 16 + rng() * 4), x = ax + ux * d - uz * lat, z = az + uz * d + ux * lat;
      if (nearRoute(x, z) < 30 || blocks.some((b) => Math.hypot(b.at[0] - x, b.at[1] - z) < 24)) continue;
      if (objects.some((o) => o.type === 'house' && Math.hypot(o.x - x, o.z - z) < 18)) continue;
      objects.push({ type: 'house', x, z, yaw: Math.atan2(uz, ux) });
    }
  }
}
const decor = roadsideDecor({
  streets, route, blocks, seed: 23, every: [40, 90], clear: 26,
  avoid: objects.filter((o) => o.type === 'house').map((o) => [o.x, o.z, 15]),
});
objects.push(...decorObjects(decor));

Object.assign(def, {
  streets, blocks, signs, decor,
  // sim/scenery.js multiplica objects[].x/z pela escala; blocos, casas e construcoes ja estao em mundo, entao dividimos por S
  objects: objects.map((o) => ({ ...o, x: o.x / S, z: o.z / S })),
  brakePlan: true,
  ruralRoad: true, // terra de estrada com trilhas de pneu e asfalto gasto (render/streetkit.js) no lugar da terra de pista
  wallStyle: 'none', // estrada de serra: sem cerca dos dois lados...
  walls: [{ from: 0.4713, to: 0.7675, style: 'fence' }], // ...so o guard-rail na espiral, a beira da queda
  // as duas curvas fechadas cortadas pela estrada reta: a rota passa pelo mato (sem estrada marcada)
  unmarked: [{ from: 0.8619, to: 0.8813 }, { from: 0.9458, to: 0.9677 }],
  branches: [
    { from: 0.27, to: 0.3, bow: 10, hw: 7, name: 'desvio da torre pelo morro' },
    { from: 0.4283, to: 0.4664, bow: 1, hw: 8, name: 'Estrada da Pedreira' },
  ],
  bigActions: [
    { kind: 'pylon', name: 'Torre de alta-tensão', from: 0.276, to: 0.279, branch: 0, side: -1, d: 10 },
    { kind: 'crane', name: 'Guindaste da pedreira', from: 0.445, to: 0.449, branch: 1, side: -1, d: 9 },
  ],
});
def.living.people.push(
  { from: 0.8619, to: 0.8813, count: 10, outfit: 'camper', d0: 4, d1: 14 }, // acampamento no cume
  { from: 0.9458, to: 0.9677, count: 12, outfit: 'camper', d0: 4, d1: 14 }, // acampamento da estrada velha
  { from: 0.975, to: 0.995, count: 10, outfit: 'townsfolk', d0: 4, d1: 10 }, // vila
  { from: 0.43, to: 0.466, count: 6, outfit: 'miner', d0: 6, d1: 14 }, // pedreira
);
def.breakables.push({ from: 0.8619, to: 0.8813, count: 14, types: ['tent', 'smallcrate', 'pot'], d0: 0.5, d1: 6, road: 0.3 }, { from: 0.9458, to: 0.9677, count: 16, types: ['tent', 'smallcrate', 'tires'], d0: 0.5, d1: 6, road: 0.3 });

export default def;
