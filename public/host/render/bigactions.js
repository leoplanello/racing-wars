// Acoes grandes, desenho. Cada estrutura (ponte, viaduto, passarela, predio, edificio, caixa d'agua, silo, torre de
// transmissao, guindaste, outdoor, posto, conteineres) e feita de pecas soltas guardadas em malhas instanciadas (uma por
// forma e material: poucas chamadas de desenho, nenhuma malha nova durante a demolicao).
// A linha do tempo e a da simulacao (sim/bigactions.js): cargas em BIG.lead + k * BIG.gap; da ultima carga ate site.dur a
// estrutura inclina (ou cede no meio) como corpo rigido, em funcao fechada do tempo; perto do impacto as pecas se soltam com
// a velocidade da rotacao e caem com fisica simples, se partindo no chao. O entulho que bate (site.rubble, 1.1.3) pousa
// exatamente em site.dur, no lugar e no tamanho que a simulacao usa. A TV e o celular (render/phone.js) rodam a mesma
// linha do tempo; quem entra no meio recebe so o tempo decorrido.
import * as THREE from 'three';
import { BIG, bigSites, bigLast, chargeAt } from '/sim/bigactions.js';
import { missileAt, SUB } from './cine.js';
import { arrowY, branchArrow, pulseArrow, routeArrow } from './arrows.js';
import { archUnder, clockTex } from './europaMarks.js';
import { farmScene } from './fazendaBig.js';
import { makeStyleIconMaterial, animateStyleIcon } from './styleIcons.js';

const G = 26; // gravidade das pecas (u/s^2)
let WATER_Y = -1.1; // nivel da agua desenhada (render/world.js); a Europa tem o rio em -4
const FLY = 0.62; // s antes do impacto em que as pecas se soltam (e o entulho sai voando)
const FRAGS = 48; // estilhacos por estrutura (pecas que se partem no chao)
const m4 = new THREE.Matrix4(), tmpV = new THREE.Vector3(), tmpW = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const UP = new THREE.Vector3(0, 1, 0), tmpC = new THREE.Color();
const tmpE2 = new THREE.Vector3(), tmpM = new THREE.Matrix4();
const rnd = (a, b) => a + Math.random() * (b - a);

// ------------------------------------------------------------------ formas e materiais compartilhados
const GEO = {};
const MAT = {};
function shared() {
  if (MAT.ok) return;
  MAT.ok = true;
  GEO.box = new THREE.BoxGeometry(1, 1, 1);
  GEO.cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 18);
  GEO.cone = new THREE.ConeGeometry(0.5, 1, 18);
  GEO.dome = new THREE.SphereGeometry(0.5, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  GEO.rock = new THREE.DodecahedronGeometry(0.62, 0);
  GEO.rub = [GEO.box, new THREE.DodecahedronGeometry(1, 0)]; // lajes e blocos angulosos
  const std = (o) => new THREE.MeshStandardMaterial({ color: 0xffffff, ...o });
  MAT.plain = std({ roughness: 0.88, metalness: 0.03 });
  MAT.metal = std({ roughness: 0.55, metalness: 0.28 });
  MAT.glass = std({ roughness: 0.12, metalness: 0.6, transparent: true, opacity: 0.7 }); // cacos de vidro
  MAT.facade = std({ roughness: 0.82, metalness: 0.04, map: canvasTex(bayTexture) });
  MAT.curtain = std({ roughness: 0.35, metalness: 0.35, map: canvasTex(curtainTexture) });
  MAT.ad = std({ roughness: 0.6, metalness: 0.05, map: canvasTex(adTexture, 512, 256) });
  MAT.neon = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  MAT.charge = new THREE.MeshStandardMaterial({ color: 0xd22c1f, emissive: 0xff2a10, emissiveIntensity: 0.6, roughness: 0.6 });
}
function canvasTex(draw, w = 128, h = 128) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// um vao de fachada com uma janela (a cor da parede vem da instancia: tijolo, reboco, concreto)
function bayTexture(g, w, h) {
  g.fillStyle = '#e9e4dc'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,0.07)';
  for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 1); // fiadas
  g.fillStyle = '#f6f3ee'; g.fillRect(w * 0.24, h * 0.2, w * 0.52, h * 0.56); // moldura
  const gr = g.createLinearGradient(0, h * 0.24, w, h * 0.7);
  gr.addColorStop(0, '#5f7894'); gr.addColorStop(0.5, '#253547'); gr.addColorStop(1, '#3c5068');
  g.fillStyle = gr; g.fillRect(w * 0.28, h * 0.24, w * 0.44, h * 0.48);
  g.fillStyle = '#f6f3ee'; g.fillRect(w * 0.49, h * 0.24, w * 0.02, h * 0.48); g.fillRect(w * 0.2, h * 0.74, w * 0.6, h * 0.06); // caixilho e peitoril
}
// pano de vidro de edificio: faixa de concreto em cima, vidro com montantes
function curtainTexture(g, w, h) {
  const gr = g.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, '#9fc3e0'); gr.addColorStop(0.55, '#3f6283'); gr.addColorStop(1, '#6d93b6');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#eeeeea'; g.fillRect(0, 0, w, h * 0.22);
  g.fillStyle = '#d7d7d2';
  for (const x of [0, 0.5]) g.fillRect(w * x, 0, w * 0.035, h);
  g.fillRect(0, h * 0.6, w, h * 0.025);
}
// propaganda do outdoor
function adTexture(g, w, h) {
  const gr = g.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, '#ff8a00'); gr.addColorStop(1, '#e3122b');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1b1b1f'; g.beginPath(); g.arc(w * 0.2, h * 0.52, h * 0.34, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#8a8f96'; g.beginPath(); g.arc(w * 0.2, h * 0.52, h * 0.16, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff'; g.textBaseline = 'middle';
  const fit = (txt, px, weight, y) => { let f = px; do { g.font = `${weight} ${f}px Arial, sans-serif`; f -= 2; } while (g.measureText(txt).width > w * 0.56 && f > 8); g.fillText(txt, w * 0.4, y); };
  fit('PNEUS 24H', Math.round(h * 0.3), 900, h * 0.38);
  fit('troca na hora, sem fila', Math.round(h * 0.12), 700, h * 0.7);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h * 0.04); g.fillRect(0, h * 0.96, w, h * 0.04);
}

// cores do entulho e dos estilhacos por tipo
const PAL = {
  bridge: [0x8a6a48, 0x5b4632, 0xa8a39a],
  overpass: [0xa8a39a, 0x8f8a82, 0x55606b, 0xbab5ab],
  footbridge: [0x2f6f8f, 0x55606b, 0xa8a39a],
  building: [0xa55a3c, 0xa8a39a, 0x7e432d, 0xc9b9a3],
  highrise: [0xa8a39a, 0x6f8fae, 0xbab5ab, 0x55606b],
  tower: [0x7d8a93, 0xa8a39a, 0x55606b],
  silo: [0xc9cdd1, 0x8b959c, 0xa8a39a],
  pylon: [0x7b838a, 0x5d656c, 0x9aa1a6],
  crane: [0xe8b51a, 0xc99a12, 0x55606b, 0xa8a39a],
  billboard: [0xff6a00, 0x55606b, 0xe3122b, 0x2b2f36],
  gasstation: [0xf2f2f0, 0xd2261f, 0x55606b, 0xa8a39a],
  worksite: [0xa8a39a, 0x8f8a82, 0xc9744e, 0xf2b51a],
  dam: [0xb8b0a4, 0x9c948a, 0xd0c8ba], clocktower: [0xe6d6b6, 0xc8b898, 0x4a5c88, 0xd8b050], fortress: [0xdcc8a4, 0xc4b08c, 0x4a5c88], train: [0xb8202c, 0xf4efe6, 0x3a3c42], ship: [0xf4efe6, 0xb83040, 0x8a5a34, 0xd8d4cc],
  landslide: [0x8a7468, 0x75624f, 0x5f4a38, 0x4f7a3a],
  laje: [0xc9744e, 0xa55a3c, 0xa8a39a, 0x2a2a32],
  containers: [0xc0392b, 0x1f6fb2, 0x2e8b57, 0xe67e22, 0xd4ac0d],
};
const DUST = { bridge: [0.62, 0.56, 0.48], containers: [0.6, 0.56, 0.5], crane: [0.66, 0.62, 0.55], pylon: [0.66, 0.62, 0.55], billboard: [0.66, 0.62, 0.55] };
const dustOf = (k) => DUST[k] || [0.72, 0.68, 0.62];

// ------------------------------------------------------------------ efeitos (particulas do fx.js, emitidas daqui)
const FX = {
  fire(fx, x, y, z, k = 1) {
    fx.emit({ x: x + rnd(-0.6, 0.6) * k, z: z + rnd(-0.6, 0.6) * k, y, vx: rnd(-1, 1), vz: rnd(-1, 1), vy: rnd(2.5, 5.5) * k, g: -1, life: rnd(0.45, 0.85), s0: 2.6 * k, s1: 0.6 * k, c0: [1, 0.86, 0.32], c1: [1, 0.28, 0.05], a0: 0.95, a1: 0, drag: 1.2 });
  },
  smoke(fx, x, y, z, k = 1, dark = 0.22) {
    fx.emit({ x: x + rnd(-1, 1), z: z + rnd(-1, 1), y, vx: rnd(-0.8, 0.8), vz: rnd(-0.8, 0.8), vy: rnd(3, 6), life: rnd(2.2, 3.6), s0: 2.4 * k, s1: 9 * k, c0: [dark, dark, dark + 0.02], a0: 0.55, a1: 0, drag: 0.7 });
  },
  // nuvem de poeira que rola pelo chao a partir do ponto de impacto
  dustWall(fx, x, y, z, r, color, n = 34) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd(0, 0.2), s = rnd(7, 15) + r * 0.3;
      fx.emit({ x: x + Math.cos(a) * r * 0.35, z: z + Math.sin(a) * r * 0.35, y: y + 0.8, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rnd(0.6, 2.5), life: rnd(2, 3.2), s0: 4.5, s1: 14, c0: color, a0: 0.6, a1: 0, drag: 1.4 });
    }
    for (let i = 0; i < 10; i++) fx.emit({ x: x + rnd(-r, r) * 0.4, z: z + rnd(-r, r) * 0.4, y: y + 1, vx: rnd(-2, 2), vz: rnd(-2, 2), vy: rnd(4, 9), life: rnd(2.4, 3.6), s0: 5, s1: 16, c0: color, a0: 0.5, a1: 0, drag: 1 });
  },
  // poeira ao longo de uma linha (estrutura deitada na pista)
  dustLine(fx, x0, z0, x1, z1, y, color, n = 16) {
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1), a = rnd(0, Math.PI * 2), s = rnd(3, 9);
      fx.emit({ x: x0 + (x1 - x0) * k, z: z0 + (z1 - z0) * k, y: y + 0.6, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rnd(1, 4), life: rnd(1.8, 2.8), s0: 3.5, s1: 11, c0: color, a0: 0.55, a1: 0, drag: 1.5 });
    }
  },
  splash(fx, x, z, k = 1, y = WATER_Y, thin = false) {
    // coluna de agua (gotas grossas que sobem e caem) e anel de spray na superficie
    for (let i = 0; i < 34 * k; i++) {
      const a = rnd(0, Math.PI * 2), s = rnd(0.5, 4.5) * k;
      const sz = thin ? 1.1 : 2.4 * Math.sqrt(k);
      fx.emit({ x: x + Math.cos(a) * 0.6 * k, z: z + Math.sin(a) * 0.6 * k, y: y + 0.3, vx: Math.cos(a) * s * (thin ? 1.8 : 1), vz: Math.sin(a) * s * (thin ? 1.8 : 1), vy: rnd(10, 22) * Math.sqrt(k), g: 24, life: rnd(1.1, 1.7), s0: sz, s1: sz * 1.5, c0: thin ? [0.72, 0.86, 1] : [0.95, 0.98, 1], c1: [0.8, 0.9, 1], a0: thin ? 0.8 : 0.95, a1: 0.1, drag: 0.6 });
    }
    for (let i = 0; i < (thin ? 8 : 16); i++) {
      const a = (i / (thin ? 8 : 16)) * Math.PI * 2;
      fx.emit({ x, z, y: y + 0.4, vx: Math.cos(a) * 8 * k, vz: Math.sin(a) * 8 * k, vy: rnd(1, 3), life: 1.6, s0: 3, s1: 9 * Math.sqrt(k), c0: [0.88, 0.95, 1], a0: 0.6, a1: 0, drag: 1.6 });
    }
  },
  // fumaca colorida de sinalizador: marca a entrada do desvio
  flare(fx, x, y, z) {
    fx.emit({ x: x + rnd(-0.4, 0.4), z: z + rnd(-0.4, 0.4), y: y + 0.6, vx: rnd(-0.6, 0.6), vz: rnd(-0.6, 0.6), vy: rnd(3, 4.5), life: rnd(2.2, 3), s0: 1.2, s1: 6, c0: [1, 0.4, 0.1], c1: [0.95, 0.72, 0.55], a0: 0.8, a1: 0, drag: 0.8 });
    if (Math.random() < 0.3) fx.emit({ x, z, y: y + 0.5, vx: rnd(-3, 3), vz: rnd(-3, 3), vy: rnd(4, 8), g: 20, life: 0.4, s0: 0.6, s1: 0.2, c0: [1, 0.9, 0.5], c1: [1, 0.3, 0.1], a0: 1, a1: 0 });
  },
};

export { FX as EFX };

/** Entulho do Rio: coberto de po de cimento (a cor viva da peca so aparece de leve). */
const DUSTY = new THREE.Color();
const dusty = (c, site, sd) => (site.brief && site.kind !== 'landslide' ? c.lerp(DUSTY.setHex(0x8f887e), 0.62).multiplyScalar(0.72 + sd * 0.4) : c);

/**
 * Uma estrutura. As pecas vivem em malhas instanciadas (ou, raras, em malhas proprias) e guardam:
 * { p, q, sc (atual), rest: {p, q}, v, w (velocidades), live, settled, delay, half, sink, fixed, burn, broke }.
 * `ground(x, z)` = altura do chao (terreno; no vao da ponte, o fundo do rio).
 */
/** Item 20: pecas de destrocos. w = [largura, espessura]; len = comprimento; lie = deitada (senao espetada); sink/up = quanto
 * entra no pedaco de baixo (fracao da altura dele / do comprimento); tilt = inclinacao maxima (rad). */
