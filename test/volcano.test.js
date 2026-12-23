import test from 'node:test';
import assert from 'node:assert/strict';
import volcano from './fixtures/volcano.js';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { makeBrain, think } from '../sim/ai.js';
import { placeCar, stepCar } from '../sim/car.js';
import { makeRng } from '../sim/rng.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'Bot ' + i, color: i, isBot: true }));

test('vulcao: ~4-5 mil u, curvas viaveis e trechos distantes separados (fora o viaduto)', () => {
  const tr = buildTrack(volcano);
  assert.ok(tr.length > 4000 && tr.length < 5400, `comprimento ${tr.length}`);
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

test('vulcao: mar afunda (nao e lava) e canal de lava queima', () => {
  const tr = buildTrack(volcano);
  const T = tr.terrain;
  assert.equal(T.lavaLake, false);
  // mar ao sul da praia
  assert.ok(T.waterAt(0, 760) && !T.lavaAt(0, 760), 'mar devia ser agua comum');
  const drop = (x, z) => {
    const g = new Game(players(1), { track: tr, cup: 'war', seed: 2 });
    g.state = 'RACING'; g.debug.noCut = true;
    const c = g.cars[0];
    placeCar(c, tr, 0, 0);
    c.locked = false; c.state = 'run'; c.alive = true; c.x = x; c.z = z; c.vx = c.vz = 0;
    for (let k = 0; k < 600 && c.alive; k++) g.step(1 / 120);
    return g.events.filter((e) => e.type === 'dead').pop()?.cause;
  };
  assert.equal(drop(0, 720), 'fall');
  let lava = null;
  for (let x = -460; x < -60 && !lava; x += 4) for (let z = 0; z < 360 && !lava; z += 4) if (T.lavaAt(x, z)) lava = [x, z];
  assert.ok(lava, 'sem canal de lava');
  assert.equal(drop(...lava), 'lava');
});

test('vulcao: atalho da cachoeira tem duas faixas separadas por rocha', () => {
  const tr = buildTrack(volcano);
  new Game(players(1), { track: tr, cup: 'war', seed: 5 }); // monta o cenario
  // so as rochas do trecho da cachoeira (as ruinas da selva tambem usam mossRock, fora da pista)
  const rocks = tr.scenery.colliders.filter((c) => c.kind === 'mossRock' && Math.abs(tr.nearest(c.x, c.z, -1, tr.newNear()).s / tr.length - 0.233) < 0.03);
  assert.ok(rocks.length >= 4, 'sem rocha no meio');
  for (const r of rocks) {
    const nr = tr.nearest(r.x, r.z, -1, tr.newNear());
    assert.ok(Math.abs(nr.d) < tr.HW[nr.idx] - 8, `rocha fora do meio: d=${nr.d.toFixed(1)} hw=${tr.HW[nr.idx]}`);
  }
  // as duas faixas (dentro, colada no lago, e fora) ficam livres de rocha, sobre a pista e em terra firme
  const T = tr.terrain;
  for (let f = 0.222; f <= 0.245; f += 0.001) {
    const i = Math.floor(f * tr.N), hw = tr.HW[i];
    for (const d of [-hw + 3, 4, hw - 3]) {
      const x = tr.X[i] + tr.NX[i] * d, z = tr.Z[i] + tr.NZ[i] * d;
      for (const r of rocks) assert.ok(Math.hypot(r.x - x, r.z - z) > r.r + 1.5, `faixa d=${d} bate na rocha em ${f.toFixed(3)}`);
      assert.ok(!T.waterAt(x, z), `faixa d=${d} na agua em ${f.toFixed(3)}`);
    }
  }
});

test('vulcao: transbordo de lava so na ultima volta e so na metade oeste da ponte', () => {
  const tr = buildTrack(volcano);
  const hz = volcano.hazards.find((h) => h.finalLap);
  const s = ((hz.from + hz.to) / 2) * tr.length;
  const run = (lap, d) => {
    const g = new Game(players(3), { track: tr, cup: 'war', seed: 6 }); // 3 carros: a morte de um nao encerra a rodada
    g.state = 'RACING'; g.debug.noCut = true;
    const [lead, c, third] = g.cars;
    placeCar(third, tr, 0.1 * tr.length, 0);
    third.locked = false; third.state = 'run'; third.alive = true;
    placeCar(lead, tr, 0.2 * tr.length, 0);
    lead.locked = false; lead.state = 'run'; lead.alive = true; lead.progress = (lap - 1) * tr.length + 0.2 * tr.length;
    placeCar(c, tr, s, d);
    c.locked = false; c.state = 'run'; c.alive = true; c.vx = c.vz = 0; c.progress = (lap - 1) * tr.length + s;
    g.hazards.lapBase = 0; // a volta conta a partir do nascer da rodada (progresso zero aqui)
    for (let k = 0; k < 120; k++) { lead.progress = (lap - 1) * tr.length + 0.2 * tr.length; g.step(1 / 120); }
    return { alive: c.alive, phase: g.hazards.list[volcano.hazards.indexOf(hz)].phase, cause: g.events.filter((e) => e.type === 'dead').pop()?.cause };
  };
  assert.equal(run(1, 10).phase, 'idle');
  assert.equal(run(1, 10).alive, true);
  assert.equal(run(2, 10).phase, 'warn');
  assert.equal(run(2, 10).alive, true, 'aviso nao mata');
  const last = run(3, 10);
  assert.equal(last.phase, 'active');
  assert.equal(last.alive, false);
  assert.equal(last.cause, 'lava');
  assert.equal(run(3, -12).alive, true, 'metade leste devia continuar segura');
});

test('vulcao: bomba de lava so queima no impacto (a sombra nao mata)', () => {
  const tr = buildTrack(volcano);
  const g = new Game(players(1), { track: tr, cup: 'war', seed: 7 });
  g.state = 'RACING'; g.debug.noCut = true;
  const id = volcano.hazards.findIndex((h) => h.bombs);
  const h = g.hazards.list[id];
  const p = h.pools[0];
  const c = g.cars[0];
  placeCar(c, tr, 0, 0);
  c.locked = false; c.state = 'run'; c.alive = true; c.x = p.x; c.z = p.z; c.y = p.y;
  let sawWarn = false;
  for (let k = 0; k < 120 * 30 && c.alive; k++) {
    c.x = p.x; c.z = p.z; c.vx = c.vz = 0;
    g.step(1 / 120);
    if (h.phase === 'warn') { sawWarn = true; assert.ok(c.alive, 'a sombra matou'); }
  }
  assert.ok(sawWarn, 'nunca avisou');
  assert.equal(c.alive, false, 'impacto devia queimar');
  assert.equal(g.events.filter((e) => e.type === 'dead').pop().cause, 'lava');
});

test('vulcao: objetos solidos fora da pista, rampas lancam e pousam e bots completam a volta', () => {
  const tr = buildTrack(volcano);
  const g0 = new Game(players(1), { track: tr, cup: 'war', seed: 4 });
  g0.state = 'RACING';
  for (const c of tr.scenery.colliders) {
    if (c.kind === 'house' || c.kind === 'tree' || c.kind === 'rock' || c.kind === 'hut') {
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
