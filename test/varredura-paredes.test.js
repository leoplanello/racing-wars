import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { CAR } from '../sim/car.js';
import rio from '../sim/tracks/rio.js';
import europa from '../sim/tracks/europa.js';

// Varredura de paredes e flutuacao nas cidades: cada predio perto da pista tem que ter colisor cobrindo todo o
// contorno (uma face sem circulos deixa o carro entrar pelo meio), e nenhum predio pode ficar acima do chao.
const CELL = 8;
function grid(colliders) {
  const m = new Map();
  for (const c of colliders) { if (c.dead) continue; const k = Math.floor(c.x / CELL) + ',' + Math.floor(c.z / CELL); if (!m.has(k)) m.set(k, []); m.get(k).push(c); }
  return (x, z, r) => {
    const out = [];
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) out.push(...(m.get(i + ',' + j) || []));
    return out;
  };
}

// alcance de cada cidade: Rio contorna predios ate 40 u da borda (ou junto de desvio); Europa so ate 70 u da pista
const REACH = { rio: (tr, b, near) => near.dist < tr.edgeAt(near.idx) + 40 || !!tr.branchAt(b.x, b.z, 8), europa: (tr, b, near) => near.dist < 70 };
for (const [name, def] of [['rio', rio], ['europa', europa]]) {
  test(`${name}: todo predio perto da pista tem parede de colisao em todas as faces e nao flutua`, () => {
    const tr = buildTrack(def);
    new Game([{ id: 0, name: 'P', color: 0, isBot: true }], { track: tr, cup: 'war', seed: 3 });
    const city = tr.scenery.city;
    const near8 = grid(city.colliders);
    const near = tr.newNear();
    const T = tr.terrain;
    const gaps = [], floats = [];
    for (const b of city.buildings) {
      tr.nearest(b.x, b.z, -1, near);
      if (!REACH[name](tr, b, near)) continue; // longe da pista: sem contorno
      const cs = Math.cos(b.yaw), sn = Math.sin(b.yaw);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [b.x + (p * b.w / 2) * cs - (q * b.depth / 2) * sn, b.z + (p * b.w / 2) * sn + (q * b.depth / 2) * cs]);
      const gl = Math.min(...corners.map(([x, z]) => T.heightAt(x, z)));
      const onDeck = tr.BRIDGE[near.idx] || (tr.ELEV[near.idx] || 0) > 0.5;
      if (b.y - gl > 1.5 && !onDeck) floats.push(b.kind + ' ' + b.x.toFixed(1) + ',' + b.z.toFixed(1));
      for (let k = 0; k < 4; k++) {
        const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % 4];
        for (let t = 0.1; t < 1; t += 0.2) {
          const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
          const ox = px - b.x, oz = pz - b.z, L = Math.hypot(ox, oz) || 1;
          const qx = px + (ox / L) * 0.25, qz = pz + (oz / L) * 0.25;
          const ok = near8(qx, qz, 4).some((cl) => Math.hypot(cl.x - qx, cl.z - qz) < cl.r + CAR.circleR && cl.top > b.y + 0.5);
          if (!ok) gaps.push(b.kind + ' ' + b.x.toFixed(1) + ',' + b.z.toFixed(1));
        }
      }
    }
    assert.deepEqual(floats.slice(0, 5), [], 'predios acima do chao');
    assert.deepEqual(gaps.slice(0, 5), [], 'faces sem colisor');
  });
}
