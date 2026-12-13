// Visual dos perigos com hora marcada (sim/hazards.js): faixa de aviso pulsando sobre a área e o evento em si.
// Onda: no aviso o mar recua e a parede de água cresce ao largo; no ativo ela varre a praia até a frente da faixa e volta.
// Lava/pedras usam o mesmo aviso; os efeitos de cada um vêm de `kinds` (preenchido pelos módulos dos mapas).
import * as THREE from 'three';

const STEP = 2.5; // u entre amostras ao longo da pista

export function buildHazardsView(track, parent) {
  const list = track.def.hazards || [];
  if (!list.length) return null;
  const T = track.terrain;
  const gy = (x, z) => (T ? Math.max(T.heightAt(x, z), -1.2) : 0);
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
    const warnGeo = ribbon(pts, () => [d0, d1], gy, 0.25);
    const warnMat = new THREE.MeshBasicMaterial({ color: h.kind === 'wave' ? 0x5fd0ff : 0xff5a1f, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const warn = new THREE.Mesh(warnGeo, warnMat);
    warn.renderOrder = 2;
    group.add(warn);
    const v = { h, pts, d0, d1, warn, warnMat, n };
    if (h.kind === 'wave') Object.assign(v, waveMeshes(group, n));
    return v;
  });

  function update(game, t) {
    const hz = game?.hazards?.list;
    if (!hz) return;
    for (let i = 0; i < views.length; i++) {
      const v = views[i], h = hz[i];
      if (!h) continue;
      const pulse = 0.5 + 0.5 * Math.sin(t * 14);
      v.warnMat.opacity = h.phase === 'warn' ? 0.18 + 0.3 * pulse : h.phase === 'active' ? 0.12 : 0;
      v.warn.visible = v.warnMat.opacity > 0;
      if (v.wave) waveUpdate(v, h, gy, t);
    }
  }
  return { group, update };
}

/** Faixa plana sobre o chão entre os deslocamentos laterais dados por `span(k)`. */
function ribbon(pts, span, gy, lift) {
  const pos = [], idx = [];
  pts.forEach((p, k) => {
    const [a, b] = span(k);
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
