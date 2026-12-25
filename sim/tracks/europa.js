// Europa, do entardecer à noite. Traçado do estudo do dono (10 setores): avenida dos hotéis, Ponte dos Reis, Mercado das
// Flores, Praça da Catedral, Rua dos Artesãos, Subida das Muralhas, castelo, vinhedos, Estação Central, Ponte de Ferro e porto.
// Norte = -z. O rio corta a cidade entre z -60 e -320; o centro antigo, o castelo e os vinhedos ficam ao norte dele.
import { makeRoute, blockObjects } from '../streetkit.js';

const R = makeRoute([
  [0, 0], [-110, 0, 60], [-165, -30, 60], [-300, -30, 50], [-350, 42, 45], [-470, 42, 45], // avenida; o ônibus empurra para o cais
  [-372, -372, 40], [-600, -372, 45], [-600, -505, 45], // ponte de pedra e mercado
  [-290, -505, 60], [-200, -400, 60], [20, -400, 60], [120, -480, 50], [215, -400, 40], [310, -480, 40], [400, -400, 45], // praça e artesãos
  [610, -400, 33], [610, -468, 33], [440, -468, 33], [440, -536, 33], [610, -536, 33], [610, -604, 33], [470, -604, 40], // cotovelos da muralha
  [470, -760, 45], [700, -760, 60], [790, -700, 60], [880, -665, 60], [1160, -700, 50], [1215, -600, 40], [960, -560, 60], // castelo e vinhedos
  [715, -480, 38], [715, -400, 38], [1000, -400, 45], [960, 30, 45], [760, 30, 60], [700, -10, 60], [420, -10, 60], [360, 20, 60], [200, 0, 60], // estação, ponte de ferro e porto
]);
const at = R.at;
/** Índice do ponto da rota mais perto de (x, z), para o perfil de altura. */
const near = (x, z) => R.points.reduce((b, p, i) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(R.points[b][0] - x, R.points[b][1] - z) ? i : b), 0);
// Nível da água: normal e com a represa rompida. DRY = patamares onde todo desvio começa e termina (secos na cheia).
const RIVER = -4, FLOOD = 3.2, DRY = 4.4;

