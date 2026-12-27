import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// Modelos procedurais: picape 4x4 "de brinquedo" e semaforo de largada.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { steelTexture, glowTexture, iceTexture } from './textures.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1, ...o });
const rbox = (w, h, d, r = 0.15) => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01));

const shared = {};
function mats() {
  if (shared.ready) return shared;
  shared.white = std(0xf3f5f9, { roughness: 0.45 });
  shared.dark = std(0x1b1d24, { roughness: 0.75 });
  shared.tire = std(0xffffff, { vertexColors: true, roughness: 0.7 });
  shared.glass = std(0xffffff, { vertexColors: true, roughness: 0.14, metalness: 0.22, envMap: shared.env ?? null, envMapIntensity: 0.9 });
  shared.hubMat = std(0xffd23a, { roughness: 0.4 });
  shared.trim = std(0x2a2d33, { roughness: 0.55, metalness: 0.35 }); // frisos, molduras e detalhes (no lugar das faixas brancas de brinquedo)
  shared.seat = std(0x3b2a20, { roughness: 0.8 });
  shared.chrome = std(0xe6ebf2, { roughness: 0.22, metalness: 0.75, envMap: shared.env ?? null, envMapIntensity: 1 });
  shared.head = std(0xfff4b8, { emissive: 0xfff0a0, emissiveIntensity: 1.3 });
  shared.tail = std(0xff2a2a, { emissive: 0xff1010, emissiveIntensity: 0.9 });
  shared.geo = {
    wheel: new THREE.CylinderGeometry(0.82, 0.82, 0.78, 18).rotateX(Math.PI / 2),
    rim: new THREE.CylinderGeometry(0.46, 0.46, 0.82, 14).rotateX(Math.PI / 2),
    hub: new THREE.CylinderGeometry(0.27, 0.27, 0.9, 12).rotateX(Math.PI / 2),
    lug: new THREE.BoxGeometry(0.22, 0.12, 0.8),
    chassis: rbox(4.5, 0.95, 2.3, 0.34),
    hood: rbox(1.7, 0.6, 2.1, 0.24),
    cabin: rbox(2.0, 1.05, 2.0, 0.34),
    roof: rbox(1.95, 0.2, 2.02, 0.09),
    glass: rbox(2.07, 0.52, 2.08, 0.16),
    under: new THREE.BoxGeometry(4.1, 0.35, 2.0),
    bumperF: rbox(0.4, 0.45, 2.6, 0.14),
    bumperR: rbox(0.36, 0.4, 2.5, 0.12),
    grille: new THREE.BoxGeometry(0.06, 0.38, 1.4),
    lamp: rbox(0.14, 0.32, 0.46, 0.05),
    arch: rbox(1.7, 0.22, 0.34, 0.08),
    bedWall: rbox(1.35, 0.5, 0.15, 0.05),
    tailgate: rbox(0.15, 0.5, 2.32, 0.05),
    bar: new THREE.CylinderGeometry(0.075, 0.075, 1, 8),
    stripe: new THREE.BoxGeometry(4.46, 0.13, 2.34),
  };
  const glass = shared.geo.glass;
  const blue = new THREE.Color(0x10214e), sky = new THREE.Color(0x64eaff);
  paint(glass, (x, y, z) => blue.clone().lerp(sky, Math.pow(y + 0.27, 2) * 3.4)
    .multiplyScalar(Math.abs(x + z * 0.43 - 0.12) < 0.18 ? 1.6 : 1));
  shared.geo.tire = tireGeometry(shared.geo);
  shared.ready = true;
  return shared;
}

function paint(geo, colorAt) {
  const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    colorAt(pos.getX(i), pos.getY(i), pos.getZ(i)).toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// Uma unica malha por roda, inclusive quando ela se solta. Pneu off-road (1.0.0): lateral arredondada (torno), cravos
// alternados na banda, aro grafite com raios, anel beadlock com parafusos e cubo escuro com porcas.
function tireGeometry(G) {
  const parts = [];
  const part = (geo, hex) => {
    const color = new THREE.Color(hex);
    parts.push(paint(geo.index ? geo.toNonIndexed() : geo, () => color));
  };
  const R = 0.82, W = 0.78;
  // perfil do pneu: do aro (r 0.5) subindo pela lateral abaulada ate a banda
  const side = [];
  for (let k = 0; k <= 10; k++) { const a = -Math.PI / 2 + (k / 10) * Math.PI; side.push(new THREE.Vector2(R - 0.1 + Math.cos(a) * 0.1, Math.sin(a) * (W / 2))); }
  const shape = [new THREE.Vector2(0.5, -W / 2 + 0.02), ...side, new THREE.Vector2(0.5, W / 2 - 0.02)];
  part(new THREE.LatheGeometry(shape, 28).rotateX(Math.PI / 2), 0x16171c);
  // cravos: blocos em duas fileiras desencontradas + ombro
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    for (const [z, w] of [[0.17, 0.3], [-0.17, 0.3]]) {
      const off = z > 0 ? 0 : Math.PI / 16;
      part(new THREE.BoxGeometry(0.2, 0.09, w).translate(0, R + 0.02, z).rotateZ(a + off), 0x1b1c22);
    }
    part(new THREE.BoxGeometry(0.16, 0.12, 0.08).translate(0, R - 0.08, (i % 2 ? 1 : -1) * (W / 2 + 0.01)).rotateZ(a), 0x1b1c22); // ombro
  }
  // aro: disco fundo grafite, anel beadlock com parafusos, 6 raios e cubo
  part(new THREE.CylinderGeometry(0.5, 0.5, W * 0.9, 20).rotateX(Math.PI / 2), 0x3a3d44);
  for (const sz of [1, -1]) {
    part(new THREE.TorusGeometry(0.47, 0.045, 6, 22).translate(0, 0, sz * W * 0.46), 0x9aa1ab);
    for (let i = 0; i < 12; i++) part(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 5).rotateX(Math.PI / 2).translate(0, 0.47, sz * (W * 0.46 + 0.03)).rotateZ((i / 12) * Math.PI * 2), 0xd8dde4);
    for (let i = 0; i < 6; i++) part(new THREE.BoxGeometry(0.1, 0.4, 0.06).translate(0, 0.24, sz * W * 0.43).rotateZ((i / 6) * Math.PI * 2), 0x50545c);
    part(new THREE.CylinderGeometry(0.15, 0.17, 0.1, 12).rotateX(Math.PI / 2).translate(0, 0, sz * W * 0.45), 0x26282d);
    for (let i = 0; i < 5; i++) part(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 6).rotateX(Math.PI / 2).translate(0, 0.1, sz * W * 0.49).rotateZ((i / 5) * Math.PI * 2), 0xb8bec6);
  }
  return mergeGeometries(parts.map((q) => { q.deleteAttribute('uv'); return q; }));
}

