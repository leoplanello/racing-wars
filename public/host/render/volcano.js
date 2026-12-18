// Vulcao (theme.kind 'volcano'): cinzas vulcanicas, rocha basaltica escura, shader animado de lago de lava,
// vulcoes fumegantes com cratera incandescente no horizonte, tubo de lava iluminado por dentro, fumarolas com vapor,
// cinza caindo + relampagos nas nuvens e bandos de passaros em fuga. Tudo procedural.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '/sim/rng.js';

const NL = String.fromCharCode(10);
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1))); return t * t * (3 - 2 * t); };
const hash = (ix, iz) => {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const vnoise = (x, z) => {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function toTex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
const memo = (fn) => { let v; return () => v || (v = fn()); };
function seamless(S, seed, draw) {
  const [c, g] = canvas(S, S);
  for (const dx of [0, -S, S]) for (const dy of [0, -S, S]) { g.save(); g.translate(dx, dy); draw(g, makeRng(seed)); g.restore(); }
  return c;
}
function colored(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const c = new THREE.Color(hex), n = g.getAttribute('position').count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}

const flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), SC = new THREE.Vector3(), M4 = new THREE.Matrix4();
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 6) => new THREE.CylinderGeometry(rt, rb, h, seg);

// ---------------------------------------------------------------- texturas procedurais vulcanicas
export const volcanoAshTexture = memo(() => {
  const S = 512;
  return toTex(seamless(S, 401, (g, rng) => {
    g.fillStyle = '#38343c'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1100; i++) {
      g.fillStyle = rng() < 0.5 ? `rgba(82,76,88,${0.16 + rng() * 0.18})` : `rgba(30,26,34,${0.14 + rng() * 0.16})`;
      g.beginPath(); g.ellipse(rng() * S, rng() * S, 6 + rng() * 22, 4 + rng() * 12, rng() * 3.14, 0, 7); g.fill();
    }
    for (let i = 0; i < 3200; i++) {
      const k = rng();
      g.fillStyle = k < 0.04 ? 'rgba(255,115,35,.58)' : k < 0.5 ? 'rgba(110,104,118,.42)' : 'rgba(22,19,25,.45)';
      g.fillRect(rng() * S, rng() * S, 1.5 + rng() * 3, 1.5 + rng() * 2.5);
    }
  }));
});

