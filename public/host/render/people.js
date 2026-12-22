// Pessoas de todas as pistas: modelo, roupas, quem torce na beira, quem passeia e quem atravessa a pista.
// So visual: atropelar nao freia nem desvia o carro (a simulacao nao as conhece); o ragdoll fica em critters.js.
//
// Uma malha por roupa. O shader faz o resto, sem trabalho por osso na CPU:
//   instanceColor         cor da camisa; dela saem tambem o tom de pele, o cabelo e a variacao da calca
//   escala y / escala x   pose (POSE): parado, andando, bracos para cima, correndo assustado, voando
//   posicao               fase do passo: a perna anda junto com o chao percorrido
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { colored } from './colored.js';

// ---- pessoas (todas as pistas): corpo low-poly ~2,1 u de altura, eixo +X = frente; roupa por tipo e variante de cor
export const OUTFITS = {
  // [camisa, calca, chapeu/capuz, tipo de chapeu]
  cowboy: [[0xb33a2b, 0x3c4f7a, 0x7a4a24, 'brim'], [0x3f6fb0, 0x2f3a52, 0x5c3a1e, 'brim'], [0xc9a46a, 0x384a6e, 0x3b2a1c, 'brim']],
  eskimo: [[0xf0ece4, 0x3a3230, 0xf0ece4, 'hood'], [0x8a5a36, 0x2b2522, 0x8a5a36, 'hood'], [0x3f78c0, 0x2b2b33, 0x3f78c0, 'hood']],
  townsfolk: [[0xe8c64a, 0x3a5f8f, 0x3a2414, 'hair'], [0x59a86a, 0x4a3b30, 0x1d1712, 'hair'], [0xd9568b, 0x2f3a52, 0x9a6a3c, 'hair']],
  camper: [[0xc0392b, 0x445566, 0x2e6f3a, 'cap'], [0x2e7d5b, 0x5a4a3a, 0xe8c64a, 'cap'], [0x8e44ad, 0x3a3f4a, 0xff8a00, 'cap']],
  tourist: [[0xff6fa3, 0xe9e2cf, 0xf3e3a1, 'brim'], [0x30c0c8, 0xf1f1f1, 0xf3e3a1, 'brim'], [0xffd23a, 0x5a87c8, 0xffffff, 'cap']],
  scientist: [[0xff7a1a, 0xff7a1a, 0xffffff, 'helmet'], [0xffd23a, 0x3b3f4a, 0xffd23a, 'helmet'], [0xd8dde4, 0xd8dde4, 0xff7a1a, 'helmet']],
  skier: [[0xff3b6b, 0x1d1f24, 0x2f80ed, 'helmet'], [0x2fd27a, 0x2b2e36, 0xffffff, 'helmet'], [0xffa31a, 0x2f3a52, 0x111111, 'helmet']],
  miner: [[0x8a6a3a, 0x3d4a66, 0xffd23a, 'helmet'], [0xb04a2a, 0x4a3b30, 0xe8e8e8, 'helmet'], [0x5a6b7a, 0x2f2a26, 0xffd23a, 'helmet']],
  farmer: [[0xc0392b, 0x3e5f9a, 0xe7c66a, 'brim'], [0xf1f1f1, 0x3e5f9a, 0xe7c66a, 'brim'], [0x6b8e3a, 0x6b4a2e, 0x7a4a24, 'cap']],
  surfer: [[0x2fb8d8, 0xff8a3a, 0xe8c64a, 'hair'], [0xffd23a, 0x2f6fd0, 0x3a2414, 'hair'], [0xf1c7a0, 0x1fa36a, 0x1d1712, 'hair']],
  fisher: [[0xffc21a, 0x3a3f4a, 0xffc21a, 'hood'], [0x2f6f4a, 0x4a3b30, 0x2f6f4a, 'cap'], [0xd9483a, 0x2b2522, 0x3a3f4a, 'hood']],
  snowboarder: [[0x7a3fd0, 0x1d1f24, 0x1fc04a, 'helmet'], [0xff6a1a, 0x2b2e36, 0x111111, 'helmet'], [0x1fb0c8, 0x3a2f52, 0xffffff, 'cap']],
  skater: [[0xd9568b, 0x2b2e36, 0xf0ece4, 'hood'], [0x3f78c0, 0x1d1f24, 0xd9483a, 'cap'], [0xf0ece4, 0x5a3a8a, 0xf0ece4, 'hood']],
  vendor: [[0xffffff, 0x3a5f8f, 0xffffff, 'cap'], [0xff8a3a, 0x4a3b30, 0x3a2414, 'hair'], [0x1fa36a, 0x2f3a52, 0xe8c64a, 'brim']],
  clubber: [[0x16161c, 0x1a1a22, 0x111111, 'hair'], [0xff2bd6, 0x111114, 0x1d1712, 'hair'], [0x22e0ff, 0x18181f, 0x3a2414, 'cap'], [0xf4f4f4, 0x111111, 0x111111, 'hair'], [0x8a2be2, 0x222228, 0xd9b44a, 'hair'], [0xc8ff2e, 0x15151a, 0x1d1712, 'hood']],
  cyclist: [[0xffd23a, 0x111111, 0xd9483a, 'helmet'], [0x2f80ed, 0x111111, 0xffffff, 'helmet'], [0xd9483a, 0x2b2e36, 0x2fd27a, 'helmet']],
};
export const SKINS = [0xf1c7a0, 0xd9a476, 0xa86f48, 0x7a4b2e];
const HAIR = 0x2a1a10;
const BACKPACK = { camper: 0x3f6b46, tourist: 0xc7643a, skier: 0x2b3a5a };
export const POSE = { idle: 1, walk: 1.03, cheer: 1.06, panic: 1.09, fly: 1.12 };
const HIP = 0.94, SHOULDER = 1.55;

