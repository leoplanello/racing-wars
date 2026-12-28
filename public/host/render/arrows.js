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
  if (a.ahead) { const pts = []; for (let i = 0; i < 8; i++) pts.push([a.x + Math.cos(i * 0.785) * 5.6 * k, a.z + Math.sin(i * 0.785) * 5.6 * k]); pts.push([a.x, a.z]); return { pts, drop: 7.4 * k }; }
  const l = Math.hypot(a.dx, a.dz) || 1, ux = a.dx / l, uz = a.dz / l, pts = [];
  for (let u = -8.6 * k; u <= 9.8 * k + 2; u += 2) pts.push([a.x + ux * u, a.z + uz * u]);
  return { pts, drop: 5.6 * k };
}
/** Altura da seta: 8,2 u acima da rua (acima dos carros), ou mais, para a ponta de baixo passar 1,6 u acima do chao mais alto embaixo dela (morro, barranco). */
export function arrowY(track, a, gy, k = 1) {
  const e = track.elevAt(a.s), h = (x, z) => Math.max(gy(x, z), e), { pts, drop } = arrowFoot(a, k);
  return Math.max(h(a.x, a.z) + (a.ahead ? 7.6 : 8.2), Math.max(...pts.map(([x, z]) => h(x, z))) + drop + 1.4);
}
/** Vai e volta no sentido que aponta. */
export function pulseArrow(m, t) {
  if (!m.visible) return;
  const u = m.userData, k = 0.5 + 0.5 * Math.sin(t * 5);
  m.position.set(u.x + u.dx * k * 2, u.y + (u.dy || 0) * k * 2, u.z + u.dz * k * 2); m.scale.setScalar(u.s * (0.96 + 0.08 * k));
}
// Regra unica das setas (test/arrows.test.js).
// - Bloqueio (`blockArrow`): fica na curva (perto do apice/esquina, do lado de fora em direcao ao bloqueio), deixando a reta de
//   chegada livre, e aponta para a rua de saida.
// - Desvio (`branchArrow`): fica na boca do desvio (nao antes dele no meio da rua), deslocada para a borda do lado do desvio,
//   apontando para onde o desvio se separa da pista; se o desvio segue reto enquanto a pista vira, fica no meio apontando para cima.
// A seta e chapada: virada menos de ~53 graus ela fica de lado para quem chega, entao gira pelo menos `minTurn`. Tem de ser vista
// de `sight` u antes (o tempo de reagir a 48 u/s); se um predio tapa ou ocupa o lugar, recua pela mesma rua, nunca pula de trecho.
export const ARROW = { lead: 6, side: 5, back: 28, minTurn: 0.8, sight: [30, 50, 70] };
/** Predios que tapam ou ocupam o lugar das setas: os mesmos que a TV desenha (Rio e Europa). */
export const arrowBuildings = (track) => (track.def.id === 'rio' ? cityBlocks(track).buildings : track.def.id === 'europa' ? europaCity(track).buildings : []);
const inBox = (b, px, pz, r) => { const ex = px - b.x, ez = pz - b.z, c = Math.cos(b.yaw), n = Math.sin(b.yaw); return Math.abs(ex * c + ez * n) < b.w / 2 + r && Math.abs(-ex * n + ez * c) < b.depth / 2 + r; };
/** O segmento (ax, az)-(bx, bz) atravessa algum predio? (planta; altura ignorada, o que e o lado seguro) */
export function blocked(buildings, ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
  for (let k = 1; k < n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n; if (buildings.some((b) => inBox(b, x, z, 0))) return true; }
  return false;
}
/** Seta posicionada perto de `sRef` (recuando se predio ocupar ou tapar), deslocada para o lado `sideSign` (+1 = lado da curva/desvio, -1 = lado de fora)
 *  com deslocamentos `offs`, apontando para (ox, oz) ou mirando `to`. Devolve { x, z, s, dx, dz, ahead }. */