const DEB = {
  rebar: { mat: 'metal', col: [0x5e3626, 0x6b4430, 0x4e3022], w: [0.1, 0.1], len: [1.6, 3.4], tilt: 1.1, sink: 0.35, up: 0.14 }, // vergalhao torto
  brick: { mat: 'plain', col: [0xa8553a, 0xb8643f, 0x94492f], w: [0.5, 0.26], len: [0.9, 1.1], lie: true, tilt: 0.8, sink: 0.48, up: 0 },
  beam: { mat: 'metal', col: [0x6d757d, 0x8a3b2a, 0x5a6168], w: [0.35, 0.55], len: [3, 6], lie: true, tilt: 1.4, sink: 0.42, up: 0 }, // viga torcida
  glass: { mat: 'glass', col: [0xbfe3ef, 0xa9d4e4, 0xd6eef5], w: [0.9, 0.04], len: [0.6, 1.4], lie: true, tilt: 0.9, sink: 0.5, up: 0 },
  wood: { mat: 'plain', col: [0x8a6236, 0x9c7244, 0x6e4c2a], w: [0.28, 0.18], len: [1.4, 3.2], lie: true, tilt: 1.2, sink: 0.44, up: 0 }, // madeira lascada
  log: { mat: 'plain', col: [0x4a3322], w: [0.42, 0.42], len: [2.4, 4.4], lie: true, tilt: 0.6, sink: 0.4, up: 0 },
  tile: { mat: 'plain', col: [0xb5532e, 0xa04526, 0xc46a3c], w: [0.5, 0.06], len: [0.45, 0.7], lie: true, tilt: 1, sink: 0.5, up: 0 }, // telha quebrada
};
const DEBRIS = {
  building: ['rebar', 'brick', 'brick', 'glass', 'tile'], highrise: ['rebar', 'glass', 'glass', 'beam'], overpass: ['rebar', 'rebar', 'beam'],
  footbridge: ['rebar', 'beam', 'glass'], tower: ['beam', 'rebar'], silo: ['rebar', 'beam'], pylon: ['beam', 'beam'], crane: ['beam', 'beam', 'rebar'],
  billboard: ['beam', 'wood', 'wood'], gasstation: ['glass', 'beam', 'rebar'], containers: ['beam'], laje: ['rebar', 'brick', 'brick', 'tile'],
  landslide: ['log', 'wood'], worksite: ['rebar', 'beam', 'wood'], clocktower: ['brick', 'beam', 'glass', 'tile'], fortress: ['brick', 'brick'],
  grain: ['beam', 'wood'], watertower: ['beam', 'wood'], haytruck: ['wood', 'wood'], pipe: ['beam'], plane: ['beam', 'glass'],
};

class Structure {
  constructor(site, track, ground) {
    shared();
    WATER_Y = track.theme?.kind === 'europa' ? -4 : -1.1;
    this.site = site; this.track = track; this.ground = ground;
    this.group = new THREE.Group();
    this.group.name = 'big-' + site.kind;
    this.pieces = [];
    this.specs = [];
    this.burns = [];
    this.t = -1; // tempo (simulacao) desde o inicio da demolicao (-1 = de pe)
    this.k = 0;
    this.down = false;
    this.released = false;
    const pt = track.pointAt(site.s), side = site.side || 1;
    this.dir = { x: pt.tx, z: pt.tz }; // rumo da pista
    this.n = { x: pt.nx, z: pt.nz };
    this.v = { x: pt.nx * side, z: pt.nz * side }; // para longe da pista (estruturas ao lado)
    if (site.far) { this.dir = { x: 0, z: 1 }; this.n = this.v = { x: 1, z: 0 }; } // barragem: atravessada no rio, cai para a cidade
    this.yaw = -Math.atan2(this.dir.z, this.dir.x);
    this.g0 = site.place === 'side' ? ground(site.x, site.z) : site.y;
    this.pal = PAL[site.kind] || PAL.building;
    (BUILD[site.kind] || BUILD.building)(this, site, track, pt);
    this.finish();
    this.motion();
    // 1.1.3: um pedaco de entulho por circulo da simulacao (site.rubble), no tamanho do circulo. Fica escondido ate a queda,
    // sai voando da estrutura e pousa exatamente onde a simulacao o colocou, no instante do impacto (site.dur).
    this.chunks = [];
    if (!site.bridge && site.rubble.length) {
      const per = [[], []], boxy = site.kind === 'containers'; // conteiner amassado: so caixas
      site.rubble.forEach((r, i) => per[boxy ? 0 : i % 2].push(r));
      per.forEach((list, gi) => {
        if (!list.length) return;
        const im = this.inst(GEO.rub[gi], boxy ? MAT.metal : MAT.plain, list.length);
        list.forEach((r, j) => {
          const sd = r.seed ?? 0.5, flat = site.kind === 'containers' ? 0.75 : 0.55 + sd * 0.25;
          const gy = Math.max(ground(r.x, r.z), r.y ?? -1e9);
          // 1.6.6: o pedaco desenhado cobre o circulo que bate (antes a laje tinha meia largura 0,62r e o carro batia no ar ao lado
          // dela). Laje: meia largura 0,88r nos dois sentidos; bloco: dodecaedro com as faces a ~0,9r do centro
          const slab = gi === 0, hh = slab ? r.r * flat * 0.62 : r.r * flat * 1.1 * 0.45;
          const scl = slab ? new THREE.Vector3(r.r * 1.76, r.r * flat * 1.24, r.r * 1.76) : new THREE.Vector3(r.r * 1.15, r.r * flat * 1.1, r.r * 1.12);
          const rot = slab ? tmpE.set((sd - 0.5) * 0.5, sd * 6.28, (sd - 0.5) * 0.4) : tmpE.set(sd * 2.1, sd * 6.28, (sd - 0.5) * 0.6);
          im.setColorAt(j, dusty(tmpC.setHex(this.pal[Math.floor(sd * 997) % this.pal.length]), site, sd));
          im.setMatrixAt(j, ZERO);
          const c = { im, slot: j, to: new THREE.Vector3(r.x, gy + hh, r.z), p: new THREE.Vector3(), q: new THREE.Quaternion().setFromEuler(rot), sc: scl, v: new THREE.Vector3(), t: 0, T: FLY + ((i(j, gi) * 37) % 10) * 0.025, live: false, shown: false, w: (sd - 0.5) * 5 };
          this.chunks.push(c);
        });
      });
    }
    // 2.0: segunda camada da pilha, so visual e sempre dentro da pegada de um pedaco que bate: da altura ao monte sem
    // aumentar a area solida (nada de parede invisivel nem de pedaco desenhado onde nao bate)
    if (this.chunks.length) {
      const base = this.chunks.slice(), im = this.inst(GEO.rub[1], site.kind === 'containers' ? MAT.metal : MAT.plain, base.length);
      base.forEach((b, j) => {
        const sd = ((j * 0.6180339) % 1), a = sd * 6.28, k = 0.5 + sd * 0.25, off = b.sc.x * 0.18;
        im.setColorAt(j, dusty(tmpC.setHex(this.pal[(j + 1) % this.pal.length]), site, sd));
        im.setMatrixAt(j, ZERO);
        const top = b.to.clone(); top.x += Math.cos(a) * off; top.z += Math.sin(a) * off; top.y += b.sc.y * 0.55 + b.sc.x * k * 0.25;
        this.chunks.push({ im, slot: j, to: top, p: new THREE.Vector3(), q: new THREE.Quaternion().setFromEuler(tmpE.set(sd * 3, sd * 9, sd * 2)), sc: new THREE.Vector3(b.sc.x * k * 0.5, b.sc.y * k * 0.7, b.sc.z * k * 0.5), v: new THREE.Vector3(), t: 0, T: b.T + 0.08, live: false, shown: false, w: (sd - 0.5) * 6 });
      });
    }
    // 4.0 (item 20): destrocos de cada material, sempre cravados num pedaco que bate (nada no ar, nada fora da pilha):
    // ferro de laje (vergalhao), tijolo, viga torcida, caco de vidro e madeira lascada
    if (this.chunks.length && site.rubble.length) {
      const kinds = DEBRIS[site.kind] || DEBRIS.building, base = this.chunks.slice(0, site.rubble.length), per = {};
      base.forEach((b, j) => [0, 1, 2].forEach((n) => { const sd = ((j * 3 + n) * 0.7548777) % 1, type = kinds[Math.floor(sd * 997) % kinds.length]; (per[type] ||= []).push({ b, sd }); }));
      for (const [type, list] of Object.entries(per)) {
        const D = DEB[type], im = this.inst(GEO.box, MAT[D.mat], list.length);
        list.forEach(({ b, sd }, j) => {
          const len = D.len[0] + sd * (D.len[1] - D.len[0]);
          im.setColorAt(j, tmpC.setHex(D.col[Math.floor(sd * 31) % D.col.length])); im.setMatrixAt(j, ZERO);
          const to = b.to.clone(); to.x += (sd - 0.5) * b.sc.x * 0.6; to.z += (((sd * 7) % 1) - 0.5) * b.sc.z * 0.6;
          to.y += b.sc.y * D.sink + len * D.up; // a ponta enterrada no pedaco de baixo
          const tilt = D.tilt * (((sd * 5) % 1) - 0.5) * 2;
          this.chunks.push({ im, slot: j, to, p: new THREE.Vector3(), q: new THREE.Quaternion().setFromEuler(tmpE.set(D.lie ? tilt * 0.3 : tilt, sd * 9, D.lie ? tilt * 0.2 : (((sd * 3) % 1) - 0.5) * D.tilt * 2)), sc: new THREE.Vector3(D.w[0], D.lie ? D.w[1] : len, D.lie ? len : D.w[1]), v: new THREE.Vector3(), t: 0, T: b.T, live: false, shown: false, w: 3 });
        });
      }
    }
    // estilhacos: pecas que se partem no chao viram 2 ou 3 menores (sem criar malha nova)
    this.frags = [];
    const nf = site.brief ? 120 : FRAGS, fim = this.inst(GEO.box, MAT.plain, nf);
    for (let j = 0; j < nf; j++) { fim.setColorAt(j, tmpC.setHex(this.pal[j % this.pal.length])); fim.setMatrixAt(j, ZERO); this.frags.push({ im: fim, slot: j, p: new THREE.Vector3(), q: new THREE.Quaternion(), sc: new THREE.Vector3(1, 1, 1), v: new THREE.Vector3(), w: new THREE.Vector3(), live: false, half: 0.3 }); }
    this.nextFrag = 0;
    // cargas
    this.cim = this.inst(GEO.box, MAT.charge.clone(), site.charges.length);
    this.chargeMat = this.cim.material;
    this.resetCharges();
    function i(j, gi) { return j * 2 + gi; }
  }

  /** Malha instanciada da estrutura: nunca passa pelo Culler (as pecas voam para longe da caixa de repouso). */
  inst(geo, mat, count) {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
    im.castShadow = true; im.receiveShadow = true;
    im.userData.noCull = true;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const s = this.site, R = (s.tall || 10) + 70;
    im.boundingSphere = new THREE.Sphere(new THREE.Vector3(s.x, s.y + (s.tall || 10) / 2, s.z), R);
    this.group.add(im);
    return im;
  }

  // ---------------------------------------------------------------- construcao (coordenadas: a = ao longo da pista,
  // b = para longe dela (estruturas ao lado) ou na normal (viaduto, passarela), y = altura absoluta)
  at(a, b) { return [this.site.x + this.dir.x * a + this.v.x * b, this.site.z + this.dir.z * a + this.v.z * b]; }
  /** Peca em coordenadas do mundo. */
  put(geo, mat, color, sx, sy, sz, x, y, z, q, o = {}) {
    this.specs.push({ geo, mat, color, p: new THREE.Vector3(x, y, z), q: q.clone(), s: new THREE.Vector3(sx, sy, sz), o });
  }
  /** Caixa alinhada com a pista (comprimento ao longo dela, altura, largura). */
  box(mat, color, la, h, lb, a, y, b, o = {}) {
    const [x, z] = this.at(a, b);
    tmpQ.setFromEuler(tmpE.set(o.rx || 0, this.yaw + (o.yaw || 0), o.rz || 0));
    this.put(o.geo || 'box', mat, color, la, h, lb, x, y, z, tmpQ, o);
  }
  cyl(mat, color, r, h, a, y, b, o = {}) {
    const [x, z] = this.at(a, b);
    tmpQ.setFromEuler(tmpE.set(o.rx || 0, this.yaw, o.rz || 0));
    this.put(o.geo || 'cyl', mat, color, r * 2, h, r * 2, x, y, z, tmpQ, o);
  }
  /** Viga entre dois pontos [a, y, b] (local), espessura t. */
  beam(mat, color, p0, p1, t, o = {}) {
    const [x0, z0] = this.at(p0[0], p0[2]), [x1, z1] = this.at(p1[0], p1[2]);
    tmpV.set(x1 - x0, p1[1] - p0[1], z1 - z0);
    const len = tmpV.length();
    tmpQ.setFromUnitVectors(UP, tmpV.divideScalar(len || 1));
    this.put('box', mat, color, t, len, t, (x0 + x1) / 2, (p0[1] + p1[1]) / 2, (z0 + z1) / 2, tmpQ, o);
  }
  /** Peca com malha propria (geometria unica, ex.: as tiras da propaganda). */
  solo(geo, mat, x, y, z, q, o = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.quaternion.copy(q);
    m.castShadow = true; m.receiveShadow = true; m.userData.noCull = true;
    this.group.add(m);
    const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
    this.pieces.push(this.piece({ mesh: m, p: m.position, q: m.quaternion, sc: m.scale, half: Math.max(0.2, Math.min(size.x, size.y, size.z) / 2) + 0.1, o }));
  }
  piece(o) {
    return { ...o, rest: { p: o.p.clone(), q: o.q.clone(), s: o.sc.clone() }, v: new THREE.Vector3(), w: new THREE.Vector3(), delay: 0, live: false, settled: false, sink: !!o.o?.sink, fixed: !!o.o?.fixed, burn: 0, broke: false, splashed: false, gone: false };
  }
  /** Agrupa as pecas por forma e material numa malha instanciada cada. */
  finish() {
    const groups = new Map();
    for (const sp of this.specs) { const key = sp.geo + '|' + sp.mat; (groups.get(key) || groups.set(key, []).get(key)).push(sp); }
    for (const [key, list] of groups) {
      const [geo, mat] = key.split('|');
      const im = this.inst(GEO[geo], MAT[mat], list.length);
      list.forEach((sp, j) => {
        im.setColorAt(j, tmpC.setHex(sp.color));
        const half = Math.max(0.15, Math.min(sp.s.x, sp.s.y, sp.s.z) / 2) + 0.1;
        const pc = this.piece({ im, slot: j, p: sp.p, q: sp.q, sc: sp.s, half, o: sp.o, color: sp.color });
        this.pieces.push(pc);
        this.write(pc);
      });
    }
    this.specs = null;
  }
  write(pc) {
    if (pc.mesh) return;
    if (pc.gone) pc.im.setMatrixAt(pc.slot, ZERO);
    else pc.im.setMatrixAt(pc.slot, m4.compose(pc.p, pc.q, pc.sc));
    pc.im.instanceMatrix.needsUpdate = true;
  }
  hide(pc) { pc.gone = true; pc.live = false; if (pc.mesh) pc.mesh.visible = false; else this.write(pc); }

