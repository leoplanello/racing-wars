// Bichos (2.0, frente 4): modelos low-poly feitos em codigo, animacao no shader e comportamento na CPU.
//
// Cada especie e uma InstancedMesh (perto) mais uma versao simplificada (longe). Nada de dado por instancia fora da
// matriz e da cor, para o Culler (render/cull.js) poder reordenar as instancias:
//   escala y / escala x   pose (APOSE): parado, pastando, andando, correndo, arremessado, caido, voando
//   instanceColor         tom do pelo (variacao leve) e semente da fase da animacao
//   atributo `rig`        (peca, pivo x, y, z): perna, cabeca, rabo, asa ou pata de caranguejo e o ponto onde gira
// O shader desfaz o esticao da pose antes da matriz, entao o bicho nao fica deformado.
//
// Comportamento (makeZoo): pasta, olha em volta, anda ate um ponto do proprio canto e foge do carro. Todo trecho que o
// bicho anda e conferido antes contra arvores, pedras, casas, cercas, agua, abismo e degrau (`clear`); se nao ha
// caminho livre, ele fica onde esta. As aves (gaivota) levantam voo em vez de correr.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { colored } from './colored.js';
import { makeRng } from '/sim/rng.js';

export const APOSE = { stand: 0, graze: 1, walk: 2, run: 3, fly: 4, down: 5, soar: 6 };
const PK = 0.01; // escala y = escala x * (1 + PK * pose)
const O3 = [0, 0, 0];
// pecas do `rig`
const FL = 1, FR = 2, BL = 3, BR = 4, LL = 5, LR = 6, HEAD = 7, TAIL = 8, WL = 9, WR = 10, CL = 11, CR = 12;

// LOD.far: cada especie e montada duas vezes; na segunda (longe) as esferas e cilindros tem poucos lados e os detalhes somem
const LOD = { far: false };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ball = (r, w = 7, h = 5, ...a) => new THREE.SphereGeometry(r, LOD.far ? Math.min(w, 5) : Math.min(w, 8), LOD.far ? Math.min(h, 3) : Math.min(h, 5), ...a); // perto: no maximo 8x5 faces (a sombra desenha cada bicho de novo)
const cyl = (a, b, h, s = 6, open = false) => new THREE.CylinderGeometry(a, b, h, LOD.far ? 4 : Math.min(s, 6), 1, open); // open: sem tampas (ponta escondida)
const cone = (r, h, s = 5) => new THREE.ConeGeometry(r, h, LOD.far ? 4 : s);
const ico = (r) => new THREE.IcosahedronGeometry(r, 0);

/** Junta as pecas com o atributo `rig`. Longe (LOD.far) pula as marcadas com null no 5o argumento (olhos, narinas, cascos)
 * e usa a geometria do 5o argumento quando ela vem. */
function rigger() {
  const parts = [];
  const tag = (g, part, pv) => {
    const n = g.getAttribute('position').count, a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { a[i * 4] = part; a[i * 4 + 1] = pv[0]; a[i * 4 + 2] = pv[1]; a[i * 4 + 3] = pv[2]; }
    g.setAttribute('rig', new THREE.BufferAttribute(a, 4));
    return g;
  };
  const RAY = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0)), HIT = new THREE.Vector3(), TA = new THREE.Vector3(), TB = new THREE.Vector3(), TC = new THREE.Vector3();
  return {
    /** Altura da barriga em (x, z): o ponto mais baixo do corpo (rig 0) ja montado, ou Infinity se ali nao ha corpo. */
    bodyLow(x, z) {
      let low = Infinity;
      RAY.origin.set(x, 50, z);
      for (const g of parts) {
        const r = g.getAttribute('rig');
        if (r.getX(0) !== 0) continue;
        const P = g.getAttribute('position'), I = g.index, n = I ? I.count : P.count;
        for (let i = 0; i < n; i += 3) {
          const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2;
          if (RAY.intersectTriangle(TA.fromBufferAttribute(P, a), TB.fromBufferAttribute(P, b), TC.fromBufferAttribute(P, c), false, HIT)) low = Math.min(low, HIT.y);
        }
      }
      return low;
    },
    add(geo, hex, part = 0, pv = O3, farGeo) {
      if (LOD.far && farGeo === null) return;
      parts.push(tag(colored(LOD.far && farGeo ? farGeo : geo, hex), part, pv));
    },
    build(k = 1) {
      const g = mergeGeometries(parts);
      if (k !== 1) {
        g.scale(k, k, k);
        const r = g.getAttribute('rig');
        for (let i = 0; i < r.count; i++) r.setXYZW(i, r.getX(i), r.getY(i) * k, r.getZ(i) * k, r.getW(i) * k);
      }
      g.computeBoundingSphere();
      return g;
    },
  };
}

// ---- pecas comuns
function eyes(R, x, y, z, r, pv, white = true) {
  for (const s of [1, -1]) {
    if (white) R.add(ball(r, 6, 4).translate(x, y, s * z), 0xfbfbf4, HEAD, pv, null);
    const p = white ? r * 0.6 : r;
    R.add(ball(p, 5, 3).translate(x + (white ? r * 0.5 : 0), y + r * 0.08, s * (z + (white ? r * 0.25 : 0))), 0x15110e, HEAD, pv, null);
  }
}
/** Perna de quadrupede: coxa, canela e casco; gira no quadril (x, hip, z). */
/** Perna de quadrupede: a coxa (ou o antebraco) sobe ate dentro da barriga medida em (x, z), com o musculo da anca ou do
 *  ombro fazendo a emenda; joelho, canela fina e casco. Gira a partir da barriga (o pivo fica dentro do corpo). */
