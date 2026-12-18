import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { placeCar } from '../sim/car.js';
import volcano from '../sim/tracks/volcano.js';

// Lava que aparece na tela sempre mata: o carro largado em qualquer ponto de lava visivel ao lado da pista explode.
test('lava: todo ponto de lava visivel perto da pista mata', () => {
  const tr = buildTrack(volcano);
  const T = tr.terrain;
  const players = [{ id: 0, name: 'a', color: 0, isBot: true }];
  let tried = 0;
  for (let i = 0; i < tr.N; i += 11) for (const d of [-50, -40, -32, -26, -22, 22, 26, 32, 40, 50]) {
    const x = tr.X[i] + tr.NX[i] * d, z = tr.Z[i] + tr.NZ[i] * d;
    if (!T.lavaAt(x, z)) continue; // mesma mascara que o render usa para desenhar a lava
    if (tr.BRIDGE[i] && Math.abs(d) < tr.HW[i] + tr.verge + 1.5) continue; // em cima do tabuleiro da ponte
    tried++;
    const g = new Game(players, { track: tr, cup: 'war', seed: 1 });
    g.state = 'RACING'; g.debug.noCut = true;
    const c = g.cars[0];
    placeCar(c, tr, i * tr.ds, 0);
    c.locked = false; c.state = 'run'; c.alive = true; c.x = x; c.z = z; c.vx = c.vz = 0;
    for (let k = 0; k < 600 && c.alive && c.state !== 'falling'; k++) g.step(1 / 120);
    assert.ok(!c.alive || c.state === 'falling', `sobreviveu na lava em ${(i / tr.N).toFixed(3)} d=${d}`);
  }
  assert.ok(tried > 20, `poucos pontos de lava testados: ${tried}`);
});
