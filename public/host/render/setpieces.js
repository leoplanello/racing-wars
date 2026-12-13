// Set-pieces vivos de cenario (Geleira e Farm Jump): fontes termais com geiseres, teleferico de esqui
// andando por cima da pista, chales alpinos, arcos de gelo azul, bolas de neve rolando, sistema de irrigacao
// com aspersores girando nas flores, trator arando lavoura e bandos de passaros levantando voo. Tudo procedural.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function colored(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const c = new THREE.Color(hex), n = g.getAttribute('position').count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}

const flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, flatShading: true });
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), SC = new THREE.Vector3();

/** Set-pieces da Geleira: fontes termais, teleferico, chales alpinos, arcos de gelo, iglus/fogueiras e bolas de neve. */
export function buildIceSetPieces(track, { group, anims, rng, gy, atFrac, low }) {
  const { N, X, Z, TX, TZ, NX, NZ, HW, UNMARKED } = track;
  const liv = track.def.living || {};

  // ---- 1. Balizas/bandeirinhas coloridas guiando trechos abertos
  {
    const poleGeo = mergeGeometries([
      colored(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 5).translate(0, 1.8, 0), 0x4b3524),
      colored(new THREE.ConeGeometry(0.42, 0.9, 4).rotateZ(-Math.PI / 2).translate(0.45, 3.15, 0), 0xff4c3b),
    ]);
    const mats = [];
    const step = Math.round(30 / track.ds);
    for (let i = 0; i < N; i += step) {
      if (!UNMARKED[i]) continue;
      const yaw = Math.atan2(TZ[i], TX[i]);
      for (const sg of [-1, 1]) {
        const x = X[i] + NX[i] * sg * (HW[i] + 2.5), z = Z[i] + NZ[i] * sg * (HW[i] + 2.5);
        const y = gy(x, z);
        if (y < -0.5) continue;
        E.set(0, -yaw + (sg > 0 ? 0 : Math.PI), 0); Q.setFromEuler(E);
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

  // ---- 2. Canion de gelo azul com arcos sobre a pista (gargalo estreito)
  for (const z of liv.iceCanyon || []) {
    const seracGeo = new THREE.ConeGeometry(1, 1, 6, 1).translate(0, 0.45, 0);
    const iceMat = new THREE.MeshStandardMaterial({ color: 0x86d8fa, emissive: 0x165a84, emissiveIntensity: 0.3, roughness: 0.18, metalness: 0.15, flatShading: true });
    const mats = [];
    const a = Math.floor(z.from * N), b = Math.ceil(z.to * N);
    for (let i = a; i <= b; i += Math.round(8 / track.ds)) {
      const k = i % N;
      for (const sg of [-1, 1]) {
        const x = X[k] + NX[k] * sg * (HW[k] + 4.8 + rng() * 2.5);
        const z0 = Z[k] + NZ[k] * sg * (HW[k] + 4.8 + rng() * 2.5);
        const y = gy(x, z0);
        E.set((rng() - 0.5) * 0.22, rng() * 6.28, (rng() - 0.5) * 0.22); Q.setFromEuler(E);
        mats.push(M4.compose(P.set(x, y - 1, z0), Q, SC.set(3.5 + rng() * 2.5, 9 + rng() * 11, 3.5 + rng() * 2.5)).clone());
      }
    }
    if (mats.length) {
      const im = new THREE.InstancedMesh(seracGeo, iceMat, mats.length);
      mats.forEach((m, idx) => im.setMatrixAt(idx, m));
      im.frustumCulled = false;
      group.add(im);
    }
    // 3 arcos de gelo azul passando por cima do gargalo
    for (const frac of [0.25, 0.55, 0.82]) {
      const p = atFrac(z.from + (z.to - z.from) * frac, 0);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(HW[p.i] + 5.5, 2.2, 6, 14, Math.PI), iceMat);
      arch.position.set(p.x, p.y - 1.5, p.z);
      arch.rotation.y = -p.yaw + Math.PI / 2;
      group.add(arch);
    }
  }

  // ---- 3. Fontes termais (Hot Springs) com piscinas turquesa, pedras escuras e geiseres de vapor
  const geyserPlumes = [];
  const poolMat = new THREE.MeshStandardMaterial({ color: 0x35e0d4, emissive: 0x107a82, emissiveIntensity: 0.45, roughness: 0.15, metalness: 0.1 });
  const steamMat = new THREE.MeshBasicMaterial({ color: 0xebfbff, transparent: true, opacity: 0.52, depthWrite: false });
  const steamGeo = new THREE.SphereGeometry(1, 7, 5);
  for (const hs of liv.hotSprings || []) {
    const p = atFrac(hs.at, hs.lat);
    const r = hs.r || 11;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(r, 14).rotateX(-Math.PI / 2), poolMat);
    pool.position.set(p.x, p.y + 0.18, p.z);
    group.add(pool);
    // anel de pedras vulcanicas escuras em volta da fonte
    const rockParts = [];
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * 6.28 + rng() * 0.3;
      const rr = r * (0.92 + rng() * 0.18);
      rockParts.push(colored(new THREE.DodecahedronGeometry(1.4 + rng() * 1.1, 0).scale(1.3, 0.7, 1).translate(Math.cos(ang) * rr, 0.35, Math.sin(ang) * rr), 0x3b4048));
    }
    const ring = new THREE.Mesh(mergeGeometries(rockParts), flatMat);
    ring.position.set(p.x, p.y, p.z);
    group.add(ring);
    // colunas de vapor/geiser subindo
    const puffs = [];
    for (let k = 0; k < (low ? 3 : 5); k++) {
      const m = new THREE.Mesh(steamGeo, steamMat);
      group.add(m);
      puffs.push({ m, off: k / (low ? 3 : 5), ox: (rng() - 0.5) * r * 0.5, oz: (rng() - 0.5) * r * 0.5 });
    }
    geyserPlumes.push({ x: p.x, y: p.y + 0.4, z: p.z, puffs, ph: rng() * 6.28, high: !!hs.geyser });
  }
  if (geyserPlumes.length) {
    anims.push((t) => {
      for (const g of geyserPlumes) {
        const erupt = g.high ? 0.65 + 0.55 * Math.max(0, Math.sin(t * 0.85 + g.ph)) : 0.55;
        for (const pf of g.puffs) {
          const u = (t * (g.high ? 0.55 : 0.32) + pf.off) % 1;
          pf.m.position.set(g.x + pf.ox + Math.sin(t * 1.4 + pf.off * 6) * u * 2.2, g.y + u * (g.high ? 18 : 9) * erupt, g.z + pf.oz);
          const s = (0.8 + u * 3.2) * (1 - u * 0.35) * erupt;
          pf.m.scale.set(s, s * (g.high ? 1.4 : 0.9), s);
        }
      }
    });
  }

  // ---- 4. Estacao de esqui: teleferico passando por cima da pista + chales alpinos iluminados
  if (liv.skiLift) {
    const sl = liv.skiLift;
    const pA = atFrac(sl.at, -42), pB = atFrac(sl.at, 42);
    const towerGeo = mergeGeometries([
      colored(new THREE.CylinderGeometry(0.45, 0.7, 22, 6).translate(0, 11, 0), 0x454f5e),
      colored(new THREE.BoxGeometry(8, 0.6, 0.7).translate(0, 21, 0), 0xd9382e),
    ]);
    for (const p of [pA, pB]) {
      const tw = new THREE.Mesh(towerGeo, flatMat);
      tw.position.set(p.x, p.y - 1, p.z);
      tw.rotation.y = -p.yaw;
      group.add(tw);
    }
    const yTop = Math.max(pA.y, pB.y) + 20;
    const span = Math.hypot(pB.x - pA.x, pB.z - pA.z);
    const cableYaw = Math.atan2(pB.z - pA.z, pB.x - pA.x);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, span, 5).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x22262e }));
    cable.position.set((pA.x + pB.x) / 2, yTop, (pA.z + pB.z) / 2);
    cable.rotation.y = -cableYaw;
    group.add(cable);
    const cabinColors = [0xe83b2e, 0xffc824, 0x2688e8, 0x2ec26b];
    const cabins = [];
    for (let k = 0; k < 4; k++) {
      const c = new THREE.Mesh(mergeGeometries([
        colored(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 4).translate(0, -1.1, 0), 0x2b303a),
        colored(new THREE.BoxGeometry(2.6, 2.4, 2.2).translate(0, -3.2, 0), cabinColors[k % cabinColors.length]),
        colored(new THREE.BoxGeometry(2.7, 0.9, 1.8).translate(0, -2.9, 0), 0xffeeb0),
      ]), flatMat);
      group.add(c);
      cabins.push({ m: c, off: k / 4 });
    }
    anims.push((t) => {
      for (const cb of cabins) {
        const u = (t * 0.07 + cb.off) % 1;
        const x = pA.x + (pB.x - pA.x) * u, z = pA.z + (pB.z - pA.z) * u;
        const sag = 4 * u * (1 - u) * 2.2;
        cb.m.position.set(x, yTop - sag, z);
        cb.m.rotation.set(0, -cableYaw, Math.sin(t * 2.2 + cb.off * 6) * 0.06);
      }
    });
  }

  // chales alpinos de madeira com janelas quentes acesas
  for (const ch of liv.chalets || []) {
    const p = atFrac(ch.at, ch.lat);
    const chalet = new THREE.Mesh(mergeGeometries([
      colored(new THREE.BoxGeometry(8, 5, 6.5).translate(0, 2.5, 0), 0x7c4e2a),
      colored(new THREE.ConeGeometry(6.8, 4.2, 4).rotateY(Math.PI / 4).translate(0, 7.1, 0), 0xf4f8fc),
      colored(new THREE.BoxGeometry(1.1, 1.2, 0.2).translate(-1.8, 2.7, 3.3), 0xffdd78),
      colored(new THREE.BoxGeometry(1.1, 1.2, 0.2).translate(1.8, 2.7, 3.3), 0xffdd78),
      colored(new THREE.BoxGeometry(1.3, 2.2, 0.2).translate(0, 1.1, 3.3), 0x4a2c16),
      colored(new THREE.BoxGeometry(0.9, 2.4, 0.9).translate(2.2, 7.4, -1.2), 0x5c5f68),
    ]), flatMat);
    chalet.position.set(p.x, p.y - 0.2, p.z);
    chalet.rotation.y = -p.yaw + (ch.lat > 0 ? Math.PI : 0);
    group.add(chalet);
  }

  // ---- 5. Iglus e fogueiras acesas
  const fires = [];
  for (const spot of liv.camps || []) {
    const p = atFrac(spot.at, spot.lat);
    const igloo = new THREE.Mesh(mergeGeometries([
      colored(new THREE.SphereGeometry(3.4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xeef5fc),
      colored(new THREE.CylinderGeometry(1.1, 1.3, 2.2, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(3.0, 0.2, 0), 0xdce8f4),
      colored(new THREE.BoxGeometry(1.1, 1.3, 1.3).translate(3.4, 0.65, 0), 0x1a2638),
    ]), flatMat);
    igloo.position.set(p.x, p.y - 0.1, p.z);
    igloo.rotation.y = -p.yaw + (spot.lat > 0 ? Math.PI / 2 : -Math.PI / 2);
    group.add(igloo);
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

  // ---- 6. Bolas de neve gigantes rolando pelas encostas laterais
  if (!low && liv.snowballs?.length) {
    const sbGeo = new THREE.IcosahedronGeometry(1.6, 1);
    const sbMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.9, flatShading: true });
    const balls = liv.snowballs.map((s) => {
      const p = atFrac(s.at, s.lat);
      const m = new THREE.Mesh(sbGeo, sbMat);
      group.add(m);
      return { m, p, dir: s.lat > 0 ? -1 : 1, ph: rng() * 6.28 };
    });
    anims.push((t) => {
      for (const b of balls) {
        const u = (t * 0.22 + b.ph) % 1;
        const lat = (1 - u) * 34 * -b.dir;
        const x = b.p.x + Math.cos(b.p.yaw + Math.PI / 2) * lat;
        const z = b.p.z + Math.sin(b.p.yaw + Math.PI / 2) * lat;
        const sc = 0.6 + u * 1.1;
        b.m.position.set(x, gy(x, z) + sc * 1.4, z);
        b.m.scale.setScalar(sc);
        b.m.rotation.set(t * 4, 0, t * 3);
      }
    });
  }
}

