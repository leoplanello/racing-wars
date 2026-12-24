// Aviao agricola da Farm Jump (biplano pulverizador). Feito em codigo, low-poly com cantos arredondados:
// fuselagem torneada, capo do motor, asas com pontas redondas e montantes, trem de pouso, piloto de touca,
// helice que gira com disco borrado e nuvem de pulverizacao em bolhas que ficam no ar atras dele.
// Eixos do modelo: +x = frente, y = cima, z = envergadura (mesmo referencial do modelo antigo em setpieces.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const YEL = 0xf2c230, YEL2 = 0xe0aa1c, RED = 0xc8352a, WHITE = 0xf3efe6, DARK = 0x33363d, METAL = 0x8d939c, TIRE = 0x222326;

function paint(geo, hex, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position, c = new THREE.Color(hex), c2 = new THREE.Color(), arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const h = fn ? fn(pos.getX(i), pos.getY(i), pos.getZ(i)) : null;
    (h == null ? c : c2.setHex(h)).toArray(arr, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

// tubo entre dois pontos
function rod(a, b, r, hex, s = 5) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
  const g = new THREE.CylinderGeometry(r, r, d.length(), s, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return paint(g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2), hex);
}

// painel com pontas arredondadas (asa, estabilizador): retangulo de corda `c` e envergadura `span`, espessura `th`.
// `tip`: pontas pintadas de vermelho numa capa um pouco mais grossa (a cor por vertice esticaria nos triangulos longos)
function panel(c, span, th, tipR, hex, tip) {
  if (tip) {
    const caps = [-1, 1].map((sd) => panel(c + 0.02, tip * 2, th + 0.025, tipR * 0.9, RED).translate(0, 0, sd * (span / 2 - tip + 0.005)));
    return mergeGeometries([panel(c, span, th, tipR, hex), ...caps.map((g, i) => clipZ(g, i ? 1 : -1, span / 2 - tip))]);
  }
  const s = new THREE.Shape(), hs = span / 2, hc = c / 2, r = Math.min(tipR, hc);
  s.moveTo(-hs + r, -hc); s.lineTo(hs - r, -hc); s.absarc(hs - r, -hc + r, r, -Math.PI / 2, 0);
  s.lineTo(hs, hc - r); s.absarc(hs - r, hc - r, r, 0, Math.PI / 2);
  s.lineTo(-hs + r, hc); s.absarc(-hs + r, hc - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-hs, -hc + r); s.absarc(-hs + r, -hc + r, r, Math.PI, Math.PI * 1.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: th * 0.45, bevelSize: th * 0.5, bevelSegments: 1, curveSegments: 4 });
  // shape no plano xy (x = envergadura, y = corda) -> envergadura em z, corda em x, espessura em y
  g.translate(0, 0, -th / 2).rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
  return paint(g, hex);
}

// achata para a linha z0 os vertices do lado de dentro (capa da ponta da asa sem a borda redonda de dentro)
function clipZ(g, sd, z0) {
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) if (pos.getZ(i) * sd < z0) pos.setZ(i, sd * z0);
  g.computeVertexNormals();
  return g;
}

function fuselage() {
  // perfil (raio, posicao ao longo de x): nariz no capo, barriga cheia na cabine e cone fino na cauda
  const prof = [[0.0, -3.25], [0.2, -3.2], [0.34, -2.4], [0.5, -1.2], [0.64, 0.0], [0.7, 1.0], [0.72, 1.7], [0.7, 2.25], [0.0, 2.25]];
  const g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), 10).rotateZ(-Math.PI / 2);
  // faixa vermelha lateral e barriga um pouco mais escura
  return paint(g, YEL, (x, y) => (y > 0.08 && y < 0.24 && x < 1.0 ? RED : y < -0.45 ? YEL2 : null));
}

