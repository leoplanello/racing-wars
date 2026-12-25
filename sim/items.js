// Caixas de item, minas, misseis e ondas Whomp.
import { ITEMS } from '../shared/protocol.js';
import { CAR, HULL, hullPos, impulseCar, hitCar } from './car.js';
import { orient } from './body.js';

// parametros gerais dos poderes (editaveis no F4). speedScale multiplica a velocidade de missil, onda whomp e morteiro
// caixas de rampa: medido com carro a ~37 u/s no labio das 4 rampas da Farm Jump (3,4 u): apice do voo ~18 u depois do labio, a ~6,4 u do chao
export const RAMP_BOX = { near: 15, ahead: 18, h: 6.4 };
export const POWER = { boxRadius: 2.3, boxRespawn: 6, mineRadius: 1.0, mineTouch: 0.4, mineReachY: 2.2, speedScale: 1 };
export const MISSILE = { speed: 90, life: 4, hit: 1.6, blast: 3.2 };
/** 1.1.2: raio unico de todas as explosoes (missil, mina, barril, posto, dinamite): quem esta dentro explode. */
export const BLAST = 7;
// rastro do nitro: segmentos de fogo que explodem quem passar (menos o dono)
// curto e colado no carro: ~0,3 s de fogo (uns 15 u a 52 u/s)
export const TRAIL = { gap: 0.8, life: 0.3, radius: 1.5, grace: 0.06, back: 1.5 };
// Whomp: forca exponencial com a distancia (curto alcance): F = push * exp(-d / lambda)
export const WHOMP = { radius: 30, speed: 55, push: 160, lambda: 8, lift: 14, liveFrac: 0.5, maxSpin: 1.8, sceneryRadius: 18 };

// canhao de gelo: morteiro (arco bem alto, tipo morteiro) que cai a distancia fixa e congela os carros da area.
// lob = altura do apogeu (u) acima do ponto mais alto; flight = tempo minimo de voo (s). A velocidade do carro
// congelado esta em CAR.iceKeep / CAR.iceDecel
export const ICE = { range: 45, flight: 0.02, radius: 13, time: 4, gravity: 200, lob: 14 };

// garra: dispara presa ao cabo; se pega um carro, arrasta ele pelo ar ate `behind` u ATRAS de quem atirou em `pull` s
export const CLAW = { range: 60, speed: 150, hit: 1.8, pull: 0.6, behind: 7, lift: 5, back: 2.2,
  // 1.1.2: pega tambem caixa, objeto solto, pessoa e bicho (alcance `grab`), leva no teto (`carry` acima do dono) e o segundo
  // toque arremessa para a frente. O que acerta um rival da tranco forte; a caixa arremessada vira poder para quem passar.
  // Sozinho: carro preso sai em `autoCar` s (ninguem fica muito tempo fora do jogo), o resto em `auto` s.
  grab: 2.8, carry: 2.7, throwSpeed: 40, throwUp: 8, gravity: 30, smash: 3.4, smashPow: 1.25, autoCar: 3, auto: 9, loot: 18 };
// laser: raio veloz que viaja a frente (um pouco mais lento que instantaneo); o primeiro carro atingido troca de lugar com quem atirou
export const LASER = { range: 140, speed: 190, width: 3, dy: 4, beam: 0.4 };

// oleo: poca larga atras do carro; quem passa roda por `slip` s. `grace` = tempo em que o proprio dono nao escorrega
export const OIL = { radius: 3.4, back: 4.5, life: 14, slip: 0.75, again: 0.9, grace: 1.5 };
// gigante: por `time` s o carro cresce (so o desenho; o casco e o mesmo) e esmaga (explode) quem estiver a menos de `reach` u do casco

export const CUP_BOX_DENSITY = { fast: 0, super: 1, war: 2 };

const wrapDelta = (d, L) => (d > L / 2 ? d - L : d < -L / 2 ? d + L : d);
const smooth = (k) => k * k * (3 - 2 * k);
/** Carro que pode ser preso pela garra ou trocado pelo laser. */
const grabbable = (c) => c.alive && !c.hooked && (c.state === 'run' || c.state === 'stun' || c.state === 'grid') && !c.locked;

/**
 * Move o carro para (x, y, z) com rumo h e mantem a volta coerente: o progresso anda pela distancia na pista (desenrolada,
 * no maximo meia volta), entao cruzar a linha de chegada nao ganha nem perde volta. Os pontos seguros antigos nao valem mais.
 */
export function relocate(car, track, x, y, z, h, hint = car.near ? car.near.idx : -1) {
  const oldS = car.near ? car.near.s : car.prevS;
  car.x = x; car.y = y; car.z = z; car.h = h;
  if (!car.near) car.near = track.newNear();
  // `hint` = indice da pista perto do destino: sem ele a busca e so no plano e, onde a estrada passa por cima dela mesma
  // (ponte sobre a espiral da montanha), pode cair no trecho de baixo
  track.nearest(x, z, hint, car.near);
  car.progress += wrapDelta(car.near.s - oldS, track.length);
  car.prevS = car.near.s;
  car.q = orient(h, 0, 0, car.q);
  car.pitch = car.roll = car.ox = car.oz = 0;
  car.safes = [];
  car.watchT = 0; car.watchP = car.progress;
}

/** Intensidade (0..1) do Whomp a uma distancia d do carro que o soltou. */
export function whompFactor(d) {
  return d > WHOMP.radius ? 0 : Math.exp(-d / WHOMP.lambda);
}

/** Menor distancia da borda de um circulo do casco do carro ate o ponto (x,z). */
export function hullDist(car, x, z) {
  let best = Infinity;
  for (let i = 0; i < HULL.length; i++) {
    const p = hullPos(car, i, HP);
    const d = Math.hypot(p.x - x, p.z - z) - CAR.circleR;
    if (d < best) best = d;
  }
  return best;
}
const HP = { x: 0, z: 0 };

