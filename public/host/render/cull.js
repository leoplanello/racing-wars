// Desenha so o que a camera ou a sombra enxergam, sem mudar a imagem. O mundo guarda malhas da pista inteira (publico,
// cercas, bichos, relevo); cada uma ganha uma malha-espelho filha, que e a unica desenhada:
//  - instancias: o espelho recebe a cada quadro apenas as visiveis (a original segue sendo escrita por quem a anima);
//  - sombra: so projeta quem tem a sombra (o objeto arrastado na direcao do sol ate o ponto mais baixo do chao) no quadro;
//  - plantas recortadas (alphaTest): da mais perto para a mais longe, para a placa descartar o que ficou escondido;
//  - malha unica grande (relevo): vira pedacos que dividem os mesmos vertices, e o Three descarta os de fora do quadro.
// A original fica na camada HIDDEN: ninguem a desenha, mas `visible` e a matriz dela continuam valendo para o espelho.
import * as THREE from 'three';

const HIDDEN = 31;
const CHUNK = 16; // instancias paradas sao testadas em blocos de vizinhas
const RESORT = 6; // u que a camera anda antes de reordenar as plantas
const HOLD = { move: 5, turn: 0.012, pad: 12 }; // a lista de objetos parados vale ate a camera andar/girar isto; `pad` cobre a diferenca (ate 580 u)
const PAD = 1.5; // folga (u) para shaders que balancam os vertices

const m4 = new THREE.Matrix4(), ZERO = new THREE.Vector3();