function makeTire() {
  const m = mats(), tire = new THREE.Mesh(m.geo.tire, m.tire);
  tire.castShadow = true;
  return tire;
}

export function buildWheel() {
  const g = new THREE.Group();
  g.add(makeTire());
  return g;
}

// Agrupa apenas as pecas rigidas. Rodas, nitro e itens continuam independentes.
function batchBody(group) {
  const batches = new Map();
  for (const mesh of [...group.children]) {
    if (!mesh.isMesh) continue;
    let batch = batches.get(mesh.material);
    if (!batch) batches.set(mesh.material, batch = { parts: [], cast: false });
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    mesh.updateMatrix();
    batch.parts.push(geo.applyMatrix4(mesh.matrix));
    batch.cast ||= mesh.castShadow;
    group.remove(mesh);
  }
  for (const [material, batch] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(batch.parts), material);
    mesh.castShadow = batch.cast;
    group.add(mesh);
  }
}

/** Vidro: azul escuro embaixo e ceu em cima, com uma faixa de brilho na diagonal. */
function tintGlass(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox, lo = new THREE.Color(0x10214e), hi = new THREE.Color(0x58c8f0);
  return paint(g, (x, y, z) => lo.clone().lerp(hi, ((y - min.y) / (max.y - min.y)) ** 2 * 0.8).multiplyScalar(Math.abs(x + z * 0.43 - 0.12) < 0.18 ? 1.5 : 1));
}

