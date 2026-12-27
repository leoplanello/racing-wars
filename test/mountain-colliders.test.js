import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import mountain from '../sim/tracks/mountain.js';
import ice from '../sim/tracks/ice.js';
import water from '../sim/tracks/water.js';

// Pistas com scale: ruas, bloqueios e construcoes ja estao em mundo. Os colisores invisiveis (conteineres dos
// bloqueios e das construcoes) nao podem ser multiplicados pela escala de novo: cada um tem que cair onde o bloco
// ou a construcao e desenhada (public/host/render/streetkit.js).
for (const [name, def] of [['passo da montanha', mountain], ['geleira', ice], ['porto', water]]) {
  test(`${name}: colisores dos bloqueios e das construcoes ficam onde sao desenhados`, () => {
    const tr = buildTrack(def);
    new Game([{ id: 0, name: 'P', color: 0, isBot: true }], { track: tr, cup: 'war', seed: 3 });
    const props = tr.scenery.props;
    const near = (x, z, r) => props.some((p) => (p.type === 'container' || p.type === 'pillar') && Math.hypot(p.x - x, p.z - z) < r);
    for (const b of def.blocks) assert.ok(near(b.at[0], b.at[1], 12), `bloqueio ${b.kind} em ${b.at} sem colisor no lugar`);
    for (const d of def.decor || []) assert.ok(near(d.x, d.z, 8), `construcao ${d.kind} em ${d.x},${d.z} sem colisor no lugar`);
  });
}
