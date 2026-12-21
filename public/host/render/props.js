// Props urbanos (Downtown): poste, semaforo, placa de pare, hidrante, cone, ponto de onibus, bomba de combustivel,
// pilar, caixote e trechos de predio. Posicoes e estado vem de `track.scenery.props` (simulacao); aqui so o desenho.
// Eixos do modelo: +x ao longo da pista, +z em direcao a estrada (a simulacao ja gira o prop para a calcada ficar atras).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), ps = new THREE.Vector3(), sc = new THREE.Vector3();

function matrix(x, y, z, yaw, s = 1) {
  eu.set(0, -yaw, 0, 'YXZ');
  qt.setFromEuler(eu);
  return m4.compose(ps.set(x, y, z), qt, sc.set(s, s, s)).clone();
}

function part(geo, hex, x = 0, y = 0, z = 0) {
  const g = (geo.index ? geo.toNonIndexed() : geo).clone();
  g.translate(x, y, z);
  const c = new THREE.Color(hex);
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
const merge = (list) => mergeGeometries(list);

const GREY = 0x3b3f4a;

/** Geometria (cor por vertice) de cada tipo. */
function models() {
  const m = {};
  m.lamp = merge([
    part(cyl(0.3, 0.38, 0.6), 0x2b2e36, 0, 0.3),
    part(cyl(0.16, 0.22, 9), GREY, 0, 4.5),
    part(box(0.18, 0.18, 3.1), GREY, 0, 9, 1.35),
    part(box(0.6, 0.22, 1.1), 0x2b2e36, 0, 8.92, 3.0),
  ]);
  m.light = merge([
    part(cyl(0.2, 0.28, 6.4), GREY, 0, 3.2),
    part(box(0.18, 0.18, 4.4), GREY, 0, 6.1, 2.0),
    part(box(0.55, 1.5, 0.5), 0x1d1f26, 0, 5.1, 3.6),
  ]);
  m.hydrant = merge([
    part(cyl(0.34, 0.4, 0.85), 0xd8392b, 0, 0.42),
    part(cyl(0.38, 0.38, 0.14), 0xb02a1f, 0, 0.9),
    part(new THREE.SphereGeometry(0.28, 8, 6), 0xd8392b, 0, 1.0),
    part(cyl(0.14, 0.14, 1.0).rotateZ(Math.PI / 2), 0xe8e8ee, 0, 0.55),
    part(cyl(0.13, 0.13, 0.5).rotateX(Math.PI / 2), 0xe8e8ee, 0, 0.5, 0.2),
  ]);
  m.cone = merge([
    part(box(0.95, 0.08, 0.95), 0x1c1d22, 0, 0.04),
    part(new THREE.ConeGeometry(0.4, 1.0, 10), 0xff6a1a, 0, 0.58),
    part(cyl(0.22, 0.28, 0.16, 10), 0xffffff, 0, 0.58),
  ]);
  m.pump = merge([
    part(box(1.1, 0.35, 0.9), 0x77797f, 0, 0.17),
    part(box(0.95, 1.85, 0.7), 0xe53935, 0, 1.3),
    part(box(1.0, 0.25, 0.75), 0xf3f3f6, 0, 2.3),
    part(box(0.6, 0.45, 0.04), 0x22313a, 0, 1.7, 0.37),
    part(box(0.1, 0.8, 0.12), 0x1b1c20, 0.58, 1.1, 0),
    part(box(0.1, 0.8, 0.12), 0x1b1c20, -0.58, 1.1, 0),
  ]);
  m.burnt = merge([
    part(box(1.1, 0.35, 0.9), 0x2a2a2d, 0, 0.17),
    part(box(0.95, 1.2, 0.7), 0x1a1a1c, 0, 0.95),
    part(box(0.5, 0.5, 0.5), 0x111113, 0.2, 1.7, 0.1),
  ]);
  m.pillar = merge([
    part(cyl(0.7, 0.8, 9, 10), 0xf2f2f2, 0, 4.5),
    part(cyl(0.74, 0.84, 1.4, 10), 0xe53935, 0, 3.6),
  ]);
  m.crate = merge([
    part(box(2.4, 1.9, 2.4), 0x2e7d4f, 0, 0.95),
    part(box(2.5, 0.2, 2.5), 0x1f5a37, 0, 1.95),
  ]);
  m.busFrame = merge([
    part(box(4.9, 0.18, 2.0), 0x2a6fd1, 0, 3.25),
    part(box(0.14, 3.2, 0.14), GREY, -2.3, 1.6, -0.8),
    part(box(0.14, 3.2, 0.14), GREY, 2.3, 1.6, -0.8),
    part(box(0.14, 3.2, 0.14), GREY, -2.3, 1.6, 0.8),
    part(box(0.14, 3.2, 0.14), GREY, 2.3, 1.6, 0.8),
    part(box(3.4, 0.14, 0.7), 0x7a5a38, 0, 0.55, -0.55),
    part(box(1.0, 1.6, 0.1), 0xfff7e0, 2.8, 1.5, -0.1),
  ]);
  m.fountain = merge([
    part(cyl(2.7, 2.9, 0.9, 16), 0xb9bcc4, 0, 0.45),
    part(cyl(2.3, 2.3, 0.12, 16), 0x3d8fd6, 0, 0.88),
    part(cyl(0.45, 0.6, 2.4, 10), 0xd3d6dc, 0, 1.6),
    part(new THREE.SphereGeometry(0.7, 10, 8), 0x9bd8ff, 0, 3.0),
  ]);
  // ---- orla (Water Hill)
  {
    const ribs = [];
    for (let i = -6; i <= 6; i++) ribs.push(part(box(0.12, 2.4, 2.62), 0xd9d9d9, i * 0.47, 1.3)); // nervuras (cor vem da instancia)
    m.container = merge([part(box(6.2, 2.6, 2.5), 0xffffff, 0, 1.3), ...ribs, part(box(0.1, 2.3, 2.3), 0x9a9a9a, 3.12, 1.3)]);
  }
  m.boat = merge([
    part(box(5.6, 1.0, 2.2), 0xf3efe6, 0, 0.8),
    part(new THREE.ConeGeometry(1.1, 1.8, 4).rotateZ(-Math.PI / 2).rotateX(Math.PI / 4).scale(1, 0.9, 1), 0xf3efe6, 3.6, 0.8),
    part(box(5.7, 0.25, 2.3), 0x1f6fb2, 0, 0.42),
    part(box(5.65, 0.16, 2.26), 0xd8392b, 0, 1.3),
    part(box(1.6, 1.2, 1.5), 0xfafafa, -1.2, 1.9),
    part(box(1.7, 0.12, 1.6), 0x1f6fb2, -1.2, 2.55),
    part(cyl(0.06, 0.06, 2.4), 0x6b4a2b, 0.9, 2.4),
    part(box(1.5, 0.08, 0.6), 0x7a5a38, 1.6, 1.32, 0.5),
  ]);
  m.hut = merge([
    part(box(7.2, 0.5, 5.2), 0x8a6a48, 0, 0.9),
    ...[[-3.3, -2.3], [3.3, -2.3], [-3.3, 2.3], [3.3, 2.3]].map(([x, z]) => part(cyl(0.18, 0.2, 1.4), 0x5e4630, x, 0.6, z)),
    part(box(6.6, 3.0, 4.6), 0xffffff, 0, 2.6), // parede: cor por instancia
    part(box(1.2, 1.9, 0.1), 0x7a5a38, 0, 2.1, 2.32),
    part(box(1.3, 1.0, 0.1), 0xfff2c4, -2.2, 2.8, 2.32),
    part(box(1.3, 1.0, 0.1), 0xfff2c4, 2.2, 2.8, 2.32),
    part(new THREE.ConeGeometry(5.3, 2.6, 4).rotateY(Math.PI / 4).scale(1.05, 1, 0.76), 0xc9a464, 0, 5.4),
  ]);
  m.lifeguard = merge([
    ...[[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]].map(([x, z]) => part(box(0.18, 3.0, 0.18), 0xf3f3f3, x, 1.5, z)),
    part(box(2.4, 0.2, 2.4), 0xd8392b, 0, 3.05),
    part(box(2.2, 1.4, 2.2), 0xf6f1e4, 0, 3.85),
    part(box(1.6, 0.6, 0.1), 0x2a3d4f, 0, 4.0, 1.12),
    part(new THREE.ConeGeometry(1.8, 0.9, 4).rotateY(Math.PI / 4), 0xd8392b, 0, 5.0),
    part(cyl(0.04, 0.04, 2.2), 0x8d9199, 1.0, 5.6, 0),
    part(box(0.9, 0.55, 0.04), 0xffd23a, 1.45, 6.4, 0),
    part(box(0.2, 2.6, 0.9), 0xe8e2d0, 0, 1.4, 1.6).rotateX(-0.5),
  ]);
  m.barrel = merge([
    part(cyl(0.6, 0.6, 1.25, 10), 0xffffff, 0, 0.63),
    part(cyl(0.63, 0.63, 0.1, 10), 0x5a5f66, 0, 0.25),
    part(cyl(0.63, 0.63, 0.1, 10), 0x5a5f66, 0, 1.0),
  ]);
  m.umbrella = merge([
    part(cyl(0.05, 0.05, 2.6), 0xf1f1f1, 0, 1.3),
    part(new THREE.ConeGeometry(1.7, 0.7, 8, 1, true), 0xffffff, 0, 2.55),
    part(new THREE.SphereGeometry(0.1, 6, 4), 0xf1f1f1, 0, 2.95),
  ]);
  // ---- destrutiveis espalhados (def.breakables): +x ao longo da pista, +z para a estrada
  m.woodfence = merge([
    ...[-2.1, -0.7, 0.7, 2.1].map((x) => part(box(0.18, 1.35, 0.18), 0x7a5332, x, 0.68)),
    part(box(4.4, 0.2, 0.09), 0x96693f, 0, 1.05),
    part(box(4.4, 0.2, 0.09), 0x8a5f38, 0, 0.55),
  ]);
  m.mailbox = merge([
    part(box(0.12, 1.05, 0.12), 0x6b4a2e, 0, 0.52),
    part(box(0.42, 0.38, 0.7), 0x2f5fa8, 0, 1.22),
    part(cyl(0.21, 0.21, 0.7, 8, 1).rotateX(Math.PI / 2), 0x2f5fa8, 0, 1.42),
    part(box(0.04, 0.26, 0.12), 0xd8392b, 0.24, 1.5, 0.12),
  ]);
  m.woodsign = merge([
    part(box(0.14, 2.2, 0.14), 0x6b4a2e, -0.5, 1.1),
    part(box(0.14, 2.2, 0.14), 0x6b4a2e, 0.5, 1.1),
    part(box(1.5, 0.7, 0.08), 0xc79a5c, 0, 1.85, 0.08),
    part(box(1.1, 0.12, 0.02), 0x4a2f1b, 0, 1.95, 0.13),
    part(box(0.8, 0.1, 0.02), 0x4a2f1b, 0, 1.72, 0.13),
  ]);
  m.tires = merge([0, 1, 2].map((k) => part(new THREE.TorusGeometry(0.52, 0.22, 6, 12).rotateX(Math.PI / 2), 0x1d1f24, k === 2 ? 0.1 : 0, 0.22 + k * 0.42, k === 1 ? 0.06 : 0)));
  m.smallcrate = merge([
    part(box(1.05, 1.05, 1.05), 0xb58450, 0, 0.53),
    part(box(1.09, 0.14, 1.09), 0x7f5a33, 0, 0.12),
    part(box(1.09, 0.14, 1.09), 0x7f5a33, 0, 0.95),
    part(box(0.14, 1.0, 1.09).rotateX(0.78), 0x7f5a33, 0, 0.53, 0),
  ]);
  m.trashcan = merge([
    part(cyl(0.42, 0.36, 1.0, 10), 0xffffff, 0, 0.5),
    part(cyl(0.46, 0.46, 0.1, 10), 0x5a5f66, 0, 1.05),
    part(box(0.3, 0.06, 0.08), 0x5a5f66, 0, 1.14),
  ]);
  m.snowman = merge([
    part(new THREE.SphereGeometry(0.72, 10, 8), 0xf4f8fc, 0, 0.62),
    part(new THREE.SphereGeometry(0.52, 10, 8), 0xf4f8fc, 0, 1.45),
    part(new THREE.SphereGeometry(0.36, 10, 8), 0xf4f8fc, 0, 2.05),
    part(new THREE.ConeGeometry(0.07, 0.4, 6).rotateX(Math.PI / 2), 0xff7a1a, 0, 2.05, 0.5),
    part(cyl(0.3, 0.3, 0.06, 10), 0x1d1f24, 0, 2.36),
    part(cyl(0.2, 0.2, 0.36, 10), 0x1d1f24, 0, 2.55),
    part(box(1.0, 0.16, 0.18), 0xd8392b, 0, 1.75, 0),
    part(cyl(0.04, 0.03, 0.9).rotateZ(1.1), 0x5c3a1e, 0.75, 1.55),
  ]);
  m.smallcactus = merge([
    part(cyl(0.26, 0.3, 1.6, 8), 0x3f7a3a, 0, 0.8),
    part(new THREE.SphereGeometry(0.26, 8, 5), 0x3f7a3a, 0, 1.6),
    part(cyl(0.15, 0.15, 0.55, 7).rotateZ(Math.PI / 2), 0x3f7a3a, 0.4, 0.85),
    part(cyl(0.14, 0.14, 0.5, 7), 0x3f7a3a, 0.65, 1.1),
    part(new THREE.SphereGeometry(0.1, 6, 4), 0xff5fa2, 0, 1.86),
  ]);
  m.iceblock = merge([
    part(box(1.2, 1.0, 1.1).rotateY(0.3), 0xbfe6f7, 0, 0.5),
    part(box(0.7, 0.6, 0.7).rotateY(-0.4), 0xd9f2fb, 0.35, 1.25, 0.1),
  ]);
  m.beachchair = merge([
    part(box(0.75, 0.08, 1.5).rotateX(-0.12), 0xffffff, 0, 0.45),
    part(box(0.75, 0.95, 0.08).rotateX(-0.45), 0xffffff, 0, 0.82, -0.78),
    ...[[-0.33, -0.6], [0.33, -0.6], [-0.33, 0.6], [0.33, 0.6]].map(([x, z]) => part(box(0.06, 0.45, 0.06), 0xd8d8d8, x, 0.22, z)),
  ]);
  m.pot = merge([
    part(cyl(0.38, 0.28, 0.75, 10), 0xb5643a, 0, 0.38),
    part(cyl(0.44, 0.44, 0.12, 10), 0x9c5230, 0, 0.78),
    part(new THREE.SphereGeometry(0.42, 8, 6), 0x4c8a3c, 0, 0.95),
  ]);
  m.lantern = merge([
    part(box(0.16, 2.0, 0.16), 0x5c3a1e, 0, 1.0),
    part(box(0.7, 0.1, 0.1), 0x5c3a1e, 0.28, 1.95),
    part(box(0.26, 0.36, 0.26), 0xffcf6a, 0.55, 1.7),
    part(box(0.3, 0.06, 0.3), 0x2b2e36, 0.55, 1.91),
  ]);
  // ---- cidade de beira de estrada (Death Mountain, estilo Rota 66). +z = frente para a rua
  m.gasstation = merge([
    part(box(13, 0.3, 11), 0x8a8478, 0, 0.15),                          // patio de concreto
    part(box(7.5, 4.6, 6), 0xf1e6cf, -2.5, 2.3, -2.4),                  // loja
    part(box(7.7, 0.7, 6.2), 0xd8392b, -2.5, 4.9, -2.4),               // faixa vermelha
    part(box(2.8, 2.2, 0.1), 0x9bd8ff, -3.6, 1.8, 0.62),               // vitrine
    part(box(1.1, 2.3, 0.1), 0x5c4a3a, -0.8, 1.15, 0.62),              // porta
    part(box(13, 0.55, 6), 0xf3f3f6, 0, 5.6, 2.4),                     // cobertura das bombas
    part(box(13.1, 0.3, 6.1), 0xd8392b, 0, 5.25, 2.4),
    ...[-4.6, 4.6].map((x) => part(box(0.5, 5.2, 0.5), 0xd9d4c8, x, 2.6, 2.4)),
    part(cyl(0.12, 0.12, 9), 0x6b6f78, 6.1, 4.5, -3.8),               // mastro da placa redonda
    part(cyl(1.6, 1.6, 0.3, 16).rotateX(Math.PI / 2), 0xf3f3f6, 6.1, 9.4, -3.8),
    part(cyl(1.3, 1.3, 0.34, 16).rotateX(Math.PI / 2), 0xd8392b, 6.1, 9.4, -3.8),
  ]);
  m.gasstationNeon = merge([part(box(7.3, 0.25, 0.08), 0xff4a2a, -2.5, 4.9, 0.66), part(box(12.6, 0.12, 0.08), 0x6ff0ff, 0, 5.05, 5.46)]);
  m.motel = merge([
    part(box(20, 0.3, 7), 0x8a8478, 0, 0.15),
    part(box(19, 3.6, 5.2), 0xe9b6a2, 0, 1.95, -0.6),                   // bloco de quartos
    part(box(19.6, 0.4, 6.4), 0x5f7f86, 0, 3.95, 0),                    // telhado com beiral
    ...[-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map((x) => part(box(1.0, 2.1, 0.1), [0x2e8b8b, 0xd8392b, 0xf2c14e][Math.abs(x * 2) % 3 | 0], x, 1.25, 2.03)),
    ...[-6, -3, 0, 3, 6].map((x) => part(box(1.3, 1.0, 0.1), 0x9bd8ff, x, 2.0, 2.03)),
    ...[-9.2, -3, 3, 9.2].map((x) => part(box(0.2, 3.6, 0.2), 0xe8e2d0, x, 1.95, 2.9)),
    part(box(0.4, 8, 0.4), 0x6b6f78, -10.5, 4, 2.6),                     // poste da placa
    part(box(4.6, 2.2, 0.4), 0x2b3a5c, -10.5, 8.2, 2.6),
  ]);
  m.motelNeon = merge([part(box(4.0, 0.3, 0.1), 0xff4fa8, -10.5, 8.7, 2.85), part(box(3.2, 0.3, 0.1), 0x6ff0ff, -10.5, 7.9, 2.85), part(box(0.3, 1.4, 0.1), 0xffe14a, -8.2, 8.2, 2.85)]);
  m.diner = merge([
    part(box(12, 0.3, 8), 0x8a8478, 0, 0.15),
    part(cyl(3.0, 3.0, 11, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2), 0xc9d1d9, 0, 0.3, 0), // vagao cromado
    part(box(11, 0.9, 6.1), 0xd8392b, 0, 1.0, 0),
    part(box(10, 1.1, 0.1), 0x9bd8ff, 0, 2.2, 3.0),
    part(box(1.2, 2.3, 0.2), 0xd8392b, 4.6, 1.3, 3.0),
    part(box(4.8, 1.4, 0.3), 0xf3f3f6, 0, 4.0, 1.2),                    // letreiro no teto
  ]);
  m.dinerNeon = merge([part(box(4.4, 0.35, 0.1), 0xff4a2a, 0, 4.2, 1.4), part(box(4.4, 0.2, 0.1), 0x6ff0ff, 0, 3.7, 1.4), part(box(10.6, 0.12, 0.1), 0xff4fa8, 0, 2.85, 3.08)]);
  m.garage = merge([
    part(box(12, 0.3, 9), 0x6f6a62, 0, 0.15),
    part(box(11, 6, 7.5), 0xb88c5c, 0, 3, -0.5),
    part(box(11.2, 1.4, 7.7), 0x8a5c34, 0, 6.6, -0.5),                  // fachada falsa
    part(box(4.2, 4.0, 0.12), 0x7c8790, -2.5, 2.1, 3.28),               // porta de enrolar
    ...[0, 1, 2, 3, 4, 5].map((k) => part(box(4.2, 0.08, 0.06), 0x5b646c, -2.5, 0.5 + k * 0.65, 3.36)),
    part(box(1.0, 2.2, 0.12), 0x4a3628, 3.4, 1.1, 3.28),
    part(box(5.4, 1.0, 0.2), 0xf3ddb1, 0, 6.6, 3.3),
  ]);
  m.oldcar = merge([
    part(box(4.6, 0.8, 1.9), 0xffffff, 0, 0.75),                         // carroceria (cor por instancia)
    part(box(2.4, 0.8, 1.7), 0xffffff, -0.3, 1.5),
    part(box(2.2, 0.62, 1.74), 0x9bd8ff, -0.3, 1.52),                   // vidros
    part(box(4.7, 0.18, 2.0), 0xd9dde2, 0, 0.42),                        // para-choques cromados
    ...[[-1.5, 0.92], [1.5, 0.92], [-1.5, -0.92], [1.5, -0.92]].map(([x, z]) => part(cyl(0.42, 0.42, 0.3, 12).rotateX(Math.PI / 2), 0x1b1c20, x, 0.42, z)),
    part(box(0.6, 0.1, 1.6), 0xf0e6a0, 2.25, 0.85),
  ]);
  m.neonsign = merge([
    part(box(0.5, 8.5, 0.5), 0x6b6f78, 0, 4.25),
    part(box(1.0, 3.4, 4.6), 0x2b3a5c, 0, 8.8, 0),
    part(new THREE.ConeGeometry(0.8, 1.6, 4).rotateZ(-Math.PI / 2), 0x2b3a5c, 0, 7.0, 2.6),
  ]);
  m.neonsignNeon = merge([
    part(box(1.1, 0.3, 4.0), 0xff4a2a, 0, 9.9, 0), part(box(1.1, 0.3, 4.0), 0xffe14a, 0, 8.8, 0), part(box(1.1, 0.3, 4.0), 0x6ff0ff, 0, 7.7, 0),
    part(box(1.05, 0.25, 1.6).rotateY(0), 0xff4fa8, 0, 7.0, 2.6),
  ]);
  // ---- deserto (Death Mountain)
  m.saloon = merge([
    part(box(9.6, 0.5, 7.6), 0x7c522e, 0, 0.25),
    part(box(8.8, 6.2, 5.8), 0xbe824c, 0, 3.6, -0.5),
    part(box(9.2, 3.2, 0.55), 0xa86c39, 0, 7.9, 2.2), // fachada falsa de faroeste
    part(box(8.4, 1.0, 0.22), 0xf3ddb1, 0, 7.2, 2.55), // letreiro claro destacado
    part(box(7.8, 0.24, 0.24), 0x542c14, 0, 7.2, 2.58),
    part(box(1.5, 2.3, 0.14), 0x5c3419, 0, 1.65, 2.45), // porta vaivem
    part(box(1.6, 1.3, 0.12), 0xffeb9c, -2.5, 2.5, 2.45),
    part(box(1.6, 1.3, 0.12), 0xffeb9c, 2.5, 2.5, 2.45),
    part(box(9.6, 0.25, 2.3).rotateX(0.15), 0x6b3e1f, 0, 3.4, 3.35), // toldo da varanda
    ...[-4.1, -1.5, 1.5, 4.1].map((x) => part(cyl(0.14, 0.16, 3.0), 0x5c3a1e, x, 1.85, 4.1)),
  ]);
  // vila do garimpo (Death Mountain): armazem, xerife, estacao de trem, carroca, bebedouro, palanque, barraca, fardo
  const westFront = (w, h, d, wall, trim, sign, extra = []) => merge([
    part(box(w + 0.8, 0.45, d + 1.6), 0x7c522e, 0, 0.22),
    part(box(w, h, d), wall, 0, h / 2 + 0.4, -0.6),
    part(box(w + 0.4, 2.4, 0.5), trim, 0, h + 1.4, d / 2 - 0.35), // fachada falsa
    part(box(w * 0.82, 0.9, 0.2), sign, 0, h + 1.2, d / 2 - 0.02), // letreiro
    part(box(1.4, 2.3, 0.14), 0x4a2a14, 0, 1.6, d / 2 - 0.5),
    part(box(1.5, 1.2, 0.12), 0xffe7a3, -w * 0.3, 2.4, d / 2 - 0.5),
    part(box(1.5, 1.2, 0.12), 0xffe7a3, w * 0.3, 2.4, d / 2 - 0.5),
    part(box(w + 0.6, 0.22, 2.2).rotateX(0.14), 0x6b3e1f, 0, 3.3, d / 2 + 0.6), // varanda coberta
    ...[-w / 2, 0, w / 2].map((x) => part(cyl(0.13, 0.15, 3.0), 0x5c3a1e, x, 1.85, d / 2 + 1.5)),
    ...extra,
  ]);
  m.store = westFront(8.4, 5.4, 6, 0x9fb7a8, 0x6e8c7c, 0xf6e7b8, [
    part(box(1.0, 0.9, 1.0), 0x8a5a34, -3.2, 0.9, 4.2), part(box(0.9, 0.8, 0.9), 0x9b6b3d, -2.0, 0.85, 4.4), // caixotes na varanda
    part(cyl(0.45, 0.45, 1.0), 0x6b4a2e, 3.3, 0.95, 4.3),
  ]);
  m.sheriff = westFront(7.6, 5.0, 6, 0xd8c49a, 0xa88654, 0xfafafa, [
    part(new THREE.CylinderGeometry(0.75, 0.75, 0.16, 5).rotateX(Math.PI / 2), 0xffd23a, 0, 6.6, 3.0), // estrela
    part(box(1.4, 1.1, 0.14), 0x222222, 2.4, 2.5, 2.52), // grade da cela
  ]);
  m.station = merge([
    part(box(16, 0.6, 8), 0x7c522e, 0, 0.3),          // plataforma
    part(box(10, 4.6, 5), 0xc9a26b, -1.5, 2.9, -0.8),
    part(box(11.4, 0.4, 7.4).rotateX(0.08), 0x7a3b22, -1.5, 5.6, 0), // telhado
    part(box(3.2, 0.8, 0.2), 0xf6e7b8, -1.5, 4.6, 1.75),
    part(box(1.4, 2.4, 0.14), 0x4a2a14, -1.5, 1.8, 1.75),
    ...[-6.5, -1.5, 3.5].map((x) => part(cyl(0.14, 0.16, 4.6), 0x5c3a1e, x, 2.6, 3.4)),
    part(cyl(0.12, 0.12, 0.9), 0x2a2a2a, 5.5, 4.8, 2.5), part(cyl(0.6, 0.6, 0.18).rotateX(Math.PI / 2), 0xfafafa, 5.5, 5.4, 2.6), // relogio
    part(box(2.4, 0.5, 0.6), 0x6b3e1f, 5.2, 1.0, 2.4), // banco
  ]);
  const wheel = (x, z) => part(new THREE.TorusGeometry(0.62, 0.09, 5, 12), 0x3b2414, x, 0.65, z);
  m.wagon = merge([
    part(box(3.6, 0.5, 1.8), 0x7a4a24, 0, 1.0),
    part(box(3.6, 0.7, 0.12), 0x6b3e1f, 0, 1.55, 0.88), part(box(3.6, 0.7, 0.12), 0x6b3e1f, 0, 1.55, -0.88),
    part(new THREE.CylinderGeometry(1.05, 1.05, 3.4, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), 0xefe6d2, 0, 1.9, 0), // lona
    wheel(-1.3, 1.0), wheel(1.3, 1.0), wheel(-1.3, -1.0), wheel(1.3, -1.0),
    part(box(2.2, 0.12, 0.12), 0x5c3a1e, 2.8, 0.9, 0),
  ]);
  m.trough = merge([part(box(2.6, 0.7, 0.9), 0x6b4a2e, 0, 0.45), part(box(2.4, 0.08, 0.7), 0x5fa6c9, 0, 0.78)]);
  m.hitchrail = merge([part(cyl(0.1, 0.12, 1.3), 0x5c3a1e, -1.6, 0.65), part(cyl(0.1, 0.12, 1.3), 0x5c3a1e, 1.6, 0.65), part(box(3.6, 0.14, 0.14), 0x6b3e1f, 0, 1.2)]);
  m.tent = merge([
    part(new THREE.ConeGeometry(2.4, 2.8, 4).rotateY(Math.PI / 4).scale(1.3, 1, 1), 0xe8dcc0, 0, 1.4),
    part(box(0.9, 1.5, 0.1), 0x5a3a22, 0, 0.75, 1.62),
  ]);
  m.haybale = merge([part(box(1.5, 0.85, 0.95), 0xd9b45a, 0, 0.43), part(box(1.52, 0.06, 0.97), 0x9a7a34, 0, 0.3), part(box(1.52, 0.06, 0.97), 0x9a7a34, 0, 0.62)]);
  m.watertower = merge([
    ...[[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]].map(([x, z]) => part(cyl(0.18, 0.24, 7.4), 0x5d3d22, x, 3.7, z)),
    part(box(3.8, 0.35, 3.8), 0x704a2b, 0, 7.4),
    part(cyl(1.9, 2.0, 3.8, 12), 0x8d5734, 0, 9.45),
    part(cyl(2.03, 2.03, 0.14, 12), 0x3b3f4a, 0, 8.2),
    part(cyl(1.98, 1.98, 0.14, 12), 0x3b3f4a, 0, 10.6),
    part(new THREE.ConeGeometry(2.3, 1.6, 12), 0x5c3a1f, 0, 12.15),
    part(cyl(0.12, 0.12, 2.2).rotateZ(0.75), 0x3b3f4a, 1.8, 8.1, 0),
  ]);
  m.windpump = merge([
    ...[[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]].map(([x, z]) => part(cyl(0.12, 0.22, 9.5).rotateX(z * 0.08).rotateZ(-x * 0.08), 0x62452c, x * 0.6, 4.75, z * 0.6)),
    part(box(0.6, 0.8, 0.8), 0x454952, 0, 9.8),
    part(cyl(1.85, 1.85, 0.16, 12).rotateX(Math.PI / 2), 0xb8bec6, 0, 9.8, 0.65),
    part(box(0.08, 1.1, 1.7), 0xd8392b, 0, 9.8, -1.2),
  ]);
  m.minecart = merge([
    part(box(2.5, 0.25, 1.5), 0x2d2420, 0, 0.45),
    part(box(2.7, 1.05, 1.65), 0x5d4b42, 0, 1.1),
    part(box(2.1, 0.45, 1.3), 0x3c3736, 0, 1.72), // carga de minerio
    ...[[-0.75, -0.78], [0.75, -0.78], [-0.75, 0.78], [0.75, 0.78]].map(([x, z]) => part(cyl(0.32, 0.32, 0.16, 10).rotateX(Math.PI / 2), 0x24262c, x, 0.32, z)),
  ]);
  m.fuelbarrel = merge([
    part(cyl(0.72, 0.72, 1.8, 14), 0xd8261c, 0, 0.9),
    part(cyl(0.78, 0.78, 0.14, 14), 0x7d120c, 0, 0.12),
    part(cyl(0.78, 0.78, 0.14, 14), 0x7d120c, 0, 1.72),
    part(cyl(0.75, 0.75, 0.5, 14), 0xffc21a, 0, 0.95),
    part(cyl(0.16, 0.16, 0.12, 8), 0x23252a, 0.3, 1.85, 0),
  ]);
  m.dynamite = merge([
    part(box(1.5, 1.15, 1.3), 0x9b6636, 0, 0.58),
    part(box(1.54, 0.25, 1.34), 0xd82e24, 0, 0.58),
    part(box(1.56, 0.12, 1.36), 0x23252a, 0, 0.15),
    part(box(1.56, 0.12, 1.36), 0x23252a, 0, 1.02),
    ...[-0.28, 0, 0.28].map((x) => part(cyl(0.13, 0.13, 0.72), 0xe23228, x, 1.42, 0)),
    part(cyl(0.03, 0.03, 0.3), 0xf6eed0, 0, 1.88, 0),
  ]);
  m.skull = merge([
    part(box(0.75, 0.45, 0.95), 0xefe6d4, 0, 0.24),
    part(cyl(0.08, 0.16, 0.75).rotateZ(Math.PI * 0.36), 0xe8ddc8, 0.62, 0.42, -0.15),
    part(cyl(0.08, 0.16, 0.75).rotateZ(-Math.PI * 0.36), 0xe8ddc8, -0.62, 0.42, -0.15),
  ]);
  // ---- vulcao (Vulcano): colunas hexagonais de basalto, estacao vulcanologica e jipe
  m.mossRock = merge([
    part(new THREE.DodecahedronGeometry(1.75).scale(1, 0.85, 0.95), 0x726b5d, 0, 1.05),
    part(new THREE.IcosahedronGeometry(1.55, 1).scale(1, 0.55, 0.94), 0x639838, 0, 1.87),
    part(new THREE.DodecahedronGeometry(0.74), 0x95be49, 0.6, 2.02, 0.48),
  ]);
  m.basalt = merge([
    part(cyl(0.95, 1.05, 7.6, 6), 0x26242b, 0, 3.8),
    part(cyl(0.65, 0.72, 4.6, 6), 0x1d1b21, 0.72, 2.3, 0.48),
    part(cyl(0.68, 0.75, 5.4, 6), 0x312e37, -0.68, 2.7, -0.45),
    part(cyl(0.98, 1.08, 0.22, 6), 0xd84618, 0, 0.35), // fenda incandescente na base
  ]);
  m.volcStation = merge([
    part(box(7.8, 0.4, 5.6), 0x2d2b30, 0, 0.2),
    part(box(7.2, 4.0, 4.8), 0x4b515c, 0, 2.4),
    part(box(7.3, 0.45, 4.9), 0xe85a1c, 0, 3.7), // faixa laranja de seguranca
    part(box(2.8, 1.3, 0.12), 0xffe49c, 0, 2.4, 2.44),
    part(box(7.6, 0.35, 5.4), 0x25282e, 0, 4.55),
    part(cyl(0.14, 0.14, 2.4), 0x8d9199, 2.2, 5.8, 0),
    part(new THREE.ConeGeometry(1.1, 0.6, 10).rotateX(Math.PI * 0.68), 0xd0d4dc, 2.2, 7.0, 0.2), // antena parabolica
    part(box(0.45, 0.45, 0.45), 0xff4518, -2.5, 4.9, 0), // farol/sensor
  ]);
  m.jeep = merge([
    part(box(3.4, 0.9, 1.75), 0xe07020, 0, 1.1),
    part(box(1.8, 0.85, 1.65), 0xd06218, -0.2, 1.95),
    part(box(1.6, 0.55, 0.1), 0x9bd8ff, 0.65, 1.9, 0),
    part(box(1.4, 0.12, 1.55), 0x2a2d34, -0.2, 2.42), // bagageiro no teto
    ...[[1.15, 0.82], [1.15, -0.82], [-1.1, 0.82], [-1.1, -0.82]].map(([x, z]) => part(cyl(0.46, 0.46, 0.35, 10).rotateX(Math.PI / 2), 0x1a1b1f, x, 0.46, z)),
  ]);
  m.busGlass = box(4.4, 2.5, 0.06).translate(0, 1.7, -0.95);
  m.lampHead = box(0.5, 0.12, 0.9).translate(0, 8.82, 3.0);
  return m;
}

export class PropsView {
  /** parent: grupo three; `track.scenery.props` ja existe (gerado pela simulacao). */
  constructor(track, parent, { low = false } = {}) {
    this.track = track;
    this.list = track.scenery?.props || [];
    this.meshes = {};
    this.base = new Map(); // idx -> matrizes de cada instancia
    this.slot = []; // prop idx -> {mesh, i}
    this.group = new THREE.Group();
    parent.add(this.group);
    const G = models();
    const by = {};
    for (const p of this.list) if (p.render !== false) (by[p.type] ||= []).push(p);
    const std = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1, flatShading: true });
    const mk = (key, geo, mat, items, { cast = true } = {}) => {
      if (!items.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, items.length);
      im.castShadow = cast && !low;
      im.receiveShadow = true;
      im.frustumCulled = false;
      this.group.add(im);
      return im;
    };
    const place = (type, geoKey, mat, opts) => {
      const items = by[type] || [];
      const im = mk(type, G[geoKey], mat, items, opts);
      if (!im) return;
      this.meshes[type] = im;
      items.forEach((p, i) => {
        const mtx = matrix(p.x, p.y, p.z, p.yaw);
        im.setMatrixAt(i, mtx);
        this.slot[p.idx] = { mesh: im, i, mtx };
      });
    };
    for (const [type, key] of [['lamp', 'lamp'], ['light', 'light'], ['hydrant', 'hydrant'], ['cone', 'cone'], ['pump', 'pump'], ['pillar', 'pillar'], ['crate', 'crate'], ['fountain', 'fountain'], ['boat', 'boat'], ['lifeguard', 'lifeguard'], ['saloon', 'saloon'], ['watertower', 'watertower'], ['windpump', 'windpump'], ['minecart', 'minecart'], ['dynamite', 'dynamite'], ['fuelbarrel', 'fuelbarrel'], ['skull', 'skull'], ['mossRock', 'mossRock'], ['basalt', 'basalt'], ['volcStation', 'volcStation'], ['jeep', 'jeep'],
      ['gasstation', 'gasstation'], ['motel', 'motel'], ['diner', 'diner'], ['garage', 'garage'], ['neonsign', 'neonsign'],
      ['store', 'store'], ['sheriff', 'sheriff'], ['station', 'station'], ['wagon', 'wagon'], ['trough', 'trough'], ['hitchrail', 'hitchrail'], ['tent', 'tent'], ['haybale', 'haybale'],
      ['woodfence', 'woodfence'], ['mailbox', 'mailbox'], ['woodsign', 'woodsign'], ['tires', 'tires'], ['smallcrate', 'smallcrate'], ['snowman', 'snowman'], ['smallcactus', 'smallcactus'], ['lantern', 'lantern']]) place(type, key, std);
    // neon da cidade (sem sombreamento, pisca de leve)
    {
      const neonMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
      this.neonMat = neonMat;
      for (const type of ['gasstation', 'motel', 'diner', 'neonsign']) {
        const items = by[type] || [];
        if (!items.length) continue;
        const im = new THREE.InstancedMesh(G[type + 'Neon'], neonMat, items.length);
        items.forEach((p, i) => im.setMatrixAt(i, matrix(p.x, p.y, p.z, p.yaw)));
        this.group.add(im);
      }
    }
    // gelo translucido
    place('iceblock', 'iceblock', new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.82, flatShading: true }));
    // orla: conteineres, barris e guarda-sois com cor por instancia (conteiner com 2 de altura quando `h` = 2)
    const tinted = { hut: [0x6ec6c9, 0xf2a7a0, 0xf7d774, 0x9fd8a4, 0xa9c4f5, 0xf5f1e6], container: [0xc0392b, 0x1f6fb2, 0x2e8b57, 0xe67e22, 0x8e44ad, 0xd4ac0d], barrel: [0x2f6fb0, 0xc0392b, 0x2e8b57], umbrella: [0xf25c54, 0xffd23a, 0x3fa7d6, 0xffffff, 0x59cd90],
      trashcan: [0x2e8b57, 0x5a6270, 0x1f6fb2], oldcar: [0x4fb3c8, 0xd8392b, 0xf2c14e, 0x8fbf7a, 0xf1e6cf], beachchair: [0xf25c54, 0x3fa7d6, 0xffd23a, 0x59cd90], pot: [0xffffff, 0xf1d8c4, 0xe9c2a6] };
    for (const type of Object.keys(tinted)) {
      place(type, type, std);
      const im = this.meshes[type];
      if (!im) continue;
      const col = new THREE.Color();
      (by[type] || []).forEach((p, i) => im.setColorAt(i, col.setHex(tinted[type][(p.idx * 7 + (p.h || 0)) % tinted[type].length])));
      if (type === 'container') {
        const up = (by.container || []).filter((p) => p.h === 2);
        const top = mk('containerTop', G.container, std, up);
        if (top) up.forEach((p, i) => { top.setMatrixAt(i, matrix(p.x, p.y + 2.6, p.z, p.yaw + (i % 2 ? 0.08 : -0.05))); top.setColorAt(i, col.setHex(tinted.container[(i * 5 + 2) % 6])); });
      }
    }
    // ponto de onibus: estrutura + vidro translucido
    {
      const items = by.busstop || [];
      const fr = mk('busstop', G.busFrame, std, items);
      const gl = mk('busstopGlass', G.busGlass, new THREE.MeshStandardMaterial({ color: 0x9bd8ff, transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.2 }), items, { cast: false });
      if (fr) {
        this.meshes.busstop = fr;
        items.forEach((p, i) => {
          const mtx = matrix(p.x, p.y, p.z, p.yaw);
          fr.setMatrixAt(i, mtx); gl.setMatrixAt(i, mtx);
          this.slot[p.idx] = { mesh: fr, i, mtx, extra: gl };
        });
      }
    }
    // luz acesa da cabeca do poste (sem sombreamento) e poca de luz no chao
    {
      const items = by.lamp || [];
      if (items.length) {
        const head = new THREE.InstancedMesh(G.lampHead, new THREE.MeshBasicMaterial({ color: 0xffe9a8, toneMapped: false }), items.length);
        const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TX.glowTexture('255,226,150'), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }), items.length);
        items.forEach((p, i) => {
          head.setMatrixAt(i, matrix(p.x, p.y, p.z, p.yaw));
          const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
          // poca de luz: 3 u na direcao da estrada (local +z)
          const px = p.x + -s * 3.0, pz = p.z + c * 3.0;
          pool.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(px, 0.12, pz), new THREE.Quaternion(), new THREE.Vector3(15, 1, 15)));
        });
        this.group.add(head, pool);
      }
    }
    // placa de pare: poste + octogono com textura
    {
      const items = by.sign || [];
      if (items.length) {
        const pole = new THREE.InstancedMesh(part(cyl(0.07, 0.07, 2.7), 0x8d9199, 0, 1.35), std, items.length);
        const face = new THREE.InstancedMesh(new THREE.CircleGeometry(0.62, 8).rotateZ(Math.PI / 8).translate(0, 2.55, 0.08), new THREE.MeshStandardMaterial({ map: TX.stopSignTexture(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6 }), items.length);
        pole.castShadow = true;
        items.forEach((p, i) => {
          const mtx = matrix(p.x, p.y, p.z, p.yaw);
          pole.setMatrixAt(i, mtx); face.setMatrixAt(i, mtx);
          this.slot[p.idx] = { mesh: pole, i, mtx, extra: face };
        });
        this.group.add(pole, face);
        this.meshes.sign = pole;
      }
    }
    // luzes do semaforo (3 por semaforo; o ciclo vai trocando as cores)
    {
      const items = by.light || [];
      this.lights = items;
      if (items.length) {
        const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), items.length * 3);
        items.forEach((p, i) => {
          for (let q = 0; q < 3; q++) {
            // lampadas na caixa pendurada (local 0, 5.1 + 0.45 - q*0.45, 3.6 + 0.26)
            const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
            const lx = 0, lz = 3.9;
            lamps.setMatrixAt(i * 3 + q, new THREE.Matrix4().compose(new THREE.Vector3(p.x + c * lx - s * lz, 5.55 - q * 0.45, p.z + s * lx + c * lz), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)));
          }
        });
        lamps.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 9), 3);
        this.lamps = lamps;
        this.group.add(lamps);
        this.lightPhase = items.map((p, i) => (p.x * 0.013 + p.z * 0.007 + i) % 1);
        this.lastLight = -1;
      }
    }
    // trechos de predio (cadeias de circulos): caixas altas com fachada
    {
      const items = by.bldg || [];
      if (items.length) {
        const map = TX.facadeTexture('#d6dae2', 55);
        map.repeat.set(1, 2.5);
        const side = new THREE.MeshStandardMaterial({ map, roughness: 0.85 }), roof = new THREE.MeshStandardMaterial({ color: 0x555a63, roughness: 1 });
        const im = new THREE.InstancedMesh(new THREE.BoxGeometry(9.2, 36, 9.2).translate(0, 18, 0), [side, side, roof, roof, side, side], items.length);
        im.castShadow = !low; im.receiveShadow = true;
        const tint = new THREE.Color();
        items.forEach((p, i) => { const mt = matrix(p.x, p.y, p.z, p.yaw); mt.scale(new THREE.Vector3(1, (p.h ?? 36) / 36, 1)); im.setMatrixAt(i, mt); tint.setHSL(0.55 + (i % 5) * 0.03, 0.12, 0.7); im.setColorAt(i, tint); });
        this.group.add(im);
      }
    }
    // bomba / dinamite queimada (aparece no lugar da bomba)
    {
      const items = [...(by.pump || []), ...(by.dynamite || [])];
      if (items.length) {
        this.burnt = new THREE.InstancedMesh(G.burnt, std, items.length);
        this.burnt.frustumCulled = false;
        items.forEach((p, i) => { this.burnt.setMatrixAt(i, ZERO); p._bi = i; });
        this.group.add(this.burnt);
      }
    }
    this.syncBurnt();
  }

  syncBurnt() {
    if (!this.burnt) return;
    for (const p of this.list) {
      if (p.type !== 'pump' && p.type !== 'dynamite') continue;
      this.burnt.setMatrixAt(p._bi, p.burnt ? matrix(p.x, p.y, p.z, p.yaw) : ZERO);
      const s = this.slot[p.idx];
      if (s) { s.mesh.setMatrixAt(s.i, p.burnt || p.dead ? ZERO : s.mtx); s.mesh.instanceMatrix.needsUpdate = true; }
    }
    this.burnt.instanceMatrix.needsUpdate = true;
  }

  /** Prop removido (cone/placa/ponto/hidrante tombaram ou um poder derrubou). */
  hide(idx) {
    const s = this.slot[idx];
    if (!s) return;
    s.mesh.setMatrixAt(s.i, ZERO); s.mesh.instanceMatrix.needsUpdate = true;
    if (s.extra) { s.extra.setMatrixAt(s.i, ZERO); s.extra.instanceMatrix.needsUpdate = true; }
  }

  /** Bomba explodiu: troca pelo modelo queimado. */
  burn(idx) {
    const p = this.list[idx];
    if (!p) return;
    this.hide(idx);
    if (this.burnt && p._bi !== undefined) { this.burnt.setMatrixAt(p._bi, matrix(p.x, p.y, p.z, p.yaw)); this.burnt.instanceMatrix.needsUpdate = true; }
  }

  /** Nova rodada: tudo volta (menos o que queimou). */
  restore() {
    for (const p of this.list) {
      const s = this.slot[p.idx];
      if (!s) continue;
      const gone = p.burnt;
      s.mesh.setMatrixAt(s.i, gone ? ZERO : s.mtx); s.mesh.instanceMatrix.needsUpdate = true;
      if (s.extra) { s.extra.setMatrixAt(s.i, gone ? ZERO : s.mtx); s.extra.instanceMatrix.needsUpdate = true; }
    }
    this.syncBurnt();
  }

  /** Ciclo dos semaforos (verde, amarelo, vermelho). */
  update(t) {
    if (this.neonMat) this.neonMat.color.setScalar(Math.sin(t * 23) > 0.97 ? 0.55 : 0.92 + 0.08 * Math.sin(t * 5)); // neon tremulando
    if (!this.lamps) return;
    const step = Math.floor(t * 2);
    if (step === this.lastLight) return;
    this.lastLight = step;
    const col = new THREE.Color();
    this.lights.forEach((p, i) => {
      const ph = (this.lightPhase[i] + t / 14) % 1; // ciclo de 14 s
      const st = ph < 0.42 ? 0 : ph < 0.5 ? 1 : 2; // 0 verde, 1 amarelo, 2 vermelho
      const on = [st === 2 ? 0xff2a2a : 0x3a0d0d, st === 1 ? 0xffd23a : 0x3a300d, st === 0 ? 0x33ff66 : 0x0d3a1c];
      for (let q = 0; q < 3; q++) this.lamps.setColorAt(i * 3 + q, col.setHex(on[q]));
    });
    this.lamps.instanceColor.needsUpdate = true;
  }
}