/** Reflexo do ambiente (cubemap de scene.js) so nos materiais do carro: pintura, vidro e metal. */
export function setCarEnv(tex) { shared.env = tex; }

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const tube = (r, len, axis = 'y') => {
  const c = new THREE.CylinderGeometry(r, r, len, 8);
  return axis === 'x' ? c.rotateZ(Math.PI / 2) : axis === 'z' ? c.rotateX(Math.PI / 2) : c;
};
/** Bloco com o topo encolhido (cabine inclinada): `fx`/`bx` recuam a frente e a traseira do teto, `z` estreita os lados. */
function wedge(w, h, d, fx, bx, z) {
  const g = new RoundedBoxGeometry(w, h, d, 2, 0.12), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / h + 0.5, x = p.getX(i);
    p.setX(i, x - k * (x > 0 ? fx : -bx) * Math.min(1, Math.abs(x) * 2 / w));
    p.setZ(i, p.getZ(i) * (1 - k * z));
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Carrocerias. Todas ocupam o mesmo casco da simulacao (rodas e tamanho iguais); muda so a silhueta, para cada piloto
 * se achar na tela. Devolvem a altura do teto, onde os poderes sao montados.
 */
const BODIES = {
  pickup({ add, m, G, body }) {
    add(G.chassis, body, 0, 1.3, 0);
    add(G.stripe, m.trim, 0, 1.0, 0, false);
    add(G.hood, body, 1.45, 1.95, 0);
    add(wedge(2.15, 1.2, 2.05, 0.45, 0.12, 0.12), m.glass, -0.45, 2.3, 0);
    add(rbox(1.62, 0.2, 1.86, 0.09), body, -0.6, 2.93, 0);
    for (const z of [0.93, -0.93]) add(rbox(0.16, 1.0, 0.14, 0.05), body, -0.95, 2.35, z, false);
    // barra de farois no teto, santantonio e estepe na cacamba
    add(box(0.3, 0.2, 1.5), m.dark, -0.05, 3.12, 0, false);
    for (const z of [-0.55, -0.18, 0.18, 0.55]) add(box(0.1, 0.16, 0.26), m.head, 0.13, 3.14, z, false);
    for (const z of [1.02, -1.02]) add(rbox(0.95, 0.42, 0.16, 0.06), body, -1.95, 1.95, z);
    add(box(0.95, 0.06, 1.9), m.dark, -1.95, 1.8, 0, false);
    add(new THREE.TorusGeometry(0.42, 0.2, 8, 14).rotateX(Math.PI / 2), m.dark, -1.95, 1.98, 0);
    add(tube(0.07, 1.9, 'z'), m.chrome, -1.62, 2.72, 0, false);
    for (const z of [0.9, -0.9]) add(tube(0.07, 0.95), m.chrome, -1.62, 2.28, z, false);
    add(G.tailgate, body, -2.4, 1.9, 0);
    return 3.02;
  },
  muscle({ add, m, G, body }) {
    add(rbox(4.75, 0.85, 2.3, 0.32), body, 0, 1.3, 0);
    add(G.stripe, m.trim, 0, 0.98, 0, false);
    add(wedge(2.3, 0.45, 2.1, 0.3, 0, 0.1), body, 1.3, 1.85, 0);
    add(wedge(2.5, 0.95, 1.95, 0.75, 0.95, 0.18), m.glass, -0.6, 2.12, 0);
    add(rbox(1.15, 0.16, 1.6, 0.07), body, -0.72, 2.6, 0);
    add(wedge(1.2, 0.35, 2.1, 0, 0.1, 0.06), body, -1.95, 1.82, 0);
    // motor com compressor saindo do capo e escapes laterais
    add(rbox(0.85, 0.42, 0.8, 0.08), m.chrome, 1.25, 2.24, 0);
    add(rbox(0.5, 0.26, 0.95, 0.08), m.dark, 1.35, 2.55, 0);
    add(box(0.06, 0.14, 0.75), m.tail, 1.6, 2.56, 0, false);
    for (const z of [1.2, -1.2]) {
      add(tube(0.11, 1.5, 'x'), m.chrome, -0.1, 0.92, z, false);
      add(box(0.45, 0.5, 0.1), body, -2.4, 2.22, z * 0.8, false);
    }
    add(rbox(0.6, 0.12, 2.35, 0.05), body, -2.42, 2.48, 0);
    return 2.7;
  },
  buggy({ add, m, body }) {
    add(rbox(4.1, 0.5, 1.7, 0.2), body, 0, 1.15, 0);
    add(wedge(1.7, 0.75, 1.55, 0.95, 0, 0.3), body, 1.35, 1.65, 0);
    add(rbox(1.5, 0.6, 1.75, 0.2), body, -1.6, 1.6, 0);
    add(rbox(1.7, 0.35, 1.5, 0.1), m.dark, -0.2, 1.5, 0, false);
    for (const z of [0.38, -0.38]) { // bancos
      add(rbox(0.6, 0.2, 0.55, 0.08), m.seat, -0.25, 1.78, z, false);
      add(rbox(0.2, 0.8, 0.55, 0.08), m.seat, -0.62, 2.1, z, false);
    }
    // gaiola: arcos e travessas
    for (const z of [0.85, -0.85]) {
      const front = tube(0.085, 1.65).rotateZ(0.5); add(front, m.chrome, 0.42, 2.25, z);
      add(tube(0.085, 1.5), m.chrome, -0.95, 2.25, z);
      add(tube(0.085, 1.0, 'x'), m.chrome, -0.45, 2.96, z);
      add(tube(0.085, 1.65).rotateZ(-0.62), m.chrome, -1.4, 2.32, z);
    }
    for (const [x, y] of [[0.03, 2.96], [-0.95, 2.96], [0.8, 1.6]]) add(tube(0.085, 1.75, 'z'), m.chrome, x, y, 0);
    add(rbox(0.95, 0.09, 1.6, 0.04), body, -0.47, 3.0, 0);
    // motor exposto, escapes para cima e faroletes redondos
    add(rbox(0.8, 0.55, 1.0, 0.08), m.dark, -1.75, 2.1, 0);
    for (const z of [0.3, -0.3]) add(tube(0.12, 0.8).rotateZ(0.5), m.chrome, -2.25, 2.4, z);
    for (const z of [0.5, -0.5]) add(new THREE.CylinderGeometry(0.24, 0.24, 0.2, 12).rotateZ(Math.PI / 2), m.head, 0.95, 2.2, z, false);
    return 3.05;
  },
  van({ add, m, G, body }) {
    add(rbox(4.6, 1.0, 2.35, 0.34), body, 0, 1.35, 0);
    add(G.stripe, m.trim, 0, 1.0, 0, false);
    add(wedge(4.1, 1.35, 2.2, 0.75, 0.1, 0.1), body, -0.25, 2.35, 0);
    // vidros por fora da cabine: para-brisa, laterais e traseiro
    add(box(0.08, 0.72, 1.75).rotateZ(0.5), m.glass, 1.52, 2.5, 0, false);
    for (const z of [1.05, -1.05]) {
      for (const [x, w] of [[0.75, 0.8], [-0.35, 1.0], [-1.5, 0.95]]) add(box(w, 0.55, 0.08).rotateX(-Math.sign(z) * 0.1), m.glass, x, 2.52, z, false);
      add(box(3.9, 0.14, 0.05), m.trim, -0.2, 2.02, z * 1.09, false);
    }
    add(box(0.08, 0.5, 1.5), m.glass, -2.27, 2.55, 0, false);
    // bagageiro com prancha
    for (const x of [0.4, -1.3]) add(tube(0.06, 1.9, 'z'), m.chrome, x, 3.1, 0, false);
    for (const z of [0.88, -0.88]) add(tube(0.06, 2.5, 'x'), m.chrome, -0.45, 3.14, z, false);
    for (const z of [0.55, -0.55]) add(rbox(2.6, 0.08, 0.42, 0.04), z > 0 ? m.white : m.hubMat, -0.45, 3.2, z, false);
    return 3.1;
  },
  sport({ add, m, G, body }) {
    add(rbox(4.8, 0.7, 2.38, 0.28), body, 0, 1.18, 0);
    add(G.stripe, m.trim, 0, 0.9, 0, false);
    add(wedge(2.5, 0.42, 2.2, 1.0, 0, 0.08), body, 1.25, 1.66, 0);
    add(wedge(2.35, 0.84, 1.88, 0.85, 0.9, 0.18), m.glass, -0.35, 1.96, 0);
    add(rbox(1.15, 0.14, 1.56, 0.06), body, -0.42, 2.4, 0);
    add(wedge(1.3, 0.3, 2.15, 0, 0.35, 0.06), body, -1.85, 1.65, 0);
    // entradas de ar laterais, difusor e aerofolio alto
    for (const z of [1.14, -1.14]) {
      add(box(0.95, 0.26, 0.14), m.dark, -0.8, 1.32, z, false);
      add(box(0.42, 0.62, 0.09), body, -2.35, 2.08, z * 0.78, false);
    }
    add(rbox(0.55, 0.1, 2.42, 0.04), body, -2.42, 2.38, 0);
    add(box(0.35, 0.18, 1.8), m.dark, -2.42, 0.95, 0, false);
    return 2.52;
  },
  jeep({ add, m, G, body }) {
    add(rbox(4.45, 0.92, 2.28, 0.2), body, 0, 1.42, 0);
    add(G.stripe, m.trim, 0, 1.08, 0, false);
    add(rbox(1.75, 0.42, 2.05, 0.12), body, 1.35, 2.04, 0);
    add(rbox(2.35, 1.15, 2.02, 0.14), m.glass, -0.7, 2.46, 0);
    add(rbox(2.38, 0.2, 2.08, 0.08), body, -0.7, 3.06, 0);
    for (const z of [0.96, -0.96]) {
      add(rbox(0.16, 1.1, 0.14, 0.04), body, 0.35, 2.48, z, false);
      add(rbox(0.16, 1.1, 0.14, 0.04), body, -1.75, 2.48, z, false);
      add(rbox(1.1, 0.22, 0.28, 0.06), m.dark, 1.45, 1.45, z * 1.14, false);
      add(rbox(1.1, 0.22, 0.28, 0.06), m.dark, -1.45, 1.45, z * 1.14, false);
    }
    // estepe na tampa traseira e barra de LED no teto
    add(new THREE.TorusGeometry(0.46, 0.22, 8, 14).rotateY(Math.PI / 2), m.dark, -2.45, 1.82, 0);
    add(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10).rotateZ(Math.PI / 2), m.hubMat, -2.45, 1.82, 0, false);
    add(box(0.24, 0.18, 1.65), m.dark, 0.32, 3.22, 0, false);
    add(box(0.08, 0.12, 1.5), m.head, 0.45, 3.22, 0, false);
    return 3.22;
  },
  formula({ add, m, body }) {
    add(rbox(4.6, 0.56, 1.25, 0.18), body, 0.05, 1.15, 0);
    add(wedge(2.2, 0.48, 0.95, 1.3, 0, 0.2), body, 1.65, 1.34, 0);
    // sidepods laterais e santantonio/airbox
    for (const z of [0.85, -0.85]) add(rbox(2.15, 0.54, 0.62, 0.14), body, -0.35, 1.18, z);
    add(rbox(1.1, 0.36, 0.72, 0.12), m.dark, -0.15, 1.56, 0, false);
    add(wedge(1.35, 0.78, 0.62, 0.35, 0.85, 0.12), body, -0.95, 1.86, 0);
    // capacete do piloto + asa dianteira e traseira
    add(new THREE.SphereGeometry(0.34, 10, 8), m.white, -0.12, 1.92, 0, false);
    add(box(0.24, 0.14, 0.44), m.glass, 0.1, 1.96, 0, false);
    add(rbox(0.55, 0.12, 2.35, 0.04), body, 2.55, 0.92, 0);
    for (const z of [0.82, -0.82]) add(box(0.45, 0.95, 0.09), body, -2.25, 1.95, z, false);
    add(rbox(0.55, 0.12, 2.2, 0.04), body, -2.32, 2.42, 0);
    return 2.48;
  },
  monster({ add, m, G, body }) {
    add(rbox(4.55, 1.05, 2.38, 0.28), body, 0, 1.72, 0);
    add(G.stripe, m.trim, 0, 1.38, 0, false);
    add(wedge(1.9, 0.55, 2.18, 0.2, 0, 0.1), body, 1.4, 2.4, 0);
    add(wedge(2.1, 1.05, 2.02, 0.4, 0.18, 0.12), m.glass, -0.35, 2.74, 0);
    add(rbox(1.65, 0.22, 1.9, 0.08), body, -0.45, 3.3, 0);
    // molas/suspensao elevada + escapes verticais + santantonio duplo
    for (const x of [1.45, -1.45]) for (const z of [0.78, -0.78]) add(tube(0.11, 0.95), m.tail, x, 1.08, z, false);
    for (const z of [0.85, -0.85]) add(tube(0.1, 1.5), m.chrome, -1.55, 2.8, z);
    add(tube(0.08, 1.85, 'z'), m.chrome, -1.55, 3.22, 0, false);
    for (const z of [-0.55, 0, 0.55]) add(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 10).rotateZ(Math.PI / 2), m.head, 0.22, 3.5, z, false);
    return 3.45;
  },
};
export const BODY_KINDS = Object.keys(BODIES);

