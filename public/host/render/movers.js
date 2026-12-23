// Visual das coisas que andam o tempo todo (sim/movers.js): manada, cowboys a cavalo, trem com trilhos e passagem de
// nível, pinguins, bolas de neve rolando, cães de trenó, renas. Uma InstancedMesh por modelo (poucas draw calls).
import * as THREE from 'three';
import { buildMovers, groundY } from '/sim/movers.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { colored, penguinGeo } from './critters.js';
import { personGeo, OUTFITS, SKINS } from './people.js';

const flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), SC = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

function horseGeo(coat = 0x7c4322, mane = 0x2a1a10) {
  return mergeGeometries([
    colored(new THREE.BoxGeometry(2.0, 0.85, 0.72).translate(0, 1.25, 0), coat),
    colored(new THREE.BoxGeometry(0.45, 0.95, 0.42).rotateZ(-0.45).translate(1.05, 1.75, 0), coat),
    colored(new THREE.BoxGeometry(0.7, 0.38, 0.36).rotateZ(0.2).translate(1.38, 2.1, 0), coat),
    colored(new THREE.BoxGeometry(0.5, 0.5, 0.12).rotateZ(-0.45).translate(0.95, 2.0, 0), mane),
    colored(new THREE.BoxGeometry(0.14, 0.8, 0.3).rotateZ(0.5).translate(-1.15, 1.25, 0), mane),
    ...[[-0.7, 0.24], [-0.7, -0.24], [0.7, 0.24], [0.7, -0.24]].map(([x, z]) => colored(new THREE.BoxGeometry(0.16, 0.9, 0.16).translate(x, 0.45, z), coat)),
  ]);
}
const COATS = [[0xf4efe6, 0xd8cdb8], [0x261710, 0x111111], [0xe6b86a, 0xfff4dc], [0x6e3218, 0x1a0f08], [0x1c1c20, 0x0a0a0c], [0xf7f4ee, 0xc8beb0], [0xb85c28, 0x2e180c], [0x4a2414, 0x111111]];

function riderGeo(v) {
  const [shirt, pants, hatC, hat] = OUTFITS.cowboy[v % 3];
  const person = personGeo(shirt, pants, hatC, hat, SKINS[v % SKINS.length], { style: 'cowboy', pose: { arm: [0.75, 0.12, 0.95], leg: [0.55, 0.5, 1.25] } });
  person.translate(-0.1, 1.15, 0); // sentado no lombo, pernas abertas dos lados e maos na redea
  // 1.1.2: braco estendido com o revolver para o lado da pista (+z) e rifle atravessado nas costas
  const arm = colored(new THREE.BoxGeometry(0.14, 0.14, 0.55).translate(-0.05, 2.62, 0.42), shirt);
  const gun = colored(new THREE.BoxGeometry(0.1, 0.1, 0.5).translate(-0.05, 2.66, 0.86), 0x26262a);
  const rifle = colored(new THREE.BoxGeometry(0.1, 0.1, 1.3).rotateX(0.8).translate(-0.32, 2.5, 0), 0x3a2a1c);
  return mergeGeometries([horseGeo(...COATS[(v * 3) % COATS.length]), person, arm, gun, rifle]);
}

