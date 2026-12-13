// Fauna e pequenos detalhes vivos (so visuais, sem colisao): patos detalhados com filhotinhos em fila,
// libelulas, sapinhos em vitorias-regias, borboletas, píer de madeira, guarda-sois/estrelas-do-mar na praia
// e pinguins no lago congelado. Tudo procedural.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const WATER_Y = -1.1;

function colored(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const c = new THREE.Color(hex), n = g.getAttribute('position').count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}

const smoothMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 });
const flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
const wingMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide });

/**
 * Modelo detalhado de pato adulto (eixo +X = frente).
 * variant: 'mallard' (cabeca verde-esmeralda, colar branco, peito castanho, faixa azul na asa)
 *       ou 'mother' (plumagem creme/marrom suave, ideal como mae guiando filhotinhos).
 */
export function makeDuckModel(variant = 'mallard') {
  const mallard = variant === 'mallard';
  const bodyC = mallard ? 0x9c8b78 : 0xf4efe2;
  const breastC = mallard ? 0x6b3f28 : 0xe9e1ce;
  const wingC = mallard ? 0x766452 : 0xdfd5be;
  const accentC = mallard ? 0x2a5ea8 : 0xcabaa0;
  const headC = mallard ? 0x1b6344 : 0xf7f2e7;
  const tailC = mallard ? 0x3b3530 : 0xd8ccb2;
  const billC = mallard ? 0xe8a825 : 0xf29422;

  const g = new THREE.Group();
  // corpo: tronco alongado + peito arredondado + asas dobradas com detalhe + cauda arrebitada
  const bodyParts = [
    colored(new THREE.SphereGeometry(0.42, 12, 8).scale(1.42, 0.72, 0.88), bodyC),
    colored(new THREE.SphereGeometry(0.35, 10, 8).scale(0.95, 0.78, 0.84).translate(0.32, 0.05, 0), breastC),
    // asas dobradas nos dois lados
    colored(new THREE.SphereGeometry(0.32, 10, 6).scale(1.38, 0.52, 0.28).rotateZ(0.14).translate(-0.04, 0.1, 0.31), wingC),
    colored(new THREE.SphereGeometry(0.32, 10, 6).scale(1.38, 0.52, 0.28).rotateZ(0.14).translate(-0.04, 0.1, -0.31), wingC),
    // faixa colorida (especulo) na ponta das asas
    colored(new THREE.SphereGeometry(0.16, 8, 5).scale(1.45, 0.35, 0.18).rotateZ(0.14).translate(-0.18, 0.11, 0.36), accentC),
    colored(new THREE.SphereGeometry(0.16, 8, 5).scale(1.45, 0.35, 0.18).rotateZ(0.14).translate(-0.18, 0.11, -0.36), accentC),
    // cauda em leque levemente arrebitada (ponta apontando para tras/cima)
    colored(new THREE.ConeGeometry(0.18, 0.42, 7).rotateZ(Math.PI * 0.36).translate(-0.66, 0.14, 0), tailC),
    colored(new THREE.ConeGeometry(0.12, 0.28, 6).rotateZ(Math.PI * 0.28).translate(-0.62, 0.22, 0), tailC),
  ];
  g.add(new THREE.Mesh(mergeGeometries(bodyParts), smoothMat));

  // pescoco + cabeca em grupo proprio para balancar suavemente ao nadar
  const head = new THREE.Group();
  head.position.set(0.42, 0.18, 0);
  const headParts = [
    colored(new THREE.CylinderGeometry(0.14, 0.19, 0.32, 10).rotateZ(-0.22).translate(0.03, 0.12, 0), headC),
    ...(mallard ? [colored(new THREE.TorusGeometry(0.165, 0.035, 6, 12).rotateX(Math.PI / 2).translate(0.01, 0.04, 0), 0xf6f6f2)] : []),
    colored(new THREE.SphereGeometry(0.22, 12, 9).scale(1.08, 0.96, 0.92).translate(0.09, 0.32, 0), headC),
    // bico achatado e arredondado
    colored(new THREE.SphereGeometry(0.13, 10, 6).scale(1.65, 0.45, 0.85).translate(0.34, 0.28, 0), billC),
    colored(new THREE.SphereGeometry(0.06, 8, 5).scale(1.3, 0.35, 0.7).translate(0.46, 0.26, 0), 0xd47f16),
    // olhos escuros com pontinho de brilho branco nos dois lados
    colored(new THREE.SphereGeometry(0.042, 8, 6).translate(0.18, 0.37, 0.175), 0x111318),
    colored(new THREE.SphereGeometry(0.042, 8, 6).translate(0.18, 0.37, -0.175), 0x111318),
    colored(new THREE.SphereGeometry(0.015, 6, 4).translate(0.205, 0.39, 0.202), 0xffffff),
    colored(new THREE.SphereGeometry(0.015, 6, 4).translate(0.205, 0.39, -0.202), 0xffffff),
  ];
  head.add(new THREE.Mesh(mergeGeometries(headParts), smoothMat));
  g.add(head);
  g.userData.head = head;
  return g;
}