/** Corpo de ~2,1 u, eixo +X = frente. `rig`: bracos soltos ao lado e atributo `rig` para o shader; sem ele, bracos erguidos. */
export function personGeo(shirt, pants, hatC, hat, skin, { rig = false, woman = false, bag = 0 } = {}) {
  const parts = [];
  // limb: 0 corpo, +-1 pernas, +-2 bracos; tone: 1 camisa, 2 calca, 3 pele, 4 cabelo
  const add = (geo, hex, tone = 0, limb = 0) => {
    const g = colored(geo, hex);
    if (rig) {
      const n = g.getAttribute('position').count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = limb; a[i * 3 + 1] = Math.abs(limb) === 1 ? HIP : SHOULDER; a[i * 3 + 2] = tone; }
      g.setAttribute('rig', new THREE.BufferAttribute(a, 3));
    }
    parts.push(g);
  };
  const cyl = (top, bottom, h, seg = 6) => new THREE.CylinderGeometry(top, bottom, h, seg, 1, seg < 9); // membros sem tampa: as pontas ficam escondidas
  const ball = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
  const skirt = woman && hat !== 'helmet' && hat !== 'hood';
  const longSleeve = hat === 'hood' || hat === 'helmet';
  for (const sg of [1, -1]) {
    // perna: coxa, canela e tenis com sola
    add(cyl(0.125, 0.1, 0.46).translate(0, 0.71, sg * 0.13), skirt ? skin : pants, skirt ? 3 : 2, sg);
    add(cyl(0.1, 0.075, 0.42).translate(-0.01, 0.31, sg * 0.13), skirt ? skin : pants, skirt ? 3 : 2, sg);
    add(ball(0.12, 6, 4).scale(1.45, 0.68, 0.8).translate(0.06, 0.09, sg * 0.13), 0x2b2320, 0, sg);
    add(new THREE.BoxGeometry(0.33, 0.04, 0.17).translate(0.06, 0.02, sg * 0.13), 0xe9e6de, 0, sg);
    // braco: manga, antebraco e mao
    const arm = (g) => g.rotateX(rig ? -sg * 0.13 : -sg * 2.5).translate(0, SHOULDER, sg * (woman ? 0.27 : 0.31));
    add(arm(cyl(0.085, 0.075, 0.32).translate(0, -0.14, 0)), shirt, 1, sg * 2);
    add(arm(cyl(0.065, 0.05, 0.32).translate(0.01, -0.44, 0)), longSleeve ? shirt : skin, longSleeve ? 1 : 3, sg * 2);
    add(arm(ball(0.07, 5, 4).scale(0.9, 1.25, 0.7).translate(0.02, -0.65, 0)), skin, 3, sg * 2);
    add(ball(0.045, 4, 3).translate(0.01, 1.91, sg * 0.19), skin, 3); // orelha
    add(new THREE.BoxGeometry(0.03, 0.065, 0.055).translate(0.187, 1.945, sg * 0.075), 0x16120f); // olho
    add(new THREE.BoxGeometry(0.03, 0.022, 0.09).translate(0.188, 2.0, sg * 0.075), HAIR, 4); // sobrancelha
  }
  // quadril, cinto e tronco afinado na cintura
  if (skirt) add(cyl(0.19, 0.34, 0.48, 9).scale(0.85, 1, 1).translate(0, 0.84, 0), pants, 2);
  else add(cyl(0.2, 0.2, 0.22, 8).scale(0.78, 1, 1.12).translate(0, 0.98, 0), pants, 2);
  add(cyl(0.205, 0.205, 0.05, 8).scale(0.8, 1, woman ? 0.95 : 1.12).translate(0, 1.08, 0), 0x2a211b);
  add(cyl(woman ? 0.235 : 0.29, woman ? 0.18 : 0.215, 0.46, 9).scale(0.7, 1, 1).translate(0, 1.32, 0), shirt, 1);
  add(new THREE.SphereGeometry(woman ? 0.235 : 0.29, 9, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.7, 0.42, 1).translate(0, 1.55, 0), shirt, 1);
  add(cyl(0.075, 0.085, 0.16).translate(0.01, 1.7, 0), skin, 3);
  add(ball(0.2, 9, 7).scale(0.96, 1.14, 0.9).translate(0.01, 1.92, 0), skin, 3);
  add(ball(0.035, 4, 3).scale(1.2, 1, 0.8).translate(0.205, 1.89, 0), skin, 3); // nariz
  add(new THREE.BoxGeometry(0.02, 0.02, 0.09).translate(0.178, 1.815, 0), 0x8c3b34); // boca
  if (bag) add(new THREE.BoxGeometry(0.2, 0.46, 0.36).translate(-0.27, 1.36, 0), bag);
  // cabelo de tras em todos (menos capuz) e comprido nas mulheres
  if (hat !== 'hood') add(ball(0.208, 8, 5).scale(0.8, 1.05, 0.98).translate(-0.055, 1.95, 0), HAIR, 4);
  if (woman && hat !== 'hood') add(ball(0.17, 7, 5).scale(0.55, 1.5, 1.05).translate(-0.13, 1.76, 0), HAIR, 4);
  const dome = (r) => new THREE.SphereGeometry(r, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  if (hat === 'brim') { add(cyl(0.42, 0.44, 0.04, 14).translate(0, 2.05, 0), hatC); add(cyl(0.17, 0.22, 0.22, 10).translate(0, 2.16, 0), hatC); add(cyl(0.223, 0.223, 0.05, 10).translate(0, 2.09, 0), 0x3a2416); }
  else if (hat === 'cap') { add(dome(0.222).scale(1, 0.95, 0.95).translate(0, 1.99, 0), hatC); add(cyl(0.17, 0.17, 0.03, 10).scale(1.1, 1, 0.95).translate(0.19, 2.0, 0), hatC); }
  else if (hat === 'hood') { add(ball(0.27, 10, 7).scale(0.95, 1.1, 1).translate(-0.06, 1.93, 0), hatC); add(new THREE.TorusGeometry(0.19, 0.055, 5, 12).scale(1, 1.15, 1).rotateY(Math.PI / 2).translate(0.1, 1.92, 0), 0xb59a78); }
  else if (hat === 'helmet') { add(dome(0.25).translate(0, 1.96, 0), hatC); add(new THREE.BoxGeometry(0.06, 0.1, 0.32).translate(0.185, 1.95, 0), 0x223344); }
  else add(dome(0.222).scale(1, 1.05, 0.95).rotateZ(0.22).translate(-0.02, 1.97, 0), HAIR, 4);
  const body = mergeGeometries(parts);
  return rig ? mergeVertices(body) : body; // indexada: ~1/4 dos vertices; a sem `rig` ainda e juntada a outras pecas
}

