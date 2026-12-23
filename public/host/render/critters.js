import { tileInstances } from './tiles.js';
// Criaturas e props com fisica ragdoll 100% instanciados (1 draw call por especie) + grade espacial O(1)
// para alto FPS constante, alem de plantacoes atravessaveis (girassois voltados para o sol, trigo dourado
// sem cerca e plantacao de flores enfileiradas). Set-pieces ficam em setpieces.js.
import * as THREE from 'three';
import { bounce } from './collide.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '/sim/rng.js';
import { flowerSquares } from '/sim/farm.js';
import { sunflowerHeadTexture, cowGeometry } from './farm.js';
import { buildIceSetPieces, buildFarmSetPieces } from './setpieces.js';
import { buildSections } from './sections.js';
import { buildBoats, buildCoastSetPieces } from './coast.js';
import { buildDesertSetPieces } from './desert.js';
import { buildVolcanoSetPieces } from './volcano.js';
import { buildPeople, POSE } from './people.js';
import { colored } from './colored.js';

export { colored };

const smoothMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
const flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, flatShading: true });
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), SC = new THREE.Vector3();
const CELL = 16;
const cellKey = (cx, cz) => (cx * 73856093) ^ (cz * 19349663);

export function penguinGeo() {
  return mergeGeometries([
    colored(new THREE.SphereGeometry(0.38, 9, 6).scale(0.9, 1.45, 0.88).translate(0, 0.56, 0), 0x1b2230),
    colored(new THREE.SphereGeometry(0.32, 8, 6).scale(0.68, 1.25, 0.74).translate(0.14, 0.52, 0), 0xf6f9fc),
    colored(new THREE.SphereGeometry(0.25, 9, 6).translate(0.03, 1.14, 0), 0x1b2230),
    colored(new THREE.ConeGeometry(0.075, 0.26, 5).rotateZ(-Math.PI / 2).translate(0.3, 1.12, 0), 0xf49222),
    colored(new THREE.SphereGeometry(0.035, 5, 4).translate(0.2, 1.2, 0.13), 0xffffff),
    colored(new THREE.SphereGeometry(0.035, 5, 4).translate(0.2, 1.2, -0.13), 0xffffff),
    colored(new THREE.SphereGeometry(0.018, 5, 4).translate(0.225, 1.2, 0.148), 0x0d0f14),
    colored(new THREE.SphereGeometry(0.018, 5, 4).translate(0.225, 1.2, -0.148), 0x0d0f14),
    colored(new THREE.SphereGeometry(0.12, 6, 4).scale(0.55, 2.2, 0.28).rotateX(0.28).translate(0, 0.62, 0.35), 0x1b2230),
    colored(new THREE.SphereGeometry(0.12, 6, 4).scale(0.55, 2.2, 0.28).rotateX(-0.28).translate(0, 0.62, -0.35), 0x1b2230),
    colored(new THREE.BoxGeometry(0.26, 0.06, 0.15).translate(0.08, 0.03, 0.13), 0xf49222),
    colored(new THREE.BoxGeometry(0.26, 0.06, 0.15).translate(0.08, 0.03, -0.13), 0xf49222),
  ]);
}

function chickenGeo(brown = false) {
  const body = brown ? 0xb87644 : 0xf7f4ea, wing = brown ? 0x93592e : 0xe5dfd0;
  return mergeGeometries([
    colored(new THREE.SphereGeometry(0.3, 8, 5).scale(1.25, 0.9, 0.92).translate(0, 0.42, 0), body),
    colored(new THREE.SphereGeometry(0.16, 7, 5).translate(0.3, 0.72, 0), body),
    colored(new THREE.SphereGeometry(0.14, 6, 4).scale(1.25, 0.6, 0.32).translate(-0.02, 0.44, 0.26), wing),
    colored(new THREE.SphereGeometry(0.14, 6, 4).scale(1.25, 0.6, 0.32).translate(-0.02, 0.44, -0.26), wing),
    colored(new THREE.ConeGeometry(0.14, 0.3, 5).rotateZ(Math.PI * 0.32).translate(-0.36, 0.56, 0), wing),
    colored(new THREE.SphereGeometry(0.07, 5, 4).scale(1.4, 1.1, 0.45).translate(0.28, 0.9, 0), 0xe62e2e),
    colored(new THREE.ConeGeometry(0.055, 0.16, 4).rotateZ(-Math.PI / 2).translate(0.48, 0.7, 0), 0xf5b324),
    colored(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 4).translate(0.02, 0.13, 0.09), 0xf0a020),
    colored(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 4).translate(0.02, 0.13, -0.09), 0xf0a020),
  ]);
}

/** Porco rosa rechonchudo com focinho, orelhas e rabinho enrolado (eixo +X = frente). */
function pigGeo() {
  const pink = 0xf4a4b4, snout = 0xe87f96, hoof = 0x4a3438;
  return mergeGeometries([
    colored(new THREE.SphereGeometry(0.58, 9, 6).scale(1.38, 0.92, 0.92).translate(0, 0.72, 0), pink),
    colored(new THREE.SphereGeometry(0.34, 8, 6).translate(0.75, 0.84, 0), pink),
    colored(new THREE.CylinderGeometry(0.14, 0.16, 0.18, 7).rotateZ(Math.PI / 2).translate(1.08, 0.78, 0), snout),
    colored(new THREE.BoxGeometry(0.12, 0.2, 0.18).rotateX(0.35).translate(0.68, 1.15, 0.22), snout),
    colored(new THREE.BoxGeometry(0.12, 0.2, 0.18).rotateX(-0.35).translate(0.68, 1.15, -0.22), snout),
    colored(new THREE.SphereGeometry(0.04, 5, 4).translate(0.95, 0.94, 0.18), 0x161418),
    colored(new THREE.SphereGeometry(0.04, 5, 4).translate(0.95, 0.94, -0.18), 0x161418),
    colored(new THREE.TorusGeometry(0.11, 0.03, 5, 8).translate(-0.82, 0.82, 0), snout),
    ...[[0.4, 0.26], [0.4, -0.26], [-0.4, 0.26], [-0.4, -0.26]].map(([x, z]) => colored(new THREE.CylinderGeometry(0.08, 0.09, 0.42, 5).translate(x, 0.21, z), hoof)),
  ]);
}

function snowmanGeo() {
  return mergeGeometries([
    colored(new THREE.SphereGeometry(0.7, 8, 6).translate(0, 0.65, 0), 0xf5f8fc),
    colored(new THREE.SphereGeometry(0.5, 8, 6).translate(0, 1.55, 0), 0xf5f8fc),
    colored(new THREE.SphereGeometry(0.35, 8, 6).translate(0, 2.25, 0), 0xf5f8fc),
    colored(new THREE.CylinderGeometry(0.52, 0.52, 0.16, 8).translate(0, 1.9, 0), 0xd83232),
    colored(new THREE.ConeGeometry(0.07, 0.38, 5).rotateZ(-Math.PI / 2).translate(0.45, 2.24, 0), 0xf57c20),
    colored(new THREE.CylinderGeometry(0.26, 0.28, 0.42, 7).translate(0, 2.7, 0), 0x22252e),
    colored(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 7).translate(0, 2.52, 0), 0x22252e),
  ]);
}

function slalomGateGeo(blue = false) {
  const c = blue ? 0x2482f0 : 0xe8382c;
  return mergeGeometries([
    colored(new THREE.CylinderGeometry(0.07, 0.09, 2.8, 5).translate(0, 1.4, 0), c),
    colored(new THREE.BoxGeometry(0.08, 0.9, 1.2).translate(0, 2.25, 0.6), c),
  ]);
}

function scarecrowGeo() {
  return mergeGeometries([
    colored(new THREE.CylinderGeometry(0.07, 0.09, 2.8, 5).translate(0, 1.4, 0), 0x6b4728),
    colored(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 5).rotateX(Math.PI / 2).translate(0, 1.95, 0), 0x6b4728),
    colored(new THREE.BoxGeometry(0.55, 0.95, 0.85).translate(0, 1.85, 0), 0xc84b31),
    colored(new THREE.SphereGeometry(0.28, 7, 5).translate(0, 2.55, 0), 0xe6c88a),
    colored(new THREE.ConeGeometry(0.52, 0.42, 7).translate(0, 2.9, 0), 0x8f6232),
    colored(new THREE.CylinderGeometry(0.68, 0.68, 0.06, 7).translate(0, 2.72, 0), 0x8f6232),
  ]);
}

/** Caule do girassol atravessavel (cabeca usa a mesma textura de farm.js, apontada para o sol!). */
function sunflowerStemGeo() {
  return mergeGeometries([
    // leve (~24 triangulos): o campo denso tem milhares de pes e a tela dividida desenha cada um N vezes
    colored(new THREE.CylinderGeometry(0.06, 0.08, 2.35, 4, 1, true).translate(0, 1.18, 0), 0x4f7f26),
    colored(new THREE.OctahedronGeometry(0.24, 0).scale(1.6, 0.3, 0.8).translate(0.28, 1.1, 0), 0x5c8f2c),
    colored(new THREE.OctahedronGeometry(0.24, 0).scale(1.6, 0.3, 0.8).translate(-0.28, 1.6, 0), 0x5c8f2c),
  ]);
}

