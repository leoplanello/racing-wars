import { fazendaPlan } from '../sim/fazendaPlan.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { DT, stepCar } from '../sim/car.js';
import { DOOR } from '../sim/routes.js';
import { Luck } from '../sim/luck.js';
import fazenda from '../sim/tracks/fazenda.js';
import { cropBand } from '../sim/farm.js';
import { bots, down, drive, place } from './fixtures/europa.js';

const track = buildTrack(fazenda), L = track.length, lp = fazenda.leap;
const game = (n, seed = 5) => { const g = new Game(bots(n), { track, cup: 'super', seed }); g.luck = null; return g; };

test('Fazenda: a volta limpa dura de 90 a 130 s e ninguem cai no salto', () => {
  const g = game(4), dead = [];
  const laps = drive(g, { time: 300, laps: 2, dead }), t = laps.find((l) => l.length >= 2);
  assert.ok(t, 'nenhum bot completou duas voltas');
  const lap = t[1] - t[0];
  assert.ok(lap >= 90 && lap <= 130, `volta de ${lap.toFixed(1)} s`);
  assert.deepEqual(dead.filter((d) => d.cause === 'fall').map((d) => d.car), [], 'alguem caiu na agua');
});

test('Fazenda: o voo sobre o acude dura de 4 a 6 s, mesmo quase parado, com nitro ou batido', () => {
  for (const [name, v, boost, slip] of [['quase parado', 6, 0, 0], ['cruzeiro', 48, 0, 0], ['nitro', 71, 1, 0], ['de lado', 20, 0, 9]]) for (const d of [-9, 0, 9]) {
    const g = game(1), c = g.cars[0];
    g.state = 'RACING';
    place(g, 0, lp.from * L - 4);
    const p = track.pointAt(c.progress);
    c.x += p.nx * d; c.z += p.nz * d; c.vx = p.tx * v + p.nx * slip; c.vz = p.tz * v + p.nz * slip; if (boost) c.boost = 2;
    let t0 = -1, t1 = -1;
    for (let t = 0; t < 12 && t1 < 0; t += 1 / 120) {
      c.steer = 0; stepCar(c, track, 1 / 120, []);
      if (c.leap && t0 < 0) t0 = t;
      if (t0 >= 0 && !c.air) t1 = t;
      assert.notEqual(c.state, 'falling', `${name} (${d}): caiu na agua`);
    }
    const s = c.near.s - lp.from * L;
    assert.ok(t1 - t0 >= 4 && t1 - t0 <= 6, `${name} (${d}): voo de ${(t1 - t0).toFixed(2)} s`);
    assert.ok(s > (lp.to - lp.from) * L && s < 400 && Math.abs(c.near.d) < track.hwAt(c.near.idx), `${name} (${d}): pousou em ${s.toFixed(0)} u, d ${c.near.d.toFixed(1)}, estado ${c.state}`);
  }
});

const S0 = [[0, 0], [-500, -284], [-215, -553], [0, -760], [655, -600], [1010, -305], [470, -72]].map(([x, z]) => track.nearest(x, z, -1, track.newNear()).s);

test('Fazenda: 37 acoes pequenas fora do milharal e dos girassois, todas acionam e deixam passagem', () => {
  const g = game(2), small = g.traps.sites.filter((s) => s.kind !== 'door'), count = S0.map(() => 0);
  assert.equal(small.length, 37);
  assert.equal(new Set(small.map((s) => s.name)).size, 37);
  for (const s of small) { let k = 0; while (k < 6 && s.s >= S0[k + 1]) k++; count[k]++; }
  assert.deepEqual(count, [6, 8, 3, 8, 6, 2, 4]);
  for (const t of small) {
    g.traps.start(t, g, -1);
    for (let i = 0; i < 180; i++) g.traps.update(DT, g);
    assert.equal(t.state, 'down', t.name + ' nao caiu');
    if (t.soft) continue;
    const on = g.traps.obstacles.filter((c) => t.circles.includes(c)), hw = track.HW[t.idx] + track.verge, pts = Array.from({ length: 29 }, (_, i) => ({ ...track.pointAt(t.s + i - 14) }));
    let free = 0;
    for (let d = -hw + 1.2; d <= hw - 1.2; d += 0.25) if (pts.every((p) => on.every((c) => Math.hypot(p.x + p.nx * d - c.x, p.z + p.nz * d - c.z) > c.r + 1.2))) free++;
    assert.ok(free >= 1, `${t.name}: sem faixa livre`);
  }
});

