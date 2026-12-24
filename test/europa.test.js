import test from 'node:test';
import assert from 'node:assert/strict';
import { DT } from '../sim/car.js';
import { Game } from '../sim/game.js';
import { buildTrack } from '../sim/track.js';
import { DOOR, FLOOD } from '../sim/routes.js';
import { europaCity } from '../sim/europaCity.js';
import europa from '../sim/tracks/europa.js';
import { bots, drive, down, place } from './fixtures/europa.js';

test('Europa: bots completam 3 voltas de 2 a 3 min com tudo de pé', () => {
  const g = new Game(bots(4), { track: buildTrack({ ...europa, laps: 9 }), seed: 5 }), laps = drive(g, { laps: 3, time: 520 });
  const best = laps.find((l) => l.length >= 3);
  assert.ok(best, 'ninguém completou 3 voltas: ' + JSON.stringify(laps));
  for (let k = 0; k < 3; k++) { const s = best[k] - (best[k - 1] || 3); assert.ok(s > 120 && s < 180, `volta ${k + 1}: ${s.toFixed(1)} s`); }
});

test('Europa: 45 ações pequenas com nome, 4 ou 5 por setor, todas acionam e o que segura o carro deixa passagem', () => {
  const g = new Game(bots(2), { track: buildTrack(europa), seed: 3 }), tr = g.track, small = g.traps.sites.filter((s) => s.kind !== 'door');
  assert.equal(small.length, 45);
  assert.equal(new Set(small.map((s) => s.name)).size, 45);
  const start = [[0, 0], [-455, -30], [-383, -340], [-290, -505], [140, -462], [460, -400], [470, -640], [860, -670], [735, -430], [995, -340]].map(([x, z]) => tr.nearest(x, z, -1, tr.newNear()).s), count = start.map(() => 0);
  for (const s of small) { let k = 0; while (k < 9 && s.s >= start[k + 1]) k++; count[k]++; }
  assert.deepEqual(count, [5, 4, 5, 4, 5, 4, 4, 5, 5, 4]);
  for (const t of small) {
    g.traps.start(t, g, -1);
    for (let i = 0; i < 180; i++) g.traps.update(DT, g);
    assert.equal(t.state, 'down', t.name + ' não caiu');
    if (t.soft) continue;
    const on = g.traps.obstacles.filter((c) => t.circles.includes(c)), hw = tr.HW[t.idx] + tr.verge, pts = Array.from({ length: 29 }, (_, i) => tr.pointAt(t.s + i - 14)).map((p) => ({ ...p }));
    let free = 0;
    for (let d = -hw + 1.2; d <= hw - 1.2; d += 0.25) if (pts.every((p) => on.every((c) => Math.hypot(p.x + p.nx * d - c.x, p.z + p.nz * d - c.z) > c.r + 1.2))) free++;
    assert.ok(free >= 1, `${t.name}: sem faixa livre`);
  }
});

test('Europa: 12 atalhos; as 8 portas abrem com um ponto, fecham sozinhas e podem abrir de novo', () => {
  const g = new Game(bots(2), { track: buildTrack(europa), seed: 3 }), cuts = g.track.branches.filter((b) => !b.route), doors = cuts.filter((b) => b.door);
  assert.equal(cuts.length, 12); assert.equal(doors.length, 8);
  const step = (s) => { for (let t = 0; t < s; t += DT) { g.traps.update(DT, g); g.routes.update(DT); } };
  for (const b of doors) {
    const t = g.traps.sites.find((s) => s.name === b.door);
    assert.ok(t, b.door + ' sem alvo');
    if (!g.routes.exists(b)) continue;
    assert.equal(g.routes.open(b), false);
    g.traps.start(t, g, 0); step(1.6 + DOOR.opening);
    assert.equal(g.routes.open(b), true, b.door + ' não abriu');
    step(DOOR.open); assert.equal(g.routes.open(b), false, b.door + ' não fechou');
    step(DOOR.again); assert.equal(t.state, 'idle', b.door + ' não voltou');
  }
});

