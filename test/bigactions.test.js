import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../sim/game.js';
import { buildTrack } from '../sim/track.js';
import { BIG, KINDS, bigDur } from '../sim/bigactions.js';
import lab from '../sim/tracks/lab.js';
import { makeBrain, think } from '../sim/ai.js';
import { makeRng } from '../sim/rng.js';

const track = buildTrack(lab);
const mk = (n = 4) => new Game(Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track, seed: 3 });
const run = (g, s) => { for (let t = 0; t < s; t += 1 / 120) g.update(1 / 120); };

test('campo de provas: cada acao grande tem desvio e cargas', () => {
  const g = mk();
  assert.equal(g.big.sites.length, 12);
  for (const t of g.big.sites) { assert.ok(t.br, t.name + ' sem desvio'); assert.ok(t.charges.length >= 2); assert.ok(t.detourAt && t.detour); }
  // 2.0: um de cada tipo (os do Rio, da Europa e da Fazenda so existem la: rio, europa e fazenda.test.js)
  const rio = new Set(['worksite', 'landslide', 'laje', 'dam', 'clocktower', 'fortress', 'train', 'ship', 'plane', 'grain', 'watertower', 'derail', 'stampede', 'harvesters', 'haytruck', 'pipe', 'freight']);
  assert.deepEqual([...new Set(g.big.sites.map((t) => t.kind))].sort(), Object.keys(KINDS).filter((k) => !rio.has(k)).sort());
});

test('ponte: cargas em sequencia, desaba, e quem esta nela despenca com credito para quem acionou', () => {
  const g = mk(2);
  g.debug.noCut = true; // os carros sao postos a mao longe um do outro
  run(g, 5);
  const t = g.big.sites.find((s) => s.bridge);
  const [a, b] = g.cars;
  a.bar = 3;
  // b em cima da ponte, a bem atras
  const place = (c, s) => { const p = g.track.pointAt(s); c.x = p.x; c.z = p.z; c.y = g.track.elevAt(s); c.h = Math.atan2(p.tz, p.tx); c.vx = c.vz = 0; c.progress = s; g.track.nearest(c.x, c.z, -1, c.near); };
  const charges = [];
  g.big.arm(t, g, a.id);
  place(b, t.s);
  for (let k = 0; k < 600 && t.state !== 'down'; k++) { place(b, t.s); g.update(1 / 120); for (const e of g.drainEvents()) if (e.type === 'bigCharge') charges.push(e.k); }
  assert.equal(t.state, 'down');
  assert.deepEqual(charges, t.charges.map((_, i) => i), 'cargas uma depois da outra');
  // despencou (ou explodiu com a carga embaixo) e a eliminacao conta para quem acionou
  let dead = null;
  for (let k = 0; k < 600 && !dead; k++) { g.update(1 / 120); for (const e of g.drainEvents()) if (e.type === 'dead' && e.car === b.id) dead = e; }
  assert.ok(dead, 'b morreu');
  assert.equal(dead.by, a.id);
});

test('a grade de largada nasce no desvio oficial (nunca no trecho derrubado)', () => {
  const g = mk(4);
  const t = g.big.sites[1];
  t.state = 'down';
  assert.equal(g.big.blockedAt(t.s), true);
  // com desvio ativo, a grade nasce sobre o desvio oficial
  g.startRound(t.s);
  for (const c of g.cars) {
    const h = g.track.branchAt(c.x, c.z, 3);
    assert.ok(h && h.b === t.br, 'carro nasceu no desvio oficial');
    assert.equal(c.place, 'route');
  }
  // sem desvio, a grade nunca nasce sobre o trecho derrubado
  const prevBr = t.br;
  t.br = null;
  assert.equal(g.gridClear(t.s, 4), false);
  t.br = prevBr;
});

test('com a ponte no chao os bots seguem pelo desvio e completam a volta sem morrer no vao', () => {
  const g = mk(4);
  run(g, 4.5);
  for (const t of g.big.sites) { g.big.arm(t, g, -1); }
  run(g, 6); // tudo no chao
  assert.ok(g.big.sites.every((t) => t.state === 'down'));
  g.startRound(g.track.length * 0.4);
  g.timer = 0.01;
  const deaths = [], rng = makeRng(3);
  const br = new Map(g.cars.map((c) => [c.id, makeBrain(rng, 0.7)]));
  for (let s = 0; s < 75; s += 1 / 60) {
    for (const c of g.cars) if (c.alive && c.near) { const r = think(br.get(c.id), c, g, 1 / 60); g.setInput(c.id, r.steer, false); }
    g.update(1 / 60);
    for (const e of g.drainEvents()) if (e.type === 'dead') deaths.push(e.cause);
    if (g.state !== 'RACING' && g.state !== 'COUNTDOWN') break;
  }
  const passed = g.cars.filter((c) => c.progress > g.track.length * 0.76).length;
  assert.ok(passed >= 3, `bots passaram as estruturas: ${passed}/4, mortes: ${deaths.join(',')}`);
  assert.ok(!deaths.includes('chasm'), 'ninguem cai no vao da ponte: ' + deaths.join(','));
  assert.ok(!deaths.includes('big'), 'ninguem bate no entulho pelo desvio: ' + deaths.join(','));
});

