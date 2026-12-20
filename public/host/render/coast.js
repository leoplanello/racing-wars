// Water Hill (tema `coast`): cenas animadas da orla. Farol com facho girando no cabo, golfinhos saltando em arco,
// baleia que sobe e solta jato, veleiros e jet-ski no mar, guindaste do porto girando com conteiner pendurado,
// cachoeira caindo do penhasco no mar, mangue com agua rasa e garcas, espuma na beira do mar, gaivotas voando,
// pranchas de surfe, toalhas e redes de pesca. Tudo procedural; os bichos ragdoll ficam em critters.js.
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
const flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true });
const smoothMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 });
const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), SC = new THREE.Vector3(), M4 = new THREE.Matrix4();
const cyl = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** Triangulo vertical (vela) no plano x-y, com normal e uv como as outras geometrias. */
const tri = (a, b, c) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, 0, ...b, 0, ...c, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0], 2));
  g.computeVertexNormals();
  return g;
};

function dolphinGeo() {
  return mergeGeometries([
    colored(new THREE.SphereGeometry(1, 12, 8).scale(2.2, 0.62, 0.62), 0x6f8ea8),
    colored(new THREE.SphereGeometry(1, 10, 6).scale(1.9, 0.4, 0.5).translate(0.2, -0.22, 0), 0xdfe8ee),
    colored(new THREE.ConeGeometry(0.35, 1.1, 6).scale(1, 1, 0.3).rotateZ(-0.5).translate(0.1, 0.75, 0), 0x5d7c95),
    colored(new THREE.ConeGeometry(0.28, 0.9, 6).rotateZ(Math.PI / 2).translate(2.55, -0.05, 0), 0x6f8ea8),
    colored(box(0.5, 0.1, 1.5).translate(-2.3, 0, 0), 0x5d7c95),
  ]);
}