/** Malhas do biplano. Devolve { group, prop } (prop gira em x). */
export function cropDusterModel(mat) {
  const parts = [fuselage()];
  // capo do motor (anel escuro com cilindros) e cubo vermelho da helice
  parts.push(paint(new THREE.CylinderGeometry(0.78, 0.74, 0.7, 12, 1).rotateZ(-Math.PI / 2).translate(2.45, 0, 0), DARK));
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    parts.push(paint(new THREE.CylinderGeometry(0.17, 0.17, 0.45, 5).rotateX(Math.PI / 2).rotateX(a).translate(2.5, Math.cos(a) * 0.72, Math.sin(a) * 0.72), METAL));
  }
  // asas: a de cima sobre a cabine, a de baixo na barriga, pontas vermelhas
  parts.push(panel(1.55, 10.2, 0.14, 0.55, YEL, 0.75).translate(0.55, 1.05, 0));
  parts.push(panel(1.4, 9.2, 0.13, 0.5, YEL2, 0.7).translate(0.4, -0.5, 0));
  // montantes entre as asas (dois pares em N) e montantes da cabane
  for (const sz of [-1, 1]) {
    parts.push(rod([0.95, -0.45, sz * 3.4], [0.95, 0.98, sz * 3.55], 0.05, DARK));
    parts.push(rod([-0.05, -0.45, sz * 3.4], [-0.05, 0.98, sz * 3.55], 0.05, DARK));
    parts.push(rod([0.95, -0.45, sz * 3.4], [-0.05, 0.98, sz * 3.55], 0.03, METAL));
    parts.push(rod([0.9, 0.55, sz * 0.45], [0.9, 1.0, sz * 0.6], 0.045, DARK));
    parts.push(rod([0.15, 0.55, sz * 0.45], [0.15, 1.0, sz * 0.6], 0.045, DARK));
    // trem de pouso em V e roda com calota
    parts.push(rod([1.45, -0.55, sz * 0.3], [1.15, -1.45, sz * 1.15], 0.06, DARK));
    parts.push(rod([0.55, -0.55, sz * 0.3], [1.15, -1.45, sz * 1.15], 0.06, DARK));
    parts.push(paint(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 10).rotateX(Math.PI / 2).translate(1.15, -1.5, sz * 1.25), TIRE));
    parts.push(paint(new THREE.CylinderGeometry(0.18, 0.18, 0.27, 8).rotateX(Math.PI / 2).translate(1.15, -1.5, sz * 1.25), RED));
  }
  // bequilha
  parts.push(rod([-2.9, -0.15, 0], [-3.05, -0.55, 0], 0.04, DARK));
  parts.push(paint(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 8).rotateX(Math.PI / 2).translate(-3.05, -0.6, 0), TIRE));
  // cauda: estabilizador redondo e leme vermelho com faixa branca
  parts.push(panel(0.95, 3.4, 0.08, 0.45, YEL).translate(-2.75, 0.12, 0));
  {
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.lineTo(1.15, 0); s.quadraticCurveTo(1.2, 1.25, 0.55, 1.45); s.quadraticCurveTo(0.05, 1.45, -0.05, 0.9); s.lineTo(0, 0);
    const fin = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 5 });
    parts.push(paint(fin.translate(0, 0, -0.035).translate(-3.3, 0.15, 0), RED, (x, y) => (y > 0.85 && y < 1.1 ? WHITE : null)));
  }
  // cabine aberta: borda escura, para-brisa, piloto (rosto, touca de couro, oculos)
  parts.push(paint(new THREE.TorusGeometry(0.42, 0.07, 4, 10).rotateX(Math.PI / 2).scale(1.35, 1, 1).translate(-0.45, 0.68, 0), DARK));
  parts.push(paint(new THREE.BoxGeometry(0.06, 0.32, 0.6).rotateZ(-0.5).translate(0.15, 0.85, 0), 0xbfe0f0));
  parts.push(paint(new THREE.SphereGeometry(0.26, 8, 6).translate(-0.5, 1.02, 0), 0xe0b089));
  parts.push(paint(new THREE.SphereGeometry(0.28, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateZ(0.35).translate(-0.55, 1.05, 0), 0x6b3f22));
  parts.push(paint(new THREE.BoxGeometry(0.1, 0.1, 0.44).translate(-0.27, 1.06, 0), 0x2a2a2a));
  // tanque do produto (corcova atras do motor) e barra de pulverizar sob o bordo de fuga da asa de baixo, com bicos
  parts.push(paint(new THREE.SphereGeometry(0.55, 8, 5).scale(1.4, 0.55, 0.85).translate(1.25, 0.62, 0), YEL2));
  parts.push(rod([-0.35, -0.75, -4.2], [-0.35, -0.75, 4.2], 0.05, METAL));
  for (let k = -4; k <= 4; k++) parts.push(rod([-0.35, -0.75, k], [-0.42, -0.92, k], 0.035, DARK, 4));
  parts.push(rod([0.3, -0.6, 0], [-0.35, -0.75, 0], 0.06, METAL));

  const body = new THREE.Mesh(mergeGeometries(parts), mat);
  body.castShadow = true;
  // helice: duas pas torcidas + disco borrado (so aparece girando)
  const prop = new THREE.Group();
  prop.position.set(2.85, 0, 0);
  const blades = [paint(new THREE.ConeGeometry(0.2, 0.45, 8).rotateZ(-Math.PI / 2).translate(0.2, 0, 0), RED)];
  for (const s of [-1, 1]) {
    const b = new THREE.BoxGeometry(0.06, 1.35, 0.24).translate(0, s * 0.72, 0).rotateY(s * 0.35);
    blades.push(paint(b, DARK, (x, y) => (Math.abs(y) > 1.25 ? YEL : null)));
  }
  const bm = new THREE.Mesh(mergeGeometries(blades), mat);
  bm.castShadow = true;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.45, 20).rotateY(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x6b6f78, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  disc.position.x = 0.03;
  prop.add(bm, disc);
  const group = new THREE.Group();
  group.add(body, prop);
  group.traverse((o) => { o.userData.noCull = true; });
  return { group, prop };
}

