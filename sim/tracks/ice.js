// Geleira: serra nevada, ~3,2 min por volta (~7,4 mil u). Volta horaria. Em ordem:
// reta de largada no vale, curva longa para o sul e o LAGO CONGELADO (estrada de gelo liso num aterro, lago dos dois lados:
// quem sai da estrada quebra o gelo e afunda), rampa de salto em reta, serpentina que sobe ate uma mesa (precipicios por fora das
// curvas), PONTE sobre o desfiladeiro do rio congelado, a GELEIRA (gelo liso subindo para o norte com o macico a esquerda e uma
// fenda a direita), o cume na cumeeira e a descida com um grampo e outra rampa de salto ate a largada.
// Gelo (SURF.ICE, aderencia 0,25) so em retas e curvas abertas (raio >= ~250 u); nada de gelo nos grampos.
export default {
  id: 'ice',
  name: 'Geleira',
  scale: 2.5,
  halfWidth: 14,
  verge: 1.5,
  boundary: 'wall',
  baseSurface: 2, // neve compactada (fisica de terra; o render desenha neve)
  openLand: true, // em neve da para sair da estrada (muros solidos so na ponte e na parede do macico)
  points: [
    [-60, -300], [20, -300], [100, -298], [170, -286],
    [225, -250], [252, -190], [258, -120], [260, -50],
    [262, 30], [252, 115], [222, 185], [168, 225],
    [100, 238], [30, 240], [-30, 248], [-75, 280],
    [-115, 325], [-165, 340], [-205, 305], [-195, 255],
    [-150, 230], [-125, 190], [-145, 145], [-190, 120],
    [-240, 112], [-290, 104], [-330, 70], [-342, 0],
    [-345, -100], [-342, -220], [-330, -350], [-305, -460],
    [-262, -545], [-190, -598], [-100, -610], [-25, -585],
    [-15, -540], [-55, -500], [-105, -450], [-148, -400],
    [-150, -345], [-115, -308],
  ],
  // altura do piso por ponto de controle: sobe na serpentina ate a mesa (16), a geleira sobe ate o cume (34) e a descida volta a 0
  profile: [[15, 0], [22, 16], [27, 16], [32, 34], [34, 34], [41, 0]],
  surfaces: [
    { from: 0.125, to: 0.238, type: 7 }, // lago congelado: gelo liso
    { from: 0.585, to: 0.765, type: 7 }, // geleira: gelo liso
  ],
  bridges: [{ from: 0.512, to: 0.537 }], // ponte sobre o desfiladeiro do rio congelado
  hills: [
    { from: 0.306, to: 0.306, height: 3.6, rise: 20, fall: 0, rails: true }, // rampa de salto depois do lago (em reta)
    { from: 0.906, to: 0.906, height: 3.6, rise: 20, fall: 0, rails: true, add: true }, // rampa de salto na descida (em reta)
  ],
  // precipicios sem cerca por fora das curvas da serpentina, a fenda da geleira e o grampo da descida
  chasms: [
    { from: 0.392, to: 0.43, side: -1, gap: 8, width: 55 },
    { from: 0.462, to: 0.482, side: 1, gap: 8, width: 50 },
    { from: 0.63, to: 0.69, side: 1, gap: 14, width: 45 }, // fenda da geleira
    { from: 0.855, to: 0.884, side: -1, gap: 8, width: 55 },
  ],
  solidWalls: [{ from: 0.585, to: 0.77, side: -1 }], // macico da geleira: parede solida a esquerda da subida
  widths: [{ from: 0.13, to: 0.235, hw: 16 }], // estrada do lago mais larga (gelo)
  boxGroups: [0.03, 0.095, 0.19, 0.255, 0.33, 0.38, 0.45, 0.555, 0.745, 0.82, 0.935, 0.965],
  boxRows: [{ from: 0.6, to: 0.73, every: 80, side: 'R', inset: 4 }], // caixas na beirada da fenda
  terrain: {
    box: [-1600, -2300, 1400, 1500],
    cell: 8,
    reach: 70,
    noise: 4,
    rolling: { amp: 7, scale: 260 },
    rivers: [
      // lago congelado: leito largo ao longo do aterro da estrada
      { points: [[640, -420], [660, -150], [665, 100], [640, 320], [580, 520]], width: 300, bank: 50, depth: 3 },
      // rio congelado no fundo do desfiladeiro, sob a ponte
      { points: [[-560, -300], [-610, 0], [-640, 280], [-660, 560], [-720, 900], [-800, 1300]], width: 40, bank: 18, depth: 3 },
    ],
    peaks: [
      { x: -1200, z: -550, h: 140, r1: 480, power: 1.1, spire: 50, spireH: 18 }, // macico da geleira
      { x: -1050, z: -1250, h: 120, r1: 400, power: 1.2, spire: 40, spireH: 14 },
      { x: -450, z: -2150, h: 130, r1: 450, power: 1.1, spire: 45, spireH: 16 },
      { x: 350, z: -2000, h: 100, r1: 380, power: 1.2 },
      { x: 900, z: -1200, h: 100, r1: 380, power: 1.2, spire: 35, spireH: 12 },
      { x: 1100, z: -300, h: 90, plateau: 80, r1: 330, power: 1.3 },
      { x: 550, z: 1200, h: 80, r1: 320, power: 1.2 },
      { x: -250, z: 1350, h: 70, r1: 300, power: 1.2 },
      { x: -430, z: 380, h: 16, plateau: 100, r1: 220, power: 0.6 }, // mesa leste do desfiladeiro
      { x: -880, z: 240, h: 16, plateau: 110, r1: 260, power: 0.6 }, // mesa oeste
    ],
    zones: [{ from: 0.8, to: 0.97, mode: 'ridge', slope: 0.6 }], // cume e descida: cumeeira
  },
  scenery: { trees: 650, rocks: 260, houses: 0 },
  theme: {
    kind: 'snow',
    sky: ['#4f78a6', '#a6c2dc', '#eef3f8'],
    fog: [0xd6e2ec, 160, 760],
    hemi: [0xe2eeff, 0x8a96a8, 1.15],
    sun: [0xffdcb4, 2.3, -120, 48, 70], // sol baixo de inverno
    exposure: 1.0,
  },
};
