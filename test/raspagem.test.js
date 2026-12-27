// Batida: o carro raspa e segue para a frente; nunca anda de re sozinho.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { makeCar, placeCar, stepCar } from '../sim/car.js';
import def from '../sim/tracks/testcircuit.js';
import farm from '../sim/tracks/farm.js';
import { Game, RULES } from '../sim/game.js';

const DT = 1 / 120, track = buildTrack(def), P = track.pointAt(0), TH = Math.atan2(P.tz, P.tx);
track.scenery = null; // so a parede e o objeto do teste
const NR = track.nearest(P.x, P.z, -1, track.newNear()), LIM = track.hwAt(NR.idx) + track.verge;

/** Bate a 40 u/s com `ang` graus contra a parede da reta ou contra um objeto de raio `r`; mede 2 s depois do primeiro contato. */
function crash(ang, r = 0, input = {}) {
  const c = makeCar(0), a = (ang * Math.PI) / 180, v = 40; let obs = null;
  placeCar(c, track, 0, 0); c.locked = false; c.alive = true; c.state = 'run';
  if (r) { const off = (r + 1) * Math.cos(a); obs = [{ x: c.x + P.tx * (r + 5) + P.nx * off, z: c.z + P.tz * (r + 5) + P.nz * off, r, y: 0, active: true }]; } else {
    const d = LIM - 1.9 - 1.8 * Math.sin(a); c.h = TH + a; c.x += P.nx * d; c.z += P.nz * d;
  }
  c.vx = Math.cos(c.h) * v; c.vz = Math.sin(c.h) * v; Object.assign(c, input);
  const out = { back: 0, still: 0 }; let hit = -1;
  for (let i = 0; hit < 0 ? i < 240 : i < hit + 240; i++) {
    stepCar(c, track, DT, [], obs);
    if (c.contact && hit < 0) hit = i;
    if (hit < 0) continue;
    out.back = Math.min(out.back, c.vx * Math.cos(c.h) + c.vz * Math.sin(c.h));
    if (c.speed < 2) out.still += DT;
    if (i === hit + 12) out.v01 = c.speed;
    if (i === hit + 120) { out.v1 = c.speed; out.turn = Math.abs(c.h - TH); }
  }
  assert.ok(hit >= 0, 'nao bateu');
  return out;
}

test('parede e objeto: raspa a 15, 30, 60 graus e de frente, sem re e sem parar', () => {
  // velocidade minima 0,1 s e 1 s depois da batida
  for (const [ang, v01, v1] of [[15, 32, 26], [30, 24, 26], [60, 10, 22], [90, 0, 13]]) for (const r of [0, 1.2, 5]) {
    const o = crash(ang, r), at = `${ang} graus, ${r ? 'objeto ' + r : 'parede'}: ${JSON.stringify(o)}`;
    assert.ok(o.back > -0.5, 'andou de re: ' + at);
    assert.ok(o.still < 0.25, 'travou: ' + at);
    assert.ok(o.v01 >= v01 && o.v1 >= v1, 'perdeu velocidade demais: ' + at);
    if (!r) assert.ok(o.turn < 0.2, 'nao alinhou com a parede: ' + at);
  }
});

test('de frente: a seta escolhe o lado, e a re do piloto continua valendo', () => {
  for (const steer of [-1, 1]) { const o = crash(90, 0, { steer }); assert.ok(o.back > -0.5 && o.v1 > 15, JSON.stringify(o)); }
  assert.ok(crash(90, 0, { revIn: true, revPad: true, revHold: 0 }).back < -5, 'as duas setas dao re contra a parede');
});

test('fora da pista e fora da tela, com o pelotao indo embora: 6 s para voltar; quem volta fora da tela tem os 3 s dela', () => {
  const life = (outFor) => {
    const g = new Game([0, 1, 2].map((i) => ({ id: i, name: 'p' + i, color: i })), { track: buildTrack(farm), seed: 2 }), L = g.track;
    for (let t = 0; t < 6; t += 1 / 60) g.update(1 / 60);
    let s = 0; while (L.hardWall(L.nearest(L.pointAt(s).x, L.pointAt(s).z, -1, L.newNear()).idx, 40)) s += 10;
    const put = (c, at, d) => { const p = L.pointAt(at); c.x = p.x + p.nx * d; c.z = p.z + p.nz * d; c.y = L.groundAt(c.x, c.z, -1).y; c.h = Math.atan2(p.tz, p.tx); c.vx = p.tx * 4; c.vz = p.tz * 4; c.air = false; c.vy = 0; };
    g.cars.forEach((c) => { placeCar(c, L, s, 0); c.state = 'run'; c.locked = false; c.progress = c.prevS = s; c.shield = 0; c.watchP = undefined; }); g.frameCamera(true);
    const me = g.cars[0]; let t = 0;
    for (; t < 12 && me.alive; t += 1 / 60) { put(me, s + 4 * t, t < outFor ? L.edgeAt(me.near.idx) + 25 : 0); g.cars.slice(1).forEach((c, i) => put(c, s + 38 * t, i * 4 - 2)); g.update(1 / 60); g.drainEvents(); }
    return t;
  };
  const off = life(99), on = life(2);
  assert.ok(Math.abs(off - RULES.offWarn) < 0.3, 'fora da pista durou ' + off.toFixed(1));
  assert.ok(on > 2.5 && on < 5.8, 'de volta a pista aos 2 s, fora da tela, durou ' + on.toFixed(1));
});

test('aviso de fora da tela nao pisca: quem volta por meio segundo segue na mesma contagem', () => {
  const g = new Game([0, 1].map((i) => ({ id: i, name: 'p' + i, color: i })), { track: buildTrack(farm), seed: 2 }), c = g.cars[0];
  g.camera.leadCar = g.cars[1]; g.cars[1].routeP = c.routeP = 0; c.shield = 0; c.offT = 0; c.alive = true;
  let seen = false; g.camera.onScreen = () => seen;
  const run = (s, place = 'route') => { c.place = place; for (let t = 0; t < s; t += DT) g.cutCheck(c, 1, DT); return g.drainEvents().filter((e) => e.type === 'cutWarn').map((e) => e.left); };
  g.drainEvents(); run(2); const at = c.cutT; assert.ok(at > 0.5, 'contando');
  seen = true; assert.deepEqual(run(0.5), []); assert.equal(c.cutT, at, 'na tela a contagem para');
  seen = false; assert.deepEqual(run(0.5, 'shortcut'), []); assert.equal(c.cutT, at, 'no atalho tambem');
  run(0.1); assert.ok(c.cutT > at, 'saiu de novo: continua de onde parou');
  seen = true; assert.deepEqual(run(1.2), [-1], 'de volta de vez: some uma vez so'); assert.equal(c.cutT, 0);
});
