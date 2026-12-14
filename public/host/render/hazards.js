// Visual dos perigos com hora marcada (sim/hazards.js): faixa de aviso pulsando sobre a área e o evento em si.
// Onda: no aviso o mar recua e a parede de água cresce ao largo; no ativo ela varre a praia até a frente da faixa e volta.
// Lava/pedras usam o mesmo aviso; os efeitos de cada um vêm de `kinds` (preenchido pelos módulos dos mapas).
import * as THREE from 'three';

const STEP = 2.5; // u entre amostras ao longo da pista

export function buildHazardsView(track, parent) {
  const list = track.def.hazards || [];
  const winds = track.def.dustDevils || [];
  if (!list.length && !winds.length) return null;
  const T = track.terrain;
  const gy = (x, z) => (T ? Math.max(T.heightAt(x, z), -26) : 0);
  const group = new THREE.Group();
  parent.add(group);
  const L = track.length;
  const views = list.map((h) => {
    const s0 = h.from * L, len = ((((h.to - h.from) % 1) + 1) % 1) * L;
    const n = Math.max(2, Math.ceil(len / STEP) + 1);
    const pts = [];
    for (let k = 0; k < n; k++) pts.push(track.pointAt(s0 + (len * k) / (n - 1), {}));
    const [d0, d1] = h.d || [-track.halfWidth, track.halfWidth];
    // faixa de aviso: tiras transversais que pulsam
    const warnGeo = ribbon(pts, () => [d0, d1], (x, z) => Math.max(gy(x, z), track.elevAt(s0)), 0.25);
    const warnMat = new THREE.MeshBasicMaterial({ color: h.kind === 'wave' ? 0x5fd0ff : 0xff5a1f, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const warn = new THREE.Mesh(warnGeo, warnMat);
    warn.renderOrder = 2;
    group.add(warn);
    const v = { h, pts, d0, d1, warn, warnMat, n };
    if (h.kind === 'wave') Object.assign(v, waveMeshes(group, n));
    if (h.kind === 'rock') Object.assign(v, rockMeshes(group, h.stones ?? 4));
    return v;
  });
  const windViews = winds.map(() => windMeshes(group));

  function update(game, t) {
    const hz = game?.hazards?.list;
    if (hz) for (let i = 0; i < views.length; i++) {
      const v = views[i], h = hz[i];
      if (!h) continue;
      const pulse = 0.5 + 0.5 * Math.sin(t * 14);
      v.warnMat.opacity = h.phase === 'warn' ? 0.18 + 0.3 * pulse : h.phase === 'active' ? 0.12 : 0;
      v.warn.visible = v.warnMat.opacity > 0;
      if (v.wave) waveUpdate(v, h, (x, z) => Math.max(gy(x, z), -1.2), t);
      if (v.stones) rockUpdate(v, h, t);
    }
    const ws = game?.hazards?.winds;
    if (ws) for (let i = 0; i < windViews.length; i++) {
      const w = ws[i], vw = windViews[i];
      if (!w || !vw) continue;
      vw.funnel.position.set(w.x, w.y, w.z);
      vw.funnel.rotation.y = t * 7.5 + i;
      vw.funnel.scale.setScalar(w.r / 9);
    }
  }
  return { group, update };
}

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), SC = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

function rockMeshes(group, count) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xa24824, roughness: 0.92, flatShading: true });
  const stones = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0).scale(1.12, 0.92, 1.05), mat, count);
  stones.castShadow = true; stones.frustumCulled = false;
  const pebbles = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.32, 0), mat, count * 3);
  pebbles.frustumCulled = false;
  for (let i = 0; i < count; i++) stones.setMatrixAt(i, ZERO);
  for (let i = 0; i < count * 3; i++) pebbles.setMatrixAt(i, ZERO);
  group.add(stones, pebbles);
  return { stones, pebbles, stoneCount: count };
}

