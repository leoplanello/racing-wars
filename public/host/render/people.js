// Pessoas de todas as pistas (1.2): modelo, roupas, animacao, quem torce, passeia, danca, foge e atravessa, e o
// atropelamento (voo, queda e o corpo largado no chao). So visual: a simulacao nao conhece as pessoas.
//
// Uma malha instanciada por roupa e variante, mais uma malha simples unica para quem esta longe (LOD). O esqueleto vive no
// shader: cada vertice sabe o membro (perna, braco, tronco), o segmento (coxa/canela, braco/antebraco) e o pivo, e o shader
// dobra quadril, joelho, ombro e cotovelo e inclina o tronco. A CPU so escreve quando algo muda:
//   instanceColor.r   cor da camisa (0xRRGGBB, sRGB); dela saem tambem a semente da pessoa, o tom de pele e o cabelo
//   instanceColor.g   animacao: estado de origem + 16 * estado de destino + 256 * mistura (0..255), para trocar suave
//   instanceColor.b   fase do passo (andar/correr: acompanha o chao percorrido) ou a hora do tombo (voo/queda)
// Parado, torcendo e dancando nao custa CPU nenhuma: o shader anima pelo relogio. O Culler (render/cull.js) copia
// instanceColor junto com a matriz e esconde instancia de escala zero, que e como a troca de LOD apaga a copia nao usada.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { colored } from './colored.js';
import { bounce } from './collide.js';

// ---- roupas: [camisa, calca, chapeu/cabelo, tipo de chapeu]; a variante impar e mulher. Estilo (manga, perna, sapato,
// acessorios) em STYLE. Chapeus: brim, cap, capb (bone virado), hood, helmet, hard (capacete de obra), peaked (quepe),
// toque (chapeu de cozinheiro), bandana, bun (coque), hair.
export const OUTFITS = {
  cowboy: [[0xb33a2b, 0x3c4f7a, 0x7a4a24, 'brim'], [0x3f6fb0, 0x2f3a52, 0x5c3a1e, 'brim'], [0xc9a46a, 0x384a6e, 0x3b2a1c, 'brim']],
  eskimo: [[0xf0ece4, 0x3a3230, 0xf0ece4, 'hood'], [0x8a5a36, 0x2b2522, 0x8a5a36, 'hood'], [0x3f78c0, 0x2b2b33, 0x3f78c0, 'hood']],
  townsfolk: [[0xe8c64a, 0x3a5f8f, 0x3a2414, 'hair'], [0x59a86a, 0x4a3b30, 0x1d1712, 'hair'], [0xd9568b, 0x2f3a52, 0x9a6a3c, 'hair'], [0x4a7ab0, 0x3a3f4a, 0x1d1712, 'bun']],
  camper: [[0xc0392b, 0x445566, 0x2e6f3a, 'cap'], [0x2e7d5b, 0x5a4a3a, 0xe8c64a, 'cap'], [0x8e44ad, 0x3a3f4a, 0xff8a00, 'cap']],
  tourist: [[0xff6fa3, 0xe9e2cf, 0xf3e3a1, 'brim'], [0x30c0c8, 0xf1f1f1, 0xf3e3a1, 'brim'], [0xffd23a, 0x5a87c8, 0xffffff, 'cap'], [0xff8a3a, 0x2f6fd0, 0x3a2414, 'hair']],
  scientist: [[0xff7a1a, 0xff7a1a, 0xffffff, 'helmet'], [0xffd23a, 0x3b3f4a, 0xffd23a, 'helmet'], [0xd8dde4, 0xd8dde4, 0xff7a1a, 'helmet']],
  skier: [[0xff3b6b, 0x1d1f24, 0x2f80ed, 'helmet'], [0x2fd27a, 0x2b2e36, 0xffffff, 'helmet'], [0xffa31a, 0x2f3a52, 0x111111, 'helmet']],
  miner: [[0x8a6a3a, 0x3d4a66, 0xffd23a, 'hard'], [0xb04a2a, 0x4a3b30, 0xe8e8e8, 'hard'], [0x5a6b7a, 0x2f2a26, 0xffd23a, 'hard']],
  farmer: [[0xc0392b, 0x3e5f9a, 0xe7c66a, 'brim'], [0xf1f1f1, 0x3e5f9a, 0xe7c66a, 'brim'], [0x6b8e3a, 0x6b4a2e, 0x7a4a24, 'cap']],
  surfer: [[0x2fb8d8, 0xff8a3a, 0xe8c64a, 'hair'], [0xffd23a, 0x2f6fd0, 0x3a2414, 'hair'], [0xf1c7a0, 0x1fa36a, 0x1d1712, 'hair']],
  fisher: [[0xffc21a, 0x3a3f4a, 0xffc21a, 'hood'], [0x2f6f4a, 0x4a3b30, 0x2f6f4a, 'cap'], [0xd9483a, 0x2b2522, 0x3a3f4a, 'hood']],
  snowboarder: [[0x7a3fd0, 0x1d1f24, 0x1fc04a, 'helmet'], [0xff6a1a, 0x2b2e36, 0x111111, 'helmet'], [0x1fb0c8, 0x3a2f52, 0xffffff, 'cap']],
  skater: [[0xd9568b, 0x2b2e36, 0xf0ece4, 'hood'], [0x3f78c0, 0x1d1f24, 0xd9483a, 'cap'], [0xf0ece4, 0x5a3a8a, 0xf0ece4, 'hood']],
  vendor: [[0xffffff, 0x3a5f8f, 0xffffff, 'cap'], [0xff8a3a, 0x4a3b30, 0x3a2414, 'hair'], [0x1fa36a, 0x2f3a52, 0xe8c64a, 'brim']],
  clubber: [[0x16161c, 0x1a1a22, 0x111111, 'hair'], [0xff2bd6, 0x111114, 0x1d1712, 'hair'], [0x22e0ff, 0x18181f, 0x3a2414, 'cap'], [0xf4f4f4, 0x111111, 0x111111, 'hair'], [0x8a2be2, 0x222228, 0xd9b44a, 'hair'], [0xc8ff2e, 0x15151a, 0x1d1712, 'hood']],
  cyclist: [[0xffd23a, 0x111111, 0xd9483a, 'helmet'], [0x2f80ed, 0x111111, 0xffffff, 'helmet'], [0xd9483a, 0x2b2e36, 0x2fd27a, 'helmet']],
  // 1.2: para os mapas reais
  resident: [[0xf4f4f4, 0x3a5f8f, 0x1d1712, 'hair'], [0x2fa35a, 0x2b2e36, 0x3a2414, 'hair'], [0xffd23a, 0x1f4f8f, 0x1d1712, 'capb'], [0xd9483a, 0x6b5a4a, 0x1d1712, 'bun'], [0x6b7a8a, 0x3a3f4a, 0x2a2a2a, 'hair']],
  bather: [[0x2f80ed, 0xff8a3a, 0xf3e3a1, 'hair'], [0xff3b6b, 0x1fa36a, 0x3a2414, 'hair'], [0xffd23a, 0x2f6fd0, 0xffffff, 'cap'], [0x8e44ad, 0xd9483a, 0x1d1712, 'bun']],
  police: [[0x2b3f66, 0x1d2333, 0x1d2333, 'peaked'], [0x3f5f8f, 0x1d2333, 0x1d2333, 'peaked'], [0x2b3f66, 0x1d2333, 0x1d2333, 'hair']],
  worker: [[0x3f6fb0, 0x2f3a52, 0xffd23a, 'hard'], [0xf1f1f1, 0x3a5f8f, 0xf4f4f4, 'hard'], [0x6b7a8a, 0x4a3b30, 0xff7a1a, 'hard']],
  cook: [[0xf4f4f4, 0x2b2e36, 0xf4f4f4, 'toque'], [0xd9483a, 0x2b2e36, 0xd9483a, 'bandana'], [0xffd23a, 0x3a3f4a, 0x1d1712, 'hair']],
  dancer: [[0xff2bd6, 0x111114, 0x1d1712, 'capb'], [0x22e0ff, 0x1d1f24, 0x1d1712, 'hair'], [0xc8ff2e, 0x15151a, 0xf4f4f4, 'capb'], [0xffd23a, 0x2b2e36, 0x3a2414, 'bun'], [0xf4f4f4, 0x2f6fd0, 0x111111, 'hair'], [0xff6a1a, 0x111114, 0x1d1712, 'hair']],
};
// manga (short/long/none), perna (pants/shorts/trunks), sapato (sneaker/boot/flip/bare), torso (shirt/coat/bare),
// saia nas mulheres, acessorios e `act` (o que a zona faz quando nao diz: cheer, dance, idle)
const STYLE = {
  cowboy: { sleeve: 'long', shoes: 'boot', extras: ['belt'] },
  eskimo: { sleeve: 'long', shoes: 'boot', top: 'coat' },
  townsfolk: { skirt: true },
  camper: { extras: ['bag'] },
  tourist: { legs: 'shorts', skirt: true, extras: ['bag', 'camera'] },
  scientist: { sleeve: 'long', top: 'coat' },
  skier: { sleeve: 'long', shoes: 'boot', top: 'coat', extras: ['goggles', 'bag'] },
  miner: { sleeve: 'long', shoes: 'boot', extras: ['lamp'] },
  farmer: { sleeve: 'long', shoes: 'boot', extras: ['overalls'] },
  surfer: { top: 'bare', legs: 'trunks', shoes: 'bare' },
  fisher: { sleeve: 'long', shoes: 'boot', top: 'coat' },
  snowboarder: { sleeve: 'long', shoes: 'boot', top: 'coat', extras: ['goggles'] },
  skater: { sleeve: 'long' },
  vendor: { extras: ['apron'] },
  clubber: { skirt: true, extras: ['chain'] },
  cyclist: { legs: 'shorts' },
  resident: { legs: 'shorts', shoes: 'flip', skirt: true },
  bather: { top: 'bare', legs: 'trunks', shoes: 'flip' },
  police: { shoes: 'boot', extras: ['belt', 'badge'], uniform: true },
  worker: { shoes: 'boot', extras: ['vest'] },
  cook: { extras: ['apron'] },
  dancer: { sleeve: 'none', legs: 'shorts', extras: ['chain'], act: 'dance' },
};
export const SKINS = [0xf1c7a0, 0xd9a476, 0xa86f48, 0x7a4b2e];
const HAIR = 0x2a1a10;
const BACKPACK = { camper: 0x3f6b46, tourist: 0xc7643a, skier: 0x2b3a5a };
// estados de animacao (o shader le os mesmos numeros)
export const ACT = { idle: 0, walk: 1, run: 2, panic: 3, cheer: 4, dance: 5, fly: 6, down: 7, held: 8 };
const HIP = 0.96, KNEE = 0.52, SHOULDER = 1.52, ELBOW = 1.21;
const TAU = Math.PI * 2;
// fase do passo por unidade andada (um ciclo = dois passos): andar ~1,6 u, correr ~3,6 u, numa pessoa de escala 1
const STRIDE = { [ACT.walk]: TAU / 1.6, [ACT.run]: TAU / 3.6, [ACT.panic]: TAU / 3.4 };

