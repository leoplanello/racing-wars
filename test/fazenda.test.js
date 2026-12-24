import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { stepCar } from '../sim/car.js';
import fazenda from '../sim/tracks/fazenda.js';
import { bots, drive, place } from './fixtures/europa.js';

const track = buildTrack(fazenda), L = track.length, lp = fazenda.leap;
const game = (n, seed = 5) => { const g = new Game(bots(n), { track, cup: 'super', seed, mode: 'race' }); g.luck = null; g.debug.noCut = true; return g; };

test('Fazenda: a volta limpa dura de 90 a 120 s e ninguem cai no salto', () => {
  const g = game(4), dead = [];
  const laps = drive(g, { time: 300, laps: 2, dead }), t = laps.find((l) => l.length >= 2);
  assert.ok(t, 'nenhum bot completou duas voltas');
  const lap = t[1] - t[0];
  assert.ok(lap >= 90 && lap <= 120, `volta de ${lap.toFixed(1)} s`);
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
