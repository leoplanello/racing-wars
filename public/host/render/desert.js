// Death Mountain (theme.kind 'desert'): texturas em canvas de cascalho/areia/rocha estratificada,
// recoloracao do terreno em arenito vermelho e ocre, mesas planas no horizonte, ponte de corda
// sem guarda-corpo, arco natural de pedra, tunel da mina com trilhos e lampioes, cidade fantasma
// (calcadoes de madeira), fenos rolantes (tumbleweeds), abutres em circulos e cavalos selvagens.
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

const flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
const smoothMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), SC = new THREE.Vector3(), M4 = new THREE.Matrix4();
const cyl = (rt, rb, h, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// ---------------------------------------------------------------- texturas procedurais do deserto
export const desertGravelTexture = memo(() => {
  const S = 512;
  return toTex(seamless(S, 311, (g, rng) => {
    g.fillStyle = '#a6552f'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rng() < 0.5 ? `rgba(196,112,62,${0.12 + rng() * 0.16})` : `rgba(116,52,26,${0.1 + rng() * 0.15})`;
      g.beginPath(); g.ellipse(rng() * S, rng() * S, 8 + rng() * 26, 4 + rng() * 14, rng() * 3.14, 0, 7); g.fill();
    }
    for (let i = 0; i < 3600; i++) {
      const k = rng();
      g.fillStyle = k < 0.35 ? 'rgba(222,150,98,.45)' : k < 0.7 ? 'rgba(130,62,32,.48)' : 'rgba(84,38,20,.42)';
      g.fillRect(rng() * S, rng() * S, 1.5 + rng() * 3.2, 1.5 + rng() * 2.8);
    }
  }));
});

export const desertDirtTexture = memo(() => {
  const S = 512;
  return toTex(seamless(S, 317, (g, rng) => {
    g.fillStyle = '#924b2a'; g.fillRect(0, 0, S, S);
    for (const u of [0.22, 0.4, 0.6, 0.78]) {
      g.strokeStyle = 'rgba(78,36,18,.32)'; g.lineWidth = 22;
      g.beginPath();
      for (let y = 0; y <= S; y += 8) {
        const x = u * S + Math.sin((y / S) * Math.PI * 2 + u * 6) * 2.5;
        if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 2400; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(198,120,72,.22)' : 'rgba(66,30,14,.22)';
      g.fillRect(rng() * S, rng() * S, 2 + rng() * 4, 2 + rng() * 3);
    }
  }));
});

export const desertSandTexture = memo(() => {
  const S = 512;
  return toTex(seamless(S, 331, (g, rng) => {
    g.fillStyle = '#c86f3e'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 16) {
      g.strokeStyle = 'rgba(232,148,96,.24)'; g.lineWidth = 5;
      g.beginPath();
      for (let x = 0; x <= S; x += 16) {
        const yy = y + Math.sin((x / S) * Math.PI * 4 + y * 0.05) * 4;
        if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
      }
      g.stroke();
    }
    for (let i = 0; i < 2200; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(244,174,120,.25)' : 'rgba(138,64,30,.2)';
      g.fillRect(rng() * S, rng() * S, 1.5 + rng() * 2, 1.5 + rng() * 2);
    }
  }));
});

export const desertRockTexture = memo(() => {
  const S = 512;
  return toTex(seamless(S, 349, (g, rng) => {
    g.fillStyle = '#9b4423'; g.fillRect(0, 0, S, S);
    const cols = ['#843318', '#b5562d', '#cb723d', '#6d2814', '#aa4c26'];
    for (let y = 0; y < S; y += 18) {
      g.fillStyle = cols[Math.floor(rng() * cols.length)];
      g.globalAlpha = 0.35 + rng() * 0.25;
      g.fillRect(0, y, S, 8 + rng() * 14);
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(60,20,10,.26)' : 'rgba(235,148,96,.2)';
      g.fillRect(rng() * S, rng() * S, 2 + rng() * 6, 1 + rng() * 3);
    }
  }));
});

