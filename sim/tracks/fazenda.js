// Fazenda: a fazenda americana do estudo "Farm" do dono. Uma volta de verao ao meio-dia em sete setores: portal e pasto,
// celeiro e curral, silos e milharal, rua principal e ferrovia, ponte e encosta, salto do acude, girassois e chegada.
// Norte = -z; a volta corre no sentido horario na tela. O acude ocupa o lado leste, entre a cidade e os girassois.
import { makeRoute, blockObjects } from '../streetkit.js';

const R = makeRoute([
  [0, 0], [-150, 0, 60], [-250, 75, 70], [-400, 70, 70], [-500, -15, 60], [-500, -340, 50], // a manada empurra para o pasto; flores
  [-210, -340, 55], [-130, -400, 45], [-130, -480, 38], [-230, -560, 50], [-420, -560, 60], // celeiro, curral e silos
  [-500, -660, 60], [-430, -780, 60], [-250, -830, 80], [-90, -815, 70], [0, -760, 60], // milharal e moinho
  [275, -760, 42], [275, -600, 42], [690, -600, 60], [760, -520, 50], [1000, -520, 45], [1060, -430, 45], // cidade, trilhos e ponte
  [1000, -300, 60], [440, -58, 70], [310, 70, 70], [170, 70, 55], [105, 0, 50], // encosta, salto, girassois e portal
]);
const at = R.at, u = (d) => d / R.length;
const near = (x, z) => R.points.reduce((b, p, i) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(R.points[b][0] - x, R.points[b][1] - z) ? i : b), 0);

// ---- salto do acude: o labio fica no alto da encosta; voo de ~4,8 s com subida igual para todos (sim/car.js, `leap`)
const LIP = at(826, -225), TOP = 30, SHORE = 5, GAP = 212, LEAP = { from: LIP, to: LIP + u(GAP), speed: 48, cap: 60, vy: 19, g: 10 };
const airY = (d) => TOP + LEAP.vy * (d / 50) - (LEAP.g / 2) * (d / 50) ** 2;

