// Atalho (1.2.5): ninguem morre dentro dele, a camera da TV nao vai atras e a protecao acaba para quem fica parado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { V1 } from '../sim/tracks/v1.js';
import { Game, RULES, SHORTCUT_STOP } from '../sim/game.js';

const track = buildTrack(V1['test-v1']);
const start = () => {
  const g = new Game([0, 1, 2].map((id) => ({ id, name: 'P' + id, color: id })), { track, seed: 1 });
  while (g.state !== 'RACING') g.update(1 / 60);
  const c = g.cars[0], q = track.branchPoint(track.branches[0], 0.5);
  c.x = q.x; c.z = q.z; c.speed = 20; track.nearest(c.x, c.z, -1, c.near);
  return { g, c };
};

test('atalho: explosao nao mata, e fora dele mata', () => {
  const { g, c } = start();
  assert.ok(g.onShortcut(c), 'no meio do atalho');
  for (const cause of ['mine', 'offroad', 'barrel']) g.explodeCar(c, cause);
  assert.ok(c.alive, 'continua vivo');
  g.frameCamera(false, 0);
  assert.ok(!g.camera.frameSet.has(c), 'a camera da TV nao vai atras dele');
  g.explodeCar(g.cars[1], 'mine');
  assert.ok(!g.cars[1].alive, 'na pista morre');
});

test('atalho (1.5.0): protege perto do pelotao; longe demais do lider elimina na hora', () => {
  const { g, c } = start();
  g.frameCamera(false, 0);
  const lead = g.camera.leadCar;
  assert.equal(c.place, 'shortcut');
  g.camera.onScreen = (q) => q !== c;
  lead.routeP = c.routeP + 60; g.cutCheck(c, lead.id, 1 / 60);
  assert.ok(c.alive && !c.cutT, 'perto: sem contagem');
  lead.routeP = c.routeP + RULES.farOut + 1; g.cutCheck(c, lead.id, 1 / 60);
  assert.ok(!c.alive, 'longe: explode');
});

test('eliminacao (1.5.0): piscada na borda nao abre contagem, e a contagem so some com o carro de volta dentro da tela', () => {
  const { g } = start(), c = g.cars[1];
  g.frameCamera(false, 0);
  const lead = g.camera.leadCar.id === c.id ? g.cars[2] : g.camera.leadCar;
  g.camera.leadCar = lead; c.place = 'route'; c.routeP = lead.routeP - 40;
  let on = false, edge = false; g.camera.onScreen = (q, m = 1) => on && (m === 1 || !edge);
  const run = (s) => { for (let t = 0; t < s && c.alive; t += 1 / 60) g.cutCheck(c, lead.id, 1 / 60); };
  run(0.15); on = true; run(0.1); assert.ok(!c.cutT, 'piscada');
  on = false; run(1.5); const t1 = c.cutT; assert.ok(t1 > 1, 'contando');
  on = true; edge = true; run(1); assert.equal(c.cutT, t1, 'na borda espera, sem zerar');
  on = false; run(0.5); assert.ok(c.cutT > t1);
  on = true; edge = false; run(0.6); assert.equal(c.cutT, 0, 'voltou de verdade');
  on = false; run(3.4); assert.ok(!c.alive, 'tres segundos fora: explode');
});

test('atalho: parado tempo demais perde a protecao', () => {
  const { g, c } = start();
  c.speed = 0; g.shortcutTick(c, SHORTCUT_STOP + 0.1);
  assert.ok(!g.onShortcut(c));
  g.explodeCar(c, 'mine');
  assert.ok(!c.alive);
});

test('V1: as seis pistas antigas existem e montam', () => {
  assert.deepEqual(Object.keys(V1), ['test-v1', 'mountain-v1', 'farm-v1', 'ice-v1', 'water-v1', 'desert-v1']);
  assert.ok(Object.values(V1).every((d) => !d.streets), 'sem as ruas da V2');
  assert.equal(Math.round(track.length), 2660, 'tracado da Ponte do Rio da 1.2.1');
});

test('camera (1.2.5): com a estrutura derrubada a camera mira o desvio e mantem quem esta nele', async () => {
  const { default: def } = await import('../sim/tracks/desert.js');
  const { buildTrack } = await import('../sim/track.js');
  const { Game } = await import('../sim/game.js');
  const track = buildTrack({ ...def, laps: 3 });
  const g = new Game([0, 1].map((i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track, cup: 'fast', seed: 3 });
  const site = g.big.sites.find((s) => s.br);
  assert.ok(site, 'a pista tem estrutura com desvio');
  const b = site.br, mid = (b.sFrom + b.sTo) / 2, cam = g.camera;
  g.frameCamera(true);
  const main = track.pointAt(mid), before = cam.route(track, mid);
  assert.ok(Math.hypot(before.x - main.x, before.z - main.z) < 0.01, 'inteira: a rota e a pista');
  site.state = 'down';
  g.frameCamera(true);
  const p = cam.route(track, mid), q = track.branchPoint(b, 0.5, {});
  assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.01, 'derrubada: a rota e o desvio');
});
