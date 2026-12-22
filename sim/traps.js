// Armadilhas acionaveis (Fase 1): arvore a beira da pista que cai atravessada.
// Aciona de dois jeitos: pela barra de acao do piloto (derrapar, voar, vacuo e passar raspando enchem 3 partes;
// a arvore gasta 1) ou por um poder que explode perto dela. Sempre ha ~1 s de aviso antes de cair.
// Quem esta embaixo na hora da queda explode; depois o tronco fica deitado como obstaculo, com uma passagem do outro lado.

import { inCornfield } from './farm.js';

export const TRAP = {
  warn: 1.0, // s de aviso (rangido + sombra no chao)
  down: 24, // s que o tronco fica na pista
  rearm: 6, // s ate a arvore poder cair de novo
  cover: 0.62, // fracao da largura da pista coberta pelo tronco (sobra uma passagem)
  reachMin: 25, reachMax: 120, // a arvore precisa estar entre isso a frente de quem aciona (u)
  cost: 1, // partes da barra
  barMax: 3,
  fill: { drift: 0.35, air: 0.55, draft: 0.25, near: 0.2 }, // partes por segundo (near: por raspada)
  blastR: 9, // explosao de poder a menos disso da arvore derruba ela
};

const CIRCLE_R = 1.15, CIRCLE_GAP = 1.6;

export class Traps {
  constructor(track) {
    this.track = track;
    this.sites = track.map ? [] : buildSites(track);
    this.reset();
  }

  reset() {
    for (const t of this.sites) { t.state = 'idle'; t.t = 0; for (const c of t.circles) c.active = false; }
    const obs = this.obstacles; obs.length = 0;
    for (const t of this.sites) obs.push(t.trunk);
  }

  /** Circulos ativos (troncos deitados) para a colisao do carro. */
  get obstacles() { return this._obs || (this._obs = []); }

  /** Arvore idle mais proxima a frente do carro, dentro do alcance. */
  siteAhead(car) {
    if (!car.near) return null;
    const L = this.track.length;
    let best = null, bd = Infinity;
    for (const t of this.sites) {
      if (t.state !== 'idle') continue;
      let ds = t.s - (((car.progress % L) + L) % L);
      if (ds < 0) ds += L;
      if (ds >= TRAP.reachMin && ds <= TRAP.reachMax && ds < bd) { bd = ds; best = t; }
    }
    return best;
  }

  canTrigger(car) { return car.alive && (car.bar || 0) >= TRAP.cost && !!this.siteAhead(car); }

  /** Piloto aciona pela barra. */
  trigger(car, game) {
    const t = this.siteAhead(car);
    if (!t || (car.bar || 0) < TRAP.cost) return false;
    car.bar -= TRAP.cost;
    this.start(t, game, car.id);
    return true;
  }

  /** Explosao de poder em (x,z): derruba a arvore proxima sem gastar barra. */
  blast(x, z, game, by = null) {
    for (const t of this.sites) {
      if (t.state !== 'idle') continue;
      if (Math.hypot(t.bx - x, t.bz - z) < TRAP.blastR) this.start(t, game, by);
    }
  }

  start(t, game, by) {
    t.state = 'warn'; t.t = 0; t.by = by;
    game.events.push({ type: 'trapWarn', id: t.id, x: t.bx, z: t.bz, by });
  }

  /** Barra de acao: soma por derrapar, voar, vacuo e raspar em outro carro. */
  fillBars(game, dt) {
    const F = TRAP.fill;
    for (const c of game.cars) {
      if (!c.alive || c.state !== 'run' || c.locked) continue;
      let add = 0;
      if (c.air) add += F.air * dt;
      else if ((c.slip || 0) > 5 && c.speed > 24) add += F.drift * dt;
      if ((c.draft || 0) > 0.3) add += F.draft * c.draft * dt;
      c.nearT = Math.max(0, (c.nearT || 0) - dt);
      if (c.nearT <= 0 && c.speed > 20) {
        for (const o of game.cars) {
          if (o === c || !o.alive || Math.abs(o.y - c.y) > 2) continue;
          const dx = o.x - c.x, dz = o.z - c.z, d2 = dx * dx + dz * dz;
          if (d2 > 3.6 * 3.6 || d2 < 2.2 * 2.2) continue; // perto sem encostar
          const rel = Math.hypot(o.vx - c.vx, o.vz - c.vz);
          if (rel > 5) { add += F.near; c.nearT = 1; break; }
        }
      }
      if (add > 0) {
        const before = Math.floor(c.bar || 0);
        c.bar = Math.min(TRAP.barMax, (c.bar || 0) + add);
        if (Math.floor(c.bar) > before) game.events.push({ type: 'barUp', car: c.id, bar: Math.floor(c.bar) });
      }
    }
  }

