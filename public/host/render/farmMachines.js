// Maquinas da Fazenda: caminhonete, trator, colheitadeira, carreta de feno, vagoes, locomotiva, aviao agricola e implementos.
// Local: +x e a frente, y = 0 no chao. A pintura e branca (0xffffff) e recebe a cor da instancia; o resto (vidro, pneu, cromado,
// farol) guarda a propria cor quando o material e `paintMat()`. De longe o jogo usa farShape (tiles.js) sobre a mesma peca: a
// silhueta e as cores nao mudam, desde que vidro e friso fiquem 2 cm para fora da lataria (cantos colados misturariam as cores).
import * as THREE from 'three';
import { box, cyl, P, join } from './rio.js';

const GLASS = 0x2b3d49, SHINE = 0x7f9dac, RUBBER = 0x1e1f22, TREAD = 0x2f2d2a, CHROME = 0xccd2d6, IRON = 0x34383c, BLACK = 0x17181a, LAMP = 0xfff0bc, TAIL = 0xb8201a, AMBER = 0xf09a20, DUST = 0x9a8462, RUST = 0x8a4a2a, WOOD = 0x9a7048, DARK = 0x6e4c30, WHITE = 0xf0ece2;
const two = [-1, 1], num = (n, fn) => Array.from({ length: n }, (_, k) => fn(k));
/** Perfil lateral [[x, y], ...] com largura `w` (em z) e quina quebrada `b`. */
export const ext = (pts, w, b = 0.05) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: w - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 1 }).translate(0, 0, b - w / 2);
const arc = (cx, cy, r, a0, a1, n) => num(n + 1, (k) => { const a = a0 + ((a1 - a0) * k) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const pipe = (r, l, n = 10) => cyl(r, r, l, n).rotateX(Math.PI / 2), bar = (r, l, n = 8) => cyl(r, r, l, n).rotateZ(Math.PI / 2); // eixo em z e em x
/** Barra reta entre dois pontos. */
export const rod = (a, b, t, c) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = box(t, t, d.length()); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize())); return P(g, c, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); };

/** Roda com pneu de ombro arredondado, aro recuado, cubo e parafusos, so com as faces que aparecem; `lugs` = garras de trator. */
export function wheel(x, z, r, w, rim = CHROME, { lugs = 0, y = r, n = 13, fine = true } = {}) {
  const s = Math.sign(z) || 1, disc = (q, d, m, c, e = s) => P(new THREE.CircleGeometry(q, m).rotateY(e > 0 ? 0 : Math.PI), c, x, y, z + e * d);
  const tyre = new THREE.LatheGeometry([[0.58 * r, w / 2], [0.9 * r, w / 2], [r, w * 0.28], [r, -w * 0.28], [0.9 * r, -w / 2]].filter((_, k) => fine || k !== 1).map(([a, b]) => new THREE.Vector2(a, -b)), n).rotateX(Math.PI / 2).rotateY(s > 0 ? 0 : Math.PI);
  const out = [P(tyre, RUBBER, x, y, z), disc(r * 0.6, w * 0.31, n, rim), disc(r * 0.9, w * 0.5, n, RUBBER, -s), disc(r * 0.42, w * 0.35, 9, IRON), disc(r * 0.36, w * 0.37, 9, rim), P(cyl(r * 0.13, r * 0.15, w * 0.14, 6).rotateX(s * Math.PI / 2), rim, x, y, z + s * w * 0.42)].filter((_, k) => fine || (k !== 2 && k !== 5));
  if (fine) for (let k = 0; k < 5; k++) out.push(P(new THREE.PlaneGeometry(r * 0.08, r * 0.08).rotateY(s > 0 ? 0 : Math.PI), BLACK, x + Math.cos(k * 1.257) * r * 0.25, y + Math.sin(k * 1.257) * r * 0.25, z + s * w * 0.395));
  for (let k = 0; k < lugs; k++) for (const e of two) out.push(P(box(r * 0.16, r * 0.1, w * 0.56).rotateY(e * 0.55).translate(0, r * 1.01, e * w * 0.23).rotateZ(((k + (e > 0 ? 0.5 : 0)) / lugs) * 6.2832), TREAD, x, y, z));
  return out;
}
/** Jogo de rodas: um par em cada `x`, a `w` do eixo do veiculo. */
export const wheels = (xs, w, r, t = 0.4, rim = 0xd8c23a) => xs.flatMap((x) => two.flatMap((s) => wheel(x, s * w, r, t, rim)));
/** Pinta de `c` o que e branco na peca (a lataria), sem mexer no vidro, nos pneus e no cromado. */
export const painted = (g, c) => { const a = g.getAttribute('color'), k = new THREE.Color(c); for (let i = 0; i < a.count; i++) if (Math.min(a.getX(i), a.getY(i), a.getZ(i)) > 0.97) a.setXYZ(i, k.r, k.g, k.b); return g; };
const front = (r, n) => new THREE.CircleGeometry(r, n).rotateY(Math.PI / 2), lamp = (x, y, z, r = 0.14, c = LAMP) => [P(new THREE.CylinderGeometry(r * 1.3, r * 1.3, 0.08, 9, 1, true).rotateZ(Math.PI / 2), CHROME, x, y, z), P(front(r * 1.3, 9), CHROME, x + 0.04, y, z), P(front(r, 9), c, x + 0.06, y, z)];
/** Friso, fresta e vidro rentes a lataria: uma face so, virada para o lado `s` (z) ou para cima. */
const flat = (w, h, c, x, y, z, s) => P(new THREE.PlaneGeometry(w, h).rotateY(s > 0 ? 0 : Math.PI), c, x, y, z), top = (w, d, c, x, y, z) => P(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), c, x, y, z);
const pane = (pts, c, z) => P(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(z > 0 ? x : -x, y)))).rotateY(z > 0 ? 0 : Math.PI), c, 0, 0, z);

