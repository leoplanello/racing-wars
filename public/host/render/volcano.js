// Vulcao (theme.kind 'volcano'): cinzas vulcanicas, rocha basaltica escura, shader animado de lago de lava,
// vulcoes fumegantes com cratera incandescente no horizonte, tubo de lava iluminado por dentro, fumarolas com vapor,
// cinza caindo + relampagos nas nuvens e bandos de passaros em fuga. Tudo procedural.
import { tileInstances } from './tiles.js';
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
    g.fillStyle = '#a4603e'; g.fillRect(0, 0, S, S); // terra vermelha tropical
    for (const u of [0.22, 0.4, 0.6, 0.78]) {
      g.strokeStyle = 'rgba(80,38,20,.3)'; g.lineWidth = 22;
      g.beginPath();
      for (let y = 0; y <= S; y += 8) {
        const x = u * S + Math.sin((y / S) * Math.PI * 2 + u * 6) * 2.5;
        if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(200,140,96,.24)' : 'rgba(70,34,18,.22)';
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
    verge: new THREE.MeshStandardMaterial({ map: volcanoDirtTexture(), color: 0xcfa486, roughness: 1, side: THREE.DoubleSide }),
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
  // ilha tropical
  sand: new THREE.Color(0xf0dcaa),
  wetSand: new THREE.Color(0xc9b080),
  jungle: new THREE.Color(0x3f8a34),
  jungleDark: new THREE.Color(0x2a6526),
  grass: new THREE.Color(0x6fae45),
  redDirt: new THREE.Color(0xa0573a),
  cliff: new THREE.Color(0x6d6255),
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

  // distancia (em celulas) ate o canal de lava mais proximo: rocha preta e brasa so perto da lava e no alto do vulcao
  const LV = T.LAVA, LD = new Float32Array(nx * nz).fill(99);
  if (LV) {
    for (let k = 0; k < LD.length; k++) if (LV[k]) LD[k] = 0;
    for (let pass = 0; pass < 2; pass++) { // chamfer em duas varreduras
      for (let jz = 0; jz < nz; jz++) for (let jx = 0; jx < nx; jx++) {
        const k = jz * nx + jx;
        if (jx > 0) LD[k] = Math.min(LD[k], LD[k - 1] + 1);
        if (jz > 0) LD[k] = Math.min(LD[k], LD[k - nx] + 1);
      }
      for (let jz = nz - 1; jz >= 0; jz--) for (let jx = nx - 1; jx >= 0; jx--) {
        const k = jz * nx + jx;
        if (jx < nx - 1) LD[k] = Math.min(LD[k], LD[k + 1] + 1);
        if (jz < nz - 1) LD[k] = Math.min(LD[k], LD[k + nx] + 1);
      }
    }
  }
  const SD = T.SD;
  const c = new THREE.Color();
  for (let jz = 0; jz < nz; jz++) {
    for (let jx = 0; jx < nx; jx++) {
      const k = jz * nx + jx;
      const x = x0 + jx * cell, z = z0 + jz * cell, h = H[k];
      const gx = (hAt(jx + 1, jz) - hAt(jx - 1, jz)) / (2 * cell);
      const gz = (hAt(jx, jz + 1) - hAt(jx, jz - 1)) / (2 * cell);
      const slope = 1 - 1 / Math.hypot(gx, 1, gz);
      const n = hash(jx, jz), p1 = vnoise(x / 65, z / 65), p2 = vnoise(x / 18, z / 18);
      const ld = LD[k] * cell; // u ate a lava
      const volc = Math.max(sm(20, 48, h), 1 - sm(10, 70, ld)); // encosta alta ou vale de lava: rocha vulcanica
      if (LV && LV[k] && h < 0.2) {
        c.copy(PAL.basalt).lerp(PAL.ember, sm(0.2, -1.6, h) * 0.85).lerp(PAL.glowRim, sm(-0.7, -2.0, h) * 0.7);
      } else {
        // selva/grama por baixo, areia perto do mar, rocha nas encostas ingremes, basalto no vulcao
        c.copy(PAL.jungle).lerp(PAL.jungleDark, sm(0.35, 0.75, p1)).lerp(PAL.grass, sm(0.55, 0.85, p2) * 0.5);
        c.lerp(PAL.cliff, sm(0.12, 0.3, slope) * 0.85);
        const sd = SD ? SD[k] : -999;
        if (sd > -999) { const beach = sm(-100, -45, sd); c.lerp(PAL.sand, beach); if (sd > -6) c.lerp(PAL.wetSand, sm(-6, 2, sd)); }
        if (h < -0.4 && !(LV && LV[k])) c.lerp(PAL.wetSand, 0.7); // fundo de lago
        const rock = new THREE.Color().copy(PAL.ash).lerp(PAL.scoria, sm(0.3, 0.8, p1)).lerp(PAL.basalt, sm(0.3, 0.9, h / pk));
        c.lerp(rock, volc);
        if (h / pk > 0.82) c.lerp(PAL.ember, sm(0.82, 0.99, h / pk) * 0.5); // boca da cratera brilhando
        if (RD[k] < 10 && volc < 0.5 && sd < -85) c.lerp(PAL.redDirt, (1 - sm(1, 9, RD[k])) * 0.55); // terra vermelha na beira da estrada
      }
      c.multiplyScalar(0.92 + n * 0.14);
      col.setXYZ(k, c.r, c.g, c.b);
      rockA.setX(k, 0.25 + volc * 0.5);
    }
  }
  col.needsUpdate = true;
  rockA.needsUpdate = true;

  const rTex = volcanoRockTexture();
  const baseCompile = view.mesh.material.onBeforeCompile; // detalhe de grama/rocha por vertice do terreno comum
  view.mesh.material.onBeforeCompile = (sh, r) => {
    baseCompile(sh, r);
    sh.uniforms.rockV = { value: rTex };
    sh.fragmentShader = sh.fragmentShader
      .replace('uniform sampler2D grassMap;', ['uniform sampler2D grassMap;', 'uniform sampler2D rockV;'].join(NL))
      .replace('diffuseColor *= mix( grassD, rockD, vRock ) * macro;', [
        'diffuseColor *= mix( grassD, rockD, vRock ) * macro;',
        'diffuseColor.rgb *= mix( vec3(1.0), texture2D( rockV, vMapUv * 0.25 ).rgb * 3.2, smoothstep( 0.5, 0.75, vRock ) * 0.55 );',
      ].join(NL));
  };
  view.mesh.material.customProgramCacheKey = () => 'volcanoIsland';
  view.mesh.material.needsUpdate = true;

  if (view.water && T.lavaLake) { // lago de lava: toda a agua vira lava
    view.waterMat = makeLavaMaterial();
    view.water.material = view.waterMat;
  }
  if (view.lava) { view.lavaMat = makeLavaMaterial(); view.lava.material = view.lavaMat; } // canais de lava (mar continua mar)

  const decor = new THREE.Group();
  if (fast) return decor;

  // vegetacao da ilha (sem colisao, fora da faixa da pista): coqueiros na praia, selva densa, arbustos; pedras so no vulcao
  const rng = makeRng(709);
  const volcAt = (k) => Math.max(sm(20, 48, H[k]), 1 - sm(10, 70, LD[k] * cell));
  const pick = (want, ok) => {
    const out = [];
    let guard = want * 40;
    while (out.length < want && guard-- > 0) {
      const jx = 2 + Math.floor(rng() * (nx - 5)), jz = 2 + Math.floor(rng() * (nz - 5)), k = jz * nx + jx;
      if (T.CORR[k] || H[k] < 0.3 || !ok(k, jx, jz)) continue;
      const x = x0 + (jx + rng() - 0.5) * cell, z = z0 + (jz + rng() - 0.5) * cell;
      out.push([x, T.heightAt(x, z) - 0.15, z, rng()]);
    }
    return out;
  };
  const sdOf = (k) => (SD ? SD[k] : -999);
  const inst = (geo, mat, list, scl) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, y, z, r], i) => { E.set(0, r * 6.28, 0); Q.setFromEuler(E); const sc = scl(r); im.setMatrixAt(i, M4.compose(P.set(x, y, z), Q, SC.set(sc, sc * (0.9 + r * 0.25), sc))); });
    im.castShadow = !low;
    tileInstances(decor, im, 240, null, 0, 340);
  };
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true, side: THREE.DoubleSide });
  // coqueiro: tronco curvo + leque de folhas + cocos
  const palmParts = [];
  for (let q = 0; q < 6; q++) palmParts.push(colored(cyl(0.32 - q * 0.02, 0.38 - q * 0.02, 1.7, 6).translate(q * 0.18, 0.85 + q * 1.6, 0).rotateZ(-q * 0.03), 0x8a6a45));
  for (let q = 0; q < 7; q++) {
    const ang = (q / 7) * Math.PI * 2;
    palmParts.push(colored(new THREE.PlaneGeometry(4.6, 1.0).translate(2.3, 0, 0).rotateX(Math.PI / 2).rotateZ(-0.45).rotateY(ang).translate(1.1, 10.1, 0), q % 2 ? 0x3e8f3a : 0x2f7a30));
  }
  palmParts.push(colored(new THREE.IcosahedronGeometry(0.42, 0).translate(1.3, 9.6, 0.3), 0x6b4a22), colored(new THREE.IcosahedronGeometry(0.42, 0).translate(0.9, 9.5, -0.4), 0x6b4a22));
  const palmG = mergeGeometries(palmParts);
  inst(palmG, leafMat, pick(low ? 160 : 420, (k) => sdOf(k) > -75 && sdOf(k) < -14 && volcAt(k) < 0.4), (r) => 0.85 + r * 0.45);
  // arvores de selva (copas largas em camadas) e arvores menores
  const jungleA = mergeGeometries([
    colored(cyl(0.45, 0.75, 7, 6).translate(0, 3.5, 0), 0x5e4630),
    colored(new THREE.IcosahedronGeometry(4.2, 0).scale(1.3, 0.75, 1.3).translate(0, 8.2, 0), 0x2f7a2c),
    colored(new THREE.IcosahedronGeometry(3.0, 0).translate(2.2, 9.8, 0.8), 0x3f9236),
    colored(new THREE.IcosahedronGeometry(2.8, 0).translate(-2.0, 9.4, -1.2), 0x276b27),
  ]);
  const jungleB = mergeGeometries([
    colored(cyl(0.3, 0.5, 4, 6).translate(0, 2, 0), 0x6b5236),
    colored(new THREE.IcosahedronGeometry(2.6, 0).translate(0, 5.2, 0), 0x4c9a3a),
    colored(new THREE.IcosahedronGeometry(1.8, 0).translate(1.2, 6.4, 0.5), 0x5aab45),
  ]);
  const bush = mergeGeometries([
    colored(new THREE.IcosahedronGeometry(1.4, 0).scale(1.3, 0.8, 1.3).translate(0, 0.7, 0), 0x3d8a33),
    colored(new THREE.IcosahedronGeometry(0.9, 0).translate(0.9, 1.1, 0.3), 0x56a842),
    colored(new THREE.ConeGeometry(0.25, 0.5, 5).translate(-0.6, 1.4, 0.4), 0xe0408a), // flor
  ]);
  const green = (k) => volcAt(k) < 0.3 && sdOf(k) < -55 && H[k] < 30;
  inst(jungleA, leafMat, pick(low ? 700 : 1900, (k, jx, jz) => green(k) && vnoise((x0 + jx * cell) / 90, (z0 + jz * cell) / 90) > 0.32), (r) => 0.85 + r * 0.6);
  inst(jungleB, leafMat, pick(low ? 400 : 1100, green), (r) => 0.8 + r * 0.5);
  inst(bush, leafMat, pick(low ? 300 : 900, (k) => volcAt(k) < 0.45 && sdOf(k) < -20 && H[k] < 34), (r) => 0.8 + r * 0.8);
  // pedras de lava so na parte vulcanica
  const rockList = pick(low ? 160 : 420, (k) => volcAt(k) > 0.55 && H[k] < pk * 0.85);
  if (rockList.length) {
    const im = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true }), rockList.length);
    const tc = new THREE.Color();
    rockList.forEach(([x, y, z, r], i) => {
      E.set(0, r * 6.28, 0); Q.setFromEuler(E);
      const s = 0.7 + r * 1.9;
      im.setMatrixAt(i, M4.compose(P.set(x, y, z), Q, SC.set(s * 1.15, s * (0.85 + r * 0.5), s)));
      im.setColorAt(i, tc.setHSL(0.03, 0.08, 0.16 + r * 0.14));
    });
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = !low;
    tileInstances(decor, im, 240, null, 0, 340);
  }
  return decor;
}

