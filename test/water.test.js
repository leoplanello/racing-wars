import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import water from '../sim/tracks/water.js';
import { Game } from '../sim/game.js';
import { placeCar, stepCar, DT } from '../sim/car.js';
import { buildScenery } from '../sim/scenery.js';

const track = buildTrack(water);
const L = track.length;
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));

test('water hill: ~5,2 mil u, curvas viaveis e trechos distantes separados', () => {
  assert.ok(L > 4800 && L < 6200, 'comprimento ' + L);
  assert.ok(track.minRadius() > 16, 'raio minimo ' + track.minRadius());
  for (let i = 0; i < track.N; i += 4) for (let j = i + 1; j < track.N; j += 4) {
    if (Math.min(j - i, track.N - (j - i)) * track.ds < 200) continue;
    assert.ok(Math.hypot(track.X[i] - track.X[j], track.Z[i] - track.Z[j]) >= track.HW[i] + track.HW[j] + 10, 'trechos colados');
  }
});

test('water hill: maior parte fora de estrada, areas largas e gargalos de 1-2 carros', () => {
  let unm = 0, wide = 0, narrow = 0;
  for (let i = 0; i < track.N; i++) { unm += track.UNMARKED[i]; if (track.HW[i] >= 22) wide++; if (track.HW[i] <= 7.5) narrow++; }
  assert.ok(unm / track.N >= 0.6, 'fora de estrada ' + (unm / track.N).toFixed(2));
  assert.ok(wide * track.ds > 600, 'pouca area larga');
  assert.ok(narrow * track.ds > 300, 'poucos gargalos');
});

test('water hill: nenhuma agua sobre a estrada; mar ao lado das praias; túnel fechado sob a água', () => {
  for (let i = 0; i < track.N; i += 2) if (!track.BRIDGE[i]) assert.ok(!track.terrain.waterAt(track.X[i], track.Z[i]), 'agua na estrada em ' + (i / track.N).toFixed(3));
  for (const h of water.hazards) {
    const p = track.pointAt(((h.from + h.to) / 2) * L);
    assert.ok(track.terrain.waterAt(p.x + p.nx * (h.d[0] - 8), p.z + p.nz * (h.d[0] - 8)), 'onda sem mar atras');
  }
  const b = water.bridges[0], i = Math.floor(((b.from + b.to) / 2) * track.N);
  assert.equal(track.hardWall(i, 1), true);
  assert.equal(track.wallStyle(i), 'none');
  const p = track.pointAt(((b.from + b.to) / 2) * L);
  assert.ok(track.terrain.waterAt(p.x + p.nx * 16, p.z + p.nz * 16) && track.terrain.waterAt(p.x - p.nx * 16, p.z - p.nz * 16), 'agua sob o pier');
});

test('Water Hill mantém o carro seco no fundo da passagem submersa', () => {
  const g = new Game(players(2), { track, cup: 'war', seed: 4 });
  const b = water.bridges[0], s = (b.from + b.to) * L / 2;
  const c = g.cars[0];
  placeCar(c, track, s, 0);
  assert.ok(track.elevAt(s) + water.living.canopy.radius < -1.1);
  assert.ok(track.terrain.heightAt(c.x, c.z) < track.elevAt(s));
  c.alive = true;
  c.state = 'run';
  g.state = 'RACING';
  g.debug.noCut = true;
  for (let i = 0; i < 30; i++) g.step(DT);
  assert.ok(c.alive && c.state !== 'falling');
});

test('Water Hill segura o carro contra a parede de vidro', () => {
  const g = new Game(players(2), { track: buildTrack(water), cup: 'fast', seed: 4 });
  g.state = 'RACING'; g.time = 0;
  const b = water.bridges[0], car = g.cars[0];
  placeCar(car, g.track, ((b.from + b.to) / 2) * L, 0);
  car.locked = false; car.state = 'run';
  const p = g.track.pointAt(((b.from + b.to) / 2) * L);
  car.h = Math.atan2(p.nz, p.nx); // de lado, para fora do pier
  car.vx = p.nx * 20; car.vz = p.nz * 20;
  for (let k = 0; k < 120 * 4 && car.alive; k++) { car.steer = 0; g.step(DT); }
  assert.ok(car.alive && car.state !== 'falling', 'atravessou a parede do túnel');
});

test('water hill: conteineres e casas fora da estrada; rampas lancam e pousam', () => {
  const t = buildTrack(water), sc = buildScenery(t);
  for (const pr of sc.props) {
    if (!['container', 'hut'].includes(pr.type)) continue; // barcos e guarda-vidas sao obstaculos de proposito nas areas largas
    for (const c of pr.cols) assert.ok(sc.dist(c.x, c.z) > t.HW[t.nearest(c.x, c.z, -1, t.newNear()).idx] + c.r - 0.5, `${pr.type} invade a estrada`);
  }
  for (const h of water.hills.filter((x) => x.fall === 0)) {
    const g = new Game(players(1), { track: buildTrack(water), cup: 'fast', seed: 3 });
    const car = g.cars[0];
    placeCar(car, g.track, h.from * L - 90, 0);
    car.locked = false; car.state = 'run';
    car.vx = Math.cos(car.h) * 38; car.vz = Math.sin(car.h) * 38;
    let air = false;
    for (let i = 0; i < 120 * 5; i++) { stepCar(car, g.track, DT, []); car.steer = 0; air = air || car.air; }
    assert.ok(air, `rampa ${h.from} nao lanca`);
    assert.notEqual(car.state, 'wreck');
  }
});