const uTime = { value: 0 };
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
material.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = uTime;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
attribute vec3 rig;
uniform float uTime;
float rigHash(float k) { return fract(sin(dot(instanceColor, vec3(12.9898, 78.233, 37.719)) * k) * 43758.5453); }
float rigAngle() {
  if (rig.x == 0.0) return 0.0;
  float s = length(instanceMatrix[0].xyz), pose = length(instanceMatrix[1].xyz) / s, sd = rigHash(1.0) * 6.28;
  float side = sign(rig.x), arm = step(1.5, abs(rig.x));
  if (pose > 1.105) return sin(uTime * 24.0 + sd + rig.x * 1.7) * 1.5;
  float up = 2.75 + sin(uTime * 12.0 + sd + side) * 0.3;
  if (pose < 1.015) return arm * side * sin(uTime * 1.6 + sd) * 0.12;
  if (pose > 1.045 && pose < 1.075) return arm * up;
  vec2 f = normalize(instanceMatrix[0].xz);
  float swing = sin(dot(instanceMatrix[3].xz, f) * 2.6 / s) * side;
  if (pose > 1.075) return mix(swing * 0.95, up, arm);
  return mix(swing * 0.5, -swing * 0.55, arm);
}
vec3 rigTurn(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }`)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat rigA = rigAngle();\nobjectNormal = rigTurn(objectNormal, rigA);')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = rigTurn(transformed - vec3(0.0, rig.y, 0.0), rigA) + vec3(0.0, rig.y, 0.0);')
    .replace('#include <color_vertex>', `#include <color_vertex>
