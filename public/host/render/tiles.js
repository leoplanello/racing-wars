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

/** Versao de longe com o mesmo formato: os triangulos nao saem do lugar; os cantos no mesmo ponto e com a mesma normal viram um so,
 * com a media das cores. Para copa com cor sorteada por canto (o `dedupe` nao junta nada nela). */
export function weldColors(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, at = new Map(), pos = [], nor = [], col = [], num = [], idx = [];
  for (let i = 0; i < P.count; i++) {
    const p = [P.getX(i), P.getY(i), P.getZ(i)], n = [N.getX(i), N.getY(i), N.getZ(i)], key = [...p, ...n].map((v) => Math.round(v * 1000)).join();
    let k = at.get(key);
    if (k === undefined) { at.set(key, k = num.length); num.push(0); pos.push(...p); nor.push(...n); col.push(0, 0, 0); }
    num[k]++; idx.push(k);
    col[k * 3] += C.getX(i); col[k * 3 + 1] += C.getY(i); col[k * 3 + 2] += C.getZ(i);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col.map((v, i) => v / num[i / 3 | 0]), 3));
  out.setIndex(idx);
  return out;
}

// Divide objetos fixos por setor. Cada camera (inclusive a de sombras) descarta
// setores inteiros. Quem anima ou esconde objetos guarda o novo indice local.
// Setores de detalhe miudo (plantacoes, milho, flores): na tela dividida cada camera de kart so desenha os proximos
// (`detail` = alcance em u); de longe a nevoa e o terreno ja escondem. Ver renderViews em scene.js.
export const DETAIL = new Set();
// Setores com versao de longe (tileInstances com `farGeo`): a camera da TV troca a malha inteira do setor (render em scene.js).
export const LOD = new Set();

export function tileInstances(parent, source, size = 160, bind, padding = 0, detail = 0, farGeo = null) {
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
    parent.add(mesh);
    if (farGeo) { // mesmas matrizes e cores da malha de perto: planta tombada continua tombada de longe
      const far = mesh.userData.far = new THREE.InstancedMesh(farGeo, source.material, ids.length);
      far.instanceMatrix = mesh.instanceMatrix; far.instanceColor = mesh.instanceColor;
      far.castShadow = mesh.castShadow; far.receiveShadow = mesh.receiveShadow; far.boundingSphere = mesh.boundingSphere;
      far.matrixAutoUpdate = far.visible = false; far.userData.tilt = true;
      LOD.add(mesh);
      parent.add(far);
    }
  }
}
