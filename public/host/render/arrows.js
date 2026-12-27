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
// Regra unica das setas (test/arrows.test.js). A seta fica na entrada da curva ou da bifurcacao, `lead` u antes de onde a
// pista (ou o desvio) comeca a virar, do lado da curva, e aponta para a rua de saida: no bloqueio, a direcao da rua depois da
// curva; no desvio, o ponto em que ele ja se separou da pista. Se cair num predio, recua pela mesma rua; nunca pula para outro trecho.
export const ARROW = { lead: 8, side: 5, back: 24 };
/** Seta da curva que comeca em `s0` (pista principal) e sai na direcao (ox, oz), ou mira o ponto `to`. Devolve { x, z, s, dx, dz }. */
export function turnArrow(track, s0, ox, oz, buildings = [], r = 6, to = null) {
  const p0 = track.pointAt(s0), sd = Math.sign(to ? (to.x - p0.x) * p0.nx + (to.z - p0.z) * p0.nz : ox * p0.nx + oz * p0.nz) || 1;
  const hit = (px, pz) => buildings.some((b) => { const ex = px - b.x, ez = pz - b.z, c = Math.cos(b.yaw), n = Math.sin(b.yaw); return Math.abs(ex * c + ez * n) < b.w / 2 + r && Math.abs(-ex * n + ez * c) < b.depth / 2 + r; });
  let s = track.wrapS(s0 - ARROW.lead), p = track.pointAt(s), x = p.x, z = p.z;
  find: for (let back = ARROW.lead; back <= ARROW.lead + ARROW.back; back += 4) for (const off of [ARROW.side, 0]) {
    const t = track.wrapS(s0 - back), q = track.pointAt(t), qx = q.x + q.nx * sd * off, qz = q.z + q.nz * sd * off;
    if (!hit(qx, qz)) { s = t; x = qx; z = qz; break find; }
  }
  const dx = to ? to.x - x : ox, dz = to ? to.z - z : oz, l = Math.hypot(dx, dz) || 1;
  return { x, z, s, dx: dx / l, dz: dz / l };
}
/** Onde a pista vira por causa do bloqueio `b`: a primeira curva antes dele (ou a curva em que ele esta, num T) e a direcao da rua de saida. */
export function blockTurn(track, b) {
  const p = { x: 0, z: 0 }, q = { x: 0, z: 0 }, bend = (s) => { track.pointAt(s - 2, p); track.pointAt(s + 2, q); return p.tx * q.tx + p.tz * q.tz < 0.9997; }; // gira mais que ~0,35 grau por u
  let s = track.nearest(b.at[0], b.at[1], -1, track.newNear()).s, k = 0;
  while (k++ < 120 && !bend(s)) s -= 1; // da reta mais perto do bloqueio volta ate a curva
  for (k = 0; k < 200 && bend(s - 1); k++) s -= 1; // e ate o comeco dela
  const s0 = track.wrapS(s);
  let e = s0 + 2;
  for (k = 0; k < 200 && bend(e + 1); k++) e += 1;
  const o = track.pointAt(e + 6);
  return { s0, ox: o.tx, oz: o.tz };
}
/** Seta do bloqueio `b` com seta (def.blocks). */
export const blockArrow = (track, b, buildings, r) => { const t = blockTurn(track, b); return turnArrow(track, t.s0, t.ox, t.oz, buildings, r); };
/** Onde o desvio `br` ja se separou da pista: o primeiro ponto dele fora da rua principal. */
export function branchSplit(track, br) {
  const nr = track.newNear(), q = { x: 0, z: 0 };
  for (let u = 4; u < br.len * 0.6; u += 2) { track.branchPoint(br, u / br.len, q); track.nearest(q.x, q.z, -1, nr); if (nr.dist > track.edgeAt(nr.idx) + br.hw) return { x: q.x, z: q.z }; }
  track.branchPoint(br, 0.5, q);
  return { x: q.x, z: q.z };
}
/** Seta da boca do desvio `br` (track.branches), mirando onde ele se separa da pista. */
export const branchArrow = (track, br, buildings, r) => turnArrow(track, br.sFrom, 0, 0, buildings, r, branchSplit(track, br));