export function desertRoadMaterials() {
  return {
    dirt: new THREE.MeshStandardMaterial({ map: desertDirtTexture(), roughness: 0.96, side: THREE.DoubleSide }),
    sand: new THREE.MeshStandardMaterial({ map: desertSandTexture(), roughness: 0.95, side: THREE.DoubleSide }),
    gravel: new THREE.MeshStandardMaterial({ map: desertGravelTexture(), roughness: 1, side: THREE.DoubleSide }),
    verge: new THREE.MeshStandardMaterial({ map: desertGravelTexture(), color: 0xdca07b, roughness: 1, side: THREE.DoubleSide }),
    skirt: new THREE.MeshStandardMaterial({ map: desertRockTexture(), roughness: 0.96, side: THREE.DoubleSide }),
    wallRock: new THREE.MeshStandardMaterial({ map: desertRockTexture(), roughness: 0.96 }),
  };
}

// ---------------------------------------------------------------- terreno estratificado + rochas/arbustos secos
const PAL = {
  floor: new THREE.Color(0xb65e33),
  gravel: new THREE.Color(0xc57441),
  ochre: new THREE.Color(0xd68c4d),
  terracotta: new THREE.Color(0x9b4122),
  redRock: new THREE.Color(0x843118),
  darkBand: new THREE.Color(0x5c2010),
  roadDust: new THREE.Color(0x9e5430),
  chasmFloor: new THREE.Color(0x160905),
};

export function desertTerrain(view, track, { low = false, fast = false } = {}) {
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
      const n = hash(jx, jz), p1 = vnoise(x / 65, z / 65), p2 = vnoise(x / 180 + 7, z / 180 - 3);
      if (h < -14) {
        c.copy(PAL.darkBand).lerp(PAL.chasmFloor, sm(-14, -28, h));
        rockA.setX(k, 0.9);
      } else {
        const rel = Math.max(0, h) / pk;
        c.copy(PAL.floor).lerp(PAL.gravel, sm(0.3, 0.75, p1)).lerp(PAL.ochre, sm(0.55, 0.9, p2) * 0.55);
        c.lerp(PAL.terracotta, sm(0.08, 0.36, rel));
        c.lerp(PAL.redRock, sm(0.32, 0.65, rel) * 0.85);
        const steep = sm(0.08, 0.25, slope) * sm(0.2, 4.0, Math.abs(h));
        c.lerp(PAL.redRock, steep * 0.75);
        // estratos horizontais de arenito vermelho/ocre nas paredes e ravina
        const band = 0.5 + 0.5 * Math.sin(h * 1.45 + p2 * 4.5);
        if (steep > 0.15 || h > 6 || h < -2) c.lerp(band > 0.52 ? PAL.ochre : PAL.darkBand, (0.28 + steep * 0.38));
        if (RD[k] < 14 && h > -0.5) c.lerp(PAL.roadDust, (1 - sm(1, 12, RD[k])) * 0.6);
        rockA.setX(k, Math.max(0.35, Math.max(sm(0.1, 0.4, rel), steep)));
      }
      c.multiplyScalar(0.92 + n * 0.16);
      col.setXYZ(k, c.r, c.g, c.b);
    }
  }
  col.needsUpdate = true;
  rockA.needsUpdate = true;

  // textura de cascalho/arenito no material do terreno
  const rTex = desertRockTexture();
  view.mesh.material.onBeforeCompile = (sh) => {
    sh.uniforms.rockD = { value: rTex };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', ['#include <common>', 'uniform sampler2D rockD;'].join(NL))
      .replace('#include <map_fragment>', [
        'vec4 d1 = texture2D( map, vMapUv * 0.85 );',
        'vec4 d2 = texture2D( rockD, vMapUv * 0.22 );',
        'diffuseColor *= mix( d1, d2, 0.45 );',
      ].join(NL));
  };
  view.mesh.material.needsUpdate = true;

  const decor = new THREE.Group();
  if (fast) return decor;

  // matacões e pedras alaranjadas/vermelhas e arbustos secos (sagebrush) fora das pistas
  const rng = makeRng(613);
  const rockSpots = [], scrubSpots = [];
  let guard = (low ? 220 : 650) * 28;
  const maxRocks = low ? 220 : 650;
  while (rockSpots.length < maxRocks && guard-- > 0) {
    const jx = 2 + Math.floor(rng() * (nx - 5)), jz = 2 + Math.floor(rng() * (nz - 5)), k = jz * nx + jx, h = H[k];
    if (h < -1 || h > pk * 0.85 || T.CORR[k]) continue;
    const x = x0 + (jx + rng() - 0.5) * cell, z = z0 + (jz + rng() - 0.5) * cell;
    rockSpots.push([x, h - 0.15, z, 0.7 + rng() * 1.9, rng() * 6.28]);
  }
  guard = (low ? 320 : 950) * 24;
  const maxScrub = low ? 320 : 950;
  while (scrubSpots.length < maxScrub && guard-- > 0) {
    const jx = 2 + Math.floor(rng() * (nx - 5)), jz = 2 + Math.floor(rng() * (nz - 5)), k = jz * nx + jx, h = H[k];
    if (h < 0 || h > 26 || T.CORR[k]) continue;
    const x = x0 + (jx + rng() - 0.5) * cell, z = z0 + (jz + rng() - 0.5) * cell;
    if (vnoise(x / 75, z / 75) < 0.36) continue;
    scrubSpots.push([x, h, z, 0.65 + rng() * 0.9, rng() * 6.28]);
  }
  const inst = (geo, list, mat, tintFn) => {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    const tc = new THREE.Color();
    list.forEach(([x, y, z, s, yaw], i) => {
      E.set(0, yaw, 0); Q.setFromEuler(E);
      im.setMatrixAt(i, M4.compose(P.set(x, y, z), Q, SC.set(s * 1.2, s * (0.8 + rng() * 0.5), s)));
      if (tintFn) { tintFn(tc, i); im.setColorAt(i, tc); }
    });
    im.count = list.length;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = !low;
    decor.add(im);
  };
  inst(new THREE.DodecahedronGeometry(1.5, 0), rockSpots, new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), (tc) => tc.setHSL(0.04 + rng() * 0.03, 0.5, 0.34 + rng() * 0.16));
  inst(new THREE.IcosahedronGeometry(0.95, 0), scrubSpots, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), (tc) => tc.setHSL(0.14 + rng() * 0.09, 0.32, 0.36 + rng() * 0.14));
  return decor;
}

