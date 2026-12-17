import test from 'node:test';
import assert from 'node:assert/strict';
import volcano from '../sim/tracks/volcano.js';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { makeBrain, think } from '../sim/ai.js';
import { placeCar, stepCar } from '../sim/car.js';
import { makeRng } from '../sim/rng.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'Bot ' + i, color: i, isBot: true }));

test('vulcao: ~5-6 mil u, curvas viaveis e trechos distantes separados (fora o viaduto)', () => {
  const tr = buildTrack(volcano);
  assert.ok(tr.length > 5000 && tr.length < 6200, `comprimento ${tr.length}`);
  assert.ok(tr.minRadius() > 16, `curva fechada demais: ${tr.minRadius()}`);
  for (let i = 0; i < tr.N; i += 2) {
    for (let j = i + 2; j < tr.N; j += 2) {
      const ds = Math.min(j - i, tr.N - (j - i)) * tr.ds;
      if (ds < 240) continue;
      if (Math.abs(tr.ELEV[i] - tr.ELEV[j]) > 8) continue; // viaduto: niveis diferentes
      const d = Math.hypot(tr.X[i] - tr.X[j], tr.Z[i] - tr.Z[j]);
      assert.ok(d > tr.HW[i] + tr.HW[j] + 18, `trechos proximos em ${i}/${j}: ${d.toFixed(1)}`);
    }
  }
});

test('vulcao: maior parte fora de estrada (>=60%), areas largas e gargalos', () => {
  const tr = buildTrack(volcano);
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

test('vulcao: sair da ponte de basalto derrete na lava (causa lava)', () => {
  const tr = buildTrack(volcano);
  assert.equal(tr.terrain.lavaLake, true);
  assert.equal(tr.bridgeDeathCause, 'lava');
  const g = new Game(players(2), { track: tr, cup: 'war', seed: 3 });
  g.state = 'RACING';
  const bi = tr.BRIDGE.findIndex((v) => v === 1);
  assert.ok(bi >= 0);
  const c = g.cars[0];
  placeCar(c, tr, bi * tr.ds, tr.HW[bi] + tr.verge + 3);
  c.locked = false; c.state = 'run'; c.alive = true;
  for (let k = 0; k < 180 && c.alive; k++) g.step(1 / 120);
  assert.ok(!c.alive, 'carro devia derreter na lava');
  assert.equal(g.events.filter((e) => e.type === 'dead').pop().cause, 'lava');
});

test('vulcao: objetos solidos fora da pista, rampas lancam e pousam e bots completam a volta', () => {
  const tr = buildTrack(volcano);
  const g0 = new Game(players(1), { track: tr, cup: 'war', seed: 4 });
  g0.state = 'RACING';
  for (const c of tr.scenery.colliders) {
    if (c.kind === 'house' || c.kind === 'tree' || c.kind === 'rock' || c.kind === 'volcStation' || c.kind === 'jeep') {
      const nr = tr.nearest(c.x, c.z, -1, tr.newNear());
      assert.ok(Math.abs(nr.d) > tr.HW[nr.idx] + 1, `${c.kind} na pista d=${nr.d}`);
    }
  }
  for (const h of volcano.hills.filter((x) => x.height < 5)) { // rampas de salto (o viaduto e uma colina alta)
    const c = g0.cars[0];
    const s0 = ((h.from * tr.length - (h.rise ?? 22) - 20) + tr.length) % tr.length;
    placeCar(c, tr, s0, 0);
    c.locked = false; c.state = 'run'; c.alive = true;
    c.vx = Math.cos(c.h) * 42; c.vz = Math.sin(c.h) * 42;
    let airborne = false;
    for (let k = 0; k < 480; k++) {
      stepCar(c, tr, 1 / 120, g0.events);
      tr.nearest(c.x, c.z, c.near.idx, c.near);
      if (c.air) airborne = true;
      assert.ok(Math.abs(c.near.d) < tr.HW[c.near.idx] + tr.verge + 2, `saiu na rampa ${h.from}: d=${c.near.d}`);
    }
    assert.ok(airborne, `nao decolou na rampa ${h.from}`);
  }

  const gb = new Game(players(6), { track: tr, cup: 'war', seed: 9 });
  gb.debug.infinite = true;
  const rng = makeRng(9);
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

test('vulcao: viaduto em 8 - quem passa por cima fica no tabuleiro e quem passa por baixo fica no chao, sem bater', () => {
  const tr = buildTrack(volcano);
  let up = -1, lo = -1, bd = Infinity;
  for (let u = 0; u < tr.N; u++) {
    if (tr.BRIDGE[u] !== 2) continue;
    for (let i = 0; i < tr.N; i++) {
      if (Math.abs(i - u) < 600) continue;
      const d = Math.hypot(tr.X[i] - tr.X[u], tr.Z[i] - tr.Z[u]);
      if (d < bd) { bd = d; lo = i; up = u; }
    }
  }
  assert.ok(bd < 4, `a estrada de baixo nao cruza o viaduto (${bd.toFixed(1)})`);
  assert.ok(tr.ELEV[up] - tr.ELEV[lo] > 8.5, `folga pequena: ${tr.ELEV[up]} x ${tr.ELEV[lo]}`);
  assert.ok(tr.terrain.heightAt(tr.X[lo], tr.Z[lo]) < tr.ELEV[lo] + 0.6, 'terreno cobre a estrada de baixo');
  const g = new Game(players(2), { track: tr, cup: 'war', seed: 3 });
  g.state = 'RACING';
  const [a, b] = g.cars;
  placeCar(a, tr, (up - 30) * tr.ds, 0);
  placeCar(b, tr, (lo - 30) * tr.ds, 0);
  for (const c of [a, b]) { c.locked = false; c.state = 'run'; c.alive = true; c.vx = Math.cos(c.h) * 34; c.vz = Math.sin(c.h) * 34; }
  for (let k = 0; k < 120; k++) g.step(1 / 120);
  assert.ok(a.alive && b.alive, 'alguem morreu no cruzamento');
  assert.ok(a.y > tr.ELEV[lo] + 7 && Math.abs(a.near.idx - up) < 300, `carro de cima caiu de nivel: y=${a.y.toFixed(1)}`);
  assert.ok(b.y < tr.ELEV[lo] + 2 && Math.abs(b.near.idx - lo) < 300, `carro de baixo subiu: y=${b.y.toFixed(1)}`);
  assert.equal(tr.hardWall(up, 1), true);
});
