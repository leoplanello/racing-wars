// Acoes grandes (1.1.0): com 3 pontos de estilo o piloto detona uma estrutura a frente (ponte, predio, torre, silo,
// conteineres). A demolicao e uma sequencia: cargas em cada apoio explodem uma depois da outra e a estrutura cai.
// Depois disso o trecho fica bloqueado ate o fim da PARTIDA (o estado vive no Game, que e criado por partida):
//  - ponte: o tabuleiro some e quem estiver nele (ou entrar depois) despenca no vao;
//  - demais: os escombros viram obstaculos solidos atravessados na pista.
// O desvio (def.branches[branch]) ja existe desde a largada; com a estrutura no chao ele vira a rota (bots e grade).
//
// def.bigActions: [{ kind, name, from, to, branch, side?, d?, charges? }]
//   from/to: trecho da pista principal que fica bloqueado (fracoes); branch: indice do desvio em def.branches
//   side/d: de que lado fica a estrutura que cai na pista (predio, torre...); charges: cargas (padrao 4 ou 6 na ponte)
import { startFall } from './car.js';

export const BIG = {
  cost: 3, // pontos de estilo
  reachMin: 25, reachMax: 260, // a estrutura tem que estar a frente, entre estas distancias (ao longo da pista)
  lead: 0.45, // s ate a 1a carga
  gap: 0.32, // s entre cargas
  fall: 1.1, // s da ultima carga ate a estrutura cair de vez
  blast: 6.5, // raio de cada carga: quem estiver dentro explode
  slow: 3.4, // s de camera lenta (o host decide a escala)
};

const RUBBLE_R = 2.6;

/** Dados fixos de cada estrutura (cargas, escombros, desvio), guardados na pista: a TV e o celular desenham a partir deles. */
export function bigSites(track) {
  if (track.bigSites) return track.bigSites;
  const L = track.length;
  track.bigSites = (track.def.bigActions || []).map((d, i) => {
      const sFrom = d.from * L, sTo = d.to * L, s = ((sFrom + sTo) / 2) % L;
      const pt = track.pointAt(s), hw = track.HW[pt.idx];
      const bridge = d.kind === 'bridge';
      const side = d.side ?? 1, off = bridge ? 0 : side * (hw + (d.d ?? 14));
      const n = d.charges ?? (bridge ? 6 : 4);
      // cargas: na ponte, nos apoios ao longo do vao (alternando os lados); nas demais, em volta da base
      const charges = [];
      for (let k = 0; k < n; k++) {
        if (bridge) {
          const sk = sFrom + ((k + 0.5) / n) * (sTo - sFrom), q = track.pointAt(sk), sd = (k % 2 ? 1 : -1) * (hw - 1);
          charges.push({ x: q.x + q.nx * sd, z: q.z + q.nz * sd, y: track.elevAt(sk) - 1.5, s: sk });
        } else {
          const a = (k / n) * Math.PI * 2, r = 5;
          charges.push({ x: pt.x + pt.nx * off + Math.cos(a) * r, z: pt.z + pt.nz * off + Math.sin(a) * r, y: track.elevAt(s) + 0.5, s });
        }
      }
      // escombros: fileira de circulos atravessando a pista no meio do trecho (so estruturas que caem na pista)
      const rubble = [];
      if (!bridge) {
        for (let sk = sFrom + 4; sk <= sTo - 4; sk += 7) {
          const q = track.pointAt(sk), h = track.HW[q.idx] + track.verge + 1;
          for (let dd = -h; dd <= h; dd += RUBBLE_R * 1.7) rubble.push({ x: q.x + q.nx * dd, z: q.z + q.nz * dd, r: RUBBLE_R, y: track.elevAt(sk), active: false, rubble: true });
        }
      }
      const br = track.branches[d.branch ?? -1] || null;
      const ent = br ? track.branchPoint(br, 0.12, {}) : null;
      return { i, ...d, kind: d.kind || 'building', bridge, sFrom, sTo, s, x: pt.x + pt.nx * off, z: pt.z + pt.nz * off, y: track.elevAt(s), nx: pt.nx, nz: pt.nz, side, off, charges, rubble, br, detourAt: ent ? [ent.x, ent.z] : null };
    });
  return track.bigSites;
}

export class BigActions {
  constructor(track) {
    this.track = track;
    // estado por partida (a pista pode ser a mesma de outra partida): copias com os escombros proprios
    this.sites = bigSites(track).map((d) => ({ ...d, rubble: d.rubble.map((r) => ({ ...r })), state: 'ready', t: 0, k: 0, by: -1 }));
    this._obs = [];
  }

  /** Circulos solidos dos escombros (estruturas ja derrubadas). */
  get obstacles() { return this._obs; }

  /** Ha alguma estrutura derrubada cobrindo o progresso `p` (com folga `m` antes)? Usado pela grade de largada. */
  blockedAt(p, m = 30) {
    const L = this.track.length, s = ((p % L) + L) % L;
    for (const t of this.sites) {
      if (t.state === 'ready') continue;
      const a = t.sFrom - m, b = t.sTo + 10;
      if ((s >= a && s <= b) || (s + L >= a && s + L <= b) || (s - L >= a && s - L <= b)) return true;
    }
    return false;
  }

