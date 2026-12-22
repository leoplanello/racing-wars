// Balada da Cidade Neon (def.club = {from, to, dj, roof}): galpao escuro por cima de um trecho da pista, com a pista de
// danca dos dois lados, milhares de pessoas pulando atras das grades, o DJ no palco na parte de fora da curva, telao,
// lasers, canhoes de luz e globo espelhado. Tudo so visual: a colisao e o muro da pista (grade na borda).
// Na camera de cima o teto some quando ha carro dentro; na camera de kart fica fechado (o carro entra no escuro).
// A multidao dança no shader (tempo uniforme + numero da instancia): nenhum trabalho por pessoa na CPU.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { colored } from './critters.js';
import { SKINS } from './people.js';
import { tileInstances } from './tiles.js';
import * as TX from './textures.js';

const BPM = 124;
const W = 26; // largura da pista de danca de cada lado
// roupas de balada: [camisa, calca, cabelo]
const LOOKS = [[0x16161c, 0x1a1a22, 0x111111], [0xff2bd6, 0x111114, 0x1d1712], [0x22e0ff, 0x18181f, 0x3a2414], [0xf4f4f4, 0x111111, 0x111111],
  [0x8a2be2, 0x222228, 0xd9b44a], [0xc8ff2e, 0x15151a, 0x1d1712], [0xd8392b, 0x111114, 0x2a1a10], [0x101010, 0x2a3f66, 0xe8d2a0]];

/** Pessoa barata para multidao (~70 triangulos): bracos para cima, eixo +X = frente. */
function dancerGeo(shirt, pants, hair, skin, armsUp) {
  const B = (w, h, d, x, y, z, c) => colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
  const arm = armsUp ? 1.75 : 1.3;
  return mergeGeometries([
    B(0.22, 0.85, 0.5, 0, 0.43, 0, pants),
    B(0.34, 0.75, 0.6, 0, 1.22, 0, shirt),
    B(0.17, 0.7, 0.17, 0.05, arm, 0.38, shirt), B(0.17, 0.7, 0.17, 0.05, arm, -0.38, shirt),
    colored(new THREE.IcosahedronGeometry(0.24, 0).translate(0.02, 1.84, 0), skin),
    B(0.36, 0.14, 0.4, -0.04, 2.02, 0, hair),
  ]);
}

