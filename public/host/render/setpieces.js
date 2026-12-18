// Set-pieces vivos de cenario (Geleira e Farm Jump): fontes termais com geiseres, teleferico de esqui
// andando por cima da pista, chales alpinos, arcos de gelo azul, bolas de neve rolando,
// trator arando lavoura e bandos de passaros levantando voo. Tudo procedural.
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
    // teleferico BAIXO cruzando por cima da pista (cabo ~12 u acima da neve): cabines grandes bem visiveis na camera
    const sl = liv.skiLift;
    const pA = atFrac(sl.at, -(sl.span ?? 40)), pB = atFrac(sl.at, sl.span ?? 40);
    const H = sl.height ?? 12;
    const towerGeo = mergeGeometries([
      colored(new THREE.CylinderGeometry(0.5, 0.8, H + 2, 6).translate(0, (H + 2) / 2, 0), 0x454f5e),
      colored(new THREE.BoxGeometry(9, 0.7, 0.8).translate(0, H + 1.4, 0), 0xd9382e),
      colored(new THREE.CylinderGeometry(1.1, 1.1, 0.5, 14).rotateX(Math.PI / 2).translate(3.5, H + 1.6, 0), 0x2b303a),
      colored(new THREE.CylinderGeometry(1.1, 1.1, 0.5, 14).rotateX(Math.PI / 2).translate(-3.5, H + 1.6, 0), 0x2b303a),
    ]);
    const stationGeo = mergeGeometries([
      colored(new THREE.BoxGeometry(7, 4.5, 9).translate(0, 2.25, 0), 0x8a5a34),
      colored(new THREE.ConeGeometry(7, 2.6, 4).rotateY(Math.PI / 4).scale(1, 1, 1.3).translate(0, 5.8, 0), 0xf4f8fc),
      colored(new THREE.BoxGeometry(2.4, 1.4, 0.2).translate(0, 3, 4.6), 0xffdd78),
      colored(new THREE.BoxGeometry(5, 0.8, 0.3).translate(0, 4.2, 4.7), 0xd9382e),
    ]);
    for (const [p, q] of [[pA, atFrac(sl.at, -(sl.span ?? 40) - 9)], [pB, atFrac(sl.at, (sl.span ?? 40) + 9)]]) {
      const tw = new THREE.Mesh(towerGeo, flatMat);
      tw.position.set(p.x, p.y - 0.5, p.z);
      tw.rotation.y = -p.yaw;
      tw.castShadow = true;
      group.add(tw);
      const st = new THREE.Mesh(stationGeo, flatMat);
      st.position.set(q.x, gy(q.x, q.z) - 0.2, q.z);
      st.rotation.y = -p.yaw + Math.PI / 2;
      st.castShadow = true;
      group.add(st);
    }
    const yTop = Math.max(pA.y, pB.y) + H + 1.5;
    const span = Math.hypot(pB.x - pA.x, pB.z - pA.z);
    const cableYaw = Math.atan2(pB.z - pA.z, pB.x - pA.x);
    const nx = -(pB.z - pA.z) / span, nz = (pB.x - pA.x) / span;
    for (const sg of [-1, 1]) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, span, 5).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x22262e }));
      cable.position.set((pA.x + pB.x) / 2 + nx * 3.5 * sg, yTop, (pA.z + pB.z) / 2 + nz * 3.5 * sg);
      cable.rotation.y = -cableYaw;
      group.add(cable);
    }
    const cabinColors = [0xe83b2e, 0xffc824, 0x2688e8, 0x2ec26b, 0xff7a1a, 0xb04ae8];
    const cabins = [];
    const nC = sl.cabins ?? 8;
    for (let k = 0; k < nC; k++) {
      const c = new THREE.Mesh(mergeGeometries([
        colored(new THREE.CylinderGeometry(0.09, 0.09, 2.0, 4).translate(0, -1.0, 0), 0x2b303a),
        colored(new THREE.BoxGeometry(1.6, 0.3, 1.6).translate(0, -2.1, 0), 0x2b303a),
        colored(new THREE.BoxGeometry(3.4, 3.0, 2.8).translate(0, -3.8, 0), cabinColors[k % cabinColors.length]),
        colored(new THREE.BoxGeometry(3.5, 1.1, 2.4).translate(0, -3.5, 0), 0xcfefff),
        colored(new THREE.BoxGeometry(3.6, 0.35, 3.0).translate(0, -5.35, 0), 0x2b303a),
      ]), flatMat);
      c.castShadow = true;
      group.add(c);
      cabins.push({ m: c, off: k / nC, lane: k % 2 ? 1 : -1 });
    }
    anims.push((t) => {
      for (const cb of cabins) {
        let u = (t * 0.045 + cb.off) % 1;
        if (cb.lane < 0) u = 1 - u; // ida de um lado, volta do outro
        const x = pA.x + (pB.x - pA.x) * u + nx * 3.5 * cb.lane, z = pA.z + (pB.z - pA.z) * u + nz * 3.5 * cb.lane;
        const sag = 4 * u * (1 - u) * 1.4;
        cb.m.position.set(x, yTop - sag, z);
        cb.m.rotation.set(0, -cableYaw, Math.sin(t * 2.2 + cb.off * 6) * 0.07);
      }
    });
  }

  // vila esquimo colada na pista: iglus com tunel de entrada, varais de peixe, caiaques, buracos de pesca e trenos com caes
  if (liv.eskimoVillage) {
    const ev = liv.eskimoVillage;
    const igloo = mergeGeometries([
      colored(new THREE.SphereGeometry(3.2, 14, 9, 0, Math.PI * 2, 0, Math.PI / 2), 0xf2f7fc),
      colored(new THREE.CylinderGeometry(1.3, 1.3, 2.4, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0, 3.4), 0xe6eef6),
      colored(new THREE.CircleGeometry(0.95, 10, 0, Math.PI).translate(0, 0.05, 4.62), 0x1d2633),
      ...[0.6, 1.3, 2.0].map((y) => colored(new THREE.TorusGeometry(Math.sqrt(Math.max(0.1, 3.2 * 3.2 - y * y)), 0.05, 3, 24).rotateX(Math.PI / 2).translate(0, y, 0), 0xc8d6e4)),
    ]);
    const rack = mergeGeometries([
      ...[-1.6, 1.6].map((x) => colored(new THREE.CylinderGeometry(0.1, 0.12, 2.6, 5).translate(x, 1.3, 0), 0x5c3a1e)),
      colored(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 5).rotateZ(Math.PI / 2).translate(0, 2.4, 0), 0x5c3a1e),
      ...[-1.1, -0.4, 0.3, 1.0].map((x) => colored(new THREE.ConeGeometry(0.18, 0.9, 5).rotateX(Math.PI).translate(x, 1.9, 0), 0xc97a4a)),
    ]);
    const kayak = mergeGeometries([colored(new THREE.SphereGeometry(0.6, 8, 5).scale(4.4, 0.55, 0.9).translate(0, 0.3, 0), 0xc0392b), colored(new THREE.CylinderGeometry(0.35, 0.35, 0.2, 10).translate(0, 0.55, 0), 0x2b1d14)]);
    const hole = mergeGeometries([colored(new THREE.CircleGeometry(1.2, 14).rotateX(-Math.PI / 2).translate(0, 0.04, 0), 0x1f4f7a), colored(new THREE.TorusGeometry(1.25, 0.18, 4, 14).rotateX(Math.PI / 2).translate(0, 0.08, 0), 0xdff0ff)]);
    const sled = mergeGeometries([
      colored(new THREE.BoxGeometry(3.2, 0.2, 1.2).translate(0, 0.5, 0), 0x8a5a34),
      ...[-0.5, 0.5].map((z) => colored(new THREE.BoxGeometry(3.6, 0.1, 0.1).translate(0.1, 0.1, z), 0x2b2b30)),
      colored(new THREE.BoxGeometry(0.15, 1.0, 1.2).translate(-1.5, 1.0, 0), 0x8a5a34),
      ...[0, 1, 2, 3].map((k) => colored(new THREE.BoxGeometry(0.9, 0.5, 0.35).translate(2.6 + k * 1.2, 0.55, k % 2 ? 0.45 : -0.45), k % 2 ? 0x3a3f4a : 0xe8e2d8)), // caes
    ]);
    const lists = { igloo: [], rack: [], kayak: [], hole: [], sled: [] };
    const N = track.N;
    for (let n = 0; n < (ev.count ?? 12); n++) {
      const f = ev.from + rng() * (ev.to - ev.from);
      const i = ((Math.floor(f * N) % N) + N) % N;
      const sg = rng() < 0.5 ? -1 : 1;
      const lat = sg * (track.HW[i] + track.verge + 4 + rng() * 9);
      const p = atFrac(f, lat);
      if (Math.abs(gy(p.x, p.z) - p.y) > 2.5) continue;
      lists.igloo.push([p.x, gy(p.x, p.z) - 0.2, p.z, p.yaw + (sg > 0 ? Math.PI / 2 : -Math.PI / 2), 0.85 + rng() * 0.4]);
    }
    for (const [key, n, d0, d1] of [['rack', 6, 2, 6], ['kayak', 6, 1.5, 7], ['hole', 8, 2, 9], ['sled', 3, 3, 8]]) {
      for (let q = 0; q < n; q++) {
        const f = ev.from + rng() * (ev.to - ev.from);
        const i = ((Math.floor(f * N) % N) + N) % N;
        const sg = rng() < 0.5 ? -1 : 1;
        const p = atFrac(f, sg * (track.HW[i] + track.verge + d0 + rng() * (d1 - d0)));
        if (Math.abs(gy(p.x, p.z) - p.y) > 2.5) continue;
        lists[key].push([p.x, gy(p.x, p.z), p.z, p.yaw + rng() * 0.6, 1]);
      }
    }
    for (const [key, geo] of [['igloo', igloo], ['rack', rack], ['kayak', kayak], ['hole', hole], ['sled', sled]]) {
      const L = lists[key];
      if (!L.length) continue;
      const im = new THREE.InstancedMesh(geo, flatMat, L.length);
      L.forEach(([x, y, z, yaw, sc], k) => { E.set(0, -yaw, 0); Q.setFromEuler(E); im.setMatrixAt(k, M4.compose(P.set(x, y, z), Q, SC.setScalar(sc))); });
      im.castShadow = key !== 'hole' && !low; im.receiveShadow = true;
      group.add(im);
    }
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