function rockUpdate(v, h, t) {
  const rollDir = Math.sign(h.d1 - h.d0) || 1;
  // aviso: pedrinhas saltando da parede do desfiladeiro
  if (h.phase === 'warn') {
    for (let i = 0; i < v.stoneCount * 3; i++) {
      const st = h.stones[i % h.stones.length];
      if (!st) continue;
      const u = (h.k * 2.4 + i * 0.23) % 1;
      const lat = st.dStart + rollDir * u * 5.5;
      const x = st.cx + st.nx * lat, z = st.cz + st.nz * lat;
      const y = st.y + (1 - u) * 6.5 + Math.abs(Math.sin(u * Math.PI * 3)) * 1.4;
      E.set(t * 6 + i, i, t * 4); Q.setFromEuler(E);
      v.pebbles.setMatrixAt(i, M4.compose(P.set(x, y, z), Q, SC.setScalar(0.7 + (i % 3) * 0.35)));
    }
    v.pebbles.instanceMatrix.needsUpdate = true;
  } else {
    for (let i = 0; i < v.stoneCount * 3; i++) v.pebbles.setMatrixAt(i, ZERO);
    v.pebbles.instanceMatrix.needsUpdate = true;
  }

  // pedregulhos rolando na fase ativa e permanecendo como obstaculos ate o fim da rodada
  const f = h.phase === 'active' ? Math.min(1, h.k * 1.4) : 1;
  for (let i = 0; i < v.stones.count; i++) {
    const st = h.stones[i];
    if (!st) { v.stones.setMatrixAt(i, ZERO); continue; }
    if (st.placed && st.active) {
      E.set(st.dRest * 0.7, i * 1.3, 0); Q.setFromEuler(E);
      v.stones.setMatrixAt(i, M4.compose(P.set(st.x, st.y + st.r * 0.62, st.z), Q, SC.setScalar(st.r)));
    } else if (h.phase === 'active') {
      const lat = st.dStart + (st.dRest - st.dStart) * f;
      const x = st.cx + st.nx * lat, z = st.cz + st.nz * lat;
      const drop = Math.max(0, 1 - f * 2.2) * 5;
      const bounce = Math.abs(Math.sin(f * Math.PI * 2.5)) * (1 - f) * 1.6;
      E.set(t * 5 * rollDir, i * 1.3, t * 3.5); Q.setFromEuler(E);
      v.stones.setMatrixAt(i, M4.compose(P.set(x, st.y + st.r * 0.62 + drop + bounce, z), Q, SC.setScalar(st.r)));
    } else {
      v.stones.setMatrixAt(i, ZERO);
    }
  }
  v.stones.instanceMatrix.needsUpdate = true;
}

function windMeshes(group) {
  const funnel = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xe3a872, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(8.5, 19, 14, 1, true).rotateX(Math.PI).translate(0, 9.5, 0), mat);
  funnel.add(cone);
  for (let k = 0; k < 4; k++) {
    const r = 2.4 + k * 1.8, y = 1.8 + k * 4.2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.35, 5, 16).rotateX(Math.PI / 2), mat);
    ring.position.set(Math.cos(k * 1.7) * 0.4, y, Math.sin(k * 1.7) * 0.4);
    funnel.add(ring);
  }
  group.add(funnel);
  return { funnel };
}

/** Faixa plana sobre o chão entre os deslocamentos laterais dados por `span(k)`. */
function ribbon(pts, span, gy, lift) {
  const pos = [], idx = [];
  pts.forEach((p, k) => {
    const [a0, b0] = span(k);
    const a = Math.min(a0, b0), b = Math.max(a0, b0);
    for (const d of [a, b]) { const x = p.x + p.nx * d, z = p.z + p.nz * d; pos.push(x, gy(x, z) + lift, z); }
    if (k) idx.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k - 1, 2 * k + 1, 2 * k);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// parede de água: 5 vértices por amostra (pé de trás, costas, crista, lábio, pé da frente) + espuma na crista
const PROFILE = [[-9, 0], [-5, 0.55], [-1.6, 1], [0.6, 0.86], [1.2, 0.05]];
function waveMeshes(group, n) {
  const mk = (cols) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * cols * 3), 3));
    const idx = [];
    for (let k = 1; k < n; k++) for (let c = 1; c < cols; c++) {
      const a = (k - 1) * cols + c - 1, b = k * cols + c - 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    g.setIndex(idx);
    return g;
  };
  const water = new THREE.Mesh(mk(PROFILE.length), new THREE.MeshStandardMaterial({ color: 0x2b8fc4, transparent: true, opacity: 0.88, roughness: 0.15, metalness: 0.1, side: THREE.DoubleSide }));
  const foam = new THREE.Mesh(mk(3), new THREE.MeshStandardMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.95, roughness: 0.6, side: THREE.DoubleSide }));
  // lamina de agua que inunda a praia do mar ate a crista
  const flood = new THREE.Mesh(mk(4), new THREE.MeshStandardMaterial({ color: 0x3fb2d8, transparent: true, opacity: 0.78, roughness: 0.08, metalness: 0.15, side: THREE.DoubleSide, depthWrite: false }));
  for (const m of [water, foam, flood]) { m.frustumCulled = false; m.visible = false; group.add(m); }
  return { wave: water, foam, flood };
}

