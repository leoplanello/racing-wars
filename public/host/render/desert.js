// Death Mountain (theme.kind 'desert'): texturas em canvas de cascalho/areia/rocha estratificada,
// recoloracao do terreno em arenito vermelho e ocre, mesas planas no horizonte, ponte de corda
// sem guarda-corpo, arco natural de pedra, tunel da mina com trilhos e lampioes, cidade fantasma
// (calcadoes de madeira), fenos rolantes (tumbleweeds), abutres em circulos e cavalos selvagens.
import { tileInstances } from './tiles.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '/sim/rng.js';
import { personGeo, OUTFITS, SKINS } from './people.js';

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
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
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
    g.fillStyle = '#b98852'; g.fillRect(0, 0, S, S);
    for (const u of [0.22, 0.4, 0.6, 0.78]) {
      g.strokeStyle = 'rgba(110,72,36,.28)'; g.lineWidth = 22;
      g.beginPath();
      for (let y = 0; y <= S; y += 8) {
        const x = u * S + Math.sin((y / S) * Math.PI * 2 + u * 6) * 2.5;
        if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 2400; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(226,186,128,.24)' : 'rgba(96,62,30,.22)';
      g.fillRect(rng() * S, rng() * S, 2 + rng() * 4, 2 + rng() * 3);
    }
  }));
});

export const desertSandTexture = memo(() => {
  const S = 512;
  return toTex(seamless(S, 331, (g, rng) => {
    g.fillStyle = '#d9a866'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 16) {
      g.strokeStyle = 'rgba(246,214,156,.3)'; g.lineWidth = 5;
      g.beginPath();
      for (let x = 0; x <= S; x += 16) {
        const yy = y + Math.sin((x / S) * Math.PI * 4 + y * 0.05) * 4;
        if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
      }
      g.stroke();
    }
    for (let i = 0; i < 2200; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(252,226,170,.3)' : 'rgba(150,98,48,.22)';
      g.fillRect(rng() * S, rng() * S, 1.5 + rng() * 2, 1.5 + rng() * 2);
    }
  }));
});