/** Carcaca queimada numa malha so (pintura por instancia), para as que ficam na pista: ver Cars.syncHulks. */
export function hulkGeometry(kind) {
  return mergeGeometries(buildTruck('#888888', kind).panels.map(({ geometry }) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', geometry.attributes.position);
    g.setAttribute('normal', geometry.attributes.normal);
    return g;
  }));
}

/** Carro com uma das carrocerias. Frente = +x. Retorna {group, wheels:[{pivot,tire,front}], setSteer, spin}. */
export function buildTruck(hex, kind = 'pickup') {
  const m = mats(), G = m.geo;
  const body = std(hex, { roughness: 0.3, metalness: 0.4, emissive: hex, emissiveIntensity: 0.05, envMap: shared.env ?? null, envMapIntensity: 0.75 }); // pintura metalica
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, cast = true) => {
    if (mat === m.glass) geo = tintGlass(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    g.add(mesh);
    return mesh;
  };
  add(G.under, m.dark, 0, 0.85, 0, false);
  const roof = BODIES[kind]({ add, m, G, body });
  // comum a todas: para-choques, grade, farois e lanternas
  add(G.bumperF, m.chrome, 2.4, 1.0, 0);
  add(G.bumperR, m.chrome, -2.4, 1.0, 0);
  const nose = kind === 'buggy' ? 1.42 : 1.6;
  add(G.grille, m.dark, 2.33, nose, 0, false);
  add(box(0.5, 0.12, 2.0), m.dark, 2.55, 0.62, 0, false);
  for (const z of [0.82, -0.82]) {
    add(G.lamp, m.head, 2.33, nose, z, false);
    add(G.lamp, m.tail, -2.36, 1.5, z, false);
  }
  // detalhes de carro de verdade: frisos de porta, soleira, placa, para-barros, escape, ganchos de reboque e antena
  if (kind !== 'buggy') for (const z of [1.17, -1.17]) {
    add(box(0.04, 0.62, 0.03), m.trim, kind === 'van' ? 0.35 : 0.15, 1.55, z, false); // linha da porta
    add(box(0.04, 0.62, 0.03), m.trim, kind === 'van' ? -1.1 : -1.05, 1.55, z, false);
    add(box(0.34, 0.06, 0.04), m.chrome, -0.3, 1.72, z * 1.005, false); // macaneta
  }
  for (const z of [1.16, -1.16]) add(box(2.0, 0.16, 0.12), m.trim, 0, 0.92, z, false); // soleira
  add(box(0.04, 0.32, 0.72), m.white, -2.6, 1.15, 0, false); // placa
  add(box(0.03, 0.06, 0.6), m.dark, -2.625, 1.18, 0, false);
  for (const z of [0.95, -0.95]) add(box(0.06, 0.5, 0.42), m.dark, -1.05, 0.72, z, false); // para-barros atras da roda dianteira... e traseira
  for (const z of [0.95, -0.95]) add(box(0.06, 0.5, 0.42), m.dark, -2.3, 0.72, z, false);
  add(tube(0.09, 0.5, 'x'), m.chrome, -2.62, 0.82, 0.62, false); // ponteira do escape
  for (const z of [0.6, -0.6]) add(new THREE.TorusGeometry(0.1, 0.035, 5, 10).rotateY(Math.PI / 2), m.tail, 2.66, 0.75, z, false); // ganchos de reboque
  add(tube(0.015, 0.8), m.dark, -1.2, roof - 0.1, 1.0, false); // antena
  // para-choque de impulsao na frente (tubos)
  add(tube(0.07, 2.2, 'z'), m.trim, 2.72, 1.25, 0, false);
  for (const z of [0.55, -0.55]) add(tube(0.07, 0.7), m.trim, 2.72, 1.0, z, false);
  // caixas de roda
  const wheels = [];
  for (const [x, z] of [[1.6, 1.38], [1.6, -1.38], [-1.6, 1.38], [-1.6, -1.38]]) {
    add(G.arch, m.dark, x, 1.72, z > 0 ? 1.19 : -1.19, false);
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.82, z);
    const tire = makeTire();
    pivot.add(tire);
    g.add(pivot);
    wheels.push({ pivot, tire, front: x > 0 });
  }
  if (kind !== 'buggy') for (const sign of [-1, 1]) add(G.lamp, body, 0.55, 2.15, sign * 1.2, false); // retrovisores
  batchBody(g);
  const panels = g.children.filter(o => o.isMesh);
  // chama do nitro
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3.4, 8).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffa726 }));
  flame.position.set(-4.3, 1.2, 0);
  flame.visible = false;
  g.add(flame);

  // ---- poderes montados no carro (aparecem ao coletar e somem ao usar) ----
  const items = {};
  const holder = (name) => {
    const grp = new THREE.Group();
    // Um piloto usa no máximo um item. Os demais ficam fora da atualização de matrizes.
    grp.updateMatrixWorld = function(force) {
      if (this.visible) THREE.Group.prototype.updateMatrixWorld.call(this, force);
    };
    grp.position.y = roof - 3.02; // os poderes foram modelados para o teto da picape
    grp.visible = false; g.add(grp); items[name] = grp; return grp;
  };
  const metal = std(0x8a93a6, { roughness: 0.3, metalness: 0.8 });
  const glowBlue = new THREE.MeshStandardMaterial({ color: 0x1f6bff, emissive: 0x2a8cff, emissiveIntensity: 1.6, transparent: true, opacity: 0.8, roughness: 0.2 });

  // missil armado no teto
  {
    const grp = holder('missile');
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 0.6), m.dark);
    rail.position.set(-0.45, 3.2, 0);
    const mis = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 2.2, 10).rotateZ(Math.PI / 2), m.white);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.7, 10).rotateZ(-Math.PI / 2), std(0xd61f2c));
    nose.position.x = 1.45;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.25, 10).rotateZ(Math.PI / 2), std(0xd61f2c));
    band.position.x = 0.3;
    for (const a of [0, Math.PI / 2]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.9), std(0xd61f2c));
      fin.position.x = -1.0;
      fin.rotation.x = a;
      mis.add(fin);
    }
    mis.add(body, nose, band);
    mis.position.set(-0.45, 3.55, 0);
    mis.rotation.z = 0.08;
    grp.add(rail, mis);
  }
  // nitro: turbina atras + aerofolio grande
  {
    const grp = holder('nitro');
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.8, 1.3, 14).rotateZ(Math.PI / 2), metal);
    noz.position.set(-3.1, 1.75, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.09, 8, 18).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x35d6ff, emissive: 0x35d6ff, emissiveIntensity: 1.8 }));
    ring.position.set(-3.76, 1.75, 0);
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.52, 14).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff9a2a }));
    core.position.set(-3.74, 1.75, 0);
    const wing = new THREE.Mesh(rbox(1.1, 0.14, 3.0, 0.05), body);
    wing.position.set(-2.55, 3.35, 0);
    grp.add(noz, ring, core, wing);
    for (const z of [1.5, -1.5]) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.08), m.white);
      plate.position.set(-2.55, 3.45, z);
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 0.14), m.dark);
      strut.position.set(-2.4, 2.9, z * 0.7);
      grp.add(plate, strut);
    }
  }
  // magnetico: cubo azul flutuando em cima
  const cube = new THREE.Group();
  {
    const grp = holder('whomp');
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), glowBlue);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.25, 1.25, 1.25)), new THREE.LineBasicMaterial({ color: 0xbfe6ff }));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('90,170,255'), transparent: true, depthWrite: false, opacity: 0.9 }));
    glow.scale.setScalar(4.2);
    cube.add(box, edges);
    cube.position.set(-0.45, 4.5, 0);
    glow.position.set(-0.45, 4.5, 0);
    grp.add(cube, glow);
  }
  // canhao de gelo no teto: base, cano apontando para a frente e para cima, boca azul brilhante
  {
    const grp = holder('ice');
    const icy = new THREE.MeshStandardMaterial({ color: 0x9fdcff, emissive: 0x3aa8ff, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.2 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 0.4, 14), metal);
    base.position.set(-0.45, 3.1, 0);
    const pivot = new THREE.Group();
    pivot.position.set(-0.45, 3.5, 0);
    pivot.rotation.z = 0.7; // cano levantado, apontando para a frente (+x)
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.5, 2.1, 14).rotateZ(-Math.PI / 2), m.dark);
    barrel.position.x = 0.9;
    const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.1, 8, 16).rotateY(Math.PI / 2), icy);
    muzzle.position.x = 1.98;
    const tip = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), icy);
    tip.position.x = 1.75;
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.9, 12).rotateX(Math.PI / 2), icy);
    tank.position.set(-0.2, 0.6, 0);
    pivot.add(barrel, muzzle, tip, tank);
    grp.add(base, pivot);
  }
  // mina no teto (mesmo modelo da mina solta na pista)
  {
    const grp = holder('mine');
    const mine = buildMine();
    mine.scale.setScalar(0.62);
    mine.position.set(-0.45, 3.3, 0);
    grp.add(mine);
  }
  // garra no teto: base giratoria, lanca hidraulica, carretel de cabo e a garra de tres dedos apontada para a frente
  let clawHead = null;
  {
    const grp = holder('claw');
    const steel = std(0xd3d8e0, { roughness: 0.32, metalness: 0.5 });
    const yellow = std(0xf2b705, { roughness: 0.45, metalness: 0.3 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.85, 0.32, 16), m.dark);
    base.position.set(-0.45, 3.12, 0);
    const turret = new THREE.Mesh(rbox(1.2, 0.5, 1.0, 0.12), yellow);
    turret.position.set(-0.45, 3.5, 0);
    // carretel atras, com cabo enrolado e abas laterais
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 16).rotateX(Math.PI / 2), m.dark);
    drum.position.set(-1.45, 3.55, 0);
    for (let i = -3; i <= 3; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.05, 6, 16), steel);
      coil.position.set(-1.45, 3.55, i * 0.11);
      grp.add(coil);
    }
    for (const z of [0.5, -0.5]) {
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.08, 18).rotateX(Math.PI / 2), yellow);
      flange.position.set(-1.45, 3.55, z);
      grp.add(flange);
    }
    // lanca em dois trechos (braco + antebraco) com pistao hidraulico
    const arm = new THREE.Mesh(rbox(1.5, 0.32, 0.42, 0.08), yellow);
    arm.position.set(0.1, 4.05, 0); arm.rotation.z = 0.55;
    const fore = new THREE.Mesh(rbox(1.1, 0.26, 0.36, 0.07), yellow);
    fore.position.set(1.0, 4.42, 0); fore.rotation.z = -0.12;
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.75, 8), steel);
    piston.position.set(0.3, 4.0, 0.3); piston.rotation.z = -0.57;
    const pistonBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.45, 8), m.dark);
    pistonBody.position.set(0.1, 3.75, 0.3); pistonBody.rotation.z = -0.57;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.55, 6).rotateZ(Math.PI / 2 + 0.14), std(0x9aa1ab, { roughness: 0.4, metalness: 0.5 }));
    cable.position.set(-0.2, 4.17, 0);
    clawHead = buildClawHead();
    clawHead.position.set(1.65, 4.32, 0);
    clawHead.scale.setScalar(0.95);
    grp.add(base, turret, drum, arm, fore, piston, pistonBody, cable, clawHead);
  }
  // oleo: tambor deitado no teto, pingando para tras
  {
    const grp = holder('oil');
    const black = std(0x15161c, { roughness: 0.25, metalness: 0.4 }), yel = std(0xffc21a);
    const drum = new THREE.Mesh(tube(0.72, 1.7, 'x'), black);
    drum.position.set(-0.55, 3.75, 0);
    grp.add(drum);
    for (const x of [-1.2, 0.1]) {
      const hoop = new THREE.Mesh(tube(0.77, 0.16, 'x'), yel);
      hoop.position.set(x, 3.75, 0);
      grp.add(hoop);
    }
    const spout = new THREE.Mesh(tube(0.2, 0.7, 'x'), metal);
    spout.position.set(-1.7, 3.5, 0);
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8).scale(1, 1.3, 1), black);
    drop.position.set(-2.05, 3.2, 0);
    const rack = new THREE.Mesh(box(1.5, 0.16, 1.2), m.dark);
    rack.position.set(-0.55, 3.08, 0);
    grp.add(spout, drop, rack);
  }
  // arminha de laser no teto: suporte, corpo com aletas de dissipacao, cano com aneis que pulsam, lente e celula de energia
  const laserGlow = [];
  {
    const grp = holder('laser');
    const gun = new THREE.MeshStandardMaterial({ color: 0x3b4150, roughness: 0.35, metalness: 0.5 });
    const trim = std(0xe8ecf2, { roughness: 0.3, metalness: 0.6 });
    const energy = () => new THREE.MeshStandardMaterial({ color: 0xff4fd8, emissive: 0xe02cff, emissiveIntensity: 2.2, roughness: 0.2, toneMapped: false });
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.3, 14), m.dark);
    mount.position.set(-0.45, 3.1, 0);
    const yoke = new THREE.Mesh(rbox(0.5, 0.6, 1.0, 0.08), gun);
    yoke.position.set(-0.45, 3.5, 0);
    const body = new THREE.Mesh(rbox(1.9, 0.72, 0.78, 0.16), gun);
    body.position.set(-0.3, 3.98, 0);
    const stripe = new THREE.Mesh(rbox(1.92, 0.12, 0.8, 0.04), trim);
    stripe.position.set(-0.3, 4.12, 0);
    grp.add(mount, yoke, body, stripe);
    for (let i = 0; i < 5; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 1.05), trim);
      fin.position.set(-0.95 + i * 0.2, 3.98, 0);
      grp.add(fin);
    }
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 1.7, 14).rotateZ(Math.PI / 2), gun);
    barrel.position.set(1.35, 3.98, 0);
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.25, 14).rotateZ(Math.PI / 2), trim);
    shroud.position.set(2.2, 3.98, 0);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), energy());
    lens.position.set(2.32, 3.98, 0);
    laserGlow.push(lens.material);
    grp.add(barrel, shroud, lens);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.06, 8, 18).rotateY(Math.PI / 2), energy());
      ring.position.set(0.75 + i * 0.42, 3.98, 0);
      ring.userData.phase = i;
      laserGlow.push(ring.material);
      grp.add(ring);
    }
    const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.7, 12).rotateZ(Math.PI / 2), energy());
    cell.position.set(-1.3, 3.98, 0);
    laserGlow.push(cell.material);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.9, 10).rotateZ(Math.PI / 2), m.dark);
    scope.position.set(0.0, 4.48, 0);
    const scopeLens = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3060 }));
    scopeLens.position.set(0.46, 4.48, 0);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('230,90,255'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.75 }));
    glow.position.set(2.35, 3.98, 0);
    glow.scale.setScalar(1.6);
    laserGlow.glow = glow;
    grp.add(cell, scope, scopeLens, glow);
  }
  let curItem = null;
  const charred = std(0x1c1b1d, { roughness: 1, metalness: 0 });
  const orig = new Map();
  let wrecked = false;

  return {
    group: g,
    kind,
    flame,
    wheels, panels, body,
    /** Mostra o poder guardado montado no carro (null = nenhum). */
    setItem(kind, time = 0) {
      if (wrecked) kind = null;
      // garra disparada: a base e o carretel ficam no teto, a garra voa (desenhada por Actors)
      if (clawHead) clawHead.visible = kind !== 'clawOut';
      if (kind === 'clawOut') kind = 'claw';
      if (kind === 'laser') {
        const k = 1.6 + Math.sin(time * 7) * 0.9;
        for (const mt of laserGlow) mt.emissiveIntensity = k;
        laserGlow.glow.material.opacity = 0.45 + Math.sin(time * 7) * 0.3;
      }
      if (kind !== curItem) {
        curItem = kind;
        for (const k of Object.keys(items)) items[k].visible = k === kind;
      }
      if (kind === 'whomp') { cube.rotation.y = time * 2.2; cube.rotation.x = time * 1.3; cube.position.y = 4.5 + Math.sin(time * 3) * 0.15; }
      if (kind === 'mine') items.mine.getObjectByName('led').visible = Math.floor(time * 4) % 2 === 0;
    },
    /** Carcaca: material carbonizado, rodas tortas, sem poderes. */
    setWreck(on) {
      if (on === wrecked) return;
      wrecked = on;
      if (on) {
        for (const k of Object.keys(items)) items[k].visible = false;
        curItem = null;
        flame.visible = false;
        g.traverse((o) => {
          if (o.isMesh && o !== flame && !Array.from(Object.values(items)).some((it) => it.getObjectById(o.id))) {
            orig.set(o, o.material);
            o.material = charred;
          }
        });
        wheels.forEach((w) => { w.pivot.visible = false; }); // os pneus saem do carro como corpos fisicos (sim)
      } else {
        for (const [o, mat] of orig) o.material = mat;
        orig.clear();
        wheels.forEach((w) => { w.pivot.visible = true; w.pivot.rotation.z = 0; w.pivot.position.y = 0.82; });
      }
    },
    setSteer(s) { if (!wrecked) for (const w of wheels) if (w.front) w.pivot.rotation.y = -s * 0.5; },
    spin(rad) { if (!wrecked) for (const w of wheels) w.tire.rotation.z -= rad; },
  };
}

