import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import testCircuit from '../sim/tracks/testcircuit.js';
import { Game } from '../sim/game.js';
import { placeCar } from '../sim/car.js';

const def = { ...testCircuit, movers: [
  { kind: 'horse', path: [[0.1, 0], [0.2, 0], [0.3, 0], [0.2, 30]], count: 6, spacing: 3, spread: 3, speed: 20, effect: 'jolt', kick: 12, slow: 0.5 },
  { kind: 'snowball', path: [[0.6, -20], [0.62, 20]], pingPong: true, speed: 10, r: 2.5, effect: 'bury' },
] };
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));

test('coisas que andam: posicao so depende do tempo (deterministico) e ja estao andando no inicio', () => {
  const tr = buildTrack(def);
  const a = new Game(players(1), { track: tr, cup: 'war', seed: 3 }), b = new Game(players(1), { track: tr, cup: 'war', seed: 3 });
  a.hazards.update(12.5, null); b.hazards.update(12.5, null);
  assert.deepEqual(a.hazards.movers[0].units.map((u) => [u.x, u.z]), b.hazards.movers[0].units.map((u) => [u.x, u.z]));
  const u = a.hazards.movers[0].units[0], x0 = u.x;
  a.hazards.update(0.5, null);
  assert.notEqual(u.x, x0, 'nao andou');
});

test('coisas que andam: manada da tranco sem matar; bola de neve enterra', () => {
  const tr = buildTrack(def);
  const g = new Game(players(1), { track: tr, cup: 'war', seed: 3 });
  g.state = 'RACING';
  const c = g.cars[0];
  placeCar(c, tr, 0, 0);
  c.locked = false; c.state = 'run'; c.alive = true;
  for (const [i, effect] of [[0, 'jolt'], [1, 'bury']]) {
    g.hazards.update(7, g);
    const u = g.hazards.movers[i].units[0];
    c.x = u.x + 0.5; c.z = u.z; c.y = u.y; c.vx = 30; c.vz = 0; c.moverHitT = 0; g.events.length = 0;
    g.hazards.update(7, g);
    assert.ok(c.alive, effect + ' matou');
    assert.ok(g.events.some((e) => e.type === 'moverHit'), effect + ' nao bateu');
    if (effect === 'bury') assert.ok(c.buried > 2);
  }
});

test('coisas que andam: trem em caminho aberto some no tunel (sem bater) e volta no inicio', () => {
  const tr = buildTrack({ ...testCircuit, movers: [{ kind: 'train', world: [[0, 0], [100, 0], [200, 0]], open: true, gap: 100, count: 1, speed: 10 }] });
  const g = new Game(players(1), { track: tr, cup: 'war', seed: 3 });
  const m = g.hazards.movers[0];
  assert.ok(Math.abs(m.len - 200) < 2, `comprimento ${m.len}`);
  g.hazards.update(5, null);
  assert.ok(!m.units[0].hidden && Math.abs(m.units[0].x - 50) < 2, `x ${m.units[0].x}`);
  g.hazards.update(25, null); // 250 u: dentro do tunel
  assert.ok(m.units[0].hidden);
  g.hazards.update(31, null); // 310 u: de volta, 10 u depois do inicio
  assert.ok(!m.units[0].hidden && Math.abs(m.units[0].x - 10) < 2, `x ${m.units[0].x}`);
});