export const volcanoDirtTexture = memo(() => {
  const S = 512;
  return toTex(seamless(S, 409, (g, rng) => {
    g.fillStyle = '#47404a'; g.fillRect(0, 0, S, S);
    for (const u of [0.22, 0.4, 0.6, 0.78]) {
      g.strokeStyle = 'rgba(24,20,28,.38)'; g.lineWidth = 22;
      g.beginPath();
      for (let y = 0; y <= S; y += 8) {
        const x = u * S + Math.sin((y / S) * Math.PI * 2 + u * 6) * 2.5;
        if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(104,94,110,.24)' : 'rgba(22,18,26,.25)';
      g.fillRect(rng() * S, rng() * S, 2 + rng() * 4, 2 + rng() * 3);
    }
  }));
});

export const volcanoBasaltTexture = memo(() => {
  const S = 512;
  return toTex(seamless(S, 419, (g, rng) => {
    g.fillStyle = '#312e38'; g.fillRect(0, 0, S, S);
    const cols = ['#3c3844', '#2a2730', '#484350', '#332f3a'];
    const R = 36;
    for (let row = -1; row <= Math.ceil(S / (R * 1.5)) + 1; row++) {
      for (let col = -1; col <= Math.ceil(S / (R * 1.73)) + 1; col++) {
        const cx = (col + (row % 2 ? 0.5 : 0)) * R * 1.732;
        const cy = row * R * 1.5;
        g.beginPath();
        for (let a = 0; a < 6; a++) {
          const ang = (a / 6) * Math.PI * 2 + Math.PI / 6;
          const x = cx + Math.cos(ang) * (R * 0.96), y = cy + Math.sin(ang) * (R * 0.96);
          if (a === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.closePath();
        g.fillStyle = cols[Math.floor(rng() * cols.length)];
        g.fill();
        g.strokeStyle = rng() < 0.22 ? 'rgba(255,95,25,.35)' : 'rgba(10,8,12,.7)';
        g.lineWidth = 3;
        g.stroke();
      }
    }
  }));
});

export const volcanoRockTexture = memo(() => {
  const S = 512;
  return toTex(seamless(S, 431, (g, rng) => {
    g.fillStyle = '#1f1c22'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1600; i++) {
      const k = rng();
      g.fillStyle = k < 0.03 ? 'rgba(255,88,20,.55)' : k < 0.5 ? 'rgba(54,48,60,.3)' : 'rgba(10,8,12,.38)';
      g.fillRect(rng() * S, rng() * S, 2 + rng() * 7, 2 + rng() * 5);
    }
  }));
});

export function volcanoRoadMaterials() {
  return {
    dirt: new THREE.MeshStandardMaterial({ map: volcanoDirtTexture(), roughness: 0.96, side: THREE.DoubleSide }),
    gravel: new THREE.MeshStandardMaterial({ map: volcanoAshTexture(), roughness: 1, side: THREE.DoubleSide }),
    cobble: new THREE.MeshStandardMaterial({ map: volcanoBasaltTexture(), roughness: 0.85, side: THREE.DoubleSide }),
    verge: new THREE.MeshStandardMaterial({ map: volcanoAshTexture(), color: 0x5c5358, roughness: 1, side: THREE.DoubleSide }),
    skirt: new THREE.MeshStandardMaterial({ map: volcanoRockTexture(), roughness: 0.96, side: THREE.DoubleSide }),
    wallRock: new THREE.MeshStandardMaterial({ map: volcanoRockTexture(), roughness: 0.96 }),
  };
}

// ---------------------------------------------------------------- shader animado de lava incandescente
export function makeLavaMaterial() {
  const uTime = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime },
    transparent: false,
    vertexShader: [
      'attribute float aDepth;',
      'varying vec2 vUv;',
      'varying float vDepth;',
      'varying vec3 vWorld;',
      'void main() {',
      '  vUv = uv;',
      '  vDepth = aDepth;',
      '  vec4 wp = modelMatrix * vec4(position, 1.0);',
      '  vWorld = wp.xyz;',
      '  gl_Position = projectionMatrix * viewMatrix * wp;',
      '}',
    ].join(NL),
    fragmentShader: [
      'uniform float uTime;',
      'varying vec2 vUv;',
      'varying float vDepth;',
      'varying vec3 vWorld;',
      'float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
      'float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x), mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x), f.y); }',
      'void main() {',
      '  vec2 q = vWorld.xz * 0.08 + vec2(uTime * 0.14, -uTime * 0.11);',
      '  float a = n2(q) * 0.6 + n2(q * 2.3 - uTime * 0.18) * 0.4;',
      '  float crack = smoothstep(0.36, 0.72, a + 0.15 * sin(q.x * 2.0 + q.y + uTime));',
      '  vec3 crust = vec3(0.16, 0.04, 0.02);',
      '  vec3 molten = mix(vec3(0.85, 0.16, 0.02), vec3(1.0, 0.68, 0.14), crack);',
      '  molten = mix(molten, vec3(1.0, 0.94, 0.55), smoothstep(0.76, 0.96, a));',
      '  float shore = clamp(vDepth * 0.8 + 0.35, 0.15, 1.0);',
      '  vec3 col = mix(crust, molten, clamp(crack * 0.85 + 0.25, 0.0, 1.0) * shore);',
      '  gl_FragColor = vec4(col, 1.0);',
      '}',
    ].join(NL),
  });
  mat.userData.uTime = uTime;
  return mat;
}

// ---------------------------------------------------------------- terreno e horizonte vulcanicos
const PAL = {
  ash: new THREE.Color(0x322f36),
  scoria: new THREE.Color(0x453e44),
  basalt: new THREE.Color(0x211e25),
  obsidian: new THREE.Color(0x141218),
  ember: new THREE.Color(0xb83510),
  glowRim: new THREE.Color(0xff7824),
  roadEdge: new THREE.Color(0x3c363e),
};

