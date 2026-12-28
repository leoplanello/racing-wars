// Partida: rodadas por eliminacao, pontuacao, respawn coletivo, camera e itens.
import { styleTick, creditKill, creditDestruction } from './style.js';
import { DRAFT } from './draft.js';
import { makeCar, placeCar, stepCar, updateProgress, collideCars, startFall, impulseCar, hullPos, HULL, DT, CAR } from './car.js';
import { qmat, makeWheel, stepWheel, WHEEL } from './body.js';
import { viewAhead } from './viewpoints.js';
import { ChaseCamera } from './camera.js';
import { Items, BLAST } from './items.js';
import { buildScenery, PUMP } from './scenery.js';
import { Traps } from './traps.js';
import { Luck } from './luck.js';
import { Routes, FLOOD } from './routes.js';
import { BigActions } from './bigactions.js';
import { makeRng } from './rng.js';
import { Hazards } from './hazards.js';

const BOXCG = 1.1; // altura do centro de massa do carro (sim/body.js BOX.cg)
// Destrocos: ficam ate o lider passar por eles uma volta depois (+ tail, para o pelotao inteiro passar); no maximo `max` carcacas e `wheels` pneus
export const WRECKS = { max: 16, wheels: 64, tail: 90, clearAhead: 34 };
const CLW = { pen: 0, nx: 0, nz: 0 };
const HPW = { x: 0, z: 0 };

/** Pelotao junto: distancia ao meio do pelotao (u, pela rota oficial) em que o ajuste de aceleracao comeca e chega ao maximo; `rate` = 1/s. */
export const CATCHUP = { from: 6, to: 40, rate: 1.5 };

export const SHORTCUT_STOP = 5; // s parado no atalho ate perder a protecao
export const RULES = {
  startPoints: 5,
  maxPoints: 20,
  laps: 3,
  countdown: 3,
  cutGrace: 1.0, // segundos apos o GO sem corte de camera
  cutWarn: 3, // fora da tela da TV: contagem 3, 2, 1 e explode
  cutDelay: 0.25, // fora da tela por menos que isso nao abre a contagem (piscada na borda)
  cutBack: 1, cutIn: 0.95, // a contagem para e so some com o carro de volta DENTRO da tela (cutIn) por cutBack s (com 0,4 o aviso piscava)
  farOut: 150, // u atras do lider: elimina na hora, mesmo num atalho
  offWarn: 6, // fora da pista: contagem de 6 a 1 para voltar (a camera da TV nao acompanha; o celular mostra o caminho)
  offMargin: 10, // fora da pista = alem da borda por mais que isso (u)
  offHard: 4, // longe demais (x CAR.offroadMax): explode na hora
  chasmFallMax: 3, // queda no precipicio: elimina ao sair do quadro ou, no maximo, apos esse tempo (s)
  zoomIn: 0.3, // zoom rapido no sobrevivente
  hold: 0.5, // tempo mostrando o sobrevivente
  finishCountdown: 30, // corrida: segundos que os demais ainda tem depois que o primeiro termina
  respawnAfter: 1.6, // corrida: carcaca vira kart de novo depois disso
  stuckTime: 4, // corrida: parado por tanto tempo renasce no ultimo ponto seguro
  lostTime: 3.5, // corrida: longe da rota por tanto tempo renasce
  shieldTime: 2.5, // corrida: invulnerabilidade apos renascer
  gridRowGap: 7.5,
  watchTime: 6, // corrida: janela do vigia de progresso (s)
  watchDist: 8, // ...e quanto o carro precisa avancar nela (u)
  safeKeep: 6, // pontos seguros guardados por carro
  respawnLoop: 2.5, // renasceu e caiu em menos disso: recua o ponto seguro
  skipNear: 40, // corrida: travar de novo a menos disso (progresso) do ultimo travamento = pula o trecho
  skipStep: 24, // ...avancando isso (u) por repeticao
  skipMax: 96,
  cameraSnapDist: 90, // corrida: salto do alvo da camera (respawn) acima disso = snap
  gridBehind: 10, // "um pouco antes" de onde o sobrevivente ficou
  regroupCooldown: 4, // corrida: minimo apos o GO para um novo reinicio geral (s)
  regroupAhead: 8, // corrida: o reinicio geral poe a frente da grade tanto a frente do lider (u), se o chao ali for vazio avanca mais
  spawnAhead: 24, // largada/renascer: corredor livre de obstaculos solidos a frente de cada carro (u)
  spawnHalf: 2.4, // meia-largura desse corredor (u)
};

/** Posicao do i-esimo carro na grade: distancia atras da frente e lado (-1/+1). */
export function gridSlot(i, n = 2) {
  // Quatro por fila nas salas grandes. As vagas centrais saem primeiro.
  if (n > 16) return { back: Math.floor(i / 4) * 6.4 + (i % 2) * 1.2, side: [-0.5, 0.5, -1.5, 1.5][i % 4] };
  const row = Math.floor(i / 2), col = i % 2;
  return { back: row * RULES.gridRowGap + col * 2.5, side: col ? 1 : -1 };
}

/** Pontos por posicao na corrida (os 8 primeiros); a partir da 9a, 0 (vale com ate 30 jogadores). */
export const RACE_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

/** Aplica a pontuacao da rodada. `deaths` = ids na ordem em que morreram. Retorna {id: delta}. */
export function scoreRound(deaths, survivorId, allIds) {
  const delta = {};
  for (const id of allIds) delta[id] = 0;
  const dead = deaths.filter((id) => id !== survivorId);
  delta[survivorId] = 2;
  if (dead.length) {
    delta[dead[0]] = -2; // primeiro a morrer
    for (const id of dead.slice(1)) delta[id] = -1;
    if (dead.length >= 2) delta[dead[dead.length - 1]] = 1; // penultimo a morrer (ultimo dos mortos)
  }
  return delta;
}

export class Game {
  /**
   * players: [{id,name,color,isBot}]
   * opts: { track, cup, seed, aspect }
   */
  constructor(players, opts) {
    this.track = opts.track;
    this.mode = opts.mode || 'survival'; // 'survival' (rodadas, corte pela camera) | 'race' (corrida classica) | 'battle'
    this.finishCount = 0;
    this.firstFinishAt = -1;
    this.results = null;
    if (!this.track.scenery) this.track.scenery = buildScenery(this.track);
    this.cup = opts.cup || 'super';
    this.rng = makeRng(opts.seed ?? 1234);
    this.cars = players.map((p) => makeCar(p.id, p));
    this.points = new Map(this.cars.map((c) => [c.id, this.mode === 'race' ? 0 : RULES.startPoints]));
    this.items = new Items(this.track, this.cup, this.rng);
    this.hazards = new Hazards(this.track, opts.seed ?? 1234); // onda, desmoronamento, lava (sim/hazards.js)
    this.traps = new Traps(this.track); // arvores que caem (barra de acao ou poder)
    this.big = new BigActions(this.track); // acoes grandes (3 pontos): o estado dura a partida toda
    this.routes = new Routes(this.track); // desvios abertos e nivel da agua (Europa)
    this.routes.sites = this.big.sites; this.traps.routes = this.routes;
    this.traps.game = this; this.big.game = this;
    this.luck = this.track.def.luck ? new Luck(this.track, opts.seed ?? 1234) : null; // acontecimentos sorteados (Fazenda)
    this.camera = new ChaseCamera(opts.aspect || 16 / 9);
    this.camera.track = this.track;
    this.events = [];
    this.nextWheel = 0;
    this.wheels = []; // pneus soltos pelas explosoes (corpos fisicos)
    this.hulks = []; // carcacas de rodadas passadas: ficam na pista, solidas, ate o lider completar uma volta (WRECKS)
    this.nextHulk = 1000;
    this.solids = this.cars; // carros + carcacas antigas
    this.state = 'COUNTDOWN';
    this.timer = 0;
    this.time = 0; // tempo dentro da rodada racing
    this.round = 0;
    this.acc = 0;
    this.badSpots = []; // progresso (na volta) onde alguem morreu logo depois de nascer
    this.deaths = [];
    this.survivorId = -1;
    this.lastDelta = null;
    this.winner = null;
    this.endReason = null;
    this.countN = RULES.countdown;
    this.regrouping = false; // a contagem em curso e um reinicio geral (nao zera o tempo da corrida)
    this.sinceGo = 0; // segundos desde o ultimo GO
    // modo debug (so o host liga): corrida infinita, sem corte, carros imortais
    this.debug = { infinite: false, noCut: false };
    this.track.scenery.restore?.(); // partida nova: o cenario volta inteiro (a pista pode vir de uma partida anterior)
    this.startRound(-4);
  }