/** Tufo de trigo dourado alto (atravessavel, sem cerca). */
function wheatClumpGeo() {
  const parts = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * 6.28, r = 0.25 + (k % 2) * 0.14;
    const ox = Math.cos(a) * r, oz = Math.sin(a) * r;
    parts.push(
      colored(new THREE.CylinderGeometry(0.03, 0.04, 1.9, 3, 1, true).rotateZ((k - 2) * 0.04).translate(ox, 0.95, oz), 0xc9a040),
      colored(new THREE.OctahedronGeometry(0.11, 0).scale(0.6, 2.6, 0.6).translate(ox, 1.95, oz), 0xe6c66b),
    );
  }
  return mergeGeometries(parts);
}

/** Touceira de flores plantada em fileira: folhagem verde + tres flores abertas (cor por instancia via setColorAt; a folhagem
 * usa cor de vertice escura, que multiplicada pela cor da instancia continua verde-escura). Baixo custo: ~40 triangulos. */
function rowLeafGeo() {
  return mergeGeometries([
    colored(new THREE.OctahedronGeometry(0.42, 0).scale(1.2, 0.55, 1.2).translate(0, 0.32, 0), 0x2f6a22),
    colored(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 3).translate(0.18, 0.55, 0.05), 0x3d7a2a),
    colored(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 3).translate(-0.16, 0.5, 0.16), 0x3d7a2a),
  ]);
}
function rowFlowerGeo() {
  return mergeGeometries([
    colored(new THREE.OctahedronGeometry(0.2, 0).scale(1.3, 0.55, 1.3).translate(0.18, 0.78, 0.05), 0xffffff),
    colored(new THREE.OctahedronGeometry(0.19, 0).scale(1.3, 0.55, 1.3).translate(-0.16, 0.7, 0.16), 0xffffff),
    colored(new THREE.OctahedronGeometry(0.18, 0).scale(1.3, 0.55, 1.3).translate(-0.05, 0.86, -0.2), 0xffffff),
    colored(new THREE.OctahedronGeometry(0.06, 0).translate(0.18, 0.84, 0.05), 0xfff1a8),
  ]);
}

/** Canteiro de terra molhada (sulcos escuros com agua entre os camalhoes das fileiras de flores). */
let wetSoilTex = null;
function wetSoilTexture() {
  if (wetSoilTex) return wetSoilTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#4a3122'; g.fillRect(0, 0, 64, 64); // camalhao (terra umida)
  const grad = g.createLinearGradient(0, 0, 64, 0);
  grad.addColorStop(0, '#1d140f'); grad.addColorStop(0.18, '#2c1d14'); grad.addColorStop(0.32, '#4a3122');
  grad.addColorStop(0.68, '#4a3122'); grad.addColorStop(0.82, '#2c1d14'); grad.addColorStop(1, '#1d140f');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  // filete de agua brilhando no fundo do sulco
  g.fillStyle = 'rgba(120,140,150,0.55)'; g.fillRect(0, 0, 3, 64); g.fillRect(61, 0, 3, 64);
  for (let i = 0; i < 220; i++) { g.fillStyle = `rgba(${20 + Math.random() * 40},${14 + Math.random() * 20},${8 + Math.random() * 12},0.5)`; g.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); }
  wetSoilTex = new THREE.CanvasTexture(c);
  wetSoilTex.wrapS = wetSoilTex.wrapT = THREE.RepeatWrapping;
  wetSoilTex.colorSpace = THREE.SRGBColorSpace;
  wetSoilTex.anisotropy = 8;
  return wetSoilTex;
}

/** Ovelha lanuda (eixo +X = frente). */
function sheepGeo() {
  const wool = 0xf1ede2, face = 0x2a2522;
  const puffs = [[0, 0.95, 0, 0.55], [0.35, 1.0, 0.18, 0.42], [-0.35, 1.0, -0.15, 0.44], [0.3, 0.95, -0.25, 0.38], [-0.3, 0.92, 0.25, 0.4], [0, 1.22, 0, 0.38]];
  return mergeGeometries([
    ...puffs.map(([x, y, z, r]) => colored(new THREE.IcosahedronGeometry(r, 0).translate(x, y, z), wool)),
    colored(new THREE.BoxGeometry(0.36, 0.4, 0.3).translate(0.78, 1.12, 0), face),
    colored(new THREE.BoxGeometry(0.14, 0.08, 0.22).translate(0.66, 1.3, 0.2), face),
    colored(new THREE.BoxGeometry(0.14, 0.08, 0.22).translate(0.66, 1.3, -0.2), face),
    ...[[0.4, 0.2], [0.4, -0.2], [-0.4, 0.2], [-0.4, -0.2]].map(([x, z]) => colored(new THREE.BoxGeometry(0.1, 0.55, 0.1).translate(x, 0.28, z), face)),
  ]);
}

// ---- orla (Water Hill)
function crabGeo() {
  const parts = [colored(new THREE.SphereGeometry(0.42, 8, 6).scale(1.3, 0.55, 1), 0xe0531f)];
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) parts.push(colored(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 4).rotateX(s * 1.0).translate(-0.25 + k * 0.25, 0.08, s * 0.5), 0xc8441a));
    parts.push(colored(new THREE.SphereGeometry(0.17, 6, 4).scale(1.4, 0.8, 1).translate(0.55, 0.12, s * 0.32), 0xf0682c));
    parts.push(colored(new THREE.SphereGeometry(0.06, 5, 4).translate(0.36, 0.32, s * 0.12), 0x111111));
  }
  return mergeGeometries(parts).translate(0, 0.2, 0);
}
function turtleGeo() {
  return mergeGeometries([
    colored(new THREE.SphereGeometry(0.9, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.25, 0.65, 1), 0x5d6b2f),
    colored(new THREE.SphereGeometry(0.28, 8, 6).translate(1.25, 0.2, 0), 0x8a9a52),
    ...[[0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]].map(([x, z]) => colored(new THREE.SphereGeometry(0.22, 6, 4).scale(1.6, 0.4, 1).translate(x, 0.06, z), 0x8a9a52)),
  ]);
}
function standingGullGeo() {
  return mergeGeometries([
    colored(new THREE.SphereGeometry(0.38, 8, 6).scale(1.5, 0.9, 0.85).translate(0, 0.75, 0), 0xfafafa),
    colored(new THREE.BoxGeometry(0.9, 0.12, 0.5).translate(-0.2, 0.85, 0.32), 0x90a4ae),
    colored(new THREE.BoxGeometry(0.9, 0.12, 0.5).translate(-0.2, 0.85, -0.32), 0x90a4ae),
    colored(new THREE.SphereGeometry(0.22, 7, 5).translate(0.55, 1.08, 0), 0xffffff),
    colored(new THREE.ConeGeometry(0.06, 0.32, 5).rotateZ(-Math.PI / 2).translate(0.85, 1.06, 0), 0xffc107),
    colored(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 4).translate(0, 0.25, 0.1), 0xffa000),
    colored(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 4).translate(0, 0.25, -0.1), 0xffa000),
  ]);
}
function castleGeo() {
  const sand = 0xe2c58f, dark = 0xcfae73;
  const parts = [colored(new THREE.BoxGeometry(2.6, 0.9, 2.6).translate(0, 0.45, 0), dark)];
  for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) parts.push(colored(new THREE.CylinderGeometry(0.42, 0.5, 1.7, 8).translate(x, 0.85, z), sand), colored(new THREE.ConeGeometry(0.5, 0.6, 8).translate(x, 2.0, z), dark));
  parts.push(colored(new THREE.CylinderGeometry(0.65, 0.8, 2.3, 8).translate(0, 1.6, 0), sand), colored(new THREE.ConeGeometry(0.75, 0.9, 8).translate(0, 3.2, 0), dark));
  parts.push(colored(new THREE.BoxGeometry(0.04, 0.5, 0.35).translate(0, 3.9, 0.2), 0xe53935), colored(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 3).translate(0, 3.9, 0), 0x6d4c41));
  return mergeGeometries(parts);
}

