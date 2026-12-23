// Perigos sinalizados pelo cenário.
import { strip } from './sections.js';
import { makeLavaMaterial } from './volcano.js';
import * as THREE from 'three';
import { buildMoversView } from './movers.js';

const STEP = 2.5; // u entre amostras ao longo da pista

export function buildHazardsView(track, parent) {
  const list = track.def.hazards || [];
  const winds = track.def.dustDevils || [];
  const geysers = track.def.geysers || [];
  if (!list.length && !winds.length && !geysers.length && !(track.def.movers || []).length) return null;
  const T = track.terrain;
  const gy = (x, z) => (T ? Math.max(T.heightAt(x, z), -26) : 0);
  const group = new THREE.Group();
  parent.add(group);
  const L = track.length;
  const views = list.map((h) => {
    const s0 = h.from * L, len = ((((h.to - h.from) % 1) + 1) % 1) * L;
    const n = Math.max(2, Math.ceil(len / STEP) + 1);
    const pts = [];
    for (let k = 0; k < n; k++) {
      const sk = s0 + (len * k) / (n - 1);
      const pt = track.pointAt(sk, {});
      pt.y = track.elevAt(sk);
      pts.push(pt);
    }
    const [d0, d1] = h.d || [-track.halfWidth, track.halfWidth];
    // sem faixa pintada no chao: o aviso vem do proprio cenario (mar recuando, canal de lava brilhando, poeira, ronco)
    const v = { h, pts, d0, d1, n };
    if (h.kind === 'ice') {
      v.hole = strip(track, h.from, h.to, d0, d1, 0.22, new THREE.MeshBasicMaterial({ color: 0x07587c, side: THREE.DoubleSide }));
      const vertices = [];
      for (let i = 0; i < 9; i++) {
        let previous;
        for (let j = 0; j <= 8; j++) {
          const s = s0 + len * ((i + 0.5 + 0.28 * Math.sin(j * 47 + i)) / 9);
          const p = track.pointAt(s), d = d0 + (d1 - d0) * j / 8;
          const point = [p.x + p.nx * d, track.elevAt(s) + 0.26, p.z + p.nz * d];
          if (previous) vertices.push(...previous, ...point);
          previous = point;
        }
      }
      const cracks = new THREE.BufferGeometry();
      cracks.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      v.cracks = new THREE.LineSegments(cracks, new THREE.LineBasicMaterial({ color: 0x11465f }));
      v.hole.visible = false;
      group.add(v.hole, v.cracks);
    }
    if (h.kind === 'wave') Object.assign(v, waveMeshes(group, n));
    if (h.kind === 'rock') Object.assign(v, rockMeshes(group, h.stones ?? 4));
    if (h.kind === 'lava') Object.assign(v, lavaMeshes(group, h, v, gy, n));
    if (h.kind === 'herd' || h.kind === 'avalanche') Object.assign(v, herdMeshes(group, h));
    return v;
  });
  const windViews = winds.map(() => windMeshes(group));
  const geyserViews = geysers.map(() => geyserMeshes(group));

  const moversView = buildMoversView(track, group); // manada, trem, pinguins... sempre andando (render/movers.js)

  function update(game, t, fx) {
    moversView?.update(game, t, fx);
    const hz = game?.hazards?.list;
    if (hz) for (let i = 0; i < views.length; i++) {
      const v = views[i], h = hz[i];
      if (!h) continue;
      if (v.hole) {
        v.hole.visible = h.phase === 'active';
        v.cracks.visible = !v.hole.visible;
        v.cracks.geometry.setDrawRange(0, h.phase === 'warn' ? 144 : 48);
      }
      if (v.wave) waveUpdate(v, h, (x, z) => Math.max(gy(x, z), -1.2), t);
      if (v.stones) rockUpdate(v, h, t);
      if (v.lava) lavaUpdate(v, h, gy, t);
      if (v.herd) herdUpdate(v, h, track, gy, t);
    }
    const ws = game?.hazards?.winds;
    if (ws) for (let i = 0; i < windViews.length; i++) {
      const w = ws[i], vw = windViews[i];
      if (!w || !vw) continue;
      windUpdate(vw, w, t, Math.min(0.05, Math.max(0, t - (vw.t0 ?? t))), fx, i);
      vw.t0 = t;
    }
    const gs = game?.hazards?.geysers;
    if (gs) for (let i = 0; i < geyserViews.length; i++) if (gs[i]) geyserUpdate(geyserViews[i], gs[i], t);
  }
  const trainCrossings = (id) => moversView?.views[id]?.crossings || [];
  return { group, update, trainCrossings };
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

// ---- manada de cavalos selvagens / avalanche (sim: faixa [lo, hi] atravessando a pista)
const HERD_N = 26;
function herdMeshes(group, def) {
  const snow = def.kind === 'avalanche';
  let geo;
  if (snow) geo = new THREE.DodecahedronGeometry(1.6, 0);
  else {
    const parts = [
      new THREE.BoxGeometry(2.0, 0.85, 0.72).translate(0, 1.25, 0),
      new THREE.BoxGeometry(0.45, 0.95, 0.42).rotateZ(-0.45).translate(1.05, 1.75, 0),
      new THREE.BoxGeometry(0.7, 0.38, 0.36).rotateZ(0.2).translate(1.38, 2.1, 0),
      new THREE.BoxGeometry(0.14, 0.8, 0.3).translate(-1.02, 1.3, 0),
      ...[[-0.7, 0.24], [-0.7, -0.24], [0.7, 0.24], [0.7, -0.24]].map(([x, z]) => new THREE.BoxGeometry(0.16, 0.9, 0.16).translate(x, 0.45, z)),
    ];
    geo = mergeGeo(parts);
  }
  const mat = snow ? new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.9, flatShading: true }) : new THREE.MeshStandardMaterial({ roughness: 0.7 });
  const herd = new THREE.InstancedMesh(geo, mat, HERD_N);
  herd.castShadow = true; herd.frustumCulled = false;
  const col = new THREE.Color();
  const pal = [0x7c4322, 0x3b2316, 0xc49556, 0x5c3018, 0x9b572d, 0xe8e2d8, 0x2a2a2a, 0xa8763e];
  if (!snow) for (let i = 0; i < HERD_N; i++) herd.setColorAt(i, col.setHex(pal[i % pal.length]));
  const dust = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), new THREE.MeshBasicMaterial({ color: snow ? 0xffffff : 0xd9b48a, transparent: true, opacity: 0.35, depthWrite: false }), 10);
  dust.frustumCulled = false;
  for (let i = 0; i < HERD_N; i++) herd.setMatrixAt(i, ZERO);
  for (let i = 0; i < 10; i++) dust.setMatrixAt(i, ZERO);
  group.add(herd, dust);
  const rnd = Array.from({ length: HERD_N }, (_, i) => [((i * 0.6180339) % 1), ((i * 0.7548776) % 1), 0.85 + ((i * 0.5698) % 1) * 0.4]);
  return { herd, dust, rnd, snow };
}
function mergeGeo(list) {
  let n = 0;
  for (const g of list) n += (g.index ? g.toNonIndexed() : g).getAttribute('position').count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (let g of list) {
    g = g.index ? g.toNonIndexed() : g;
    pos.set(g.getAttribute('position').array, o * 3); nor.set(g.getAttribute('normal').array, o * 3);
    o += g.getAttribute('position').count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}
function herdUpdate(v, h, track, gy, t) {
  const sg = Math.sign(v.d1 - v.d0) || 1;
  const L = v.pts.length;
  if (h.phase === 'idle') {
    for (let i = 0; i < HERD_N; i++) v.herd.setMatrixAt(i, ZERO);
    for (let i = 0; i < 10; i++) v.dust.setMatrixAt(i, ZERO);
  } else {
    // aviso: poeira (ou neve) levantando do lado de onde vem; ativo: a manada cruza a faixa
    const front = h.phase === 'active' ? h.d0 + (h.d1 - h.d0) * Math.min(1, h.k) : h.d0 - sg * (14 - h.k * 10);
    for (let i = 0; i < HERD_N; i++) {
      const [a, b, sc] = v.rnd[i];
      const pt = v.pts[Math.min(L - 1, Math.floor(a * L))];
      const lat = front - sg * b * (v.snow ? 11 : 14);
      const x = pt.x + pt.nx * lat, z = pt.z + pt.nz * lat;
      const y = Math.max(gy(x, z), pt.y) + (v.snow ? 0.8 : Math.abs(Math.sin(t * 12 + i * 1.7)) * 0.45);
      if (v.snow) E.set(t * 3 + i, i, t * 2); else E.set(0, Math.atan2(-(pt.nz * sg), pt.nx * sg), Math.sin(t * 12 + i) * 0.1);
      Q.setFromEuler(E);
      v.herd.setMatrixAt(i, h.phase === 'warn' && !v.snow ? ZERO : M4.compose(P.set(x, y, z), Q, SC.setScalar(sc * (v.snow ? 1.4 : 1.65))));
    }
    for (let i = 0; i < 10; i++) {
      const pt = v.pts[Math.min(L - 1, Math.floor((i / 10 + 0.05) * L))];
      const lat = front - sg * 4;
      const x = pt.x + pt.nx * lat, z = pt.z + pt.nz * lat;
      const s = 3 + Math.sin(t * 5 + i) * 0.8 + (h.phase === 'active' ? 2 : 0);
      v.dust.setMatrixAt(i, M4.compose(P.set(x, Math.max(gy(x, z), pt.y) + s * 0.5, z), Q.identity(), SC.set(s, s * 0.7, s)));
    }
  }
  v.herd.instanceMatrix.needsUpdate = true;
  v.dust.instanceMatrix.needsUpdate = true;
}

/** Faixas de poeira para o funil: listras verticais tortas, mais densas no meio, bordas transparentes (rola em x = gira). */
function swirlTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  for (let k = 0; k < 140; k++) {
    const px = Math.random() * 256, w = 3 + Math.random() * 14, a = 0.08 + Math.random() * 0.22;
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, `rgba(255,255,255,${a * 0.4})`); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, `rgba(255,255,255,${a * 0.6})`);
    x.fillStyle = g;
    x.beginPath(); x.moveTo(px, 0); x.bezierCurveTo(px + 30, 90, px - 30, 170, px + 12, 256); x.lineTo(px + 12 + w, 256); x.bezierCurveTo(px - 30 + w, 170, px + 30 + w, 90, px + w, 0); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/**
 * 1.1.2: tornado de verdade. Funil de nuvem e poeira em tres cascas que giram em velocidades diferentes (estreito embaixo,
 * largo em cima), nuvem escura no topo, anel de poeira no chao e detritos (galhos, telhas, feno, tabuas) circulando.
 */