/**
 * Corpo de ~2,1 u, eixo +X = frente, pes em y = 0. `rig`: bracos soltos e atributo `rig` (membro, segmento, tom, pivo z)
 * para o shader, malha indexada; sem ele, bracos erguidos e malha nao indexada (junta com outras pecas: cavaleiros, atiradores).
 * `style`: chave de STYLE ou objeto; `woman`, `bag` (cor da mochila) e `hairDo` (0..3) variam o corpo. `pose` (so sem rig):
 * { arm: [balanco, abertura, cotovelo], leg: [balanco, abertura, joelho] } em radianos; padrao: bracos erguidos.
 */
export function personGeo(shirt, pants, hatC, hat, skin, { rig = false, woman = false, bag = 0, style = null, hairDo = 0, pose = null, lite = false } = {}) {
  const fixed = { arm: [0, 2.5, 0], leg: [0, 0, 0], ...pose };
  const st = (typeof style === 'string' ? STYLE[style] : style) || {};
  const sleeve = st.sleeve || 'short', legs = st.legs || 'pants', shoes = st.shoes || 'sneaker', top = st.top || 'shirt';
  const ex = new Set(st.extras || []);
  if (bag) ex.add('bag'); else ex.delete('bag');
  const parts = [];
  // limb: 0 corpo, +-1 pernas, +-2 bracos; seg: 0 coxa/braco/quadril, 1 canela/antebraco/tronco; tone: 1 camisa, 2 calca, 3 pele, 4 cabelo
  const add = (geo, hex, tone = 0, limb = 0, seg = 0, pz = 0) => {
    if (lite) { geo.computeBoundingSphere(); if (geo.boundingSphere.radius < 0.078) return; } // olho, boca, orelha: menos de um pixel de longe
    const g = colored(geo, hex);
    if (!rig && limb) { // pose fixa: a mesma conta do shader, feita uma vez na geometria
      const arm = Math.abs(limb) === 2, [sw, ab, bd] = arm ? fixed.arm : fixed.leg, root = arm ? SHOULDER : HIP, joint = arm ? ELBOW : KNEE;
      if (seg) g.translate(0, -joint, -pz).rotateZ(arm ? bd : -bd).translate(0, joint, pz);
      g.translate(0, -root, -pz).rotateX(-Math.sign(limb) * ab).rotateZ(sw).translate(0, root, pz);
    }
    if (rig) {
      const n = g.getAttribute('position').count, a = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { a[i * 4] = limb; a[i * 4 + 1] = seg; a[i * 4 + 2] = tone; a[i * 4 + 3] = pz; }
      g.setAttribute('rig', new THREE.BufferAttribute(a, 4));
    }
    parts.push(g);
  };
  // `lite` (de longe): as mesmas pecas, medidas e cores com menos lados
  const cyl = (top, bottom, h, seg = 7, cap = false) => new THREE.CylinderGeometry(top, bottom, h, lite ? (seg > 7 ? 6 : 4) : seg, 1, !cap);
  const ball = (r, w = 8, h = 6) => (lite ? new THREE.SphereGeometry(r * 1.04, r > 0.15 ? 6 : 4, r > 0.15 ? 4 : 2) : new THREE.SphereGeometry(r, w, h));
  const dome = (r, w = 10) => (lite ? new THREE.SphereGeometry(r * 1.04, 6, 2, 0, TAU, 0, Math.PI / 2) : new THREE.SphereGeometry(r, w, 4, 0, TAU, 0, Math.PI / 2));
  const bare = top === 'bare';
  const skirt = woman && st.skirt && legs !== 'trunks';
  const skinT = [skin, 3], shirtT = [shirt, 1], pantsT = [pants, 2];
  const torsoT = bare && !woman ? skinT : shirtT; // banhista: homem sem camisa, mulher de maio
  const armZ = woman ? 0.27 : 0.3, legZ = woman ? 0.115 : 0.125;
  const coat = top === 'coat' ? 1.12 : 1;

  for (const sg of [1, -1]) {
    const lz = sg * legZ;
    // ---- perna: coxa (seg 0) e canela + pe (seg 1, gira no joelho)
    const thighLen = HIP + 0.05 - KNEE;
    if (skirt) add(cyl(0.12, 0.1, thighLen).translate(0, (HIP + 0.05 + KNEE) / 2, lz), ...skinT, sg, 0, lz);
    else if (legs === 'pants') add(cyl(0.13, 0.108, thighLen).translate(0, (HIP + 0.05 + KNEE) / 2, lz), ...pantsT, sg, 0, lz);
    else { // bermuda (ate o meio da coxa) ou sunga/short curto
      const cut = legs === 'trunks' ? 0.82 : 0.7;
      add(cyl(0.138, 0.128, HIP + 0.05 - cut).translate(0, (HIP + 0.05 + cut) / 2, lz), ...pantsT, sg, 0, lz);
      add(cyl(0.118, 0.1, cut - KNEE).translate(0, (cut + KNEE) / 2, lz), ...skinT, sg, 0, lz);
    }
    const shinT = legs === 'pants' && !skirt ? pantsT : skinT;
    if (!lite) add(ball(0.1, 5, 3).translate(0, KNEE, lz), ...shinT, sg, 1, lz); // joelho: fecha a dobra
    add(cyl(0.1, 0.072, KNEE - 0.1).translate(0, (KNEE + 0.1) / 2, lz), ...shinT, sg, 1, lz);
    if (shoes === 'boot') {
      add(cyl(0.095, 0.098, 0.24).translate(0, 0.17, lz), 0x4a3020, 0, sg, 1, lz);
      add(ball(0.12, 6, 3).scale(1.5, 0.62, 0.86).translate(0.07, 0.08, lz), 0x4a3020, 0, sg, 1, lz);
      if (!lite) add(new THREE.BoxGeometry(0.34, 0.045, 0.18).translate(0.06, 0.022, lz), 0x2a1c12, 0, sg, 1, lz);
    } else if (shoes === 'flip' || shoes === 'bare') {
      add(ball(0.1, 5, 3).scale(1.55, 0.5, 0.8).translate(0.06, 0.06, lz), ...skinT, sg, 1, lz);
      if (shoes === 'flip') add(new THREE.BoxGeometry(0.32, 0.03, 0.15).translate(0.06, 0.015, lz), sg > 0 ? 0x2f80ed : 0xffd23a, 0, sg, 1, lz);
    } else {
      add(ball(0.12, 6, 3).scale(1.5, 0.66, 0.84).translate(0.065, 0.09, lz), 0x2b2320, 0, sg, 1, lz);
      if (!lite) add(new THREE.BoxGeometry(0.34, 0.045, 0.18).translate(0.065, 0.022, lz), 0xeceae4, 0, sg, 1, lz);
    }
    // ---- braco: ombro + braco (seg 0) e antebraco + mao (seg 1, gira no cotovelo). Sem rig: erguidos (cavaleiro, atirador)
    const az = sg * armZ;
    const shoulderT = sleeve === 'none' || (bare && !woman) ? skinT : shirtT;
    add(ball(0.1 * coat, 6, 4).translate(0, SHOULDER - 0.02, az), ...shoulderT, sg * 2, 0, az);
    if (sleeve === 'short' && !bare) {
      add(cyl(0.098, 0.09, 0.17).translate(0, SHOULDER - 0.1, az), ...shirtT, sg * 2, 0, az); // manga curta
      add(cyl(0.074, 0.068, SHOULDER - 0.17 - ELBOW).translate(0, (SHOULDER - 0.17 + ELBOW) / 2, az), ...skinT, sg * 2, 0, az);
    } else add(cyl(0.085 * coat, 0.072 * coat, SHOULDER - ELBOW).translate(0, (SHOULDER + ELBOW) / 2, az), ...(sleeve === 'long' ? shirtT : skinT), sg * 2, 0, az);
    const foreT = sleeve === 'long' ? shirtT : skinT;
    add(ball(0.07 * coat, 5, 3).translate(0, ELBOW, az), ...foreT, sg * 2, 1, az);
    add(cyl(0.068 * coat, 0.054, ELBOW - 0.95).translate(0, (ELBOW + 0.95) / 2, az), ...foreT, sg * 2, 1, az);
    add(ball(0.07, 5, 4).scale(0.85, 1.2, 0.68).translate(0.015, 0.89, az), ...skinT, sg * 2, 1, az);
    // ---- rosto (de cada lado): orelha, olho branco com pupila, sobrancelha
    add(ball(0.05, 4, 3).scale(0.6, 1, 0.8).translate(0.0, 1.9, sg * 0.215), ...skinT, 0, 1);
    add(ball(0.05, 5, 4).scale(0.45, 1.15, 0.9).translate(0.19, 1.93, sg * 0.082), 0xfbfaf6, 0, 0, 1);
    add(ball(0.032, 4, 3).scale(0.5, 1.1, 1).translate(0.214, 1.925, sg * 0.084), 0x1a1410, 0, 0, 1);
    add(new THREE.BoxGeometry(0.03, 0.024, 0.085).rotateX(sg * 0.12).translate(0.2, 2.02, sg * 0.084), HAIR, 4, 0, 1);
  }
  // ---- quadril (seg 0) e saia
  if (skirt) add(cyl(0.2, 0.33, 0.42, 10).scale(0.86, 1, 1).translate(0, HIP - 0.1, 0), ...pantsT, 0, 0);
  else add(cyl(0.205, 0.2, 0.24, 9).scale(0.8, 1, 1.12).translate(0, HIP + 0.02, 0), ...pantsT, 0, 0);
  if (!bare || woman) add(cyl(0.21, 0.21, 0.05, 9).scale(0.8, 1, woman ? 0.98 : 1.12).translate(0, HIP + 0.12, 0), legs === 'trunks' ? pants : 0x2a211b, 0, 0, 0);
  // ---- tronco (seg 1: inclina, torce e balanca com o quadril parado)
  const chest = woman ? 0.25 : 0.29, waist = woman ? 0.19 : 0.215;
  add(cyl(chest * coat, waist * coat, 0.48, 10).scale(0.72, 1, 1).translate(0, 1.3, 0), ...torsoT, 0, 1); // desce ate dentro do cinto: sem fresta
  add(dome(chest * coat).scale(0.72, 0.42, 1).translate(0, 1.54, 0), ...torsoT, 0, 1);
  if (woman && bare) add(cyl(chest * 0.95, chest * 0.9, 0.16, 10).scale(0.74, 1, 1).translate(0, 1.42, 0), ...shirtT, 0, 1); // maio
  if (top === 'coat') add(cyl(waist * 1.2, waist * 1.25, 0.18, 10).scale(0.78, 1, 1).translate(0, HIP + 0.06, 0), ...shirtT, 0, 0); // barra do casaco
  add(cyl(0.075, 0.085, 0.16).translate(0.01, 1.66, 0), ...skinT, 0, 1);
  // ---- cabeca: grande e redonda (estilo cartum), nariz, boca sorrindo
  add(ball(0.24, 10, 7).scale(0.94, 1.06, 0.92).translate(0.01, 1.92, 0), ...skinT, 0, 1);
  add(ball(0.04, 4, 3).scale(1.1, 1, 0.9).translate(0.225, 1.87, 0), ...skinT, 0, 1);
  add(new THREE.TorusGeometry(0.055, 0.013, 3, 8, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2).translate(0.205, 1.83, 0), 0x7a2e2a, 0, 0, 1);
  // ---- cabelo e chapeus (seg 1, vao com a cabeca)
  const H = (g) => add(g, HAIR, 4, 0, 1);
  const shortHair = () => { H(dome(0.258, 9).scale(0.98, 0.95, 0.97).rotateZ(0.16).translate(-0.01, 1.94, 0)); H(ball(0.215, 8, 5).scale(0.78, 0.95, 1.0).translate(-0.07, 1.93, 0)); };
  if (hat !== 'hood' && hat !== 'helmet' && hat !== 'toque') {
    if (hat === 'hair' && hairDo === 3 && !woman) H(ball(0.31, 10, 7).scale(0.95, 0.85, 1).translate(-0.04, 2.02, 0)); // black power
    else shortHair();
    if (woman && hairDo === 1) { // rabo de cavalo
      H(ball(0.12, 7, 5).translate(-0.18, 2.06, 0));
      H(cyl(0.08, 0.04, 0.42, 6, true).rotateZ(-0.35).translate(-0.3, 1.86, 0));
    } else if (woman) H(ball(0.2, 7, 5).scale(0.6, 1.45, 1.08).translate(-0.12, 1.75, 0)); // comprido
  }
  if (hat === 'brim') {
    add(cyl(0.42, 0.44, 0.04, 11, true).translate(0, 2.08, 0), hatC, 0, 0, 1);
    add(cyl(0.18, 0.23, 0.22, 10, true).translate(0, 2.19, 0), hatC, 0, 0, 1);
    add(cyl(0.232, 0.232, 0.05, 10).translate(0, 2.12, 0), 0x3a2416, 0, 0, 1);
  } else if (hat === 'cap' || hat === 'capb') {
    const back = hat === 'capb' ? -1 : 1;
    add(dome(0.255).scale(1, 0.85, 0.97).translate(0, 2.0, 0), hatC, 0, 0, 1);
    add(cyl(0.17, 0.17, 0.03, 10, true).scale(1.15, 1, 0.95).translate(back * 0.21, 2.02, 0), hatC, 0, 0, 1);
  } else if (hat === 'hood') {
    add(ball(0.29, 11, 8).scale(0.96, 1.08, 1).translate(-0.05, 1.94, 0), hatC, 0, 0, 1);
    add(new THREE.TorusGeometry(0.2, 0.06, 5, 12).scale(1, 1.15, 1).rotateY(Math.PI / 2).translate(0.13, 1.92, 0), 0xb59a78, 0, 0, 1);
  } else if (hat === 'helmet') {
    add(dome(0.27, 12).scale(1.02, 1.05, 1).translate(0, 1.95, 0), hatC, 0, 0, 1);
    if (ex.has('goggles')) add(new THREE.BoxGeometry(0.08, 0.1, 0.36).translate(0.2, 2.0, 0), 0x2a3a5a, 0, 0, 1);
    else add(new THREE.BoxGeometry(0.06, 0.1, 0.32).translate(0.2, 1.95, 0), 0x223344, 0, 0, 1);
  } else if (hat === 'hard') {
    add(dome(0.27, 12).scale(1.05, 1.0, 1).translate(0, 2.0, 0), hatC, 0, 0, 1);
    add(cyl(0.31, 0.31, 0.03, 12, true).scale(1.12, 1, 1).translate(0.03, 2.0, 0), hatC, 0, 0, 1);
    add(new THREE.BoxGeometry(0.4, 0.04, 0.05).translate(0, 2.25, 0), hatC, 0, 0, 1); // friso
    if (ex.has('lamp')) add(cyl(0.05, 0.05, 0.06, 8).rotateZ(Math.PI / 2).translate(0.27, 2.1, 0), 0xfff2a8, 0, 0, 1);
  } else if (hat === 'peaked') {
    add(cyl(0.27, 0.25, 0.14, 12).translate(0, 2.11, 0), hatC, 0, 0, 1);
    add(cyl(0.255, 0.255, 0.04, 12).translate(0, 2.05, 0), 0x111111, 0, 0, 1);
    add(cyl(0.16, 0.16, 0.025, 10, true).scale(0.95, 1, 1.1).translate(0.2, 2.03, 0), 0x111111, 0, 0, 1);
    add(new THREE.BoxGeometry(0.03, 0.06, 0.06).translate(0.27, 2.12, 0), 0xe8c64a, 0, 0, 1);
  } else if (hat === 'toque') {
    add(cyl(0.22, 0.22, 0.14, 12).translate(0, 2.07, 0), hatC, 0, 0, 1);
    add(ball(0.26, 10, 6).scale(1, 0.62, 1).translate(0, 2.25, 0), hatC, 0, 0, 1);
    shortHair();
  } else if (hat === 'bandana') add(dome(0.258).scale(1, 0.8, 0.97).translate(0, 2.0, 0), hatC, 0, 0, 1);
  else if (hat === 'bun') H(ball(0.12, 7, 5).translate(-0.06, 2.2, 0)); // coque no alto
  // ---- acessorios
  if (ex.has('bag')) add(new THREE.BoxGeometry(0.2, 0.42, 0.34).translate(-0.27, 1.36, 0), bag || 0x3f6b46, 0, 0, 1);
  if (ex.has('vest')) {
    add(cyl(chest * 1.08, waist * 1.12, 0.4, 10, true).scale(0.76, 1, 1).translate(0, 1.33, 0), 0xff7a1a, 0, 0, 1);
    add(cyl(chest * 1.1, waist * 1.14, 0.06, 10, true).scale(0.77, 1, 1).translate(0, 1.27, 0), 0xe8f0e0, 0, 0, 1); // faixa refletiva
  }
  if (ex.has('apron')) {
    add(new THREE.BoxGeometry(0.03, 0.36, 0.34).translate(0.19, 1.27, 0), 0xf4f4f4, 0, 0, 1);
    add(new THREE.BoxGeometry(0.03, 0.34, 0.38).translate(0.18, 0.92, 0), 0xf4f4f4, 0, 0, 0);
  }
  if (ex.has('overalls')) {
    add(new THREE.BoxGeometry(0.03, 0.26, 0.26).translate(0.2, 1.24, 0), pants, 2, 0, 1);
    for (const sg of [1, -1]) add(new THREE.BoxGeometry(0.3, 0.035, 0.05).translate(0.04, 1.5, sg * 0.13), pants, 2, 0, 1);
  }
  if (ex.has('belt')) add(new THREE.BoxGeometry(0.1, 0.14, 0.08).translate(0.02, HIP + 0.02, 0.24), 0x1d1712, 0, 0, 0); // coldre
  if (ex.has('badge')) add(new THREE.BoxGeometry(0.03, 0.07, 0.06).translate(0.205, 1.43, 0.1), 0xe8c64a, 0, 0, 1);
  if (ex.has('chain')) add(new THREE.TorusGeometry(0.13, 0.016, 4, 12).rotateX(Math.PI / 2).rotateZ(-0.35).translate(0.06, 1.55, 0), 0xe8c64a, 0, 0, 1);
  if (ex.has('camera')) add(new THREE.BoxGeometry(0.1, 0.1, 0.16).translate(0.23, 1.3, 0.04), 0x1d1f24, 0, 0, 1);
  const body = mergeGeometries(parts);
  return rig ? mergeVertices(body) : body; // indexada: ~1/4 dos vertices; a sem `rig` ainda e juntada a outras pecas
}

