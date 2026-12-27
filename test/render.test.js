import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { tileInstances } from '../public/host/render/tiles.js';
import { Culler } from '../public/host/render/cull.js';
import { resolutionControl } from '../public/host/render/resolution.js';

test('resolucao ignora quedas curtas, reage a quedas de 1,5 s e recupera aos poucos', () => {
  const sample = resolutionControl();
  assert.deepEqual([48, 49, 60, 49, 49, 49, 39, 31, 30].map(sample), [0, 0, 0, 0, 0, -0.125, 0, 0, -0.25]);
  for (let i = 0; i < 9; i++) assert.equal(sample(60), 0);
  assert.equal(sample(60), 0.125);
  sample(47); sample(47);
  assert.equal(sample(49), -0.125);
  for (let i = 0; i < 19; i++) assert.equal(sample(60), 0);
  assert.equal(sample(60), 0.125);
  assert.deepEqual([49, 49, 0, 49].map(sample), [0, 0, 0, 0]);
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

test('Culler: envia so as instancias visiveis (e as que fazem sombra na tela), sem mexer na malha original', () => {
  const src = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial(), 200);
  src.castShadow = true;
  for (let i = 0; i < 200; i++) src.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i - 100) * 4, 1, 0)); // fila de x = -400 a 396
  const root = new THREE.Group();
  root.add(src);
  const cul = new Culler(root), mirror = src.children[0];
  const cam = new THREE.PerspectiveCamera(50, 1, 0.5, 500);
  cam.position.set(0, 10, 60); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  const xs = () => Array.from({ length: mirror.count }, (_, i) => mirror.instanceMatrix.array[i * 16 + 12]);
  for (let k = 0; k < 25; k++) { // 25 quadros: passa do teste por instancia para o teste por bloco
    cul.update([cam], null);
    assert.ok(xs().includes(0) && xs().includes(20), 'o que esta na tela aparece');
    assert.ok(mirror.count < 60 && !xs().includes(-400), 'o que esta longe fica de fora');
  }
  src.setMatrixAt(0, new THREE.Matrix4().makeTranslation(1, 1, 5)); // a animacao traz um objeto de longe para a tela
  src.instanceMatrix.needsUpdate = true;
  cul.update([cam], null);
  assert.ok(xs().includes(1), 'objeto que entrou na tela aparece no mesmo quadro');
  // sol rasante vindo da direita: quem esta fora da tela, mas joga sombra nela, tambem vai
  cam.updateMatrixWorld();
  const before = mirror.count, sun = new THREE.OrthographicCamera(-200, 200, 200, -200, 1, 900);
  sun.position.set(300, 30, 0); sun.lookAt(0, 0, 0); sun.updateMatrixWorld();
  cul.update([cam], sun);
  assert.ok(mirror.count > before && Math.max(...xs()) > 40, 'sombra que entra na tela');
  assert.equal(src.count, 200);
});

test('Culler: nao religa a sombra de quem controla a propria sombra (teto do tunel)', () => {
  const root = new THREE.Group(), box = () => new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  const own = box(), other = box();
  for (const m of [own, other]) { m.castShadow = true; root.add(m); }
  own.userData.ownShadow = true;
  const cul = new Culler(root);
  const cam = new THREE.PerspectiveCamera(50, 1, 0.5, 500), sun = new THREE.OrthographicCamera(-50, 50, 50, -50, 1, 300);
  cam.position.set(0, 10, 30); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  sun.position.set(20, 80, 0); sun.lookAt(0, 0, 0); sun.updateMatrixWorld();
  own.castShadow = other.castShadow = false;
  for (let k = 0; k < 12; k++) cul.update([cam], sun);
  assert.equal(own.castShadow, false);
  assert.equal(other.castShadow, true);
});

for (const alphaTest of [0, 0.5]) test(`Culler: planta que tomba com a camera parada muda no mesmo quadro, sem refazer a lista (alphaTest ${alphaTest})`, () => {
  const src = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial({ alphaTest }), 200);
  for (let i = 0; i < 200; i++) src.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i - 100) * 4, 1, 0));
  src.userData.tilt = true;
  const root = new THREE.Group();
  root.add(src);
  const cul = new Culler(root), mirror = src.children[0];
  const cam = new THREE.PerspectiveCamera(50, 1, 0.5, 500);
  cam.position.set(0, 10, 60); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  for (let k = 0; k < 30; k++) cul.update([cam], null);
  const n = mirror.count, down = new THREE.Matrix4().makeRotationX(1.38).setPosition(0, 1, 0);
  for (const i of [100, 0]) { // uma na tela, outra bem longe
    src.setMatrixAt(i, i ? down : new THREE.Matrix4().makeRotationX(1.38).setPosition(-400, 1, 0));
    src.instanceMatrix.needsUpdate = true;
    (src.userData.tilted ||= []).push(i);
    cul.update([cam], null);
  }
  const got = new THREE.Matrix4(), all = Array.from({ length: n }, (_, i) => { mirror.getMatrixAt(i, got); return got.elements.map((v) => v.toFixed(3)).join(); });
  assert.equal(mirror.count, n);
  assert.equal(all.filter((m) => m === down.elements.map((v) => v.toFixed(3)).join()).length, 1);
  assert.equal(src.userData.tilted.length, 0);
  cam.position.x = -400; cam.updateMatrixWorld(); // a que caiu longe aparece deitada quando a camera chega la
  cul.update([cam], null);
  mirror.getMatrixAt(0, got);
  assert.ok(Array.from({ length: mirror.count }, (_, i) => { mirror.getMatrixAt(i, got); return got.elements[12] === -400 && Math.abs(got.elements[5] - Math.cos(1.38)) < 1e-3; }).includes(true));
});

test('Culler: prewarm prepara blocos antes do primeiro quadro e shadowOnScreen corta casters fora do volume do sol', () => {
  const src = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial(), 64);
  src.castShadow = true;
  for (let i = 0; i < 64; i++) src.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i - 32) * 4, 1, 0));
  const nearBox = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  nearBox.position.set(0, 1, 0); nearBox.castShadow = true;
  const farBox = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  farBox.position.set(0, 1, -260); farBox.castShadow = true;
  const root = new THREE.Group();
  root.add(src, nearBox, farBox);
  const cul = new Culler(root);
  cul.prewarm();
  assert.ok(cul.inst.every((e) => e.still >= 20), 'prewarm coloca malhas estaticas direto em blocos');
  const cam = new THREE.PerspectiveCamera(50, 1, 0.5, 600);
  cam.position.set(0, 10, 60); cam.lookAt(0, 0, -100); cam.updateMatrixWorld();
  const sun = new THREE.OrthographicCamera(-40, 40, 40, -40, 1, 300);
  sun.position.set(20, 80, 0); sun.lookAt(0, 0, 0); sun.updateMatrixWorld();
  cul.update([cam], sun);
  assert.equal(nearBox.castShadow, true, 'caster dentro do volume do sol mantem sombra');
  assert.equal(farBox.castShadow, false, 'caster fora do volume do sol nao gasta passe de sombra');
});
