import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { Hazards } from '../sim/hazards.js';
import ice from '../sim/tracks/ice.js';
import water from '../sim/tracks/water.js';

function advance(hz, lap) {
  const car = { alive: false, progress: (lap - 0.9) * hz.track.length };
  hz.update(10 * lap, { cars: [car], events: [] });
}

test('Geleira abre só parte do lago na última volta', () => {
  const hz = new Hazards(buildTrack(ice));
  const hole = hz.list.find(h => h.kind === 'ice');
  assert.ok(hole);
  for (const [i, phase] of ['idle', 'warn', 'active'].entries()) {
    advance(hz, i + 1);
    assert.equal(hole.phase, phase);
    const car = { alive: true, near: { s: hole.s0 + 1, d: -5 } };
    assert.equal(hz.hits(hole, car), i === 2);
    car.near.d = hole.safe;
    assert.equal(hz.hits(hole, car), false);
  }
  for (const kind of ['penguin', 'snowball', 'sled']) assert.ok(hz.movers.some(g => g.kind === kind));
});

test('Water Hill avança a maré uma vez por volta e mantém a rota dos bots livre', () => {
  const hz = new Hazards(buildTrack(water));
  const wave = hz.list[0], initial = wave.d1;
  for (const lap of [1, 2, 2, 3]) {
    advance(hz, lap);
    assert.equal(wave.d1, initial + 3 * (lap - 1));
    assert.ok(wave.safe > wave.d1);
  }
  hz.update(0);
  assert.equal(wave.d1, initial);
});
