// Direcao progressiva (toque curto corrige, segurar fecha a curva, soltar para de girar) e pelotao junto (car.catchup).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { makeCar, placeCar, stepCar, DT, CAR } from '../sim/car.js';
import { Game, CATCHUP } from '../sim/game.js';
import { V1 } from '../sim/tracks/v1.js';
import { lateInput } from '../shared/protocol.js';

const yard = buildTrack({ ...V1['test-v1'], bridges: [], hills: [], baseSurface: 0 });
yard.hwAt = () => 1e6; yard.hardWall = () => false; yard.boundary = 'none'; // patio sem fim
const cruising = (surf = 0, k = 1) => {
  yard.surfaceAt = () => surf;
  const c = makeCar(0); placeCar(c, yard, 100, 0); c.locked = false; c.state = 'run'; c.throttle = k;
  for (let i = 0; i < 480; i++) stepCar(c, yard, DT, []);
  return c;
};
/** Seta apertada por `ms` e solta: graus virados no fim, graus depois de soltar, giro para o outro lado e s ate parar de girar. */
function press(ms, surf, k, boost = false) {
  const c = cruising(surf, k), h0 = c.h; let stop = 0, back = 0;
  c.steer = 1;
  for (let i = 0; i < Math.round(ms / 1000 / DT); i++) { if (boost) c.boost = 1; stepCar(c, yard, DT, []); }
  const h1 = c.h; c.steer = 0;
  for (let i = 0; i < 180; i++) { if (boost) c.boost = 1; stepCar(c, yard, DT, []); if (Math.abs(c.w) > 0.2) stop = (i + 1) * DT; back = Math.min(back, c.w); }
  return { deg: (c.h - h0) * 57.3, after: (c.h - h1) * 57.3, stop, back };
}

test('direcao: toque curto corrige pouco e segurar vira cada vez mais, no asfalto e na terra', () => {
  for (const surf of [0, 1]) for (const k of [0.5, 1]) {
    const d = [60, 100, 200, 500, 1000].map((ms) => press(ms, surf, k).deg), tag = `piso ${surf} ritmo ${k}: ${d.map((x) => x.toFixed(1))}`;
    assert.ok(d[0] > 0.4 && d[0] < 3, tag); // eram 9 graus
    assert.ok(d[1] < 7, tag); // eram 17
    assert.ok(d[2] > 8 && d[2] < 25, tag); // eram 30 a 42
    assert.ok(d[3] > 50 && d[4] > 120, tag + ': segurar ainda fecha a curva');
    for (let i = 1; i < 5; i++) assert.ok(d[i] > d[i - 1] * 1.4, tag);
  }
  assert.ok(press(200, 0, 1).deg < press(200, 0, 0.5).deg, 'em velocidade alta a resposta e mais mansa');
  assert.ok(press(200, 0, 1, true).deg <= press(200, 0, 1).deg * 1.1, 'com nitro tambem');
});

test('direcao: ao soltar, o carro para de girar logo, sem balancar para o outro lado', () => {
  for (const surf of [0, 1]) for (const ms of [60, 200, 500, 1000]) {
    const r = press(ms, surf, 1), tag = `piso ${surf} ${ms} ms`;
    assert.ok(r.stop < 0.12, `${tag}: girou por mais ${r.stop.toFixed(2)} s`);
    assert.ok(r.after < 10, `${tag}: virou mais ${r.after.toFixed(1)} graus depois de soltar`);
    assert.ok(r.back > -0.25, `${tag}: balancou ${r.back.toFixed(2)} rad/s`);
  }
});

test('direcao: teclado e celular dao o mesmo comando (setas cruzadas, toque mais curto que um quadro, pacote atrasado)', async () => {
  const on = {}, old = globalThis.addEventListener;
  globalThis.addEventListener = (k, f) => { on[k] = f; };
  const { Keyboard } = await import('../public/host/kbd.js');
  const kb = new Keyboard(), key = (t, k) => on[t]({ key: k, preventDefault() {} });
  globalThis.addEventListener = old;
  key('keydown', 'ArrowLeft'); key('keyup', 'ArrowLeft');
  assert.equal(kb.takeSteer(), -1); assert.equal(kb.takeSteer(), 0);
  key('keydown', 'ArrowLeft'); key('keydown', 'ArrowRight');
  assert.ok(kb.rev); assert.equal(kb.takeSteer(), 1, 'vale a ultima seta, como em pad.js');
  key('keyup', 'ArrowLeft'); assert.equal(kb.takeSteer(), 1);
  key('keyup', 'ArrowRight'); assert.equal(kb.takeSteer(), 0);
  assert.ok(lateInput(9, 10) && lateInput(255, 0) && !lateInput(11, 10) && !lateInput(0, 255) && !lateInput(5, undefined));
});

test('pelotao: atras acelera mais, na frente menos, aos poucos, pela rota oficial, igual para jogador e bot', () => {
  const g = new Game(Array.from({ length: 5 }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: i % 2 === 1 })), { track: buildTrack(V1['test-v1']), cup: 'fast' });
  for (const c of g.cars) { c.state = 'run'; c.locked = false; }
  const set = (p) => g.cars.forEach((c, i) => { c.progress = c.routeP = p[i]; c.catchup = 0; });
  set([400, 360, 350, 340, 300]);
  let last = 0;
  for (let i = 0; i < 480; i++) { g.updateCatchup(DT); const k = g.cars[4].catchup; assert.ok(k >= last && k - last < 0.02, 'sem tranco'); last = k; }
  const k = g.cars.map((c) => c.catchup);
  assert.ok(k[0] < -0.9 && k[4] > 0.9 && Math.abs(k[2]) < 1e-9, k.join());
  assert.ok(Math.abs(k[1]) < 0.15 && Math.abs(k[3]) < 0.15, 'perto do meio quase nada muda');
  set([400, 360, 350, 340, 300]); g.cars[4].routeP = 345; // num atalho o progresso da rota vale mais que o trecho da pista ao lado
  g.updateCatchup(1); assert.equal(g.cars[4].catchup, 0);
  set([400, 360, 350, 340, -900]); g.updateCatchup(1); assert.ok(Math.abs(g.cars[2].catchup) < 1e-9, 'um carro perdido nao puxa o meio');
  assert.ok(CATCHUP.to < 78, 'o ajuste chega ao maximo antes do corte');

  const run = (catchup, extra = {}) => { const c = cruising(); Object.assign(c, { catchup, vx: 0, vz: 0 }, extra); let t = 0; for (let i = 0; i < 600; i++) { stepCar(c, yard, DT, []); if (!t && c.speed > 30) t = i * DT; } return { t, v: c.speed }; };
  const mid = run(0), back = run(1), lead = run(-1);
  assert.ok(back.t < mid.t && mid.t < lead.t, `ate 30 u/s: ${back.t} ${mid.t} ${lead.t}`);
  assert.ok(back.v < mid.v * 1.16 && lead.v > mid.v * 0.94, `final: ${back.v.toFixed(1)} ${mid.v.toFixed(1)} ${lead.v.toFixed(1)}`);
  assert.ok(Math.abs(run(-1, { boost: 9 }).v - run(0, { boost: 9 }).v) < 1e-6, 'o nitro do lider e igual');
  assert.ok(run(-1, { draft: 1 }).v > lead.v * 1.05, 'o vacuo continua valendo');
});
