// Campo de Provas (1.1.0): pista de testes com tudo o que o jogo tem, para andar livre (debug ligado sozinho: corrida
// infinita, sem corte, imortal) e conferir cada modelo e interacao. Entra pela pasta "Testes" do menu (so com o debug).
// Galeria: todos os props em fileiras com o nome no chao (render/lab.js), os 4 carros em cada cor, todas as roupas de
// pessoas e todos os bichos, mais trechos com o cenario vivo de cada mapa (fazenda, neve, praia, deserto, montanha).
import { PROPS } from '../scenery.js';

// trechos da volta (fracao): onde fica cada coisa
export const LAB = {
  props: [0.03, 0.26], // reta de cima: galeria de objetos (dos dois lados)
  farm: [0.27, 0.36], // curva da direita
  snow: [0.36, 0.44],
  big: [0.45, 0.745], // reta de baixo: as estruturas das acoes grandes, cada uma com o desvio ao lado
  coast: [0.76, 0.83], // curva da esquerda
  desert: [0.83, 0.9],
  people: [0.9, 0.995],
};

// props que dependem de um cenario proprio (ou sao so colisao) e nao entram na galeria
const SKIP = new Set(['serac', 'bldg', 'pillar', 'skitower']);
const BIG = new Set(['barn', 'silo', 'windmill', 'farmhouse', 'saloon', 'watertower', 'windpump', 'gasstation', 'motel', 'diner', 'garage', 'store', 'sheriff', 'station', 'volcStation', 'chalet', 'igloo', 'hut', 'lifeguard', 'boat', 'container', 'fountain', 'busstop', 'kiosk']);
export const GALLERY = Object.keys(PROPS).filter((k) => !SKIP.has(k));

const objects = [];
{
  const [a, b] = LAB.props;
  const small = GALLERY.filter((k) => !BIG.has(k)), big = GALLERY.filter((k) => BIG.has(k));
  // pequenos: na calcada dos dois lados, um a cada passo; grandes: mais para fora, com mais espaco
  small.forEach((type, i) => objects.push({ type, at: [a + ((b - a) * (Math.floor(i / 2) + 0.5)) / Math.ceil(small.length / 2), i % 2 ? 31 : -31], label: type }));
  big.forEach((type, i) => objects.push({ type, at: [a + ((b - a) * (Math.floor(i / 2) + 0.5)) / Math.ceil(big.length / 2), i % 2 ? 62 : -62], label: type, ground: true }));
}