/** Filhotinho de pato amarelo fofinho (eixo +X = frente). */
export function makeDucklingModel() {
  const yellow = 0xffd84a, warm = 0xf4bf2a, bill = 0xf08520;
  const g = new THREE.Group();
  const parts = [
    colored(new THREE.SphereGeometry(0.22, 10, 7).scale(1.22, 0.86, 0.92), yellow),
    colored(new THREE.SphereGeometry(0.15, 10, 7).scale(1.05, 0.96, 0.94).translate(0.19, 0.2, 0), yellow),
    // asinhas minusculas
    colored(new THREE.SphereGeometry(0.1, 7, 5).scale(1.3, 0.5, 0.35).translate(-0.02, 0.04, 0.18), warm),
    colored(new THREE.SphereGeometry(0.1, 7, 5).scale(1.3, 0.5, 0.35).translate(-0.02, 0.04, -0.18), warm),
    // rabinho arrebitado (ponta para tras/cima)
    colored(new THREE.ConeGeometry(0.075, 0.17, 5).rotateZ(Math.PI * 0.35).translate(-0.26, 0.08, 0), warm),
    // biquinho
    colored(new THREE.SphereGeometry(0.065, 8, 5).scale(1.45, 0.5, 0.85).translate(0.34, 0.18, 0), bill),
    // olhos com brilho
    colored(new THREE.SphereGeometry(0.028, 7, 5).translate(0.26, 0.24, 0.115), 0x111318),
    colored(new THREE.SphereGeometry(0.028, 7, 5).translate(0.26, 0.24, -0.115), 0x111318),
    colored(new THREE.SphereGeometry(0.01, 5, 4).translate(0.278, 0.252, 0.132), 0xffffff),
    colored(new THREE.SphereGeometry(0.01, 5, 4).translate(0.278, 0.252, -0.132), 0xffffff),
  ];
  g.add(new THREE.Mesh(mergeGeometries(parts), smoothMat));
  return g;
}

