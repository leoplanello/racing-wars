// Setas da rota oficial (1.5.0): um modelo so para todos os mapas, flutuando acima da rua e apontando para onde a corrida segue.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cityBlocks } from '../../../sim/cityBlocks.js';
import { europaCity } from '../../../sim/europaCity.js';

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

/** Seta em (x, y, z) apontando para (dx, dz); `ahead`: de frente para quem chega por (dx, dz), com a ponta para cima ("siga em frente"). */
export function routeArrow(x, y, z, dx, dz, s = 1, ahead = false) {
  const l = Math.hypot(dx, dz) || 1, m = new THREE.Mesh(arrowGeo(), mat());
  m.position.set(x, y, z); m.scale.setScalar(s);
  if (ahead) m.rotation.set(0, Math.atan2(dx, dz), Math.PI / 2); else m.rotation.y = Math.atan2(-dz, dx);
  m.userData = { noCull: true, x, y, z, dx: ahead ? 0 : dx / l, dy: ahead ? 1 : 0, dz: ahead ? 0 : dz / l, s };
  return m;
}
/** Pontos do chao embaixo da seta `a` (escala k), com o vaivem de `pulseArrow`; `drop` = do centro ate a ponta de baixo. */
export function arrowFoot(a, k = 1) {
  if (a.ahead) { const pts = []; for (let i = 0; i < 8; i++) pts.push([a.x + Math.cos(i * 0.785) * 5.6 * k, a.z + Math.sin(i * 0.785) * 5.6 * k]); pts.push([a.x, a.z]); return { pts, drop: 8 * k + 2 }; }
  const l = Math.hypot(a.dx, a.dz) || 1, ux = a.dx / l, uz = a.dz / l, pts = [];
  for (let u = -8.6 * k; u <= 9.8 * k + 2; u += 2) pts.push([a.x + ux * u, a.z + uz * u]);
  return { pts, drop: 5.6 * k };
}
/** Altura da seta: 7,4 u acima da rua, ou mais, para a ponta de baixo passar 1,2 u acima do chao mais alto embaixo dela (morro, barranco). */
export function arrowY(track, a, gy, k = 1) {
  const e = track.elevAt(a.s), h = (x, z) => Math.max(gy(x, z), e), { pts, drop } = arrowFoot(a, k);
  return Math.max(h(a.x, a.z) + 7.4, Math.max(...pts.map(([x, z]) => h(x, z))) + drop + 1.2);
}
/** Vai e volta no sentido que aponta. */
export function pulseArrow(m, t) {
  if (!m.visible) return;
  const u = m.userData, k = 0.5 + 0.5 * Math.sin(t * 5);
  m.position.set(u.x + u.dx * k * 2, u.y + (u.dy || 0) * k * 2, u.z + u.dz * k * 2); m.scale.setScalar(u.s * (0.96 + 0.08 * k));
}
// Regra unica das setas (test/arrows.test.js). A seta fica na entrada da curva ou da bifurcacao, `lead` u antes de onde a pista
// (ou o desvio) comeca a virar, do lado da curva, e aponta para a rua de saida: no bloqueio, a rua depois da curva; no desvio, o
// ponto em que ele ja se separou da pista. A seta e chapada: virada menos de ~53 graus ela fica de lado para quem chega, entao gira
// pelo menos `minTurn`. Desvio que segue reto enquanto a pista vira: seta no meio, de frente, com a ponta para cima. Tem de ser vista
// de `sight` u antes (o tempo de reagir a 48 u/s); se um predio tapa ou ocupa o lugar, recua pela mesma rua, nunca pula de trecho.
export const ARROW = { lead: 8, side: 5, back: 24, minTurn: 0.8, sight: [30, 50, 70] };
/** Predios que tapam ou ocupam o lugar das setas: os mesmos que a TV desenha (Rio e Europa). */
export const arrowBuildings = (track) => (track.def.id === 'rio' ? cityBlocks(track).buildings : track.def.id === 'europa' ? europaCity(track).buildings : []);
const inBox = (b, px, pz, r) => { const ex = px - b.x, ez = pz - b.z, c = Math.cos(b.yaw), n = Math.sin(b.yaw); return Math.abs(ex * c + ez * n) < b.w / 2 + r && Math.abs(-ex * n + ez * c) < b.depth / 2 + r; };
/** O segmento (ax, az)-(bx, bz) atravessa algum predio? (planta; altura ignorada, o que e o lado seguro) */
export function blocked(buildings, ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
  for (let k = 1; k < n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n; if (buildings.some((b) => inBox(b, x, z, 0))) return true; }
  return false;
}
/** Seta da curva que comeca em `s0` (pista principal) e sai na direcao (ox, oz), ou mira o ponto `to`. Devolve { x, z, s, dx, dz, ahead }. */
export function turnArrow(track, s0, ox, oz, buildings = arrowBuildings(track), r = 6, to = null, ahead = false) {
  const p0 = track.pointAt(s0), sd = Math.sign(to ? (to.x - p0.x) * p0.nx + (to.z - p0.z) * p0.nz : ox * p0.nx + oz * p0.nz) || 1;
  const fits = (t, x, z) => !buildings.some((b) => inBox(b, x, z, r)), seen = (t, x, z) => ARROW.sight.every((d) => { const q = track.pointAt(t - d); return !blocked(buildings, q.x, q.z, x, z); });
  let best = null;
  find: for (const need of [seen, () => true]) for (let back = ARROW.lead; back <= ARROW.lead + ARROW.back; back += 4) for (const off of ahead ? [0] : [ARROW.side, 0]) {
    const t = track.wrapS(s0 - back), q = track.pointAt(t), sq = Math.sign(to ? (to.x - q.x) * q.nx + (to.z - q.z) * q.nz : ox * q.nx + oz * q.nz) || sd; // o lado na rua de chegada
    const x = q.x + q.nx * sq * off, z = q.z + q.nz * sq * off;
    if (fits(t, x, z) && need(t, x, z)) { best = { s: t, p: q, x, z }; break find; }
  }
  if (!best) { const t = track.wrapS(s0 - ARROW.lead), q = track.pointAt(t); best = { s: t, p: q, x: q.x, z: q.z }; }
  const { s, p, x, z } = best;
  if (ahead) return { x, z, s, dx: p.tx, dz: p.tz, ahead: true };
  let dx = to ? to.x - p.x : ox, dz = to ? to.z - p.z : oz; // mirado do meio da rua de chegada, onde vai o piloto
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const sp = Math.sign(dx * p.nx + dz * p.nz) || sd; // o lado medido onde a seta ficou (a rua de chegada pode estar em curva)
  if ((dx * p.nx + dz * p.nz) * sp < ARROW.minTurn) { const m = ARROW.minTurn, c = Math.sqrt(1 - m * m) * (dx * p.tx + dz * p.tz < 0 ? -1 : 1); dx = p.tx * c + p.nx * sp * m; dz = p.tz * c + p.nz * sp * m; }
  return { x, z, s, dx, dz, ahead: false };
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
/** Placa grande de curva (def.signs): a curva fechada mais perto da marca do mapa, a placa no comeco dela, do lado de fora,
 *  de frente para quem chega. null = so curva suave por perto (menos de 30 graus: sem placa). Devolve { x, z, s, dir, arrow, turn }. */
export function signSpot(track, at, buildings = arrowBuildings(track)) {
  const p = { x: 0, z: 0 }, q = { x: 0, z: 0 }, bend = (t) => { track.pointAt(t - 2, p); track.pointAt(t + 2, q); return p.tx * q.tx + p.tz * q.tz < 0.9997; };
  const head = (t) => { track.pointAt(t, p); return Math.atan2(p.tz, p.tx); }, s1 = track.nearest(at[0], at[1], -1, track.newNear()).s;
  let best = null;
  for (let t = s1 - 40; t < s1 + 120; t++) {
    if (!bend(t) || bend(t - 1)) continue; // comeco de um trecho em curva
    let e = t, k = 0; for (; k < 260 && bend(e + 1); k++) e++;
    let d = head(e + 4) - head(t - 4); d = Math.atan2(Math.sin(d), Math.cos(d));
    if (!best || Math.abs(d) > Math.abs(best.turn)) best = { s0: t, turn: d };
    t = e;
  }
  if (!best || Math.abs(best.turn) < Math.PI / 6) return null;
  const s = track.wrapS(best.s0), c = track.pointAt(s), side = best.turn > 0 ? -1 : 1; // fora da curva (a curva vira para +n quando o rumo cresce)
  let x = c.x, z = c.z;
  for (const off of [track.edgeAt(c.idx) + 4.5, track.edgeAt(c.idx) + 2.5]) { x = c.x + c.nx * side * off; z = c.z + c.nz * side * off; if (!buildings.some((b) => inBox(b, x, z, 4))) break; } // a placa tem 7,9 u de largura: a borda dela fica fora da pista
  const a = track.pointAt(s - 20); // de frente para quem vem pela reta de chegada
  return { x, z, s, dir: [a.tx, a.tz], arrow: best.turn > 0 ? 'R' : 'L', turn: best.turn };
}
/** As placas grandes do mapa no lugar da regra (as de curva suave saem). */
export const signSpots = (track) => (track._signs ||= (track.def.signs || []).map((g) => signSpot(track, g.at)).filter(Boolean));
/** Seta do bloqueio `b` com seta (def.blocks). */
export const blockArrow = (track, b, buildings, r) => { const t = blockTurn(track, b); return turnArrow(track, t.s0, t.ox, t.oz, buildings, r); };
/** Onde o desvio `br` ja se separou da pista: o primeiro ponto dele fora da rua principal. */
export function branchSplit(track, br) {
  const nr = track.newNear(), q = { x: 0, z: 0 };
  for (let u = 4; u < br.len * 0.6; u += 2) { track.branchPoint(br, u / br.len, q); track.nearest(q.x, q.z, -1, nr); if (nr.dist > track.edgeAt(nr.idx) + br.hw) return { x: q.x, z: q.z }; }
  track.branchPoint(br, 0.5, q);
  return { x: q.x, z: q.z };
}
/** Seta da boca do desvio `br` (track.branches), mirando onde ele se separa da pista; "siga em frente" se ele segue reto e a pista vira. */
export function branchArrow(track, br, buildings, r) {
  const to = branchSplit(track, br), p = track.pointAt(br.sFrom), l = Math.hypot(to.x - p.x, to.z - p.z) || 1, m = { x: 0, z: 0 };
  const off = Math.abs(((to.x - p.x) * p.nx + (to.z - p.z) * p.nz) / l);
  let bend = 0; for (let d = 20; d <= 80; d += 10) { track.pointAt(br.sFrom + d, m); bend = Math.max(bend, 1 - (p.tx * m.tx + p.tz * m.tz)); } // a pista vira mais de ~26 graus logo depois da boca
  return turnArrow(track, br.sFrom, 0, 0, buildings, r, to, off < Math.sin(Math.PI / 12) && bend > 1 - Math.cos(Math.PI / 7));
}