/** Set-pieces da Fazenda: trator vivo e bandos de passaros. */
export function buildFarmSetPieces(track, { group, anims, rng, gy, atFrac, low }) {
  const { N, X, Z, TX, TZ, NX, NZ, HW, UNMARKED } = track;
  const liv = track.def.living || {};

  // (o plantio de flores nao tem mais irrigacao: as fileiras ficam em terra molhada, desenhadas em critters.js)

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

  // ---- 2b. Aviao agricola: quando o pelotao chega numa lavoura passa voando baixo por cima dele (vem de tras, ultrapassa e some a frente),
  // soltando um rastro de pulverizacao. Fica sempre perto da camera, que segue os carros.
  {
    const plane = new THREE.Group();
    plane.add(new THREE.Mesh(mergeGeometries([
      colored(new THREE.CylinderGeometry(0.55, 0.4, 5.2, 8).rotateZ(Math.PI / 2), 0xf2c230), // fuselagem
      colored(new THREE.BoxGeometry(1.4, 0.12, 9.5).translate(0.4, 0.55, 0), 0xf2c230),      // asa de cima
      colored(new THREE.BoxGeometry(1.3, 0.12, 8.6).translate(0.4, -0.35, 0), 0xd9a820),    // asa de baixo
      colored(new THREE.BoxGeometry(0.9, 0.1, 3.2).translate(-2.4, 0.1, 0), 0xf2c230),      // estabilizador
      colored(new THREE.BoxGeometry(0.9, 1.3, 0.1).translate(-2.4, 0.7, 0), 0xc0392b),      // leme
      colored(new THREE.BoxGeometry(0.7, 0.6, 0.8).translate(0.3, 0.75, 0), 0x2b3648),      // cabine
      colored(new THREE.BoxGeometry(0.1, 2.6, 0.25).translate(2.7, 0, 0), 0x30343d),        // helice
      colored(new THREE.BoxGeometry(5.4, 0.15, 0.15).translate(0, -0.6, 0), 0x30343d),      // barra de pulverizar
    ]), flatMat));
    plane.children[0].castShadow = true;
    plane.visible = false;
    group.add(plane);
    const spray = new THREE.Mesh(new THREE.ConeGeometry(4.5, 26, 10, 1, true).rotateZ(Math.PI / 2).translate(-14, -2, 0),
      new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
    plane.add(spray);
    if (typeof window !== 'undefined') window.__plane = plane; // gancho de teste (tools/hazcheck.js plane)
    // so voa quando o lider entra numa lavoura (girassol, trigo, flores), no maximo uma vez por volta
    const L = track.length, FLY = 8, SPEED = 72;
    const crops = [...(liv.sunflowers || []), ...(liv.wheat || []), ...(liv.flowerFarm || [])].map((z) => [z.from * L, z.to * L]);
    let base = null, t0 = 0, lastProg = -Infinity;
    anims.push((t, dt, cars) => {
      let lead = null;
      for (const c of cars || []) if (c.alive && c.near && (!lead || (c.progress ?? 0) > (lead.progress ?? 0))) lead = c;
      if (lead && (lead.progress ?? 0) < lastProg) lastProg = -Infinity; // rodada nova
      if (base === null && lead && (lead.progress ?? 0) - lastProg > L * 0.8) {
        const sL = lead.near.s;
        if (crops.some(([a0, a1]) => sL >= a0 && sL <= a1)) { base = sL - 110; t0 = t; lastProg = lead.progress ?? 0; }
      }
      const tc = t - t0;
      if (base === null || tc > FLY || tc < 0) { plane.visible = false; if (tc > FLY || tc < 0) base = null; return; }
      const s = base + tc * SPEED;
      const sw = ((s % L) + L) % L;
      const p = track.pointAt(sw, {});
      const p2 = track.pointAt((sw + 8) % L, {});
      const lat = Math.sin(t * 0.4) * 8;
      const x = p.x + p.nx * lat, z = p.z + p.nz * lat;
      plane.visible = true;
      plane.position.set(x, Math.max(gy(x, z), track.elevAt(sw)) + 14 + Math.sin(t * 1.3) * 1.5, z);
      plane.rotation.set(Math.sin(t * 0.8) * 0.18, -Math.atan2(p2.z - p.z, p2.x - p.x), 0);
      spray.material.opacity = 0.12 + 0.08 * Math.sin(t * 9);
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