function legQ(R, x, z, hip, w, col, hoof, part) {
  const low = R.bodyLow(x, z), back = part === BL || part === BR;
  if (LOD.far && !Number.isFinite(low)) { // corpo de longe (poucas faces) nao cobre o ponto: a perna entra inclinada no corpo
    let k = 0.9, l = Infinity;
    for (; k > 0.3 && !Number.isFinite(l); k -= 0.1) l = R.bodyLow(x * k, z * k);
    k += 0.1;
    const A = new THREE.Vector3(x, 0, z), B = new THREE.Vector3(x * k, (Number.isFinite(l) ? l : hip) + w * 0.4, z * k), d = B.clone().sub(A);
    const g = box(w * 0.8, d.length(), w * 0.8).translate(0, d.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(x, 0, z);
    return R.add(g, col, part, [B.x, B.y - w * 0.1, B.z]);
  }
  const top = Number.isFinite(low) ? Math.max(low, hip) + w * 0.35 : hip, knee = hip * 0.5, pv = [x, top - w * 0.35, z];
  const tw = w * (back ? 0.74 : 0.62);
  R.add(cyl(tw, w * 0.42, top - knee, 6, true).translate(x, (top + knee) / 2, z), col, part, pv, box(w * 0.8, top, w * 0.8).translate(x, top / 2, z));
  R.add(ball(w * (back ? 0.85 : 0.72), 5, 4).scale(back ? 1.25 : 1.05, 1.5, 0.82).translate(x + (back ? -w * 0.12 : w * 0.05), top - w * 0.3, z * 0.96), col, part, pv, null);
  R.add(cyl(w * 0.42, w * 0.33, knee - hip * 0.1 + w * 0.1, 5, true).translate(x, (knee + hip * 0.1 + w * 0.1) / 2, z), col, part, pv, null); // canela (o joelho e a emenda)
  R.add(cyl(w * 0.4, w * 0.48, hip * 0.13, 6).translate(x, hip * 0.065, z), hoof, part, pv, null);
}
/** Tronco de mamifero: barril no meio, peito na frente e garupa atras (em vez de um elipsoide so, que parece balao).
 *  L = comprimento, H = altura, W = largura, y = altura do centro; chest/rump engrossam o peito e a garupa. */
function torso(R, L, y, H, W, col, chest = 1.1, rump = 1, waist = 1) {
  R.add(ball(0.5, 9, 6).scale(L * 0.92, H * waist, W * waist).translate(0, y, 0), col);
  R.add(ball(0.5, 7, 5).scale(L * 0.44, H * chest, W * 1.04).translate(L * 0.27, y + H * 0.05, 0), col, 0, O3, null);
  R.add(ball(0.5, 7, 5).scale(L * 0.42, H * rump, W * 1.06).translate(-L * 0.28, y + H * 0.04, 0), col, 0, O3, null);
}
const QUAD = [[1, 1, FL], [1, -1, FR], [-1, 1, BL], [-1, -1, BR]];
const legs4 = (R, x, z, hip, w, col, hoof) => QUAD.forEach(([sx, sz, p]) => legQ(R, sx * x, sz * z, hip, w, col, hoof, p));
/** Asa (ou nadadeira) dobrada junto ao corpo, pendurada do ombro para baixo e para tras (`tilt`); o shader abre. */
function wings(R, x, y, z, len, w, col, tilt, tipCol) {
  for (const [s, p] of [[1, WL], [-1, WR]]) {
    R.add(ball(0.5, 6, 4).scale(w, len, 0.07).translate(0, -len / 2, 0).rotateZ(-tilt).translate(x, y, s * z), col, p, [x, y, s * z]);
    if (tipCol) R.add(ball(0.5, 5, 3).scale(w * 0.6, len * 0.3, 0.075).translate(0, -len * 0.86, 0).rotateZ(-tilt).translate(x, y, s * z), tipCol, p, [x, y, s * z], null);
  }
}
/** Perna de ave: canela fina e pe de tres dedos. */
function birdLegs(R, x, hip, z, col) {
  for (const [s, p] of [[1, LL], [-1, LR]]) {
    const low = R.bodyLow(x, s * z), top = Number.isFinite(low) ? Math.max(low, hip) + 0.04 : hip, pv = [x, top - 0.04, s * z];
    R.add(cyl(0.024, 0.02, top, 4).translate(x, top / 2, s * z), col, p, pv);
    R.add(box(0.17, 0.025, 0.09).translate(x + 0.05, 0.012, s * z), col, p, pv, null);
  }
}

// ---- especies (eixo +X = frente, pes no chao)
function cow({ coat, patch, horns = 'short', muzzle = 0xe9b3a3 }) {
  const R = rigger(), HP = [0.85, 1.48, 0];
  torso(R, 2.3, 1.38, 1.1, 0.96, coat, 1.08, 1.02);
  if (patch) {
    for (const [x, y, z, sx] of [[-0.35, 1.5, 0.43, 1.4], [0.45, 1.3, -0.44, 1.1], [-0.6, 1.25, -0.4, 0.9], [0.2, 1.55, 0.44, 0.8]]) R.add(ball(0.32, 6, 4).scale(sx, 1.05, 0.45).translate(x, y, z), patch);
    R.add(ball(0.32, 6, 4).scale(1.3, 0.35, 1.1).translate(-0.1, 1.88, 0), patch);
  }
  R.add(ball(0.2, 6, 4).scale(1, 0.75, 1).translate(-0.5, 0.86, 0), 0xf0a8b0, 0, O3, null); // ubere
  R.add(ball(0.36, 7, 5).scale(1.2, 1, 0.85).translate(0.95, 1.55, 0), coat, HEAD, HP);
  R.add(ball(0.33, 8, 6).scale(1.15, 1, 0.9).translate(1.35, 1.68, 0), coat, HEAD, HP);
  if (patch) R.add(ball(0.2, 6, 4).scale(1, 1, 0.9).translate(1.42, 1.85, 0.12), patch, HEAD, HP, null);
  R.add(ball(0.25, 7, 5).scale(0.9, 0.78, 1.05).translate(1.68, 1.52, 0), muzzle, HEAD, HP);
  for (const s of [1, -1]) {
    R.add(ball(0.04, 5, 3).translate(1.89, 1.55, s * 0.09), 0x3a2622, HEAD, HP, null);
    R.add(box(0.1, 0.07, 0.32).rotateX(s * 0.3).translate(1.24, 1.84, s * 0.38), coat, HEAD, HP);
    if (horns === 'short') R.add(cone(0.05, 0.22, 5).rotateX(-s * 0.5).translate(1.3, 1.98, s * 0.18), 0xeee3c8, HEAD, HP, null);
    else {
      R.add(cyl(0.035, 0.08, 0.85, 5).rotateX(Math.PI / 2).translate(1.28, 1.98, s * 0.55), 0xeee3c8, HEAD, HP);
      R.add(cone(0.04, 0.3, 5).rotateX(-s * 0.4).translate(1.28, 2.1, s * 1.02), 0xeee3c8, HEAD, HP, null);
    }
  }
  eyes(R, 1.58, 1.78, 0.22, 0.065, HP);
  legs4(R, 0.7, 0.3, 0.95, 0.3, coat, 0x3a2a22);
  R.add(cyl(0.035, 0.035, 0.75, 4).translate(-1.14, 1.38, 0), coat, TAIL, [-1.1, 1.75, 0]);
  R.add(ball(0.09, 5, 3).scale(1, 1.4, 1).translate(-1.14, 0.98, 0), 0x2a1e18, TAIL, [-1.1, 1.75, 0], null);
  return R.build();
}

function pig() {
  const R = rigger(), pink = 0xf4a6b5, HP = [0.6, 0.95, 0];
  R.add(ball(0.56, 9, 6).scale(1.45, 1, 1).translate(0, 0.88, 0), pink);
  R.add(ball(0.38, 8, 6).translate(0.82, 1.0, 0), pink, HEAD, HP);
  R.add(cyl(0.17, 0.19, 0.18, 8).rotateZ(Math.PI / 2).translate(1.2, 0.94, 0), 0xea8a9e, HEAD, HP);
  for (const s of [1, -1]) {
    R.add(ball(0.04, 5, 3).translate(1.29, 0.96, s * 0.07), 0x7a3a48, HEAD, HP, null);
    R.add(cone(0.14, 0.26, 4).rotateZ(-2.0).rotateX(-s * 0.25).translate(0.9, 1.3, s * 0.2), 0xf08ca2, HEAD, HP);
  }
  eyes(R, 1.08, 1.12, 0.24, 0.055, HP);
  legs4(R, 0.42, 0.27, 0.45, 0.24, pink, 0x6a4048);
  R.add(new THREE.TorusGeometry(0.08, 0.028, 4, 8).translate(-0.86, 1.05, 0), 0xea8a9e, TAIL, [-0.8, 1.05, 0], null);
  return R.build();
}

function sheep() {
  const R = rigger(), wool = 0xf3efe4, face = 0x2e2724, HP = [0.55, 1.1, 0];
  for (const [x, y, z, r] of [[0, 0.98, 0, 0.5], [0.35, 1.02, 0.2, 0.4], [-0.35, 1.0, -0.18, 0.42], [0.3, 0.98, -0.25, 0.38], [-0.32, 0.95, 0.24, 0.4], [0, 1.25, 0, 0.36], [-0.5, 1.05, 0, 0.36], [0.45, 1.12, 0, 0.34]]) {
    R.add(ico(r).translate(x, y, z), wool);
  }
  R.add(ball(0.24, 7, 5).scale(1.3, 1, 0.85).translate(0.88, 1.12, 0), face, HEAD, HP);
  R.add(ico(0.2).translate(0.76, 1.35, 0), wool, HEAD, HP);
  for (const s of [1, -1]) R.add(box(0.22, 0.07, 0.1).rotateY(s * 0.4).translate(0.76, 1.22, s * 0.24), face, HEAD, HP);
  eyes(R, 1.03, 1.2, 0.16, 0.05, HP);
  legs4(R, 0.36, 0.2, 0.62, 0.14, face, 0x1a1512);
  R.add(ico(0.14).translate(-0.7, 1.02, 0), wool, TAIL, [-0.6, 1.05, 0]);
  return R.build();
}

function chicken(brown) {
  const R = rigger(), body = brown ? 0xb87644 : 0xf7f4ea, wing = brown ? 0x93592e : 0xe5dfd0, HP = [0.22, 0.7, 0];
  R.add(ball(0.3, 8, 6).scale(1.25, 0.95, 0.92).translate(0, 0.55, 0), body);
  R.add(ball(0.15, 6, 4).scale(1, 1.3, 1).translate(0.27, 0.78, 0), body, HEAD, HP);
  R.add(ball(0.16, 8, 6).translate(0.33, 0.95, 0), body, HEAD, HP);
  for (let k = 0; k < 3; k++) R.add(ball(0.06, 5, 3).scale(1, 1.2, 0.5).translate(0.26 + k * 0.07, 1.1 + (k === 1 ? 0.03 : 0), 0), 0xe62e2e, HEAD, HP, k === 1 ? undefined : null);
  R.add(ball(0.05, 5, 3).scale(0.8, 1.4, 0.6).translate(0.45, 0.83, 0), 0xe62e2e, HEAD, HP, null);
  R.add(cone(0.055, 0.15, 4).rotateZ(-Math.PI / 2).translate(0.52, 0.94, 0), 0xf5b324, HEAD, HP);
  eyes(R, 0.43, 0.99, 0.115, 0.032, HP, false);
  wings(R, 0.12, 0.7, 0.28, 0.38, 0.32, wing, 0.9);
  R.add(cone(0.13, 0.32, 5).rotateZ(0.7).translate(-0.4, 0.78, 0), wing, TAIL, [-0.3, 0.65, 0]);
  birdLegs(R, 0.02, 0.3, 0.09, 0xf0a020);
  return R.build();
}

function gull() {
  const R = rigger(), HP = [0.3, 0.78, 0];
  R.add(ball(0.3, 8, 6).scale(1.55, 0.85, 0.8).translate(0, 0.62, 0), 0xfafafa);
  R.add(ball(0.17, 8, 6).translate(0.42, 0.92, 0), 0xffffff, HEAD, HP);
  R.add(cone(0.05, 0.26, 4).rotateZ(-Math.PI / 2).translate(0.66, 0.9, 0), 0xffc12a, HEAD, HP);
  R.add(ball(0.025, 4, 3).translate(0.68, 0.885, 0), 0xe53935, HEAD, HP, null);
  eyes(R, 0.53, 0.96, 0.125, 0.028, HP, false);
  wings(R, 0.12, 0.8, 0.25, 0.78, 0.34, 0x9aaab4, 1.0, 0x22262a);
  R.add(cone(0.1, 0.3, 4).rotateZ(Math.PI / 2 + 0.2).translate(-0.55, 0.66, 0), 0xe8ecee, TAIL, [-0.42, 0.65, 0]);
  birdLegs(R, 0.02, 0.36, 0.09, 0xffa000);
  return R.build();
}

function penguin() {
  const R = rigger(), black = 0x1d2330, HP = [0, 0.98, 0];
  R.add(ball(0.38, 9, 7).scale(0.9, 1.45, 0.88).translate(0, 0.56, 0), black);
  R.add(ball(0.32, 8, 6).scale(0.68, 1.25, 0.74).translate(0.12, 0.52, 0), 0xf6f9fc);
  R.add(ball(0.25, 9, 6).translate(0.03, 1.15, 0), black, HEAD, HP);
  R.add(ball(0.14, 7, 4).scale(0.6, 0.8, 1.2).translate(0.15, 1.1, 0), 0xf6f9fc, HEAD, HP, null);
  R.add(cone(0.07, 0.24, 5).rotateZ(-Math.PI / 2).translate(0.32, 1.12, 0), 0xf49222, HEAD, HP);
  eyes(R, 0.22, 1.21, 0.15, 0.045, HP);
  wings(R, 0, 0.88, 0.33, 0.56, 0.16, black, 0.15);
  for (const [s, p] of [[1, LL], [-1, LR]]) {
    R.add(box(0.26, 0.05, 0.15).translate(0.1, 0.025, s * 0.13), 0xf49222, p, [0.05, 0.12, s * 0.13]);
    R.add(cyl(0.05, 0.06, 0.22, 5).translate(0.04, 0.11, s * 0.13), 0xf49222, p, [0.05, 0.12, s * 0.13]); // tornozelo ate a barriga
  }
  return R.build();
}

function crab() {
  const R = rigger(), shell = 0xe0531f, HP = [0.4, 0.35, 0];
  R.add(ball(0.42, 8, 5).scale(1.3, 0.55, 1.0).translate(0, 0.32, 0), shell);
  for (const [s, p] of [[1, CL], [-1, CR]]) {
    for (let k = 0; k < 3; k++) {
      const x = -0.25 + k * 0.22, pv = [x, 0.3, s * 0.36];
      R.add(cyl(0.035, 0.032, 0.34, 4).translate(0, 0.17, 0).rotateX(s * 1.16).translate(...pv), 0xc8441a, p, pv);
      R.add(cyl(0.032, 0.02, 0.42, 4).translate(0, -0.21, 0).rotateX(-s * 0.35).translate(pv[0], 0.42, s * 0.67), 0xc8441a, p, pv);
    }
    R.add(cyl(0.05, 0.05, 0.35, 4).rotateZ(Math.PI / 2).rotateY(-s * 0.5).translate(0.58, 0.36, s * 0.3), 0xc8441a, HEAD, HP);
    R.add(ball(0.12, 6, 4).scale(1.4, 0.8, 0.9).translate(0.74, 0.38, s * 0.36), 0xf0682c, HEAD, HP);
    R.add(cone(0.045, 0.16, 4).rotateZ(-Math.PI / 2).translate(0.88, 0.43, s * 0.36), 0xf0682c, HEAD, HP, null);
    R.add(cyl(0.022, 0.022, 0.14, 4).translate(0.36, 0.6, s * 0.12), shell, 0, O3, null);
    R.add(ball(0.05, 5, 3).translate(0.36, 0.68, s * 0.12), 0xfbfbf4, 0, O3, null);
    R.add(ball(0.028, 4, 3).translate(0.395, 0.69, s * 0.12), 0x111111, 0, O3, null);
  }
  return R.build();
}

function turtle() {
  const R = rigger(), skin = 0x8a9a52, HP = [1.0, 0.25, 0];
  R.add(ball(0.9, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.25, 0.65, 1).translate(0, 0.12, 0), 0x5d6b2f);
  R.add(cyl(0.93, 0.96, 0.14, 10).scale(1.25, 1, 1).translate(0, 0.12, 0), 0x46511f);
  R.add(ball(0.34, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.1, 0.35, 1).translate(0, 0.62, 0), 0x7a8a3c, 0, O3, null);
  for (const [x, z] of [[0.5, 0.38], [0.5, -0.38], [-0.5, 0.38], [-0.5, -0.38]]) R.add(ball(0.26, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.1, 0.4, 1).translate(x, 0.5, z), 0x7a8a3c, 0, O3, null);
  R.add(cyl(0.15, 0.17, 0.4, 6).rotateZ(Math.PI / 2).translate(1.15, 0.25, 0), skin, HEAD, HP);
  R.add(ball(0.24, 7, 5).scale(1.2, 0.9, 1).translate(1.38, 0.32, 0), skin, HEAD, HP);
  eyes(R, 1.55, 0.38, 0.17, 0.04, HP, false);
  for (const [sx, sz, p] of QUAD) R.add(ball(0.24, 6, 4).scale(1.6, 0.4, 1).translate(sx * 0.75, 0.12, sz * 0.75), skin, p, [sx * 0.5, 0.16, sz * 0.42]);
  R.add(cone(0.1, 0.3, 4).rotateZ(Math.PI / 2).translate(-1.25, 0.15, 0), skin, TAIL, [-1.1, 0.15, 0]);
  return R.build();
}

/** Coiote, raposa e cachorro: mesmo corpo de canideo, com pelagem, orelhas, focinho e rabo proprios. */
function canine({ coat, belly, tip, sock, ears = 'up', sn = 1, tail = 'bushy', collar = 0 }, k) {
  const R = rigger(), HP = [0.45, 0.88, 0], TP = [-0.55, 0.85, 0];
  torso(R, 1.16, 0.75, 0.58, 0.5, coat, 1.18, 0.95, 0.82); // peito fundo e cintura fina
  R.add(ball(0.3, 7, 5).scale(1.2, 0.7, 0.7).translate(0.15, 0.62, 0), belly, 0, O3, null);
  R.add(ball(0.2, 7, 5).scale(1.2, 1.1, 0.9).translate(0.55, 0.95, 0), coat, HEAD, HP);
  R.add(ball(0.22, 8, 6).scale(1.05, 0.95, 0.95).translate(0.72, 1.08, 0), coat, HEAD, HP);
  R.add(cone(0.11, 0.3 * sn, 5).rotateZ(-Math.PI / 2).translate(0.86 + 0.15 * sn, 1.02, 0), belly, HEAD, HP);
  R.add(ball(0.045, 5, 3).translate(0.86 + 0.3 * sn, 1.03, 0), 0x15110e, HEAD, HP, null);
  for (const s of [1, -1]) {
    if (ears === 'up') R.add(cone(0.08, 0.24, 4).translate(0.66, 1.32, s * 0.11), coat, HEAD, HP);
    else R.add(box(0.07, 0.26, 0.13).rotateX(s * 0.3).translate(0.68, 1.06, s * 0.22), tip, HEAD, HP);
  }
  eyes(R, 0.88, 1.15, 0.125, 0.04, HP);
  if (collar) R.add(new THREE.TorusGeometry(0.17, 0.03, 4, 10).rotateY(Math.PI / 2).rotateZ(0.8).translate(0.56, 0.96, 0), collar, HEAD, HP, null);
  legs4(R, 0.36, 0.13, 0.55, 0.13, coat, sock);
  const a = tail === 'bushy' ? 2.21 : 0.6, w = tail === 'bushy' ? 0.13 : 0.06;
  R.add(ball(w, 6, 4).scale(1, 3, 1).translate(0, w * 2.8, 0).rotateZ(a).translate(...TP), coat, TAIL, TP);
  R.add(ball(w * 0.8, 5, 3).translate(0, w * 5.5, 0).rotateZ(a).translate(...TP), tip, TAIL, TP, null);
  return R.build(k);
}

function goat() {
  const R = rigger(), coat = 0xdcd8d0, horn = 0x9a8a72, HP = [0.5, 1.15, 0];
  torso(R, 1.28, 0.95, 0.76, 0.64, coat, 1.12, 1, 0.92);
  R.add(ball(0.2, 7, 5).scale(1.2, 1.4, 0.9).translate(0.58, 1.28, 0), coat, HEAD, HP);
  R.add(ball(0.2, 8, 5).scale(1.35, 0.95, 0.85).translate(0.8, 1.45, 0), coat, HEAD, HP);
  R.add(ball(0.12, 6, 4).translate(1.02, 1.38, 0), 0xc9c2b8, HEAD, HP);
  R.add(cone(0.06, 0.24, 4).rotateZ(Math.PI).translate(0.95, 1.2, 0), 0xb8b0a4, HEAD, HP);
  for (const s of [1, -1]) {
    R.add(cyl(0.025, 0.045, 0.26, 5).rotateZ(0.7).translate(0.72, 1.68, s * 0.08), horn, HEAD, HP);
    R.add(cyl(0.015, 0.025, 0.18, 5).rotateZ(1.8).translate(0.6, 1.76, s * 0.09), horn, HEAD, HP, null);
    R.add(box(0.2, 0.05, 0.09).rotateY(s * 0.5).translate(0.7, 1.52, s * 0.19), coat, HEAD, HP);
  }
  eyes(R, 0.95, 1.52, 0.125, 0.04, HP);
  legs4(R, 0.42, 0.17, 0.65, 0.14, coat, 0x3a322c);
  R.add(cone(0.06, 0.2, 4).rotateZ(0.8).translate(-0.66, 1.22, 0), coat, TAIL, [-0.6, 1.15, 0]);
  return R.build();
}

function moose() {
  const R = rigger(), coat = 0x4a3424, antler = 0xc8b48a, HP = [0.95, 2.05, 0];
  torso(R, 2.25, 1.9, 1.26, 0.98, coat, 1.18, 0.95, 0.94);
  R.add(ball(0.5, 7, 5).scale(1.2, 0.8, 0.8).translate(0.55, 2.3, 0), coat);
  R.add(ball(0.34, 7, 5).scale(1.4, 1, 0.85).translate(1.05, 2.12, 0), coat, HEAD, HP);
  R.add(ball(0.3, 8, 5).scale(1.6, 0.85, 0.8).translate(1.45, 2.08, 0), 0x5e4230, HEAD, HP);
  R.add(ball(0.22, 7, 5).scale(1.1, 1, 1).translate(1.85, 1.98, 0), 0x3e2a1c, HEAD, HP);
  R.add(cone(0.09, 0.32, 4).rotateZ(Math.PI).translate(1.25, 1.74, 0), coat, HEAD, HP, null);
  for (const s of [1, -1]) {
    R.add(ball(0.5, 6, 3).scale(0.55, 0.08, 0.7).rotateX(-s * 0.35).translate(1.25, 2.58, s * 0.55), antler, HEAD, HP);
    for (let k = 0; k < 3; k++) R.add(cone(0.04, 0.26, 4).translate(1.05 + k * 0.2, 2.72 + k * 0.02, s * (0.78 - k * 0.04)), antler, HEAD, HP, null);
    R.add(cone(0.07, 0.25, 4).rotateX(-s * 1.2).translate(1.3, 2.35, s * 0.24), coat, HEAD, HP);
  }
  eyes(R, 1.7, 2.18, 0.175, 0.05, HP);
  legs4(R, 0.75, 0.28, 1.45, 0.22, 0x3a281c, 0x1e1610);
  R.add(cone(0.06, 0.18, 4).rotateZ(0.8).translate(-1.12, 2.05, 0), coat, TAIL, [-1.05, 2.0, 0]);
  return R.build();
}

/** Cavalo de pelo branco nos vertices (a cor vem de instanceColor), crina e cascos escuros. */
function horse(rig = true) {
  const R = rigger(), coat = 0xffffff, mane = 0x2a1a10, HP = [0.8, 1.7, 0];
  torso(R, 2.05, 1.45, 0.98, 0.76, coat, 1.12, 1.06, 0.9);
  R.add(cyl(0.22, 0.3, 0.9, 6).rotateZ(-0.55).translate(1.05, 2.0, 0), coat, HEAD, HP);
  R.add(ball(0.25, 8, 5).scale(1.9, 0.9, 0.8).rotateZ(-0.5).translate(1.5, 2.33, 0), coat, HEAD, HP);
  R.add(ball(0.16, 6, 4).translate(1.88, 2.13, 0), 0x3a2a22, HEAD, HP);
  R.add(box(0.1, 0.9, 0.08).rotateZ(-0.55).translate(0.94, 2.1, 0), mane, HEAD, HP);
  for (const s of [1, -1]) R.add(cone(0.06, 0.2, 4).translate(1.3, 2.62, s * 0.1), coat, HEAD, HP);
  eyes(R, 1.55, 2.42, 0.16, 0.045, HP);
  legs4(R, 0.72, 0.22, 1.15, 0.2, coat, 0x2a1e16);
  R.add(ball(0.14, 6, 4).scale(1, 4, 1).translate(0, -0.5, 0).rotateZ(-0.35).translate(-1.02, 1.75, 0), mane, TAIL, [-1.0, 1.75, 0]);
  const g = R.build();
  if (!rig) g.deleteAttribute('rig');
  return g;
}

function lizard(skin, back) {
  const R = rigger(), HP = [0.4, 0.18, 0];
  R.add(ball(0.26, 7, 5).scale(1.8, 0.5, 0.85).translate(0, 0.16, 0), skin);
  for (let k = 0; k < 3; k++) R.add(ball(0.07, 5, 3).scale(1.4, 0.6, 1).translate(-0.25 + k * 0.22, 0.28, 0), back, 0, O3, null);
  R.add(ball(0.15, 7, 5).scale(1.4, 0.7, 1).translate(0.58, 0.2, 0), back, HEAD, HP);
  eyes(R, 0.68, 0.27, 0.09, 0.035, HP, false);
  R.add(cone(0.11, 0.9, 5).rotateZ(Math.PI / 2).translate(-0.85, 0.13, 0), back, TAIL, [-0.42, 0.15, 0]);
  for (const [sx, sz, p] of QUAD) {
    const pv = [sx * 0.22, 0.15, sz * 0.12];
    R.add(cyl(0.045, 0.035, 0.26, 4).translate(0, -0.13, 0).rotateX(-sz * 1.1).translate(...pv), skin, p, pv);
  }
  return R.build();
}

function snake() {
  const R = rigger(), a = 0xa0763a, b = 0x7a5428, HP = [0.12, 0.3, 0];
  R.add(new THREE.TorusGeometry(0.34, 0.1, 5, 12).rotateX(Math.PI / 2).translate(0, 0.1, 0), a);
  R.add(new THREE.TorusGeometry(0.2, 0.09, 5, 10).rotateX(Math.PI / 2).translate(0, 0.26, 0), b);
  for (let k = 0; k < 6; k++) { const t = (k / 6) * Math.PI * 2; R.add(box(0.09, 0.03, 0.09).rotateY(t + 0.78).translate(Math.cos(t) * 0.34, 0.2, Math.sin(t) * 0.34), 0x4a3018, 0, O3, null); }
  R.add(cyl(0.07, 0.09, 0.5, 6).rotateZ(-0.35).translate(0.2, 0.52, 0), a, HEAD, HP);
  R.add(ball(0.11, 7, 5).scale(1.5, 0.75, 1.05).translate(0.33, 0.78, 0), b, HEAD, HP);
  R.add(box(0.14, 0.01, 0.02).translate(0.5, 0.75, 0), 0xd8202a, HEAD, HP, null);
  eyes(R, 0.43, 0.82, 0.07, 0.028, HP, false);
  R.add(cone(0.05, 0.2, 5).rotateZ(Math.PI / 2).translate(-0.44, 0.2, 0.18), 0xe0c890, TAIL, [-0.3, 0.15, 0.15]);
  return R.build();
}

function seal() {
  const R = rigger(), coat = 0x6f7780, HP = [0.55, 0.38, 0];
  R.add(ball(0.42, 9, 6).scale(1.8, 0.68, 0.85).translate(0, 0.3, 0), coat);
  R.add(ball(0.32, 7, 4).scale(1.6, 0.5, 0.8).translate(0.05, 0.18, 0), 0x9aa2aa, 0, O3, null);
  R.add(ball(0.26, 8, 6).translate(0.78, 0.55, 0), 0x7c858e, HEAD, HP);
  R.add(ball(0.12, 6, 4).translate(0.98, 0.5, 0), 0x9aa2aa, HEAD, HP);
  R.add(ball(0.035, 4, 3).translate(1.09, 0.53, 0), 0x15110e, HEAD, HP, null);
  eyes(R, 0.93, 0.62, 0.14, 0.045, HP, false);
  for (const [s, p] of [[1, FL], [-1, FR]]) R.add(ball(0.2, 6, 4).scale(1.4, 0.3, 0.8).translate(0.42, 0.08, s * 0.42), coat, p, [0.3, 0.22, s * 0.16]);
  R.add(box(0.35, 0.04, 0.45).translate(-0.85, 0.12, 0), 0x5a626a, TAIL, [-0.7, 0.2, 0]);
  return R.build();
}

function roadrunner() {
  const R = rigger(), body = 0x6a5a48, HP = [0.2, 0.78, 0];
  R.add(ball(0.22, 7, 5).scale(1.4, 0.8, 0.7).translate(0, 0.66, 0), body);
  for (let k = 0; k < 4; k++) R.add(ball(0.05, 4, 3).translate(-0.15 + k * 0.1, 0.78 - (k % 2) * 0.04, (k % 2 ? 1 : -1) * 0.13), 0xe8dcc4, 0, O3, null);
  R.add(ball(0.1, 6, 4).scale(1, 1.6, 1).translate(0.24, 0.82, 0), body, HEAD, HP);
  R.add(ball(0.12, 7, 5).translate(0.32, 0.92, 0), body, HEAD, HP);
  R.add(cone(0.04, 0.3, 4).rotateZ(-Math.PI / 2).translate(0.55, 0.9, 0), 0x2a2520, HEAD, HP);
  R.add(cone(0.07, 0.24, 4).rotateZ(0.5).translate(0.24, 1.08, 0), 0x2f4a7a, HEAD, HP);
  eyes(R, 0.39, 0.95, 0.085, 0.03, HP);
  wings(R, 0.08, 0.74, 0.15, 0.28, 0.2, 0x4a3e32, 1.0);
  R.add(box(0.65, 0.04, 0.12).translate(-0.32, 0, 0).rotateZ(0.35).translate(-0.22, 0.72, 0), 0x3a3028, TAIL, [-0.22, 0.72, 0]);
  birdLegs(R, 0.03, 0.46, 0.07, 0x8a6a3a);
  return R.build();
}

// ---- tabela das especies: rad = raio do corpo (u, escala 1); walk/run = velocidades (u/s); wary = distancia em que foge
// do carro (0 = nao foge); fleeD = quanto corre por vez; gait = [Hz andando, Hz correndo, amplitude andando, correndo];
// head = [angulo pastando, olhar em volta, rabo, asa ao correr]; tilt = asa dobrada; fly = foge voando; side = anda de lado;
// waddle = gingado; flip = cai de costas
const C = (o) => o;
export const SPECS = {
  cow: C({ make: () => cow({ coat: 0xf4f2ec, patch: 0x1e1c1c }), rad: 1.2, walk: 1.0, run: 4.8, wary: 11, fleeD: 6, gait: [0.9, 2.2, 0.32, 0.7], head: [-1.15, 0.08, 0.45, 0] }),
  cowB: C({ make: () => cow({ coat: 0x8a5a36, patch: 0 }), rad: 1.2, walk: 1.0, run: 4.8, wary: 11, fleeD: 6, gait: [0.9, 2.2, 0.32, 0.7], head: [-1.15, 0.08, 0.45, 0] }),
  longhorn: C({ make: () => cow({ coat: 0xb0642e, patch: 0xf0e6d6, horns: 'long' }), rad: 1.25, walk: 0.9, run: 4.5, wary: 10, fleeD: 6, gait: [0.85, 2.1, 0.3, 0.7], head: [-1.1, 0.08, 0.45, 0] }),
  pig: C({ make: pig, rad: 0.85, walk: 1.1, run: 5.5, wary: 12, fleeD: 6, gait: [1.4, 3.2, 0.4, 0.8], head: [-0.6, 0.1, 0.5, 0] }),
  sheep: C({ make: sheep, rad: 0.8, walk: 0.9, run: 5.2, wary: 13, fleeD: 6, gait: [1.2, 2.8, 0.35, 0.75], head: [-1.0, 0.1, 0.3, 0] }),
  chickenW: C({ make: () => chicken(false), rad: 0.4, walk: 1.0, run: 5.5, wary: 10, fleeD: 5, gait: [2.2, 4.5, 0.55, 0.9], head: [-1.1, 0.25, 0.25, 0.8], tilt: 0.9 }),
  chickenB: C({ make: () => chicken(true), rad: 0.4, walk: 1.0, run: 5.5, wary: 10, fleeD: 5, gait: [2.2, 4.5, 0.55, 0.9], head: [-1.1, 0.25, 0.25, 0.8], tilt: 0.9 }),
  gull: C({ make: gull, rad: 0.45, walk: 0.8, run: 7, wary: 12, fleeD: 6, gait: [2.0, 4.0, 0.5, 0.8], head: [-0.7, 0.25, 0.2, 0.6], tilt: 1.0, fly: true }),
  penguin: C({ make: penguin, rad: 0.45, walk: 0.7, run: 2.6, wary: 12, fleeD: 4, gait: [2.0, 3.5, 0.35, 0.55], head: [-0.5, 0.15, 0.1, 0.9], tilt: 0.15, waddle: true }),
  crab: C({ make: crab, rad: 0.6, walk: 0.9, run: 3.5, wary: 9, fleeD: 4, gait: [3.0, 5.0, 0.35, 0.5], head: [0.5, 0.15, 0, 0], side: true, flip: true }),
  turtle: C({ make: turtle, rad: 1.15, walk: 0.25, run: 0.25, wary: 0, fleeD: 0, gait: [0.6, 0.6, 0.35, 0.35], head: [-0.25, 0.12, 0.2, 0], flip: true }),
  coyote: C({ make: () => canine({ coat: 0xb07a46, belly: 0xdcc39a, tip: 0x4a3524, sock: 0x8a5f38 }, 1.05), rad: 0.65, walk: 1.4, run: 7.5, wary: 15, fleeD: 7, gait: [1.6, 3.4, 0.45, 0.9], head: [-0.7, 0.15, 0.4, 0] }),
  fox: C({ make: () => canine({ coat: 0xd8682a, belly: 0xf6efe4, tip: 0xf6efe4, sock: 0x2a1c16, sn: 1.05 }, 0.8), rad: 0.5, walk: 1.3, run: 7, wary: 15, fleeD: 7, gait: [1.8, 3.8, 0.45, 0.9], head: [-0.7, 0.15, 0.4, 0] }),
  dog: C({ make: () => canine({ coat: 0xc9944a, belly: 0xeccf9e, tip: 0x7a5428, sock: 0xc9944a, ears: 'flop', sn: 0.75, tail: 'up', collar: 0xd8302a }, 0.85), rad: 0.5, walk: 1.4, run: 6.5, wary: 8, fleeD: 5, gait: [1.8, 3.8, 0.45, 0.9], head: [-0.6, 0.2, 0.9, 0] }),
  goat: C({ make: goat, rad: 0.75, walk: 1.0, run: 5.5, wary: 13, fleeD: 6, gait: [1.3, 3.0, 0.38, 0.8], head: [-0.95, 0.15, 0.6, 0] }),
  moose: C({ make: moose, rad: 1.4, walk: 1.0, run: 4.5, wary: 10, fleeD: 6, gait: [0.8, 1.9, 0.3, 0.6], head: [-0.9, 0.08, 0.2, 0] }),
  horse: C({ make: horse, rad: 1.2, walk: 1.3, run: 9, wary: 12, fleeD: 7, gait: [1.0, 2.3, 0.35, 0.8], head: [-1.0, 0.1, 0.4, 0] }),
  lizard: C({ make: () => lizard(0xc57d2c, 0x7d3a1e), rad: 0.5, walk: 1.2, run: 6, wary: 9, fleeD: 5, gait: [3.0, 6.0, 0.5, 0.8], head: [-0.2, 0.25, 0.4, 0], flip: true }),
  salamander: C({ make: () => lizard(0x18161c, 0xff5a14), rad: 0.5, walk: 1.0, run: 5, wary: 9, fleeD: 5, gait: [3.0, 6.0, 0.5, 0.8], head: [-0.2, 0.25, 0.4, 0], flip: true }),
  snake: C({ make: snake, rad: 0.5, walk: 0, run: 0, wary: 0, fleeD: 0, gait: [1, 1, 0, 0], head: [0.35, 0.3, 0.6, 0] }),
  seal: C({ make: seal, rad: 0.85, walk: 0.4, run: 1.2, wary: 8, fleeD: 3, gait: [1.5, 2.5, 0.4, 0.6], head: [0.35, 0.2, 0.3, 0] }),
  roadrunner: C({ make: roadrunner, rad: 0.4, walk: 1.5, run: 9, wary: 14, fleeD: 7, gait: [2.5, 6.0, 0.6, 1.0], head: [-0.6, 0.3, 0.3, 0.4], tilt: 1.0 }),
};

const GEOS = new Map();
/** { near, far } da especie (com atributo `rig`). */
export function animalGeo(name) {
  if (!GEOS.has(name)) {
    const near = SPECS[name].make();
    LOD.far = true;
    try { GEOS.set(name, { near, far: SPECS[name].make() }); } finally { LOD.far = false; }
  }
  return GEOS.get(name);
}
/** Cavalo sem `rig` (para juntar com outras pecas, como o cavaleiro de movers.js). */
export const horsePlainGeo = () => horse(false);

// ---- shader
const uTime = { value: 0 };
export function setAnimalTime(t) { uTime.value = t; }
const VERT = /* glsl */ `
attribute vec4 rig;
uniform float uTime;
uniform vec4 uGait, uHead, uWing;
vec3 aRX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
vec3 aRY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }
vec3 aRZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
vec3 aPose(vec3 p) {
#ifdef USE_INSTANCING
  float sx = length(instanceMatrix[0].xyz);
  float pose = floor((length(instanceMatrix[1].xyz) / sx - 1.0) * 100.0 + 0.5);
#ifdef USE_INSTANCING_COLOR
  float sd = fract(sin(dot(instanceColor, vec3(12.9898, 78.233, 37.719))) * 43758.5453) * 6.2832;
#else
  float sd = 0.0;
#endif
  float k = rig.x, t = uTime;
  vec3 pv = rig.yzw, q = p - pv;
  bool moving = pose == 2.0 || pose == 3.0;
  float hz = pose == 3.0 ? uGait.y : uGait.x, amp = pose == 3.0 ? uGait.w : uGait.z, cyc = t * hz * 6.2832 + sd;
  if (k > 0.5 && k < 6.5) { // pernas
    float front = k < 2.5 || k > 4.5 ? 1.0 : -1.0, a = 0.0, off = 0.0;
    if (k > 4.5) off = k > 5.5 ? 3.1416 : 0.0; // ave: uma de cada vez
    else if (pose == 3.0) off = (front > 0.0 ? 0.0 : 3.1416) + (k == 2.0 || k == 4.0 ? 0.7 : 0.0); // galope
    else off = k == 1.0 || k == 4.0 ? 0.0 : 3.1416; // passo: diagonais juntas
    if (moving) a = amp * sin(cyc + off);
    else if (pose == 4.0) a = 0.9 * sin(t * 21.0 + sd + k * 1.9);
    else if (pose == 5.0) a = 0.45 * front;
    else if (pose == 6.0) a = -1.1;
    q = aRZ(q, a);
  } else if (k == 7.0) { // cabeca
    float a = 0.0, y = 0.0;
    if (pose == 0.0) { a = uHead.y * sin(t * 0.8 + sd); y = 0.45 * sin(t * 0.43 + sd * 1.7); }
    else if (pose == 1.0) a = uHead.x * (0.82 + 0.18 * sin(t * 5.0 + sd));
    else if (moving) a = 0.07 * sin(cyc * 2.0) + (pose == 3.0 ? 0.12 : 0.0);
    else if (pose == 4.0) a = 0.5 * sin(t * 17.0 + sd);
    else if (pose == 5.0) a = -0.25;
    q = aRY(aRZ(q, a), y);
  } else if (k == 8.0) { // rabo
    float f = pose == 3.0 || pose == 4.0 ? 9.0 : 2.6;
    q = aRY(q, uHead.z * (pose == 4.0 ? 1.6 : 1.0) * sin(t * f + sd));
  } else if (k > 8.5 && k < 10.5) { // asas: abre (gira em z ate apontar para baixo) e bate (gira em x)
    float side = k < 9.5 ? 1.0 : -1.0, open = 0.0, w = 0.0;
    if (pose == 3.0 && uHead.w > 0.0) { open = 0.6; w = uHead.w * (0.75 + 0.55 * sin(t * 15.0 + sd)); }
    else if (pose == 4.0) { open = 1.0; w = 1.3 + 0.6 * sin(t * 20.0 + sd); }
    else if (pose == 5.0) { open = 0.5; w = 0.6; }
    else if (pose == 6.0) { open = 1.0; w = 1.5 + 0.55 * sin(t * 6.5 + sd); }
    else if (pose == 0.0 && uHead.w > 0.0) w = 0.05 * sin(t * 1.3 + sd);
    q = aRX(aRZ(q, open * uWing.x), -side * w);
  } else if (k > 10.5) { // patas de caranguejo: abrem e fecham para o lado, uma onda da frente para tras
    float side = k < 11.5 ? 1.0 : -1.0, a = 0.0;
    if (moving) a = 0.35 * sin(cyc + pv.x * 9.0);
    else if (pose == 4.0) a = 0.8 * sin(t * 20.0 + pv.x * 9.0);
    q = aRX(q, side * a);
  }
  p = q + pv;
  p.y /= 1.0 + pose * ${PK.toFixed(3)};
#endif
  return p;
}`;
function patch(sh, u) {
  Object.assign(sh.uniforms, u, { uTime });
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\n' + VERT)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = aPose(transformed);');
}
const MATS = new Map();
/** { mat, depth } da especie: um material proprio por especie (uniforms de passo e pose), mesmo programa para todas. */
export function animalMaterial(name) {
  if (MATS.has(name)) return MATS.get(name);
  const S = SPECS[name];
  const u = { uGait: { value: new THREE.Vector4(...S.gait) }, uHead: { value: new THREE.Vector4(...S.head) }, uWing: { value: new THREE.Vector4(S.tilt || 0, 0, 0, 0) } };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  mat.onBeforeCompile = (sh) => patch(sh, u);
  mat.customProgramCacheKey = () => 'animals';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => patch(sh, u);
  depth.customProgramCacheKey = () => 'animals-depth';
  const out = { mat, depth };
  MATS.set(name, out);
  return out;
}
/** Matriz de um bicho parado/andando (escala com a pose), para quem anima instancias fora do makeZoo. */
const EA = new THREE.Euler(0, 0, 0, 'YXZ'), QA = new THREE.Quaternion(), PA = new THREE.Vector3(), SA = new THREE.Vector3();
export function animalMatrix(out, x, y, z, yaw, s, pose, roll = 0) {
  EA.set(roll, -yaw, 0, 'YXZ');
  return out.compose(PA.set(x, y, z), QA.setFromEuler(EA), SA.set(s, s * (1 + PK * pose), s));
}
/** Tom levemente diferente por bicho (e a semente da fase da animacao), sem gastar o rng da pista. */
export function animalTint(i, seed, out) {
  const h = (n) => { const v = Math.sin(i * 12.9898 + seed * 78.233 + n * 37.719) * 43758.5453; return v - Math.floor(v); };
  const v = 0.86 + h(1) * 0.14;
  return out.setRGB(v, v * (0.97 + h(2) * 0.03), v * (0.94 + h(3) * 0.06));
}