/** Mina: disco achatado com espinhos e LED vermelho piscando (grupo com filho 'led'). */
/**
 * Garra de tres dedos de aco apontada para +x: cubo com olhal do cabo, dedos articulados (falange + ponta curva) e
 * `userData.setOpen(0..1)` para abrir (voando) ou fechar (agarrou).
 */
export function buildClawHead() {
  const m = mats();
  const steel = std(0xdde2e9, { roughness: 0.3, metalness: 0.55 });
  const dark = std(0x3a3d46, { roughness: 0.45, metalness: 0.5 });
  const g = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.55, 12).rotateZ(Math.PI / 2), dark);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), steel);
  cap.position.x = -0.32;
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 6, 12).rotateY(Math.PI / 2), steel);
  eye.position.x = -0.62;
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 6).rotateZ(Math.PI / 2), m.hubMat);
  bolt.position.x = 0.3;
  g.add(hub, cap, eye, bolt);
  const fingers = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const root = new THREE.Group(); // gira em volta do eixo x (posicao do dedo) e abre em volta do eixo local z
    root.rotation.x = a;
    const knuckle = new THREE.Group();
    knuckle.position.set(0.25, 0.3, 0);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.2).translate(0.37, 0, 0), steel);
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), dark);
    const tipPivot = new THREE.Group();
    tipPivot.position.x = 0.74;
    tipPivot.rotation.z = -0.9; // ponta curvada para dentro
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.13, 0.17).translate(0.27, 0, 0), steel);
    const nail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 6).rotateZ(-Math.PI / 2).translate(0.62, 0, 0), dark);
    tipPivot.add(p2, nail, new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), dark));
    knuckle.add(p1, joint, tipPivot);
    root.add(knuckle);
    g.add(root);
    fingers.push({ knuckle, tipPivot });
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.setOpen = (f) => {
    for (const fi of fingers) { fi.knuckle.rotation.z = 0.15 + f * 0.75; fi.tipPivot.rotation.z = -0.9 - f * 0.1 + (1 - f) * -0.35; }
  };
  g.userData.setOpen(0.15);
  return g;
}