  /** Pivo e eixo da inclinacao (corpo rigido) ou da flexao (vao que cede no meio). */
  motion() {
    const s = this.site;
    if (s.style === 'sag') {
      // eixo do vao: ao longo da pista (ponte) ou atravessado nela (viaduto, passarela)
      this.axis = s.bridge ? new THREE.Vector3(this.dir.x, 0, this.dir.z) : new THREE.Vector3(this.n.x, 0, this.n.z);
      this.cross = new THREE.Vector3().crossVectors(this.axis, UP).normalize(); // gira em volta dele (A x cima)
      this.center = new THREE.Vector3(s.x, s.y + (s.over ? s.tall : 0), s.z);
      this.halfLen = s.bridge ? (s.sTo - s.sFrom) / 2 : this.deckHalf || 20;
      this.sagMax = s.bridge ? 2.6 : 1.8;
    } else {
      // tomba em volta da aresta da base virada para a pista
      const fd = s.foot ? s.foot[1] : 8;
      this.pivot = new THREE.Vector3(s.x - this.v.x * fd * 0.5, this.g0, s.z - this.v.z * fd * 0.5);
      this.axis = new THREE.Vector3(this.dir.x, 0, this.dir.z);
      tmpQ.setFromAxisAngle(this.axis, 0.1);
      tmpV.copy(UP).applyQuaternion(tmpQ);
      this.sgn = tmpV.x * -this.v.x + tmpV.z * -this.v.z > 0 ? 1 : -1; // o topo vai para o lado da pista
    }
    this.tl = bigLast(s); // ultima carga
    this.tr = s.dur - FLY; // as pecas se soltam
  }
  /** Fracao (0..1) do movimento rigido no instante t (acelera como algo que perde o apoio). */
  ease(t) { const e = Math.max(0, Math.min(1, (t - this.tl) / Math.max(0.1, this.tr - this.tl))); return e * e; }

  /** Pose rigida das pecas presas no instante t (inclinacao ou flexao). */
  pose(t) {
    const e = this.ease(t), s = this.site;
    if (s.style === 'sag') {
      const sag = this.sagMax * e;
      for (const pc of this.pieces) {
        if (pc.live || pc.gone || pc.fixed) continue;
        const u = tmpV.copy(pc.rest.p).sub(this.center).dot(this.axis), prof = Math.max(0, 1 - (u / this.halfLen) ** 2);
        pc.p.copy(pc.rest.p); pc.p.y -= sag * prof;
        pc.q.setFromAxisAngle(this.cross, Math.atan((sag * 2 * u) / (this.halfLen * this.halfLen))).multiply(pc.rest.q);
        this.write(pc);
      }
      return;
    }
    tmpQ.setFromAxisAngle(this.axis, this.sgn * s.tilt * e);
    for (const pc of this.pieces) {
      if (pc.live || pc.gone || pc.fixed) continue;
      pc.p.copy(pc.rest.p).sub(this.pivot).applyQuaternion(tmpQ).add(this.pivot);
      pc.q.copy(tmpQ).multiply(pc.rest.q);
      this.write(pc);
    }
  }

  resetCharges() {
    this.site.charges.forEach((c, j) => this.cim.setMatrixAt(j, m4.compose(tmpV.set(c.x, c.y + 0.3, c.z), tmpQ.identity(), tmpW.set(0.9, 0.6, 0.6))));
    this.cim.instanceMatrix.needsUpdate = true;
  }

  reset() {
    this.t = -1; this.k = 0; this.down = false; this.released = false; this.burns.length = 0; this.lit = this.ejected = false;
    if (this.missile) this.missile.visible = false;
    if (this.sub) poseSub(this.sub, 0);
    this.nuke?.hide();
    for (const pc of this.pieces) {
      pc.p.copy(pc.rest.p); pc.q.copy(pc.rest.q); pc.sc.copy(pc.rest.s);
      pc.live = false; pc.settled = false; pc.gone = false; pc.broke = false; pc.splashed = false; pc.burn = 0;
      if (pc.mesh) pc.mesh.visible = true; else this.write(pc);
    }
    for (const c of this.chunks) { c.live = false; c.shown = false; c.im.setMatrixAt(c.slot, ZERO); c.im.instanceMatrix.needsUpdate = true; }
    for (const f of this.frags) { f.live = false; f.im.setMatrixAt(f.slot, ZERO); }
    if (this.frags.length) this.frags[0].im.instanceMatrix.needsUpdate = true;
    this.resetCharges();
  }

  start(elapsed = 0) {
    if (this.t >= 0) return;
    this.t = 0; this.k = 0;
    // quem entra no meio: avanca em silencio, em passos curtos (a fisica das pecas nao aguenta um passo de segundos)
    if (elapsed >= this.site.dur) { this.advance(elapsed, null, true); return; }
    for (let left = elapsed; left > 1e-6; left -= 1 / 30) this.advance(Math.min(1 / 30, left), null, true);
  }

  /** Derrubada sem animacao (quem entra no meio da partida ou abre o celular depois). */
  snapDown() {
    const s = this.site;
    this.t = 99; this.down = true; this.released = true; this.k = s.charges.length; this.burns.length = 0;
    for (let j = 0; j < s.charges.length; j++) this.cim.setMatrixAt(j, ZERO);
    this.cim.instanceMatrix.needsUpdate = true;
    for (const c of this.chunks) { c.live = false; c.shown = true; c.p.copy(c.to); c.im.setMatrixAt(c.slot, m4.compose(c.p, c.q, c.sc)); c.im.instanceMatrix.needsUpdate = true; }
    // tombada: as pecas deitam em volta do pivo; as demais se espalham perto da base
    if (s.style === 'tip') tmpQ.setFromAxisAngle(this.axis, this.sgn * Math.PI * 0.49);
    for (const pc of this.pieces) {
      pc.live = false; pc.settled = true;
      if (pc.fixed) continue;
      if (pc.sink || s.style === 'sag') { this.hide(pc); continue; }
      if (s.style === 'tip') { pc.p.copy(pc.rest.p).sub(this.pivot).applyQuaternion(tmpQ).add(this.pivot); pc.q.copy(tmpQ).multiply(pc.rest.q); }
      else {
        pc.p.x = pc.rest.p.x - this.v.x * rnd(4, 14); pc.p.z = pc.rest.p.z - this.v.z * rnd(4, 14);
        pc.q.setFromEuler(tmpE.set(rnd(0, 3), rnd(0, 3), rnd(0, 3)));
      }
      pc.p.y = this.ground(pc.p.x, pc.p.z) + pc.half;
      if (this.onRoad(pc.p.x, pc.p.z)) { this.hide(pc); continue; } // 1.1.3: na pista so o entulho de verdade
      if (pc.mesh) pc.mesh.visible = true; else this.write(pc);
    }
  }

  /** (x,z) esta na pista (largura + acostamento) ou num desvio? Ali so fica o entulho que bate de verdade. */
  onRoad(x, z) {
    const tr = this.track;
    if (tr.branchAt && tr.branchAt(x, z, 1.5, this._bh || (this._bh = {}))) return true;
    if (!tr.nearest) return false;
    const n = this._near || (this._near = tr.newNear ? tr.newNear() : {});
    tr.nearest(x, z, -1, n);
    return Math.abs(n.d) < tr.HW[n.idx] + tr.verge + 0.5;
  }
  water(x, z) { return !!this.track.terrain?.waterAt?.(x, z); }