/** Mesas planas vermelhas estratificadas ao redor do horizonte (substituem montanhas nevadas). */
export function buildDesertHorizon(decor, cx, cz, span, rng, low) {
  const mesas = [];
  const count = low ? 9 : 16;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rng() * 0.28;
    const r = Math.max(600, span + 260) + rng() * 160;
    const h = 110 + rng() * 140;
    const w = 130 + rng() * 100;
    const g = new THREE.CylinderGeometry(w * (0.45 + rng() * 0.2), w, h, 14, 5);
    const pos = g.getAttribute('position');
    const ph = i * 2.1 + 0.3;
    for (let k = 0; k < pos.count; k++) {
      const px = pos.getX(k), py = pos.getY(k), pz = pos.getZ(k);
      const yN = (py + h / 2) / h;
      const rr = Math.hypot(px, pz);
      if (rr > 1e-4) {
        const ang = Math.atan2(pz, px);
        const step = Math.sin(ang * 3 + ph) * 0.16 + Math.cos(ang * 5 - ph) * 0.09;
        const sc = 1 + step * (1 - 0.3 * yN);
        pos.setXYZ(k, px * sc, py, pz * sc);
      }
    }
    const px = cx + Math.cos(a) * r, pz = cz + Math.sin(a) * r;
    g.translate(px, h / 2 - 14, pz);
    g.computeVertexNormals();
    const base = new THREE.Color([0x9f4322, 0xb8582e, 0x8b341a][i % 3]);
    const bandC = new THREE.Color(0xd28546), darkC = new THREE.Color(0x5e2212);
    const cg = colored(g, base.getHex()), cp = cg.getAttribute('position'), cc = cg.getAttribute('color');
    for (let k = 0; k < cp.count; k++) {
      const ly = cp.getY(k) + 14;
      const stripe = Math.sin(ly * 0.18 + ph);
      const m = base.clone().lerp(stripe > 0 ? bandC : darkC, Math.abs(stripe) * 0.42);
      cc.setXYZ(k, m.r, m.g, m.b);
    }
    mesas.push(cg);
  }
  decor.add(new THREE.Mesh(mergeGeometries(mesas), flatMat));
}