export function volcanoTerrain(view, track, { low = false, fast = false } = {}) {
  const T = track.terrain;
  const { nx, nz, cell, H, RD } = T;
  const [x0, z0] = T.box;
  const g = view.mesh.geometry;
  const col = g.getAttribute('color'), rockA = g.getAttribute('aRock');
  const hAt = (jx, jz) => H[Math.max(0, Math.min(nz - 1, jz)) * nx + Math.max(0, Math.min(nx - 1, jx))];
  let pk = 1;
  for (let i = 0; i < H.length; i++) if (H[i] > pk && H[i] < 200) pk = H[i];

  const c = new THREE.Color();
  for (let jz = 0; jz < nz; jz++) {
    for (let jx = 0; jx < nx; jx++) {
      const k = jz * nx + jx;
      const x = x0 + jx * cell, z = z0 + jz * cell, h = H[k];
      const gx = (hAt(jx + 1, jz) - hAt(jx - 1, jz)) / (2 * cell);
      const gz = (hAt(jx, jz + 1) - hAt(jx, jz - 1)) / (2 * cell);
      const slope = 1 - 1 / Math.hypot(gx, 1, gz);
      const n = hash(jx, jz), p1 = vnoise(x / 65, z / 65);
      if (h < -14) {
        c.copy(PAL.obsidian);
      } else if (h < 0.2) {
        // margem brilhante ao redor do lago de lava
        const hot = sm(0.2, -1.6, h);
        c.copy(PAL.basalt).lerp(PAL.ember, hot * 0.85).lerp(PAL.glowRim, sm(-0.7, -2.0, h) * 0.7);
      } else {
        const rel = Math.max(0, h) / pk;
        c.copy(PAL.ash).lerp(PAL.scoria, sm(0.3, 0.8, p1)).lerp(PAL.basalt, sm(0.15, 0.55, rel));
        const steep = sm(0.08, 0.25, slope) * sm(0.2, 4.0, h);
        c.lerp(PAL.obsidian, steep * 0.7);
        if (rel > 0.72) c.lerp(PAL.ember, sm(0.72, 0.98, rel) * 0.45);
        if (RD[k] < 14) c.lerp(PAL.roadEdge, (1 - sm(1, 12, RD[k])) * 0.5);
      }
      c.multiplyScalar(0.9 + n * 0.18);
      col.setXYZ(k, c.r, c.g, c.b);
      rockA.setX(k, 0.65);
    }
  }
  col.needsUpdate = true;
  rockA.needsUpdate = true;

  const rTex = volcanoRockTexture();
  view.mesh.material.onBeforeCompile = (sh) => {
    sh.uniforms.rockV = { value: rTex };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', ['#include <common>', 'uniform sampler2D rockV;'].join(NL))
      .replace('#include <map_fragment>', [
        'vec4 v1 = texture2D( map, vMapUv * 0.8 );',
        'vec4 v2 = texture2D( rockV, vMapUv * 0.25 );',
        'diffuseColor *= mix( v1, v2, 0.55 );',
      ].join(NL));
  };
  view.mesh.material.needsUpdate = true;

  if (view.water && T.lavaLake) { // lago de lava: toda a agua vira lava
    view.waterMat = makeLavaMaterial();
    view.water.material = view.waterMat;
  }
  if (view.lava) { view.lavaMat = makeLavaMaterial(); view.lava.material = view.lavaMat; } // canais de lava (mar continua mar)

  const decor = new THREE.Group();
  if (fast) return decor;

  // rochas negras de basalto e obsidiana espalhadas
  const rng = makeRng(709);
  const rocks = [];
  let guard = (low ? 220 : 620) * 28;
  const maxR = low ? 220 : 620;
  while (rocks.length < maxR && guard-- > 0) {
    const jx = 2 + Math.floor(rng() * (nx - 5)), jz = 2 + Math.floor(rng() * (nz - 5)), k = jz * nx + jx, h = H[k];
    if (h < -0.5 || h > pk * 0.85 || T.CORR[k]) continue;
    const x = x0 + (jx + rng() - 0.5) * cell, z = z0 + (jz + rng() - 0.5) * cell;
    rocks.push([x, track.terrain.heightAt(x, z) - 0.15, z, 0.7 + rng() * 1.9, rng() * 6.28]);
  }
  const im = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true }), Math.max(1, rocks.length));
  const tc = new THREE.Color();
  rocks.forEach(([x, y, z, s, yaw], i) => {
    E.set(0, yaw, 0); Q.setFromEuler(E);
    im.setMatrixAt(i, M4.compose(P.set(x, y, z), Q, SC.set(s * 1.15, s * (0.85 + rng() * 0.7), s)));
    tc.setHSL(0.02, 0.1, 0.14 + rng() * 0.14);
    im.setColorAt(i, tc);
  });
  im.count = rocks.length;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.castShadow = !low;
  decor.add(im);
  return decor;
}