function locoGeo() {
  return mergeGeometries([
    colored(new THREE.BoxGeometry(9.5, 0.5, 3.0).translate(0, 0.9, 0), 0x2a2a2e),                 // chassi
    colored(new THREE.CylinderGeometry(1.25, 1.25, 6.2, 14).rotateZ(Math.PI / 2).translate(1.1, 2.4, 0), 0x2b2f38), // caldeira
    colored(new THREE.CylinderGeometry(1.28, 1.28, 0.25, 14).rotateZ(Math.PI / 2).translate(4.2, 2.4, 0), 0xc9a23a), // aro de latao
    colored(new THREE.CylinderGeometry(0.42, 0.3, 1.6, 10).translate(3.3, 4.2, 0), 0x1b1b1f),         // chamine
    colored(new THREE.CylinderGeometry(0.7, 0.42, 0.5, 10).translate(3.3, 5.1, 0), 0x1b1b1f),
    colored(new THREE.SphereGeometry(0.5, 10, 6).translate(1.0, 3.75, 0), 0xc9a23a),                   // domo
    colored(new THREE.BoxGeometry(3.0, 3.2, 3.1).translate(-3.2, 2.9, 0), 0x8c2a22),                   // cabine
    colored(new THREE.BoxGeometry(3.4, 0.3, 3.5).translate(-3.2, 4.6, 0), 0x2a2a2e),
    colored(new THREE.BoxGeometry(1.6, 1.0, 3.2).translate(4.9, 0.9, 0).rotateZ(0), 0x8c2a22),          // limpa-trilhos
    colored(new THREE.BoxGeometry(0.3, 0.6, 0.6).translate(4.75, 2.6, 0), 0xfff2b0),                   // farol
    ...[-3, -0.8, 1.4, 3.4].flatMap((x) => [1.45, -1.45].map((z) => colored(new THREE.CylinderGeometry(0.75, 0.75, 0.25, 12).rotateX(Math.PI / 2).translate(x, 0.85, z), 0xa8332a))),
  ]);
}
function wagonGeo(color) {
  return mergeGeometries([
    colored(new THREE.BoxGeometry(8.6, 0.45, 2.9).translate(0, 0.9, 0), 0x2a2a2e),
    colored(new THREE.BoxGeometry(8.2, 2.6, 2.8).translate(0, 2.45, 0), color),
    colored(new THREE.BoxGeometry(8.6, 0.25, 3.1).translate(0, 3.85, 0), 0x3a2a20),
    ...[-2.8, 2.8].flatMap((x) => [1.45, -1.45].map((z) => colored(new THREE.CylinderGeometry(0.6, 0.6, 0.22, 10).rotateX(Math.PI / 2).translate(x, 0.75, z), 0x30302f))),
  ]);
}

function snowballGeo() { return colored(new THREE.IcosahedronGeometry(2.2, 1), 0xf4f8fc); }
function dogGeo() {
  return mergeGeometries([
    colored(new THREE.BoxGeometry(1.0, 0.42, 0.36).translate(0, 0.62, 0), 0x6d7480),
    colored(new THREE.BoxGeometry(0.5, 0.3, 0.32).translate(0.05, 0.55, 0), 0xf2f2f2),
    colored(new THREE.BoxGeometry(0.36, 0.34, 0.32).translate(0.6, 0.85, 0), 0x6d7480),
    colored(new THREE.BoxGeometry(0.22, 0.16, 0.2).translate(0.85, 0.78, 0), 0xf2f2f2),
    colored(new THREE.ConeGeometry(0.07, 0.16, 4).translate(0.58, 1.08, 0.1), 0x4a505a),
    colored(new THREE.ConeGeometry(0.07, 0.16, 4).translate(0.58, 1.08, -0.1), 0x4a505a),
    colored(new THREE.BoxGeometry(0.1, 0.1, 0.36).rotateZ(0.8).translate(-0.6, 0.85, 0), 0x6d7480),
    ...[[-0.38, 0.12], [-0.38, -0.12], [0.38, 0.12], [0.38, -0.12]].map(([x, z]) => colored(new THREE.BoxGeometry(0.1, 0.45, 0.1).translate(x, 0.22, z), 0x6d7480)),
  ]);
}
function sledGeo() {
  const [shirt, pants, hatC, hat] = OUTFITS.eskimo[0];
  const musher = personGeo(shirt, pants, hatC, hat, SKINS[1], { style: 'eskimo', pose: { arm: [0.95, 0.1, 0.55], leg: [0.15, 0.08, 0.3] } }).translate(-0.9, 0.35, 0); // segurando a alca do treno
  return mergeGeometries([
    colored(new THREE.BoxGeometry(2.2, 0.12, 0.9).translate(0, 0.35, 0), 0x8a5a2b),
    colored(new THREE.BoxGeometry(2.6, 0.08, 0.08).translate(0.1, 0.08, 0.42), 0x3a2a1c),
    colored(new THREE.BoxGeometry(2.6, 0.08, 0.08).translate(0.1, 0.08, -0.42), 0x3a2a1c),
    colored(new THREE.BoxGeometry(1.4, 0.5, 0.8).translate(0.3, 0.65, 0), 0xb33a2b), // carga
    musher,
  ]);
}
function deerGeo(color = 0x8a5a36, big = false) {
  const s = big ? 1.35 : 1;
  return mergeGeometries([
    colored(new THREE.BoxGeometry(1.5, 0.7, 0.55).translate(0, 1.15, 0), color),
    colored(new THREE.BoxGeometry(0.35, 0.8, 0.3).rotateZ(-0.5).translate(0.8, 1.55, 0), color),
    colored(new THREE.BoxGeometry(0.55, 0.3, 0.28).translate(1.1, 1.9, 0), color),
    colored(new THREE.BoxGeometry(0.06, 0.6, 0.06).rotateX(0.4).translate(0.95, 2.35, 0.18), 0xd8c8a8),
    colored(new THREE.BoxGeometry(0.06, 0.6, 0.06).rotateX(-0.4).translate(0.95, 2.35, -0.18), 0xd8c8a8),
    colored(new THREE.BoxGeometry(0.4, 0.06, 0.06).translate(0.95, 2.55, 0.3), 0xd8c8a8),
    colored(new THREE.BoxGeometry(0.4, 0.06, 0.06).translate(0.95, 2.55, -0.3), 0xd8c8a8),
    ...[[-0.55, 0.18], [-0.55, -0.18], [0.55, 0.18], [0.55, -0.18]].map(([x, z]) => colored(new THREE.BoxGeometry(0.12, 0.85, 0.12).translate(x, 0.42, z), color)),
  ]).scale(s, s, s);
}

