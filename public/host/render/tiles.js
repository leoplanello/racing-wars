import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const deduped = new WeakMap();
/** Mesma geometria com os vertices identicos (posicao, normal, cor, uv) compartilhados: nada muda na tela, a placa processa menos. */
export function dedupe(geo) {
  if (!deduped.has(geo)) deduped.set(geo, geo.index ? geo : mergeVertices(geo, 1e-5));
  return deduped.get(geo);
}

/** Junta os vertices repetidos de uma geometria com flatShading (a face sai da derivada na tela, a imagem e a mesma): planta
 * com milhares de instancias paga por vertice. As normais refeitas so servem ao deslocamento da sombra (normalBias). */
export function weld(geo) {
  const g = geo.clone();
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const out = mergeVertices(g, 1e-4);
  out.computeVertexNormals();
  return out;
}

/** Tira os triangulos que ninguem ve: os que estao inteiros dentro de outra peca convexa e fechada do mesmo modelo (tufo dentro de
 * tufo, pe do cano dentro da base) e, com `down`, os virados para o chao. O que aparece nao muda. Devolve geometria sem indice. */
export function prune(geo, down = false) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, n = P.count / 3, id = new Map(), vert = [], root = [];
  const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  for (let i = 0; i < P.count; i++) {
    const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 1e4)).join();
    if (!id.has(k)) { id.set(k, root.length); root.push(root.length); }
    vert.push(id.get(k));
  }
  for (let t = 0; t < n; t++) { root[find(vert[t * 3])] = find(vert[t * 3 + 1]); root[find(vert[t * 3 + 1])] = find(vert[t * 3 + 2]); }
  const V = (i) => new THREE.Vector3().fromBufferAttribute(P, i), parts = new Map(), up = [];
  for (let t = 0; t < n; t++) {
    const a = V(t * 3), b = V(t * 3 + 1), c = V(t * 3 + 2), nor = b.clone().sub(a).cross(c.clone().sub(a)), r = find(vert[t * 3]);
    const p = parts.get(r) || { planes: [], pts: [], edges: new Map(), box: new THREE.Box3() };
    parts.set(r, p); p.pts.push(a, b, c); p.box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    if (nor.lengthSq() < 1e-14) { up.push(0); continue; }
    nor.normalize(); up.push(nor.y); p.planes.push([nor, nor.dot(a)]);
    for (let k = 0; k < 3; k++) { const x = vert[t * 3 + k], y = vert[t * 3 + (k + 1) % 3], e = Math.min(x, y) + ',' + Math.max(x, y); p.edges.set(e, (p.edges.get(e) || 0) + 1); }
  }
  const solids = [...parts].filter(([, p]) => p.planes.length > 3 && [...p.edges.values()].every((v) => v === 2) && p.planes.every(([m, d]) => p.pts.every((q) => m.dot(q) < d + 1e-3)));
  const keep = [];
  for (let t = 0; t < n; t++) {
    if (down && up[t] < -0.6) continue;
    const r = find(vert[t * 3]), q = [V(t * 3), V(t * 3 + 1), V(t * 3 + 2)];
    if (solids.some(([k, p]) => k !== r && q.every((v) => p.box.containsPoint(v) && p.planes.every(([m, d]) => m.dot(v) < d - 1e-3)))) continue;
    keep.push(t * 3, t * 3 + 1, t * 3 + 2);
  }
  const out = new THREE.BufferGeometry();
  for (const k in g.attributes) { const A = g.attributes[k], z = A.itemSize, arr = new A.array.constructor(keep.length * z); keep.forEach((i, j) => { for (let c = 0; c < z; c++) arr[j * z + c] = A.array[i * z + c]; }); out.setAttribute(k, new THREE.BufferAttribute(arr, z, A.normalized)); }
  return out;
}

/** Versao de longe com o mesmo formato (cores por vertice): sem as faces escondidas, e com os cantos no mesmo ponto unidos quando as
 * faces fazem menos de 60 graus (tufo, flor, cone; a quina da caixa continua viva), com a media das cores e normais. */
export function farShape(geo, down = false) {
  const g = prune(geo, down), P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, at = new Map(), pos = [], nor = [], col = [], num = [], idx = [];
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    const p = [P.getX(i), P.getY(i), P.getZ(i)], key = p.map((q) => Math.round(q * 1000)).join();
    if (!at.has(key)) at.set(key, []);
    v.fromBufferAttribute(N, i);
    let k = at.get(key).find((j) => w.fromArray(nor, j * 3).normalize().dot(v) > 0.5);
    if (k === undefined) { at.get(key).push(k = num.length); num.push(0); pos.push(...p); nor.push(0, 0, 0); col.push(0, 0, 0); }
    num[k]++; idx.push(k);
    for (let c = 0; c < 3; c++) { nor[k * 3 + c] += v.getComponent(c); col[k * 3 + c] += C.getComponent(i, c); }
  }
  for (let k = 0; k < num.length; k++) { w.fromArray(nor, k * 3).normalize().toArray(nor, k * 3); for (let c = 0; c < 3; c++) col[k * 3 + c] /= num[k]; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setIndex(idx);
  return out;
}

// Divide objetos fixos por setor. Cada camera (inclusive a de sombras) descarta
// setores inteiros. Quem anima ou esconde objetos guarda o novo indice local.
// Setores de detalhe miudo (plantacoes, milho, flores): na tela dividida cada camera de kart so desenha os proximos
// (`detail` = alcance em u); de longe a nevoa e o terreno ja escondem. Ver renderViews em scene.js.
export const DETAIL = new Set();

// `far`: a mesma forma com menos triangulos, [[geometria, distancia], ...]; o Culler a usa nos blocos distantes (cull.js), com as mesmas
// matrizes e cores.
export const FAR = 120; // u da camera: dai em diante o caule da flor tem menos de um pixel
export function tileInstances(parent, source, size = 160, bind, padding = 0, detail = 0, far = source.userData.farGeos) {
  const cells = new Map(), a = source.instanceMatrix.array;
  for (let i = 0; i < source.count; i++) {
    const key = Math.floor(a[i * 16 + 12] / size) + ',' + Math.floor(a[i * 16 + 14] / size);
    let ids = cells.get(key);
    if (!ids) cells.set(key, ids = []);
    ids.push(i);
  }
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  for (const ids of cells.values()) {
    const mesh = new THREE.InstancedMesh(source.geometry, source.material, ids.length);
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = source.castShadow;
    mesh.receiveShadow = source.receiveShadow;
    ids.forEach((id, slot) => {
      source.getMatrixAt(id, matrix);
      mesh.setMatrixAt(slot, matrix);
      if (source.instanceColor) {
        source.getColorAt(id, color);
        mesh.setColorAt(slot, color);
      }
      bind?.(id, mesh, slot);
    });
    mesh.computeBoundingBox();
    mesh.boundingSphere = mesh.boundingBox.getBoundingSphere(new THREE.Sphere());
    mesh.boundingSphere.radius += padding;
    if (detail) { mesh.userData.detail = detail; DETAIL.add(mesh); }
    if (far) mesh.userData.farGeos = far;
    parent.add(mesh);
  }
}
