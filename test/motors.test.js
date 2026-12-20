import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPaint, COLORS } from '../shared/protocol.js';
import { drive, profile } from '../public/host/motors.js';

test('pintura aceita só os índices válidos da paleta', () => {
  for (const value of [-1, 0.3, '5', false, null, {}, COLORS.length]) assert.equal(cleanPaint(value), null);
  for (const i of COLORS.keys()) assert.equal(cleanPaint(i), i);
});

const car = { id: 0, state: 'run', alive: true, speed: 40, slip: 0 };
test('30 timbres independentes da pintura', () => {
  assert.equal(new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify(profile(i)))).size, 30);
  assert.deepEqual(drive({}, car, .04), drive({}, { ...car, paint: 9 }, .04));
});
test('acelera, troca marcha e cala em velocidade estável', () => {
  const state = {};
  const frame = (speed, extra) => drive(state, { ...car, speed, ...extra }, .04);
  assert.equal(frame(0).power, 0);
  const first = frame(14);
  assert.ok(first.power > 0 && frame(17).hz < first.hz);
  for (let i = 0; i < 60; i++) frame(42 + .06 * Math.sin(i));
  assert.equal(frame(42).power, 0);
  assert.ok(frame(42, { slip: 10 }).skid > 0);
  assert.equal(frame(42, { air: true, slip: 10 }).skid, 0);
  assert.ok(frame(42, { boost: 1 }).power > 0);
  for (const extra of [{ alive: false }, { hidden: true }, { state: 'grid' }])
    assert.equal(frame(38, extra).power, 0);
});

test('cinco marchas com corte, retomada, redução e proteção contra trocas repetidas', () => {
  const s = {}, step = speed => drive(s, { ...car, speed }, .04);
  step(0);
  const shifts = [];
  for (let speed = 1; speed <= 60; speed++) {
    const f = step(speed);
    if (f.change) {
      shifts.push(f.gear);
      assert.ok(f.power < .45);
    }
  }
  assert.deepEqual(shifts, [2, 3, 4, 5]);
  assert.ok(step(61).power > .8);
  for (let n = 0; n < 25; n++) assert.equal(step(45 + Math.sin(n)).gear, 5);
  const down = step(38);
  assert.equal(down.change, -1);
  assert.equal(down.gear, 4);
  assert.ok(down.power > .35);
});
test('ré, salto e renascimento não produzem trocas falsas', () => {
  const s = {}, step = (speed, extra) => drive(s, { ...car, speed, ...extra }, .04);
  step(0);
  assert.equal(step(16, { revIn: true }).gear, -1);
  step(0);
  step(12);
  assert.equal(step(21, { air: true }).gear, 1);
  step(0, { alive: false });
  assert.equal(step(42).change, 0);
});