// Estado das acoes grandes, na ordem de `bigActions`. As cinco primeiras sao dos pilotos; as outras, do sorteio (sim/luck.js).
const AVIAO = 0, SILO = 1, TORRE = 2, VAGOES = 3, PONTE = 4, BOIADA = 5, COLHEDORAS = 6, CARRETA = 7, IRRIGACAO = 8, TREM = 9;
const route = (name, a, b, via, more) => ({ name, from: at(...a), to: at(...b), via, hw: 7, sync: true, grade: true, route: true, ...more });
const cut = (name, a, b, via, more) => ({ name, from: at(...a), to: at(...b), via, hw: 5, sync: true, grade: true, ...more });
const deck = (y) => ({ deck: true, grade: false, top: y });
// `soft`: a cerca branca do desvio quebra e deixa passar (sem parede invisivel)
const DAM = [[738, -436, 18], [796, -470, 50], [860, -480, 80], [924, -470, 50], [985, -440, 40], [1036, -402, 26]]; // crista da barragem: atalho com a ponte de pe, rota com ela no chao
const branches = [
  route('Faixa entre a asa e a fuselagem', [-500, -42], [-500, -146], [[-533, -66, 22], [-533, -122, 22]], { cover: 'aviao', open: true, when: (d) => d[AVIAO] }),
  route('Entrada pelo milho', [-262, -560], [-335, -807], [[-300, -512, 40], [-460, -500, 50], [-578, -640, 60], [-500, -822, 70]], { cover: 'milho', open: true, when: (d) => d[SILO] }),
  route('Oficina azul', [46, -760], [194, -760], [[82, -727, 30], [158, -727, 30]], { hw: 6, picket: true, cover: 'oficina', when: (d) => d[TORRE] }),
  route('Rampa dos vagões', [352, -600], [508, -600], [[388, -571, 30], [472, -571, 30]], { ...deck(9), prof: [[0, 0], [16, 0], [52, 8], [64, 8], [64.01, 0]], hw: 6.5, picket: true, cover: 'vagoes', when: (d) => d[VAGOES] }),
  route('Crista da barragem', [708, -590], [1026, -356], DAM, { ...deck(6), clear: true, ramp: 50, hw: 6, cover: 'barragem', when: (d) => d[PONTE] }),
  route('Faixa rente à cerca', [-500, -168], [-500, -270], [[-532, -192, 22], [-532, -246, 22]], { cover: 'colhedoras', open: true, when: (d) => d[COLHEDORAS] }),
  route('Acostamento dos fardos', [551, -600], [662, -599], [[582, -632, 26], [632, -632, 26]], { picket: true, cover: 'carreta', when: (d) => d[CARRETA] }),
  route('Pátio da cooperativa', [275, -652], [546, -600], [[320, -641, 30], [508, -641, 36]], { ...deck(9), grade: true, prof: [[0, 0], [124, 0], [170, 9], [188, 9], [234, 0]], hw: 9, picket: true, cover: 'patio', when: (d) => d[TREM] && !d[VAGOES] }),
  cut('Abertura da boiada', [-222, 58], [-465, 28], [[-290, 122, 50], [-420, 122, 50]], { hw: 8, cover: 'boiada', open: true, when: (d) => d[BOIADA] }),
  // os doze atalhos: dez abrem com um ponto ou explosao (`door`), dois sao livres
  cut('Porteira do bebedouro', [-262, 74], [-440, 40], [[-320, 26, 40], [-400, 20, 40]], { door: 'Porteira do bebedouro', cover: 'bebedouro' }),
  cut('Corredor da estufa', [-468, 14], [-500, -165], [[-464, -20, 14], [-464, -135, 24]], { hw: 4.5, door: 'Lona da estufa', cover: 'estufa' }),
  cut('Basculante', [-462, -340], [-205, -342], [[-428, -365, 24], [-236, -365, 24]], { ...deck(9), prof: [[0, 0], [8, 0], [44, 9], [92, 9], [104, 11], [104.01, 0]], hw: 4.5, door: 'Caçamba basculante', cover: 'basculante' }),
  cut('Baia dos fundos', [-430, -340], [-306, -340], [[-398, -314, 26], [-338, -314, 26]], { hw: 4.5, door: 'Divisória da baia', cover: 'baia' }),
  cut('Balança de grãos', [-246, -560], [-468, -716], [[-292, -608, 40], [-400, -690, 40]], { door: 'Cancela da balança', cover: 'balanca', when: (d) => !d[SILO] }),
  cut('Pomar do moinho', [-190, -828], [-22, -776], [[-120, -782, 50]], { cover: 'pomar', soft: true }),
  cut('Fundos da lanchonete', [218, -760], [275, -690], [[238, -722, 22]], { hw: 4.5, door: 'Grade da lanchonete', cover: 'lanchonete', when: (d) => !d[TORRE] }),
  cut('Doca da cooperativa', [275, -664], [336, -600], [[302, -632, 24]], { hw: 4.5, door: 'Prancha da doca', cover: 'doca', when: (d) => !d[VAGOES] && !d[TREM] }),
  cut('Estrada do vertedouro', [708, -590], [1026, -356], DAM, { ...deck(6), ramp: 50, hw: 6, door: 'Cancela do vertedouro', cover: 'barragem', when: (d) => !d[PONTE] }),
  cut('Claro dos pinheiros', [1022, -347], [925, -268], [[970, -316, 40]], { cover: 'pinheiros' }),
  cut('Caminho do apiário', [462, -68], [268, 70], [[372, -4, 60]], { door: 'Portão do apiário', cover: 'apiario', soft: true }),
  cut('Garagem da sede', [218, 70], [62, 0], [[180, 34, 40], [118, 22, 60]], { hw: 4.5, door: 'Porta da garagem', cover: 'garagem' }),
];