function waveUpdate(v, h, gy, t) {
  // frente lateral e altura: cresce ao largo no aviso, varre no ativo e some ao voltar
  const sea = v.d0 - 14 * Math.sign(v.d1 - v.d0 || -1);
  let front, height;
  if (h.phase === 'warn') { front = sea + (v.d0 - sea) * h.k * 0.6; height = 1 + 5.5 * h.k; }
  else if (h.phase === 'active') {
    const f = Math.sin(Math.PI * Math.min(1, h.k));
    front = v.d0 + (v.d1 - v.d0) * f;
    height = h.k < 0.5 ? 6.5 - 2.5 * h.k : Math.max(0.3, 5.25 * (1 - h.k) * 2 - 0.2);
  } else { v.wave.visible = v.foam.visible = v.flood.visible = false; return; }
  v.wave.visible = v.foam.visible = v.flood.visible = true;
  v.flood.material.opacity = h.phase === 'active' ? 0.78 * Math.min(1, (1 - h.k) * 3) : 0.5;
  const dir = Math.sign(v.d1 - v.d0) || 1; // a onda anda nesse sentido
  const wp = v.wave.geometry.getAttribute('position'), fp = v.foam.geometry.getAttribute('position'), lp = v.flood.geometry.getAttribute('position');
  const C = PROFILE.length;
  v.pts.forEach((p, k) => {
    const endU = Math.min(1, Math.min(k, v.n - 1 - k) / Math.max(2, v.n * 0.14));
    const endFade = endU * endU * (3 - 2 * endU);
    const wob = Math.sin(k * 0.55 + t * 3) * 0.8 + Math.sin(k * 0.21 - t * 1.7) * 1.4;
    const hk = height * endFade * (0.85 + 0.15 * Math.sin(k * 0.4 + t * 2));
    for (let c = 0; c < C; c++) {
      const [o, yk] = PROFILE[c];
      const d = front + wob + o * dir * (0.6 + height / 10);
      const x = p.x + p.nx * d, z = p.z + p.nz * d;
      wp.setXYZ(k * C + c, x, Math.max(gy(x, z), -1) + 0.2 + yk * hk, z);
    }
    for (let c = 0; c < 4; c++) { // do mar (atras) ate o pe de tras da parede
      const d = sea - 10 * dir + (front + wob - 8 * dir - (sea - 10 * dir)) * (c / 3);
      const x = p.x + p.nx * d, z = p.z + p.nz * d;
      lp.setXYZ(k * 4 + c, x, Math.max(gy(x, z), -1) + 0.35 + Math.sin(k * 0.8 + c + t * 4) * 0.12, z);
    }
    for (let c = 0; c < 3; c++) {
      const d = front + wob + (-2.4 + c * 1.6) * dir;
      const x = p.x + p.nx * d, z = p.z + p.nz * d;
      fp.setXYZ(k * 3 + c, x, Math.max(gy(x, z), -1) + 0.25 + hk * (c === 1 ? 1.08 : c === 0 ? 0.82 : 0.7), z);
    }
  });
  wp.needsUpdate = fp.needsUpdate = lp.needsUpdate = true;
  v.flood.geometry.computeVertexNormals();
  v.wave.geometry.computeVertexNormals();
  v.foam.geometry.computeVertexNormals();
}
