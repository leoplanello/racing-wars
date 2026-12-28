import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { CAR, makeCar, stepCar } from '../sim/car.js';
import { CARS, cleanBody } from '../shared/protocol.js';
import fazenda from '../sim/tracks/fazenda.js';
import { SHOTS } from '../public/host/intro.js';

const DT = 1 / 120;

test('1.8.0: 8 variacoes de carro registradas no protocolo', () => {
  assert.equal(CARS.length, 8);
  assert.equal(cleanBody(7), 7);
  assert.equal(cleanBody(8), null);
});

test('1.8.0: minas permanecem de uma rodada para outra ate explodirem', () => {
  const track = buildTrack(fazenda);
  const g = new Game([{ id: 0, name: 'A', color: 0 }, { id: 1, name: 'B', color: 1 }], { track, seed: 1 });
  g.startRound();
  g.timer = 0.01;
  for (let i = 0; i < 120; i++) g.update(DT);
  const c = g.cars[0];
  c.item = 'mine';
  g.items.use(c, g);
  assert.equal(g.items.mines.length, 1, 'mina colocada');
  g.startRound();
  assert.equal(g.items.mines.length, 1, 'mina persiste na nova rodada');
  assert.equal(g.items.mines[0].armed, true, 'mina ja nasce armada na nova rodada');
});

test('1.8.0: atalho da mais velocidade e aceleracao', () => {
  const track = buildTrack(fazenda);
  const run = (inShortcut) => {
    const c = makeCar(0);
    c.state = 'run'; c.locked = false; c.inShortcut = inShortcut;
    const p = track.pointAt(0);
    c.x = p.x; c.z = p.z; c.h = Math.atan2(p.tz, p.tx);
    c.near = track.nearest(c.x, c.z, -1, track.newNear());
    c.nearC = Array.from({ length: 8 }, () => track.newNear());
    c.y = track.elevAt(c.near.s);
    for (let i = 0; i < 400; i++) stepCar(c, track, DT, []);
    return c.speed;
  };
  const normal = run(false);
  const fast = run(true);
  assert.ok(fast > normal * 1.12, `atalho deveria ser mais rapido: ${fast.toFixed(1)} vs ${normal.toFixed(1)}`);
});

test('1.8.0: caixas do salto da Fazenda ficam na altura real do voo (alcancaveis)', () => {
  const track = buildTrack(fazenda);
  const g = new Game([{ id: 0, name: 'A', color: 0 }], { track, seed: 1 });
  const lp = fazenda.leap;
  const lipY = track.elevAt(lp.from * track.length - 0.5);
  const airBoxes = g.items.boxes.filter((b) => b.h > 0);
  assert.ok(airBoxes.length >= 8, 'ha caixas aereas no salto');
  for (const b of airBoxes) {
    const ds = ((b.s - lp.from * track.length) % track.length + track.length) % track.length;
    const t = ds / lp.speed;
    const expectedY = lipY + lp.vy * t - (lp.g / 2) * t * t;
    const boxY = b.gy + b.h;
    assert.ok(Math.abs(boxY - expectedY) < 2.5, `caixa a ${ds.toFixed(0)}u fora do arco: boxY=${boxY.toFixed(1)} vs voo=${expectedY.toFixed(1)}`);
  }
});

test('1.8.0: Rio intro tem Copacabana Palace e Baile funk (sem Baile na laje)', () => {
  const labels = SHOTS.rio.map((s) => s.label);
  assert.ok(labels.includes('Copacabana Palace'), 'Copacabana Palace na intro');
  assert.ok(labels.includes('Baile funk'), 'Baile funk na intro');
  assert.ok(!labels.includes('Baile na laje'), 'sem Baile na laje');
});