/** Libelula pequena com 4 asas translucidas. */
function makeDragonfly(colorHex) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(mergeGeometries([
    colored(new THREE.CylinderGeometry(0.025, 0.015, 0.65, 5).rotateZ(Math.PI / 2), colorHex),
    colored(new THREE.SphereGeometry(0.06, 6, 5).translate(0.32, 0.01, 0), colorHex),
    colored(new THREE.SphereGeometry(0.032, 5, 4).translate(0.36, 0.03, 0.035), 0x111418),
    colored(new THREE.SphereGeometry(0.032, 5, 4).translate(0.36, 0.03, -0.035), 0x111418),
  ]), smoothMat);
  g.add(body);
  const wMat = new THREE.MeshBasicMaterial({ color: 0xdcf4ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const wG = new THREE.PlaneGeometry(0.14, 0.44).translate(0, 0.22, 0);
  const wl = new THREE.Group(), wr = new THREE.Group();
  const w1 = new THREE.Mesh(wG, wMat); w1.rotation.x = Math.PI / 2; w1.position.x = 0.14;
  const w2 = new THREE.Mesh(wG, wMat); w2.rotation.x = Math.PI / 2; w2.position.x = 0.0; w2.scale.set(0.85, 0.85, 1);
  wl.add(w1, w2);
  const w3 = w1.clone(); w3.scale.y = -1;
  const w4 = w2.clone(); w4.scale.y = -0.85;
  wr.add(w3, w4);
  g.add(wl, wr);
  g.userData = { wl, wr };
  return g;
}

/** Borboleta colorida com duas asas que batem. */
function makeButterfly(c1, c2) {
  const g = new THREE.Group();
  const wg = mergeGeometries([
    colored(new THREE.CircleGeometry(0.18, 6).translate(0.05, 0.14, 0), c1),
    colored(new THREE.CircleGeometry(0.13, 6).translate(-0.08, 0.1, 0), c2),
  ]);
  const wl = new THREE.Mesh(wg, wingMat), wr = new THREE.Mesh(wg, wingMat);
  wl.rotation.x = Math.PI / 2;
  wr.rotation.x = -Math.PI / 2;
  g.add(wl, wr);
  g.userData = { wl, wr };
  return g;
}

/** Sapinho verde para sentar nas vitorias-regias. */
function makeFrog() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(mergeGeometries([
    colored(new THREE.SphereGeometry(0.16, 8, 6).scale(1.15, 0.72, 0.95).translate(0, 0.1, 0), 0x4aa83b),
    colored(new THREE.SphereGeometry(0.11, 7, 5).scale(1.0, 0.7, 0.95).translate(0.12, 0.16, 0), 0x58ba46),
    colored(new THREE.SphereGeometry(0.042, 6, 4).translate(0.16, 0.24, 0.065), 0xf4f7dc),
    colored(new THREE.SphereGeometry(0.042, 6, 4).translate(0.16, 0.24, -0.065), 0xf4f7dc),
    colored(new THREE.SphereGeometry(0.022, 5, 4).translate(0.19, 0.25, 0.075), 0x111111),
    colored(new THREE.SphereGeometry(0.022, 5, 4).translate(0.19, 0.25, -0.075), 0x111111),
    colored(new THREE.SphereGeometry(0.08, 6, 4).scale(1.3, 0.55, 0.6).translate(-0.08, 0.06, 0.13), 0x3b8c2f),
    colored(new THREE.SphereGeometry(0.08, 6, 4).scale(1.3, 0.55, 0.6).translate(-0.08, 0.06, -0.13), 0x3b8c2f),
  ]), smoothMat));
  return g;
}

/** Pinguim simpatico para a Geleira. */
function makePenguin() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(mergeGeometries([
    colored(new THREE.SphereGeometry(0.32, 10, 7).scale(0.88, 1.45, 0.85).translate(0, 0.48, 0), 0x1d2330),
    colored(new THREE.SphereGeometry(0.27, 9, 7).scale(0.65, 1.25, 0.72).translate(0.12, 0.44, 0), 0xf4f7fb),
    colored(new THREE.SphereGeometry(0.21, 10, 7).translate(0.02, 0.98, 0), 0x1d2330),
    colored(new THREE.ConeGeometry(0.06, 0.2, 5).rotateZ(-Math.PI / 2).translate(0.24, 0.96, 0), 0xf29324),
    colored(new THREE.SphereGeometry(0.028, 6, 4).translate(0.16, 1.03, 0.11), 0xffffff),
    colored(new THREE.SphereGeometry(0.028, 6, 4).translate(0.16, 1.03, -0.11), 0xffffff),
    colored(new THREE.SphereGeometry(0.015, 5, 4).translate(0.18, 1.03, 0.125), 0x0e1015),
    colored(new THREE.SphereGeometry(0.015, 5, 4).translate(0.18, 1.03, -0.125), 0x0e1015),
    colored(new THREE.SphereGeometry(0.1, 6, 5).scale(0.55, 2.2, 0.28).rotateX(0.25).translate(0, 0.52, 0.29), 0x1d2330),
    colored(new THREE.SphereGeometry(0.1, 6, 5).scale(0.55, 2.2, 0.28).rotateX(-0.25).translate(0, 0.52, -0.29), 0x1d2330),
    colored(new THREE.BoxGeometry(0.22, 0.05, 0.12).translate(0.06, 0.03, 0.11), 0xf29324),
    colored(new THREE.BoxGeometry(0.22, 0.05, 0.12).translate(0.06, 0.03, -0.11), 0xf29324),
  ]), smoothMat));
  return g;
}

/**
 * Fauna e detalhes do rio da Ponte do Rio: familias de patos (mae + filhotinhos em fila),
 * libelulas, sapinhos nas vitorias-regias, borboletas e um pequeno pier junto ao barco.
 */