// ---------------------------------------------------------------- set-pieces e fauna do deserto
function vultureGeo() {
  return mergeGeometries([
    colored(new THREE.SphereGeometry(0.45, 7, 5).scale(1.6, 0.55, 0.65), 0x26211e),
    colored(new THREE.SphereGeometry(0.2, 6, 4).translate(0.75, 0.14, 0), 0xb85b4e),
    colored(box(0.45, 0.05, 1.9).translate(-0.05, 0.1, 1.05).rotateX(-0.08), 0x1e1916),
    colored(box(0.45, 0.05, 1.9).translate(-0.05, 0.1, -1.05).rotateX(0.08), 0x1e1916),
    colored(box(0.32, 0.05, 0.65).translate(0.0, 0.12, 2.2), 0x564d44),
    colored(box(0.32, 0.05, 0.65).translate(0.0, 0.12, -2.2), 0x564d44),
  ]);
}

function horseGeo() {
  return mergeGeometries([
    colored(box(2.0, 0.85, 0.72).translate(0, 1.25, 0), 0xffffff),
    colored(box(0.45, 0.95, 0.42).rotateZ(-0.45).translate(1.05, 1.75, 0), 0xffffff),
    colored(box(0.7, 0.38, 0.36).rotateZ(0.2).translate(1.38, 2.1, 0), 0xffffff),
    colored(box(0.14, 0.8, 0.14).translate(-1.02, 1.15, 0), 0x241710),
    ...[[-0.7, 0.24], [-0.7, -0.24], [0.7, 0.24], [0.7, -0.24]].map(([x, z]) => colored(box(0.16, 0.9, 0.16).translate(x, 0.45, z), 0x2b1d14)),
  ]);
}

function tumbleGeo() {
  const rings = [];
  for (let i = 0; i < 6; i++) {
    const t = new THREE.TorusGeometry(0.95 + (i % 2) * 0.14, 0.055, 4, 10);
    t.rotateX(i * 0.95); t.rotateY(i * 1.15); t.rotateZ(i * 0.7);
    rings.push(colored(t, i % 2 ? 0x9b7948 : 0x7a5c34));
  }
  return mergeGeometries(rings);
}

