import test from 'node:test';
import assert from 'node:assert/strict';
import desert from '../sim/tracks/desert.js';
import { buildTrack, SURF } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { makeBrain, think } from '../sim/ai.js';
import { placeCar } from '../sim/car.js';
import { makeRng } from '../sim/rng.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'Bot ' + i, color: i, isBot: true }));
const run = (c, v) => { c.locked = false; c.state = 'run'; c.alive = true; c.vx = Math.cos(c.h) * v; c.vz = Math.sin(c.h) * v; };

test('death mountain: ~4-5 mil u, curvas viaveis e trechos distantes separados (fora a ponte sobre o canion)', () => {
  const tr = buildTrack(desert);
  assert.ok(tr.length > 3900 && tr.length < 5200, `comprimento ${tr.length}`);
  assert.ok(tr.minRadius() > 30, `curva fechada demais: ${tr.minRadius()}`);
  for (let i = 0; i < tr.N; i += 3) {
    for (let j = i + 3; j < tr.N; j += 3) {
      const ds = Math.min(j - i, tr.N - (j - i)) * tr.ds;
      if (ds < 240 || Math.abs(tr.ELEV[i] - tr.ELEV[j]) > 8) continue;
      const d = Math.hypot(tr.X[i] - tr.X[j], tr.Z[i] - tr.Z[j]);
      assert.ok(d > tr.HW[i] + tr.HW[j] + 18, `trechos proximos em ${i}/${j}: ${d.toFixed(1)}`);
    }
  }
});

test('death mountain: sem asfalto, sem perigo com hora marcada, sem cowboy atirando no carro, sem agua', () => {
  const tr = buildTrack(desert);
  for (let i = 0; i < tr.N; i++) assert.notEqual(tr.SURFACE[i], SURF.ASPHALT, `asfalto em ${i}`);
  assert.ok(!desert.hazards?.length, 'hazards marcados');
  assert.ok(!desert.cowboys?.length, 'cowboys que miram carros');
  assert.ok(!desert.sandPatches?.length, 'pocas de areia fofa (a areia tem a mesma aderencia em tudo)');
  assert.equal(tr.terrain.noWater, true);
  const g = new Game(players(4), { track: tr, cup: 'war', seed: 2 });
  g.state = 'RACING';
  for (const c of g.cars) { placeCar(c, tr, ((0.97 + c.id * 0.01) % 1) * tr.length, 0); run(c, 2); }
  for (let t = 0; t < 20; t += 1 / 60) {
    g.hazards.update(5 + t, g);
    assert.ok(!g.events.some((e) => e.type === 'shot' || e.type === 'aim'), 'alguem atirou num carro');
    g.events.length = 0;
  }
});

test('death mountain: a rampa da borda joga o carro no fundo do canion e ele pousa vivo (rapido e devagar)', () => {
  const tr = buildTrack(desert);
  const ramp = desert.hills[0];
  for (const v of [22, 40]) {
    const g = new Game(players(1), { track: tr, cup: 'war', seed: 1 });
    g.state = 'RACING';
    const c = g.cars[0];
    placeCar(c, tr, (ramp.from - 0.02) * tr.length, 0);
    run(c, v);
    let flew = false;
    for (let k = 0; k < 120 * 14 && c.near.idx / tr.N < 0.44; k++) {
      const e = Math.atan2(c.near.tz, c.near.tx) - c.h; // piloto que segura o meio da pista
      c.steer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(e), Math.cos(e)) * 2 - c.near.d * 0.05 - c.w * 0.1));
      g.step(1 / 120);
      if (c.air && c.y > tr.ELEV[c.near.idx] + 3) flew = true;
      assert.ok(c.alive && c.state === 'run', `v=${v}: ${c.state} em ${(c.near.idx / tr.N).toFixed(3)}`);
      assert.ok(Math.abs(c.near.d) < tr.HW[c.near.idx] + tr.verge + 2, `v=${v}: saiu do canion`);
    }
    assert.ok(flew, `v=${v}: nao voou da borda`);
    assert.ok(c.near.idx / tr.N >= 0.44 && c.y < 3, `v=${v}: nao chegou ao leito (y ${c.y.toFixed(1)})`);
  }
});

test('death mountain: canion com paredes altas dos dois lados do leito', () => {
  const tr = buildTrack(desert);
  for (let f = 0.42; f < 0.55; f += 0.01) {
    const i = Math.floor(f * tr.N), e = tr.HW[i] + tr.verge + 16;
    for (const sg of [-1, 1]) {
      const h = tr.terrain.heightAt(tr.X[i] + tr.NX[i] * e * sg, tr.Z[i] + tr.NZ[i] * e * sg);
      assert.ok(h > tr.ELEV[i] + 15, `parede baixa em ${f.toFixed(2)}: ${h.toFixed(1)}`);
    }
  }
});

