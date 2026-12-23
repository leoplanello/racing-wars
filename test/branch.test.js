import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import testCircuit from '../sim/tracks/testcircuit.js';
import { Game } from '../sim/game.js';
import { makeRng } from '../sim/rng.js';
import { makeBrain, think } from '../sim/ai.js';

const track = buildTrack(testCircuit);

test('atalho: a reta projeta na pista com progresso sempre crescente e mais curta que a pista', () => {
  const b = track.branches[0];
  assert.ok(b, 'Ponte do Rio tem um atalho');
  const nr = track.newNear();
  let prev = -1, idx = -1;
  for (let k = 0; k <= 200; k++) {
    const q = track.branchPoint(b, k / 200);
    track.nearest(q.x, q.z, idx, nr); idx = nr.idx;
    let s = nr.s; if (s < b.sFrom - 50) s += track.length;
    assert.ok(s >= prev - 0.01, `progresso voltou em ${k / 200}: ${s} < ${prev}`);
    prev = s;
    assert.ok(track.branchAt(q.x, q.z), 'o ponto do ramo esta no ramo');
  }
  assert.ok(b.sTo - b.sFrom - b.len > 40, 'economiza distancia: ' + (b.sTo - b.sFrom - b.len).toFixed(0));
});

test('atalho: no meio do ramo ninguem se perde (fora de pista) nem conta como longe da rota', () => {
  const g = new Game([{ id: 0, name: 'A', color: 0 }], { track, cup: 'fast', seed: 1 });
  const c = g.cars[0], q = track.branchPoint(track.branches[0], 0.5); // meio da trilha, longe do asfalto
  c.x = q.x; c.z = q.z; track.nearest(c.x, c.z, -1, c.near);
  assert.ok(Math.abs(c.near.d) > track.edgeAt(c.near.idx) + 5, 'o meio do ramo fica fora da estrada');
  assert.equal(g.offroadRatio(c), 0);
  assert.ok(g.onBranch(c));
});

test('atalho: bots pegam o atalho e a volta conta igual para quem pega e para quem nao pega', () => {
  const players = Array.from({ length: 6 }, (_, i) => ({ id: i, name: 'B' + i, color: i, isBot: true }));
  const g = new Game(players, { track, cup: 'fast', seed: 4, mode: 'race' });
  g.debug.noCut = true;
  const rng = makeRng(3), br = new Map(g.cars.map((c) => [c.id, makeBrain(rng, 0.8)]));
  const used = new Set(), skipped = new Set(), deaths = [];
  const L = track.length, b = track.branches[0];
  for (let t = 0; t < 210 && g.state !== 'MATCH_END'; t += 1 / 60) { // 1.1.4: 210 s (camera suave + CATCHUP -0,4/-0,9: o 4o bot chega em 198, 204 e 189 s nas sementes 4, 5 e 6)
    for (const c of g.cars) if (c.alive && c.near) { const r = think(br.get(c.id), c, g, 1 / 60); g.setInput(c.id, r.steer, false, r.rev); }
    g.update(1 / 60);
    for (const e of g.drainEvents()) if (e.type === 'dead' && ['offroad', 'stuck', 'cut'].includes(e.cause)) deaths.push(e.cause + '@' + ((g.cars[e.car].progress % L) / L).toFixed(2));
    for (const c of g.cars) {
      if (!c.alive || !c.near) continue;
      const key = c.id + ':' + Math.floor(c.progress / L), hit = track.branchAt(c.x, c.z);
      if (hit && hit.f > 0.35 && hit.f < 0.65) used.add(key);
      const lapS = c.progress % L;
      if (lapS > b.sTo + 5 && lapS < b.sTo + 30 && !used.has(key)) skipped.add(key);
    }
  }
  assert.ok(used.size >= 2, 'poucos bots no atalho: ' + used.size);
  assert.ok(skipped.size >= 2, 'todo mundo pegou o atalho: ' + skipped.size);
  assert.ok(g.cars.filter((c) => c.finished).length >= 4, 'bots terminaram a corrida: ' + g.cars.filter((c) => c.finished).length);
  for (const c of g.cars) if (c.finished) assert.ok(c.progress >= L * (testCircuit.laps ?? 3) - 1, 'volta contada');
  const nearBr = deaths.filter((d) => { const f = +d.split('@')[1]; return (d.startsWith('offroad') || d.startsWith('stuck')) && f > 0.39 && f < 0.62; });
  assert.ok(nearBr.length === 0, 'mortes perto do atalho: ' + nearBr.join(', '));
});