/** Carro do transito da cidade (eixo +X = frente): sedan, taxi ou van, farois acesos e lanternas vermelhas. */
function trafficGeo(body, van = false, taxi = false) {
  const len = van ? 5.2 : 4.5, h = van ? 1.7 : 0.75;
  const parts = [
    colored(new THREE.BoxGeometry(len, h, 1.9).translate(0, 0.45 + h / 2, 0), body),
    colored(new THREE.BoxGeometry(van ? 3.6 : 2.3, 0.7, 1.7).translate(van ? -0.5 : -0.25, 0.45 + h + 0.35, 0), van ? body : 0x1a2230), // cabine/vidros
    colored(new THREE.BoxGeometry(0.06, 0.22, 0.5).translate(len / 2, 0.85, 0.6), 0xfff6c8), // farois
    colored(new THREE.BoxGeometry(0.06, 0.22, 0.5).translate(len / 2, 0.85, -0.6), 0xfff6c8),
    colored(new THREE.BoxGeometry(0.06, 0.2, 0.45).translate(-len / 2, 0.9, 0.65), 0xff2a2a), // lanternas
    colored(new THREE.BoxGeometry(0.06, 0.2, 0.45).translate(-len / 2, 0.9, -0.65), 0xff2a2a),
    ...[[1.4, 0.95], [1.4, -0.95], [-1.4, 0.95], [-1.4, -0.95]].map(([x, z]) => colored(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10).rotateX(Math.PI / 2).translate(x * (van ? 1.15 : 1), 0.42, z), 0x111114)),
  ];
  if (taxi) parts.push(colored(new THREE.BoxGeometry(0.5, 0.25, 0.9).translate(-0.3, 0.45 + h + 0.82, 0), 0xfff2a0));
  return mergeGeometries(parts);
}

// modelos por `kind`: geometria (ou lista de variantes), escala e animacao
const KINDS = {
  horse: { geos: () => COATS.map((c) => horseGeo(...c)), scale: 1.85, gait: 'gallop' },
  rider: { geos: () => [0, 1, 2].map(riderGeo), scale: 1.75, gait: 'gallop' },
  penguin: { geos: () => [penguinGeo()], scale: 1.4, gait: 'waddle' },
  snowball: { geos: () => [snowballGeo()], scale: 1, gait: 'roll', y: 2.0 },
  sled: { geos: () => [dogGeo(), sledGeo()], scale: 1.25, gait: 'trot', last: 1 }, // o ultimo da fila e o treno
  reindeer: { geos: () => [deerGeo(0x8a5a36), deerGeo(0x5a3a22, true)], scale: 1.3, gait: 'trot' },
  traffic: { geos: () => [trafficGeo(0xf2c21a, false, true), trafficGeo(0x15161a), trafficGeo(0xe8e8ec), trafficGeo(0x8a1c1c), trafficGeo(0x2a3f66, true), trafficGeo(0xf2c21a, false, true)], scale: 1, gait: 'rail' },
  train: { geos: () => [locoGeo(), wagonGeo(0x7a3a24), wagonGeo(0x3f5a3a), wagonGeo(0x8a6a3a)], scale: 1, gait: 'rail', first: 0 },
};