const W = [-1, 0], E = [1, 0], N = [0, -1], S = [0, 1];
const streets = [
  { name: 'Estrada Municipal', pts: [[-150, 0], [-900, 0]], hw: 9, surf: 'asphalt' },
  { name: 'Estrada do Norte', pts: [[-500, -340], [-500, -470]], hw: 7, surf: 'dirt' },
  { name: 'Estrada dos Silos', pts: [[-130, -480], [-60, -600], [0, -680], [0, -760]], hw: 6, surf: 'dirt' },
  { name: 'Rua Principal', pts: [[275, -760], [520, -760]], hw: 9, surf: 'asphalt' },
  { name: 'Rua do Coreto', pts: [[110, -760], [110, -960]], hw: 7, surf: 'asphalt' },
  { name: 'Rua da Cooperativa', pts: [[275, -600], [40, -600]], hw: 7, surf: 'asphalt' },
  { name: 'Estrada da Serra', pts: [[690, -600], [1180, -640]], hw: 7, surf: 'dirt' },
  { name: 'Estrada do Lago', pts: [[1060, -430], [1200, -250]], hw: 7, surf: 'dirt' },
  { name: 'Ramal da Sede', pts: [[310, 70], [330, 330]], hw: 6, surf: 'dirt' },
];
// Bloqueios fixos: o motivo de cada saida da rua fica a vista de quem chega.
const blocks = [
  { kind: 'herd', at: [-208, 0], dir: W, hw: 11, wing: 1, arrow: 'L' }, // a manada no asfalto: cerca aberta para o pasto
  { kind: 'combine', at: [-500, -384], dir: N, hw: 8, wing: 2, arrow: 'R' }, // colheitadeira em manutencao: entra no celeiro
  { kind: 'works', at: [303, -760], dir: E, hw: 9, wing: 1, arrow: 'R' },
  { kind: 'cars', at: [232, -600], dir: W, hw: 7, wing: 1, arrow: 'L' },
  { kind: 'cones', at: [110, -790], dir: N, hw: 7, wing: 0 },
  { kind: 'works', at: [752, -607], dir: E, hw: 7, wing: 1, arrow: 'R' },
  { kind: 'gate', at: [1085, -396], dir: [0.62, 0.78], hw: 7, wing: 1, arrow: 'R' },
  { kind: 'gate', at: [314, 112], dir: S, hw: 6, wing: 1, arrow: 'R' },
];

const TR = (name, x, z, kind, side) => ({ at: at(x, z), name, kind, side });
const traps = [
  // portal e pasto
  TR('Porteira lateral', -96, 0, 'farmgate', -1), TR('Aspersor', -300, 74, 'sprinkler', -1), TR('Fardo de feno', -370, 72, 'haybale', 1), TR('Balanço de pneu', -432, 50, 'tireswing', -1), TR('Mangueira de irrigação', -500, -72, 'hosereel', 1), TR('Estacas de flores', -500, -200, 'stakes', 1),
  // celeiro e curral
  TR('Pilha de feno', -500, -290, 'haystack', -1), TR('Sacos de ração', -440, -340, 'feedsacks', 1), TR('Talha do celeiro', -376, -340, 'hoist', 1), TR('Compressor', -290, -340, 'compressor', 1), TR('Barris', -222, -340, 'casks', 1), TR('Bebedouro', -160, -378, 'trough', 1), TR('Portão do curral', -130, -450, 'farmgate', -1), TR('Carrinho de ferramentas', -172, -520, 'toolcart', 1),
  // silos e milharal
  TR('Funil', -262, -560, 'hopper', 1), TR('Correia', -392, -560, 'conveyor', -1), TR('Carreta de grãos', -478, -630, 'graincart', 1), TR('Pivô de irrigação', -350, -802, 'pivot', 1), TR('Embarcadouro', -190, -828, 'chute', -1), TR('Moinho', -70, -806, 'millpump', -1),
  // rua principal e ferrovia
  TR('Letreiro da oficina', 26, -760, 'shopsign', 1), TR('Hidrante', 92, -760, 'hydrant', 1), TR('Caixas de fruta', 160, -760, 'crates', -1), TR('Toldo da lanchonete', 236, -758, 'awning', 1), TR('Carrinho da oficina', 275, -700, 'cart', -1), TR('Paletes', 288, -613, 'pallets', 1), TR('Porta do vagão', 424, -600, 'wagondoor', 1), TR('Painel de preços', 526, -600, 'pricesign', -1),
  // ponte e encosta
  TR('Cancela de manutenção', 692, -598, 'barrier', 1), TR('Válvula', 752, -530, 'valve', 1), TR('Troncos', 852, -520, 'logs', -1), TR('Prancha articulada', 940, -520, 'tiltbed', 1), TR('Carga de cascalho', 1052, -440, 'rocks', 1), TR('Galhos', 960, -284, 'branches', -1),
  // salto do acude: na subida e no pouso (ninguem precisa desviar no ar)
  TR('Bomba do píer', 1000, -310, 'pump', 1), TR('Guincho', 900, -258, 'winch', 1), TR('Caixa-d\'água', 560, -110, 'tanktower', -1), TR('Roda de pás', 494, -82, 'paddle', 1),
  // girassois e chegada
  TR('Carroça de abóboras', 416, -36, 'pumpkins', 1), TR('Pulverizador', 366, 14, 'sprayer', -1), TR('Caixas de sementes', 316, 62, 'seedboxes', 1), TR('Pilha de tábuas', 236, 70, 'pallets', -1), TR('Portão de serviço', 164, 62, 'farmgate', 1), TR('Cata-vento', 112, 10, 'petals', -1), TR('Reboque de pneus', 40, 0, 'tires', 1),
];

