// 1.2.3: junta malhas avulsas paradas (pecas de celeiro, casas, postes, placas) em lotes por material e celula do mapa.
// Cada chamada de desenho custa CPU (na TV, ~0,1 ms com a CPU 4x mais lenta); um celeiro de 150 caixas vira poucas.
// O lote guarda as originais na camada 31 (ninguem as desenha) e confere a cada quadro se alguma mudou de lugar,
// visibilidade (dela ou de um pai), material, geometria ou sombra: se mudou, o lote se desfaz e as originais voltam a
// ser desenhadas uma a uma, como antes. Assim armadilha que cai, estrutura que desaba ou peca escondida nunca somem.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HIDDEN = 31;
const CELL = 96; // u: o lote ainda sai do quadro inteiro pelo teste do Three
const STRIP = 400; // celula das faixas de estrada (malha ja em coordenadas do mundo): poucas faces e muitas malhas
const MAX_VERTS = 6000; // malha maior ja vale uma chamada sozinha
const noHook = THREE.Object3D.prototype.onBeforeRender;

const at = new THREE.Vector3();
function cell(o, flat) {
  if (!flat) return [Math.floor(o.matrixWorld.elements[12] / CELL), Math.floor(o.matrixWorld.elements[14] / CELL)];
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  o.geometry.boundingBox.getCenter(at);
  return ['f', Math.floor(at.x / STRIP), Math.floor(at.z / STRIP)];
}

export class Batcher {
  constructor(root) {
    this.lots = [];
    this.undone = 0; // lotes desfeitos (alguma original mudou)
    root.updateMatrixWorld(true);
    const groups = new Map(), det = new THREE.Matrix3();
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.morphTargetInfluences || o.userData.mirror || o.userData.noBatch) return;
      if (o.layers.mask !== 1 || !o.frustumCulled || o.onBeforeRender !== noHook || o.renderOrder) return;
      const m = o.material, g = o.geometry, e = o.matrixWorld.elements;
      const flat = e.every((v, i) => v === (i % 5 ? 0 : 1)); // sem transformacao: o shader proprio ve as mesmas posicoes depois de juntar
      if (Array.isArray(m) || m.isShaderMaterial || m.alphaToCoverage) return;
      if (!flat && (m.transparent || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile)) return;
      if (g.morphAttributes.position || !g.attributes.position || g.attributes.position.count > MAX_VERTS || g.drawRange.count !== Infinity) return;
      if (det.setFromMatrix4(o.matrixWorld).determinant() <= 0) return; // espelhada inverte a ordem dos vertices
      for (const k in g.attributes) if (g.attributes[k].isInterleavedBufferAttribute) return;
      if (g.groups.length) { // um material so: os grupos (a caixa tem 6) so valem se cobrem a geometria inteira
        const n = g.index ? g.index.count : g.attributes.position.count;
        if (g.groups.reduce((a, q) => a + Math.min(q.count, n - q.start), 0) !== n) return;
      }
      for (let p = o.parent; p && p !== root; p = p.parent) if (!p.visible) return;
      if (!o.visible) return;
      const sig = Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].itemSize).join() + (g.index ? 'i' : 'n');
      const key = [m.id, o.castShadow, o.receiveShadow, sig, ...cell(o, flat)].join('|');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
    });
    for (const list of groups.values()) {
      if (list.length < 3) continue;
      const geos = list.map((o) => {
        const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
        g.clearGroups();
        for (const k in g.attributes) if (!['position', 'normal', 'uv', 'color', 'uv1', 'tangent'].includes(k)) g.deleteAttribute(k);
        return g;
      });
      const merged = mergeGeometries(geos);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere(); merged.computeBoundingBox();
      const o0 = list[0], mesh = new THREE.Mesh(merged, o0.material);
      mesh.castShadow = o0.castShadow; mesh.receiveShadow = o0.receiveShadow;
      mesh.matrixAutoUpdate = false; mesh.userData.batch = true;
      root.add(mesh);
      const src = list.map((o) => ({ o, m: o.matrixWorld.elements.slice(), mat: o.material, geo: o.geometry, cast: o.castShadow, recv: o.receiveShadow }));
      for (const o of list) o.layers.set(HIDDEN);
      this.lots.push({ mesh, src, root });
    }
  }

  /** Depois do updateMatrixWorld do quadro: desfaz os lotes em que alguma original mudou. */
  check() {
    for (let i = this.lots.length - 1; i >= 0; i--) {
      const lot = this.lots[i];
      if (lot.src.every(still)) continue;
      for (const s of lot.src) s.o.layers.set(0);
      lot.mesh.removeFromParent();
      lot.mesh.geometry.dispose();
      this.lots.splice(i, 1);
      this.undone++;
    }
  }

}

function still(s) {
  const o = s.o;
  if (!o) return false;
  if (!o.visible || o.material !== s.mat || o.geometry !== s.geo || o.castShadow !== s.cast || o.receiveShadow !== s.recv || !o.parent) return false;
  for (let p = o.parent; p; p = p.parent) if (!p.visible) return false;
  const a = o.matrixWorld.elements, b = s.m;
  for (let k = 0; k < 16; k++) if (Math.abs(a[k] - b[k]) > 1e-4) return false;
  return true;
}
