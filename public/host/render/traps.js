// Objetos que caem na pista (sim/traps.js): em pe na beira, tremem com sombra no chao durante o aviso, caem e voltam
// quando o obstaculo some. Plano 2.0: quedas com efeito proprio (a arvore gira ao tombar, o poste arrebenta os fios,
// a fachada solta tijolos, o guindaste balanca antes de soltar), tipos novos para os mapas reais e barris em cadeia
// com tampas, chapas, fogo e fumaca (FX.barrelBlast). Os pedacos voam pelo FX da pagina (TV ou celular).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { leafyCrownGeometry } from './world.js';
import { FX } from './fx.js';
import { europaTrap } from './europaTraps.js';
import { FAZENDA_MODEL, FAZENDA_OWN } from './fazendaTraps.js';
import { makeStyleIconMaterial, animateStyleIcon } from './styleIcons.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const hash = (n) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };

/** Textura da sombra: tronco fino e copa larga na ponta, bordas bem suaves (alfa). */
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.filter = 'blur(5px)';
  x.fillStyle = '#fff';
  x.beginPath(); x.ellipse(95, 32, 92, 5, 0, 0, Math.PI * 2); x.fill(); // tronco
  x.beginPath(); x.ellipse(205, 32, 44, 22, 0, 0, Math.PI * 2); x.fill(); // copa
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const BREAK = 1.3; // altura do corte no tronco (u)
const FALL_K = 30; // aceleracao da queda: ~0,35 s do tranco ate o chao
const chargeGeo = new THREE.BoxGeometry(0.9, 0.6, 0.5);
const chargeMat = new THREE.MeshStandardMaterial({ color: 0x3a2a22, emissive: 0xff2200, emissiveIntensity: 0.2, roughness: 0.6 });

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r0, r1, h, n = 8) => new THREE.CylinderGeometry(r0, r1, h, n);

/** Placa (canvas) com texto inventado, sem marca real: outdoor, letreiro de loja e banca. */
function textTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function adTexture(seed) {
  const ads = [['OFICINA DO ZÉ', 'PNEU • FREIO • SOM', '#d8342a', '#ffd34a'], ['POSTO 24H', 'CAFÉ E PASTEL', '#1f5fae', '#ffffff'], ['SORVETE GELADO', 'LOGO ALI', '#2f9c5a', '#fff3c4'], ['MOTEL ESTRELA', 'TV • AR', '#7a2a8c', '#ffcf3a']];
  const [t1, t2, bg, fg] = ads[seed % ads.length];
  return textTexture(512, 224, (x) => {
    x.fillStyle = bg; x.fillRect(0, 0, 512, 224);
    x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 170, 512, 54);
    x.fillStyle = fg; x.textAlign = 'center';
    x.font = 'bold 66px sans-serif'; x.fillText(t1, 256, 100);
    x.font = 'bold 36px sans-serif'; x.fillText(t2, 256, 208);
  });
}
function shopTexture(seed) {
  const shops = [['PADARIA', 'PÃO QUENTE', '#f6e7c8', '#b5371f'], ['FARMÁCIA', 'ABERTA 24H', '#ffffff', '#1d8a4a'], ['AÇOUGUE', 'BOI BOM', '#b8231c', '#ffffff'], ['LANCHONETE', 'X-TUDO', '#ffcf2e', '#c2281c']];
  const [t1, t2, bg, fg] = shops[seed % shops.length];
  return textTexture(512, 192, (x) => {
    x.fillStyle = bg; x.fillRect(0, 0, 512, 192);
    x.strokeStyle = fg; x.lineWidth = 10; x.strokeRect(8, 8, 496, 176);
    x.fillStyle = fg; x.textAlign = 'center';
    x.font = 'bold 84px sans-serif'; x.fillText(t1, 256, 104);
    x.font = 'bold 40px sans-serif'; x.fillText(t2, 256, 164);
  });
}
function newsTexture() {
  return textTexture(256, 128, (x) => {
    x.fillStyle = '#1f6b3a'; x.fillRect(0, 0, 256, 128);
    x.fillStyle = '#ffe14a'; x.textAlign = 'center';
    x.font = 'bold 44px sans-serif'; x.fillText('BANCA', 128, 56);
    x.font = 'bold 26px sans-serif'; x.fillText('JORNAIS • REVISTAS', 128, 104);
  });
}

/** Junta as pecas de um modelo em uma malha por material (menos chamadas de desenho). */
function parts() {
  const buckets = new Map(), m4 = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  return {
    add(geo, mat, x, y, z, ry = 0, rx = 0, rz = 0) {
      const g = geo.clone();
      g.applyMatrix4(m4.makeRotationFromEuler(e.set(rx, ry, rz)).setPosition(x, y, z));
      if (!buckets.has(mat)) buckets.set(mat, []);
      buckets.get(mat).push(g);
    },
    build(shadow = true) {
      const g = new THREE.Group();
      for (const [mat, list] of buckets) {
        const m = new THREE.Mesh(list.length > 1 ? mergeGeometries(list.some((q) => !q.index) ? list.map((q) => (q.index ? q.toNonIndexed() : q)) : list) : list[0], mat);
        m.castShadow = shadow && !mat.transparent; m.receiveShadow = true;
        g.add(m);
      }
      return g;
    },
  };
}

/**
 * Objeto que tomba pela base (fora a arvore). Coordenadas do pivo: base quebrada em y = 0, topo em y = H - BREAK.
 * `dir` = para onde cai (rumo a pista), `tan` = ao longo da pista. Devolve um Group para pendurar no pivo.
 */
