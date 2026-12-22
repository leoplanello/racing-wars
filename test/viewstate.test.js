import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeViewState, decodeViewState } from '../shared/protocol.js';

test('estado do celular: codifica e decodifica os carros (posicao, giro, estado)', () => {
  const cars = [
    { id: 0, alive: true, air: false, boost: 1, state: 'run', x: 123.5, z: -456.25, y: 3.5, q: [0, 0.6, 0, 0.8], speed: 47.5, steerSm: -0.5 },
    { id: 7, alive: false, air: true, boost: 0, state: 'wreck', hidden: true, x: -1, z: 2, y: -8, q: [0, 0, 0, 1], speed: 0, steerSm: 0 },
  ];
  const buf = encodeViewState(cars, 12.5);
  assert.equal(buf.byteLength, 6 + 2 * 24);
  const m = new Map();
  assert.equal(decodeViewState(buf, m), 12.5);
  const a = m.get(0), b = m.get(7);
  assert.equal(a.x, 123.5); assert.equal(a.z, -456.25); assert.equal(a.y, 3.5);
  assert.ok(Math.abs(a.q[1] - 0.6) < 1e-4 && Math.abs(a.q[3] - 0.8) < 1e-4);
  assert.equal(a.speed, 47.5); assert.ok(Math.abs(a.steerSm + 0.5) < 0.01); assert.equal(a.boost, 1); assert.equal(a.state, 'run');
  assert.equal(b.alive, false); assert.equal(b.air, true); assert.equal(b.hidden, true); assert.equal(b.state, 'wreck');
  assert.equal(decodeViewState(new Uint8Array([1, 2, 3, 4, 5, 6]).buffer, m), -1);
});
