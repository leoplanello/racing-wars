import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { Game, gridSlot } from '../sim/game.js';
import circuit from '../sim/tracks/testcircuit.js';
import mountain from '../sim/tracks/mountain.js';
import water from '../sim/tracks/water.js';
import farm from '../sim/tracks/farm.js';
import desert from '../sim/tracks/desert.js';
import ice from '../sim/tracks/ice.js';
import city from '../sim/tracks/city.js';
import volcano from './fixtures/volcano.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));

for (const def of [water, farm, desert, ice, city, volcano]) {
  test(`${def.id}: nenhuma grade nasce de cara para um objeto solido`, () => {
    const track = buildTrack(def);
    const g = new Game(players(8), { track });
    const L = track.length;
    let bad = 0, total = 0;
    for (let s = 0; s < L; s += 25) {
      g.startRound(s);
      total++;
      for (const c of g.cars) {
        if (g.blockedAhead(c.x, c.z, c.h, c.y)) { bad++; break; }
      }
    }
    assert.equal(bad, 0, `${bad}/${total} grades com objeto a frente`);
  });
}

test('renascer: sempre de frente para a pista, sem re engatada, e sem objeto a frente', () => {
  const track = buildTrack(water);
  const g = new Game(players(2), { track });
  const c = g.cars[0];
  const L = track.length;
  for (let s = 100; s < L; s += 310) {
    const p = track.pointAt(s);
    // ponto seguro guardado com o carro virado ao contrario (vinha de re)
    c.safes = [{ x: p.x, z: p.z, y: track.elevAt(s), h: Math.atan2(p.tz, p.tx) + Math.PI, progress: s, d: 0, t: 0 }];
    c.progress = s; c.rev = 0.9; c.revIn = true; c.lastRespawnT = undefined; c.lastStuckP = undefined;
    g.respawn(c, 'wreck');
    const q = track.pointAt(c.progress);
    assert.ok(Math.cos(c.h) * q.tx + Math.sin(c.h) * q.tz > 0.5, 'virado ao contrario em ' + s);
    assert.equal(c.rev, 0, 're automatica sobrou');
    assert.ok(c.vx * q.tx + c.vz * q.tz > 0, 'saiu andando para tras em ' + s);
    assert.ok(!g.blockedAhead(c.x, c.z, c.h, c.y), 'objeto a frente em ' + s);
  }
});

test('renascer: re segurada desde antes so vale depois de soltar', async () => {
  const { placeCar, stepCar, DT } = await import('../sim/car.js');
  const track = buildTrack(farm);
  const g = new Game(players(1), { track });
  const c = g.cars[0];
  placeCar(c, track, 40, 0);
  c.locked = false; c.state = 'run';
  c.revIn = true;
  for (let i = 0; i < 120; i++) stepCar(c, track, DT, []);
  const p = track.pointAt(c.progress);
  assert.ok(c.vx * p.tx + c.vz * p.tz > 0, 'andou de re segurando desde a largada');
  c.revIn = false; stepCar(c, track, DT, []);
  c.revIn = true;
  for (let i = 0; i < 400; i++) stepCar(c, track, DT, []);
  const q = track.pointAt(c.progress);
  assert.ok(c.vx * q.tx + c.vz * q.tz < 0, 'depois de soltar e segurar de novo a re funciona');
});

for (const def of [circuit, mountain, water, farm, desert, ice, city, volcano]) {
  test(`${def.id}: 30 carros cabem na câmera e na pista ao largar e reagrupar`, () => {
    const track = buildTrack(def);
    const g = new Game(players(30), { track });
    for (let s = 0; s < track.length; s += 50) {
      g.startRound(s);
      for (const c of g.cars) {
        assert.ok(!g.camera.isCut(c.x, c.z, c.y), 'fora da câmera em ' + s);
        assert.ok(!g.blockedAhead(c.x, c.z, c.h, c.y), 'obstáculo em ' + s);
        for (const b of g.cars) if (b.id < c.id) {
          assert.ok(Math.hypot(c.x - b.x, c.z - b.z) > 3, 'sobreposição em ' + s);
        }
      }
    }
  });
}

test('gridSlot: grade em fila dupla', () => {
  assert.deepEqual(gridSlot(1).side, 1);
});