/** Casco a casco: distancia minima entre as bordas dos circulos de dois carros. */
export function hullGap(a, b) {
  let best = Infinity;
  for (let i = 0; i < HULL.length; i++) {
    const p = hullPos(a, i, HP);
    const d = hullDist(b, p.x, p.z) - CAR.circleR;
    if (d < best) best = d;
  }
  return best;
}

/**
 * Distancia entre os circulos TRASEIROS do carro a e os circulos de b que estao ATRAS dele (a bomba so pega
 * quem encosta na traseira: lado a lado ou na frente nao conta).
 */
export function rearGap(a, b) {
  const ca = Math.cos(a.h), sa = Math.sin(a.h);
  let best = Infinity;
  for (let k = 0; k < HULL.length; k++) {
    const q = hullPos(b, k, HQ);
    if ((q.x - a.x) * ca + (q.z - a.z) * sa > -1.6) continue; // so circulos de b atras da traseira de a
    for (let i = 0; i < HULL.length; i++) {
      if (!HULL[i].rear) continue;
      const p = hullPos(a, i, HP);
      const d = Math.hypot(p.x - q.x, p.z - q.z) - 2 * CAR.circleR;
      if (d < best) best = d;
    }
  }
  return best;
}
const HQ = { x: 0, z: 0 };

export class Items {
  constructor(track, cup, rng) {
    this.track = track;
    this.cup = cup;
    this.rng = rng;
    this.boxes = [];
    this.mines = [];
    this.missiles = [];
    this.shocks = [];
    this.mortars = [];
    this.trails = [];
    this.claws = [];
    this.throws = []; // cargas da garra arremessadas (1.1.2)
    this.lasers = [];
    this.oils = [];
    this.lastTrail = new Map();
    this.nextId = 1;
    this.buildBoxes();
  }

  buildBoxes() {
    const dens = CUP_BOX_DENSITY[this.cup] ?? 1;
    this.boxes.length = 0;
    if (dens === 0) return;
    const groups = this.track.def.boxGroups || [];
    // War: 5 caixas espalhadas (2-1-2); Super: 3 caixas em V; grupos alternados na Super Cup
    const pattern = dens === 2
      ? [[-0.62, 0], [0.62, 0], [0, 4.5], [-0.34, 9], [0.34, 9]]
      : [[-0.5, 0], [0.5, 0], [0, 5]];
    // caixas avulsas (`def.boxes`: {x, z, h?} em coordenadas do mundo; h = altura extra: so quem esta no ar pega)
    const L = this.track.length, tr = this.track;
    const edgeAt = (i) => tr.HW[i] + tr.verge;
    const list = [];
    for (const bx of tr.def.boxes || []) {
      if (!bx.at) { list.push(bx); continue; }
      // posicao na pista: at = [fracao da volta, 'R'|'L'|deslocamento]; 'R'/'L' = beirada (borda menos `inset`)
      const pt = tr.pointAt(bx.at[0] * L);
      const o = bx.at[1] === 'R' ? edgeAt(pt.idx) - (bx.inset ?? 2) : bx.at[1] === 'L' ? -(edgeAt(pt.idx) - (bx.inset ?? 2)) : bx.at[1];
      list.push({ ...bx, x: pt.x + pt.nx * o, z: pt.z + pt.nz * o });
    }
    // fileiras de caixas na beirada: {from, to, every, side: 'R'|'L', inset}
    for (const r of tr.def.boxRows || []) {
      const a = r.from * L, b = (r.to <= r.from ? r.to + 1 : r.to) * L;
      for (let q = a; q < b; q += r.every) {
        const pt = tr.pointAt(q);
        const o = (r.side === 'L' ? -1 : 1) * (edgeAt(pt.idx) - (r.inset ?? 2));
        list.push({ x: pt.x + pt.nx * o, z: pt.z + pt.nz * o });
      }
    }
    for (const bx of list) {
      const nr = this.track.nearest(bx.x, bx.z, -1, this.track.newNear());
      // `y` (opcional) = altura absoluta da caixa (pistas de mapa); sem ela vale a altura da pista em `s`
      const gy = bx.y !== undefined ? bx.y - (bx.h ?? 0) : bx.h ? this.track.elevAt(nr.s) : 0;
      this.boxes.push({ x: bx.x, z: bx.z, active: true, timer: 0, s: nr.s, h: bx.h ?? 0, gy, fixed: true, y: bx.y });
    }
    // grupo em cima de uma rampa de salto (labio a menos de RAMP_BOX.near): as caixas flutuam no meio do voo, pegas no ar
    const lips = (tr.def.hills || []).filter((h) => h.fall === 0).map((h) => h.to * L);
    groups.forEach((frac, gi) => {
      if (dens === 1 && gi % 2 === 1) return;
      let s = frac * this.track.length, h = 0;
      const lip = lips.find((q) => Math.abs(((s - q + L / 2) % L + L) % L - L / 2) < RAMP_BOX.near);
      if (lip !== undefined) { s = lip + RAMP_BOX.ahead; h = RAMP_BOX.h; }
      const hw = this.track.halfWidth;
      for (const [o, ds] of pattern) {
        const p = this.track.pointAt(s + ds);
        this.boxes.push({ x: p.x + p.nx * hw * o, z: p.z + p.nz * hw * o, active: true, timer: 0, s: s + ds, h, gy: h ? this.track.elevAt(s + ds) : 0 });
      }
    });
  }

  reset() {
    for (const b of this.boxes) { b.active = true; b.timer = 0; }
    this.mines.length = 0;
    this.missiles.length = 0;
    this.shocks.length = 0;
    this.mortars.length = 0;
    this.trails.length = 0;
    this.claws.length = 0;
    this.throws = [];
    this.lasers.length = 0;
    this.oils.length = 0;
    this.lastTrail.clear();
  }

  randomItem() {
    return ITEMS[Math.floor(this.rng() * ITEMS.length)];
  }

