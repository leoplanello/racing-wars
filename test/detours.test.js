// 2.0 (mapas reais): em cada pista, com as estruturas das acoes grandes no chao, os bots seguem pelo desvio,
// passam por todas elas e ninguem bate no entulho; e nada solido do cenario fica em cima de um desvio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../sim/game.js';
import { buildTrack } from '../sim/track.js';
import { makeBrain, think } from '../sim/ai.js';
import { makeRng } from '../sim/rng.js';
import { buildScenery, PROPS } from '../sim/scenery.js';

const IDS = ['farm', 'testcircuit', 'mountain', 'ice', 'water', 'desert', 'rio'];
const run = (g, s) => { for (let t = 0; t < s; t += 1 / 120) g.update(1 / 120); };

for (const id of IDS) {
  test(`${id}: com as estruturas no chao os bots passam pelos desvios sem bater no entulho`, async () => {
    const def = (await import(`../sim/tracks/${id}.js`)).default;
    const track = buildTrack({ ...def, traps: [] });
    const g = new Game(Array.from({ length: 4 }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track, seed: 3 });
    assert.ok(g.big.sites.length >= 2, 'menos de duas acoes grandes');
    run(g, 4.5);
    for (const t of g.big.sites) g.big.arm(t, g, -1);
    run(g, 8);
    assert.ok(g.big.sites.every((t) => t.state === 'down'), 'estrutura que nao caiu');
    const L = track.length, first = Math.min(...g.big.sites.map((t) => (t.br ? t.br.sFrom : t.s) - 120));
    g.startRound((first + L) % L);
    g.timer = 0.01;
    g.debug.noCut = true; // o teste mede o desvio, nao o corte da camera (Farm 2.0: camera mais perto corta mais quem fica para tras)
    g.drainEvents(); // o que aconteceu antes da largada nao conta
    const start = new Map(g.cars.map((c) => [c.id, c.progress]));
    const deaths = [], rng = makeRng(3), br = new Map(g.cars.map((c) => [c.id, makeBrain(rng, 0.7)]));
    const span = Math.max(...g.big.sites.map((t) => ((t.br ? t.br.sTo : t.s) - first + L) % L)) + 100;
    for (let s = 0; s < 120; s += 1 / 60) {
      for (const c of g.cars) if (c.alive && c.near) { const r = think(br.get(c.id), c, g, 1 / 60); g.setInput(c.id, r.steer, false); }
      g.update(1 / 60);
      for (const e of g.drainEvents()) if (e.type === 'dead') deaths.push(e.cause);
      if (g.cars.every((c) => c.progress - start.get(c.id) > span)) break;
      if (g.state !== 'RACING' && g.state !== 'COUNTDOWN') break;
    }
    const passed = g.cars.filter((c) => c.progress - start.get(c.id) > span).length;
    assert.ok(passed >= 3, `bots que passaram por todas as estruturas: ${passed}/4, mortes: ${deaths.join(',')}`);
    assert.ok(!deaths.includes('big'), 'bateu no entulho: ' + deaths.join(','));
  });

  test(`${id}: nada solido do cenario em cima de um desvio`, async () => {
    const def = (await import(`../sim/tracks/${id}.js`)).default;
    const track = buildTrack(def), sc = buildScenery(track), bad = [];
    for (const c of sc.colliders || []) {
      if (c.dead || PROPS[c.kind]?.knock || PROPS[c.kind]?.breakable || c.kind === 'fuelbarrel') continue;
      const hit = track.branchAt(c.x, c.z, 0, {});
      if (hit && hit.f > 0.04 && hit.f < 0.96) {
        const b = hit.b, q = track.branchPoint(b, hit.f);
        if (Math.hypot(c.x - q.x, c.z - q.z) < (b.hw || 8) + (c.r || 1) - 1) bad.push(`${c.kind} ${c.x.toFixed(0)},${c.z.toFixed(0)}`);
      }
    }
    assert.deepEqual(bad, []);
  });
}
