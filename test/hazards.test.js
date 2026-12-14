import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import testCircuit from '../sim/tracks/testcircuit.js';
import { Hazards, HAZARD } from '../sim/hazards.js';
import { Game } from '../sim/game.js';
import { placeCar } from '../sim/car.js';

const def = { ...testCircuit, hazards: [
  { kind: 'lava', from: 0.3, to: 0.32, d: [-14, 14], period: 10, warn: 1.5, active: 2 },
  { kind: 'wave', from: 0.5, to: 0.55, d: [-16, -2], period: 9, warn: 1.8, active: 2.4, sweep: true },
  { kind: 'rock', from: 0.72, to: 0.76, d: [-12, 10], period: 11, warn: 1.4, active: 2.2, stones: 3 },
], dustDevils: [{ from: 0.14, to: 0.18, d: 0, ampS: 10, ampD: 6, r: 10, force: 24, spin: 2 }] };
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));

test('perigos: mesma semente, mesmo cronograma; sementes diferentes variam', () => {
  const tr = buildTrack(def);
  const run = (seed) => { const hz = new Hazards(tr, seed); const out = []; for (let t = 0; t < 40; t += 0.25) { hz.update(t, null); out.push(hz.list.map((h) => h.phase).join()); } return out.join('|'); };
  assert.equal(run(7), run(7));
  assert.notEqual(run(7), run(8));
});

test('perigos: nada ativo na carência e o aviso sempre vem antes do ativo', () => {
  const tr = buildTrack(def);
  for (let seed = 1; seed < 30; seed++) {
    const hz = new Hazards(tr, seed);
    const prev = hz.list.map(() => 'idle');
    for (let t = 0; t < 60; t += 1 / 120) {
      hz.update(t, null);
      hz.list.forEach((h, i) => {
        if (t < HAZARD.grace) assert.equal(h.phase, 'idle');
        if (h.phase === 'active') assert.notEqual(prev[i], 'idle', 'ativo sem aviso');
        prev[i] = h.phase;
      });
    }
  }
});

test('perigos: carro na área morre só na fase ativa; no ar alto passa por cima', () => {
  const g = new Game(players(2), { track: buildTrack(def), cup: 'fast', seed: 5 });
  const h = g.hazards.list[0];
  const car = g.cars[0];
  g.state = 'RACING';
  const at = (time) => {
    placeCar(car, g.track, h.s0 + h.len / 2, 0);
    car.locked = false; car.state = 'run'; car.alive = true; car.air = false; car.y = 0;
    g.track.nearest(car.x, car.z, -1, car.near || (car.near = g.track.newNear()));
    g.hazards.update(time, g);
  };
  // procura um instante de aviso e um de ativo
  let tWarn = -1, tAct = -1;
  for (let t = HAZARD.grace; t < 40 && (tWarn < 0 || tAct < 0); t += 0.05) {
    const [p] = g.hazards.phaseAt(h, t);
    if (p === 'warn' && tWarn < 0) tWarn = t;
    if (p === 'active' && tAct < 0 && tWarn > 0) tAct = t + 0.2;
  }
  at(tWarn);
  assert.ok(car.alive, 'morreu durante o aviso');
  at(tAct);
  assert.ok(!car.alive, 'sobreviveu na lava ativa');
  assert.equal(g.events.filter((e) => e.type === 'dead').pop().cause, 'lava');
  // pulando alto por cima
  placeCar(car, g.track, h.s0 + h.len / 2, 0);
  car.alive = true; car.state = 'run'; car.air = true; car.y = 6;
  g.track.nearest(car.x, car.z, -1, car.near);
  g.hazards.update(tAct, g);
  assert.ok(car.alive, 'carro no ar morreu');
});

test('perigos: a onda só cobre a faixa do mar, a faixa de cima fica segura', () => {
  const g = new Game(players(2), { track: buildTrack(def), cup: 'fast', seed: 9 });
  const h = g.hazards.list[1];
  let t = HAZARD.grace;
  while (g.hazards.phaseAt(h, t)[0] !== 'active' || g.hazards.phaseAt(h, t)[1] < 0.5) t += 0.01;
  g.hazards.update(t, null);
  assert.ok(h.lo <= -15 && h.hi <= -2 + 1e-9, `faixa ${h.lo}..${h.hi}`);
  assert.ok(h.safe > -2, 'lado seguro');
  // bot ja no lado seguro nao e puxado de volta para a onda
  assert.equal(g.hazards.avoidTarget(h, 15), null);
  assert.ok(g.hazards.avoidTarget(h, -10) > -2);
});