// Estado das acoes grandes, na ordem de `bigActions`: [ponte, torre, barragem, fortaleza, trem, navio].
const PONTE = 0, TORRE = 1, CHEIA = 2, FORTE = 3, TREM = 4, NAVIO = 5;
// Desvios obrigatorios (`route`) e atalhos. `deck` = tabuleiro proprio (sobe ate `top`); `grade` = o terreno faz a rampa.
const route = (name, a, b, via, more) => ({ name, from: at(...a), to: at(...b), via, hw: 7.5, sync: true, deck: true, route: true, ...more });
const cut = (name, a, b, via, more) => ({ name, from: at(...a), to: at(...b), via, hw: 5, sync: true, grade: true, ...more });
const branches = [
  route('Terraço dos restaurantes', [-55, 0], [-448, 42], [[-120, 74, 60], [-385, 74, 60]], { top: 8.4, cover: 'terraco', when: (d) => d[CHEIA] }),
  route('Balsas', [-461, 4], [-381, -335], [[-368, -105, 60], [-338, -225, 60]], { top: -2.2, float: true, ramp: 80, cover: 'balsas', when: (d) => d[PONTE] }),
  route('Varanda do mercado', [-425, -372], [-345, -505], [[-455, -346, 30], [-632, -346, 45], [-632, -538, 45], [-400, -538, 60]], { top: 8.4, cover: 'varanda', when: (d) => d[CHEIA] }),
  route('Arcada', [-335, -505], [160, -446], [[-275, -547, 60], [70, -547, 60]], { top: 7, hw: 7, cover: 'arcada', when: (d) => d[CHEIA] && !d[TORRE] }),
  route('Nave da catedral', [-352, -505], [350, -445], [[-250, -575, 60], [-190, -622, 60], [60, -622, 60], [255, -555, 60]], { top: 7, cover: 'nave', when: (d) => d[TORRE] }),
  route('Descida da fortaleza', [470, -640], [935, -672], [[520, -688, 50], [700, -680, 60], [800, -648, 60]], { deck: false, grade: true, cover: 'descida', when: (d) => d[FORTE] }),
  route('Mezanino da estação', [738, -400], [995, -314], [[775, -370, 60], [985, -370, 26]], { top: 9, cover: 'mezanino', when: (d) => d[CHEIA] || d[TREM] }),
  route('Convés do navio', [905, 30], [480, -10], [[845, -26, 50], [565, -52, 60]], { top: 9, cover: 'conves', when: (d) => d[NAVIO] && !d[CHEIA] }),
  route('Convés até o hotel', [905, 30], [240, 5], [[845, -26, 50], [565, -52, 60], [330, -46, 60]], { top: 9, cover: 'conves', when: (d) => d[NAVIO] && d[CHEIA] }),
  route('Coberturas do porto', [922, 30], [235, 4], [[860, 92, 60], [330, 92, 60]], { top: 8.4, cover: 'telhados', when: (d) => d[CHEIA] && !d[NAVIO] }),
  // atalhos
  cut('Cozinha do hotel', [-86, 0], [-352, 42], [[-150, 34, 40], [-300, 24, 60]], { door: 'Porta de serviço', cover: 'cozinha', when: (d) => !d[CHEIA] }),
  cut('Museu da ponte', [-390, 42], [-450, -40], [[-428, 8, 30]], { door: 'Grade do museu', cover: 'museu', when: (d) => !d[PONTE] && !d[CHEIA] }),
  cut('Escada dos floristas', [-540, -372], [-548, -505], [[-562, -400, 24], [-562, -477, 24]], { cover: 'escada', when: (d) => !d[CHEIA] }),
  cut('Claustro', [-318, -505], [128, -467], [[-275, -517, 60], [70, -517, 60]], { deck: true, grade: false, top: 6.4, door: 'Portão de bronze', cover: 'claustro' }),
  cut('Oficina dos vitrais', [205, -411], [345, -449], [[250, -414, 40], [300, -434, 60]], { hw: 4.5, door: 'Persianas dos vitrais', cover: 'vitrais' }),
  cut('Galeria de manutenção', [530, -400], [530, -468], [[562, -408, 14], [562, -460, 14]], { door: 'Tapume do túnel', cover: 'galeria', slow: 0.7 }),
  cut('Jardim suspenso', [470, -662], [566, -760], [[492, -712, 50]], { cover: 'jardim', when: (d) => !d[FORTE] }),
  cut('Adega', [1068, -687], [1080, -583], [[1106, -676, 22], [1106, -596, 22]], { door: 'Porta da adega', cover: 'adega', slow: 0.8 }),
  cut('Correio expresso', [782, -497], [790, -400], [[762, -474, 18], [762, -414, 18]], { door: 'Esteira de bagagem', cover: 'correio', slow: 0.75, when: (d) => !d[TREM] && !d[CHEIA] }),
  cut('Alfândega', [966, -20], [872, 30], [[940, 0, 30]], { door: 'Cancela da alfândega', cover: 'alfandega', when: (d) => !d[CHEIA] && !d[NAVIO] }),
  cut('Passadiço das balsas', [-455, -16], [-383, -325], [[-488, -90, 50], [-446, -245, 50]], { deck: true, grade: false, top: -2.2, float: true, ramp: 70, hw: 4, cover: 'passadico', when: (d) => d[PONTE] }),
  cut('Telhados do cais', [890, 30], [205, 1], [[840, 63, 50], [330, 63, 60]], { deck: true, grade: false, top: 10.5, cover: 'cais', when: (d) => d[CHEIA] }),
];