export function buildRiverWildlife({ group, anims, rng, br, side, EDGE, RIVER, TXs, TZs, ripple, padSpots, low }) {
  // ---- familias de patos nadando pelo rio (cada pato adulto guia 3 a 4 filhotinhos atras!)
  const families = [];
  const nDucks = low ? 3 : 5;
  for (let n = 0; n < nDucks; n++) {
    const isHero = n === 0;
    const mom = makeDuckModel(n % 2 === 0 ? 'mallard' : 'mother');
    mom.scale.setScalar(1.3);
    mom.userData.isDuck = true;
    mom.userData.duckIndex = n;
    group.add(mom);

    const nBabies = isHero ? 4 : 3;
    const babies = [];
    for (let k = 0; k < nBabies; k++) {
      const b = makeDucklingModel();
      b.scale.setScalar(0.95 + (k % 2) * 0.08);
      group.add(b);
      babies.push(b);
    }
    mom.userData.ducklings = babies;

    const u0 = isHero ? 0.42 : 0.15 + rng() * 0.7;
    const dir0 = isHero ? 1 : rng() < 0.5 ? -1 : 1;
    const lat0 = isHero
      ? -(EDGE(br[0]) + 7.5)
      : (rng() < 0.5 ? -1 : 1) * (EDGE(br[0]) + 5.5 + rng() * (RIVER - EDGE(br[0]) - 11.5));
    families.push({
      mom, babies, u: u0, dir: dir0, lat: lat0,
      sp: isHero ? 0.042 : 0.036 + rng() * 0.035,
      ph: rng() * 6.28, rip: rng(),
    });
  }

  anims.push((t, dt) => {
    for (const f of families) {
      f.u += f.dir * f.sp * dt * 0.6;
      if (f.u > 0.88) { f.u = 0.88; f.dir = -1; } else if (f.u < 0.12) { f.u = 0.12; f.dir = 1; }
      const evalAt = (uVal, latOff = 0) => {
        const clamped = Math.max(0.02, Math.min(0.98, uVal));
        const fi = clamped * (br.length - 1);
        const i0 = Math.floor(fi), i1 = Math.min(br.length - 1, i0 + 1), frac = fi - i0;
        const p0 = side(br[i0], f.lat + latOff), p1 = side(br[i1], f.lat + latOff);
        return {
          x: p0.x + (p1.x - p0.x) * frac,
          z: p0.z + (p1.z - p0.z) * frac,
          dx: TXs[br[i0]] * f.dir,
          dz: TZs[br[i0]] * f.dir,
        };
      };
      const sway = Math.sin(t * 0.55 + f.ph) * 1.1;
      const mp = evalAt(f.u, sway);
      f.mom.position.set(mp.x, WATER_Y + 0.14 + Math.sin(t * 2.4 + f.ph) * 0.035, mp.z);
      f.mom.rotation.set(0, -Math.atan2(mp.dz, mp.dx), Math.sin(t * 1.8 + f.ph) * 0.05);
      if (f.mom.userData.head) f.mom.userData.head.rotation.z = Math.sin(t * 3.2 + f.ph) * 0.08;
      f.rip -= dt;
      if (f.rip <= 0) { f.rip = 0.95 + rng() * 0.6; ripple(mp.x, WATER_Y, mp.z, 2.5, 1.5); }

      // filhotinhos nadam em fila logo atras da mae, balancando animados
      for (let k = 0; k < f.babies.length; k++) {
        const lagU = f.u - f.dir * (0.0068 + k * 0.0046);
        const bSway = sway + Math.sin(t * 2.4 + f.ph + k * 1.3) * 0.28;
        const bp = evalAt(lagU, bSway);
        const b = f.babies[k];
        b.position.set(bp.x, WATER_Y + 0.09 + Math.sin(t * 4.2 + f.ph + k * 1.1) * 0.025, bp.z);
        b.rotation.set(0, -Math.atan2(bp.dz, bp.dx) + Math.cos(t * 2.4 + f.ph + k * 1.3) * 0.12, Math.sin(t * 3.1 + k) * 0.06);
      }
    }
  });

  // ---- sapinhos sentados sobre algumas vitorias-regias
  if (padSpots?.length) {
    const frogs = [];
    for (let n = 0; n < Math.min(low ? 3 : 7, padSpots.length); n++) {
      const sp = padSpots[(n * 11 + 3) % padSpots.length];
      const fr = makeFrog();
      fr.position.set(sp.x, WATER_Y + 0.07, sp.z);
      fr.rotation.y = rng() * 6.28;
      fr.scale.setScalar(1.0 + rng() * 0.35);
      group.add(fr);
      frogs.push({ fr, y0: WATER_Y + 0.07, ph: rng() * 6.28, wait: 1.5 + rng() * 4 });
    }
    anims.push((t, dt) => {
      for (const f of frogs) {
        f.wait -= dt;
        if (f.wait < 0 && f.wait > -0.35) {
          const u = -f.wait / 0.35;
          f.fr.position.y = f.y0 + 4 * u * (1 - u) * 0.42;
        } else {
          f.fr.position.y = f.y0;
          if (f.wait <= -0.35) f.wait = 2.5 + rng() * 5;
        }
      }
    });
  }

  // ---- libelulas pairando sobre o rio
  const dfList = [];
  const dfColors = [0x26b4e8, 0x2fd6a6, 0x4580ff];
  for (let n = 0; n < (low ? 4 : 10); n++) {
    const i = br[Math.floor((0.15 + rng() * 0.7) * (br.length - 1))];
    const sg = rng() < 0.5 ? -1 : 1;
    const base = side(i, sg * (EDGE(i) + 4 + rng() * (RIVER - EDGE(i) - 8)));
    const df = makeDragonfly(dfColors[n % dfColors.length]);
    df.scale.setScalar(1.15);
    group.add(df);
    dfList.push({ df, x: base.x, z: base.z, y: WATER_Y + 0.9 + rng() * 1.1, r: 1.8 + rng() * 2.5, sp: 1.2 + rng() * 1.1, ph: rng() * 6.28 });
  }
  anims.push((t) => {
    for (const d of dfList) {
      const a = t * d.sp + d.ph;
      const nx = d.x + Math.cos(a) * d.r, nz = d.z + Math.sin(a * 1.3) * d.r * 0.7;
      const dx = -Math.sin(a) * d.r * d.sp, dz = Math.cos(a * 1.3) * d.r * 0.7 * d.sp * 1.3;
      d.df.position.set(nx, d.y + Math.sin(t * 4.5 + d.ph) * 0.16, nz);
      d.df.rotation.y = -Math.atan2(dz, dx);
      const fl = Math.sin(t * 42 + d.ph) * 0.32;
      d.df.userData.wl.rotation.x = fl;
      d.df.userData.wr.rotation.x = -fl;
    }
  });

  // ---- borboletas perto das margens do rio
  addButterflies({ group, anims, rng, low, spots: Array.from({ length: low ? 5 : 12 }, () => {
    const i = br[Math.floor(rng() * br.length)], sg = rng() < 0.5 ? -1 : 1;
    const p = side(i, sg * (RIVER + 3 + rng() * 14));
    return { x: p.x, y: 1.0 + rng() * 1.4, z: p.z };
  }) });

  // ---- pequeno pier de madeira junto ao barquinho (0.3 da ponte)
  {
    const i = br[Math.floor(br.length * 0.3)], sg = 1;
    const p = side(i, sg * (RIVER - 1.2));
    const pier = new THREE.Group();
    const parts = [];
    for (let k = 0; k < 6; k++) parts.push(colored(new THREE.BoxGeometry(0.55, 0.12, 3.0).translate(-1.4 + k * 0.62, 0.02, 0), k % 2 ? 0x8a5e36 : 0x7c532f));
    for (const [px, pz] of [[-1.5, -1.2], [-1.5, 1.2], [1.7, -1.2], [1.7, 1.2]]) {
      parts.push(colored(new THREE.CylinderGeometry(0.14, 0.16, 1.8, 6).translate(px, -0.55, pz), 0x5c3c20));
    }
    // poste com lampiao na ponta do pier
    parts.push(
      colored(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6).translate(1.7, 1.0, 1.2), 0x4d321a),
      colored(new THREE.BoxGeometry(0.28, 0.34, 0.28).translate(1.7, 2.1, 1.2), 0xffe49a),
    );
    pier.add(new THREE.Mesh(mergeGeometries(parts), flatMat));
    pier.position.set(p.x, WATER_Y + 0.55, p.z);
    pier.rotation.y = -Math.atan2(TZs[i], TXs[i]) + Math.PI / 2;
    group.add(pier);
  }
}