function fallingModel(kind, H, dir, tan, M, seed, out) {
  const P = parts(), top = H - BREAK;
  const yT = -Math.atan2(tan.z, tan.x), yD = -Math.atan2(dir.z, dir.x); // eixo x local ao longo da pista / rumo a pista
  const at = (a, b) => [tan.x * a + dir.x * b, tan.z * a + dir.z * b]; // a ao longo da pista, b rumo a pista
  if (kind === 'pole') { // poste de concreto: braco de luz sobre a pista e cruzeta da fiacao (os fios seguem pela pista)
    P.add(cyl(0.36, 0.5, top), M.concrete, 0, top / 2, 0);
    P.add(box(2.8, 0.22, 0.22), M.steel, dir.x * 1.3, top - 0.6, dir.z * 1.3, yD);
    P.add(box(0.9, 0.25, 0.5), M.lamp, dir.x * 2.6, top - 0.8, dir.z * 2.6, yD);
    P.add(box(3.2, 0.18, 0.18), M.wood, 0, top - 1.8, 0, yD);
    for (const b of [-1.4, 0, 1.4]) { const [x, z] = at(0, b); P.add(cyl(0.09, 0.09, 0.35, 5), M.lamp, x, top - 1.6, z); }
    out.wires = [-1.4, 0, 1.4].map((b) => ({ b, y: top - 1.45 }));
  } else if (kind === 'lamppost') { // poste de luz de rua: tubo de aco, braco curvo sobre a pista, luminaria acesa e fios
    P.add(cyl(0.18, 0.3, top), M.galv, 0, top / 2, 0);
    P.add(cyl(0.34, 0.34, 1.2, 10), M.galv, 0, 0.6, 0);
    P.add(box(4.8, 0.16, 0.16), M.galv, dir.x * 2.35, top + 0.28, dir.z * 2.35, yD, 0, 0.12); // braco subindo sobre a pista
    P.add(box(1.5, 0.35, 0.7), M.galv, dir.x * 4.8, top + 0.55, dir.z * 4.8, yD);
    out.glow = { x: dir.x * 4.8, y: top + 0.33, z: dir.z * 4.8, yD };
    P.add(box(1.2, 0.12, 1.4), M.galv, 0, top - 2.6, 0, yD);
    out.wires = [-0.55, 0.55].map((b) => ({ b, y: top - 2.45 }));
  } else if (kind === 'billboard') { // outdoor: duas pernas de aco e a placa no alto
    for (const a of [-2.6, 2.6]) { const [x, z] = at(a, 0); P.add(cyl(0.2, 0.24, top - 2), M.steel, x, (top - 2) / 2, z); }
    P.add(box(9, 4, 0.25), M.steel, 0, top - 1.6, 0, yT);
    const ad = new THREE.MeshStandardMaterial({ map: adTexture(seed), roughness: 0.7 });
    for (const s of [1, -1]) P.add(new THREE.PlaneGeometry(8.8, 3.8), ad, -dir.x * 0.14 * s, top - 1.6, -dir.z * 0.14 * s, yT + (s > 0 ? 0 : Math.PI)); // yT olha para fora da pista
    P.add(box(9.2, 0.18, 0.9), M.steel, -dir.x * 0.4, top - 3.7, -dir.z * 0.4, yT);
  } else if (kind === 'tank') { // caixa d'agua: torre de quatro pes com travessas e o tanque redondo em cima
    const leg = top - 3.6;
    for (const [a, b] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) { const [x, z] = at(a, b); P.add(cyl(0.14, 0.16, leg, 6), M.steel, x, leg / 2, z); }
    for (let y = 2; y < leg; y += 3) P.add(box(2.6, 0.12, 2.6), M.steelDark, 0, y, 0, yT);
    P.add(cyl(2.1, 2.1, 3.2, 14), M.tank, 0, leg + 1.6, 0);
    P.add(new THREE.ConeGeometry(2.25, 1.1, 14), M.tank, 0, leg + 3.75, 0);
  } else if (kind === 'scaffold') { // andaime: quatro montantes, travessas, pranchas e tela verde de obra
    for (const [a, b] of [[-2.2, -0.7], [2.2, -0.7], [-2.2, 0.7], [2.2, 0.7]]) { const [x, z] = at(a, b); P.add(cyl(0.07, 0.07, top, 5), M.steel, x, top / 2, z); }
    for (let y = 2; y < top; y += 2.2) {
      P.add(box(4.6, 0.12, 1.5), M.plank, 0, y, 0, yT);
      P.add(box(4.6, 0.06, 0.06), M.steel, -dir.x * 0.7, y + 1, -dir.z * 0.7, yT);
    }
    P.add(new THREE.PlaneGeometry(4.6, top - 1), M.net, -dir.x * 0.78, top / 2, -dir.z * 0.78, yT);
  } else if (kind === 'facade') { // fachada de sobrado: parede de tijolo com janelas, porta e beiral
    P.add(box(9, top, 0.6), M.brick, 0, top / 2, 0, yT);
    for (let y = 2.2; y < top - 1.5; y += 3.2) for (const a of [-2.8, 0, 2.8]) {
      const [x, z] = at(a, 0);
      if (y < 3 && a === 0) { P.add(box(1.4, 2.4, 0.7), M.wood, x, 1.2, z, yT); continue; }
      P.add(box(1.4, 1.6, 0.7), M.glass, x, y + 0.6, z, yT);
      P.add(box(1.7, 0.18, 0.8), M.concrete, x, y - 0.25, z, yT); // peitoril
    }
    P.add(box(9.6, 0.4, 1.4), M.concrete, dir.x * 0.3, top + 0.1, dir.z * 0.3, yT);
  } else if (kind === 'shopsign') { // letreiro de loja alto (totem) em dois pes, caixa luminosa com o nome e neon na borda
    for (const a of [-3, 3]) { const [x, z] = at(a, 0); P.add(box(0.45, top - 1.5, 0.45), M.steelDark, x, (top - 1.5) / 2, z, yT); }
    P.add(box(8.6, 3.8, 0.7), M.steelDark, 0, top - 1.9, 0, yT);
    const face = new THREE.MeshStandardMaterial({ map: shopTexture(seed), roughness: 0.5, emissive: 0xffffff, emissiveMap: shopTexture(seed), emissiveIntensity: 0.35 });
    for (const s of [1, -1]) P.add(new THREE.PlaneGeometry(8.3, 3.5), face, dir.x * 0.37 * s, top - 1.9, dir.z * 0.37 * s, yT + (s > 0 ? Math.PI : 0));
    P.add(box(8.8, 0.14, 0.8), M.neon, 0, top + 0.05, 0, yT);
    P.add(box(8.8, 0.14, 0.8), M.neon, 0, top - 3.85, 0, yT);
  } else if (kind === 'palm') { // coqueiro da orla: tronco anelado, folhas arqueadas e cocos
    for (let k = 0; k < 7; k++) P.add(cyl(0.3 - k * 0.015, 0.34 - k * 0.015, top / 7 + 0.1, 8), k % 2 ? M.wood : M.plank, 0, (top * (k + 0.5)) / 7, 0);
    for (let k = 0; k < 11; k++) { const a = (k / 11) * 6.283, c = Math.cos(a), s = Math.sin(a), up = k % 2 ? 0.35 : 0; P.add(box(2.6, 0.08, 0.9), M.leaf, c * 1.3, top + 0.35 + up, s * 1.3, -a, 0, 0.25 + up); P.add(box(2.6, 0.08, 0.6), M.leaf, c * 3.5, top + 0.1 + up, s * 3.5, -a, 0, -0.5); }
    for (let k = 0; k < 5; k++) P.add(new THREE.IcosahedronGeometry(0.32, 0), M.wood, Math.cos(k * 1.26) * 0.45, top - 0.3, Math.sin(k * 1.26) * 0.45);
  } else if (kind === 'pine') { // araucaria da serra: tronco reto e copa em taca
    P.add(cyl(0.3, 0.6, top), M.wood, 0, top / 2, 0);
    for (let l = 0; l < 4; l++) for (let k = 0; k < 9; k++) { const a = k * 0.698 + l, r = 3.6 - l * 0.6; P.add(box(r, 0.18, 0.18), M.wood, Math.cos(a) * r / 2, top * 0.55 + l * 1.5, Math.sin(a) * r / 2, -a, 0, 0.2); P.add(new THREE.IcosahedronGeometry(1.0 - l * 0.1, 0), M.leafDark, Math.cos(a) * r, top * 0.55 + l * 1.5 + 0.6, Math.sin(a) * r); }
  } else if (kind === 'gate') { // portao da ladeira: dois pilares, verga com o nome e grade de ferro
    for (const a of [-3.6, 3.6]) { const [x, z] = at(a, 0); P.add(box(1, top, 1), M.brick, x, top / 2, z, yT); }
    P.add(box(8.4, 1.6, 0.8), M.plaster, 0, top - 0.8, 0, yT);
    for (let k = -8; k <= 8; k++) { const [x, z] = at(k * 0.38, 0); P.add(box(0.1, top - 2, 0.1), M.steelDark, x, (top - 2) / 2, z, yT); }
    for (const y of [1, 4, top - 2.2]) P.add(box(6.4, 0.16, 0.16), M.steelDark, 0, y, 0, yT);
  } else if (kind === 'hoarding') { // tapume de obra com cartaz
    P.add(box(8.6, top, 0.25), M.plank, 0, top / 2, 0, yT);
    for (const a of [-4, -1.3, 1.3, 4]) { const [x, z] = at(a, 0.25); P.add(box(0.25, top + 0.4, 0.25), M.wood, x, top / 2, z, yT); }
    const ad = new THREE.MeshStandardMaterial({ map: adTexture(seed), roughness: 0.8 });
    P.add(new THREE.PlaneGeometry(7.4, 3.4), ad, dir.x * 0.42, top * 0.62, dir.z * 0.42, yT + Math.PI);
  } else if (kind === 'spotlight') { // torre de refletores do baile
    for (const [a, b] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) { const [x, z] = at(a, b); P.add(cyl(0.07, 0.07, top, 5), M.steel, x, top / 2, z); }
    for (let y = 0.8; y < top; y += 1.3) P.add(box(1.3, 0.08, 1.3), M.steelDark, 0, y, 0, yT);
    for (const y of [top - 0.5, top - 2]) for (const a of [-1.6, 0, 1.6]) { const [x, z] = at(a, 0.8); P.add(box(1.2, 1.1, 0.7), M.steelDark, x, y, z, yT); P.add(box(1, 0.9, 0.1), a ? M.glowOn : M.glowOn, x + dir.x * 0.38, y, z + dir.z * 0.38, yT); }
  } else if (kind === 'truss') { // portico de aluminio do palco, com faixa de LED
    for (const a of [-4, 4]) for (const o of [-0.4, 0.4]) { const [x, z] = at(a + o, 0); P.add(cyl(0.1, 0.1, top, 5), M.galv, x, top / 2, z); }
    for (let y = 1; y < top; y += 1.2) for (const a of [-4, 4]) { const [x, z] = at(a, 0); P.add(box(0.9, 0.08, 0.4), M.galv, x, y, z, yT); }
    for (const y of [top - 0.1, top - 1]) P.add(box(9, 0.18, 0.5), M.galv, 0, y, 0, yT);
    P.add(box(7, 2.2, 0.2), M.glowOn, 0, top - 2.4, 0, yT);
  } else if (kind === 'railing') { // tela de contencao da encosta, com guarda-corpo embaixo
    for (const a of [-4.4, -1.5, 1.5, 4.4]) { const [x, z] = at(a, 0); P.add(box(0.3, top, 0.3), M.galv, x, top / 2, z, yT); }
    for (let y = 0.4; y < top; y += 0.8) P.add(box(9, 0.06, 0.06), M.steel, 0, y, 0, yT);
    for (let a = -4.2; a <= 4.2; a += 0.7) { const [x, z] = at(a, 0); P.add(box(0.05, top - 0.4, 0.05), M.steel, x, top / 2, z, yT); }
    P.add(box(9, 0.5, 0.3), M.plaster, 0, 1, 0, yT);
  }
  return P.build();
}

// Pes que ficam no chao, um embaixo de cada perna de `fallingModel` ([ao longo da pista, rumo a pista], lado): sem eles o
// objeto de varias pernas pairava a BREAK do chao, preso so num toco no meio. `wall` = painel que tambem vai ate o chao.
const quad = (a, b) => [[-a, -b], [a, -b], [-a, b], [a, b]], row = (...a) => a.map((v) => [v, 0]);
const FEET = {
  billboard: { at: row(-2.6, 2.6), w: 0.48 }, shopsign: { at: row(-3, 3), w: 0.45 }, tank: { at: quad(1.2, 1.2), w: 0.32 }, scaffold: { at: quad(2.2, 0.7), w: 0.16 },
  gate: { at: row(-3.6, 3.6), w: 1, mat: 'brick' }, hoarding: { at: [-4, -1.3, 1.3, 4].map((a) => [a, 0.25]), w: 0.25, mat: 'plank', wall: [8.6, 0.25] },
  spotlight: { at: quad(0.6, 0.6), w: 0.16 }, truss: { at: row(-4.4, -3.6, 3.6, 4.4), w: 0.2 }, railing: { at: row(-4.4, -1.5, 1.5, 4.4), w: 0.3, mat: 'plaster', wall: [9, 0.3] },
};
function feetGeo({ at, w, wall }, dir, tan) {
  const yT = -Math.atan2(tan.z, tan.x), list = at.map(([a, b]) => box(w, BREAK, w).rotateY(yT).translate(tan.x * a + dir.x * b, 0, tan.z * a + dir.z * b));
  if (wall) list.push(box(wall[0], BREAK, wall[1]).rotateY(yT));
  return mergeGeometries(list);
}

const BOOM = new Set(['parkedcar', 'taxi', 'generator', 'pickup']); // explodem, voam e param queimados

/** Liga um cilindro de altura 1 (base em y = 0) entre dois pontos. */
const DOWN = new THREE.Vector3(0, -1, 0), UPV = new THREE.Vector3(0, 1, 0), segV = new THREE.Vector3(), segQ = new THREE.Quaternion();
function setSeg(im, i, a, b, M4, S) {
  segV.subVectors(b, a);
  const len = segV.length();
  segQ.setFromUnitVectors(UPV, segV.divideScalar(len || 1));
  im.setMatrixAt(i, M4.compose(a, segQ, S.set(1, len, 1)));
}