// ------------------------------------------------------------------ caminhonete: 5,2 x 2
/** `fine` = false: a de longe (mais de 120 u), mesmo contorno e cores, sem as pecas que ali tem menos de 1 pixel. */
export const pickup = (fine = true) => {
  const near = (list) => (fine ? list : []);
  const arch = (cx) => arc(cx, 0.48, 0.6, Math.PI, 0, 6).filter(([, y]) => y > 0.5), low = 0.56;
  const side = [[-2.6, low], ...arch(-1.6), [-0.62, low], [-0.62, 1.42], [-2.6, 1.42]], front = [[-0.66, low], ...arch(1.65), [2.5, low], [2.58, 0.8], [2.56, 1.24], [2.36, 1.36], [1.12, 1.46], [-0.66, 1.46]];
  return join([
    P(ext(front, 1.94, fine ? 0.07 : 0), 0xffffff), ...two.map((s) => P(ext(side, 0.16, 0), 0xffffff, 0, 0, s * 0.89)), P(box(0.12, 0.8, 1.7), 0xffffff, -2.55, 1.02, 0), // cacamba aberta
    P(box(2, 0.1, 1.66), 0x4a453d, -1.6, 0.86, 0), ...near(num(5, (k) => top(1.9, 0.07, 0x6a6356, -1.6, 0.93, -0.6 + k * 0.3))), ...two.map((s) => P(box(0.9, 0.3, 0.2), 0x3a352e, -1.6, 1, s * 0.74)), P(box(0.46, 0.42, 1.5), 0x565c60, -0.92, 1.24, 0), P(box(0.5, 0.05, 1.56), 0x7a8286, -0.92, 1.47, 0), // caixa de ferramentas
    P(ext([[-0.62, 1.42], [1.08, 1.42], [0.62, 2.16], [0.5, 2.22], [-0.5, 2.22], [-0.6, 2.14]], 1.72, fine ? 0.07 : 0), 0xffffff), // cabine
    P(box(0.03, 0.72, 1.46), GLASS, 0.88, 1.8, 0, 0, 0, 0.555), P(box(0.02, 0.2, 1.2), SHINE, 0.76, 2.02, 0, 0, 0, 0.555), P(box(0.03, 0.46, 1.36), GLASS, -0.615, 1.82, 0),
    ...two.flatMap((s) => [pane([[-0.46, 1.52], [0.22, 1.52], [0.22, 2.08], [-0.46, 2.08]], GLASS, s * 0.887), pane([[0.3, 1.52], [0.84, 1.52], [0.5, 2.08], [0.3, 2.08]], GLASS, s * 0.887), ...near([flat(0.02, 0.84, 0x3a3c3e, 0.98, 1, s * 0.985, s), flat(0.02, 0.84, 0x3a3c3e, -0.42, 1, s * 0.985, s), flat(0.2, 0.05, CHROME, -0.26, 1.32, s * 1.0, s)]), flat(1.36, 0.06, CHROME, 0.28, 1.12, s * 0.992, s), // porta, macaneta e friso
      P(box(0.16, 0.22, 0.07), IRON, 0.98, 1.66, s * 1.06), flat(1.5, 0.1, DUST, 0.3, 0.64, s * 0.992, s), P(box(0.05, 0.3, 0.16), TAIL, -2.625, 1.12, s * 0.86), P(box(0.06, 0.34, 0.4), RUBBER, -2.28, 0.44, s * 0.86)]),
    P(box(0.06, 0.4, 1.2), BLACK, 2.585, 1.03, 0), ...num(3, (k) => P(fine ? box(0.05, 0.045, 1.2) : new THREE.PlaneGeometry(1.2, 0.045).rotateY(Math.PI / 2), CHROME, 2.62, 0.9 + k * 0.13, 0)), ...near([P(box(0.05, 0.46, 0.06), CHROME, 2.625, 1.03, 0)]), ...two.flatMap((s) => lamp(2.58, 1.05, s * 0.75, 0.13)), // grade e farois
    P(box(0.2, 0.2, 2.02), CHROME, 2.68, 0.64, 0), P(box(0.18, 0.18, 1.96), CHROME, -2.7, 0.62, 0), ...near([P(box(0.03, 0.14, 0.42), WHITE, 2.8, 0.64, 0), P(box(0.03, 0.14, 0.42), WHITE, -2.81, 0.64, 0)]),
    P(box(1.1, 0.04, 0.5), 0xffffff, 1.75, 1.45, 0, 0, 0, -0.08), P(box(4.6, 0.16, 1.1), BLACK, 0, 0.5, 0), ...near([P(cyl(0.012, 0.012, 0.9, 4), BLACK, 1.02, 1.85, -0.86)]),
    ...[-1.6, 1.65].flatMap((x) => two.flatMap((s) => wheel(x, s * 0.86, 0.48, 0.32, CHROME, { n: 12, fine }))),
  ]);
};

/** Sombra de peca parada e repetida: o contorno em poucas faces. So o passe de sombra usa; na tela aparece a peca inteira. */
export const shadeMat = () => new THREE.MeshStandardMaterial({ colorWrite: false, depthWrite: false });
export const baleShade = () => P(pipe(1.25, 1.8, 12), 0, 0, 1.25, 0);
export const wagonShade = () => join([P(box(12.8, 3.6, 3.1), 0, 0, 3.1, 0), ...two.map((e) => P(box(3, 1, 2.4), 0, e * 4.4, 0.52, 0))]);
export const pickupShade = () => join([P(box(5.3, 0.86, 1.94), 0, 0, 0.98, 0), P(box(1.5, 0.8, 1.72), 0, 0.1, 1.82, 0), ...[-1.6, 1.65].map((x) => P(box(0.8, 0.8, 2), 0, x, 0.42, 0))]);