export function buildCoastSetPieces(track, { group, anims, rng, gy, atFrac, low }) {
  const liv = track.def.living || {};
  const { N, X, Z, NX, NZ, HW } = track;
  const sea = (x, z) => track.terrain?.waterAt(x, z);

  // ---- 1. Farol listrado no cabo, com facho de luz girando e brilho no topo
  if (liv.lighthouse) {
    const p = atFrac(liv.lighthouse.at, liv.lighthouse.lat);
    const base = gy(p.x, p.z);
    const parts = [colored(cyl(5.2, 5.8, 1.2, 16).translate(0, 0.6, 0), 0x9a9da3)];
    for (let k = 0; k < 7; k++) parts.push(colored(cyl(3.2 - k * 0.22, 3.4 - k * 0.22, 3.4, 16).translate(0, 1.2 + 1.7 + k * 3.4, 0), k % 2 ? 0xd32f2f : 0xfafafa));
    parts.push(
      colored(cyl(2.6, 2.6, 0.35, 16).translate(0, 25.2, 0), 0x2d2f33),
      colored(cyl(1.6, 1.6, 2.6, 12).translate(0, 26.7, 0), 0x2d2f33),
      colored(new THREE.ConeGeometry(2.0, 2.2, 12).translate(0, 29.1, 0), 0xb71c1c),
      colored(box(4.8, 3.4, 4).translate(5.5, 2.9, 0), 0xf5f1e6), // casa do faroleiro
      colored(new THREE.ConeGeometry(3.7, 2.2, 4).rotateY(Math.PI / 4).translate(5.5, 5.7, 0), 0xb0452c),
    );
    const tower = new THREE.Mesh(mergeGeometries(parts), flatMat);
    track.tourTargets.tower = [{ x: p.x, y: base, z: p.z }];
    tower.position.set(p.x, base - 0.3, p.z);
    tower.castShadow = !low;
    group.add(tower);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff3b0, toneMapped: false }));
    lamp.position.set(p.x, base + 26.6, p.z);
    group.add(lamp);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    const beamGeo = new THREE.ConeGeometry(6, 90, 16, 1, true).rotateZ(Math.PI / 2).translate(45, 0, 0);
    const beam = new THREE.Group();
    beam.add(new THREE.Mesh(beamGeo, beamMat), new THREE.Mesh(beamGeo, beamMat).rotateY(Math.PI));
    beam.position.copy(lamp.position);
    group.add(beam);
    anims.push((t) => { beam.rotation.y = t * 0.9; lamp.scale.setScalar(1 + 0.15 * Math.sin(t * 6)); });
  }

  // ---- 2. Golfinhos: grupos de 3 saltando em arco, um atras do outro, com respingo
  {
    const pods = liv.dolphins || [];
    const per = 3;
    if (pods.length) {
      const im = new THREE.InstancedMesh(dolphinGeo(), smoothMat, pods.length * per);
      im.frustumCulled = false;
      group.add(im);
      const ringGeo = new THREE.RingGeometry(0.6, 1.4, 16).rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
      const rings = new THREE.InstancedMesh(ringGeo, ringMat, pods.length * per);
      rings.frustumCulled = false;
      group.add(rings);
      const list = pods.map((d, i) => { const p = atFrac(d.at, d.lat); return { x: p.x, z: p.z, crossing: d.crossing, dir: d.crossing ? p.yaw + Math.PI / 2 : rng() * 6.28, ph: rng() * 10, per: 5 + rng() * 2 }; });
      anims.push((t) => {
        list.forEach((d, i) => {
          for (let k = 0; k < per; k++) {
            const u = ((t + d.ph - k * 0.45) % d.per) / 1.6; // 0..1 = no ar
            const id = i * per + k;
            const cx = d.x + Math.cos(d.dir + t * 0.05) * (k - 1) * 4, cz = d.z + Math.sin(d.dir + t * 0.05) * (k - 1) * 4;
            if (u > 0 && u < 1) {
              const along = (u - 0.5) * (d.crossing ? 46 : 18);
              const y = -1 + Math.sin(u * Math.PI) * (d.crossing ? 15 : 6.5);
              E.set(0, -d.dir, Math.cos(u * Math.PI) * 1.1); Q.setFromEuler(E);
              im.setMatrixAt(id, M4.compose(P.set(cx + Math.cos(d.dir) * along, y, cz + Math.sin(d.dir) * along), Q, SC.set(1, 1, 1)));
            } else im.setMatrixAt(id, M4.compose(P.set(cx, -8, cz), Q.identity(), SC.set(0.001, 0.001, 0.001)));
            // respingo ao entrar/sair da agua
            const near = u > 0.85 && u < 1.35 ? (u - 0.85) / 0.5 : u > -0.25 && u < 0.1 ? (u + 0.25) / 0.35 : -1;
            const sx = cx + Math.cos(d.dir) * (u > 0.5 ? 1 : -1) * (d.crossing ? 23 : 9), sz = cz + Math.sin(d.dir) * (u > 0.5 ? 1 : -1) * (d.crossing ? 23 : 9);
            const s = near >= 0 ? 1 + near * 3 : 0.001;
            rings.setMatrixAt(id, M4.compose(P.set(sx, -0.9, sz), Q.identity(), SC.set(s, 1, s)));
          }
        });
        im.instanceMatrix.needsUpdate = true;
        rings.instanceMatrix.needsUpdate = true;
      });
    }
  }

  // ---- 3. Baleia: sobe devagar, solta o jato e mergulha mostrando a cauda
  if (liv.whale) {
    const p = atFrac(liv.whale.at, liv.whale.lat);
    const body = new THREE.Mesh(mergeGeometries([
      colored(new THREE.SphereGeometry(1, 16, 10).scale(13, 3.2, 4.2), 0x34404f),
      colored(new THREE.SphereGeometry(1, 14, 8).scale(11, 2.2, 3.6).translate(0.5, -1.1, 0), 0xc9ced6),
      colored(box(4, 0.4, 9).translate(-14.5, 0.6, 0), 0x2c3744),
    ]), smoothMat);
    body.position.set(p.x, -8, p.z);
    body.rotation.y = rng() * 6.28;
    group.add(body);
    const spout = new THREE.Mesh(new THREE.ConeGeometry(2.2, 12, 12, 1, true).translate(0, 6, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    group.add(spout);
    anims.push((t) => {
      const c = (t % 18) / 18; // ciclo de 18 s
      const up = c < 0.5 ? Math.sin((c / 0.5) * Math.PI) : 0;
      body.position.y = -7 + up * 16;
      body.position.x = p.x + (c - 0.25) * 65;
      body.rotation.z = c > 0.38 && c < 0.55 ? Math.sin(((c - 0.38) / 0.17) * Math.PI) * 0.35 : 0;
      const sp = c > 0.18 && c < 0.32 ? Math.sin(((c - 0.18) / 0.14) * Math.PI) : 0;
      spout.material.opacity = sp * 0.7;
      spout.scale.set(0.6 + sp * 0.6, 0.2 + sp, 0.6 + sp * 0.6);
      const hx = Math.cos(-body.rotation.y) * 7, hz = Math.sin(-body.rotation.y) * 7;
      spout.position.set(body.position.x + hx, body.position.y + 2.6, body.position.z + hz);
    });
  }

  buildBoats(liv, group, anims, atFrac, rng);

  // ---- 5. Guindaste do porto: torre, lanca girando e conteiner balancando no cabo
  if (liv.crane) {
    const p = atFrac(liv.crane.at, liv.crane.lat);
    const y0 = Math.max(0, gy(p.x, p.z));
    const tower = new THREE.Mesh(mergeGeometries([
      ...[[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]].map(([a, b]) => colored(box(0.5, 24, 0.5).translate(a, 12, b), 0xf2b705)),
      ...[4, 9, 14, 19, 23].map((h) => colored(box(3.8, 0.35, 3.8).translate(0, h, 0), 0xe0a800)),
      colored(box(3.6, 2.6, 3.6).translate(0, 25.5, 0), 0x37474f),
    ]), flatMat);
    tower.position.set(p.x, y0, p.z);
    tower.castShadow = !low;
    group.add(tower);
    const jib = new THREE.Group();
    jib.position.set(p.x, y0 + 27.5, p.z);
    jib.add(new THREE.Mesh(mergeGeometries([colored(box(36, 1.2, 1.4).translate(10, 0, 0), 0xf2b705), colored(box(6, 2.4, 2.4).translate(-9, -0.4, 0), 0x546e7a)]), flatMat));
    const cable = new THREE.Mesh(cyl(0.06, 0.06, 1).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0x222222 }));
    const box1 = new THREE.Mesh(colored(box(6.2, 2.6, 2.5), 0x1f6fb2), flatMat);
    jib.add(cable, box1);
    group.add(jib);
    anims.push((t) => {
      jib.rotation.y = -p.yaw - Math.PI / 2 + Math.sin(t * 0.18) * 1.4;
      const r = 20 + Math.sin(t * 0.3) * 6, drop = 14 + Math.sin(t * 0.25) * 6;
      const sw = Math.sin(t * 1.4) * 0.12;
      cable.position.set(r, 0, 0); cable.scale.set(1, drop, 1); cable.rotation.z = sw;
      box1.position.set(r + Math.sin(sw) * drop, -drop - 1.3, 0); box1.rotation.y = Math.sin(t * 0.5) * 0.3;
    });
  }

  // ---- 6. Cachoeira caindo do penhasco no mar (agua escorrendo + nevoa)
  if (liv.waterfall) {
    const p = atFrac(liv.waterfall.at, liv.waterfall.lat);
    const top = Math.max(4, gy(p.x, p.z) + 2);
    const cv = document.createElement('canvas'); cv.width = 32; cv.height = 128;
    const cx = cv.getContext('2d');
    for (let y = 0; y < 128; y++) for (let x = 0; x < 32; x++) { const v = 200 + Math.random() * 55; cx.fillStyle = `rgba(${v - 30},${v},255,${0.55 + Math.random() * 0.4})`; cx.fillRect(x, y, 1, 1 + Math.random() * 4); }
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2);
    const fall = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, top + 2, 12, 1, true, -1.2, 2.4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const out = { x: -NX[p.i], z: -NZ[p.i] }; // para o mar (lado esquerdo)
    fall.position.set(p.x + out.x * 14, top / 2 - 1, p.z + out.z * 14);
    fall.rotation.y = Math.atan2(out.x, out.z);
    const mist = new THREE.Mesh(new THREE.SphereGeometry(6, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }));
    mist.position.set(p.x + out.x * 18, -0.5, p.z + out.z * 18);
    group.add(fall, mist);
    anims.push((t) => { tex.offset.y = t * 1.6; mist.scale.set(1 + 0.1 * Math.sin(t * 3), 0.45 + 0.08 * Math.sin(t * 4), 1 + 0.1 * Math.cos(t * 3)); });
  }

  // ---- 7. Mangue: lamina de agua rasa sobre a trilha, bordas suaves, raizes aereas e garcas
  for (const m of liv.mangrove || []) {
    const a = Math.floor(m.from * N), b = Math.ceil(m.to * N), span = Math.max(1, b - a);
    const pos = [], idx = [], col = [];
    const cEdge = new THREE.Color(0x6e8c72), cMid = new THREE.Color(0x3f7b6a), tmpC = new THREE.Color();
    let v = 0;
    for (let i = a; i <= b; i += 2) {
      const k = i % N, u = (i - a) / span;
      const taper = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
      const endFade = Math.min(1, taper * 2.5);
      const wob = Math.sin(i * 0.28) * 3.5 + Math.cos(i * 0.65) * 1.8;
      const w = (HW[k] + 8 + wob) * (0.25 + 0.75 * endFade);
      for (const s of [-1, 0, 1]) {
        const lat = w * s + (s === 0 ? 0 : Math.sin(i * 0.4 + s) * 1.4);
        const x = X[k] + NX[k] * lat, z = Z[k] + NZ[k] * lat;
        const h = Math.max(gy(x, z), 0);
        pos.push(x, h + (s === 0 ? 0.14 : -0.15) * endFade + 0.02, z);
        tmpC.copy(s === 0 ? cMid : cEdge);
        col.push(tmpC.r, tmpC.g, tmpC.b);
      }
      if (v) idx.push(v - 3, v - 2, v, v - 2, v + 1, v, v - 2, v - 1, v + 1, v - 1, v + 2, v + 1);
      v += 3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const water = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.68, roughness: 0.12, metalness: 0.25 }));
    group.add(water);
    anims.push((t) => { water.material.opacity = 0.62 + 0.06 * Math.sin(t * 1.3); });
    const tree = mergeGeometries([
      ...[0, 1, 2, 3, 4].map((r) => colored(cyl(0.08, 0.12, 2.6, 5).rotateZ(0.5).rotateY((r / 5) * 6.28).translate(Math.cos((r / 5) * 6.28) * 0.8, 1, Math.sin((r / 5) * 6.28) * 0.8), 0x5b4636)),
      colored(cyl(0.3, 0.35, 3.5, 6).translate(0, 3.2, 0), 0x6a5040),
      colored(new THREE.IcosahedronGeometry(3, 0).scale(1.2, 0.8, 1.2).translate(0, 6, 0), 0x2f6b3a),
    ]);
    const mats = [];
    for (let i = a; i <= b; i += Math.round(7 / track.ds)) {
      const k = i % N;
      for (const s of [-1, 1]) {
        const o = HW[k] + 4 + rng() * 14, x = X[k] + NX[k] * o * s, z = Z[k] + NZ[k] * o * s;
        E.set(0, rng() * 6.28, 0); Q.setFromEuler(E);
        mats.push(M4.compose(P.set(x, Math.max(gy(x, z), 0), z), Q, SC.setScalar(0.8 + rng() * 0.6)).clone());
      }
    }
    const im = new THREE.InstancedMesh(tree, flatMat, mats.length);
    mats.forEach((mm, i) => im.setMatrixAt(i, mm));
    im.castShadow = !low;
    group.add(im);
    // garcas brancas paradas na agua (bicam de vez em quando)
    const heron = mergeGeometries([
      colored(new THREE.SphereGeometry(0.5, 8, 6).scale(1.4, 0.8, 0.7).translate(0, 1.9, 0), 0xfafafa),
      colored(cyl(0.08, 0.1, 1.2, 5).rotateZ(-0.4).translate(0.65, 2.5, 0), 0xfafafa),
      colored(new THREE.SphereGeometry(0.2, 6, 5).translate(0.95, 3.05, 0), 0xfafafa),
      colored(new THREE.ConeGeometry(0.06, 0.6, 5).rotateZ(-Math.PI / 2).translate(1.35, 3.0, 0), 0xffb300),
      colored(cyl(0.03, 0.03, 1.5, 4).translate(-0.1, 0.75, 0.15), 0x37474f),
      colored(cyl(0.03, 0.03, 1.5, 4).translate(-0.1, 0.75, -0.15), 0x37474f),
    ]);
    const herons = [];
    for (let q = 0; q < (low ? 4 : 8); q++) {
      const f = m.from + rng() * (m.to - m.from), s = rng() < 0.5 ? -1 : 1;
      const pp = atFrac(f, s * (HW[Math.floor(f * N) % N] + 2 + rng() * 7));
      herons.push({ x: pp.x, z: pp.z, y: Math.max(pp.y, 0), yaw: rng() * 6.28, ph: rng() * 10 });
    }
    const him = new THREE.InstancedMesh(heron, smoothMat, herons.length);
    him.frustumCulled = false;
    group.add(him);
    anims.push((t, dt, cars) => {
      herons.forEach((h, i) => {
        // carro perto: a garca levanta voo e some por um tempo
        let flee = h.flee || 0;
        if (cars) for (const c of cars) if (c.alive && Math.abs(c.x - h.x) < 9 && Math.abs(c.z - h.z) < 9) flee = Math.max(flee, 0.01);
        if (flee > 0) flee += dt;
        if (flee > 8) flee = 0;
        h.flee = flee;
        const up = flee > 0 ? Math.min(40, flee * flee * 6) : 0;
        const peck = flee ? 0 : Math.max(0, Math.sin(t * 0.7 + h.ph) - 0.85) * 4;
        E.set(0, -h.yaw - flee * 0.5, -peck); Q.setFromEuler(E);
        him.setMatrixAt(i, M4.compose(P.set(h.x + flee * 6 * Math.cos(h.yaw), h.y + up, h.z + flee * 6 * Math.sin(h.yaw)), Q, SC.setScalar(1)));
      });
      him.instanceMatrix.needsUpdate = true;
    });
  }

  // ---- 8. Espuma na beira do mar (linhas que vem e vao) ao longo da margem
  const shore = track.def.terrain?.ocean?.shore;
  if (shore) {
    const pos = [], idx = [], uv = [];
    let v = 0, acc = 0;
    for (let i = 1; i < shore.length - 1; i++) {
      const [x0, z0] = shore[i - 1], [x1, z1] = shore[i + 1], [x, z] = shore[i];
      let nx = -(z1 - z0), nz = x1 - x0; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const w = sea(x + nx * 4, z + nz * 4) ? 1 : -1; // normal apontando para o mar
      if (i > 1) acc += Math.hypot(x - shore[i - 1][0], z - shore[i - 1][1]);
      for (const o of [-1.5, 6]) pos.push(x + nx * w * o, -0.85, z + nz * w * o);
      uv.push(0, acc / 20, 1, acc / 20);
      if (v) idx.push(v - 2, v - 1, v, v - 1, v + 1, v);
      v += 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
    const c2 = cv.getContext('2d');
    for (let k = 0; k < 220; k++) { c2.fillStyle = `rgba(255,255,255,${0.4 + Math.random() * 0.6})`; c2.beginPath(); c2.arc(Math.random() * 64, Math.random() * 64, 1 + Math.random() * 3, 0, 7); c2.fill(); }
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const foam = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.8 }));
    foam.renderOrder = 1;
    group.add(foam);
    anims.push((t) => { tex.offset.x = (Math.sin(t * 0.8) * 0.25); tex.offset.y = t * 0.05; foam.material.opacity = 0.55 + 0.3 * Math.sin(t * 1.2); });
  }

  // ---- 9. Gaivotas voando em circulos sobre as praias
  {
    const zones = liv.gulls || [];
    const per = low ? 5 : 9;
    const gull = mergeGeometries([
      colored(new THREE.SphereGeometry(0.35, 6, 4).scale(1.6, 0.7, 0.7), 0xffffff),
      colored(box(0.5, 0.06, 2.6).translate(0, 0, 1.3).rotateX(-0.25), 0xeceff1),
      colored(box(0.5, 0.06, 2.6).translate(0, 0, -1.3).rotateX(0.25), 0xeceff1),
      colored(box(0.3, 0.07, 0.8).translate(0, 0, 2.4).rotateX(-0.25), 0x37474f),
      colored(box(0.3, 0.07, 0.8).translate(0, 0, -2.4).rotateX(0.25), 0x37474f),
    ]);
    const im = new THREE.InstancedMesh(gull, flatMat, Math.max(1, zones.length * per));
    im.frustumCulled = false;
    group.add(im);
    const birds = [];
    zones.forEach((zn) => { for (let k = 0; k < per; k++) { const p = atFrac(zn.from + rng() * (zn.to - zn.from), (rng() - 0.5) * 60); birds.push({ x: p.x, z: p.z, r: 10 + rng() * 25, h: 14 + rng() * 14, sp: 0.3 + rng() * 0.4, ph: rng() * 6.28 }); } });
    anims.push((t) => {
      birds.forEach((b, i) => {
        const a = t * b.sp + b.ph;
        E.set(Math.sin(t * 5 + b.ph) * 0.25, -(a + Math.PI / 2), -0.35); Q.setFromEuler(E);
        im.setMatrixAt(i, M4.compose(P.set(b.x + Math.cos(a) * b.r, b.h + Math.sin(t * 0.7 + b.ph) * 2, b.z + Math.sin(a) * b.r), Q, SC.setScalar(1)));
      });
      im.instanceMatrix.needsUpdate = true;
    });
  }

  // ---- 10. Pranchas de surfe fincadas, toalhas e redes de pesca secando (so cenario)
  {
    const boards = [], towels = [];
    for (const zn of liv.castles || []) {
      for (let k = 0; k < 8; k++) {
        const f = zn.from + rng() * (zn.to - zn.from), i = Math.floor(f * N) % N;
        const p = atFrac(f, HW[i] + 3 + rng() * 10);
        E.set((rng() - 0.5) * 0.3, rng() * 6.28, (rng() - 0.5) * 0.25); Q.setFromEuler(E);
        boards.push(M4.compose(P.set(p.x, p.y + 1.2, p.z), Q, SC.setScalar(1)).clone());
        const q = atFrac(f + 0.002, HW[i] - 2 - rng() * 12);
        E.set(0, rng() * 6.28, 0); Q.setFromEuler(E);
        towels.push(M4.compose(P.set(q.x, q.y + 0.04, q.z), Q, SC.setScalar(1)).clone());
      }
    }
    const bim = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.35, 2.6, 4, 8).scale(1, 1, 0.25), new THREE.MeshStandardMaterial({ roughness: 0.4 }), Math.max(1, boards.length));
    const tim = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.6, 3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), Math.max(1, towels.length));
    const pal = [0xff7043, 0x29b6f6, 0xffee58, 0xab47bc, 0x66bb6a, 0xffffff];
    const col = new THREE.Color();
    boards.forEach((m, i) => { bim.setMatrixAt(i, m); bim.setColorAt(i, col.setHex(pal[i % pal.length])); });
    towels.forEach((m, i) => { tim.setMatrixAt(i, m); tim.setColorAt(i, col.setHex(pal[(i * 3 + 1) % pal.length])); });
    bim.count = boards.length; tim.count = towels.length;
    group.add(bim, tim);

    // redes de pesca secando em varais de madeira na vila de pescadores
    const netCv = document.createElement('canvas'); netCv.width = netCv.height = 64;
    const ng = netCv.getContext('2d');
    ng.strokeStyle = 'rgba(220,210,185,0.85)'; ng.lineWidth = 2;
    for (let x = 0; x < 64; x += 8) { ng.beginPath(); ng.moveTo(x, 0); ng.lineTo(x + 64, 64); ng.stroke(); ng.beginPath(); ng.moveTo(x + 64, 0); ng.lineTo(x, 64); ng.stroke(); }
    const netTex = new THREE.CanvasTexture(netCv); netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping; netTex.repeat.set(3, 1.5);
    const netMat = new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, roughness: 0.9 });
    const postG = mergeGeometries([
      colored(cyl(0.08, 0.1, 2.4, 5).translate(-2.2, 1.2, 0), 0x6b4a2c),
      colored(cyl(0.08, 0.1, 2.4, 5).translate(2.2, 1.2, 0), 0x6b4a2c),
      colored(cyl(0.06, 0.06, 4.6, 5).rotateZ(Math.PI / 2).translate(0, 2.25, 0), 0x7c5836),
    ]);
    const netG = new THREE.PlaneGeometry(4.2, 1.8).translate(0, 1.3, 0);
    const racks = [];
    for (let k = 0; k < (low ? 3 : 6); k++) {
      const f = 0.815 + k * 0.011;
      const p = atFrac(f, (k % 2 ? 1 : -1) * 23);
      if (sea(p.x, p.z)) continue;
      E.set(0, -p.yaw + (rng() - 0.5) * 0.5, 0); Q.setFromEuler(E);
      racks.push(M4.compose(P.set(p.x, gy(p.x, p.z), p.z), Q, SC.setScalar(1)).clone());
    }
    if (racks.length) {
      const rp = new THREE.InstancedMesh(postG, flatMat, racks.length), rn = new THREE.InstancedMesh(netG, netMat, racks.length);
      racks.forEach((m, i) => { rp.setMatrixAt(i, m); rn.setMatrixAt(i, m); });
      group.add(rp, rn);
    }
  }
}