export function buildTraps(game, parent, hooks = {}) {
  const sites = game.traps?.sites || [];
  const track = game.track;
  const items = [];
  const pumps = (track.scenery?.pumps || []).filter((p) => p.type === 'fuelbarrel');
  if (!sites.length && !track.scenery?.pumps?.length) return { update() {}, event() {}, arm() {} };
  const fxOf = () => FX.current;
  const gnd = { y: 0, nx: 0, ny: 1, nz: 0 };
  const groundY = (x, z) => track.groundAt(x, z, -1, gnd).y;
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.95 });
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, map: shadowTexture(), transparent: true, opacity: 0, depthWrite: false });
  const crownGeo = new THREE.IcosahedronGeometry(1, 1);
  let leafyGeo = null;
  const leafyMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x4f9638, roughness: 0.88 });
  const kind = track.theme?.kind;
  const pineGeo = new THREE.ConeGeometry(1, 1, 8);
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1f4a33, roughness: 0.9, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f6fa, roughness: 0.8, flatShading: true });
  const frondGeo = new THREE.BoxGeometry(5.5, 0.12, 1.1).translate(2.75, 0, 0);
  const palmMat = new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 0.85, side: THREE.DoubleSide });
  if (kind === 'coast') barkMat.color.set(0x8a6a48);
  const std = (color, roughness = 0.8, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
  const M = {
    concrete: std(0xa8a49b, 0.9),
    steel: std(0x7d838c, 0.45, 0.6),
    steelDark: std(0x4a4f57, 0.5, 0.5),
    galv: std(0x9aa3ab, 0.35, 0.7),
    lamp: std(0xe9e4d2, 0.4, 0, { emissive: 0x6a5a30, emissiveIntensity: 0.3 }),
    glowOn: new THREE.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false }),
    glowOff: std(0x3a3d42, 0.3, 0.2),
    neon: new THREE.MeshBasicMaterial({ color: 0xff3fae, toneMapped: false }),
    wood: std(0x6b4a2c, 0.9),
    plank: std(0xb88a4e, 0.85),
    net: std(0x2f8a3e, 0.9, 0, { transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    tank: std(0x3f7fb5, 0.5, 0.35),
    roofTank: std(0x2a6fb0, 0.45, 0.1), // caixa d'agua de fibra azul
    brick: std(0xa4553a, 0.95),
    plaster: std(0xd9cfbd, 0.95),
    glass: std(0x1d2a36, 0.15, 0.4),
    tire: std(0x1b1b1d, 0.85),
    cont: [0xb8382c, 0x1f6fb2, 0x2f8a4e, 0xd18a1e].map((c) => std(c, 0.6, 0.3)),
    crane: std(0xf2b21b, 0.5, 0.3),
    cable: std(0x2a2a2a, 0.4, 0.6),
    wire: new THREE.MeshBasicMaterial({ color: 0x151515 }),
    gas: [0x3567b5, 0xc23b2a, 0x8d949c].map((c) => std(c, 0.45, 0.4)),
    brass: std(0xc9a040, 0.35, 0.8),
    crate: std(0xb08452, 0.85),
    canvas: std(0xffffff, 0.9, 0, { side: THREE.DoubleSide, map: textTexture(64, 16, (x) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f7f2e6' : '#d8342a'; x.fillRect(i * 8, 0, 8, 16); } }) }),
    kiosk: std(0x1f6b3a, 0.6, 0.3),
    newsFace: std(0xffffff, 0.6, 0, { map: newsTexture() }),
    paper: std(0xece6d6, 0.9),
    car: [0xd8d8d8, 0x2b5fa8, 0xb3261e, 0x23272e, 0xe0c341].map((c) => std(c, 0.35, 0.5)),
    burnt: std(0x1d1b1a, 0.95, 0.2), patio: std(0x9c8468, 0.95),
    chrome: std(0x9da3aa, 0.25, 0.9),
    leaf: std(0x4a9a3c, 0.85), leafDark: std(0x2f6a34, 0.9), taxi: std(0xffc928, 0.4, 0.3), taxiBand: std(0x24509c, 0.5), rock: std(0x8a7468, 0.95, 0, { flatShading: true }), black: std(0x17171b, 0.7), pvc: std(0xfaf3e4, 0.9),
  };
  M.canvas.map.magFilter = THREE.NearestFilter;
  const tireGeo = new THREE.TorusGeometry(0.62, 0.3, 8, 14).rotateX(Math.PI / 2);
  const contGeo = box(7.2, 2.6, 2.6);
  const gasGeo = mergeGeometries([cyl(0.38, 0.38, 0.9, 12).translate(0, 0.55, 0), new THREE.SphereGeometry(0.38, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1, 0), cyl(0.4, 0.4, 0.1, 12).translate(0, 0.05, 0)]);
  const valveGeo = mergeGeometries([cyl(0.08, 0.08, 0.2, 6).translate(0, 1.45, 0), new THREE.TorusGeometry(0.22, 0.04, 4, 10).rotateX(Math.PI / 2).translate(0, 1.38, 0)]);
  const crateGeo = box(1.2, 0.7, 0.8);
  const fruitGeo = box(1.05, 0.22, 0.65).translate(0, 0.42, 0);
  const iconMat = makeStyleIconMaterial('small', 'tree');
  const iconBlast = makeStyleIconMaterial('small', 'blast');
  const iconShortcut = makeStyleIconMaterial('shortcut', 'shortcut');
  const blastMat = iconBlast;
  const bombIcons = new Map();
  const M4 = new THREE.Matrix4(), S3 = new THREE.Vector3(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
  const TOMB = new Set(['tree', 'pole', 'billboard', 'tank', 'scaffold', 'facade', 'shopsign', 'lamppost', 'palm', 'pine', 'gate', 'hoarding', 'spotlight', 'truss', 'railing']);

  for (const t of sites) {
    const gT = track.terrain?.contains(t.bx, t.bz) ? track.terrain.heightAt(t.bx, t.bz) : t.y;
    const europe = track.theme?.kind === 'europa', gy = europe || track.theme?.kind === 'rio' ? t.y : gT; // no morro o chao ao lado fica bem abaixo da rua: preso nele, o objeto cairia enterrado
    if (gy - gT > 0.4 && !(europe && gy - gT > 9)) { // base de alvenaria do chao ate o nivel da rua
      const p = track.pointAt(t.s), lat = (t.bx - p.x) * p.nx + (t.bz - p.z) * p.nz, sg = Math.sign(lat), e = track.edgeAt(p.idx) - 0.2, w = Math.abs(lat) + 2.2 - e, m = sg * (e + w / 2); // patamar encostado na rua
      let foot = gT; // o canto mais baixo: na beira do barranco a base continua ate o chao
      const half = Math.max(2.6, ...(FEET[t.kind]?.at || []).map((q) => Math.abs(q[0]) + 0.6)); // cabe o objeto inteiro
      for (const o of [sg * e, sg * (e + w)]) for (const a of [-half, half]) { const cx = p.x + p.nx * o + p.tx * a, cz = p.z + p.nz * o + p.tz * a; if (track.terrain.contains(cx, cz)) foot = Math.min(foot, track.terrain.heightAt(cx, cz)); }
      const pl = new THREE.Mesh(box(w, gy - foot + 1, half * 2), europe ? M.plaster : t.kind === 'railing' ? M.concrete : M.patio);
      pl.position.set(p.x + p.nx * m, (gy + foot - 1) / 2 + 0.02, p.z + p.nz * m); pl.rotation.y = -Math.atan2(p.nz, p.nx); pl.castShadow = pl.receiveShadow = true;
      parent.add(pl);
    }
    const kindT = t.kind || 'tree';
    if (europe || (track.def.id === 'fazenda' && (kindT === 'door' || FAZENDA_MODEL[kindT]))) {
      const icon = new THREE.Sprite(t.br ? iconShortcut : iconBlast); icon.scale.setScalar(4.4); icon.renderOrder = 5; icon.visible = false; parent.add(icon);
      items.push(europaTrap(t, gy, icon, { parent, groundY, hooks, fxOf, own: europe ? null : FAZENDA_OWN })); continue;
    }
    if (!TOMB.has(kindT)) { items.push(specialTrap(t, gy)); continue; }
    const H = Math.max(10, t.len + 1.5);
    // 1.0.0: a carga explode no tronco a BREAK de altura: o toco fica, o resto cai girando na base quebrada
    const pivot = new THREE.Group();
    pivot.position.set(t.bx, gy + BREAK, t.bz);
    const stump = new THREE.Mesh(kindT === 'tree' ? new THREE.CylinderGeometry(0.88, 0.95, BREAK, 8) : kindT === 'facade' ? box(9, BREAK, 0.7) : kindT === 'shopsign' || kindT === 'billboard' ? box(0.5, BREAK, 0.5) : new THREE.CylinderGeometry(0.6, 0.7, BREAK, 8), kindT === 'tree' ? barkMat : kindT === 'facade' ? M.brick : kindT === 'lamppost' ? M.galv : M.concrete);
    stump.position.set(t.bx, gy + BREAK / 2, t.bz); stump.castShadow = true; stump.receiveShadow = true;
    parent.add(stump);
    const first0 = t.circles[0], last0 = t.circles[t.circles.length - 1];
    const dir0 = new THREE.Vector3(last0.x - first0.x, 0, last0.z - first0.z).normalize();
    const tan0 = new THREE.Vector3(-dir0.z, 0, dir0.x);
    if (kindT === 'facade') stump.rotation.y = -Math.atan2(tan0.z, tan0.x);
    const feet = FEET[kindT];
    if (feet) { stump.geometry = feetGeo(feet, dir0, tan0); stump.material = M[feet.mat || (kindT === 'truss' ? 'galv' : 'steel')]; }
    const info = {};
    if (kindT !== 'tree') pivot.add(fallingModel(kindT, H, dir0, tan0, M, t.id, info));
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.86, H - BREAK, 8), barkMat);
    trunk.position.y = (H - BREAK) / 2; trunk.castShadow = true; trunk.receiveShadow = true;
    if (kindT === 'tree') pivot.add(trunk);
    // carga presa no tronco (pisca durante o aviso)
    const charge = new THREE.Mesh(chargeGeo, chargeMat.clone());
    charge.position.set(0, -0.15, 0.85); charge.visible = false;
    pivot.add(charge);
    if (kindT !== 'tree') { /* o modelo ja esta no pivo */ } else if (kind === 'snow') { // pinheiro com neve: cones escuros empilhados e ponta branca
      for (const [y, r, h] of [[H * 0.45, 3.6, H * 0.4], [H * 0.66, 2.8, H * 0.34], [H * 0.85, 1.9, H * 0.28]]) {
        const c = new THREE.Mesh(pineGeo, pineMat);
        c.position.y = y - BREAK; c.scale.set(r, h, r); c.castShadow = true;
        pivot.add(c);
        const sn = new THREE.Mesh(pineGeo, snowMat);
        sn.position.y = y - BREAK + h * 0.28; sn.scale.set(r * 0.55, h * 0.45, r * 0.55);
        pivot.add(sn);
      }
    } else if (kind === 'coast') { // coqueiro: folhas compridas abertas no topo
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2, f = new THREE.Mesh(frondGeo, palmMat);
        f.position.set(Math.cos(a) * 1.6, H - BREAK + 0.2, Math.sin(a) * 1.6);
        f.rotation.set(0, -a, 0.55); f.castShadow = true;
        pivot.add(f);
      }
      const nut = new THREE.Mesh(crownGeo, barkMat); nut.position.y = H - BREAK - 0.4; nut.scale.setScalar(0.9); pivot.add(nut);
    } else {
      // mesma copa em tufos das arvores do cenario (world.js), na escala desta arvore (a copa de la vai de y 4 a 15)
      const c = new THREE.Mesh(leafyGeo ||= leafyCrownGeometry(), leafyMat);
      c.scale.setScalar(0.95); c.position.y = H + 0.8 - 14.4 * 0.95 - BREAK; c.castShadow = true;
      pivot.add(c);
    }
    let glow = null;
    if (info.glow) { // luminaria: acende, pisca no aviso e apaga quando cai
      glow = new THREE.Mesh(box(1.3, 0.08, 0.55), M.glowOn);
      glow.position.set(info.glow.x, info.glow.y, info.glow.z); glow.rotation.y = info.glow.yD;
      pivot.add(glow);
    }
    parent.add(pivot);
    // sombra no chao onde o objeto vai cair
    const first = t.circles[0], last = t.circles[t.circles.length - 1];
    const lx = last.x - first.x, lz = last.z - first.z, len = Math.hypot(lx, lz) + 3;
    const sg = new THREE.PlaneGeometry(len, 7);
    sg.translate(len / 2, 0, 0); // origem no pe: escala ao longo do comprimento a partir dali
    const shadow = new THREE.Mesh(sg, shadowMat.clone());
    shadow.rotation.x = -Math.PI / 2;
    shadow.rotation.z = -Math.atan2(lz, lx);
    shadow.position.set(first.x - (lx / (len - 3)) * 1.5, t.y + 0.09, first.z - (lz / (len - 3)) * 1.5);
    shadow.scale.x = 0.01;
    shadow.renderOrder = 2;
    parent.add(shadow);
    const dir = new THREE.Vector3(lx, 0, lz).normalize();
    const rest = Math.PI / 2 + Math.atan2(BREAK, H - BREAK); // deitado: a ponta encosta no chao, o pe apoiado no toco
    const axis = new THREE.Vector3(dir.z, 0, -dir.x); // gira em torno da base quebrada, de pe para a pista
    const icon = new THREE.Sprite(t.br ? iconShortcut : kindT === 'tree' ? iconMat : iconBlast);
    icon.scale.setScalar(4.4);
    icon.position.set(t.bx, gy + H + 4, t.bz);
    icon.renderOrder = 5;
    icon.userData.h0 = H + 4;
    icon.visible = false;
    parent.add(icon);
    const it = { t, pivot, shadow, axis, rest, icon, charge, glow, th: 0, w: 0, bounces: 0, landed: false, H, gy, dir, tan: tan0, prev: 'idle',
      spin: kindT === 'tree' ? (hash(t.id + 3) < 0.5 ? -1 : 1) * (1.6 + hash(t.id) * 0.8) : 0 }; // ~100 a 140 graus: de cima da para ver a copa rodando
    if (info.wires && !(track.theme?.kind === 'rio' && kindT === 'lamppost')) it.wires = buildWires(t, gy, H, info.wires, dir0, tan0);
    items.push(it);
  }

  /**
   * Fios do poste: seguem ao longo da pista ate dois postes vizinhos (so desenho). Quando o poste cai eles arrebentam:
   * a ponta solta pendura do vizinho ate o chao e fica soltando faisca enquanto o poste estiver deitado.
   */
  function buildWires(t, gy, H, list, dir, tan) {
    const SPAN = 22, P0 = track.pointAt(t.s), lat = (t.bx - P0.x) * P0.nx + (t.bz - P0.z) * P0.nz; // vizinhos seguem a curva
    const nb = [-1, 1].map((s) => { const q = track.pointAt(t.s + SPAN * s); return new THREE.Vector3(q.x + q.nx * lat, 0, q.z + q.nz * lat); });
    const pole = parts(), wnr = track.newNear();
    for (const p of nb) {
      const g0 = groundY(p.x, p.z), up = track.theme?.kind === 'rio' ? track.elevAt(track.nearest(p.x, p.z, -1, wnr).s) - g0 : 0; // Rio: topo no nivel da rua, pe no barranco
      p.y = g0 + up;
      pole.add(cyl(0.3, 0.42, H - 0.6 + Math.max(0, up)), M.concrete, p.x, p.y + (H - 0.6 - Math.max(0, up)) / 2, p.z);
      pole.add(box(3.2, 0.18, 0.18), M.wood, p.x, p.y + H - 1.8, p.z, -Math.atan2(dir.z, dir.x));
    }
    const g = pole.build();
    parent.add(g);
    const n = list.length * 2 * 2; // fio x lado x 2 trechos (com barriga no meio)
    const im = new THREE.InstancedMesh(cyl(0.045, 0.045, 1, 4).translate(0, 0.5, 0), M.wire, n);
    im.frustumCulled = false; im.userData.noCull = true;
    parent.add(im);
    const w = { im, list, nb, gy, H, dir, tan, t, ends: [], sparkT: 0 };
    layWires(w, false);
    return w;
  }
  function layWires(w, snapped) {
    const { im, list, nb, dir, t } = w;
    let i = 0;
    w.ends.length = 0;
    for (const wire of list) for (let s = 0; s < 2; s++) {
      const p = nb[s], a = V1.set(p.x + dir.x * wire.b, p.y + w.H - 1.8 + 0.15, p.z + dir.z * wire.b);
      if (!snapped) { // vizinho -> barriga -> cruzeta do poste
        const b = V2.set(t.bx + dir.x * wire.b, w.gy + BREAK + wire.y, t.bz + dir.z * wire.b);
        const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5); mid.y -= 0.9;
        setSeg(im, i++, a.clone(), mid, M4, S3); setSeg(im, i++, mid, b.clone(), M4, S3);
      } else { // arrebentado: pendura do vizinho ate o chao a uns 9 u e corre um pouco no chao
        const k = 0.42 + hash(t.id * 7 + i) * 0.12, gx = p.x + (t.bx - p.x) * k + dir.x * (wire.b + (hash(i + t.id) - 0.5) * 2), gz = p.z + (t.bz - p.z) * k + dir.z * (wire.b + (hash(i * 3 + t.id) - 0.5) * 2);
        const g = new THREE.Vector3(gx, groundY(gx, gz) + 0.08, gz);
        const tip = new THREE.Vector3(g.x + dir.x * 1.6, g.y, g.z + dir.z * 1.6);
        setSeg(im, i++, a.clone(), g, M4, S3); setSeg(im, i++, g, tip, M4, S3);
        w.ends.push(tip);
      }
    }
    im.instanceMatrix.needsUpdate = true;
  }

  /** Objetos que nao tombam pela base: pneus, guindaste, botijoes, barraca, caixa d'agua de predio, banca e carro. */
  function specialTrap(t, gy) {
    const g = new THREE.Group();
    parent.add(g);
    const c0 = t.circles[0], c1 = t.circles[t.circles.length - 1];
    const dir = new THREE.Vector3(c1.x - c0.x, 0, c1.z - c0.z).normalize(), tan = new THREE.Vector3(-dir.z, 0, dir.x);
    const yT = -Math.atan2(tan.z, tan.x), yD = -Math.atan2(dir.z, dir.x);
    const icon = new THREE.Sprite(t.br ? iconShortcut : iconBlast);
    icon.scale.setScalar(4.4); icon.renderOrder = 5; icon.visible = false;
    parent.add(icon);
    const base = { t, icon, gy, dir, tan, prev: 'idle', pivot: { position: { y: gy } } };
    icon.position.set(t.bx, gy + 6, t.bz); icon.userData.h0 = 6;
    const scatter = (meshes, home, peak, dur) => { // pedacos que saem de casa e caem nos circulos (colisao da simulacao)
      meshes.forEach((m, i) => {
        m.castShadow = true; m.userData.home = home(i); m.position.copy(m.userData.home);
        const c = t.circles[i % t.circles.length];
        m.userData.to = new THREE.Vector3(c.x, groundY(c.x, c.z), c.z);
        g.add(m);
      });
      return { pile: meshes, peak, dur };
    };
    if (t.kind === 'tires') {
      const pile = [];
      for (let k = 0; k < t.circles.length; k++) pile.push(new THREE.Mesh(tireGeo, M.tire));
      Object.assign(base, scatter(pile, (k) => { const col = k % 3, lvl = Math.floor(k / 3); return new THREE.Vector3(t.bx + tan.x * (col - 1) * 1.4, gy + 0.3 + lvl * 0.6, t.bz + tan.z * (col - 1) * 1.4); }, 4, 0.6));
      return { ...base, special: 'scatter', lift: 0.35 };
    }
    if (t.kind === 'gas') { // gaiola de botijoes encostada na parede de um deposito
      const P = parts();
      for (const a of [-1.6, 1.6]) for (const b of [-0.8, 0.8]) P.add(box(0.1, 2.2, 0.1), M.steelDark, tan.x * a + dir.x * b, 1.1, tan.z * a + dir.z * b);
      for (const y of [0.05, 1.1, 2.2]) for (const b of [-0.8, 0.8]) P.add(box(3.3, 0.08, 0.08), M.steelDark, dir.x * b, y, dir.z * b, yT);
      for (const y of [0.05, 2.2]) for (const a of [-1.6, 1.6]) P.add(box(1.7, 0.08, 0.08), M.steelDark, tan.x * a, y, tan.z * a, yD);
      for (let k = -6; k <= 6; k++) P.add(box(0.03, 2.1, 0.03), M.steelDark, tan.x * k * 0.25 + dir.x * 0.8, 1.1, tan.z * k * 0.25 + dir.z * 0.8);
      P.add(box(3.6, 0.12, 2), M.steel, 0, 2.3, 0, yT);
      P.add(box(5, 3.4, 0.4), M.plaster, -dir.x * 1.3, 1.7, -dir.z * 1.3, yT);
      const cage = P.build(); // local: gira em torno da propria base quando estoura
      cage.position.set(t.bx, gy, t.bz);
      g.add(cage);
      const pile = [];
      for (let k = 0; k < t.circles.length; k++) {
        const m = new THREE.Mesh(gasGeo, M.gas[k % 3]);
        m.add(new THREE.Mesh(valveGeo, M.brass));
        pile.push(m);
      }
      Object.assign(base, scatter(pile, (k) => new THREE.Vector3(t.bx + tan.x * ((k % 4) - 1.5) * 0.85 + dir.x * (k < 4 ? 0.35 : -0.35), gy + 0.1, t.bz + tan.z * ((k % 4) - 1.5) * 0.85 + dir.z * (k < 4 ? 0.35 : -0.35)), 9, 0.9));
      return { ...base, special: 'scatter', cage, lift: 0.4, rocket: true };
    }
    if (t.kind === 'stall') { // barraca de feira: quatro varas, lona listrada e caixotes de fruta na bancada
      const canopy = new THREE.Group();
      canopy.position.set(t.bx, gy, t.bz);
      const P = parts();
      for (const a of [-1.8, 1.8]) for (const b of [-1.3, 1.3]) P.add(cyl(0.06, 0.06, 2.6, 5), M.steel, tan.x * a + dir.x * b, 1.3, tan.z * a + dir.z * b);
      P.add(box(3.8, 0.1, 1.8), M.plank, 0, 0.9, 0, yT);
      for (const s of [-1, 1]) P.add(new THREE.PlaneGeometry(4, 1.6), M.canvas, dir.x * 0.7 * s, 2.75, dir.z * 0.7 * s, yT, -Math.PI / 2 + s * 0.38, 0); // lona em duas aguas
      canopy.add(P.build());
      g.add(canopy);
      const fruit = [0xff8a1a, 0xd6271c, 0xf2d43a, 0x6fbf3a];
      const pile = [];
      for (let k = 0; k < t.circles.length; k++) {
        const m = new THREE.Mesh(crateGeo, M.crate);
        const f = new THREE.Mesh(fruitGeo, std(fruit[k % 4], 0.6)); m.add(f);
        pile.push(m);
      }
      const row = (k) => (k < 3 ? 0.4 : k < 6 ? -0.4 : 1.6); // duas fileiras na bancada e o resto no chao, na frente
      Object.assign(base, scatter(pile, (k) => new THREE.Vector3(t.bx + tan.x * ((k % 3) - 1) * 1.25 + dir.x * row(k), gy + (k < 6 ? 1.3 : 0.35), t.bz + tan.z * ((k % 3) - 1) * 1.25 + dir.z * row(k)), 2.6, 0.55));
      pile.forEach((m) => { m.rotation.y = yT; m.userData.r0 = yT; });
      return { ...base, special: 'scatter', canopy, lift: 0.35, fruit };
    }
    if (t.kind === 'beachtent' || t.kind === 'crates' || t.kind === 'speakers' || t.kind === 'rocks') { // Rio: pilhas que se espalham
      const pile = [], n = t.circles.length;
      let home, lift = 0.5, canopy = null;
      if (t.kind === 'speakers') { // paredao de som: caixas pretas empilhadas com os alto-falantes para a rua
        for (let k = 0; k < n; k++) { const m = new THREE.Mesh(box(2.4, 2.2, 1.6), M.black); for (const [y, r] of [[-0.35, 0.68], [0.65, 0.3]]) { const c = new THREE.Mesh(cyl(r, r, 0.08, 14).rotateX(Math.PI / 2), M.chrome); c.position.set(0, y, 0.84); m.add(c); } pile.push(m); }
        home = (k) => new THREE.Vector3(t.bx + tan.x * ((k % 2) - 0.5) * 2.5, gy + 1.1 + Math.floor(k / 2) * 2.22, t.bz + tan.z * ((k % 2) - 0.5) * 2.5); lift = 1;
      } else if (t.kind === 'rocks') { // matacoes soltos no alto do barranco
        for (let k = 0; k < n; k++) { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 0), M.rock); m.scale.set(1, 0.8 + hash(t.id + k) * 0.3, 0.9); pile.push(m); }
        home = (k) => new THREE.Vector3(t.bx + tan.x * ((k % 3) - 1) * 2.1 - dir.x * 0.6, gy + 1 + Math.floor(k / 3) * 1.7, t.bz + tan.z * ((k % 3) - 1) * 2.1 - dir.z * 0.6); lift = 0.9;
      } else if (t.kind === 'crates') {
        for (let k = 0; k < n; k++) pile.push(new THREE.Mesh(box(1.35, 1.2, 1.35), k % 3 ? M.crate : M.plank));
        home = (k) => new THREE.Vector3(t.bx + tan.x * ((k % 3) - 1) * 1.45, gy + 0.6 + Math.floor(k / 3) * 1.22, t.bz + tan.z * ((k % 3) - 1) * 1.45); lift = 0.6;
      } else { // barraca de praia: tenda branca, isopores e cadeiras
        canopy = new THREE.Group(); canopy.position.set(t.bx, gy, t.bz);
        const P = parts(); for (const a of [-2.4, 2.4]) for (const b of [-1.8, 1.8]) P.add(cyl(0.07, 0.07, 2.8, 5), M.steel, tan.x * a + dir.x * b, 1.4, tan.z * a + dir.z * b);
        P.add(new THREE.ConeGeometry(3.9, 1.6, 4).rotateY(Math.PI / 4), M.pvc, 0, 3.6, 0, yT); canopy.add(P.build()); g.add(canopy);
        for (let k = 0; k < n; k++) pile.push(new THREE.Mesh(box(1.1, 0.75, 0.8), k % 2 ? M.pvc : M.gas[k % 3]));
        home = (k) => new THREE.Vector3(t.bx + tan.x * ((k % 4) - 1.5) * 1.15, gy + 0.4 + Math.floor(k / 4) * 0.78, t.bz + tan.z * ((k % 4) - 1.5) * 1.15);
      }
      Object.assign(base, scatter(pile, home, t.kind === 'rocks' ? 1.5 : 3, 0.65));
      pile.forEach((m) => { m.rotation.y = m.userData.r0 = yT + Math.PI; });
      icon.position.y = gy + 7; icon.userData.h0 = 7;
      return { ...base, special: 'scatter', lift, canopy };
    }
    if (t.kind === 'marquee') { // marquise do teatro: a laje iluminada se solta da fachada e despenca na rua
      const P = parts(), hb = 7;
      if (track.theme?.kind === 'rio') for (const a of [-1.1, 1.1]) P.add(box(0.4, hb, 0.4), M.steelDark, t.bx + tan.x * a, gy + hb / 2, t.bz + tan.z * a, yT); // a fachada é a do sobrado: aqui só os pés
      else P.add(box(9, 10, 1), M.plaster, t.bx - dir.x * 0.8, gy + 5, t.bz - dir.z * 0.8, yT);
      if (track.theme?.kind !== 'rio') for (const a of [-3, 0, 3]) { P.add(box(1.7, 3, 0.2), M.glass, t.bx + tan.x * a - dir.x * 0.25, gy + 1.7, t.bz + tan.z * a - dir.z * 0.25, yT); P.add(box(1.3, 1.8, 0.2), M.glass, t.bx + tan.x * a - dir.x * 0.25, gy + 8.4, t.bz + tan.z * a - dir.z * 0.25, yT); }
      g.add(P.build());
      const tank = new THREE.Group(), S = parts();
      S.add(box(8.4, 0.9, 3.2), M.pvc, 0, 0, 0, yT); S.add(box(8.5, 0.16, 3.3), M.steelDark, 0, 0.5, 0, yT); S.add(new THREE.PlaneGeometry(8, 1.4), M.canvas, dir.x * 1.64, 1.1, dir.z * 1.64, yT);
      tank.add(S.build()); tank.position.set(t.bx + dir.x * 1.7, gy + hb, t.bz + dir.z * 1.7); g.add(tank);
      const mx = (c0.x + c1.x) / 2, mz = (c0.z + c1.z) / 2;
      icon.position.set(t.bx, gy + 12, t.bz); icon.userData.h0 = 0;
      return { ...base, special: 'rooftank', dry: true, tank, home: tank.position.clone(), to: new THREE.Vector3(mx, groundY(mx, mz) + 2, mz), pivot: { position: { y: gy + 12 } }, yD };
    }
    if (t.kind === 'crane') { // guindaste: torre trelicada na beira, lanca sobre a pista e o conteiner atravessado no gancho
      const cx = (c0.x + c1.x) / 2, cz = (c0.z + c1.z) / 2;
      const ox = cx - t.bx, oz = cz - t.bz, reach = Math.hypot(ox, oz);
      const H = 17;
      const rig = new THREE.Group(); // lanca, contrapeso e cabine giram juntos no topo da torre (balanco do aviso)
      rig.position.set(t.bx, gy + H, t.bz);
      const P = parts();
      P.add(box(1.4, H, 1.4), M.crane, t.bx, gy + H / 2, t.bz);
      for (let y = 1.5; y < H; y += 1.6) P.add(box(1.5, 0.12, 1.5), M.steelDark, t.bx, gy + y, t.bz);
      g.add(P.build());
      const R = parts();
      R.add(box(reach + 6, 0.9, 0.9), M.crane, ox / 2 - (ox / reach) * 2, 0, oz / 2 - (oz / reach) * 2, -Math.atan2(oz, ox));
      R.add(box(2.2, 2, 2.2), M.steelDark, 0, -1.6, 0);
      R.add(box(2, 1.8, 1.8), M.concrete, -(ox / reach) * 5, -0.6, -(oz / reach) * 5);
      rig.add(R.build());
      g.add(rig);
      const hang = gy + 9;
      const hook = new THREE.Vector3(cx, gy + H, cz);
      const cable = new THREE.Mesh(cyl(0.06, 0.06, 1, 4).translate(0, -0.5, 0), M.cable);
      cable.position.copy(hook); cable.scale.y = H - (hang - gy) - 1.3;
      const cont = new THREE.Mesh(contGeo, M.cont[t.id % M.cont.length]); cont.castShadow = true;
      cont.position.set(cx, hang, cz); cont.rotation.y = yD; // atravessado na pista, como cai (sim/traps.js)
      g.add(cable, cont);
      icon.position.set(cx, hang + 4, cz); icon.userData.h0 = 0;
      return { ...base, special: 'crane', rig, cont, cable, hook, hang, rope: H - (hang - gy) - 1.3, to: new THREE.Vector3(cx, groundY(cx, cz) + 1.3, cz), pivot: { position: { y: hang + 4 } }, vy: 0, yD };
    }
    if (t.kind === 'rooftank') { // predio de dois andares na beira, com a caixa d'agua azul na quina do telhado
      const P = parts(), W = 8, Hb = 8.5, D = 6;
      const bx = t.bx - dir.x * 1.5, bz = t.bz - dir.z * 1.5;
      P.add(box(W, Hb, D), M.plaster, bx, gy + Hb / 2, bz, yT);
      for (const y of [1.6, 5]) for (const a of [-2.4, 0, 2.4]) P.add(box(1.4, 1.6, 0.2), M.glass, bx + tan.x * a + dir.x * D / 2, gy + y + 0.8, bz + tan.z * a + dir.z * D / 2, yT);
      P.add(box(W + 0.4, 0.4, D + 0.4), M.concrete, bx, gy + Hb + 0.2, bz, yT);
      g.add(P.build());
      const roof = gy + Hb + 0.4, ex = t.bx + dir.x * 1.2, ez = t.bz + dir.z * 1.2; // perto da beirada do lado da pista
      const tank = new THREE.Group();
      const T = parts();
      T.add(cyl(1.5, 1.35, 2.6, 16), M.roofTank, 0, 1.3 + 0.5, 0);
      T.add(cyl(1.55, 1.55, 0.25, 16), M.roofTank, 0, 3.2, 0);
      for (const [a, b] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) T.add(box(0.18, 0.5, 0.18), M.steelDark, a, 0.25, b);
      tank.add(T.build());
      tank.position.set(ex, roof, ez);
      g.add(tank);
      const cx = (c0.x + c1.x) / 2, cz = (c0.z + c1.z) / 2;
      icon.position.set(ex, roof + 5, ez); icon.userData.h0 = 0;
      // deitada, o centro da caixa fica 1,8 u a frente da base: a base mira um pouco antes do meio dos circulos
      return { ...base, special: 'rooftank', tank, home: tank.position.clone(), to: new THREE.Vector3(cx - dir.x * 1.8, groundY(cx, cz) + 1.5, cz - dir.z * 1.8), pivot: { position: { y: roof + 5 } }, yD };
    }
    // banca de jornal e carro estacionado: tombam/voam da beira e param atravessados no meio dos circulos
    const cx = (c0.x + c1.x) / 2, cz = (c0.z + c1.z) / 2;
    const obj = new THREE.Group();
    const P = parts();
    let mats = null;
    if (t.kind === 'newsstand') {
      P.add(box(3.4, 2.6, 2), M.kiosk, 0, 1.3, 0);
      P.add(box(3.8, 0.18, 2.6), M.kiosk, 0, 2.7, 0.2);
      P.add(new THREE.PlaneGeometry(3, 0.9), M.newsFace, 0, 2.2, 1.02);
      for (let k = 0; k < 6; k++) P.add(box(0.42, 0.56, 0.04), std([0xd8342a, 0x2a6fb0, 0xf2d43a, 0xffffff][k % 4], 0.7), -1.25 + k * 0.5, 1.1, 1.03);
    } else if (t.kind === 'kiosk') { // quiosque da orla: balcao aberto, telhado largo e letreiro
      P.add(box(5, 1.1, 3), M.kiosk, 0, 0.55, 0); P.add(box(4.6, 1.5, 2.6), M.glass, 0, 1.8, -0.1);
      for (const a of [-2.4, 2.4]) for (const b of [-1.4, 1.4]) P.add(box(0.2, 1.7, 0.2), M.pvc, a, 1.9, b);
      P.add(box(6.6, 0.3, 4.6), M.pvc, 0, 2.85, 0); P.add(new THREE.PlaneGeometry(5, 0.9), M.canvas, 0, 3.4, 1.8);
    } else if (t.kind === 'cart') { // carrinho de feira: caixa de madeira, duas rodas e frutas
      P.add(box(3, 0.8, 1.6), M.plank, 0, 1.2, 0); for (const b of [-0.95, 0.95]) P.add(cyl(0.7, 0.7, 0.14, 14), M.wood, 0.3, 0.7, b, 0, Math.PI / 2);
      for (const b of [-0.6, 0.6]) P.add(box(1.8, 0.1, 0.1), M.wood, -2.2, 1.2, b);
      for (let k = 0; k < 14; k++) P.add(new THREE.IcosahedronGeometry(0.3, 0), [M.taxi, M.kiosk, M.car[2]][k % 3], -1.1 + (k % 5) * 0.55, 1.75, -0.4 + Math.floor(k / 5) * 0.42);
      P.add(new THREE.PlaneGeometry(3.4, 2.2), M.canvas, 0, 3.1, 0, 0, -Math.PI / 2); for (const a of [-1.4, 1.4]) P.add(cyl(0.05, 0.05, 1.6, 5), M.steel, a, 2.35, 0);
    } else if (t.kind === 'generator') { // gerador do baile: caixa amarela com venezianas, escapamento e cabos
      P.add(box(4.4, 2.4, 2), M.crane, 0, 1.6, 0); for (let k = 0; k < 6; k++) P.add(box(1.6, 0.12, 2.06), M.black, 1, 0.9 + k * 0.28, 0);
      P.add(cyl(0.16, 0.16, 1.4, 8), M.chrome, -1.6, 3.4, 0); P.add(box(4.8, 0.3, 2.3), M.black, 0, 0.3, 0); P.add(box(0.9, 0.7, 2.06), M.glass, -1.2, 1.9, 0);
      mats = { paint: M.crane, glass: M.glass };
    } else if (t.kind === 'pickup') { // caminhonete da serra, com a cacamba carregada
      const paint = M.car[1];
      P.add(box(5.4, 0.85, 2.1), paint, 0, 0.95, 0); P.add(box(1.9, 0.95, 1.9), paint, 0.5, 1.8, 0); P.add(box(1.7, 0.7, 1.96), M.glass, 0.5, 1.85, 0);
      for (const b of [-0.98, 0.98]) P.add(box(2.3, 0.5, 0.12), paint, -1.55, 1.6, b); for (const [a, b] of [[-2, 0.3], [-1.2, -0.3], [-1.5, 0.4]]) P.add(box(0.8, 0.8, 0.8), M.crate, a, 1.8, b);
      for (const a of [-1.75, 1.75]) for (const b of [-1.02, 1.02]) P.add(cyl(0.46, 0.46, 0.32, 12), M.tire, a, 0.46, b, 0, Math.PI / 2);
      mats = { paint, glass: M.glass };
    } else { // sedan parado no meio-fio, ao longo da pista (o taxi e o mesmo carro, amarelo com faixa azul)
      const taxi = t.kind === 'taxi', paint = taxi ? M.taxi : M.car[t.id % M.car.length];
      if (taxi) { P.add(box(4.44, 0.2, 1.94), M.taxiBand, 0, 0.8, 0); P.add(box(0.5, 0.25, 1), M.lamp, -0.2, 1.9, 0); }
      P.add(box(4.4, 0.75, 1.9), paint, 0, 0.75, 0);
      P.add(box(2.4, 0.65, 1.7), paint, -0.2, 1.45, 0);
      P.add(box(2.2, 0.55, 1.75), M.glass, -0.2, 1.45, 0);
      for (const a of [-1.4, 1.4]) for (const b of [-0.95, 0.95]) P.add(cyl(0.36, 0.36, 0.28, 12), M.tire, a, 0.36, b, 0, Math.PI / 2);
      P.add(box(0.1, 0.25, 1.6), M.chrome, 2.22, 0.75, 0);
      P.add(box(0.1, 0.2, 1.5), M.chrome, -2.22, 0.75, 0);
      mats = { paint, glass: M.glass };
    }
    const model = P.build();
    if (t.kind === 'newsstand') model.scale.setScalar(1.5); // banca do tamanho de um quiosque de verdade ao lado dos carros
    obj.add(model);
    const homeYaw = yT; // banca com a frente (+z local) para a pista; carro ao longo do meio-fio
    obj.position.set(t.bx, gy, t.bz); obj.rotation.y = homeYaw;
    g.add(obj);
    let blink = null;
    if (BOOM.has(t.kind)) { // pisca-alerta durante o aviso (alarme disparando)
      blink = new THREE.Mesh(box(4.5, 0.18, 1.95), new THREE.MeshBasicMaterial({ color: 0xffa21a, toneMapped: false, transparent: true, opacity: 0 }));
      blink.position.y = 0.95; obj.add(blink);
    }
    icon.position.set(t.bx, gy + 5, t.bz); icon.userData.h0 = 5;
    return { ...base, special: 'slide', obj, model, mats, blink, homeYaw, home: obj.position.clone(), to: new THREE.Vector3(cx, groundY(cx, cz), cz), yD };
  }

  function burnModel(it, on) { // carro queimado: troca a pintura e o vidro pelo preto do fogo
    if (!it.mats) return;
    it.model.traverse((o) => { if (o.isMesh) { if (!o.userData.mat0) o.userData.mat0 = o.material; o.material = on && o.material !== M.tire ? M.burnt : o.userData.mat0; } });
  }

  function onFall(it) { // primeiro quadro deitado: o que arrebenta na hora (a explosao da carga vem de main.js)
    const fx = fxOf(), t = it.t, k = t.kind;
    if (!fx) return;
    if (k === 'tree') for (let i = 0; i < 7; i++) fx.chunk({ x: t.bx, y: it.gy + BREAK, z: t.bz, vx: rnd(-7, 7) + it.dir.x * 6, vy: rnd(4, 10), vz: rnd(-7, 7) + it.dir.z * 6, sx: rnd(0.1, 0.2), sy: rnd(0.1, 0.2), sz: rnd(0.6, 1.2), color: i % 2 ? 0x6b4a2c : 0xd9b98a, gy: it.gy, life: rnd(2, 3) });
    if (it.wires) { // os fios arrebentam: estalo na cruzeta e nos vizinhos
      for (const p of it.wires.nb) fx.wireSparks(p.x, p.z, p.y + it.H - 1.7, 22);
      fx.wireSparks(t.bx, t.bz, it.gy + it.H - 1.6, 30);
      layWires(it.wires, true);
    }
    if (k === 'facade') fx.bricks(t.bx, t.bz, it.gy + 1, it.dir.x, it.dir.z, 10, it.gy, 5);
    if (k === 'shopsign') { fx.wireSparks(t.bx, t.bz, it.gy + it.H - 1.5, 16); }
    if (it.glow) it.glow.material = M.glowOff;
  }
  function onLand(it) { // bateu no chao
    const fx = fxOf(), t = it.t, k = t.kind;
    hooks.land?.(t, it.H || 6);
    if (!fx) return;
    const c0 = t.circles[0], c1 = t.circles[t.circles.length - 1];
    if (k === 'facade') for (const c of t.circles) { fx.bricks(c.x, c.z, it.gy + 1.2, it.dir.x, it.dir.z, 7, groundY(c.x, c.z), 4); for (let i = 0; i < 3; i++) fx.dust(c.x, c.z, [0.7, 0.6, 0.52], it.gy); }
    if (k === 'scaffold') for (let i = 0; i < 10; i++) { const c = t.circles[i % t.circles.length]; fx.chunk({ x: c.x, y: it.gy + 1, z: c.z, vx: rnd(-6, 6), vy: rnd(3, 8), vz: rnd(-6, 6), sx: i % 2 ? 2.2 : 0.12, sy: 0.12, sz: i % 2 ? 0.35 : 2.4, color: i % 2 ? 0xb88a4e : 0x7d838c, gy: groundY(c.x, c.z), life: rnd(3, 4.5), spin: 6 }); }
    if (k === 'shopsign' || k === 'billboard' || k === 'lamppost') for (let i = 0; i < 9; i++) fx.chunk({ x: c1.x, y: it.gy + 1, z: c1.z, vx: rnd(-6, 6), vy: rnd(2, 7), vz: rnd(-6, 6), sx: rnd(0.2, 0.5), sy: 0.04, sz: rnd(0.2, 0.4), color: i % 3 ? 0xdfeaf2 : 0xff3fae, gy: groundY(c1.x, c1.z), life: rnd(2, 3) });
    if (k === 'tank') for (const c of [c0, c1]) for (let i = 0; i < 2; i++) fx.splash(c.x, c.z);
  }

  function updateSpecial(it, dt, time) {
    const t = it.t, st = t.state, fx = fxOf();
    const fresh = st !== it.prev;
    if (it.special === 'scatter') {
      if (st === 'down') {
        if (fresh && fx) {
          if (t.kind === 'gas') { fx.shockRing(t.bx, t.bz, 7, it.gy); fx.barrelBlast(t.bx, t.bz, it.gy); it.burnB = fx.burn(t.bx, t.bz, it.gy, 10, 1.4, 22); }
          if (t.kind === 'stall') for (let i = 0; i < 16; i++) fx.chunk({ x: t.bx + rnd(-1.5, 1.5), y: it.gy + 1.4, z: t.bz + rnd(-1.5, 1.5), vx: it.dir.x * rnd(3, 9) + rnd(-2, 2), vy: rnd(3, 7), vz: it.dir.z * rnd(3, 9) + rnd(-2, 2), sx: 0.24, sy: 0.24, sz: 0.24, color: it.fruit[i % 4], gy: it.gy, life: rnd(3, 5), spin: 8 });
        }
        it.k = Math.min(1, (it.k || 0) + dt / it.dur);
        it.pile.forEach((m, i) => {
          const h = m.userData.home, to = m.userData.to, e = it.k, ee = 1 - (1 - e) * (1 - e);
          const lag = it.rocket ? Math.min(1, ee * (1 + (i % 3) * 0.12)) : ee;
          m.position.set(h.x + (to.x - h.x) * lag, h.y + (to.y + it.lift - h.y) * lag + Math.sin(Math.PI * lag) * it.peak * (0.75 + (i % 4) * 0.12), h.z + (to.z - h.z) * lag);
          m.rotation.set(e * 9 + i, (m.userData.r0 || 0) + e * 4, e * 6 * (i % 2 ? 1 : -1));
          if (it.rocket && fx && e < 1 && Math.random() < 0.6) fx.emit({ x: m.position.x, z: m.position.z, y: m.position.y + 0.5, vx: 0, vz: 0, vy: 0, life: 0.35, s0: 1.8, s1: 0.4, c0: [1, 0.8, 0.3], c1: [0.9, 0.2, 0.03], a0: 0.95, a1: 0 });
          if (e >= 1) m.rotation.set(Math.PI / 2 * (i % 3 === 0 ? 0 : 1), i + (m.userData.r0 || 0), 0); // deitado ou de pe, espalhado
        });
        if (it.canopy) { const e = Math.min(1, it.k * 1.6); it.canopy.rotation.set(0, 0, 0); it.canopy.position.y = it.gy - e * 1.6; it.canopy.rotateOnWorldAxis(V1.set(it.dir.z, 0, -it.dir.x), e * 1.25); }
        if (it.cage) { it.cage.rotation.set(0, 0, 0); it.cage.rotateOnWorldAxis(V1.set(-it.dir.z, 0, it.dir.x), Math.min(0.3, it.k * 0.5)); } // a gaiola entorta para tras
        if (it.k >= 1 && !it.landed) { it.landed = true; hooks.land?.(t, 4); if (fx && it.rocket) for (const m of it.pile) if (Math.random() < 0.5) fx.burn(m.position.x, m.position.z, m.position.y - 0.4, 6 + Math.random() * 4, 0.4, 9); }
      } else if (st === 'warn') {
        it.pile.forEach((m, i) => { m.position.x = m.userData.home.x + Math.sin(time * 50 + i) * 0.05; });
        if (t.kind === 'gas' && fx && Math.random() < dt * 30) { const m = it.pile[(Math.random() * it.pile.length) | 0]; fx.emit({ x: m.position.x, z: m.position.z, y: m.position.y + 1.4, vx: rnd(-3, 3), vz: rnd(-3, 3), vy: 2 + Math.random() * 2, life: 0.5, s0: 0.5, s1: 1.8, c0: [0.92, 0.94, 0.96], a0: 0.6, a1: 0, drag: 2 }); } // gas vazando
        if (it.canopy) it.canopy.rotation.z = Math.sin(time * 18) * 0.03 * Math.min(1, t.t * 2);
      } else if (it.k || it.landed) {
        it.k = 0; it.landed = false;
        fx?.stop(it.burnB);
        it.pile.forEach((m) => { m.position.copy(m.userData.home); m.rotation.set(0, m.userData.r0 || 0, 0); });
        if (it.canopy) { it.canopy.rotation.set(0, 0, 0); it.canopy.position.y = it.gy; }
        if (it.cage) it.cage.rotation.set(0, 0, 0);
      }
      return;
    }
    if (it.special === 'crane') {
      if (st === 'warn') { // o cabo range: o conteiner comeca a balancar e a lanca acompanha
        const k = Math.min(1, t.t / 0.9), phi = Math.sin(time * 5.2) * 0.32 * k;
        V1.set(it.dir.x * Math.sin(phi), -Math.cos(phi), it.dir.z * Math.sin(phi)); // do gancho para o conteiner
        it.cable.quaternion.setFromUnitVectors(DOWN, V1);
        it.cont.position.set(it.hook.x + V1.x * (it.rope + 1.3), it.hook.y + V1.y * (it.rope + 1.3), it.hook.z + V1.z * (it.rope + 1.3));
        it.cont.rotation.set(0, it.yD, 0); it.cont.quaternion.premultiply(it.cable.quaternion);
        it.rig.rotation.y = Math.sin(time * 2.6) * 0.03 * k;
        it.from = it.cont.position.clone();
      } else if (st === 'down') {
        if (fresh) { it.cable.visible = false; it.vy = 0; it.from ||= it.cont.position.clone(); fx?.wireSparks(it.hook.x, it.hook.z, it.from.y + 1.4, 16); it.y0 = it.from.y; }
        if (!it.landed) {
          it.vy += 40 * dt;
          const y = Math.max(it.to.y, it.cont.position.y - it.vy * dt), e = 1 - (y - it.to.y) / Math.max(0.1, it.y0 - it.to.y);
          it.cont.position.set(it.from.x + (it.to.x - it.from.x) * e, y, it.from.z + (it.to.z - it.from.z) * e);
          it.cont.rotation.set(0, it.yD + e * 0.12, 0.08 * e);
          if (y <= it.to.y) { it.landed = true; it.cont.rotation.z = 0.03; hooks.land?.(t, 8); if (fx) for (let i = 0; i < 6; i++) fx.sparks(it.to.x + rnd(-3, 3) * it.dir.x, it.to.z + rnd(-3, 3) * it.dir.z, 6, 0, 0, it.to.y - 1.2); }
        }
      } else if (it.landed || !it.cable.visible || it.from) {
        it.landed = false; it.vy = 0; it.from = null; it.cable.visible = true; it.cable.quaternion.identity(); it.rig.rotation.y = 0;
        it.cont.position.set(it.hook.x, it.hang, it.hook.z); it.cont.rotation.set(0, it.yD, 0);
      }
      return;
    }
    if (it.special === 'rooftank') {
      const ax = V1.set(it.dir.z, 0, -it.dir.x); // tomba para o lado da pista
      if (st === 'warn') {
        const k = Math.min(1, t.t * 1.6);
        it.tank.rotation.set(0, 0, 0); it.tank.rotateOnWorldAxis(ax, Math.max(0, Math.sin(time * 14)) * 0.08 * k);
        if (!it.dry && fx && Math.random() < dt * 14) fx.emit({ x: it.home.x + it.dir.x * 1.5, z: it.home.z + it.dir.z * 1.5, y: it.home.y + 1, vx: it.dir.x * 1.5, vz: it.dir.z * 1.5, vy: 0, g: 22, life: 0.8, s0: 0.5, s1: 0.3, c0: [0.7, 0.88, 1], a0: 0.85, a1: 0.2 });
      } else if (st === 'down') {
        if (fresh) { it.e = 0; for (let i = 0; i < 6 && fx; i++) fx.chunk({ x: it.home.x, y: it.home.y, z: it.home.z, vx: it.dir.x * rnd(2, 6) + rnd(-2, 2), vy: rnd(1, 5), vz: it.dir.z * rnd(2, 6) + rnd(-2, 2), sx: 0.5, sy: 0.25, sz: 0.3, color: 0xa8a49b, gy: it.gy, life: 3 }); }
        if (!it.landed) {
          it.e = Math.min(1, it.e + dt / 0.85);
          const e = it.e, h = it.home, to = it.to;
          it.tank.position.set(h.x + (to.x - h.x) * e, h.y + (to.y - h.y) * e * e + Math.sin(Math.PI * e) * 1.5, h.z + (to.z - h.z) * e);
          it.tank.rotation.set(0, 0, 0); it.tank.rotateOnWorldAxis(ax, e * (it.dry ? 0.12 : Math.PI / 2));
          if (e >= 1) { it.landed = true; hooks.land?.(t, 7); if (fx) for (let i = 0; i < 5; i++) it.dry ? fx.dust(to.x + it.dir.x * rnd(-3, 3), to.z + it.dir.z * rnd(-3, 3), undefined, it.gy) : fx.splash(to.x + it.dir.x * rnd(-2.5, 2.5), to.z + it.dir.z * rnd(-2.5, 2.5)); }
        }
      } else if (it.landed || it.e) {
        it.landed = false; it.e = 0; it.tank.position.copy(it.home); it.tank.rotation.set(0, 0, 0);
      }
      return;
    }
    // slide: banca e carro
    const car = BOOM.has(t.kind);
    if (st === 'warn') {
      if (it.blink) it.blink.material.opacity = Math.sin(time * 16) > 0 ? 0.75 : 0;
      it.obj.position.x = it.home.x + Math.sin(time * 40) * 0.04;
    } else if (st === 'down') {
      if (fresh) {
        it.e = 0; if (it.blink) it.blink.material.opacity = 0;
        if (car) { burnModel(it, true); fx?.shockRing(t.bx, t.bz, 7, it.gy); fx?.flash(t.bx, t.bz, 1.6, it.gy + 2, 0xffa040); if (fx) for (let i = 0; i < 10; i++) fx.chunk({ x: it.home.x, y: it.gy + 1, z: it.home.z, vx: rnd(-9, 9), vy: rnd(6, 16), vz: rnd(-9, 9), sx: rnd(0.3, 1), sy: 0.08, sz: rnd(0.3, 0.9), color: i % 3 ? it.mats.paint.color.getHex() : 0xdfeaf2, gy: it.gy, life: rnd(3, 4.5), spin: 14, trail: i < 3 ? 'smoke' : null }); }
        else if (fx) for (let i = 0; i < 22; i++) fx.chunk({ x: it.home.x + rnd(-1, 1), y: it.gy + rnd(0.5, 2.5), z: it.home.z + rnd(-1, 1), vx: it.dir.x * rnd(2, 8) + rnd(-3, 3), vy: rnd(2, 6), vz: it.dir.z * rnd(2, 8) + rnd(-3, 3), sx: 0.45, sy: t.kind === 'newsstand' ? 0.02 : 0.3, sz: 0.6, color: t.kind === 'cart' ? [0xff8a1a, 0xd6271c, 0xf2d43a, 0x6fbf3a][i % 4] : i % 4 ? 0xece6d6 : 0xd8342a, gy: it.gy, life: rnd(4, 6), spin: 6, g: 5, drag: 1.6 }); // jornais voando
      }
      if (!it.landed) {
        it.e = Math.min(1, it.e + dt / (car ? 1.05 : 0.7));
        const e = it.e, h = it.home, to = it.to, ee = car ? e : 1 - (1 - e) * (1 - e);
        const lift = car ? Math.sin(Math.PI * e) * 6 : Math.sin(Math.PI * Math.min(1, e * 1.4)) * 0.6;
        it.obj.position.set(h.x + (to.x - h.x) * ee, h.y + (to.y - h.y) * ee + lift + (car ? 1.6 * e : 0), h.z + (to.z - h.z) * ee);
        let dy = (car ? it.yD : it.homeYaw + Math.PI / 2) - it.homeYaw; // carro atravessa a pista; banca deita de lado
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        const yaw = it.homeYaw + dy * Math.min(1, e * 1.3);
        it.obj.rotation.set(0, yaw, 0);
        it.obj.rotateOnWorldAxis(V1.set(it.dir.z, 0, -it.dir.x), car ? e * Math.PI : Math.min(1, e * 1.6) * Math.PI / 2); // carro capota de rodas para cima; banca deita de lado
        if (car && fx && Math.random() < 0.7) fx.emit({ x: it.obj.position.x, z: it.obj.position.z, y: it.obj.position.y + 0.6, vx: 0, vz: 0, vy: 1, life: 0.5, s0: 2.6, s1: 0.6, c0: [1, 0.8, 0.3], c1: [0.9, 0.2, 0.03], a0: 0.9, a1: 0 });
        if (e >= 1) {
          it.landed = true; hooks.land?.(t, car ? 7 : 5);
          if (fx) { if (car) { it.burnB = fx.burn(to.x, to.z, to.y + (car ? 0.4 : 0), 22, 1.6, 14); fx.sparks(to.x, to.z, 16, it.dir.x, it.dir.z, to.y); } for (let i = 0; i < 6; i++) fx.dust(to.x + rnd(-2, 2), to.z + rnd(-2, 2), undefined, to.y); }
        }
      }
    } else if (it.landed || it.e) {
      it.landed = false; it.e = 0; fxOf()?.stop(it.burnB);
      if (car) burnModel(it, false);
      it.obj.position.copy(it.home); it.obj.rotation.set(0, it.homeYaw, 0);
    }
  }

  // barris ja estourados na carga da pista nao explodem de novo (a rodada nova os traz de volta sem efeito)
  const barrelWas = new Map(pumps.map((p) => [p, p.burnt]));

  return {
    update(dt, time) {
      const fx = fxOf();
      // Plano 2.0: barril que acabou de explodir solta tampas, chapas, fogo e fumaca
      for (const p of pumps) {
        const was = barrelWas.get(p);
        if (p.burnt && !was && fx && dt > 0) fx.barrelBlast(p.x, p.z, p.y ?? groundY(p.x, p.z));
        barrelWas.set(p, p.burnt);
      }
      // icones: aparecem em TODAS as acoes visiveis na tela quando algum piloto vivo tem >= 1 ponto (destaque extra no alvo prioritario)
      const ready = new Set(), bombs = new Set(), primaryT = new Set(), primaryB = new Set();
      let anyCan = false;
      for (const c of game.cars) {
        if (!c.alive || (c.bar || 0) < 1) continue;
        anyCan = true;
        const g = game.traps.bestTarget ? game.traps.bestTarget(c, game) : game.traps.targetAhead(c);
        if (g?.t) primaryT.add(g.t); else if (g?.p) primaryB.add(g.p);
      }
      if (anyCan) {
        if (game.camera?.ready && game.traps.visibleTargets) {
          for (const g of game.traps.visibleTargets(game.camera)) {
            if (g.t) ready.add(g.t); else if (g.p) bombs.add(g.p);
          }
        } else {
          for (const t of primaryT) ready.add(t);
          for (const p of primaryB) bombs.add(p);
        }
      }
      // explosivos (barril, bomba, dinamite) visiveis na tela que alguem pode detonar; os armados piscam
      for (const [p, sp] of bombIcons) if (!bombs.has(p) && !p.lit) { sp.visible = false; }
      for (const p of bombs) {
        let sp = bombIcons.get(p);
        if (!sp) { sp = new THREE.Sprite(blastMat); sp.scale.setScalar(3.9); sp.renderOrder = 5; parent.add(sp); bombIcons.set(p, sp); }
        sp.visible = true; sp.material = blastMat;
        sp.position.set(p.x, p.y + 5, p.z);
        animateStyleIcon(sp, p.y + 5, 3.9, time, { primary: primaryB.has(p) });
      }
      for (const [p, sp] of bombIcons) if (p.lit) { sp.visible = Math.sin(time * 30) > 0; sp.material = blastMat; sp.scale.setScalar(4.6); sp.position.set(p.x, p.y + 4.2, p.z); }
      for (const it of items) {
        it.icon.visible = ready.has(it.t);
        if (it.icon.visible) animateStyleIcon(it.icon, it.pivot.position.y + it.icon.userData.h0, 4.4, time, { primary: primaryT.has(it.t) });
        if (it.update) { it.update(dt, time); it.prev = it.t.state; continue; }
        if (it.special) { updateSpecial(it, dt, time); it.prev = it.t.state; continue; }
        const st = it.t.state;
        if (st === 'warn') {
          const k = Math.min(1, it.t.t / 1.0); // 0 -> 1 durante o aviso
          // a carga pisca cada vez mais rapido; o objeto so treme (ainda inteiro)
          it.charge.visible = true;
          it.charge.material.emissiveIntensity = Math.sin(time * (10 + 30 * k)) > 0 ? 3 : 0.2;
          it.th = 0.012 * Math.sin(time * 40) * k; it.w = 0;
          it.pivot.quaternion.setFromAxisAngle(it.axis, it.th);
          it.shadow.scale.x = 0.25 + 0.75 * k;
          it.shadow.material.opacity = 0.18 + 0.4 * k;
          it.bounces = 0; it.landed = false;
          if (it.glow) it.glow.material = Math.sin(time * 23) > -0.2 ? M.glowOn : M.glowOff; // luminaria piscando
          if (it.wires && k > 0.6 && fxOf() && Math.random() < dt * 8) { const p = it.wires.nb[Math.random() < 0.5 ? 0 : 1]; fxOf().wireSparks((p.x + it.t.bx) / 2, (p.z + it.t.bz) / 2, it.gy + it.H - 2.4, 4); }
        } else if (st === 'down') {
          if (it.charge.visible || it.prev !== 'down') { it.charge.visible = false; it.th = 0.1; it.w = 2.4; onFall(it); } // explodiu: tranco inicial
          // queda de verdade: barra presa na base, gravidade acelera com o seno do angulo; quica e assenta
          if (!it.landed) {
            const h = Math.min(dt, 1 / 30);
            it.w += FALL_K * Math.sin(Math.min(it.th, Math.PI / 2)) * h;
            it.th += it.w * h;
            if (it.th >= it.rest) {
              it.th = it.rest;
              if (it.bounces === 0) onLand(it);
              if (it.w > 1.2 && it.bounces < 2) { it.w = -it.w * 0.28; it.bounces++; } else { it.w = 0; it.landed = true; }
            }
            // a copa girando solta folhas pelo caminho (marca o giro visto de cima)
            if (it.spin && it.bounces === 0 && fxOf() && Math.random() < dt * 30) {
              const up = (it.H - BREAK) * 0.8 * Math.cos(it.th), out = (it.H - BREAK) * 0.8 * Math.sin(it.th);
              fxOf().leaves(it.t.bx + it.dir.x * out, it.t.bz + it.dir.z * out, 0.2, false, it.gy + up - 3);
            }
            // a fachada solta tijolos do alto enquanto tomba
            if (it.t.kind === 'facade' && it.bounces === 0 && fxOf() && Math.random() < dt * 40) {
              const r = it.th / it.rest, a = rnd(-4.2, 4.2), up = (it.H - BREAK) * Math.cos(it.th), out = (it.H - BREAK) * Math.sin(it.th);
              fxOf().bricks(it.t.bx + it.tan.x * a + it.dir.x * out, it.t.bz + it.tan.z * a + it.dir.z * out, it.gy + BREAK + up, it.dir.x, it.dir.z, 1, it.gy, 4 + 6 * r);
            }
          }
          // arvore: gira no proprio eixo enquanto tomba (a copa nao e simetrica: da para ver)
          it.pivot.quaternion.setFromAxisAngle(it.axis, it.th);
          if (it.spin) it.pivot.quaternion.multiply(segQ.setFromAxisAngle(UPV, it.spin * Math.min(1, it.th / it.rest)));
          it.shadow.scale.x = 1;
          it.shadow.material.opacity = Math.max(0, it.shadow.material.opacity - dt * 2);
          // fios soltos no chao: faisca de vez em quando (taxa baixa: o lote de particulas e dividido com as explosoes)
          if (it.wires && fxOf() && it.t.t < 20) {
            it.wires.sparkT -= dt;
            if (it.wires.sparkT <= 0) {
              it.wires.sparkT = 0.25 + Math.random() * 0.7;
              const e = it.wires.ends[(Math.random() * it.wires.ends.length) | 0];
              if (e) { fxOf().wireSparks(e.x, e.z, e.y + 0.1, 9); if (Math.random() < 0.3) fxOf().smoke(e.x, e.z, 0.4, e.y - 0.6); }
            }
          }
        } else {
          if (it.prev !== st || it.th) {
            it.th = 0; it.w = 0; it.landed = false; it.charge.visible = false;
            it.pivot.quaternion.identity();
            it.shadow.material.opacity = 0;
            it.shadow.scale.x = 0.01;
            if (it.wires) layWires(it.wires, false);
            if (it.glow) it.glow.material = M.glowOn;
          }
        }
        it.prev = st;
      }
    },
    event() {},
    arm() {}, // o pisca do explosivo armado vem do proprio update (p.lit)
  };
}