/** Vulcoes escuros com cratera brilhante no horizonte. */
export function buildVolcanoHorizon(decor, cx, cz, span, rng, low) {
  const cones = [];
  const count = low ? 8 : 14;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rng() * 0.25;
    const r = Math.max(600, span + 260) + rng() * 160;
    const h = 140 + rng() * 170;
    const w = 135 + rng() * 105;
    const g = new THREE.CylinderGeometry(w * (0.22 + rng() * 0.12), w, h, 14, 5);
    const pos = g.getAttribute('position');
    const ph = i * 1.9 + 0.2;
    for (let k = 0; k < pos.count; k++) {
      const px = pos.getX(k), py = pos.getY(k), pz = pos.getZ(k);
      const yN = (py + h / 2) / h;
      const rr = Math.hypot(px, pz);
      if (rr > 1e-4) {
        const ang = Math.atan2(pz, px);
        const ridge = Math.sin(ang * 4 + ph) * 0.14 + Math.cos(ang * 7 - ph) * 0.08;
        pos.setXYZ(k, px * (1 + ridge * (1 - 0.35 * yN)), py, pz * (1 + ridge * (1 - 0.35 * yN)));
      }
    }
    const px = cx + Math.cos(a) * r, pz = cz + Math.sin(a) * r;
    g.translate(px, h / 2 - 14, pz);
    g.computeVertexNormals();
    const base = new THREE.Color([0x1f1b22, 0x262129, 0x19161b][i % 3]);
    const glow = new THREE.Color(0xff5a1a);
    const cg = colored(g, base.getHex()), cp = cg.getAttribute('position'), cc = cg.getAttribute('color');
    for (let k = 0; k < cp.count; k++) {
      const yN = Math.max(0, Math.min(1, (cp.getY(k) + 14) / h));
      if (yN > 0.85) {
        const m = base.clone().lerp(glow, sm(0.85, 1.0, yN) * 0.85);
        cc.setXYZ(k, m.r, m.g, m.b);
      }
    }
    cones.push(cg);
  }
  decor.add(new THREE.Mesh(mergeGeometries(cones), flatMat));
}

// ---------------------------------------------------------------- set-pieces do Vulcao
function birdGeo() {
  return mergeGeometries([
    colored(box(0.55, 0.16, 0.24), 0x1e1c24),
    colored(box(0.28, 0.05, 0.95).translate(0, 0.06, 0.5), 0x2d2a35),
    colored(box(0.28, 0.05, 0.95).translate(0, 0.06, -0.5), 0x2d2a35),
  ]);
}

