import * as THREE from 'three';

// Divide objetos fixos por setor. Cada camera (inclusive a de sombras) descarta
// setores inteiros. Quem anima ou esconde objetos guarda o novo indice local.
export function tileInstances(parent, source, size = 160, bind, padding = 0) {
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
    parent.add(mesh);
  }
}