// ---- comportamento
const LEASH = 12; // u da casa: alem disso a grade de atropelo de critters.js (celula de 16 u +-1) nao acha mais o bicho
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0).setPosition(0, -1e5, 0); // vaga vazia: escala zero e longe da camera (o Culler descarta)
const TAU = Math.PI * 2;

/**
 * ctx: { track, group, gy, low }. add(nome, itens, registerSpecies) liga a especie; step/rest/ky/lie/write sao chamados
 * pelo laco de critters.js; lod() uma vez por quadro (troca perto/longe pela distancia ate as cameras do quadro anterior).
 */
export function makeZoo({ track, group, gy, low }) {
  const sc = track.scenery, T = track.terrain, rnd = makeRng(4242), all = [], near = [];
  const lots = track.animalLots = {};
  // as cameras do quadro: um objeto invisivel (sem triangulos) anota a posicao de cada camera que desenha a cena
  const eyes = [];
  let eyesN = 0;
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
  pg.setDrawRange(0, 0);
  const probe = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  probe.frustumCulled = false;
  probe.onBeforeRender = (r, s, cam) => { if (eyesN < 8) (eyes[eyesN++] ||= new THREE.Vector3()).copy(cam.position); };
  group.add(probe);
  const M = new THREE.Matrix4(), tint = new THREE.Color();

  // cerca/muro da beira da pista (render/world.js poe em HW + acostamento + 0.45 onde ha RAILS e o lado nao e aberto): nao
  // esta em track.scenery, entao fica aqui. fence(x, z) = lado (+-1) e distancia ate a linha da cerca, ou null sem cerca ali.
  const nr = track.newNear?.(), fz = { side: 0, gap: 0, d: 0, line: 0 };
  function fence(x, z, hint = -1) {
    if (!nr || !track.RAILS) return null;
    track.nearest(x, z, hint, nr);
    const k = nr.idx, sg = nr.d >= 0 ? 1 : -1;
    if (!track.RAILS[k] || (track.OPEN?.[k] & (sg > 0 ? 2 : 1)) || track.UNMARKED?.[k] || track.SURFACE[k] === 8) return null;
    fz.side = sg; fz.line = track.HW[k] + track.verge + 0.45; fz.d = Math.abs(nr.d); fz.gap = fz.d - fz.line;
    return fz;
  }
  track.animalFence = fence;

  /** Trecho reto de (x0,z0) a (x1,z1) livre para um corpo de raio `rad`: sem colisor, cerca da pista, agua, abismo nem degrau. */
  const why = track.animalStats = { ok: 0, collider: 0, fence: 0, water: 0, step: 0 }; // por que o caminho foi recusado (tools/check-animals.mjs)
  function clear(x0, z0, x1, z1, rad) {
    const v = clearWhy(x0, z0, x1, z1, rad);
    why[v]++;
    return v === 'ok';
  }
  function clearWhy(x0, z0, x1, z1, rad) {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
    if (sc?.query) for (const c of sc.query((x0 + x1) / 2, (z0 + z1) / 2, len / 2 + rad + 2, near)) {
      const u = len > 1e-6 ? Math.max(0, Math.min(1, ((c.x - x0) * dx + (c.z - z0) * dz) / (len * len))) : 0;
      if (Math.hypot(x0 + dx * u - c.x, z0 + dz * u - c.z) < c.r + rad) return 'collider';
    }
    let y0 = gy(x0, z0), f = fence(x0, z0), side0 = f ? Math.sign(f.gap) : 0, hint = nr ? nr.idx : -1;
    for (let i = 1, n = Math.max(1, Math.ceil(len)); i <= n; i++) {
      const x = x0 + (dx * i) / n, z = z0 + (dz * i) / n;
      if ((T && T.waterAt(x, z)) || track.chasmContains?.(x, z)) return 'water';
      f = fence(x, z, hint); hint = nr ? nr.idx : -1;
      if (f && (Math.abs(f.gap) < rad + 0.15 || (side0 && Math.sign(f.gap) !== side0))) return 'fence'; // encosta ou pula a cerca
      const y = gy(x, z);
      if (Math.abs(y - y0) > 0.9) return 'step';
      y0 = y;
    }
    return 'ok';
  }

  function write(r, m) {
    (r.m ||= new THREE.Matrix4()).copy(m);
    const im = r.far ? r.sp.far : r.sp.im;
    im.setMatrixAt(r.idx, m);
    im.instanceMatrix.needsUpdate = true;
  }
  function put(r, yaw, roll = 0, lift = 0) {
    animalMatrix(M, r.x, r.y + lift, r.z, yaw + (r.spec.side ? Math.PI / 2 : 0), r.s, r.pose, roll);
    write(r, M);
  }

  function add(name, items, registerSpecies) {
    if (!items.length) return;
    const S = SPECS[name], g = animalGeo(name), { mat, depth } = animalMaterial(name);
    for (const r of items) {
      r.animal = true; r.spec = S; r.rad = S.rad * r.s; r.pose = APOSE.graze; r.far = false;
      const f = fence(r.homeX, r.homeZ), need = r.rad + 0.4;
      if (f && Math.abs(f.gap) < need) { // nasceu em cima da cerca: vai para o lado (de dentro ou de fora) em que ja estava
        const push = (f.gap >= 0 ? need - f.gap : -(need + f.gap)) * f.side;
        r.homeX += nr.nx * push; r.homeZ += nr.nz * push; r.x = r.homeX; r.z = r.homeZ;
      }
      if (r.belly) { // o laco do escorregao precisa caber: encolhe ate caber ou o pinguim anda em pe
        const loop = (R) => {
          let px = r.homeX + R, pz = r.homeZ;
          for (let k = 1; k <= 160; k++) {
            const a = (k / 160) * Math.PI * 2 * 10, x = r.homeX + Math.cos(a) * R, z = r.homeZ + Math.sin(a * 1.3) * R * 0.7;
            if (!clear(px, pz, x, z, r.rad)) return false;
            px = x; pz = z;
          }
          return true;
        };
        while (r.walkR > 0.8 && !loop(r.walkR)) r.walkR *= 0.7;
        if (r.walkR <= 0.8) { r.belly = false; r.walkR = 2; }
      }
    }
    registerSpecies(g.near, mat, items);
    const im = items[0].sp.im;
    im.castShadow = !low;
    im.customDepthMaterial = depth;
    const far = new THREE.InstancedMesh(g.far, mat, items.length);
    far.frustumCulled = false;
    far.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    items.forEach((r, i) => { animalTint(i, all.length, tint); im.setColorAt(i, tint); far.setColorAt(i, tint); far.setMatrixAt(i, ZERO); });
    group.add(far);
    items[0].sp.far = far;
    lots[name] = items;
    for (const r of items) { r.mode = 'graze'; r.mt = 1 + (r.ph % 1) * 5; r.yaw = -r.ry; put(r, r.yaw); all.push(r); }
  }

  function turn(r, to, rate, dt) {
    const d = ((to - r.yaw + Math.PI * 3) % TAU) - Math.PI;
    r.yaw += Math.max(-rate * dt, Math.min(rate * dt, d));
  }
  function walkTo(r, x, z, mode) { r.tx = x; r.tz = z; r.mode = mode; }
  function pickWalk(r) {
    for (let k = 0; k < 5 && r.walkR > 0.3; k++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * r.walkR;
      const x = r.homeX + Math.cos(a) * d, z = r.homeZ + Math.sin(a) * d;
      if (clear(r.x, r.z, x, z, r.rad)) return walkTo(r, x, z, 'walk');
    }
    r.mode = 'graze'; r.mt = 2 + rnd() * 3;
  }
  function flee(r, c) {
    const S = r.spec;
    r.mt = 1.2;
    if (S.fly) { r.mode = 'soar'; r.u = 0; r.sx = r.x; r.sz = r.z; const a = Math.atan2(r.z - c.z, r.x - c.x); r.ox = r.x + Math.cos(a) * 16; r.oz = r.z + Math.sin(a) * 16; return; }
    const ax = r.x - c.x, az = r.z - c.z, al = Math.hypot(ax, az) || 1, v = Math.hypot(c.vx, c.vz) || 1;
    let px = -c.vz / v, pz = c.vx / v;
    if (px * ax + pz * az < 0) { px = -px; pz = -pz; } // sai da frente do carro, para o lado em que ja esta
    const base = Math.atan2(az / al * 0.7 + pz, ax / al * 0.7 + px);
    for (const off of [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.4, -2.4]) {
      const x = r.x + Math.cos(base + off) * S.fleeD, z = r.z + Math.sin(base + off) * S.fleeD;
      if (Math.hypot(x - r.homeX, z - r.homeZ) <= LEASH && clear(r.x, r.z, x, z, r.rad)) return walkTo(r, x, z, 'flee');
    }
    r.mode = 'panic'; r.mt = 0.6; // encurralado: se debate no lugar
  }

  /** Um quadro de um bicho parado em casa (state 'idle', perto dos carros). */
  function step(r, t, dt, cars) {
    const S = r.spec;
    if (r.belly) { // pinguim de barriga: escorrega em circulo batendo as nadadeiras
      const a = t * r.walkSp + r.ph, nx = r.homeX + Math.cos(a) * r.walkR, nz = r.homeZ + Math.sin(a * 1.3) * r.walkR * 0.7;
      if ((nx - r.x) ** 2 + (nz - r.z) ** 2 > 1e-6) r.yaw = Math.atan2(nz - r.z, nx - r.x);
      r.x = nx; r.z = nz; r.y = gy(nx, nz); r.pose = APOSE.run;
      EA.set(0, -r.yaw, -Math.PI * 0.46, 'XYZ');
      M.compose(PA.set(r.x, r.y + 0.22, r.z), QA.setFromEuler(EA), SA.set(r.s, r.s * (1 + PK * r.pose), r.s));
      EA.order = 'YXZ';
      return write(r, M);
    }
    if (!r.mode) { r.mode = 'graze'; r.mt = 1 + rnd() * 3; }
    r.mt -= dt;
    if (S.wary && r.mode !== 'soar' && cars && (r.mode !== 'flee' || r.mt < 0)) {
      let th = null, best = S.wary * S.wary;
      for (const c of cars) {
        if (!c.alive || c.vx * c.vx + c.vz * c.vz < 9) continue;
        const d2 = (r.x - c.x) ** 2 + (r.z - c.z) ** 2;
        if (d2 < best) { best = d2; th = c; }
      }
      if (th) flee(r, th);
    }
    const pose0 = r.pose, x0 = r.x, z0 = r.z, yaw0 = r.yaw;
    let roll = 0, lift = 0;
    switch (r.mode) {
      case 'graze':
        r.pose = APOSE.graze;
        if (r.mt < 0) { r.mode = 'look'; r.mt = 0.8 + rnd() * 2; }
        break;
      case 'look':
        r.pose = APOSE.stand;
        if (r.mt < 0) pickWalk(r);
        break;
      case 'panic':
        r.pose = APOSE.run;
        if (r.mt < 0) { r.mode = 'look'; r.mt = 1; }
        break;
      case 'walk': case 'flee': {
        const run = r.mode === 'flee', dx = r.tx - r.x, dz = r.tz - r.z, d = Math.hypot(dx, dz);
        r.pose = run ? APOSE.run : APOSE.walk;
        if (d < 0.08) { r.mode = run ? 'look' : 'graze'; r.mt = run ? 1.2 + rnd() : 2 + rnd() * 4; break; }
        const st = Math.min(d, (run ? S.run : S.walk) * r.s * dt);
        r.x += (dx / d) * st; r.z += (dz / d) * st; r.y = gy(r.x, r.z);
        turn(r, Math.atan2(dz, dx), run ? 9 : 3, dt);
        if (S.waddle) roll = Math.sin(t * S.gait[run ? 1 : 0] * TAU + r.ph) * 0.14;
        break;
      }
      case 'soar': { // ave: sobe, faz uma curva longe do carro e volta para casa
        r.u += dt / 6.5;
        const u = Math.min(1, r.u), a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
        const x = a * r.sx + b * r.ox + c * r.homeX, z = a * r.sz + b * r.oz + c * r.homeZ;
        if ((x - r.x) ** 2 + (z - r.z) ** 2 > 1e-8) turn(r, Math.atan2(z - r.z, x - r.x), 5, dt);
        r.x = x; r.z = z; r.y = gy(x, z);
        lift = 7.5 * Math.pow(Math.sin(Math.PI * u), 0.6) * r.s;
        r.pose = u < 0.96 ? APOSE.soar : APOSE.stand;
        if (u >= 1) { r.mode = 'look'; r.mt = 1.5; }
        break;
      }
    }
    r.fy = lift; // altura do voo: o atropelo ignora ave no ar
    if (r.pose !== pose0 || r.x !== x0 || r.z !== z0 || r.yaw !== yaw0 || roll || lift) put(r, r.yaw, roll, lift);
  }

  /** Longe dos carros o bicho congela: deixa ele pastando (perna parada), nao andando no lugar. */
  function rest(r) {
    if (r.pose === APOSE.graze || r.belly) return;
    r.mode = 'graze'; r.mt = 2; r.pose = APOSE.graze; r.fy = 0; r.y = gy(r.x, r.z);
    put(r, r.yaw);
  }

  /** Escala y (fator) do bicho arremessado/caido/preso; ja marca a pose. */
  function ky(r) {
    r.pose = r.state === 'down' ? APOSE.down : APOSE.fly;
    r.mode = undefined; r.fy = 0;
    return 1 + PK * r.pose;
  }
  /** Rotacao do bicho caido: deitado de lado (ou de costas, para caranguejo, tartaruga e lagarto). */
  function lie(r, q) {
    EA.set(r.spec.flip ? Math.PI : (r.idx % 2 ? 1 : -1) * Math.PI / 2, r.ry, 0, 'YXZ');
    return q.setFromEuler(EA);
  }

  /** Perto da camera: modelo completo (com sombra); longe: o simplificado. Quem nao esta em casa fica sempre perto. */
  function lod() {
    if (!eyesN) return;
    for (const r of all) {
      let d2 = Infinity;
      for (let i = 0; i < eyesN; i++) { const e = eyes[i]; d2 = Math.min(d2, (e.x - r.x) ** 2 + (e.y - r.y) ** 2 + (e.z - r.z) ** 2); }
      const lim = 28 + 12 * r.spec.rad, want = r.state === 'idle' && d2 > (r.far ? lim * lim * 0.8 : lim * lim);
      if (want === r.far || !r.m) continue;
      const old = r.far ? r.sp.far : r.sp.im;
      old.setMatrixAt(r.idx, ZERO);
      old.instanceMatrix.needsUpdate = true;
      r.far = want;
      write(r, r.m);
    }
    eyesN = 0;
  }

  return { add, step, rest, ky, lie, write, lod, clear, all };
}