/** Vulcoes escuros com cratera brilhante no horizonte. */
export function buildVolcanoHorizon(decor, cx, cz, span, rng, low) {
  // ilhas verdes baixas espalhadas no mar aberto (o unico vulcao e o da propria ilha)
  const parts = [];
  const count = low ? 5 : 9;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rng() * 0.4;
    const r = Math.max(1500, span + 900) + rng() * 400;
    const h = 30 + rng() * 60, w = 120 + rng() * 160;
    const px = cx + Math.cos(a) * r, pz = cz + Math.sin(a) * r;
    parts.push(colored(new THREE.SphereGeometry(w, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, h / w, 0.7 + rng() * 0.5).translate(px, -2, pz), [0x3f7d3a, 0x4b8a40, 0x356f33][i % 3]));
    parts.push(colored(new THREE.CylinderGeometry(w * 1.05, w * 1.12, 2, 14).scale(1, 1, 0.75 + rng() * 0.4).translate(px, -1.5, pz), 0xe8d6a4));
  }
  decor.add(new THREE.Mesh(mergeGeometries(parts), flatMat));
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

  // ---- 4. Fumaca saindo da cratera do vulcao (o marco da ilha) e brilho na boca
  {
    const pk = (track.def.terrain?.peaks || [])[0];
    if (pk) {
      const top = track.terrain ? track.terrain.heightAt(pk.x, pk.z) : pk.h;
      const glow = new THREE.Mesh(new THREE.CircleGeometry(pk.plateau ? pk.plateau * 0.8 : 30, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff6a1a, toneMapped: false }));
      glow.position.set(pk.x, top + 0.6, pk.z);
      const per = low ? 10 : 18;
      const smokeMat = new THREE.MeshStandardMaterial({ color: 0xbdb6b0, roughness: 1, transparent: true, opacity: 0.8, flatShading: true });
      const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), smokeMat, per);
      smoke.frustumCulled = false;
      group.add(glow, smoke);
      anims.push((t) => {
        for (let q = 0; q < per; q++) {
          const u = (t * 0.03 + q / per) % 1;
          const s = 14 + u * 46;
          smoke.setMatrixAt(q, M4.compose(P.set(pk.x + u * 120 + Math.sin(q * 2.1) * 12, top + 8 + u * 170, pk.z + u * 40 + Math.cos(q * 1.7) * 12), Q.identity(), SC.set(s, s * 0.8, s)));
        }
        smoke.instanceMatrix.needsUpdate = true;
        glow.material.color.setRGB(1, 0.4 + 0.1 * Math.sin(t * 2), 0.1);
      });
    }
  }

  // ---- 5. Papagaios coloridos voando em circulos sobre a selva
  {
    const list = [];
    for (const z of liv.birds || []) {
      const n = Math.round((low ? 0.6 : 1) * (z.count || 6));
      for (let k = 0; k < n; k++) {
        const p = atFrac(z.from + rng() * (z.to - z.from), (rng() - 0.5) * 60);
        list.push({ cx: p.x, cz: p.z, r: 10 + rng() * 18, alt: p.y + 12 + rng() * 10, sp: 0.8 + rng() * 0.6, ph: rng() * 6.28 });
      }
    }
    if (list.length) {
      const im = new THREE.InstancedMesh(birdGeo(), new THREE.MeshStandardMaterial({ roughness: 0.7, flatShading: true }), list.length);
      im.frustumCulled = false;
      const tc = new THREE.Color(), cols = [0xe23a2a, 0x2a7ae2, 0x29b34a, 0xf2c21b];
      list.forEach((b, i) => im.setColorAt(i, tc.setHex(cols[i % cols.length])));
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      group.add(im);
      anims.push((t) => {
        list.forEach((b, i) => {
          const a = t * b.sp + b.ph;
          E.set(0.15 * Math.sin(t * 9 + b.ph), -(a + Math.PI / 2), 0.25);
          im.setMatrixAt(i, M4.compose(P.set(b.cx + Math.cos(a) * b.r, b.alt + Math.sin(t * 2.5 + b.ph) * 2.5, b.cz + Math.sin(a) * b.r), Q.setFromEuler(E), SC.setScalar(1.3)));
        });
        im.instanceMatrix.needsUpdate = true;
      });
    }
  }

  // ---- 6. Cachoeira caindo do penhasco no lago, com espuma e nevoa
  const wf = track.def.waterfall;
  if (wf) {
    const [c, ctx] = canvas(64, 256);
    ctx.fillStyle = '#bfe9ff'; ctx.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 140; i++) { ctx.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.5})`; ctx.fillRect(Math.random() * 64, Math.random() * 256, 1 + Math.random() * 2, 10 + Math.random() * 40); }
    const tex = toTex(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 1);
    const fallMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(wf.width, wf.top + 1.5, 1, 1).translate(0, (wf.top + 1.5) / 2 - 1.1, 0), fallMat);
    sheet.position.set(wf.x, 0, wf.z); sheet.rotation.y = wf.yaw;
    // A lâmina sai do topo do penhasco e avança até o lago.
    sheet.geometry.attributes.position.setZ(0, -25);
    sheet.geometry.attributes.position.setZ(1, -25);
    const mistMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
    const mist = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mistMat, 10);
    mist.frustumCulled = false;
    group.add(sheet, mist);
    anims.push((t) => {
      tex.offset.y = (t * 1.4) % 1;
      for (let q = 0; q < 10; q++) {
        const u = (t * 0.5 + q / 10) % 1, a = q * 0.63;
        mist.setMatrixAt(q, M4.compose(P.set(wf.x + Math.cos(wf.yaw) * (Math.sin(a) * wf.width * 0.45) + Math.sin(wf.yaw) * (3 + u * 6), -0.5 + u * 5, wf.z - Math.sin(wf.yaw) * (Math.sin(a) * wf.width * 0.45) + Math.cos(wf.yaw) * (3 + u * 6)), Q.identity(), SC.setScalar(2 + u * 3)));
      }
      mist.instanceMatrix.needsUpdate = true;
    });
  }

  // ---- 7. Plantacao de abacaxi em fileiras dos dois lados da estrada
  const pf = track.def.pineapples;
  if (pf) {
    const plant = mergeGeometries([
      ...[0, 1, 2, 3, 4, 5, 6].map((q) => colored(new THREE.ConeGeometry(0.12, 1.3, 4).translate(0, 0.65, 0).rotateZ(0.55).rotateY((q / 7) * Math.PI * 2), q % 2 ? 0x4f8a3a : 0x3d7530)),
      colored(new THREE.IcosahedronGeometry(0.32, 0).scale(1, 1.35, 1).translate(0, 0.75, 0), 0xe6a72a),
      colored(new THREE.ConeGeometry(0.16, 0.45, 5).translate(0, 1.25, 0), 0x3d7530),
    ]);
    const mats = [];
    const a = Math.floor(pf.from * N), b = Math.ceil(pf.to * N), step = Math.max(1, Math.round(2.2 / ds));
    for (let i = a; i <= b; i += step) {
      const k = ((i % N) + N) % N;
      for (const sg of [-1, 1]) for (let row = 0; row < (low ? 6 : 12); row++) {
        const d = (edgeAt(k) + 4 + row * 2.6) * sg;
        const x = X[k] + NX[k] * d + (rng() - 0.5) * 0.5, z = Z[k] + NZ[k] * d + (rng() - 0.5) * 0.5;
        if (track.terrain?.waterAt(x, z)) continue;
        mats.push(M4.compose(P.set(x, gy(x, z) - 0.05, z), Q.setFromEuler(E.set(0, rng() * 6.28, 0)), SC.setScalar(0.85 + rng() * 0.4)).clone());
      }
    }
    const im = new THREE.InstancedMesh(plant, flatMat, mats.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    group.add(im);
  }

  // ---- 8. Vila de casas de madeira coloridas sobre palafitas e barracas de frutas na beira da estrada
  const vl = track.def.village;
  if (vl) {
    const walls = [0xf28d8d, 0x8dd3f2, 0xf2d98d, 0xa3e39a, 0xd8a8f0, 0xffb871];
    const houseParts = (wall) => mergeGeometries([
      ...[[-2.4, -2], [2.4, -2], [-2.4, 2], [2.4, 2]].map(([x, z]) => colored(cyl(0.18, 0.18, 1.4, 5).translate(x, 0.7, z), 0x6b4a2c)),
      colored(box(5.6, 0.3, 4.8).translate(0, 1.5, 0), 0x8a6a45),
      colored(box(5.2, 3, 4.4).translate(0, 3.15, 0), wall),
      colored(new THREE.ConeGeometry(4.6, 2.2, 4).rotateY(Math.PI / 4).scale(1.15, 1, 1).translate(0, 5.75, 0), 0x7a3b22),
      colored(box(1.1, 1.9, 0.1).translate(0, 2.6, 2.22), 0x5c3a1e),
      colored(box(1, 0.9, 0.1).translate(-1.6, 3.4, 2.22), 0xbfe6ff),
    ]);
    const stall = mergeGeometries([
      colored(box(3, 1, 1.6).translate(0, 0.5, 0), 0x8a5a32),
      ...[[-1.4, -0.7], [1.4, -0.7], [-1.4, 0.7], [1.4, 0.7]].map(([x, z]) => colored(cyl(0.07, 0.07, 2.4, 4).translate(x, 1.2, z), 0x6b4a2c)),
      colored(box(3.4, 0.12, 2).translate(0, 2.45, 0), 0xe24a3a),
      ...[0, 1, 2, 3, 4, 5].map((q) => colored(new THREE.IcosahedronGeometry(0.22, 0).translate(-1.1 + q * 0.45, 1.15, (q % 2) * 0.3), [0xe6a72a, 0xf2e13a, 0x7fbf3a, 0xff6a2a][q % 4])),
    ]);
    const byWall = walls.map(() => []), stalls = [];
    const a = Math.floor(vl.from * N), b = Math.ceil(vl.to * N), step = Math.max(2, Math.round(15 / ds));
    let q = 0;
    for (let i = a; i <= b; i += step, q++) {
      const k = ((i % N) + N) % N, yaw = -Math.atan2(TZ[k], TX[k]);
      for (const sg of [-1, 1]) {
        const d = (edgeAt(k) + 9) * sg, x = X[k] + NX[k] * d, z = Z[k] + NZ[k] * d;
        if (track.terrain?.waterAt(x, z)) continue;
        byWall[(q * 2 + (sg > 0 ? 1 : 0)) % walls.length].push(M4.compose(P.set(x, gy(x, z) - 0.1, z), Q.setFromEuler(E.set(0, yaw + (sg > 0 ? Math.PI : 0), 0)), SC.setScalar(1)).clone());
        if (q % 2 === 0) { const ds2 = (edgeAt(k) + 3.2) * sg, sx = X[k] + NX[k] * ds2, sz = Z[k] + NZ[k] * ds2; stalls.push(M4.compose(P.set(sx, gy(sx, sz), sz), Q.setFromEuler(E.set(0, yaw, 0)), SC.setScalar(1)).clone()); }
      }
    }
    walls.forEach((w, wi) => {
      if (!byWall[wi].length) return;
      const im = new THREE.InstancedMesh(houseParts(w), flatMat, byWall[wi].length);
      byWall[wi].forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = !low;
      group.add(im);
    });
    if (stalls.length) {
      const im = new THREE.InstancedMesh(stall, flatMat, stalls.length);
      stalls.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = !low;
      group.add(im);
    }
  }

  // ---- 9. Macacos pulando na beira da estrada da selva
  {
    const list = [];
    for (const z of liv.monkeys || []) {
      const n = Math.round((low ? 0.6 : 1) * (z.count || 8));
      for (let k = 0; k < n; k++) {
        const f = z.from + rng() * (z.to - z.from), i = ((Math.floor(f * N) % N) + N) % N;
        const p = atFrac(f, (rng() < 0.5 ? -1 : 1) * (edgeAt(i) + 1.5 + rng() * 5));
        if (!track.terrain?.waterAt(p.x, p.z)) list.push({ x: p.x, y: p.y, z: p.z, ph: rng() * 6.28, yaw: rng() * 6.28 });
      }
    }
    if (list.length) {
      const monkey = mergeGeometries([
        colored(new THREE.IcosahedronGeometry(0.45, 0).scale(1, 1.2, 0.9).translate(0, 0.6, 0), 0x6b4428),
        colored(new THREE.IcosahedronGeometry(0.32, 0).translate(0, 1.25, 0.08), 0x6b4428),
        colored(new THREE.IcosahedronGeometry(0.2, 0).scale(1, 0.8, 0.6).translate(0, 1.2, 0.33), 0xd9b08a),
        colored(cyl(0.05, 0.07, 1.1, 4).rotateX(1.1).translate(0, 0.5, -0.6), 0x6b4428),
      ]);
      const im = new THREE.InstancedMesh(monkey, flatMat, list.length);
      im.frustumCulled = false;
      group.add(im);
      anims.push((t) => {
        list.forEach((m, i) => {
          const hop = Math.max(0, Math.sin(t * 3.2 + m.ph));
          im.setMatrixAt(i, M4.compose(P.set(m.x, m.y + hop * 1.4, m.z), Q.setFromEuler(E.set(0, m.yaw + Math.sin(t * 0.5 + m.ph), 0)), SC.setScalar(1.1)));
        });
        im.instanceMatrix.needsUpdate = true;
      });
    }
  }
}
