// Pessoas (render/people.js): torcida, passeio e travessia da pista.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeRng } from '../sim/rng.js';
import { buildPeople, POSE } from '../public/host/render/people.js';

// pista reta ao longo de x, meia-largura 10
function scene(zone) {
  const N = 100, rng = makeRng(5), fill = (f) => Float32Array.from({ length: N }, (_, i) => f(i));
  const track = { N, X: fill((i) => i * 4), Z: fill(() => 0), HW: fill(() => 10), ELEV: fill(() => 0), verge: 1, length: 400, chasmContains: () => false, groundAt: (x, z, i, out) => { out.y = 0; return out; } };
  const items = [];
  const people = buildPeople(track, {
    liv: { people: [{ crowd: true, from: 0, to: 1, count: 20, outfit: 'tourist', ...zone }] }, rng, gy: () => 0, targets: {},
    atFrac: (f, lat) => ({ x: Math.floor(f * N) * 4, z: lat, y: 0, i: Math.floor(f * N) }),
    mkRag: ({ x, z, scale, walkR }) => ({ homeX: x, homeZ: z, x, y: 0, z, s: scale, walkR, walkSp: 1, ry: 0, yaw: 0, ph: rng() * 6, state: 'idle' }),
    registerSpecies: (geo, mat, list) => { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((r, idx) => { r.sp = { im }; r.idx = idx; items.push(r); }); },
  });
  return { people, items, step: (t, cars = []) => people.update(t, 1 / 30, cars, -1e9, 1e9, -1e9, 1e9) };
}
const pose = (r) => { const m = new THREE.Matrix4(), s = new THREE.Vector3(); r.sp.im.getMatrixAt(r.idx, m); m.decompose(new THREE.Vector3(), new THREE.Quaternion(), s); return s.y / s.x; };

test('quem atravessa vai de um acostamento ao outro e volta; os demais nunca entram na pista', () => {
  const { people, items, step } = scene();
  assert.ok(people.crossers.length >= 10);
  const side = new Map(people.crossers.map((r) => [r, new Set()]));
  for (let i = 0; i < 30 * 60; i++) {
    step(i / 30);
    for (const r of items) {
      if (!r.pts) assert.ok(Math.abs(r.z) > 10, 'torcida fora da pista');
      else { assert.ok(Math.abs(r.z) <= 10); if (Math.abs(r.z) > 9) side.get(r).add(Math.sign(r.z)); }
    }
  }
  for (const s of side.values()) assert.equal(s.size, 2);
});

test('carro perto: a torcida levanta os bracos e parte dos pedestres corre', () => {
  const { people, items, step } = scene();
  const cars = items.map((r) => ({ alive: true, x: r.x, z: r.z + 5 }));
  const seen = new Set();
  for (let i = 0; i < 300; i++) { step(i / 30, cars); for (const r of people.crossers) seen.add(pose(r).toFixed(2)); }
  assert.ok(items.filter((r) => !r.pts && !r.walkR).every((r) => Math.abs(pose(r) - POSE.cheer) < 1e-3));
  assert.ok(seen.has(POSE.panic.toFixed(2)) && seen.has(POSE.walk.toFixed(2)));
});

test('cross: 0 deixa a zona sem travessia', () => assert.equal(scene({ cross: 0 }).people.crossers.length, 0));

test('fora das zonas de multidao fica pouca gente e ninguem atravessa a pista', () => {
  const N = 100, fill = (f) => Float32Array.from({ length: N }, (_, i) => f(i)), rng = makeRng(3);
  const track = { N, X: fill((i) => i * 4), Z: fill(() => 0), HW: fill(() => 10), ELEV: fill(() => 0), verge: 1, length: 400, chasmContains: () => false, groundAt: (x, z, i, out) => { out.y = 0; return out; } };
  const people = buildPeople(track, {
    liv: { people: [{ from: 0, to: 1, count: 20, outfit: 'farmer' }] }, rng, gy: () => 0, targets: {},
    atFrac: (f, lat) => ({ x: Math.floor(f * N) * 4, z: lat, y: 0 }),
    mkRag: ({ x, z, scale, walkR }) => ({ homeX: x, homeZ: z, x, y: 0, z, s: scale, walkR, state: 'idle' }),
    registerSpecies: (geo, mat, list) => { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((r, idx) => { r.sp = { im }; r.idx = idx; }); },
  });
  assert.ok(people.count <= 20, `zona comum nao multiplica (${people.count})`);
  assert.equal(people.crossers.length, 0);
});
