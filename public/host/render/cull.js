// Desenha so o que a camera ou a sombra enxergam, sem mudar a imagem. O mundo guarda malhas da pista inteira (publico,
// cercas, bichos, relevo); cada uma ganha uma malha-espelho filha, que e a unica desenhada:
//  - instancias: o espelho recebe a cada quadro apenas as visiveis (a original segue sendo escrita por quem a anima);
//  - sombra: so projeta quem tem a sombra (o objeto arrastado na direcao do sol ate o ponto mais baixo do chao) no quadro;
//  - plantas recortadas (alphaTest): da mais perto para a mais longe, para a placa descartar o que ficou escondido;
//  - versoes de longe (`userData.farGeos` = [[geometria, distancia], ...], ate 2, mesma forma com menos triangulos): os blocos
//    alem de cada distancia vao para outro espelho;
//  - malha unica grande (relevo): vira pedacos que dividem os mesmos vertices, e o Three descarta os de fora do quadro.
// A original fica na camada HIDDEN: ninguem a desenha, mas `visible` e a matriz dela continuam valendo para o espelho.
import * as THREE from 'three';
import { dedupe } from './tiles.js';

const HIDDEN = 31;
const CHUNK = 16; // instancias paradas sao testadas em blocos de vizinhas
const RESORT = 16; // u que a camera anda antes de reordenar as plantas
// A lista de objetos parados vale ate a camera andar `move` u ou girar `turn`; `pad` cobre a diferenca (ate 400 u de
// distancia). Folga maior = refazer menos listas = menos processador, em troca de alguns objetos a mais fora do quadro.
const HOLD = { move: 16, turn: 0.04, pad: 32 };
const GROUPS = 4; // as malhas se revezam: cada grupo refaz as listas em um quadro diferente
const PAD = 1.5; // folga (u) para shaders que balancam os vertices

const m4 = new THREE.Matrix4(), ZERO = new THREE.Vector3();