export class Culler {
  constructor(root) {
    this.inst = [];
    this.parts = [];
    const found = [];
    root.updateMatrixWorld(true);
    root.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && !o.isSkinnedMesh && !o.morphTexture && !o.userData.noCull) found.push(o); });
    for (const o of found) if (o.isInstancedMesh) this.addInstanced(o); else this.addLarge(o);
    // demais malhas que fazem sombra (setores e pecas avulsas) e o ponto mais baixo onde uma sombra pode cair
    this.casters = [];
    this.sectors = this.inst.filter((e) => e.sort && e.o.boundingSphere).map(({ o, p }) => ({ p, c: o.boundingSphere.center.clone().applyMatrix4(o.matrixWorld) }));
    this.floor = -2;
    this.age = 0;
    const mirrored = new Set(this.inst.map((e) => e.o)), bb = new THREE.Box3();
    root.traverse((o) => {
      if (!o.isMesh || o.layers.mask !== 1) return;
      if (o.receiveShadow && !o.isInstancedMesh) {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const y = bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).min.y;
        if (Number.isFinite(y)) this.floor = Math.min(this.floor, y);
      }
      if (o.castShadow && !o.userData.ownShadow && o.frustumCulled && !mirrored.has(o.parent) && !o.isSkinnedMesh) this.casters.push({ o, s: new THREE.Sphere() });
    });
  }

  addInstanced(o) {
    const g = o.geometry, max = o.instanceMatrix.count, tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    if (max < 8 || tris * max < 400) return;
    for (const k in g.attributes) if (g.attributes[k].isInstancedBufferAttribute) return; // dado por instancia fora da matriz: nao da para reordenar
    if (o.frustumCulled) {
      o.computeBoundingSphere();
      if (o.boundingSphere.radius < 130 && tris * max < (o.material.alphaTest > 0 ? 3000 : 20000)) return; // ja e um setor leve: o Three o descarta inteiro
    }
    if (!g.boundingSphere) g.computeBoundingSphere();
    const p = new THREE.InstancedMesh(g, o.material, max);
    p.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    p.instanceMatrix.array.set(o.instanceMatrix.array);
    p.count = o.count;
    if (o.instanceColor) this.addColor(o, p);
    this.attach(o, p);
    p.frustumCulled = false;
    this.inst.push({ sort: o.material.alphaTest > 0 && !o.material.transparent, eye: new THREE.Vector3(Infinity, 0, 0), o, p, sph: new Float32Array(max * 4), ver: -1, cver: -1, count: -1, still: 0, chunks: new Float32Array(Math.ceil(max / CHUNK) * 4), shown: new Uint8Array(Math.ceil(max / CHUNK)) });
  }

  addColor(o, p) {
    p.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(o.instanceColor.array), 3);
    p.instanceColor.setUsage(THREE.DynamicDrawUsage);
  }

  attach(o, p) {
    p.castShadow = o.castShadow; p.receiveShadow = o.receiveShadow; p.renderOrder = o.renderOrder;
    p.matrixAutoUpdate = false;
    p.userData.mirror = true;
    o.layers.set(HIDDEN);
    o.add(p);
  }

  addLarge(o) {
    const g = o.geometry, pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count;
    if (!o.frustumCulled || n < 9000 || g.groups.length || g.drawRange.count !== Infinity) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (g.boundingSphere.radius < 120) return;
    const size = Math.max(90, g.boundingSphere.radius / 5), cells = new Map();
    for (let i = 0; i < n; i += 3) {
      const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
      const key = Math.floor((pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3 / size) + ',' + Math.floor((pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3 / size);
      let list = cells.get(key);
      if (!list) cells.set(key, (list = []));
      list.push(a, b, c);
    }
    if (cells.size < 2) return;
    const v = new THREE.Vector3(), bb = new THREE.Box3();
    for (const list of cells.values()) {
      const part = new THREE.BufferGeometry();
      for (const k in g.attributes) part.setAttribute(k, g.attributes[k]); // mesmos buffers na placa
      part.setIndex(new THREE.BufferAttribute(pos.count > 65535 ? new Uint32Array(list) : new Uint16Array(list), 1));
      bb.makeEmpty();
      for (const i of list) bb.expandByPoint(v.fromBufferAttribute(pos, i));
      part.boundingBox = bb.clone();
      part.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
      part.boundingSphere.radius += PAD;
      const p = new THREE.Mesh(part, o.material);
      this.attach(o, p);
      this.parts.push({ o, p });
    }
  }

  /** Ate onde (u, na direcao do sol) a sombra de algo com topo na altura `y` pode chegar. */
  reach(y, dir) { return Math.max(0, y - this.floor) / Math.max(0.05, -dir.y); }

  /** Liga o castShadow so das malhas avulsas cuja sombra cai em alguma camera. */
  shadowOnScreen(cams, sun, dir) {
    const fr = this.camFr || (this.camFr = []);
    while (fr.length < cams.length) fr.push(new THREE.Frustum());
    cams.forEach((c, i) => fr[i].setFromProjectionMatrix(m4.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)));
    for (const { o, s } of this.casters) {
      const bs = o.boundingSphere || o.geometry.boundingSphere;
      if (!bs) { if (o.isInstancedMesh) o.computeBoundingSphere(); else o.geometry.computeBoundingSphere(); continue; }
      s.copy(bs).applyMatrix4(o.matrixWorld);
      o.castShadow = sweeps(fr, cams.length, s.center.x, s.center.y, s.center.z, s.radius + HOLD.pad, dir, this.reach(s.center.y + s.radius, dir));
    }
  }

  /** As cameras quase nao mudaram desde a ultima lista? (senao, guarda a posicao nova) */
  held(cams, shade) {
    const L = this.last || (this.last = []);
    let ok = L.length === cams.length && (this.lastShade || !shade);
    for (let i = 0; ok && i < cams.length; i++) {
      const c = cams[i], l = L[i], p = c.projectionMatrix.elements;
      ok = l.pos.distanceToSquared(c.position) < HOLD.move * HOLD.move && l.quat.angleTo(c.quaternion) < HOLD.turn && l.x === p[0] && l.y === p[5] && l.z === p[10];
    }
    if (ok) return true;
    this.lastShade = shade;
    this.last = cams.map((c) => ({ pos: c.position.clone(), quat: c.quaternion.clone(), x: c.projectionMatrix.elements[0], y: c.projectionMatrix.elements[5], z: c.projectionMatrix.elements[10] }));
    return false;
  }

  /** Uma lista por unidade de distancia (reaproveitadas). */
  buckets() {
    const b = this.near || (this.near = Array.from({ length: 256 }, () => []));
    for (const l of b) l.length = 0;
    return b;
  }

  /** Esferas de cada instancia (e de cada bloco) no espaco da malha. */
  measure(e) {
    const { sph, chunks, o } = e, a = o.instanceMatrix.array, bs = o.geometry.boundingSphere, tilt = o.userData.tilt;
    // planta tomba em volta do pe: a esfera centrada no pe cobre qualquer inclinacao e nao precisa ser refeita
    const c = tilt ? ZERO : bs.center, R = tilt ? bs.center.length() + bs.radius : bs.radius;
    for (let i = 0, k = 0, q = 0; i < o.count; i++, k += 16, q += 4) {
      const s = Math.max(a[k] * a[k] + a[k + 1] * a[k + 1] + a[k + 2] * a[k + 2], a[k + 4] * a[k + 4] + a[k + 5] * a[k + 5] + a[k + 6] * a[k + 6], a[k + 8] * a[k + 8] + a[k + 9] * a[k + 9] + a[k + 10] * a[k + 10]);
      sph[q] = a[k] * c.x + a[k + 4] * c.y + a[k + 8] * c.z + a[k + 12];
      sph[q + 1] = a[k + 1] * c.x + a[k + 5] * c.y + a[k + 9] * c.z + a[k + 13];
      sph[q + 2] = a[k + 2] * c.x + a[k + 6] * c.y + a[k + 10] * c.z + a[k + 14];
      sph[q + 3] = s > 1e-9 ? Math.sqrt(s) * R + PAD : -1; // escala zero = escondida
    }
    if (!e.still) return;
    for (let b = 0, q = 0; b * CHUNK < o.count; b++, q += 4) {
      const i0 = b * CHUNK, i1 = Math.min(o.count, i0 + CHUNK);
      let x = 0, y = 0, z = 0, n = 0, r = -1;
      for (let i = i0; i < i1; i++) if (sph[i * 4 + 3] >= 0) { x += sph[i * 4]; y += sph[i * 4 + 1]; z += sph[i * 4 + 2]; n++; }
      if (n) { x /= n; y /= n; z /= n; }
      for (let i = i0; i < i1; i++) if (sph[i * 4 + 3] >= 0) r = Math.max(r, Math.hypot(sph[i * 4] - x, sph[i * 4 + 1] - y, sph[i * 4 + 2] - z) + sph[i * 4 + 3]);
      chunks[q] = x; chunks[q + 1] = y; chunks[q + 2] = z; chunks[q + 3] = r < 0 ? r : r + HOLD.pad;
    }
  }

  /** `cams`: cameras deste quadro (matrizes prontas); `sun`: camera da sombra, ou null quando ela nao e redesenhada. */
  update(cams, sun) {
    // setores do mesmo material tambem saem do mais perto para o mais longe (ver setOpaqueSort em scene.js)
    for (const { p, c } of this.sectors) p.near = c.distanceToSquared(cams[0].position);
    for (const { o, p } of this.parts) {
      if (p.material !== o.material) p.material = o.material;
      if (o.userData.ownShadow) p.castShadow = o.castShadow;
    }
    const dir = this.dir || (this.dir = new THREE.Vector3()), shade = !!sun;
    if (sun) {
      sun.getWorldDirection(dir);
    }
    const views = cams.map((c) => new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    if (sun) views.push(new THREE.Matrix4().multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse));
    const held = this.held(cams, shade);
    // com a camera quase parada basta rever as sombras a cada 5 quadros (algum objeto pode estar andando)
    if (sun && (!held || ++this.age >= 5)) { this.age = 0; this.shadowOnScreen(cams, sun, dir); }
    const frusta = this.frusta || (this.frusta = []), d = this.ld || (this.ld = new THREE.Vector3());
    while (frusta.length < views.length) frusta.push(new THREE.Frustum());
    for (const e of this.inst) {
      const { o, p } = e;
      if (p.material !== o.material) p.material = o.material;
      if (!o.visible) { e.stale = true; continue; }
      if (o.instanceColor && !p.instanceColor) this.addColor(o, p);
      const cver = o.instanceColor ? o.instanceColor.version : 0;
      const moved = e.ver !== o.instanceMatrix.version || e.count !== o.count, dirty = moved || e.cver !== cver;
      if (moved && !(o.userData.tilt && e.still >= 20 && e.count === o.count)) {
        e.still = 0;
        this.measure(e);
        e.ver = o.instanceMatrix.version; e.count = o.count;
      } else if (++e.still === 20) this.measure(e); // parou de mexer: passa a testar por blocos
      e.ver = o.instanceMatrix.version;
      e.cver = cver;
      if (held && !dirty && !e.stale && e.still > 20) continue;
      e.stale = false;
      const nv = cams.length, cast = shade && o.castShadow;

      for (let i = 0; i < nv + (cast ? 1 : 0); i++) frusta[i].setFromProjectionMatrix(m4.multiplyMatrices(views[i], o.matrixWorld));
      // direcao do sol e altura do chao no espaco da malha
      const w = o.matrixWorld.elements, k0 = w[0] * w[0] + w[1] * w[1] + w[2] * w[2] || 1;
      d.set((dir.x * w[0] + dir.y * w[1] + dir.z * w[2]) / k0, (dir.x * w[4] + dir.y * w[5] + dir.z * w[6]) / k0, (dir.x * w[8] + dir.y * w[9] + dir.z * w[10]) / k0);
      const seen = (s, q) => inside(s, q, frusta, nv) || (cast && s[q + 3] >= 0 && hits(frusta[nv].planes, s[q], s[q + 1], s[q + 2], s[q + 3], d, 0)
        && sweeps(frusta, nv, s[q], s[q + 1], s[q + 2], s[q + 3], d, this.reach(w[1] * s[q] + w[5] * s[q + 1] + w[9] * s[q + 2] + w[13] + s[q + 3] * Math.sqrt(k0), dir)));
      const blocks = e.still >= 20, src = blocks ? e.chunks : e.sph, total = blocks ? Math.ceil(o.count / CHUNK) : o.count;
      if (blocks) {
        let same = !dirty && e.still > 20 && !(e.sort && e.eye.distanceToSquared(cams[0].position) > RESORT * RESORT);
        for (let b = 0; b < total; b++) { const s = seen(src, b * 4) ? 1 : 0; if (s !== e.shown[b]) { e.shown[b] = s; same = false; } }
        if (same) continue; // nada mudou: nem copia nem envia
      }
      const A = o.instanceMatrix.array, B = p.instanceMatrix.array, C = o.instanceColor?.array, D = p.instanceColor?.array;
      let n = 0;
      const put = (i) => {
        for (let k = 0, x = i * 16, y = n * 16; k < 16; k++) B[y + k] = A[x + k];
        if (C) { D[n * 3] = C[i * 3]; D[n * 3 + 1] = C[i * 3 + 1]; D[n * 3 + 2] = C[i * 3 + 2]; }
        n++;
      };
      const near = e.sort ? this.buckets() : null;
      if (near) e.eye.copy(cams[0].position);
      for (let b = 0; b < total; b++) {
        if (blocks ? !e.shown[b] : !seen(src, b * 4)) continue;
        for (let i = blocks ? b * CHUNK : b, end = blocks ? Math.min(o.count, i + CHUNK) : b + 1; i < end; i++) {
          if (near) near[bucket(w[0] * A[i * 16 + 12] + w[4] * A[i * 16 + 13] + w[8] * A[i * 16 + 14] + w[12] - e.eye.x, w[2] * A[i * 16 + 12] + w[6] * A[i * 16 + 13] + w[10] * A[i * 16 + 14] + w[14] - e.eye.z)].push(i);
          else put(i);
        }
      }
      if (near) for (const list of near) for (const i of list) put(i);
      p.count = n;
      p.visible = n > 0;
      send(p.instanceMatrix, n * 16);
      if (C) send(p.instanceColor, n * 3);
    }
  }
}

