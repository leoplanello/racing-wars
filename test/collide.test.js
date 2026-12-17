// Pedacos e bichos soltos nao atravessam muro, parede de relevo nem cenario solido (public/host/render/collide.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { buildScenery } from '../sim/scenery.js';
import { bounce } from '../public/host/render/collide.js';
import desert from '../sim/tracks/desert.js';

function fly(track, o, dt = 1 / 60, n = 240, each) {
  const g = { y: 0, nx: 0, ny: 1, nz: 0 };
  const ground = (x, z) => track.groundAt(x, z, -1, g).y;
  let hits = 0;
  for (let i = 0; i < n; i++) {
    const px = o.x, py = o.y, pz = o.z;
    o.x += o.vx * dt; o.z += o.vz * dt;
    if (bounce(track, o, px, py, pz, ground)) hits++;
    o.y = Math.max(ground(o.x, o.z) + 0.3, o.y);
    each?.(o);
  }
  return hits;
}

test('collide: peca jogada contra a parede do canion nao sai da pista', () => {
  const track = buildTrack(desert);
  let checked = 0;
  for (let i = 0; i < track.N && checked < 30; i += 13) {
    if (!track.hardWall(i, 1) || track.BRIDGE[i]) continue;
    const o = { x: track.X[i], z: track.Z[i], y: track.ELEV[i] + 0.5, vx: track.NX[i] * 30, vz: track.NZ[i] * 30 };
    fly(track, o, 1 / 60, 90);
    const nr = track.nearest(o.x, o.z, i, track.newNear());
    assert.ok(Math.abs(nr.d) <= track.HW[nr.idx] + track.verge + 0.6, `escapou no ponto ${i}: d=${nr.d.toFixed(2)}`);
    checked++;
  }
  assert.ok(checked > 5);
});

test('collide: peca nao atravessa arvore, pedra ou casa', () => {
  const track = buildTrack(desert);
  track.scenery = buildScenery(track);
  const cols = track.scenery.colliders.filter((c) => c.kind === 'house' || c.kind === 'rock' || c.kind === 'tree').slice(0, 30);
  assert.ok(cols.length > 5);
  for (const c of cols) {
    const o = { x: c.x - (c.r + 6), z: c.z, y: (c.top ?? 3) - 1.2, vx: 40, vz: 0 };
    o.y = Math.min(o.y, 1.5) + track.groundAt(o.x, o.z, -1).y;
    let inside = false;
    fly(track, o, 1 / 60, 60, (p) => { if (Math.hypot(p.x - c.x, p.z - c.z) < c.r - 0.05 && p.y < c.top) inside = true; });
    assert.ok(!inside, `atravessou ${c.kind} em ${c.x.toFixed(0)},${c.z.toFixed(0)}`);
  }
});