export function buildMoversView(track, parent) {
  const defs = track.def.movers || [];
  if (!defs.length) return null;
  const group = new THREE.Group();
  parent.add(group);
  const views = defs.map((d) => {
    const K = KINDS[d.kind] || KINDS.horse;
    const geos = K.geos();
    const n = d.count ?? 1;
    // variante de cada unidade
    const pick = (i) => {
      if (d.kind === 'train') return i === 0 ? 0 : 1 + (i % 3);
      if (K.last !== undefined) return i === n - 1 ? K.last : 0;
      return i % geos.length;
    };
    const counts = geos.map(() => 0);
    for (let i = 0; i < n; i++) counts[pick(i)]++;
    const ims = geos.map((g, v) => {
      const im = new THREE.InstancedMesh(g, flatMat, Math.max(1, counts[v]));
      im.count = counts[v];
      im.castShadow = true; im.receiveShadow = false; im.frustumCulled = false;
      group.add(im);
      return im;
    });
    const slot = [], fill = geos.map(() => 0);
    for (let i = 0; i < n; i++) { const v = pick(i); slot.push([v, fill[v]++]); }
    const view = { d, K, ims, slot, smokeT: 0 };
    if (d.kind === 'train') Object.assign(view, buildRails(track, group, d));
    return view;
  });

  function update(game, t, fx) {
    const gs = game?.hazards?.movers;
    if (!gs) return;
    for (let k = 0; k < views.length; k++) {
      const v = views[k], g = gs[k];
      if (!g) continue;
      for (const u of g.units) {
        const [vi, si] = v.slot[u.i];
        const im = v.ims[vi];
        let y = u.y, rx = 0, rz = 0;
        const ph = t * 9 + u.bob;
        if (v.K.gait === 'gallop') { y += Math.abs(Math.sin(ph)) * 0.45; rz = Math.sin(ph) * 0.08; }
        else if (v.K.gait === 'trot') y += Math.abs(Math.sin(ph * 1.2)) * 0.18;
        else if (v.K.gait === 'waddle') rx = Math.sin(ph * 0.8) * 0.18;
        else if (v.K.gait === 'roll') { y += v.K.y * u.size; rz = -(t * g.speed) / (2.2 * u.size); }
        E.set(rx, -u.h, rz, 'YXZ'); Q.setFromEuler(E);
        const s = u.hidden ? 0 : v.K.scale * (v.d.kind === 'train' ? 1 : u.size); // dentro do tunel: some
        im.setMatrixAt(si, M4.compose(P.set(u.x, y, u.z), Q, SC.set(s, s, s)));
      }
      for (const im of v.ims) im.instanceMatrix.needsUpdate = true;
      // cavalos e cowboys: nuvem de poeira atras dos cascos para destacar a manada de cima
      if ((v.d.kind === 'horse' || v.d.kind === 'rider') && fx) {
        v.smokeT -= 1 / 60;
        if (v.smokeT <= 0) {
          v.smokeT = v.d.kind === 'horse' ? 0.06 : 0.14;
          const pick = g.units[Math.floor(t * 23) % g.units.length];
          if (pick && !pick.hidden) fx.dust(pick.x - pick.dx * 1.8, pick.z - pick.dz * 1.8, [0.88, 0.68, 0.46], pick.y + 0.3);
        }
      }
      // trem: fumaca da chamine e luzes da passagem de nivel quando ele chega perto
      if (v.d.kind === 'train' && fx) {
        const head = g.units[0];
        v.smokeT -= 1 / 60;
        if (v.smokeT <= 0 && !head.hidden) { v.smokeT = 0.12; fx.smoke(head.x + head.dx * 3.3, head.z + head.dz * 3.3, 0.6, head.y + 5.2); }
        const near = v.crossings.some((c) => Math.hypot(c.x - head.x, c.z - head.z) < 150);
        const on = near && Math.floor(t * 3) % 2 === 0;
        for (const c of v.crossings) for (const [a, b] of c.lamps) { a.visible = near && on; b.visible = near && !on; }
      }
    }
  }
  return { group, update, views };
}

