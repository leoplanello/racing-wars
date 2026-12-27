// O aviao pulverizador passa baixo por cima dos carros nas flores, no sentido da corrida, sem ficar entre eles e a camera da TV.
import test from 'node:test';
import assert from 'node:assert/strict';
import { duster, flyDuster, FIELD } from '../public/host/render/duster.js';

const DT = 1 / 60;
function lap(seed, v, h, spread, d0 = -560) {
  const p = duster(seed), out = { over: null, block: 0, low: Infinity, jump: 0, dust: 0, pose: null };
  let d = d0, was = null;
  for (let t = 0; t < 45; t += DT) {
    d += v * DT;
    const lead = d < 300 ? { d, v } : null, L = FIELD.a0 + d, last = L - spread, cam = { a: last - 25, h };
    flyDuster(p, DT, lead, cam);
    if (was) out.jump = Math.max(out.jump, Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) / DT);
    was = { x: p.x, y: p.y, z: p.z };
    if (p.mode !== 'run' || !lead) continue;
    if (p.dust) out.dust++;
    out.low = Math.min(out.low, p.y);
    if (p.a > L - 2 && !out.over) out.over = { d, y: p.y, yaw: p.yaw };
    // raio da camera pela barriga do aviao: bate no chao em cima de algum carro?
    if (p.a > cam.a + 2 && p.y < h) { const g = cam.a + (p.a - cam.a) * h / (h - p.y + 1); if (g > last - 2 && g < L + 2) out.block++; }
  }
  return out;
}

test('passa por cima do lider dentro das flores, baixo e no sentido da corrida', () => {
  for (const seed of [0, 0.2, 0.45, 0.7, 0.95]) for (const v of [30, 40, 50]) {
    const r = lap(seed, v, 16, 25), id = `semente ${seed}, ${v} u/s`;
    assert.ok(r.over, `${id}: nunca passou por cima`);
    assert.ok(r.over.d > 0 && r.over.d < 274, `${id}: passou fora das flores (${r.over.d.toFixed(0)})`);
    assert.ok(r.over.y < 16, `${id}: alto demais (${r.over.y.toFixed(1)})`);
    assert.ok(Math.abs(r.over.yaw + Math.PI / 2) < 0.01, `${id}: fora do sentido da corrida`);
    assert.ok(r.low >= 9, `${id}: baixo demais (${r.low.toFixed(1)})`);
    assert.ok(r.dust > 120, `${id}: pouco po`);
    assert.ok(r.jump < 100, `${id}: deu um salto (${r.jump.toFixed(0)} u/s)`);
  }
});

test('nao tapa os carros na camera da TV', () => {
  for (const seed of [0, 0.3, 0.6, 0.9]) for (const [h, spread] of [[12, 10], [16, 25], [30, 55], [44, 80]]) {
    const r = lap(seed, 40, h, spread);
    assert.ok(r.block <= 6, `camera a ${h}: ${r.block} quadros na frente dos carros`);
  }
});

test('largada ja dentro das flores tambem recebe o aviao, e sem carros ele so espera', () => {
  const p = duster(0.5); let low = Infinity;
  for (let t = 0; t < 40; t += DT) { flyDuster(p, DT, null, null); low = Math.min(low, p.y); }
  assert.ok(p.mode === 'hold' && low > 35);
});
