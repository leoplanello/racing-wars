// Setas da rota oficial (1.5.0): um modelo so para todos os mapas, flutuando acima da rua e apontando para onde a corrida segue.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let geo = null;
/** Geometria pronta e guardada: quem for deformar usa clone(). */
export const arrowGeo = () => (geo ||= buildArrow());
/** Seta larga com cauda em V e duas divisas atras; borda escura, aro branco e miolo que vai do laranja ao amarelo. Aponta para +x. */
function buildArrow() {
  const C = new THREE.Color(), A = new THREE.Color(0xff7a00), B = new THREE.Color(0xffe23a);
  const layer = (pts, grow, depth, hex) => {
    const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: grow > 0, bevelSize: grow, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 1 }).translate(0, 0, -depth / 2);
    const P = g.getAttribute('position'), col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { if (hex !== undefined) C.set(hex); else C.lerpColors(A, B, Math.min(1, Math.max(0, (P.getX(i) + 7) / 13))); C.toArray(col, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv');
    return g;
  };
  const head = [[-0.6, 4.4], [2.2, 4.4], [6.6, 0], [2.2, -4.4], [-0.6, -4.4], [2.1, -1.5], [-2.6, -1.5], [-1.1, 0], [-2.6, 1.5], [2.1, 1.5]];
  const chev = (x) => [[x, 1.5], [x + 1.4, 1.5], [x + 2.9, 0], [x + 1.4, -1.5], [x, -1.5], [x + 1.5, 0]];
  const parts = [];
  for (const p of [head, chev(-4.9), chev(-7.2)]) parts.push(layer(p, 0.62, 0.7, 0x1a1208), layer(p, 0.3, 1.0, 0xffffff), layer(p, 0, 1.3));
  return mergeGeometries(parts);
}
const mat = () => (mat.m ||= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }));

export function routeArrow(x, y, z, dx, dz, s = 1) {
  const l = Math.hypot(dx, dz) || 1, m = new THREE.Mesh(arrowGeo(), mat());
  m.position.set(x, y, z); m.rotation.y = Math.atan2(-dz, dx); m.scale.setScalar(s);
  m.userData = { noCull: true, x, y, z, dx: dx / l, dz: dz / l, s };
  return m;
}
/** Vai e volta no sentido que aponta. */
export function pulseArrow(m, t) {
  if (!m.visible) return;
  const u = m.userData, k = 0.5 + 0.5 * Math.sin(t * 5);
  m.position.set(u.x + u.dx * k * 2, u.y, u.z + u.dz * k * 2); m.scale.setScalar(u.s * (0.96 + 0.08 * k));
}
/** Lugar livre de predio para a seta: se cair dentro de um, anda ate a linha central da rua. */
export function arrowSpot(track, buildings, x, z, r = 8) {
  const hit = (px, pz) => buildings.some((b) => { const dx = px - b.x, dz = pz - b.z, c = Math.cos(b.yaw), n = Math.sin(b.yaw); return Math.abs(dx * c + dz * n) < b.w / 2 + r && Math.abs(-dx * n + dz * c) < b.depth / 2 + r; });
  const p = track.pointAt(track.nearest(x, z, -1, track.newNear()).s);
  for (let k = 0; k <= 1; k += 0.2) { const px = x + (p.x - x) * k, pz = z + (p.z - z) * k; if (!hit(px, pz)) return { x: px, z: pz }; }
  return { x: p.x, z: p.z };
}