  /** Quao perto da explosao por sair da pista (1 = explode). So vale onde o terreno e aberto. */
  offroadRatio(car) {
    const t = this.track;
    if (t.map || !car.near || t.hardWall(car.near.idx, car.near.d)) return 0; // mapas: o fora de pista e so lento; poco = queda
    if (t.branches.length && (this.routes.on ? this.routes.under(car, 6) : t.branchAt(car.x, car.z, 6))) return 0; // no atalho ninguem se perde
    const i = car.near.idx, ditch = t.DITCH && t.DITCH[i] && Math.sign(car.near.d) === t.DITCH[i] ? t.DITW[i] : 0;
    const out = Math.abs(car.near.d) - t.edgeAt(i) - ditch; // a ravina rasa e caminho de volta: o limite conta depois dela
    return Math.max(0, out) / CAR.offroadMax;
  }

  /** Fora da pista (terreno aberto, alem da borda): conta RULES.offWarn s e nao puxa a camera. */
  isOff(c) { return c.alive && c.state !== 'falling' && this.offroadRatio(c) * CAR.offroadMax > RULES.offMargin; }
  offTick(c, dt) {
    const before = c.offT || 0;
    c.offT = before + dt;
    const left = Math.max(0, Math.ceil(RULES.offWarn - c.offT));
    if (!before || left !== Math.max(0, Math.ceil(RULES.offWarn - before))) this.events.push({ type: 'offWarn', car: c.id, left });
    if (c.offT >= RULES.offWarn || this.offroadRatio(c) > RULES.offHard) { c.offT = 0; this.explodeCar(c, 'offroad'); }
  }
  offClear(c) {
    if (c.offT) this.events.push({ type: 'offWarn', car: c.id, left: -1 }); // voltou para a pista
    c.offT = 0;
  }

  carById(id) { return this.cars.find((c) => c.id === id) || null; }
  aliveCars() { return this.cars.filter((c) => c.alive); }
  get ids() { return this.cars.map((c) => c.id); }
  lapOf(car) { return Math.max(1, Math.floor(car.progress / this.track.length) + 1); }

  /** Antes de um spawn: os carros explodidos deixam a carcaca na pista (o piloto recebe um carro novo). */
  leaveWrecks(cars = this.cars) {
    for (const c of cars) {
      if (c.state !== 'wreck') continue;
      this.hulks.push({
        ...c, id: this.nextHulk++, from: c.id, born: c.progress, q: c.q.slice(), near: { ...c.near }, nearC: c.nearC.map((n) => ({ ...n })),
        safes: [], thrust: 0, item: null,
      });
    }
    if (this.hulks.length > WRECKS.max) this.hulks.splice(0, this.hulks.length - WRECKS.max);
    this.solids = this.cars.concat(this.hulks);
  }

  /** Tira do caminho o que ficou parado onde a grade vai nascer: carcacas e pneus vao para a beira da pista. */
  clearGrid(front, n) {
    const t = this.track, back = gridSlot(n - 1, n).back + 7, near = this._gn || (this._gn = t.newNear());
    const shove = (o, idx, r) => {
      t.nearest(o.x, o.z, idx, near);
      const s = near.s - front, ds = s - Math.round(s / t.length) * t.length; // a frente (+) ou atras (-) da grade
      const edge = t.hwAt(near.idx), keep = edge * 0.36 + 3.2;
      if (ds < -back || ds > WRECKS.clearAhead || Math.abs(near.d) > keep || Math.abs(o.y - t.elevAt(near.s)) > 4) return false;
      const p = t.pointAt(near.s), d = (near.d < 0 ? -1 : 1) * Math.max(keep, edge - r);
      o.x = p.x + p.nx * d; o.z = p.z + p.nz * d; o.y = t.elevAt(near.s) + (r > 1 ? 0.3 : 0.7);
      o.asleep = false; o.rest = o.restT = 0;
      return true;
    };
    for (const h of this.hulks) if (shove(h, h.near.idx, 1.7)) { h.vx = h.vy = h.vz = h.w = 0; t.nearest(h.x, h.z, h.near.idx, h.near); }
    for (const w of this.wheels) if (!w.dead) shove(w, w.hint, 0.7);
  }

  /** Carcacas antigas: seguem na fisica (dormem quando param) e somem depois que o pelotao passa por elas uma volta depois. */
  stepHulks(dt) {
    if (!this.hulks.length && !this.wheels.length) return;
    let lead = -1e9;
    for (const c of this.cars) if (c.alive && c.progress > lead) lead = c.progress;
    const over = (o) => lead > o.born + this.track.length + WRECKS.tail;
    const n = this.hulks.length;
    for (const h of this.hulks) {
      if (h.state === 'wreck' && h.asleep && Math.hypot(h.vx, h.vz) < 0.4 && Math.abs(h.w) < 0.4 && h.vy <= 0.5) continue;
      this.physics(h, dt);
      this.sinkWreck(h);
    }
    this.hulks = this.hulks.filter((h) => !over(h) && !(h.state === 'falling' && h.fall > 2));
    if (this.hulks.length !== n) this.solids = this.cars.concat(this.hulks);
    if (this.wheels.some(over)) this.wheels = this.wheels.filter((w) => !over(w));
  }

  /** Carcaca jogada no rio/precipicio/lava tambem cai (nao fica flutuando). */
  sinkWreck(c) {
    if (c.state === 'wreck') this.sinkFlood(c);
    if (c.state !== 'wreck' || !c.near || c.y > 0.3) return;
    const wCause = this.track.bridgeDeathCause || 'fall';
    if (this.track.inWater(c.near)) startFall(c, this.events, wCause === 'lava' ? 'fall' : wCause);
    else if (this.track.hasChasm && this.track.chasmAt(c.near)) startFall(c, this.events, 'chasm');
    else if (!this.routes.on && this.track.terrain && this.track.terrain.waterAt(c.x, c.z) && !this.track.inTunnel?.(c.near)) startFall(c, this.events, 'fall');
  }

  /** Agua funda (rio da Europa ou enchente): o carro ou a carcaca afunda. A rasa so atrasa (sim/car.js). */
  sinkFlood(c) {
    if (this.routes.on && c.state !== 'falling' && c.state !== 'dead' && !c.locked && c.y < this.routes.level - FLOOD.sink) startFall(c, this.events, 'fall');
  }

