// 1.6.2: borda da pista (rampa de terra), volta sem trampolim, muretas dos trechos altos e saltos na velocidade nova.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { buildScenery } from '../sim/scenery.js';
import { makeCar, placeCar, stepCar, DT, CAR } from '../sim/car.js';
import { V1 } from '../sim/tracks/v1.js';

const defs = { ...V1 };
for (const id of ['testcircuit', 'mountain', 'farm', 'ice', 'water', 'desert', 'rio', 'europa', 'fazenda']) defs[id] = (await import(`../sim/tracks/${id}.js`)).default;
const cache = {}, track = (id) => (cache[id] ||= buildTrack(defs[id]));
const open = (t, i, sg) => !(t.BRIDGE[i] || t.LEAP[i] || t.CH[i] || t.DITCH[i] || t.hardWall(i, sg));

test('borda: rampa de terra liga a pista ao relevo, sem degrau, em toda pista com relevo', () => {
  for (const id in defs) {
    const t = track(id); let n = 0, bad = 0;
    if (!t.terrain) continue; // test-v1: chao plano em 0
    for (let i = 0; i < t.N; i += 3) for (const sg of [-1, 1]) {
      if (!open(t, i, sg)) continue;
      const o = sg * (t.edgeAt(i) + 0.05);
      n++; if (Math.abs(t.groundAt(t.X[i] + t.NX[i] * o, t.Z[i] + t.NZ[i] * o, i, {}).y - t.ELEV[i]) > 0.3) bad++;
    }
    assert.ok(bad / n < 0.07, `${id}: degrau em ${((100 * bad) / n).toFixed(1)}% da borda`);
  }
});

test('voltar para a pista: o pulo segue a inclinacao, sem trampolim, tambem com nitro', () => {
  const g = {};
  for (const id in defs) for (const v of [38, 62]) {
    const t = track(id); let n = 0, high = 0;
    for (let s = 0; s < t.length; s += 90) for (const sg of [-1, 1]) {
      const p = t.pointAt(s), i = p.idx, c = makeCar(0), e = sg * (t.edgeAt(i) + 12);
      if (!open(t, i, sg)) continue;
      placeCar(c, t, s, 0); c.x = p.x + p.nx * e; c.z = p.z + p.nz * e; t.nearest(c.x, c.z, i, c.near);
      c.y = t.groundFromNear(c.near, g, c.x, c.z).y;
      if (Math.abs(c.y - t.ELEV[i]) > 5) continue; // beira de penhasco
      c.locked = false; c.state = 'run'; c.h = Math.atan2(p.tz, p.tx) - sg * 0.8; c.vx = Math.cos(c.h) * v; c.vz = Math.sin(c.h) * v;
      if (v > 50) c.boost = 2;
      let top = 0;
      for (let q = 0; q < 70 && c.state === 'run'; q++) { stepCar(c, t, DT, []); top = Math.max(top, c.y - Math.max(0, t.groundFromNear(c.near, g, c.x, c.z).y)); }
      n++; if (top > 3) high++;
    }
    assert.ok(high <= n * 0.08, `${id} a ${v}: ${high} de ${n} voltas com pulo acima de 3 u`);
  }
});

test('trechos altos: empurrado para os dois lados, o carro fica em cima (Rio, Europa e Fazenda, pista e desvios)', () => {
  for (const id of ['rio', 'europa', 'fazenda']) {
    const t = track(id), bad = [], h2 = {}; let n = 0;
    t.scenery ||= buildScenery(t);
    const push = (tag, q, y, s, sg, v, b, f) => { for (const a of [0.45, 1.2]) {
      const c = makeCar(0); placeCar(c, t, s, 0); c.x = q.x; c.z = q.z; c.y = y; c.locked = false; c.state = 'run';
      if (b) { c.near.br = b; c.near.brF = f; t.follow(c.x, c.z, c.near); }
      c.h = Math.atan2(q.tz, q.tx) + sg * a; c.vx = Math.cos(c.h) * v; c.vz = Math.sin(c.h) * v; n++;
      for (let k = 0; k < 150; k++) {
        stepCar(c, t, DT, []);
        const o = c.near.br;
        if ((o && o !== b) || (!b && t.branchAt(c.x, c.z, 0, h2))) break; // entrou na boca de um desvio, que desce de verdade
        const ref = o?.y ? o.y[Math.round(c.near.brF * (o.y.length - 1))] : t.elevAt(c.near.s);
        if (c.state === 'falling' || c.y < ref - 3) { bad.push(tag); break; }
      }
    } };
    for (let s = 0; s < t.length; s += 12) for (const sg of [-1, 1]) {
      const p = t.pointAt(s), i = p.idx, o = sg * (t.edgeAt(i) + 8), y = t.ELEV[i], x = p.x + p.nx * o, z = p.z + p.nz * o;
      if (t.LEAP[i] || y - Math.min(t.groundAt(x, z, i, {}).y, t.terrain.heightAt(x, z)) < 4) continue;
      push(`pista ${p.x.toFixed(0)},${p.z.toFixed(0)} ${sg}`, p, y, s, sg, 40);
    }
    for (const b of t.branches) if (b.y) {
      t.live = [b]; if (b.wall0) b.wall = b.wall0; // sozinho: as aberturas para os outros desvios ficam fechadas, como faz sim/routes.js
      const M = b.pts.length - 1, nr = t.newNear();
      for (let k = 3; k < M - 3; k += 8) for (const sg of [-1, 1]) {
        const q = t.branchPoint(b, k / M, {}), o = sg * (b.hw + 8), y = b.y[k];
        t.nearest(q.x, q.z, -1, nr);
        if (y - t.terrain.heightAt(q.x - q.tz * o, q.z + q.tx * o) < 3 || (b.lip && k > b.lip - 3) || nr.dist < t.edgeAt(nr.idx) + b.hw) continue;
        push(`${b.name} ${k}/${M} ${sg}`, q, y, nr.s, sg, 32, b, k / M);
      }
    }
    delete cache[id]; // as paredes foram mexidas
    assert.ok(n > 20, id + ': nenhum trecho alto medido');
    assert.deepEqual([...new Set(bad)], [], `${id}: caiu`);
  }
});