function windMeshes(group) {
  const funnel = new THREE.Group();
  const tex = swirlTexture();
  const shells = [];
  const H = 30;
  for (const [r0, r1, col, op, sp] of [[1.6, 13, 0x7a6450, 0.78, 1.9], [2.4, 15.5, 0x9a8062, 0.52, -1.3], [3.4, 18, 0xbfa684, 0.3, 0.8]]) {
    const geo = new THREE.CylinderGeometry(r1, r0, H, 28, 6, true).translate(0, H / 2, 0);
    // cintura torta: cada anel desloca um pouco para o lado (o funil nao e um cone perfeito)
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / H; pos.setX(i, pos.getX(i) + Math.sin(y * 3.2) * 1.6 * y); pos.setZ(i, pos.getZ(i) + Math.cos(y * 2.6) * 1.1 * y); }
    geo.computeVertexNormals();
    const t = tex.clone(); t.needsUpdate = true; t.repeat.set(3, 1);
    const mat = new THREE.MeshBasicMaterial({ color: col, map: t, alphaMap: t, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, fog: true });
    const m = new THREE.Mesh(geo, mat);
    // 1.2.0: a camera baixa da TV (e a de kart) entra no funil; dentro ou rente a parede, a casca fica quase
    // transparente para nao tapar a tela. A distancia e medida ate o eixo, no raio do funil na altura da camera.
    m.onBeforeRender = (_r, _s, cam) => {
      const fp = funnel.position, sc = funnel.scale.x || 1;
      const d = Math.hypot(cam.position.x - fp.x, cam.position.z - fp.z);
      const hy = Math.min(1, Math.max(0, (cam.position.y - fp.y) / (H * (funnel.scale.y || 1))));
      const rad = (r0 + (r1 - r0) * hy) * sc;
      const k = Math.min(1, Math.max(0, (d - rad * 0.8) / (rad * 0.9)));
      mat.opacity = op * (0.12 + 0.88 * k * k * (3 - 2 * k));
    };
    funnel.add(m); shells.push({ m, t, sp });
  }
  // nuvem no topo: bolhas escuras achatadas
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0x5b5550, roughness: 1, transparent: true, opacity: 0.85, flatShading: true });
  const cloud = new THREE.Group();
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2, r = 9 + (k % 3) * 4;
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(4.5 + (k % 4), 1), cloudMat);
    b.position.set(Math.cos(a) * r, H + 1 + (k % 2) * 1.5, Math.sin(a) * r); b.scale.y = 0.45;
    cloud.add(b);
  }
  funnel.add(cloud);
  // poeira no chao: anel largo que gira
  const dustT = tex.clone(); dustT.needsUpdate = true; dustT.repeat.set(4, 1);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 9, 32, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xb69a76, map: dustT, alphaMap: dustT, transparent: true, opacity: 0.6, depthWrite: false }));
  ring.position.y = 0.3;
  funnel.add(ring);
  // detritos circulando
  const N = 30;
  const debrisGeo = new THREE.BoxGeometry(1, 1, 1);
  const debris = new THREE.InstancedMesh(debrisGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), N);
  const cols = [0x6b4a2c, 0x8b2f22, 0xd6b264, 0x7a5a3a, 0x4f7a32, 0x9a9a9a];
  const parts = [];
  for (let k = 0; k < N; k++) {
    debris.setColorAt(k, new THREE.Color(cols[k % cols.length]));
    parts.push({ a: Math.random() * 6.28, y: 1 + Math.random() * 24, w: 2.5 + Math.random() * 2.5, sx: 0.3 + Math.random() * 1.3, sy: 0.12 + Math.random() * 0.25, sz: 0.3 + Math.random() * 0.8, sp: 3 + Math.random() * 4 });
  }
  debris.instanceColor.needsUpdate = true;
  debris.frustumCulled = false; debris.castShadow = true;
  group.add(funnel, debris);
  return { funnel, shells, ring, dustT, debris, parts, cloud, H };
}

