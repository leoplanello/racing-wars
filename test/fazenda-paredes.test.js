// Nenhum prédio da Fazenda deixa o carro entrar por uma face, e o contorno não vira parede invisível na rua.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { CAR } from '../sim/car.js';
import { fazendaPlan, ROUND } from '../sim/fazendaPlan.js';
import def from '../sim/tracks/fazenda.js';

test('toda face de predio perto da pista tem colisor, e nenhum colisor de predio sai da planta', () => {
  const plan = fazendaPlan(buildTrack(def)), gaps = [], out = [];
  let faces = 0;
  for (const b of plan.buildings) {
    if (ROUND.has(b.kind) || plan.roadD(b.x, b.z) >= 90) continue;
    const own = plan.colliders.filter((c) => c.ref === b), cs = Math.cos(b.yaw), sn = Math.sin(b.yaw);
    for (const c of own) {
      const dx = c.x - b.x, dz = c.z - b.z, p = Math.abs(dx * cs + dz * sn), q = Math.abs(dz * cs - dx * sn);
      if (p + c.r > b.w / 2 + 0.01 || q + c.r > b.d / 2 + 0.01) out.push(`${b.kind} ${b.x.toFixed(0)},${b.z.toFixed(0)}`);
    }
    for (const [nx, nz, half, long] of [[1, 0, b.w / 2, b.d], [-1, 0, b.w / 2, b.d], [0, 1, b.d / 2, b.w], [0, -1, b.d / 2, b.w]]) {
      faces++;
      for (let t = -0.45; t <= 0.451; t += 0.05) { // centro do circulo do carro meio metro para dentro da parede: ja tem de estar batendo
        const p = nx * (half - 0.5) + (nx ? 0 : t * long), q = nz * (half - 0.5) + (nz ? 0 : t * long), x = b.x + p * cs - q * sn, z = b.z + p * sn + q * cs;
        if (!own.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + CAR.circleR)) { gaps.push(`${b.kind} ${b.x.toFixed(0)},${b.z.toFixed(0)}`); break; }
      }
    }
  }
  assert.ok(faces > 100);
  assert.deepEqual([gaps.length, gaps.slice(0, 5)], [0, []], 'faces abertas');
  assert.deepEqual(out.slice(0, 5), [], 'colisor fora da planta');
});