export function buildDesertSetPieces(track, { group, anims, rng, gy, atFrac, low }) {
  const liv = track.def.living || {};
  const { N, X, Z, TX, TZ, NX, NZ, ELEV, BRIDGE, HW, ds } = track;
  const edgeAt = (k) => HW[k] + track.verge;

  // ---- 1. Ponte de corda sem guarda-corpo: pilares de madeira nas cabeceiras e cordas pendentes abaixo do tabuleiro
  {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6e4726, roughness: 0.95 });
    const rope = new THREE.MeshStandardMaterial({ color: 0xb98d56, roughness: 1 });
    const pylons = [], cables = [], ties = [];
    for (const b of track.def.bridges || []) {
      const a0 = ((Math.floor(b.from * N) % N) + N) % N;
      const b0 = ((Math.floor(b.to * N) % N) + N) % N;
      for (const k of [a0, b0]) {
        const yaw = Math.atan2(TZ[k], TX[k]);
        for (const sg of [-1, 1]) {
          const o = (edgeAt(k) + 0.55) * sg;
          pylons.push(M4.compose(P.set(X[k] + NX[k] * o, ELEV[k] + 2.2, Z[k] + NZ[k] * o), Q.setFromEuler(E.set(0, -yaw, 0)), SC.set(0.75, 5.2, 0.75)).clone());
        }
      }
      const step = Math.max(2, Math.round(7 / ds));
      let lenIdx = Math.floor(b.from * N), endIdx = Math.ceil(b.to * N);
      if (b.to < b.from) endIdx += N;
      const spanN = Math.max(1, endIdx - lenIdx);
      for (let i = lenIdx; i < endIdx; i += step) {
        const k0 = ((i % N) + N) % N, k1 = (((Math.min(i + step, endIdx)) % N) + N) % N;
        const tMid = ((i - lenIdx) + step * 0.5) / spanN;
        const sag = Math.sin(tMid * Math.PI) * 3.8; // corda suspensa sob a ponte
        const topSag = Math.pow(Math.abs(tMid - 0.5) * 2, 1.4) * 3.4; // cabo superior preso nos porticos das cabeceiras
        for (const sg of [-1, 1]) {
          const o0 = (edgeAt(k0) + 0.5) * sg, o1 = (edgeAt(k1) + 0.5) * sg;
          const x0 = X[k0] + NX[k0] * o0, z0 = Z[k0] + NZ[k0] * o0;
          const x1 = X[k1] + NX[k1] * o1, z1 = Z[k1] + NZ[k1] * o1;
          const l = Math.hypot(x1 - x0, z1 - z0) || 1, yaw = Math.atan2(z1 - z0, x1 - x0);
          const yM = (ELEV[k0] + ELEV[k1]) * 0.5;
          cables.push(M4.compose(P.set((x0 + x1) / 2, yM - 0.55 - sag, (z0 + z1) / 2), Q.setFromEuler(E.set(0, -yaw, 0)), SC.set(l + 0.2, 0.22, 0.22)).clone());
          cables.push(M4.compose(P.set((x0 + x1) / 2, yM + 0.65 + topSag, (z0 + z1) / 2), Q.setFromEuler(E.set(0, -yaw, 0)), SC.set(l + 0.2, 0.2, 0.2)).clone());
          ties.push(M4.compose(P.set(x0, ELEV[k0] - (sag + 0.55) * 0.5, z0), Q.setFromEuler(E.set(0, -yaw, 0)), SC.set(0.2, Math.max(0.4, sag + 0.55), 0.2)).clone());
        }
      }
    }
    const mkIm = (list, geo, mat) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = !low;
      group.add(im);
    };
    mkIm(pylons, box(1, 1, 1), wood);
    mkIm(cables, box(1, 1, 1), rope);
    mkIm(ties, box(1, 1, 1), rope);
  }

  // ---- 2. Arco natural de pedra sobre a pista
  if (track.def.arch) {
    const f = track.def.arch.at;
    const p = atFrac(f, 0);
    const i = ((Math.floor(f * N) % N) + N) % N;
    const span = HW[i] + track.verge + 7.5;
    const parts = [];
    const shades = [0xb6552c, 0x9f4320, 0xc76838, 0x8d381b];
    for (let s = 0; s <= 14; s++) {
      const a = (s / 14) * Math.PI;
      const lz = Math.cos(a) * span, ly = 2.0 + Math.sin(a) * 14.5;
      const thick = 4.0 + (1 - Math.sin(a)) * 3.8;
      parts.push(colored(box(9.0 + (s % 2) * 1.6, thick, thick).rotateX(a).translate(0, ly, lz), shades[s % shades.length]));
    }
    parts.push(colored(new THREE.DodecahedronGeometry(7.2, 0).scale(1.3, 1.6, 1.15).translate(0, 2.5, span + 2.5), 0x8d381b));
    parts.push(colored(new THREE.DodecahedronGeometry(7.2, 0).scale(1.3, 1.6, 1.15).translate(0, 2.5, -(span + 2.5)), 0x9f4320));
    const mesh = new THREE.Mesh(mergeGeometries(parts), flatMat);
    mesh.castShadow = !low;
    mesh.receiveShadow = true;
    mesh.position.set(p.x, track.elevAt(f * track.length) - 0.5, p.z);
    mesh.rotation.y = -p.yaw;
    group.add(mesh);
  }

  // ---- 3. Tunel da mina abandonada + trilhos de ferro + lanternas penduradas
  if (track.def.mineTunnel) {
    const { from, to } = track.def.mineTunnel;
    const a = Math.floor(from * N), b = Math.ceil(to * N);
    const step = Math.max(2, Math.round(9 / ds));
    const posts = [], beams = [], rocks = [], lanternHeads = [], rails = [];
    for (let i = a; i <= b; i += step) {
      const k = ((i % N) + N) % N;
      const yaw = Math.atan2(TZ[k], TX[k]), hw = edgeAt(k) + 0.8, y = ELEV[k];
      for (const sg of [-1, 1]) {
        const px = X[k] + NX[k] * hw * sg, pz = Z[k] + NZ[k] * hw * sg;
        posts.push(M4.compose(P.set(px, y + 3.4, pz), Q.setFromEuler(E.set(0, -yaw, 0)), SC.set(1.0, 7.4, 1.0)).clone());
        // paredao de rocha e abobada lateral do portal da mina
        rocks.push(M4.compose(P.set(X[k] + NX[k] * (hw + 4.8) * sg, y + 4.8, Z[k] + NZ[k] * (hw + 4.8) * sg), Q.setFromEuler(E.set(0, -yaw + k * 0.3, 0)), SC.set(11.5, 11.5, 8.8)).clone());
        rocks.push(M4.compose(P.set(X[k] + NX[k] * hw * 0.85 * sg, y + 8.6, Z[k] + NZ[k] * hw * 0.85 * sg), Q.setFromEuler(E.set(0, -yaw + 0.4, 0)), SC.set(9.5, 3.4, hw * 0.65)).clone());
      }
      beams.push(M4.compose(P.set(X[k], y + 6.9, Z[k]), Q.setFromEuler(E.set(0, -yaw, 0)), SC.set(1.05, 0.95, hw * 2 + 2.4)).clone());
      // ripas transversais de madeira escorando o teto do tunel
      beams.push(M4.compose(P.set(X[k], y + 7.45, Z[k]), Q.setFromEuler(E.set(0, -yaw, 0)), SC.set(4.5, 0.45, 0.6)).clone());
      lanternHeads.push([X[k], y + 6.1, Z[k], k]);
    }
    // trilhos enferrujados acompanhando o patio da mina
    const rA = Math.floor((from - 0.015) * N), rB = Math.ceil((to + 0.032) * N);
    for (let i = rA; i < rB; i += 2) {
      const k = ((i % N) + N) % N, k1 = (((i + 2) % N) + N) % N;
      const yaw = Math.atan2(TZ[k], TX[k]), len = Math.hypot(X[k1] - X[k], Z[k1] - Z[k]) + 0.2;
      for (const sg of [-1, 1]) {
        for (const rOff of [-0.55, 0.55]) {
          const d = (HW[k] + 0.9) * sg + rOff;
          rails.push(M4.compose(P.set((X[k] + X[k1]) * 0.5 + NX[k] * d, ELEV[k] + 0.08, (Z[k] + Z[k1]) * 0.5 + NZ[k] * d), Q.setFromEuler(E.set(0, -yaw, 0)), SC.set(len, 0.16, 0.14)).clone());
        }
      }
    }
    const timberM = new THREE.MeshStandardMaterial({ color: 0x5c3a1f, roughness: 0.92 });
    const stoneM = new THREE.MeshStandardMaterial({ map: desertRockTexture(), color: 0x74331d, roughness: 1, flatShading: true });
    const ironM = new THREE.MeshStandardMaterial({ color: 0x4b403c, roughness: 0.55, metalness: 0.65 });
    for (const [arr, geo, mat] of [[posts, box(1, 1, 1), timberM], [beams, box(1, 1, 1), timberM], [rocks, new THREE.DodecahedronGeometry(0.75, 0), stoneM], [rails, box(1, 1, 1), ironM]]) {
      if (!arr.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, arr.length);
      arr.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = !low;
      group.add(im);
    }
    if (lanternHeads.length) {
      const lIm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 7, 5), new THREE.MeshBasicMaterial({ color: 0xffc15e, toneMapped: false }), lanternHeads.length);
      group.add(lIm);
      anims.push((t) => {
        lanternHeads.forEach(([x, y, z, k], i) => {
          const sw = Math.sin(t * 2.5 + k) * 0.22;
          lIm.setMatrixAt(i, M4.compose(P.set(x + sw, y, z), Q.setFromEuler(E.set(0, 0, 0)), SC.set(1, 1 + 0.1 * Math.sin(t * 9 + k), 1)));
        });
        lIm.instanceMatrix.needsUpdate = true;
      });
    }
  }

  // ---- 4. Fenos rolantes (tumbleweeds) atravessando o planalto ao vento
  {
    const items = [];
    for (const z of liv.tumbleweeds || []) {
      const n = Math.round((low ? 0.6 : 1) * (z.count || 5));
      for (let k = 0; k < n; k++) {
        const f = z.from + rng() * (z.to - z.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        items.push({ s: f * track.length, lat0: (rng() - 0.5) * 2 * (HW[i] + 10), speed: 6 + rng() * 6, r: 0.9 + rng() * 0.45, ph: rng() * 10 });
      }
    }
    if (items.length) {
      const im = new THREE.InstancedMesh(tumbleGeo(), flatMat, items.length);
      im.frustumCulled = false; im.castShadow = !low;
      group.add(im);
      anims.push((t) => {
        items.forEach((b, i) => {
          const ss = b.s + Math.sin(t * 0.25 + b.ph) * 28;
          const pt = track.pointAt(ss);
          const lat = b.lat0 + Math.cos(t * 0.45 + b.ph) * 18;
          const x = pt.x + pt.nx * lat, z = pt.z + pt.nz * lat;
          const hop = Math.abs(Math.sin(t * 4.5 + b.ph)) * 0.7;
          const y = (Math.abs(lat) <= HW[pt.idx] + track.verge ? track.elevAt(ss) : gy(x, z)) + b.r * 0.85 + hop;
          E.set(t * 3.5 + b.ph, t * 2.1, t * 4.2);
          im.setMatrixAt(i, M4.compose(P.set(x, y, z), Q.setFromEuler(E), SC.setScalar(b.r)));
        });
        im.instanceMatrix.needsUpdate = true;
      });
    }
  }

  // ---- 5. Abutres voando em circulos altos
  {
    const list = [];
    for (const z of liv.vultures || []) {
      const n = Math.round((low ? 0.6 : 1) * (z.count || 5));
      for (let k = 0; k < n; k++) {
        const p = atFrac(z.from + rng() * (z.to - z.from), (rng() - 0.5) * 70);
        list.push({ cx: p.x, cz: p.z, r: 16 + rng() * 24, alt: p.y + 24 + rng() * 14, sp: (rng() < 0.5 ? 1 : -1) * (0.35 + rng() * 0.25), ph: rng() * 6.28, s: 0.9 + rng() * 0.4 });
      }
    }
    if (list.length) {
      const im = new THREE.InstancedMesh(vultureGeo(), flatMat, list.length);
      im.frustumCulled = false;
      group.add(im);
      anims.push((t) => {
        list.forEach((v, i) => {
          const a = t * v.sp + v.ph;
          const x = v.cx + Math.cos(a) * v.r, z = v.cz + Math.sin(a) * v.r;
          const yaw = a + (v.sp > 0 ? Math.PI / 2 : -Math.PI / 2);
          E.set(0.08 * Math.sin(t * 3 + v.ph), -yaw, v.sp > 0 ? 0.25 : -0.25);
          im.setMatrixAt(i, M4.compose(P.set(x, v.alt + Math.sin(t * 1.4 + v.ph) * 1.6, z), Q.setFromEuler(E), SC.setScalar(v.s)));
        });
        im.instanceMatrix.needsUpdate = true;
      });
    }
  }

  // ---- 6. Manada de cavalos selvagens galopando ao lado da pista
  {
    const hList = [];
    for (const z of liv.horses || []) {
      const n = z.count || 5;
      for (let k = 0; k < n; k++) {
        hList.push({ f0: z.from, f1: z.to, ph: k * 0.14 + rng() * 0.05, lat: (z.side || 1) * (29 + k * 3.5), sp: 0.032 + rng() * 0.008, color: [0x7c4322, 0x3b2316, 0xc49556, 0x5c3018, 0x9b572d][k % 5] });
      }
    }
    if (hList.length) {
      const im = new THREE.InstancedMesh(horseGeo(), smoothMat, hList.length);
      im.frustumCulled = false; im.castShadow = !low;
      const c = new THREE.Color();
      hList.forEach((h, i) => im.setColorAt(i, c.setHex(h.color)));
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      group.add(im);
      anims.push((t) => {
        hList.forEach((h, i) => {
          const span = h.f1 - h.f0;
          const f = h.f0 + ((t * h.sp + h.ph) % 1) * span;
          const pt = track.pointAt(f * track.length);
          const x = pt.x + pt.nx * h.lat, z = pt.z + pt.nz * h.lat;
          const y = gy(x, z) + Math.abs(Math.sin(t * 11 + i)) * 0.35;
          const yaw = Math.atan2(pt.tz, pt.tx);
          E.set(0, -yaw, Math.sin(t * 11 + i) * 0.08);
          im.setMatrixAt(i, M4.compose(P.set(x, y, z), Q.setFromEuler(E), SC.setScalar(1.2)));
        });
        im.instanceMatrix.needsUpdate = true;
      });
    }
  }
}