// 1.1.3: entulho sem parede invisivel
const placeAt = (g, c, x, z, h, sp = 0) => {
  c.x = x; c.z = z; g.track.nearest(x, z, -1, c.near); c.y = g.track.elevAt(c.near.s); c.h = h;
  c.vx = Math.cos(h) * sp; c.vz = Math.sin(h) * sp; c.progress = c.near.s;
};

test('2.0: entulho em pilha fechada (sem vao para um carro); so quem esta embaixo de um pedaco explode na queda', () => {
  const g = mk(3);
  g.debug.noCut = true;
  run(g, 5);
  for (const c of g.cars) c.god = false;
  const t = g.big.sites.find((s) => s.kind === 'building');
  assert.ok(t.rubble.length >= 30, 'muito entulho: ' + t.rubble.length);
  // nenhum ponto da largura da pista (fileira do meio) fica livre para o carro (raio do casco 0,7)
  const q = g.track.pointAt(t.s), hw = g.track.HW[q.idx] + g.track.verge;
  for (let d = -hw; d <= hw; d += 0.25) { const x = q.x + q.nx * d, z = q.z + q.nz * d; assert.ok(t.rubble.some((r) => Math.hypot(r.x - x, r.z - z) < r.r + 0.7), `vao em d=${d}`); }
  const [a, b, c] = g.cars;
  const r0 = t.rubble[0];
  // b fica embaixo de um pedaco; c fica longe de todos (no vao, ou fora do trecho)
  let free = null;
  for (let d = -hw; d <= hw && !free; d += 0.5) {
    for (const ds of [-20, -14, 14, 20]) { const p = g.track.pointAt(t.s + ds); const x = p.x + p.nx * d, z = p.z + p.nz * d; if (t.rubble.every((r) => Math.hypot(r.x - x, r.z - z) > r.r + 3)) { free = [x, z]; break; } }
  }
  g.big.arm(t, g, a.id);
  const h = Math.atan2(q.tz, q.tx);
  let deadB = null, deadC = null;
  for (let k = 0; k < 900 && t.state !== 'down'; k++) {
    placeAt(g, b, r0.x, r0.z, h); placeAt(g, c, free[0], free[1], h);
    g.update(1 / 120);
    for (const e of g.drainEvents()) if (e.type === 'dead') { if (e.car === b.id) deadB = e; if (e.car === c.id) deadC = e; }
  }
  for (const e of g.drainEvents()) if (e.type === 'dead') { if (e.car === b.id) deadB = e; if (e.car === c.id) deadC = e; }
  assert.equal(t.state, 'down');
  assert.ok(deadB || !b.alive, 'quem esta embaixo explode');
  assert.equal(deadB?.by ?? a.id, a.id);
  assert.ok(!deadC && c.alive, 'quem esta longe dos pedacos sobrevive');
});

test('1.8.0: bater no entulho ja caido (rapido ou devagar) so raspa e nao explode; so morre se cair em cima', () => {
  for (const sp of [40, 8]) {
    const g = mk(2);
    run(g, 5);
    const t = g.big.sites.find((s) => s.kind === 'tower');
    t.state = 'down';
    for (const r of t.rubble) { r.active = true; g.big.obstacles.push(r); }
    const [, b] = g.cars;
    const r0 = t.rubble[Math.floor(t.rubble.length / 2)];
    const p = g.track.pointAt(t.s), h = Math.atan2(p.tz, p.tx);
    placeAt(g, b, r0.x - Math.cos(h) * (r0.r + 3), r0.z - Math.sin(h) * (r0.r + 3), h, sp);
    let dead = false;
    for (let k = 0; k < 120; k++) {
      g.update(1 / 120);
      for (const e of g.drainEvents()) if (e.type === 'dead' && e.car === b.id) dead = true;
    }
    assert.equal(dead || !b.alive, false, `velocidade ${sp}: bater no entulho nao deve explodir`);
  }
});

// 2.0: tipos novos
test('2.0: o entulho nunca encosta no desvio e a demolicao termina no impacto (site.dur)', () => {
  const g = mk(2);
  for (const t of g.big.sites) {
    assert.ok(t.dur > 0.7 && t.dur <= 4.5, `${t.kind}: duracao ${t.dur}`);
    assert.equal(t.dur, bigDur(t));
    for (const r of t.rubble) {
      const hit = g.track.branchAt(r.x, r.z, r.r + 0.5);
      assert.ok(!hit, `${t.kind}: pedaco de entulho em cima do desvio`);
    }
  }
  run(g, 4.5);
  const t = g.big.sites.find((s) => s.kind === 'highrise');
  g.big.arm(t, g, -1);
  let tDown = -1, el = 0;
  for (let k = 0; k < 900 && tDown < 0; k++) { g.update(1 / 120); el += 1 / 120; if (t.state === 'down') tDown = el; }
  assert.ok(Math.abs(tDown - t.dur) < 0.02, `caiu em ${tDown.toFixed(3)} s, esperado ${t.dur.toFixed(3)}`);
});

