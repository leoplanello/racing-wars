// Pistas sem estilo (1.2.6): as V1 correm como antes do estilo; as V2 continuam com pontos, coisas de derrubar e acoes grandes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { V1 } from '../sim/tracks/v1.js';
import v2 from '../sim/tracks/testcircuit.js';
import { Game } from '../sim/game.js';
import { makeBrain, think } from '../sim/ai.js';
import { makeRng } from '../sim/rng.js';

// jogador (isBot = false): volante de setas, tudo ou nada, como no celular
function race(def, secs, isBot = true) {
  const g = new Game([0, 1, 2, 3].map((id) => ({ id, name: 'P' + id, color: id, isBot })), { track: buildTrack({ ...def, laps: 3 }), cup: 'fast', seed: 5 });
  const rng = makeRng(7), br = new Map(g.cars.map((c) => [c.id, makeBrain(rng, 0.85)]));
  let top = 0;
  for (let t = 0; t < secs; t += 1 / 60) {
    for (const c of g.cars) if (c.alive && c.near) { const b = think(br.get(c.id), c, g, 1 / 60); g.setInput(c.id, isBot ? b.steer : Math.abs(b.steer) > 0.3 ? Math.sign(b.steer) : 0, b.fire, b.rev); }
    g.update(1 / 60); g.drainEvents();
    top = Math.max(top, ...g.cars.map((c) => c.bar || 0));
  }
  return { g, top };
}

test('todas as V1 sao sem estilo: nada para derrubar', () => {
  for (const [id, def] of Object.entries(V1)) {
    assert.equal(def.noStyle, true, id);
    const g = new Game([{ id: 0, name: 'A', color: 0 }], { track: buildTrack(def), seed: 1 });
    assert.equal(g.traps.sites.length + g.big.sites.length, 0, id);
  }
});

test('na V1 ninguem junta ponto de estilo; na V2 so os jogadores juntam (bots nunca)', () => {
  assert.equal(race(V1['test-v1'], 25, false).top, 0);
  assert.equal(race(v2, 25).top, 0, 'bot nao pontua');
  const b = race(v2, 25, false);
  assert.ok(b.top > 0, 'V2 pontua');
  assert.ok(b.g.traps.sites.length > 0 && b.g.big.sites.length > 0);
});