function windUpdate(vw, w, t, dt, fx, i) {
  const s = w.r / 9;
  vw.funnel.position.set(w.x, w.y, w.z);
  vw.funnel.scale.set(s, w.lift ? 1 : 0.7, s);
  for (const sh of vw.shells) sh.t.offset.x = (t * sh.sp * 0.25) % 1;
  vw.dustT.offset.x = (-t * 0.6) % 1;
  vw.ring.rotation.y = t * 2;
  vw.cloud.rotation.y = t * 0.3;
  const hs = w.lift ? 1 : 0.7;
  vw.parts.forEach((p, k) => {
    const a = p.a + t * p.sp, h = p.y * hs, r = (2 + h * 0.45) * s + Math.sin(t * 2 + k) * 0.6; // mais longe do eixo la em cima
    E.set(t * p.sp * 1.3 + k, t * p.sp + k, t * 2 + k);
    Q.setFromEuler(E);
    vw.debris.setMatrixAt(k, M4.compose(P.set(w.x + Math.cos(a) * r, w.y + h, w.z + Math.sin(a) * r), Q, SC.set(p.sx, p.sy, p.sz)));
  });
  vw.debris.instanceMatrix.needsUpdate = true;
  vw.acc = (vw.acc || 0) + dt;
  if (fx && vw.acc > 0.12) { vw.acc = 0; const a = Math.random() * 6.28, r = (3 + Math.random() * 6) * s; fx.dust(w.x + Math.cos(a) * r, w.z + Math.sin(a) * r, [0.62, 0.52, 0.4], w.y); }
}