test('2.0: viaduto e passarela tem cargas nos pilares dos dois lados da pista; o posto explode mais longe', () => {
  const g = mk(2);
  for (const t of g.big.sites.filter((s) => s.over)) {
    const ds = t.charges.map((c) => { const n = {}; g.track.nearest(c.x, c.z, -1, n); return n.d; });
    assert.ok(ds.some((d) => d > t.hw) && ds.some((d) => d < -t.hw), `${t.kind}: pilares fora da pista dos dois lados`);
  }
  const gas = g.big.sites.find((s) => s.kind === 'gasstation');
  assert.ok(gas.blast > BIG.blast);
});

const pileEnd = (t) => Math.max(...t.rubble.map((r) => { const n = {}; trackNear(r, n); return n.s + r.r; }));
const trackNear = (r, n) => track.nearest(r.x, r.z, -1, n);

test('2.0: com a estrutura no chao, ninguem atravessa a pilha pela pista (devagar raspa e para; rapido explode)', () => {
  for (const kind of ['building', 'highrise', 'tower', 'silo', 'pylon', 'crane', 'billboard', 'gasstation', 'containers', 'overpass', 'footbridge']) {
    const g = mk(1);
    run(g, 4.5);
    const t = g.big.sites.find((s) => s.kind === kind);
    t.state = 'down';
    for (const r of t.rubble) { r.active = true; g.big.obstacles.push(r); }
    const end = pileEnd(t), [car] = g.cars;
    car.god = true;
    const q = g.track.pointAt(t.s - 16), hw = g.track.HW[q.idx];
    for (let d = -hw + 1; d <= hw - 1; d += (hw - 1) / 4) {
      const h = Math.atan2(q.tz, q.tx);
      placeAt(g, car, q.x + q.nx * d, q.z + q.nz * d, h, 12);
      car.alive = true; car.state = 'run';
      let passed = false;
      for (let k = 0; k < 360; k++) {
        car.vx = Math.cos(car.h) * 12; car.vz = Math.sin(car.h) * 12; // insistindo contra a pilha
        g.update(1 / 120); g.drainEvents();
        g.track.nearest(car.x, car.z, -1, car.near);
        if (car.near.s > end + 1 && Math.abs(car.near.d) <= hw + g.track.verge) { passed = true; break; }
      }
      assert.ok(!passed, `${kind}: o carro passou pela pilha em d=${d.toFixed(1)}`);
    }
  }
});

test('2.0: ponte no chao: atravessar pela pista em qualquer faixa da largura e queda no vao', () => {
  const g = mk(1);
  run(g, 4.5);
  const t = g.big.sites.find((s) => s.bridge);
  g.big.arm(t, g, -1);
  run(g, t.dur + 0.2);
  assert.equal(t.state, 'down');
  const q = g.track.pointAt(t.sFrom - 12), hw = g.track.HW[q.idx], [car] = g.cars;
  for (let d = -hw + 1; d <= hw - 1; d += (hw - 1) / 3) {
    placeAt(g, car, q.x + q.nx * d, q.z + q.nz * d, Math.atan2(q.tz, q.tx), 30);
    car.alive = true; car.state = 'run'; car.air = false;
    let fell = false, crossed = false;
    for (let k = 0; k < 360 && !fell; k++) {
      car.vx = Math.cos(car.h) * 30; car.vz = Math.sin(car.h) * 30;
      g.update(1 / 120);
      for (const e of g.drainEvents()) if (e.type === 'dead' || e.type === 'fall') fell = true;
      if (car.state === 'falling' || !car.alive) fell = true;
      g.track.nearest(car.x, car.z, -1, car.near);
      if (!fell && car.near.s > t.sTo + 4) crossed = true;
    }
    assert.ok(fell && !crossed, `d=${d.toFixed(1)}: caiu=${fell} atravessou=${crossed}`);
  }
});

test('4.0: cena congelada: carros, tempo e contagem parados, a estrutura segue caindo e todos voltam na mesma velocidade', () => {
  const g = mk(3);
  run(g, 6);
  const t = g.big.sites.find((s) => s.kind === 'building');
  const before = g.cars.map((c) => [c.x, c.z, c.vx, c.vz, c.h]), time = g.time;
  g.big.arm(t, g, -1);
  g.frozen = true;
  run(g, t.dur + 1);
  g.frozen = false;
  assert.equal(t.state, 'down', 'a destruicao andou');
  assert.equal(g.time, time, 'o relogio da corrida parou');
  g.cars.forEach((c, i) => assert.deepEqual([c.x, c.z, c.vx, c.vz, c.h], before[i], 'carro ' + i + ' parado e com a mesma velocidade'));
  run(g, 0.5);
  assert.ok(g.cars.some((c, i) => Math.hypot(c.x - before[i][0], c.z - before[i][1]) > 3), 'voltaram a andar');
});