// ------------------------------------------------------------------ trator: roda de tras de 1,25, cabine fechada
export const tractor = (c = 0x2f7a30, rim = 0xf2c81e) => join([
  P(ext([[0.1, 1.15], [2.35, 1.1], [2.5, 1.35], [2.42, 1.95], [2.1, 2.2], [0.1, 2.36]], 1.06, 0.09), c), P(box(1.7, 0.09, 1.1), rim, 1.2, 1.42, 0), ...two.map((s) => P(ext([[0.35, 1.55], [2, 1.5], [2, 1.92], [0.35, 2.05]], 0.03, 0), BLACK, 0, 0, s * 0.545)), ...two.flatMap((s) => num(5, (k) => P(box(0.04, 0.4, 0.03), IRON, 0.55 + k * 0.3, 1.76, s * 0.57))),
  P(box(0.06, 0.7, 0.8), BLACK, 2.47, 1.6, 0), ...num(4, (k) => P(box(0.04, 0.04, 0.8), IRON, 2.51, 1.36 + k * 0.16, 0)), ...two.map((s) => P(box(0.05, 0.16, 0.26), LAMP, 2.52, 1.74, s * 0.27)), P(box(3.4, 0.4, 0.7), IRON, 0.5, 0.95, 0), P(box(0.5, 0.42, 1.1), 0x45494c, 2.62, 0.92, 0), ...num(5, (k) => P(box(0.52, 0.44, 0.03), BLACK, 2.62, 0.92, -0.44 + k * 0.22)),
  P(cyl(0.07, 0.07, 0.9, 8), IRON, 1.5, 2.6, 0.36), P(cyl(0.12, 0.12, 0.7, 8), CHROME, 1.5, 2.75, 0.36), P(box(0.1, 0.05, 0.18), IRON, 1.46, 3.14, 0.36, 0, 0, 0.5), P(cyl(0.12, 0.12, 0.5, 8), BLACK, 0.8, 2.5, -0.3), P(cyl(0.18, 0.18, 0.14, 10), BLACK, 0.8, 2.8, -0.3),
  // cabine: base, colunas, vidro e teto com farois de servico
  P(ext([[-1.6, 1.3], [0.12, 1.3], [0.12, 1.95], [-1.6, 1.95]], 1.3, 0.05), c), P(ext([[-1.48, 1.95], [0.02, 1.95], [-0.08, 3.32], [-1.4, 3.32]], 1.2, 0.03), GLASS), ...two.flatMap((s) => [rod([0.05, 1.95, s * 0.61], [-0.06, 3.34, s * 0.61], 0.1, BLACK), rod([-1.52, 1.95, s * 0.61], [-1.42, 3.34, s * 0.61], 0.1, BLACK), rod([-0.62, 1.95, s * 0.62], [-0.62, 3.34, s * 0.62], 0.07, BLACK), P(ext([[-0.5, 2.2], [-0.2, 2.2], [-0.42, 3.1], [-0.5, 3.1]], 0.02, 0), SHINE, 0, 0, s * 0.615)]),
  P(ext([[-1.66, 3.32], [0.22, 3.32], [0.16, 3.5], [-0.1, 3.6], [-1.5, 3.6], [-1.66, 3.5]], 1.46, 0.06), c), ...two.flatMap((s) => [P(box(0.06, 0.13, 0.26), LAMP, 0.24, 3.42, s * 0.46), P(box(0.06, 0.13, 0.26), LAMP, -1.69, 3.42, s * 0.46), P(cyl(0.07, 0.07, 0.14, 8), AMBER, -1.45, 3.7, s * 0.5), rod([0.05, 2.9, s * 0.62], [0.2, 2.95, s * 1.02], 0.04, BLACK), P(box(0.05, 0.36, 0.2), BLACK, 0.2, 2.85, s * 1.06)]),
  // para-lama curvo, degrau, engate de tres pontos
  ...two.flatMap((s) => [P(ext([...arc(-1, 1.25, 1.5, 0.35, 2.75, 7), ...arc(-1, 1.25, 1.38, 2.75, 0.35, 7)], 0.62, 0.03), c, 0, 0, s * 0.98), P(box(0.05, 0.16, 0.3), TAIL, -2.36, 1.92, s * 1), P(box(0.4, 0.05, 0.3), IRON, 0.36, 0.72, s * 0.7), P(box(0.4, 0.05, 0.3), IRON, 0.36, 1.08, s * 0.66), rod([-1.6, 0.85, s * 0.34], [-2.6, 0.62, s * 0.4], 0.1, IRON)]), P(pipe(0.08, 1, 8), IRON, -2.6, 0.62, 0), P(box(0.3, 0.1, 0.12), IRON, -2.1, 1.3, 0), P(pipe(0.12, 1.9, 8), IRON, 1.7, 0.65, 0),
  ...two.flatMap((s) => [...wheel(-1, s * 1.12, 1.18, 0.66, rim, { lugs: 13, y: 1.25, n: 20 }), ...wheel(1.7, s * 0.95, 0.62, 0.42, rim, { lugs: 10, y: 0.65 })]),
]);