// ---- deserto (Death Mountain): cacto saguaro derrubavel, coiote e lagarto
function cactusGeo() {
  const green = 0x3f7b3a, rib = 0x4f8e47, flower = 0xffcf48;
  return mergeGeometries([
    colored(new THREE.CylinderGeometry(0.32, 0.38, 3.4, 7).translate(0, 1.7, 0), green),
    colored(new THREE.SphereGeometry(0.32, 7, 5).translate(0, 3.4, 0), rib),
    colored(new THREE.CylinderGeometry(0.22, 0.24, 1.1, 6).rotateZ(Math.PI / 2).translate(0.55, 1.9, 0), green),
    colored(new THREE.CylinderGeometry(0.22, 0.22, 1.0, 6).translate(0.95, 2.4, 0), green),
    colored(new THREE.SphereGeometry(0.22, 6, 4).translate(0.95, 2.9, 0), rib),
    colored(new THREE.CylinderGeometry(0.2, 0.22, 0.9, 6).rotateZ(Math.PI / 2).translate(-0.45, 2.25, 0), green),
    colored(new THREE.CylinderGeometry(0.2, 0.2, 0.85, 6).translate(-0.82, 2.65, 0), green),
    colored(new THREE.SphereGeometry(0.2, 6, 4).translate(-0.82, 3.05, 0), rib),
    colored(new THREE.SphereGeometry(0.14, 5, 4).translate(0, 3.74, 0), flower),
  ]);
}
// ---- bichos extras (liv.extra, qualquer pista): eixo +X = frente, base no chao
const legs4 = (dx, dz, h, w, c) => [[dx, dz], [dx, -dz], [-dx, dz], [-dx, -dz]].map(([x, z]) => colored(new THREE.BoxGeometry(w, h, w).translate(x, h / 2, z), c));
const EXTRA_GEO = {
  snake: () => mergeGeometries([ // cascavel enrolada com a cabeca erguida e o chocalho
    colored(new THREE.TorusGeometry(0.34, 0.1, 5, 12).rotateX(Math.PI / 2).translate(0, 0.1, 0), 0xa0763a),
    colored(new THREE.TorusGeometry(0.2, 0.09, 5, 10).rotateX(Math.PI / 2).translate(0, 0.26, 0), 0x7a5428),
    colored(new THREE.CylinderGeometry(0.07, 0.09, 0.45, 6).rotateZ(-0.5).translate(0.2, 0.5, 0), 0xa0763a),
    colored(new THREE.BoxGeometry(0.2, 0.1, 0.14).translate(0.34, 0.7, 0), 0x7a5428),
    colored(new THREE.ConeGeometry(0.06, 0.2, 5).rotateZ(Math.PI / 2).translate(-0.4, 0.18, 0.12), 0xe0c890),
  ]),
  roadrunner: () => mergeGeometries([ // papa-leguas: corpo fino, crista e rabo comprido
    colored(new THREE.SphereGeometry(0.22, 7, 5).scale(1.4, 0.8, 0.7).translate(0, 0.62, 0), 0x6a5a48),
    colored(new THREE.SphereGeometry(0.12, 6, 4).translate(0.3, 0.86, 0), 0x6a5a48),
    colored(new THREE.ConeGeometry(0.04, 0.28, 4).rotateZ(-Math.PI / 2).translate(0.5, 0.86, 0), 0x2a2520),
    colored(new THREE.ConeGeometry(0.06, 0.22, 4).rotateZ(-0.4).translate(0.24, 1.02, 0), 0x2f4a7a),
    colored(new THREE.BoxGeometry(0.6, 0.06, 0.12).rotateZ(0.35).translate(-0.48, 0.74, 0), 0x3a3028),
    colored(new THREE.CylinderGeometry(0.025, 0.025, 0.48, 4).translate(0.03, 0.24, 0.07), 0x8a6a3a),
    colored(new THREE.CylinderGeometry(0.025, 0.025, 0.48, 4).translate(0.03, 0.24, -0.07), 0x8a6a3a),
  ]),
  longhorn: () => mergeGeometries([ // boi de chifre longo
    colored(new THREE.BoxGeometry(1.9, 0.9, 0.8).translate(0, 1.15, 0), 0xb0642e),
    colored(new THREE.BoxGeometry(0.9, 0.6, 0.82).translate(-0.4, 1.2, 0), 0xf0e6d6),
    colored(new THREE.BoxGeometry(0.5, 0.5, 0.45).translate(1.15, 1.25, 0), 0xb0642e),
    colored(new THREE.BoxGeometry(0.2, 0.22, 0.4).translate(1.42, 1.15, 0), 0xe8b49a),
    colored(new THREE.CylinderGeometry(0.05, 0.1, 1.5, 5).rotateX(Math.PI / 2).rotateY(0.15).translate(1.15, 1.55, 0), 0xf0e6d6),
    ...legs4(0.7, 0.28, 0.75, 0.16, 0x6a3a1a),
  ]),
  seal: () => mergeGeometries([ // foca deitada
    colored(new THREE.SphereGeometry(0.4, 9, 6).scale(1.8, 0.7, 0.85).translate(0, 0.28, 0), 0x6f7780),
    colored(new THREE.SphereGeometry(0.24, 8, 6).translate(0.72, 0.5, 0), 0x7c858e),
    colored(new THREE.SphereGeometry(0.04, 5, 4).translate(0.9, 0.56, 0.12), 0x111111),
    colored(new THREE.SphereGeometry(0.04, 5, 4).translate(0.9, 0.56, -0.12), 0x111111),
    colored(new THREE.BoxGeometry(0.4, 0.05, 0.5).translate(-0.8, 0.1, 0), 0x5a626a),
  ]),
  fox: () => mergeGeometries([ // raposa (vermelha ou do artico pela cor da instancia nao: duas variantes no def)
    colored(new THREE.BoxGeometry(0.85, 0.32, 0.3).translate(0, 0.48, 0), 0xd8682a),
    colored(new THREE.BoxGeometry(0.3, 0.26, 0.26).translate(0.52, 0.66, 0), 0xd8682a),
    colored(new THREE.ConeGeometry(0.08, 0.22, 4).rotateZ(-Math.PI / 2).translate(0.76, 0.62, 0), 0xf4efe6),
    colored(new THREE.ConeGeometry(0.07, 0.18, 4).translate(0.48, 0.88, 0.08), 0xd8682a),
    colored(new THREE.ConeGeometry(0.07, 0.18, 4).translate(0.48, 0.88, -0.08), 0xd8682a),
    colored(new THREE.CylinderGeometry(0.06, 0.16, 0.62, 6).rotateZ(1.0).translate(-0.6, 0.5, 0), 0xd8682a),
    colored(new THREE.SphereGeometry(0.07, 5, 4).translate(-0.86, 0.36, 0), 0xf4efe6),
    ...legs4(0.28, 0.1, 0.34, 0.08, 0x3a2418),
  ]),
  moose: () => mergeGeometries([ // alce com galhada larga
    colored(new THREE.BoxGeometry(2.0, 1.0, 0.85).translate(0, 1.75, 0), 0x4a3424),
    colored(new THREE.BoxGeometry(0.55, 0.5, 0.42).rotateZ(-0.4).translate(1.25, 2.0, 0), 0x4a3424),
    colored(new THREE.BoxGeometry(0.4, 0.3, 0.34).translate(1.55, 1.75, 0), 0x5e4230),
    colored(new THREE.BoxGeometry(0.5, 0.08, 0.6).rotateX(0.3).translate(1.15, 2.4, 0.42), 0xc8b48a),
    colored(new THREE.BoxGeometry(0.5, 0.08, 0.6).rotateX(-0.3).translate(1.15, 2.4, -0.42), 0xc8b48a),
    ...legs4(0.75, 0.3, 1.3, 0.16, 0x3a281c),
  ]),
  dog: () => mergeGeometries([ // cachorro de praia
    colored(new THREE.BoxGeometry(0.7, 0.3, 0.28).translate(0, 0.45, 0), 0xc9944a),
    colored(new THREE.BoxGeometry(0.3, 0.28, 0.26).translate(0.42, 0.66, 0), 0xc9944a),
    colored(new THREE.BoxGeometry(0.18, 0.14, 0.18).translate(0.62, 0.6, 0), 0xe8c79a),
    colored(new THREE.BoxGeometry(0.08, 0.18, 0.06).translate(0.38, 0.84, 0.12), 0x7a5428),
    colored(new THREE.BoxGeometry(0.08, 0.18, 0.06).translate(0.38, 0.84, -0.12), 0x7a5428),
    colored(new THREE.CylinderGeometry(0.03, 0.05, 0.35, 4).rotateZ(0.9).translate(-0.48, 0.62, 0), 0xc9944a),
    ...legs4(0.24, 0.09, 0.32, 0.08, 0xb07a3a),
  ]),
  toucan: () => mergeGeometries([ // tucano pousado
    colored(new THREE.SphereGeometry(0.22, 8, 6).scale(1, 1.3, 0.9).translate(0, 0.42, 0), 0x16161a),
    colored(new THREE.SphereGeometry(0.15, 7, 5).translate(0.08, 0.72, 0), 0x16161a),
    colored(new THREE.SphereGeometry(0.11, 6, 4).scale(0.6, 1, 1).translate(0.14, 0.55, 0), 0xfff2a0),
    colored(new THREE.ConeGeometry(0.09, 0.46, 6).rotateZ(-Math.PI / 2).translate(0.42, 0.72, 0), 0xff8a1a),
    colored(new THREE.ConeGeometry(0.05, 0.08, 5).rotateZ(-Math.PI / 2).translate(0.66, 0.72, 0), 0x16161a),
    colored(new THREE.BoxGeometry(0.1, 0.36, 0.14).rotateZ(-0.5).translate(-0.24, 0.24, 0), 0x16161a),
    colored(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 5).translate(0, -0.1, 0), 0x6b4a2c), // poleiro
  ]),
};

