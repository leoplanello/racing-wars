// Criaturas com fisica ragdoll (pinguins na Geleira, galinhas na Fazenda), bonecos de neve/espantalhos quebraveis,
// campos atravessaveis de girassois/flores, e eventos vivos durante a corrida (trator andando, passaros levantando voo,
// pinguins deslizando de barriga, fogueiras, fumaca de chamine e balizas guiando os trechos sem estrada).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '/sim/rng.js';

function colored(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const c = new THREE.Color(hex), n = g.getAttribute('position').count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}

const smoothMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
const flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, flatShading: true });

/** Pinguim rechonchudo com olhos brilhantes e bico laranja (eixo +X = frente). */
function penguinGeo() {
  return mergeGeometries([
    colored(new THREE.SphereGeometry(0.38, 10, 7).scale(0.9, 1.45, 0.88).translate(0, 0.56, 0), 0x1b2230),
    colored(new THREE.SphereGeometry(0.32, 9, 7).scale(0.68, 1.25, 0.74).translate(0.14, 0.52, 0), 0xf6f9fc),
    colored(new THREE.SphereGeometry(0.25, 10, 7).translate(0.03, 1.14, 0), 0x1b2230),
    colored(new THREE.ConeGeometry(0.075, 0.26, 5).rotateZ(-Math.PI / 2).translate(0.3, 1.12, 0), 0xf49222),
    colored(new THREE.SphereGeometry(0.035, 6, 4).translate(0.2, 1.2, 0.13), 0xffffff),
    colored(new THREE.SphereGeometry(0.035, 6, 4).translate(0.2, 1.2, -0.13), 0xffffff),
    colored(new THREE.SphereGeometry(0.018, 5, 4).translate(0.225, 1.2, 0.148), 0x0d0f14),
    colored(new THREE.SphereGeometry(0.018, 5, 4).translate(0.225, 1.2, -0.148), 0x0d0f14),
    colored(new THREE.SphereGeometry(0.12, 6, 5).scale(0.55, 2.2, 0.28).rotateX(0.28).translate(0, 0.62, 0.35), 0x1b2230),
    colored(new THREE.SphereGeometry(0.12, 6, 5).scale(0.55, 2.2, 0.28).rotateX(-0.28).translate(0, 0.62, -0.35), 0x1b2230),
    colored(new THREE.BoxGeometry(0.26, 0.06, 0.15).translate(0.08, 0.03, 0.13), 0xf49222),
    colored(new THREE.BoxGeometry(0.26, 0.06, 0.15).translate(0.08, 0.03, -0.13), 0xf49222),
  ]);
}

/** Galinha simpatica (branca ou marrom) com crista vermelha. */
function chickenGeo(brown = false) {
  const body = brown ? 0xb87644 : 0xf7f4ea;
  const wing = brown ? 0x93592e : 0xe5dfd0;
  return mergeGeometries([
    colored(new THREE.SphereGeometry(0.3, 9, 6).scale(1.25, 0.9, 0.92).translate(0, 0.42, 0), body),
    colored(new THREE.SphereGeometry(0.16, 8, 6).translate(0.3, 0.72, 0), body),
    colored(new THREE.SphereGeometry(0.14, 7, 5).scale(1.25, 0.6, 0.32).translate(-0.02, 0.44, 0.26), wing),
    colored(new THREE.SphereGeometry(0.14, 7, 5).scale(1.25, 0.6, 0.32).translate(-0.02, 0.44, -0.26), wing),
    colored(new THREE.ConeGeometry(0.14, 0.3, 5).rotateZ(Math.PI * 0.32).translate(-0.36, 0.56, 0), wing),
    // crista vermelha e bico amarelo
    colored(new THREE.SphereGeometry(0.07, 6, 4).scale(1.4, 1.1, 0.45).translate(0.28, 0.9, 0), 0xe62e2e),
    colored(new THREE.ConeGeometry(0.055, 0.16, 4).rotateZ(-Math.PI / 2).translate(0.48, 0.7, 0), 0xf5b324),
    colored(new THREE.SphereGeometry(0.024, 5, 4).translate(0.38, 0.76, 0.12), 0x111111),
    colored(new THREE.SphereGeometry(0.024, 5, 4).translate(0.38, 0.76, -0.12), 0x111111),
    colored(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 4).translate(0.02, 0.13, 0.09), 0xf0a020),
    colored(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 4).translate(0.02, 0.13, -0.09), 0xf0a020),
  ]);
}