// ------------------------------------------------------------------ colheitadeira: ~10 x 11; `head` = com a plataforma de corte
/** Plataforma de corte (na posicao em que fica presa): calha, caracol, molinete com dentes, pontas e barra de corte. */
export const header = (c = 0x2f7a30, L = 11) => {
  const h = L / 2, reel = num(6, (k) => { const a = k * 1.047; return [6.25 + Math.cos(a) * 0.82, 1.55 + Math.sin(a) * 0.82]; });
  return join([
    P(ext([[4.7, 0.25], [6.3, 0.22], [6.3, 0.34], [5, 0.42], [4.95, 1.75], [4.72, 1.75]], L, 0.03), c), P(pipe(0.24, L - 0.5, 10), CHROME, 5.35, 0.68, 0), ...num(14, (k) => P(pipe(0.38, 0.05, 10).rotateY(k < 7 ? 0.32 : -0.32), CHROME, 5.35, 0.68, -h + 0.7 + k * ((L - 1.4) / 13))),
    P(pipe(0.07, L - 0.4, 8), IRON, 6.25, 1.55, 0), ...reel.map(([x, y]) => P(box(0.07, 0.07, L - 0.5), 0xd8a820, x, y, 0)), ...num(5, (k) => k - 2).flatMap((k) => reel.slice(0, 3).map(([x, y], j) => { const [u, v] = reel[j + 3]; return rod([x, y, k * (h - 0.35) / 2], [u, v, k * (h - 0.35) / 2], 0.05, IRON); })), ...reel.flatMap(([x, y]) => num(12, (k) => P(box(0.03, 0.26, 0.03), BLACK, x, y - 0.15, -h + 0.6 + k * ((L - 1.2) / 11)))),
    ...num(22, (k) => P(new THREE.ConeGeometry(0.05, 0.3, 4).rotateZ(-Math.PI / 2), CHROME, 6.42, 0.29, -h + 0.25 + k * ((L - 0.5) / 21))), ...two.flatMap((s) => [P(ext([[4.7, 0.2], [6.9, 0.18], [7.5, 0.34], [6.6, 0.75], [5.2, 1.8], [4.7, 1.8]], 0.14, 0.03), c, 0, 0, s * h), P(box(0.5, 0.1, 0.16), 0xf2c81e, 5.6, 1.2, s * h, 0, 0, -0.65), rod([4.85, 1.75, s * (h - 0.25)], [6.25, 1.55, s * (h - 0.25)], 0.1, c)]), P(box(0.06, 0.2, L - 0.4), 0xf2c81e, 4.68, 1.45, 0),
  ]);
};
export const combine = (c = 0x2f7a30, head = true, rim = 0xf2c81e) => join([
  P(ext([[-4.1, 1.75], [1.7, 1.55], [1.75, 2.4], [1.6, 4.15], [-3.4, 4.15], [-4.3, 3.2], [-4.5, 2.3]], 3, 0.1), c), ...two.flatMap((s) => [P(ext([[-3.7, 2.45], [1.5, 2.45], [1.5, 2.62], [-3.75, 2.62]], 0.03, 0), rim, 0, 0, s * 1.515), P(ext([[-3.3, 2.75], [-2, 2.75], [-2, 3.95], [-3.1, 3.95]], 0.03, 0), BLACK, 0, 0, s * 1.515), ...num(6, (k) => P(box(1.1, 0.04, 0.04), IRON, -2.6, 2.9 + k * 0.18, s * 1.535)), P(box(0.03, 1.4, 0.03), IRON, -1.7, 3.35, s * 1.515), P(box(0.03, 1.4, 0.03), IRON, 0, 3.35, s * 1.515), P(box(3.2, 0.2, 0.03), DUST, -0.4, 1.82, s * 1.515)]), // tampas, faixa e poeira
  // tanque de graos aberto, com graos
  ...two.map((s) => P(box(2.6, 0.9, 0.08), c, -0.4, 4.5, s * 1.62, s * 0.3)), P(box(0.08, 0.9, 3.1), c, 1, 4.5, 0, 0, 0, -0.3), P(box(0.08, 0.9, 3.1), c, -1.8, 4.5, 0, 0, 0, 0.3), P(ext([[-1.8, 0], [1, 0], [0.1, 0.5], [-0.9, 0.5]], 2.9, 0.1), 0xe0a830, 0, 4.2, 0),
  // cabine envidracada, teto e farois
  P(box(1.7, 0.7, 2.3), c, 2.4, 2.55, 0), P(ext([[1.6, 2.9], [3.35, 2.9], [3.05, 4.72], [1.6, 4.72]], 2.2, 0.04), GLASS), ...two.flatMap((s) => [rod([3.33, 2.92, s * 1.1], [3.04, 4.74, s * 1.1], 0.11, BLACK), rod([1.62, 2.92, s * 1.1], [1.62, 4.74, s * 1.1], 0.12, BLACK), rod([2.35, 2.92, s * 1.11], [2.35, 4.74, s * 1.11], 0.07, BLACK), P(ext([[2.5, 3.2], [2.85, 3.2], [2.68, 4.4], [2.5, 4.4]], 0.02, 0), SHINE, 0, 0, s * 1.125), rod([3.1, 4.4, s * 1.1], [3.5, 4.35, s * 1.65], 0.05, BLACK), P(box(0.06, 0.6, 0.3), BLACK, 3.5, 4.1, s * 1.7)]), P(box(0.03, 0.3, 1.8), SHINE, 3.15, 4.3, 0, 0, 0, 0.16),
  P(ext([[1.45, 4.72], [3.35, 4.72], [3.3, 4.9], [3, 5.02], [1.55, 5.02]], 2.5, 0.06), c), ...num(4, (k) => P(box(0.06, 0.14, 0.3), LAMP, 3.38, 4.82, -0.9 + k * 0.6)), P(cyl(0.09, 0.09, 0.2, 8), AMBER, 1.8, 5.12, 0.9), P(cyl(0.09, 0.09, 1.3, 8), CHROME, -2.9, 4.7, -0.9), P(box(1.2, 0.5, 1.6), BLACK, -3, 4.3, 0.3), P(pipe(0.55, 0.1, 14), IRON, -2.2, 3.4, 1.56),
  // caracol de descarga dobrado, escada, tubo alimentador, picador de palha
  P(bar(0.24, 4.6, 10), c, -2.2, 4.75, 1.35, 0, 0, 0.03), P(cyl(0.3, 0.24, 0.5, 10), BLACK, -4.5, 4.55, 1.35), P(cyl(0.26, 0.26, 1.2, 10), c, 0.1, 4.3, 1.35), ...two.map((s) => rod([2.3, 0.95, 1.25 + s * 0.02 + 0.3], [2.3 + s * 0.28, 2.7, 1.3], 0.06, rim)), ...num(5, (k) => P(box(0.55, 0.05, 0.2), IRON, 2.3, 1.05 + k * 0.36, 1.5 - k * 0.04)),
  P(ext([[1.6, 1.5], [4.75, 0.55], [4.75, 1.45], [2.3, 2.5], [1.6, 2.5]], 1.5, 0.05), c), P(ext([[-4.9, 1.5], [-4.1, 1.6], [-4.2, 2.5], [-4.6, 2.4]], 2.4, 0.04), IRON), ...two.map((s) => P(box(0.05, 0.3, 0.3), TAIL, -4.42, 2.7, s * 1.2)), P(box(5.4, 0.3, 1.6), IRON, -0.8, 1.45, 0), P(pipe(0.2, 3.8, 8), IRON, 1.6, 1.55, 0), P(pipe(0.14, 3.2, 8), IRON, -3.2, 0.9, 0),
  ...two.flatMap((s) => [...wheel(1.6, s * 2.05, 1.48, 1, rim, { lugs: 14, y: 1.55, n: 20 }), ...wheel(-3.2, s * 1.75, 0.86, 0.6, rim, { lugs: 11, y: 0.9 })]), ...(head ? [header(c)] : []),
]);