// Bloqueios das ruas que seguem reto (cada um com o motivo visivel) e as proprias ruas.
const streets = [
  { pts: [[-60, 0], [-700, 0]], hw: 11, surf: 'asphalt', name: 'Avenida dos Hotéis' },
  { pts: [[-470, 42], [-900, 42]], hw: 10, surf: 'asphalt', name: 'Margem Oeste' },
  { pts: [[-372, -372], [-300, -372], [-240, -396]], hw: 9, surf: 'asphalt', name: 'Cais do Norte' },
  { pts: [[-600, -372], [-900, -372]], hw: 8, surf: 'asphalt', name: 'Rua do Mercado' },
  { pts: [[-600, -505], [-600, -800]], hw: 8, surf: 'asphalt', name: 'Rua das Hortas' },
  { pts: [[20, -400], [215, -365]], hw: 8, surf: 'asphalt', name: 'Bulevar da Catedral' },
  { pts: [[310, -480], [310, -760]], hw: 7, surf: 'asphalt', name: 'Rua dos Ferreiros' },
  { pts: [[1160, -700], [1400, -760]], hw: 7, surf: 'dirt', name: 'Estrada do Vale' },
  { pts: [[960, 30], [960, 260]], hw: 9, surf: 'asphalt', name: 'Rua da Alfândega' },
  { pts: [[960, 30], [1350, 30]], hw: 9, surf: 'asphalt', name: 'Cais Leste' },
  { pts: [[-700, 125], [1300, 125]], hw: 8, surf: 'asphalt', name: 'Rua dos Correios' },
  { pts: [[-880, 250], [1350, 250]], hw: 7, surf: 'asphalt', name: 'Rua da Ópera' },
  { pts: [[-880, -610], [-240, -640]], hw: 7, surf: 'asphalt', name: 'Rua dos Tecelões' },
];
const blocks = [
  { kind: 'bus', at: [-153.5, 0], dir: [-1, 0], hw: 11, wing: 1, arrow: 'R' },
  { kind: 'jam', at: [-520, 42], dir: [-1, 0], hw: 10, wing: 1, arrow: 'R' },
  { kind: 'jam', at: [-332, -372], dir: [1, 0], hw: 9, wing: 1, arrow: 'L' },
  { kind: 'works', at: [-645, -372], dir: [-1, 0], hw: 8, wing: 1, arrow: 'R' },
  { kind: 'jam', at: [-600, -552], dir: [0, -1], hw: 8, wing: 1, arrow: 'R' },
  { kind: 'bus', at: [72, -391], dir: [0.98, 0.2], hw: 8, wing: 1, arrow: 'L' },
  { kind: 'jam', at: [310, -520], dir: [0, -1], hw: 7, wing: 1, arrow: 'R' },
  { kind: 'works', at: [1205, -711], dir: [0.97, -0.24], hw: 7, wing: 1, arrow: 'R' },
  { kind: 'jam', at: [960, 74], dir: [0, 1], hw: 9, wing: 1, arrow: 'R' },
  { kind: 'works', at: [1004, 30], dir: [1, 0], hw: 9, wing: 1, arrow: null },
];