/** Set-pieces da Fazenda: sistema de irrigacao com aspersores girando nas flores, trator vivo e bandos de passaros. */
export function buildFarmSetPieces(track, { group, anims, rng, gy, atFrac, low }) {
  const { N, X, Z, TX, TZ, NX, NZ, HW, UNMARKED } = track;
  const liv = track.def.living || {};

  // ---- 1. Sistema de irrigacao (canos + aspersores girando com arcos de agua!) na plantacao de flores
  const sprinklers = [];
  const pipeGeo = new THREE.CylinderGeometry(0.11, 0.11, 1, 5);
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x7a8594, metalness: 0.45, roughness: 0.45 });
  const sprayMat = new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false });
  const jetGeo = new THREE.ConeGeometry(0.45, 7.5, 5, 1, true).rotateZ(Math.PI / 2).translate(3.75, 0, 0);
  const headGeo = mergeGeometries([
    colored(new THREE.CylinderGeometry(0.12, 0.14, 1.5, 6).translate(0, 0.75, 0), 0x5c6775),
    colored(new THREE.BoxGeometry(0.8, 0.16, 0.16).translate(0, 1.52, 0), 0xd4a438),
  ]);
  for (const z of liv.flowerFarm || []) {
    const a = Math.floor(z.from * N), b = Math.ceil(z.to * N);
    const step = Math.round(34 / track.ds);
    for (let i = a; i < b; i += step) {
      const k = i % N;
      const sg = ((i / step) | 0) % 2 ? 1 : -1;
      const lat = sg * (HW[k] + 2.8);
      const x = X[k] + NX[k] * lat, z0 = Z[k] + NZ[k] * lat, y = gy(x, z0);
      const sp = new THREE.Group();
      sp.position.set(x, y, z0);
      sp.add(new THREE.Mesh(headGeo, flatMat));
      const rot = new THREE.Group();
      rot.position.y = 1.52;
      const j1 = new THREE.Mesh(jetGeo, sprayMat);
      j1.rotation.z = 0.22;
      const j2 = new THREE.Mesh(jetGeo, sprayMat);
      j2.rotation.y = Math.PI; j2.rotation.z = 0.22;
      rot.add(j1, j2);
      sp.add(rot);
      group.add(sp);
      sprinklers.push({ rot, ph: rng() * 6.28 });
    }
    // cano metalico correndo ao lado da plantacao de flores
    const pipeMats = [];
    for (let i = a; i < b; i += Math.round(12 / track.ds)) {
      const k = i % N, yaw = Math.atan2(TZ[k], TX[k]);
      const x = X[k] + NX[k] * (HW[k] + 3.0), z0 = Z[k] + NZ[k] * (HW[k] + 3.0);
      E.set(0, -yaw, Math.PI / 2, 'YXZ'); Q.setFromEuler(E);
      pipeMats.push(M4.compose(P.set(x, gy(x, z0) + 0.14, z0), Q, SC.set(1, 12.2, 1)).clone());
    }
    if (pipeMats.length) {
      const im = new THREE.InstancedMesh(pipeGeo, pipeMat, pipeMats.length);
      pipeMats.forEach((m, idx) => im.setMatrixAt(idx, m));
      im.frustumCulled = false;
      group.add(im);
    }
  }
  if (sprinklers.length) anims.push((t) => { for (const s of sprinklers) s.rot.rotation.y = t * 2.8 + s.ph; });

  // ---- 2. Trator vivo andando devagar arando uma lavoura ao lado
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

  // ---- 3. Bandos de passaros instanciados (1 draw call!) que levantam voo quando um carro chega perto
  {
    const birdGeo = mergeGeometries([
      colored(new THREE.SphereGeometry(0.2, 6, 4).scale(1.6, 0.7, 0.7), 0x3b3532),
      colored(new THREE.BoxGeometry(0.35, 0.04, 1.1), 0x5c5048),
    ]);
    const nFlocks = low ? 2 : 5, perFlock = 5;
    const im = new THREE.InstancedMesh(birdGeo, flatMat, nFlocks * perFlock);
    im.frustumCulled = false;
    group.add(im);
    const flocks = [];
    let bi = 0;
    for (let fl = 0; fl < nFlocks; fl++) {
      const p = atFrac(0.15 + fl * 0.18, (fl % 2 ? 1 : -1) * 18);
      const birds = [];
      for (let b = 0; b < perFlock; b++) {
        const bx = p.x + (rng() - 0.5) * 8, bz = p.z + (rng() - 0.5) * 8, by = gy(bx, bz) + 0.25;
        E.set(0, rng() * 6.28, 0); Q.setFromEuler(E);
        im.setMatrixAt(bi, M4.compose(P.set(bx, by, bz), Q, SC.set(1, 1, 1)));
        birds.push({ idx: bi++, x0: bx, z0: bz, y0: by, vx: (rng() - 0.5) * 14, vy: 7 + rng() * 5, vz: (rng() - 0.5) * 14, ph: rng() * 6.28 });
      }
      flocks.push({ x: p.x, z: p.z, birds, fly: 0 });
    }
    im.instanceMatrix.needsUpdate = true;
    anims.push((t, dt, cars) => {
      let dirty = false;
      for (const fl of flocks) {
        if (fl.fly === 0 && cars) {
          for (const c of cars) if (c.alive && Math.hypot(c.x - fl.x, c.z - fl.z) < 38) { fl.fly = 0.001; break; }
        }
        if (fl.fly > 0) {
          fl.fly += dt; dirty = true;
          const reset = fl.fly > 6.5;
          if (reset) fl.fly = 0;
          for (const b of fl.birds) {
            if (reset) {
              E.set(0, b.ph, 0); Q.setFromEuler(E);
              im.setMatrixAt(b.idx, M4.compose(P.set(b.x0, b.y0, b.z0), Q, SC.set(1, 1, 1)));
            } else {
              E.set(Math.sin(t * 22 + b.ph) * 0.5, -Math.atan2(b.vz, b.vx), 0); Q.setFromEuler(E);
              im.setMatrixAt(b.idx, M4.compose(P.set(b.x0 + b.vx * fl.fly, b.y0 + b.vy * fl.fly + Math.sin(t * 9 + b.ph) * 0.4, b.z0 + b.vz * fl.fly), Q, SC.set(1, 1, 1)));
            }
          }
        }
      }
      if (dirty) im.instanceMatrix.needsUpdate = true;
    });
  }

  // ---- 4. Estacas rusticas discretas so nos trechos sem plantacao densa (trigo/girassol/flores ficam 100% livres sem cerquinha!)
  {
    const cf = track.def.farm?.cornfield;
    const inCrop = (f) => {
      if (cf && f >= cf.from && f <= cf.to) return true;
      for (const list of [liv.wheat, liv.sunflowers, liv.flowerFarm]) {
        for (const z of list || []) if (f >= z.from && f <= z.to) return true;
      }
      return false;
    };
    const stakeGeo = mergeGeometries([
      colored(new THREE.CylinderGeometry(0.11, 0.14, 2.1, 5).translate(0, 1.05, 0), 0x7a502c),
      colored(new THREE.BoxGeometry(0.4, 0.22, 0.12).translate(0, 1.85, 0), 0xffd60a),
    ]);
    const mats = [];
    const step = Math.round(30 / track.ds);
    for (let i = 0; i < N; i += step) {
      if (!UNMARKED[i] || inCrop(i / N)) continue;
      const yaw = Math.atan2(TZ[i], TX[i]);
      for (const sg of [-1, 1]) {
        const x = X[i] + NX[i] * sg * (HW[i] + 2.6), z = Z[i] + NZ[i] * sg * (HW[i] + 2.6);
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
}
