// Cidade (tema 'city'): predios ao longo dos muros, placas de neon e skyline ao fundo. Tudo procedural.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';

const HEIGHTS = [18, 28, 40, 56];
const DEPTH = 26;
const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), ps = new THREE.Vector3(), sc = new THREE.Vector3();

function mat(x, y, z, yaw, sx, sy, sz) {
  eu.set(0, -yaw, 0, 'YXZ');
  qt.setFromEuler(eu);
  return m4.compose(ps.set(x, y, z), qt, sc.set(sx, sy, sz)).clone();
}

const NEON = [['BAR', '#ff3df2'], ['HOTEL', '#35e6ff'], ['PIZZA', '#ffb23a'], ['CAFE', '#7dff5a'], ['24H', '#ff4a4a'], ['CINE', '#b48cff'], ['MOTEL', '#ff2a6a'], ['KARAOKE', '#ffe12a'], ['TATTOO', '#2affc8'], ['RAMEN', '#ff7a2a'], ['CLUB', '#c04aff'], ['LIQUOR', '#4a9bff']];

/**
 * Predios ficam logo atras do muro de cada lado (so onde o muro e 'building' e fechado) e sao so visuais:
 * a colisao e o proprio muro da pista. `track.scenery.dist` evita que um predio invada outro trecho da pista.
 */
export function buildCity(track, { group, decor, rng, low, EDGEf }) {
  const { N, X, Z, TX: TXs, TZ: TZs, NX, NZ, ds } = track;
  const L = track.length;
  const dist = track.scenery?.dist;
  const mats = HEIGHTS.map(() => []);
  const cols = HEIGHTS.map(() => []);
  const neon = NEON.map(() => []);
  const tint = new THREE.Color();
  const block = low ? 34 : 24;
  const step = Math.max(1, Math.round(block / ds));
  const night = !!track.theme?.night;
  const club = track.def.club;
  // a balada tem galpao proprio (render/club.js): sem predio por cima dele
  const inClub = (k) => club && k / N > club.from - 0.012 && k / N < club.to + 0.012;
  for (let i = 0; i < N; i += step) {
    const k = i % N, kc = (i + (step >> 1)) % N;
    if (inClub(k) || inClub(kc)) continue;
    for (const sg of [-1, 1]) {
      if (track.wallStyle(k) !== 'building' || track.wallStyle(kc) !== 'building') continue;
      if (track.OPEN[k] & (sg > 0 ? 2 : 1) || track.OPEN[kc] & (sg > 0 ? 2 : 1)) continue;
      const o = EDGEf(kc) + 0.45 + DEPTH / 2 - 0.5;
      const cx = X[kc] + NX[kc] * sg * o, cz = Z[kc] + NZ[kc] * sg * o;
      if (dist && dist(cx, cz) < o - 5) continue;
      const hi = Math.min(HEIGHTS.length - 1, Math.floor(rng() * rng() * 2.2 * HEIGHTS.length));
      const h = HEIGHTS[hi] * (0.85 + rng() * 0.3);
      const yaw = Math.atan2(TZs[kc], TXs[kc]);
      const len = step * ds + 3;
      mats[hi].push(mat(cx, h / 2, cz, yaw, len, h / HEIGHTS[hi], DEPTH));
      tint.setHSL(0.55 + rng() * 0.12, 0.08 + rng() * 0.25, 0.6 + rng() * 0.3);
      cols[hi].push(tint.clone());
      // placa de neon na fachada que da para a rua
      if (rng() < (night ? 0.5 : 0.16)) {
        const ni = Math.floor(rng() * NEON.length);
        const fo = o - DEPTH / 2 + 0.2;
        const px = X[kc] + NX[kc] * sg * fo, pz = Z[kc] + NZ[kc] * sg * fo;
        eu.set(0, -yaw + (sg > 0 ? -Math.PI / 2 : Math.PI / 2), 0, 'YXZ');
        qt.setFromEuler(eu);
        neon[ni].push(m4.compose(ps.set(px, 7 + rng() * 6, pz), qt, sc.set(9, 3.4, 1)).clone());
      }
    }
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x555a63, roughness: 1 });
  HEIGHTS.forEach((hh, hi) => {
    const list = mats[hi];
    if (!list.length) return;
    const map = TX.facadeTexture(night ? '#4a4f5c' : '#d6dae2', 31 + hi);
    map.repeat.set(2, (hh / 4) / 16); // duas colunas de janelas por quarteirao: janela do tamanho de um carro, nao de um caminhao
    const side = new THREE.MeshStandardMaterial({ map, roughness: 0.85 });
    if (night) { // janelas acesas de noite
      const glow = TX.facadeGlowTexture(31 + hi);
      glow.repeat.copy(map.repeat);
      Object.assign(side, { emissiveMap: glow, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.9 });
    }
    const mesh = new THREE.InstancedMesh(box.clone().scale(1, hh, 1), [side, side, roofMat, roofMat, side, side], list.length);
    list.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, cols[hi][i]); });
    mesh.castShadow = !low;
    mesh.receiveShadow = true;
    decor.add(mesh);
  });
  // placas de neon (sem luz propria: material basico, brilham sob a nevoa)
  NEON.forEach(([text, color], ni) => {
    const list = neon[ni];
    if (!list.length) return;
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: TX.neonTexture(text, color), toneMapped: false, side: THREE.DoubleSide }), list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    decor.add(im);
  });

  // skyline distante: torres altas num anel alem da pista
  {
    let cx = 0, cz = 0;
    for (let i = 0; i < N; i += 8) { cx += X[i]; cz += Z[i]; }
    cx /= Math.ceil(N / 8); cz /= Math.ceil(N / 8);
    let span = 0;
    for (let i = 0; i < N; i += 4) span = Math.max(span, Math.hypot(X[i] - cx, Z[i] - cz));
    const towers = [];
    const n = low ? 40 : 90;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng() * 0.08, r = span + 260 + rng() * 380;
      const w = 40 + rng() * 60, h = 90 + rng() * 210;
      towers.push(mat(cx + Math.cos(a) * r, h / 2 - 2, cz + Math.sin(a) * r, rng() * 3, w, h, w));
    }
    const skyMat = new THREE.MeshStandardMaterial({ map: TX.facadeTexture(night ? '#22252e' : '#5b6272', 77), roughness: 1, fog: true });
    if (night) Object.assign(skyMat, { emissiveMap: TX.facadeGlowTexture(77), emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.6 });
    const im = new THREE.InstancedMesh(box, skyMat, towers.length);
    towers.forEach((m, i) => { im.setMatrixAt(i, m); tint.setHSL(0.6, 0.15, 0.35 + rng() * 0.25); im.setColorAt(i, tint); });
    decor.add(im);
  }
  // faixas de pedestre nas esquinas (zebra pintada no asfalto)
  if (track.def.crosswalks?.length) {
    const bars = [];
    for (const f of track.def.crosswalks) {
      const p = track.pointAt(f * L), yaw = Math.atan2(p.tz, p.tx), w = track.HW[p.idx];
      for (let d = -w + 1; d <= w - 1; d += 1.6) bars.push(mat(p.x + p.nx * d, track.elevAt(f * L) + 0.07, p.z + p.nz * d, yaw, 3.2, 1, 0.8));
    }
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.04, 1), new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), bars.length);
    bars.forEach((m, i) => im.setMatrixAt(i, m));
    im.receiveShadow = true;
    decor.add(im);
  }
  void mergeGeometries;
  return night ? buildRain(decor, low) : null;
}

