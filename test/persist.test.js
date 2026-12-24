// Farm Jump 2.0 (pedido do Leonardo): o que os jogadores destroem fica ate o fim da partida (rodada nova e reinicio geral nao
// reconstroem nada) e a barra de estilo so zera na morte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import farm from '../sim/tracks/farm.js';
import { Game } from '../sim/game.js';

const track = buildTrack(farm);
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));
const racing = (g) => { g.state = 'RACING'; for (const c of g.cars) { c.locked = false; c.state = 'run'; } g.time = 5; g.debug.noCut = true; };
const run = (g, s) => { for (let t = 0; t < s; t += 1 / 120) g.update(1 / 120); };

test('destruicao: arvore, objeto, barril e estrutura continuam destruidos depois de uma rodada nova', () => {
  const g = new Game(players(3), { track, cup: 'fast', seed: 7 });
  racing(g);
  const sc = track.scenery;
  const prop = sc.colliders.find((c) => c.prop && !c.beh?.explosive && !c.dead);
  const pump = sc.pumps.find((p) => !p.dead);
  const trap = g.traps.sites[0], fall = g.traps.sites[1], site = g.big.sites[0];
  prop.dead = prop.ref.dead = true;
  sc.ignite(pump, 0.01);
  g.traps.start(trap, g, 0);
  g.big.arm(site, g, -1);
  for (let s = 0; s < 12; s += 1 / 120) { g.traps.update(1 / 120, g); g.big.update(1 / 120, g); g.updatePumps?.(1 / 120); }
  g.traps.start(fall, g, 0); // ainda caindo quando a rodada acaba: termina de cair, nao some
  assert.equal(trap.state, 'down'); assert.equal(site.state, 'down');
  g.startRound(g.cars[0].progress + 400);
  assert.equal(trap.state, 'down', 'a arvore derrubada levantou');
  assert.equal(fall.state, 'down', 'a arvore que caia na troca de rodada');
  assert.equal(site.state, 'down', 'a estrutura foi reconstruida');
  assert.ok(prop.dead && prop.ref.dead, 'o objeto quebrado voltou');
  assert.ok(pump.dead || pump.burnt, 'o barril voltou');
  run(g, 40); // a rodada inteira: nada volta com o tempo
  assert.equal(trap.state, 'down'); assert.ok(prop.dead);
  // partida nova na mesma pista: tudo de pe outra vez
  const g2 = new Game(players(3), { track, cup: 'fast', seed: 8 });
  assert.ok(!prop.dead && !pump.dead && !pump.burnt, 'partida nova comeca com o cenario inteiro');
  assert.ok(g2.traps.sites.every((t) => t.state === 'idle') && g2.big.sites.every((t) => t.state === 'ready'));
});

test('estilo: a barra continua depois de uma rodada nova e do reinicio geral e zera so na morte', () => {
  const g = new Game(players(3), { track, cup: 'fast', seed: 3 });
  racing(g);
  const [a, b] = g.cars;
  a.bar = 2.5; b.bar = 1.25;
  g.startRound(a.progress + 300);
  assert.equal(a.bar, 2.5); assert.equal(b.bar, 1.25);
  racing(g);
  g.kill(b, 'mine');
  assert.equal(b.bar, 0, 'morreu: a barra zera');
  assert.equal(a.bar, 2.5, 'quem nao morreu segue com a barra');
});

test('reiniciar corrida (menu de pausa): placar e rodadas do comeco, destruicao e estilo continuam', () => {
  const g = new Game(players(3), { track, cup: 'fast', seed: 5 });
  racing(g);
  const trap = g.traps.sites[2], site = g.big.sites[1], prop = track.scenery.colliders.find((c) => c.prop && !c.beh?.explosive && !c.dead);
  g.traps.start(trap, g, 0);
  g.big.arm(site, g, -1);
  for (let s = 0; s < 12; s += 1 / 120) { g.traps.update(1 / 120, g); g.big.update(1 / 120, g); }
  prop.dead = prop.ref.dead = true;
  g.cars[0].bar = 2; g.points.set(1, 17); g.round = 4;
  g.kill(g.cars[2], 'mine');
  g.restart();
  assert.equal(g.round, 1);
  assert.ok(g.cars.every((c) => c.alive && c.progress < 0), 'todos de volta na largada');
  assert.equal(g.points.get(1), g.points.get(0), 'placar do comeco');
  assert.equal(g.cars[0].bar, 2, 'a barra de estilo continua');
  assert.equal(trap.state, 'down'); assert.equal(site.state, 'down'); assert.ok(prop.dead, 'o cenario continua destruido');
  assert.equal(g.state, 'COUNTDOWN');
});
