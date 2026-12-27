// 1.6.5: o celular roda os perigos com o jogo dele (sem carros nem itens). O tornado chamava game.items.blastWorld e
// derrubava o desenho da camera de kart em todos os celulares. Roda 4 minutos de perigos em cada pista com esse jogo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { buildTrack } from '../sim/track.js';
import { Hazards } from '../sim/hazards.js';
import { phoneHzGame } from '../sim/phonegame.js';

test('celular: perigos de todas as pistas rodam com o jogo do celular', async () => {
  const bad = [];
  let n = 0;
  for (const f of readdirSync(new URL('../sim/tracks/', import.meta.url))) {
    const def = (await import(`../sim/tracks/${f}`)).default;
    if (!def?.id || def.importer) continue;
    let track;
    try { track = buildTrack(def); } catch { continue; } // mapa importado/sem spline
    const hz = new Hazards(track, 7), g = phoneHzGame();
    track.hzLive = hz;
    n++;
    try {
      for (let t = 0; t <= 240; t += 1 / 30) { g.time = t; g.events.length = 0; hz.update(t, g); } // 30 quadros/s, como o celular
      hz.update(0, null); hz.update(1, g); // rodada nova
    } catch (e) { bad.push(`${f}: ${e.message}`); }
  }
  assert.ok(n > 10, 'pistas: ' + n);
  assert.deepEqual(bad, []);
});
