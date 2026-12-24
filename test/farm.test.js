import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import farm from '../sim/tracks/farm.js';
import { Game } from '../sim/game.js';
import { placeCar, stepCar, DT } from '../sim/car.js';
import { buildScenery } from '../sim/scenery.js';

const track = buildTrack(farm);
const L = track.length;
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));
const ramps = (farm.hills || []).filter((h) => h.fall === 0);

test('fazenda: pista compacta (~4,4 mil u), curvas fechadas viaveis e trechos distantes separados', () => {
  assert.ok(L > 4000 && L < 6200, 'comprimento ' + L);
  assert.ok(track.minRadius() > 22, 'raio minimo ' + track.minRadius());
  for (let i = 0; i < track.N; i += 4) for (let j = i + 1; j < track.N; j += 4) {
    if (Math.min(j - i, track.N - (j - i)) * track.ds < 200) continue;
    assert.ok(Math.hypot(track.X[i] - track.X[j], track.Z[i] - track.Z[j]) >= 45, 'trechos colados');
  }
});

test('fazenda: quatro rampas em reta e o carro pousa na estrada', () => {
  assert.ok(ramps.length >= 4, 'rampas ' + ramps.length);
  for (const h of ramps) {
    const s0 = h.from * L, p = track.pointAt(s0);
    let worst = 0;
    for (let d = -40; d <= 90; d += 5) {
      const q = track.pointAt(s0 + d);
      worst = Math.max(worst, Math.abs((q.x - p.x) * -p.tz + (q.z - p.z) * p.tx));
    }
    assert.ok(worst <= 4, `rampa em ${h.from}: desvio do eixo ${worst.toFixed(1)} u`);
    const g = new Game(players(1), { track: buildTrack(farm), cup: 'fast', seed: 3 });
    const car = g.cars[0];
    placeCar(car, g.track, s0 - 90, 0);
    car.locked = false; car.state = 'run';
    car.vx = Math.cos(car.h) * 38; car.vz = Math.sin(car.h) * 38;
    let maxD = 0, air = false;
    for (let i = 0; i < 120 * 5; i++) {
      if (car.near && car.near.s > s0 + 100 && !car.air) break; // 2.0: depois do pouso vem curva fechada (a rota anda em ruas)
      stepCar(car, g.track, DT, []);
      car.steer = 0;
      maxD = Math.max(maxD, Math.abs(car.near.d));
      air = air || car.air;
    }
    assert.ok(air, `rampa ${h.from} nao lanca o carro`);
    assert.ok(maxD < g.track.hwAt(car.near.idx) + 2, `rampa ${h.from}: carro saiu da estrada (d=${maxD.toFixed(1)})`);
    assert.notEqual(car.state, 'wreck');
  }
});

test('fazenda: lavouras fora da estrada e sem arvores dentro; estruturas solidas fora da pista; agua sob a ponte', () => {
  const t = buildTrack(farm);
  const sc = buildScenery(t);
  assert.ok(t.fields.length > 25, 'lavouras ' + t.fields.length);
  for (const crop of ['corn', 'wheat', 'sunflower', 'plowed', 'pasture']) assert.ok(t.fields.some((f) => f.crop === crop), 'sem ' + crop);
  for (const f of t.fields) for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) {
    assert.ok(sc.dist(f.x + (dx * f.w) / 2, f.z + (dz * f.d) / 2) > t.halfWidth + t.verge + 10, 'lavoura na estrada');
  }
  for (const tr of sc.trees) assert.ok(!sc.inField(tr.x, tr.z), 'arvore dentro da lavoura');
  const edge = t.halfWidth + t.verge;
  for (const p of sc.props) {
    if (p.type === 'hay' || p.type === 'fuelbarrel' || p.breakable) continue; // destrutiveis e barris explosivos ficam na beira de proposito
    for (const c of p.cols) assert.ok(sc.dist(c.x, c.z) > edge + c.r + 2, `${p.type} invade a estrada`);
  }
  const b = farm.bridges[0], s = ((b.from + b.to) / 2) * L, p = t.pointAt(s);
  assert.ok(t.terrain.waterAt(p.x + p.nx * 26, p.z + p.nz * 26) && t.terrain.waterAt(p.x - p.nx * 26, p.z - p.nz * 26), 'acude sob a ponte');
});

test('fazenda: bots dao a volta pelas curvas fechadas sem ficar presos', async () => {
  const { makeRng } = await import('../sim/rng.js');
  const { makeBrain, think } = await import('../sim/ai.js');
  // sem armadilhas: a arvore que cai na estrada e caos de proposito; aqui so o tracado
  const g = new Game(players(6), { track: buildTrack({ ...farm, traps: [] }), cup: 'fast', seed: 5, mode: 'race' });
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
  assert.ok(bad.filter((d) => d.startsWith('stuck')).length <= 1, 'presos: ' + bad.join(', ')); // 1: carcaca na saida do desvio
  assert.ok(bad.length <= 3, 'saidas de pista: ' + bad.join(', '));
});

test('caixas das rampas: flutuam no meio do salto e o carro pega voando (as outras ficam no chao)', async () => {
  const { makeBrain, think } = await import('../sim/ai.js');
  const { makeRng } = await import('../sim/rng.js');
  const t2 = buildTrack({ ...farm, traps: [] });
  const g = new Game(players(1), { track: t2, cup: 'war', seed: 1 });
  const lips = ramps.map((h) => h.to * L);
  const air = g.items.boxes.filter((b) => b.h > 0);
  assert.ok(air.length >= 3 * 5, 'caixas no ar: ' + air.length);
  assert.ok(g.items.boxes.some((b) => !b.h), 'as outras continuam no chao');
  for (const b of air) assert.ok(lips.some((q) => b.s - q > 15 && b.s - q < 35), 'caixa no ar longe do labio: ' + b.s);
  // carro na velocidade de cruzeiro passa por cada rampa com caixa e pega no ar
  for (const q of lips.filter((q) => air.some((b) => Math.abs(b.s - q - 25) < 12))) {
    g.state = 'RACING'; g.time = 5; g.debug.noCut = true; g.debug.infinite = true;
    const c = g.cars[0]; placeCar(c, t2, q - 140, 0); c.locked = false; c.state = 'run'; c.item = null;
    for (const b of g.items.boxes) b.active = true;
    const br = makeBrain(makeRng(1), 0.9);
    let gotAir = false;
    for (let s = 0; s < 6 && !c.item; s += 1 / 120) { const r = think(br, c, g, 1 / 120); g.setInput(0, r.steer, false); g.update(1 / 120); if (c.item) gotAir = c.air; }
    assert.ok(c.item && gotAir, 'nao pegou a caixa no salto da rampa em ' + (q / L).toFixed(3));
  }
});