  /** Estilhaco (pedaco que se partiu) saindo de (x,y,z). */
  frag(x, y, z, size, color, vx, vy, vz) {
    const f = this.frags[this.nextFrag];
    this.nextFrag = (this.nextFrag + 1) % this.frags.length;
    f.live = true; f.p.set(x, y, z); f.v.set(vx, vy, vz); f.w.set(rnd(-8, 8), rnd(-6, 6), rnd(-8, 8));
    f.sc.set(size * rnd(0.6, 1.2), size * rnd(0.4, 0.8), size * rnd(0.7, 1.3)); f.half = f.sc.y / 2;
    f.q.setFromEuler(tmpE.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)));
    if (color != null) { f.im.setColorAt(f.slot, tmpC.setHex(color)); f.im.instanceColor.needsUpdate = true; }
  }

  /** Lascas pequenas (detritos do jogo, so na TV). */
  chip(debris, x, y, z, sp = 12) {
    const a = Math.random() * 6.28, sz = 0.25 + Math.random() * 0.7;
    debris.piece({ x, y, z, vx: Math.cos(a) * sp * Math.random(), vy: 5 + Math.random() * sp, vz: Math.sin(a) * sp * Math.random(), sx: sz, sy: sz * 0.7, sz: sz * 1.2, color: this.pal[(Math.random() * this.pal.length) | 0], life: 3 + Math.random() * 2, gy: this.ground(x, z) });
  }

  /** As pecas presas se soltam com a velocidade do movimento rigido (rotacao ou flexao) e caem livres. */
  release() {
    this.released = true;
    const s = this.site, span = Math.max(0.1, this.tr - this.tl);
    if (s.style === 'sag') {
      const vs = (2 * this.sagMax) / span; // velocidade da flexao no centro
      for (const pc of this.pieces) {
        if (pc.live || pc.gone || pc.fixed) continue;
        const u = tmpV.copy(pc.rest.p).sub(this.center).dot(this.axis), prof = Math.max(0, 1 - (u / this.halfLen) ** 2);
        pc.live = true; pc.settled = false;
        pc.delay = (1 - prof) * 0.22 + rnd(0, 0.06); // o meio cai primeiro
        pc.v.set(rnd(-1.5, 1.5), -vs * prof - rnd(1, 3), rnd(-1.5, 1.5));
        pc.v.addScaledVector(this.axis, -Math.sign(u) * rnd(0, 2.5)); // as metades se dobram para dentro
        pc.w.copy(this.cross).multiplyScalar(-Math.sign(u) * rnd(0.6, 1.8)).add(tmpW.set(rnd(-0.5, 0.5), rnd(-0.3, 0.3), rnd(-0.5, 0.5)));
      }
      return;
    }
    const om = (2 * s.tilt) / span; // velocidade angular no fim da inclinacao (theta = tilt * e^2)
    const ax = tmpW.copy(this.axis).multiplyScalar(this.sgn * om);
    const pancake = s.style === 'pancake', slide = s.style === 'slide';
    for (const pc of this.pieces) {
      if (pc.live || pc.gone || pc.fixed) continue;
      pc.live = true; pc.settled = false;
      const h = Math.max(0, pc.p.y - this.g0);
      pc.v.crossVectors(ax, tmpV.copy(pc.p).sub(this.pivot)); // v = w x r
      if (pancake) { pc.v.y -= 2 + h * 0.55; pc.v.x -= this.v.x * rnd(0, 4); pc.v.z -= this.v.z * rnd(0, 4); pc.delay = Math.max(0, 0.12 - h * 0.01) + rnd(0, 0.1); }
      else if (slide) { pc.v.x -= this.v.x * rnd(5, 10); pc.v.z -= this.v.z * rnd(5, 10); pc.v.y += rnd(0, 3); pc.delay = rnd(0, 0.1); }
      else pc.delay = rnd(0, 0.05);
      pc.v.x += this.dir.x * rnd(-1.5, 1.5); pc.v.z += this.dir.z * rnd(-1.5, 1.5);
      pc.w.copy(ax).add(tmpV.set(rnd(-1, 1), rnd(-0.6, 0.6), rnd(-1, 1)).multiplyScalar(pancake ? 2.2 : 0.9));
    }
  }

  /** Instante do impacto: poeira grande, fumaca saindo do entulho, desvio sinalizado. */
  impact(ctx) {
    const s = this.site, fx = ctx?.fx, col = dustOf(s.kind);
    this.nuke?.start();
    if (!fx) return;
    if (this.nuke) { fx.flash(s.x, s.z, 40, s.y + 60, 0xfff8ec); fx.flash(s.x, s.z, 22, s.y + 140, 0xffd090); fx.flash(s.x, s.z, 14, s.y + 20, 0xffc070); for (const R of [420, 260, 140]) fx.shockRing(s.x, s.z, R, s.y + 0.5); }
    if (s.style === 'tip') {
      // estrutura deitada atravessada: poeira ao longo da linha de queda
      const L = s.tall * 0.95, [x0, z0] = [this.pivot.x, this.pivot.z], x1 = x0 - this.v.x * L, z1 = z0 - this.v.z * L;
      FX.dustLine(fx, x0, z0, x1, z1, this.g0, col, 18);
      FX.dustWall(fx, (x0 + x1) / 2, this.g0, (z0 + z1) / 2, 10, col, 26);
      // a caixa d'agua arrebenta: jorro de agua onde o tanque bate
      if (s.kind === 'tower') for (const f of [0.72, 0.84, 0.95]) FX.splash(fx, x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, 1.5, this.g0, true);
    } else if (s.bridge) {
      for (let k = 0; k < 5; k++) { const q = this.track.pointAt(s.sFrom + ((k + 0.5) / 5) * (s.sTo - s.sFrom)); s.street ? FX.dustWall(fx, q.x, this.ground(q.x, q.z), q.z, 8, col, 16) : FX.splash(fx, q.x, q.z, 1.4); }
    } else {
      const q = this.track.pointAt(s.s);
      FX.dustWall(fx, q.x, s.y, q.z, 12, col, 34);
      FX.dustWall(fx, s.x, this.g0, s.z, 8, col, 20);
    }
    if (s.brief) { // Rio: nuvem que continua saindo da pilha, chao queimado, cascalho que fica e fogo por mais tempo
      const q = this.track.pointAt(s.s), y = s.street ? this.ground(q.x, q.z) : s.y;
      this.burns.push({ x: q.x, y, z: q.z, until: this.t + 1.8, dust: col, r: s.hw * 0.8, acc: 0 });
      if (!s.street) for (const [k, r] of [[0, 8], [-9, 5], [9, 5]]) fx.scorch(q.x + q.tx * k, q.z + q.tz * k, r, y);
      for (let k = 0; k < 70; k++) { const a = rnd(0, 6.28), sp = rnd(5, 19); this.frag(q.x + Math.cos(a) * 3, y + rnd(1, 4), q.z + Math.sin(a) * 3, rnd(0.14, 0.34), this.pal[k % this.pal.length], Math.cos(a) * sp, rnd(4, 13), Math.sin(a) * sp); }
      for (let k = 0; k < 5; k++) { const r = s.rubble.length ? s.rubble[(k * 5 + 1) % s.rubble.length] : s.charges[k % s.charges.length]; this.burns.push({ x: r.x, y: (r.y ?? y) + 0.8, z: r.z, until: this.t + 26, fire: k % 2 ? 0.8 : 0, smoke: 1.1, acc: 0 }); }
    }
    // fumaca (e fogo) saindo do entulho por alguns segundos
    const T = this.t, src = s.rubble.length ? s.rubble : s.charges;
    for (let k = 0; k < 4; k++) { const r = src[(k * 7 + 3) % src.length]; this.burns.push({ x: r.x, y: (r.y ?? s.y) + 0.5, z: r.z, until: T + 9, fire: s.kind === 'gasstation' ? 1.6 : k % 2 ? 0.7 : 0, smoke: 1.3, acc: 0 }); }
    if (s.kind === 'gasstation') for (const c of s.charges) this.burns.push({ x: c.x, y: c.y, z: c.z, until: T + 16, fire: 2.2, smoke: 1.6, acc: 0 });
    // o desvio ganha fumaca de sinalizador na entrada (todo mundo ve para onde ir)
    if (s.detour) { const gy = this.ground(s.detour.x, s.detour.z); for (const f of [0, 1]) this.burns.push({ x: s.detour.x + this.n.x * (f ? 5 : -5), y: gy, z: s.detour.z + this.n.z * (f ? 5 : -5), until: T + 14, flare: true, acc: 0 }); }
  }

  /** Avanca a linha do tempo. `quiet`: so posiciona (sem efeitos), para quem entra no meio. Devolve eventos de som. */
  advance(dt, ctx, quiet = false) {
    if (this.t < 0) return null;
    const out = [], s = this.site, n = s.charges.length, fx = quiet ? null : ctx?.fx, debris = quiet ? null : ctx?.debris;
    this.t += dt;
    if (this.missile) { // item 19: o submarino emerge, abre a escotilha, solta o missil, que sobe apagado e acende no ar
      poseSub(this.sub, this.t);
      const k = missileAt(s, this.t, tmpV), motor = tmpV.motor, next = missileAt(s, this.t + 0.03, tmpW);
      this.missile.visible = !quiet && k >= 0 && k < 1;
      if (fx && this.t < SUB.rise) { const a = rnd(0, 6.28); FX.splash(fx, s.launch[0] + Math.cos(a) * rnd(0, 14), s.launch[1] + Math.sin(a) * 3, 0.5, WATER_Y, true); } // agua escorrendo do casco
      if (this.missile.visible) {
        this.missile.position.copy(tmpV);
        if (motor) this.missile.lookAt(tmpW); else this.missile.quaternion.setFromAxisAngle(tmpE2.set(1, 0, 0), -Math.PI / 2); // apagado: de pe
        this.missile.userData.flame.visible = motor;
        this.missile.userData.flame.scale.set(1, 1, 0.8 + Math.random() * 0.5);
        if (fx && !this.lit && motor) { this.lit = true; fx.flash(tmpV.x, tmpV.z, 2.4, tmpV.y, 0xffd27a); fx.explosion(tmpV.x, tmpV.z, 0.9, tmpV.y - 1); } // ignicao
        if (fx && motor) for (let i = 0; i < 4; i++) FX.smoke(fx, tmpV.x, tmpV.y - 1, tmpV.z, 0.9, 0.86);
        else if (fx && Math.random() < 0.6) fx.emit({ x: tmpV.x, z: tmpV.z, y: tmpV.y - 2, vx: rnd(-1, 1), vz: rnd(-1, 1), vy: -1, life: 1.2, s0: 2, s1: 5, c0: [0.95, 0.97, 1], a0: 0.55, a1: 0, drag: 1.5 }); // vapor da ejecao
        if (fx && !this.ejected) { this.ejected = true; for (let i = 0; i < 3; i++) FX.splash(fx, tmpV.x, tmpV.z, 2.2, WATER_Y); }
      }
    }
    this.nuke?.update(this.t - s.dur, dt, fx);
    // cargas piscando ate explodir
    if (this.k < n) this.chargeMat.emissiveIntensity = 0.4 + 0.6 * (Math.sin(this.t * 18) > 0 ? 1 : 0);
    while (this.k < n && this.t >= chargeAt(s, this.k)) {
      const c = s.charges[this.k];
      this.cim.setMatrixAt(this.k, ZERO); this.cim.instanceMatrix.needsUpdate = true;
      if (fx) {
        const big = s.kind === 'gasstation' ? 1.7 : 1.2;
        fx.explosion(c.x, c.z, big, c.y - 0.5);
        this.burns.push({ x: c.x, y: c.y, z: c.z, until: this.t + 3.2, fire: big * 0.8, smoke: 1, acc: 0 });
        if (debris) for (let i = 0; i < 12; i++) this.chip(debris, c.x, c.y + 0.5, c.z, 16);
        for (let i = 0; i < 5; i++) { const a = rnd(0, 6.28), sp = rnd(6, 14); this.frag(c.x, c.y + 1, c.z, rnd(0.4, 0.9), this.pal[i % this.pal.length], Math.cos(a) * sp, rnd(8, 16), Math.sin(a) * sp); }
        out.push({ type: 'charge', k: this.k, x: c.x, y: c.y, z: c.z });
      }
      // as pecas perto da carga ja se soltam, saltam e saem em chamas
      for (const pc of this.pieces) {
        if (pc.live || pc.gone || pc.fixed) continue;
        const d = pc.p.distanceTo(tmpV.set(c.x, c.y, c.z));
        if (d < 4.2) {
          pc.live = true; pc.delay = 0; pc.burn = 1.4;
          pc.v.set((pc.p.x - c.x) * 2.2, rnd(7, 12), (pc.p.z - c.z) * 2.2);
          pc.w.set(rnd(-3, 3), rnd(-2, 2), rnd(-3, 3));
        }
      }
      this.k++;
    }
    // da ultima carga ate o impacto: inclina (ou cede) como corpo rigido; perto do impacto as pecas se soltam
    if (this.t >= this.tl && !this.released) {
      if (this.t < this.tr) this.pose(this.t);
      else { this.pose(this.tr); this.release(); if (fx) out.push({ type: 'release' }); }
    }
    // 4.0: o entulho de verdade so aparece no impacto (antes, saia voando da estrutura ainda de pe): cada pedaco cai de pouco
    // acima do lugar em que a simulacao o pos, em ordem curta, quica uma vez e para, coberto pela poeira do impacto
    for (const c of this.chunks) {
      if (c.shown || this.t < s.dur) continue;
      c.shown = true; c.live = !quiet; c.p.copy(c.to); c.v.set(0, 0, 0); c.bounce = 0;
      c.delay = c.T - FLY; c.p.y += 0.8 + c.sc.y * 0.9 + (((c.slot * 0.618) % 1) * 1.4);
      if (quiet) c.im.setMatrixAt(c.slot, m4.compose(c.p.copy(c.to), c.q, c.sc));
    }
    if (!this.down && this.t >= s.dur) {
      this.down = true;
      if (quiet) this.snapDown();
      else { this.impact(ctx); out.push({ type: 'collapse' }); }
    }
    // entulho caindo: peso, um quique e repouso exato no alvo
    for (const c of this.chunks) {
      if (!c.live) continue;
      if (c.delay > 0) { c.delay -= dt; continue; } // ainda escondido (matriz zero)
      c.v.y -= G * dt; c.p.y += c.v.y * dt;
      if (c.p.y <= c.to.y) {
        c.p.y = c.to.y;
        if (c.v.y < -5 && c.bounce < 1) { c.v.y *= -0.22; c.bounce++; if (fx && Math.random() < 0.6) fx.dust(c.to.x, c.to.z, dustOf(s.kind), c.to.y); }
        else { c.live = false; c.p.copy(c.to); }
      }
      c.im.setMatrixAt(c.slot, m4.compose(c.p, c.q, c.sc)); c.im.instanceMatrix.needsUpdate = true;
    }
    this.physics(dt, fx, quiet);
    // fogo, fumaca e sinalizador
    if (fx) for (let i = this.burns.length - 1; i >= 0; i--) {
      const b = this.burns[i];
      if (this.t >= b.until) { this.burns.splice(i, 1); continue; }
      const left = Math.min(1, (b.until - this.t) / 2.5);
      b.acc += dt;
      for (; b.acc > 0.045; b.acc -= 0.045) {
        if (b.flare) { FX.flare(fx, b.x, b.y, b.z); continue; }
        if (b.dust) { const a = rnd(0, 6.28), r = Math.sqrt(Math.random()) * b.r; fx.emit({ x: b.x + Math.cos(a) * r, z: b.z + Math.sin(a) * r, y: b.y + rnd(0.5, 3), vx: Math.cos(a) * rnd(3, 9), vz: Math.sin(a) * rnd(3, 9), vy: rnd(2, 6), life: rnd(2.4, 3.8), s0: 6, s1: 19, c0: b.dust.map((v) => v * 0.9), a0: 0.62, a1: 0, drag: 1.1 }); continue; }
        if (b.fire && Math.random() < left) FX.fire(fx, b.x, b.y, b.z, b.fire);
        if (b.smoke && Math.random() < 0.3 * left) FX.smoke(fx, b.x, b.y + 1.5, b.z, b.smoke);
      }
    }
    return out;
  }

  /** Fisica das pecas soltas e dos estilhacos. */
  physics(dt, fx, quiet) {
    const s = this.site;
    let fragDirty = false;
    for (const pc of this.pieces) {
      if (!pc.live || pc.settled || pc.gone) continue;
      if (pc.delay > 0) { pc.delay -= dt; continue; }
      pc.v.y -= G * dt;
      pc.p.addScaledVector(pc.v, dt);
      tmpQ.setFromEuler(tmpE.set(pc.w.x * dt, pc.w.y * dt, pc.w.z * dt));
      pc.q.premultiply(tmpQ);
      if (pc.burn > 0) { pc.burn -= dt; if (fx && Math.random() < dt * 14) (Math.random() < 0.6 ? FX.fire : FX.smoke)(fx, pc.p.x, pc.p.y, pc.p.z, 0.6); }
      const g = this.ground(pc.p.x, pc.p.z);
      // caiu na agua: espirro (uma vez), afunda devagar e some
      if (pc.p.y < WATER_Y && g < WATER_Y && this.water(pc.p.x, pc.p.z)) {
        if (!pc.splashed) { pc.splashed = true; if (fx) FX.splash(fx, pc.p.x, pc.p.z, Math.min(1.6, 0.5 + pc.half)); pc.v.multiplyScalar(0.25); pc.w.multiplyScalar(0.3); }
        pc.v.y = Math.max(pc.v.y, -2.5);
        if (pc.p.y < g + 0.5 || pc.p.y < WATER_Y - 5) { this.hide(pc); continue; }
        this.write(pc);
        continue;
      }
      if (pc.p.y - pc.half <= g) {
        if ((s.bridge && !s.street) || pc.sink) { // fundo do vao seco: afunda e some
          pc.p.y -= dt * 3;
          if (pc.p.y < g - 3) { this.hide(pc); continue; }
          this.write(pc);
          continue;
        }
        // 1.1.3: peca que cai na pista (ou no desvio) some na poeira; ali so fica o entulho que bate de verdade
        if (!s.street && this.onRoad(pc.p.x, pc.p.z)) {
          if (fx && Math.random() < 0.6) fx.dust(pc.p.x, pc.p.z, dustOf(s.kind), g);
          if (!quiet && pc.half > 0.5) for (let i = 0; i < 2; i++) { this.frag(pc.p.x, g + 0.6, pc.p.z, rnd(0.3, 0.7), pc.color, rnd(-6, 6), rnd(4, 9), rnd(-6, 6)); fragDirty = true; }
          this.hide(pc);
          continue;
        }
        const hard = -pc.v.y;
        pc.p.y = g + pc.half;
        // impacto forte: a peca se parte (fica menor e solta estilhacos) e levanta poeira
        if (hard > 8 && !pc.broke && !quiet) {
          pc.broke = true;
          if (fx) fx.dust(pc.p.x, pc.p.z, dustOf(s.kind), g);
          if (Math.max(pc.sc.x, pc.sc.y, pc.sc.z) > 1.6) {
            for (let i = 0; i < 3; i++) this.frag(pc.p.x, g + 0.8, pc.p.z, Math.min(1.4, pc.half * rnd(0.7, 1.4)), pc.color, rnd(-7, 7), rnd(4, 10), rnd(-7, 7));
            pc.sc.multiplyScalar(0.7); pc.half *= 0.7; fragDirty = true;
          }
        }
        pc.v.y = Math.abs(pc.v.y) * 0.22;
        pc.v.x *= 0.5; pc.v.z *= 0.5; pc.w.multiplyScalar(0.45);
        if (pc.v.lengthSq() < 1.5) pc.settled = true;
      }
      this.write(pc);
    }
    // estilhacos
    for (const f of this.frags) {
      if (!f.live) continue;
      fragDirty = true;
      f.v.y -= G * dt;
      f.p.addScaledVector(f.v, dt);
      tmpQ.setFromEuler(tmpE.set(f.w.x * dt, f.w.y * dt, f.w.z * dt)); f.q.premultiply(tmpQ);
      const g = this.ground(f.p.x, f.p.z);
      if (f.p.y < WATER_Y && g < WATER_Y && this.water(f.p.x, f.p.z)) { f.live = false; f.im.setMatrixAt(f.slot, ZERO); if (fx && Math.random() < 0.5) FX.splash(fx, f.p.x, f.p.z, 0.4); continue; }
      if (f.p.y - f.half <= g) {
        if (!s.street && !(s.brief && f.sc.x < 0.42) && (this.onRoad(f.p.x, f.p.z) || s.bridge)) { f.live = false; f.im.setMatrixAt(f.slot, ZERO); continue; }
        f.p.y = g + f.half; f.v.y = Math.abs(f.v.y) * 0.3; f.v.x *= 0.5; f.v.z *= 0.5; f.w.multiplyScalar(0.5);
        if (f.v.lengthSq() < 1) f.live = false; // pousou: fica onde esta
      }
      f.im.setMatrixAt(f.slot, m4.compose(f.p, f.q, f.sc));
    }
    if (fragDirty) { const im = this.frags[0].im; im.instanceMatrix.needsUpdate = true; }
  }
}