// ------------------------------------------------------------------ carreta de feno: cavalo bicudo e prancha (medidas do mundo, sem escala)
/** Cavalo mecanico; o pino da prancha fica em x = -3,2. */
export const semi = (c = 0xb02a22) => join([
  ...two.map((s) => P(box(10.4, 0.42, 0.3), BLACK, 0.4, 1.3, s * 0.7)), P(ext([[1.9, 1.6], [6.1, 1.5], [6.3, 1.9], [6.2, 3], [5.9, 3.2], [1.9, 3.62]], 2.3, 0.14), c), ...two.flatMap((s) => [P(ext([[2.4, 2.1], [5.6, 2.1], [5.6, 2.24], [2.4, 2.24]], 0.03, 0), WHITE, 0, 0, s * 1.165), ...num(4, (k) => P(box(0.06, 0.6, 0.03), BLACK, 2.7 + k * 0.24, 2.75, s * 1.165))]), // capo comprido
  P(ext([[-1.5, 1.6], [2.1, 1.6], [2.1, 3.62], [1.62, 5.05], [1.4, 5.2], [-1.35, 5.2], [-1.5, 5.05]], 3.3, 0.12), c), P(box(0.05, 1.3, 1.36), GLASS, 1.9, 4.35, 0.72, 0, 0, 0.325), P(box(0.05, 1.3, 1.36), GLASS, 1.9, 4.35, -0.72, 0, 0, 0.325), P(box(0.03, 0.3, 2.4), SHINE, 1.78, 4.78, 0, 0, 0, 0.325), P(ext([[1.55, 5.02], [2.25, 4.82], [2.25, 4.9], [1.55, 5.16]], 3.2, 0.02), c), // para-brisa em dois e quebra-sol
  ...two.flatMap((s) => [P(ext([[0.1, 3.5], [1.95, 3.5], [1.52, 4.72], [0.1, 4.72]], 0.04, 0), GLASS, 0, 0, s * 1.665), P(ext([[0.3, 3.7], [0.7, 3.7], [0.5, 4.6], [0.3, 4.6]], 0.02, 0), SHINE, 0, 0, s * 1.695), P(box(0.04, 3, 0.03), BLACK, 0, 3.2, s * 1.665), P(box(0.04, 1.9, 0.03), BLACK, 2, 2.6, s * 1.665), P(box(0.34, 0.08, 0.08), CHROME, 0.3, 3.2, s * 1.7), P(ext([[-1.4, 2.5], [2, 2.5], [2, 2.72], [-1.4, 2.72]], 0.03, 0), WHITE, 0, 0, s * 1.665), P(ext([[-1.1, 3.6], [-0.35, 3.6], [-0.35, 4.6], [-1.1, 4.6]], 0.03, 0), GLASS, 0, 0, s * 1.665),
    rod([1.9, 4.5, s * 1.68], [2.05, 4.5, s * 2.15], 0.06, CHROME), rod([1.9, 3.6, s * 1.68], [2.05, 3.7, s * 2.15], 0.06, CHROME), P(box(0.12, 1.1, 0.34), CHROME, 2.05, 4.1, s * 2.2), P(cyl(0.17, 0.17, 5.2, 10), CHROME, -1.75, 4.1, s * 1.35), P(cyl(0.24, 0.24, 2, 10), 0xaab0b4, -1.75, 3.1, s * 1.35), P(cyl(0.18, 0.14, 0.4, 10), IRON, -1.83, 6.85, s * 1.35, 0, 0, 0.4), // retrovisor e chamine
    P(bar(0.56, 2.7, 14), CHROME, 0.3, 1.15, s * 1.5), ...two.map((e) => P(bar(0.59, 0.12, 14), IRON, 0.3 + e * 0.85, 1.15, s * 1.5)), P(box(1.1, 0.08, 0.5), IRON, 2.25, 1.35, s * 1.62), P(box(1.1, 0.08, 0.5), IRON, 2.25, 0.85, s * 1.66), // tanque e estribo
    P(ext([...arc(4.6, 1, 1.36, -0.1, 2.9, 8), ...arc(4.6, 1, 1.2, 2.9, -0.1, 8)], 0.86, 0.05), c, 0, 0, s * 1.62), ...lamp(5.98, 1.95, s * 1.62, 0.24), P(box(0.1, 0.14, 0.4), AMBER, 5.95, 1.58, s * 1.62), P(box(0.08, 1, 1), RUBBER, -5.4, 0.95, s * 1.45), P(box(0.08, 0.2, 0.5), TAIL, -4.98, 1.5, s * 0.8), P(cyl(0.09, 0.05, 0.5, 8).rotateZ(-Math.PI / 2), CHROME, 0.9, 5.34, s * 0.5)]),
  P(box(0.12, 1.7, 1.9), BLACK, 6.27, 2.35, 0), ...num(8, (k) => P(box(0.1, 1.6, 0.06), CHROME, 6.35, 2.35, -0.84 + k * 0.24)), ...two.map((s) => P(box(0.16, 1.86, 0.12), CHROME, 6.34, 2.35, s * 0.98)), P(box(0.16, 0.14, 2.08), CHROME, 6.34, 3.24, 0), P(box(0.36, 0.62, 4), CHROME, 6.6, 1.05, 0), P(box(0.04, 0.26, 0.7), WHITE, 6.8, 1.05, 0), ...num(5, (k) => P(box(0.14, 0.12, 0.2), AMBER, 1.35, 5.26, -1.2 + k * 0.6)), P(cyl(0.95, 0.95, 0.16, 14), IRON, -3.2, 1.62, 0),
  ...two.flatMap((s) => [...wheel(4.6, s * 1.62, 1, 0.56, CHROME, { n: 18 }), ...[-2.3, -4.4].flatMap((x) => [...wheel(x, s * 1.62, 1, 0.5, CHROME, { n: 18 }), ...wheel(x, s * 1.02, 1, 0.5, IRON, { n: 14 })])]), ...[-2.3, -4.4, 4.6].map((x) => P(pipe(0.18, 3, 8), IRON, x, 1, 0)),
]);
/** Prancha de madeira com o pino em x = 0 (mesma altura do cavalo) e a traseira em x = -16,4; piso em `HAY_DECK`. */
export const HAY_DECK = 2.12;
export const hayTrailer = () => join([
  ...num(16, (k) => P(box(1.02, 0.14, 4.1), k % 3 ? 0xa07a4c : 0x8a6640, 0.65 - k * 1.06, 2.03, 0)), ...two.flatMap((s) => [P(box(17.2, 0.34, 0.14), 0xb02a22, -7.8, 1.92, s * 2.08), P(box(16.4, 0.5, 0.24), IRON, -7.9, 1.62, s * 0.7), ...num(9, (k) => P(box(0.1, 0.12, 0.04), k ? AMBER : TAIL, -15.8 + k * 1.9, 1.92, s * 2.16)), ...num(7, (k) => P(box(0.12, 0.26, 0.2), IRON, -14.6 + k * 2.3, 1.66, s * 2)), P(box(0.24, 1.3, 0.24), IRON, -2.6, 1, s * 0.9), P(box(0.5, 0.1, 0.5), IRON, -2.6, 0.34, s * 0.9), P(box(0.08, 0.9, 1), RUBBER, -16.2, 0.95, s * 1.4), P(box(0.08, 0.2, 0.6), TAIL, -16.44, 1.7, s * 1.5)]),
  ...num(8, (k) => P(box(0.14, 0.3, 3.9), IRON, -1 - k * 2, 1.76, 0)), ...num(5, (k) => P(box(0.14, 2.8, 0.18), DARK, 1.12, 3.3, -1.9 + k * 0.95)), ...num(4, (k) => P(box(0.1, 0.24, 4), WOOD, 1.02, 2.5 + k * 0.68, 0)), ...num(5, (k) => P(box(0.14, 2.3, 0.18), DARK, -16.3, 3.05, -1.9 + k * 0.95)), ...num(3, (k) => P(box(0.1, 0.24, 4), WOOD, -16.2, 2.5 + k * 0.68, 0)), P(box(0.12, 0.3, 4), WHITE, -16.46, 1.36, 0), ...num(5, (k) => P(box(0.03, 0.3, 0.4), TAIL, -16.53, 1.36, -1.6 + k * 0.8)),
  ...[-12.6, -14.8].flatMap((x) => [P(pipe(0.18, 3, 8), IRON, x, 1, 0), ...two.flatMap((s) => [...wheel(x, s * 1.62, 1, 0.5, CHROME, { n: 18 }), ...wheel(x, s * 1.02, 1, 0.5, IRON, { n: 14 })])]),
]);
/** Fardo redondo de pe na roda: camadas enroladas nas faces, amarras e palha solta. Raio 1,25, eixo em z. */
export const roundBale = () => join([P(pipe(1.25, 1.8, 18), 0xffffff, 0, 1.25, 0), ...[1.08, 0.82, 0.56, 0.3].flatMap((r, k) => two.map((s) => P(new THREE.CircleGeometry(r, 12).rotateY(s > 0 ? 0 : Math.PI), k % 2 ? 0xf4e6c0 : 0xc8ac74, 0, 1.25, s * (0.92 + k * 0.015)))), ...[-0.55, 0, 0.55].map((z) => P(new THREE.CylinderGeometry(1.265, 1.265, 0.05, 18, 1, true).rotateX(Math.PI / 2), 0xb49a62, 0, 1.25, z)), ...num(5, (k) => P(box(0.05, 0.03, 0.5), 0xf0dca4, Math.cos(k * 1.26) * 1.27, 1.25 + Math.sin(k * 1.26) * 1.27, (k % 3 - 1) * 0.45, 0, k, 1.26 * k))]);
export const squareBale = () => join([P(box(2.2, 1.05, 1.1), 0xffffff, 0, 0.53, 0), P(box(0.07, 1.08, 1.13), 0xb08a48, -0.5, 0.53, 0), P(box(0.07, 1.08, 1.13), 0xb08a48, 0.5, 0.53, 0), ...num(5, (k) => P(box(0.5, 0.05, 0.05), 0xe8d49c, -0.8 + k * 0.4, 1.06, (k % 3 - 1) * 0.36, 0, k * 1.3, 0.06))]);