export default {
  id: 'lab',
  name: 'Campo de Provas',
  lab: true, // render/critters.js: liga os blocos de todos os biomas; main.js: liga o modo livre do debug
  scale: 1,
  halfWidth: 16,
  verge: 2,
  boundary: 'wall',
  wallStyle: 'none',
  baseSurface: 2,
  openLand: true,
  laps: 99,
  // objetos que caem (sim/traps.js, um de cada tipo): fora das lavouras, do milharal e dos desvios das estruturas, para
  // ficarem a vista: galeria, neve, praia e deserto
  traps: [0.06, 0.08, 0.1, 0.12, 0.14, 0.16, 0.18, 0.22, 0.24, 0.365, 0.385, 0.41, 0.43, 0.77, 0.79, 0.81, 0.845, 0.865, 0.885],
  // retangulo comprido com cantos largos: retas longas para a galeria e os trechos
  points: [
    [0, -300], [300, -300], [600, -300], [900, -300], [1150, -280], [1260, -180], [1280, 0], [1260, 180], [1150, 280],
    [900, 300], [600, 300], [300, 300], [0, 300], [-250, 280], [-360, 180], [-380, 0], [-360, -180], [-250, -280],
  ],
  widths: [
    { from: LAB.props[0], to: LAB.props[1], hw: 18 },
  ],
  surfaces: [
    { from: 0.235, to: 0.255, type: 7 }, // gelo liso curto (Geleira), numa reta
    { from: LAB.coast[0], to: LAB.coast[1], type: 8 },
  ],
  // acoes grandes: o trecho bloqueado e o desvio pronto ao lado (ponte sobre a ravina; viaduto e passarela por cima da pista;
  // predio, edificio, torres, silo, posto, outdoor, guindaste e conteineres caem atravessados nela)
  bridges: [{ from: 0.48, to: 0.505 }],
  branches: [
    { from: 0.44, to: 0.545, bow: 140, hw: 8, name: 'desvio da ponte, do viaduto e da passarela' },
    { from: 0.555, to: 0.595, bow: -44, hw: 7, name: 'desvio do predio' },
    { from: 0.605, to: 0.645, bow: -44, hw: 7, name: 'desvio da torre' },
    { from: 0.655, to: 0.695, bow: -44, hw: 7, name: 'desvio do silo' },
    { from: 0.705, to: 0.745, bow: -44, hw: 7, name: 'desvio dos conteineres' },
  ],
  bigActions: [
    { kind: 'bridge', name: 'Ponte', from: 0.48, to: 0.505, branch: 0 },
    { kind: 'building', name: 'Predio', from: 0.5642, to: 0.5717, branch: 1, side: 1, d: 12 },
    { kind: 'tower', name: 'Caixa d\'agua', from: 0.6143, to: 0.6218, branch: 2, side: 1, d: 8 },
    { kind: 'silo', name: 'Silo', from: 0.6644, to: 0.6719, branch: 3, side: 1, d: 8 },
    { kind: 'containers', name: 'Conteineres', from: 0.7143, to: 0.7218, branch: 4, side: 1, d: 6 },
    // 2.0: estruturas dos mapas reais, dividindo os desvios (cada desvio cobre duas ou quatro); nos desvios curtos as duas
    // ficam onde o desvio passa a mais de 28 u da pista, para o entulho nunca encostar nele
    { kind: 'overpass', name: 'Viaduto', from: 0.451, to: 0.458, branch: 0 },
    { kind: 'footbridge', name: 'Passarela', from: 0.515, to: 0.521, branch: 0 },
    { kind: 'crane', name: 'Guindaste', from: 0.465, to: 0.472, branch: 0, side: 1, d: 9 },
    { kind: 'highrise', name: 'Edificio', from: 0.5782, to: 0.5857, branch: 1, side: 1, d: 14 },
    { kind: 'pylon', name: 'Torre de transmissao', from: 0.6282, to: 0.6357, branch: 2, side: 1, d: 9 },
    { kind: 'gasstation', name: 'Posto de gasolina', from: 0.6781, to: 0.6856, branch: 3, side: 1, d: 10 },
    { kind: 'billboard', name: 'Outdoor', from: 0.7281, to: 0.7356, branch: 4, side: 1, d: 7 },
  ],

  hills: [
    { from: 0.2, to: 0.2, height: 3.4, rise: 20, fall: 0, rails: false }, // rampa de salto no fim da galeria
  ],
  boxGroups: [0.02, 0.3, 0.4, 0.78, 0.92],
  labSigns: [['OBJETOS', 0.025], ['FAZENDA', 0.265], ['NEVE', 0.357], ['ACOES GRANDES', 0.448], ['PRAIA', 0.755], ['DESERTO', 0.828], ['PESSOAS', 0.898]],
  objects,
  scenery: { trees: 160, rocks: 40, houses: 0 },
  living: {
    sunflowers: [{ from: 0.27, to: 0.288, extra: 10, gap: 2.4 }],
    wheat: [{ from: 0.29, to: 0.3, extra: 4 }],
    flowerFarm: [{ from: 0.302, to: 0.325, extra: 8, along: 0.55, half: 30 }],
    pasture: [{ from: 0.327, to: 0.343, cows: 12, pigs: 12, sheep: 12 }],
    chickens: [{ from: 0.327, to: 0.343, count: 20 }],
    scarecrows: [{ from: 0.27, to: 0.3, count: 3 }],
    penguins: [{ from: 0.365, to: 0.395, count: 16 }],
    snowmen: [{ from: 0.395, to: 0.44, count: 8 }],
    eskimoVillage: { from: 0.405, to: 0.435, count: 10 },
    crabs: [{ from: 0.76, to: 0.83, count: 20 }],
    turtles: [{ from: 0.76, to: 0.83, count: 8 }],
    gulls: [{ from: 0.76, to: 0.83, count: 14 }],
    cacti: [{ from: 0.83, to: 0.9, count: 30 }],
    coyotes: [{ from: 0.83, to: 0.9, count: 8 }],
    lizards: [{ from: 0.83, to: 0.9, count: 12 }],
    goats: [{ from: 0.04, to: 0.25, count: 10 }],
    extra: [
      { sp: 'seal', from: 0.365, to: 0.38, count: 6, d0: 1, d1: 7, walkR: 0.6 },
      { sp: 'fox', from: 0.38, to: 0.395, count: 5, d0: 2, d1: 12, walkR: 3 },
      { sp: 'moose', from: 0.38, to: 0.395, count: 4, d0: 7, d1: 18, walkR: 1.2 },
      { sp: 'longhorn', from: 0.835, to: 0.86, count: 6, d0: 6, d1: 18, walkR: 1.2 },
      { sp: 'roadrunner', from: 0.86, to: 0.88, count: 6, d0: 1, d1: 9, walkR: 3 },
      { sp: 'snake', from: 0.88, to: 0.9, count: 5, d0: 1, d1: 8, walkR: 0.8 },
      { sp: 'dog', from: 0.04, to: 0.25, count: 6, d0: 2, d1: 9, walkR: 2 },
    ],
    people: ['cowboy', 'eskimo', 'townsfolk', 'camper', 'tourist', 'scientist', 'skier', 'miner', 'farmer', 'surfer', 'fisher', 'snowboarder', 'skater', 'vendor', 'clubber', 'cyclist']
      .map((outfit, i) => ({ from: 0.9 + i * 0.0059, to: 0.9 + (i + 1) * 0.0059, count: 6, outfit, d0: 3, d1: 8, cross: 0, label: outfit })),
  },

  farm: { cornfield: { from: 0.345, to: 0.358, width: 44 }, fields: [] },
  theme: {
    // meio-dia claro, para enxergar bem cada modelo
    sky: ['#2f79d0', '#79b6ec', '#dcefff'],
    fog: [0xcfe4f4, 400, 1800],
    hemi: [0xeaf4ff, 0x6f8f4a, 1.2],
    sun: [0xfff4e2, 3.1, -28, 135, 22],
    exposure: 1.0,
  },
};