/** Corpo da sombra (~100 triangulos): blocos com os mesmos pivos, uma malha para todas as roupas. */
function farGeo() {
  const parts = [];
  const add = (geo, hex, tone, limb = 0, seg = 0, pz = 0) => {
    const g = colored(geo, hex), n = g.getAttribute('position').count, a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { a[i * 4] = limb; a[i * 4 + 1] = seg; a[i * 4 + 2] = tone; a[i * 4 + 3] = pz; }
    g.setAttribute('rig', new THREE.BufferAttribute(a, 4));
    parts.push(g);
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const T = (w, h, d) => new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).scale(w, h, d); // caixa sem tampas: as pontas ficam dentro de outra peca
  for (const sg of [1, -1]) {
    add(T(0.22, HIP - 0.08, 0.22).translate(0, (HIP + 0.08) / 2 + 0.02, sg * 0.125), 0x3a4f6e, 2, sg, 0, sg * 0.125);
    add(B(0.3, 0.1, 0.18).translate(0.05, 0.05, sg * 0.125), 0x2b2320, 0, sg, 0, sg * 0.125);
    add(T(0.15, SHOULDER - 0.8, 0.15).translate(0, (SHOULDER + 0.8) / 2, sg * 0.3), 0xffffff, 1, sg * 2, 0, sg * 0.3); // braco e mao
  }
  add(T(0.32, 0.26, 0.42).translate(0, HIP + 0.02, 0), 0x3a4f6e, 2, 0, 0);
  add(B(0.38, 0.5, 0.52).translate(0, 1.36, 0), 0xffffff, 1, 0, 1);
  add(new THREE.IcosahedronGeometry(0.25, 0).scale(0.98, 1.12, 0.95).translate(0, 1.945, 0), 0xf1c7a0, 3, 0, 1); // cabeca e cabelo
  return mergeVertices(mergeGeometries(parts));
}

