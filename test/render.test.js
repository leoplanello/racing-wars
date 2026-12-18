import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { tileInstances } from '../public/host/render/tiles.js';
import { resolutionControl } from '../public/host/render/resolution.js';

test('resolucao ignora quedas curtas, reage a quedas de 1,5 s e recupera aos poucos', () => {
  const sample = resolutionControl();
  assert.deepEqual([48, 50, 60, 54, 54, 54, 39, 31, 30].map(sample), [0, 0, 0, 0, 0, -0.125, 0, 0, -0.25]);
  for (let i = 0; i < 9; i++) assert.equal(sample(60), 0);
  assert.equal(sample(60), 0.125);
  sample(52); sample(52);
  assert.equal(sample(54), -0.125);
  for (let i = 0; i < 19; i++) assert.equal(sample(60), 0);
  assert.equal(sample(60), 0.125);
  assert.deepEqual([50, 50, 0, 50].map(sample), [0, 0, 0, 0]);
});

test('setores preservam cor, posicao e indice de cada objeto, inclusive em coordenadas negativas', () => {
  const src = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 5);
  src.count = 4;
  src.castShadow = true;
  const positions = [-1, 0, -9, 10];
  positions.forEach((x, id) => {
    src.setMatrixAt(id, new THREE.Matrix4().makeTranslation(x, 1, 0));
    src.setColorAt(id, new THREE.Color(id / 4, 0, 1));
  });
  const group = new THREE.Group(), refs = [];
  tileInstances(group, src, 10, (id, mesh, slot) => { refs[id] = { mesh, slot }; }, 6);
  assert.equal(group.children.length, 3);
  assert.equal(refs.length, 4);
  for (const [id, { mesh, slot }] of refs.entries()) {
    const m = new THREE.Matrix4(), c = new THREE.Color();
    mesh.getMatrixAt(slot, m);
    mesh.getColorAt(slot, c);
    assert.equal(m.elements[12], positions[id]);
    assert.equal(c.r, id / 4);
    assert.ok(mesh.castShadow && mesh.frustumCulled);
    assert.ok(mesh.boundingSphere.containsPoint(new THREE.Vector3(positions[id], 1, 6)));
  }
});
