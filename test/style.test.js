// Pontos de estilo por destruicao (objetos, cercas, explosivos, cenario com poderes) e atropelamentos (pessoas e bichos).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { STYLE, creditDestruction, creditRunOver } from '../sim/style.js';
import v2 from '../sim/tracks/testcircuit.js';
import { V1 } from '../sim/tracks/v1.js';

function makeGame(def = v2, players = [{ id: 0, name: 'Leo', color: 0, isBot: false }, { id: 1, name: 'Bot', color: 1, isBot: true }]) {
  const g = new Game(players, { track: buildTrack(def), cup: 'war', seed: 1 });
  g.state = 'RACING';
  for (const c of g.cars) { c.locked = false; c.state = 'run'; c.bar = 0; }
  g.drainEvents();
  return g;
}

test('destruicao soma pontos de estilo por tipo e respeita teto de explosao em cenario', () => {
  const g = makeGame();
  const c = g.carById(0);

  creditDestruction(g, 0, 'prop');
  assert.ok(Math.abs(c.bar - STYLE.destroy.prop) < 1e-9);

  creditDestruction(g, 0, 'fence');
  assert.ok(Math.abs(c.bar - (STYLE.destroy.prop + STYLE.destroy.fence)) < 1e-9);

  creditDestruction(g, 0, 'explosive');
  assert.ok(Math.abs(c.bar - (STYLE.destroy.prop + STYLE.destroy.fence + STYLE.destroy.explosive)) < 1e-9);

  c.bar = 0;
  creditDestruction(g, 0, 'scenery', 20);
  assert.ok(Math.abs(c.bar - STYLE.destroy.blastCap) < 1e-9, 'blast em floresta nao enche tudo de uma vez');
});

test('atropelamentos de pessoas e bichos somam estilo e disparam barUp ao fechar 1 ponto', () => {
  const g = makeGame();
  const c = g.carById(0);

  for (let i = 0; i < 4; i++) creditRunOver(g, 0, true);
  assert.equal(g.drainEvents().filter((e) => e.type === 'barUp').length, 0);
  creditRunOver(g, 0, true); // 5 pessoas = 1,0 ponto
  assert.ok(Math.abs(c.bar - 1) < 1e-9);
  const ups = g.drainEvents().filter((e) => e.type === 'barUp');
  assert.equal(ups.length, 1);
  assert.equal(ups[0].bar, 1);

  const before = c.bar;
  creditRunOver(g, 0, false);
  assert.ok(Math.abs(c.bar - (before + STYLE.runover.animal)) < 1e-9);
});

test('bots, pistas sem estilo (V1), contagem e cena congelada nao ganham pontos', () => {
  const g = makeGame();
  assert.equal(creditDestruction(g, 1, 'prop'), 0);
  assert.equal(creditRunOver(g, 1, true), 0);
  assert.equal(g.carById(1).bar, 0, 'bot nunca pontua');

  g.state = 'COUNTDOWN';
  assert.equal(creditDestruction(g, 0, 'prop'), 0);
  assert.equal(creditRunOver(g, 0, true), 0);
  g.state = 'RACING';

  g.frozen = true;
  assert.equal(creditDestruction(g, 0, 'prop'), 0);
  assert.equal(creditRunOver(g, 0, true), 0);
  g.frozen = false;

  const v1 = makeGame(V1['test-v1']);
  assert.equal(creditDestruction(v1, 0, 'prop'), 0);
  assert.equal(creditRunOver(v1, 0, true), 0);
  assert.equal(v1.carById(0).bar, 0, 'V1 sem estilo nunca pontua');
});

test('bater num objeto quebravel em sim/ credita destruicao automaticamente', () => {
  const g = makeGame();
  g.time = 5;
  const c = g.carById(0);
  const col = g.track.scenery.colliders.find((o) => !o.dead && o.beh?.knock);
  assert.ok(col, 'pista tem objeto quebravel');
  c.h = 0; c.x = col.x - 1.3; c.z = col.z + 0.58; c.y = col.ref.y ?? 0;
  c.vx = 20; c.vz = 0; c.speed = 20;
  c.near = g.track.nearest(c.x, c.z, -1, c.near);
  g.physics(c, 1 / 60);
  assert.ok(col.dead, 'objeto quebrou');
  assert.ok(c.bar >= STYLE.destroy.prop, 'piloto ganhou ponto de estilo pela destruicao');
});