/** Carroca de implementos: chassi, laterais de tabua, para-lama, cambao e pneus; centro em x = 0. */
export const wagon = (c, w = 5, d = 2.4, h = 1) => [P(box(w, 0.16, d), DARK, 0, 1.12, 0), ...two.flatMap((s) => [...num(3, (k) => P(box(w, h / 3 - 0.05, 0.1), c, 0, 1.3 + (k + 0.4) * (h / 3), s * d / 2)), ...num(4, (k) => P(box(0.12, h + 0.3, 0.1), DARK, -w / 2 + 0.2 + k * ((w - 0.4) / 3), 1.25 + h / 2, s * (d / 2 + 0.09))), P(box(w * 0.9, 0.2, 0.16), IRON, 0, 0.94, s * d * 0.3)]), ...two.flatMap((e) => num(3, (k) => P(box(0.1, h / 3 - 0.05, d), c, e * w / 2, 1.3 + (k + 0.4) * (h / 3), 0))), rod([-w / 2, 0.92, 0], [-w / 2 - 1.5, 0.55, 0], 0.14, IRON), P(cyl(0.05, 0.05, 0.6, 6), IRON, -w / 2 - 1.1, 0.35, 0), ...[-w * 0.3, w * 0.3].flatMap((x) => [P(pipe(0.08, d + 0.2, 6), IRON, x, 0.62, 0), ...two.flatMap((s) => wheel(x, s * d * 0.54, 0.62, 0.28, 0xd8b030, { n: 14 }))])];