const TR = (name, x, z, kind, side) => ({ at: at(x, z), name, kind, side });
const traps = [
  // avenida dos hotéis
  TR('Toldo do café', -64, 0, 'awning', -1), TR('Carrinhos de malas', -165, -27, 'luggage', -1), TR('Hidrante', -240, -30, 'hydrant', 1), TR('Cancela dos táxis', -345, 36, 'taxigate', 1), TR('Van de entregas', -430, 42, 'van', -1),
  // Ponte dos Reis
  TR('Carroça de malas', -444, -70, 'cartload', 1), TR('Painel turístico', -430, -128, 'tourpanel', -1), TR('Rede de carga', -400, -262, 'cargonet', 1), TR('Andaime da ponte', -384, -326, 'hump', -1),
  // mercado
  TR('Caixotes', -430, -372, 'crates', 1), TR('Persiana', -500, -372, 'shutter', -1), TR('Câmara fria', -600, -440, 'coldroom', -1), TR('Carrinho de flores', -500, -505, 'flowercart', 1), TR('Paletes', -420, -505, 'pallets', -1),
  // praça
  TR('Jatos da fonte', -225, -425, 'jets', -1), TR('Mesas do café', -120, -400, 'tables', 1), TR('Portão do claustro', -20, -400, 'gate', -1), TR('Sino', 50, -424, 'bell', -1),
  // artesãos
  TR('Rolos de tecido', 172, -436, 'fabric', 1), TR('Marquise', 240, -418, 'marquee', -1), TR('Portas da oficina', 296, -470, 'workshopdoor', 1), TR('Carrinho de ferramentas', 366, -430, 'toolcart', 1), TR('Vagão de lenha', 432, -400, 'woodcart', -1),
  // muralhas
  TR('Brita', 500, -400, 'rocks', 1), TR('Betoneira', 540, -468, 'mixer', 1), TR('Grua da obra', 520, -536, 'jib', -1), TR('Tapume da obra', 560, -604, 'hoarding', 1),
  // castelo
  TR('Grade do pátio', 470, -700, 'opengate', -1), TR('Carro de manutenção', 535, -760, 'servicecar', 1), TR('Bandeira', 672, -760, 'banner', 1), TR('Cantaria', 800, -693, 'ashlar', 1),
  // vinhedos
  TR('Barris', 950, -674, 'casks', 1), TR('Irrigação', 1040, -684, 'sprinkler', -1), TR('Carreta de uvas', 1150, -590, 'grapes', 1), TR('Cerca do vinhedo', 1000, -567, 'vinefence', -1), TR('Prensa', 880, -533, 'press', 1),
  // estação
  TR('Painel de horários', 748, -400, 'board', 1), TR('Portas de bagagem', 812, -400, 'lockers', 1), TR('Vapor', 874, -400, 'steam', -1), TR('Carrinhos de limpeza', 936, -400, 'cleaning', 1), TR('Passarela móvel', 996, -376, 'gangway', -1),
  // ponte de ferro e porto
  TR('Contêiner', 962, -20, 'crane', -1), TR('Mangueira', 850, 30, 'hose', -1), TR('Portão do terminal', 600, -10, 'terminalgate', -1), TR('Passarela do barco', 470, -10, 'gangway', 1),
];

const ppl = (a, b, count, outfit, d0, d1, more) => ({ from: at(...a), to: at(...b), count, outfit, d0, d1, ...more });
const u = (d) => d / R.length;
const big = (kind, name, x, z, half, branch, more = {}) => ({ kind, name, from: at(x, z) - u(half), to: at(x, z) + u(half), branch, ...more });

