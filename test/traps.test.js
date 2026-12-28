import { styleTick } from '../sim/style.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import testCircuit from './fixtures/testcircuit.js';
import { Game } from '../sim/game.js';
import { TRAP, landTime } from '../sim/traps.js';
import { placeCar } from '../sim/car.js';

const track = buildTrack(testCircuit);
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i }));
const racing = (g) => { g.state = 'RACING'; for (const c of g.cars) { c.locked = false; c.state = 'run'; } g.time = 5; g.debug.noCut = true; };

test('armadilhas: cada pista de spline tem arvores longe de ponte, atalho e largada', () => {
  const g = new Game(players(1), { track, cup: 'fast', seed: 1 });
  assert.ok(g.traps.sites.length >= 3, 'poucas arvores: ' + g.traps.sites.length);
  const b = track.branches[0];
  for (const t of g.traps.sites) {
    assert.ok(!track.BRIDGE[t.idx], 'arvore na ponte');
    assert.ok(!(t.s > b.sFrom - 30 && t.s < b.sTo + 30), 'arvore no atalho');
  }
});

test('armadilhas: barra cheia aciona, avisa ~1 s, quem esta embaixo explode e o tronco deixa uma passagem', () => {
  const g = new Game(players(2), { track, cup: 'fast', seed: 1 });
  racing(g);
  const t = g.traps.sites[0], a = g.cars[0], v = g.cars[1];
  placeCar(a, track, t.s - 60, 0); a.bar = 1.2; a.item = null; a.vx = a.vz = 0;
  placeCar(v, track, t.s, 0); v.vx = v.vz = 0; v.shield = 0;
  // vitima embaixo do tronco: no meio do caminho do tronco
  const mid = t.circles[Math.floor(t.circles.length / 2)];
  v.x = mid.x; v.z = mid.z;
  g.frameCamera(true);
  g.traps.bombAhead = () => null; // so a arvore (barris tem o proprio teste)
  assert.ok(g.traps.canTrigger(a));
  g.useAction(a);
  const ev = g.drainEvents();
  assert.ok(ev.some((e) => e.type === 'trapWarn' && e.id === t.id), 'aviso primeiro');
  assert.ok(Math.abs(a.bar - 0.2) < 1e-6, 'gastou uma parte');
  assert.ok(v.alive, '4.0: cai no toque, mas so mata quando chega ao chao');
  let fell = ev.some((e) => e.type === 'trapFall' && e.id === t.id);
  for (let i = 0; i < Math.ceil((landTime(t.kind) + 0.05) * 120); i++) { v.x = mid.x; v.z = mid.z; v.vx = v.vz = 0; a.vx = a.vz = 0; g.traps.update(1 / 120, g); }
  for (const e of g.drainEvents()) if (e.type === 'trapFall') fell = true;
  assert.ok(fell, 'caiu');
  assert.equal(v.alive, false, 'quem estava embaixo explodiu');
  // passagem: o lado oposto ao da arvore fica livre
  const p = track.pointAt(t.s), hw = track.hwAt(t.idx);
  const freeD = -t.side * hw * 0.75;
  const fx = p.x + p.nx * freeD, fz = p.z + p.nz * freeD;
  assert.ok(g.traps.obstacles.every((o) => Math.hypot(o.x - fx, o.z - fz) > o.r + 1.6), 'sobra passagem do outro lado');
  assert.ok(g.traps.obstacles.length > 3, 'tronco atravessado vira obstaculo');
});

test('estilo: voar enche os pontos (ate 3); explosao de poder derruba a arvore sem gastar', () => {
  const g = new Game(players(2), { track, cup: 'fast', seed: 1 });
  racing(g);
  const c = g.cars[0];
  c.air = true; c.speed = 40;
  for (let i = 0; i < 120 * 3; i++) styleTick(g, 1 / 120);
  assert.ok(c.bar >= 1.45 && c.bar <= TRAP.barMax, 'voo encheu: ' + c.bar);
  for (let i = 0; i < 120 * 10; i++) styleTick(g, 1 / 120);
  assert.equal(c.bar, TRAP.barMax);
  const t = g.traps.sites[1];
  g.cars[1].bar = 0;
  g.items.explode(g, t.bx + 2, t.bz, 'mine', 1, 1, null);
  assert.equal(t.state, 'down', 'explosao perto derrubou (4.0: cai no toque)');
  assert.equal(g.cars[1].bar, 0);
});

test('armadilhas: a arvore caida fica no chao ate o fim da partida (nao volta a ficar em pe)', () => {
  const g = new Game(players(1), { track, cup: 'fast', seed: 1 });
  racing(g);
  const t = g.traps.sites[0];
  g.traps.start(t, g, 0);
  for (let s = 0; s < 90; s += 0.05) g.traps.update(0.05, g);
  assert.equal(t.state, 'down');
  assert.ok(t.circles.every((c) => g.traps.obstacles.includes(c)), 'o tronco deitado continua solido');
  assert.ok(!g.traps.siteAhead({ ...g.cars[0], progress: t.s - 60 }) || g.traps.siteAhead({ ...g.cars[0], progress: t.s - 60 }) !== t, 'caida nao pode ser derrubada de novo');
});