/** Borboletas coloridas esvoacando em volta de uma lista de pontos. */
export function addButterflies({ group, anims, rng, spots, low }) {
  const pals = [[0xffd43b, 0xff9a2e], [0xff7eb6, 0xffb8d9], [0x67c8ff, 0xa8e2ff], [0xfff6d6, 0xffdf7a]];
  const list = [];
  for (let n = 0; n < spots.length; n++) {
    const [c1, c2] = pals[n % pals.length];
    const b = makeButterfly(c1, c2);
    b.scale.setScalar(low ? 1.0 : 1.15);
    group.add(b);
    const s = spots[n];
    list.push({ b, x: s.x, y: s.y, z: s.z, r: 1.6 + rng() * 2.4, sp: 0.9 + rng() * 0.9, ph: rng() * 6.28 });
  }
  if (!list.length) return;
  anims.push((t) => {
    for (const d of list) {
      const a = t * d.sp + d.ph;
      const nx = d.x + Math.cos(a) * d.r, nz = d.z + Math.sin(a * 1.7) * d.r;
      const dx = -Math.sin(a) * d.r * d.sp, dz = Math.cos(a * 1.7) * d.r * d.sp * 1.7;
      d.b.position.set(nx, d.y + Math.sin(t * 3.1 + d.ph) * 0.45, nz);
      d.b.rotation.y = -Math.atan2(dz, dx);
      const fl = 0.25 + Math.abs(Math.sin(t * 14 + d.ph)) * 1.05;
      d.b.userData.wl.rotation.x = Math.PI / 2 - fl;
      d.b.userData.wr.rotation.x = -Math.PI / 2 + fl;
    }
  });
}