// ------------------------------------------------------------------ modelos
// Convencao: S.box(material, cor, comprimento (ao longo da pista), altura, largura, a, y (centro, absoluto), b)
const C = { concrete: 0xa8a39a, concreteD: 0x8f8a82, asphalt: 0x3d4045, steel: 0x6b757e, steelD: 0x4b545c, wood: 0x8a6a48, woodD: 0x5b4632, brick: 0xa55a3c, brickD: 0x7e432d, white: 0xf2f2f0, red: 0xd2261f, yellow: 0xe8b51a, glass: 0x2c3e50, roof: 0x3b3f46 };

const EU = { stone: 0xead9ba, stoneD: 0xd2bf9c, pale: 0xf6ead2, slate: 0x4a5c88, gold: 0xd8b050 };
/** Ponte dos Reis: o trecho que cai, em aduelas de pedra com o mesmo arco do resto (render/europaMarks.js). */
function stoneBridge(S, s, track) {
  let i0 = Math.round(s.sFrom / track.ds); while (track.BRIDGE[i0 - 1]) i0--;
  for (let sk = s.sFrom; sk < s.sTo; sk += 2.6) {
    const c = sk + 1.3, q = track.pointAt(c), y = track.elevAt(c), hw = track.HW[q.idx] + track.verge + 1.3, u = Math.min(y - 1.5, archUnder(i0 * track.ds, c, y)), k = Math.round((sk - s.sFrom) / 2.6);
    tmpQ.setFromEuler(tmpE.set(0, -Math.atan2(q.tz, q.tx), 0));
    S.put('box', 'plain', 0x9c9084, 2.64, 0.4, hw * 2 - 2, q.x, y - 0.2, q.z, tmpQ); // calcamento
    for (const e of [-1, 0, 1]) S.put('box', 'plain', (k + e) % 2 ? EU.stone : EU.stoneD, 2.64, y - 0.4 - u, (hw * 2) / 3, q.x + q.nx * e * hw * 0.667, (y - 0.4 + u) / 2, q.z + q.nz * e * hw * 0.667, tmpQ);
    for (const e of [-1, 1]) { const x = q.x + q.nx * e * (hw - 0.6), z = q.z + q.nz * e * (hw - 0.6); S.put('box', 'plain', EU.pale, 2.64, 0.3, 0.6, x, y + 1.2, z, tmpQ); S.put('box', 'plain', EU.pale, 0.7, 1.1, 0.4, x, y + 0.55, z, tmpQ); }
  }
}
const BUILD = {
  // torre do relogio: quatro andares de pedra, cunhais, campanario aberto e agulha azul
  clocktower(S, s) {
    const g = S.g0, W = 10;
    S.box('plain', EU.stoneD, W + 2, 2.4, W + 2, 0, g + 1.2, 0, { fixed: true });
    for (let f = 0; f < 4; f++) { const y = g + 2.4 + f * 7; for (const a of [-1, 1]) for (const b of [-1, 1]) S.box('plain', (f + a + b) % 2 ? EU.stone : EU.stoneD, W / 2, 6.6, W / 2, (a * W) / 4, y + 3.3, (b * W) / 4); S.box('plain', EU.pale, W + 0.9, 0.5, W + 0.9, 0, y + 6.75, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) S.box('plain', EU.pale, 1.2, 6.8, 1.2, a * W / 2, y + 3.4, b * W / 2); for (const e of [-1, 1]) { S.box('plain', 0x4a3f3a, 1.6, 3.6, 0.2, 0, y + 3.4, e * (W / 2 + 0.05)); S.box('plain', 0x4a3f3a, 0.2, 3.6, 1.6, e * (W / 2 + 0.05), y + 3.4, 0); } }
    const top = g + 30.4, face = new THREE.MeshStandardMaterial({ map: S.clock ||= clockTex(), emissiveMap: S.clock, emissive: 0xffffff, emissiveIntensity: 0.55 });
    for (const a of [-1, 1]) for (const b of [-1, 1]) S.box('plain', EU.stone, W / 2, 7, W / 2, (a * W) / 4, top + 3.5, (b * W) / 4);
    for (let k = 0; k < 4; k++) { const e = (k * Math.PI) / 2, [x, z] = S.at(0, 0), y = S.yaw + e; S.solo(new THREE.CylinderGeometry(3.4, 3.4, 0.4, 28).rotateX(Math.PI / 2), [face, face, face], x + Math.sin(y) * (W / 2 + 0.2), top + 3.6, z + Math.cos(y) * (W / 2 + 0.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, y, 0))); }
    S.box('plain', EU.pale, W + 1.6, 0.8, W + 1.6, 0, top + 7.3, 0);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { S.box('plain', EU.pale, 1.3, 5, 1.3, a * 3.9, top + 10.1, b * 3.9); S.cyl('plain', EU.stone, 0.8, 3.4, a * 4.9, top + 9.4, b * 4.9, { geo: 'cone' }); }
    S.cyl('metal', EU.gold, 1.7, 3, 0, top + 10, 0); S.box('plain', EU.pale, W, 0.8, W, 0, top + 12.9, 0);
    S.cyl('plain', EU.slate, 5.6, 13, 0, top + 19.6, 0, { geo: 'cone' }); S.cyl('metal', EU.gold, 0.18, 4, 0, top + 27.4, 0);
  },
  // muralha: pano ameiado entre duas torres de cone azul
  fortress(S, s) {
    const g = S.g0, c = (k) => (k % 2 ? EU.stone : EU.stoneD);
    for (let r = 0; r < 5; r++) for (let k = 0; k < 6; k++) S.box('plain', c(r + k), 4.4, 4, 6, -11 + k * 4.4, g + 2 + r * 4, 0);
    for (let k = 0; k < 9; k++) S.box('plain', EU.pale, 1.7, 1.7, 1.2, -12 + k * 3, g + 20.8, -2.6);
    for (const a of [-13, 13]) { for (let r = 0; r < 6; r++) S.cyl('plain', c(r), 4.6 - r * 0.05, 4.6, a, g + 2.3 + r * 4.6, 0); S.cyl('plain', EU.pale, 5.4, 1.2, a, g + 28.2, 0); S.cyl('plain', EU.slate, 6, 12, a, g + 34.8, 0, { geo: 'cone' }); S.box('plain', 0xc22230, 3, 1.6, 0.12, a + 1.6, g + 42.6, 0); S.cyl('metal', EU.gold, 0.12, 5, a, g + 42, 0); for (const y of [9, 17]) S.box('plain', 0xffc060, 0.7, 2.2, 0.4, a, g + y, -4.6); }
  },
  // expresso vermelho e branco parado na plataforma
  train(S, s) {
    const g = Math.max(S.g0, s.y);
    S.box('plain', 0xd8c8ac, 58, 1, 4, 0, g + 0.5, -5, { fixed: true });
    for (const b of [-0.8, 0.8]) S.box('metal', 0x8a8a90, 60, 0.24, 0.2, 0, g + 0.3, b, { fixed: true });
    for (const [a, l] of [[-19.5, 18], [0, 18], [19.5, 18]]) {
      for (const e of [-1, 1]) { S.box('metal', 0xf4efe6, l / 2, 2.9, 3.1, a + (e * l) / 4, g + 2.9, 0); S.box('metal', 0xb8202c, l / 2 + 0.02, 1, 3.16, a + (e * l) / 4, g + 1.9, 0); S.box('metal', 0x26343f, l / 2 - 0.6, 1, 3.2, a + (e * l) / 4, g + 3.4, 0); S.box('metal', 0xc8c4bc, l / 2, 0.4, 2.7, a + (e * l) / 4, g + 4.5, 0); S.box('metal', 0x24262a, 3.4, 0.9, 2.4, a + e * 6, g + 0.9, 0); }
    }
    S.box('metal', 0xb8202c, 3.4, 2, 2.8, 30, g + 2, 0); S.box('metal', 0xffe6a0, 0.3, 0.4, 2, 31.8, g + 1.6, 0);
  },
  // navio de passeio atracado no rio: casco, tres conveses iluminados e chamine
  ship(S) {
    const b = 27, y = -4.2;
    for (let k = 0; k < 9; k++) { const u = (k - 4) / 4, w = 13 * Math.sqrt(1 - Math.abs(u) ** 3 * 0.86); S.box('plain', 0xb83040, 7, 1.6, w * 0.9, k * 6.8 - 27.2, y + 0.6, b); S.box('plain', 0xf8f4ec, 7, 4, w, k * 6.8 - 27.2, y + 3.4, b); S.box('plain', 0x24406a, 7.02, 0.5, w + 0.1, k * 6.8 - 27.2, y + 4.6, b); }
    for (let d = 0; d < 3; d++) for (let k = 0; k < 5 - d; k++) { const a = (k - (4 - d) / 2) * 8 - 2; S.box('plain', 0xffffff, 8, 2.9, 10 - d * 1.6, a, y + 7 + d * 3.2, b); S.box('plain', 0xffcf80, 6.8, 1.1, 10.1 - d * 1.6, a, y + 7.2 + d * 3.2, b); S.box('plain', 0xe8e0d0, 8.4, 0.3, 11.4 - d * 1.6, a, y + 8.6 + d * 3.2, b); }
    for (const a of [-7, 0]) { S.cyl('plain', 0xb83040, 1.5, 5, a, y + 18.4, b); S.cyl('plain', 0x24262a, 1.55, 1, a, y + 21, b); }
    S.cyl('plain', 0xe8e0d0, 0.16, 11, 14, y + 18, b); for (const e of [-1, 1]) S.beam('plain', 0xd8c8a0, [14, y + 23, b], [e * 28, y + 6, b], 0.12);
    for (let k = 0; k < 7; k++) S.cyl('plain', 0xe85a30, 0.8, 2.6, -18 + k * 6, y + 6.4, b - 6.6, { rz: Math.PI / 2 });
  },
  // barragem: parede em gomos com contrafortes, passadico e duas casas de comportas; o miolo rompe
  dam(S, s) {
    const n = 15, w = s.span / n, H = 46, g = s.y;
    for (let k = 0; k < n; k++) for (let r = 0; r < 5; r++) { const mid = Math.abs(k - 7) <= 5 && r > 0, a = (k - (n - 1) / 2) * w; S.box('plain', (k + r) % 2 ? 0xc4bbae : 0xb6ada0, w, H / 5, 17 - r * 2.4, a, g + (r + 0.5) * (H / 5), 1 - r * 1.1 + 4, mid ? { sink: true } : { fixed: true }); if (r === 0) S.box('plain', 0xa79e92, 2.2, H * 0.92, 5, a + w / 2, g + H * 0.46, -4.5, { rx: 0, fixed: !(Math.abs(k - 6.5) < 5), sink: Math.abs(k - 6.5) < 5 }); }
    for (let k = 0; k < n; k++) { const mid = Math.abs(k - 7) <= 5, o = mid ? { sink: true } : { fixed: true }, a = (k - (n - 1) / 2) * w; S.box('plain', 0xe0d8ca, w, 1.4, 9, a, g + H + 0.7, 1, o); S.box('plain', 0xf0e8da, w, 1.2, 0.6, a, g + H + 2, -3.2, o); S.box('plain', 0xffd080, 0.6, 0.8, 0.6, a, g + H + 5, -3.2, o); S.box('plain', 0x4a4a50, 0.2, 3.4, 0.2, a, g + H + 3.2, -3.2, o); }
    for (const a of [-w * 6, w * 6]) { S.box('plain', 0xe6d8bc, 10, 12, 10, a, g + H + 7, 2, { fixed: true }); S.cyl('plain', EU.slate, 8, 6, a, g + H + 16, 2, { geo: 'cone', fixed: true }); }
  },
  bridge(S, s, track) {
    if (track.theme?.kind === 'europa') { stoneBridge(S, s, track); return; }
    const step = 5;
    for (let sk = s.sFrom; sk < s.sTo; sk += step) {
      const q = track.pointAt(sk + step / 2), y = track.elevAt(sk + step / 2), rio = track.theme?.kind === 'rio', hw = track.HW[q.idx] + (rio ? track.verge + 0.4 : 1.2), yaw = -Math.atan2(q.tz, q.tx); // Rio: o guarda-corpo fica onde o carro bate
      tmpQ.setFromEuler(tmpE.set(0, yaw, 0));
      const rail = rio ? C.steelD : C.woodD;
      if (rio) for (const [o, w, c] of [[0, (sk / step) % 2 < 1 ? 0.6 : 0, 0xf2c230], [-hw + 3.4, 0.5, 0xeeeae0], [hw - 3.4, 0.5, 0xeeeae0], [-hw + 1.2, 2.4, 0x9a948c], [hw - 1.2, 2.4, 0x9a948c]]) if (w) S.put('box', 'plain', c, step + 0.05, 0.06, w, q.x + q.nx * o, y + 0.02, q.z + q.nz * o, tmpQ); // faixas e meio-fio do viaduto: caem junto com o tabuleiro
      S.put('box', 'plain', rio ? 0x4d5162 : (sk / step) % 2 < 1 ? C.wood : 0x7d5f40, step + 0.05, 0.55, hw * 2, q.x, y - 0.28, q.z, tmpQ);
      for (const sg of [-1, 1]) {
        S.put('box', 'plain', rail, step, 0.9, 0.5, q.x + q.nx * sg * hw, y - 0.9, q.z + q.nz * sg * hw, tmpQ); // longarina
        S.put('box', 'plain', rail, 0.35, 1.3, 0.35, q.x + q.nx * sg * (hw - 0.2), y + 0.65, q.z + q.nz * sg * (hw - 0.2), tmpQ); // poste
        S.put('box', 'plain', rail, step, 0.22, 0.25, q.x + q.nx * sg * (hw - 0.2), y + 1.2, q.z + q.nz * sg * (hw - 0.2), tmpQ); // corrimao
      }
    }
    // pilares sob cada carga, com travessa
    tmpQ.identity();
    for (const c of s.charges) {
      const g = S.ground(c.x, c.z), h = Math.max(2, c.y - g + 1);
      S.put('box', 'plain', C.concrete, 1.6, h, 1.6, c.x, g + h / 2 - 0.5, c.z, tmpQ, { sink: true });
    }
  },

  // viaduto de concreto cruzando por cima da pista: tabuleiro em gomos, mureta, postes de luz, pilares com travessa
  overpass(S, s, track, pt) {
    const hw = track.HW[pt.idx] + track.verge, L = hw + 7, y = s.y + s.tall, W = 10, segs = 8, seg = (2 * L) / segs;
    S.deckHalf = L;
    for (let k = 0; k < segs; k++) {
      const b = -L + seg * (k + 0.5);
      S.box('plain', k % 2 ? C.concrete : C.concreteD, W, 1.1, seg + 0.04, 0, y - 0.55, b);
      S.box('plain', C.asphalt, W - 1.6, 0.12, seg + 0.04, 0, y + 0.06, b);
      for (const a of [-W / 2 + 0.35, W / 2 - 0.35]) S.box('plain', 0xbab5ab, 0.5, 1.1, seg, a, y + 0.6, b); // mureta
      S.box('plain', C.concreteD, 1.4, 1.2, seg, -W / 2 + 1.4, y - 1.6, b); // vigas por baixo
      S.box('plain', C.concreteD, 1.4, 1.2, seg, W / 2 - 1.4, y - 1.6, b);
    }
    for (const b of [-L * 0.55, L * 0.55]) { S.cyl('metal', C.steel, 0.14, 6, W / 2 - 0.4, y + 3.1, b); S.box('metal', C.steel, 1.6, 0.18, 0.3, W / 2 - 1.1, y + 6, b); }
    // pilares (nas cargas) e travessas
    const sides = [-(hw + 2.6), hw + 2.6];
    for (const b of sides) {
      for (const a of [-2.6, 2.6]) { const g = S.ground(...S.at(a, b)); S.box('plain', C.concrete, 1.4, y - 2.2 - g, 1.4, a, (g + y - 2.2) / 2, b); }
      S.box('plain', C.concreteD, W - 0.4, 1, 2.2, 0, y - 2.7, b);
    }
    // cabeceiras de terra e concreto (ficam de pe)
    for (const sg of [-1, 1]) { const b = sg * (L + 3), g = S.ground(...S.at(0, b)); S.box('plain', 0x9b9488, W + 2, y - g, 6, 0, (y + g) / 2, b, { fixed: true }); }
  },

  // passarela de pedestres: treliça de aço azul, piso, cobertura leve, escadas nas pontas
  footbridge(S, s, track, pt) {
    const hw = track.HW[pt.idx] + track.verge, L = hw + 4, y = s.y + s.tall, W = 3, segs = 6, seg = (2 * L) / segs, blue = 0x2f6f8f, H = 2.4;
    S.deckHalf = L;
    for (let k = 0; k < segs; k++) {
      const b0 = -L + seg * k, b1 = b0 + seg, b = (b0 + b1) / 2;
      S.box('plain', C.concrete, W, 0.4, seg + 0.03, 0, y - 0.2, b);
      for (const a of [-W / 2, W / 2]) {
        S.box('metal', blue, 0.25, 0.25, seg, a, y + H, b); // banzo de cima
        S.box('metal', blue, 0.25, 0.25, seg, a, y + 0.1, b); // banzo de baixo
        S.beam('metal', blue, [a, y + 0.1, b0], [a, y + H, b1], 0.18); // diagonal
        S.beam('metal', blue, [a, y, b0], [a, y + H, b0], 0.2); // montante
      }
      S.box('metal', 0xd9dde0, W + 0.8, 0.12, seg, 0, y + H + 0.3, b); // cobertura
    }
    // pilares nas cargas, escadas descendo ao longo da pista
    for (const sg of [-1, 1]) {
      const b = sg * (hw + 2.6);
      for (const a of [-2.6, 2.6]) { const g = S.ground(...S.at(a, b)); S.box('metal', C.steelD, 0.6, y - g, 0.6, a, (y + g) / 2, b); }
      const be = sg * L;
      for (let k = 0; k < 6; k++) S.box('plain', C.concrete, 2.2, 0.35, W, 2 + k * 1.6, y - 0.5 - k * (s.tall / 6.5), be, {});
    }
  },

  building(S, s) {
    facadeTower(S, s, { W: 16, D: 12, floors: 4, FH: 4, bay: 4, mat: 'facade', colors: [C.brick, C.brickD, 0xb86a48], roof: C.roof });
    const top = S.g0 + 16;
    S.box('plain', 0x8b959c, 3, 2.4, 3, 3, top + 1.6, 1); // caixa d'agua do telhado
    S.box('metal', 0x9aa3aa, 1.6, 1, 1.4, -4, top + 0.9, -2); // ar-condicionado
    for (const a of [-7.8, 7.8]) S.box('plain', C.concreteD, 0.4, 1, 12, a, top + 0.7, 0); // platibanda
  },

  // edificio de 8 andares com pano de vidro, coroa, antena e heliponto
  highrise(S, s) {
    facadeTower(S, s, { W: 14, D: 14, floors: 8, FH: 4, bay: 3.5, mat: 'curtain', colors: [0xdfe6ec, 0xcfd9e2, 0xe8eef2], roof: 0x55606b });
    const top = S.g0 + 32;
    S.box('plain', 0x6b757e, 6, 2.2, 6, 0, top + 1.3, 0); // casa de maquinas
    S.cyl('metal', 0xd0d4d8, 0.18, 7, 2, top + 5.6, 2);
    S.cyl('plain', 0x55606b, 3, 0.2, -3.5, top + 0.4, -3.5); // heliponto
  },

  // caixa d'agua: pernas em 3 lances, travessas, tanque em aneis, telhado conico
  tower(S, s) {
    const g = S.g0, H = 18;
    for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) for (let k = 0; k < 3; k++) S.box('metal', C.steel, 0.6, H / 3, 0.6, a, g + (k + 0.5) * (H / 3), b);
    for (let k = 1; k < 4; k++) { S.box('metal', C.steelD, 6.6, 0.3, 0.3, 0, g + (k * H) / 4, -3); S.box('metal', C.steelD, 6.6, 0.3, 0.3, 0, g + (k * H) / 4, 3); S.box('metal', C.steelD, 0.3, 0.3, 6.6, -3, g + (k * H) / 4, 0); S.box('metal', C.steelD, 0.3, 0.3, 6.6, 3, g + (k * H) / 4, 0); }
    for (let k = 0; k < 4; k++) S.cyl('metal', k % 2 ? 0x7d8a93 : 0x8c99a2, 5, 2.4, 0, g + H + 1.2 + k * 2.4, 0);
    S.cyl('plain', C.roof, 5.4, 3, 0, g + H + 11.2, 0, { geo: 'cone' });
    S.box('metal', C.steelD, 0.3, H, 0.8, 0, g + H / 2, -3.3); // escada
  },

  silo(S, s) {
    const g = S.g0;
    for (let k = 0; k < 8; k++) S.cyl('metal', k % 2 ? 0xc9cdd1 : 0xb9bec3, 4.2, 3, 0, g + 1.5 + k * 3, 0);
    S.cyl('metal', 0xc9cdd1, 4.3, 4.3, 0, g + 24, 0, { geo: 'dome' });
    for (let k = 0; k < 4; k++) S.box('metal', C.steelD, 0.9, 6, 0.3, 0, g + 3 + k * 6, -4.4); // escada de gaiola
    S.beam('metal', 0x8b959c, [3, g + 25, 0], [14, g + 4, 0], 1.1); // esteira de graos
  },

  // torre de transmissao em treliça: 4 pernas que afinam, travessas, X nas faces, bracos com isoladores
  pylon(S, s) {
    const g = S.g0, H = 36, lv = 6, w0 = 4, w1 = 1.1, col = 0x7b838a;
    const half = (y) => w0 + (w1 - w0) * Math.min(1, (y - g) / (H * 0.8));
    for (let k = 0; k < lv; k++) {
      const y0 = g + (k * H * 0.8) / lv, y1 = g + ((k + 1) * H * 0.8) / lv, h0 = half(y0), h1 = half(y1);
      const c0 = [[-h0, -h0], [h0, -h0], [h0, h0], [-h0, h0]], c1 = [[-h1, -h1], [h1, -h1], [h1, h1], [-h1, h1]];
      for (let j = 0; j < 4; j++) {
        S.beam('metal', col, [c0[j][0], y0, c0[j][1]], [c1[j][0], y1, c1[j][1]], 0.42); // perna
        const jn = (j + 1) % 4;
        S.beam('metal', 0x8a9298, [c1[j][0], y1, c1[j][1]], [c1[jn][0], y1, c1[jn][1]], 0.2); // travessa
        S.beam('metal', 0x8a9298, [c0[j][0], y0, c0[j][1]], [c1[jn][0], y1, c1[jn][1]], 0.15); // diagonal
      }
    }
    // ponta e bracos
    S.beam('metal', col, [0, g + H * 0.8, 0], [0, g + H, 0], 0.5);
    for (const [y, w] of [[g + H * 0.72, 9], [g + H * 0.86, 7], [g + H * 0.97, 5]]) {
      S.box('metal', col, w * 2, 0.5, 0.7, 0, y, 0);
      for (const a of [-w + 0.4, w - 0.4]) S.cyl('plain', 0x6fa0c0, 0.25, 1.6, a, y - 1, 0);
    }
  },

  // guindaste de obra: torre em treliça amarela, cabine, lanca ao longo da pista, contralanca com contrapeso, cabo e gancho
  crane(S, s) {
    const g = S.g0, H = 32, w = 1.15, seg = 4, n = Math.round(H / seg);
    for (let k = 0; k < n; k++) {
      const y0 = g + k * seg, y1 = y0 + seg;
      const cs = [[-w, -w], [w, -w], [w, w], [-w, w]];
      for (let j = 0; j < 4; j++) {
        S.box('metal', C.yellow, 0.32, seg, 0.32, cs[j][0], (y0 + y1) / 2, cs[j][1]);
        const jn = (j + 1) % 4;
        S.beam('metal', 0xd3a316, [cs[j][0], y0, cs[j][1]], [cs[jn][0], y1, cs[jn][1]], 0.14);
      }
    }
    const top = g + H;
    S.box('metal', 0xe6e8ea, 2.6, 2.2, 2.4, 1.2, top + 1.1, -1.8); // cabine
    S.box('plain', C.glass, 2.65, 1, 1.4, 1.2, top + 1.5, -1.8);
    // lanca (frente, ao longo da pista) e contralanca
    const jl = 26, jb = 9, js = 4;
    for (let a = 0; a < jl; a += js) {
      S.box('metal', C.yellow, js, 0.28, 0.28, a + js / 2, top + 2.4, -0.7);
      S.box('metal', C.yellow, js, 0.28, 0.28, a + js / 2, top + 2.4, 0.7);
      S.box('metal', C.yellow, js, 0.28, 0.28, a + js / 2, top + 4 - (a / jl) * 1.2, 0);
      S.beam('metal', 0xd3a316, [a, top + 2.4, -0.7], [a + js, top + 4 - ((a + js) / jl) * 1.2, 0], 0.12);
    }
    for (let a = 0; a < jb; a += 3) S.box('metal', C.yellow, 3, 0.5, 1.6, -a - 1.5, top + 2.4, 0);
    S.box('plain', C.concreteD, 3, 2.2, 2, -jb + 1.5, top + 1.2, 0); // contrapeso
    S.beam('metal', C.steelD, [0, top + 7, 0], [jl * 0.8, top + 3, 0], 0.08); // tirantes
    S.beam('metal', C.steelD, [0, top + 7, 0], [-jb + 1, top + 2.6, 0], 0.08);
    S.box('metal', C.yellow, 0.6, 5, 0.6, 0, top + 4.5, 0); // ponta da torre
    S.box('metal', C.steelD, 0.08, 14, 0.08, 18, top + 2.4 - 7, 0); // cabo
    S.box('metal', 0xd2261f, 0.9, 1, 0.9, 18, top + 2.4 - 14.5, 0); // gancho
    S.box('plain', C.concreteD, 6, 1, 6, 0, g + 0.5, 0, { fixed: true }); // base
  },

  // outdoor gigante: duas pernas, passarela, tiras da propaganda viradas para a pista, refletores
  billboard(S, s) {
    const g = S.g0, W = 14, Ph = 6, y0 = g + 9.5;
    for (const a of [-W * 0.3, W * 0.3]) for (let k = 0; k < 3; k++) S.cyl('metal', C.steel, 0.38, y0 / 3, a, g + (k + 0.5) * (y0 / 3), 0.6);
    S.box('metal', C.steelD, W + 0.6, 0.3, 1.4, 0, y0 - 0.4, -0.2); // passarela
    for (let k = 0; k < 3; k++) S.box('metal', 0x2b2f36, W / 3, Ph, 0.35, (k - 1) * (W / 3), y0 + Ph / 2, 0.4); // armacao
    // tiras com a propaganda (a textura dividida em 3), viradas para a pista
    const [nx, nz] = [-S.v.x, -S.v.z], q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(nx, nz), 0));
    for (let k = 0; k < 3; k++) {
      const geo = new THREE.PlaneGeometry(W / 3, Ph), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / 3);
      const [x, z] = S.at((k - 1) * (W / 3) * -Math.sign(S.dir.x * -nz + S.dir.z * nx || 1), 0.2);
      S.solo(geo, MAT.ad, x - S.v.x * 0.0, y0 + Ph / 2, z, q);
    }
    for (const a of [-4, 0, 4]) S.box('metal', 0x9aa3aa, 0.5, 0.4, 1.2, a, y0 - 0.1, -1.2); // refletores
  },

  // posto de gasolina: cobertura sobre colunas, bombas em ilhas, loja nos fundos, totem de preco
  gasstation(S, s) {
    const g = S.g0, H = 6;
    for (const a of [-6, 6]) for (const b of [-3, 3]) S.cyl('plain', C.white, 0.35, H, a, g + H / 2, b - 1.5);
    for (let i = 0; i < 6; i++) S.box('plain', C.white, 6, 0.5, 5, -6 + (i % 3) * 6, g + H + 0.25, -4 + Math.floor(i / 3) * 5); // cobertura
    for (const b of [-6.6, 3.6]) S.box('plain', C.red, 18, 0.9, 0.25, 0, g + H + 0.1, b); // faixa vermelha
    for (const a of [-9, 9]) S.box('plain', C.red, 0.25, 0.9, 10, a, g + H + 0.1, -1.5);
    for (const a of [-6, 0, 6]) { // ilhas e bombas
      S.box('plain', 0xcfd3d6, 1.4, 0.3, 4, a, g + 0.15, -1.5);
      for (const b of [-2.6, -0.4]) { S.box('plain', C.red, 0.9, 1.8, 0.7, a, g + 1.2, b); S.box('plain', C.white, 0.95, 0.35, 0.75, a, g + 2.25, b); }
    }
    // loja (um andar, fachada com janelas)
    for (let a = -6; a <= 6; a += 4) { S.box('facade', 0xf0ece4, 4, 4, 0.5, a, g + 2, 6.5); S.box('facade', 0xf0ece4, 4, 4, 0.5, a, g + 2, 10.5); }
    for (const a of [-8, 8]) S.box('facade', 0xf0ece4, 0.5, 4, 4, a, g + 2, 8.5);
    S.box('plain', C.red, 16.5, 0.6, 4.6, 0, g + 4.3, 8.5);
    // totem
    S.box('metal', C.steelD, 0.5, 8, 0.5, 9.5, g + 4, -6);
    S.box('plain', C.red, 3, 3.4, 0.5, 9.5, g + 9, -6);
    S.box('plain', C.white, 2.6, 1, 0.55, 9.5, g + 8.4, -6);
  },

  // Rio: predio em obras na avenida: esqueleto de concreto, tela, andar sem parede e grua no topo
  worksite(S, s) {
    const g = S.g0, W = 20, D = 14, FH = 4, N = 8;
    for (let f = 0; f < N; f++) {
      const y = g + f * FH;
      for (const a of [-W / 4, W / 4]) for (const b of [-D / 4, D / 4]) S.box('plain', f % 2 ? C.concrete : C.concreteD, W / 2, 0.45, D / 2, a, y + FH, b);
      for (const a of [-9.4, -3.1, 3.1, 9.4]) for (const b of [-6.4, 6.4]) S.box('plain', 0xb8b2a6, 0.9, FH, 0.9, a, y + FH / 2, b);
      if (f < 4) for (let a = -7.5; a <= 7.5; a += 5) S.box('plain', C.brick, 4.8, FH - 0.5, 0.35, a, y + FH / 2, 6.2); // tijolo ja assentado embaixo
      if (f > 1) for (let a = -8; a <= 8; a += 4) S.box('plain', f % 2 ? 0x2f8a4a : 0x3a9a55, 3.9, FH - 0.2, 0.12, a, y + FH / 2, -7.4); // tela de protecao
      for (const b of [-7.2]) S.box('metal', C.yellow, W, 0.12, 0.12, 0, y + 1.2, b);
    }
    for (let k = 0; k < 14; k++) S.box('metal', C.steelD, 0.14, 2.4, 0.14, -9 + (k % 7) * 3, g + N * FH + 1.2, k < 7 ? -6 : 6); // vergalhoes
    for (let k = 0; k < 6; k++) S.box('metal', C.yellow, 1.2, 2, 1.2, 6, g + N * FH + 1 + k * 2, 2);
    S.box('metal', C.yellow, 24, 0.8, 0.8, 0, g + N * FH + 12.6, 2); S.box('plain', C.concreteD, 2, 1.6, 1.6, 11, g + N * FH + 11.6, 2);
    S.box('plain', C.white, 12, 2.6, 0.2, 0, g + 18, -7.6);
  },

  // Rio: encosta do Corcovado: matacoes, barro e arvores presos no barranco ate a dinamite soltar tudo
  landslide(S, s) {
    let i = 0;
    for (let r = 0; r < 6; r++) for (let a = -14; a <= 14; a += 4) {
      const h = Math.abs(Math.sin(i * 12.989) * 43758.5) % 1, b = r * 2.6 - 4, [x, z] = S.at(a, b), y = Math.max(S.g0, S.ground(x, z)) + r * 2.1 + h;
      S.box('plain', [0x8a7468, 0x7a665a, 0x6a4f3a, 0x98827a][i++ % 4], 3 + h * 2, 2.6 + h * 1.8, 3 + h * 1.6, a + h * 2, y, b, { geo: 'rock', yaw: h * 6, rx: h });
      if (h > 0.55) { S.cyl('plain', C.woodD, 0.25, 4.5, a, y + 3.6, b); S.box('plain', 0x3f7a34, 3, 2.6, 3, a, y + 6.6, b, { geo: 'rock', yaw: h * 9 }); }
    }
  },

  // Rio: laje do baile: sobrado de tijolo com o palco em cima, telao, treliças e o paredao de som
  laje(S, s) {
    const g = S.g0;
    for (let a = -10; a <= 10; a += 4) for (const b of [-5.4, 5.4]) S.box('facade', [C.brick, 0xd98a62, 0x4fb8b0][Math.abs(a) % 3], 4, 4, 0.5, a, g + 2, b);
    for (const a of [-6, 6]) S.box('plain', C.concrete, 12, 0.6, 12, a, g + 4.2, 0);
    for (const a of [-11, 11]) for (const b of [-5, 5]) S.box('metal', 0x9aa3ab, 0.5, 8.6, 0.5, a, g + 8.7, b);
    for (const b of [-5, 5]) S.box('metal', 0x9aa3ab, 22.5, 0.5, 0.5, 0, g + 13, b);
    for (const a of [-11, 11]) S.box('metal', 0x9aa3ab, 0.5, 0.5, 10, a, g + 13, 0);
    for (let k = 0; k < 6; k++) S.box('plain', 0xe8a03a, 3.8, 0.16, 11, -9.6 + k * 3.85, g + 13.4 + (k < 3 ? k : 5 - k) * 0.35, 0); // lona
    for (let k = 0; k < 8; k++) S.box('plain', [0xe8e2d4, 0xd8402c, 0xf2c12e][k % 3], 2.3, 5.6, 0.2, -8 + k * 2.32, g + 8.4, 4.4); // telao
    for (const a of [-9.6, 9.6]) for (let k = 0; k < 3; k++) { S.box('plain', 0x1a1a20, 2.6, 2.2, 1.8, a, g + 5.7 + k * 2.25, -4.4); S.box('plain', 0x4a4a52, 1.3, 1.3, 0.1, a, g + 5.7 + k * 2.25, -5.36); }
    S.box('plain', 0x24242c, 6, 1.5, 1.6, 0, g + 5.3, -1.5); S.box('plain', 0xf4ecd8, 5.8, 0.6, 0.1, 0, g + 5.4, -2.36); // mesa do DJ
    if (s.launch) { S.missile = missileMesh(); S.group.add(S.missile); S.sub = submarineMesh(s); S.group.add(S.sub.g); S.nuke = new Nuke(S.group, s); }
  },

  containers(S, s) {
    const g = S.g0;
    let i = 0;
    const cols = [0xc0392b, 0x1f6fb2, 0x2e8b57, 0xe67e22, 0xd4ac0d, 0x8e44ad];
    for (let lvl = 0; lvl < 3; lvl++) for (let a = -1; a <= 1; a++) for (const b of [-1.4, 1.4]) {
      if (lvl === 2 && a !== 0) continue;
      S.box('metal', cols[i++ % cols.length], 6.1, 2.6, 2.5, a * 6.4, g + 1.3 + lvl * 2.6, b);
    }
  },
};