const plankTexture = memo(() => {
  const [c, g] = canvas(128, 64);
  g.fillStyle = '#8a5a34'; g.fillRect(0, 0, 128, 64);
  for (let y = 0; y < 64; y += 2) { g.fillStyle = `rgba(${60 + (y * 7) % 40},${36 + (y * 5) % 20},18,0.35)`; g.fillRect(0, y, 128, 1); }
  g.fillStyle = 'rgba(40,24,12,0.8)'; for (const x of [10, 118]) { g.beginPath(); g.arc(x, 32, 3, 0, 6.3); g.fill(); }
  return toTex(c);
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
  floor: new THREE.Color(0xdcae6c), // areia dourada das dunas
  gravel: new THREE.Color(0xcf9c5c),
  ochre: new THREE.Color(0xe9c486),
  terracotta: new THREE.Color(0x9b4122),
  redRock: new THREE.Color(0x843118),
  darkBand: new THREE.Color(0x5c2010),
  roadDust: new THREE.Color(0xc79a5f),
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
        c.lerp(PAL.terracotta, sm(0.3, 0.5, rel)); // dunas ficam em areia; a rocha vermelha so na mesa e nas paredes
        c.lerp(PAL.redRock, sm(0.45, 0.75, rel) * 0.85);
        const steep = sm(0.08, 0.25, slope) * sm(0.2, 4.0, Math.abs(h));
        c.lerp(PAL.redRock, steep * 0.75);
        // estratos horizontais de arenito vermelho/ocre nas paredes e ravina
        const band = 0.5 + 0.5 * Math.sin(h * 1.45 + p2 * 4.5);
        if (steep > 0.15 || h > 16 || h < -2) c.lerp(band > 0.52 ? PAL.ochre : PAL.darkBand, (0.28 + steep * 0.38));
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
    rockSpots.push([x, T.heightAt(x, z) - 0.15, z, 0.7 + rng() * 1.9, rng() * 6.28]); // altura no ponto exato (nao no centro da celula)
  }
  guard = (low ? 320 : 950) * 24;
  const maxScrub = low ? 320 : 950;
  while (scrubSpots.length < maxScrub && guard-- > 0) {
    const jx = 2 + Math.floor(rng() * (nx - 5)), jz = 2 + Math.floor(rng() * (nz - 5)), k = jz * nx + jx, h = H[k];
    if (h < 0 || h > 26 || T.CORR[k]) continue;
    const x = x0 + (jx + rng() - 0.5) * cell, z = z0 + (jz + rng() - 0.5) * cell;
    if (vnoise(x / 75, z / 75) < 0.36) continue;
    scrubSpots.push([x, T.heightAt(x, z) - 0.1, z, 0.65 + rng() * 0.9, rng() * 6.28]);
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
    tileInstances(decor, im, 240, null, 0, 340);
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

  // ---- 1. Ponte bamba de tabuas (BRIDGE 1): tabuas soltas, cordas de corrimao e cabeceiras de pedra apoiadas no chao.
  // O tabuleiro inteiro inclina com `hzLive.bridge.a` (sim/hazards.js); as tabuas sob os carros afundam um pouco.
  for (const b of track.def.bridges || []) {
    if (b.overpass) continue;
    const a0 = ((Math.floor(b.from * N) % N) + N) % N;
    let n = Math.ceil(b.to * N) - Math.floor(b.from * N);
    if (n < 0) n += N;
    const b0 = (a0 + n) % N;
    const mid = (a0 + (n >> 1)) % N;
    const cx = X[mid], cz = Z[mid], cy = ELEV[mid];
    const yaw = Math.atan2(TZ[mid], TX[mid]);
    const pivot = new THREE.Group();
    pivot.position.set(cx, cy, cz);
    pivot.rotation.order = 'YXZ';
    pivot.rotation.y = -yaw;
    group.add(pivot);
    // coordenadas locais do pivo: x ao longo da ponte, z para a lateral
    const loc = (k, d, y) => {
      const dx = X[k] + NX[k] * d - cx, dz = Z[k] + NZ[k] * d - cz;
      const c = Math.cos(yaw), sn = Math.sin(yaw);
      return [dx * c + dz * sn, y - cy, -dx * sn + dz * c];
    };
    const planks = [], ropes = [], posts = [];
    const step = Math.max(1, Math.round(1.25 / ds));
    for (let i = 0; i <= n; i += step) {
      const k = (a0 + i) % N, w = (HW[k] + 0.9) * 2;
      const [lx, ly, lz] = loc(k, 0, ELEV[k]);
      const jig = ((k * 7919) % 13) / 13 - 0.5; // tabuas desalinhadas
      planks.push({ m: [lx, ly - 0.12, lz, jig * 0.08, w * (0.94 + 0.06 * jig)], k });
    }
    const postStep = Math.max(2, Math.round(10 / ds));
    for (let i = 0; i <= n; i += postStep) {
      const k = (a0 + i) % N;
      for (const sg of [-1, 1]) {
        const [lx, ly, lz] = loc(k, sg * (HW[k] + 0.9), ELEV[k]);
        posts.push(M4.compose(P.set(lx, ly + 0.7, lz), Q.identity(), SC.set(0.28, 1.6, 0.28)).clone());
      }
    }
    // cordas de corrimao (catenaria entre os postes) e cordas inferiores
    const rstep = Math.max(2, Math.round(4 / ds));
    for (let i = 0; i < n; i += rstep) {
      const k0 = (a0 + i) % N, k1 = (a0 + Math.min(n, i + rstep)) % N;
      const tm = (i + rstep / 2) / n, sag = Math.sin(tm * Math.PI) * 1.2;
      for (const sg of [-1, 1]) {
        const p0 = loc(k0, sg * (HW[k0] + 0.9), ELEV[k0]), p1 = loc(k1, sg * (HW[k1] + 0.9), ELEV[k1]);
        const l = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) + 0.1;
        ropes.push(M4.compose(P.set((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 + 1.4 - sag * 0.25, (p0[2] + p1[2]) / 2), Q.identity(), SC.set(l, 0.12, 0.12)).clone());
        ropes.push(M4.compose(P.set((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 - 0.5 - sag, (p0[2] + p1[2]) / 2), Q.identity(), SC.set(l, 0.16, 0.16)).clone());
      }
    }
    const wood = new THREE.MeshStandardMaterial({ map: plankTexture(), color: 0xc9a27a, roughness: 0.95 });
    const rope = new THREE.MeshStandardMaterial({ color: 0xc8a06a, roughness: 1 });
    const postM = new THREE.MeshStandardMaterial({ color: 0x5c3a1f, roughness: 0.95 });
    const plankIm = new THREE.InstancedMesh(box(1.05, 0.22, 1), wood, planks.length);
    plankIm.castShadow = !low; plankIm.receiveShadow = true; plankIm.frustumCulled = false;
    pivot.add(plankIm);
    const setPlanks = (cars, t) => {
      planks.forEach((pl, i) => {
        const [x, y, z, rot, w] = pl.m;
        let dip = 0;
        if (cars) for (const c of cars) {
          if (!c.alive || !c.near) continue;
          const dk = Math.abs(c.near.idx - pl.k);
          if (dk < 4) dip = Math.max(dip, (1 - dk / 4) * 0.18);
        }
        E.set(0, rot, 0); Q.setFromEuler(E);
        plankIm.setMatrixAt(i, M4.compose(P.set(x, y - dip + Math.sin(t * 3 + i * 0.7) * 0.02, z), Q, SC.set(1, 1, w)));
      });
      plankIm.instanceMatrix.needsUpdate = true;
    };
    setPlanks(null, 0);
    for (const [list, mat] of [[ropes, rope], [posts, postM]]) {
      const im = new THREE.InstancedMesh(box(1, 1, 1), mat, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = !low;
      pivot.add(im);
    }
    // cabeceiras: blocos de pedra e portico de troncos assentados no terreno (fora do pivo: nao balancam)
    const stone = new THREE.MeshStandardMaterial({ map: desertRockTexture(), color: 0xb0734c, roughness: 1, flatShading: true });
    for (const [k, dir] of [[a0, -1], [b0, 1]]) {
      const ky = Math.atan2(TZ[k], TX[k]);
      const gz = gy(X[k], Z[k]);
      const abut = new THREE.Mesh(box(7, Math.max(2, ELEV[k] - gz + 3), HW[k] * 2 + 5), stone);
      abut.position.set(X[k] - TX[k] * dir * 2.5, (ELEV[k] + gz - 3) / 2 - 0.1, Z[k] - TZ[k] * dir * 2.5);
      abut.rotation.y = -ky;
      abut.castShadow = !low; abut.receiveShadow = true;
      group.add(abut);
      for (const sg of [-1, 1]) {
        const o = (HW[k] + 1.6) * sg;
        const post = new THREE.Mesh(cyl(0.45, 0.55, 6.5), postM);
        post.position.set(X[k] + NX[k] * o, ELEV[k] + 3.2, Z[k] + NZ[k] * o);
        post.castShadow = !low;
        group.add(post);
      }
      const beam = new THREE.Mesh(box(0.6, 0.6, HW[k] * 2 + 4.4), postM);
      beam.position.set(X[k], ELEV[k] + 6.1, Z[k]);
      beam.rotation.y = -ky;
      group.add(beam);
    }
    anims.push((t, dt, cars) => {
      const br = track.hzLive?.bridge;
      const a = br ? br.a : 0;
      pivot.rotation.x = a * 0.14 + Math.sin(t * 1.3) * 0.012; // inclina para o lado em que o sim empurra
      setPlanks(cars, t);
    });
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
  const mine = track.def.mineTunnel || track.def.tunnel; // a pista chama o tunel da mina de tunnel
  if (mine) {
    const { from, to } = mine;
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
        // sem abobada de pedra por cima: o teto do tunel some na camera de cima e nada pode tapar os carros
      }
      // sem vigas cruzando a pista: tapariam os carros na camera de cima; os lampioes ficam presos nas escoras
      for (const sg of [-1, 1]) lanternHeads.push([X[k] + NX[k] * (hw - 0.7) * sg, y + 5.4, Z[k] + NZ[k] * (hw - 0.7) * sg, k]);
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

  // ---- 7. Tunel dentro da montanha: abobada de rocha sobre a pista (o relevo ja forma as paredes), portais de pedra e
  // lampioes. Na camera de cima o teto fica quase transparente quando ha carro dentro; na camera de kart fica opaco (escuro).
  if (track.def.tunnel) {
    const { from, to, roof = 14 } = track.def.tunnel;
    const a = Math.floor(from * N), b = Math.ceil(to * N);
    const lamps = [];
    const step = Math.max(2, Math.round(6 / ds));
    // capa da montanha sobre o corte: segue o relevo original (`baseAt`, sem a estrada) e nunca fica abaixo do teto,
    // entao por fora a montanha parece inteira e a pista entra nela
    const T = track.terrain, LAT = 18, cols = 2 * LAT + 1;
    const tc = track.terrainMesh && track.terrainMesh.geometry.getAttribute('color'), capRef = PAL.terracotta.clone();
    const rows = [];
    for (let i = a; i <= b; i += step) rows.push(((i % N) + N) % N);
    const pos = new Float32Array(rows.length * cols * 3), colA = new Float32Array(rows.length * cols * 3), uv = new Float32Array(rows.length * cols * 2);
    const cc = new THREE.Color();
    rows.forEach((k, r) => {
      const W = edgeAt(k) + 26; // cobre o corte inteiro; nas bordas a capa encosta no relevo intacto
      for (let q = 0; q < cols; q++) {
        const lat = ((q - LAT) / LAT) * W;
        const x = X[k] + NX[k] * lat, z = Z[k] + NZ[k] * lat;
        const lid = ELEV[k] + roof - 4 + (1 - (lat / W) ** 2) * 3;
        const base = T ? T.baseAt(x, z) : lid;
        const y = Math.max(lid, base) - (Math.abs(lat) > W - 7 ? 2.5 : 0); // superficie original do morro (a borda afunda sob o relevo); nas bocas vira a face de pedra
        const o = (r * cols + q) * 3;
        pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
        uv[(r * cols + q) * 2] = x / 11; uv[(r * cols + q) * 2 + 1] = z / 11;
        // copia a cor do vertice do relevo intacto mais proximo (do outro lado do corte, ja colorido por desertTerrain)
        if (tc && T) {
          const jx = Math.round((x - T.box[0]) / T.cell), jz = Math.round((z - T.box[1]) / T.cell);
          const kk = Math.max(0, Math.min(T.nz - 1, jz)) * T.nx + Math.max(0, Math.min(T.nx - 1, jx));
          cc.setRGB(tc.getX(kk), tc.getY(kk), tc.getZ(kk));
          if (T.RD[kk] < 14) cc.copy(capRef); // vertice do corte (estrada): usa a cor media da borda
          else capRef.lerp(cc, 0.2);
        } else cc.copy(PAL.terracotta);
        colA[o] = cc.r; colA[o + 1] = cc.g; colA[o + 2] = cc.b;
      }
    });
    const idx = [];
    for (let r = 0; r < rows.length - 1; r++) for (let q = 0; q < cols - 1; q++) {
      const v = r * cols + q;
      idx.push(v, v + cols, v + 1, v + 1, v + cols, v + cols + 1);
    }
    const capGeo = new THREE.BufferGeometry();
    capGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    capGeo.setAttribute('color', new THREE.BufferAttribute(colA, 3));
    capGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    capGeo.setIndex(idx);
    capGeo.computeVertexNormals();
    // mesmo material do relevo (cor por vertice + shader de rocha), so que transparente para sumir com carro dentro
    const tm = track.terrainMat;
    const roofMat = tm ? tm.clone() : new THREE.MeshStandardMaterial({ map: desertRockTexture(), vertexColors: true, roughness: 1 });
    if (tm) { roofMat.onBeforeCompile = tm.onBeforeCompile; roofMat.customProgramCacheKey = () => 'desertCap'; }
    Object.assign(roofMat, { transparent: true, opacity: 1, side: THREE.DoubleSide });
    capGeo.setAttribute('aRock', new THREE.BufferAttribute(new Float32Array(rows.length * cols).fill(0.6), 1));
    const roofIm = new THREE.Mesh(capGeo, roofMat);
    roofIm.castShadow = true; roofIm.receiveShadow = true;
    group.add(roofIm);
    for (let i = a; i <= b; i += step * 2) {
      const k = ((i % N) + N) % N;
      for (const sg of [-1, 1]) lamps.push([X[k] + NX[k] * (edgeAt(k) - 0.4) * sg, ELEV[k] + 4.2, Z[k] + NZ[k] * (edgeAt(k) - 0.4) * sg]);
    }
    // forro interno (escuro) logo abaixo da abobada: na camera de kart o carro corre por dentro de um tunel de verdade
    const linGeo = [];
    for (let i = a; i < b; i += step) {
      const k = ((i % N) + N) % N, k1 = (((i + step) % N) + N) % N;
      const yaw = Math.atan2(Z[k1] - Z[k], X[k1] - X[k]), l = Math.hypot(X[k1] - X[k], Z[k1] - Z[k]) + 0.3;
      const g = box(l, 0.6, (edgeAt(k) + 1.5) * 2).rotateY(-yaw).translate((X[k] + X[k1]) / 2, ELEV[k] + roof - 6.5, (Z[k] + Z[k1]) / 2);
      linGeo.push(colored(g, 0x3a2418));
      for (const sg of [-1, 1]) linGeo.push(colored(box(l, roof - 6, 1.2).rotateY(-yaw).translate((X[k] + X[k1]) / 2 + NX[k] * (edgeAt(k) + 1.4) * sg, ELEV[k] + (roof - 6) / 2, (Z[k] + Z[k1]) / 2 + NZ[k] * (edgeAt(k) + 1.4) * sg), 0x5a3420));
    }
    const linMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity: 1 });
    const lining = new THREE.Mesh(mergeGeometries(linGeo), linMat);
    lining.castShadow = true;
    group.add(lining);
    // portais de pedra nas duas bocas
    for (const k of [((a % N) + N) % N, ((b % N) + N) % N]) {
      const yaw = Math.atan2(TZ[k], TX[k]), w = edgeAt(k) + 1.5;
      const fr = [];
      // arco de pedras irregulares (nada de viga reta) com escoras de madeira da mina e uma placa pequena
      for (let q = 0; q <= 10; q++) {
        const ang = (q / 10) * Math.PI, sz = 2.2 + ((q * 7 + k) % 4) * 0.45;
        fr.push(colored(new THREE.DodecahedronGeometry(sz, 0).rotateY(q * 1.3).translate(0, 0.6 + Math.sin(ang) * (roof - 6), Math.cos(ang) * (w + 0.6)), [0x8a4a2c, 0x9b5a34, 0x7a3f24][q % 3]));
      }
      for (const sg of [-1, 1]) fr.push(colored(box(0.5, roof - 6.5, 0.5).translate(0.8, (roof - 6.5) / 2, (w - 0.8) * sg), 0x5c3a1e));
      fr.push(colored(box(0.5, 0.5, w * 2 - 1).translate(0.8, roof - 6.6, 0), 0x5c3a1e));
      fr.push(colored(box(0.3, 0.9, 3.4).translate(1.1, roof - 5.6, 0), 0xe8d3a0)); // placa "MINA"
      const m = new THREE.Mesh(mergeGeometries(fr), flatMat);
      m.position.set(X[k], ELEV[k], Z[k]); m.rotation.y = -yaw; m.castShadow = !low;
      group.add(m);
    }
    const lIm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 7, 5), new THREE.MeshBasicMaterial({ color: 0xffc15e, toneMapped: false }), lamps.length);
    lamps.forEach(([x, y, z], i) => lIm.setMatrixAt(i, M4.makeTranslation(x, y, z)));
    group.add(lIm);
    const s0 = from * track.length, len = (to - from) * track.length;
    let op = 1;
    roofIm.userData.ownShadow = lining.userData.ownShadow = true; // a sombra delas liga e desliga aqui embaixo, nao no Culler
    anims.push((t, dt, cars) => {
      let inside = false;
      if (cars && !track.kartView) for (const c of cars) if (c.alive && c.near && track.wrapS(c.near.s - s0 + 20) < len + 40) { inside = true; break; }
      const want = inside ? 0.12 : 1;
      op += (want - op) * Math.min(1, (dt || 0.016) * 4);
      roofMat.opacity = op; linMat.opacity = op;
      roofMat.depthWrite = linMat.depthWrite = op > 0.95;
      roofIm.castShadow = lining.castShadow = op > 0.5;
    });
  }

  // ---- 8. Manchas de areia fofa (sim: sandPatches) + areia trazida pelo vento nas pontas do asfalto (so visual:
  // quebra a borda reta entre a rua da cidade e o deserto)
  const drifts = (liv.sandDrifts || []).map((d) => { const q = atFrac(d.at, d.d ?? 0); return { x: q.x, z: q.z, y: q.y, r: d.r ?? 8 }; });
  const patches = [...(track.sandPatches || []), ...drifts];
  if (patches.length) {
    const [c, g] = canvas(128, 128);
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    gr.addColorStop(0, 'rgba(240,206,150,0.95)'); gr.addColorStop(0.7, 'rgba(226,186,128,0.8)'); gr.addColorStop(1, 'rgba(220,180,120,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(190,150,96,0.55)'; g.lineWidth = 2;
    for (let y = 20; y < 110; y += 9) { g.beginPath(); g.moveTo(12, y); g.bezierCurveTo(40, y - 5, 80, y + 6, 116, y); g.stroke(); }
    const mat = new THREE.MeshStandardMaterial({ map: toTex(c), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4 });
    const geo = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); pos.setY(i, Math.max(0, 1 - (x * x + z * z)) * 0.06); }
    const im = new THREE.InstancedMesh(geo, mat, patches.length);
    patches.forEach((p, i) => { E.set(0, i * 1.7, 0); Q.setFromEuler(E); im.setMatrixAt(i, M4.compose(P.set(p.x, p.y + 0.05, p.z), Q, SC.set(p.r * 1.1, 6, p.r))); });
    im.receiveShadow = true;
    group.add(im);
  }

  // ---- 9. Acampamento: barracas, fogueira acesa, troncos e carroca
  if (liv.camp) {
    const p = atFrac(liv.camp.at, liv.camp.lat);
    const parts = [];
    const tents = [[0, 0, 0xd8a24a], [8, -5, 0x3f7a8c], [-7, -6, 0xb5432e], [4, 8, 0xe8dcc0]];
    for (const [x, z, col] of tents) {
      parts.push(colored(new THREE.ConeGeometry(2.6, 3.2, 4).rotateY(Math.PI / 4).translate(x, 1.6, z), col));
      parts.push(colored(box(0.8, 1.8, 0.05).translate(x, 0.9, z + 1.85), 0x2b1d14));
    }
    for (let k = 0; k < 6; k++) { const a = k * 1.05; parts.push(colored(cyl(0.22, 0.22, 2.2).rotateZ(Math.PI / 2).rotateY(a).translate(Math.cos(a) * 3.4, 0.25, Math.sin(a) * 3.4 + 0), 0x5c3a1e)); }
    parts.push(colored(cyl(0.9, 1.1, 0.4, 10).translate(0, 0.2, 0), 0x55504a)); // pedras da fogueira
    // carroca coberta
    parts.push(colored(box(4.4, 0.9, 2.2).translate(-12, 1.4, 4), 0x7a4a24));
    parts.push(colored(cyl(1.3, 1.3, 4.2, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(-12, 1.85, 4), 0xf1e6cf));
    for (const [x, z] of [[-13.5, 2.8], [-10.5, 2.8], [-13.5, 5.2], [-10.5, 5.2]]) parts.push(colored(cyl(0.7, 0.7, 0.15, 10).rotateX(Math.PI / 2).translate(x, 0.7, z), 0x3b2a1c));
    const camp = new THREE.Mesh(mergeGeometries(parts), flatMat);
    camp.position.set(p.x, gy(p.x, p.z), p.z);
    camp.rotation.y = -p.yaw;
    camp.castShadow = !low; camp.receiveShadow = true;
    group.add(camp);
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.8, 7), new THREE.MeshBasicMaterial({ color: 0xffa02a, toneMapped: false, transparent: true, opacity: 0.9 }));
    fire.position.set(p.x, gy(p.x, p.z) + 0.9, p.z);
    group.add(fire);
    anims.push((t) => { fire.scale.set(1 + Math.sin(t * 13) * 0.12, 1 + Math.sin(t * 17 + 1) * 0.25, 1 + Math.cos(t * 11) * 0.12); fire.rotation.y = t * 2; });
  }

  // ---- 11. Estacas de madeira com refletor vermelho/branco marcando as bordas da trilha (ninguem se perde na areia)
  {
    const tun = track.def.tunnel, mats = [];
    const every = Math.max(4, Math.round(16 / ds));
    for (let i = 0; i < N; i += every) {
      const f = i / N;
      if (BRIDGE[i] || (tun && f > tun.from - 0.004 && f < tun.to + 0.004) || f > 0.955 || f < 0.04) continue;
      for (const sg of [-1, 1]) {
        const d = (edgeAt(i) + 0.8) * sg, x = X[i] + NX[i] * d, z = Z[i] + NZ[i] * d, y = gy(x, z);
        if (Math.abs(y - ELEV[i]) > 2.5) continue;
        E.set(0, -Math.atan2(TZ[i], TX[i]), 0); Q.setFromEuler(E);
        mats.push([M4.compose(P.set(x, y, z), Q, SC.setScalar(1)).clone(), sg]);
      }
    }
    const post = mergeGeometries([colored(box(0.22, 1.5, 0.22).translate(0, 0.75, 0), 0x6b4a2e), colored(box(0.24, 0.3, 0.24).translate(0, 1.35, 0), 0xf2f2f2)]);
    const refl = colored(box(0.25, 0.22, 0.25).translate(0, 1.12, 0), 0xe0352b);
    const im = new THREE.InstancedMesh(mergeGeometries([post, refl]), flatMat, mats.length);
    mats.forEach(([m], i) => im.setMatrixAt(i, m));
    im.castShadow = !low;
    group.add(im);
  }

  // ---- 10. Tiroteio de faroeste (so cenario): bandidos de preto contra o xerife e seus ajudantes, cada grupo atras de
  // barris e caixotes do MESMO lado da pista, atirando um no outro (o tiro nunca cruza a pista nem acerta carro).
  // Clarao no cano, risco do tiro e estampido (track.gunfire: main.js toca o som so com a cena na tela).
  if (track.def.gunfight?.length) {
    const BANDIT = [[0x1d1d22, 0x2a2a30, 0x111114, 'brim'], [0x3a2418, 0x1d1d22, 0x111114, 'brim']];
    const LAW = OUTFITS.cowboy;
    const shooters = [];
    const byGeo = new Map();
    const cover = [];
    track.gunfire = [];
    // Plano 2.0: o tiro nao pode atravessar predio (antes, na vila, o xerife ficava a 33 u, atras das fachadas a 24 u, e o
    // risco cruzava o saloon). Testa o arranjo da pista e, se algum tiro bater em colisor solido (ou alguem ficar dentro
    // de um), poe os dois grupos frente a frente AO LONGO da calcada, do mesmo lado, em varias faixas ate achar um limpo.
    const solids = (track.scenery?.colliders || []).filter((c) => c.beh?.solid || c.kind === 'house');
    const inside = (x, z) => solids.some((c) => !c.dead && Math.hypot(c.x - x, c.z - z) < c.r + 0.7);
    const crosses = (a, b) => solids.some((c) => {
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
      const u = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / l2));
      return Math.hypot(a.x + dx * u - c.x, a.z + dz * u - c.z) < c.r + 0.3;
    });
    const wrap = (f) => ((f % 1) + 1) % 1;
    const layouts = (gf) => {
      const out = [(team, k) => atFrac(wrap(gf.at + (k - 1) * 0.0035 + (team ? 0.002 : -0.002)), gf.side * ((team ? gf.b : gf.a) + (k % 2) * 2.5))];
      for (const lat of [gf.a, gf.a - 1.5, gf.a + 1.5, gf.a + 3, gf.a - 3, track.HW[track.idxAt(gf.at * track.length)] + 1.5]) for (const sep of [0.009, 0.007, 0.011, 0.005]) {
        out.push((team, k) => atFrac(wrap(gf.at + (team ? sep : -sep) / 2 + (team ? 1 : -1) * k * 0.0011), gf.side * (lat + (k % 2) * 1.8)));
      }
      return out;
    };
    for (const gf of track.def.gunfight) {
      let pos = null;
      for (const lay of layouts(gf)) {
        const p = [0, 1].map((team) => [0, 1, 2].map((k) => lay(team, k)));
        const cov = (a, b) => { const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: a.x + ((b.x - a.x) / l) * 2.2, z: a.z + ((b.z - a.z) / l) * 2.2 }; };
        const ok = [0, 1, 2].every((k) => !crosses(p[0][k], p[1][k]) && !inside(p[0][k].x, p[0][k].z) && !inside(p[1][k].x, p[1][k].z)
          && !inside(cov(p[0][k], p[1][k]).x, cov(p[0][k], p[1][k]).z) && !inside(cov(p[1][k], p[0][k]).x, cov(p[1][k], p[0][k]).z));
        if (ok || !pos) pos = p;
        if (ok) break;
      }
      for (const team of [0, 1]) {
        for (let k = 0; k < 3; k++) {
          const p = pos[team][k], foe = pos[1 - team][k];
          const y = gy(p.x, p.z);
          const o = team ? LAW[k % LAW.length] : BANDIT[k % 2];
          const key = team + ':' + (k % 3);
          if (!byGeo.has(key)) {
            // 1.1.2: arma visivel na mao (rifle com coronha de madeira ou revolver), cano para a frente (+x)
            const gun = team ? [colored(box(1.25, 0.1, 0.1).translate(0.72, 1.48, 0.18), 0x26262a), colored(box(0.45, 0.16, 0.12).translate(0.12, 1.44, 0.18), 0x6b4423)]
              : [colored(box(0.55, 0.09, 0.09).translate(0.62, 1.5, 0.2), 0x2a2a2e), colored(box(0.14, 0.22, 0.1).translate(0.38, 1.4, 0.2), 0x5a3a22)];
            const arm = colored(box(0.5, 0.14, 0.14).translate(0.28, 1.5, 0.2), o[0]);
            byGeo.set(key, { geo: mergeGeometries([personGeo(o[0], o[1], o[2], o[3], SKINS[(k + team) % SKINS.length]), arm, ...gun]), list: [] });
          }
          const sh = { x: p.x, y, z: p.z, team, gf, k, next: 0.5 + k * 0.7 + team * 0.4, pop: 0 };
          byGeo.get(key).list.push(sh);
          shooters.push(sh);
          // barril/caixote de cobertura entre o atirador e o outro grupo (na linha do tiro, 2,2 u a frente)
          const l = Math.hypot(foe.x - p.x, foe.z - p.z) || 1, qx = p.x + ((foe.x - p.x) / l) * 2.2, qz = p.z + ((foe.z - p.z) / l) * 2.2;
          cover.push([qx, gy(qx, qz), qz, k % 2]);
        }
      }
    }
    for (const sh of shooters) { // mira: o atirador do outro grupo com o mesmo indice
      sh.foe = shooters.find((o) => o.gf === sh.gf && o.team !== sh.team && o.k === sh.k);
      sh.yaw = Math.atan2(sh.foe.z - sh.z, sh.foe.x - sh.x);
    }
    const ims = [];
    for (const { geo, list } of byGeo.values()) {
      const im = new THREE.InstancedMesh(geo, flatMat, list.length);
      im.castShadow = !low; im.frustumCulled = false;
      list.forEach((sh, i) => { sh.im = im; sh.i = i; });
      group.add(im); ims.push(im);
    }
    const coverIm = new THREE.InstancedMesh(mergeGeometries([colored(cyl(0.55, 0.55, 1.3, 10).translate(0, 0.65, 0), 0x7a4a24), colored(cyl(0.57, 0.57, 0.1, 10).translate(0, 0.35, 0), 0x3b3f4a), colored(cyl(0.57, 0.57, 0.1, 10).translate(0, 0.95, 0), 0x3b3f4a)]), flatMat, cover.length);
    cover.forEach(([x, y, z], i) => coverIm.setMatrixAt(i, M4.compose(P.set(x, y, z), Q.identity(), SC.setScalar(1))));
    coverIm.castShadow = !low;
    group.add(coverIm);
    // clarao do cano + risco do tiro + fumaca (bem visiveis de cima na camera principal)
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffe066, toneMapped: false });
    const flashes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.95, 7, 5), flashMat, shooters.length);
    const tracers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.26, 0.26), new THREE.MeshBasicMaterial({ color: 0xfff4b0, toneMapped: false, transparent: true, opacity: 0.95 }), shooters.length);
    const smokes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.85, 6, 5), new THREE.MeshBasicMaterial({ color: 0xefe7d8, transparent: true, opacity: 0.55, depthWrite: false }), shooters.length);
    // 1.1.2: capsulas de latao saltando, poeira e lascas no barril do outro lado quando o tiro chega
    const shells = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 5).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd4a640, metalness: 0.8, roughness: 0.3 }), shooters.length);
    const hits = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial({ color: 0xc9a27a, transparent: true, opacity: 0.7, depthWrite: false }), shooters.length * 3);
    const chips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.06, 0.1), flatMat, shooters.length * 2);
    for (let i = 0; i < shooters.length * 2; i++) chips.setColorAt(i, new THREE.Color(0x7a4a24));
    flashes.frustumCulled = tracers.frustumCulled = smokes.frustumCulled = shells.frustumCulled = hits.frustumCulled = chips.frustumCulled = false;
    group.add(flashes, tracers, smokes, shells, hits, chips);
    anims.push((t, dt) => {
      for (let idx = 0; idx < shooters.length; idx++) {
        const sh = shooters[idx];
        if (t > sh.next) { // levanta, atira e abaixa em ritmo vivo
          sh.next = t + 0.45 + ((sh.k * 7 + sh.team * 3 + Math.floor(t * 2)) % 4) * 0.22;
          sh.shot = t;
          track.gunfire.push({ x: sh.x, y: sh.y + 1.8, z: sh.z });
          if (track.gunfire.length > 8) track.gunfire.shift();
        }
        const since = t - (sh.shot ?? -9);
        const up = since < 0.4 ? 1 : Math.max(0.25, 1 - (since - 0.4) * 2.5);
        E.set(0, -sh.yaw, 0); Q.setFromEuler(E);
        sh.im.setMatrixAt(sh.i, M4.compose(P.set(sh.x, sh.y - 0.35 * (1 - up), sh.z), Q, SC.set(1.38, 1.38 * (0.72 + 0.28 * up), 1.38)));
        const on = since >= 0 && since < 0.18;
        const mx = sh.x + Math.cos(sh.yaw) * 0.95, mz = sh.z + Math.sin(sh.yaw) * 0.95, my = sh.y + 1.95;
        if (on) {
          const fk = 1.25 - (since / 0.18) * 0.7;
          flashes.setMatrixAt(idx, M4.compose(P.set(mx, my, mz), Q.identity(), SC.setScalar(fk)));
          const tx = sh.foe.x, tz = sh.foe.z, len = Math.hypot(tx - mx, tz - mz) * 0.92;
          E.set(0, -sh.yaw, 0); Q.setFromEuler(E);
          tracers.setMatrixAt(idx, M4.compose(P.set(mx + Math.cos(sh.yaw) * len / 2, my, mz + Math.sin(sh.yaw) * len / 2), Q, SC.set(len, 1, 1)));
        } else {
          flashes.setMatrixAt(idx, ZERO);
          tracers.setMatrixAt(idx, ZERO);
        }
        if (since >= 0 && since < 0.48) {
          const sk = 0.6 + since * 3.2;
          smokes.setMatrixAt(idx, M4.compose(P.set(mx + Math.cos(sh.yaw) * (0.4 + since * 2.2), my + since * 2.4, mz + Math.sin(sh.yaw) * (0.4 + since * 2.2)), Q.identity(), SC.setScalar(sk * (1 - since / 0.55))));
        } else smokes.setMatrixAt(idx, ZERO);
        // capsula: sai pelo lado direito do atirador, sobe e cai rodando
        if (since >= 0 && since < 0.7) {
          const rx = -Math.sin(sh.yaw), rz = Math.cos(sh.yaw);
          const h = Math.max(0, 1.5 + since * 3.2 - 9.8 * since * since);
          E.set(since * 30, since * 12, 0); Q.setFromEuler(E);
          shells.setMatrixAt(idx, M4.compose(P.set(sh.x + rx * (0.3 + since * 1.6), sh.y + h, sh.z + rz * (0.3 + since * 1.6)), Q, SC.setScalar(1)));
        } else shells.setMatrixAt(idx, ZERO);
        // impacto no barril do outro grupo: poeira subindo e lascas de madeira
        const ht = since - 0.06;
        const cx = sh.foe.x - Math.cos(sh.yaw) * 2.2, cz = sh.foe.z - Math.sin(sh.yaw) * 2.2;
        for (let q = 0; q < 3; q++) {
          if (ht >= 0 && ht < 0.55) {
            const a = q * 2.1 + sh.k, r = 0.3 + ht * 2.2;
            hits.setMatrixAt(idx * 3 + q, M4.compose(P.set(cx + Math.cos(a) * r * 0.6, sh.foe.y + 0.6 + ht * 2.5 + q * 0.2, cz + Math.sin(a) * r * 0.6), Q.identity(), SC.setScalar((0.5 + ht * 2.6) * (1 - ht / 0.6))));
          } else hits.setMatrixAt(idx * 3 + q, ZERO);
        }
        for (let q = 0; q < 2; q++) {
          if (ht >= 0 && ht < 0.5) {
            const a = sh.yaw + Math.PI + (q ? 0.7 : -0.7), d = 0.4 + ht * 4;
            E.set(ht * 20, ht * 14 + q, 0); Q.setFromEuler(E);
            chips.setMatrixAt(idx * 2 + q, M4.compose(P.set(cx + Math.cos(a) * d, sh.foe.y + 0.8 + ht * 3 - 9.8 * ht * ht, cz + Math.sin(a) * d), Q, SC.setScalar(1)));
          } else chips.setMatrixAt(idx * 2 + q, ZERO);
        }
      }
      shells.instanceMatrix.needsUpdate = true;
      hits.instanceMatrix.needsUpdate = true;
      chips.instanceMatrix.needsUpdate = true;
      for (const im of ims) im.instanceMatrix.needsUpdate = true;
      flashes.instanceMatrix.needsUpdate = true;
      tracers.instanceMatrix.needsUpdate = true;
      smokes.instanceMatrix.needsUpdate = true;
    });
  }

}
