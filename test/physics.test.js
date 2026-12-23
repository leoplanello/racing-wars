// 1.1.1: pulo na rampa depende do embalo; o carro vivo nunca capota (batida, golpe ou pouso duro)
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import farm from '../sim/tracks/farm.js';
import desert from '../sim/tracks/desert.js';
import { Game } from '../sim/game.js';
import { placeCar, stepCar, hitCar, DT, CAR } from '../sim/car.js';

const one = (def) => new Game([{ id: 0, name: 'P', color: 0, isBot: true }], { track: buildTrack(def), seed: 3 });

/** Altura maxima acima do chao depois de largar a `sp` u/s logo antes do pe da rampa. */
function jump(def, h, sp) {
  const g = one(def), c = g.cars[0], L = g.track.length;
  placeCar(c, g.track, h.from * L - (h.rise ?? 24) - 2, 0);
  c.locked = false; c.state = 'run';
  c.vx = Math.cos(c.h) * sp; c.vz = Math.sin(c.h) * sp;
  let top = 0;
  for (let i = 0; i < 120 * 4; i++) {
    c.steer = 0;
    stepCar(c, g.track, DT, []);
    top = Math.max(top, c.y - g.track.elevAt(c.near.s));
  }
  return top;
}

test('rampa: quem chega devagar pula bem mais baixo que quem chega rapido', () => {
  for (const h of farm.hills.filter((x) => x.fall === 0)) {
    const slow = jump(farm, h, 4), fast = jump(farm, h, CAR.cruise);
    assert.ok(slow < fast * 0.65, `rampa ${h.from}: devagar ${slow.toFixed(1)} x rapido ${fast.toFixed(1)}`);
    assert.ok(fast > 5, `rampa ${h.from}: rapido ainda voa (${fast.toFixed(1)})`);
  }
});

test('sem capotagem: golpe forte e pouso duro nunca deixam o carro de cabeca para baixo', () => {
  const g = one(farm), c = g.cars[0];
  placeCar(c, g.track, 200, 0);
  c.locked = false; c.state = 'run';
  c.vx = Math.cos(c.h) * 40; c.vz = Math.sin(c.h) * 40;
  for (let k = 0; k < 4; k++) {
    hitCar(c, 1.4);
    for (let i = 0; i < 120 * 3; i++) {
      stepCar(c, g.track, DT, []);
      assert.ok(c.upY > Math.cos(CAR.maxTilt) - 0.05, `inclinou demais: upY ${c.upY.toFixed(2)}`);
    }
    assert.equal(c.state, 'run', 'voltou a rodar depois do golpe');
  }
  // duna do deserto: pouso que antes capotava agora so da um tranco
  const d = one(desert), car = d.cars[0], h = desert.hills.find((x) => x.from === 0.143);
  placeCar(car, d.track, h.from * d.track.length - 60, 0);
  car.locked = false; car.state = 'run';
  car.vx = Math.cos(car.h) * CAR.cruise; car.vz = Math.sin(car.h) * CAR.cruise;
  for (let i = 0; i < 120 * 4; i++) { car.steer = 0; stepCar(car, d.track, DT, []); assert.ok(car.upY > 0.7, 'virou na duna'); }
});

test('barril que explode detona os barris vizinhos em cadeia, e o barril isolado fica', () => {
  const g = one(farm), sc = g.track.scenery;
  const bar = sc.pumps.filter((p) => p.type === 'fuelbarrel');
  const near = (a, b) => a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 6;
  const first = bar.find((b) => bar.some((o) => near(b, o)));
  assert.ok(first, 'a pista tem um grupo de barris');
  const group = bar.filter((b) => b === first || near(b, first));
  sc.ignite(first, 0.01);
  const booms = [];
  for (let i = 0; i < 120 * 3; i++) { g.updatePumps(DT); booms.push(...g.events.filter((e) => e.type === 'pumpBoom')); g.events.length = 0; }
  for (const b of group) assert.ok(b.burnt, 'vizinho explodiu junto');
  const far = bar.find((b) => group.every((o) => Math.hypot(o.x - b.x, o.z - b.z) > 40));
  if (far) assert.ok(!far.burnt, 'barril longe nao explode');
  assert.ok(booms.length >= group.length, 'cada barril gera sua explosao');
});