test('armadilhas: a arvore em pe e solida (nao se atravessa o tronco)', async () => {
  const { stepCar } = await import('../sim/car.js');
  const g = new Game(players(1), { track, cup: 'fast', seed: 1 });
  racing(g);
  const t = g.traps.sites[0], c = g.cars[0];
  c.x = t.bx - 6; c.z = t.bz; c.h = 0; c.vx = 20; c.vz = 0; c.y = t.y;
  track.nearest(c.x, c.z, -1, c.near);
  let minD = Infinity;
  for (let i = 0; i < 120; i++) { stepCar(c, track, 1 / 120, [], g.obstacleList()); minD = Math.min(minD, Math.hypot(c.x - t.bx, c.z - t.bz)); }
  assert.ok(minD > 1.2, 'atravessou o tronco: ' + minD.toFixed(2));
});

test('acao pequena: detona o explosivo a frente (pavio curto) e a explosao elimina contando para quem acionou', () => {
  const g = new Game(players(2), { track, cup: 'fast', seed: 1 });
  racing(g);
  const sc = track.scenery, L = track.length;
  const p = sc.pumps.find((q) => q.type === 'fuelbarrel');
  assert.ok(p, 'a pista tem barris');
  const nr = {}; track.nearest(p.x, p.z, -1, nr);
  const a = g.cars[0], v = g.cars[1];
  g.traps.siteAhead = () => null; // so o barril
  placeCar(a, track, (nr.s - 60 + L) % L, 0); a.bar = 1; a.item = null;
  v.x = p.x + 1.5; v.z = p.z; v.y = p.y; v.vx = v.vz = 0; v.shield = 0;
  g.frameCamera(true);
  assert.equal(g.traps.targetAhead(a)?.kind, 'bomb');
  assert.equal(g.traps.bestTarget(a, g)?.kind, 'bomb');
  g.useAction(a);
  assert.ok(g.drainEvents().some((e) => e.type === 'bombArm' && e.by === a.id), 'armou o barril');
  assert.ok(p.lit && v.alive, 'pavio aceso, ainda da para fugir');
  for (let i = 0; i < 130; i++) { v.x = p.x + 1.5; v.z = p.z; v.vx = v.vz = 0; g.updatePumps(1 / 120); }
  const dead = g.drainEvents().find((e) => e.type === 'dead' && e.car === v.id);
  assert.equal(v.alive, false, 'quem estava do lado explodiu');
  assert.equal(dead?.by, a.id, 'eliminacao conta para quem detonou');
  p.burnt = p.dead = p.lit = false; for (const c of p.cols) c.dead = false; // a pista e compartilhada entre testes
});

test('ativacao na tela: pode acionar armadilha que o carro ja passou enquanto ela ainda esta visivel', () => {
  const g = new Game(players(2), { track, cup: 'fast', seed: 1 });
  racing(g);
  const t = g.traps.sites[0], a = g.cars[0], v = g.cars[1];
  // carro `a` ja passou da arvore `t`; rival `v` vem atras, mantendo `t` no quadro da TV
  placeCar(a, track, t.s + 18, 0); a.bar = 1; a.item = null; a.vx = a.vz = 0;
  placeCar(v, track, t.s - 12, 0); v.vx = v.vz = 0;
  g.frameCamera(true);
  assert.ok(g.camera.pointOnScreen(t.bx, t.y + 3, t.bz, 1.04) || g.camera.pointOnScreen(t.mx, t.y + 2, t.mz, 1.04), 'arvore visivel atras do carro');
  assert.equal(g.traps.siteAhead(a), null, 'ja passou, nao esta a frente');
  assert.ok(g.traps.canTrigger(a), 'continua ativavel por estar na tela');
  const best = g.traps.bestTarget(a, g);
  assert.equal(best?.t, t, 'prioriza a arvore visivel perto do rival');
  assert.ok(g.traps.trigger(a, g), 'acionou a arvore atras do carro');
  assert.equal(t.state, 'down');
});

test('ativacao na tela: nao aciona armadilha fora da tela e classifica porta como shortcut', () => {
  const g = new Game(players(1), { track, cup: 'fast', seed: 1 });
  racing(g);
  const a = g.cars[0];
  const t = g.traps.sites[0];
  // coloca o carro do outro lado da pista, longe de todas as armadilhas visiveis se camera apontar para longe
  placeCar(a, track, (t.s + track.length * 0.5) % track.length, 0); a.bar = 1; a.item = null;
  g.frameCamera(true);
  const vis = g.traps.visibleTargets(g.camera);
  assert.ok(!vis.some((x) => x.t === t), 'armadilha do outro lado da pista nao aparece na tela');

  // porta de atalho (`t.br`) devolve kind === 'shortcut'
  const door = g.traps.sites[0];
  const prevBr = door.br;
  door.br = track.branches[0] || { door: 'Atalho' };
  placeCar(a, track, door.s - 25, 0); a.bar = 1;
  g.frameCamera(true);
  const visDoor = g.traps.visibleTargets(g.camera).find((x) => x.t === door);
  assert.equal(visDoor?.kind, 'shortcut', 'porta de atalho recebe categoria shortcut');
  door.br = prevBr;
});