const uTime = { value: 0 };
export const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
material.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = uTime;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
attribute vec4 rig;
uniform float uTime;
vec3 rgL; vec4 rgB; float rgSide, rgArm;
float hs(float k) { return fract(sin(mod(instanceColor.r, 7919.0) * 0.0123 * k + k * 1.31) * 43758.5453); }
vec3 rotXY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
vec3 rotYZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
vec3 rotXZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }
// pose de um estado: L = (balanco para a frente, abertura para o lado, dobra do joelho/cotovelo) do membro deste vertice;
// B = (inclinacao do tronco: negativo = para a frente, balanco lateral, torcao, altura do corpo)
void pose(float st, float side, float arm, float ph, float t, out vec3 L, out vec4 B) {
  float sd = hs(1.0), sd2 = hs(5.3), s = sin(ph), c = cos(ph);
  L = vec3(0.0); B = vec4(0.0);
  if (st < 0.5) { // parado: respira, troca o peso de perna e olha em volta
    float br = sin(t * 1.7 + sd * 6.28), shift = sin(t * 0.35 + sd * 9.0);
    L = arm > 0.5 ? vec3(0.05 * br, 0.1, 0.2 + 0.05 * br) : vec3(0.0, 0.04, 0.04 + 0.1 * max(0.0, side * shift));
    B = vec4(0.02 * br, 0.025 * shift, 0.35 * sin(t * 0.23 + sd * 20.0) * max(0.0, sin(t * 0.13 + sd2 * 7.0)), 0.0);
  } else if (st < 1.5) { // andando: a fase vem do chao percorrido
    L = arm > 0.5 ? vec3(-0.4 * side * s, 0.1, 0.3 + 0.18 * max(0.0, -side * s)) : vec3(0.42 * side * s, 0.03, 0.08 + 0.62 * max(0.0, side * c));
    B = vec4(-0.05, 0.03 * s, 0.1 * s, 0.05 * c * c - 0.025);
  } else if (st < 3.5) { // correndo (2) ou fugindo apavorado com os bracos para cima (3)
    L = arm > 0.5 ? vec3(-0.8 * side * s, 0.14, 1.5) : vec3(0.85 * side * s + 0.08, 0.04, 0.25 + 1.3 * max(0.0, side * c));
    B = vec4(-0.28, 0.0, 0.2 * s, 0.14 * c * c - 0.07);
    if (st > 2.5) {
      if (arm > 0.5) L = vec3(2.45 + 0.45 * sin(t * 15.0 + side * 1.3 + sd * 6.0), 0.45 + 0.2 * sin(t * 11.0 + side), 0.5);
      B.x = -0.12; B.z = 0.4 * sin(t * 3.0 + sd * 6.0); // olha para tras
    }
  } else if (st < 4.5) { // torcendo: pula com os bracos para cima ou bate palma
    float hop = max(0.0, sin(t * 7.5 + sd * 20.0));
    bool clap = sd2 < 0.4;
    float k = clap ? 0.08 * (1.0 - hop) : 0.24 * (1.0 - hop);
    if (arm > 0.5) L = clap ? vec3(1.3, -0.26 + 0.3 * (0.5 + 0.5 * sin(t * 13.0 + sd * 9.0)), 0.95) : vec3(2.75 + 0.25 * sin(t * 15.0 + side * 1.6), 0.35, 0.25);
    else L = vec3(k, 0.06, 2.0 * k);
    B = vec4(clap ? 0.04 : 0.1 * hop, 0.0, 0.12 * sin(t * 2.0 + sd * 5.0), (clap ? 0.03 : 0.34) * hop - 0.86 * (1.0 - cos(k)));
  } else if (st < 5.5) { // dancando no ritmo (~130 bpm, todos no mesmo tempo), um passo por pessoa
    float b = t * 13.6 + sd * 0.5, sb = sin(b), sh = sin(b * 0.5), m = floor(sd2 * 4.0), k;
    if (m < 0.5) { // rebolando agachado, cotovelos dobrados
      k = 0.22 + 0.18 * abs(sb);
      L = arm > 0.5 ? vec3(0.55 + 0.35 * sb, 0.3, 1.7) : vec3(k, 0.12, 2.0 * k);
      B = vec4(-0.1, 0.14 * sh, 0.2 * sh, 0.0);
    } else if (m < 1.5) { // bracos para cima balancando
      k = 0.12 + 0.1 * abs(sb);
      L = arm > 0.5 ? vec3(2.65, 0.4 + 0.3 * side * sh, 0.35) : vec3(k, 0.1, 2.0 * k);
      B = vec4(0.05, 0.12 * sh, 0.0, 0.0);
    } else if (m < 2.5) { // passinho de lado
      k = 0.15 + 0.15 * abs(sb);
      L = arm > 0.5 ? vec3(0.45 + 0.3 * side * sh, 0.35, 1.2) : vec3(k, 0.12 + 0.2 * max(0.0, side * sh), 2.0 * k);
      B = vec4(-0.05, -0.1 * sh, 0.35 * sh, 0.0);
    } else { // pulando e socando o ar
      float hop = abs(sh);
      k = 0.2 * (1.0 - hop);
      L = arm > 0.5 ? vec3(1.5 + 1.2 * side * sh, 0.25, 0.6) : vec3(k, 0.05, 2.0 * k);
      B = vec4(0.0, 0.0, 0.15 * sh, 0.3 * hop);
    }
    B.w -= 0.86 * (1.0 - cos(k));
  } else if (st < 6.5) { // voando depois do atropelamento: membros abertos, debatendo e perdendo forca
    float age = max(0.0, t - ph), amp = 0.15 + 0.7 * exp(-age * 1.3), w = age * 8.0 + sd * 6.0;
    L = arm > 0.5 ? vec3(1.1 + 0.9 * sin(w * 0.9 + side * 2.1) * amp, 1.15 + 0.35 * sin(w * 0.7 + side * 1.3), 0.45 + 0.3 * sin(w * 1.3 + side))
                  : vec3(0.15 + 0.45 * sin(w + side * 1.7) * amp, 0.35 + 0.12 * sin(w * 0.8 + side), 0.55 + 0.35 * sin(w * 1.1 + side * 2.0) * amp);
    B = vec4(0.3 * sin(w * 0.5) * amp, 0.0, 0.0, 0.0);
  } else if (st < 7.5) { // largado no chao: cada membro num angulo, com um tremor que passa
    float age = max(0.0, t - ph), tw = exp(-age * 3.0) * sin(age * 28.0 + side * 2.0) * 0.25;
    float h1 = hs(2.0 + side * 1.3 + arm * 3.7), h2 = hs(7.0 + side * 2.9 + arm * 1.1), h3 = hs(11.0 + side * 0.7 + arm * 5.3);
    L = arm > 0.5 ? vec3(mix(0.1, 2.6, h1) + tw, 0.5 + 0.9 * h2, 0.15 + 1.1 * h3) : vec3(0.3 * (h1 - 0.5) + tw, 0.12 + 0.35 * h2, 0.1 + 0.8 * h3);
    B = vec4(0.0, 0.2 * (sd - 0.5), 0.6 * (sd2 - 0.5), 0.0);
  } else { // na garra: chutando e se debatendo
    L = arm > 0.5 ? vec3(1.6 + 0.8 * sin(t * 10.0 + side * 2.0), 0.9, 0.6) : vec3(0.6 * sin(t * 12.0 + side * 1.57), 0.15, 0.5 + 0.3 * sin(t * 12.0 + side));
    B = vec4(0.2 * sin(t * 6.0), 0.0, 0.0, 0.0);
  }
}
// aplica o esqueleto: pt = 1 para posicao (com pivos), 0 para normal (so gira)
vec3 rigMove(vec3 p, float pt) {
  if (rig.x != 0.0) {
    bool arm = rgArm > 0.5;
    vec3 root = vec3(0.0, arm ? ${SHOULDER.toFixed(3)} : ${HIP.toFixed(3)}, rig.w) * pt;
    vec3 joint = vec3(0.0, arm ? ${ELBOW.toFixed(3)} : ${KNEE.toFixed(3)}, rig.w) * pt;
    if (rig.y > 0.5) p = joint + rotXY(p - joint, arm ? rgL.z : -rgL.z);
    p = root + rotXY(rotYZ(p - root, -rgSide * rgL.y), rgL.x);
  }
  if (rgArm > 0.5 || (rig.x == 0.0 && rig.y > 0.5)) {
    vec3 pv = vec3(0.0, ${(HIP + 0.08).toFixed(3)}, 0.0) * pt;
    p = pv + rotXY(rotYZ(rotXZ(p - pv, rgB.z), rgB.y), rgB.x);
  }
  return p + vec3(0.0, rgB.w * pt, 0.0);
}`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
{
  float g = instanceColor.g, sa = mod(g, 16.0), sb = mod(floor(g / 16.0), 16.0), w = floor(g / 256.0) / 255.0;
  rgSide = sign(rig.x); rgArm = step(1.5, abs(rig.x));
  pose(sb, rgSide, rgArm, instanceColor.b, uTime, rgL, rgB);
  if (w < 0.999) { vec3 l0; vec4 b0; pose(sa, rgSide, rgArm, instanceColor.b, uTime, l0, b0); rgL = mix(l0, rgL, w); rgB = mix(b0, rgB, w); }
  objectNormal = rigMove(objectNormal, 0.0);
}`)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = rigMove(transformed, 1.0);')
    .replace('#include <color_vertex>', `#include <color_vertex>
vColor.rgb = color.rgb;
if (rig.z > 3.5) { float h = hs(3.1); vColor.rgb = h < 0.45 ? vec3(0.02, 0.012, 0.008) : h < 0.75 ? vec3(0.09, 0.04, 0.018) : h < 0.92 ? vec3(0.42, 0.24, 0.08) : vec3(0.3, 0.3, 0.3); }
else if (rig.z > 2.5) { float h = hs(1.7); vColor.rgb = h < 0.35 ? vec3(0.87, 0.57, 0.36) : h < 0.6 ? vec3(0.69, 0.37, 0.19) : h < 0.82 ? vec3(0.39, 0.16, 0.065) : vec3(0.15, 0.06, 0.03); }
else if (rig.z > 1.5) vColor.rgb *= 0.65 + hs(2.3) * 0.8;
else if (rig.z > 0.5) { float v = instanceColor.r; vColor.rgb = pow(vec3(floor(v / 65536.0), mod(floor(v / 256.0), 256.0), mod(v, 256.0)) / 255.0, vec3(2.2)); }`);
};
material.customProgramCacheKey = () => 'people2';
// cameras que desenharam gente nos ultimos 0,2 s (TV ou as celulas da tela dividida): a troca de LOD mede ate elas
const seen = [], VP = new THREE.Matrix4(), BODY = new THREE.Sphere(new THREE.Vector3(), 4); // 4 u: corpo e sombra
material.onBeforeRender = (renderer, scene, camera) => {
  const now = performance.now(), e = camera.matrixWorld.elements;
  let s = seen.find((o) => o.cam === camera);
  if (!s) seen.push((s = { cam: camera, x: 0, y: 0, z: 0, t: 0, fr: new THREE.Frustum() }));
  s.fr.setFromProjectionMatrix(VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  s.x = e[12]; s.y = e[13]; s.z = e[14]; s.t = now;
};

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const CROWD = 4; // multiplica as zonas com crowd: true (vila, praia, feira, pedagio); fora delas fica pouca gente e ninguem atravessa
const CROSS = 0.3; // fracao extra que atravessa a pista
const FLEE = 9, FLEE_MAX = 4; // foge de carro a menos de 9 u, ate 4 u de casa (a grade de critters.js e de 16 u)

/**
 * liv.people: [{ from, to, count, outfit, d0?, d1?, side?, walkR?, cross?, crowd?, act? }]. Cada zona ganha torcida na beira,
 * gente passeando (walkR) e pedestres que atravessam de um lado a outro (`cross: 0` desliga). `act`: 'dance' (baile: dancam
 * o tempo todo), 'cheer' (torcem sempre) ou 'idle' (so olham); sem ele, torcem quando um carro chega perto.
 * ctx = utilitarios de critters.js.
 */
export function buildPeople(track, { liv, gy, atFrac, rng, low, mkRag, registerSpecies, targets, groundAt }) {
  const { N, X, Z, HW, ELEV, terrain: T } = track;
  const gnd = { y: 0, nx: 0, ny: 1, nz: 0 };
  const all = [], crossers = [], byKey = new Map();
  const city = track.theme?.kind === 'city';
  const wet = (p) => track.chasmContains(p.x, p.z) || (T && T.waterAt(p.x, p.z));
  const floorAt = (r, x, z) => track.groundAt(x, z, r.road ?? -1, gnd).y;
  const add = (z, p, opts) => {
    const name = OUTFITS[z.outfit] ? z.outfit : 'townsfolk', set = OUTFITS[name], v = Math.floor(rng() * set.length);
    const key = name + v;
    let lot = byKey.get(key);
    if (!lot) byKey.set(key, (lot = { name, v, o: set[v], items: [] }));
    const r = mkRag({ x: p.x, z: p.z, scale: rng() < 0.12 ? 0.78 : 1.0 + rng() * 0.17, walkR: 0, ...opts }); // 12% criancas
    r.person = true; r.outfit = name; r.lot = lot; r.tz = !!z.test;
    r.act = z.act ?? STYLE[name].act;
    r.brave = rng() < 0.35; // nao foge: fica torcendo (e as vezes e atropelado)
    r.sa = r.sb = ACT.idle; r.w = 1; r.ph0 = r.ph; r.ph = 0; r.far = false; r.yawNow = r.ry; r.settle = 1;
    lot.items.push(r);
    all.push(r);
    (targets[z.outfit] ||= []).push(r);
    return r;
  };
  for (const z of [...(liv.people || []), ...(globalThis.__peopleTest || [])]) {
    const span = (z.to < z.from ? z.to + 1 : z.to) - z.from, n = Math.round((low ? 0.6 : 1) * (city || !z.crowd ? 1 : CROWD) * (z.count || 10));
    const d0 = z.d0 ?? 1.5, d1 = z.d1 ?? 8;
    let f = 0, side = 1, d = 0, group = 0;
    for (let k = 0; k < n; k++) {
      if (group-- > 0) { f += (1.1 + rng() * 0.5) / track.length; d += (rng() - 0.5) * 1.2; } // grupinho lado a lado
      else { f = z.from + rng() * span; side = z.side ?? (rng() < 0.5 ? -1 : 1); d = d0 + rng() * (d1 - d0); group = rng() < 0.45 ? 1 + Math.floor(rng() * 3) : 0; }
      const i = ((Math.floor(f * N) % N) + N) % N;
      const p = atFrac(f % 1, side * (HW[i] + track.verge + d));
      if (wet(p) || track.inWater?.({ idx: i, d: HW[i] + track.verge + d }) || Math.abs((z.street ? track.groundAt(p.x,p.z,i,gnd).y : gy(p.x,p.z)) - ELEV[i]) > 2.5) continue; // nada de gente em barranco, na agua ou no ar
      const r = add(z, p, { walkR: z.walkR ?? (z.act === 'dance' ? 0 : rng() < 0.3 ? 1.5 + rng() * 2 : 0) });
      r.street = z.street;
      if (r.street) r.y = ELEV[i];
      r.road = i; // indice da pista: acha o piso certo onde ela passa por cima dela mesma
      r.ry = r.yawNow = Math.atan2(-(p.z - Z[i]), p.x - X[i]) + Math.PI; // de frente para a pista
    }
    // quem atravessa: linha reta de um acostamento ao outro, sem precipicio, agua nem degrau no caminho
    for (let k = Math.round(n * (z.cross ?? (city || !z.crowd ? 0 : CROSS))), tries = k * 4; k > 0 && tries > 0; tries--) {
      const fr = (z.from + rng() * span) % 1, i = ((Math.floor(fr * N) % N) + N) % N, w = HW[i] - 0.4, dir = rng() < 0.5 ? -1 : 1;
      if (track.inTunnel?.({ s: fr * track.length, idx: i, d: 0 })) continue;
      const pts = [];
      for (let q = 0; q <= 8; q++) { const p = atFrac(fr, dir * w * (q / 4 - 1)); p.y = track.groundAt(p.x, p.z, i, gnd).y; pts.push(p); }
      if (pts.some((p, q) => wet(p) || (q && Math.abs(p.y - pts[q - 1].y) > 1.2))) continue;
      const r = add(z, pts[0], {});
      r.road = i; r.y = pts[0].y;
      Object.assign(r, { pts, len: w * 2, u: 0, dir: 1, wait: rng() * 5, pace: 2.6 + rng() * 2.2, brave: rng() < 0.3 });
      crossers.push(r);
      k--;
    }
  }
  const lots = [...byKey.values()];
  const tint = new THREE.Color();
  let hasFar = false;
  const eyes = [];
  const FAR2 = (low ? 50 : 75) ** 2, NEAR2 = (low ? 42 : 65) ** 2;

  /** Matriz na malha em uso (perto ou longe), em pe virada para `yaw` ou com a rotacao `q`. */
  function put(r, yaw, q = null) {
    if (q) Q.copy(q); else { Q.setFromAxisAngle(UP, yaw); r.yawNow = yaw; }
    M4.compose(P.set(r.x, r.y, r.z), Q, SC.set(r.s, r.s, r.s));
    if (r.far) { r.lot.far.setMatrixAt(r.idx, M4); r.lot.fdirty = true; } else { r.sp.im.setMatrixAt(r.idx, M4); r.sp.dirty = true; }
  }
  /** Estado de animacao e fase em instanceColor (so da malha em uso). */
  function paint(r) {
    const a = (r.far ? r.lot.far : r.lot.im).instanceColor.array, k = r.idx * 3;
    a[k] = r.pk; a[k + 1] = r.sa + 16 * r.sb + 256 * Math.round(r.w * 255); a[k + 2] = r.ph;
    if (r.far) r.lot.fcolor = true; else r.lot.cdirty = true;
  }

  for (const lot of lots) {
    const { name, v, o: [shirt, pants, hatC, hat], items } = lot;
    const woman = v % 2 === 1;
    const look = { rig: true, woman, bag: v === 0 ? BACKPACK[name] : 0, style: name, hairDo: woman ? (v >> 1) % 2 : v === 4 ? 3 : 0 };
    registerSpecies(personGeo(shirt, pants, hatC, hat, SKINS[0], look), material, items);
    const im = lot.im = items[0].sp.im;
    im.castShadow = !low;
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 3), 3);
    im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    lot.liteGeo = () => personGeo(shirt, pants, hatC, hat, SKINS[0], { ...look, lite: true });
    const set = OUTFITS[name], jit = STYLE[name].uniform ? 0.25 : 1;
    for (const r of items) {
      tint.setHex(set[Math.floor(rng() * set.length)][0]).offsetHSL((rng() - 0.5) * 0.12 * jit, (rng() - 0.5) * 0.15 * jit, (rng() - 0.5) * 0.12 * jit);
      r.pk = tint.getHex();
      if (r.walkR > 0) { stroll(r); r.y = r.street ? floorAt(r, r.x, r.z) : gy(r.x, r.z); }
      paint(r);
      put(r, r.ry);
    }
  }
  // longe: cada roupa tem a sua versao simples, com o mesmo formato e cores (comeca escondida; a troca acontece em update)
  if (all.length) {
    const simple = farGeo(); // so para a sombra: uma malha para todas as roupas (cull.js)
    for (const lot of lots) {
      const n = lot.items.length, far = lot.far = new THREE.InstancedMesh(lot.liteGeo(), material, n);
      far.frustumCulled = false;
      far.castShadow = !low;
      far.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      far.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      far.instanceColor.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < n; i++) far.setMatrixAt(i, HIDE);
      if (!low && !globalThis.__fullShadow) lot.im.userData.shadowGeo = far.userData.shadowGeo = simple;
      lot.im.parent?.add(far); // grupo do mundo (nos testes a malha fica solta)
    }
    hasFar = true;
  }

  /** Troca de estado: suave (mistura em ~0,2 s) ou na hora (tombo, garra, volta a ficar de pe). */
  function anim(r, st, now = false) {
    if (r.sb === st) return;
    r.sa = now ? st : r.w >= 0.5 ? r.sb : r.sa;
    r.sb = st; r.w = now ? 1 : 0;
    r.cd = true;
  }
  function lod(r, toFar) {
    if (r.far === toFar || !hasFar) return;
    if (toFar) { r.sp.im.setMatrixAt(r.idx, HIDE); r.sp.dirty = true; } else { r.lot.far.setMatrixAt(r.idx, HIDE); r.lot.fdirty = true; }
    r.far = toFar;
    put(r, r.yawNow);
    paint(r);
  }
  /** Anda ate (x, z) no passo `sp` u/s; devolve true quando chegou. A fase do passo acompanha o chao percorrido. */
  function stepTo(r, x, z, sp, dt, st) {
    const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz), m = Math.min(d, sp * dt);
    if (d < 0.05) return true;
    r.x += (dx / d) * m; r.z += (dz / d) * m; r.y = floorAt(r, r.x, r.z);
    r.ph = (r.ph + (m * STRIDE[st]) / r.s) % TAU;
    anim(r, st);
    put(r, Math.atan2(-dz, dx));
    r.cd = true;
    return false;
  }

  /** De pe outra vez, depois de atropelada. */
  function revive(r) {
    if (r.pts) { r.u = 0; r.dir = 1; r.wait = 2 + rng() * 4; r.x = r.pts[0].x; r.z = r.pts[0].z; r.y = r.pts[0].y; }
    else { r.x = r.homeX; r.z = r.homeZ; if (r.walkR > 0) stroll(r); r.y = floorAt(r, r.x, r.z); }
    r.rx = r.rz = 0; r.state = 'idle'; r.t = 0; r.landed = false; r.flying = false; r.fleeing = false; r.settle = 1;
    anim(r, ACT.idle, true);
    put(r, r.ry);
  }
  /** Atropelada ou jogada: voa girando, quica e termina deitada (de costas ou de brucos), girando suave ate o chao. */
  function fly(r, dt, time) {
    if (!r.flying) { r.flying = true; r.landed = false; r.ph = time; anim(r, ACT.fly, true); }
    pickLod(r);
    r.t += dt;
    r.vy -= 36 * dt;
    const px = r.x, py = r.y, pz = r.z;
    r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
    if (bounce(track, r, px, py, pz, groundAt, 0.5)) r.wy = -r.wy;
    if (!r.landed) { r.rx += r.wx * dt; r.ry += r.wy * dt; r.rz += r.wz * dt; }
    const g = floorAt(r, r.x, r.z);
    const land = () => {
      if (r.landed) return;
      r.landed = true; r.settle = 0; r.face = rng() < 0.6 ? 1 : -1; r.ph = time;
      r.q0 = (r.q0 || new THREE.Quaternion()).setFromEuler(E.set(r.rx, r.ry, r.rz));
      anim(r, ACT.down, true);
    };
    if (r.y <= g + 0.25) {
      r.y = g + 0.25;
      land();
      r.vy = Math.abs(r.vy) * 0.45;
      r.vx *= 0.68; r.vz *= 0.68;
      if (r.vy < 2.2 && Math.hypot(r.vx, r.vz) < 2.5) { r.state = 'down'; r.t = 0; }
    }
    if (r.state === 'fly' && r.t > 3.5) { r.y = g + 0.25; land(); r.state = 'down'; r.t = 0; } // preso numa parede: assenta no chao
    if (r.state === 'down') r.flying = false;
    pose3(r, dt);
  }
  /** Rotacao do corpo: girando no ar, ou indo da ultima rotacao do voo ate deitada. */
  function pose3(r, dt) {
    if (!r.landed) { Q2.setFromEuler(E.set(r.rx, r.ry, r.rz)); put(r, 0, Q2); return; }
    r.settle = Math.min(1, r.settle + dt * 5);
    const u = r.settle * r.settle * (3 - 2 * r.settle);
    Q2.setFromEuler(E.set(0, r.ry, r.face * Math.PI / 2));
    put(r, 0, Q3.slerpQuaternions(r.q0, Q2, u)); // Q3: slerpQuaternions copia q0 por cima da saida antes de girar
  }

  /** So mexe em quem esta perto do pelotao (caixa bx/bz de critters.js, com folga para quem atravessa). */
  function update(time, dt, cars, bx0, bx1, bz0, bz1) {
    uTime.value = time;
    const anyCar = !!cars?.some((c) => c.alive), now = performance.now();
    eyes.length = 0;
    for (const s of seen) if (now - s.t < 200) eyes.push(s);
    for (const r of all) {
      if (r.state === 'absent' || r.state === 'dead') continue;
      if (r.demo) demoStep(r, time, dt);
      else if (r.state === 'held') { // na garra: critters.hold() escreve a matriz
        if (r.far) lod(r, false);
        r.flying = false; r.landed = false;
        anim(r, ACT.held, true);
      } else if (r.state === 'fly') fly(r, dt, time);
      else if (r.state === 'down') {
        const was = r.far;
        pickLod(r);
        if (r.settle < 1 || r.far !== was) pose3(r, dt); // trocou de malha: escreve de novo a pose deitada
        // levanta em casa so quando ninguem esta olhando, nem para o corpo nem para a casa
        if ((r.t += dt) > 25 && !onScreen(r.x, r.y, r.z) && !onScreen(r.pts ? r.pts[0].x : r.homeX, r.y, r.pts ? r.pts[0].z : r.homeZ)) revive(r);
      } else live(r, time, dt, cars, anyCar, bx0, bx1, bz0, bz1);
      if (r.w < 1) { r.w = Math.min(1, r.w + dt * 5); r.cd = true; }
      if (r.cd) { r.cd = false; paint(r); }
    }
    for (const lot of lots) {
      if (lot.cdirty) { lot.cdirty = false; lot.im.instanceColor.needsUpdate = true; }
      if (lot.fdirty) { lot.fdirty = false; lot.far.instanceMatrix.needsUpdate = true; }
      if (lot.fcolor) { lot.fcolor = false; lot.far.instanceColor.needsUpdate = true; }
    }
  }

  /** Alguma camera enxerga este ponto agora? */
  const onScreen = (x, y, z) => { BODY.center.set(x, y + 1, z); return eyes.some((e) => e.fr.intersectsSphere(BODY)); };
  /** Ponto do passeio em volta de casa. */
  function stroll(r) { const a = (r.wt || 0) * r.walkSp * 0.6 + r.ph0; r.x = r.homeX + Math.cos(a) * r.walkR; r.z = r.homeZ + Math.sin(a * 1.3) * r.walkR * 0.7; }
  /** Malha de perto ou de longe, pela distancia ate a camera mais proxima. */
  function pickLod(r) {
    let lodD = 0; // sem camera conhecida: tudo de perto
    for (let i = 0; i < eyes.length; i++) { const e = eyes[i], d = (e.x - r.x) ** 2 + (e.y - r.y) ** 2 + (e.z - r.z) ** 2; lodD = i ? Math.min(lodD, d) : d; }
    if (!r.far && lodD > FAR2) lod(r, true);
    else if (r.far && lodD < NEAR2) lod(r, false);
  }
  function live(r, time, dt, cars, anyCar, bx0, bx1, bz0, bz1) {
    pickLod(r);
    if (r.homeX < bx0 - 90 || r.homeX > bx1 + 90 || r.homeZ < bz0 - 90 || r.homeZ > bz1 + 90) {
      anim(r, !r.pts && !r.walkR && (r.act === 'dance' || r.act === 'cheer') ? (r.act === 'dance' ? ACT.dance : ACT.cheer) : ACT.idle, true); // ninguem congela no meio do passo; baile e torcida seguem no shader
      return;
    }
    let near = 1e9, ncx = 0, ncz = 0;
    if (anyCar) for (const c of cars) if (c.alive) { const d = (c.x - r.x) ** 2 + (c.z - r.z) ** 2; if (d < near) { near = d; ncx = c.x; ncz = c.z; } }
    if (r.pts) { // atravessa a pista de um lado ao outro
      if (r.wait > 0) { r.wait -= dt; anim(r, ACT.idle); return; }
      const scared = near < 26 * 26 && !r.brave; // o corajoso continua no passo dele
      const sp = scared ? 8 : r.pace, st = scared ? ACT.panic : sp > 3.4 ? ACT.run : ACT.walk;
      r.u += (dt * sp) / r.len;
      if (r.u >= 1) { r.u = 0; r.dir = -r.dir; r.wait = 2 + rng() * 6; }
      const a = (r.dir > 0 ? r.u : 1 - r.u) * 8, k = Math.min(7, Math.floor(a)), t = a - k, p = r.pts[k], q = r.pts[k + 1];
      r.x = p.x + (q.x - p.x) * t; r.y = p.y + (q.y - p.y) * t; r.z = p.z + (q.z - p.z) * t;
      r.ph = (r.ph + (dt * sp * STRIDE[st]) / r.s) % TAU; r.cd = true;
      anim(r, st);
      put(r, yawTo(r));
      return;
    }
    if (r.walkR > 0) { // passeia em volta de casa
      const ox = r.x, oz = r.z;
      r.wt = (r.wt || 0) + dt; // relogio proprio: parada longe do pelotao, continua de onde estava (com `time` ela pulava)
      stroll(r); r.y = r.street ? floorAt(r, r.x, r.z) : gy(r.x, r.z);
      const m = Math.hypot(r.x - ox, r.z - oz), st = m > 3.4 * dt ? ACT.run : ACT.walk;
      if (m > 1e-4) { r.yaw = Math.atan2(r.z - oz, r.x - ox); r.ph = (r.ph + (Math.min(m, 6 * dt) * STRIDE[st]) / r.s) % TAU; r.cd = true; }
      anim(r, st);
      put(r, -r.yaw);
      return;
    }
    // parado na beira: foge de carro que chega muito perto, volta andando, e torce, danca ou so olha
    const off = (r.x - r.homeX) ** 2 + (r.z - r.homeZ) ** 2;
    if (near < FLEE * FLEE && !r.brave) {
      const dx = r.x - ncx, dz = r.z - ncz, l = Math.hypot(dx, dz) || 1;
      let tx = r.x + (dx / l) * 3, tz = r.z + (dz / l) * 3;
      const ox = tx - r.homeX, oz = tz - r.homeZ, ol = Math.hypot(ox, oz);
      if (ol > FLEE_MAX) { tx = r.homeX + (ox / ol) * FLEE_MAX; tz = r.homeZ + (oz / ol) * FLEE_MAX; }
      r.fleeing = true;
      if (stepTo(r, tx, tz, 6.5, dt, ACT.panic)) { anim(r, ACT.panic); if (Math.abs(r.yawNow - Math.atan2(-dz, dx)) > 0.01) put(r, Math.atan2(-dz, dx)); }
      return;
    }
    if (r.fleeing || off > 0.01) {
      if (near < 18 * 18) { anim(r, ACT.idle); return; } // espera o carro passar
      if (stepTo(r, r.homeX, r.homeZ, 2, dt, ACT.walk)) { r.fleeing = false; r.x = r.homeX; r.z = r.homeZ; put(r, r.ry); }
      return;
    }
    if (r.yawNow !== r.ry) put(r, r.ry);
    const act = r.act === 'dance' ? ACT.dance : r.act === 'idle' ? ACT.idle : r.act === 'cheer' || near < 30 * 30 ? ACT.cheer : ACT.idle;
    anim(r, act);
  }
  const yawTo = (r) => { const a = r.pts[0], b = r.pts[8]; return Math.atan2(-(b.z - a.z) * r.dir, (b.x - a.x) * r.dir); };

  // ---- fotos e testes (tools/shot-people.mjs): poe um grupo numa animacao, parado no lugar
  function demo(list, name) {
    for (const r of all) if (r.demo) { r.demo = null; revive(r); }
    for (const r of list) r.demo = name;
  }
  function demoStep(r, time, dt) {
    const st = ACT[r.demo];
    if (st === undefined) { r.demo = null; return; }
    lod(r, false);
    r.x = r.homeX; r.z = r.homeZ; r.y = floorAt(r, r.x, r.z);
    const sp = { walk: 1.7, run: 5, panic: 7 }[r.demo];
    if (sp) { r.ph = (r.ph + (dt * sp * STRIDE[st]) / r.s) % TAU; r.cd = true; }
    if (r.sb !== st && (st === ACT.fly || st === ACT.down)) r.ph = time;
    anim(r, st, true);
    if (st === ACT.fly) { r.y += 1.6; put(r, 0, Q2.setFromEuler(E.set(0.5, r.ry, 0.35))); }
    else if (st === ACT.down) { r.y += 0.25; put(r, 0, Q2.setFromEuler(E.set(0, r.ry, Math.PI / 2))); }
    else put(r, r.ry);
  }

  globalThis.__people = { all, crossers, demo, ACT }; // tools/shot-people.mjs
  let ended = false;
  function endDance(down) {
    if (ended === down) return;
    ended = down;
    const q = track.def.baile?.ruin; // Rio: o míssil mata todo mundo na favela
    for (const r of all) if ((q ? r.homeX > q[0] && r.homeX < q[1] && r.homeZ > q[2] && r.homeZ < q[3] : r.street && r.act === 'dance') && r.state !== 'held') {
      if (!down) { if (r.shirt !== undefined) r.pk = r.shirt; revive(r); put(r,r.ry); paint(r); continue; }
      if (q && r.sd2 === undefined) r.sd2 = Math.sin(r.homeX * 91.7 + r.homeZ * 37.3) * 0.5 + 0.5;
      if (r.sd2 < 0.35) { // corpo carbonizado onde estava
        lod(r, true); r.state = 'dead'; r.shirt ??= r.pk; r.pk = 0x1c1816 + Math.floor(r.sd2 * 9);
        r.x = r.homeX; r.z = r.homeZ; r.y = floorAt(r, r.x, r.z) + 0.25; r.sa = r.sb = ACT.down; r.w = 1; r.ph = -100;
        paint(r); put(r, 0, Q2.setFromEuler(E.set(0, r.ry + r.sd2 * 9, Math.PI / 2))); continue;
      }
      lod(r,false);
      r.state = 'absent';
      r.sp.im.setMatrixAt(r.idx,HIDE);
      r.sp.dirty = true;
    }
  }
  return { crossers, update, count: all.length, endDance };
}