function send(attr, n) {
  attr.clearUpdateRanges();
  if (!n) return;
  attr.addUpdateRange(0, n);
  attr.needsUpdate = true;
}

const bucket = (dx, dz) => Math.min(255, Math.sqrt(dx * dx + dz * dz) | 0);

/** Esfera (arrastada `len` na direcao `d`) contra os 6 planos: fora se as duas pontas estao atras do mesmo plano. */
function hits(planes, x, y, z, r, d, len) {
  for (let i = 0; i < 6; i++) {
    const { normal: v, constant } = planes[i];
    if (v.x * x + v.y * y + v.z * z + constant + Math.max(0, (v.x * d.x + v.y * d.y + v.z * d.z) * len) < -r) return false;
  }
  return true;
}

function sweeps(frusta, n, x, y, z, r, d, len) {
  for (let f = 0; f < n; f++) if (hits(frusta[f].planes, x, y, z, r, d, len)) return true;
  return false;
}

function inside(s, q, frusta, n) {
  const r = s[q + 3];
  if (r < 0) return false;
  const x = s[q], y = s[q + 1], z = s[q + 2];
  for (let f = 0; f < n; f++) {
    const pl = frusta[f].planes;
    let ok = true;
    for (let i = 0; i < 6; i++) { const { normal: v, constant } = pl[i]; if (v.x * x + v.y * y + v.z * z + constant < -r) { ok = false; break; } }
    if (ok) return true;
  }
  return false;
}