function coyoteGeo() {
  const fur = 0xb67d47, belly = 0xdcb482, tail = 0x7a4e28;
  return mergeGeometries([
    colored(new THREE.BoxGeometry(1.15, 0.44, 0.38).translate(0, 0.62, 0), fur),
    colored(new THREE.BoxGeometry(0.85, 0.16, 0.32).translate(0, 0.44, 0), belly),
    colored(new THREE.BoxGeometry(0.36, 0.28, 0.3).translate(0.7, 0.88, 0), fur),
    colored(new THREE.ConeGeometry(0.1, 0.24, 4).rotateZ(-Math.PI / 2).translate(0.98, 0.84, 0), belly),
    colored(new THREE.ConeGeometry(0.08, 0.22, 4).translate(0.64, 1.1, 0.1), fur),
    colored(new THREE.ConeGeometry(0.08, 0.22, 4).translate(0.64, 1.1, -0.1), fur),
    colored(new THREE.CylinderGeometry(0.08, 0.14, 0.55, 5).rotateZ(0.75).translate(-0.72, 0.52, 0), tail),
    ...[[0.38, 0.13], [0.38, -0.13], [-0.38, 0.13], [-0.38, -0.13]].map(([x, z]) => colored(new THREE.BoxGeometry(0.11, 0.45, 0.11).translate(x, 0.22, z), fur)),
  ]);
}
function lizardGeo() {
  const skin = 0xc57d2c, back = 0x7d3a1e;
  return mergeGeometries([
    colored(new THREE.SphereGeometry(0.26, 7, 5).scale(1.9, 0.55, 0.85).translate(0, 0.18, 0), skin),
    colored(new THREE.BoxGeometry(0.32, 0.14, 0.26).translate(0.54, 0.22, 0), back),
    colored(new THREE.ConeGeometry(0.1, 0.95, 5).rotateZ(Math.PI / 2).translate(-0.85, 0.15, 0), back),
    ...[[0.22, 0.22], [0.22, -0.22], [-0.22, 0.22], [-0.22, -0.22]].map(([x, z]) => colored(new THREE.BoxGeometry(0.08, 0.1, 0.22).translate(x, 0.1, z), skin)),
  ]);
}

// ---- vulcao (Vulcano): arvore queimada com brasa, cabra de montanha e salamandra de fogo
function burnedTreeGeo() {
  const char = 0x1b181c, ember = 0xff5a18;
  return mergeGeometries([
    colored(new THREE.CylinderGeometry(0.24, 0.42, 4.2, 6).translate(0, 2.1, 0), char),
    colored(new THREE.CylinderGeometry(0.1, 0.18, 1.8, 5).rotateZ(0.7).translate(0.6, 3.1, 0), char),
    colored(new THREE.CylinderGeometry(0.09, 0.16, 1.6, 5).rotateZ(-0.65).rotateY(1.1).translate(-0.45, 3.4, 0.35), char),
    colored(new THREE.SphereGeometry(0.2, 5, 4).translate(0, 4.2, 0), ember),
    colored(new THREE.SphereGeometry(0.14, 5, 4).translate(1.2, 3.7, 0), ember),
  ]);
}
function goatGeo() {
  const body = 0xd9d6d0, horn = 0x453d38;
  return mergeGeometries([
    colored(new THREE.BoxGeometry(1.25, 0.62, 0.46).translate(0, 0.85, 0), body),
    colored(new THREE.BoxGeometry(0.32, 0.55, 0.3).rotateZ(-0.4).translate(0.65, 1.25, 0), body),
    colored(new THREE.BoxGeometry(0.45, 0.26, 0.26).translate(0.85, 1.48, 0), body),
    colored(new THREE.CylinderGeometry(0.04, 0.07, 0.48, 5).rotateZ(0.6).translate(0.75, 1.72, 0.11), horn),
    colored(new THREE.CylinderGeometry(0.04, 0.07, 0.48, 5).rotateZ(0.6).translate(0.75, 1.72, -0.11), horn),
    ...[[0.44, 0.15], [0.44, -0.15], [-0.44, 0.15], [-0.44, -0.15]].map(([x, z]) => colored(new THREE.BoxGeometry(0.12, 0.55, 0.12).translate(x, 0.28, z), horn)),
  ]);
}
function salamanderGeo() {
  const obs = 0x18161c, fire = 0xff5a14;
  return mergeGeometries([
    colored(new THREE.SphereGeometry(0.28, 7, 5).scale(2.0, 0.52, 0.88).translate(0, 0.18, 0), obs),
    colored(new THREE.SphereGeometry(0.1, 5, 4).translate(0.1, 0.3, 0.06), fire),
    colored(new THREE.SphereGeometry(0.1, 5, 4).translate(-0.18, 0.28, -0.06), fire),
    colored(new THREE.ConeGeometry(0.1, 0.95, 5).rotateZ(Math.PI / 2).translate(-0.85, 0.15, 0), fire),
    ...[[0.22, 0.22], [0.22, -0.22], [-0.22, 0.22], [-0.22, -0.22]].map(([x, z]) => colored(new THREE.BoxGeometry(0.08, 0.1, 0.24).translate(x, 0.1, z), obs)),
  ]);
}