test('desmoronamento: pedregulhos assentam como obstaculos fisicos e somem na rodada seguinte', () => {
  const g = new Game(players(2), { track: buildTrack(def), cup: 'fast', seed: 11 });
  const h = g.hazards.list[2];
  let t = HAZARD.grace;
  while (g.hazards.phaseAt(h, t)[0] !== 'active' || g.hazards.phaseAt(h, t)[1] < 0.8) t += 0.02;
  g.hazards.update(t, null);
  assert.equal(g.hazards.obstacles.length, 3, 'pedregulhos ativos na pista');
  assert.equal(h.lo, 0);
  assert.equal(h.hi, 0);

  // carro colide fisicamente com o pedregulho sem morrer
  const obs = g.hazards.obstacles[0];
  const car = g.cars[0];
  g.state = 'RACING';
  const pt = g.track.pointAt(obs.s);
  car.x = obs.x - pt.tx * (obs.r + 0.9);
  car.z = obs.z - pt.tz * (obs.r + 0.9);
  car.y = obs.y;
  car.h = Math.atan2(pt.tz, pt.tx);
  car.vx = pt.tx * 28; car.vz = pt.tz * 28;
  car.locked = false; car.state = 'run'; car.alive = true;
  g.track.nearest(car.x, car.z, -1, car.near || (car.near = g.track.newNear()));
  g.physics(car, 1 / 120);
  assert.ok(car.alive, 'colisao com pedra assentada nao mata');
  assert.ok(car.contact || Math.hypot(car.vx, car.vz) < 28, 'pedregulho empurra/freia o carro');

  g.startRound(-4);
  assert.equal(g.hazards.obstacles.length, 0, 'obstaculos limpos na rodada nova');
});

test('redemoinhos: empurram carro no chao dentro do raio sem matar', () => {
  const g = new Game(players(2), { track: buildTrack(def), cup: 'fast', seed: 13 });
  g.state = 'RACING';
  g.hazards.update(5, null);
  const w = g.hazards.winds[0];
  const car = g.cars[0];
  car.x = w.x + 2; car.z = w.z; car.y = w.y;
  car.vx = 0; car.vz = 0; car.w = 0;
  car.locked = false; car.state = 'run'; car.alive = true; car.air = false;
  g.track.nearest(car.x, car.z, -1, car.near || (car.near = g.track.newNear()));
  g.hazards.update(5, g);
  assert.ok(car.alive);
  assert.ok(Math.hypot(car.vx, car.vz) > 0 && Math.abs(car.w) > 0, 'vento aplicou forca e giro');
});

test('erupcao de lava: deixa pocas brilhantes apos o ativo que queimam carros no chao e somem depois', () => {
  const g = new Game(players(2), { track: buildTrack(def), cup: 'fast', seed: 5 });
  const h = g.hazards.list[0];
  let tEnd = HAZARD.grace;
  // acha o final de um ciclo ativo e logo em seguida o repouso com pocas ativas
  while (g.hazards.phaseAt(h, tEnd)[0] !== 'active') tEnd += 0.05;
  while (g.hazards.phaseAt(h, tEnd)[0] === 'active') tEnd += 0.05;
  g.hazards.update(tEnd + 0.15, null);
  assert.equal(h.phase, 'idle');
  assert.ok(h.poolsActive && h.pools.length > 0, 'pocas brilhantes ativas apos erupcao');

  const car = g.cars[0];
  g.state = 'RACING';
  const p0 = h.pools[0];
  car.x = p0.x; car.z = p0.z; car.y = p0.y; car.air = false; car.locked = false; car.alive = true; car.state = 'run'; car.shield = 0;
  g.hazards.update(tEnd + 0.2, g);
  assert.ok(!car.alive, 'poca de lava eliminou o carro');
  assert.equal(g.events.filter((e) => e.type === 'dead').pop().cause, 'lava');
});
