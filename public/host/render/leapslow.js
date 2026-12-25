// Salto de cinema (`leap.slow` na pista): câmera lenta curta quando o primeiro carro do pelotão chega ao lábio da rampa.
// Só muda o ritmo em que a TV avança a simulação; a física é a mesma.
const IN = 0.2, HOLD = 1.25, OUT = 0.65, REST = 15; // s reais: entra, fica, volta e não repete até o pelotão passar

export class LeapSlow {
  constructor() { this.t = Infinity; }
  /** Escala de tempo deste quadro. `dt` em segundos reais. */
  rate(game, dt) {
    const lp = game?.track.def.leap;
    if (!lp?.slow || (game.state !== 'RACING' && game.state !== 'LAST_STAND')) { this.t = Infinity; return 1; }
    this.t += dt;
    if (this.t > REST) {
      const lip = lp.from * game.track.length;
      if (!game.cars.some((c) => c.alive && c.near && c.speed > 15 && c.near.s > lip - lp.ahead && c.near.s < lip)) return 1;
      this.t = 0;
    }
    const k = Math.min(1, this.t / IN) * Math.min(1, Math.max(0, (IN + HOLD + OUT - this.t) / OUT));
    return 1 - (1 - lp.slow) * k * k * (3 - 2 * k);
  }
}