/** Boneco de neve quebravel (voa em ragdoll se bater). */
function snowmanGeo() {
  return mergeGeometries([
    colored(new THREE.SphereGeometry(0.7, 9, 7).translate(0, 0.65, 0), 0xf5f8fc),
    colored(new THREE.SphereGeometry(0.5, 9, 7).translate(0, 1.55, 0), 0xf5f8fc),
    colored(new THREE.SphereGeometry(0.35, 9, 7).translate(0, 2.25, 0), 0xf5f8fc),
    colored(new THREE.CylinderGeometry(0.52, 0.52, 0.16, 10).translate(0, 1.9, 0), 0xd83232), // cachecol
    colored(new THREE.ConeGeometry(0.07, 0.38, 5).rotateZ(-Math.PI / 2).translate(0.45, 2.24, 0), 0xf57c20), // cenoura
    colored(new THREE.CylinderGeometry(0.26, 0.28, 0.42, 8).translate(0, 2.7, 0), 0x22252e), // cartola
    colored(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 8).translate(0, 2.52, 0), 0x22252e),
  ]);
}

/** Espantalho quebravel para as lavouras da fazenda. */
function scarecrowGeo() {
  return mergeGeometries([
    colored(new THREE.CylinderGeometry(0.07, 0.09, 2.8, 5).translate(0, 1.4, 0), 0x6b4728),
    colored(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 5).rotateX(Math.PI / 2).translate(0, 1.95, 0), 0x6b4728),
    colored(new THREE.BoxGeometry(0.55, 0.95, 0.85).translate(0, 1.85, 0), 0xc84b31), // camisa
    colored(new THREE.SphereGeometry(0.28, 8, 6).translate(0, 2.55, 0), 0xe6c88a), // cabeca de palha
    colored(new THREE.ConeGeometry(0.52, 0.42, 8).translate(0, 2.9, 0), 0x8f6232), // chapeu
    colored(new THREE.CylinderGeometry(0.68, 0.68, 0.06, 8).translate(0, 2.72, 0), 0x8f6232),
  ]);
}

/** Girassol atravessavel (tomba quando um carro passa por cima). */
function sunflowerPlantGeo() {
  return mergeGeometries([
    colored(new THREE.CylinderGeometry(0.06, 0.08, 2.6, 5).translate(0, 1.3, 0), 0x4f7f26),
    colored(new THREE.SphereGeometry(0.24, 5, 4).scale(1.6, 0.3, 0.8).translate(0.28, 1.2, 0), 0x5c8f2c),
    colored(new THREE.SphereGeometry(0.24, 5, 4).scale(1.6, 0.3, 0.8).translate(-0.28, 1.7, 0), 0x5c8f2c),
    colored(new THREE.CylinderGeometry(0.5, 0.5, 0.14, 9).rotateZ(Math.PI / 2).translate(0.08, 2.6, 0), 0xffcf24),
    colored(new THREE.CylinderGeometry(0.26, 0.26, 0.18, 8).rotateZ(Math.PI / 2).translate(0.11, 2.6, 0), 0x4a2c12),
  ]);
}

/** Flor silvestre colorida (campo de flores atravessavel na fazenda). */
function wildflowerGeo() {
  return mergeGeometries([
    colored(new THREE.CylinderGeometry(0.04, 0.05, 1.1, 4).translate(0, 0.55, 0), 0x4b8732),
    colored(new THREE.SphereGeometry(0.32, 6, 5).scale(1.1, 0.55, 1.1).translate(0, 1.15, 0), 0xffffff),
  ]);
}

