import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack, SURF } from '../sim/track.js';
import ice from '../sim/tracks/ice.js';
import { Game } from '../sim/game.js';
import { makeCar, placeCar, stepCar, DT } from '../sim/car.js';
import { makeBrain, think } from '../sim/ai.js';
import { makeRng } from '../sim/rng.js';

const track = buildTrack(ice);
const L = track.length;
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));

test('geleira: pista compacta fecha (~5,5 mil u) e trechos distantes nao se encostam', () => {
  assert.ok(L > 4800 && L < 6200, 'comprimento ' + L);
  assert.ok(track.minRadius() > 16, 'raio minimo ' + track.minRadius());
  for (let i = 0; i < track.N; i += 4) for (let j = i + 1; j < track.N; j += 4) {
    if (Math.min(j - i, track.N - (j - i)) * track.ds < 200) continue;
    assert.ok(Math.hypot(track.X[i] - track.X[j], track.Z[i] - track.Z[j]) >= 45, `trechos colados em ${i}/${j}`);
  }
});

test('geleira: gelo liso curto no lago e na geleira, so em retas e curvas abertas', () => {
  const iceRuns = ice.surfaces.filter((s) => s.type === SURF.ICE);
  assert.equal(iceRuns.length, 2);
  let n = 0;
  for (let i = 0; i < track.N; i++) {
    if (track.SURFACE[i] !== SURF.ICE) continue;
    n++;
    // raio local por variacao de rumo em ~40 u
    const a = (i - 20 + track.N) % track.N, b = (i + 20) % track.N;
    let dh = Math.atan2(track.TZ[b], track.TX[b]) - Math.atan2(track.TZ[a], track.TX[a]);
    dh = Math.abs(Math.atan2(Math.sin(dh), Math.cos(dh)));
    assert.ok(40 * track.ds / (dh || 1e-9) > 150, `gelo em curva fechada (${(i / track.N).toFixed(3)})`);
  }
  assert.ok(n * track.ds > 350 && n * track.ds < 1000, 'gelo total ' + n * track.ds);
});

test('geleira: rampas em reta lancam o carro e ele pousa na estrada', () => {
  const ramps = ice.hills.filter((h) => h.fall === 0);
  assert.ok(ramps.length >= 2);
  for (const h of ramps) {
    const g = new Game(players(1), { track: buildTrack(ice), cup: 'fast', seed: 3 });
    const car = g.cars[0];
    placeCar(car, g.track, h.from * L - 90, 0);
    car.locked = false; car.state = 'run';
    car.vx = Math.cos(car.h) * 38; car.vz = Math.sin(car.h) * 38;
    let maxD = 0, air = false, after = 0;
    for (let i = 0; i < 120 * 5 && after < 60; i++) { // ate meio segundo depois do pouso (sem volante o carro segue reto e a estrada curva)
      stepCar(car, g.track, DT, []);
      car.steer = 0;
      maxD = Math.max(maxD, Math.abs(car.near.d));
      air = air || car.air;
      if (air && !car.air) after++;
    }
    assert.ok(air, `rampa ${h.from} nao lanca o carro`);
    assert.ok(maxD < g.track.hwAt(car.near.idx) + 2, `rampa ${h.from}: carro saiu da estrada (d=${maxD.toFixed(1)})`);
    assert.notEqual(car.state, 'wreck');
  }
});

test('geleira: bots dao a volta inteira sem cair no gelo', () => {
  const g = new Game(players(4), { track: buildTrack(ice), cup: 'fast', seed: 5 });
  const rng = makeRng(7);
  const br = new Map(g.cars.map((c) => [c.id, makeBrain(rng, 0.8)]));
  const best = new Map(), falls = [];
  const dt = 1 / 60;
  for (let t = 0; t < 150 && g.state !== 'MATCH_END'; t += dt) {
    for (const c of g.cars) if (c.alive && c.near) { const r = think(br.get(c.id), c, g, dt); g.setInput(c.id, r.steer, 0); }
    g.update(dt);
    for (const e of g.drainEvents()) if (e.type === 'dead' && ['fall', 'offroad', 'chasm', 'stuck'].includes(e.cause)) { falls.push(e.cause + ' em ' + (g.cars[e.car]?.progress / g.track.length).toFixed(3)); assert.notEqual(e.cause, 'stuck', 'bot travou'); }
    for (const c of g.cars) if (c.near) best.set(c.id, Math.max(best.get(c.id) || 0, c.near.idx));
  }
  for (const [id, idx] of best) assert.ok(idx > track.N * 0.95, `bot ${id} parou em ${(idx / track.N).toFixed(2)}`);
  assert.ok(falls.length <= 1, 'bots cairam demais: ' + falls.join(', ')); // 0.9.0: a 48 u/s um empurrao ocasional no precipicio acontece (a 42 tambem, conforme a semente)
});