  update(dt, game) {
    if (!this.sites.length) return;
    if (game.state === 'RACING') this.fillBars(game, dt);
    const obs = this.obstacles;
    obs.length = 0;
    for (const t of this.sites) {
      if (t.state !== 'down') obs.push(t.trunk); // em pe (ou rangendo): tronco solido na beira
      if (t.state === 'idle') continue;
      t.t += dt;
      if (t.state === 'warn' && t.t >= TRAP.warn) {
        t.state = 'down'; t.t = 0;
        for (const c of t.circles) c.active = true;
        game.events.push({ type: 'trapFall', id: t.id, x: t.bx, z: t.bz, by: t.by });
        // quem esta embaixo do tronco na hora da queda explode
        for (const car of game.cars) {
          if (!car.alive || car.state === 'falling') continue;
          if (car.y > t.y + 3.5) continue;
          for (const c of t.circles) if (Math.hypot(car.x - c.x, car.z - c.z) < c.r + 1.3) { game.explodeCar(car, 'trap'); break; }
        }
      } else if (t.state === 'down' && t.t >= TRAP.down) {
        t.state = 'rearm'; t.t = 0;
        for (const c of t.circles) c.active = false;
        game.events.push({ type: 'trapClear', id: t.id });
      } else if (t.state === 'rearm' && t.t >= TRAP.rearm) { t.state = 'idle'; t.t = 0; }
      if (t.state === 'down') for (const c of t.circles) obs.push(c);
    }
  }

  /** Bots: acionam quando tem barra, um rival a frente esta chegando na arvore e ninguem do proprio lado embaixo. */
  botWants(car, game) {
    if ((car.bar || 0) < TRAP.cost) return false;
    const t = this.siteAhead(car);
    if (!t) return false;
    const L = this.track.length;
    for (const o of game.cars) {
      if (o === car || !o.alive || !o.near) continue;
      let ds = t.s - (((o.progress % L) + L) % L);
      if (ds < 0) ds += L;
      const tWarn = ds / Math.max(10, o.speed);
      if (tWarn > 0.7 && tWarn < 1.5 && o.progress > car.progress) return true; // o rival chega na arvore perto da queda
    }
    return false;
  }
}

/** Lugares das arvores: espalhados na volta, longe de ponte, precipicio, tunel, rampa e atalho; nunca em lavoura, agua ou lago. */
function buildSites(track) {
  const def = track.def, L = track.length;
  const fracs = def.traps ?? autoFracs(track);
  const sites = [];
  const T = track.terrain;
  const fields = track.fields || [];
  const blocked = (x, z) => (T && T.contains(x, z) && (T.waterAt(x, z) || T.heightAt(x, z) < -0.3))
    || inCornfield(track, x, z) || fields.some((f) => Math.abs(x - f.x) < f.w / 2 + 3 && Math.abs(z - f.z) < f.d / 2 + 3)
    || track.chasmContains(x, z) || (track.branches?.length && track.branchAt(x, z, 4));
  fracs.forEach((spec, n) => {
    const at0 = typeof spec === 'number' ? spec : spec.at;
    const pref = (typeof spec === 'object' && spec.side) || (n % 2 ? 1 : -1);
    // procura um lado e um ponto proximos que nao caiam em lavoura/agua (o tronco tambem nao pode cair na agua)
    for (let k = 0; k < 9; k++) {
      const at = at0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.006;
      for (const side of [pref, -pref]) {
        const site = makeSite(track, at * L, side, sites.length);
        if (blocked(site.bx, site.bz) || site.circles.some((c) => T && T.contains(c.x, c.z) && T.waterAt(c.x, c.z))) continue;
        if (sites.some((o) => Math.abs(o.s - site.s) < 60)) continue;
        sites.push(site);
        return;
      }
    }
  });
  return sites;
}

function makeSite(track, s, side, id) {
  const p = track.pointAt(s), i = p.idx;
  const hw = track.HW[i], edge = hw + track.verge;
  const bx = p.x + p.nx * side * (edge + 4), bz = p.z + p.nz * side * (edge + 4), y = track.ELEV[i] || 0;
  // tronco: do pe da arvore atravessando a pista ate cobrir TRAP.cover da largura
  const d0 = side * (edge + 3), d1 = side * (edge - 2 * hw * TRAP.cover);
  const circles = [];
  const n2 = Math.max(2, Math.ceil(Math.abs(d1 - d0) / CIRCLE_GAP));
  for (let k = 0; k <= n2; k++) {
    const d = d0 + (d1 - d0) * (k / n2);
    circles.push({ x: p.x + p.nx * d, z: p.z + p.nz * d, r: CIRCLE_R, y, active: false, trap: true, log: true });
  }
  const trunk = { x: bx, z: bz, r: 1.0, y, active: true, trap: true }; // arvore em pe: o tronco e solido
  return { id, s, idx: i, side, bx, bz, y, trunk, len: Math.abs(d1 - d0) + 2, circles, state: 'idle', t: 0 };
}

function autoFracs(track) {
  const L = track.length, out = [];
  const bad = (f) => {
    const s = f * L;
    for (let ds = -30; ds <= 30; ds += 5) {
      const i = track.idxAt(s + ds);
      if (track.BRIDGE[i] || track.CH[i] || track.ELEV[i] > 0.4 || track.HW[i] < 7 || track.inTunnel?.({ idx: i, d: 0 })) return true;
    }
    for (const b of track.branches || []) if (s > b.sFrom - 40 && s < b.sTo + 40) return true;
    return f < 0.08 || f > 0.95; // longe da largada
  };
  for (const base of [0.18, 0.36, 0.52, 0.7, 0.86]) {
    for (let k = 0; k < 12; k++) {
      const f = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.012;
      if (!bad(f)) { out.push(+f.toFixed(3)); break; }
    }
  }
  return out;
}