// ---- geiser da Geleira: piscina turquesa com borda de pedra; borbulha no aviso e jorra uma coluna d'agua com vapor
function geyserMeshes(group) {
  const root = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.55, 6, 18).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.95, flatShading: true }));
  rim.position.y = 0.12;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(3.2, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2ec4c8, roughness: 0.15, metalness: 0.1, emissive: 0x0b5d63, emissiveIntensity: 0.35 }));
  pool.position.y = 0.16;
  const waterMat = new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false });
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.6, 1, 14, 1, true).translate(0, 0.5, 0), waterMat);
  const steamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false });
  const puffs = [];
  for (let k = 0; k < 7; k++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), steamMat);
    root.add(m); puffs.push(m);
  }
  const bubbles = [];
  const bMat = new THREE.MeshBasicMaterial({ color: 0xbff6ff, transparent: true, opacity: 0.85, depthWrite: false });
  for (let k = 0; k < 8; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 4), bMat); root.add(b); bubbles.push(b); }
  root.add(rim, pool, jet);
  group.add(root);
  return { root, jet, puffs, bubbles, steamMat, waterMat, placed: false };
}

function geyserUpdate(v, g, t) {
  if (!v.placed) { v.root.position.set(g.x, g.y, g.z); v.placed = true; }
  const active = g.phase === 'active', warn = g.phase === 'warn';
  // coluna sobe rapido, segura e desaba no fim da fase ativa
  const k = g.k;
  const hgt = active ? 22 * Math.min(1, k * 6) * (k > 0.8 ? (1 - k) / 0.2 : 1) : 0;
  v.jet.visible = hgt > 0.2;
  v.jet.scale.set(1 + Math.sin(t * 30) * 0.06, Math.max(0.01, hgt), 1 + Math.cos(t * 27) * 0.06);
  v.waterMat.opacity = 0.65 + 0.2 * Math.sin(t * 18);
  v.puffs.forEach((m, i) => {
    const u = ((t * 0.55 + i / v.puffs.length) % 1);
    const top = active ? hgt : warn ? 4 : 2.5;
    m.position.set(Math.sin(i * 2.1 + t) * (0.6 + u * 1.6), 0.6 + u * (top + 3), Math.cos(i * 1.7 + t) * (0.6 + u * 1.6));
    m.scale.setScalar((active ? 1.4 : 0.8) + u * (active ? 3.2 : 1.6));
  });
  v.steamMat.opacity = active ? 0.42 : warn ? 0.32 : 0.14;
  v.bubbles.forEach((b, i) => {
    b.visible = warn || active;
    const u = ((t * 2.6 + i * 0.37) % 1);
    b.position.set(Math.cos(i * 2.4) * 1.9 * (0.3 + (i % 3) * 0.3), 0.2 + u * (warn ? 0.9 + 1.5 * k : 0.6), Math.sin(i * 2.4) * 1.9 * (0.3 + (i % 3) * 0.3));
  });
}

