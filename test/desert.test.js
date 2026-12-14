import test from 'node:test';
import assert from 'node:assert/strict';
import desert from '../sim/tracks/desert.js';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { makeBrain, think } from '../sim/ai.js';
import { placeCar, stepCar } from '../sim/car.js';
import { makeRng } from '../sim/rng.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'Bot ' + i, color: i, isBot: true }));

test('death mountain: ~5-6 mil u, curvas viaveis e trechos distantes separados', () => {
  const tr = buildTrack(desert);
  assert.ok(tr.length > 5000 && tr.length < 6200, `comprimento ${tr.length}`);
  assert.ok(tr.minRadius() > 16, `curva fechada demais: ${tr.minRadius()}`);
  for (let i = 0; i < tr.N; i += 2) {
    for (let j = i + 2; j < tr.N; j += 2) {
      const ds = Math.min(j - i, tr.N - (j - i)) * tr.ds;
      if (ds < 240) continue;
      const d = Math.hypot(tr.X[i] - tr.X[j], tr.Z[i] - tr.Z[j]);
      assert.ok(d > tr.HW[i] + tr.HW[j] + 18, `trechos proximos em ${i}/${j}: ${d.toFixed(1)}`);
    }
  }
});

test('death mountain: maior parte fora de estrada (>=60%), plateau/cidade larga e gargalos', () => {
  const tr = buildTrack(desert);
  let unm = 0, minHW = 999, maxHW = 0;
  for (let i = 0; i < tr.N; i++) {
    if (tr.UNMARKED[i]) unm++;
    minHW = Math.min(minHW, tr.HW[i]);
    maxHW = Math.max(maxHW, tr.HW[i]);
  }
  assert.ok(unm / tr.N >= 0.6, `unmarked ${unm / tr.N}`);
  assert.ok(minHW <= 7.5, `sem gargalo estreito: ${minHW}`);
  assert.ok(maxHW >= 22, `sem area larga: ${maxHW}`);
});

test('death mountain: sem agua no terreno; sair da ponte de corda cai no precipicio (chasm)', () => {
  const tr = buildTrack(desert);
  assert.equal(tr.terrain.noWater, true);
  assert.equal(tr.bridgeDeathCause, 'chasm');
  for (let i = 0; i < tr.N; i++) {
    assert.equal(tr.terrain.waterAt(tr.X[i], tr.Z[i]), false);
  }
  const g = new Game(players(2), { track: tr, cup: 'war', seed: 3 });
  g.state = 'RACING';
  const bi = tr.BRIDGE.findIndex((v) => v === 1);
  assert.ok(bi >= 0);
  const c = g.cars[0];
  placeCar(c, tr, bi * tr.ds, tr.HW[bi] + tr.verge + 3);
  c.locked = false; c.state = 'run'; c.alive = true;
  for (let k = 0; k < 180 && c.state !== 'falling'; k++) g.step(1 / 120);
  assert.equal(c.state, 'falling');
  assert.equal(c.fallCause, 'chasm');
});

test('death mountain: objetos fora da estrada, rampas lancam e pousam e bots completam a volta', () => {
  const tr = buildTrack(desert);
  const g0 = new Game(players(1), { track: tr, cup: 'war', seed: 4 });
  g0.state = 'RACING';
  for (const c of tr.scenery.colliders) {
    if (c.kind === 'house' || c.kind === 'tree' || c.kind === 'rock') {
      const nr = tr.nearest(c.x, c.z, -1, tr.newNear());
      assert.ok(Math.abs(nr.d) > tr.HW[nr.idx] + 1, `${c.kind} na pista d=${nr.d}`);
    }
  }
  // dinamites sao explosivas
  assert.ok(tr.scenery.pumps.some((p) => p.type === 'dynamite'), 'dinamites registradas em pumps');

  // testar pouso das 2 rampas
  const g = g0;
  for (const h of desert.hills) {
    const c = g.cars[0];
    const s0 = ((h.from * tr.length - (h.rise ?? 24) - 20) + tr.length) % tr.length;
    placeCar(c, tr, s0, 0);
    c.locked = false; c.state = 'run'; c.alive = true;
    c.vx = Math.cos(c.h) * 42; c.vz = Math.sin(c.h) * 42;
    let airborne = false;
    for (let k = 0; k < 480; k++) {
      stepCar(c, tr, 1 / 120, g.events);
      tr.nearest(c.x, c.z, c.near.idx, c.near);
      if (c.air) airborne = true;
      assert.ok(Math.abs(c.near.d) < tr.HW[c.near.idx] + tr.verge + 2, `saiu na rampa ${h.from}: d=${c.near.d}`);
    }
    assert.ok(airborne, `nao decolou na rampa ${h.from}`);
  }

  // bots dao a volta sem travar
  const gb = new Game(players(6), { track: tr, cup: 'war', seed: 7 });
  gb.debug.infinite = true;
  const rng = makeRng(7);
  const brains = gb.cars.map((c) => makeBrain(rng, 0.8));
  gb.state = 'RACING';
  for (const c of gb.cars) c.locked = false;
  let maxProg = 0;
  for (let step = 0; step < 60 * 160; step++) {
    for (let i = 0; i < gb.cars.length; i++) {
      const c = gb.cars[i];
      if (!c.alive || !c.near) continue;
      const r = think(brains[i], c, gb, 1 / 60);
      gb.setInput(c.id, r.steer, r.fire, r.rev);
    }
    gb.update(1 / 60);
    for (const c of gb.cars) maxProg = Math.max(maxProg, c.progress);
    if (maxProg >= tr.length) break;
  }
  assert.ok(maxProg >= tr.length, `bots avancaram apenas ${maxProg.toFixed(0)}/${tr.length.toFixed(0)}`);
});