export class Culler {
  constructor(root) {
    this.inst = [];
    this.lod = !globalThis.__fullShadow; // tools/check-cull.js compara com a malha inteira
    this.parts = [];
    const found = [];
    root.updateMatrixWorld(true);
    root.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && !o.isSkinnedMesh && !o.morphTexture && !o.userData.noCull) found.push(o); });
    // setores parados com irmaos iguais entram mesmo leves: vao dividir um espelho (share)
    const keys = new Map();
    for (const o of found) if (o.isInstancedMesh) { const k = shareKey(o); if (k) keys.set(k, (keys.get(k) || 0) + 1); }
    this.multi = new Set(found.filter((o) => o.isInstancedMesh && keys.get(shareKey(o)) > 1));
    this.fields = []; // lavouras com malha unica de longe (farField.js)
    root.traverse((o) => { if (o.userData.pickFar) this.fields.push(o.userData.pickFar); });
    for (const o of found) if (o.isInstancedMesh) this.addInstanced(o); else this.addLarge(o);
    this.share();
    // demais malhas que fazem sombra (setores e pecas avulsas) e o ponto mais baixo onde uma sombra pode cair
    this.casters = [];
    this.sectors = this.inst.filter((e) => e.sort && e.o.boundingSphere).map((e) => ({ e, p: e.p, c: e.o.boundingSphere.center.clone().applyMatrix4(e.o.matrixWorld) }));
    this.floor = -2;
    this.age = 0;
    this.fresh = Array.from({ length: GROUPS }, () => ({ list: [], shade: false }));
    // quem divide espelho refaz a lista no mesmo quadro: o espelho e copiado e enviado a GPU inteiro de cada vez
    let turn = 0;
    for (const e of this.inst) e.group = e.grp ? (e.grp.turn ??= turn++ % GROUPS) : turn++ % GROUPS;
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
    const multi = this.multi?.has(o);
    if (!multi && !o.userData.farGeos && (max < 8 || tris * max < 400)) return;
    for (const k in g.attributes) if (g.attributes[k].isInstancedBufferAttribute) return; // dado por instancia fora da matriz: nao da para reordenar
    if (o.frustumCulled) {
      o.computeBoundingSphere();
      if (!multi && !o.userData.farGeos && o.boundingSphere.radius < 130 && tris * max < (o.material.alphaTest > 0 ? 3000 : 20000)) return; // ja e um setor leve: o Three o descarta inteiro
    }
    if (!g.boundingSphere) g.computeBoundingSphere();
    const p = new THREE.InstancedMesh(dedupe(g), o.material, max);
    p.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    p.instanceMatrix.array.set(o.instanceMatrix.array);
    p.count = o.count;
    if (o.instanceColor) this.addColor(o, p);
    this.attach(o, p);
    p.frustumCulled = false;
    if (o.userData.shadowGeo && o.castShadow) { p.castShadow = false; this.addSimple(o, max); }
    const fs = !this.lod ? [] : (o.userData.farGeos || []).map(([geo]) => {
      const f = this.farMirror(o, geo, max);
      if (o.instanceColor) this.addColor(o, f);
      this.attach(o, f);
      if (o.userData.shadowGeo) f.castShadow = false; // a sombra sai de fillSimple
      return f;
    });
    this.inst.push({ fs, sort: o.material.alphaTest > 0 && !o.material.transparent, eye: new THREE.Vector3(Infinity, 0, 0), o, p, sph: new Float32Array(max * 4), ver: -1, cver: -1, count: -1, still: 0, chunks: new Float32Array(Math.ceil(max / CHUNK) * 4), shown: new Uint8Array(Math.ceil(max / CHUNK)) });
  }

  farMirror(o, geo, max) {
    const f = new THREE.InstancedMesh(dedupe(geo), o.material, max);
    f.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    f.count = 0; f.visible = f.frustumCulled = false; f.near = 1e9;
    return f;
  }

  /** Sombra pela malha simples (`userData.shadowGeo`): um espelho so, que aparece no passe de sombra e junta todas as malhas que a usam. */
  addSimple(o, max) {
    const s = (this.simple ||= { q: null, max: 0, list: [], geo: o.userData.shadowGeo, dirty: true });
    s.list.push(o); s.max += max;
  }
  fillSimple() {
    const s = this.simple;
    if (!s?.dirty) return;
    s.dirty = false;
    if (!s.q) {
      const o = s.list[0], q = s.q = new THREE.InstancedMesh(s.geo, new THREE.MeshBasicMaterial(), s.max); // material simples: o das pessoas exige instanceColor, que este espelho nao tem
      q.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      q.castShadow = true; q.frustumCulled = q.matrixAutoUpdate = false; q.userData.mirror = true;
      q.count = 0; // na tela nao desenha nada
      o.parent.add(q);
    }
    let n = 0;
    for (const e of this.inst) if (e.o.userData.shadowGeo === s.geo && !e.hid && e.blocks !== undefined) n = this.place(e, s.q, n, ZERO, 2, 2);
    shadowCount(s.q, n);
    s.q.visible = n > 0;
    send(s.q.instanceMatrix, n * 16);
  }

  addColor(o, p) {
    p.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(o.instanceColor.array), 3);
    p.instanceColor.setUsage(THREE.DynamicDrawUsage);
  }

  attach(o, p) {
    p.castShadow = o.castShadow; p.receiveShadow = o.receiveShadow; p.renderOrder = o.renderOrder;
    p.customDepthMaterial = o.customDepthMaterial; // sombra com o mesmo shader (bichos de render/animals.js mexem as patas)
    p.matrixAutoUpdate = false;
    p.userData.mirror = true;
    o.layers.set(HIDDEN);
    o.add(p);
  }

  addLarge(o) {
    const g = o.geometry, pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count;
    if (!o.frustumCulled || n < 24000 || g.groups.length || g.drawRange.count !== Infinity) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (g.boundingSphere.radius < 120) return;
    const size = Math.max(160, g.boundingSphere.radius / 4), cells = new Map();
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

  /** Pre-calcula esferas e blocos de todas as malhas instanciadas durante o carregamento (evita engasgo nos primeiros 20 quadros). */
  prewarm() {
    for (const e of this.inst) {
      e.still = 20;
      this.measure(e);
      e.ver = e.o.instanceMatrix.version;
      e.count = e.o.count;
    }
  }

  /** Liga o castShadow so das malhas avulsas no volume da luz cuja sombra cai em alguma camera. */
  shadowOnScreen(cams, sun, dir, sunFr) {
    const fr = this.camFr || (this.camFr = []);
    while (fr.length < cams.length) fr.push(new THREE.Frustum());
    cams.forEach((c, i) => fr[i].setFromProjectionMatrix(m4.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)));
    for (const { o, s } of this.casters) {
      let bs = o.boundingSphere || o.geometry.boundingSphere;
      if (!bs) { if (o.isInstancedMesh) o.computeBoundingSphere(); else o.geometry.computeBoundingSphere(); bs = o.boundingSphere || o.geometry.boundingSphere; if (!bs) continue; }
      s.copy(bs).applyMatrix4(o.matrixWorld);
      const rPad = s.radius + HOLD.pad, reach = this.reach(s.center.y + rPad, dir);
      if (sunFr && !hits(sunFr.planes, s.center.x, s.center.y, s.center.z, rPad, dir, reach)) { o.castShadow = false; continue; }
      o.castShadow = sweeps(fr, cams.length, s.center.x, s.center.y, s.center.z, rPad, dir, reach);
    }
  }

  /** As cameras quase nao mudaram desde a ultima lista? (senao, guarda a posicao nova) */
  held(g, cams, shade, k) {
    const L = g.list, move = HOLD.move * k, turn = HOLD.turn * k;
    let ok = L.length === cams.length && (g.shade || !shade);
    for (let i = 0; ok && i < cams.length; i++) {
      const c = cams[i], l = L[i], p = c.projectionMatrix.elements;
      ok = l.pos.distanceToSquared(c.position) < move * move && l.quat.angleTo(c.quaternion) < turn && l.x === p[0] && l.y === p[5] && l.z === p[10];
    }
    if (ok) return true;
    g.shade = shade;
    g.list = cams.map((c) => ({ pos: c.position.clone(), quat: c.quaternion.clone(), x: c.projectionMatrix.elements[0], y: c.projectionMatrix.elements[5], z: c.projectionMatrix.elements[10] }));
    return false;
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

  /**
   * Distancia de desenho (1.2): `this.limit = { far, px }` vem do scene.js a cada quadro. Uma instancia (ou bloco) sai
   * da lista quando, para todas as cameras, passou do fim da nevoa (so material com nevoa: o resto ja tem a cor do ceu)
   * ficando rente ao horizonte (topo ate 0,6 grau acima da camera), ou o raio dela na tela ficou abaixo de meio pixel (`px` = distancia focal em pixels / 0,5). Tudo no espaco da malha.
   * `userData.reach` (u) encurta o alcance de uma malha de objetos miudos. `userData.noFar` desliga para uma malha. Devolve null quando nao ha corte.
   */
  reachFor(o, cams, w, k0) {
    const lim = this.limit;
    if (!lim || o.userData.noFar) return null;
    const f = this.farTmp || (this.farTmp = { eyes: [], n: 0, fog: Infinity, px: 0 }), sc = Math.sqrt(k0);
    m4.copy(o.matrixWorld).invert();
    while (f.eyes.length < cams.length) f.eyes.push(new THREE.Vector3());
    cams.forEach((c, i) => f.eyes[i].copy(c.position).applyMatrix4(m4));
    f.n = cams.length;
    f.fog = o.material.fog !== false && lim.far ? lim.far / sc : Infinity;
    f.px = lim.px;
    f.max = o.userData.reach ? o.userData.reach / sc : Infinity;
    return f;
  }

  /**
   * 1.2.3: setores parados iguais (mesma geometria, material, sombra, pai e matriz; ver tileInstances) dividem um espelho
   * so, que recebe as instancias visiveis de todos: uma chamada de desenho (e de sombra) no lugar de uma por setor. O
   * corte continua por bloco de 16 vizinhas dentro de cada setor, como antes. Malha que anda (frustumCulled false ou
   * matriz automatica) fica com o espelho proprio.
   */
  share() {
    const groups = new Map();
    for (const e of this.inst) {
      const o = e.o;
      const k = shareKey(o);
      if (!k) continue;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(e);
    }
    this.shared = [];
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const o = list[0].o, max = list.reduce((a, e) => a + e.o.instanceMatrix.count, 0);
      const p = new THREE.InstancedMesh(dedupe(o.geometry), o.material, max);
      p.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (o.instanceColor) { p.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); p.instanceColor.setUsage(THREE.DynamicDrawUsage); }
      p.count = 0; p.visible = false;
      p.castShadow = o.castShadow; p.receiveShadow = o.receiveShadow; p.renderOrder = o.renderOrder;
      p.customDepthMaterial = o.customDepthMaterial;
      p.matrixAutoUpdate = false; p.matrix.copy(o.matrix); p.matrixWorldNeedsUpdate = true;
      p.frustumCulled = false; p.userData.mirror = true;
      o.parent.add(p);
      const g = { p, list, dirty: true };
      g.fs = list[0].fs.map((_, i) => {
        const f = this.farMirror(o, o.userData.farGeos[i][0], max);
        if (o.instanceColor) this.addColor({ instanceColor: p.instanceColor }, f);
        this.attach(o, f); f.matrix.copy(o.matrix); f.matrixWorldNeedsUpdate = true; o.parent.add(f);
        return f;
      });
      for (const e of list) { for (const q of [e.p, ...e.fs]) q.removeFromParent(); e.p = p; e.fs = g.fs; e.grp = g; }
      this.shared.push(g);
    }
  }

  /** `cams`: cameras deste quadro (matrizes prontas); `sun`: camera da sombra, ou null quando ela nao e redesenhada. */
  update(cams, sun) {
    for (const pick of this.fields) pick(cams);
    // setores do mesmo material tambem saem do mais perto para o mais longe (ver setOpaqueSort em scene.js)
    for (const s of this.sectors) s.p.near = Infinity;
    for (const s of this.sectors) { s.e.d = s.c.distanceToSquared(cams[0].position); s.p.near = Math.min(s.p.near, s.e.d); }
    for (const { o, p } of this.parts) {
      if (p.material !== o.material) p.material = o.material;
      if (o.userData.ownShadow) p.castShadow = o.castShadow;
    }
    const dir = this.dir || (this.dir = new THREE.Vector3()), shade = !!sun;
    if (sun) {
      sun.getWorldDirection(dir);
    }
    const views = this.views || (this.views = []), nViews = cams.length + (sun ? 1 : 0);
    while (views.length < nViews) views.push(new THREE.Matrix4());
    for (let i = 0; i < cams.length; i++) views[i].multiplyMatrices(cams[i].projectionMatrix, cams[i].matrixWorldInverse);
    if (sun) views[cams.length].multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse);
    const held = this.fresh.map((g, i) => this.held(g, cams, shade, 1 - i * 0.12));
    // com a camera quase parada basta rever as sombras a cada 5 quadros (algum objeto pode estar andando)
    const sunFr = sun ? (this.sunFr || (this.sunFr = new THREE.Frustum())).setFromProjectionMatrix(views[cams.length]) : null;
    if (sun && (!held[0] || ++this.age >= 5)) { this.age = 0; this.shadowOnScreen(cams, sun, dir, sunFr); }
    const frusta = this.frusta || (this.frusta = []), d = this.ld || (this.ld = new THREE.Vector3());
    while (frusta.length < nViews) frusta.push(new THREE.Frustum());
    let far0 = null, last = null, lastCast = false; // setores seguidos do mesmo espelho estao no mesmo lugar: reaproveitam as contas
    for (const e of this.inst) {
      const { o, p, fs, grp } = e;
      if (p.material !== o.material) p.material = o.material;
      for (const f of fs) if (f.material !== o.material) f.material = o.material;
      if (!o.visible) { if (!e.hid && o.userData.shadowGeo && this.simple) this.simple.dirty = true; e.stale = true; if (grp && !e.hid) grp.dirty = true; e.hid = true; continue; }
      if (e.hid) { e.hid = false; if (grp) grp.dirty = true; }
      if (o.instanceColor && !p.instanceColor) {
        if (!grp) this.addColor(o, p);
        else { p.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(p.instanceMatrix.count * 3).fill(1), 3); p.instanceColor.setUsage(THREE.DynamicDrawUsage); grp.dirty = true; }
        for (const f of fs) if (!f.instanceColor) this.addColor({ instanceColor: p.instanceColor }, f);
      }
      const cver = o.instanceColor ? o.instanceColor.version : 0;
      const moved = e.ver !== o.instanceMatrix.version || e.count !== o.count, dirty = moved || e.cver !== cver;
      if (moved && !(o.userData.tilt && e.still >= 20 && e.count === o.count)) {
        e.still = o.userData.tilt ? 20 : 0; // plantas nao saem do lugar: ja comecam testadas por blocos
        this.measure(e);
        e.ver = o.instanceMatrix.version; e.count = o.count;
      } else if (++e.still === 20) this.measure(e); // parou de mexer: passa a testar por blocos
      e.ver = o.instanceMatrix.version;
      const tilted = o.userData.tilted;
      if (held[e.group] && !e.stale && e.still > 20) {
        if (!dirty) continue;
        if (e.slot && tilted?.length && e.cver === cver && !(grp && grp.dirty)) { // so plantas tombaram: troca a matriz delas no lugar
          for (const i of tilted) {
            const first = e.slot[i / CHUNK | 0];
            if (first < 0) continue;
            const at = (first + i % CHUNK) * 16;
            const M = mirrorOf(e, e.shown[i / CHUNK | 0]).instanceMatrix;
            M.array.set(o.instanceMatrix.array.subarray(i * 16, i * 16 + 16), at);
            M.addUpdateRange(at, 16);
            M.needsUpdate = true;
          }
          tilted.length = 0;
          continue;
        }
      }
      if (tilted) tilted.length = 0;
      e.stale = false; e.cver = cver;
      const nv = cams.length, cast = shade && o.castShadow;

      const again = grp && grp === last && cast === lastCast;
      last = grp; lastCast = cast;
      if (!again) for (let i = 0; i < nv + (cast ? 1 : 0); i++) frusta[i].setFromProjectionMatrix(m4.multiplyMatrices(views[i], o.matrixWorld));
      // direcao do sol e altura do chao no espaco da malha
      const w = o.matrixWorld.elements, k0 = w[0] * w[0] + w[1] * w[1] + w[2] * w[2] || 1;
      d.set((dir.x * w[0] + dir.y * w[1] + dir.z * w[2]) / k0, (dir.x * w[4] + dir.y * w[5] + dir.z * w[6]) / k0, (dir.x * w[8] + dir.y * w[9] + dir.z * w[10]) / k0);
      if (!again) far0 = this.reachFor(o, cams, w, k0);
      let far = far0;
      // setor de grupo: a distancia vale para o setor inteiro, como o farCut de scene.js fazia com ele antes de entrar no
      // Culler (bloco pequeno longe ficaria abaixo do horizonte e sumiria contra o ceu na camera de kart)
      if (far && grp && o.boundingSphere) {
        const bs = o.boundingSphere, t = this.secTmp || (this.secTmp = new Float32Array(4));
        t[0] = bs.center.x; t[1] = bs.center.y; t[2] = bs.center.z; t[3] = bs.radius;
        if (farOk(t, 0, far)) far = null;
      }
      // 1 = a camera ve, 2 = a sombra cai na tela (as de sombra vao primeiro no espelho: o passe de sombra desenha so elas)
      // 4 e 8 = longe de todas as cameras: vai para o espelho da 1a ou da 2a versao de longe
      const lods = fs.length && far0 ? o.userData.farGeos : null, sc = Math.sqrt(k0), solo = !!o.userData.shadowGeo;
      const seen = (s, q) => {
        const v = look(s, q);
        if (!v || !lods) return v;
        for (let i = lods.length - 1; i >= 0; i--) if (beyond(s, q, far0, lods[i][1] / sc)) return v | (4 << i);
        return v;
      };
      const look = (s, q) => (inside(s, q, frusta, nv) && (!far || farOk(s, q, far)) ? 1 : 0) | (cast && s[q + 3] >= 0 && hits(frusta[nv].planes, s[q], s[q + 1], s[q + 2], s[q + 3], d, 0)
        && sweeps(frusta, nv, s[q], s[q + 1], s[q + 2], s[q + 3], d, this.reach(w[1] * s[q] + w[5] * s[q + 1] + w[9] * s[q + 2] + w[13] + s[q + 3] * Math.sqrt(k0), dir)) ? 2 : 0);
      const blocks = e.still >= 20;
      if (blocks) {
        const keep = e.still > 20 && !(e.sort && e.eye.distanceToSquared(cams[0].position) > RESORT * RESORT);
        let same = keep;
        for (let b = 0, total = Math.ceil(o.count / CHUNK); b < total; b++) { const v = seen(e.chunks, b * 4); if (v !== e.shown[b]) { e.shown[b] = v; same = false; } }
        if (same && !dirty) continue; // nada mudou: nem copia nem envia
        // mesmos blocos visiveis, so matrizes/cores novas (planta que tomba, bicho parado): reescreve no lugar de cada bloco
        if (same && grp && !grp.dirty && e.slotOk) { this.rewrite(e); continue; }
      } else {
        const vis = e.vis || (e.vis = new Uint8Array(o.instanceMatrix.count));
        for (let i = 0; i < o.count; i++) vis[i] = seen(e.sph, i * 4);
      }
      e.blocks = blocks;
      if (grp) { grp.dirty = true; continue; } // o espelho do grupo e refeito inteiro depois
      // com sombra propria (`shadowGeo`) o espelho so leva quem aparece na tela; quem faz sombra vai para fillSimple
      const k = solo ? 0 : this.place(e, p, 0, cams[0].position, 14, 2), n = this.place(e, p, k, cams[0].position, solo ? 13 : 15, 1);
      shadowCount(p, k);
      if (solo && this.simple) this.simple.dirty = true;
      p.count = n;
      p.visible = n > 0;
      send(p.instanceMatrix, n * 16);
      if (o.instanceColor) send(p.instanceColor, n * 3);
      fs.forEach((f, i) => this.fillFar(f, 4 << i, [e], cams[0].position));
    }
    this.fillSimple();
    // espelhos divididos: setores na ordem do mais perto (plantas recortadas) e as instancias visiveis de cada um
    for (const g of this.shared || []) {
      if (g.sort === undefined) g.sort = g.list[0].sort;
      if (!g.dirty) continue;
      g.dirty = false;
      const list = g.sort ? [...g.list].sort((a, b) => a.d - b.d) : g.list;
      let n = 0;
      for (const e of list) if (!e.hid && e.blocks !== undefined) n = this.place(e, g.p, n, cams[0].position, 14, 2);
      shadowCount(g.p, n);
      for (const e of list) if (!e.hid && e.blocks !== undefined) n = this.place(e, g.p, n, cams[0].position, 15, 1);
      g.p.count = n;
      g.p.visible = n > 0;
      send(g.p.instanceMatrix, n * 16);
      if (g.p.instanceColor) send(g.p.instanceColor, n * 3);
      g.fs.forEach((f, i) => this.fillFar(f, 4 << i, list, cams[0].position));
    }
  }

  /** Espelho de uma versao de longe: as instancias marcadas com `bit`, as de sombra primeiro. */
  fillFar(f, bit, list, eye) {
    let n = 0;
    for (const e of list) if (!e.hid && e.blocks !== undefined && !e.o.userData.shadowGeo) n = this.place(e, f, n, eye, 14, bit | 2);
    shadowCount(f, n);
    for (const e of list) if (!e.hid && e.blocks !== undefined) n = this.place(e, f, n, eye, e.o.userData.shadowGeo ? 13 : 15, bit | 1);
    f.count = n;
    f.visible = n > 0;
    send(f.instanceMatrix, n * 16);
    if (f.instanceColor) send(f.instanceColor, n * 3);
  }

  /** Reescreve, na posicao que cada bloco visivel ja ocupa no espelho do grupo, as matrizes e cores atuais de `e`. */
  rewrite(e) {
    const o = e.o, A = o.instanceMatrix.array, C = o.instanceColor?.array;
    for (let b = 0; b < e.slot.length; b++) {
      const at = e.slot[b];
      if (at < 0) continue;
      const p = mirrorOf(e, e.shown[b]), B = p.instanceMatrix.array, D = p.instanceColor?.array;
      const from = b * CHUNK, to = Math.min(o.count, from + CHUNK);
      p.instanceMatrix.needsUpdate = true;
      B.set(A.subarray(from * 16, to * 16), at * 16);
      p.instanceMatrix.addUpdateRange(at * 16, (to - from) * 16);
      if (C && D) { D.set(C.subarray(from * 3, to * 3), at * 3); p.instanceColor.addUpdateRange(at * 3, (to - from) * 3); p.instanceColor.needsUpdate = true; }
    }
  }

  /** Copia para o espelho `p`, a partir da posicao `n`, as instancias de `e` com (marca & mask) === want (decididas em update). */
  place(e, p, n, eye, mask, want) {
    const o = e.o, blocks = e.blocks, w = o.matrixWorld.elements;
    const src = blocks ? e.chunks : e.sph, total = blocks ? Math.ceil(o.count / CHUNK) : o.count, show = blocks ? e.shown : e.vis;
    const A = o.instanceMatrix.array, B = p.instanceMatrix.array, C = o.instanceColor?.array, D = p.instanceColor?.array;
    const sort = e.sort;
    if (sort) e.eye.copy(eye);
    const slot = blocks && (o.userData.tilt || e.grp) ? (e.slot ||= new Int32Array(e.shown.length)) : null; // onde cada bloco comeca no espelho
    if (slot && want === 2) slot.fill(-1);
    e.slotOk = !!slot;
    const step = blocks ? CHUNK : 1, last = o.count;
    const ord = sort ? (this.ord ||= []) : null; // plantas recortadas: do mais perto para o mais longe (chave = distancia, bloco)
    if (ord) ord.length = 0;
    let run = -1; // inicio da sequencia de vizinhas visiveis ainda nao copiada
    for (let b = 0; b <= total; b++) {
      const on = b < total && (show[b] & mask) === want;
      if (on && ord) {
        const q = b * 4;
        ord.push(bucket(w[0] * src[q] + w[4] * src[q + 1] + w[8] * src[q + 2] + w[12] - e.eye.x, w[2] * src[q] + w[6] * src[q + 1] + w[10] * src[q + 2] + w[14] - e.eye.z) * 1048576 + b);
      } else if (on) {
        if (run < 0) run = b;
        if (slot) slot[b] = n + (b - run) * step;
      } else if (run >= 0) { // instancias da sequencia, de uma vez
        const from = run * step, to = Math.min(last, b * step);
        B.set(A.subarray(from * 16, to * 16), n * 16);
        if (C && D) D.set(C.subarray(from * 3, to * 3), n * 3); else if (D) D.fill(1, n * 3, (n + to - from) * 3);
        n += to - from; run = -1;
      }
    }
    if (ord && ord.length) {
      ord.sort((x, y) => x - y);
      for (const k of ord) {
        const bb = k % 1048576, from = bb * step, to = Math.min(last, from + step);
        if (slot) slot[bb] = n;
        B.set(A.subarray(from * 16, to * 16), n * 16);
        if (C && D) D.set(C.subarray(from * 3, to * 3), n * 3); else if (D) D.fill(1, n * 3, (n + to - from) * 3);
        n += to - from;
      }
    }
    return n;
  }
}