test('saltos a 43,2 u/s: todas as rampas, o acude e o Cristo sao vencidos, com as caixas do Rio na trajetoria', () => {
  assert.equal(CAR.cruise, 43.2); assert.equal(CAR.boostSpeed, 63.9);
  for (const id in defs) {
    const t = track(id), d = defs[id], L = t.length;
    const spots = [...(d.hills || []).filter((h) => h.fall === 0).map((h) => [h.from * L, h.to * L]), ...(d.leap ? [[d.leap.from * L, d.leap.to * L]] : []), ...(id === 'rio' ? [[d.landing.from * L, d.landing.from * L + 210]] : [])];
    const boxes = id === 'rio' ? d.boxes : []; let hit = 0;
    for (const [a, b] of spots) for (const lat of [0, 5.5]) {
      const c = makeCar(0); placeCar(c, t, a - 150, lat); c.locked = false; c.state = 'run'; let air = false;
      for (let q = 0; q < 120 * 14 && c.near.s < b + 100 && c.state === 'run'; q++) {
        const g = t.pointAt(c.near.s + 14);
        const w = Math.atan2(g.z + g.nz * lat - c.z, g.x + g.nx * lat - c.x) - c.h; c.steer = Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(w), Math.cos(w))));
        stepCar(c, t, DT, []); air ||= c.air;
        for (const o of boxes) { const s = o.at[0] * L; if (Math.abs(c.near.s - s) < 2.3 && Math.abs(c.y - o.h) < 3 && !o.outer) hit |= 1 << boxes.indexOf(o); }
      }
      assert.ok(air && c.state === 'run' && c.near.s >= b + 100, `${id}: salto em ${(a / L).toFixed(3)} nao vencido (${c.state} em ${(c.near.s / L).toFixed(3)})`);
    }
    if (id === 'rio') assert.equal(hit.toString(2).replace(/0/g, '').length, 5, 'as cinco caixas da fileira de dentro ficam na altura do voo');
  }
});

test('deslize a 43,2 u/s: no maximo 6 graus (eram 13), curva igual, e derrapar com o volante cheio ainda da estilo', async () => {
  const { STYLE } = await import('../sim/style.js');
  const t = buildTrack({ ...defs['test-v1'], bridges: [], hills: [], baseSurface: 0 });
  t.hwAt = () => 1e6; t.hardWall = () => false; t.surfaceAt = () => 0; // patio sem fim
  for (const [steer, maxDeg, max90, nitro] of [[1, 6, 0.6], [0.5, 3, 0.8], [1, 6, 0.55, true]]) { // nitro: eram 13 graus
    const c = makeCar(0); placeCar(c, t, 100, 0); c.locked = false; c.state = 'run';
    for (let i = 0; i < 360; i++) { if (nitro) c.boost = 1; stepCar(c, t, DT, []); }
    const h0 = c.h; let deg = 0, t90 = 9, style = 0; c.steer = steer;
    for (let i = 0; i < 240; i++) {
      if (nitro) c.boost = 1;
      stepCar(c, t, DT, []);
      const u = c.vx * Math.cos(c.h) + c.vz * Math.sin(c.h);
      deg = Math.max(deg, Math.atan2(c.slip, u) * 57.3);
      if (t90 === 9 && c.h - h0 > Math.PI / 2) t90 = i * DT;
      if (c.slip > STYLE.drift.slip && c.speed > STYLE.drift.speed) style += DT;
    }
    assert.ok(deg < maxDeg, `volante ${steer}: ${deg.toFixed(1)} graus`);
    assert.ok(t90 < max90, `volante ${steer}: 90 graus em ${t90.toFixed(2)} s`);
    if (steer === 1) assert.ok(style >= STYLE.drift.min, `volante cheio: so ${style.toFixed(2)} s de derrapagem`); else assert.equal(style, 0, 'curva comum nao conta como derrapagem');
  }
});