test('Fazenda: 12 atalhos, dez com porta que abre por um ponto e fecha sozinha', () => {
  const g = game(2), cuts = track.branches.filter((b) => !b.route && b.cover !== 'boiada'), doors = cuts.filter((b) => b.door);
  assert.equal(cuts.length, 12); assert.equal(doors.length, 10);
  const step = (s) => { for (let t = 0; t < s; t += DT) { g.traps.update(DT, g); g.routes.update(DT); } };
  for (const b of doors) {
    const t = g.traps.sites.find((s) => s.name === b.door);
    assert.ok(t, b.door + ' sem alvo'); assert.equal(g.routes.open(b), false);
    g.traps.start(t, g, 0); step(1.6 + DOOR.opening);
    assert.equal(g.routes.open(b), true, b.door + ' nao abriu');
    step(DOOR.open); assert.equal(g.routes.open(b), false, b.door + ' nao fechou');
  }
});

test('Fazenda: em qualquer combinacao cada bloqueio tem rota aberta, e os desvios nunca se atropelam', () => {
  const g = game(2), R = g.routes, sites = g.big.sites;
  for (let m = 0; m < 1024; m++) {
    if (m & 8 && m & 512) continue; // o trem que passa e o que descarrila sao o mesmo
    R.apply(sites.map((_, i) => !!(m & (1 << i))));
    const live = track.branches.filter((b) => b.route && R.exists(b));
    sites.forEach((s, i) => { if (m & (1 << i) && !s.free) assert.equal(live.filter((b) => b.sFrom < s.s - 25 && b.sTo > s.s + 25).length, 1, `${s.name} (${m})`); });
    for (let i = 1; i < live.length; i++) for (let j = 0; j < i; j++) assert.ok(live[i].sFrom >= live[j].sTo || live[j].sFrom >= live[i].sTo, `${live[i].name} x ${live[j].name}`);
    for (const b of track.branches) if (!R.exists(b) && !b.open && !track.branches.some((o) => o.cover === b.cover && R.exists(o))) assert.ok(R.gates[track.branches.indexOf(b)].length >= 5, b.name + ' sem portao');
  }
});

test('Fazenda: o trem fecha a rua por 6 s, libera e nao volta', () => {
  const g = game(2), t = g.big.sites[9], tick = (s) => { for (let k = 0; k < s; k += DT) { g.big.update(DT, g); g.routes.update(DT); } };
  g.state = 'RACING'; down(g, 9); tick(t.dur + 1);
  assert.ok(t.rubble.length > 6 && t.rubble.every((r) => r.active) && g.routes.d[9]);
  tick(5.5); assert.ok(t.rubble.every((r) => !r.active) && g.routes.d[9], 'a rua abre e o patio ainda vale');
  tick(6); assert.equal(t.state, 'gone'); assert.equal(g.routes.d[9], false); assert.equal(g.big.blockedAt(t.s), false);
});

test('Fazenda: seis carros juntos entram no patio e saem vivos, mesmo com a rua ja liberada', () => {
  for (const late of [false, true]) {
    const g = game(6), t = g.big.sites[9], b = t.br, dead = [];
    g.luck = null; g.debug.noCut = !late; g.startRound(b.sFrom - 60);
    down(g, 9); g.big.update(t.dur + 0.1, g); g.routes.update(DT); t.t = t.dur - 60;
    if (late) { while (!g.cars.every((c) => c.progress > b.sFrom + 12)) drive(g, { time: 0.1, dead }); t.t = t.dur + t.pass + 4.95; } // o prazo acaba com todos ainda la dentro
    drive(g, { time: late ? 10.5 : 20, dead });
    assert.deepEqual([dead.map((e) => e.cause), g.cars.filter((c) => c.alive && c.progress < b.sTo).map((c) => [c.id, c.x | 0, c.z | 0])], [[], []], late ? 'atrasados' : 'pelotao');
    if (late) assert.equal(t.state, 'gone');
  }
});

test('Fazenda: sorteio de 2 a 4 acontecimentos, sem repetir, igual pela semente', () => {
  const seen = new Set();
  for (let s = 1; s < 60; s++) {
    const p = new Luck(track, s).plan;
    assert.ok(p.length >= 2 && p.length <= 4); assert.equal(new Set(p.map((x) => x.i)).size, p.length);
    assert.ok(p.every((x, k) => fazenda.bigActions[x.i].auto && x.at > 0.3 && x.at < fazenda.laps - 0.4 && (!k || x.at > p[k - 1].at)));
    assert.deepEqual(new Luck(track, s).plan, p); p.forEach((x) => seen.add(x.i)); seen.add('n' + p.length);
  }
  assert.equal(seen.size, 8);
  const g = game(3), n = new Luck(track, 5); g.luck = n; const want = n.plan.length;
  drive(g, { time: 330, laps: 3 });
  assert.equal(g.big.sites.filter((s) => s.auto && s.state !== 'ready').length, want, 'acontecimentos da corrida');
});