export function buildBoats(liv, group, anims, atFrac, rng) {
  // ---- 4. Veleiros e jet-ski no mar
  {
    const sail = mergeGeometries([
      colored(box(7, 1.3, 2.4).translate(0, 0.4, 0), 0xf5f5f5),
      colored(box(7.1, 0.3, 2.5).translate(0, -0.15, 0), 0x1f4e79),
      colored(cyl(0.1, 0.12, 9).translate(0.4, 5.4, 0), 0xdcdcdc),
      colored(tri([0.5, 1.4], [0.5, 9.6], [-3.2, 1.6]), 0xfffbf0),
      colored(tri([0.7, 1.4], [0.7, 8.6], [3.6, 1.5]), 0xe53935),
    ]);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, flatShading: true });
    const boats = (liv.boats || []).map((b) => { const p = atFrac(b.at, b.lat); const m = new THREE.Mesh(sail, mat); m.position.set(p.x, -0.6, p.z); group.add(m); return { m, x: p.x, z: p.z, ph: rng() * 6.28, r: 14 + rng() * 20 }; });
    const ski = new THREE.Mesh(mergeGeometries([colored(box(2.6, 0.6, 1.1).translate(0, 0.2, 0), 0xffd23a), colored(box(0.6, 0.9, 0.5).translate(-0.3, 0.9, 0), 0x263238)]), flatMat);
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.2).rotateX(-Math.PI / 2).translate(-7.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
    group.add(ski, wake);
    const sk = boats[0] || { x: 0, z: 0 };
    anims.push((t) => {
      for (const b of boats) {
        const a = t * 0.04 + b.ph;
        b.m.position.set(b.x + Math.cos(a) * b.r, -0.6 + Math.sin(t * 1.3 + b.ph) * 0.25, b.z + Math.sin(a) * b.r);
        b.m.rotation.set(Math.sin(t * 1.1 + b.ph) * 0.06, -a - Math.PI / 2, Math.sin(t * 0.9 + b.ph) * 0.08);
      }
      const a = t * 0.45;
      const x = sk.x + 60 + Math.cos(a) * 45, z = sk.z + Math.sin(a * 1.6) * 28;
      const yaw = Math.atan2(Math.cos(a * 1.6) * 28 * 1.6, -Math.sin(a) * 45);
      ski.position.set(x, -0.7 + Math.abs(Math.sin(t * 9)) * 0.3, z);
      ski.rotation.set(0, -yaw, Math.sin(t * 3) * 0.2);
      wake.position.set(x, -0.85, z);
      wake.rotation.y = -yaw;
    });
  }
}