export function turnArrow(track, sRef, ox, oz, buildings = arrowBuildings(track), r = 6, to = null, ahead = false, { sideSign = 1, offs = null, steps = null } = {}) {
  const p0 = track.pointAt(sRef), sd = Math.sign(to ? (to.x - p0.x) * p0.nx + (to.z - p0.z) * p0.nz : ox * p0.nx + oz * p0.nz) || 1;
  const dirAt = (p) => {
    if (ahead) return { dx: p.tx, dz: p.tz };
    let dx = to ? to.x - p.x : ox, dz = to ? to.z - p.z : oz;
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const sp = Math.sign(dx * p.nx + dz * p.nz) || sd;
    if ((dx * p.nx + dz * p.nz) * sp < ARROW.minTurn) { const m = ARROW.minTurn, c = Math.sqrt(1 - m * m) * (dx * p.tx + dz * p.tz < 0 ? -1 : 1); dx = p.tx * c + p.nx * sp * m; dz = p.tz * c + p.nz * sp * m; }
    return { dx, dz };
  };
  const fits = (q, x, z) => {
    if (!buildings.length) return true;
    if (buildings.some((b) => inBox(b, x, z, r))) return false;
    const { dx, dz } = dirAt(q), { pts } = arrowFoot({ x, z, dx, dz, ahead }, 1.2);
    return !pts.some(([px, pz]) => buildings.some((b) => inBox(b, px, pz, 0)));
  };
  const seen = (t, x, z) => ARROW.sight.every((d) => { const q = track.pointAt(t - d); return !blocked(buildings, q.x, q.z, x, z); });
  const backs = steps || [0, 4, 8, 12, 16, 20, 24, 28];
  let best = null;
  find: for (const need of [seen, () => true]) for (const back of backs) {
    const t = track.wrapS(sRef - back), q = track.pointAt(t);
    const edge = track.edgeAt(q.idx);
    const sq = Math.sign(to ? (to.x - q.x) * q.nx + (to.z - q.z) * q.nz : ox * q.nx + oz * q.nz) || sd;
    const latList = ahead ? [0] : (offs ? offs(edge) : [Math.min(edge - 2, Math.max(ARROW.side, edge * 0.72)), ARROW.side, 0]);
    for (const off of latList) {
      const x = q.x + q.nx * sq * sideSign * off, z = q.z + q.nz * sq * sideSign * off;
      if (fits(q, x, z) && need(t, x, z)) { best = { s: t, p: q, x, z }; break find; }
    }
  }
  if (!best) { const t = track.wrapS(sRef), q = track.pointAt(t); best = { s: t, p: q, x: q.x, z: q.z }; }
  const { s, p, x, z } = best;
  const { dx, dz } = dirAt(p);
  return { x, z, s, dx, dz, ahead: !!ahead };
}
/** Onde a pista vira por causa do bloqueio `b`: a primeira curva antes dele (ou a curva em que ele esta, num T), o comprimento do arco e a direcao da rua de saida. */
export function blockTurn(track, b) {
  const p = { x: 0, z: 0 }, q = { x: 0, z: 0 }, bend = (s) => { track.pointAt(s - 2, p); track.pointAt(s + 2, q); return p.tx * q.tx + p.tz * q.tz < 0.9997; }; // gira mais que ~0,35 grau por u
  let s = track.nearest(b.at[0], b.at[1], -1, track.newNear()).s, k = 0;
  while (k++ < 120 && !bend(s)) s -= 1; // da reta mais perto do bloqueio volta ate a curva
  for (k = 0; k < 200 && bend(s - 1); k++) s -= 1; // e ate o comeco dela
  const s0 = track.wrapS(s);
  let e = s0 + 2;
  for (k = 0; k < 200 && bend(e + 1); k++) e += 1;
  const o = track.pointAt(e + 6);
  return { s0, arc: e - s0, ox: o.tx, oz: o.tz };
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
/** Seta do bloqueio `b` com seta (def.blocks): no fundo da curva (do lado de fora, em direcao ao bloqueio), deixando a pista de chegada livre. */
export const blockArrow = (track, b, buildings, r) => {
  const t = blockTurn(track, b);
  const sMid = track.wrapS(t.s0 + Math.min(26, Math.max(10, t.arc * 0.4)));
  return turnArrow(track, sMid, t.ox, t.oz, buildings, r, null, false, {
    sideSign: -1,
    offs: (edge) => [Math.min(edge * 0.85, edge - 1.5), edge * 0.45, 0],
    steps: [0, 4, 8, 12, 16, 20, 24, 28, 32],
  });
};
/** Onde o desvio `br` ja se separou da pista: o primeiro ponto dele fora da rua principal. */
export function branchSplit(track, br) {
  const nr = track.newNear(), q = { x: 0, z: 0 };
  for (let u = 4; u < br.len * 0.6; u += 2) { track.branchPoint(br, u / br.len, q); track.nearest(q.x, q.z, -1, nr); if (nr.dist > track.edgeAt(nr.idx) + br.hw) return { x: q.x, z: q.z }; }
  track.branchPoint(br, 0.5, q);
  return { x: q.x, z: q.z };
}
/** Seta da boca do desvio `br` (track.branches), na altura da entrada do desvio e deslocada para o lado oposto (sobre o trecho que fecha), apontando para a boca; "siga em frente" se segue reto e a pista vira. */
export function branchArrow(track, br, buildings, r) {
  const to = branchSplit(track, br), p = track.pointAt(br.sFrom), l = Math.hypot(to.x - p.x, to.z - p.z) || 1, m = { x: 0, z: 0 };
  const off = Math.abs(((to.x - p.x) * p.nx + (to.z - p.z) * p.nz) / l);
  let bend = 0; for (let d = 20; d <= 80; d += 10) { track.pointAt(br.sFrom + d, m); bend = Math.max(bend, 1 - (p.tx * m.tx + p.tz * m.tz)); } // a pista vira mais de ~26 graus logo depois da boca
  const ahead = off < Math.sin(Math.PI / 12) && bend > 1 - Math.cos(Math.PI / 7);
  const sEntry = track.wrapS(br.sFrom + (ahead ? 4 : ARROW.lead));
  return turnArrow(track, sEntry, 0, 0, buildings, r, to, ahead, {
    sideSign: -1,
    offs: (edge) => [Math.min(edge * 0.45, 5), 0],
    steps: [0, 4, 8, 12, 16, 20, 24, 28],
  });
}
