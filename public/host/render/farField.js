// Lavoura vista de longe: uma malha so de fileiras continuas no lugar de um pe por copia. Cada pixel da fileira procura num mapa
// (uma celula por pe) a cor e a altura do pe que estaria ali, e usa a mesma textura: a cor, a altura e as pontas irregulares ficam.
// Vale por setor de tileInstances: longe de todas as cameras e sem nenhum pe derrubado. Os outros seguem pe por pe.
import * as THREE from 'three';

const SEG = 12, BACK = 12; // comprimento de cada pedaco de fileira; folga (u) para o setor nao trocar a toda hora no limite

/** `stalks` ja com `mesh` (o setor) e `tint`; `cell` = distancia entre os pes; `row` = entre fileiras; `card` = largura do pe; `dist` = de quando em diante. */
export function farField(stalks, mat, gy, { cell, row, card, dist }) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, H = 0;
  for (const s of stalks) { x0 = Math.min(x0, s.x); z0 = Math.min(z0, s.z); x1 = Math.max(x1, s.x); z1 = Math.max(z1, s.z); H = Math.max(H, s.h); }
  x0 -= cell; z0 -= cell;
  const w = Math.ceil((x1 - x0) / cell) + 1, d = Math.ceil((z1 - z0) / cell) + 1, map = new Float32Array(w * d * 4);
  const at = (x, z) => (Math.floor((z - z0) / cell) * w + Math.floor((x - x0) / cell)) * 4;
  for (const s of stalks) map.set([s.tint.r, s.tint.g, s.tint.b, s.h], at(s.x, s.z));
  // o sorteio da posicao deixa celulas vazias no meio da lavoura: copiam a vizinha
  const src = map.slice();
  for (let r = 1; r < d - 1; r++) for (let c = 1; c < w - 1; c++) {
    const k = (r * w + c) * 4, near = [k - 4, k + 4, k - w * 4, k + w * 4].filter((q) => src[q + 3]);
    if (!src[k + 3] && near.length > 1) map.set(src.subarray(near[0], near[0] + 4), k);
  }
  const crop = new THREE.DataTexture(map, w, d, THREE.RGBAFormat, THREE.FloatType);
  crop.needsUpdate = true;

  // fileiras nas duas direcoes, cortadas nos limites dos setores (48 u): cada pedaco pertence a um setor
  const sectors = new Map(), SIZE = 48, key = (x, z) => Math.floor(x / SIZE) + ',' + Math.floor(z / SIZE);
  for (const s of stalks) if (!sectors.has(key(s.x, s.z))) sectors.set(key(s.x, s.z), { mesh: s.mesh, idx: [], far: false, d: 0 });
  const pos = [], info = [];
  for (const ax of [0, 1]) {
    const [b0, b1, a0, a1] = ax ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
    for (let b = Math.ceil(b0 / row) * row + 0.01, n = 0; b < b1; b += row, n++) for (let a = Math.floor(a0 / SEG) * SEG; a < a1; a += SEG) {
      const p = (t) => (ax ? [b, t] : [t, b]), sec = sectors.get(key(...p(a + SEG / 2)));
      let any = false;
      for (let t = a + cell / 2; t < a + SEG && !any; t += cell) { const [x, z] = p(t); any = x > x0 && z > z0 && x < x1 && z < z1 && map[at(x, z) + 3] > 0; }
      if (!sec || !any) continue;
      const [xa, za] = p(a), [xb, zb] = p(a + SEG), ya = gy(xa, za) - 0.05, yb = gy(xb, zb) - 0.05, i = pos.length / 3;
      pos.push(xa, ya, za, xb, yb, zb, xb, yb + H, zb, xa, ya + H, za);
      for (const y of [0, 0, H, H]) info.push((n * 0.618) % 1, ax, y);
      sec.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
  }
  const geo = new THREE.BufferGeometry(), list = [...sectors.values()];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('row', new THREE.Float32BufferAttribute(info, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); // o shader padrao so le a textura com uv; a conta de verdade vem do mapa
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(list.reduce((n, s) => n + s.idx.length, 0)), 1));
  geo.setDrawRange(0, 0);

  const m = new THREE.MeshBasicMaterial({ map: mat.map, alphaTest: mat.alphaTest, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { crop: { value: crop }, cropBox: { value: new THREE.Vector4(x0, z0, w * cell, d * cell) } });
    sh.vertexShader = `attribute vec3 row; varying vec3 vRow; varying vec2 vXZ;\n${sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vRow = row; vXZ = position.xz;')}`;
    sh.fragmentShader = `uniform sampler2D crop; uniform vec4 cropBox; varying vec3 vRow; varying vec2 vXZ;\n${sh.fragmentShader.replace('#include <map_fragment>', `
      float al = (vRow.y > .5 ? vXZ.y : vXZ.x) / ${card.toFixed(2)} + vRow.x, ce = floor(al), mid = (ce + .5 - vRow.x) * ${card.toFixed(2)};
      vec4 pe = texture2D(crop, ((vRow.y > .5 ? vec2(vXZ.x, mid) : vec2(mid, vXZ.y)) - cropBox.xy) / cropBox.zw);
      if (pe.a < .1 || vRow.z > pe.a) discard;
      float u = fract(ce * .5) > .25 ? 1. - (al - ce) : al - ce;
      vec2 soft = vec2(al, vRow.z / ${H.toFixed(2)}); // derivada continua: sem risco na emenda entre os pes
      diffuseColor *= textureGrad(map, vec2(u, vRow.z / pe.a), dFdx(soft), dFdy(soft));
      diffuseColor.rgb *= pe.rgb;`)}`;
  };
  m.customProgramCacheKey = () => `lavoura-longe-${card}-${H.toFixed(2)}`;
  const mesh = new THREE.Mesh(geo, m);
  mesh.frustumCulled = mesh.visible = false;
  mesh.userData.noCull = true;
  /** Chamado pelo Culler a cada quadro, antes das listas: escolhe os setores e esconde os pes deles. */
  mesh.userData.pickFar = (cams) => {
    let changed = false;
    for (const s of list) {
      const b = s.mesh.boundingSphere;
      s.d = Math.min(...cams.map((c) => c.position.distanceTo(b.center))) - b.radius;
      const far = !s.mesh.userData.down && s.d > dist - (s.far ? BACK : 0);
      if (far !== s.far) { s.far = far; changed = true; s.mesh.visible = !far; }
      if (far) s.mesh.visible = false; // todo quadro: scene.js religa os setores de detalhe depois de desenhar
    }
    if (!changed) return;
    let n = 0;
    for (const s of list.filter((q) => q.far).sort((a, b) => a.d - b.d)) { geo.index.array.set(s.idx, n); n += s.idx.length; }
    geo.index.needsUpdate = true;
    geo.setDrawRange(0, n);
    mesh.visible = n > 0;
  };
  return mesh;
}