/** Missil do submarino (item 19): branco com faixas, ogiva, quatro aletas e bocal; a chama so aparece com o motor aceso. */
function missileMesh() {
  const g = new THREE.Group(), body = new THREE.MeshStandardMaterial({ color: 0xe9e8e2, roughness: 0.35, metalness: 0.35 }), dark = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.5, metalness: 0.5 });
  const m = (geo, mat, z, to = g) => { const o = new THREE.Mesh(geo, mat); o.position.z = z; o.castShadow = true; o.userData.noCull = true; to.add(o); return o; };
  m(new THREE.CylinderGeometry(1, 1, 11, 18).rotateX(Math.PI / 2), body, 0);
  m(new THREE.ConeGeometry(1, 3.2, 18).rotateX(Math.PI / 2), body, 7.1);
  for (const z of [3.2, -1.5]) m(new THREE.CylinderGeometry(1.02, 1.02, 0.45, 18).rotateX(Math.PI / 2), dark, z);
  for (let k = 0; k < 4; k++) { const f = m(new THREE.BoxGeometry(0.14, 1.6, 2.2), dark, -4.6); f.rotation.z = (k * Math.PI) / 2; f.position.set(Math.sin((k * Math.PI) / 2) * 1.5, Math.cos((k * Math.PI) / 2) * 1.5, -4.6); }
  m(new THREE.CylinderGeometry(0.7, 0.95, 1, 14).rotateX(Math.PI / 2), dark, -6);
  const flame = new THREE.Group(); flame.position.z = -6.5; g.add(flame);
  m(new THREE.ConeGeometry(0.85, 7, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb648, toneMapped: false }), -3.5, flame);
  m(new THREE.ConeGeometry(0.45, 4, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff2c8, toneMapped: false }), -2, flame);
  g.userData.flame = flame; g.visible = false;
  return g;
}