/**
 * Chuva fina: riscos que caem num cubo de 220 u que acompanha o pelotao. A queda e toda no shader (nada por quadro na CPU),
 * e a cor aditiva clara aparece contra o neon sem pesar.
 */
function buildRain(parent, low) {
  const n = low ? 1500 : 4000, S = 220, H = 70;
  const pos = new Float32Array(n * 6), off = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = (Math.random() - 0.5) * S, y = Math.random() * H, z = (Math.random() - 0.5) * S;
    pos.set([x, y, z, x + 0.25, y, z + 0.1], i * 6); // as duas pontas com a mesma base: o risco nunca se parte ao dar a volta
    off[i * 2 + 1] = 2.2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aOff', new THREE.BufferAttribute(off, 1));
  const mtl = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uH: { value: H } },
    vertexShader: 'uniform float uTime; uniform float uH; attribute float aOff; void main(){ vec3 p = position; p.y = mod(p.y - uTime * 48.0, uH) + aOff; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.55, 0.62, 0.8, 0.22); }',
  });
  const rain = new THREE.LineSegments(g, mtl);
  rain.frustumCulled = false;
  parent.add(rain);
  return {
    update(t, cars, indoors = false) {
      rain.visible = !indoors; // dentro da balada nao chove
      mtl.uniforms.uTime.value = t;
      let x = 0, z = 0, c = 0;
      for (const car of cars || []) if (car.alive) { x += car.x; z += car.z; c++; }
      if (c) rain.position.set(x / c, 0, z / c);
    },
  };
}