/**
 * Nuvem de pulverizacao: bolhas que saem dos bicos e ficam no ar (coordenadas do mundo), descem, abrem e somem.
 * `emit(t, dt, plane, on)` a cada quadro; as bolhas ja soltas continuam mesmo com o aviao escondido.
 */
export function sprayCloud(parent, n = 90) {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const mat = new THREE.MeshLambertMaterial({ color: 0xeaf4f2, emissive: 0x5a6a68, transparent: true, opacity: 0.2, depthWrite: false });
  const im = new THREE.InstancedMesh(geo, mat, n);
  im.frustumCulled = false; im.userData.noCull = true;
  const P = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3();
  for (let i = 0; i < n; i++) { P.push({ age: 9, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 1 }); im.setMatrixAt(i, M.makeScale(0, 0, 0)); }
  parent.add(im);
  let next = 0, acc = 0;
  const LIFE = 2.4;
  function emit(t, dt, plane, on) {
    if (on) {
      acc += dt * 34;
      plane.updateMatrixWorld();
      while (acc >= 1) {
        acc -= 1;
        const p = P[next]; next = (next + 1) % n;
        const z = (Math.random() * 2 - 1) * 4.2;
        V.set(-0.5, -1.0, z).applyMatrix4(plane.matrixWorld);
        p.x = V.x; p.y = V.y; p.z = V.z; p.age = 0; p.r = 0.6 + Math.random() * 0.6;
        // sai para tras do aviao bem devagar (o ar parado segura a nuvem) e desce
        V.set(-1, 0, 0).applyQuaternion(plane.quaternion);
        p.vx = V.x * 4 + (Math.random() - 0.5) * 1.5; p.vz = V.z * 4 + (Math.random() - 0.5) * 1.5; p.vy = -2.6 - Math.random();
      }
    }
    let live = 0;
    for (let i = 0; i < n; i++) {
      const p = P[i];
      if (p.age >= LIFE) { im.setMatrixAt(i, M.makeScale(0, 0, 0)); continue; }
      p.age += dt; live++;
      const k = Math.min(1, p.age / LIFE);
      p.vy *= 1 - dt * 0.9; p.vx *= 1 - dt * 0.6; p.vz *= 1 - dt * 0.6;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const s = p.r * (0.5 + k * 3.2) * (k > 0.7 ? 1 - (k - 0.7) / 0.3 * 0.85 : 1);
      M.compose(V.set(p.x, p.y, p.z), Q.identity(), S.set(s, s * 0.7, s));
      im.setMatrixAt(i, M);
    }
    im.visible = live > 0;
    im.instanceMatrix.needsUpdate = true;
  }
  return { mesh: im, emit };
}
