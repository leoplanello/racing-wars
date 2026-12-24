// Traçado antigo da Ponte do Rio (até 1.2.0), congelado para os testes de simulação: a pista do jogo virou ruas reais (2.0).
// Pista de teste: ~1,5 min por volta (as pistas finais terao ~5 min).
// Ponte de madeira sobre o rio na largada, estrada de terra com sulcos, rampas de salto, curvas fechadas,
// praca de paralelepipedo e uma area alta (plateau) sem guardrails: dali da para cair.
export default {
  id: 'test',
  name: 'Ponte do Rio (teste)',
  scale: 2.1,
  halfWidth: 14,
  verge: 1.5,
  boundary: 'wall',
  baseSurface: 2, // terra
  openLand: true,
  branches: [{ from: 0.405, to: 0.6, bow: 10, hw: 5.5, name: 'atalho do pasto' }], // 0.9.0: trilha de terra por um lado so das curvas em S, sem cruzar o asfalto (~1,4 s mais curta, estreita para 2 carros)
  // reta de largada no topo (z negativo = parte de cima da tela), sentido horario na tela
  points: [
    [0, -100], [90, -100], [175, -95], // ponte e reta de largada
    [240, -60], [268, 0], [255, 62], // curva longa a direita
    [215, 108], [165, 138], // reta para a rampa de salto 1
    [112, 152], [72, 176], [32, 150], [-6, 178], [-50, 160], // zigue-zague de curvas fechadas
    [-100, 150], [-150, 124], [-188, 78], // rampa de salto 2 e curva
    [-204, 20], [-200, -34], // area alta sem guardrails
    [-176, -80], [-134, -102], [-90, -106], // volta ao topo
  ],
  surfaces: [{ from: 0.5, to: 0.64, type: 3 }], // praca de paralelepipedo no zigue-zague
  bridges: [{ from: 0.94, to: 0.12 }], // ponte de madeira sobre o rio, passa pela largada
  // rampas de salto: sobe suave e termina em labio; plateau alto com subida e descida suaves e sem cerca
  hills: [
    { from: 0.37, to: 0.37, height: 3.4, rise: 20, fall: 0, rails: true },
    { from: 0.64, to: 0.64, height: 3.4, rise: 20, fall: 0, rails: true },
    { from: 0.77, to: 0.84, height: 9, rise: 46, fall: 46, rails: false },
  ],
  // ravina na parte externa da curva grande do leste (sem cerca): cair nao mata, o barranco devolve o carro
  ditches: [{ from: 0.17, to: 0.29, side: -1, width: 34, depth: 5 }], // 0.9.0: o precipicio virou ravina rasa: quem cai anda no fundo e sobe o barranco de volta
  boxGroups: [0.08, 0.2, 0.3, 0.45, 0.58, 0.7, 0.88],
  living: {
    goats: [{ from: 0.32, to: 0.55, count: 14 }],
    people: [
      { crowd: true, from: 0.94, to: 0.12, count: 30, outfit: 'tourist', d0: 2, d1: 8 }, // 0.6.7: mais gente na ponte e no zigue-zague
      { from: 0.3, to: 0.45, count: 20, outfit: 'camper', d0: 2, d1: 9 },
      { from: 0.125, to: 0.18, count: 12, outfit: 'tourist' }, { from: 0.48, to: 0.63, count: 22, outfit: 'camper' }],
  },
  breakables: [
    { from: 0.72, to: 0.95, count: 40, types: ['woodsign', 'smallcrate', 'tires', 'pot', 'haybale'], d0: 0.8, d1: 6 }, // 0.6.7
    { from: 0.13, to: 0.72, count: 38, types: ['woodsign', 'smallcrate', 'tires', 'pot'], d0: 0.8, d1: 5 },
  ],
  theme: {},
};
