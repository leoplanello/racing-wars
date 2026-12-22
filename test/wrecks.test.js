// Destrocos: carcacas e pneus ficam na pista por uma volta, solidos, e nunca dentro da grade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, WRECKS } from '../sim/game.js';
import { buildTrack } from '../sim/track.js';
import farm from '../sim/tracks/farm.js';
import ice from '../sim/tracks/ice.js';
import desert from '../sim/tracks/desert.js';
import mountain from '../sim/tracks/mountain.js';
import water from '../sim/tracks/water.js';

const TRACKS = { farm, ice, desert, mountain, water };

const players = (n) => Array.from({ length: n }, (_, id) => ({ id, name: 'P' + id, color: id }));
const make = (id = 'farm', n = 4) => new Game(players(n), { track: buildTrack(TRACKS[id]), seed: 7 });
const run = (g, s) => { for (let i = 0; i < s * 60; i++) g.step(1 / 60); };
const go = (g) => { while (g.state === 'COUNTDOWN') g.step(1 / 60); };

test('carcaca e pneus ficam na pista depois do spawn e o piloto volta inteiro', () => {
  const g = make();
  g.debug.noCut = true;
  g.startRound(300); go(g); run(g, 1);
  g.explodeCar(g.cars[1], 'mine', 0);
  run(g, 1);
  g.startRound(420);
  assert.equal(g.hulks.length, 1);
  assert.equal(g.hulks[0].from, 1);
  assert.equal(g.wheels.length, 4);
  assert.ok(g.cars[1].alive && g.cars[1].state !== 'wreck');
  const h = g.hulks[0], x = h.x;
  go(g); run(g, 1);
  assert.equal(g.hulks[0], h);
  g.cars[0].x = h.x - 3; g.cars[0].z = h.z; g.cars[0].y = h.y; g.cars[0].vx = 25; g.cars[0].vz = 0; g.cars[0].h = 0; // batida
  h.asleep = true;
  g.collideAll(); run(g, 0.2);
  assert.ok(Math.abs(h.x - x) > 0.05 || !h.asleep, 'a carcaca continua solida e e empurrada');
});

test('some quando o lider passa por ela uma volta depois, nao antes', () => {
  const g = make();
  g.debug.noCut = true;
  g.startRound(300); go(g);
  g.explodeCar(g.cars[2], 'mine', 0);
  g.startRound(420); go(g);
  const lead = g.cars[0], born = g.hulks[0].born;
  lead.progress = born + g.track.length - 5; g.stepHulks(1 / 60);
  assert.equal(g.hulks.length, 1);
  assert.equal(g.wheels.length, 4);
  lead.progress = born + g.track.length + WRECKS.tail + 1; g.stepHulks(1 / 60);
  assert.equal(g.hulks.length, 0);
  assert.equal(g.wheels.length, 0);
  assert.equal(g.solids.length, g.cars.length);
});

test('a grade nasce livre: o que estava no lugar vai para a beira', () => {
  for (const id of ['farm', 'ice', 'desert', 'mountain', 'water']) {
    const g = make(id, 8);
    g.debug.noCut = true;
    const at = Math.round(g.track.length * 0.3);
    g.startRound(at); go(g);
    for (const k of [1, 3, 5, 6]) g.explodeCar(g.cars[k], 'mine', 0);
    run(g, 0.5);
    g.startRound(at);
    assert.ok(g.hulks.length >= 3, id);
    for (const c of g.cars) for (const h of g.hulks) assert.ok(Math.hypot(c.x - h.x, c.z - h.z) > 2.4 || Math.abs(c.y - h.y) > 2.2, `${id}: carcaca em cima do carro ${c.id}`);
  }
});

test('no modo corrida o reinicio geral tambem deixa as carcacas', () => {
  const g = new Game(players(3), { track: buildTrack(farm), seed: 7, mode: 'race' });
  g.startRound(20); go(g); run(g, 3);
  for (const k of [1, 2]) g.explodeCar(g.cars[k], 'mine', 0);
  for (let i = 0; i < 900 && g.state !== 'COUNTDOWN'; i++) g.step(1 / 60);
  assert.equal(g.state, 'COUNTDOWN');
  assert.ok(g.cars.every((c) => c.state === 'grid'));
  assert.deepEqual(g.hulks.map((h) => h.from).sort(), [1, 2]);
  assert.equal(g.wheels.length, 8);
});

test('ha um limite de carcacas e pneus', () => {
  const g = make('farm', 8);
  g.debug.noCut = true;
  for (let k = 0; k < 5; k++) { g.startRound(300 + k * 60); go(g); for (const c of g.cars.slice(1)) g.explodeCar(c, 'mine', 0); }
  g.startRound(700);
  assert.ok(g.hulks.length <= WRECKS.max && g.wheels.length <= WRECKS.wheels);
  assert.equal(new Set(g.hulks.map((h) => h.id)).size, g.hulks.length);
});
