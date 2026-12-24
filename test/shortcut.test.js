// Atalho (1.2.5): ninguem morre dentro dele, a camera da TV nao vai atras e a protecao acaba para quem fica parado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { V1 } from '../sim/tracks/v1.js';
import { Game, SHORTCUT_STOP } from '../sim/game.js';

const track = buildTrack(V1['test-v1']);
const start = () => {
  const g = new Game([0, 1, 2].map((id) => ({ id, name: 'P' + id, color: id })), { track, seed: 1 });
  while (g.state !== 'RACING') g.update(1 / 60);
  const c = g.cars[0], q = track.branchPoint(track.branches[0], 0.5);
  c.x = q.x; c.z = q.z; c.speed = 20; track.nearest(c.x, c.z, -1, c.near);
  return { g, c };
};

test('atalho: explosao nao mata, e fora dele mata', () => {
  const { g, c } = start();
  assert.ok(g.onShortcut(c), 'no meio do atalho');
  for (const cause of ['mine', 'cut', 'offroad', 'barrel']) g.explodeCar(c, cause);
  assert.ok(c.alive, 'continua vivo');
  g.frameCamera(false, 0);
  assert.ok(!g.camera.frameSet.has(c), 'a camera da TV nao vai atras dele');
  g.explodeCar(g.cars[1], 'mine');
  assert.ok(!g.cars[1].alive, 'na pista morre');
});

test('atalho: parado tempo demais perde a protecao', () => {
  const { g, c } = start();
  c.speed = 0; g.shortcutTick(c, SHORTCUT_STOP + 0.1);
  assert.ok(!g.onShortcut(c));
  g.explodeCar(c, 'mine');
  assert.ok(!c.alive);
});

test('V1: as seis pistas antigas existem e montam', () => {
  assert.deepEqual(Object.keys(V1), ['test-v1', 'mountain-v1', 'farm-v1', 'ice-v1', 'water-v1', 'desert-v1']);
  assert.ok(Object.values(V1).every((d) => !d.streets), 'sem as ruas da V2');
  assert.equal(Math.round(track.length), 2660, 'tracado da Ponte do Rio da 1.2.1');
});