test('geleira: geiseres no meio do caminho lancam o carro para o alto sem matar', async () => {
  const { Game } = await import('../sim/game.js');
  const iceDef = (await import('../sim/tracks/ice.js')).default;
  const { buildTrack } = await import('../sim/track.js');
  const tr = buildTrack(iceDef);
  const g = new Game([{ id: 0, name: 'A', color: 0, isBot: true }], { track: tr });
  assert.ok(g.hazards.geysers.length >= 3, 'poucos geiseres');
  const gz = g.hazards.geysers[0];
  // no meio do caminho: dentro da largura da pista
  for (const x of g.hazards.geysers) assert.ok(Math.abs(x.d) < tr.hwAt(tr.pointAt(x.s).idx), 'geiser fora do caminho');
  const c = g.cars[0];
  c.alive = true; c.state = 'run'; c.locked = false; c.air = false; c.vy = 0;
  c.x = gz.x; c.z = gz.z; c.y = gz.y;
  // primeiro instante ativo do geiser
  let t = 4;
  while (g.hazards.phaseAt(gz, t)[0] !== 'active') t += 0.01;
  g.hazards.update(t, g);
  assert.ok(c.vy > 15 && c.air && c.rampJump, 'nao lancou');
  assert.ok(c.alive, 'geiser matou');
  assert.ok(g.events.some((e) => e.type === 'geyserHit'));
});

test('geleira: arvores e pedras de gelo tombam ao toque (nao seguram o carro como parede)', async () => {
  const iceDef = (await import('../sim/tracks/ice.js')).default;
  const { buildTrack } = await import('../sim/track.js');
  const { buildScenery } = await import('../sim/scenery.js');
  const tr = buildTrack(iceDef);
  const sc = buildScenery(tr);
  const trees = sc.colliders.filter((c) => c.kind === 'tree');
  assert.ok(trees.length > 50);
  assert.ok(trees.every((c) => c.beh?.knock), 'arvore sem fisica');
  assert.ok(sc.colliders.filter((c) => c.kind === 'rock').every((c) => c.beh?.knock), 'gelo sem fisica');
});

test('geleira: tunel de gelo tem fisica (seracs e blocos) e nenhuma cadeira de praia na pista', async () => {
  const iceDef = (await import('../sim/tracks/ice.js')).default;
  const { buildTrack } = await import('../sim/track.js');
  const { buildScenery } = await import('../sim/scenery.js');
  const tr = buildTrack(iceDef);
  const sc = buildScenery(tr);
  assert.ok(sc.iceSeracs.length >= 16, 'seracs do tunel de gelo');
  assert.ok(sc.colliders.filter((c) => c.kind === 'serac').length >= sc.iceSeracs.length, 'colisores dos seracs');
  assert.equal(sc.props.filter((p) => p.type === 'beachchair').length, 0, 'sem cadeira de praia na geleira');
});

test('fora de pista: carro que sai da pista consegue voltar sem parede invisivel', () => {
  const car = makeCar(0);
  const s0 = 0.08 * track.length;
  placeCar(car, track, s0, 0);
  car.locked = false;
  car.state = 'run';
  // posiciona o carro fora da pista (lado direito) apontando de volta para o centro
  const p = track.pointAt(s0);
  const offD = track.edgeAt(p.idx) + 8;
  car.x = p.x + p.nx * offD;
  car.z = p.z + p.nz * offD;
  car.y = track.groundAt(car.x, car.z).y;
  car.h = Math.atan2(-p.nz, -p.nx);
  car.vx = -p.nx * 20;
  car.vz = -p.nz * 20;
  let returned = false;
  for (let i = 0; i < 240; i++) {
    stepCar(car, track, DT, []);
    if (Math.abs(car.near.d) < track.hwAt(car.near.idx)) { returned = true; break; }
  }
  assert.ok(returned, 'carro nao conseguiu voltar para a pista');
});

test('geleira: rodada nova com o progresso acumulado da anterior nao acende o gelo da ultima volta', () => {
  // progresso e acumulado entre rodadas: a grade da 3a rodada nasce a ~2 voltas (2,18 L). O perigo do gelo so
  // pode contar a volta da rodada, senao o transbordo da ultima volta ja esta ativo e os carros caem no nascer.
  const g = new Game(players(4), { track, cup: 'war', seed: 3 });
  g.startRound(2.18 * L);
  for (let i = 0; i < 5000 && g.time === 0; i++) g.update(DT); // contagem ate o GO
  for (let i = 0; i < 240; i++) g.update(DT); // 2 s de corrida
  const ice = g.hazards.list.find((h) => h.kind === 'ice');
  assert.equal(g.hazards.lapNow, 1, 'volta da rodada ' + g.hazards.lapNow);
  assert.notEqual(g.hazards.phaseAt(ice, g.time)[0], 'active', 'gelo ativo no inicio da rodada');
  assert.ok(g.cars.every((c) => c.state !== 'falling'), 'carro caiu no gelo logo no nascer');
});