export function buildMine() {
  const g = new THREE.Group();
  const shell = std(0x2b2e38, { roughness: 0.4, metalness: 0.5 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.3, 16, 8), shell);
  body.scale.y = 0.42;
  body.castShadow = true;
  g.add(body);
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.12, 6, 20).rotateX(Math.PI / 2), std(0xd9a40a, { roughness: 0.5 }));
  band.position.y = 0.05;
  g.add(band);
  const spike = new THREE.ConeGeometry(0.16, 0.45, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const sp = new THREE.Mesh(spike, shell);
    sp.position.set(Math.cos(a) * 0.85, 0.42, Math.sin(a) * 0.85);
    g.add(sp);
  }
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2222 }));
  led.position.y = 0.62;
  led.name = 'led';
  g.add(led);
  return g;
}

/** Portico de aco com semaforo. Frente da pista = +x local. Luzes viradas para tras (-x). */
export function buildStartGantry(halfSpan) {
  const steel = new THREE.MeshStandardMaterial({ map: steelTexture(), roughness: 0.55, metalness: 0.35 });
  steel.map.repeat.set(1, 4);
  const g = new THREE.Group();
  const H = 10;
  const beamMat = new THREE.MeshStandardMaterial({ map: steelTexture(), roughness: 0.55, metalness: 0.35 });
  beamMat.map = beamMat.map.clone();
  beamMat.map.repeat.set(10, 1);
  beamMat.map.needsUpdate = true;
  for (const z of [-halfSpan, halfSpan]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.6, H, 1.6), steel);
    post.position.set(0, H / 2, z);
    post.castShadow = true;
    g.add(post);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.7, H * 0.55, 0.7), steel);
    brace.position.set(0, H * 0.75, z * 0.86);
    brace.rotation.x = z > 0 ? -0.33 : 0.33;
    g.add(brace);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.7, halfSpan * 2 + 1.6), beamMat);
  beam.position.set(0, H, 0);
  beam.castShadow = true;
  g.add(beam);

  // semaforo
  const light = new THREE.Group();
  const orange = std(0xf26a1b, { roughness: 0.4 });
  const frame = new THREE.Mesh(rbox(2.6, 7.6, 2.3, 0.5), orange);
  frame.castShadow = true;
  light.add(frame);
  const face = new THREE.Mesh(rbox(0.3, 6.6, 1.9, 0.3), std(0x0e0f14, { roughness: 0.8 }));
  face.position.x = -1.1;
  light.add(face);
  const lamps = [];
  const colors = [0xff2a2a, 0xffb020, 0x35ff6a];
  [2.3, 0, -2.3].forEach((y, i) => {
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a2c33, emissive: colors[i], emissiveIntensity: 0, roughness: 0.3 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.78, 18, 12), mat);
    bulb.scale.x = 0.45;
    bulb.position.set(-1.3, y, 0);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('255,255,255'), transparent: true, depthWrite: false, opacity: 0 }));
    glow.scale.setScalar(5.5);
    glow.position.set(-1.6, y, 0);
    light.add(bulb, glow);
    lamps.push({ mat, glow });
  });
  light.scale.setScalar(0.75);
  light.position.set(0, 6.75, 0);
  g.add(light);

  // 1.1.1: a contagem enche as luzes de vermelho (3 = uma, 2 = duas, 1 = tres) e todas viram verde no VAI
  const set = (on, hex = 0xff2a2a) => lamps.forEach((l, i) => {
    l.mat.emissiveIntensity = on[i] ? 2.4 : 0;
    l.mat.emissive.setHex(hex);
    l.mat.color.setHex(on[i] ? hex : 0x2a2c33);
    l.glow.material.color.setHex(hex === 0xff2a2a ? 0xff8080 : 0x9dffb4);
    l.glow.material.opacity = on[i] ? 0.95 : 0;
  });
  return {
    group: g,
    off: () => set([0, 0, 0]),
    countdown: (n) => set(n >= 3 ? [1, 0, 0] : n === 2 ? [1, 1, 0] : [1, 1, 1]),
    go: () => set([1, 1, 1], 0x35ff6a),
  };
}

