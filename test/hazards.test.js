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
] };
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