  /** Estrutura pronta mais proxima a frente do carro, dentro do alcance. */
  siteAhead(car) {
    if (!car.near) return null;
    const L = this.track.length, s0 = ((car.progress % L) + L) % L;
    let best = null, bd = Infinity;
    for (const t of this.sites) {
      if (t.state !== 'ready') continue;
      let ds = t.sFrom - s0;
      if (ds < -40) ds += L;
      if (ds >= BIG.reachMin - 40 && ds <= BIG.reachMax && ds < bd) { bd = ds; best = t; }
    }
    return best;
  }

  canTrigger(car) { return car.alive && (car.bar || 0) >= BIG.cost && !!this.siteAhead(car); }

  trigger(car, game) {
    const t = (car.bar || 0) >= BIG.cost ? this.siteAhead(car) : null;
    if (!t) return false;
    car.bar -= BIG.cost;
    this.arm(t, game, car.id);
    return true;
  }

  /** Comeca a sequencia de demolicao (tambem chamado pelas placas do Campo de Provas, com by = -1). */
  arm(t, game, by = -1) {
    if (t.state !== 'ready') return false;
    t.state = 'arming'; t.t = 0; t.k = 0; t.by = by;
    const dur = BIG.lead + t.charges.length * BIG.gap + BIG.fall;
    const entry = t.br ? this.track.branchPoint(t.br, 0.12, {}) : null;
    game.events.push({
      type: 'bigArm', i: t.i, kind: t.kind, name: t.name || '', by, x: t.x, y: t.y, z: t.z, s: t.s, dur, slow: BIG.slow,
      charges: t.charges.map((c) => [c.x, c.y, c.z]), detour: entry ? [entry.x, entry.z] : null,
    });
    return true;
  }

  /** Volta tudo ao normal (Campo de Provas, tecla R). Numa partida normal nada se reconstroi. */
  rebuild(game) {
    for (const t of this.sites) { t.state = 'ready'; t.t = 0; t.k = 0; t.by = -1; for (const r of t.rubble) r.active = false; }
    this._obs.length = 0;
    game?.events.push({ type: 'bigRebuild' });
  }

  update(dt, game) {
    for (const t of this.sites) {
      if (t.state === 'arming') {
        t.t += dt;
        while (t.k < t.charges.length && t.t >= BIG.lead + t.k * BIG.gap) {
          const c = t.charges[t.k];
          game.events.push({ type: 'bigCharge', i: t.i, k: t.k, x: c.x, y: c.y, z: c.z, last: t.k === t.charges.length - 1 });
          // a carga mata quem estiver dentro do raio
          for (const car of game.cars) {
            if (!car.alive || car.state === 'falling') continue;
            if (Math.hypot(car.x - c.x, car.z - c.z) < BIG.blast && Math.abs((car.y || 0) - c.y) < 8) game.explodeCar(car, 'big', t.by, c.x, c.z);
          }
          t.k++;
        }
        if (t.t >= BIG.lead + t.charges.length * BIG.gap + BIG.fall) {
          t.state = 'down';
          for (const r of t.rubble) { r.active = true; this._obs.push(r); }
          game.events.push({ type: 'bigCollapse', i: t.i, kind: t.kind, x: t.x, y: t.y, z: t.z });
          // quem esta no trecho quando a estrutura cai: despenca (ponte) ou e esmagado (escombros)
          for (const car of game.cars) if (car.alive && this.onSpan(t, car)) this.hit(t, car, game);
        }
      } else if (t.state === 'down' && t.bridge) {
        // ponte no chao: quem entra no vao pela pista principal despenca
        for (const car of game.cars) if (car.alive && car.state === 'run' && !car.air && this.onSpan(t, car)) this.hit(t, car, game);
      }
    }
  }

  /** O carro esta na pista principal dentro do trecho da estrutura (e nao no desvio)? */
  onSpan(t, car) {
    const n = car.near;
    if (!n || car.state === 'falling') return false;
    if (t.br && this.track.branchAt(car.x, car.z, 2)) return false;
    const L = this.track.length, s = ((n.s % L) + L) % L;
    const inS = (s >= t.sFrom && s <= t.sTo) || (t.sTo > L && s + L <= t.sTo);
    return inS && Math.abs(n.d) <= this.track.HW[n.idx] + this.track.verge + 0.5;
  }

  hit(t, car, game) {
    if (t.bridge) { car.killBy = t.by; startFall(car, game.events, 'chasm'); }
    else game.explodeCar(car, 'big', t.by);
  }

  /** Bot com 3 pontos: detona quando um rival a frente esta chegando no trecho (e ele proprio ainda longe). */
  botWants(car, game) {
    const t = this.canTrigger(car) ? this.siteAhead(car) : null;
    if (!t) return false;
    const dur = BIG.lead + t.charges.length * BIG.gap + BIG.fall;
    for (const o of game.cars) {
      if (o === car || !o.alive || o.progress <= car.progress) continue;
      const L = this.track.length, so = ((o.progress % L) + L) % L;
      let ds = t.sFrom - so;
      if (ds < -20) ds += L;
      const tArr = ds / Math.max(12, o.speed);
      if (tArr > dur * 0.6 && tArr < dur * 1.2) return true;
    }
    return false;
  }
}