vColor.rgb = color.rgb;
if (rig.z > 3.5) { float h = rigHash(3.1); vColor.rgb = h < 0.45 ? vec3(0.02, 0.012, 0.008) : h < 0.75 ? vec3(0.09, 0.04, 0.018) : h < 0.92 ? vec3(0.42, 0.24, 0.08) : vec3(0.3, 0.3, 0.3); }
else if (rig.z > 2.5) { float h = rigHash(1.7); vColor.rgb = h < 0.35 ? vec3(0.87, 0.57, 0.36) : h < 0.6 ? vec3(0.69, 0.37, 0.19) : h < 0.82 ? vec3(0.39, 0.16, 0.065) : vec3(0.15, 0.06, 0.03); }
else if (rig.z > 1.5) vColor.rgb *= 0.65 + rigHash(2.3) * 0.8;
else if (rig.z > 0.5) vColor.rgb = instanceColor;`);
};
material.customProgramCacheKey = () => 'people';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const CROWD = 4; // multiplica as zonas com crowd: true (vila, praia, feira, pedagio); fora delas fica pouca gente e ninguem atravessa
const CROSS = 0.3; // fracao extra que atravessa a pista

/**
 * liv.people: [{ from, to, count, outfit, d0?, d1?, side?, walkR?, cross? }]. Cada zona ganha torcida na beira, gente passeando
 * (walkR) e pedestres que atravessam de um lado a outro (`cross: 0` desliga). ctx = utilitarios de critters.js.
 */
export function buildPeople(track, { liv, gy, atFrac, rng, low, mkRag, registerSpecies, targets }) {
  const { N, X, Z, HW, ELEV, terrain: T } = track;
  const gnd = { y: 0, nx: 0, ny: 1, nz: 0 };
  const all = [], crossers = [], byKey = new Map();
  const city = track.theme?.kind === 'city';
  const wet = (p) => track.chasmContains(p.x, p.z) || (T && T.waterAt(p.x, p.z));
  const add = (z, p, opts) => {
    const name = OUTFITS[z.outfit] ? z.outfit : 'townsfolk', set = OUTFITS[name], v = Math.floor(rng() * set.length);
    const key = name + v;
    let lot = byKey.get(key);
    if (!lot) byKey.set(key, (lot = { name, v, o: set[v], items: [] }));
    const r = mkRag({ x: p.x, z: p.z, scale: rng() < 0.12 ? 0.78 : 1.0 + rng() * 0.17, walkR: 0, ...opts }); // 12% criancas
    r.person = true;
    lot.items.push(r);
    all.push(r);
    (targets[z.outfit] ||= []).push(r);
    return r;
  };
  for (const z of liv.people || []) {
    const span = (z.to < z.from ? z.to + 1 : z.to) - z.from, n = Math.round((low ? 0.6 : 1) * (city || !z.crowd ? 1 : CROWD) * (z.count || 10));
    const d0 = z.d0 ?? 1.5, d1 = z.d1 ?? 8;
    let f = 0, side = 1, d = 0, group = 0;
    for (let k = 0; k < n; k++) {
      if (group-- > 0) { f += (1.1 + rng() * 0.5) / track.length; d += (rng() - 0.5) * 1.2; } // grupinho lado a lado
      else { f = z.from + rng() * span; side = z.side ?? (rng() < 0.5 ? -1 : 1); d = d0 + rng() * (d1 - d0); group = rng() < 0.45 ? 1 + Math.floor(rng() * 3) : 0; }
      const i = ((Math.floor(f * N) % N) + N) % N;
      const p = atFrac(f % 1, side * (HW[i] + track.verge + d));
      if (wet(p) || track.inWater?.({ idx: i, d: HW[i] + track.verge + d }) || Math.abs(gy(p.x, p.z) - ELEV[i]) > 2.5) continue; // nada de gente em barranco, na agua ou no ar
      const r = add(z, p, { walkR: z.walkR ?? (rng() < 0.3 ? 1.5 + rng() * 2 : 0) });
      r.road = i; // indice da pista: acha o piso certo onde ela passa por cima dela mesma
      r.ry = Math.atan2(-(p.z - Z[i]), p.x - X[i]) + Math.PI; // de frente para a pista
    }
    // quem atravessa: linha reta de um acostamento ao outro, sem precipicio, agua nem degrau no caminho
    for (let k = Math.round(n * (z.cross ?? (city || !z.crowd ? 0 : CROSS))), tries = k * 4; k > 0 && tries > 0; tries--) {
      const fr = (z.from + rng() * span) % 1, i = ((Math.floor(fr * N) % N) + N) % N, w = HW[i] - 0.4, dir = rng() < 0.5 ? -1 : 1;
      if (track.inTunnel?.({ s: fr * track.length, idx: i, d: 0 })) continue;
      const pts = [];
      for (let q = 0; q <= 8; q++) { const p = atFrac(fr, dir * w * (q / 4 - 1)); p.y = track.groundAt(p.x, p.z, i, gnd).y; pts.push(p); }
      if (pts.some((p, q) => wet(p) || (q && Math.abs(p.y - pts[q - 1].y) > 1.2))) continue;
      const r = add(z, pts[0], {});
      r.road = i; r.y = pts[0].y;
      Object.assign(r, { pts, len: w * 2, u: 0, dir: 1, wait: rng() * 5, pace: 2.6 + rng() * 2.2, brave: rng() < 0.3 });
      crossers.push(r);
      k--;
    }
  }
  const tint = new THREE.Color();
  for (const { name, v, o: [shirt, pants, hatC, hat], items } of byKey.values()) {
    registerSpecies(personGeo(shirt, pants, hatC, hat, SKINS[0], { rig: true, woman: v % 2 === 1, bag: v === 0 ? BACKPACK[name] : 0 }), material, items);
    const im = items[0].sp.im;
    im.castShadow = !low;
    items.forEach((r, k) => {
      tint.set(OUTFITS[name][Math.floor(rng() * OUTFITS[name].length)][0]).offsetHSL((rng() - 0.5) * 0.12, (rng() - 0.5) * 0.15, (rng() - 0.5) * 0.12);
      im.setColorAt(k, tint);
    });
    for (const r of items) put(r, r.ry, 0, POSE.idle);
  }

  function put(r, yaw, hop, pose) {
    Q.setFromAxisAngle(UP, yaw);
    r.sp.im.setMatrixAt(r.idx, M4.compose(P.set(r.x, r.y + hop, r.z), Q, SC.set(r.s, r.s * pose, r.s)));
    r.sp.dirty = true;
  }

  /** De pe outra vez, depois de atropelada. */
  function reset(r) {
    if (r.pts) { r.u = 0; r.dir = 1; r.wait = 2 + rng() * 4; r.x = r.pts[0].x; r.z = r.pts[0].z; r.y = r.pts[0].y; }
    r.pose = 0;
  }

  /** So mexe em quem esta perto do pelotao (caixa bx/bz de critters.js, com folga para quem atravessa). */
  function update(time, dt, cars, bx0, bx1, bz0, bz1) {
    uTime.value = time;
    for (const r of all) {
      if (r.state !== 'idle' || r.homeX < bx0 - 90 || r.homeX > bx1 + 90 || r.homeZ < bz0 - 90 || r.homeZ > bz1 + 90) continue;
      let near = 1e9;
      if (cars) for (const c of cars) if (c.alive) { const d = (c.x - r.x) ** 2 + (c.z - r.z) ** 2; if (d < near) near = d; }
      if (r.pts) {
        if (r.wait > 0) { r.wait -= dt; if (r.pose !== 1) put(r, yawTo(r), 0, POSE.idle); r.pose = 1; continue; }
        const scared = near < 26 * 26 && !r.brave; // o corajoso continua no passo dele
        r.u += (dt * (scared ? 8 : r.pace)) / r.len;
        if (r.u >= 1) { r.u = 0; r.dir = -r.dir; r.wait = 2 + rng() * 6; }
        const a = (r.dir > 0 ? r.u : 1 - r.u) * 8, k = Math.min(7, Math.floor(a)), t = a - k, p = r.pts[k], q = r.pts[k + 1];
        r.x = p.x + (q.x - p.x) * t; r.y = p.y + (q.y - p.y) * t; r.z = p.z + (q.z - p.z) * t;
        r.pose = 2;
        put(r, yawTo(r), 0, scared ? POSE.panic : POSE.walk);
      } else if (r.walkR > 0) {
        const a = time * r.walkSp * 0.6 + r.ph, ox = r.x, oz = r.z;
        r.x = r.homeX + Math.cos(a) * r.walkR; r.z = r.homeZ + Math.sin(a * 1.3) * r.walkR * 0.7; r.y = gy(r.x, r.z);
        if ((r.x - ox) ** 2 + (r.z - oz) ** 2 > 1e-7) r.yaw = Math.atan2(r.z - oz, r.x - ox);
        put(r, -r.yaw, 0, POSE.walk);
      } else if (near < 30 * 30) { r.pose = 3; put(r, r.ry, Math.max(0, Math.sin(time * 9 + r.ph)) * 0.45, POSE.cheer); } // torcida
      else if (r.pose !== 1) { r.pose = 1; put(r, r.ry, 0, POSE.idle); }
    }
  }
  const yawTo = (r) => { const a = r.pts[0], b = r.pts[8]; return Math.atan2(-(b.z - a.z) * r.dir, (b.x - a.x) * r.dir); };

  return { crossers, update, reset, count: all.length };
}
