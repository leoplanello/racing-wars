// Perigos com hora marcada (onda grande, desmoronamento, lava): ciclo idle -> warn -> active, determinístico pela semente.
// `def.hazards`: [{ kind, from, to, d:[d0,d1], period, warn, active, sweep, safe?, stones? }]
//   from/to: trecho da volta (fração); d: faixa lateral (u, + = direita); sweep: a frente avança de d0 até d1 e volta
//   (onda que varre a praia, pedregulhos rolando, língua de lava). Sem sweep a área inteira fica ativa (jato de lava).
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
    this.obstacles = []; // pedregulhos que rolam e ficam ate a rodada seguinte
    this.list = (track.def.hazards || []).map((h, id) => {
      const period = h.period ?? 12, warn = h.warn ?? 1.6, active = h.active ?? 2;
      const idle = Math.max(0.5, period - warn - active);
      const s0 = h.from * L;
      const len = ((((h.to - h.from) % 1) + 1) % 1) * L;
      const [d0, d1] = h.d || [-track.halfWidth, track.halfWidth];
      const mid = track.pointAt(s0 + len / 2);
      const dm = (d0 + d1) / 2;
      const loD = Math.min(d0, d1), hiD = Math.max(d0, d1);
      // lado seguro para os bots: respeita h.safe se dado, senao evita precipicio/parede e prefere a margem com pista
      let safe = h.safe;
      if (safe === undefined) {
        const ch = track.CH[mid.idx] || 0, sol = track.SOLID[mid.idx] || 0;
        const blockNeg = ch === -1 || ch === 2 || (sol & 1) !== 0;
        const blockPos = ch === 1 || ch === 2 || (sol & 2) !== 0;
        if (blockNeg && !blockPos) safe = hiD + 4;
        else if (blockPos && !blockNeg) safe = loD - 4;
        else safe = Math.abs(d0) > Math.abs(d1) ? d1 + Math.sign(d1 - d0 || 1) * 4 : d0 - Math.sign(d1 - d0 || 1) * 4;
      }
      // pedregulhos do desmoronamento: posicoes fixas pela semente dentro da faixa [loD, hiD]
      const stones = h.kind === 'rock' ? Array.from({ length: h.stones ?? 4 }, (_, q) => {
        const u = (q + 0.5 + (rng() - 0.5) * 0.35) / (h.stones ?? 4);
        const s = s0 + u * len;
        const pt = track.pointAt(s);
        const dRest = loD + (0.2 + rng() * 0.65) * (hiD - loD);
        return {
          s, dStart: d0, dRest, r: 1.5 + rng() * 0.55,
          x: pt.x + pt.nx * dRest, z: pt.z + pt.nz * dRest, y: track.elevAt(s),
          nx: pt.nx, nz: pt.nz, cx: pt.x, cz: pt.z,
          placed: false, active: false,
        };
      }) : [];
      return {
        id, kind: h.kind, sweep: !!h.sweep, oneSided: h.kind === 'wave' || !!h.sweep || h.safe !== undefined,
        period, warn, active, idle,
        offset: rng() * idle, s0, len, d0, d1, loD, hiD, dm, safe, safeDir: Math.sign(safe - dm) || 1,
        x: mid.x + mid.nx * dm, z: mid.z + mid.nz * dm, r: Math.max(len / 2, Math.abs(d1 - d0) / 2),
        stones, pools: h.kind === 'lava' && !h.sweep ? Array.from({ length: h.pools ?? 3 }, () => {
          const s = s0 + (0.12 + rng() * 0.76) * len;
          const dP = loD + (0.15 + rng() * 0.7) * (hiD - loD);
          const pt = track.pointAt(s);
          return { x: pt.x + pt.nx * dP, z: pt.z + pt.nz * dP, y: track.elevAt(s), r: 3.2 + rng() * 1.4 };
        }) : [],
        poolsActive: false, poolFade: 0,
        phase: 'idle', k: 0, lo: 0, hi: 0, // k: progresso 0..1 da fase; [lo,hi]: faixa lateral coberta agora
      };
    });
    // geiseres (Geleira): no meio do caminho, borbulham (aviso) e jorram para cima lancando os carros, sem matar
    this.geysers = (track.def.geysers || []).map((g, id) => {
      const s = g.at * L, pt = track.pointAt(s), d = g.d ?? 0;
      const period = g.period ?? 7, warn = g.warn ?? 1.3, active = g.active ?? 1.5;
      return {
        id, s, d, r: g.r ?? 4.2, vy: g.vy ?? 24, period, warn, active, idle: Math.max(0.5, period - warn - active),
        offset: g.offset ?? rng() * period, x: pt.x + pt.nx * d, z: pt.z + pt.nz * d, y: track.elevAt(s),
        phase: 'idle', k: 0,
      };
    });
    // redemoinhos de poeira (Death Mountain): movem em circulos no planalto e empurram os carros sem matar
    this.winds = (track.def.dustDevils || []).map((w) => {
      const s0 = w.from * L, s1 = w.to * L;
      const p = track.pointAt((s0 + s1) / 2);
      return {
        s0, s1, d0: w.d ?? 0, ampS: w.ampS ?? 30, ampD: w.ampD ?? 12,
        r: w.r ?? 9, force: w.force ?? 22, spin: w.spin ?? 2.2,
        speed: w.speed ?? 0.55, ph: rng() * 6.28,
        x: p.x, z: p.z, y: track.elevAt((s0 + s1) / 2),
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

  /** Desvio lateral desejado pelo bot: so empurra quem esta na faixa de risco, nunca puxa de volta do lado seguro. */
  avoidTarget(h, d) {
    if (h.oneSided) {
      return h.safeDir * (d - h.safe) >= 0 ? null : h.safe;
    }
    const pad = 3.5;
    if (d < h.loD - pad || d > h.hiD + pad) return null;
    // escolhe a borda livre mais perto (ou h.safe se a faixa cobre a pista inteira)
    const distLo = Math.abs(d - (h.loD - 4)), distHi = Math.abs(d - (h.hiD + 4));
    const hw = this.track.halfWidth;
    if (h.loD - 4 < -hw && h.hiD + 4 <= hw) return h.hiD + 4;
    if (h.hiD + 4 > hw && h.loD - 4 >= -hw) return h.loD - 4;
    return distLo <= distHi ? h.loD - 4 : h.hiD + 4;
  }

  /** Atualiza fases, emite eventos de transição, obstaculos de pedra e elimina quem estiver na área ativa. */
  update(time, game) {
    if (time === 0 && !game) {
      for (const h of this.list) {
        h.poolsActive = false; h.poolFade = 0;
        for (const st of h.stones) { st.placed = false; st.active = false; }
      }
      this.obstacles.length = 0;
    }
    for (const h of this.list) {
      const [phase, k] = this.phaseAt(h, time);
      if (phase !== h.phase) {
        if (phase !== 'idle' && game) game.events.push({ type: 'hazard', id: h.id, kind: h.kind, phase, x: h.x, z: h.z });
        h.phase = phase;
      }
      h.k = k;
      // pocas incandescentes das bombas de lava: surgem na segunda metade da erupcao e queimam alguns segundos no inicio do repouso
      if (h.pools.length) {
        const tTot = time - HAZARD.grace + h.offset;
        const poolDur = Math.min(3.2, h.idle * 0.55);
        if (phase === 'active' && k >= 0.45) { h.poolsActive = true; h.poolFade = 1; }
        else if (phase === 'idle' && tTot >= h.period && (tTot % h.period) < poolDur) {
          h.poolsActive = true; h.poolFade = 1 - (tTot % h.period) / poolDur;
        } else { h.poolsActive = false; h.poolFade = 0; }
      }
      if (phase !== 'active') {
        h.lo = h.hi = 0;
        if (game && h.poolsActive) for (const c of game.cars) if (this.hitsPool(h, c)) this.strike(h, c, game);
        continue;
      }
      // sweep: onda avança e recua; desmoronamento rola de d0 ate d1 e fica por lá
      const f = h.kind === 'rock' ? Math.min(1, k * 1.4) : h.sweep ? Math.sin(Math.PI * Math.min(1, k)) : 1;
      const front = h.d0 + (h.d1 - h.d0) * f;
      h.lo = Math.min(h.d0, front); h.hi = Math.max(h.d0, front);
      if (h.kind === 'rock' && k >= 0.75) {
        for (const st of h.stones) if (!st.placed) { st.placed = true; st.active = true; this.obstacles.push(st); }
        h.lo = h.hi = 0; // pedregulhos assentaram na pista: viram obstaculos fisicos ate a proxima rodada
        continue;
      }
      if (!game) continue;
      for (const c of game.cars) if (this.hits(h, c)) this.strike(h, c, game);
    }
    for (const g of this.geysers) {
      const [phase, k] = this.phaseAt(g, time);
      if (phase !== g.phase) {
        if (phase !== 'idle' && game) game.events.push({ type: 'hazard', id: 'g' + g.id, kind: 'geyser', phase, x: g.x, z: g.z });
        g.phase = phase;
      }
      g.k = k;
      if (phase !== 'active' || !game) continue;
      for (const c of game.cars) {
        if (!c.alive || c.state === 'falling' || c.locked || (c.air && c.vy > 6)) continue;
        if (c.y > g.y + 3 || Math.hypot(c.x - g.x, c.z - g.z) > g.r) continue;
        // jato d'agua fervente: joga o carro para o alto (pouso tolerante como numa rampa)
        c.vy = Math.max(c.vy || 0, g.vy * (0.9 + 0.2 * (1 - k)));
        c.y += 0.05;
        c.air = true;
        c.rampJump = true;
        c.w = (c.w || 0) + (c.id % 2 ? 1.2 : -1.2);
        game.events.push({ type: 'geyserHit', x: c.x, z: c.z, car: c.id });
      }
    }
    // atualiza redemoinhos de poeira e aplica empurrao suave nos carros no chao
    for (const w of this.winds) {
      const a = time * w.speed + w.ph;
      const s = (w.s0 + w.s1) / 2 + Math.sin(a) * w.ampS;
      const d = w.d0 + Math.cos(a * 1.3) * w.ampD;
      const pt = this.track.pointAt(s);
      w.x = pt.x + pt.nx * d; w.z = pt.z + pt.nz * d; w.y = this.track.elevAt(s);
      if (!game || game.state !== 'RACING') continue;
      for (const c of game.cars) {
        if (!c.alive || c.state !== 'run' || c.air || c.god || c.shield > 0) continue;
        const dx = c.x - w.x, dz = c.z - w.z, dist = Math.hypot(dx, dz);
        if (dist >= w.r || dist < 0.1) continue;
        const k = (1 - dist / w.r);
        // vento empurra tangencial + radial para fora e da um leve giro
        const tx = -dz / dist, tz = dx / dist;
        const f = w.force * k * (1 / 120);
        c.vx += (tx * 0.65 + (dx / dist) * 0.5) * f;
        c.vz += (tz * 0.65 + (dz / dist) * 0.5) * f;
        c.w += w.spin * k * (1 / 120);
      }
    }
  }

  /** O carro passou em cima de uma poca brilhante deixada pelas bombas de lava? */
  hitsPool(h, c) {
    if (!h.poolsActive || !c.alive || c.state === 'falling' || c.god || c.shield > 0) return false;
    if (c.air && c.y - (h.pools[0]?.y || 0) > HAZARD.jumpClear) return false;
    for (const p of h.pools) {
      if (c.y <= p.y + 1.4 && Math.hypot(c.x - p.x, c.z - p.z) < p.r) return true;
    }
    return false;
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
      if (h.phase === 'idle') continue;
      const u = this.track.wrapS(h.s0 - s);
      const behind = this.track.wrapS(s - h.s0);
      if (u <= range || behind <= h.len) yield h;
    }
  }
}