export function buildLivingWorld(track, parent, { low = false } = {}) {
  const kind = track.theme?.kind;
  const lab = !!track.def.lab; // Campo de Provas: liga os blocos de todos os biomas (cada zona de `living` diz onde)
  if (!track.def.living && kind !== 'snow' && kind !== 'farm' && kind !== 'coast' && kind !== 'desert' && kind !== 'volcano') return null;
  const rng = makeRng(kind === 'snow' ? 7711 : kind === 'coast' ? 9933 : kind === 'desert' ? 6644 : kind === 'volcano' ? 5533 : 8822);
  const group = new THREE.Group();
  parent.add(group);

  const T = track.terrain;
  const gy = (x, z) => (T ? T.heightAt(x, z) : 0);
  const gtmp = { y: 0, nx: 0, ny: 1, nz: 0 };
  const groundAt = (x, z) => track.groundAt(x, z, -1, gtmp).y; // tabuleiro da pista ou terreno (para muros e degraus)
  const { N, X, Z, TX, TZ, NX, NZ, HW, ELEV } = track;
  const atFrac = (f, lat = 0) => {
    const i = ((Math.floor(f * N) % N) + N) % N;
    const x = X[i] + NX[i] * lat, z = Z[i] + NZ[i] * lat;
    return { i, x, z, y: Math.max(ELEV[i], gy(x, z)), yaw: Math.atan2(TZ[i], TX[i]) };
  };

  // ---- 1. POOL INSTANCIADO DE CRIATURAS / RAGDOLLS (1 InstancedMesh por tipo!)
  const targets = track.tourTargets = {};
  const species = []; // { im, list, dirty }
  const ragGrid = new Map(); // cellKey -> array of ragdoll items
  const allRagdolls = [];
  // 1.1.2: o bicho nao nasce dentro de arvore, pedra ou casa, e o circulo em que anda para antes de encostar nelas
  const near = [];
  const clearHome = (r) => {
    const sc = track.scenery;
    if (!sc?.query) return;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const c of sc.query(r.homeX, r.homeZ, r.walkR + 2, near)) {
        const dx = r.homeX - c.x, dz = r.homeZ - c.z, d = Math.hypot(dx, dz) || 0.01, need = c.r + 0.8 * r.s;
        if (d < need) { r.homeX = c.x + (dx / d) * need; r.homeZ = c.z + (dz / d) * need; moved = true; }
      }
      if (!moved) break;
    }
    for (const c of sc.query(r.homeX, r.homeZ, r.walkR + 2, near)) {
      const room = Math.hypot(r.homeX - c.x, r.homeZ - c.z) - c.r - 0.8 * r.s;
      if (room < r.walkR) r.walkR = Math.max(0, room);
    }
    r.x = r.homeX; r.z = r.homeZ; r.y = gy(r.x, r.z);
  };
  const registerSpecies = (geo, mat, items) => {
    if (!items.length) return;
    for (const r of items) if (!r.person) clearHome(r);
    const im = new THREE.InstancedMesh(geo, mat, items.length);
    im.frustumCulled = false;
    im.castShadow = !low && items.length <= 35;
    group.add(im);
    const sp = { im, list: items, dirty: true };
    items.forEach((r, idx) => {
      r.sp = sp; r.idx = idx;
      allRagdolls.push(r);
      const ck = cellKey(Math.floor(r.homeX / CELL), Math.floor(r.homeZ / CELL));
      let arr = ragGrid.get(ck);
      if (!arr) ragGrid.set(ck, (arr = []));
      arr.push(r);
      E.set(0, r.ry, 0); Q.setFromEuler(E);
      im.setMatrixAt(idx, M4.compose(P.set(r.x, r.y, r.z), Q, SC.set(r.s, r.s, r.s)));
    });
    im.instanceMatrix.needsUpdate = true;
    species.push(sp);
  };
  const mkRag = ({ x, z, scale = 1, belly = false, walkR = 3.5, heavy = false }) => ({
    homeX: x, homeZ: z, x, y: gy(x, z), z, s: scale,
    vx: 0, vy: 0, vz: 0, rx: 0, ry: rng() * 6.28, rz: 0, wx: 0, wy: 0, wz: 0,
    state: 'idle', t: 0, ph: rng() * 6.28, yaw: rng() * 6.28,
    walkR, walkSp: 0.55 + rng() * 0.85, belly, heavy,
  });

  // ---- 2. PLANTACOES ATRAVESSAVEIS COM GRADE ESPACIAL O(1)
  const floraGrid = new Map();
  const pending = [];
  const finishPlants = (base, head) => {
    tileInstances(group, base, 100, (id, mesh, slot) => {
      mesh.userData.tilt = true; // so inclina no lugar (ver render/cull.js)
      pending[id].im = mesh;
      pending[id].idx = slot;
    }, 16, 140);
    // Cabecas e caules usam exatamente as mesmas matrizes.
    if (head) tileInstances(group, head, 100, (id, mesh) => { mesh.userData.tilt = true; pending[id].im2 = mesh; }, 16, 140);
    pending.length = 0;
  };
  const activeFalling = []; // so anima o que esta caindo agora!
  const addFloraInstance = (im, im2, idx, x, y, z, yaw, s, sunYaw = null) => {
    const item = { im, im2, idx, x, y, z, yaw, s, sunYaw, down: false, ang: 0, dirX: 1, dirZ: 0 };
    const ck = cellKey(Math.floor(x / CELL), Math.floor(z / CELL));
    let arr = floraGrid.get(ck);
    if (!arr) floraGrid.set(ck, (arr = []));
    pending[idx] = item;
    arr.push(item);
  };

  const anims = [];
  const liv = track.def.living || {};
  if (liv.canopy || liv.kiosks) buildSections(track, { group, anims, atFrac, gy });
  if (kind === 'volcano') buildBoats(liv, group, anims, atFrac, rng);
  if (liv.goats && kind !== 'volcano') {
    const goats = [];
    for (const zone of liv.goats) for (let i = 0; i < zone.count; i++) {
      const f = zone.from + rng() * (zone.to - zone.from);
      const p = atFrac(f, (i % 2 ? -1 : 1) * (HW[Math.floor(f * N)] + 3));
      if (T?.waterAt(p.x, p.z) || track.chasmContains(p.x, p.z) || Math.abs(gy(p.x, p.z) - ELEV[p.i]) > 3) continue;
      goats.push(mkRag({ x: p.x, z: p.z, scale: 1.2, walkR: 2.5 }));
    }
    targets.goat = goats;
    registerSpecies(goatGeo(), flatMat, goats);
  }

  // ==================================================================== GELEIRA
  if (kind === 'snow' || lab) {
    const pens = [];
    for (const z of liv.penguins || []) {
      const n = Math.round((low ? 0.55 : 1) * (z.count || 24));
      for (let k = 0; k < n; k++) {
        const f = z.from + rng() * (z.to - z.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        const p = atFrac(f, (rng() - 0.5) * 2 * (HW[i] + (z.spread ?? 6)));
        if (p.y < -0.6) continue;
        pens.push(mkRag({ x: p.x, z: p.z, scale: 0.95 + rng() * 0.32, belly: rng() < 0.24, walkR: 3.5 }));
      }
    }
    registerSpecies(penguinGeo(), smoothMat, pens);

    const snowmen = [];
    for (const z of liv.snowmen || []) {
      for (let k = 0; k < (z.count || 6); k++) {
        const f = z.from + ((k + 0.5) / (z.count || 6)) * (z.to - z.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        const p = atFrac(f, (k % 2 ? 1 : -1) * (HW[i] + 3 + rng() * 5));
        if (p.y >= 0) snowmen.push(mkRag({ x: p.x, z: p.z, scale: 0.9 + rng() * 0.35, walkR: 0 }));
      }
    }
    registerSpecies(snowmanGeo(), flatMat, snowmen);

    // portoes de slalom de esqui (vermelhos e azuis alternados — derrubaveis em ragdoll!)
    const slalomR = [], slalomB = [];
    for (const z of liv.slalom || []) {
      const n = z.count || 10;
      for (let k = 0; k < n; k++) {
        const f = z.from + ((k + 0.5) / n) * (z.to - z.from);
        const sg = k % 2 ? 1 : -1;
        const p = atFrac(f, sg * 6.5);
        const r = mkRag({ x: p.x, z: p.z, scale: 1.0, walkR: 0 });
        r.ry = -p.yaw;
        (k % 2 ? slalomB : slalomR).push(r);
      }
    }
    registerSpecies(slalomGateGeo(false), flatMat, slalomR);
    registerSpecies(slalomGateGeo(true), flatMat, slalomB);

    if (!lab) buildIceSetPieces(track, { group, anims, rng, gy, atFrac, low }); // cenario proprio do mapa (depende das fracoes dele)
  }

  // ==================================================================== FARM JUMP
  if (kind === 'farm' || lab) {
    // galinhas ragdoll
    const chW = [], chB = [];
    for (const z of liv.chickens || []) {
      const n = Math.round((low ? 0.55 : 1) * (z.count || 18));
      for (let k = 0; k < n; k++) {
        const f = z.from + rng() * (z.to - z.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        const p = atFrac(f, (rng() - 0.5) * 2 * (HW[i] + 4));
        if (p.y >= -0.4) (k % 3 === 0 ? chB : chW).push(mkRag({ x: p.x, z: p.z, scale: 1.05 + rng() * 0.25, walkR: 3.8 }));
      }
    }
    registerSpecies(chickenGeo(false), smoothMat, chW);
    registerSpecies(chickenGeo(true), smoothMat, chB);

    // pastos lotados de bichos no meio do caminho: vacas malhadas e marrons, porcos e ovelhas (todos ragdoll)
    const cows = [], cowsB = [], pigs = [], sheep = [];
    const herd = (z, n, spread, fn) => {
      for (let k = 0; k < Math.round((low ? 0.55 : 1) * n); k++) {
        const f = z.from + rng() * (z.to - z.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        const p = atFrac(f, (rng() - 0.5) * 2 * (HW[i] + spread));
        if (p.y >= -0.3 && !(T && T.waterAt(p.x, p.z))) fn(p, k);
      }
    };
    for (const z of liv.pasture || []) {
      herd(z, z.cows ?? 12, 6, (p, k) => (k % 3 === 2 ? cowsB : cows).push(mkRag({ x: p.x, z: p.z, scale: 1.05 + rng() * 0.2, walkR: 2.2, heavy: true })));
      herd(z, z.pigs ?? 16, 6, (p) => pigs.push(mkRag({ x: p.x, z: p.z, scale: 1.0 + rng() * 0.25, walkR: 3.2 })));
      herd(z, z.sheep ?? 0, 7, (p) => sheep.push(mkRag({ x: p.x, z: p.z, scale: 1.0 + rng() * 0.25, walkR: 2.6 })));
    }
    targets.cow = cows;
    registerSpecies(cowGeometry(true), flatMat, cows);
    registerSpecies(cowGeometry(false), flatMat, cowsB);
    registerSpecies(pigGeo(), smoothMat, pigs);
    registerSpecies(sheepGeo(), flatMat, sheep);

    // espantalhos quebraveis
    const scares = [];
    for (const z of liv.scarecrows || []) {
      for (let k = 0; k < (z.count || 6); k++) {
        const f = z.from + ((k + 0.5) / (z.count || 6)) * (z.to - z.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        const p = atFrac(f, (k % 2 ? 1 : -1) * (HW[i] + 2.5 + rng() * 4));
        scares.push(mkRag({ x: p.x, z: p.z, scale: 1.0, walkR: 0 }));
      }
    }
    registerSpecies(scarecrowGeo(), flatMat, scares);

    // ---- Girassois atravessaveis (copia exata da textura de farm.js + TODOS voltados para o sol!)
    {
      const spots = [];
      for (const z of liv.sunflowers || []) {
        const a = Math.floor(z.from * N), b = Math.ceil(z.to * N);
        const gap = z.gap ?? 4.2;
        const step = Math.max(1, Math.round((low ? gap * 1.6 : gap) / track.ds));
        for (let i = a; i < b; i += step) {
          const k = i % N, hw = HW[k] + (z.extra ?? 7);
          const countRow = Math.max(5, Math.round((hw * 2) / (low ? gap * 1.6 : gap)));
          for (let c = 0; c < countRow; c++) {
            const lat = -hw + ((c + 0.5) / countRow) * hw * 2;
            const x = X[k] + NX[k] * lat + (rng() - 0.5) * gap * 0.3;
            const z0 = Z[k] + NZ[k] * lat + (rng() - 0.5) * gap * 0.3;
            const y = Math.abs(lat) <= HW[k] + track.verge ? Math.max(ELEV[k], gy(x, z0)) : gy(x, z0);
            if (y >= -0.3 && !(T && T.waterAt(x, z0))) spots.push({ x, y, z: z0, s: 0.85 + rng() * 0.35 });
          }
        }
      }
      if (spots.length) {
        const sn = track.theme?.sun || [0, 0, -95, 62, 55];
        const sunYaw = Math.atan2(sn[4], sn[2]);
        const sunElev = Math.atan2(sn[3], Math.hypot(sn[2], sn[4]));
        const headGeo = new THREE.CircleGeometry(0.88, 8);
        headGeo.rotateX(-Math.min(0.55, sunElev * 0.65)); // sol a pino: a cabeca inclina, mas continua de frente para quem passa
        headGeo.rotateY(Math.PI / 2 - sunYaw);
        headGeo.translate(0, 2.45, 0);
        const headMat = new THREE.MeshStandardMaterial({ map: sunflowerHeadTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
        const imStem = new THREE.InstancedMesh(sunflowerStemGeo(), flatMat, spots.length);
        const imHead = new THREE.InstancedMesh(headGeo, headMat, spots.length);
        imStem.frustumCulled = false; imHead.frustumCulled = false;
        spots.forEach((sp, idx) => {
          const jy = (rng() - 0.5) * 0.14;
          E.set(0, jy, 0); Q.setFromEuler(E);
          M4.compose(P.set(sp.x, sp.y - 0.05, sp.z), Q, SC.set(sp.s, sp.s, sp.s));
          imStem.setMatrixAt(idx, M4); imHead.setMatrixAt(idx, M4);
          addFloraInstance(imStem, imHead, idx, sp.x, sp.y, sp.z, jy, sp.s);
        });
        finishPlants(imStem, imHead);
      }
    }

    // ---- Plantacao de trigo dourado atravessavel (sem cercas, sem parecer pista!)
    {
      const spots = [];
      for (const z of liv.wheat || []) {
        const a = Math.floor(z.from * N), b = Math.ceil(z.to * N);
        const step = Math.max(2, Math.round((low ? 6 : 3.8) / track.ds));
        for (let i = a; i < b; i += step) {
          const k = i % N, hw = HW[k] + (z.extra ?? 10);
          const countRow = Math.max(6, Math.round((hw * 2) / (low ? 5.5 : 3.6)));
          for (let c = 0; c < countRow; c++) {
            const lat = -hw + ((c + rng()) / countRow) * hw * 2;
            const x = X[k] + NX[k] * lat + (rng() - 0.5) * 1.4;
            const z0 = Z[k] + NZ[k] * lat + (rng() - 0.5) * 1.4;
            const y = gy(x, z0);
            if (y >= -0.3) spots.push({ x, y, z: z0, yaw: rng() * 6.28, s: 0.85 + rng() * 0.35 });
          }
        }
      }
      if (spots.length) {
        const im = new THREE.InstancedMesh(wheatClumpGeo(), flatMat, spots.length);
        im.frustumCulled = false;
        spots.forEach((sp, idx) => {
          E.set(0, sp.yaw, 0); Q.setFromEuler(E);
          im.setMatrixAt(idx, M4.compose(P.set(sp.x, sp.y - 0.05, sp.z), Q, SC.set(sp.s, sp.s, sp.s)));
          addFloraInstance(im, null, idx, sp.x, sp.y, sp.z, sp.yaw, sp.s);
        });
        finishPlants(im);
      }
    }

    // ---- Plantio de flores (1.0.0): canteiro QUADRADO e cercado (sim/farm.js flowerSquares) com fileiras retas de uma cor
    // so em camalhoes de terra molhada; a estrada atravessa e os carros invadem quebrando a cerca
    {
      const palette = [0xff3b5c, 0xffd21f, 0x9b55ff, 0xff7a1f, 0xfff4e6, 0xff5fb0, 0xd9182f, 0x5f8dff];
      const ROW = 2.0; // u entre fileiras (largura de um camalhao + sulco)
      const spots = [];
      const zones = liv.flowerFarm || [];
      const nr = {};
      const hAt = (x, z0) => { track.nearest(x, z0, -1, nr); return Math.abs(nr.d) <= HW[nr.idx] + track.verge ? Math.max(ELEV[nr.idx], gy(x, z0)) : gy(x, z0); };
      flowerSquares(track).forEach((q, zi) => {
        const along = zones[zi]?.along ?? 0.55; // u entre touceiras na mesma fileira
        const stepU = low ? along * 1.8 : along;
        const H2 = q.half * 2;
        // terra molhada embaixo das fileiras: grade no quadrado, seguindo o chao
        {
          const cols = Math.ceil(H2 / 3) + 1, pos = [], uv = [], idxs = [];
          for (let r = 0; r < cols; r++) for (let c = 0; c < cols; c++) {
            const u = -q.half + (r / (cols - 1)) * H2, v = -q.half + (c / (cols - 1)) * H2;
            const x = q.cx + q.ux * u + q.vx * v, z0 = q.cz + q.uz * u + q.vz * v;
            pos.push(x, hAt(x, z0) + 0.3, z0); uv.push((v + q.half) / ROW, (u + q.half) / 6);
          }
          for (let r = 1; r < cols; r++) for (let c = 1; c < cols; c++) {
            const p0 = (r - 1) * cols + c - 1, p1 = r * cols + c - 1;
            idxs.push(p0, p0 + 1, p1, p0 + 1, p1 + 1, p1);
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
          geo.setIndex(idxs);
          geo.computeVertexNormals();
          const soil = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: wetSoilTexture(), roughness: 0.38, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
          soil.receiveShadow = !low;
          group.add(soil);
        }
        // fileiras retas ao longo do quadrado (paralelas a estrada no meio do canteiro), cada uma de uma cor
        const rows = Math.floor(H2 / ROW);
        for (let r = 0; r < rows; r++) {
          const v = -q.half + (r + 0.5) * ROW;
          for (let u = -q.half + 1; u < q.half - 1; u += stepU) {
            const uu = u + (rng() - 0.5) * 0.25;
            const x = q.cx + q.ux * uu + q.vx * v, z0 = q.cz + q.uz * uu + q.vz * v;
            const y = hAt(x, z0);
            if (y >= -0.3 && !(T && T.waterAt(x, z0))) spots.push({ x, y: y + 0.28, z: z0, yaw: rng() * 6.28, s: 1.05 + rng() * 0.3, color: palette[r % palette.length] });
          }
        }
      });
      if (spots.length) {
        const leaves = new THREE.InstancedMesh(rowLeafGeo(), flatMat, spots.length);
        const im = new THREE.InstancedMesh(rowFlowerGeo(), flatMat, spots.length);
        im.frustumCulled = leaves.frustumCulled = false;
        const col = new THREE.Color();
        spots.forEach((sp, idx) => {
          E.set(0, sp.yaw, 0); Q.setFromEuler(E);
          M4.compose(P.set(sp.x, sp.y - 0.05, sp.z), Q, SC.set(sp.s, sp.s, sp.s));
          leaves.setMatrixAt(idx, M4); im.setMatrixAt(idx, M4);
          col.setHex(sp.color); im.setColorAt(idx, col);
          addFloraInstance(leaves, im, idx, sp.x, sp.y, sp.z, sp.yaw, sp.s);
        });
        finishPlants(leaves, im);
      }
    }

    if (!lab) buildFarmSetPieces(track, { group, anims, rng, gy, atFrac, low }); // cenario proprio do mapa (depende das fracoes dele)
  }

  // ==================================================================== WATER HILL (e a praia da ilha do Vulcao)
  if (kind === 'coast' || lab || (kind === 'volcano' && (liv.crabs || liv.turtles || liv.gulls))) {
    const scatter = (zones, def, spread, fn) => {
      const out = [];
      for (const z of zones || []) {
        const n = Math.round((low ? 0.55 : 1) * (z.count || def));
        for (let k = 0; k < n; k++) {
          const f = z.from + rng() * ((z.to < z.from ? 1 : 0) + z.to - z.from);
          const i = ((Math.floor(f * N) % N) + N) % N;
          const p = atFrac(f, (rng() - 0.5) * 2 * (HW[i] + spread));
          if (p.y >= -0.4 && !(T && T.waterAt(p.x, p.z))) out.push(fn(p));
        }
      }
      return out;
    };
    // caranguejos andando de lado pela areia (correm em circulos curtos)
    registerSpecies(crabGeo(), smoothMat, scatter(liv.crabs, 20, 4, (p) => mkRag({ x: p.x, z: p.z, scale: 1.1 + rng() * 0.6, walkR: 2.2 })));
    // tartarugas devagar a caminho do mar
    registerSpecies(turtleGeo(), smoothMat, scatter(liv.turtles, 8, 2, (p) => { const r = mkRag({ x: p.x, z: p.z, scale: 1.1 + rng() * 0.4, walkR: 1.2, heavy: true }); r.walkSp = 0.12 + rng() * 0.1; return r; }));
    // gaivotas pousadas na areia (voam longe quando atropeladas)
    registerSpecies(standingGullGeo(), smoothMat, scatter(liv.gulls, 12, 6, (p) => mkRag({ x: p.x, z: p.z, scale: 1 + rng() * 0.3, walkR: 1.6 })));
    // castelos de areia (desmancham voando)
    registerSpecies(castleGeo(), flatMat, scatter(liv.castles, 8, -4, (p) => mkRag({ x: p.x, z: p.z, scale: 0.9 + rng() * 0.5, walkR: 0 })));
    if (kind === 'coast') buildCoastSetPieces(track, { group, anims, rng, gy, atFrac, low });
  }

  // ==================================================================== DEATH MOUNTAIN
  if (kind === 'desert' || lab) {
    const spots = [];
    for (const z of liv.cacti || []) {
      const n = Math.round((low ? 0.6 : 1) * (z.count || 32));
      for (let k = 0; k < n; k++) {
        const f = z.from + rng() * (z.to - z.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        const hw = HW[i];
        const side = rng() < 0.5 ? -1 : 1;
        // cactos espalhados perto das bordas e nas faixas largas (longe do centro reto das rampas)
        const lat = side * (9 + rng() * Math.max(4, hw - 4));
        const pt = track.pointAt(f * track.length);
        const x = pt.x + pt.nx * lat, z0 = pt.z + pt.nz * lat;
        if (track.chasmContains(x, z0)) continue;
        const y = Math.abs(lat) <= hw + track.verge ? track.elevAt(f * track.length) : gy(x, z0);
        spots.push({ x, y, z: z0, yaw: rng() * 6.28, s: 0.85 + rng() * 0.65 });
      }
    }
    if (spots.length) {
      const im = new THREE.InstancedMesh(cactusGeo(), flatMat, spots.length);
      im.frustumCulled = false; im.castShadow = !low;
      spots.forEach((sp, idx) => {
        E.set(0, sp.yaw, 0); Q.setFromEuler(E);
        im.setMatrixAt(idx, M4.compose(P.set(sp.x, sp.y - 0.05, sp.z), Q, SC.set(sp.s, sp.s, sp.s)));
        addFloraInstance(im, null, idx, sp.x, sp.y, sp.z, sp.yaw, sp.s);
      });
      finishPlants(im);
    }
    const scatterD = (zones, def, minD, maxD, fn) => {
      const out = [];
      for (const z of zones || []) {
        const n = Math.round((low ? 0.6 : 1) * (z.count || def));
        for (let k = 0; k < n; k++) {
          const f = z.from + rng() * (z.to - z.from);
          const lat = (rng() < 0.5 ? -1 : 1) * (minD + rng() * (maxD - minD));
          const p = atFrac(f, lat);
          if (!track.chasmContains(p.x, p.z)) out.push(fn(p));
        }
      }
      return out;
    };
    registerSpecies(coyoteGeo(), flatMat, scatterD(liv.coyotes, 6, 8, 22, (p) => mkRag({ x: p.x, z: p.z, scale: 1.05 + rng() * 0.25, walkR: 3.2 })));
    registerSpecies(lizardGeo(), smoothMat, scatterD(liv.lizards, 8, 3, 7.5, (p) => mkRag({ x: p.x, z: p.z, scale: 1.2 + rng() * 0.4, walkR: 1.8 })));
    if (!lab) buildDesertSetPieces(track, { group, anims, rng, gy, atFrac, low }); // cenario proprio do mapa (depende das fracoes dele)
  }

  // ==================================================================== VULCAO
  if (kind === 'volcano') {
    const spots = [];
    for (const z of liv.burnedTrees || []) {
      const n = Math.round((low ? 0.6 : 1) * (z.count || 24));
      for (let k = 0; k < n; k++) {
        const f = z.from + rng() * (z.to - z.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        const hw = HW[i];
        const lat = (rng() < 0.5 ? -1 : 1) * (7 + rng() * Math.max(4, hw - 2));
        const pt = track.pointAt(f * track.length);
        const x = pt.x + pt.nx * lat, z0 = pt.z + pt.nz * lat;
        if (track.chasmContains(x, z0) || (T && T.waterAt(x, z0))) continue;
        const y = Math.abs(lat) <= hw + track.verge ? track.elevAt(f * track.length) : gy(x, z0);
        spots.push({ x, y, z: z0, yaw: rng() * 6.28, s: 0.8 + rng() * 0.7 });
      }
    }
    if (spots.length) {
      const im = new THREE.InstancedMesh(burnedTreeGeo(), flatMat, spots.length);
      im.frustumCulled = false; im.castShadow = !low;
      spots.forEach((sp, idx) => {
        E.set(0, sp.yaw, 0); Q.setFromEuler(E);
        im.setMatrixAt(idx, M4.compose(P.set(sp.x, sp.y - 0.05, sp.z), Q, SC.set(sp.s, sp.s, sp.s)));
        addFloraInstance(im, null, idx, sp.x, sp.y, sp.z, sp.yaw, sp.s);
      });
      finishPlants(im);
    }
    const scatterV = (zones, def, minD, maxD, fn) => {
      const out = [];
      for (const z of zones || []) {
        const n = Math.round((low ? 0.6 : 1) * (z.count || def));
        for (let k = 0; k < n; k++) {
          const f = z.from + rng() * (z.to - z.from);
          const lat = (z.side ?? (rng() < 0.5 ? -1 : 1)) * (minD + rng() * (maxD - minD));
          const p = atFrac(f, lat);
          if (!track.chasmContains(p.x, p.z) && (!T || !T.waterAt(p.x, p.z))) out.push(fn(p));
        }
      }
      return out;
    };
    registerSpecies(goatGeo(), flatMat, scatterV(liv.goats, 6, 9, 18, (p) => mkRag({ x: p.x, z: p.z, scale: 1.0 + rng() * 0.25, walkR: 2.0 })));
    registerSpecies(salamanderGeo(), smoothMat, scatterV(liv.salamanders, 8, 5, 16, (p) => mkRag({ x: p.x, z: p.z, scale: 1.3 + rng() * 0.4, walkR: 2.2 })));
    buildVolcanoSetPieces(track, { group, anims, rng, gy, atFrac, low });
  }

  // ==================================================================== BICHOS EXTRAS (todas as pistas)
  // liv.extra: [{ sp: 'seal'|'fox'|..., from, to, count, d0?, d1?, side?, walkR?, scale? }] na beira da pista, fora da agua
  {
    const bySp = new Map();
    for (const z of liv.extra || []) {
      if (!EXTRA_GEO[z.sp]) continue;
      const n = Math.round((low ? 0.6 : 1) * (z.count || 6));
      for (let k = 0; k < n; k++) {
        const f = (z.from + rng() * (((z.to < z.from ? z.to + 1 : z.to)) - z.from)) % 1;
        const i = ((Math.floor(f * N) % N) + N) % N;
        const sg = z.side ?? (rng() < 0.5 ? -1 : 1);
        const p = atFrac(f, sg * (HW[i] + track.verge + (z.d0 ?? 2) + rng() * ((z.d1 ?? 10) - (z.d0 ?? 2))));
        if (track.chasmContains(p.x, p.z) || (T && T.waterAt(p.x, p.z))) continue;
        if (Math.abs(gy(p.x, p.z) - ELEV[i]) > 3) continue;
        let list = bySp.get(z.sp);
        if (!list) bySp.set(z.sp, (list = []));
        list.push(mkRag({ x: p.x, z: p.z, scale: (z.scale || 1) * (0.9 + rng() * 0.25), walkR: z.walkR ?? 2, heavy: z.sp === 'longhorn' || z.sp === 'moose' }));
      }
    }
    for (const [sp, list] of bySp) registerSpecies(EXTRA_GEO[sp](), flatMat, list);
  }

  // ==================================================================== PESSOAS (todas as pistas): render/people.js
  const people = buildPeople(track, { liv, gy, atFrac, rng, low, mkRag, registerSpecies, targets });
  const hits = []; // atropelamentos desde a ultima leitura: { car, x, y, z }
  const knock = (r, c) => {
    const dx = r.x - c.x, dz = r.z - c.z;
    if (r.state !== 'idle' || (r.person && Math.abs(c.y - r.y) > 3) || (c.air && c.y > r.y + 3) || dx * dx + dz * dz >= (r.heavy ? 11 : 7.5)) return;
    const sp = Math.max(18, Math.hypot(c.vx, c.vz));
    const len = Math.hypot(dx, dz) || 1;
    const spread = (rng() - 0.5) * 14;
    const mult = r.heavy ? 0.9 : 1.45;
    r.vx = c.vx * mult + (dx / len) * 14 + spread;
    r.vz = c.vz * mult + (dz / len) * 14 - spread;
    r.vy = (r.heavy ? 9 : 13) + sp * (r.heavy ? 0.28 : 0.42) + rng() * 7;
    r.wx = (rng() - 0.5) * 20; r.wy = (rng() - 0.5) * 20; r.wz = (rng() - 0.5) * 20;
    r.state = 'fly'; r.t = 0; r.landed = false;
    hits.push({ car: c.id, x: r.x, y: r.y, z: r.z, person: !!r.person }); // pessoa ou bicho: o mural conta os dois
  };

  let prevT = 0;
  function update(time, cars) {
    const dt = prevT ? Math.min(0.05, Math.max(0, time - prevT)) : 0.016;
    prevT = time;

    // 1. Checa colisoes carro x ragdoll usando grade espacial O(1)
    if (cars) for (const c of cars) {
      if (!c.alive) continue;
      const cx = Math.floor(c.x / CELL), cz = Math.floor(c.z / CELL);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const bucket = ragGrid.get(cellKey(cx + a, cz + b));
        if (!bucket) continue;
        for (const r of bucket) knock(r, c);
      }
      for (const r of people.crossers) knock(r, c); // saem da celula onde nasceram
      // 2. Plantas tombam NA HORA em que o para-choque dianteiro encosta: testa o segmento do centro ate a frente do carro
      //    (mais o que ele anda neste quadro), para nada ficar de pe na frente e cair so depois de o carro passar
      const hx = Math.cos(c.h), hz = Math.sin(c.h);
      const reach = 2.1 + Math.max(0, c.vx * hx + c.vz * hz) * Math.max(dt, 1 / 60) * 1.5;
      const fx = c.x + hx * reach, fz = c.z + hz * reach;
      const fcx = Math.floor(fx / CELL), fcz = Math.floor(fz / CELL);
      const segLen2 = reach * reach;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        for (const key of fcx === cx && fcz === cz ? [cellKey(cx + a, cz + b)] : [cellKey(cx + a, cz + b), cellKey(fcx + a, fcz + b)]) {
          const bucket = floraGrid.get(key);
          if (!bucket) continue;
          for (const fl of bucket) {
            if (fl.down || c.y > fl.y + 3) continue;
            const dx = fl.x - c.x, dz = fl.z - c.z;
            const u = Math.max(0, Math.min(segLen2, dx * hx * reach + dz * hz * reach)) / segLen2;
            const ex = dx - hx * reach * u, ez = dz - hz * reach * u;
            if (ex * ex + ez * ez < 4.4) {
              fl.down = true;
              const l = Math.hypot(c.vx, c.vz);
              fl.dirX = l > 1 ? c.vx / l : hx; fl.dirZ = l > 1 ? c.vz / l : hz;
              fl.ang = 0.9; // ja comeca bem inclinada: sem atraso visivel
              activeFalling.push(fl);
            }
          }
        }
      }
    }

    // 3. Atualiza matrizes das especies (so marca needsUpdate se moveu)
    // so anda quem esta perto do pelotao (a camera segue os carros): longe dali o bicho fica parado e nao custa CPU
    let bx0 = -Infinity, bx1 = Infinity, bz0 = -Infinity, bz1 = Infinity;
    if (cars && cars.some((c) => c.alive)) {
      bx0 = bz0 = Infinity; bx1 = bz1 = -Infinity;
      for (const c of cars) if (c.alive) { bx0 = Math.min(bx0, c.x); bx1 = Math.max(bx1, c.x); bz0 = Math.min(bz0, c.z); bz1 = Math.max(bz1, c.z); }
      bx0 -= 170; bx1 += 170; bz0 -= 170; bz1 += 170;
    }
    people.update(time, dt, cars, bx0, bx1, bz0, bz1);
    for (const r of allRagdolls) {
      if (r.state === 'held') continue; // na garra: quem move e hold() (1.1.2)
      if (r.state === 'idle') {
        if (r.person) continue;
        if (r.walkR > 0 && r.homeX > bx0 && r.homeX < bx1 && r.homeZ > bz0 && r.homeZ < bz1) {
          const a = time * r.walkSp + r.ph;
          const nx = r.homeX + Math.cos(a) * r.walkR, nz = r.homeZ + Math.sin(a * 1.3) * r.walkR * 0.7;
          const dx = nx - r.x, dz = nz - r.z;
          r.x = nx; r.z = nz; r.y = gy(nx, nz);
          if (dx * dx + dz * dz > 1e-6) r.yaw = Math.atan2(dz, dx);
          E.set(r.belly ? 0 : Math.sin(time * 7 + r.ph) * 0.08, -r.yaw, r.belly ? -Math.PI * 0.46 : Math.sin(time * 7 + r.ph) * 0.12);
          Q.setFromEuler(E);
          r.sp.im.setMatrixAt(r.idx, M4.compose(P.set(r.x, r.y + (r.belly ? 0.22 : Math.abs(Math.sin(time * 7 + r.ph)) * 0.06), r.z), Q, SC.set(r.s, r.s, r.s)));
          r.sp.dirty = true;
        }
      } else if (r.state === 'fly') {
        r.t += dt;
        r.vy -= 36 * dt;
        const px = r.x, py = r.y, pz = r.z;
        r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
        if (bounce(track, r, px, py, pz, groundAt, r.heavy ? 1.2 : 0.5)) { r.wy = -r.wy; }
        r.rx += r.wx * dt; r.ry += r.wy * dt; r.rz += r.wz * dt;
        const g = r.person ? track.groundAt(r.x, r.z, r.road, gtmp).y : gy(r.x, r.z); // pessoa cai no piso da pista (pontes, viadutos)
        if (r.y <= g + 0.25) {
          r.y = g + 0.25;
          if (r.person) { r.rx = r.wx = r.wz = 0; r.rz = Math.PI / 2; r.landed = true; } // cai deitada e desliza, sem enterrar o tronco (e para de se debater)
          r.vy = Math.abs(r.vy) * 0.45;
          r.vx *= 0.68; r.vz *= 0.68; r.wx *= 0.65; r.wy *= 0.65; r.wz *= 0.65;
          if (r.vy < 2.2 && Math.hypot(r.vx, r.vz) < 2.5) { r.state = 'down'; r.t = 0; }
        }
        if (r.t > (r.person ? 3.5 : 7)) { r.state = 'down'; r.t = 0; } // preso quicando numa parede: assenta em vez de se debater
        if (r.person && r.state === 'down') E.set(0, r.ry, Math.PI / 2); else E.set(r.rx, r.ry, r.rz); // pessoa termina deitada
        Q.setFromEuler(E);
        r.sp.im.setMatrixAt(r.idx, M4.compose(P.set(r.x, r.y, r.z), Q, SC.set(r.s, r.s * (r.person && r.state === 'fly' && !r.landed ? POSE.fly : 1), r.s)));
        r.sp.dirty = true;
      } else {
        r.t += dt;
        if (r.t > (r.person ? 25 : 7)) {
          r.x = r.homeX; r.z = r.homeZ; r.y = gy(r.x, r.z);
          r.rx = 0; r.rz = 0; r.state = 'idle'; r.t = 0; r.landed = false;
          if (r.person) people.reset(r);
          E.set(0, r.ry, 0); Q.setFromEuler(E);
          r.sp.im.setMatrixAt(r.idx, M4.compose(P.set(r.x, r.y, r.z), Q, SC.set(r.s, r.s, r.s)));
          r.sp.dirty = true;
        }
      }
    }
    for (const sp of species) if (sp.dirty) { sp.im.instanceMatrix.needsUpdate = true; sp.dirty = false; }

    // 4. Anima so as plantas que estao tombando neste momento
    if (activeFalling.length) {
      for (let i = activeFalling.length - 1; i >= 0; i--) {
        const fl = activeFalling[i];
        fl.ang = Math.min(1.38, fl.ang + Math.max(dt, 1 / 60) * 16);
        E.set(fl.dirZ * fl.ang, fl.yaw, -fl.dirX * fl.ang, 'YXZ'); Q.setFromEuler(E);
        M4.compose(P.set(fl.x, fl.y - 0.05, fl.z), Q, SC.set(fl.s, fl.s, fl.s));
        fl.im.setMatrixAt(fl.idx, M4);
        fl.im.instanceMatrix.needsUpdate = true;
        (fl.im.userData.tilted ||= []).push(fl.idx); // o Culler troca so estas
        if (fl.im2) {
          fl.im2.setMatrixAt(fl.idx, M4);
          fl.im2.instanceMatrix.needsUpdate = true;
          (fl.im2.userData.tilted ||= []).push(fl.idx);
        }
        if (fl.ang >= 1.38) activeFalling.splice(i, 1);
      }
    }

    for (const fn of anims) fn(time, dt, cars);
  }

  function blast(x, z, r) {
    for (const d of allRagdolls) {
      const dx = d.x - x, dz = d.z - z, dist = Math.hypot(dx, dz);
      if (dist > r + 4) continue;
      const k = Math.max(0.35, 1 - dist / (r + 4));
      const nx = dist > 0.1 ? dx / dist : Math.cos(rng() * 6.28);
      const nz = dist > 0.1 ? dz / dist : Math.sin(rng() * 6.28);
      d.vx = nx * (26 + rng() * 18) * k; d.vz = nz * (26 + rng() * 18) * k;
      d.vy = (18 + rng() * 12) * k;
      d.wx = (rng() - 0.5) * 26; d.wy = (rng() - 0.5) * 26; d.wz = (rng() - 0.5) * 26;
      d.state = 'fly'; d.t = 0;
    }
  }

  // 1.1.2: a garra pega pessoa ou bicho. grab() marca o mais perto como preso e devolve um numero; hold() poe o boneco onde a
  // simulacao manda (cabo, teto do carro, voo do arremesso); fling() solta com velocidade e o boneco cai pela fisica de sempre.
  const held = new Map();
  let heldN = 0;
  function grab(x, z, rad) {
    let best = null, bd = rad * rad;
    const look = (r) => {
      if (r.state !== 'idle' && r.state !== 'down') return;
      const d = (r.x - x) ** 2 + (r.z - z) ** 2;
      if (d < bd) { bd = d; best = r; }
    };
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const r of ragGrid.get(cellKey(cx + a, cz + b)) || []) look(r);
    for (const r of people.crossers) look(r);
    if (!best) return null;
    best.state = 'held';
    held.set(++heldN, best);
    return { id: heldN, person: !!best.person, heavy: !!best.heavy };
  }
  function hold(id, x, y, z, yaw, time = 0) {
    const r = held.get(id);
    if (!r) return;
    r.x = x; r.y = y; r.z = z;
    E.set(Math.sin(time * 9) * 0.35, -yaw, r.person ? Math.PI / 2 + Math.sin(time * 11) * 0.3 : Math.sin(time * 8) * 0.4); // se debatendo
    Q.setFromEuler(E);
    r.sp.im.setMatrixAt(r.idx, M4.compose(P.set(x, y, z), Q, SC.set(r.s, r.s, r.s)));
    r.sp.dirty = true;
  }
  function fling(id, vx = 0, vy = 0, vz = 0) {
    const r = held.get(id);
    if (!r) return;
    held.delete(id);
    r.vx = vx; r.vy = vy; r.vz = vz;
    r.wx = (rng() - 0.5) * 18; r.wy = (rng() - 0.5) * 18; r.wz = (rng() - 0.5) * 18;
    r.state = 'fly'; r.t = 0; r.landed = false;
  }
  function releaseAll() { for (const id of [...held.keys()]) fling(id); }

  return { group, update, blast, hits, grab, hold, fling, releaseAll };
}