/**
 * Pequenos detalhes extras para Montanha (praia com guarda-sois, estrelas-do-mar, caranguejos),
 * Geleira (pinguins no lago congelado) e Fazenda (familia de patos no acude + borboletas).
 */
export function buildExtraBiomeDetails(track, { group, anims, rng, low, gy, side, EDGE, ripple }) {
  const kind = track.theme?.kind;
  const { N, X, Z, NX, NZ, SURFACE } = track;

  // ---- MONTANHA: guarda-sois coloridos, toalhas e estrelas-do-mar na praia
  if (kind === 'mountain') {
    const sandIdx = [];
    for (let i = 0; i < N; i += 6) if (SURFACE[i] === 8) sandIdx.push(i);
    if (sandIdx.length) {
      const umbColors = [0xe8483c, 0x2b8be6, 0xf5b82e, 0x2eb872, 0xe86ca8];
      for (let n = 0; n < (low ? 4 : 8); n++) {
        const i = sandIdx[Math.floor(((n + 0.5) / (low ? 4 : 8)) * sandIdx.length)];
        const lat = -(EDGE(i) + 6.5 + rng() * 4.5);
        const p = side(i, lat);
        const y = gy(p.x, p.z);
        if (y < -0.25 || y > 2.2) continue;
        const c1 = umbColors[n % umbColors.length];
        const umb = new THREE.Group();
        umb.add(new THREE.Mesh(mergeGeometries([
          colored(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 5).translate(0, 1.3, 0), 0xd8c8a8),
          colored(new THREE.ConeGeometry(1.7, 0.55, 8).translate(0, 2.55, 0), c1),
          colored(new THREE.ConeGeometry(1.72, 0.54, 4).rotateY(Math.PI / 4).translate(0, 2.56, 0), 0xf8f6f0),
          // toalha de praia ao lado
          colored(new THREE.BoxGeometry(1.1, 0.04, 1.9).translate(1.3, 0.03, 0.2), umbColors[(n + 2) % umbColors.length]),
        ]), flatMat));
        umb.position.set(p.x, y, p.z);
        umb.rotation.set((rng() - 0.5) * 0.14, rng() * 6.28, (rng() - 0.5) * 0.14);
        group.add(umb);
      }
      // estrelas-do-mar na areia molhada
      const starParts = [];
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        starParts.push(colored(new THREE.ConeGeometry(0.11, 0.35, 4).rotateZ(-Math.PI / 2).rotateY(a).translate(Math.cos(a) * 0.16, 0.04, -Math.sin(a) * 0.16), 0xf05a3c));
      }
      const starGeo = mergeGeometries(starParts);
      for (let n = 0; n < (low ? 6 : 14); n++) {
        const i = sandIdx[Math.floor(rng() * sandIdx.length)];
        const p = side(i, -(EDGE(i) + 9 + rng() * 5));
        const y = gy(p.x, p.z);
        if (y < -0.5 || y > 0.6) continue;
        const m = new THREE.Mesh(starGeo, flatMat);
        m.position.set(p.x, y + 0.02, p.z);
        m.rotation.y = rng() * 6.28;
        m.scale.setScalar(0.8 + rng() * 0.5);
        group.add(m);
      }
    }
  }

  // ---- GELEIRA: grupinhos de pinguins perto do lago congelado
  if (kind === 'snow') {
    const lakeIdx = [];
    for (let i = 0; i < N; i += 8) if (SURFACE[i] === 7 && track.ELEV[i] < 2) lakeIdx.push(i);
    const penguins = [];
    for (let g0 = 0; g0 < (low ? 3 : 6) && lakeIdx.length; g0++) {
      const i = lakeIdx[Math.floor(((g0 + 0.5) / (low ? 3 : 6)) * lakeIdx.length)];
      const sg = g0 % 2 === 0 ? 1 : -1;
      const base = side(i, sg * (EDGE(i) + 14 + rng() * 26));
      for (let k = 0; k < 3; k++) {
        const x = base.x + (rng() - 0.5) * 4.5, z = base.z + (rng() - 0.5) * 4.5;
        const y = Math.max(WATER_Y, gy(x, z));
        const pg = makePenguin();
        pg.position.set(x, y, z);
        const yaw0 = rng() * 6.28;
        pg.rotation.y = yaw0;
        pg.scale.setScalar(0.95 + rng() * 0.35);
        group.add(pg);
        penguins.push({ pg, yaw0, ph: rng() * 6.28 });
      }
    }
    if (penguins.length) {
      anims.push((t) => {
        for (const p of penguins) {
          p.pg.rotation.z = Math.sin(t * 3.6 + p.ph) * 0.08;
          p.pg.rotation.y = p.yaw0 + Math.sin(t * 0.9 + p.ph) * 0.25;
        }
      });
    }
  }

  // ---- FAZENDA: familia de patos nadando no acude + borboletas perto das lavouras
  if (kind === 'farm') {
    const pondPts = track.def.terrain?.rivers?.[0]?.points || [[40, 555]];
    const cx = pondPts.reduce((s, p) => s + p[0], 0) / pondPts.length;
    const cz = pondPts.reduce((s, p) => s + p[1], 0) / pondPts.length;
    const mom = makeDuckModel('mother');
    mom.scale.setScalar(1.3);
    mom.userData.isDuck = true;
    group.add(mom);
    const babies = [0, 1, 2].map(() => { const b = makeDucklingModel(); group.add(b); return b; });
    mom.userData.ducklings = babies;
    let ripT = 0.5;
    anims.push((t, dt) => {
      const a = t * 0.24;
      const rx = 16, rz = 11;
      const pos = (ang) => ({ x: cx + Math.cos(ang) * rx, z: cz + Math.sin(ang) * rz, dx: -Math.sin(ang) * rx, dz: Math.cos(ang) * rz });
      const mp = pos(a);
      mom.position.set(mp.x, WATER_Y + 0.14 + Math.sin(t * 2.4) * 0.03, mp.z);
      mom.rotation.set(0, -Math.atan2(mp.dz, mp.dx), Math.sin(t * 1.8) * 0.05);
      if (mom.userData.head) mom.userData.head.rotation.z = Math.sin(t * 3.2) * 0.08;
      ripT -= dt;
      if (ripT <= 0) { ripT = 1.1; ripple(mp.x, WATER_Y, mp.z, 2.4, 1.5); }
      babies.forEach((b, k) => {
        const bp = pos(a - 0.13 - k * 0.095);
        b.position.set(bp.x, WATER_Y + 0.09 + Math.sin(t * 4.2 + k) * 0.025, bp.z);
        b.rotation.set(0, -Math.atan2(bp.dz, bp.dx), Math.sin(t * 3 + k) * 0.06);
      });
    });

    const bSpots = [];
    for (let n = 0; n < (low ? 5 : 12); n++) {
      const i = Math.floor(rng() * N);
      const p = side(i, (rng() < 0.5 ? -1 : 1) * (EDGE(i) + 10 + rng() * 20));
      const y = gy(p.x, p.z);
      if (y > 0.2) bSpots.push({ x: p.x, y: y + 1.1 + rng() * 1.2, z: p.z });
    }
    addButterflies({ group, anims, rng, spots: bSpots, low });
  }
}