test('death mountain: ponte bamba (2 carros) passa por cima do leito; cabeceiras em terra firme; cair do meio mata', () => {
  const tr = buildTrack(desert);
  const wb = desert.wobblyBridge;
  const mid = Math.floor(((wb.from + wb.to) / 2) * tr.N);
  assert.ok(tr.HW[mid] < 4.2 && tr.HW[mid] > 3, `largura ${tr.HW[mid]}`);
  for (const f of [wb.from + 0.001, wb.to - 0.001]) {
    const i = Math.floor(f * tr.N);
    assert.ok(tr.terrain.heightAt(tr.X[i], tr.Z[i]) > tr.ELEV[i] - 3.5, 'cabeceira solta no ar');
  }
  // o leito do canion passa por baixo
  let lo = -1, bd = Infinity;
  for (let i = 0; i < tr.N; i++) {
    if (Math.abs(i - mid) < 400) continue;
    const d = Math.hypot(tr.X[i] - tr.X[mid], tr.Z[i] - tr.Z[mid]);
    if (d < bd) { bd = d; lo = i; }
  }
  assert.ok(bd < 8 && tr.ELEV[mid] - tr.ELEV[lo] > 20, `leito nao passa sob a ponte (${bd.toFixed(1)}, ${tr.ELEV[lo]})`);
  // carro em cima e carro embaixo ao mesmo tempo: cada um no seu nivel
  const g = new Game(players(2), { track: tr, cup: 'war', seed: 3 });
  g.state = 'RACING'; g.debug.noCut = true; // os dois estao a meia volta de distancia: a camera cortaria o de tras
  const [a, b] = g.cars;
  placeCar(a, tr, (mid - 40) * tr.ds, 0); run(a, 24);
  placeCar(b, tr, (lo - 40) * tr.ds, 0); run(b, 30);
  for (let k = 0; k < 160; k++) g.step(1 / 120);
  assert.ok(a.alive && b.alive, 'alguem morreu no cruzamento');
  assert.ok(a.y > 20 && b.y < 3, `niveis trocados: ${a.y.toFixed(1)} / ${b.y.toFixed(1)}`);
  // sair pela lateral no meio da ponte: cai e morre
  const g2 = new Game(players(1), { track: tr, cup: 'war', seed: 3 });
  g2.state = 'RACING';
  const c = g2.cars[0];
  placeCar(c, tr, mid * tr.ds, tr.HW[mid] + tr.verge + 3);
  run(c, 0);
  for (let k = 0; k < 240 && c.state !== 'falling'; k++) g2.step(1 / 120);
  assert.equal(c.state, 'falling');
  assert.equal(c.fallCause, 'chasm');
});

test('death mountain: a ponte balanca com o peso', () => {
  const tr = buildTrack(desert);
  const wb = desert.wobblyBridge;
  const g = new Game(players(1), { track: tr, cup: 'war', seed: 3 });
  g.state = 'RACING'; g.time = 10;
  const c = g.cars[0];
  placeCar(c, tr, ((wb.from + wb.to) / 2) * tr.length, 2.2);
  run(c, 0);
  for (let k = 0; k < 60; k++) g.hazards.update(10 + k / 60, g);
  assert.ok(Math.abs(g.hazards.bridge.a) > 0.05, `ponte nao balancou: ${g.hazards.bridge.a}`);
});

test('death mountain: manada sempre galopando cruza a pista; trem cruza uma vez; nenhum dos dois mata', () => {
  const tr = buildTrack(desert);
  const g = new Game(players(1), { track: tr, cup: 'war', seed: 5 });
  g.state = 'RACING';
  const herd = g.hazards.movers.find((m) => m.kind === 'horse');
  const train = g.hazards.movers.find((m) => m.kind === 'train');
  assert.ok(herd.units.length >= 25, 'manada pequena');
  const near = tr.newNear();
  let onRoad = 0;
  for (let i = 0; i < herd.n; i += 3) { tr.nearest(herd.X[i], herd.Z[i], -1, near); if (Math.abs(near.d) < tr.HW[near.idx]) onRoad++; }
  assert.ok(onRoad > 0, 'manada nunca cruza a pista');
  let cross = 0, inside = false;
  for (let i = 0; i < train.n; i++) { tr.nearest(train.X[i], train.Z[i], -1, near); const on = Math.abs(near.d) < tr.HW[near.idx]; if (on && !inside) cross++; inside = on; }
  assert.equal(cross, 1, `trem cruza ${cross} vezes`);
  const c = g.cars[0];
  placeCar(c, tr, 0.1 * tr.length, 0);
  for (const m of [herd, train]) {
    g.hazards.update(9, g);
    const u = m.units.find((x) => !x.hidden);
    run(c, 30); c.x = u.x; c.z = u.z; c.y = u.y; c.moverHitT = 0; g.events.length = 0;
    g.hazards.update(9, g);
    assert.ok(c.alive, m.kind + ' matou');
    assert.ok(g.events.some((e) => e.type === 'moverHit' && e.kind === m.kind), m.kind + ' nao bateu');
  }
});

test('death mountain: tornado levanta o carro sem matar', () => {
  const tr = buildTrack(desert);
  const g = new Game(players(1), { track: tr, cup: 'war', seed: 5 });
  g.state = 'RACING';
  const c = g.cars[0];
  const w = g.hazards.winds[0];
  g.hazards.update(10, g);
  placeCar(c, tr, desert.dustDevils[0].from * tr.length, 0);
  run(c, 0);
  c.x = w.x + 2; c.z = w.z;
  g.hazards.update(10, g);
  assert.ok(c.air && c.vy > 10, 'tornado nao levantou');
  assert.ok(c.alive);
});

test('death mountain: bots dao a volta sem travar', () => {
  const tr = buildTrack(desert);
  const gb = new Game(players(6), { track: tr, cup: 'war', seed: 7 });
  gb.debug.infinite = true;
  const rng = makeRng(7);
  const brains = gb.cars.map(() => makeBrain(rng, 0.8));
  gb.state = 'RACING';
  for (const c of gb.cars) c.locked = false;
  let maxProg = 0;
  for (let step = 0; step < 60 * 200; step++) {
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
