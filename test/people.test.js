// Pessoas (render/people.js): torcida, passeio, fuga, travessia da pista, atropelamento e o modelo de cada roupa.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeRng } from '../sim/rng.js';
import { buildPeople, personGeo, material, OUTFITS, ACT } from '../public/host/render/people.js';

// pista reta ao longo de x, meia-largura 10
function scene(zone, outfit = 'tourist') {
  const N = 100, rng = makeRng(5), fill = (f) => Float32Array.from({ length: N }, (_, i) => f(i));
  const track = { N, X: fill((i) => i * 4), Z: fill(() => 0), HW: fill(() => 10), ELEV: fill(() => 0), verge: 1, length: 400, chasmContains: () => false, groundAt: (x, z, i, out) => { out.y = 0; return out; } };
  const items = [];
  const people = buildPeople(track, {
    liv: { people: [{ crowd: true, from: 0, to: 1, count: 20, outfit, ...zone }] }, rng, gy: () => 0, targets: {}, groundAt: () => 0,
    atFrac: (f, lat) => ({ x: Math.floor(f * N) * 4, z: lat, y: 0, i: Math.floor(f * N) }),
    mkRag: ({ x, z, scale, walkR }) => ({ homeX: x, homeZ: z, x, y: 0, z, s: scale, walkR, walkSp: 1, ry: 0, yaw: 0, ph: rng() * 6, state: 'idle', rx: 0, rz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, t: 0 }),
    registerSpecies: (geo, mat, list) => { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((r, idx) => { r.sp = { im }; r.idx = idx; items.push(r); }); },
  });
  return { people, items, step: (t, cars = []) => people.update(t, 1 / 30, cars, -1e9, 1e9, -1e9, 1e9) };
}
const standing = (items) => items.filter((r) => !r.pts && !r.walkR);
const anim = (r) => r.lot.im.instanceColor.array[r.idx * 3 + 1];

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

test('carro chegando: a torcida torce e os pedestres correm apavorados', () => {
  const { people, items, step } = scene();
  const cars = items.map((r) => ({ alive: true, x: r.x, z: r.z + Math.sign(r.z || 1) * 20 })); // a 20 u: perto, sem assustar
  const seen = new Set();
  for (let i = 0; i < 300; i++) { step(i / 30, cars); for (const r of people.crossers) seen.add(r.sb); }
  assert.ok(standing(items).every((r) => r.sb === ACT.cheer && Math.round(anim(r) / 16) % 16 === ACT.cheer));
  assert.ok(seen.has(ACT.panic) && (seen.has(ACT.walk) || seen.has(ACT.run)));
});

test('carro em cima: quem nao e corajoso foge para longe dele, sem entrar na pista, e depois volta para casa', () => {
  const { items, step } = scene({ cross: 0 });
  const list = standing(items);
  const cars = list.map((r) => ({ alive: true, x: r.homeX, z: r.homeZ - Math.sign(r.homeZ) * 4 })); // 4 u, do lado da pista
  for (let i = 0; i < 60; i++) step(i / 30, cars);
  const away = list.filter((r) => !r.brave);
  assert.ok(away.length > 5);
  for (const r of away) {
    assert.ok(Math.abs(r.z) > Math.abs(r.homeZ) + 1, 'fugiu para fora');
    assert.ok(Math.hypot(r.x - r.homeX, r.z - r.homeZ) <= 4.01, 'nao vai longe');
    assert.ok(Math.abs(r.z) > 10, 'nunca na pista');
  }
  for (let i = 60; i < 60 + 30 * 8; i++) step(i / 30, []);
  for (const r of away) assert.ok(Math.hypot(r.x - r.homeX, r.z - r.homeZ) < 0.06 && r.sb === ACT.idle, 'voltou e parou');
});

test('o passo acompanha o chao: a fase nunca salta, nem em quem passeia em circulo (o tremor das pernas)', () => {
  const { items, step } = scene({ walkR: 3, cross: 0 });
  const walkers = items.filter((r) => r.walkR > 0);
  assert.ok(walkers.length > 10);
  let worst = 0, prev = walkers.map((r) => r.ph);
  for (let i = 1; i < 600; i++) {
    step(i / 30);
    walkers.forEach((r, k) => { let d = Math.abs(r.ph - prev[k]); d = Math.min(d, Math.PI * 2 - d); worst = Math.max(worst, d); prev[k] = r.ph; });
  }
  assert.ok(worst < 0.6, `fase por quadro ${worst.toFixed(2)} rad`);
  assert.ok(walkers.every((r) => r.sb === ACT.walk || r.sb === ACT.run));
});