export function buildClub(track, parent, { low = false } = {}) {
  const c = track.def.club;
  const { N, X, Z, NX, NZ, HW, ELEV, ds } = track;
  const L = track.length, vg = track.verge, roof = c.roof ?? 16;
  const edge = (k) => HW[k] + vg;
  const group = new THREE.Group();
  parent.add(group);
  const a = Math.floor(c.from * N), b = Math.ceil(c.to * N);
  const step = Math.max(1, Math.round(3 / ds));
  const ks = [];
  for (let i = a; i <= b; i += step) ks.push(((i % N) + N) % N);
  const at = (k, lat) => [X[k] + NX[k] * lat, Z[k] + NZ[k] * lat];
  const near = track.newNear();

  // faixa que acompanha a pista: linhas = amostras do trecho, colunas = deslocamentos laterais
  function ribbon(lats, yOf) {
    const cols = lats.length, pos = [], idx = [];
    ks.forEach((k, r) => lats.forEach((lat, q) => { const [x, z] = at(k, typeof lat === 'function' ? lat(k) : lat); pos.push(x, yOf(k, q), z); }));
    for (let r = 0; r < ks.length - 1; r++) for (let q = 0; q < cols - 1; q++) { const v = r * cols + q; idx.push(v, v + cols, v + 1, v + 1, v + cols, v + cols + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const beatU = { value: 0 };

  // ---- piso de LED da pista de danca (quadrados de 2 u que piscam no tempo da musica)
  const floorMat = new THREE.ShaderMaterial({
    uniforms: { uTime: beatU },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec2 cell = floor(vW.xz / 2.0); vec2 f = fract(vW.xz / 2.0);
        float beat = uTime * ${(BPM / 60).toFixed(4)};
        float r = h(cell); float on = step(0.55, fract(r * 7.0 + floor(beat) * 0.37));
        vec3 col = 0.5 + 0.5 * cos(6.2831 * (r + beat * 0.05 + vec3(0.0, 0.33, 0.67)));
        float edge = step(0.06, f.x) * step(0.06, f.y) * step(f.x, 0.94) * step(f.y, 0.94);
        gl_FragColor = vec4(col * (0.08 + on * 0.55 * (1.0 - fract(beat))) * edge + vec3(0.02), 1.0);
      }`,
  });
  for (const sg of [-1, 1]) {
    const g = ribbon([(k) => sg * (edge(k) + 0.3), (k) => sg * (edge(k) + W + 1.5)], (k) => ELEV[k] + 0.04);
    group.add(new THREE.Mesh(g, floorMat));
  }

  // ---- paredes do galpao, com fita de neon na altura dos olhos
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.95, side: THREE.DoubleSide });
  const stripMats = [new THREE.MeshBasicMaterial({ color: 0xff2bd6, toneMapped: false }), new THREE.MeshBasicMaterial({ color: 0x22e0ff, toneMapped: false })];
  for (const sg of [-1, 1]) {
    const lat = (k) => sg * (edge(k) + W + 1.5);
    group.add(new THREE.Mesh(ribbon([lat, lat], (k, q) => ELEV[k] + (q ? roof : 0)), wallMat));
    const lat2 = (k) => sg * (edge(k) + W + 1.35);
    group.add(new THREE.Mesh(ribbon([lat2, lat2], (k, q) => ELEV[k] + (q ? 4.4 : 4.0)), stripMats[sg > 0 ? 0 : 1]));
  }
  // fundos nas duas bocas (a pista entra pela porta)
  const ends = [];
  for (const k of [ks[0], ks[ks.length - 1]]) {
    const yaw = Math.atan2(track.TZ[k], track.TX[k]);
    for (const sg of [-1, 1]) {
      const l0 = edge(k) + 0.5, l1 = edge(k) + W + 1.5, mid = sg * (l0 + l1) / 2;
      const [x, z] = at(k, mid);
      ends.push(new THREE.BoxGeometry(0.8, roof, l1 - l0).rotateY(-yaw).translate(x, ELEV[k] + roof / 2, z));
    }
    const [x, z] = at(k, 0); // verga por cima da porta
    ends.push(new THREE.BoxGeometry(0.8, roof - 7, (edge(k) + 1) * 2).rotateY(-yaw).translate(x, ELEV[k] + 7 + (roof - 7) / 2, z));
  }
  group.add(new THREE.Mesh(mergeGeometries(ends), wallMat));
  // letreiro da porta, dos dois lados de cada boca
  const doorSign = new THREE.MeshBasicMaterial({ map: TX.neonTexture('NOX', '#ff2bd6'), toneMapped: false, side: THREE.DoubleSide });
  for (const k of [ks[0], ks[ks.length - 1]]) {
    const yaw = Math.atan2(track.TZ[k], track.TX[k]);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 5.2), doorSign);
    m.position.set(X[k], ELEV[k] + 10, Z[k]);
    m.rotation.y = -yaw + Math.PI / 2;
    group.add(m);
  }

  // ---- grades de contencao na borda da pista (onde fica o muro da simulacao)
  {
    const len = 2.4;
    const geo = mergeGeometries([
      new THREE.BoxGeometry(len, 0.08, 0.08).translate(0, 1.1, 0), new THREE.BoxGeometry(len, 0.08, 0.08).translate(0, 0.3, 0),
      ...[-1.1, -0.55, 0, 0.55, 1.1].map((x) => new THREE.BoxGeometry(0.05, 0.85, 0.05).translate(x, 0.7, 0)),
      new THREE.BoxGeometry(0.06, 0.06, 0.9).translate(-1.1, 0.03, 0), new THREE.BoxGeometry(0.06, 0.06, 0.9).translate(1.1, 0.03, 0),
    ]);
    const mats = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    for (let i = a; i < b; i += Math.max(1, Math.round(len / ds))) {
      const k = ((i % N) + N) % N, yaw = Math.atan2(track.TZ[k], track.TX[k]);
      for (const sg of [-1, 1]) {
        const [x, z] = at(k, sg * (edge(k) + 0.45));
        mats.push(m4.compose(new THREE.Vector3(x, ELEV[k], z), q.setFromAxisAngle(up, -yaw), one).clone());
      }
    }
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xb8bcc6, roughness: 0.4, metalness: 0.7 }), mats.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    group.add(im);
  }

  // ---- palco do DJ na parte de fora da curva
  const kd = ((Math.round(c.dj * N) % N) + N) % N;
  const kA = (kd - Math.round(10 / ds) + N) % N, kB = (kd + Math.round(10 / ds)) % N;
  const midX = (X[kA] + X[kB]) / 2 - X[kd], midZ = (Z[kA] + Z[kB]) / 2 - Z[kd];
  const sgOut = NX[kd] * midX + NZ[kd] * midZ > 0 ? -1 : 1; // o centro da curva fica do lado de dentro
  const stageLat = sgOut * (edge(kd) + 13);
  const [sx, sz] = at(kd, stageLat);
  const sy = ELEV[kd];
  const faceYaw = Math.atan2(-NZ[kd] * sgOut, -NX[kd] * sgOut); // +X do palco aponta para a pista
  const stage = new THREE.Group();
  stage.position.set(sx, sy, sz);
  stage.rotation.y = -faceYaw;
  group.add(stage);
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0c10, roughness: 0.7 });
  const silver = new THREE.MeshStandardMaterial({ color: 0x9aa0aa, roughness: 0.35, metalness: 0.8 });
  stage.add(new THREE.Mesh(new THREE.BoxGeometry(12, 2.6, 24).translate(0, 1.3, 0), black));
  stage.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.25, 24).translate(6.05, 2.4, 0), new THREE.MeshBasicMaterial({ color: 0x22e0ff, toneMapped: false })));
  stage.add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 6).translate(2.5, 3.2, 0), black)); // cabine
  const deckMat = new THREE.MeshBasicMaterial({ color: 0x35ff9a, toneMapped: false });
  for (const z of [-1.8, 1.8]) stage.add(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 16).translate(2.5, 3.84, z), deckMat));
  for (const z of [-10, 10]) { // caixas de som empilhadas
    stage.add(new THREE.Mesh(new THREE.BoxGeometry(3, 7, 3.4).translate(1, 6.1, z), black));
    for (const y of [4.2, 6.2, 8.2]) stage.add(new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.1, 14).rotateZ(Math.PI / 2).translate(2.55, y, z), silver));
  }
  // treliça por cima do palco
  stage.add(new THREE.Mesh(mergeGeometries([
    new THREE.BoxGeometry(0.5, 0.5, 26).translate(4, 12, 0), new THREE.BoxGeometry(0.5, 0.5, 26).translate(-4, 12, 0),
    new THREE.BoxGeometry(0.5, 10, 0.5).translate(4, 7, -12.5), new THREE.BoxGeometry(0.5, 10, 0.5).translate(4, 7, 12.5),
    new THREE.BoxGeometry(8, 0.5, 0.5).translate(0, 12, -12.5), new THREE.BoxGeometry(8, 0.5, 0.5).translate(0, 12, 12.5),
  ]), silver));
  // telao de LED atras do DJ: barras de equalizador e ondas de cor
  const ledMat = new THREE.ShaderMaterial({
    uniforms: { uTime: beatU },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime; varying vec2 vU;
      void main(){
        float beat = uTime * ${(BPM / 60).toFixed(4)};
        float bar = floor(vU.x * 24.0);
        float hgt = 0.25 + 0.7 * abs(sin(bar * 1.7 + floor(beat * 2.0) * 0.9)) * (1.0 - 0.5 * fract(beat));
        vec3 col = 0.5 + 0.5 * cos(6.2831 * (vU.x * 0.6 + beat * 0.08 + vec3(0.0, 0.33, 0.67)));
        float on = step(vU.y, hgt) * step(0.1, fract(vU.x * 24.0)) * step(0.15, fract(vU.y * 16.0));
        gl_FragColor = vec4(col * (on * 1.4 + 0.06), 1.0);
      }`,
    side: THREE.DoubleSide,
  });
  stage.add(new THREE.Mesh(new THREE.PlaneGeometry(20, 9).rotateY(Math.PI / 2).translate(-5.5, 7.6, 0), ledMat));
  // o DJ, com fone de ouvido, de frente para a pista
  const dj = new THREE.Mesh(mergeGeometries([
    dancerGeo(0x111114, 0x111114, 0x1d1712, SKINS[1], false),
    colored(new THREE.TorusGeometry(0.27, 0.05, 5, 12, Math.PI).rotateY(Math.PI / 2).translate(0, 1.86, 0), 0xdddddd),
  ]), new THREE.MeshLambertMaterial({ vertexColors: true }));
  dj.position.set(1.2, 2.6, 0);
  dj.scale.setScalar(1.25);
  stage.add(dj);

  // ---- multidao: grade com sorteio, fora da pista, do palco e de quem ja ocupa o lugar
  const spacing = low ? 3.4 : 2.3;
  const taken = new Map(), cell = spacing * 0.9;
  const key = (x, z) => Math.floor(x / cell) + ',' + Math.floor(z / cell);
  const crowdMats = LOOKS.map(() => []);
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3();
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const bar = { k0: ks[Math.floor(ks.length * 0.1)], k1: ks[Math.floor(ks.length * 0.3)], sg: -sgOut };
  for (let i = a; i <= b; i += Math.max(1, Math.round(spacing / ds))) {
    const k = ((i % N) + N) % N;
    for (const sg of [-1, 1]) {
      for (let lat = edge(k) + 1.3; lat < edge(k) + W; lat += spacing) {
        const l = sg * (lat + (rnd() - 0.5) * spacing * 0.7);
        const [x0, z0] = at(k, l);
        const x = x0 + (rnd() - 0.5) * spacing * 0.6, z = z0 + (rnd() - 0.5) * spacing * 0.6;
        if (Math.hypot(x - sx, z - sz) < 17) continue; // palco
        if (sg === bar.sg && i >= Math.min(bar.k0, bar.k1) && i <= Math.max(bar.k0, bar.k1) && lat > edge(k) + W - 4) continue; // balcao do bar
        const kk = key(x, z);
        if (taken.has(kk)) continue;
        track.nearest(x, z, -1, near);
        if (Math.abs(near.d) < HW[near.idx] + vg + 1.2) continue; // nunca dentro da pista (nem na curva de dentro)
        taken.set(kk, 1);
        // de frente para o palco quem esta perto dele; os outros, para a pista
        const dS = Math.hypot(x - sx, z - sz);
        const yaw = dS < 60 ? Math.atan2(sz - z, sx - x) : Math.atan2(-NZ[k] * sg, -NX[k] * sg);
        const v = Math.floor(rnd() * LOOKS.length);
        crowdMats[v].push(m4.compose(sc.set(x, ELEV[k], z), qq.setFromAxisAngle(up, -yaw + (rnd() - 0.5) * 0.8), sc.clone().setScalar(0.92 + rnd() * 0.18)).clone());
      }
    }
  }
  const crowdMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x9a9aa8 }); // sem luz: a pista de danca e escura, a roupa aparece pela propria cor
  crowdMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = beatU;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float ph = float(gl_InstanceID) * 0.6180339;
      float beat = uTime * ${(BPM / 60 * Math.PI * 2).toFixed(4)};
      float hop = max(0.0, sin(beat + fract(ph) * 1.2));
      transformed.y += hop * 0.38;
      if (position.y > 1.5) transformed.z += sin(beat * 0.5 + ph * 6.2831) * 0.28 * (position.y - 1.5);`);
  };
  crowdMat.customProgramCacheKey = () => 'clubCrowd';
  let crowdCount = 0;
  crowdMats.forEach((list, v) => {
    if (!list.length) return;
    const [shirt, pants, hair] = LOOKS[v];
    const im = new THREE.InstancedMesh(dancerGeo(shirt, pants, hair, SKINS[v % SKINS.length], v % 3 !== 2), crowdMat, list.length);
    im.userData.noCull = true; // o shader usa gl_InstanceID: a ordem nao pode mudar
    list.forEach((m, i) => im.setMatrixAt(i, m));
    crowdCount += list.length;
    group.add(im);
    tileInstances(group, im, 90, null, 0, 240); // tela dividida: cada camera de kart so desenha os setores perto dela
    im.removeFromParent();
  });

  // ---- balcao do bar (lado de dentro), com faixa de luz
  {
    const g = [];
    for (let i = Math.min(bar.k0, bar.k1); i < Math.max(bar.k0, bar.k1); i += step) {
      const k = ((i % N) + N) % N, yaw = Math.atan2(track.TZ[k], track.TX[k]);
      const [x, z] = at(k, bar.sg * (edge(k) + W - 1.5));
      g.push(new THREE.BoxGeometry(step * ds + 0.1, 1.2, 1.6).rotateY(-yaw).translate(x, ELEV[k] + 0.6, z));
    }
    if (g.length) group.add(new THREE.Mesh(mergeGeometries(g), black));
  }

  // ---- lasers saindo do palco e varrendo a pista de danca
  const lasers = [];
  const laserCols = [0x30ff60, 0xff2a3a, 0x30ff60, 0x22e0ff, 0xff2bd6, 0x30ff60, 0xff2a3a, 0x22e0ff, 0x30ff60, 0xffe12a];
  for (let i = 0; i < (low ? 6 : 10); i++) {
    const piv = new THREE.Object3D();
    const mtl = new THREE.MeshBasicMaterial({ color: laserCols[i], transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(110, 0.12, 0.12).translate(55, 0, 0), mtl);
    piv.add(beam);
    piv.position.set(sx, sy + 11.5, sz);
    group.add(piv);
    lasers.push({ piv, mtl, ph: i * 0.7 });
  }
  // ---- canhoes de luz: cones aditivos pendurados no teto que passeiam pela pista
  const spots = [];
  const spotGeo = new THREE.ConeGeometry(4.5, roof - 1, 18, 1, true).translate(0, -(roof - 1) / 2, 0);
  for (let i = 0; i < (low ? 5 : 10); i++) {
    const mtl = new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(i / 10, 1, 0.6), transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const m = new THREE.Mesh(spotGeo, mtl);
    group.add(m);
    spots.push({ m, f: i / (low ? 5 : 10), ph: i * 1.3 });
  }
  // ---- globo espelhado no meio da reta principal
  const kBall = ks[Math.floor(ks.length * 0.25)];
  const ballGeo = new THREE.IcosahedronGeometry(1.2, 2).toNonIndexed();
  { // espelhinhos: cada face com um reflexo diferente
    const n = ballGeo.getAttribute('position').count, col = new Float32Array(n * 3), tint = new THREE.Color();
    for (let f = 0; f < n; f += 3) {
      tint.setHSL(Math.random(), 0.6, 0.45 + Math.random() * 0.5);
      for (let v = 0; v < 3; v++) col.set([tint.r, tint.g, tint.b], (f + v) * 3);
    }
    ballGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const ball = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  ball.position.set(X[kBall], ELEV[kBall] + roof - 3.5, Z[kBall]);
  group.add(ball);

  // ---- teto (some com carro dentro na camera de cima) e o letreiro em cima dele
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x24262d, roughness: 0.9, transparent: true, opacity: 1, side: THREE.DoubleSide });
  const roofW = (k) => edge(k) + W + 2;
  const roofMesh = new THREE.Mesh(ribbon([(k) => -roofW(k), 0, (k) => roofW(k)], (k) => ELEV[k] + roof), roofMat);
  group.add(roofMesh);
  const signMat = new THREE.MeshBasicMaterial({ map: TX.neonTexture('NOX', '#ff2bd6'), toneMapped: false, transparent: true, depthWrite: false });
  const kSign = ks[Math.floor(ks.length * 0.15)];
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(40, 15).rotateX(-Math.PI / 2), signMat);
  sign.position.set(X[kSign], ELEV[kSign] + roof + 0.2, Z[kSign]);
  sign.rotation.y = -Math.atan2(track.TZ[kSign], track.TX[kSign]);
  group.add(sign);

  const s0 = c.from * L, s1 = c.to * L;
  let roofOp = 1, prevT = 0;
  const view = {
    group,
    crowdCount,
    occupied: false,
    update(t, cars) {
      const dt = prevT ? Math.min(0.1, Math.max(0, t - prevT)) : 0.016;
      prevT = t;
      beatU.value = t;
      let occ = false;
      for (const car of cars || []) if (car.alive && car.near && car.near.s > s0 - 28 && car.near.s < s1 + 28) { occ = true; break; }
      view.occupied = occ;
      const target = occ && !track.kartView ? 0.06 : 1;
      roofOp += (target - roofOp) * Math.min(1, dt * 6);
      roofMat.opacity = roofOp; roofMat.depthWrite = roofOp > 0.95;
      signMat.opacity = roofOp;
      roofMesh.visible = sign.visible = roofOp > 0.02;
      const beat = t * BPM / 60, ph = beat % 1;
      // a multidao ganha a cor das luzes, com um flash branco a cada 4 compassos
      const flash = Math.floor(beat) % 16 === 15 && ph < 0.25 ? 0.3 : 0;
      crowdMat.color.setHSL((beat * 0.02) % 1, 0.45, 0.5 + 0.18 * (1 - ph) + flash); // as luzes da pista tingem a roupa no tempo da musica
      dj.position.y = 2.6 + Math.max(0, Math.sin(beat * Math.PI * 2)) * 0.15;
      for (const l of lasers) {
        l.piv.rotation.set(0, -faceYaw + Math.sin(t * 0.7 + l.ph) * 1.3, -0.12 - 0.08 * Math.sin(t * 1.3 + l.ph));
        l.mtl.opacity = (Math.floor(beat * 2 + l.ph * 3) % 3 === 0 ? 0.15 : 0.85);
      }
      for (const s of spots) {
        const f = c.from + (c.to - c.from) * ((s.f + t * 0.02) % 1);
        const p = track.pointAt(f * L), lat = Math.sin(t * 0.6 + s.ph) * (edge(p.idx) + W * 0.6);
        s.m.position.set(p.x + p.nx * lat, ELEV[p.idx] + roof - 0.5, p.z + p.nz * lat);
        s.m.rotation.set(Math.sin(t * 0.9 + s.ph) * 0.35, 0, Math.cos(t * 0.7 + s.ph) * 0.35);
      }
      ball.rotation.y = t * 0.8;
    },
  };
  return view;
}