test('Europa: cada destruição tem uma rota aberta que cobre o que ela fecha, e as fechadas têm portão', () => {
  const g = new Game(bots(2), { track: buildTrack(europa), seed: 3 }), R = g.routes, tr = g.track, L = tr.length;
  for (let m = 0; m < 64; m++) {
    const d = R.d.map((_, i) => !!(m & (1 << i)));
    R.apply(d, [], d[2] ? FLOOD.rise : -1);
    const live = tr.branches.filter((b) => b.route && R.exists(b));
    for (const s of g.big.sites) if (s.kind !== 'dam' && d[s.id ?? g.big.sites.indexOf(s)]) assert.ok(live.some((b) => b.sFrom < s.s - 10 && b.sTo > s.s + 10), `${s.name} sem rota (${m})`);
    if (d[2]) for (let q = 0; q < L; q += 5) if (tr.elevAt(q) < R.level - FLOOD.sink) assert.ok(live.some((b) => b.sFrom < q && b.sTo > q), `alagado em ${tr.pointAt(q).x | 0},${tr.pointAt(q).z | 0} (${m})`);
    for (const b of tr.branches) if (!R.exists(b) && !tr.branches.some((o) => o.cover === b.cover && R.exists(o))) assert.ok(R.gates[tr.branches.indexOf(b)].length >= 5, b.name + ' sem portão');
  }
});

test('Europa: quem está num trecho baixo quando a barragem rompe consegue sair', () => {
  for (const [x, z] of [[-160, -26], [-310, 0], [-560, -372], [-600, -440], [-200, -410], [0, -400], [800, -400], [840, 30], [600, -10], [420, -10]]) {
    const g = new Game(bots(1), { track: buildTrack({ ...europa, laps: 9 }), seed: 5 }), p = g.track.nearest(x, z, -1, g.track.newNear()).s, dead = [];
    drive(g, { time: 4 });
    place(g, 0, p);
    down(g, 2);
    drive(g, { time: 40, dead });
    assert.deepEqual(dead.filter((e) => e.cause === 'fall'), [], `afogou saindo de ${x},${z}`);
  }
});

test('Europa: cidade igual pela semente e nada sólido na rua nem nos desvios', () => {
  const t = buildTrack(europa), city = europaCity(t), n = t.newNear(), bad = [];
  assert.deepEqual(europaCity(buildTrack(europa)).buildings.map((b) => b.seed), city.buildings.map((b) => b.seed));
  assert.ok(city.buildings.length > 2000 && city.cars.length > 300);
  for (const c of city.colliders) { t.nearest(c.x, c.z, -1, n); if (n.dist - c.r < t.hwAt(n.idx) || t.branchAt(c.x, c.z, c.r - 1)) bad.push(`${c.kind} ${c.x.toFixed(0)},${c.z.toFixed(0)}`); }
  assert.deepEqual(bad, []);
});

test('Europa: o carro pisa no tabuleiro que se vê, também nas rampas', () => {
  const t = buildTrack(europa), n = t.newNear();
  for (const b of t.decks) for (let k = 5; k < b.pts.length - 5; k++) {
    const p = b.pts[k]; t.nearest(p.x, p.z, -1, n); if (n.dist < t.edgeAt(n.idx) + 3) continue;
    const y = t.deckAt(p.x, p.z), top = Math.max(...t.decks.map((o) => (t.branchAt(p.x, p.z, 2.4, {}, [o]) ? 1 : 0) && o !== b ? 1 : 0));
    if (!top) assert.ok(Math.abs(y - b.y[k]) < 0.15, `${b.name} ${k}: pisa em ${y.toFixed(2)}, tabuleiro em ${b.y[k].toFixed(2)}`);
  }
});

test('Europa: a proteção do atalho vale em toda a extensão dele, também nos inclinados', () => {
  const g = new Game(bots(2), { track: buildTrack(europa), seed: 1 }), t = g.track, c = g.cars[0];
  for (const b of t.branches.filter((e) => !e.route)) {
    g.routes.apply(b.when && !b.when([]) ? [0, 1, 2].map((i) => i === (b.name.startsWith('Passadiço') ? 0 : 2)) : [], new Map(b.door ? [[b.door, 1]] : []), 0);
    for (let f = 0.1; f < 0.91; f += 0.05) {
      const q = t.branchPoint(b, f, {});
      c.x = q.x; c.z = q.z; c.y = b.deck ? b.y[Math.round(f * (b.y.length - 1))] : t.terrain.heightAt(q.x, q.z); c.air = false; c.shStop = 0; t.nearest(q.x, q.z, -1, c.near);
      if (Math.abs(c.near.d) > t.edgeAt(c.near.idx)) assert.ok(g.onShortcut(c) || t.branchAt(q.x, q.z, 3, {}, t.live)?.b.route, `${b.name} ${f.toFixed(2)}`); // boca em comum com um desvio: vale a rota
    }
  }
});