// Lavouras: tabuleiros de `w` x `d` que cabem na area, longe da pista, dos desvios, das ruas e dos trilhos (x = 442)
const lines = [...branches.map((b) => [at2(b.from), ...b.via, at2(b.to)]), ...streets.map((s) => s.pts), [[442, -1080], [442, -240]]];
function at2(f) { return R.points[Math.min(R.points.length - 1, Math.round(((f % 1) + 1) % 1 * R.points.length))]; }
const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const plots = (crops, x0, z0, x1, z1, w, d, m = 17) => {
  const out = [];
  for (let z = z0 + d / 2, j = 0; z + d / 2 <= z1; z += d + 5, j++) for (let x = x0 + w / 2, i = 0; x + w / 2 <= x1; x += w + 5, i++) {
    let ok = true;
    for (let a = -1; ok && a <= 1; a += 0.5) for (let b = -1; ok && b <= 1; b += 0.5) {
      const px = x + (a * w) / 2, pz = z + (b * d) / 2;
      ok = R.points.every((p) => Math.hypot(p[0] - px, p[1] - pz) > m) && lines.every((l) => l.every((q, k) => !k || segD(px, pz, l[k - 1], q) > 13));
    }
    if (ok) out.push({ x, z, w, d, crop: crops[(i + j * 2) % crops.length], alongX: j % 2 > 0 });
  }
  return out;
};
const fields = [
  ...plots(['pasture'], -378, -206, -196, -40, 86, 76), ...plots(['pasture', 'wheat'], -470, 142, -110, 330, 84, 60), ...plots(['wheat', 'sunflower', 'wheat'], -96, 168, 110, 330, 64, 50),
  ...plots(['wheat', 'plowed', 'corn', 'wheat'], -70, -550, 270, -330, 78, 48), ...plots(['plowed', 'wheat', 'pasture'], -180, -300, 60, -70, 72, 66), ...plots(['corn', 'wheat'], 290, -520, 600, -330, 62, 54),
  ...plots(['sunflower'], 90, -322, 610, -20, 38, 24, 38), ...plots(['sunflower'], 120, 98, 580, 330, 40, 26, 38), ...plots(['sunflower'], 400, -40, 580, 100, 34, 24, 38),
  ...plots(['wheat', 'corn'], -806, -470, -652, -40, 68, 58), ...plots(['wheat', 'plowed'], -806, -960, -606, -540, 60, 56, 100), ...plots(['pasture', 'wheat'], -300, -742, -70, -640, 66, 46, 22), ...plots(['plowed', 'wheat'], -806, 40, -520, 330, 70, 56, 40),
];

