import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import testCircuit from '../sim/tracks/testcircuit.js';
import { Game } from '../sim/game.js';
import { makeRng } from '../sim/rng.js';
import { makeBrain, think } from '../sim/ai.js';

const track = buildTrack(testCircuit);

test('atalho: a reta projeta na pista com progresso sempre crescente e mais curta que a pista', () => {
  const b = track.branches[0];
  assert.ok(b, 'Ponte do Rio tem um atalho');
  const nr = track.newNear();
  let prev = -1, idx = -1;
  for (let k = 0; k <= 200; k++) {
    const q = track.branchPoint(b, k / 200);
    track.nearest(q.x, q.z, idx, nr); idx = nr.idx;
    let s = nr.s; if (s < b.sFrom - 50) s += track.length;
    assert.ok(s >= prev - 0.01, `progresso voltou em ${k / 200}: ${s} < ${prev}`);
    prev = s;
    assert.ok(track.branchAt(q.x, q.z), 'o ponto do ramo esta no ramo');
  }
  assert.ok(b.sTo - b.sFrom - b.len > 40, 'economiza distancia: ' + (b.sTo - b.sFrom - b.len).toFixed(0));
});

test('atalho: no meio do ramo ninguem se perde (fora de pista) nem conta como longe da rota', () => {
  const g = new Game([{ id: 0, name: 'A', color: 0 }], { track, cup: 'fast', seed: 1 });
  const c = g.cars[0], q = track.branchPoint(track.branches[0], 0.2); // ponto mais longe da estrada (a reta cruza o S)
  c.x = q.x; c.z = q.z; track.nearest(c.x, c.z, -1, c.near);
  assert.ok(Math.abs(c.near.d) > track.edgeAt(c.near.idx) + 5, 'o meio do ramo fica fora da estrada');
  assert.equal(g.offroadRatio(c), 0);
  assert.ok(g.onBranch(c));
});

test('atalho: bots pegam o atalho e a volta conta igual para quem pega e para quem nao pega', () => {
  const players = Array.from({ length: 6 }, (_, i) => ({ id: i, name: 'B' + i, color: i, isBot: true }));
  const g = new Game(players, { track, cup: 'fast', seed: 4, mode: 'race' });
  g.debug.noCut = true;
  const rng = makeRng(3), br = new Map(g.cars.map((c) => [c.id, makeBrain(rng, 0.8)]));
  const used = new Set(), skipped = new Set(), deaths = [];
  const L = track.length, b = track.branches[0];
  for (let t = 0; t < 200 && g.state !== 'MATCH_END'; t += 1 / 60) {
    for (const c of g.cars) if (c.alive && c.near) { const r = think(br.get(c.id), c, g, 1 / 60); g.setInput(c.id, r.steer, false, r.rev); }
    g.update(1 / 60);
    for (const e of g.drainEvents()) if (e.type === 'dead' && ['offroad', 'stuck', 'cut'].includes(e.cause)) deaths.push(e.cause + '@' + ((g.cars[e.car].progress % L) / L).toFixed(2));
    for (const c of g.cars) {
      if (!c.alive || !c.near) continue;
      const key = c.id + ':' + Math.floor(c.progress / L), hit = track.branchAt(c.x, c.z);
      if (hit && hit.f > 0.12 && hit.f < 0.28) used.add(key);
      const lapS = c.progress % L;
      if (lapS > b.sTo + 5 && lapS < b.sTo + 30 && !used.has(key)) skipped.add(key);
    }
  }
  assert.ok(used.size >= 2, 'poucos bots no atalho: ' + used.size);
  assert.ok(skipped.size >= 2, 'todo mundo pegou o atalho: ' + skipped.size);
  assert.ok(g.cars.filter((c) => c.finished).length >= 4, 'bots terminaram a corrida: ' + g.cars.filter((c) => c.finished).length);
  for (const c of g.cars) if (c.finished) assert.ok(c.progress >= L * (testCircuit.laps ?? 3) - 1, 'volta contada');
  const nearBr = deaths.filter((d) => { const f = +d.split('@')[1]; return (d.startsWith('offroad') || d.startsWith('stuck')) && f > 0.42 && f < 0.62; });
  assert.ok(nearBr.length === 0, 'mortes perto do atalho: ' + nearBr.join(', '));
});
