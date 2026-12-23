import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../sim/game.js';
import { buildTrack } from '../sim/track.js';
import { BIG } from '../sim/bigactions.js';
import lab from '../sim/tracks/lab.js';
import { makeBrain, think } from '../sim/ai.js';
import { makeRng } from '../sim/rng.js';

const track = buildTrack(lab);
const mk = (n = 4) => new Game(Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track, seed: 3 });
const run = (g, s) => { for (let t = 0; t < s; t += 1 / 120) g.update(1 / 120); };

test('campo de provas: cada acao grande tem desvio e cargas', () => {
  const g = mk();
  assert.equal(g.big.sites.length, 5);
  for (const t of g.big.sites) { assert.ok(t.br, t.name + ' sem desvio'); assert.ok(t.charges.length >= 4); assert.ok(t.detourAt); }
});

test('ponte: cargas em sequencia, desaba, e quem esta nela despenca com credito para quem acionou', () => {
  const g = mk(2);
  run(g, 5);
  const t = g.big.sites.find((s) => s.bridge);
  const [a, b] = g.cars;
  a.bar = 3;
  // b em cima da ponte, a bem atras
  const place = (c, s) => { const p = g.track.pointAt(s); c.x = p.x; c.z = p.z; c.y = g.track.elevAt(s); c.h = Math.atan2(p.tz, p.tx); c.vx = c.vz = 0; c.progress = s; g.track.nearest(c.x, c.z, -1, c.near); };
  const charges = [];
  g.big.arm(t, g, a.id);
  place(b, t.s);
  for (let k = 0; k < 600 && t.state !== 'down'; k++) { place(b, t.s); g.update(1 / 120); for (const e of g.drainEvents()) if (e.type === 'bigCharge') charges.push(e.k); }
  assert.equal(t.state, 'down');
  assert.deepEqual(charges, t.charges.map((_, i) => i), 'cargas uma depois da outra');
  // despencou (ou explodiu com a carga embaixo) e a eliminacao conta para quem acionou
  let dead = null;
  for (let k = 0; k < 600 && !dead; k++) { g.update(1 / 120); for (const e of g.drainEvents()) if (e.type === 'dead' && e.car === b.id) dead = e; }
  assert.ok(dead, 'b morreu');
  assert.equal(dead.by, a.id);
});

test('a grade de largada nunca nasce no trecho derrubado', () => {
  const g = mk(4);
  const t = g.big.sites[1];
  t.state = 'down';
  assert.equal(g.big.blockedAt(t.s), true);
  assert.equal(g.gridClear(t.s, 4), false);
});

test('com a ponte no chao os bots seguem pelo desvio e completam a volta sem morrer no vao', () => {
  const g = mk(4);
  run(g, 4.5);
  for (const t of g.big.sites) { g.big.arm(t, g, -1); }
  run(g, 6); // tudo no chao
  assert.ok(g.big.sites.every((t) => t.state === 'down'));
  g.startRound(g.track.length * 0.4);
  g.timer = 0.01;
  const deaths = [], rng = makeRng(3);
  const br = new Map(g.cars.map((c) => [c.id, makeBrain(rng, 0.7)]));
  for (let s = 0; s < 75; s += 1 / 60) {
    for (const c of g.cars) if (c.alive && c.near) { const r = think(br.get(c.id), c, g, 1 / 60); g.setInput(c.id, r.steer, false); }
    g.update(1 / 60);
    for (const e of g.drainEvents()) if (e.type === 'dead') deaths.push(e.cause);
    if (g.state !== 'RACING' && g.state !== 'COUNTDOWN') break;
  }
  const passed = g.cars.filter((c) => c.progress > g.track.length * 0.76).length;
  assert.ok(passed >= 3, `bots passaram as estruturas: ${passed}/4, mortes: ${deaths.join(',')}`);
  assert.ok(!deaths.includes('chasm'), 'ninguem cai no vao da ponte: ' + deaths.join(','));
});
