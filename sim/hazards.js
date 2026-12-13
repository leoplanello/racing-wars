// Perigos com hora marcada (onda grande, desmoronamento, lava): ciclo idle -> warn -> active, determinístico pela semente.
// `def.hazards`: [{ kind, from, to, d:[d0,d1], period, warn, active, sweep }]
//   from/to: trecho da volta (fração); d: faixa lateral (u, + = direita); sweep: a frente avança de d0 até d1 e volta
//   (onda que varre a praia, língua de lava que cruza a estrada). Sem sweep a área inteira fica ativa (jato de lava).
// Durante `warn` nunca mata: o render desenha o aviso e toca o som. Carro no ar bem acima do chão passa por cima.
import { makeRng } from './rng.js';

export const HAZARD = {
  grace: 4, // s depois do GO sem nenhum perigo ativo
  jumpClear: 2.4, // carro no ar a mais de 2,4 u do chão passa por cima
  causes: { wave: 'wave', rock: 'rock', lava: 'lava' },
};

export class Hazards {
  constructor(track, seed = 1) {
    const rng = makeRng(((seed >>> 0) ^ 0x5bd1e995) >>> 0);
    const L = track.length;
    this.track = track;
    this.list = (track.def.hazards || []).map((h, id) => {
      const period = h.period ?? 12, warn = h.warn ?? 1.6, active = h.active ?? 2;
      const idle = Math.max(0.5, period - warn - active);
      const s0 = h.from * L;
      const len = ((((h.to - h.from) % 1) + 1) % 1) * L;
      const [d0, d1] = h.d || [-track.halfWidth, track.halfWidth];
      const mid = track.pointAt(s0 + len / 2);
      const dm = (d0 + d1) / 2;
      // lado seguro para os bots: fora da faixa, para o lado com mais pista
      const safe = Math.abs(d0) > Math.abs(d1) ? d1 + Math.sign(d1 - d0) * 4 : d0 - Math.sign(d1 - d0) * 4;
      return {
        id, kind: h.kind, sweep: !!h.sweep, period, warn, active, idle,
        offset: rng() * idle, s0, len, d0, d1, safe,
        x: mid.x + mid.nx * dm, z: mid.z + mid.nz * dm, r: Math.max(len / 2, Math.abs(d1 - d0) / 2),
        phase: 'idle', k: 0, lo: 0, hi: 0, // k: progresso 0..1 da fase; [lo,hi]: faixa lateral coberta agora
      };
    });
  }

  /** Fase de cada perigo para o tempo `time` (s desde o GO da rodada). */
  phaseAt(h, time) {
    if (time < HAZARD.grace) return ['idle', 0];
    const t = (time - HAZARD.grace + h.offset) % h.period;
    if (t < h.idle) return ['idle', t / h.idle];
    if (t < h.idle + h.warn) return ['warn', (t - h.idle) / h.warn];
    return ['active', Math.min(1, (t - h.idle - h.warn) / h.active)];
  }

  /** Atualiza fases, emite eventos de transição e elimina quem estiver na área ativa. */
  update(time, game) {
    for (const h of this.list) {
      const [phase, k] = this.phaseAt(h, time);
      if (phase !== h.phase) {
        if (phase !== 'idle' && game) game.events.push({ type: 'hazard', id: h.id, kind: h.kind, phase, x: h.x, z: h.z });
        h.phase = phase;
      }
      h.k = k;
      if (phase !== 'active') { h.lo = h.hi = 0; continue; }
      // sweep: avança na primeira metade e recua na segunda
      const f = h.sweep ? Math.sin(Math.PI * Math.min(1, k)) : 1;
      const front = h.d0 + (h.d1 - h.d0) * f;
      h.lo = Math.min(h.d0, front); h.hi = Math.max(h.d0, front);
      if (!game) continue;
      for (const c of game.cars) if (this.hits(h, c)) this.strike(h, c, game);
    }
  }

  /** O carro está dentro da área coberta agora? */
  hits(h, c) {
    if (h.phase !== 'active' || !c.alive || c.state === 'falling' || !c.near) return false;
    if (c.god || c.shield > 0) return false;
    if (c.air && c.y - this.track.elevAt(c.near.s) > HAZARD.jumpClear) return false;
    const u = this.track.wrapS(c.near.s - h.s0);
    if (u > h.len) return false;
    return c.near.d >= h.lo && c.near.d <= h.hi;
  }

  strike(h, c, game) {
    const cause = HAZARD.causes[h.kind] || h.kind;
    if (h.kind === 'wave') {
      // a onda arrasta o carro para o lado de onde veio (o mar) e o afoga
      const pt = this.track.pointAt(c.near.s);
      const sg = Math.sign(h.d0 - h.d1) || 1;
      c.vx += pt.nx * sg * 14; c.vz += pt.nz * sg * 14;
      game.events.push({ type: 'hazardHit', kind: 'wave', x: c.x, z: c.z, car: c.id });
      game.kill(c, cause); // a carcaça segue arrastada e afunda no mar
      return;
    }
    game.explodeCar(c, cause, -1, c.x, c.z);
  }

  /** Perigos que o bot deve evitar perto de `s` (aviso ou ativo, até `range` à frente). */
  *ahead(s, range) {
    for (const h of this.list) {
      if (h.phase === 'idle' && h.k < 0.85) continue; // perto de avisar já conta
      const u = this.track.wrapS(h.s0 - s);
      const behind = this.track.wrapS(s - h.s0);
      if (u <= range || behind <= h.len) yield h;
    }
  }
}