test('atropelada voa, cai deitada no chao, fica la e levanta 25 s depois', () => {
  const { items, step } = scene({ cross: 0 });
  const r = standing(items)[0];
  Object.assign(r, { state: 'fly', vx: 12, vy: 14, vz: 3, wx: 5, wy: 3, wz: 7, t: 0, landed: false });
  let t = 1, flew = false;
  for (; r.state === 'fly' && t < 200; t++) { step(t / 30); flew ||= r.sb === ACT.fly; }
  assert.ok(flew && r.state === 'down' && r.sb === ACT.down);
  assert.ok(Math.abs(r.y - 0.25) < 1e-6, 'no chao');
  for (let k = 0; k < 30; k++) step(t++ / 30);
  const m = new THREE.Matrix4(), up = new THREE.Vector3();
  r.sp.im.getMatrixAt(r.idx, m);
  up.setFromMatrixColumn(m, 1).normalize();
  assert.ok(Math.abs(up.y) < 0.05, 'deitada');
  for (let k = 0; k < 30 * 26; k++) step(t++ / 30);
  assert.equal(r.state, 'idle');
  assert.ok(r.x === r.homeX && r.z === r.homeZ && r.sb === ACT.idle);
});

test('ninguem pula de lugar: quem passeia continua de onde estava quando o pelotao chega', () => {
  const { people, items } = scene({ walkR: 3, cross: 0 }), was = items.map((r) => [r.x, r.z]);
  const check = () => items.forEach((r, i) => { assert.ok(Math.hypot(r.x - was[i][0], r.z - was[i][1]) < 0.5, 'pulou'); was[i] = [r.x, r.z]; });
  for (let i = 0; i < 300; i++) { people.update(i / 30, 1 / 30, [], 1e6, 1e6, 1e6, 1e6); check(); } // pelotao longe
  for (let i = 300; i < 600; i++) { people.update(i / 30, 1 / 30, [], -1e9, 1e9, -1e9, 1e9); check(); }
});

test('atropelada nao levanta em casa enquanto a camera olha', () => {
  const { items, step } = scene({ cross: 0 }), r = standing(items)[0], cam = new THREE.PerspectiveCamera(50, 1.8, 0.1, 1000);
  const look = (away) => { cam.position.set(r.homeX, 5, r.homeZ + 30); cam.lookAt(r.homeX, 1, r.homeZ + (away ? 60 : 0)); cam.updateMatrixWorld(); material.onBeforeRender(null, null, cam); };
  Object.assign(r, { state: 'down', t: 0, settle: 1, landed: true, face: 1 }); r.x += 3;
  let t = 1;
  for (let k = 0; k < 30 * 40; k++) { look(false); step(t++ / 30); }
  assert.equal(r.state, 'down');
  look(true); step(t++ / 30);
  assert.equal(r.state, 'idle');
});

test('baile: zona com act dance danca o tempo todo, com ou sem carro perto', () => {
  const { items, step } = scene({ act: 'dance', cross: 0 }, 'dancer');
  for (let i = 0; i < 30; i++) step(i / 30);
  assert.ok(items.every((r) => r.sb === ACT.dance));
});

test('cada roupa monta o corpo com esqueleto e ate ~1300 triangulos; sem esqueleto junta com outras pecas', () => {
  const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  for (const [name, set] of Object.entries(OUTFITS)) {
    set.forEach(([shirt, pants, hatC, hat], v) => {
      const g = personGeo(shirt, pants, hatC, hat, 0xd9a476, { rig: true, style: name, woman: v % 2 === 1 });
      assert.ok(g.attributes.rig?.itemSize === 4, name);
      assert.ok(tris(g) < 1400, `${name} ${v}: ${tris(g)}`);
      const box = new THREE.Box3().setFromBufferAttribute(g.attributes.position);
      assert.ok(box.min.y > -0.01 && box.max.y < 2.6 && box.max.y > 2.0, `${name} ${v} altura`);
    });
  }
  const plain = personGeo(...OUTFITS.cowboy[0], 0xd9a476, { style: 'cowboy', pose: { arm: [0.75, 0.1, 0.9], leg: [0.5, 0.5, 1.2] } });
  assert.deepEqual(Object.keys(plain.attributes).sort(), ['color', 'normal', 'position']);
  assert.equal(plain.index, null);
});