/** Submarino (item 19): casco longo, vela com lemes, seis escotilhas de missil atras da vela, cruz de lemes e helice. */
function submarineMesh(s) {
  const g = new THREE.Group(), hull = new THREE.MeshStandardMaterial({ color: 0x23282e, roughness: 0.55, metalness: 0.4 }), deck = new THREE.MeshStandardMaterial({ color: 0x31373e, roughness: 0.7, metalness: 0.3 });
  const m = (geo, mat, x, y, z, to = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; o.userData.noCull = true; to.add(o); return o; };
  m(new THREE.CapsuleGeometry(3, 40, 8, 18).rotateZ(Math.PI / 2), hull, 0, 0, 0);
  m(new THREE.BoxGeometry(30, 0.4, 3.2), deck, -1, 2.9, 0);
  m(new THREE.CapsuleGeometry(1.2, 5.4, 4, 12), hull, 9, 5.6, 0).scale.set(2.6, 1, 1); // vela
  m(new THREE.BoxGeometry(1.6, 0.25, 8.4), hull, 9.8, 6.6, 0); // lemes da vela
  for (const [y, h] of [[9.6, 3.6], [9.2, 2.6]]) m(new THREE.CylinderGeometry(0.14, 0.14, h, 6), deck, 8 + (h - 3) * 2, y, 0); // periscopio e antena
  m(new THREE.BoxGeometry(3.4, 6, 0.3), hull, -22.5, 0.5, 0); m(new THREE.BoxGeometry(3.4, 0.3, 9), hull, -22.5, 0, 0);
  const prop = m(new THREE.CylinderGeometry(1.6, 1.6, 0.4, 7).rotateZ(Math.PI / 2), deck, -24.6, 0, 0);
  const hatches = [];
  for (let k = 0; k < 6; k++) { // escotilhas em duas fileiras; a da frente a direita e a do missil
    const x = 2.5 - (k >> 1) * 3.2, z = k % 2 ? 0.85 : -0.85, pivot = new THREE.Group(); pivot.position.set(x, 3.15, z + (k % 2 ? 0.75 : -0.75)); g.add(pivot);
    m(new THREE.CylinderGeometry(0.72, 0.72, 0.18, 14), deck, 0, 0, k % 2 ? -0.75 : 0.75, pivot); hatches.push(pivot);
  }
  const yaw = 0.12;
  g.rotation.y = yaw;
  const sub = { g, hatch: hatches[1], prop, x: s.launch[0], z: s.launch[1], low: WATER_Y - 3.4, high: WATER_Y + 0.2 };
  poseSub(sub, 0);
  return sub;
}
/** Pose do submarino no instante t da cena (t < 0: parado, so a vela fora d'agua). */
function poseSub(sub, t) {
  if (!sub) return;
  const e = t <= 0 ? 0 : Math.min(1, t / SUB.rise), ee = e * e * (3 - 2 * e);
  sub.g.position.set(sub.x, sub.low + (sub.high - sub.low) * ee, sub.z);
  sub.g.rotation.z = Math.sin(Math.PI * e) * 0.03; // proa sobe um pouco ao emergir
  const h = t <= SUB.rise ? 0 : Math.min(1, (t - SUB.rise) / (SUB.hatch - SUB.rise));
  sub.hatch.rotation.x = -h * 1.9;
  sub.prop.rotation.x = t > 0 ? t * 9 : 0;
}

/**
 * Explosao nuclear (item 19): bola de fogo, coluna e cogumelo gigante de nuvens instanciadas. Tudo nasce na carga da pista
 * (sem shader novo no meio da corrida); cresce por ~10 s e a fumaca fica no ceu por 90 s depois da cena, sumindo devagar.
 */