/**
 * Constroi todas as criaturas com ragdoll, campos atravessaveis de flores/girassois,
 * balizas dos trechos sem pista e eventos vivos do mapa (Geleira e Farm Jump).
 */
export function buildLivingWorld(track, parent, { low = false } = {}) {
  const kind = track.theme?.kind;
  if (kind !== 'snow' && kind !== 'farm') return null;
  const rng = makeRng(kind === 'snow' ? 7711 : 8822);
  const group = new THREE.Group();
  parent.add(group);

  const T = track.terrain;
  const gy = (x, z) => (T ? T.heightAt(x, z) : 0);
  const { N, X, Z, TX, TZ, NX, NZ, HW, ELEV, UNMARKED } = track;
  const atFrac = (f, lat = 0) => {
    const i = ((Math.floor(f * N) % N) + N) % N;
    const x = X[i] + NX[i] * lat, z = Z[i] + NZ[i] * lat;
    return { i, x, z, y: Math.max(ELEV[i], gy(x, z)), yaw: Math.atan2(TZ[i], TX[i]) };
  };

  // ---- 1. CRIATURAS E PROPS COM FISICA RAGDOLL (pinguins, galinhas, bonecos de neve, espantalhos)
  const ragdolls = []; // { mesh, kind, homeX, homeZ, x, y, z, vx, vy, vz, rx, ry, rz, wx, wy, wz, state:'idle'|'fly'|'down', t, ph, yaw, walkR, walkSp, belly }
  const addRagdoll = (geo, mat, { x, z, kind: k, scale = 1, belly = false, walkR = 3.5 }) => {
    const mesh = new THREE.Mesh(geo, mat);
    const y = gy(x, z);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    mesh.castShadow = !low;
    group.add(mesh);
    ragdolls.push({
      mesh, kind: k, homeX: x, homeZ: z, x, y, z,
      vx: 0, vy: 0, vz: 0, rx: 0, ry: rng() * 6.28, rz: 0, wx: 0, wy: 0, wz: 0,
      state: 'idle', t: 0, ph: rng() * 6.28, yaw: rng() * 6.28,
      walkR, walkSp: 0.6 + rng() * 0.9, belly,
    });
  };

  // ---- 2. CAMPOS ATRAVESSAVEIS DE GIRASSOIS E FLORES (tombam ao toque dos carros)
  const flora = []; // { mesh, im, idx, x, y, z, yaw, s, down, ang, vAng, dirX, dirZ }
  const floraMeshes = [];
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), SC = new THREE.Vector3();

  // ---- 3. ANIMACOES VIVAS (trator, passaros levantando voo, fumaca, fogueiras, balizas)
  const anims = [];

  if (kind === 'snow') {
    const pGeo = penguinGeo();
    const sGeo = snowmanGeo();

    // colonia de pinguins (trechos definidos em def.living.penguins ou nos trechos sem pista)
    for (const z of track.def.living?.penguins || []) {
      const n = Math.round((low ? 0.55 : 1) * (z.count || 24));
      for (let k = 0; k < n; k++) {
        const f = z.from + rng() * (z.to - z.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        const hw = HW[i];
        const lat = (rng() - 0.5) * 2 * (hw + (z.spread ?? 6));
        const p = atFrac(f, lat);
        if (p.y < -0.6) continue;
        addRagdoll(pGeo, smoothMat, { x: p.x, z: p.z, kind: 'penguin', scale: 0.95 + rng() * 0.32, belly: rng() < 0.22, walkR: 3.5 });
      }
    }
    // bonecos de neve quebraveis nas margens dos trechos abertos
    for (const z of track.def.living?.snowmen || []) {
      for (let k = 0; k < (z.count || 6); k++) {
        const f = z.from + ((k + 0.5) / (z.count || 6)) * (z.to - z.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        const sg = k % 2 ? 1 : -1;
        const p = atFrac(f, sg * (HW[i] + 3 + rng() * 5));
        if (p.y < 0) continue;
        addRagdoll(sGeo, flatMat, { x: p.x, z: p.z, kind: 'snowman', scale: 0.9 + rng() * 0.35, walkR: 0 });
      }
    }

    // balizas/bandeirinhas coloridas guiando os trechos sem estrada (para o jogador nunca se perder)
    {
      const poleGeo = mergeGeometries([
        colored(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 5).translate(0, 1.8, 0), 0x4b3524),
        colored(new THREE.ConeGeometry(0.42, 0.9, 4).rotateZ(-Math.PI / 2).translate(0.45, 3.15, 0), 0xff4c3b),
      ]);
      const mats = [];
      const step = Math.round(28 / track.ds);
      for (let i = 0; i < N; i += step) {
        if (!UNMARKED[i]) continue;
        const yaw = Math.atan2(TZ[i], TX[i]);
        for (const sg of [-1, 1]) {
          const x = X[i] + NX[i] * sg * (HW[i] + 2.2), z = Z[i] + NZ[i] * sg * (HW[i] + 2.2);
          const y = gy(x, z);
          if (y < -0.5) continue;
          E.set(0, -yaw + (sg > 0 ? 0 : Math.PI), 0);
          Q.setFromEuler(E);
          mats.push(M4.compose(P.set(x, y - 0.1, z), Q, SC.set(1, 1, 1)).clone());
        }
      }
      if (mats.length) {
        const im = new THREE.InstancedMesh(poleGeo, flatMat, mats.length);
        mats.forEach((m, idx) => im.setMatrixAt(idx, m));
        im.frustumCulled = false;
        group.add(im);
      }
    }

    // gargalo de seracs (paredoes de gelo azul brilhante nos trechos estreitos)
    for (const z of track.def.living?.iceCanyon || []) {
      const seracGeo = new THREE.ConeGeometry(1, 1, 6, 1).translate(0, 0.45, 0);
      const seracMat = new THREE.MeshStandardMaterial({ color: 0x8fd6f6, emissive: 0x164a6e, emissiveIntensity: 0.25, roughness: 0.2, metalness: 0.15, flatShading: true });
      const mats = [];
      const a = Math.floor(z.from * N), b = Math.ceil(z.to * N);
      for (let i = a; i <= b; i += Math.round(8 / track.ds)) {
        const k = i % N;
        for (const sg of [-1, 1]) {
          const x = X[k] + NX[k] * sg * (HW[k] + 4.8 + rng() * 2.5);
          const z0 = Z[k] + NZ[k] * sg * (HW[k] + 4.8 + rng() * 2.5);
          const y = gy(x, z0);
          E.set((rng() - 0.5) * 0.22, rng() * 6.28, (rng() - 0.5) * 0.22);
          Q.setFromEuler(E);
          mats.push(M4.compose(P.set(x, y - 1, z0), Q, SC.set(3.5 + rng() * 2.5, 9 + rng() * 11, 3.5 + rng() * 2.5)).clone());
        }
      }
      if (mats.length) {
        const im = new THREE.InstancedMesh(seracGeo, seracMat, mats.length);
        mats.forEach((m, idx) => im.setMatrixAt(idx, m));
        im.castShadow = !low;
        im.frustumCulled = false;
        group.add(im);
      }
    }

    // vila alpina: iglus e fogueiras acesas com chama tremulando
    const fires = [];
    for (const spot of track.def.living?.camps || []) {
      const p = atFrac(spot.at, spot.lat);
      const igloo = new THREE.Mesh(mergeGeometries([
        colored(new THREE.SphereGeometry(3.4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xeef5fc),
        colored(new THREE.CylinderGeometry(1.1, 1.3, 2.2, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(3.0, 0.2, 0), 0xdce8f4),
        colored(new THREE.BoxGeometry(1.1, 1.3, 1.3).translate(3.4, 0.65, 0), 0x1a2638),
      ]), flatMat);
      igloo.position.set(p.x, p.y - 0.1, p.z);
      igloo.rotation.y = -p.yaw + (spot.lat > 0 ? Math.PI / 2 : -Math.PI / 2);
      group.add(igloo);
      // fogueira perto do iglu
      const fx0 = p.x + Math.cos(p.yaw) * 5.2, fz0 = p.z + Math.sin(p.yaw) * 5.2, fy0 = gy(fx0, fz0);
      const logs = new THREE.Mesh(mergeGeometries([
        colored(new THREE.CylinderGeometry(0.16, 0.18, 1.8, 5).rotateZ(Math.PI / 2), 0x5c391e),
        colored(new THREE.CylinderGeometry(0.16, 0.18, 1.8, 5).rotateX(Math.PI / 2), 0x4e3018),
      ]), flatMat);
      logs.position.set(fx0, fy0 + 0.16, fz0);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 6).translate(0, 0.7, 0), new THREE.MeshBasicMaterial({ color: 0xff8c1a }));
      flame.position.set(fx0, fy0 + 0.2, fz0);
      group.add(logs, flame);
      fires.push({ flame, ph: rng() * 6.28 });
    }
    if (fires.length) anims.push((t) => { for (const f of fires) { const s = 0.85 + Math.sin(t * 11 + f.ph) * 0.22; f.flame.scale.set(s, 0.9 + Math.cos(t * 14 + f.ph) * 0.28, s); } });
  }

  if (kind === 'farm') {
    const chWhite = chickenGeo(false), chBrown = chickenGeo(true);
    const scGeo = scarecrowGeo();

    // galinhas com fisica ragdoll no pasto aberto
    for (const z of track.def.living?.chickens || []) {
      const n = Math.round((low ? 0.55 : 1) * (z.count || 20));
      for (let k = 0; k < n; k++) {
        const f = z.from + rng() * (z.to - z.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        const lat = (rng() - 0.5) * 2 * (HW[i] + 5);
        const p = atFrac(f, lat);
        if (p.y < -0.4) continue;
        addRagdoll(k % 3 === 0 ? chBrown : chWhite, smoothMat, { x: p.x, z: p.z, kind: 'chicken', scale: 1.05 + rng() * 0.3, walkR: 4.0 });
      }
    }
    // espantalhos quebraveis
    for (const z of track.def.living?.scarecrows || []) {
      for (let k = 0; k < (z.count || 6); k++) {
        const f = z.from + ((k + 0.5) / (z.count || 6)) * (z.to - z.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        const sg = k % 2 ? 1 : -1;
        const p = atFrac(f, sg * (HW[i] + 2.5 + rng() * 4));
        addRagdoll(scGeo, flatMat, { x: p.x, z: p.z, kind: 'scarecrow', scale: 1.0, walkR: 0 });
      }
    }

    // campos atravessaveis de girassois e flores silvestres (tombam ao toque!)
    const addFloraZone = (zones, geo, palette = null, density = 1) => {
      const spots = [];
      for (const z of zones || []) {
        const a = Math.floor(z.from * N), b = Math.ceil(z.to * N);
        const step = Math.max(2, Math.round((low ? 6 : 3.6) / (track.ds * density)));
        for (let i = a; i < b; i += step) {
          const k = i % N, hw = HW[k] + (z.extra ?? 6);
          const countRow = Math.max(4, Math.round((hw * 2) / (low ? 6.5 : 4.2)));
          for (let c = 0; c < countRow; c++) {
            const lat = -hw + ((c + rng()) / countRow) * hw * 2;
            const x = X[k] + NX[k] * lat + (rng() - 0.5) * 1.8;
            const z0 = Z[k] + NZ[k] * lat + (rng() - 0.5) * 1.8;
            const y = gy(x, z0);
            if (y < -0.3) continue;
            spots.push({ x, y, z: z0, yaw: rng() * 6.28, s: 0.8 + rng() * 0.45, color: palette ? palette[Math.floor(rng() * palette.length)] : null });
          }
        }
      }
      if (!spots.length) return;
      const im = new THREE.InstancedMesh(geo, flatMat, spots.length);
      im.frustumCulled = false;
      const col = new THREE.Color();
      spots.forEach((sp, idx) => {
        E.set(0, sp.yaw, 0); Q.setFromEuler(E);
        im.setMatrixAt(idx, M4.compose(P.set(sp.x, sp.y - 0.05, sp.z), Q, SC.set(sp.s, sp.s, sp.s)));
        if (sp.color != null) { col.setHex(sp.color); im.setColorAt(idx, col); }
        flora.push({ im, idx, x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw, s: sp.s, down: false, ang: 0, dirX: 1, dirZ: 0 });
      });
      im.instanceMatrix.needsUpdate = true;
      if (palette && im.instanceColor) im.instanceColor.needsUpdate = true;
      group.add(im);
      floraMeshes.push(im);
    };
    addFloraZone(track.def.living?.sunflowers, sunflowerPlantGeo(), null, 0.95);
    addFloraZone(track.def.living?.flowers, wildflowerGeo(), [0xffd83a, 0xff7eb6, 0xb07cff, 0xffffff, 0xff9a3a], 1.15);

    // estacas de madeira rusticas guiando os trechos abertos sem estrada
    {
      const stakeGeo = mergeGeometries([
        colored(new THREE.CylinderGeometry(0.11, 0.14, 2.2, 5).translate(0, 1.1, 0), 0x7a502c),
        colored(new THREE.BoxGeometry(0.45, 0.25, 0.12).translate(0, 1.9, 0), 0xffd60a),
      ]);
      const mats = [];
      const step = Math.round(26 / track.ds);
      for (let i = 0; i < N; i += step) {
        if (!UNMARKED[i]) continue;
        const yaw = Math.atan2(TZ[i], TX[i]);
        for (const sg of [-1, 1]) {
          const x = X[i] + NX[i] * sg * (HW[i] + 2.4), z = Z[i] + NZ[i] * sg * (HW[i] + 2.4);
          const y = gy(x, z);
          if (y < -0.3) continue;
          E.set(0, -yaw, 0); Q.setFromEuler(E);
          mats.push(M4.compose(P.set(x, y - 0.1, z), Q, SC.set(1, 1, 1)).clone());
        }
      }
      if (mats.length) {
        const im = new THREE.InstancedMesh(stakeGeo, flatMat, mats.length);
        mats.forEach((m, idx) => im.setMatrixAt(idx, m));
        im.frustumCulled = false;
        group.add(im);
      }
    }

    // trator vivo andando devagar numa lavoura ao lado da pista
    {
      const tr = new THREE.Group();
      tr.add(new THREE.Mesh(mergeGeometries([
        colored(new THREE.BoxGeometry(3.4, 1.3, 1.8).translate(0, 1.4, 0), 0xd42c24),
        colored(new THREE.BoxGeometry(1.4, 1.2, 1.5).translate(-0.7, 2.4, 0), 0x2b3648),
        colored(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 6).translate(1.2, 2.4, 0.55), 0x30343d),
        colored(new THREE.CylinderGeometry(0.95, 0.95, 0.55, 10).rotateX(Math.PI / 2).translate(-0.9, 0.95, 1.05), 0x1c1f24),
        colored(new THREE.CylinderGeometry(0.95, 0.95, 0.55, 10).rotateX(Math.PI / 2).translate(-0.9, 0.95, -1.05), 0x1c1f24),
        colored(new THREE.CylinderGeometry(0.6, 0.6, 0.4, 10).rotateX(Math.PI / 2).translate(1.1, 0.6, 0.95), 0x1c1f24),
        colored(new THREE.CylinderGeometry(0.6, 0.6, 0.4, 10).rotateX(Math.PI / 2).translate(1.1, 0.6, -0.95), 0x1c1f24),
      ]), flatMat));
      const base = atFrac(0.18, 52);
      tr.position.set(base.x, base.y, base.z);
      group.add(tr);
      anims.push((t) => {
        const s = Math.sin(t * 0.18) * 55;
        const dir = Math.cos(t * 0.18) >= 0 ? 0 : Math.PI;
        const x = base.x + Math.cos(base.yaw) * s, z = base.z + Math.sin(base.yaw) * s;
        tr.position.set(x, gy(x, z) + Math.sin(t * 14) * 0.04, z);
        tr.rotation.y = -base.yaw + dir;
      });
    }

    // bandos de passaros pousados que decolam assustados quando um carro chega perto
    const flocks = [];
    const birdGeo = mergeGeometries([
      colored(new THREE.SphereGeometry(0.2, 6, 4).scale(1.6, 0.7, 0.7), 0x3b3532),
      colored(new THREE.BoxGeometry(0.35, 0.04, 1.1), 0x5c5048),
    ]);
    for (let fl = 0; fl < (low ? 2 : 5); fl++) {
      const p = atFrac(0.15 + fl * 0.18, (fl % 2 ? 1 : -1) * 18);
      const birds = [];
      for (let b = 0; b < 5; b++) {
        const m = new THREE.Mesh(birdGeo, flatMat);
        const bx = p.x + (rng() - 0.5) * 8, bz = p.z + (rng() - 0.5) * 8;
        m.position.set(bx, gy(bx, bz) + 0.25, bz);
        group.add(m);
        birds.push({ m, x0: bx, z0: bz, y0: gy(bx, bz) + 0.25, vx: (rng() - 0.5) * 14, vy: 7 + rng() * 5, vz: (rng() - 0.5) * 14, ph: rng() * 6.28 });
      }
      flocks.push({ x: p.x, z: p.z, birds, fly: 0 });
    }
    anims.push((t, dt, cars) => {
      for (const fl of flocks) {
        if (fl.fly === 0 && cars) {
          for (const c of cars) if (c.alive && Math.hypot(c.x - fl.x, c.z - fl.z) < 38) { fl.fly = 0.001; break; }
        }
        if (fl.fly > 0) {
          fl.fly += dt;
          for (const b of fl.birds) {
            b.m.position.set(b.x0 + b.vx * fl.fly, b.y0 + b.vy * fl.fly + Math.sin(t * 9 + b.ph) * 0.4, b.z0 + b.vz * fl.fly);
            b.m.rotation.set(Math.sin(t * 22 + b.ph) * 0.5, -Math.atan2(b.vz, b.vx), 0);
          }
          if (fl.fly > 6.5) {
            fl.fly = 0;
            for (const b of fl.birds) { b.m.position.set(b.x0, b.y0, b.z0); b.m.rotation.set(0, 0, 0); }
          }
        }
      }
    });
  }

  let prevT = 0;
  function update(time, cars) {
    const dt = prevT ? Math.min(0.05, Math.max(0, time - prevT)) : 0.016;
    prevT = time;

    // atualiza criaturas & ragdolls
    for (const r of ragdolls) {
      if (r.state === 'idle') {
        if (r.walkR > 0) {
          const a = time * r.walkSp + r.ph;
          const nx = r.homeX + Math.cos(a) * r.walkR, nz = r.homeZ + Math.sin(a * 1.3) * r.walkR * 0.7;
          const dx = nx - r.x, dz = nz - r.z;
          r.x = nx; r.z = nz; r.y = gy(nx, nz);
          if (dx * dx + dz * dz > 1e-6) r.yaw = Math.atan2(dz, dx);
          r.mesh.position.set(r.x, r.y + (r.belly ? 0.22 : Math.abs(Math.sin(time * 7 + r.ph)) * 0.08), r.z);
          r.mesh.rotation.set(r.belly ? 0 : Math.sin(time * 7 + r.ph) * 0.1, -r.yaw, r.belly ? -Math.PI * 0.46 : Math.sin(time * 7 + r.ph) * 0.14);
        } else {
          r.mesh.position.set(r.x, r.y, r.z);
          r.mesh.rotation.set(0, r.ry, 0);
        }
        // checa colisao com qualquer carro -> RAGDOLL VOANDO LONGE!
        if (cars) for (const c of cars) {
          if (!c.alive || c.air && c.y > r.y + 3) continue;
          const dx = r.x - c.x, dz = r.z - c.z;
          if (dx * dx + dz * dz < 7.5) {
            const sp = Math.max(18, Math.hypot(c.vx, c.vz));
            const len = Math.hypot(dx, dz) || 1;
            const spread = (rng() - 0.5) * 14;
            r.vx = c.vx * 1.45 + (dx / len) * 16 + spread;
            r.vz = c.vz * 1.45 + (dz / len) * 16 - spread;
            r.vy = 13 + sp * 0.42 + rng() * 8;
            r.wx = (rng() - 0.5) * 22;
            r.wy = (rng() - 0.5) * 22;
            r.wz = (rng() - 0.5) * 22;
            r.state = 'fly';
            r.t = 0;
            break;
          }
        }
      } else if (r.state === 'fly') {
        r.t += dt;
        r.vy -= 36 * dt;
        r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
        r.rx += r.wx * dt; r.ry += r.wy * dt; r.rz += r.wz * dt;
        const g = gy(r.x, r.z);
        if (r.y <= g + 0.25) {
          r.y = g + 0.25;
          r.vy = Math.abs(r.vy) * 0.45;
          r.vx *= 0.68; r.vz *= 0.68;
          r.wx *= 0.65; r.wy *= 0.65; r.wz *= 0.65;
          if (r.vy < 2.2 && Math.hypot(r.vx, r.vz) < 2.5) { r.state = 'down'; r.t = 0; }
        }
        r.mesh.position.set(r.x, r.y, r.z);
        r.mesh.rotation.set(r.rx, r.ry, r.rz);
        if (r.t > 7) { r.state = 'down'; r.t = 0; }
      } else {
        r.t += dt;
        if (r.t > 7) {
          // levanta de volta na casa para a proxima volta
          r.x = r.homeX; r.z = r.homeZ; r.y = gy(r.x, r.z);
          r.rx = 0; r.rz = 0; r.state = 'idle'; r.t = 0;
        }
      }
    }

    // girassois e flores tombando ao toque dos carros
    let dirtyFlora = false;
    for (const fl of flora) {
      if (!fl.down && cars) {
        for (const c of cars) {
          if (!c.alive || c.y > fl.y + 3) continue;
          const dx = fl.x - c.x, dz = fl.z - c.z;
          if (dx * dx + dz * dz < 6.5) {
            fl.down = true;
            const l = Math.hypot(c.vx, c.vz) || 1;
            fl.dirX = c.vx / l; fl.dirZ = c.vz / l;
            break;
          }
        }
      }
      if (fl.down && fl.ang < 1.38) {
        fl.ang = Math.min(1.38, fl.ang + dt * 7.5);
        E.set(fl.dirZ * fl.ang, fl.yaw, -fl.dirX * fl.ang, 'YXZ');
        Q.setFromEuler(E);
        fl.im.setMatrixAt(fl.idx, M4.compose(P.set(fl.x, fl.y - 0.05, fl.z), Q, SC.set(fl.s, fl.s, fl.s)));
        dirtyFlora = true;
      }
    }
    if (dirtyFlora) for (const im of floraMeshes) im.instanceMatrix.needsUpdate = true;

    for (const fn of anims) fn(time, dt, cars);
  }

  /** Explosoes e whomps tambem lancam pinguins e galinhas voando longe! */
  function blast(x, z, r) {
    for (const d of ragdolls) {
      const dx = d.x - x, dz = d.z - z, dist = Math.hypot(dx, dz);
      if (dist > r + 4) continue;
      const k = Math.max(0.35, 1 - dist / (r + 4));
      const nx = dist > 0.1 ? dx / dist : Math.cos(rng() * 6.28);
      const nz = dist > 0.1 ? dz / dist : Math.sin(rng() * 6.28);
      d.vx = nx * (26 + rng() * 18) * k;
      d.vz = nz * (26 + rng() * 18) * k;
      d.vy = (18 + rng() * 12) * k;
      d.wx = (rng() - 0.5) * 26;
      d.wy = (rng() - 0.5) * 26;
      d.wz = (rng() - 0.5) * 26;
      d.state = 'fly';
      d.t = 0;
    }
  }

  return { group, update, blast };
}