function lavaMeshes(group, hDef, v, gy, n) {
  if (hDef.finalLap) {
    // transbordo da ultima volta: lamina de lava sobre a faixa [d0,d1] (cobre metade da ponte) + vapor na volta anterior
    const g = new THREE.BufferGeometry(), cols = 6;
    const pos = new Float32Array(n * cols * 3), idx = [];
    v.pts.forEach((p, k) => {
      for (let c = 0; c < cols; c++) {
        const d = v.d0 + ((v.d1 - v.d0) * c) / (cols - 1);
        const x = p.x + p.nx * d, z = p.z + p.nz * d;
        pos.set([x, Math.max(p.y || 0, gy(x, z)) + 0.35, z], (k * cols + c) * 3);
      }
    });
    for (let k = 1; k < n; k++) for (let c = 1; c < cols; c++) { const a = (k - 1) * cols + c - 1, b = k * cols + c - 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * cols * 2).map((_, i) => (i % 2 ? Math.floor(i / 2 / cols) / 3 : (Math.floor(i / 2) % cols) / 3)), 2));
    g.setAttribute('aDepth', new THREE.BufferAttribute(new Float32Array(n * cols).fill(1), 1));
    g.setIndex(idx);
    const sheet = new THREE.Mesh(g, makeLavaMaterial());
    sheet.visible = false; sheet.frustumCulled = false;
    const steamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    const steam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.6, 1), steamMat, 14);
    steam.frustumCulled = false;
    for (let i = 0; i < 14; i++) steam.setMatrixAt(i, ZERO);
    // lajes da metade da ponte que desaba: racham, inclinam e afundam na lava quando o transbordo comeca
    const slabs = [];
    for (let k = 0; k < n; k += 3) {
      const p = v.pts[k];
      for (let c = 0; c < 3; c++) {
        const d = v.d0 + ((v.d1 - v.d0) * (c + 0.5)) / 3;
        slabs.push({ x: p.x + p.nx * d, y: p.y || 0, z: p.z + p.nz * d, yaw: -Math.atan2(p.nz, p.nx), rx: (((k * 7 + c * 13) % 9) / 9 - 0.5) * 0.9, rz: (((k * 5 + c * 11) % 7) / 7 - 0.5) * 0.9, w: (v.d1 - v.d0) / 3 * 0.92 });
      }
    }
    const slabIm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.9, 1), new THREE.MeshStandardMaterial({ color: 0x4a4048, roughness: 0.95, flatShading: true }), slabs.length);
    slabIm.frustumCulled = false; slabIm.visible = false;
    group.add(sheet, steam, slabIm);
    return { lava: true, overflow: sheet, steam, steamMat, slabs, slabIm, t0: -1 };
  }
  if (hDef.bombs) {
    // bombas: pedra incandescente caindo do alto e sombra crescendo no chao (o aviso); o impacto deixa a cratera acesa
    const cnt = hDef.pools ?? 3;
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false });
    const shadows = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), shadowMat, cnt);
    const poolMat = new THREE.MeshBasicMaterial({ color: 0xff7014, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const pools = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), poolMat, cnt);
    const poolCores = new THREE.InstancedMesh(new THREE.CircleGeometry(0.62, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), cnt);
    const bombs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.3, 0), new THREE.MeshBasicMaterial({ color: 0xffa020, toneMapped: false }), cnt);
    for (const m of [shadows, pools, poolCores, bombs]) { m.frustumCulled = false; for (let i = 0; i < cnt; i++) m.setMatrixAt(i, ZERO); }
    group.add(shadows, pools, poolCores, bombs);
    return { lava: true, bombsOnly: true, shadows, shadowMat, pools, poolCores, poolMat, bombs };
  }
  if (hDef.sweep) {
    // lingua de lava: usa malha de onda quente que escorre e volta pela pista
    const gFlow = new THREE.BufferGeometry();
    gFlow.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * PROFILE.length * 3), 3));
    const idx = [];
    for (let k = 1; k < n; k++) for (let c = 1; c < PROFILE.length; c++) {
      const a = (k - 1) * PROFILE.length + c - 1, b = k * PROFILE.length + c - 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    gFlow.setIndex(idx);
    const lavaFlow = new THREE.Mesh(gFlow, new THREE.MeshBasicMaterial({ color: 0xff5a14, transparent: true, opacity: 0.9, side: THREE.DoubleSide, toneMapped: false }));
    lavaFlow.frustumCulled = false; lavaFlow.visible = false;
    group.add(lavaFlow);
    return { lava: true, lavaFlow };
  }
  const mid = v.pts[Math.floor(v.pts.length / 2)];
  const centerY = Math.max(mid.y || 0, gy(mid.x, mid.z));
  // erupcao: pluma irregular de lava (nucleo claro + manto laranja) + bombas em arco + pocas com crosta
  const jetMat = new THREE.MeshBasicMaterial({ color: 0xff4508, transparent: true, opacity: 0.78, side: THREE.DoubleSide, toneMapped: false });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffcc38, transparent: true, opacity: 0.92, toneMapped: false });
  const jet = new THREE.Group();
  jet.add(
    new THREE.Mesh(new THREE.CylinderGeometry(3.8, 1.6, 16, 10, 1, true).translate(0, 8, 0), jetMat),
    new THREE.Mesh(new THREE.ConeGeometry(2.2, 20, 9).translate(0, 10, 0), coreMat),
    new THREE.Mesh(new THREE.RingGeometry(2.5, 5.2, 14).rotateX(-Math.PI / 2).translate(0, 0.25, 0), new THREE.MeshBasicMaterial({ color: 0x3b1206, side: THREE.DoubleSide })),
  );
  jet.position.set(mid.x + mid.nx * ((v.d0 + v.d1) * 0.5), centerY, mid.z + mid.nz * ((v.d0 + v.d1) * 0.5));
  jet.visible = false;
  const poolCount = hDef.pools ?? 3;
  const poolMat = new THREE.MeshBasicMaterial({ color: 0xff7014, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const pools = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), poolMat, poolCount);
  const poolCores = new THREE.InstancedMesh(new THREE.CircleGeometry(0.62, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), poolCount);
  pools.frustumCulled = false; poolCores.frustumCulled = false;
  for (let i = 0; i < poolCount; i++) { pools.setMatrixAt(i, ZERO); poolCores.setMatrixAt(i, ZERO); }
  const bombs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.95, 0), new THREE.MeshBasicMaterial({ color: 0xffb830, toneMapped: false }), poolCount);
  bombs.frustumCulled = false;
  for (let i = 0; i < poolCount; i++) bombs.setMatrixAt(i, ZERO);
  group.add(jet, pools, poolCores, bombs);
  return { lava: true, jet, jetMat, coreMat, pools, poolCores, poolMat, bombs, ox: jet.position.x, oy: centerY, oz: jet.position.z };
}