/**
 * Cubo de gelo: bloco facetado (vertices levemente deslocados, sombreamento chapado), casca translucida com
 * brilho, nucleo leitoso por dentro e arestas claras. `userData.setOpacity(k)` (0..1) escala a transparencia.
 */
export function buildIceCube(w = 5.3, h = 4.1, d = 3.7) {
  const group = new THREE.Group();
  const geo = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
  // desloca os vertices de forma deterministica (mesma posicao => mesmo deslocamento, sem abrir buracos)
  const pos = geo.attributes.position;
  const hash = (x, y, z) => { const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return n - Math.floor(n); };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const e = (Math.abs(x) > w / 2 - 0.01) + (Math.abs(y) > h / 2 - 0.01) + (Math.abs(z) > d / 2 - 0.01);
    const k = e >= 3 ? 0.5 : 0.16; // cantos mais chanfrados, faces com leve ondulacao
    const sh = 1 - 0.06 * e;
    pos.setXYZ(i, x * sh + (hash(x, y, z) - 0.5) * k, y * sh + (hash(y, z, x) - 0.5) * k, z * sh + (hash(z, x, y) - 0.5) * k);
  }
  geo.computeVertexNormals();
  const shell = new THREE.MeshPhysicalMaterial({
    color: 0xcfefff, map: iceTexture(), transparent: true, opacity: 0.55, roughness: 0.08, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x2a7fb5, emissiveIntensity: 0.4, flatShading: true, depthWrite: false,
  });
  const core = new THREE.MeshStandardMaterial({ color: 0xf2fbff, transparent: true, opacity: 0.35, roughness: 0.6, emissive: 0x9fdcff, emissiveIntensity: 0.25, depthWrite: false });
  const edge = new THREE.LineBasicMaterial({ color: 0xf2fcff, transparent: true, opacity: 0.85 });
  const outer = new THREE.Mesh(geo, shell);
  const inner = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0).scale(w * 0.3, h * 0.32, d * 0.3), core);
  inner.rotation.y = 0.6;
  const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edge);
  group.add(inner, outer, lines);
  group.userData.setOpacity = (k) => { shell.opacity = 0.55 * k; core.opacity = 0.35 * k; edge.opacity = 0.85 * k; };
  return group;
}