test('ravina: quem cai na ravina da Ponte do Rio nao morre e volta para a pista pelo barranco', async () => {
  const { stepCar } = await import('../sim/car.js');
  const g = new Game([{ id: 0, name: 'a', color: 0 }], { track, cup: 'fast', seed: 1, mode: 'race' });
  g.debug.noCut = true;
  for (let i = 0; i < 2000 && g.state !== 'RACING'; i++) g.update(1 / 60);
  const c = g.cars[0], L = track.length, p = track.pointAt(0.2 * L);
  // carro no meio da pista mirando a ravina (lado esquerdo = -normal), a 30 u/s
  c.x = p.x; c.z = p.z; c.y = track.elevAt(0.2 * L); c.h = Math.atan2(-p.nz, -p.nx); c.vx = -p.nx * 30; c.vz = -p.nz * 30; c.vy = 0;
  track.nearest(c.x, c.z, -1, c.near);
  let minY = 0, deaths = 0;
  for (let t = 0; t < 1.2; t += 1 / 60) { g.update(1 / 60); minY = Math.min(minY, c.y); for (const e of g.drainEvents()) if (e.type === 'dead' || e.type === 'fall') deaths++; }
  assert.ok(minY < -3, 'desceu na ravina: ' + minY.toFixed(1));
  assert.equal(deaths, 0, 'cair na ravina nao mata');
  // volta: mira a estrada e acelera, sobe o barranco
  for (let t = 0; t < 3 && c.state !== 'run'; t += 1 / 60) g.update(1 / 60);
  { const q = track.pointAt(c.near.s); c.h = Math.atan2(q.nz, q.nx); c.vx = c.vz = 0; }
  for (let t = 0; t < 4 && Math.abs(c.near.d) > track.HW[c.near.idx]; t += 1 / 60) { g.setInput(0, 0, false); g.update(1 / 60); for (const e of g.drainEvents()) if (e.type === 'dead' || e.type === 'fall') deaths++; }
  assert.equal(deaths, 0, 'sem morte na volta');
  assert.ok(c.alive && Math.abs(c.near.d) <= track.HW[c.near.idx] + 1, 'voltou para a pista: d=' + c.near.d.toFixed(1));
});

test('rampa: entrar pela lateral nao lanca o carro para o alto', () => {
  const g = new Game([{ id: 0, name: 'a', color: 0 }], { track, cup: 'fast', seed: 1, mode: 'race' });
  g.debug.noCut = true;
  for (let i = 0; i < 2000 && g.state !== 'RACING'; i++) g.update(1 / 60);
  const c = g.cars[0], L = track.length;
  let top = 0;
  for (const back of [3, 6, 9, 12]) for (const sg of [-1, 1]) {
    const p = track.pointAt(0.37 * L - back), e = track.HW[p.idx] + track.verge; // na subida da rampa (1 a 2,4 m)
    c.state = 'run'; c.alive = true; c.air = false; c.vy = 0; c.y = 0;
    c.x = p.x + p.nx * sg * (e + 6); c.z = p.z + p.nz * sg * (e + 6); c.h = Math.atan2(-sg * p.nz, -sg * p.nx);
    c.vx = -sg * p.nx * 34; c.vz = -sg * p.nz * 34;
    track.nearest(c.x, c.z, -1, c.near);
    for (let t = 0; t < 1.5; t += 1 / 60) { g.update(1 / 60); top = Math.max(top, c.y); }
  }
  assert.ok(top < 14, 'subiu demais: ' + top.toFixed(1));
});