export function buildVolcanoSetPieces(track, { group, anims, rng, gy, atFrac, low }) {
  const liv = track.def.living || {};
  const { N, X, Z, TX, TZ, NX, NZ, ELEV, HW, ds } = track;
  const edgeAt = (k) => HW[k] + track.verge;

  // ---- 1. Pilares hexagonais da ponte de basalto mergulhando na lava (sempre abaixo do tabuleiro!)
  {
    const colMat = new THREE.MeshStandardMaterial({ map: volcanoRockTexture(), color: 0x35313d, roughness: 0.92, flatShading: true });
    const cols = [];
    for (const b of track.def.bridges || []) {
      const a = Math.floor(b.from * N), z = Math.ceil(b.to * N);
      const step = Math.max(2, Math.round(12 / ds));
      for (let i = a; i <= z; i += step) {
        const k = ((i % N) + N) % N, yaw = Math.atan2(TZ[k], TX[k]);
        const h = ELEV[k] + 4.5, yMid = ELEV[k] - 0.15 - h * 0.5;
        for (const sg of [-1, 1]) {
          const o = (HW[k] * 0.7) * sg;
          cols.push(M4.compose(P.set(X[k] + NX[k] * o, yMid, Z[k] + NZ[k] * o), Q.setFromEuler(E.set(0, -yaw, 0)), SC.set(2.3, h, 2.3)).clone());
        }
      }
    }
    if (cols.length) {
      const im = new THREE.InstancedMesh(cyl(0.68, 0.85, 1, 6), colMat, cols.length);
      cols.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = !low;
      group.add(im);
    }
  }

  // ---- 2. Tubo de lava iluminado por dentro com costelas de rocha e veios incandescentes
  if (track.def.lavaTube) {
    const { from, to } = track.def.lavaTube;
    const a = Math.floor(from * N), b = Math.ceil(to * N);
    const step = Math.max(2, Math.round(8 / ds));
    const wallRocks = [], glowStrips = [], floorGlow = [];
    for (let i = a; i <= b; i += step) {
      const k = ((i % N) + N) % N;
      const yaw = Math.atan2(TZ[k], TX[k]), hw = edgeAt(k) + 1.2, y = ELEV[k];
      for (const sg of [-1, 1]) {
        wallRocks.push(M4.compose(P.set(X[k] + NX[k] * (hw + 3.4) * sg, y + 4.2, Z[k] + NZ[k] * (hw + 3.4) * sg), Q.setFromEuler(E.set(0, -yaw + k * 0.25, 0)), SC.set(10.5, 10.0, 8.0)).clone());
        wallRocks.push(M4.compose(P.set(X[k] + NX[k] * hw * 0.96 * sg, y + 8.2, Z[k] + NZ[k] * hw * 0.96 * sg), Q.setFromEuler(E.set(0, -yaw, 0)), SC.set(6.5, 3.0, hw * 0.48)).clone());
        glowStrips.push(M4.compose(P.set(X[k] + NX[k] * (hw - 0.15) * sg, y + 2.5 + (i % 3) * 0.65, Z[k] + NZ[k] * (hw - 0.15) * sg), Q.setFromEuler(E.set(0, -yaw, 0.22 * sg)), SC.set(6.0, 0.45, 0.42)).clone());
        floorGlow.push(M4.compose(P.set(X[k] + NX[k] * (hw - 0.5) * sg, y + 0.12, Z[k] + NZ[k] * (hw - 0.5) * sg), Q.setFromEuler(E.set(0, -yaw, 0)), SC.set(7.5, 0.25, 0.85)).clone());
      }
    }
    const obsidianM = new THREE.MeshStandardMaterial({ map: volcanoRockTexture(), color: 0x332e38, roughness: 0.92, flatShading: true });
    const veinM = new THREE.MeshBasicMaterial({ color: 0xff7b20, toneMapped: false });
    for (const [arr, geo, mat] of [[wallRocks, new THREE.DodecahedronGeometry(0.75, 0), obsidianM], [glowStrips, box(1, 1, 1), veinM], [floorGlow, box(1, 1, 1), veinM]]) {
      if (!arr.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, arr.length);
      arr.forEach((m, i) => im.setMatrixAt(i, m));
      group.add(im);
    }
    anims.push((t) => { veinM.color.setRGB(1.0, 0.42 + 0.18 * Math.sin(t * 4), 0.1); });
  }

  // ---- 3. Fumarolas soltando colunas de vapor sulfuroso
  {
    const vents = [];
    for (const z of liv.fumaroles || []) {
      const n = Math.round((low ? 0.6 : 1) * (z.count || 8));
      for (let k = 0; k < n; k++) {
        const f = z.from + rng() * (z.to - z.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        const side = rng() < 0.5 ? -1 : 1;
        const p = atFrac(f, side * (HW[i] + 9 + rng() * 14));
        if (!track.chasmContains(p.x, p.z) && (!track.terrain || !track.terrain.waterAt(p.x, p.z))) {
          vents.push({ x: p.x, y: p.y, z: p.z, ph: rng() * 10 });
        }
      }
    }
    if (vents.length) {
      const moundGeo = mergeGeometries([
        colored(cyl(0.8, 1.7, 1.1, 7).translate(0, 0.55, 0), 0x453b35),
        colored(cyl(0.55, 0.85, 0.35, 7).translate(0, 1.05, 0), 0xc7952c),
      ]);
      const mIm = new THREE.InstancedMesh(moundGeo, flatMat, vents.length);
      vents.forEach((v, i) => mIm.setMatrixAt(i, M4.compose(P.set(v.x, v.y - 0.1, v.z), Q.setFromEuler(E.set(0, v.ph, 0)), SC.setScalar(1.2))));
      group.add(mIm);

      const per = 4;
      const puffMat = new THREE.MeshBasicMaterial({ color: 0xe6ddd0, transparent: true, opacity: 0.32, depthWrite: false });
      const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.0, 0), puffMat, vents.length * per);
      puffs.frustumCulled = false;
      group.add(puffs);
      anims.push((t) => {
        vents.forEach((v, vi) => {
          for (let q = 0; q < per; q++) {
            const u = (t * 0.45 + v.ph + q / per) % 1;
            const s = 0.6 + u * 2.4;
            puffs.setMatrixAt(vi * per + q, M4.compose(P.set(v.x + Math.sin(t + q) * u * 1.5, v.y + 1.1 + u * 9.5, v.z + Math.cos(t + q) * u * 1.2), Q.setFromEuler(E.set(u * 2, t, 0)), SC.setScalar(s)));
          }
        });
        puffs.instanceMatrix.needsUpdate = true;
      });
    }
  }

  // ---- 4. Cinza caindo no ar e relampago vulcanico nas nuvens de cinza ao longe
  {
    const ashN = low ? 90 : 200;
    const ash = Array.from({ length: ashN }, () => ({
      x: (rng() - 0.5) * 1400, y: 2 + rng() * 48, z: (rng() - 0.5) * 1300, sp: 4 + rng() * 6, ph: rng() * 10, ember: rng() < 0.2,
    }));
    const ashIm = new THREE.InstancedMesh(box(0.45, 0.45, 0.45), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), ashN);
    ashIm.frustumCulled = false;
    const tc = new THREE.Color();
    ash.forEach((a, i) => ashIm.setColorAt(i, tc.setHex(a.ember ? 0xff7020 : 0x5c5760)));
    if (ashIm.instanceColor) ashIm.instanceColor.needsUpdate = true;
    group.add(ashIm);

    // nuvem de tempestade vulcanica no cone norte com clarao eletrico ocasional
    const storm = new THREE.Mesh(new THREE.SphereGeometry(220, 12, 8).scale(1.6, 0.42, 1.3), new THREE.MeshBasicMaterial({ color: 0x261d26, transparent: true, opacity: 0.72, depthWrite: false }));
    storm.position.set(160, 130, -760);
    const boltMat = new THREE.MeshBasicMaterial({ color: 0xd9b8ff, transparent: true, opacity: 0, toneMapped: false });
    const bolt = new THREE.Mesh(box(6, 95, 6).rotateZ(0.22), boltMat);
    bolt.position.set(160, 82, -740);
    group.add(storm, bolt);

    anims.push((t) => {
      ash.forEach((a, i) => {
        const y = ((a.y - t * a.sp) % 52 + 52) % 52;
        const x = a.x + Math.sin(t * 0.7 + a.ph) * 6;
        ashIm.setMatrixAt(i, M4.compose(P.set(x, y, a.z), Q.setFromEuler(E.set(t + a.ph, t * 1.4, 0)), SC.setScalar(a.ember ? 1.15 : 0.85)));
      });
      ashIm.instanceMatrix.needsUpdate = true;
      const cyc = (t * 0.31) % 1;
      const flash = cyc > 0.94 ? Math.sin(((cyc - 0.94) / 0.06) * Math.PI * 3) : 0;
      boltMat.opacity = Math.max(0, flash);
      storm.material.color.setHex(flash > 0.25 ? 0x623b7a : 0x261d26);
    });
  }

  // ---- 5. Bandos de passaros escapando sobre as areas de erupcao
  {
    const list = [];
    for (const z of liv.birds || []) {
      const n = Math.round((low ? 0.6 : 1) * (z.count || 6));
      for (let k = 0; k < n; k++) {
        const p = atFrac(z.from + rng() * (z.to - z.from), (rng() - 0.5) * 45);
        list.push({ cx: p.x, cz: p.z, r: 14 + rng() * 20, alt: p.y + 18 + rng() * 16, sp: 0.7 + rng() * 0.5, ph: rng() * 6.28 });
      }
    }
    if (list.length) {
      const im = new THREE.InstancedMesh(birdGeo(), flatMat, list.length);
      im.frustumCulled = false;
      group.add(im);
      anims.push((t) => {
        list.forEach((b, i) => {
          const a = t * b.sp + b.ph;
          const x = b.cx + Math.cos(a) * b.r, z = b.cz + Math.sin(a) * b.r;
          const y = b.alt + Math.sin(t * 2.5 + b.ph) * 2.5;
          E.set(0.15 * Math.sin(t * 9 + b.ph), -(a + Math.PI / 2), 0.25);
          im.setMatrixAt(i, M4.compose(P.set(x, y, z), Q.setFromEuler(E), SC.setScalar(1.1)));
        });
        im.instanceMatrix.needsUpdate = true;
      });
    }
  }
}
