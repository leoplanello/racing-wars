import test from 'node:test';
import assert from 'node:assert/strict';
import desert from '../sim/tracks/desert.js';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { makeBrain, think } from '../sim/ai.js';
import { placeCar, stepCar } from '../sim/car.js';
import { makeRng } from '../sim/rng.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'Bot ' + i, color: i, isBot: true }));

test('death mountain: ~7-8 mil u, curvas viaveis e trechos distantes separados (fora o viaduto)', () => {
  const tr = buildTrack(desert);
  assert.ok(tr.length > 7000 && tr.length < 8200, `comprimento ${tr.length}`);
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

test('death mountain: sem agua no terreno; sair da ponte bamba no meio da ravina cai no precipicio (chasm)', () => {
  const tr = buildTrack(desert);
  assert.equal(tr.terrain.noWater, true);
  assert.equal(tr.bridgeDeathCause, 'chasm');
  for (let i = 0; i < tr.N; i++) {
    assert.equal(tr.terrain.waterAt(tr.X[i], tr.Z[i]), false);
  }
  const g = new Game(players(2), { track: tr, cup: 'war', seed: 3 });
  g.state = 'RACING';
  const bi = tr.BRIDGE.findIndex((v, i) => v === 1 && tr.CH[i] !== 0);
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
  for (const h of desert.hills.filter((x) => x.height < 5)) { // rampas de salto (o viaduto e uma colina alta)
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
  for (let step = 0; step < 60 * 220; step++) {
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

const near = (tr, f) => Math.floor(f * tr.N);

test('death mountain: viaduto - quem passa por cima fica a ~11 u e quem passa por baixo fica no chao, sem bater entre si', () => {
  const tr = buildTrack(desert);
  // ponto do viaduto e da estrada de baixo que se cruzam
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
  assert.ok(tr.ELEV[up] - tr.ELEV[lo] > 9, `folga pequena: ${tr.ELEV[up]} x ${tr.ELEV[lo]}`);
  assert.ok(tr.terrain.heightAt(tr.X[lo], tr.Z[lo]) < tr.ELEV[lo] + 0.6, 'terreno cobre a estrada de baixo');
  const g = new Game(players(2), { track: tr, cup: 'war', seed: 3 });
  g.state = 'RACING';
  const [a, b] = g.cars;
  placeCar(a, tr, (up - 30) * tr.ds, 0); // em cima, chegando ao meio
  placeCar(b, tr, (lo - 30) * tr.ds, 0); // embaixo
  for (const c of [a, b]) { c.locked = false; c.state = 'run'; c.alive = true; c.vx = Math.cos(c.h) * 36; c.vz = Math.sin(c.h) * 36; }
  for (let k = 0; k < 120; k++) g.step(1 / 120);
  assert.ok(a.alive && b.alive, 'alguem morreu no cruzamento');
  assert.ok(a.y > 9 && Math.abs(a.near.idx - up) < 300, `carro de cima caiu de nivel: y=${a.y.toFixed(1)}`);
  assert.ok(b.y < 2 && Math.abs(b.near.idx - lo) < 300, `carro de baixo subiu: y=${b.y.toFixed(1)}`);
  // o viaduto tem mureta: nao da para sair pela lateral
  assert.equal(tr.hardWall(up, 1), true);
  assert.equal(tr.hardWall(up, -1), true);
});

test('death mountain: ponte bamba estreita (2 carros), cabeceiras em terra firme e balanca empurrando para o lado', () => {
  const tr = buildTrack(desert);
  const mid = near(tr, 0.414), end0 = near(tr, 0.3995);
  assert.ok(tr.HW[mid] < 4.2 && tr.HW[mid] > 3, `largura ${tr.HW[mid]}`);
  assert.ok(tr.terrain.heightAt(tr.X[end0], tr.Z[end0]) > tr.ELEV[end0] - 3.2, 'cabeceira solta no ar');
  assert.ok(tr.terrain.heightAt(tr.X[mid], tr.Z[mid]) < -15, 'sem ravina embaixo');
  const g = new Game(players(1), { track: tr, cup: 'war', seed: 3 });
  g.state = 'RACING'; g.time = 10;
  const c = g.cars[0];
  placeCar(c, tr, mid * tr.ds, 2.2); // peso fora do centro
  c.locked = false; c.state = 'run'; c.alive = true;
  const hz = g.hazards;
  for (let k = 0; k < 60; k++) hz.update(10 + k / 60, g);
  assert.ok(Math.abs(hz.bridge.a) > 0.05, `ponte nao balancou: ${hz.bridge.a}`);
});

test('death mountain: manada da tranco forte sem matar; cowboys atiram e o tiro so empurra', () => {
  const tr = buildTrack(desert);
  const g = new Game(players(1), { track: tr, cup: 'war', seed: 5 });
  g.state = 'RACING';
  const c = g.cars[0];
  const herd = g.hazards.list.find((h) => h.kind === 'herd');
  assert.ok(herd && herd.nonLethal);
  placeCar(c, tr, herd.s0 + herd.len / 2, 0);
  c.locked = false; c.state = 'run'; c.alive = true; c.vx = Math.cos(c.h) * 40; c.vz = Math.sin(c.h) * 40;
  herd.phase = 'active'; herd.lo = -30; herd.hi = 30;
  const v0 = Math.hypot(c.vx, c.vz);
  g.hazards.strike(herd, c, g);
  assert.ok(c.alive, 'manada matou');
  assert.ok(g.events.some((e) => e.type === 'hazardHit' && e.kind === 'herd'));
  const along = Math.abs(c.vx * Math.cos(c.h) + c.vz * Math.sin(c.h));
  assert.ok(along < v0 * 0.6, 'sem perder velocidade');
  // cowboys: com um carro no trecho, alguem mira e dispara; o carro continua vivo
  const g2 = new Game(players(1), { track: tr, cup: 'war', seed: 5 });
  g2.state = 'RACING';
  const k = g2.cars[0];
  const sec = desert.cowboys[0];
  placeCar(k, tr, (sec.from + 0.03) * tr.length, 6);
  k.locked = false; k.state = 'run'; k.alive = true;
  let shots = 0;
  for (let t = 5; t < 20; t += 1 / 60) {
    k.vx = Math.cos(k.h) * 2; k.vz = Math.sin(k.h) * 2; // quase parado: alvo facil
    g2.hazards.update(t, g2);
    shots += g2.events.filter((e) => e.type === 'shot').length;
    g2.events.length = 0;
  }
  assert.ok(shots > 0, 'nenhum cowboy atirou');
  assert.ok(k.alive, 'tiro matou');
});

test('death mountain: tornado levanta o carro sem matar e areia fofa deixa ~25% mais lento', () => {
  const tr = buildTrack(desert);
  const g = new Game(players(1), { track: tr, cup: 'war', seed: 5 });
  g.state = 'RACING';
  const c = g.cars[0];
  const w = g.hazards.winds[0];
  g.hazards.update(10, g);
  placeCar(c, tr, 0.07 * tr.length, 0);
  c.locked = false; c.state = 'run'; c.alive = true;
  c.x = w.x + 2; c.z = w.z; // perto do olho do redemoinho
  g.hazards.update(10, g);
  assert.ok(c.air && c.vy > 10, 'tornado nao levantou');
  assert.ok(c.alive);
  // areia fofa: velocidade final menor
  const run = (inSand) => {
    const gg = new Game(players(1), { track: tr, cup: 'war', seed: 5 });
    const car = gg.cars[0];
    const p = tr.sandPatches[0];
    placeCar(car, tr, 0.05 * tr.length, 0);
    car.locked = false; car.state = 'run'; car.alive = true;
    let v = 0;
    for (let k = 0; k < 600; k++) {
      if (inSand) { car.x = p.x; car.z = p.z; } else { car.x = p.x + 40; car.z = p.z; }
      stepCar(car, tr, 1 / 120, gg.events);
      v = car.speed;
    }
    return v;
  };
  const vs = run(true), vf = run(false);
  assert.ok(vs < vf * 0.85 && vs > vf * 0.6, `areia ${vs.toFixed(1)} x fora ${vf.toFixed(1)}`);
});