// ------------------------------------------------------------------ ferrovia
const bogie = (x, r = 0.5) => [...two.flatMap((s) => [P(ext([[-1.5, 0.45], [-1.1, 0.32], [-0.5, 0.5], [0.5, 0.5], [1.1, 0.32], [1.5, 0.45], [1.4, 0.8], [-1.4, 0.8]], 0.16, 0), IRON, x, 0, s * 1.18), P(new THREE.CylinderGeometry(0.16, 0.16, 0.4, 7, 1, true), 0x6a5a4a, x - 0.2, 0.62, s * 1.24), P(new THREE.CylinderGeometry(0.16, 0.16, 0.4, 7, 1, true), 0x6a5a4a, x + 0.2, 0.62, s * 1.24), ...two.flatMap((e) => [P(new THREE.CylinderGeometry(r, r, 0.16, 14, 1, true).rotateX(Math.PI / 2), 0x3a3634, x + e * 0.95, r, s * 0.98), P(new THREE.CircleGeometry(r, 14).rotateY(s > 0 ? 0 : Math.PI), 0x3a3634, x + e * 0.95, r, s * 1.06), P(new THREE.CircleGeometry(r * 1.12, 14).rotateY(s > 0 ? 0 : Math.PI), 0x8a8a8a, x + e * 0.95, r, s * 0.9), P(new THREE.CircleGeometry(r * 1.12, 14).rotateY(s > 0 ? Math.PI : 0), 0x8a8a8a, x + e * 0.95, r, s * 0.89), P(box(0.2, 0.2, 0.3), RUST, x + e * 0.95, r, s * 1.24)])]), P(box(0.5, 0.3, 2.3), IRON, x, 0.9, 0)];
const coupler = (l) => two.flatMap((e) => [P(box(0.7, 0.22, 0.26), IRON, e * (l / 2 + 0.3), 1, 0), P(box(0.24, 0.36, 0.42), 0x5a4a40, e * (l / 2 + 0.62), 1, 0)]);
const ladder = (x, z, y0, y1, c = 0xd8d0c8) => [...two.map((e) => P(box(0.05, y1 - y0, 0.05), c, x + e * 0.2, (y0 + y1) / 2, z)), ...num(Math.floor((y1 - y0) / 0.42), (k) => two.map((s) => flat(0.4, 0.05, c, x, y0 + 0.25 + k * 0.42, z + s * 0.02, s))).flat()];
/** Vagao fechado de 13 u: chapas com nervura, porta corredica com trilho, passadico, escadas e truques. */
export const boxcar = () => join([
  P(box(12.8, 3.3, 2.94), 0xffffff, 0, 3, 0), ...num(15, (k) => P(box(0.12, 3.3, 3.06), 0xdcd4cc, -6.2 + k * 0.886, 3, 0)), ...two.flatMap((s) => [P(box(2.7, 2.95, 0.12), 0xe8e0d6, 0, 2.9, s * 1.56), ...num(4, (k) => P(box(2.6, 0.1, 0.08), 0xc4bab0, 0, 1.75 + k * 0.76, s * 1.64)), P(box(5.4, 0.12, 0.14), IRON, 1.3, 4.44, s * 1.58), P(box(5.4, 0.12, 0.14), IRON, 1.3, 1.4, s * 1.58), P(box(0.1, 0.7, 0.1), IRON, -1.1, 2.8, s * 1.68), P(box(1.7, 0.5, 0.03), WHITE, -4.2, 3.6, s * 1.55), P(box(1.1, 0.16, 0.03), WHITE, -4.4, 3.15, s * 1.55), P(box(12.4, 0.26, 0.03), RUST, 0, 1.5, s * 1.55), ...ladder(6, s * 1.62, 1.2, 4.6), ...ladder(-6, s * 1.62, 1.2, 4.6)]),
  P(ext([[-1.6, 0], [1.6, 0], [1.2, 0.26], [0, 0.4], [-1.2, 0.26]], 13, 0.02).rotateY(Math.PI / 2), 0x7a746c, 0, 4.64, 0), P(box(12.6, 0.06, 0.6), 0xa8a29a, 0, 5.08, 0), P(box(12.6, 0.4, 1.2), IRON, 0, 1.15, 0), ...bogie(-4.4), ...bogie(4.4), ...coupler(13), P(pipe(0.34, 0.08, 12), IRON, 6.46, 3.4, 0, 0, Math.PI / 2),
]);
/** Vagao graneleiro: corpo nervurado com a ponta inclinada, funis embaixo, grao em cima e passadico. */
export const hopperCar = () => join([
  P(ext([[-5.8, 2.5], [-4.6, 1.75], [4.6, 1.75], [5.8, 2.5], [5.8, 4.6], [-5.8, 4.6]], 2.96, 0.05), 0xffffff), ...num(11, (k) => two.map((s) => P(box(0.14, 2.7, 0.14), 0xd0ccc4, -5 + k, 3.2, s * 1.52))).flat(), ...num(3, (k) => P(new THREE.CylinderGeometry(1.7, 0.5, 1.1, 4).rotateY(Math.PI / 4), 0xd8d4cc, -3 + k * 3, 1.35, 0)), ...num(3, (k) => P(box(0.8, 0.12, 1), IRON, -3 + k * 3, 0.76, 0)), P(ext([[-5.6, 0], [5.6, 0], [4.6, 0.36], [2, 0.26], [0, 0.42], [-2.4, 0.26], [-4.6, 0.36]], 2.5, 0.2), 0xd8ae48, 0, 4.52, 0),
  ...two.flatMap((s) => [P(box(11.7, 0.16, 0.2), 0xc4bfb6, 0, 4.66, s * 1.5), P(box(2.4, 0.6, 0.03), WHITE, -2.5, 3.7, s * 1.51), P(box(12.6, 0.34, 0.2), IRON, 0, 1.25, s * 0.9), ...ladder(5.6, s * 1.56, 1.2, 4.8), rod([s * 6.1, 1.3, 1.2], [s * 5.7, 2.6, 1.2], 0.12, IRON), rod([s * 6.1, 1.3, -1.2], [s * 5.7, 2.6, -1.2], 0.12, IRON)]), ...bogie(-4.6), ...bogie(4.6), ...coupler(12.6),
]);
/** Locomotiva de 16 u: capo com grades, cabine com janelas, nariz listrado, corrimao, ventiladores e tanque. */
export const diesel = (B = 0x2f6fae, Y = 0xf2c230) => join([
  P(box(15.6, 0.5, 3), IRON, 0, 1.55, 0), P(ext([[-7.1, 1.8], [2.7, 1.8], [2.7, 4.5], [2.5, 4.7], [-6.9, 4.7], [-7.1, 4.5]], 2.2, 0.1), B), P(ext([[2.6, 1.8], [5.7, 1.8], [5.7, 5.1], [5.4, 5.45], [2.9, 5.45], [2.6, 5.2]], 3, 0.1), B), P(ext([[5.6, 1.8], [7.5, 1.8], [7.5, 3.2], [7.1, 3.7], [5.6, 3.9]], 2.2, 0.12), B), // capo, cabine e nariz
  P(ext([[2.5, 5.45], [5.85, 5.45], [5.7, 5.62], [2.7, 5.62]], 3.16, 0.03), Y), ...two.flatMap((s) => [P(ext([[-6.9, 2.5], [2.6, 2.5], [2.6, 2.75], [-6.9, 2.75]], 0.03, 0), Y, 0, 0, s * 1.115), P(box(1, 0.95, 0.04), GLASS, 3.5, 4.5, s * 1.52), P(box(0.9, 0.95, 0.04), GLASS, 4.75, 4.5, s * 1.52), P(box(0.3, 0.7, 0.03), SHINE, 3.3, 4.55, s * 1.545), P(box(0.9, 2.2, 0.04), Y, 4.75, 2.9, s * 1.515), P(box(0.05, 0.9, 1), GLASS, 5.73, 4.5, s * 0.72), P(box(0.05, 0.9, 1), GLASS, 2.57, 5.0, s * 0.72), ...num(5, (k) => P(box(1, 1.3, 0.04), BLACK, -6.2 + k * 1.7, 3.6, s * 1.115)), ...num(5, (k) => num(4, (j) => P(box(1, 0.05, 0.05), 0x5a6268, -6.2 + k * 1.7, 3.15 + j * 0.3, s * 1.14))).flat(),
    ...num(9, (k) => P(box(0.06, 1.1, 0.06), Y, -7.4 + k * 1.2, 2.35, s * 1.46)), P(box(9.8, 0.06, 0.06), Y, -2.6, 2.9, s * 1.46), P(box(15.6, 0.16, 0.04), Y, 0, 1.6, s * 1.52), ...lamp(7.5, 2.2, s * 0.8, 0.15), P(box(0.4, 0.06, 0.5), IRON, 6.6, 0.75, s * 1.4), P(box(0.4, 0.06, 0.5), IRON, 6.6, 1.15, s * 1.4)]),
  ...lamp(5.75, 5.15, 0.16, 0.16), ...lamp(5.75, 5.15, -0.16, 0.16), ...num(6, (k) => P(box(0.05, 1.5, 0.24), k % 2 ? Y : BLACK, 7.53, 2.55, -0.92 + k * 0.37, 0.35)), P(ext([[7.3, 0.35], [8.1, 0.45], [7.7, 1.4], [7.3, 1.4]], 3, 0.04), Y), ...[-6, -4.2, -2.4].flatMap((x) => [P(cyl(0.72, 0.76, 0.24, 14), IRON, x, 4.8, 0), P(cyl(0.58, 0.58, 0.28, 12), 0x5a6268, x, 4.8, 0)]), P(cyl(0.24, 0.3, 0.5, 10), BLACK, -0.2, 4.9, 0), P(box(0.9, 0.3, 0.5), IRON, 1.4, 4.8, 0), ...num(3, (k) => P(bar(0.09, 0.5, 8), CHROME, 3.4, 5.76, -0.24 + k * 0.24)),
  P(ext([[-1.7, 0.7], [1.7, 0.7], [1.9, 0.95], [1.9, 1.35], [-1.9, 1.35], [-1.9, 0.95]], 2.5, 0.05), 0x2a2d30), ...bogie(-5.6, 0.6), ...bogie(-3.7, 0.6), ...bogie(3.7, 0.6), ...bogie(5.6, 0.6), ...coupler(15.2),
]);