function lavaUpdate(v, h, gy, t) {
  if (v.overflow) {
    v.overflow.visible = h.phase === 'active';
    if (v.overflow.visible) v.overflow.material.userData.uTime.value = t;
    v.slabIm.visible = v.overflow.visible;
    if (v.overflow.visible) {
      if (v.t0 < 0) v.t0 = t;
      const u = Math.min(1, (t - v.t0) / 2.5); // em 2,5 s as lajes tombam e afundam
      v.slabs.forEach((sl, i) => {
        v.slabIm.setMatrixAt(i, M4.compose(P.set(sl.x, sl.y - 0.3 - u * (1.2 + (i % 3) * 0.5), sl.z), Q.setFromEuler(E.set(sl.rx * u, sl.yaw, sl.rz * u)), SC.set(sl.w, 1, 3.2)));
      });
      v.slabIm.instanceMatrix.needsUpdate = true;
    } else v.t0 = -1;
    // volta anterior: o canal ferve, vapor subindo dos dois lados da ponte
    const on = h.phase === 'warn' || h.phase === 'active';
    v.steamMat.opacity = on ? 0.45 : 0;
    for (let i = 0; i < 14; i++) {
      if (!on) { v.steam.setMatrixAt(i, ZERO); continue; }
      const p = v.pts[(i * 5) % v.pts.length], u = (t * 0.35 + i * 0.37) % 1;
      const d = v.d0 + (v.d1 - v.d0) * ((i * 0.61) % 1) + (i % 2 ? 8 : -8);
      v.steam.setMatrixAt(i, M4.compose(P.set(p.x + p.nx * d, (p.y || 0) - 1 + u * 12, p.z + p.nz * d), Q.identity(), SC.setScalar(1 + u * 2.2)));
    }
    v.steam.instanceMatrix.needsUpdate = true;
    return;
  }
  if (v.bombsOnly) {
    const warn = h.phase === 'warn', k = h.k;
    v.shadowMat.opacity = warn ? 0.15 + 0.4 * k : 0;
    h.pools.forEach((pl, i) => {
      if (warn) {
        v.shadows.setMatrixAt(i, M4.compose(P.set(pl.x, pl.y + 0.12, pl.z), Q.identity(), SC.setScalar(pl.r * (0.3 + 0.8 * k))));
        E.set(t * 6 + i, t * 4, 0);
        v.bombs.setMatrixAt(i, M4.compose(P.set(pl.x + (1 - k) * 18, pl.y + 2 + (1 - k) * (1 - k) * 90, pl.z - (1 - k) * 10), Q.setFromEuler(E), SC.setScalar(1 + 0.3 * Math.sin(t * 20))));
      } else { v.shadows.setMatrixAt(i, ZERO); v.bombs.setMatrixAt(i, ZERO); }
    });
    v.shadows.instanceMatrix.needsUpdate = true;
    v.bombs.instanceMatrix.needsUpdate = true;
    if (h.poolsActive) {
      v.poolMat.opacity = 0.85 * Math.min(1, h.poolFade * 1.25);
      h.pools.forEach((pl, i) => {
        const s = pl.r * (0.95 + 0.08 * Math.sin(t * 6 + i));
        v.pools.setMatrixAt(i, M4.compose(P.set(pl.x, pl.y + 0.16, pl.z), Q.setFromEuler(E.set(0, i, 0)), SC.setScalar(s)));
        v.poolCores.setMatrixAt(i, M4.compose(P.set(pl.x, pl.y + 0.2, pl.z), Q.setFromEuler(E.set(0, -i, 0)), SC.setScalar(s * (0.7 + 0.3 * h.poolFade))));
      });
    } else for (let i = 0; i < h.pools.length; i++) { v.pools.setMatrixAt(i, ZERO); v.poolCores.setMatrixAt(i, ZERO); }
    v.pools.instanceMatrix.needsUpdate = true;
    v.poolCores.instanceMatrix.needsUpdate = true;
    return;
  }
  if (v.lavaFlow) {
    if (h.phase !== 'active') { v.lavaFlow.visible = false; return; } // so desenha quando queima (lava visivel = lava que mata)
    v.lavaFlow.visible = true;
    const f = Math.sin(Math.PI * Math.min(1, h.k));
    const front = h.d0 + (h.d1 - h.d0) * f;
    const dir = Math.sign(v.d1 - v.d0) || 1;
    const wp = v.lavaFlow.geometry.getAttribute('position');
    v.pts.forEach((p, k) => {
      const endU = Math.min(1, Math.min(k, v.n - 1 - k) / Math.max(2, v.n * 0.14));
      const height = 2.6 * endU * (0.85 + 0.15 * Math.sin(t * 7 + k * 0.5));
      for (let c = 0; c < PROFILE.length; c++) {
        const [o, yk] = PROFILE[c];
        const d = front + o * dir * 0.55;
        const x = p.x + p.nx * d, z = p.z + p.nz * d;
        const baseY = Math.abs(d) <= Math.max(10, Math.abs(v.d1)) ? Math.max(p.y || 0, gy(x, z)) : gy(x, z);
        wp.setXYZ(k * PROFILE.length + c, x, baseY + 0.15 + yk * height, z);
      }
    });
    wp.needsUpdate = true;
    v.lavaFlow.material.color.setRGB(1.0, 0.34 + 0.18 * Math.sin(t * 9), 0.04);
    return;
  }

  // erupcao vertical + bombas em arco
  if (h.phase === 'active') {
    const k = h.k;
    const hScale = Math.sin(Math.PI * Math.min(1, k));
    v.jet.visible = true;
    v.jet.scale.set(0.75 + hScale * 0.6, 0.3 + hScale * 1.1, 0.75 + hScale * 0.6);
    v.jet.rotation.y = t * 5.5;
    v.jetMat.color.setRGB(1.0, 0.25 + 0.25 * hScale, 0.04);
    h.pools.forEach((pl, i) => {
      const bU = Math.min(1, k * 2.2);
      if (bU < 1) {
        const bx = v.ox + (pl.x - v.ox) * bU, bz = v.oz + (pl.z - v.oz) * bU;
        const by = v.oy + (pl.y - v.oy) * bU + Math.sin(bU * Math.PI) * 18;
        E.set(t * 7 + i, t * 5, 0);
        v.bombs.setMatrixAt(i, M4.compose(P.set(bx, by, bz), Q.setFromEuler(E), SC.setScalar(1)));
      } else v.bombs.setMatrixAt(i, ZERO);
    });
  } else {
    v.jet.visible = false;
    for (let i = 0; i < h.pools.length; i++) v.bombs.setMatrixAt(i, ZERO);
  }
  v.bombs.instanceMatrix.needsUpdate = true;

  // pocas incandescentes no chao durante a segunda metade da erupcao e nos segundos seguintes
  if (h.poolsActive) {
    v.poolMat.opacity = 0.85 * Math.min(1, h.poolFade * 1.25);
    h.pools.forEach((pl, i) => {
      const s = pl.r * (0.95 + 0.08 * Math.sin(t * 6 + i));
      v.pools.setMatrixAt(i, M4.compose(P.set(pl.x, pl.y + 0.16, pl.z), Q.setFromEuler(E.set(0, i, 0)), SC.setScalar(s)));
      v.poolCores.setMatrixAt(i, M4.compose(P.set(pl.x, pl.y + 0.2, pl.z), Q.setFromEuler(E.set(0, -i, 0)), SC.setScalar(s * (0.7 + 0.3 * h.poolFade))));
    });
  } else {
    for (let i = 0; i < h.pools.length; i++) { v.pools.setMatrixAt(i, ZERO); v.poolCores.setMatrixAt(i, ZERO); }
  }
  v.pools.instanceMatrix.needsUpdate = true;
  v.poolCores.instanceMatrix.needsUpdate = true;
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
  if (h.phase === 'warn') { front = v.d0 - 11 * Math.sin(Math.PI * h.k); height = 1 + 5.5 * h.k; }
  else if (h.phase === 'active') {
    const f = Math.sin(Math.PI * Math.min(1, h.k));
    front = h.d0 + (h.d1 - h.d0) * f;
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