/** Chave de quem pode dividir espelho: setor parado (matriz fixa, testado pelo quadro), mesmo pai, geometria, material e sombra. */
function shareKey(o) {
  if (o.matrixAutoUpdate || !o.frustumCulled || !o.parent || o.userData.ownShadow || o.userData.noCull) return null;
  for (const k in o.geometry.attributes) if (o.geometry.attributes[k].isInstancedBufferAttribute) return null;
  return [o.parent.id, o.geometry.id, o.material.id, o.castShadow, o.receiveShadow, o.renderOrder, !!o.instanceColor, o.customDepthMaterial?.id, o.userData.farGeos?.map(([geo, d]) => geo.id + ':' + d).join('/'), !!o.userData.tilt, o.material.alphaTest > 0 && !o.material.transparent, ...o.matrix.elements].join();
}

/** O passe de sombra desenha so as primeiras `k` instancias do espelho (as que fazem sombra na tela). */
function shadowCount(p, k) {
  p.userData.shadowN = k;
  if (p.onBeforeShadow === THREE.Object3D.prototype.onBeforeShadow) {
    p.onBeforeShadow = () => { p.userData.full = p.count; p.count = p.userData.shadowN; };
    p.onAfterShadow = () => { p.count = p.userData.full; };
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

/** Perto o bastante de alguma camera (antes do fim da nevoa e com pelo menos meio pixel de raio)? */
function farOk(s, q, f) {
  const x = s[q], y = s[q + 1], z = s[q + 2], r = s[q + 3];
  for (let i = 0; i < f.n; i++) {
    const e = f.eyes[i], d = Math.sqrt((x - e.x) ** 2 + (y - e.y) ** 2 + (z - e.z) ** 2);
    // alem da nevoa so sai o que fica rente ao horizonte (topo ate ~0,6 grau acima do olho), onde o ceu tem a cor da nevoa;
    // um morro alto e enevoado continua desenhando a silhueta
    if ((d - r < f.fog || y + r - e.y > d * 0.01) && d < r * f.px && d - r < f.max) return true;
  }
  return false;
}

const mirrorOf = (e, v) => (v & 8 ? e.fs[1] : v & 4 ? e.fs[0] : e.p);

/** Longe de todas as cameras (a borda da esfera a mais de `min`)? */
function beyond(s, q, f, min) {
  for (let i = 0; i < f.n; i++) { const e = f.eyes[i]; if (Math.hypot(s[q] - e.x, s[q + 1] - e.y, s[q + 2] - e.z) - s[q + 3] < min) return false; }
  return true;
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
