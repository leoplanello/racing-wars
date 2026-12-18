// Vacuo: atras de outro carro, alinhado, o carro de tras ganha velocidade aos poucos (ate ~8%); de lado, nao ganha.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { placeCar, DT } from '../sim/car.js';
import { DRAFT } from '../sim/draft.js';
import desert from '../sim/tracks/desert.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));

function run(offsetLat, gap) {
  const track = buildTrack(desert);
  const g = new Game(players(2), { track });
  g.startRound(0);
  g.state = 'RACING';
  const s0 = track.length * 0.425; // reta do leito do canion (longa, sem nada andando)
  const [back, front] = g.cars;
  for (const [c, s, d] of [[back, s0, offsetLat], [front, s0 + gap, 0]]) {
    const p = track.pointAt(s);
    placeCar(c, track, s, d);
    c.vx = p.tx * 38; c.vz = p.tz * 38; c.state = 'run'; c.locked = false;
    c.steer = 0; c.throttle = 1;
  }
  front.throttle = 0.93; // o da frente um pouco mais lento: o de tras fica na esteira sem bater logo
  let maxDraft = 0, maxSpeed = 0;
  for (let t = 0; t < 2.2; t += DT) {
    g.updateDraft(DT);
    g.physics(back, DT); g.physics(front, DT);
    maxDraft = Math.max(maxDraft, back.draft);
    maxSpeed = Math.max(maxSpeed, back.speed);
  }
  return { maxDraft, maxSpeed, gap: Math.hypot(front.x - back.x, front.z - back.z) };
}

test('vacuo: atras e alinhado ganha velocidade, de lado nao', () => {
  const behind = run(0, 14);
  const side = run(7, 14);
  assert.ok(behind.maxDraft > 0.6, `vacuo fraco atras: ${behind.maxDraft.toFixed(2)}`);
  assert.equal(side.maxDraft, 0, 'de lado nao deveria ter vacuo');
  assert.ok(behind.maxSpeed > side.maxSpeed + 1, `sem ganho de velocidade: ${behind.maxSpeed.toFixed(1)} x ${side.maxSpeed.toFixed(1)}`);
  assert.ok(behind.maxSpeed < 42 * (1 + DRAFT.boost) * 1.25, 'ganho suave (perto de 8%)');
});

test('vacuo: sobe aos poucos (nao e um tranco)', () => {
  const track = buildTrack(desert);
  const g = new Game(players(2), { track });
  g.startRound(0);
  const [a, b] = g.cars;
  const s = track.length * 0.16;
  placeCar(a, track, s, 0);
  placeCar(b, track, s + 12, 0);
  for (const c of [a, b]) { c.state = 'run'; c.speed = 40; }
  g.updateDraft(DT);
  assert.ok(a.draft > 0 && a.draft < 0.05, `primeiro passo deveria ser pequeno: ${a.draft}`);
});
