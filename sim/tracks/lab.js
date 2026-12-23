// Campo de Provas (1.1.0): pista de testes com tudo o que o jogo tem, para andar livre (debug ligado sozinho: corrida
// infinita, sem corte, imortal) e conferir cada modelo e interacao. Entra pela pasta "Testes" do menu (so com o debug).
// Galeria: todos os props em fileiras com o nome no chao (render/lab.js), os 4 carros em cada cor, todas as roupas de
// pessoas e todos os bichos, mais trechos com o cenario vivo de cada mapa (fazenda, neve, praia, deserto, montanha).
import { PROPS } from '../scenery.js';

// trechos da volta (fracao): onde fica cada coisa
export const LAB = {
  props: [0.06, 0.3], // avenida da galeria de objetos (dos dois lados)
  farm: [0.31, 0.4],
  snow: [0.41, 0.5],
  coast: [0.51, 0.6],
  desert: [0.61, 0.7],
  people: [0.71, 0.8],
  cars: [0.81, 0.9],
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
  // retangulo comprido com cantos largos: retas longas para a galeria e os trechos
  points: [
    [0, -300], [300, -300], [600, -300], [900, -300], [1150, -280], [1260, -180], [1280, 0], [1260, 180], [1150, 280],
    [900, 300], [600, 300], [300, 300], [0, 300], [-250, 280], [-360, 180], [-380, 0], [-360, -180], [-250, -280],
  ],
  widths: [
    { from: LAB.props[0], to: LAB.props[1], hw: 18 },
  ],
  surfaces: [
    { from: LAB.snow[0] + 0.02, to: LAB.snow[0] + 0.04, type: 7 }, // gelo liso curto (Geleira)
    { from: LAB.coast[0], to: LAB.coast[1], type: 8 },
  ],
  bridges: [{ from: 0.955, to: 0.99 }],
  hills: [
    { from: 0.925, to: 0.925, height: 3.4, rise: 20, fall: 0, rails: false },
  ],
  boxGroups: [0.02, 0.32, 0.52, 0.72, 0.92],
  labSigns: [['OBJETOS', 0.055], ['FAZENDA', 0.305], ['NEVE', 0.405], ['PRAIA', 0.505], ['DESERTO', 0.605], ['PESSOAS', 0.705], ['CARROS', 0.805], ['ACOES GRANDES', 0.905]],
  objects,
  scenery: { trees: 160, rocks: 40, houses: 0 },
  living: {
    sunflowers: [{ from: 0.31, to: 0.333, extra: 10, gap: 2.4 }],
    flowerFarm: [{ from: 0.345, to: 0.37, extra: 8, along: 0.55, half: 30 }],
    pasture: [{ from: 0.37, to: 0.383, cows: 12, pigs: 12, sheep: 12 }],
    chickens: [{ from: 0.37, to: 0.383, count: 20 }],
    wheat: [{ from: 0.335, to: 0.345, extra: 4 }],
    penguins: [{ from: 0.41, to: 0.45, count: 16 }],
    snowmen: [{ from: 0.45, to: 0.5, count: 8 }],
    crabs: [{ from: 0.51, to: 0.6, count: 20 }],
    turtles: [{ from: 0.51, to: 0.6, count: 8 }],
    gulls: [{ from: 0.51, to: 0.6, count: 14 }],
    cacti: [{ from: 0.61, to: 0.7, count: 30 }],
    coyotes: [{ from: 0.61, to: 0.7, count: 8 }],
    lizards: [{ from: 0.61, to: 0.7, count: 12 }],
    goats: [{ from: 0.07, to: 0.3, count: 10 }],
    scarecrows: [{ from: 0.31, to: 0.34, count: 3 }],
    eskimoVillage: { from: 0.455, to: 0.49, count: 10 },
    extra: [
      { sp: 'seal', from: 0.41, to: 0.43, count: 6, d0: 1, d1: 7, walkR: 0.6 },
      { sp: 'fox', from: 0.43, to: 0.45, count: 5, d0: 2, d1: 12, walkR: 3 },
      { sp: 'moose', from: 0.43, to: 0.45, count: 4, d0: 7, d1: 18, walkR: 1.2 },
      { sp: 'longhorn', from: 0.62, to: 0.65, count: 6, d0: 6, d1: 18, walkR: 1.2 },
      { sp: 'roadrunner', from: 0.65, to: 0.68, count: 6, d0: 1, d1: 9, walkR: 3 },
      { sp: 'snake', from: 0.65, to: 0.68, count: 5, d0: 1, d1: 8, walkR: 0.8 },
      { sp: 'dog', from: 0.07, to: 0.3, count: 6, d0: 2, d1: 9, walkR: 2 },
    ],
    people: [
      ...['cowboy', 'eskimo', 'townsfolk', 'camper', 'tourist', 'scientist', 'skier', 'miner', 'farmer', 'surfer', 'fisher', 'snowboarder', 'skater', 'vendor', 'clubber', 'cyclist']
        .map((outfit, i) => ({ from: 0.71 + i * 0.0056, to: 0.71 + (i + 1) * 0.0056, count: 6, outfit, d0: 3, d1: 8, cross: 0, label: outfit })),
    ],
  },
  farm: { cornfield: { from: 0.384, to: 0.4, width: 44 }, fields: [] },
  theme: {
    // meio-dia claro, para enxergar bem cada modelo
    sky: ['#2f79d0', '#79b6ec', '#dcefff'],
    fog: [0xcfe4f4, 400, 1800],
    hemi: [0xeaf4ff, 0x6f8f4a, 1.2],
    sun: [0xfff4e2, 3.1, -28, 135, 22],
    exposure: 1.0,
  },
};