test('Fazenda: ninguem nasce de cara para obstaculo, no salto ou num trecho fechado', () => {
  const g = game(8); down(g, 0, 1, 2, 3, 4); g.routes.update(DT);
  for (let s = 0; s < L; s += 60) {
    const f = g.clearFront(s, 8);
    assert.ok(g.gridClear(f, 8), 'grade ruim em ' + s);
    const q = track.wrapS(f); assert.ok(q < lp.from * L - 55 || q > lp.to * L + 25, 'grade no salto');
    const e = g.routes.entry(s); assert.equal(g.routes.closed(e), false, 'renasce em trecho fechado: ' + s);
  }
});

test('Fazenda: todo desvio e atalho se percorre de ponta a ponta, e a basculante termina em voo sobre o curral', () => {
  const need = { aviao: 0, milho: 1, oficina: 2, vagoes: 3, colhedoras: 6, carreta: 7, patio: 9, boiada: 5 };
  for (const b of track.branches) {
    const g = game(1), c = g.cars[0], ev = [], i = b.cover === 'barragem' && b.route ? 4 : need[b.cover];
    g.state = 'RACING';
    g.routes.apply(fazenda.bigActions.map((_, k) => k === i), b.door ? [[b.door, 1]] : []);
    place(g, 0, b.sFrom - 12);
    const sites = [...g.traps.sites.filter((s) => s.kind !== 'door').map((s) => s.trunk), ...g.routes.obs];
    let f = 0, air = 0, t = 0;
    for (; t < 40 && f < 0.97; t += DT) {
      const want = track.branchPoint(b, Math.min(1, f + 11 / b.len), {}), q = track.branchPoint(b, f, {});
      let e = Math.atan2(want.z - c.z, want.x - c.x) - c.h; e = Math.atan2(Math.sin(e), Math.cos(e));
      c.steer = Math.max(-1, Math.min(1, e * 3)); c.throttle = 0.72;
      stepCar(c, track, DT, ev, sites);
      if ((want.x - c.x) * q.tx + (want.z - c.z) * q.tz < 11 || Math.hypot(q.x - c.x, q.z - c.z) < 9) f = Math.min(1, f + (c.speed * DT) / b.len);
      if (c.air && c.y - track.terrain.heightAt(c.x, c.z) > 2) air += DT;
      assert.ok(c.alive && c.state !== 'falling', `${b.name}: ${c.state} em ${f.toFixed(2)}`);
    }
    const p = track.branchPoint(b, f, {});
    assert.ok(f >= 0.97 && Math.hypot(p.x - c.x, p.z - c.z) < 14, `${b.name}: parou em ${f.toFixed(2)} (${c.x | 0},${c.z | 0}), v ${c.speed | 0}`);
    if (b.cover === 'basculante' || b.cover === 'vagoes') assert.ok(air > 0.4, `${b.name}: sem voo (${air.toFixed(2)} s)`);
  }
});

test('Fazenda: nenhum predio nem lavoura invade a pista, os desvios ou os atalhos', () => {
  const t = track, near = t.newNear(), bad = [];
  const check = (o, w, d, yaw = 0) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let a = -0.5; a <= 0.5; a += 0.125) for (let b = -0.5; b <= 0.5; b += 0.125) {
      const x = o.x + a * w * c - b * d * s, z = o.z + a * w * s + b * d * c;
      t.nearest(x, z, -1, near);
      const br = t.branchAt(x, z, 0);
      if (near.dist < t.edgeAt(near.idx) || br) return bad.push([o.kind || o.crop, Math.round(o.x), Math.round(o.z), br ? br.b.name : 'pista'].join(' '));
    }
  };
  for (const b of fazendaPlan(t).buildings) check(b, b.w, b.d, b.yaw);
  for (const f of fazenda.farm.fields) check(f, f.w, f.d);
  assert.deepEqual(bad, []);
});

test('Fazenda: flores e girassois cobrem a propria pista, e o salto pousa dentro dos girassois em qualquer velocidade', () => {
  const kind = (s) => { const q = track.pointAt(((s % L) + L) % L); return cropBand(track, q.x, q.z)?.kind; };
  const f = track.nearest(-500, -160, -1, track.newNear()).s; for (const d of [-90, 0, 90]) { assert.equal(kind(f + d), 'flores'); assert.ok(track.UNMARKED[track.pointAt(f + d).idx], 'sem estrada'); }
  const v = 2 * lp.vy, t = (v + Math.sqrt(v * v + 8 * lp.g * 26)) / (2 * lp.g); // voo do labio ate a margem, 26 u abaixo
  for (const speed of [lp.speed, lp.cap]) assert.equal(kind(lp.from * L + speed * t), 'girassois', `a ${speed} u/s`);
});