export default {
  id: 'europa', name: 'Europa', scale: 1, halfWidth: 11, verge: 2,
  boundary: 'wall', wallStyle: 'none', openLand: true, baseSurface: 0, brakePlan: true, laps: 3,
  points: R.points,
  widths: [
    { from: at(-460, 20), to: at(-380, -360), hw: 10 }, { from: at(-400, -372), to: at(-360, -505), hw: 9 },
    { from: at(-230, -440), to: at(60, -430), hw: 14 }, { from: at(150, -455), to: at(400, -405), hw: 8.5 },
    { from: at(440, -400), to: at(470, -720), hw: 8.5 }, { from: at(500, -760), to: at(690, -760), hw: 12 },
    { from: at(890, -665), to: at(960, -560), hw: 8.5 }, { from: at(998, -340), to: at(962, 10), hw: 9.5 },
  ],
  climbEase: 0.35, botReverse: true, routes: true, flood: FLOOD,
  walls: [{ from: at(430, -400), to: at(735, -486) }, { from: at(-389, -300), to: at(-384, -325) }, { from: at(967, -60), to: at(967, -44) }], // subida da muralha e cabeceiras das duas pontes
  bridges: [
    { from: at(-446, -62), to: at(-389, -300), overpass: true, surface: 3 }, { from: at(994, -308), to: at(967, -60), overpass: true, surface: 1 },
  ],
  riverHalf: 13, bridgeDepth: -0.9, bridgeCeiling: 12, bridgeWater: false, deckHeight: 0, bridgeDeathCause: 'chasm',
  profile: [
    [0, DRY], [near(-85, 0), DRY], [near(-150, -20), 0], [near(-355, 42), 0], [near(-425, 42), DRY], [near(-458, -10), 5.5], [near(-420, -170), 10], [near(-385, -330), 5.5],
    [near(-390, -372), DRY], [near(-455, -372), DRY], [near(-505, -372), 0], [near(-420, -505), 0], [near(-370, -505), DRY], [near(-300, -503), DRY], [near(-240, -450), 0], [near(75, -444), 0],
    [near(130, -465), DRY], [near(160, -446), DRY], [near(200, -414), 2.6], [near(320, -470), 2.6], [near(350, -445), DRY], [near(440, -400), DRY + 1],
    [near(610, -434), 17], [near(440, -500), 34], [near(610, -570), 52], [near(480, -604), 66], [near(470, -690), 82], [near(510, -760), 92], [near(690, -758), 92], [near(790, -700), 84], [near(880, -665), 72],
    [near(1150, -697), 52], [near(1205, -610), 46], [near(1080, -583), 40], [near(960, -560), 27], [near(750, -490), DRY + 1], [near(705, -440), DRY], [near(735, -400), DRY], [near(790, -400), 0], [near(930, -400), 0],
    [near(995, -380), DRY], [near(998, -340), 5.5], [near(980, -170), 10], [near(964, -10), 5.5], [near(940, 30), DRY], [near(900, 30), DRY], [near(850, 30), 0], [near(330, 16), 0], [near(270, 9), DRY], [R.points.length, DRY],
  ],
  terrain: {
    box: [-960, -1160, 1520, 460], cell: 5, reach: 57, noise: 2.4, level: RIVER,
    // bocas de desvio na beira do rio (Varanda do mercado e Terraço dos restaurantes): com a rampa de terra o carro cortava a curva por fora da mureta e descia para a água
    rawEdge: [{ x: -418, z: -360, r: 18 }, { x: -52, z: 14, r: 18 }],
    basins: [{ bed: -9, poly: [[-1000, -58], [1420, -58], [1420, -312], [-1000, -312]] }],
    zones: [{ from: at(450, -400), to: at(760, -486), mode: 'hill', slope: 0.55 }],
    peaks: [
      { x: 600, z: -770, h: 88, plateau: 130, r1: 330 }, { x: 540, z: -560, h: 40, plateau: 60, r1: 190 }, { x: 1060, z: -680, h: 56, plateau: 120, r1: 300 },
      { x: 300, z: -1080, h: 150, r1: 420 }, { x: 900, z: -1120, h: 170, r1: 420 }, { x: 1430, z: -900, h: 160, r1: 330 }, { x: 1470, z: -430, h: 90, plateau: 50, r1: 190 }, { x: 1500, z: 90, h: 80, plateau: 60, r1: 200 }, { x: -300, z: -1120, h: 110, r1: 420 },
    ],
  },
  boxGroups: [at(30, 0), at(-230, -30), at(-430, -120), at(-600, -440), at(-110, -400), at(262, -440), at(520, -468), at(600, -760), at(1000, -680), at(1080, -578), at(850, -400), at(970, -90), at(560, -10)],
  streets, blocks, traps, branches,
  bigActions: [
    big('bridge', 'Ponte dos Reis', -414, -195, 52, 1), big('clocktower', 'Torre do relógio', 84, -452, 8, 4, { side: 1 }),
    { kind: 'dam', name: 'Barragem', from: 0, to: 0, branch: 0, pos: [1420, -9, -185], span: 254 },
    big('fortress', 'Muralha da fortaleza', 600, -760, 9, 5, { side: -1, view: { cx: 440, cz: -600, cy: 97, lx: 510, lz: -675, ly: 74 } }), big('train', 'Expresso', 862, -400, 9, 6, { side: -1 }), big('ship', 'Navio de passeio', 690, -8, 9, 7, { side: 1 }),
  ],
  living: { people: [
    // avenida dos hoteis e calcadao
    ppl([-5, 0], [-330, 20], 110, 'tourist', 0.8, 5.5), ppl([-5, 0], [-330, 20], 120, 'resident', 0.8, 5.5), ppl([-60, 0], [-160, -20], 26, 'cook', 0.8, 4, { side: -1 }), ppl([-150, -20], [-340, 20], 60, 'tourist', 0.8, 6, { act: 'cheer' }),
    ppl([-130, -8], [-170, -30], 10, 'police', 0.8, 4), ppl([-350, 42], [-460, 20], 60, 'resident', 0.8, 5),
    // cais, mercado e praca
    ppl([-372, -345], [-590, -372], 110, 'resident', 0.8, 5), ppl([-600, -390], [-300, -505], 200, 'resident', 0.6, 6), ppl([-600, -390], [-300, -505], 110, 'tourist', 0.6, 6), ppl([-590, -500], [-330, -505], 50, 'vendor', 1.5, 7),
    ppl([-290, -500], [90, -455], 180, 'tourist', 0.8, 13), ppl([-290, -500], [90, -455], 150, 'resident', 0.8, 13), ppl([-200, -400], [20, -400], 90, 'tourist', 0.8, 9, { act: 'cheer' }), ppl([-290, -500], [60, -440], 190, 'tourist', 12, 62, { side: -1 }), ppl([20, -400], [90, -455], 12, 'police', 0.8, 4),
    // artesaos, muralhas e castelo
    ppl([130, -470], [420, -400], 130, 'resident', 0.6, 3.6), ppl([130, -470], [420, -400], 60, 'tourist', 0.6, 3.6), ppl([440, -400], [470, -700], 40, 'tourist', 0.6, 3), ppl([500, -760], [700, -760], 120, 'tourist', 0.8, 9, { act: 'cheer' }), ppl([500, -760], [700, -760], 16, 'police', 0.8, 5),
    // vinhedos
    ppl([800, -690], [980, -560], 70, 'farmer', 0.8, 9), ppl([800, -690], [980, -560], 30, 'tourist', 0.6, 4),
    // estacao, ponte de ferro e porto
    ppl([715, -470], [990, -390], 190, 'tourist', 0.8, 9), ppl([715, -470], [990, -390], 170, 'resident', 0.8, 9), ppl([740, -400], [990, -390], 26, 'worker', 0.8, 6),
    ppl([950, 25], [690, -8], 80, 'worker', 0.8, 6), ppl([950, 25], [420, -10], 100, 'resident', 0.8, 7), ppl([690, -8], [420, -10], 80, 'tourist', 0.8, 9, { act: 'cheer' }), ppl([420, -10], [10, 0], 110, 'tourist', 0.8, 7), ppl([420, -10], [10, 0], 100, 'resident', 0.8, 7), ppl([560, -10], [480, -10], 70, 'dancer', 3, 9, { act: 'dance' }),
  ] },
  barrels: false, scenery: { trees: 0, rocks: 0, houses: 0 },
  objects: blockObjects(blocks),
  theme: { kind: 'europa', sky: ['#3b3f7d', '#c8698a', '#f2a488'], haze: 1.75, fog: [0xe0a090, 520, 3400], hemi: [0xcfd0ff, 0xa88a78, 1.2], sun: [0xffab62, 3.2, -110, 45, -60], exposure: 1, night: { fog: 0x1a2246, hemi: [0x6f86d8, 0x3a2c30, 0.75], sun: [0x9fb4ff, 0.85], exposure: 1.1 } },
};
