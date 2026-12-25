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
    // as alturas incluem o labio (3,4 u); 0,72 desde a 1.6.1, porque o cruzeiro caiu 10% e so o pulo rapido baixou
    const slow = jump(farm, h, 4), fast = jump(farm, h, CAR.cruise);
    assert.ok(slow < fast * 0.72, `rampa ${h.from}: devagar ${slow.toFixed(1)} x rapido ${fast.toFixed(1)}`);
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

test('raio unico: mina e missil matam quem esta a menos de 7 m, e quem esta fora sobrevive', async () => {
  const { BLAST } = await import('../sim/items.js');
  for (const kind of ['mine', 'missile']) {
    const g = new Game([0, 1, 2].map((i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track: buildTrack(farm), seed: 3 });
    const [a, b, c] = g.cars;
    for (const car of g.cars) { placeCar(car, g.track, 300, 0); car.locked = false; car.state = 'run'; }
    b.x = a.x + BLAST - 0.5; b.z = a.z; c.x = a.x + BLAST + 0.5; c.z = a.z;
    g.items.explode(g, a.x, a.z, kind, 1, -1, null);
    assert.ok(!a.alive && !b.alive, kind + ': dentro do raio explode');
    assert.ok(c.alive, kind + ': fora do raio sobrevive');
  }
});

test('objetos que caem (1.1.2): cada tipo vira obstaculo na pista, sempre sobra passagem, e some na rodada nova', async () => {
  const test0 = (await import('./fixtures/testcircuit.js')).default;
  const g = new Game([0, 1].map((i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track: buildTrack(test0), seed: 3 });
  const kinds = new Set(g.traps.sites.map((t) => t.kind));
  for (const k of ['pole', 'crane', 'tires', 'billboard', 'facade']) assert.ok(kinds.has(k), 'a Ponte do Rio tem ' + k);
  const tr = g.track;
  for (const t of g.traps.sites) {
    g.traps.start(t, g, 0);
    for (let i = 0; i < 150; i++) g.traps.update(DT, g);
    assert.equal(t.state, 'down', t.kind + ' caiu');
    const on = g.traps.obstacles.filter((c) => t.circles.includes(c));
    assert.ok(on.length >= 3, t.kind + ' bloqueia a pista');
    // passagem: em algum ponto da largura nao ha circulo
    const hw = tr.HW[t.idx], p = tr.pointAt(t.s);
    let free = 0;
    for (let d = -hw + 1; d <= hw - 1; d += 0.5) {
      const x = p.x + p.nx * d, z = p.z + p.nz * d;
      if (!on.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 1.4)) free++;
    }
    assert.ok(free >= 8, t.kind + ': sobra passagem de ' + free * 0.5 + ' u');
  }
  g.traps.reset();
  assert.ok(g.traps.sites.every((t) => t.state === 'idle'), 'tudo volta de pe na rodada nova');
});

test('Plano 2.0: cada tipo de objeto que cai bloqueia parte da pista e deixa uma faixa livre do comeco ao fim', async () => {
  const { TRAP_KINDS } = await import('../sim/traps.js');
  const test0 = (await import('./fixtures/testcircuit.js')).default;
  for (const kind of Object.keys(TRAP_KINDS)) {
    if (TRAP_KINDS[kind].soft) continue; // poca, nuvem, rampa e porta (Europa) nao seguram o carro: test/europa.test.js
    const g = new Game([0, 1].map((i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track: buildTrack({ ...test0, trapKinds: [kind] }), seed: 3 });
    const tr = g.track;
    for (const t of g.traps.sites) {
      assert.equal(t.kind, kind);
      g.traps.start(t, g, -1);
      for (let i = 0; i < 150; i++) g.traps.update(DT, g);
      const on = g.traps.obstacles.filter((c) => t.circles.includes(c));
      assert.ok(on.length >= 3, kind + ' bloqueia a pista');
      // faixa (distancia d do eixo) livre em todo o trecho: nenhum circulo a menos de r + meia largura do carro
      const hw = tr.HW[t.idx], lanes = [];
      for (let d = -hw + 0.5; d <= hw - 0.5; d += 0.5) {
        let free = true;
        for (let ds = -9; ds <= 9 && free; ds += 1) {
          const p = tr.pointAt(t.s + ds), x = p.x + p.nx * d, z = p.z + p.nz * d;
          if (on.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 1.2)) free = false;
        }
        lanes.push(free);
      }
      let run = 0, best = 0;
      for (const f of lanes) { run = f ? run + 1 : 0; best = Math.max(best, run); }
      const blocked = lanes.filter((f) => !f).length / lanes.length;
      assert.ok(best * 0.5 >= 2.5, `${kind} em ${t.s | 0}: passagem continua de so ${best * 0.5} u`);
      assert.ok(blocked >= 0.3, `${kind} em ${t.s | 0}: bloqueia so ${(blocked * 100) | 0}% da largura`);
    }
  }
});

test('Plano 2.0: botijao e carro estacionado explodem ao cair (raio BLAST na base, causa propria)', async () => {
  const { BLAST } = await import('../sim/items.js');
  const test0 = (await import('./fixtures/testcircuit.js')).default;
  for (const kind of ['gas', 'parkedcar']) {
    const g = new Game([0, 1].map((i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track: buildTrack({ ...test0, trapKinds: [kind] }), seed: 3 });
    const t = g.traps.sites[0], [a, b] = g.cars;
    for (const c of g.cars) { placeCar(c, g.track, t.s, 0); c.locked = false; c.state = 'run'; c.shield = 0; }
    // dentro do raio (fora dos circulos) e fora do raio, do lado de quem nao esta na pista
    a.x = t.bx - t.nz * (BLAST - 0.8); a.z = t.bz + t.nx * (BLAST - 0.8); a.y = t.y;
    b.x = t.bx - t.nz * (BLAST + 1.5); b.z = t.bz + t.nx * (BLAST + 1.5); b.y = t.y;
    g.traps.start(t, g, -1);
    for (let i = 0; i < 150; i++) g.traps.update(DT, g);
    assert.ok(g.events.some((e) => e.type === 'blast' && e.kind === (kind === 'gas' ? 'gas' : 'carbomb') && Math.hypot(e.x - t.bx, e.z - t.bz) < 0.01), kind + ' explodiu na base');
    assert.ok(!a.alive, kind + ': dentro do raio explode');
    assert.ok(b.alive, kind + ': fora do raio sobrevive');
  }
});

test('objeto que cai arrebenta o que esta no caminho (cerca e cenario leve: evento blast ao longo da queda)', async () => {
  const test0 = (await import('./fixtures/testcircuit.js')).default;
  const g = new Game([0, 1].map((i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track: buildTrack({ ...test0, trapKinds: ['pole'] }), seed: 3 });
  const t = g.traps.sites[0];
  g.traps.start(t, g, -1);
  for (let i = 0; i < 150; i++) g.traps.update(DT, g);
  const blasts = g.events.filter((e) => e.type === 'blast' && e.kind === 'trapFall');
  assert.equal(blasts.length, t.circles.length + 1, 'um golpe na cerca e um por circulo da queda');
  assert.ok(blasts.some((e) => Math.hypot(e.x - t.fx, e.z - t.fz) < 0.01 && e.radius >= 4), 'golpe largo onde a queda cruza a cerca');
  assert.ok(blasts.some((e) => Math.hypot(e.x - t.circles[0].x, e.z - t.circles[0].z) < 0.01), 'comeca no pe, na beira (onde fica a cerca)');
});