  update(dt, game) {
    const { cars, events } = game;
    // caixas
    for (const b of this.boxes) {
      if (!b.active) {
        b.timer -= dt;
        if (b.timer <= 0) b.active = true;
        continue;
      }
      for (const c of cars) {
        if (!c.alive || c.state === 'falling' || c.item) continue;
        if (b.h && (!c.air || Math.abs(c.y - (b.gy + b.h)) > 3)) continue; // caixa suspensa: so no ar, na altura do salto
        const dx = c.x - b.x, dz = c.z - b.z;
        if (dx * dx + dz * dz < POWER.boxRadius * POWER.boxRadius) {
          c.item = this.randomItem();
          b.active = false;
          b.timer = POWER.boxRespawn;
          events.push({ type: 'pickup', car: c.id, item: c.item, x: b.x, z: b.z });
          break;
        }
      }
    }
    // minas
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      m.age += dt;
      for (const c of cars) {
        if (!c.alive || c.state === 'falling') continue;
        if (c.id === m.owner && !m.armed) { // a mina nasce no carro: o dono so a aciona depois de sair de cima dela
          if (hullDist(c, m.x, m.z) > POWER.mineRadius + 0.3) m.armed = true;
          continue;
        }
        if (Math.abs(c.y - m.y) > POWER.mineReachY) continue; // mina no ar: so pega quem passa na mesma altura
        if (hullDist(c, m.x, m.z) < POWER.mineRadius) {
          this.explode(game, m.x, m.z, 'mine', 2.6, m.owner, c);
          this.mines.splice(i, 1);
          break;
        }
      }
    }
    // misseis
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.age += dt;
      // sempre em linha reta; so avisa (alarme) quem esta na linha de tiro
      m.alarm -= dt;
      if (m.alarm <= 0) {
        const mx = Math.cos(m.h), mz = Math.sin(m.h);
        for (const t of cars) {
          if (!t.alive || t.id === m.owner) continue;
          const dx = t.x - m.x, dz = t.z - m.z;
          const ahead = dx * mx + dz * mz, lat = -dx * mz + dz * mx;
          if (ahead > 0 && ahead < 36 && Math.abs(lat) < 3.2) { m.alarm = 0.26; events.push({ type: 'alarm', car: t.id }); break; }
        }
      }
      m.x += Math.cos(m.h) * MISSILE.speed * POWER.speedScale * dt;
      m.z += Math.sin(m.h) * MISSILE.speed * POWER.speedScale * dt;
      let boom = m.age > MISSILE.life;
      let hit = null;
      if (!boom) {
        for (const c of cars) {
          if (!c.alive || c.state === 'falling') continue;
          if (c.id === m.owner && m.age < 0.5) continue;
          const dx = c.x - m.x, dz = c.z - m.z;
          if (dx * dx + dz * dz < (MISSILE.hit + CAR.radius) ** 2) { hit = c; boom = true; break; }
        }
      }
      if (!boom && this.track.scenery) {
        // o missil arrebenta em arvore/pedra/casa e quebra cercas no caminho
        m.fx = (m.fx || 0) - dt;
        if (m.fx <= 0) { m.fx = 0.05; events.push({ type: 'blast', x: m.x, z: m.z, radius: 2.2, kind: 'missileFly' }); }
        for (const o of this.track.scenery.query(m.x, m.z, 4, this._sq || (this._sq = []))) {
          if (Math.hypot(o.x - m.x, o.z - m.z) < o.r + 0.6) { boom = true; break; }
        }
      }
      if (!boom) {
        m.near = this.track.nearest(m.x, m.z, m.near ? m.near.idx : -1, m.near || this.track.newNear());
        if (Math.abs(m.near.d) > this.track.edgeAt(m.near.idx)) boom = true;
      }
      if (boom) {
        this.explode(game, m.x, m.z, 'missile', 3.2, m.owner, hit);
        this.missiles.splice(i, 1);
      }
    }
    // morteiros de gelo: voo balistico; ao tocar o chao congelam quem estiver na area
    for (let i = this.mortars.length - 1; i >= 0; i--) {
      const m = this.mortars[i];
      const kd = dt * POWER.speedScale; // tempo do morteiro escala por inteiro: o arco e o alcance nao mudam
      m.age += kd;
      m.vy -= ICE.gravity * kd;
      m.x += m.vx * kd; m.y += m.vy * kd; m.z += m.vz * kd;
      const gy = this.track.groundAt(m.x, m.z, m.hint, this._gp || (this._gp = { y: 0, nx: 0, ny: 1, nz: 0 })).y;
      if (this.track._gn) m.hint = this.track._gn.idx;
      if (m.age > 0.25 && (m.y <= gy || m.age > m.T + 1)) {
        this.mortars.splice(i, 1);
        this.iceBurst(game, m.x, Math.max(gy, 0), m.z, m.owner);
      }
    }
    this.updateClaws(dt, game);
    this.updateCargo(dt, game);
    this.updateLasers(dt, game);
    this.updateOil(dt, game);
    // rastro do nitro: quem aciona deixa fogo no chao; outros carros que cruzarem explodem
    for (const c of cars) {
      if (!c.alive || c.state === 'falling' || !(c.boost > 0)) continue;
      const last = this.trails.length ? this.lastTrail.get(c.id) : null;
      const bx = c.x - Math.cos(c.h) * TRAIL.back, bz = c.z - Math.sin(c.h) * TRAIL.back;
      if (!last || Math.hypot(bx - last.x, bz - last.z) >= TRAIL.gap) {
        const seg = { x: bx, z: bz, owner: c.id, age: 0 };
        this.trails.push(seg);
        this.lastTrail.set(c.id, seg);
      }
    }
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const t = this.trails[i];
      t.age += dt;
      if (t.age > TRAIL.life) { this.trails.splice(i, 1); continue; }
      if (t.age < TRAIL.grace) continue; // o fogo nasce atras do dono: da tempo dele se afastar
      for (const c of cars) {
        if (!c.alive || c.state === 'falling' || c.id === t.owner) continue;
        const dx = c.x - t.x, dz = c.z - t.z, rr = TRAIL.radius + 1.0;
        if (dx * dx + dz * dz < rr * rr) { game.explodeCar(c, 'trail', t.owner, t.x, t.z); }
      }
    }
    // ondas whomp (magneticas)
    for (let i = this.shocks.length - 1; i >= 0; i--) {
      const s = this.shocks[i];
      s.r += WHOMP.speed * POWER.speedScale * dt;
      // a onda derruba arvores/pedras e quebra cercas ate WHOMP.sceneryRadius
      if (s.r <= WHOMP.sceneryRadius) this.blastWorld(game, s.x, s.z, s.r, 'whomp');
      for (const c of game.solids) { // carros e carcacas, inclusive as de rodadas passadas
        if (!(c.alive || c.state === 'wreck') || c.state === 'falling' || c.id === s.owner || s.hit.has(c.id)) continue;
        const dx = c.x - s.x, dz = c.z - s.z;
        const d = Math.hypot(dx, dz);
        if (d > s.r || d > WHOMP.radius) continue;
        s.hit.add(c.id);
        const e = whompFactor(d);
        const k = WHOMP.push * e;
        if (k < 0.8) continue;
        const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0;
        if (c.state === 'run' || c.state === 'grid') {
          // carro vivo: empurrao e um pulinho, mantendo o rumo (so um leve giro, limitado)
          c.vx += nx * k * WHOMP.liveFrac;
          c.vz += nz * k * WHOMP.liveFrac;
          const side = nx * Math.sin(c.h) - nz * Math.cos(c.h);
          c.w = Math.max(-WHOMP.maxSpin, Math.min(WHOMP.maxSpin, c.w + side * k * 0.03));
          c.vy = Math.max(c.vy, WHOMP.lift * 0.6 * e);
          c.y += 0.02;
          c.air = true;
          c.destab = Math.max(c.destab, 0.3 * e);
        } else {
          // carcaca/carro ja capotado: impulso fisico completo, aplicado um pouco abaixo do centro de massa
          impulseCar(c, nx * k * 0.5, WHOMP.lift * e * 0.9, nz * k * 0.5, -nx * 0.9, -0.7, -nz * 0.9, c.state === 'wreck' ? CAR.wreckMass * 0.5 : 1);
          c.asleep = false;
        }
        events.push({ type: 'whompHit', car: c.id, by: s.owner, force: e });
      }
      if (s.r >= WHOMP.radius) this.shocks.splice(i, 1);
    }
  }

  /**
   * Garras: 'fly' (vai reta presa ao cabo), 'pull' (prendeu um carro e o arrasta pelo ar ate a frente do dono),
   * 'back' (errou: o cabo recolhe a garra vazia). O alvo preso (`hooked`) fica sem controle e sem fisica propria.
   */
  updateClaws(dt, game) {
    const tr = this.track;
    for (let i = this.claws.length - 1; i >= 0; i--) {
      const k = this.claws[i];
      const o = game.carById(k.owner);
      k.age += dt;
      const tgt = k.target >= 0 ? game.carById(k.target) : null;
      // dono morreu: o cabo solta (o alvo cai onde esta e volta a dirigir)
      if (!o || !o.alive || o.state === 'falling' || o.state === 'wreck') {
        if (tgt) this.releaseClaw(k, tgt, game, false);
        if (k.cargo) this.dropCargo(k.cargo, k.x, k.y, k.z, 0, 0, game, k.owner);
        this.claws.splice(i, 1);
        continue;
      }
      if (k.phase === 'fly') {
        const step = CLAW.speed * POWER.speedScale * dt;
        k.x += Math.cos(k.h) * step;
        k.z += Math.sin(k.h) * step;
        k.dist += step;
        k.near = tr.nearest(k.x, k.z, k.near ? k.near.idx : -1, k.near || tr.newNear());
        k.y = tr.groundAt(k.x, k.z, k.near.idx, this._cg || (this._cg = { y: 0, nx: 0, ny: 1, nz: 0 })).y + 1.6;
        let hit = null;
        for (const c of game.cars) {
          if (c.id === k.owner || !grabbable(c) || c.freeze > 0 || Math.abs(c.y - k.y) > 3.2) continue;
          if (hullDist(c, k.x, k.z) < CLAW.hit) { hit = c; break; }
        }
        if (hit) {
          k.phase = 'pull'; k.target = hit.id; k.t = 0;
          k.sx = hit.x; k.sy = hit.y; k.sz = hit.z; k.sh = hit.h;
          hit.hooked = true; hit.boost = 0; hit.stun = 0; hit.revIn = false;
          game.events.push({ type: 'clawHit', car: k.owner, target: hit.id, x: hit.x, y: hit.y, z: hit.z });
          continue;
        }
        const got = this.clawGrab(k, game);
        if (got) {
          k.phase = 'pull'; k.cargo = got; k.t = 0; k.sx = k.x; k.sy = k.y; k.sz = k.z;
          game.events.push({ type: 'clawHit', car: k.owner, target: -1, what: got.kind, prop: got.prop, idx: got.idx, critter: got.critter, x: k.x, y: k.y, z: k.z });
          continue;
        }
        let miss = k.dist > CLAW.range;
        if (!miss && tr.scenery) for (const s of tr.scenery.query(k.x, k.z, 4, this._sq || (this._sq = []))) if (Math.hypot(s.x - k.x, s.z - k.z) < s.r + 0.4) { miss = true; break; }
        if (!miss && tr.edgeAt && Math.abs(k.near.d) > tr.edgeAt(k.near.idx) + 6) miss = true;
        if (miss) { k.phase = 'back'; game.events.push({ type: 'clawMiss', car: k.owner, x: k.x, y: k.y, z: k.z }); }
      } else if (k.phase === 'back') {
        const dx = o.x - k.x, dz = o.z - k.z, d = Math.hypot(dx, dz);
        const step = CLAW.speed * CLAW.back * dt;
        if (d <= step + 1.5) { this.claws.splice(i, 1); continue; }
        k.x += (dx / d) * step; k.z += (dz / d) * step; k.y += (o.y + 2.4 - k.y) * Math.min(1, dt * 8);
      } else if (k.cargo) {
        // pull de caixa, objeto, pessoa ou bicho: o cabo traz ate o teto do dono
        k.t = Math.min(1, k.t + dt / CLAW.pull);
        const e = smooth(k.t);
        k.x = k.sx + (o.x - k.sx) * e; k.z = k.sz + (o.z - k.sz) * e;
        k.y = k.sy + (o.y + CLAW.carry - k.sy) * e + Math.sin(Math.PI * k.t) * CLAW.lift;
        if (k.t >= 1) {
          o.cargo = { ...k.cargo, t: 0 };
          game.events.push({ type: 'clawLoad', car: o.id, what: k.cargo.kind });
          this.claws.splice(i, 1);
        }
      } else {
        // pull: o alvo voa num arco do lugar dele ate o teto do dono (destino recalculado a cada passo: o dono continua andando)
        if (!tgt || !tgt.alive || tgt.state === 'falling' || tgt.state === 'wreck') {
          if (tgt) tgt.hooked = false;
          k.phase = 'back'; k.target = -1;
          continue;
        }
        k.t = Math.min(1, k.t + dt / CLAW.pull);
        const dst = this._roof || (this._roof = { x: 0, y: 0, z: 0 });
        dst.x = o.x; dst.y = o.y + CLAW.carry; dst.z = o.z;
        const e = smooth(k.t);
        const nx = k.sx + (dst.x - k.sx) * e, nz = k.sz + (dst.z - k.sz) * e;
        const ny = k.sy + (dst.y - k.sy) * e + Math.sin(Math.PI * k.t) * CLAW.lift;
        tgt.vx = o.vx; tgt.vz = o.vz; tgt.vy = 0; // velocidade do dono, nao a do cabo: se explodir ou soltar no meio, nao sai voando
        relocate(tgt, tr, nx, ny, nz, k.sh + wrapDelta(o.h - k.sh, Math.PI * 2) * e); // passo pequeno: a dica do proprio alvo vale
        tgt.air = true; tgt.grounded = false;
        k.x = nx; k.y = ny + 1.2; k.z = nz;
        if (k.t >= 1) {
          o.cargo = { kind: 'car', id: tgt.id, t: 0 }; // fica preso no teto ate o arremesso
          game.events.push({ type: 'clawLoad', car: o.id, what: 'car', target: tgt.id });
          this.claws.splice(i, 1);
        }
      }
    }
  }

  /**
   * Onde a garra larga o alvo: `CLAW.behind` u atras do dono, no rumo dele. Se o ponto cai fora da estrada, num abismo,
   * na agua, em cenario ou em cima de outro carro, vale a linha da pista atras do dono (mantendo a faixa dele).
   */
  clawDest(o, tgt, game) {
    const tr = this.track, out = this._cd || (this._cd = { x: 0, y: 0, z: 0 });
    const n = this._cn || (this._cn = tr.newNear());
    const gp = this._cgp || (this._cgp = { y: 0, nx: 0, ny: 1, nz: 0 });
    const ok = (x, z) => {
      tr.nearest(x, z, o.near ? o.near.idx : -1, n);
      if (tr.edgeAt && Math.abs(n.d) > tr.edgeAt(n.idx) - 1.5) return false;
      if ((tr.hasChasm && tr.chasmAt(n)) || (tr.inWater && tr.inWater(n)) || tr.terrain?.waterAt(x, z)) return false;
      if (tr.scenery && tr.scenery.query(x, z, 4, this._sq || (this._sq = [])).some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 2.2)) return false;
      if (game.cars.some((c) => c !== o && c !== tgt && c.alive && Math.hypot(c.x - x, c.z - z) < 4.5)) return false;
      return game.groundOk(x, z, o.y);
    };
    let x = o.x - Math.cos(o.h) * CLAW.behind, z = o.z - Math.sin(o.h) * CLAW.behind;
    if (!ok(x, z)) {
      const lane = o.near ? Math.max(-4, Math.min(4, o.near.d)) : 0;
      for (const behind of [CLAW.behind, CLAW.behind + 5, CLAW.behind + 10, CLAW.behind + 16]) {
        const p = tr.pointAt(o.progress - behind);
        x = p.x + p.nx * lane; z = p.z + p.nz * lane;
        if (ok(x, z)) break;
      }
    }
    out.x = x; out.z = z;
    out.y = tr.groundAt(x, z, n.idx, gp).y;
    if (tr.map) out.y = Math.max(out.y, o.y); // pistas de mapa: o chao do ponto pode ser outro andar
    return out;
  }

  /**
   * 1.1.2: o que a garra pega alem de carro, no alcance `CLAW.grab`: caixa de poder no chao, objeto solto do cenario (cone,
   * placa, barril, feno...; o barril de combustivel explode onde cair) e, so na TV, pessoa ou bicho (`game.critterAt`, a
   * simulacao guarda so o numero). Nada encontrado: null.
   */
  clawGrab(k, game) {
    for (const b of this.boxes) {
      if (!b.active || b.h || Math.hypot(b.x - k.x, b.z - k.z) > CLAW.grab) continue;
      b.active = false; b.timer = POWER.boxRespawn;
      return { kind: 'box' };
    }
    const sc = this.track.scenery;
    if (sc) for (const s of sc.query(k.x, k.z, CLAW.grab + 2, this._sq || (this._sq = []))) {
      const beh = s.beh;
      if (!beh || !(beh.knock || beh.explosive) || beh.immune || beh.solid || s.ref.lit || Math.hypot(s.x - k.x, s.z - k.z) > CLAW.grab + s.r) continue;
      s.dead = s.ref.dead = true;
      return { kind: 'prop', prop: s.kind, idx: s.idx, boom: !!beh.explosive };
    }
    const cr = game.critterAt?.(k.x, k.z, CLAW.grab + 1.5);
    if (cr) return { kind: 'critter', critter: cr.id, person: cr.person };
    return null;
  }

  /** Carga no teto: segue o dono, sai sozinha depois de um tempo; bots arremessam quando ha um rival a frente. */
  updateCargo(dt, game) {
    for (const o of game.cars) {
      const g = o.cargo;
      if (!g) continue;
      const tgt = g.kind === 'car' ? game.carById(g.id) : null;
      if (!o.alive || o.state === 'falling' || o.state === 'wreck' || (g.kind === 'car' && (!tgt || !tgt.alive || tgt.state === 'falling' || tgt.state === 'wreck'))) {
        o.cargo = null;
        if (tgt) { tgt.hooked = false; tgt.vx = o.vx * 0.5; tgt.vz = o.vz * 0.5; }
        else if (g.kind !== 'car') this.dropCargo(g, o.x, o.y + CLAW.carry, o.z, o.vx * 0.5, o.vz * 0.5, game, o.id);
        continue;
      }
      g.t += dt;
      if (tgt) {
        tgt.vx = o.vx; tgt.vz = o.vz; tgt.vy = 0;
        relocate(tgt, this.track, o.x, o.y + CLAW.carry, o.z, o.h, o.near ? o.near.idx : -1);
        tgt.air = true; tgt.grounded = false;
      }
      const fx = Math.cos(o.h), fz = Math.sin(o.h);
      const aim = o.isBot && g.t > 0.8 && game.cars.some((c) => c !== o && c !== tgt && c.alive && (() => { const dx = c.x - o.x, dz = c.z - o.z, ah = dx * fx + dz * fz; return ah > 8 && ah < 45 && Math.abs(dx * fz - dz * fx) < 5; })());
      if (aim || g.t > (g.kind === 'car' ? CLAW.autoCar : CLAW.auto)) this.throwCargo(o, game);
    }
    this.updateThrows(dt, game);
  }

  /** Segundo toque: arremessa a carga para a frente, por cima do capo, na velocidade do dono mais `throwSpeed`. */
  throwCargo(o, game) {
    const g = o.cargo;
    if (!g) return false;
    o.cargo = null;
    const fx = Math.cos(o.h), fz = Math.sin(o.h);
    const vx = o.vx + fx * CLAW.throwSpeed, vz = o.vz + fz * CLAW.throwSpeed;
    const x = o.x + fx * 2.5, y = o.y + CLAW.carry + 0.4, z = o.z + fz * 2.5;
    game.events.push({ type: 'clawThrow', car: o.id, what: g.kind, critter: g.critter, target: g.id ?? -1, x, y, z, vx, vy: CLAW.throwUp, vz });
    if (g.kind === 'car') {
      const tgt = game.carById(g.id);
      if (!tgt) return true;
      tgt.hooked = false;
      relocate(tgt, this.track, x, y, z, o.h, o.near ? o.near.idx : -1);
      tgt.vx = vx; tgt.vz = vz; tgt.vy = CLAW.throwUp; tgt.air = true; tgt.grounded = false;
      tgt.destab = Math.max(tgt.destab || 0, 0.6);
      this.throws.push({ kind: 'car', id: tgt.id, owner: o.id, age: 0 });
      return true;
    }
    this.throws.push({ ...g, owner: o.id, age: 0, x, y, z, vx, vy: CLAW.throwUp, vz });
    return true;
  }

  /** Larga a carga sem arremesso (dono morreu): cai no chao onde esta. */
  dropCargo(g, x, y, z, vx, vz, game, owner) {
    this.throws.push({ ...g, owner, age: 0, x, y, z, vx, vy: 0, vz });
  }

  /** Carga em voo: acerta rival (tranco forte), cai no chao (caixa vira poder no chao; barril explode). */
  updateThrows(dt, game) {
    const tr = this.track, gp = this._tg || (this._tg = { y: 0, nx: 0, ny: 1, nz: 0 });
    for (let i = this.throws.length - 1; i >= 0; i--) {
      const p = this.throws[i];
      p.age += dt;
      if (p.kind === 'car') { // o proprio carro voa pela fisica; aqui so vale o tranco em quem ele acertar
        const t = game.carById(p.id);
        if (!t || !t.alive || p.age > 1.6) { this.throws.splice(i, 1); continue; }
        for (const c of game.cars) {
          if (c === t || c.id === p.owner || !c.alive || c.state === 'falling' || Math.abs(c.y - t.y) > 3) continue;
          if (Math.hypot(c.x - t.x, c.z - t.z) < CLAW.smash) {
            hitCar(c, CLAW.smashPow, (c.x - t.x) * Math.sin(t.h) - (c.z - t.z) * Math.cos(t.h) > 0 ? -1 : 1);
            game.events.push({ type: 'clawSmash', car: p.owner, target: c.id, x: c.x, y: c.y, z: c.z });
            this.throws.splice(i, 1);
            break;
          }
        }
        continue;
      }
      if (p.loot) { // caixa no chao: o primeiro sem poder que passar leva (o dono so depois de 1 s)
        if (p.age > CLAW.loot) { this.throws.splice(i, 1); game.events.push({ type: 'lootGone', x: p.x, z: p.z }); continue; }
        for (const c of game.cars) {
          if (!c.alive || c.item || c.state === 'falling' || (c.id === p.owner && p.age < 1) || Math.hypot(c.x - p.x, c.z - p.z) > POWER.boxRadius) continue;
          c.item = this.randomItem();
          game.events.push({ type: 'pickup', car: c.id, item: c.item, x: p.x, z: p.z });
          this.throws.splice(i, 1);
          break;
        }
        continue;
      }
      p.vy -= CLAW.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      let hit = null;
      for (const c of game.cars) {
        if (c.id === p.owner || !c.alive || c.state === 'falling' || Math.abs(c.y + 0.8 - p.y) > 2.5) continue;
        if (Math.hypot(c.x - p.x, c.z - p.z) < CLAW.smash) { hit = c; break; }
      }
      const near = p.near = tr.nearest(p.x, p.z, p.near ? p.near.idx : -1, p.near || tr.newNear());
      const gy = tr.groundAt(p.x, p.z, near.idx, gp).y;
      if (!hit && p.y > gy + 0.3 && p.age < 6) continue;
      if (hit) {
        hitCar(hit, CLAW.smashPow, (hit.x - p.x) * p.vz - (hit.z - p.z) * p.vx > 0 ? -1 : 1);
        game.events.push({ type: 'clawSmash', car: p.owner, target: hit.id, what: p.kind, x: hit.x, y: hit.y, z: hit.z });
      }
      p.y = Math.max(p.y, gy);
      if (p.boom) { this.throws.splice(i, 1); this.explode(game, p.x, p.z, 'barrel', 1, -1, hit); continue; }
      game.events.push({ type: 'throwLand', what: p.kind, prop: p.prop, critter: p.critter, x: p.x, y: p.y, z: p.z, vx: p.vx * 0.5, vz: p.vz * 0.5 });
      if (p.kind === 'box') { p.loot = true; p.age = 0; p.y = gy; continue; }
      this.throws.splice(i, 1);
    }
  }

  /** Solta o carro preso. `landed` = chegou ao destino: pousa no rumo e na velocidade do dono. */
  releaseClaw(k, tgt, game, landed, dst) {
    tgt.hooked = false;
    if (!landed) { tgt.vx *= 0.3; tgt.vz *= 0.3; return; }
    const o = game.carById(k.owner);
    relocate(tgt, this.track, dst.x, dst.y + 0.15, dst.z, o.h, o.near ? o.near.idx : -1);
    tgt.vx = o.vx * 0.95; tgt.vz = o.vz * 0.95; tgt.vy = -1;
    tgt.w = 0; tgt.air = true;
    tgt.destab = Math.max(tgt.destab || 0, 0.4);
    game.events.push({ type: 'clawDrop', car: k.owner, target: tgt.id, x: tgt.x, y: tgt.y, z: tgt.z });
  }

  /** Pocas de oleo: quem encosta perde a aderencia e roda. Gigante passa por cima. */
  updateOil(dt, game) {
    for (const c of game.cars) if (c.oil > -OIL.again) c.oil -= dt; // negativo = folga antes de poder escorregar de novo
    for (let i = this.oils.length - 1; i >= 0; i--) {
      const o = this.oils[i];
      o.age += dt;
      if (o.age > OIL.life) { this.oils.splice(i, 1); continue; }
      for (const c of game.cars) {
        if (!c.alive || c.state !== 'run' || c.air || c.hooked || c.freeze > 0 || c.oil > -OIL.again) continue;
        if (c.id === o.owner && o.age < OIL.grace) continue;
        if (Math.abs(c.y - o.y) > 2 || Math.hypot(c.x - o.x, c.z - o.z) > OIL.radius) continue;
        c.oil = OIL.slip;
        c.boost = 0;
        c.oilDir = c.w < 0 || (c.w === 0 && c.id % 2) ? -1 : 1;
        game.events.push({ type: 'oilSlip', car: c.id, x: c.x, y: c.y, z: c.z });
      }
    }
  }

  /** Laser: dispara um raio viajante; o primeiro carro atingido troca de lugar com quem atirou. */
  fireLaser(car) {
    const fx = Math.cos(car.h), fz = Math.sin(car.h);
    const y0 = car.y + 2.6;
    this.lasers.push({
      id: this.nextId++, owner: car.id,
      x0: car.x + fx * 1.5, y0, z0: car.z + fz * 1.5,
      x: car.x + fx * 1.5, y: y0, z: car.z + fz * 1.5,
      fx, fz, h: car.h, dist: 0, age: 0,
    });
  }

  /** Avanca os raios de laser ativos; ao acertar um carro, troca os dois de lugar. */
  updateLasers(dt, game) {
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.age += dt;
      const o = game.carById(l.owner);
      const step = LASER.speed * POWER.speedScale * dt;
      const px = l.x, pz = l.z;
      l.x += l.fx * step; l.z += l.fz * step; l.dist += step;
      let hit = null, bestT = Infinity;
      if (o && grabbable(o)) {
        for (const c of game.cars) {
          if (c.id === l.owner || !grabbable(c) || Math.abs(c.y - o.y) > LASER.dy) continue;
          const dx = c.x - px, dz = c.z - pz;
          const along = dx * l.fx + dz * l.fz;
          if (along < -2 || along > step + 2) continue;
          const lat = Math.abs(-dx * l.fz + dz * l.fx);
          if (lat < LASER.width && along < bestT) { hit = c; bestT = along; }
        }
      }
      if (hit) {
        game.events.push({ type: 'laser', car: l.owner, hit: hit.id, x0: l.x0, y0: l.y0, z0: l.z0, x1: hit.x, y1: hit.y + 1.4, z1: hit.z });
        this.swapCars(o, hit);
        game.events.push({ type: 'laserSwap', car: o.id, target: hit.id, ax: o.x, ay: o.y, az: o.z, bx: hit.x, by: hit.y, bz: hit.z });
        this.lasers.splice(i, 1);
      } else if (l.dist >= LASER.range) {
        game.events.push({ type: 'laser', car: l.owner, hit: -1, x0: l.x0, y0: l.y0, z0: l.z0, x1: l.x, y1: l.y, z1: l.z });
        this.lasers.splice(i, 1);
      }
    }
  }

  /** Troca o lugar de dois carros: posicao, altura, rumo, velocidade e estado de voo. O progresso segue o lugar. */
  swapCars(a, b) {
    const K = ['vx', 'vz', 'vy', 'w', 'air', 'grounded', 'upY'];
    const sa = { x: a.x, y: a.y, z: a.z, h: a.h, i: a.near ? a.near.idx : -1 }, sb = { x: b.x, y: b.y, z: b.z, h: b.h, i: b.near ? b.near.idx : -1 };
    for (const k of K) { const t = a[k]; a[k] = b[k]; b[k] = t; }
    relocate(a, this.track, sb.x, sb.y, sb.z, sb.h, sb.i);
    relocate(b, this.track, sa.x, sa.y, sa.z, sa.h, sa.i);
  }

  /** Poder que acerta o mundo: destroi arvores/pedras no raio e avisa o render (cercas quebram, cenario some). */
  blastWorld(game, x, z, radius, kind) {
    game.events.push({ type: 'blast', x, z, radius, kind });
    const sc = this.track.scenery;
    if (!sc) return;
    for (const h of sc.blast(x, z, radius)) game.events.push({ type: 'sceneryHit', kind: h.kind, idx: h.idx, x: h.x, z: h.z, h: h.h, from: kind });
  }

  /** Explosao de mina/missil: o carro atingido (e vizinhos no raio) EXPLODE e vira carcaca. */
  explode(game, x, z, kind, power, owner, direct) {
    const radius = BLAST;
    this.blastWorld(game, x, z, radius, kind);
    game.traps?.blast(x, z, game, owner); // explosao perto de uma arvore derruba ela
    let any = false;
    for (const c of game.cars) {
      if (!c.alive || c.state === 'falling') continue;
      if (c === direct || (c.id !== owner && Math.hypot(c.x - x, c.z - z) < radius)) {
        game.explodeCar(c, kind, owner, x, z);
        any = true;
      }
    }
    if (!any) game.events.push({ type: 'explode', kind, x, z, owner, car: -1 });
  }

  /** Impacto do gelo: congela (menos o dono) os carros no raio; mais perto, mais tempo. */
  iceBurst(game, x, y, z, owner) {
    game.events.push({ type: 'iceBurst', x, y, z, owner, radius: ICE.radius });
    game.events.push({ type: 'blast', x, z, radius: ICE.radius, kind: 'ice' });
    const sc = this.track.scenery;
    if (sc) for (const h of sc.freeze(x, z, ICE.radius)) game.events.push({ type: 'sceneryFreeze', kind: h.kind, idx: h.idx, x: h.x, z: h.z });
    for (const c of game.cars) {
      if (!c.alive || c.state === 'falling' || c.id === owner) continue;
      const d = Math.hypot(c.x - x, c.z - z);
      if (d > ICE.radius || Math.abs(c.y - y) > 4) continue;
      game.freezeCar(c, ICE.time * (1 - 0.35 * (d / ICE.radius)));
    }
  }

  /** Usa o item guardado pelo carro. Retorna o tipo usado ou null. */
  use(car, game) {
    if (!car.item || !car.alive || car.locked || car.hooked || car.state === 'falling' || car.state === 'stun' || car.freeze > 0) return null;
    const item = car.item;
    car.item = null;
    const fx = Math.cos(car.h), fz = Math.sin(car.h);
    if (item === 'nitro') {
      car.boost = 2;
    } else if (item === 'mine') {
      // alguem encostado na TRASEIRA do carro com a bomba: ela explode nele na hora
      let touched = false;
      for (const o of game.cars) {
        if (o === car || !o.alive || o.state === 'falling' || Math.abs(o.y - car.y) > 2) continue;
        if (rearGap(car, o) < POWER.mineTouch) { this.explode(game, o.x, o.z, 'mine', 2.6, car.id, o); touched = true; }
      }
      // fica parada exatamente onde foi ativada, inclusive no ar
      if (!touched) this.mines.push({ x: car.x, y: car.y, z: car.z, owner: car.id, age: 0 });
    } else if (item === 'missile') {
      this.missiles.push({
        id: this.nextId++, x: car.x + fx * 2.6, z: car.z + fz * 2.6, h: car.h,
        owner: car.id, age: 0, alarm: 0, near: null,
      });
    } else if (item === 'ice') {
      // morteiro: sobe ate `lob` acima do ponto mais alto (saida ou alvo) e despenca no alvo; flight = tempo minimo
      const sx = car.x + fx * 1.5, sz = car.z + fz * 1.5, sy = car.y + 1.8, g = ICE.gravity;
      const tx = car.x + fx * ICE.range, tz = car.z + fz * ICE.range;
      const ty = this.track.groundAt(tx, tz, -1, { y: 0, nx: 0, ny: 1, nz: 0 }).y;
      const rise = Math.max(ICE.lob, 0.5) + Math.max(0, ty - sy);
      let vy = Math.sqrt(2 * g * rise);
      let T = vy / g + Math.sqrt(Math.max(0, 2 * (sy + rise - ty) / g));
      if (T < ICE.flight) { T = ICE.flight; vy = (ty - sy + 0.5 * g * T * T) / T; }
      this.mortars.push({
        id: this.nextId++, x: sx, y: sy, z: sz, vx: (tx - sx) / T, vz: (tz - sz) / T,
        vy, T, tx, ty, tz, owner: car.id, age: 0, hint: -1,
      });
    } else if (item === 'whomp') {
      this.shocks.push({ x: car.x, z: car.z, r: 0, owner: car.id, hit: new Set() });
    } else if (item === 'claw') {
      const near = this.track.newNear();
      if (car.near) Object.assign(near, car.near); // a garra parte do trecho do dono (nao do trecho de baixo num cruzamento)
      this.claws.push({ id: this.nextId++, owner: car.id, x: car.x + fx * 1.2, y: car.y + 2.6, z: car.z + fz * 1.2, h: car.h, dist: 0, age: 0, phase: 'fly', target: -1, t: 0, near });
    } else if (item === 'laser') {
      this.fireLaser(car, game);
    } else if (item === 'oil') {
      const x = car.x - fx * OIL.back, z = car.z - fz * OIL.back;
      const y = this.track.groundAt(x, z, car.near ? car.near.idx : -1, { y: 0, nx: 0, ny: 1, nz: 0 }).y;
      this.oils.push({ x, y, z, owner: car.id, age: 0 });
    }
    game.events.push({ type: 'use', car: car.id, item });
    return item;
  }
}
