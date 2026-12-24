import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCar, placeCar, stepCar, DT } from '../sim/car.js';
import { Game } from '../sim/game.js';
import { buildTrack } from '../sim/track.js';
import { makeBrain, think } from '../sim/ai.js';
import { makeRng } from '../sim/rng.js';
import { cityBlocks } from '../sim/cityBlocks.js';
import { bigSites } from '../sim/bigactions.js';
import rio from '../sim/tracks/rio.js';

const bots = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));
const zoneOf = (f) => rio.districts.find((d) => (d.from < d.to ? f >= d.from && f <= d.to : f >= d.from || f <= d.to))?.kind;

test('Rio: bots completam 3 voltas de 85 a 115 s', () => {
  const g = new Game(bots(3), { track: buildTrack({ ...rio, laps: 9 }), seed: 5 }), L = g.track.length, rng = makeRng(7), br = g.cars.map(() => makeBrain(rng, 0.7)), laps = g.cars.map(() => []);
  g.debug.noCut = true;
  for (let t = 0; t < 360 && !laps.some((l) => l.length >= 3); t += 1 / 60) {
    for (const c of g.cars) if (c.alive && c.near) c.bar = 0, g.setInput(c.id, think(br[c.id], c, g, 1 / 60).steer, false);
    g.update(1 / 60); g.drainEvents();
    for (const c of g.cars) if (c.progress / L >= laps[c.id].length + 1) laps[c.id].push(t);
  }
  const best = laps.find((l) => l.length >= 3);
  assert.ok(best, 'ninguém completou 3 voltas: ' + JSON.stringify(laps));
  for (let k = 0; k < 3; k++) { const s = best[k] - (best[k - 1] || 3); assert.ok(s > 85 && s < 115, `volta ${k + 1}: ${s.toFixed(1)} s`); }
});

test('Rio: 32 ações pequenas com nome, no trecho certo, caem e deixam passagem', () => {
  const g = new Game(bots(2), { track: buildTrack(rio), seed: 3 }), sites = g.traps.sites, tr = g.track;
  assert.equal(sites.length, 32);
  assert.equal(new Set(sites.map((s) => s.name)).size, 32);
  const count = {};
  for (const s of sites) { const f = s.s / tr.length, z = f >= rio.baile.from && f <= rio.baile.to ? 'baile' : zoneOf(f); count[z] = (count[z] || 0) + 1; }
  assert.deepEqual(count, { orla: 8, centro: 6, morro: 8, baile: 4, mata: 6 });
  for (const t of sites) {
    g.traps.start(t, g, -1);
    for (let i = 0; i < 180; i++) g.traps.update(DT, g);
    assert.notEqual(t.state, 'idle', t.name + ' não caiu');
    const on = g.traps.obstacles.filter((c) => t.circles.includes(c)), hw = tr.HW[t.idx] + tr.verge;
    let free = 0;
    for (let d = -hw + 1.2; d <= hw - 1.2; d += 0.25) if (on.every((c) => { const p = tr.pointAt(t.s); let m = Infinity; for (let o = -14; o <= 14; o += 1) { const q = tr.pointAt(t.s + o); m = Math.min(m, Math.hypot(c.x - q.x - q.nx * d, c.z - q.z - q.nz * d)); } return p && m > c.r + 1.2; })) free += 0.25;
    assert.ok(free >= 1, `${t.name}: sem faixa livre`);
  }
});

test('Rio: subida íngreme ao morro e ao Cristo, praia sem pista', () => {
  const t = buildTrack(rio), L = t.length, grade = (a, b) => { let m = 0; for (let s = a * L; s < b * L; s += 5) m = Math.max(m, (t.elevAt(s + 20) - t.elevAt(s - 20)) / 40); return m; };
  const [, , morro, mata] = rio.districts;
  assert.ok(grade(morro.from, rio.baile.from) > 0.15 && grade(mata.from, mata.to) > 0.13);
  assert.ok(t.elevAt(mata.to * L - 20) > 220);
  for (const u of rio.unmarked) for (let f = u.from + 0.002; f < u.to - 0.002; f += 0.004) assert.ok(t.UNMARKED[Math.floor(f * t.N)]);
});

test('Rio: controle lateral no ar e pouso na areia sem capotar', () => {
  const t = buildTrack(rio);
  for (const speed of [36, 48, 62]) {
    const car = makeCar(0), events = [];
    placeCar(car, t, rio.landing.from * t.length - 20, 0);
    car.state = 'run'; car.vx = speed; car.locked = false;
    for (let i = 0; i < 900 && car.y > 0.01; i++) { if (car.air) car.steer = 0.45; stepCar(car, t, DT, events); }
    assert.equal(car.state, 'run', 'a ' + speed);
    assert.ok(car.near.d > 2 && car.near.d < 16, `a ${speed}: d ${car.near.d}`);
    assert.equal(t.surfaceAt(car.near.idx), 8, `a ${speed}: fora da areia, x ${car.x.toFixed(0)}`);
    assert.ok(events.some((e) => e.type === 'land'));
  }
});

test('Rio: cidade igual pela semente e nada sólido na rua nem nos desvios', () => {
  const t = buildTrack(rio), city = cityBlocks(t), n = t.newNear(), bad = [];
  assert.deepEqual(cityBlocks(buildTrack(rio)).buildings.map((b) => b.seed), city.buildings.map((b) => b.seed));
  assert.ok(city.buildings.length > 2000 && city.cars.length > 300);
  for (const c of city.colliders) { t.nearest(c.x, c.z, -1, n); if (n.dist - c.r < t.hwAt(n.idx) || t.branchAt(c.x, c.z, c.r - 1)) bad.push(`${c.kind} ${c.x.toFixed(0)},${c.z.toFixed(0)}`); }
  assert.deepEqual(bad, []);
  assert.ok(bigSites(t).every((s) => s.br && s.gate.length > 2), 'ação grande sem desvio fechado por portão');
});