// Lavouras que a corrida invade: as plantas ficam na propria pista, caem ao toque e nao se levantam (render/fazendaLife.js)
const BANDS = [{ kind: 'flores', from: at(-500, -22), to: at(-500, -296), width: 130 }, { kind: 'girassois', from: LIP + u(208), to: at(300, 62), width: 36, tall: 0.8 }];

const ppl = (a, b, count, outfit, d0, d1, more) => ({ from: at(...a), to: at(...b), count, outfit, d0, d1, ...more });
const big = (kind, name, x, z, half, branch, more = {}) => ({ kind, name, from: at(x, z) - u(half), to: at(x, z) + u(half), branch, brief: true, ...more });

export default {
  id: 'fazenda', name: 'Fazenda', scale: 1, halfWidth: 11, verge: 2,
  boundary: 'wall', wallStyle: 'none', openLand: true, baseSurface: 0, brakePlan: true, laps: 3,
  points: R.points,
  widths: [
    { from: at(-270, 75), to: at(-420, 58), hw: 22 }, { from: at(-500, -40), to: at(-500, -285), hw: 19, blend: 30 },
    { from: at(-455, -340), to: at(-330, -340), hw: 8, blend: 30 }, { from: at(-300, -340), to: at(-215, -340), hw: 12, blend: 24 },
    { from: at(-480, -625), to: at(-140, -825), hw: 24, blend: 70 }, { from: at(20, -760), to: at(520, -600), hw: 10 },
    { from: at(770, -520), to: at(985, -520), hw: 8, blend: 30 }, { from: at(1000, -300), to: at(850, -235), hw: 8 },
    { from: LIP + u(GAP - 30), to: at(440, -58), hw: 22, blend: 40 }, { from: at(330, 50), to: at(230, 70), hw: 17 },
  ],
  surfaces: [
    { from: at(-215, 45), to: at(-10, -765), type: 2 }, { from: at(640, -600), to: at(130, 25), type: 2 },
  ],
  unmarked: [{ from: at(-262, 74), to: at(-500, -292) }, { from: LIP + u(170), to: at(420, -46) }, { from: at(-462, -606), to: at(-140, -825) }],
  climbEase: 0.35, botReverse: true, routes: true, luck: true, leap: LEAP,
  landing: { from: LIP, to: at(440, -58), limit: 60 },
  walls: [{ from: at(-428, -340), to: at(-352, -340), style: 'none' }],
  bridges: [{ from: at(800, -520), to: at(960, -520), overpass: true, surface: 1 }],
  riverHalf: 13, bridgeDepth: -3, bridgeWater: false, deckHeight: 0, bridgeDeathCause: 'fall',
  profile: [
    [0, 1.5], [near(-150, 0), 1.5], [near(-330, 74), 6], [near(-470, 14), 3], [near(-500, -100), 2], [near(-500, -300), 2], [near(-210, -340), 2], [near(-130, -440), 2.5],
    [near(-250, -560), 3], [near(-420, -560), 3], [near(-500, -660), 5], [near(-430, -780), 9], [near(-190, -828), 17], [near(-110, -818), 17], [near(-20, -775), 6], [near(40, -760), 4],
    [near(690, -600), 4], [near(800, -520), 6], [near(960, -520), 6], [near(1055, -430), 7], [near(1000, -310), 11], [near(850, -235), 28], [near(826, -225), TOP], [near(628, -139), SHORE], [near(440, -58), 3.5],
    [near(310, 60), 2], [near(170, 70), 1.5], [R.points.length, 1.5],
  ],
  terrain: {
    box: [-820, -1080, 1280, 380], cell: 5, reach: 60, noise: 2, rolling: { amp: 3.4, scale: 170 },
    zones: [{ from: at(-500, -660), to: at(0, -760), mode: 'hill', slope: 0.16 }, { from: at(1060, -430), to: LIP, mode: 'hill', slope: 0.6 }],
    rivers: [
      { points: [[880, -900], [872, -700], [880, -520], [872, -400]], width: 104, bank: 16, depth: 4 },
      { points: [[860, -430], [800, -340], [735, -220], [700, -110], [690, 40], [720, 130]], width: 168, bank: 20, depth: 5 },
    ],
    peaks: [
      { x: 230, z: -690, h: 4, plateau: 350, r1: 520 }, { x: -330, z: -345, h: 2, plateau: 130, r1: 230 }, { x: -330, z: -560, h: 3, plateau: 60, r1: 160 }, { x: 40, z: 20, h: 1.5, plateau: 160, r1: 260 }, // cidade, terreiro, silos e sede em patamares
      { x: 880, z: -700, h: 4.6, plateau: 245, r1: 330 }, // margens altas da represa (agua de cima em render/fazenda.js)
      { x: -300, z: -1000, h: 16, plateau: 60, r1: 220 }, { x: 1180, z: -760, h: 34, plateau: 30, r1: 240 }, { x: 1200, z: -120, h: 26, plateau: 30, r1: 220 }],
  },
  farm: { cornfield: { from: at(-440, -572), to: at(-150, -826), width: 86, high: 0.7, trail: 2.3 }, bands: BANDS, fields, only: true, face: [0, 0, 95, 62, -20] },
  boxGroups: [at(-60, 0), at(-340, 74), at(-500, -230), at(-270, -340), at(-330, -560), at(-420, -785), at(60, -760), at(300, -600), at(682, -600), at(1050, -450), at(400, -20), at(200, 70)],
  boxes: [40, 80, 120, 160, 196].flatMap((d, i) => [[6, 0], [-6, 18]].map(([lat, s]) => ({ at: [LIP + u(d + s), lat], h: airY(d + s) - 1, outer: i % 2 }))),
  sandPatches: [[-28, -7], [-16, -10], [-4, -6], [8, -10], [20, -7]].map(([s, d]) => ({ at: at(266, 70) + u(s), d: -d, r: 7.5, event: IRRIGACAO })),
  streets, blocks, traps, branches,
  bigActions: [
    big('plane', 'Avião pulverizador', -500, -94, 8, 0, { side: -1, fall: 0.85, view: { hit: [-524, 11, -142, -500, 7, -86] } }), big('grain', 'Silo de grãos', -352, -560, 8, 1, { side: 1, fall: 2 }),
    big('watertower', 'Torre de água', 122, -760, 8, 2, { side: -1, fall: 2 }), big('derail', 'Trem de carga', 442, -600, 8, 3, { side: 1, fall: 1.5 }),
    big('bridge', 'Ponte do açude', 880, -520, 44, 4),
    big('stampede', 'Boiada', -300, 76, 8, 8, { side: -1, auto: true, free: true, lead: 2.2, fall: 1.8, view: { hit: [-356, 24, 58, -300, 4, 86] } }), big('harvesters', 'Colheitadeiras', -500, -218, 8, 5, { side: -1, auto: true, lead: 1.2, fall: 1.8 }),
    big('haytruck', 'Carreta de feno', 608, -600, 8, 6, { side: 1, auto: true, lead: 1.4, fall: 2.8, view: { hit: [584, 11, -607, 622, 5, -598] } }), big('pipe', 'Irrigação', 266, 70, 20, undefined, { side: 1, auto: true, free: true }),
    big('freight', 'Trem de passagem', 442, -600, 8, 7, { side: 1, auto: true, pass: 6, rows: 2, view: { hit: [386, 11, -607, 444, 5, -600] } }),
  ],
  living: {
    people: [
      // portal: publico nas cercas dos dois lados; sede, estufa e curral
      ppl([60, 0], [-60, 0], 90, 'townsfolk', 1.6, 6, { act: 'cheer' }), ppl([60, 0], [-60, 0], 60, 'farmer', 1.6, 6, { act: 'cheer' }), ppl([200, 70], [120, 50], 40, 'townsfolk', 2, 7, { act: 'cheer' }),
      ppl([-470, 10], [-500, -60], 8, 'farmer', 3, 9), ppl([-500, -300], [-470, -338], 10, 'worker', 2, 8), ppl([-335, -340], [-150, -380], 34, 'cowboy', 2, 9), ppl([-150, -540], [-420, -560], 24, 'worker', 2, 10),
      // cidade: calcadas da rua principal, oficina, coreto e esquina
      ppl([4, -760], [262, -760], 110, 'resident', 0.8, 4.6), ppl([4, -760], [262, -760], 50, 'townsfolk', 0.8, 4.6), ppl([20, -760], [240, -760], 30, 'resident', 0.8, 4, { act: 'cheer' }), ppl([84, -760], [156, -760], 12, 'worker', 3, 9, { side: 1 }), ppl([275, -745], [275, -640], 40, 'resident', 0.8, 5),
      // cooperativa, estacao, posto
      ppl([300, -600], [420, -600], 22, 'worker', 3, 16, { side: -1 }), ppl([370, -600], [430, -600], 34, 'resident', 3, 12, { side: 1, act: 'cheer' }), ppl([530, -600], [600, -600], 14, 'worker', 3, 12), ppl([700, -600], [770, -530], 12, 'fisher', 2, 8),
      // subida, pouso e girassois
      ppl([1050, -440], [1010, -330], 18, 'townsfolk', 2, 7), ppl([380, 0], [300, 70], 22, 'townsfolk', 2, 8, { act: 'cheer' }),
    ],
    chickens: [{ from: at(-300, 78), to: at(-420, 56), count: 26 }, { from: at(-438, -340), to: at(-340, -340), count: 24 }, { from: at(-330, -340), to: at(-215, -340), count: 16 }, { from: at(230, 70), to: at(180, 70), count: 10 }],
    extra: [{ sp: 'dog', from: at(20, -760), to: at(262, -760), count: 7, d0: 1, d1: 5, walkR: 3 }, { sp: 'horse', from: at(-290, 76), to: at(-430, 50), count: 9, d0: 8, d1: 30, walkR: 3 },
      // pasto, celeiro e curral cheios: estes andam, fogem e saem voando quando o carro bate
      { sp: 'cow', from: at(-262, 74), to: at(-480, 20), count: 26, d0: 2, d1: 26, walkR: 3 }, { sp: 'cowB', from: at(-262, 74), to: at(-480, 20), count: 16, d0: 2, d1: 26, walkR: 3 }, { sp: 'longhorn', from: at(-280, 76), to: at(-470, 30), count: 10, d0: 4, d1: 30, walkR: 3 }, { sp: 'sheep', from: at(-280, 76), to: at(-460, 40), count: 16, d0: 2, d1: 22, walkR: 3 },
      { sp: 'cow', from: at(-422, -340), to: at(-380, -340), count: 6, d0: 0, d1: 3, walkR: 1 }, { sp: 'horse', from: at(-422, -340), to: at(-380, -340), count: 5, d0: 0, d1: 3, walkR: 1 },
      { sp: 'cow', from: at(-335, -340), to: at(-150, -375), count: 16, d0: 1, d1: 9, walkR: 2 }, { sp: 'pig', from: at(-335, -340), to: at(-150, -375), count: 18, d0: 1, d1: 8, walkR: 2.5 }, { sp: 'sheep', from: at(-330, -340), to: at(-150, -375), count: 12, d0: 1, d1: 9, walkR: 2.5 }, { sp: 'goat', from: at(-300, -340), to: at(-160, -370), count: 8, d0: 1, d1: 8, walkR: 2.5 }],
  },
  barrels: false, scenery: { trees: 0, rocks: 0, houses: 0 },
  objects: blockObjects(blocks),
  theme: { kind: 'farm', sky: ['#2f7fd6', '#7fc0ee', '#d8ecf2'], haze: 1.5, fog: [0xcfe4ee, 420, 2600], hemi: [0xdcecff, 0x8a7a52, 1.15], sun: [0xfff0d2, 3.3, -60, 110, 50], exposure: 1 },
};
