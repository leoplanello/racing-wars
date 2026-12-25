// Cerca branca nas fazendas: quebra ao toque e deixa passar, sem ponto de estilo e sem parede invisivel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { Routes } from '../sim/routes.js';
import { DT } from '../sim/car.js';
import fazenda from '../sim/tracks/fazenda.js';
import farm from '../sim/tracks/farm.js';
import farmV1 from '../sim/tracks/farm-v1.js';
import { bots, place } from './fixtures/europa.js';

const track = buildTrack(fazenda);
const game = () => { const g = new Game(bots(1), { track, seed: 5 }); g.luck = null; g.state = 'RACING'; g.debug.infinite = g.debug.noCut = true; return g; };

for (const b of track.branches.filter((q) => q.picket || (q.soft && !q.door))) test(`Fazenda: cerca branca de "${b.name}" quebra e o atalho vai ate o fim`, () => {
  const g = game(), c = g.cars[0], R = g.routes; let f = 0;
  place(g, 0, b.sFrom - 12); g.time = 10;
  if (b.picket) assert.equal(R.open(b), false);
  assert.ok(!R.obs.some((o) => R.gates[track.branches.indexOf(b)].includes(o)), 'portao solido');
  for (let t = 0; t < 40 && f < 0.97; t += DT) {
    const want = track.branchPoint(b, Math.min(1, f + 11 / b.len), {}), q = track.branchPoint(b, f, {}), e = Math.atan2(want.z - c.z, want.x - c.x) - c.h;
    g.setInput(0, Math.max(-1, Math.min(1, Math.atan2(Math.sin(e), Math.cos(e)) * 3)), false); g.update(DT); g.drainEvents();
    if ((want.x - c.x) * q.tx + (want.z - c.z) * q.tz < 11 || Math.hypot(q.x - c.x, q.z - c.z) < 9) f = Math.min(1, f + (c.speed * DT) / b.len);
    assert.ok(c.alive && c.state !== 'falling', `${c.state} em ${f.toFixed(2)}`);
    if (b.picket && R.broken.has(b)) assert.equal(R.isRoute(b), false, 'atalho quebrado nao e a rota oficial');
  }
  const p = track.branchPoint(b, f, {});
  assert.ok(f >= 0.97 && Math.hypot(p.x - c.x, p.z - c.z) < 14, `parou em ${f.toFixed(2)} (${c.x | 0},${c.z | 0}), v ${c.speed | 0}`);
  if (!b.picket) return;
  assert.ok(R.broken.has(b) && R.open(b));
  const phone = new Routes(track); // o celular recebe por indice (routeState em main.js)
  phone.apply(R.d, [...R.doors], -1, [...R.broken].map((o) => track.branches.indexOf(o)));
  assert.ok(phone.open(b) && !phone.isRoute(b));
});

test('Farm Jump (nova e V1): fora das pontes nao ha parede na beira da pista', () => {
  for (const def of [farm, farmV1]) {
    const t = buildTrack(def), bad = [];
    for (let i = 0; i < t.N; i++) for (const d of [-1, 1]) if (!t.BRIDGE[i] && t.hardWall(i, d)) bad.push(i);
    assert.deepEqual(bad, [], def.id);
  }
});