  /** Colisao entre tudo que e carro: vivos, carcacas da rodada e carcacas antigas (duas paradas nao se testam). */
  collideAll() {
    const live = this.solids.filter((c) => c.alive || c.state === 'wreck');
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) if (!(live[i].asleep && live[j].asleep)) collideCars(live[i], live[j], this.events);
    }
  }

  /** Posiciona todos os carros ao mesmo tempo na grade, com frente em `frontProgress`. */
  startRound(frontProgress, order = null) {
    this.round++;
    this.leaveWrecks();
    const cars = order ? order.map((id) => this.carById(id)) : this.cars.slice();
    this.items.reset({ keepMines: true });
    this.hazards?.update(0, null); // perigos voltam ao repouso
    // a destruicao (arvores, objetos, barris, cercas, estruturas) e a barra de estilo ficam ate o fim da partida
    this.traps?.settle();
    for (const p of this.track.scenery?.settle?.() || []) this.events.push({ type: 'pumpBurn', idx: p.idx }); // a TV troca pelo modelo queimado
    for (const c of this.cars) { c.cutT = 0; c.offT = 0; c.killBy = -1; }
    // nenhum carro nasce de cara para um objeto solido (barco, conteiner, trator, pedra)
    const front = this.clearFront(frontProgress, cars.length);
    this.clearGrid(front, cars.length);
    cars.forEach((car, i) => {
      const slot = gridSlot(i, cars.length);
      car.hidden = false;
      car.wantFire = false;
      this.placeOnRoute(car, front - slot.back, slot.side);
    });
    this.deaths = [];
    this.survivorId = -1;
    this.time = 0;
    this.state = 'COUNTDOWN';
    this.timer = RULES.countdown;
    this.countN = RULES.countdown;
    this.events.push({ type: 'countdown', n: this.countN });
    this.frameCamera(true);
  }

  frameCamera(snap = false, dt = 0) {
    for (const c of this.cars) { if (this.track.branches?.length) this.shortcutTick(c, dt); this.placeTick(c); }
    // corrida e sobrevivencia usam a mesma camera de sempre: enquadra o pelotao (media dos carros vivos, zoom ate o maximo); quem
    // fica para tras e sai do quadro e cortado (o lider nunca)
    // quem despenca, saiu da pista ou pegou atalho nao puxa a camera da TV (o celular dele mostra o caminho)
    const alive = this.aliveCars().filter((c) => c.place === 'route');
    this.camera.fast = 1;
    this.camera.poi = this.poiAhead(alive);
    this.camera.poiSoft = !!this.camera.poi?.soft;
    const det = this.camera.detours; det.length = 0;
    this.routes.detours(det);
    let set = alive; // todos no atalho ou fora da pista: segue os vivos; carcacas so em ultimo caso
    if (!set.length) set = this.aliveCars().filter((c) => c.state !== 'falling');
    this.camera.computeTarget(set.length ? set : this.cars, this.track, null, dt || 1 / 120);
    if (snap) this.camera.snap();
  }

  /** O que da para destruir a frente do lider (estrutura de acao grande, arvore/objeto de acao pequena, barril): a camera mostra. */
  poiAhead(cars) {
    let lead = null;
    for (const c of cars) if (!lead || c.progress > lead.progress) lead = c;
    if (!lead || !lead.near) return null;
    const p = this._poi || (this._poi = { x: 0, y: 0, z: 0, soft: false });
    p.soft = false;
    const b = this.big?.siteAhead(lead);
    if (b) { p.x = b.x; p.z = b.z; p.y = (b.y || 0) + 3; return p; }
    const t = this.traps?.targetAhead(lead);
    if (!t) { // nada para acionar: um ponto bonito do cenario, se couber sem perder ninguem
      const v = viewAhead(this.track, lead.progress);
      if (!v) return null;
      p.x = v.x; p.y = v.y; p.z = v.z; p.soft = true;
      return p;
    }
    const o = t.kind === 'tree' ? { x: t.t.bx, z: t.t.bz, y: t.t.y } : t.p;
    p.x = o.x; p.z = o.z; p.y = (o.y || 0) + 2;
    return p;
  }

  ranking() {
    return this.aliveCars().sort((a, b) => b.progress - a.progress);
  }
  leaderId() {
    let best = null;
    for (const c of this.cars) if (c.alive && c.state !== 'falling' && (!best || c.progress > best.progress)) best = c;
    return best ? best.id : -1;
  }

  setInput(id, steer, fire, rev = false, trap = false, pad = false) {
    const c = this.carById(id);
    if (!c) return;
    c.revIn = !!rev; c.revPad = pad; // pad: celular (as duas setas juntas = re reta)
    c.steer = Math.max(-1, Math.min(1, steer));
    if (fire) c.wantFire = true;
    if (trap && c.alive && this.state === 'RACING' && !this.big.trigger(c, this)) this.traps.trigger(c, this); // botao proprio: nao depende do poder; 3 pontos e estrutura a frente = acao grande
  }

  kill(car, cause, by = -1) {
    if (!car.alive) return;
    if (!(by >= 0) && car.killBy >= 0) by = car.killBy; // despencou de uma ponte que alguem derrubou
    car.killBy = -1;
    const credit = creditKill(this, car, cause, by); // quem eliminou ganha ponto de estilo
    if (this.time < RULES.respawnLoop && (cause === 'fall' || cause === 'chasm' || cause === 'stuck' || cause === 'lava' || cause === 'big')) this.badSpots.push(this.track.wrapS(car.progress));
    car.alive = false;
    car.item = null;
    if (car.freeze > 0) { this.events.push({ type: 'unfreeze', car: car.id, x: car.x, y: car.y, z: car.z, shatter: true }); car.freeze = 0; }
    this.deaths.push(car.id);
    // pontos provisorios da rodada (o placar so muda no fim): 1o a morrer -2, demais -1, penultimo +1
    const left = this.cars.filter((c) => c.alive).length;
    const pd = this.deaths.length === 1 ? -2 : left <= 1 ? 1 : -1;
    this.events.push({ type: 'dead', car: car.id, cause, x: car.x, z: car.z, pd, by: credit, how: car.killedHow, own: by === car.id });
    if (car.state === 'falling') return; // cai na agua: some depois da animacao
    // qualquer outra morte deixa uma CARCACA na pista ate o proximo spawn. Ela mantem a velocidade (e o
    // motor "preso" ainda empurra um pouco): quem decide o giro e o capotamento e a fisica, nao um valor fixo.
    car.state = 'wreck';
    car.wreckT = 0;
    car.hidden = false;
    car.locked = false;
    car.asleep = false;
    car.restT = 0;
    car.thrust = Math.max(0, car.drive || 0) * 0.8;
    car.boost = car.oil = 0;
    car.stun = 0;
    car.ox = car.oz = 0;
    car.revIn = false;
  }

  /** Congela o carro dentro de um cubo de gelo por `t` segundos (ele desliza em linha reta e perde o controle). */
  freezeCar(car, t) {
    if (!car.alive || car.state === 'falling' || car.state === 'wreck') return;
    car.freeze = Math.max(car.freeze, t);
    car.boost = 0;
    car.revIn = false;
    car.w *= 0.3;
    this.events.push({ type: 'freeze', car: car.id, t });
  }

  /** Explode o carro (mina, missil, camera, longe da pista): elimina e deixa a carcaca. */
  /** Bombas de combustivel acesas: ao fim do pavio explodem (matam no raio, acendem as vizinhas) e queimam ate o fim da partida. */
  updatePumps(dt) {
    const sc = this.track.scenery;
    if (!sc || !sc.pumps.length) return;
    for (const p of sc.pumps) {
      if (!p.lit || p.burnt) continue;
      p.fuse -= dt;
      if (p.fuse > 0) continue;
      p.burnt = true; p.lit = false; p.dead = true;
      const by = p.by; p.by = undefined;
      for (const c of p.cols) c.dead = true;
      const cause = p.type === 'dynamite' ? 'dynamite' : p.type === 'fuelbarrel' ? 'barrel' : 'pump';
      const radius = BLAST; // 1.1.2: raio unico
      this.events.push({ type: 'pumpBoom', idx: p.idx, kind: p.type, x: p.x, y: p.y, z: p.z });
      this.items.blastWorld(this, p.x, p.z, PUMP.chain, 'pump', by ?? -1); // derruba cenario leve e acende as bombas vizinhas
      for (const c of this.cars) {
        if (!c.alive || c.state === 'falling' || Math.abs(c.y - p.y) > 5) continue;
        if (Math.hypot(c.x - p.x, c.z - p.z) < radius) this.explodeCar(c, cause, by ?? -1, p.x, p.z); // detonado pela acao: conta para quem acionou
      }
    }
  }

  explodeCar(car, cause, by = -1, ex = car.x, ez = car.z) {
    if (!car.alive || car.state === 'falling' || car.god || car.shield > 0) return;
    if (cause !== 'stuck' && cause !== 'cut' && this.onShortcut(car)) return; // atalho: ninguem morre
    this.events.push({ type: 'explode', kind: cause, x: car.x, z: car.z, owner: by, car: car.id });
    this.kill(car, cause, by);
    // a onda de choque empurra o carro para longe do epicentro, aplicada fora do centro de massa (gera giro)
    const dx = car.x - ex, dz = car.z - ez, d = Math.hypot(dx, dz);
    const nx = d > 0.05 ? dx / d : Math.cos(car.h), nz = d > 0.05 ? dz / d : Math.sin(car.h);
    const lat = (this.rng() - 0.5) * 2.2;
    impulseCar(car, nx * 13, 9, nz * 13, -nx * 1.1 - nz * lat, -0.5, -nz * 1.1 + nx * lat, 1.25);
    car.asleep = false;
    this.spawnWheels(car, nx, nz);
  }

  /** Os 4 pneus saem do carro como corpos fisicos: herdam velocidade e giro e ganham o empurrao da explosao. */
  spawnWheels(car, nx, nz) {
    if (this.wheels.length + 4 > WRECKS.wheels) this.wheels.splice(0, this.wheels.length + 4 - WRECKS.wheels); // limite: saem os mais antigos
    const m = qmat(car.q);
    const w = [car.ox, -car.w, car.oz];
    const cgx = BOXCG * m[1], cgy = BOXCG * m[4], cgz = BOXCG * m[7];
    const sc = 0.72, ax = [m[2], m[5], m[8]];
    const vf = car.vx * m[0] + car.vy * m[3] + car.vz * m[6]; // velocidade ao longo da frente
    for (const [lx, ly, lz] of [[1.6, 0.82, 1.38], [1.6, 0.82, -1.38], [-1.6, 0.82, 1.38], [-1.6, 0.82, -1.38]]) {
      const ox = (m[0] * lx + m[1] * ly + m[2] * lz) * sc, oy = (m[3] * lx + m[4] * ly + m[5] * lz) * sc, oz = (m[6] * lx + m[7] * ly + m[8] * lz) * sc;
      const rx = ox - cgx, ry = oy - cgy, rz = oz - cgz;
      const v = [
        car.vx + w[1] * rz - w[2] * ry + nx * (3 + this.rng() * 5) + (this.rng() - 0.5) * 3,
        car.vy + w[2] * rx - w[0] * rz + 2 + this.rng() * 4,
        car.vz + w[0] * ry - w[1] * rx + nz * (3 + this.rng() * 5) + (this.rng() - 0.5) * 3,
      ];
      const spin = -vf / WHEEL.r;
      const ww = [w[0] + ax[0] * spin, w[1] + ax[1] * spin, w[2] + ax[2] * spin];
      this.wheels.push(makeWheel(this.nextWheel++, car.x + ox, car.y + oy, car.z + oz, v, ww, car.q, car.near ? car.near.idx : -1));
      this.wheels[this.wheels.length - 1].born = car.progress;
    }
  }

  /** Pneus soltos: fisica propria + colisao com carros, carcacas, cenario, muros e falesias. */
  stepWheels(dt) {
    const rw = WHEEL.r;
    for (const w of this.wheels) {
      if (w.dead) continue;
      if (w.asleep) { if (this.wheelHit(w, rw, false)) { w.asleep = false; w.rest = 0; } continue; }
      stepWheel(w, this.track, dt, CAR.gravity);
      this.wheelHit(w, rw, true);
    }
  }

  /** Resolve colisoes do pneu `w`; true se algo o tocou. */
  wheelHit(w, rw, full) {
    let hit = false;
    const tr = this.track;
    for (const c of this.solids) {
      if (c.state === 'falling' || c.state === 'dead' || w.y > c.y + 2.4 || w.y < c.y - 0.5) continue;
      // Raio do casco até o centro mais distante (1,25) + dois raios.
      const dx0 = w.x - c.x, dz0 = w.z - c.z, reach = 1.25 + CAR.circleR + rw;
      if (dx0 * dx0 + dz0 * dz0 > reach * reach) continue;
      const mc = c.state === 'wreck' ? CAR.wreckMass : 1;
      for (let i = 0; i < HULL.length; i++) {
        hullPos(c, i, HPW);
        const dx = w.x - HPW.x, dz = w.z - HPW.z;
        const rr = CAR.circleR + rw, d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr || d2 < 1e-9) continue;
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
        w.x += nx * (rr - d); w.z += nz * (rr - d);
        const vn = (w.v[0] - c.vx) * nx + (w.v[2] - c.vz) * nz;
        if (vn < 0) {
          const j = (-(1.45) * vn) / (1 / WHEEL.mass + 1 / mc);
          w.v[0] += (j * nx) / WHEEL.mass; w.v[2] += (j * nz) / WHEEL.mass;
          c.vx -= (j * nx) / mc; c.vz -= (j * nz) / mc;
          if (-vn > 3) this.events.push({ type: 'bump', a: c.id, b: c.id, x: w.x, z: w.z, strength: Math.min(1, -vn / 22) });
        }
        hit = true;
      }
    }
    if (!full) return hit;
    const list = tr.scenery ? tr.scenery.query(w.x, w.z, 4, w._q || (w._q = [])) : [];
    for (const o of list) {
      if (w.y > (o.top ?? 99) + rw) continue;
      const dx = w.x - o.x, dz = w.z - o.z, rr = rw + o.r, d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr || d2 < 1e-9) continue;
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
      w.x += nx * (rr - d); w.z += nz * (rr - d);
      const vn = w.v[0] * nx + w.v[2] * nz;
      if (vn < 0) { w.v[0] -= 1.5 * vn * nx; w.v[2] -= 1.5 * vn * nz; }
      hit = true;
    }
    const nr = tr._gn;
    if (nr && tr.hasElev && tr.cliffAt(w.x, w.z, w.y, rw, w.hint, CLW)) {
      w.x -= CLW.nx * CLW.pen; w.z -= CLW.nz * CLW.pen;
      const vn = w.v[0] * CLW.nx + w.v[2] * CLW.nz;
      if (vn > 0) { w.v[0] -= 1.5 * vn * CLW.nx; w.v[2] -= 1.5 * vn * CLW.nz; }
      hit = true;
    }
    if (nr) {
      if (tr.hardWall(nr.idx, nr.d)) {
        const maxD = tr.hwAt(nr.idx) + tr.verge - rw, ad = Math.abs(nr.d);
        if (ad > maxD) {
          const sg = nr.d > 0 ? 1 : -1, nx = nr.nx * sg, nz = nr.nz * sg;
          w.x -= nx * (ad - maxD); w.z -= nz * (ad - maxD);
          const vn = w.v[0] * nx + w.v[2] * nz;
          if (vn > 0) { w.v[0] -= 1.5 * vn * nx; w.v[2] -= 1.5 * vn * nz; }
          hit = true;
        }
      }
      if (this.routes.on ? w.y < this.routes.level - 0.4 : w.y < 0.3 && (tr.inWater(nr) || (tr.hasChasm && tr.chasmAt(nr)) || (tr.terrain && tr.terrain.waterAt(w.x, w.z)))) w.dead = true; // cai no rio/precipicio e some
    }
    return hit;
  }

  /** Avanca a simulacao `dt` segundos reais em passos fixos. */
  update(dt) {
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= DT) {
      this.acc -= DT;
      this.step(DT);
    }
    this.camera.update(dt);
  }

  step(dt) {
    // 4.0: cena de cinema (main.js): a corrida congela inteira (carros, poderes, perigos, contagens, eliminacao) e so a
    // destruicao anda; o estado dos carros nao e tocado, entao eles voltam na mesma velocidade
    if (this.frozen) { this.big.update(dt, this); this.traps.update(dt, this); return; }
    switch (this.state) {
      case 'COUNTDOWN': return this.stepCountdown(dt);
      case 'RACING': return this.mode === 'race' ? this.stepRace(dt) : this.stepRacing(dt);
      case 'LAST_STAND': return this.stepLastStand(dt);
      default: return; // MATCH_END: congelado
    }
  }

  stepCountdown(dt) {
    this.timer -= dt;
    const n = Math.ceil(this.timer);
    if (n < this.countN && n > 0) {
      this.countN = n;
      this.events.push({ type: 'countdown', n });
    }
    for (const c of this.cars) this.physics(c, dt);
    this.stepWheels(dt);
    this.stepHulks(dt);
    // separa qualquer sobreposicao antes do GO (nada de impulso explosivo na largada)
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) collideCars(this.cars[i], this.cars[j], this.events);
    }
    this.frameCamera(false, dt);
    if (this.timer <= 0) {
      this.state = 'RACING';
      if (!this.regrouping) this.time = 0;
      this.regrouping = false;
      this.sinceGo = 0;
      for (const c of this.cars) { c.locked = false; c.state = 'run'; }
      this.events.push({ type: 'go' });
    }
  }

  physics(car, dt) {
    if (car.state === 'dead') return;
    car.noRev = Math.max(0, CAR.revGrace - (this.mode === 'race' ? this.sinceGo : this.time));
    const ev0 = this.events.length;
    stepCar(car, this.track, dt, this.events, this.obstacleList());
    if (this.state === 'RACING') {
      for (let i = ev0; i < this.events.length; i++) {
        const e = this.events[i];
        if (e.type === 'propHit') creditDestruction(this, e.car, 'prop');
        else if (e.type === 'pumpHit') creditDestruction(this, e.car, 'explosive');
      }
    }
    updateProgress(car, this.track);
    if (car.noRev > 0) this.faceForward(car);
  }

  /** Largada (1.5.0): nos primeiros segundos uma batida nao deixa ninguem virado para tras nem andando de re. */
  faceForward(c) {
    if (c.state !== 'run' || c.air || !c.near) return;
    const br = this.track.branches.length ? this.track.branchAt(c.x, c.z, 3, this._ff || (this._ff = {}), this.track.live) : null;
    const p = br ? this.track.branchPoint(br.b, br.f, this._fp || (this._fp = {})) : this.track.pointAt(c.near.s), road = Math.atan2(p.tz, p.tx), e = Math.atan2(Math.sin(c.h - road), Math.cos(c.h - road)), max = 1;
    if (Math.abs(e) > max) { c.h = road + Math.sign(e) * max; if (c.w * e > 0) c.w = 0; }
    const hx = Math.cos(c.h), hz = Math.sin(c.h), u = c.vx * hx + c.vz * hz;
    if (u < 0) { c.vx -= u * hx; c.vz -= u * hz; }
  }

  /**
   * Vacuo: atras de outro carro, alinhado e a distancia media, o ar parado deixa ir um pouco mais rapido.
   * car.draft (0..1) sobe em ~0,5 s e cai em ~0,8 s; car.js multiplica a velocidade alvo por 1 + DRAFT.boost * draft.
   */
  updateDraft(dt) {
    const D = DRAFT;
    for (const a of this.cars) {
      let want = 0;
      if (a.alive && a.state === 'run' && !a.air && a.speed > D.minSpeed) {
        const hx = Math.cos(a.h), hz = Math.sin(a.h);
        for (const b of this.cars) {
          if (b === a || !b.alive || b.air || Math.abs(b.y - a.y) > 2) continue;
          const dx = b.x - a.x, dz = b.z - a.z;
          const along = dx * hx + dz * hz;
          if (along < D.near || along > D.far) continue;
          const lat = Math.abs(dx * hz - dz * hx), latMax = D.lat + along * D.latGrow;
          if (lat > latMax) continue;
          if (Math.cos(b.h - a.h) < 0.8 || b.speed < D.minSpeed * 0.8) continue;
          // mais forte bem alinhado e na faixa do meio; some aos poucos nas pontas
          const kd = Math.min(1, (along - D.near) / 3) * Math.min(1, (D.far - along) / 6);
          want = Math.max(want, (1 - lat / latMax) * kd);
        }
      }
      const rate = want > (a.draft || 0) ? 1 / D.rise : 1 / D.fall;
      a.draft = (a.draft || 0) + (want - (a.draft || 0)) * Math.min(1, rate * dt);
      if (a.draft < 0.002) a.draft = 0;
    }
  }

  /** Caiu pela lateral da ponte bamba (sem guarda-corpo) onde o chao la embaixo e o fundo do canion? */
  fellOffBridge(c) {
    const wb = this.track.def.wobblyBridge, T = this.track.terrain;
    if (!wb?.fall || !T || !c.near) return false;
    const tr = this.track, i = c.near.idx, f = i / tr.N;
    if (f < wb.from || f > wb.to || Math.abs(c.near.d) < tr.HW[i] + tr.verge + 0.5) return false;
    const deck = tr.ELEV[i];
    return c.y < deck - 1.5 && T.heightAt(c.x, c.z) < deck - 6;
  }

  stepRacing(dt) {
    this.time += dt;
    this.updateCatchup(dt);
    this.updateDraft(dt);
    this.stepWheels(dt);
    this.stepHulks(dt);
    const wCause = this.track.bridgeDeathCause || 'fall';
    for (const c of this.cars) {
      if (c.wantFire) {
        c.wantFire = false;
        this.useAction(c);
      }
      this.physics(c, dt);
      if (c.alive && c.near) {
        // rio/lava ao lado da ponte ou precipicio; longe demais da estrada: explode
        if (c.state !== 'falling' && c.y <= 0.3 && this.track.inWater(c.near)) {
          if (wCause === 'lava') this.explodeCar(c, 'lava');
          else startFall(c, this.events, wCause);
        } else if (c.state !== 'falling' && c.y <= 0.3 && this.track.hasChasm && this.track.chasmAt(c.near)) startFall(c, this.events, 'chasm');
        else if (c.state !== 'falling' && this.fellOffBridge(c)) startFall(c, this.events, 'chasm');
        else if (c.state !== 'falling' && c.y <= 0.3 && !this.routes.on && this.track.terrain && this.track.terrain.waterAt(c.x, c.z) && !this.track.inTunnel?.(c.near)) {
          if (this.track.terrain.lavaAt(c.x, c.z)) this.explodeCar(c, 'lava');
          else startFall(c, this.events, 'fall');
        }
        this.sinkFlood(c);
        if (!this.debug.noCut && this.isOff(c) && !this.onShortcut(c)) this.offTick(c, dt);
        else if (c.offT) this.offClear(c);
      }
      this.sinkWreck(c);
      // agua: some ao fim da animacao; precipicio: despenca ate sair do enquadramento (corte da camera), com limite de seguranca
      if (c.alive && c.state === 'falling' && (c.fallCause !== 'chasm' || c.fall > RULES.chasmFallMax)) this.kill(c, c.fallCause === 'chasm' ? 'chasm' : 'fall');
    }
    this.collideAll();
    this.items.update(dt, this);
    this.hazards.update(this.time, this);
    this.traps.update(dt, this);
    this.big.update(dt, this);
    this.luck?.update(dt, this);
    this.routes.update(dt, this.cars, this);
    if (this.state === 'RACING') styleTick(this, dt);
    this.updatePumps(dt);

    this.frameCamera(false, dt);
    // corte pelo enquadramento da camera
    if (this.time > RULES.cutGrace && !this.debug.noCut) {
      const lead = this.camera.leadCar?.id; // quem a camera segue nunca e cortado
      for (const c of this.cars) {
        if (!c.alive) continue;
        if (c.state === 'falling') { if (this.camera.isCut(c.x, c.z, c.y)) this.kill(c, 'chasm'); continue; } // despencou e saiu do quadro
        this.cutCheck(c, lead, dt);
      }
    }

    if (this.debug.infinite) { this.debugRespawn(); return; } // debug: corrida infinita
    // fim de partida por voltas
    let leader = null;
    for (const c of this.cars) if (c.alive && (!leader || c.progress > leader.progress)) leader = c;
    if (leader && leader.progress >= this.track.length * (this.track.def.laps ?? RULES.laps)) {
      return this.endMatch('laps', leader.id);
    }
    // fim de rodada: so avaliado em RACING (evita falso vencedor no respawn)
    if (this.cars.length >= 2 && this.cars.filter((c) => c.alive).length <= 1) this.endRound();
  }

  // ------------------------------------------------------------ corrida classica
  /** Ordem da corrida: quem terminou (por colocacao) e depois os demais pelo progresso. */
  raceOrder() {
    return this.cars.slice().sort((a, b) => (a.finished && b.finished ? a.place - b.place : a.finished ? -1 : b.finished ? 1 : b.progress - a.progress));
  }

  stepRace(dt) {
    this.time += dt;
    this.updateCatchup(dt);
    this.stepWheels(dt);
    this.stepHulks(dt);
    for (const c of this.cars) {
      if (c.wantFire) {
        c.wantFire = false;
        if (c.alive) this.useAction(c);
      }
      this.physics(c, dt);
      this.raceKeep(c, dt);
    }
    this.collideAll();
    this.items.update(dt, this);
    this.hazards.update(this.time, this);
    this.traps.update(dt, this);
    this.big.update(dt, this);
    this.luck?.update(dt, this);
    this.routes.update(dt, this.cars, this);
    if (this.state === 'RACING') styleTick(this, dt);
    this.frameCamera(false, dt);
    this.sinceGo += dt;
    // sair da area da camera explode o carro (o lider nunca e cortado)
    if (this.sinceGo > RULES.cutGrace && !this.debug.noCut) {
      const lead = this.camera.leadCar?.id;
      for (const c of this.cars) {
        if (!c.alive || c.finished || c.id === lead || c.state === 'falling') { if (c.cutT) this.cutClear(c); continue; }
        this.cutCheck(c, lead, dt);
      }
    }
    this.raceFinish();
    if (this.state === 'RACING' && this.regroupDue()) this.regroup();
  }

  /** Botao de acao: usa o poder; sem poder, derruba a arvore a frente se a barra deixar. */
  useAction(c) {
    if (c.cargo) this.items.throwCargo(c, this); // 1.1.2: segundo toque da garra arremessa o que esta no teto
    else if (c.item) this.items.use(c, this);
    else if (this.big.canTrigger(c)) this.big.trigger(c, this);
    else if (this.traps.canTrigger(c)) this.traps.trigger(c, this);
  }

  /** Obstaculos fisicos: pedregulhos dos perigos + troncos das armadilhas. */
  obstacleList() {
    const a = this.hazards?.obstacles || [], b = this.traps?.obstacles || [], c = this.routes.on ? this.big.obstacles.concat(this.routes.obs) : this.big?.obstacles || [];
    if (!c.length) { if (!b.length) return a; if (!a.length) return b; return a.concat(b); }
    return a.concat(b, c);
  }

  /**
   * Num atalho, ja fora da pista principal (1.2.5): ninguem morre ali (nem por arma), o celular clareia e a camera da TV segue os
   * outros. O desvio de uma estrutura derrubada nao conta: ele e a rota. Parado mais de SHORTCUT_STOP s, a protecao acaba (senao a
   * rodada nunca terminaria).
   */
  onShortcut(c) {
    const T = this.track;
    if (!T.branches?.length || !c.near || c.air && (c.y || 0) > 12 || (c.shStop || 0) > SHORTCUT_STOP) return false;
    if (Math.abs(c.near.d) <= T.hwAt(c.near.idx)) return false;
    const hit = this.routes.on ? this.routes.under(c, 3) : T.branchAt(c.x, c.z, 3, this._sh || (this._sh = {}), c.near.br ? [c.near.br] : undefined);
    return !!hit && !this.routes.isRoute(hit.b);
  }
  shortcutTick(c, dt) {
    const T = this.track;
    c.shStop = T.branches?.length && c.alive && c.speed < 3 && T.branchAt(c.x, c.z, 3) ? (c.shStop || 0) + dt : 0;
  }

  /** Dentro de um desvio ou no caminho de volta (ravina rasa): o carro nao esta perdido. */
  onBranch(c) { return (this.track.branches.length > 0 && !!(this.routes.on ? this.routes.under(c, 6) : this.track.branchAt(c.x, c.z, 6))) || (this.track.hasDitch && this.track.ditchContains(c.x, c.z)); }

  /**
   * 1.5.0: a resposta UNICA de onde o carro esta, usada pela camera, pela eliminacao, pelo celular e pelas setas:
   * 'route' (rota oficial: a pista, ou o desvio que a acao grande tornou obrigatorio), 'shortcut' (atalho aberto),
   * 'closed' (pedaco da pista que a destruicao fechou), 'off' (fora da pista) ou 'out' (caindo ou morto).
   * `routeP`: progresso na rota oficial, tambem dentro de um desvio.
   */
  placeTick(c) {
    const T = this.track;
    c.routeP = c.progress;
    if (!c.alive || c.state === 'falling') { c.place = 'out'; return; }
    if (T.branches?.length && c.near && !c.near.br) {
      const h = this.routes.on ? this.routes.under(c, 3) : T.branchAt(c.x, c.z, 3, this._pl || (this._pl = {}));
      if (h && Math.abs(c.near.d) > T.hwAt(c.near.idx)) {
        const L = T.length; let d = h.b.sFrom + h.f * (h.b.sTo - h.b.sFrom) - T.wrapS(c.progress);
        d -= Math.round(d / L) * L; c.routeP = c.progress + d;
      }
    }
    const inSc = this.onShortcut(c);
    c.inShortcut = inSc;
    if (inSc) { c.place = 'shortcut'; return; }
    if (c.offT > 0 || this.isOff(c)) { c.place = 'off'; return; }
    const onBr = T.branches?.length && c.near && (this.routes.on ? this.routes.under(c, 3) : T.branchAt(c.x, c.z, 3, this._pl || (this._pl = {})));
    c.place = !(onBr && this.routes.isRoute(onBr.b)) && c.near && this.routes.bypassed(c.near.s) ? 'closed' : 'route';
  }

  /** Eliminacao: quem nao aparece na TV conta 3, 2, 1. Longe demais do lider explode na hora; atalho aberto e perto protege. */
  cutCheck(c, lead, dt) {
    const L = this.camera.leadCar;
    if (c.id === lead || !L || c.shield > 0) { this.cutClear(c); return; }
    if (c.offT > 0) { c.cutT = c.outT = c.inT = 0; return; } // fora da pista vale so a contagem dela (RULES.offWarn); de volta, a da tela comeca do zero
    const gap = (L.routeP ?? L.progress) - (c.routeP ?? c.progress), seen = this.camera.onScreen(c);
    if (!seen && gap > RULES.farOut) { c.cutT = 0; this.explodeCar(c, 'cut'); return; }
    const safe = c.place === 'shortcut'; // atalho protege; passar raspando por um nao apaga o aviso na hora
    if (!seen && !safe) { c.inT = 0; c.outT = (c.outT || 0) + dt; if (c.cutT || c.outT > RULES.cutDelay) this.cutTick(c, dt); return; }
    c.outT = 0;
    if (!c.cutT) return;
    c.inT = safe || this.camera.onScreen(c, RULES.cutIn) ? (c.inT || 0) + dt : 0; // na borda a contagem espera, sem zerar
    if (c.inT > RULES.cutBack) this.cutClear(c);
  }

  /** Fora da tela: avisa (evento cutWarn com os segundos restantes) e so explode depois de RULES.cutWarn. */
  cutTick(c, dt) {
    const before = c.cutT || 0;
    c.cutT = before + dt;
    if (!before || Math.ceil(RULES.cutWarn - c.cutT) !== Math.ceil(RULES.cutWarn - before)) this.events.push({ type: 'cutWarn', car: c.id, left: Math.max(0, Math.ceil(RULES.cutWarn - c.cutT)) });
    if (c.cutT >= RULES.cutWarn) { c.cutT = 0; this.explodeCar(c, 'cut'); }
  }
  cutClear(c) {
    if (c.cutT) this.events.push({ type: 'cutWarn', car: c.id, left: -1 }); // voltou ao quadro
    c.cutT = c.outT = c.inT = 0;
  }

  /** Corrida: carro preso/perdido explode (e fica de fora ate o reinicio geral). */
  explodeStuck(c) {
    c.shield = 0;
    this.explodeCar(c, 'stuck');
    c.watchT = 0; c.watchP = c.progress; c.stuckT = c.lostT = 0;
  }

  /** Corrida: sobrou um so carro (os outros explodiram/cairam) e as carcacas ja assentaram = reinicio geral com semaforo. */
  regroupDue() {
    if (this.sinceGo < RULES.regroupCooldown) return false;
    const racers = this.cars.filter((c) => !c.finished);
    if (racers.length < 2 || racers.filter((c) => c.alive).length > 1) return false;
    return racers.every((c) => c.alive || (c.deadT || 0) > RULES.respawnAfter);
  }

  /**
   * Reinicio geral: todos os carros voltam juntos para uma grade na frente do lider e o semaforo conta de novo.
   * Mantem voltas/progresso (o tempo da corrida nao zera).
   */
  regroup() {
    const racers = this.cars.filter((c) => !c.finished);
    if (!racers.length) return;
    const ok = racers.filter((c) => c.alive);
    const pool = ok.length ? ok : racers;
    const ref = pool.reduce((m, c) => ((c.routeP ?? c.progress) > (m.routeP ?? m.progress) ? c : m));
    const refP = ref.routeP ?? ref.progress;
    // reinicio repetido no mesmo trecho: nao adianta pôr a grade no mesmo lugar; avanca mais a cada repeticao e pula o obstaculo
    this.regroupRep = this.lastRegroupP !== undefined && Math.abs(refP - this.lastRegroupP) < RULES.skipNear ? (this.regroupRep || 0) + 1 : 0;
    this.lastRegroupP = refP;
    let front = refP + RULES.regroupAhead + (this.regroupRep >= 2 ? Math.min(RULES.skipMax, RULES.skipStep * (this.regroupRep - 1)) : 0);
    for (let k = 0; k < 6; k++) { // frente da grade em chao de verdade (na rota oficial, incluindo desvio)
      const q = this.routes.pointAt(front);
      if (this.groundOk(q.x, q.z, q.y)) break;
      front += 8;
    }
    const order = racers.slice().sort((a, b) => (b.routeP ?? b.progress) - (a.routeP ?? a.progress));
    front = this.clearFront(front, order.length);
    this.leaveWrecks();
    this.clearGrid(front, order.length);
    order.forEach((c, i) => {
      const slot = gridSlot(i, order.length);
      this.placeOnRoute(c, front - slot.back, slot.side);
      c.hidden = false;
      c.wantFire = false;
      c.shield = RULES.shieldTime;
      c.deadT = c.stuckT = c.lostT = c.safeT = c.cutT = c.offT = 0;
      c.watchT = 0; c.watchP = c.progress;
      c.safes = [];
      c.respawns = (c.respawns || 0) + 1;
      this.events.push({ type: 'respawn', car: c.id, x: c.x, z: c.z, cause: 'regroup' });
    });
    this.state = 'COUNTDOWN';
    this.regrouping = true;
    this.timer = RULES.countdown;
    this.countN = RULES.countdown;
    this.events.push({ type: 'countdown', n: this.countN });
    this.frameCamera(true);
  }

  /** Posiciona `car` na rota oficial em `prog` (desvio obrigatorio ativo se houver; senao pista principal). */
  placeOnRoute(car, prog, side = 0) {
    const r = this.routes.pointAt(prog, this._rp || (this._rp = {}));
    const d = side * Math.min(this.track.halfWidth, r.hw) * 0.36;
    if (r.br) {
      placeCar(car, this.track, prog, 0, { x: r.x + r.nx * d, z: r.z + r.nz * d, y: r.y, h: Math.atan2(r.tz, r.tx) });
    } else {
      placeCar(car, this.track, prog, d);
    }
    car.routeP = prog;
  }

  /** Deslocamento lateral de um lugar da grade: estreita junto com a pista (pier, corredor de conteineres). */
  gridSide(progress, side) {
    const r = this.routes.pointAt(progress, this._gs || (this._gs = {}));
    return side * Math.min(this.track.halfWidth, r.hw) * 0.36;
  }

  /** Ha um obstaculo solido (cenario que segura o carro ou pedregulho) no corredor a frente de (x,z) no rumo h? */
  blockedAhead(x, z, h, y = 0, ahead = RULES.spawnAhead, half = RULES.spawnHalf) {
    const hx = Math.cos(h), hz = Math.sin(h);
    const hit = (ox, oz, r) => {
      const dx = ox - x, dz = oz - z, along = dx * hx + dz * hz;
      if (along < -2.5 - r || along > ahead + r) return false;
      return Math.abs(dz * hx - dx * hz) < half + r;
    };
    const sc = this.track.scenery;
    if (sc) {
      for (const o of sc.query(x + hx * ahead * 0.5, z + hz * ahead * 0.5, ahead * 0.5 + 4, this._bq || (this._bq = []))) {
        if (o.dead || (o.beh && o.beh.knock)) continue; // cone, feno, arvore de gelo: tombam, nao seguram
        if (o.top !== undefined && y > o.top) continue; // por baixo da ponte/rampa
        if (hit(o.x, o.z, o.r)) return true;
      }
    }
    for (const o of this.obstacleList()) if (o.active !== false && hit(o.x, o.z, o.r)) return true;
    for (const g of this.hazards?.movers || []) if (g.effect !== 'none') for (const u of g.units) if (hit(u.x, u.z, g.r * u.size + 2)) return true;
    return false;
  }

  /** Agua em (x,z) na altura y: rio, mar ou enchente (nao vale em cima de ponte nem dentro de tunel). */
  wetAt(x, z, y) {
    const T = this.track;
    if (this.routes.on && y < this.routes.level + 0.3) return true;
    return !!T.terrain && y <= 0.3 && T.terrain.waterAt(x, z) && T.terrain.heightAt(x, z) < y - 0.6;
  }

  /** A grade inteira de `n` carros com frente em `front` esta em chao firme e sem obstaculo a frente (na rota oficial, incluindo desvio)? */
  gridClear(front, n) {
    for (let i = 0; i < n; i++) {
      const slot = gridSlot(i, n), prog = front - slot.back;
      const r = this.routes.pointAt(prog, this._gc || (this._gc = {}));
      const d = slot.side * Math.min(this.track.halfWidth, r.hw) * 0.36;
      const x = r.x + r.nx * d, z = r.z + r.nz * d, y = r.y;
      if (n > 16 && r.hw < 9) return false;
      if (!this.groundOk(x, z, y) || this.wetAt(x, z, y) || this.blockedAhead(x, z, Math.atan2(r.tz, r.tx), y)) return false;
      if (this.badSpots.some((b) => { const g = this.track.wrapS(prog - b); return Math.min(g, this.track.length - g) < 45; })) return false; // alguem ja morreu ao nascer aqui
      if (r.br) {
        if (this.routes.on && !this.routes.open(r.br)) return false; // desvio ainda fechado
        const lp = this.track.def.leap;
        if (lp) { const s = this.track.wrapS(prog), L = this.track.length; if (s > lp.from * L - 60 && s < lp.to * L + 30) return false; }
      } else {
        if (this.big?.blockedAt(prog) || this.routes.closed(prog)) return false; // ninguem nasce no trecho fechado da pista antiga
      }
    }
    return true;
  }

  /** Frente da grade mais proxima de `front` (primeiro para a frente) em que nenhum carro nasce de cara para um objeto. */
  clearFront(front, n) {
    for (const off of [0, 5, 10, 15, 20, 26, 32, 40, 48, 58, 70, 85, 100, 120, -6, -12, -20, -30]) if (this.gridClear(front + off, n)) return front + off;
    { // 1.5.0: em qualquer pista, procura na volta inteira antes de desistir
      for (let off = 40; off < this.track.length; off += 10) {
        if (this.gridClear(front - off, n)) return front - off;
        if (off > 120 && this.gridClear(front + off, n)) return front + off;
      }
    }
    return front;
  }

  /** O ponto (x,z,y) e chao de verdade (nao vazio nem poco de morte)? Pistas sem mapa sempre sao. */
  groundOk(x, z, y) {
    const w = this.track.map;
    if (!w) return true;
    const g = w.groundAt(x, z, y + 1, this._gk || (this._gk = { y: 0, sec: 0, fof: -1, nx: 0, ny: 1, nz: 0 }));
    if (w.isVoid(g.si) && g.fof < 0) return false;
    w.surfaceInfo(g.sec, this._ik || (this._ik = { off: 0, boost: false, finish: false, death: false }));
    return !this._ik.death;
  }

  /** Corrida: guarda os ultimos pontos seguros de cada carro e o faz renascer quando cai, explode, fica preso ou se perde. */
  raceKeep(c, dt) {
    if (c.shield > 0) c.shield -= dt;
    if (c.finished) return;
    if (!c.alive) { c.deadT = (c.deadT || 0) + dt; return; } // carcaca/caiu: fica de fora ate o reinicio geral
    if (c.state === 'falling') { if (c.fall > 0.9) this.kill(c, c.fallCause === 'chasm' ? 'chasm' : 'fall'); return; }
    if (!c.near || c.locked) return;
    // vigia de progresso: nao avancar `watchDist` em `watchTime` (preso, vai-e-vem, encaixado numa parede) = renasce
    if (c.watchP === undefined) { c.watchP = c.progress; c.watchT = 0; }
    if (c.offT > 0) { c.watchT = 0; c.watchP = c.progress; } // fora da pista: quem manda e a contagem de RULES.offWarn
    c.watchT = (c.watchT || 0) + dt;
    if (c.watchT >= RULES.watchTime) {
      const moved = c.progress - c.watchP;
      c.watchT = 0; c.watchP = c.progress;
      if (moved < RULES.watchDist) { this.explodeStuck(c); return; }
    }
    if (c.state !== 'run') return;
    const hw = this.track.hwAt(c.near.idx);
    c.safeT = (c.safeT || 0) + dt;
    if (c.safeT > 0.5) {
      c.safeT = 0;
      const p = this.routes.pointAt(c.routeP ?? c.progress, this._sf || (this._sf = {}));
      const fwd = c.vx * p.tx + c.vz * p.tz > 0 && Math.cos(c.h) * p.tx + Math.sin(c.h) * p.tz > 0.5; // indo e virado no sentido da rota oficial
      const onRoad = p.br ? Math.hypot(c.x - p.x, c.z - p.z) < p.hw + 2 : Math.abs(c.near.d) < hw * 0.8 + 2;
      if (!c.air && (c.surf || 0) < 4 && Math.abs(c.vy || 0) <= 2 && !c.contact && c.speed > 3 && fwd && onRoad && this.groundOk(c.x, c.z, c.y)) {
        const list = c.safes || (c.safes = []);
        list.push({ x: c.x, z: c.z, y: c.y, h: c.h, progress: c.routeP ?? c.progress, d: p.br ? 0 : Math.max(-hw * 0.5, Math.min(hw * 0.5, c.near.d)), t: this.time });
        if (list.length > RULES.safeKeep) list.shift();
      }
    }
    c.stuckT = c.speed < 2 && !c.finished ? (c.stuckT || 0) + dt : 0;
    c.lostT = !(c.offT > 0) && Math.abs(c.near.d) > hw + 30 && !this.onBranch(c) ? (c.lostT || 0) + dt : 0;
    if (c.stuckT > RULES.stuckTime || c.lostT > RULES.lostTime) this.explodeStuck(c);
  }

  /**
   * Renasce o carro no ultimo ponto seguro REAL (x, z, y e rumo de onde ele estava), invulneravel por alguns segundos. Se renasce e
   * cai de novo logo, recua para um ponto mais antigo; pontos que viraram vazio sao descartados; evita nascer em cima de outro carro.
   */
  respawn(c, cause) {
    const list = c.safes || (c.safes = []);
    // caiu de novo logo depois de renascer: o ponto nao presta, recua
    if (c.lastRespawnT !== undefined && this.time - c.lastRespawnT < RULES.respawnLoop && list.length > 1) list.pop();
    c.lastRespawnT = this.time;
    let at = null, prog = Math.max(c.progress - 6, -3), d = 0;
    // travou de novo no mesmo trecho: nao adianta voltar ao mesmo ponto; avanca pela linha central e pula o obstaculo
    let skip = 0;
    if (cause !== 'wreck') {
      c.stuckRepeat = c.lastStuckP !== undefined && Math.abs(c.progress - c.lastStuckP) < RULES.skipNear ? (c.stuckRepeat || 0) + 1 : 0;
      c.lastStuckP = c.progress;
      if (c.stuckRepeat >= 1) skip = Math.min(RULES.skipMax, RULES.skipStep * c.stuckRepeat);
    }
    if (skip) {
      for (let k = 0; k < 4 && skip > 0; k++, skip -= RULES.skipStep / 2) {
        const q = this.track.pointAt(c.progress + skip), y = this.track.elevAt(c.progress + skip);
        if (this.groundOk(q.x, q.z, y) && !this.routes.closed(c.progress + skip)) { prog = c.progress + skip; d = 0; at = null; list.length = 0; skip = -1; break; }
      }
      if (skip !== -1) skip = 0;
    }
    while (list.length) {
      const sp = list[list.length - 1];
      // sempre de frente para o sentido da rota oficial (nunca renasce andando de re nem na pista antiga fechada)
      const rp = this.routes.pointAt(sp.progress, this._rs || (this._rs = {})), th = Math.atan2(rp.tz, rp.tx);
      const h = Math.cos(sp.h - th) < 0.8 ? th : sp.h;
      const onClosedOld = rp.br ? Math.hypot(sp.x - rp.x, sp.z - rp.z) > rp.hw + 3 : this.routes.closed(sp.progress);
      if (sp.y > this.routes.level - 0.3 && !onClosedOld && !this.wetAt(sp.x, sp.z, sp.y) && this.groundOk(sp.x, sp.z, sp.y) && !this.blockedAhead(sp.x, sp.z, h, sp.y)) { at = { x: sp.x, z: sp.z, y: sp.y + 0.15, h }; prog = sp.progress; d = sp.d; break; }
      list.pop();
    }
    // sem ponto seguro: usa a rota oficial (incluindo o desvio ativo!) um pouco atras do progresso do carro, sem objeto a frente
    if (!at) {
      let found = false;
      for (const off of [0, 6, 12, 18, 26, 34, 44, 56, 70, -8, -16]) {
        const r = this.routes.pointAt(prog + off, this._rs || (this._rs = {}));
        const h = Math.atan2(r.tz, r.tx);
        const okRoute = r.br ? (!this.routes.on || this.routes.open(r.br)) : !this.routes.closed(prog + off);
        if (okRoute && this.groundOk(r.x, r.z, r.y) && !this.wetAt(r.x, r.z, r.y) && !this.blockedAhead(r.x, r.z, h, r.y)) {
          prog += off;
          if (r.br) { at = { x: r.x, z: r.z, y: r.y + 0.15, h }; d = 0; }
          found = true;
          break;
        }
      }
      if (!found) {
        const p0 = this.routes.entry(prog);
        if (p0 !== prog) { prog = p0; d = 0; }
        for (const off of [0, -8, -16, -24, 6, 12, 18, 26, 34, 44, 56, 70]) {
          const q = this.track.pointAt(prog + off), y = this.track.elevAt(prog + off);
          if (this.groundOk(q.x, q.z, y) && !this.wetAt(q.x, q.z, y) && !this.routes.closed(prog + off) && !this.blockedAhead(q.x, q.z, Math.atan2(q.tz, q.tx), y)) { prog += off; break; }
        }
      }
    }
    // nao nascer em cima de outro carro: recua (ou avanca) ao longo do rumo sem cair diante de obstaculo
    if (at) {
      const hx = Math.cos(at.h), hz = Math.sin(at.h);
      for (const s of [0, -5, -10, -15, 5, 10, 15, -20, -25]) {
        const x = at.x + hx * s, z = at.z + hz * s;
        if (!this.cars.some((o) => o !== c && o.alive && Math.hypot(o.x - x, o.z - z) < 4.5) && !this.blockedAhead(x, z, at.h, at.y)) { at = { ...at, x, z }; break; }
      }
    }
    placeCar(c, this.track, at ? prog : prog - 1, d, at);
    c.hidden = false;
    c.locked = false;
    c.state = 'run';
    c.vx = Math.cos(c.h) * 12; c.vz = Math.sin(c.h) * 12;
    c.shield = RULES.shieldTime;
    c.deadT = c.stuckT = c.lostT = c.safeT = c.cutT = c.offT = 0;
    c.watchT = 0; c.watchP = c.progress;
    c.respawns = (c.respawns || 0) + 1;
    c.wantFire = false;
    this.events.push({ type: 'respawn', car: c.id, x: c.x, z: c.z, cause });
  }

  /** Chegada: quem completa as voltas ganha a colocacao; termina quando todos chegam ou 30 s depois do primeiro. */
  raceFinish() {
    const need = this.track.length * (this.track.def.laps ?? RULES.laps);
    for (const c of this.cars) {
      if (c.finished || c.progress < need) continue;
      c.finished = true; c.finishTime = this.time; c.place = ++this.finishCount;
      if (this.firstFinishAt < 0) this.firstFinishAt = this.time;
      this.events.push({ type: 'finish', car: c.id, place: c.place, time: this.time });
    }
    if (this.debug.infinite) return;
    if (this.cars.every((c) => c.finished) || (this.firstFinishAt >= 0 && this.time - this.firstFinishAt > RULES.finishCountdown)) this.endRace();
  }

  endRace() {
    const order = this.raceOrder();
    this.results = order.map((c, i) => {
      if (!c.finished) c.place = this.finishCount + 1 + (i - this.finishCount);
      return { id: c.id, place: i + 1, points: RACE_POINTS[i] ?? 0, finished: !!c.finished, time: c.finishTime ?? null, progress: c.progress };
    });
    for (const r of this.results) this.points.set(r.id, r.points);
    this.winner = order[0].id;
    this.endReason = 'race';
    this.state = 'MATCH_END';
    this.events.push({ type: 'matchEnd', winner: this.winner, reason: 'race', results: this.results, points: Object.fromEntries(this.points) });
  }

  /** `car.catchup`, de -1 (muito na frente do meio do pelotao) a 1 (muito atras); muda aos poucos. Igual para jogadores e bots. */
  updateCatchup(dt) {
    const on = (c) => c.alive && c.state === 'run' && !c.finished, at = (c) => c.routeP ?? c.progress;
    const p = this.cars.filter(on).map(at).sort((a, b) => a - b), n = p.length;
    const mid = n ? (p[(n - 1) >> 1] + p[n >> 1]) / 2 : 0; // mediana: um carro perdido la atras nao puxa o meio
    for (const c of this.cars) {
      const d = on(c) ? mid - at(c) : 0;
      const want = Math.sign(d) * Math.max(0, Math.min(1, (Math.abs(d) - CATCHUP.from) / (CATCHUP.to - CATCHUP.from)));
      c.catchup += (want - c.catchup) * Math.min(1, CATCHUP.rate * dt);
    }
  }

  /** Debug: carros mortos renascem onde estavam, para a corrida nunca acabar. */
  debugRespawn() {
    this.deaths.length = 0;
    let n = 0;
    for (const c of this.cars) {
      const gone = c.state === 'dead' || (c.state === 'wreck' && c.wreckT > 2.2);
      if (c.alive || !gone) continue;
      this.leaveWrecks([c]);
      // renasce junto do pelotao (se renascesse onde morreu, a camera o cortaria de novo)
      const alive = this.cars.filter((o) => o.alive);
      let front = alive.length ? alive.reduce((m, o) => Math.max(m, o.progress), -1e9) - 8 : c.progress;
      front = this.routes.entry(front); // trecho fechado ou pelotao no ar: nasce antes da boca do desvio ou da rampa
      // varios renascendo juntos usam espacos da grade diferentes (nunca um dentro do outro)
      const slot = gridSlot(n++);
      placeCar(c, this.track, front - slot.back, this.gridSide(front - slot.back, slot.side));
      c.hidden = false;
      c.locked = false;
      c.state = 'run';
      c.vx = Math.cos(c.h) * 14;
      c.vz = Math.sin(c.h) * 14;
    }
  }

  endRound() {
    const alive = this.cars.filter((c) => c.alive);
    // sem vivos e sem mortes registradas (debug: X mata todos, R limpa `deaths`) cai no primeiro carro
    const survivorId = alive.length ? alive[0].id : (this.deaths.length ? this.deaths[this.deaths.length - 1] : this.cars[0].id);
    this.survivorId = survivorId;
    const delta = scoreRound(this.deaths, survivorId, this.ids);
    for (const [id, d] of Object.entries(delta)) {
      const k = Number(id);
      this.points.set(k, Math.max(0, Math.min(RULES.maxPoints, this.points.get(k) + d)));
    }
    this.lastDelta = delta;
    this.events.push({ type: 'roundEnd', survivor: survivorId, delta, points: Object.fromEntries(this.points) });
    this.state = 'LAST_STAND';
    this.timer = RULES.zoomIn + RULES.hold;
    this.standT = 0;
    // a vitoria por pontos e decidida ao fim da apresentacao
    const top = [...this.points.entries()].filter(([, p]) => p >= RULES.maxPoints);
    this.pendingWinner = top.find(([id]) => id === survivorId) || top[0] || null;
  }

  stepLastStand(dt) {
    this.standT += dt;
    const s = this.carById(this.survivorId);
    // mundo congelado; so a camera se move (zoom rapido atras do sobrevivente)
    this.camera.fast = 3;
    this.camera.focus(s, this.track, 11);
    this.timer -= dt;
    if (this.timer > 0) return;
    if (this.pendingWinner) return this.endMatch('points', this.pendingWinner[0]);
    // novo round: todos renascem juntos um pouco antes de onde o sobrevivente estava
    const front = s.progress - RULES.gridBehind;
    const order = [s.id, ...this.deaths.slice().reverse().filter((id) => id !== s.id)];
    for (const c of this.cars) if (!order.includes(c.id)) order.push(c.id);
    this.startRound(front, order);
  }

  endMatch(reason, winnerId) {
    if (reason === 'laps') {
      // vence quem tem mais pontos; desempate por progresso (ordem de chegada)
      let best = null;
      for (const c of this.cars) {
        const p = this.points.get(c.id);
        if (!best || p > best.p || (p === best.p && c.progress > best.prog)) best = { id: c.id, p, prog: c.progress };
      }
      winnerId = best.id;
    }
    this.winner = winnerId;
    this.endReason = reason;
    this.state = 'MATCH_END';
    this.events.push({ type: 'matchEnd', winner: winnerId, reason, points: Object.fromEntries(this.points) });
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}