// ------------------------------------------------------------------ aviao agricola, em partes (a queda as separa)
export const planeParts = (Y = 0xf2c020, B = 0x2f6fae) => ({
  body: join([
    P(ext([[-5.9, 0.35], [-2.2, -0.5], [2.6, -0.95], [3.7, -0.85], [3.7, 0.85], [2.2, 1], [1.2, 1.05], [-1.6, 0.95], [-5.9, 0.7]], 1.5, 0.28), Y), P(ext([[-5.6, 0.28], [2.6, -0.3], [2.6, 0], [-5.6, 0.5]], 1.54, 0.02), B), // fuselagem que afina para a cauda, faixa azul
    P(ext([[-1.5, 0.95], [1, 1], [0.55, 1.75], [0.2, 1.9], [-0.7, 1.85]], 0.98, 0.1), GLASS), ...[-0.75, 0.15].map((x) => P(ext([[x, 0.98], [x + 0.08, 0.98], [x + 0.08, 1.93], [x, 1.9]], 1.02, 0), Y)), P(box(0.5, 0.06, 0.7), BLACK, 1.95, 1.05, 0), // cabine alta e boca do tanque
    P(bar(0.92, 0.9, 16), Y, 4.05, 0, 0), P(bar(0.95, 0.1, 16), CHROME, 4.5, 0, 0), P(bar(0.8, 0.12, 14), BLACK, 4.52, 0, 0), ...num(9, (k) => P(box(0.16, 0.2, 0.2), 0x8a8f94, 4.56, Math.cos(k * 0.698) * 0.52, Math.sin(k * 0.698) * 0.52)), P(new THREE.ConeGeometry(0.28, 0.6, 12).rotateZ(-Math.PI / 2), 0xd03a2a, 4.95, 0, 0), ...num(3, (k) => P(box(0.1, 2.1, 0.26).rotateY(0.4).translate(0, 1.05, 0).rotateX(k * 2.094), 0x26282b, 4.8, 0, 0)), ...num(3, (k) => P(box(0.12, 0.3, 0.27).rotateY(0.4).translate(0, 1.98, 0).rotateX(k * 2.094), Y, 4.8, 0, 0)), P(bar(0.1, 1.3, 8), IRON, 3.4, -0.7, 0.72),
    ...two.flatMap((s) => [rod([1.7, -0.8, s * 0.6], [1.75, -1.65, s * 1.35], 0.16, Y), ...wheel(1.75, s * 1.45, 0.5, 0.26, CHROME, { y: -1.7, n: 14 })]), ...wheel(-5.1, 0.01, 0.2, 0.14, CHROME, { y: -0.12, n: 10 }), rod([-5, 0.3, 0], [-5.1, -0.1, 0], 0.08, IRON),
  ]),
  wing: (s) => join([
    P(ext([[-1.15, 0.02], [-0.4, -0.12], [0.8, -0.13], [1.12, 0], [0.8, 0.15], [-0.2, 0.16]], 6.8, 0.03), Y, 0, 0, s * 3.4), P(ext([[-0.95, 0.02], [-0.3, -0.11], [0.6, -0.12], [0.86, 0], [0.6, 0.14], [-0.2, 0.15]], 0.5, 0.05), B, 0, 0, s * 7), P(ext([[-1.17, 0], [-0.4, -0.14], [0.82, -0.15], [1.14, 0], [0.82, 0.17], [-0.2, 0.18]], 0.9, 0.01), B, 0, 0, s * 5.8), P(box(0.5, 0.03, 2.6), WHITE, -0.95, 0.1, s * 5, 0, 0, 0.1), P(box(0.03, 0.02, 6.4), IRON, -0.7, 0.15, s * 3.4),
    P(bar(0.04, 0.1, 6), CHROME, 0, 0, 0), P(pipe(0.05, 6, 6), CHROME, -1.2, -0.36, s * 3.6), ...num(9, (k) => P(cyl(0.05, 0.03, 0.18, 6), IRON, -1.2, -0.46, s * (0.9 + k * 0.68))), ...num(3, (k) => rod([-0.6, -0.08, s * (1.2 + k * 2.2)], [-1.2, -0.36, s * (1.2 + k * 2.2)], 0.05, CHROME)), // barra de pulverizacao
    ...num(4, (k) => P(box(0.5, 0.07, 0.5), k % 2 ? CHROME : 0x8a8f94, -0.8 + k * 0.5, 0.05, -s * 0.08, 0.3 * k, k * 0.7, 0.2)),
  ]),
  tail: join([P(ext([[-0.7, -0.05], [0.5, -0.06], [0.7, 0], [0.5, 0.07], [-0.4, 0.07]], 4.6, 0.02), Y), ...two.map((s) => P(ext([[-0.72, -0.04], [-0.3, -0.07], [-0.3, 0.09], [-0.72, 0.06]], 1.9, 0.01), B, 0, 0, s * 1.1)), P(ext([[-0.95, 0], [0.75, 0], [-0.05, 1.9], [-0.85, 2]], 0.16, 0.04), Y), P(ext([[-1, 0.15], [-0.5, 0.15], [-0.5, 1.96], [-0.9, 2.02]], 0.2, 0.02), B), ...two.map((s) => rod([0, 0.05, s * 1.5], [-0.2, 1.1, s * 0.06], 0.05, CHROME))]),
});

/** Material em que so a pintura branca recebe a cor da instancia: vidro, pneu, cromado e farol guardam a propria cor. */
export const paintMat = (o = {}) => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.12, ...o });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
    #ifdef USE_INSTANCING_COLOR
      vColor.rgb = color.rgb * mix( vec3( 1.0 ), instanceColor.rgb, step( 0.97, min( color.r, min( color.g, color.b ) ) ) );
    #endif`); };
  m.customProgramCacheKey = () => 'faz-paint';
  return m;
};
