// Perigos com hora marcada (onda grande, desmoronamento, lava): ciclo idle -> warn -> active, determinístico pela semente.
// `def.hazards`: [{ kind, from, to, d:[d0,d1], period, warn, active, sweep, safe?, stones? }]
//   from/to: trecho da volta (fração); d: faixa lateral (u, + = direita); sweep: a frente avança de d0 até d1 e volta
//   (onda que varre a praia, pedregulhos rolando, língua de lava). Sem sweep a área inteira fica ativa (jato de lava).
// Durante `warn` nunca mata: o render desenha o aviso e toca o som. Carro no ar bem acima do chão passa por cima.
import { startFall } from './car.js';
import { makeRng } from './rng.js';
import { buildMovers, updateMovers } from './movers.js';

export const HAZARD = {
  grace: 4, // s depois do GO sem nenhum perigo ativo
  jumpClear: 2.4, // carro no ar a mais de 2,4 u do chão passa por cima
  causes: { wave: 'wave', rock: 'rock', lava: 'lava' },
  // perigos que nao matam: manada (tranco forte), avalanche (empurra e enterra)
  nonLethal: { herd: true, avalanche: true },
  // cowboys: velocidade maxima do cavalo, alcance do tiro, aviso (brilho do cano), raio do acerto e tranco
  cowboy: { speed: 47, range: 34, aim: 0.5, hitR: 2.6, every: [2.2, 4.2], slow: 0.8, kick: 6 },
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
        tide: h.tide, baseFront: d1, baseSafe: safe, finalLap: !!h.finalLap, bombs: !!h.bombs,
        id, kind: h.kind, sweep: !!h.sweep, oneSided: h.kind === 'wave' || !!h.sweep || h.safe !== undefined,
        nonLethal: !!HAZARD.nonLethal[h.kind], band: h.band ?? 0,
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
        r: w.r ?? 9, force: w.force ?? 22, spin: w.spin ?? 2.2, lift: w.lift ?? 0,
        speed: w.speed ?? 0.55, ph: rng() * 6.28,
        x: p.x, z: p.z, y: track.elevAt((s0 + s1) / 2),
      };
    });
    this.movers = buildMovers(track, seed); // manada, trem, pinguins... sempre andando (sim/movers.js)
    this.resetExtras(seed);
    this.lastT = 0;
  }

  /** Cowboys e ponte bamba (Death Mountain): estado inicial; chamado no construtor e a cada rodada nova. */
  resetExtras(seed = 1) {
    const track = this.track, L = track.length;
    const rng = makeRng(((seed >>> 0) ^ 0x2c1b3c6d) >>> 0);
    this.rng = rng;
    this.riders = [];
    for (const g of track.def.cowboys || []) {
      const s0 = g.from * L, len = ((((g.to - g.from) % 1) + 1) % 1) * L;
      for (let q = 0; q < (g.count ?? 2); q++) {
        const s = s0 + len * (q + 0.5) / (g.count ?? 2);
        this.riders.push({ s0, len, s, u: (q + 0.5) / (g.count ?? 2) * len, side: g.side ?? 1, gap: g.gap ?? 8, lead: (rng() - 0.3) * 14,
          x: 0, y: 0, z: 0, h: 0, sp: 0, fireIn: 1.5 + rng() * 2, aimT: -1, ax: 0, az: 0, target: -1, weave: rng() * 6.28 });
      }
    }
    this.placeRiders(0);
    const wb = track.def.wobblyBridge;
    this.bridge = wb ? { s0: wb.from * L, len: ((((wb.to - wb.from) % 1) + 1) % 1) * L, sway: wb.sway ?? 1.5, push: wb.push ?? 7, a: 0, v: 0 } : null;
  }

  placeRiders(dt) {
    const track = this.track;
    for (const r of this.riders) {
      const pt = track.pointAt(r.s0 + r.u);
      const d = r.side * (track.HW[pt.idx] + track.verge + r.gap + Math.sin(r.weave) * 1.5);
      const nx = pt.x + pt.nx * d, nz = pt.z + pt.nz * d;
      if (dt > 0) r.h = Math.atan2(nz - r.z, nx - r.x);
      r.x = nx; r.z = nz;
      r.y = track.terrain ? track.terrain.heightAt(nx, nz) : track.elevAt(r.s0 + r.u);
      r.tx = pt.tx; r.tz = pt.tz; r.nx = pt.nx * r.side; r.nz = pt.nz * r.side;
    }
  }

  /** Cowboys cavalgam acompanhando o carro mais proximo do trecho e atiram de tempos em tempos (tranco, sem matar). */
  updateRiders(time, game, dt) {
    if (!this.riders.length) return;
    const C = HAZARD.cowboy, track = this.track;
    for (const r of this.riders) {
      // alvo: carro vivo dentro do trecho (mais perto do cowboy)
      let best = null, bd = Infinity;
      if (game && game.state === 'RACING' && time > HAZARD.grace) for (const c of game.cars) {
        if (!c.alive || c.state !== 'run' || !c.near) continue;
        const u = track.wrapS(c.near.s - r.s0);
        if (u > r.len) continue;
        const dd = Math.abs(u - r.u);
        if (dd < bd) { bd = dd; best = c; }
      }
      let want;
      if (best) want = Math.max(0, Math.min(r.len, track.wrapS(best.near.s - r.s0) + r.lead));
      else want = r.len * 0.5 + Math.sin(time * 0.2 + r.weave) * r.len * 0.3; // sem carros: trota pelo trecho
      const maxV = best ? C.speed : 9;
      const diff = want - r.u;
      const v = Math.max(-maxV, Math.min(maxV, diff * 2.2));
      r.sp = v;
      r.u = Math.max(0, Math.min(r.len, r.u + v * dt));
      r.weave += dt * (0.8 + Math.abs(v) * 0.03);
      // tiro: mira (brilho do cano) e dispara; acerta quem ainda estiver perto do ponto mirado
      if (r.aimT >= 0) {
        r.aimT += dt;
        if (r.aimT >= C.aim) {
          r.aimT = -1;
          let hit = null;
          if (game) for (const c of game.cars) {
            if (!c.alive || c.state !== 'run' || c.god || c.shield > 0 || c.air) continue;
            if (Math.hypot(c.x - r.ax, c.z - r.az) < C.hitR) { hit = c; break; }
          }
          if (game) game.events.push({ type: 'shot', x0: r.x, y0: r.y + 3.1, z0: r.z, x: hit ? hit.x : r.ax, z: hit ? hit.z : r.az, hit: !!hit, car: hit ? hit.id : -1 });
          if (hit) {
            hit.vx *= C.slow; hit.vz *= C.slow;
            const dx = hit.x - r.x, dz = hit.z - r.z, l = Math.hypot(dx, dz) || 1;
            hit.vx += (dx / l) * C.kick; hit.vz += (dz / l) * C.kick;
            hit.w += (this.rng() < 0.5 ? -1 : 1) * 1.6;
            hit.destab = Math.max(hit.destab || 0, 0.35);
          }
          r.fireIn = C.every[0] + this.rng() * (C.every[1] - C.every[0]);
        }
      } else if (best) {
        r.fireIn -= dt;
        if (r.fireIn <= 0 && Math.hypot(best.x - r.x, best.z - r.z) < C.range) {
          r.aimT = 0;
          r.ax = best.x + best.vx * C.aim; r.az = best.z + best.vz * C.aim; // mira um pouco a frente
          r.target = best.id;
          if (game) game.events.push({ type: 'aim', x: r.x, y: r.y + 3.1, z: r.z, car: best.id });
        }
      }
    }
    this.placeRiders(dt);
  }

  /** Ponte bamba: mola amortecida movida pelo peso fora do centro e pela velocidade dos carros; empurra para o lado. */
  updateBridge(time, game, dt) {
    const b = this.bridge;
    if (!b || dt <= 0) return;
    let force = 0;
    const on = [];
    if (game) for (const c of game.cars) {
      if (!c.alive || c.state !== 'run' || c.air || !c.near) continue;
      if (this.track.wrapS(c.near.s - b.s0) > b.len) continue;
      on.push(c);
      force += c.near.d * 0.9 + Math.sin(time * 4.2 + c.id) * c.speed * 0.035;
    }
    // a = inclinacao (-1..1); mola k, amortecimento c
    b.v += (force * 0.35 - 5.5 * b.a - 1.4 * b.v) * dt;
    b.a = Math.max(-1, Math.min(1, b.a + b.v * dt));
    for (const c of on) {
      const pt = this.track.pointAt(c.near.s);
      c.vx += pt.nx * b.a * b.push * dt; c.vz += pt.nz * b.a * b.push * dt; // escorrega para o lado que desce
    }
  }

  /** Fase de cada perigo para o tempo `time` (s desde o GO da rodada). */
  phaseAt(h, time) {
    if (h.finalLap) { // transborda so na ultima volta do lider; na volta anterior o canal ferve (aviso)
      const laps = this.track.def.laps ?? 3, lap = this.lapNow || 1;
      if (lap >= laps) return ['active', 1];
      if (lap === laps - 1) return ['warn', this.lapFrac || 0];
      return ['idle', 0];
    }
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
      this.resetExtras(1);
    }
    if (time < (this.lastT ?? 0) || time === 0) { this.lapBest = 0; this.lapBase = null; } // rodada nova: recomeca a contagem
    const dtx = Math.max(0, Math.min(0.05, time - (this.lastT ?? 0)));
    this.lastT = time;
    if (game) { // maior avanco ja visto (o transbordo da ultima volta nao volta atras quando o lider explode)
      // o progresso e acumulado entre rodadas: a volta conta a partir do nascer da rodada (lider na grade = volta 1)
      if (this.lapBase == null) this.lapBase = Math.max(...game.cars.map((c) => c.progress));
      for (const c of game.cars) if (c.progress > (this.lapBest || 0)) this.lapBest = c.progress;
      const L = this.track.length, best = Math.max(0, (this.lapBest || 0) - this.lapBase);
      this.lapNow = Math.max(1, Math.floor(best / L) + 1);
      this.lapFrac = (best % L) / L;
    } else this.lapNow = 1;
    this.updateRiders(time, game, dtx);
    updateMovers(this.movers, time, game);
    this.updateBridge(time, game, dtx);
    for (const h of this.list) {
      if (h.tide) {
        const rise = h.tide * (Math.min(this.lapNow, this.track.def.laps ?? 3) - 1);
        h.d1 = h.hiD = h.baseFront + rise;
        h.safe = h.baseSafe + rise;
      }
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
        if (phase === 'active' && (h.bombs || k >= 0.45)) { h.poolsActive = true; h.poolFade = 1; }
        else if (phase === 'idle' && tTot >= h.period && (tTot % h.period) < poolDur) {
          h.poolsActive = true; h.poolFade = 1 - (tTot % h.period) / poolDur;
        } else { h.poolsActive = false; h.poolFade = 0; }
      }
      if (phase !== 'active' || h.bombs) { // bombas: so as crateras de impacto queimam (a sombra crescendo foi o aviso)
        h.lo = h.hi = 0;
        if (game && h.poolsActive) for (const c of game.cars) if (this.hitsPool(h, c)) this.strike(h, c, game);
        continue;
      }
      // sweep: onda avança e recua; desmoronamento rola de d0 ate d1 e fica por lá
      const f = h.kind === 'rock' ? Math.min(1, k * 1.4) : h.band ? Math.min(1, k) : h.sweep ? Math.sin(Math.PI * Math.min(1, k)) : 1;
      const front = h.d0 + (h.d1 - h.d0) * f;
      h.lo = Math.min(h.d0, front); h.hi = Math.max(h.d0, front);
      if (h.band) { // manada: faixa de `band` u de largura que atravessa a pista de d0 ate d1
        const back = front - Math.sign(h.d1 - h.d0) * h.band;
        h.lo = Math.min(front, back); h.hi = Math.max(front, back);
      }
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
      // 1.1.2: arranca o cenario leve por onde passa (cercas, placas, barris, arvores pequenas, bichos); casas resistem
      w.rip = (w.rip || 0) + 1 / 120;
      if (w.rip >= 0.25) { w.rip = 0; game.items.blastWorld(game, w.x, w.z, w.r * 0.55, 'tornado'); }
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
        // tornado: no olho do redemoinho o carro e levantado e solto (pouso tolerante como numa rampa)
        if (w.lift && k > 0.55 && !(c.liftT > time)) {
          c.liftT = time + 2.5;
          c.vy = Math.max(c.vy || 0, w.lift);
          c.y += 0.05; c.air = true; c.rampJump = true;
          c.w += w.spin * 0.8;
          game.events.push({ type: 'twister', x: c.x, z: c.z, car: c.id });
        }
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
    if (game.onShortcut?.(c)) return; // atalho: ninguem morre (1.2.5)
    if (h.kind === 'ice') return startFall(c, game.events, 'fall');
    const cause = HAZARD.causes[h.kind] || h.kind;
    if (h.kind === 'herd') {
      // manada: tranco forte para o lado em que os cavalos correm, metade da velocidade e um giro (uma vez por passagem)
      if (c.herdHit === h.id + ':' + Math.floor(game.time / h.period)) return;
      c.herdHit = h.id + ':' + Math.floor(game.time / h.period);
      const pt = this.track.pointAt(c.near.s);
      const sg = Math.sign(h.d1 - h.d0) || 1;
      c.vx = c.vx * 0.5 + pt.nx * sg * 13; c.vz = c.vz * 0.5 + pt.nz * sg * 13;
      c.w += sg * 2.4;
      c.destab = Math.max(c.destab || 0, 0.6);
      game.events.push({ type: 'hazardHit', kind: 'herd', x: c.x, z: c.z, car: c.id });
      return;
    }
    if (h.kind === 'avalanche') {
      // avalanche: empurra morro abaixo e enterra (lento por ~2 s), sem matar
      if (c.buried > 0.5) return;
      const pt = this.track.pointAt(c.near.s);
      const sg = Math.sign(h.d1 - h.d0) || 1;
      c.vx = c.vx * 0.4 + pt.nx * sg * 9; c.vz = c.vz * 0.4 + pt.nz * sg * 9;
      c.buried = 2.2;
      game.events.push({ type: 'hazardHit', kind: 'avalanche', x: c.x, z: c.z, car: c.id });
      return;
    }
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
      if (h.phase === 'idle' || h.nonLethal || h.bombs) continue; // bombas: o bot desvia so das sombras/crateras (ai.js)
      const u = this.track.wrapS(h.s0 - s);
      const behind = this.track.wrapS(s - h.s0);
      if (u <= range || behind <= h.len) yield h;
    }
  }
}