/** Trilhos do trem ao longo do caminho, dormentes e passagens de nivel onde os trilhos cruzam a pista. */
function buildRails(track, group, d) {
  // mesmo caminho do sim (aberto de tunel a tunel ou fechado), com a altura ja suavizada do leito
  const g = buildMovers({ ...track, def: { ...track.def, movers: [d] } })[0];
  const pts = [], ys = [];
  for (let i = 0; i < g.n; i++) { pts.push([g.X[i], g.Z[i]]); ys.push(g.Y[i]); }
  const near = {};
  const m = d.open ? pts.length - 1 : pts.length;
  const yAt = (x, z) => groundY(track, x, z, near);
  const ties = new THREE.InstancedMesh(colored(new THREE.BoxGeometry(0.5, 0.18, 3.6), 0x5a3f2a), flatMat, m);
  const rails = new THREE.InstancedMesh(colored(new THREE.BoxGeometry(1, 0.2, 0.16), 0x8c8f94), flatMat, m * 2);
  const ballast = new THREE.InstancedMesh(colored(new THREE.BoxGeometry(1, 1, 4.6).translate(0, -0.5, 0), 0x9a8468), flatMat, m); // aterro: o leito suavizado nunca fica no ar
  ties.receiveShadow = true; rails.receiveShadow = true; ballast.receiveShadow = true;
  const crossings = [];
  let inside = false;
  for (let i = 0; i < m; i++) {
    const [x, z] = pts[i], [x2, z2] = pts[d.open ? i + 1 : (i + 1) % m];
    const h = Math.atan2(z2 - z, x2 - x), len = Math.hypot(x2 - x, z2 - z);
    const y = ys[i] + 0.1;
    E.set(0, -h, 0); Q.setFromEuler(E);
    ties.setMatrixAt(i, M4.compose(P.set(x, y, z), Q, SC.set(1, 1, 1)));
    ballast.setMatrixAt(i, M4.compose(P.set((x + x2) / 2, y - 0.02, (z + z2) / 2), Q, SC.set(len + 0.05, Math.max(0.3, y - yAt(x, z) + 0.6), 1)));
    for (const sg of [1, -1]) {
      const ox = -Math.sin(h) * 1.15 * sg, oz = Math.cos(h) * 1.15 * sg;
      rails.setMatrixAt(i * 2 + (sg > 0 ? 0 : 1), M4.compose(P.set((x + x2) / 2 + ox, y + 0.18, (z + z2) / 2 + oz), Q, SC.set(len, 1, 1)));
    }
    track.nearest(x, z, -1, near);
    const on = Math.abs(near.d) <= track.HW[near.idx] + 1;
    if (on && !inside) crossings.push({ x, z, s: near.s, nx: near.nx, nz: near.nz, tx: near.tx, tz: near.tz, idx: near.idx });
    inside = on;
  }
  group.add(ties, rails, ballast);
  // caminho aberto: boca de tunel de pedra nas duas pontas (o trem sai de uma montanha e entra em outra)
  if (d.open) for (const [i, j] of [[0, 1], [pts.length - 1, pts.length - 2]]) {
    const [x, z] = pts[i], h = Math.atan2(z - pts[j][1], x - pts[j][0]);
    const parts = [colored(new THREE.BoxGeometry(0.4, 5.2, 4.6).translate(-0.6, 2.6, 0), 0x0d0806)]; // boca escura
    for (let q = 0; q <= 8; q++) {
      const ang = (q / 8) * Math.PI;
      parts.push(colored(new THREE.DodecahedronGeometry(1.6 + (q % 3) * 0.4, 0).translate(0, 0.4 + Math.sin(ang) * 5.4, Math.cos(ang) * 3.4), [0x8a4a2c, 0x9b5a34, 0x6e3820][q % 3]));
    }
    const portal = new THREE.Mesh(mergeGeometries(parts), flatMat);
    portal.position.set(x, ys[i], z); portal.rotation.y = -h; portal.castShadow = true;
    group.add(portal);
  }
  // passagem de nivel: cruz de santo andre com duas luzes vermelhas que piscam alternadas, nos dois lados da pista
  for (const c of crossings) {
    c.lamps = [];
    const hw = track.HW[c.idx] + track.verge + 2.5;
    for (const sg of [1, -1]) {
      const x = c.x + c.nx * hw * sg - c.tx * 4 * sg, z = c.z + c.nz * hw * sg - c.tz * 4 * sg, y = yAt(x, z);
      const post = new THREE.Group();
      post.add(new THREE.Mesh(mergeGeometries([
        colored(new THREE.CylinderGeometry(0.12, 0.14, 4.2, 6).translate(0, 2.1, 0), 0xe8e8e8),
        colored(new THREE.BoxGeometry(0.08, 0.35, 2.6).rotateX(0.75).translate(0, 4.0, 0), 0xf2f2f2),
        colored(new THREE.BoxGeometry(0.08, 0.35, 2.6).rotateX(-0.75).translate(0, 4.0, 0), 0xf2f2f2),
        colored(new THREE.BoxGeometry(0.2, 0.4, 1.4).translate(0, 3.0, 0), 0x1b1b1f),
      ]), flatMat));
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false });
      const la = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), lampMat); la.position.set(0.15, 3.0, 0.5);
      const lb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), lampMat); lb.position.set(0.15, 3.0, -0.5);
      post.add(la, lb);
      post.position.set(x, y, z);
      post.rotation.y = -Math.atan2(c.tz, c.tx);
      group.add(post);
      c.lamps.push([la, lb]);
    }
  }
  return { crossings };
}
