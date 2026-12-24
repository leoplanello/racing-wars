import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import ponte from '../sim/tracks/testcircuit.js';
import { Game } from '../sim/game.js';
import { makeRng } from '../sim/rng.js';
import { makeBrain, think } from '../sim/ai.js';
import { buildScenery, PROPS } from '../sim/scenery.js';

const track = buildTrack(ponte);
const L = track.length;
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));

test('Ponte do Rio 2.0: vila de ~4 mil u, curvas fechadas viaveis, trechos separados e nada solido na rua', () => {
  assert.ok(L > 3500 && L < 5000, 'comprimento ' + L);
  assert.ok(track.minRadius() > 20, 'raio minimo ' + track.minRadius());
  for (let i = 0; i < track.N; i += 4) for (let j = i + 1; j < track.N; j += 4) {
    if (Math.min(j - i, track.N - (j - i)) * track.ds < 200) continue;
    assert.ok(Math.hypot(track.X[i] - track.X[j], track.Z[i] - track.Z[j]) >= 45, 'trechos colados');
  }
  const near = track.newNear(), scen = buildScenery(track);
  for (const k of ['houses', 'props', 'trees', 'rocks']) for (const o of scen[k] || []) {
    if (o.x === undefined || o.type === 'fuelbarrel' || PROPS[o.type]?.knock || PROPS[o.type]?.breakable) continue; // quebraveis podem ficar no caminho
    track.nearest(o.x, o.z, -1, near);
    assert.ok(Math.abs(near.d) > track.HW[near.idx] + 1, `${k} ${o.type || ''} na rua em ${o.x.toFixed(0)},${o.z.toFixed(0)}`);
    if (k === 'houses') assert.ok(!track.branchAt(o.x, o.z, 4), `casa no desvio em ${o.x.toFixed(0)},${o.z.toFixed(0)}`);
  }
  assert.equal(track.branches.length, 2);
  assert.ok(ponte.bigActions.length >= 2);
});

test('Ponte do Rio 2.0: bots dao a corrida inteira pelas curvas fechadas', () => {
  // sem armadilhas: a arvore que cai na estrada e caos de proposito; aqui so o tracado
  const g = new Game(players(6), { track: buildTrack({ ...ponte, traps: [] }), cup: 'fast', seed: 5, mode: 'race' });
  g.debug.noCut = true;
  const rng = makeRng(9), br = new Map(g.cars.map((c) => [c.id, makeBrain(rng, 0.8)]));
  const bad = [];
  for (let t = 0; t < 480 && g.state !== 'MATCH_END'; t += 1 / 60) {
    for (const c of g.cars) if (c.alive && c.near) { const r = think(br.get(c.id), c, g, 1 / 60); g.setInput(c.id, r.steer, false, r.rev); }
    g.update(1 / 60);
    for (const e of g.drainEvents()) if (e.type === 'dead' && ['offroad', 'stuck'].includes(e.cause)) bad.push(e.cause + '@' + ((g.cars[e.car].progress % L) / L).toFixed(2));
  }
  const done = g.cars.filter((c) => c.finished).length;
  assert.ok(done >= 4, 'bots que terminaram: ' + done + ' (' + bad.join(', ') + ')');
  assert.ok(bad.length <= 4, 'resgates e saidas: ' + bad.join(', '));
});