// 4.0: cogumelo da bomba, no tamanho de uma bomba de verdade perto do morro (~170 u): clarao, bola de fogo que sobe, coluna,
// chapeu em anel que abre e enrola com fogo por dentro, anel de condensacao, onda de poeira varrendo a favela e poeira na base.
// Sem nevoa (fog: false): a nuvem aparece de qualquer ponto do mapa. Fica no ceu ~2 min. Os materiais nascem no carregamento.
// 1.7.1: gigante durante a cena (que acaba ~6 s depois do impacto); com a corrida de volta se desfaz rapido e nao sobra nada no ceu
const NK = { top: 600, cap: 300, smoke: 340, fire: 70, stay: 6.2, fade: 3.8 };
class Nuke {
  constructor(group, s) {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    this.fire = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false }), NK.fire); // opaco: a bola cobre a tela e transparente em camadas custava 80 ms por quadro em 1080p
    // fumaca macia; cor da instancia acima de 1 vira brilho proprio (brasa por dentro do chapeu), o resto e a cor iluminada
    const sm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, fog: false });
    sm.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef USE_COLOR\nvec3 nkGlow = max(vColor.rgb - 1.0, 0.0) * 3.0; diffuseColor.rgb = min(diffuseColor.rgb, vec3(1.0));\n#else\nvec3 nkGlow = vec3(0.0);\n#endif')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += nkGlow;');
    };
    this.smoke = new THREE.InstancedMesh(geo, sm, NK.smoke);
    // anel de condensacao: casca branca achatada que corre pela coluna logo depois do clarao
    this.ring = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.16, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf4f6f8, transparent: true, opacity: 0.7, depthWrite: false, fog: false }), 2);
    for (const im of [this.fire, this.smoke, this.ring]) { im.userData.noCull = true; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(im); }
    this.x = s.x; this.y = s.y; this.z = s.z;
    // parte: 0 coluna, 1 tubo do chapeu (enrola), 2 domo, 3 saia sob o chapeu, 4 onda de poeira no chao, 5 poeira da base
    this.puffs = [];
    for (let i = 0; i < NK.smoke; i++) {
      const part = i < 60 ? 0 : i < 200 ? 1 : i < 240 ? 2 : i < 260 ? 3 : i < 320 ? 4 : 5, sd = (i * 0.618034) % 1;
      this.puffs.push({ part, a: sd * 6.283 + i * 0.37, b: ((i * 0.7548777) % 1) * 6.283, h: (i % 60) / 60, sz: 0.7 + ((i * 0.7548) % 1) * 0.6, sd });
      this.smoke.setColorAt(i, tmpC.setHex(0x5e5650));
    }
    for (let i = 0; i < NK.fire; i++) this.fire.setColorAt(i, tmpC.setHex(0xffd27a));
    this.tau = -1; this.hide();
  }
  hide() { this.tau = -1; for (const im of [this.fire, this.smoke, this.ring]) { for (let i = 0; i < im.count; i++) im.setMatrixAt(i, ZERO); im.instanceMatrix.needsUpdate = true; } }
  start() { this.tau = 0; }
  /** tau: s (simulacao) desde o impacto. */
  update(tau, dt, fx) {
    if (this.tau < 0 || tau < 0) return;
    this.tau = tau;
    const e = (k) => 1 - Math.exp(-tau / k);
    const H = 40 + (NK.top - 40) * e(2.4), Rc = 30 + (NK.cap - 30) * e(2.6), Rt = Rc * 0.26, Rs = 14 + 30 * e(2), fade = tau < NK.stay ? 1 : Math.max(0, 1 - (tau - NK.stay) / NK.fade);
    if (fade <= 0) { this.hide(); return; } // sumiu: nuvem, coluna, brasa e anel zerados
    const heat = Math.max(0, 1 - tau / 7), grow = Math.min(1, tau / 0.5), m = tmpM;
    this.puffs.forEach((p, i) => {
      let x, y, z, r, hot = heat;
      if (p.part === 0) { // coluna: mais larga embaixo, torce devagar
        r = Rs * p.sz * (1.25 - p.h * 0.45); const tw = p.a + tau * 0.15 + p.h * 3, rr = Rs * 0.45 * p.sd; x = Math.cos(tw) * rr; z = Math.sin(tw) * rr; y = H * (0.04 + p.h * 0.86); hot *= p.h < 0.2 ? 0.4 : 0.8;
      } else if (p.part === 1) { // tubo do chapeu: cada nuvem gira em volta do miolo do anel (sobe por dentro, desce por fora)
        r = Rt * 0.75 * p.sz; const roll = p.b + tau * 0.55, rr = Rc * 0.72 + Math.cos(roll) * Rt; x = Math.cos(p.a) * rr; z = Math.sin(p.a) * rr; y = H + Math.sin(roll) * Rt * 0.8; hot *= 0.5 + 0.5 * Math.max(0, -Math.cos(roll));
      } else if (p.part === 2) { // domo por cima
        r = Rc * 0.3 * p.sz; const rr = Rc * 0.62 * Math.sqrt(p.sd); x = Math.cos(p.a) * rr; z = Math.sin(p.a) * rr; y = H + Rt * 0.6 + (1 - p.sd) * Rc * 0.12; hot *= 0.7;
      } else if (p.part === 3) { // saia: o pescoco que liga a coluna ao chapeu
        r = Rs * 1.5 * p.sz; const rr = Rs * 1.4 + Rc * 0.15; x = Math.cos(p.a) * rr; z = Math.sin(p.a) * rr; y = H - Rt * 0.9 - p.sd * Rs; hot *= 0.6;
      } else if (p.part === 4) { // onda de poeira que varre a favela (anel que corre pelo chao e vai assentando)
        const g = e(1.6), rr = 30 + 380 * g * (0.55 + p.sd * 0.45); r = (16 + 34 * g) * p.sz; x = Math.cos(p.a) * rr; z = Math.sin(p.a) * rr; y = r * 0.3 - 6; hot = 0;
      } else { // poeira da base, subindo em volta do pe da coluna
        const g = e(2.5); r = (18 + 34 * g) * p.sz; const rr = 20 + 70 * g * p.sd; x = Math.cos(p.a) * rr; z = Math.sin(p.a) * rr; y = r * 0.4 + p.sd * 20 * g; hot *= 0.25;
      }
      r *= grow * fade * (2 - fade); // encolhe ate sumir
      const flat = p.part === 4 ? 0.5 : p.part === 1 || p.part === 2 ? 0.62 : 0.85; // chapeu e onda achatados
      m.compose(tmpV.set(this.x + x, this.y + y, this.z + z), tmpQ.setFromEuler(tmpE.set(0, p.a + tau * 0.05, 0)), tmpW.set(r, r * flat, r));
      this.smoke.setMatrixAt(i, m);
      // de dentro para fora: laranja vivo, marrom e, frio, o cinza claro do cogumelo; a poeira do chao e terra
      if (p.part >= 4) tmpC.setRGB(0.5 + hot * 0.2 + p.sd * 0.08, 0.42 + hot * 0.1 + p.sd * 0.06, 0.33 + p.sd * 0.05);
      else { const lit = p.part === 0 ? 0.8 : 1, g = Math.max(0, hot - 0.4); tmpC.setRGB((0.72 + hot * 0.18 + g * 2.4) * lit, (0.66 + hot * 0.06 + g * 0.7) * lit, (0.6 - hot * 0.28) * lit); } // so o miolo quente passa de 1 e brilha
      this.smoke.setColorAt(i, tmpC);
    });
    // fogo: bola branca no clarao que sobe e vira o miolo do chapeu, ainda em brasa por dentro do anel
    for (let i = 0; i < NK.fire; i++) {
      const sd = (i * 0.618034) % 1, a = sd * 6.28 + i, ball = Math.max(0, 1 - tau / 2.2);
      let px, py, pz, r;
      if (i < 30) { // bola de fogo subindo com o topo da coluna
        const R = (22 + 48 * Math.min(1, tau / 0.4)) * (0.6 + sd * 0.5); r = R * (0.45 + 0.55 * ball) * (i < 30 ? 1 : 0);
        const rr = 26 * sd * (1 + tau * 0.3); px = Math.cos(a) * rr; pz = Math.sin(a) * rr; py = Math.min(H, 20 + tau * 160) * (0.85 + sd * 0.15);
      } else { // brasa dentro do tubo do chapeu, mais ao fundo que a fumaca
        const roll = sd * 6.28 + tau * 0.55, rr = Rc * 0.62 + Math.cos(roll) * Rt * 0.55; px = Math.cos(a) * rr; pz = Math.sin(a) * rr; py = H + Math.sin(roll) * Rt * 0.45; r = Rt * 0.5 * (0.6 + sd * 0.5);
      }
      r *= heat > 0 ? Math.min(1, heat * 1.8) * grow * fade : 0;
      m.compose(tmpV.set(this.x + px, this.y + py, this.z + pz), tmpQ.identity(), tmpW.setScalar(r));
      this.fire.setMatrixAt(i, m);
      this.fire.setColorAt(i, tmpC.setRGB(1, 0.75 + ball * 0.25, 0.35 + ball * 0.6));
    }
    // anel de condensacao: entre 0,6 e 4 s, sobe pela coluna abrindo e some
    const c = (tau - 0.6) / 3.4;
    for (let j = 0; j < 2; j++) {
      const k = c - j * 0.18, on = k > 0 && k < 1, R = (40 + 260 * k) * (1 - j * 0.25);
      m.compose(tmpV.set(this.x, this.y + H * (0.42 + j * 0.2), this.z), tmpQ.identity(), on ? tmpW.set(R, R * 0.35, R) : tmpW.setScalar(0));
      this.ring.setMatrixAt(j, m);
    }
    this.ring.material.opacity = 0.75 * Math.max(0, 1 - Math.max(0, c) * 1.1);
    this.fire.instanceMatrix.needsUpdate = this.smoke.instanceMatrix.needsUpdate = this.ring.instanceMatrix.needsUpdate = true;
    this.smoke.instanceColor.needsUpdate = this.fire.instanceColor.needsUpdate = true;
    if (fx && tau < 4 && Math.random() < dt * 40) { const a = rnd(0, 6.28), rr = rnd(0, Rc); FX.smoke(fx, this.x + Math.cos(a) * rr, this.y + H, this.z + Math.sin(a) * rr, 3, 0.4); }
  }
}

/** Predio de fachada em vaos (um vao = uma janela da textura), com lajes; usado pelo predio e pelo edificio. */
function facadeTower(S, s, o) {
  const { W, D, floors, FH, bay, mat, colors, roof } = o, g = S.g0;
  for (let f = 0; f < floors; f++) {
    const y = g + f * FH + FH / 2;
    for (let a = -W / 2 + bay / 2; a < W / 2; a += bay) for (const b of [-D / 2, D / 2]) S.box(mat, colors[(f + Math.round(a / bay) + 99) % colors.length], bay, FH, 0.6, a, y, b);
    for (let b = -D / 2 + bay / 2; b < D / 2; b += bay) for (const a of [-W / 2, W / 2]) S.box(mat, colors[(f + Math.round(b / bay) + 100) % colors.length], 0.6, FH, bay, a, y, b);
    // laje em duas metades (se parte no meio)
    for (const a of [-W / 4, W / 4]) S.box('plain', f === floors - 1 ? roof : C.concrete, W / 2, 0.4, D, a, g + (f + 1) * FH, 0);
  }
}

export class BigView {
  /** `ground(x, z)`: altura do chao no ponto (terreno). */
  constructor(track, parent, ground) {
    this.list = [];
    const sites = bigSites(track);
    const bigIconMat = makeStyleIconMaterial('big', 'demolish');
    this.signs = []; // placas de curva em trecho que fecha (render/streetkit.js)
    parent.traverse((o) => { if (o.userData.shut) this.signs.push(o); });
    for (const s of sites) {
      const st = track.def.id === 'fazenda' ? farmScene(s, track, ground, this.list) : new Structure(s, track, ground);
      parent.add(st.group);
      this.list.push(st);
      // Icone 3D vermelho de acao grande sobre a estrutura (ignora eventos automaticos da sorte)
      if (!s.auto && !s.far) {
        const icon = new THREE.Sprite(bigIconMat);
        icon.scale.setScalar(6.4);
        icon.renderOrder = 6;
        icon.visible = false;
        const overRoad = s.bridge || s.over;
        const pt = overRoad ? track.pointAt(s.s) : null;
        const ix = overRoad ? pt.x : s.x;
        const iz = overRoad ? pt.z : s.z;
        const iy = overRoad ? track.elevAt(s.s) + 10.5 : Math.max(s.y, ground(s.x, s.z)) + Math.min(s.tall, 24) + 5.5;
        icon.position.set(ix, iy, iz);
        icon.userData.baseY = iy;
        parent.add(icon);
        st.icon = icon;
      }
      // Farm 2.0: com a estrutura no chao, seta gigante na bifurcacao, acima da estrada fechada, apontando para o desvio (aparece so depois da queda; some no rebuild)
      if (s.br && !s.br.route) { // rota obrigatoria (Europa, Fazenda): o proprio mapa desenha a seta dela
        const a = branchArrow(track, s.br), m = routeArrow(a.x, arrowY(track, a, ground, 1.1), a.z, a.dx, a.dz, 1.1, a.ahead); // na boca do desvio (render/arrows.js)
        m.visible = false;
        parent.add(m);
        st.arrow = m;
      }
    }
  }
  start(i, elapsed = 0) { this.list[i]?.start(elapsed); }
  snapDown(i) { const st = this.list[i]; if (st && !st.down) st.snapDown(); }
  rebuild() { for (const st of this.list) st.reset(); }
  /** Avanca as demolicoes; devolve [{i, type, ...}] para o som. */
  update(dt, ctx) {
    let out = null;
    const now = performance.now() / 1000;
    const g = ctx?.game;
    const bigReady = new Set(), bigPrimary = new Set();
    if (g?.big && g.camera?.ready) {
      let anyCan = false;
      for (const c of g.cars) {
        if (!c.alive || (c.bar || 0) < BIG.cost) continue;
        anyCan = true;
        const best = g.big.bestSite(c, g);
        if (best) bigPrimary.add(best.i);
      }
      if (anyCan) {
        for (const s of g.big.visibleSites(g.camera)) bigReady.add(s.i);
      }
    }
    for (const o of this.signs) o.visible = !o.userData.shut.some((i) => this.list[i]?.down);
    for (const st of this.list) {
      if (st.icon) {
        const show = !st.down && bigReady.has(st.site.i);
        st.icon.visible = show;
        if (show) animateStyleIcon(st.icon, st.icon.userData.baseY, 6.4, now, { big: true, primary: bigPrimary.has(st.site.i) });
      }
      if (st.arrow) { st.arrow.visible = st.down; pulseArrow(st.arrow, now); }
      const ev = st.advance(dt, ctx);
      if (ev?.length) for (const e of ev) (out ||= []).push({ i: st.site.i, ...e });
    }
    return out;
  }
}
