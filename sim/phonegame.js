// O jogo que o celular passa aos perigos (sim/hazards.js, sim/movers.js): sem carros, so o visual. O cenario arrancado
// chega pela TV (`scn` no worldSnap), entao o que mexe no mundo aqui nao faz nada. Teste: test/phone-hazards.test.js.
export const phoneHzGame = () => ({ cars: [], events: [], state: 'RACING', time: 0, kill() {}, explodeCar() {}, onShortcut: () => false, items: { blastWorld() {} } });
