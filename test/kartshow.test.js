// Camera de kart no celular (1.2): liga quando o carro some da TV e desliga quando volta, sem piscar na borda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KART_SHOW, newKartShow, ndcOf, edgeOf, tvSight, kartShowStep } from '../sim/kartshow.js';

// matriz view-projection (coluna a coluna, como o Three) de uma camera em `eye` olhando para `at`
function viewProj(eye, at, fovY = 52, aspect = 16 / 9, near = 0.5, far = 2000) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const zA = norm(sub(eye, at)), xA = norm(cross([0, 1, 0], zA)), yA = cross(zA, xA);
  const V = [xA[0], yA[0], zA[0], 0, xA[1], yA[1], zA[1], 0, xA[2], yA[2], zA[2], 0, -dot(xA, eye), -dot(yA, eye), -dot(zA, eye), 1];
  const f = 1 / Math.tan((fovY * Math.PI) / 360), nf = 1 / (near - far);
  const P = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  const M = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) M[c * 4 + r] += P[k * 4 + r] * V[c * 4 + k];
  return M;
}
// camera da TV: 30 u atras e 18 u acima da origem, olhando para +x
const cam = { x: -30, y: 18, z: 0 };
const M = viewProj([cam.x, cam.y, cam.z], [10, 0, 0]);
const flat = { scenery: null, terrain: null };
const car = (x, z, h = 0) => ({ x, y: 0, z, h });

test('projecao: o alvo da camera fica no centro da tela; atras da camera conta como fora', () => {
  const o = ndcOf(M, 10, 0, 0);
  assert.ok(Math.abs(o.nx) < 1e-6 && Math.abs(o.ny) < 1e-6 && o.d > 0);
  assert.equal(edgeOf(M, -60, 0, 0), 9);
});

test('no meio da pista: visivel; muito atras, pelo lado ou pela frente: sumiu', () => {
  assert.deepEqual([tvSight(flat, M, cam, car(10, 0), false).gone, tvSight(flat, M, cam, car(10, 0), false).seen], [false, true]);
  assert.ok(tvSight(flat, M, cam, car(-45, 0), false).gone, 'muito atras (atras da camera)');
  // pelo lado: |nx| entre 1 e 2 (a regra antiga so cortava com cutNx = 2, entao o celular nao ligava)
  let z = 0;
  while (edgeOf(M, 10, KART_SHOW.carY, z) < 1.3) z += 0.5;
  assert.ok(Math.abs(ndcOf(M, 10, KART_SHOW.carY, z).nx) < 2);
  assert.ok(tvSight(flat, M, cam, car(10, z, Math.PI / 2), false).gone, 'saiu pelo lado');
  assert.ok(tvSight(flat, M, cam, { x: 40, y: 60, z: 0, h: 0 }, false).gone, 'saiu pelo topo (no alto de uma rampa)');
});

test('fora da pista, atalho ou tunel (flags): sumiu mesmo dentro do quadro', () => {
  const s = tvSight(flat, M, cam, car(10, 0), true);
  assert.equal(s.gone, true); assert.equal(s.seen, false);
});

test('coberto por um predio entre a camera e o carro: sumiu; por uma arvore: nao', () => {
  const bldg = { x: -10, z: 0, r: 4.6, top: 40, kind: 'bldg' };
  const tr = (col) => ({ terrain: null, scenery: { query: (x, z, r, out) => { out.length = 0; if (Math.hypot(col.x - x, col.z - z) < r + col.r) out.push(col); return out; } } });
  const a = tvSight(tr(bldg), M, cam, car(10, 0), false);
  assert.equal(a.covered, true); assert.equal(a.gone, true);
  const b = tvSight(tr({ ...bldg, kind: 'tree', r: 1.2, top: 6 }), M, cam, car(10, 0), false);
  assert.equal(b.gone, false);
  const hill = { terrain: { heightAt: (x) => (x > -15 && x < -5 ? 30 : -5) }, scenery: null };
  assert.equal(tvSight(hill, M, cam, car(10, 0), false).covered, true, 'morro na frente');
});

test('histerese: liga em ate 0,3 s depois de sumir e desliga quando volta', () => {
  const dt = 0.05, st = newKartShow();
  const vis = tvSight(flat, M, cam, car(10, 0), false), gone = tvSight(flat, M, cam, car(-45, 0), false);
  for (let i = 0; i < 20; i++) assert.equal(kartShowStep(st, vis, dt), false);
  let t = 0;
  while (!kartShowStep(st, gone, dt)) { t += dt; assert.ok(t < 1, 'nunca ligou'); }
  t += dt;
  assert.ok(t <= 0.3 + 1e-9, `ligou em ${t.toFixed(2)} s`);
  let back = 0;
  while (kartShowStep(st, vis, dt)) { back += dt; assert.ok(back < 2, 'nunca desligou'); }
  assert.ok(back + dt <= KART_SHOW.offT + 0.06, `desligou em ${(back + dt).toFixed(2)} s`);
});

test('na borda do quadro: nao pisca', () => {
  const dt = 0.05, st = newKartShow();
  const at = (e) => ({ gone: e > KART_SHOW.out, seen: e < KART_SHOW.back });
  // carro balancando na borda (0,95 .. 1,01): fica desligada
  let flips = 0, was = false;
  for (let i = 0; i < 200; i++) { const h = kartShowStep(st, at(i % 2 ? 0.95 : 1.01), dt); if (h !== was) flips++; was = h; }
  assert.equal(flips, 0);
  // sumiu de vez, depois balanca na borda (0,95 .. 1,05): fica ligada (so desliga bem dentro do quadro)
  for (let i = 0; i < 4; i++) kartShowStep(st, at(1.3), dt);
  assert.equal(st.hid, true);
  flips = 0; was = true;
  for (let i = 0; i < 200; i++) { const h = kartShowStep(st, at(i % 2 ? 0.95 : 1.05), dt); if (h !== was) flips++; was = h; }
  assert.equal(flips, 0);
  // voltou para o meio: desliga
  for (let i = 0; i < 10; i++) kartShowStep(st, at(0.3), dt);
  assert.equal(st.hid, false);
});
