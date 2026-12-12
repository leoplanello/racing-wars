// Garra e laser: acerto, destino, troca de lugar e progresso na volta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import testCircuit from '../sim/tracks/testcircuit.js';
import { placeCar, DT } from '../sim/car.js';
import { Game } from '../sim/game.js';
import { CLAW } from '../sim/items.js';

const track = buildTrack(testCircuit);
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));

/** Partida com os carros soltos em `progress` dados (faixa central), o resto longe. */
function setup(at) {
  const game = new Game(players(3), { track, cup: 'fast' });
  game.state = 'RACING';
  game.time = 5;
  game.cars.forEach((c, i) => {
    placeCar(c, track, at[i] ?? 400 + i * 30, at[i] === undefined ? 8 : 0);
    c.locked = false; c.state = 'run';
  });
  return game;
}

/** Acha um trecho quase reto da pista (para o tiro reto acertar o carro a frente). */
function straightAt() {
  for (let s = 50; s < track.length - 200; s += 10) {
    const a = track.pointAt(s), b = track.pointAt(s + 90);
    if (Math.abs(Math.atan2(a.tz, a.tx) - Math.atan2(b.tz, b.tx)) < 0.05) return s;
  }
  throw new Error('sem reta');
}

test('laser: troca de lugar com o carro a frente e o progresso segue o lugar', () => {
  const s = straightAt();
  const game = setup([s, s + 60]);
  const [a, b] = game.cars;
  const pa = { x: a.x, z: a.z, p: a.progress }, pb = { x: b.x, z: b.z, p: b.progress };
  a.item = 'laser';
  assert.equal(game.items.use(a, game), 'laser');
  assert.ok(Math.hypot(a.x - pb.x, a.z - pb.z) < 0.01, 'atirador foi para o lugar do alvo');
  assert.ok(Math.hypot(b.x - pa.x, b.z - pa.z) < 0.01, 'alvo foi para o lugar do atirador');
  assert.ok(Math.abs(a.progress - pb.p) < 0.5 && Math.abs(b.progress - pa.p) < 0.5, 'progresso trocado');
  assert.ok(game.events.some((e) => e.type === 'laserSwap' && e.car === a.id && e.target === b.id));
});

test('laser: trocar em cima da linha de chegada nao ganha nem perde volta', () => {
  const L = track.length;
  const game = setup([L - 10, L + 20]);
  const [a, b] = game.cars;
  b.x = a.x + Math.cos(a.h) * 30; b.z = a.z + Math.sin(a.h) * 30; // garante a linha de tiro
  track.nearest(b.x, b.z, -1, b.near); b.prevS = b.near.s;
  const before = a.progress + b.progress;
  a.item = 'laser';
  game.items.use(a, game);
  assert.ok(Math.abs(a.progress + b.progress - before) < 0.5, 'soma do progresso igual');
  assert.ok(a.progress > L && b.progress < L, 'quem foi para a frente da linha esta na volta seguinte');
});

test('laser: sem ninguem na linha nao troca nada', () => {
  const s = straightAt();
  const game = setup([s]);
  const a = game.cars[0];
  const x = a.x;
  a.item = 'laser';
  game.items.use(a, game);
  assert.equal(a.x, x);
  assert.ok(game.events.some((e) => e.type === 'laser' && e.hit === -1));
});

test('garra: prende o carro a frente e larga ele logo a frente do dono', () => {
  const s = straightAt();
  const game = setup([s, s + 40]);
  const [a, b] = game.cars;
  a.item = 'claw';
  game.items.use(a, game);
  let hooked = false;
  for (let i = 0; i < 240 && game.items.claws.length; i++) { game.items.update(DT, game); hooked ||= b.hooked; }
  assert.ok(hooked, 'alvo ficou preso');
  assert.equal(b.hooked, false, 'solto no fim');
  assert.equal(game.items.claws.length, 0);
  const ahead = (b.x - a.x) * Math.cos(a.h) + (b.z - a.z) * Math.sin(a.h);
  assert.ok(Math.abs(ahead - CLAW.ahead) < 3, `alvo a frente do dono (${ahead.toFixed(1)} u)`);
  assert.ok(Math.abs(b.progress - (a.progress + CLAW.ahead)) < 4, 'progresso do alvo virou o do novo lugar');
  assert.ok(game.events.some((e) => e.type === 'clawDrop'));
});

test('garra: errou volta vazia; carro preso nao usa item', () => {
  const s = straightAt();
  const game = setup([s]);
  const a = game.cars[0];
  a.item = 'claw';
  game.items.use(a, game);
  for (let i = 0; i < 400 && game.items.claws.length; i++) game.items.update(DT, game);
  assert.equal(game.items.claws.length, 0, 'garra recolhida');
  a.hooked = true; a.item = 'missile';
  assert.equal(game.items.use(a, game), null);
});
