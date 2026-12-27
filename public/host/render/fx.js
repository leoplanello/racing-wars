// Particulas compactas (um unico Points com shader) para fumaca, fogo, faiscas, explosoes.
import * as THREE from 'three';
import { smokeNoiseTexture, starburstTexture, scorchTextures } from './textures.js';

const MAX = 2400; // Plano 2.0: barris em cadeia e objetos que caem soltam mais fogo e fumaca
const CHUNKS = 260; // pedacos solidos (tijolo, chapa, tampa, caixote, jornal) de render/traps.js e dos barris
const rnd = (a, b) => a + Math.random() * (b - a);
const SKIDS = 700;
const VERT = `
attribute float size; attribute vec4 pcol; varying vec4 vCol; varying vec4 vPuff; uniform float uScale;
void main(){ vCol = pcol; float id = float(gl_VertexID) * 0.618034, a = fract(id) * 6.2832; vPuff = vec4(cos(a), sin(a), fract(id * 7.31), smoothstep(0.9, 3.5, size)); vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = clamp(size * uScale / max(0.5, -mv.z), 1.0, 256.0); gl_Position = projectionMatrix * mv; }`;
const FRAG = `
varying vec4 vCol; varying vec4 vPuff; uniform sampler2D uNoise;
// faisca pequena: disco macio; bolha grande de fumaca, poeira e fogo: borda roida por ruido, relevo e topo mais claro
void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard;
  vec2 q = vec2(d.x * vPuff.x - d.y * vPuff.y, d.x * vPuff.y + d.y * vPuff.x);
  float n = texture2D(uNoise, q * 0.55 + vPuff.z).r, k = vPuff.w;
  float a = smoothstep(0.5, mix(0.15, 0.2, k), r + k * (0.62 - n) * 0.42) * vCol.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb * mix(1.0, 0.62 + 0.62 * n - d.y * 0.5, k), a); }`;

export class FX {
  constructor(scene) {
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3);
    this.size = new Float32Array(MAX);
    this.col = new Float32Array(MAX * 4);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.geo.setAttribute('pcol', new THREE.BufferAttribute(this.col, 4));
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, uniforms: { uScale: { value: 10 }, uNoise: { value: smokeNoiseTexture() } } });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    this.points.visible = false;
    scene.add(this.points);
    this.scene = scene;
    this.flashes = [];
    this.beams = [];
    this.burstMat = new THREE.SpriteMaterial({ map: starburstTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.p = Array.from({ length: MAX }, () => ({ life: 0 }));
    this.next = 0;
    this.c0 = new THREE.Color();
    this.c1 = new THREE.Color();
    this.acc = 0;
    // luz de explosao (pooled) e marcas de queimado no chao
    this.light = new THREE.PointLight(0xffa040, 0, 60, 2);
    this.light.position.set(0, 3, 0);
    scene.add(this.light);
    this.lightT = 0;
    // queimado no chao: nucleo carbonizado de borda irregular, cinza, respingos radiais e brasa que apaga (4 desenhos)
    const sc = scorchTextures();
    this.scorchMat = new THREE.MeshStandardMaterial({ map: sc.map, emissiveMap: sc.glow, emissive: 0xffffff, emissiveIntensity: 0, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 });
    this.ground = null; // (x, z, y) => altura do chao, dada pela pagina: a marca acompanha a ladeira
    this.scorches = [];
    // marcas de pneu: faixas reaproveitadas em uma malha so (1 desenho); as mais antigas somem
    this.skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0b0a0a, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), SKIDS);
    this.skids.frustumCulled = false;
    this.skids.renderOrder = 1;
    this.skidN = 0;
    this.skidPrev = new Map();
    scene.add(this.skids);
    this.clearSkids();
    // Plano 2.0: pedacos solidos em dois lotes instanciados (caixa e disco), no scene (fora do Culler do mundo)
    const chunkMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.25 });
    this.chunkMeshes = [new THREE.BoxGeometry(1, 1, 1), new THREE.CylinderGeometry(0.5, 0.5, 1, 14)].map((g) => {
      const m = new THREE.InstancedMesh(g, chunkMat, CHUNKS);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false; m.castShadow = true;
      const z = new THREE.Matrix4().makeScale(0, 0, 0), c = new THREE.Color(1, 1, 1);
      for (let i = 0; i < CHUNKS; i++) { m.setMatrixAt(i, z); m.setColorAt(i, c); }
      m.count = 0; m.visible = false;
      scene.add(m);
      return m;
    });
    this.chunks = [[], []].map(() => Array.from({ length: CHUNKS }, () => ({ life: 0 })));
    this.chunkNext = [0, 0];
    this.burns = [];
    this.tmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), s: new THREE.Vector3(), c: new THREE.Color() };
    FX.current = this; // render/traps.js usa a instancia da pagina (TV ou celular)
  }

  /**
   * Pedaco solido que voa, gira, quica e some: `disc` = tampa/botijao (cilindro), senao caixa. `trail` 'fire' ou 'smoke'
   * solta particulas enquanto voa; `g` e `drag` deixam papel e lona planando.
   */
  chunk(o) {
    const k = o.disc ? 1 : 0, slot = this.chunkNext[k], p = this.chunks[k][slot];
    this.chunkNext[k] = (slot + 1) % CHUNKS;
    p.life = p.max = o.life ?? rnd(2.2, 3.4);
    p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.rx = rnd(0, 6); p.ry = rnd(0, 6); p.rz = rnd(0, 6);
    const w = o.spin ?? 12;
    p.wx = rnd(-w, w); p.wy = rnd(-w, w); p.wz = rnd(-w, w);
    p.sx = o.sx; p.sy = o.sy; p.sz = o.sz; p.gy = o.gy ?? 0; p.g = o.g ?? 28; p.drag = o.drag ?? 0.2;
    p.trail = o.trail || null; p.tt = 0;
    this.chunkMeshes[k].setColorAt(slot, this.tmp.c.setHex(o.color));
    this.chunkMeshes[k].instanceColor.needsUpdate = true;
    this.chunkMeshes[k].visible = true;
    if (slot >= this.chunkMeshes[k].count) this.chunkMeshes[k].count = slot + 1;
  }

  /** Fogo que continua queimando num ponto por `dur` s (devolve o foco; `stop(b)` apaga antes). */
  burn(x, z, y0 = 0, dur = 6, r = 0.8, rate = 18) {
    const b = { x, z, y: y0, t: 0, dur, r, rate };
    this.burns.push(b);
    if (this.burns.length > 24) this.burns.shift();
    return b;
  }
  stop(b) { if (b) b.t = b.dur; }

  /** Fio de alta tensao arrebentando: estalo azul-branco e gotas de metal laranja que caem. */
  wireSparks(x, z, y, n = 18) {
    this.flash(x, z, 0.45, y, 0xbfe0ff);
    this.emit({ x, z, y, life: 0.12, s0: 5, s1: 2, c0: [0.85, 0.95, 1], a0: 1, a1: 0 }); // clarao do arco
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, s = 3 + Math.random() * 10, blue = i % 3 === 0;
      this.emit({ x, z, y, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 1 + Math.random() * 7, g: 30, life: 0.35 + Math.random() * 0.55, s0: blue ? 1.9 : 1.3, s1: 0.3, c0: blue ? [0.85, 0.95, 1] : [1, 0.92, 0.55], c1: blue ? [0.3, 0.6, 1] : [1, 0.4, 0.05], a0: 1, a1: 0.2 });
    }
  }

  /** Tijolos e reboco caindo de uma parede (dx,dz = para onde ela tomba). */
  bricks(x, z, y, dx, dz, n = 14, gy = 0, sp = 6) {
    const pal = [0xa4553a, 0x8f4630, 0xb86a4c, 0xc9c1b3, 0x9a8f80];
    for (let i = 0; i < n; i++) {
      const s = rnd(0.3, 1) * sp;
      this.chunk({ x: x + rnd(-1.5, 1.5), y: y + rnd(-0.5, 0.5), z: z + rnd(-1.5, 1.5), vx: dx * s + rnd(-3, 3), vy: rnd(0, 5), vz: dz * s + rnd(-3, 3),
        sx: rnd(0.45, 0.6), sy: rnd(0.22, 0.28), sz: rnd(0.25, 0.32), color: pal[i % pal.length], gy, life: rnd(3, 5), spin: 9 });
    }
  }

  /**
   * Barril que explode (Plano 2.0): bola de fogo em cogumelo, tampas e chapas voando alto com rastro, aros, cacos em
   * brasa, a mancha de combustivel queimando no chao e a coluna de fumaca preta que fica.
   */
  barrelBlast(x, z, y0 = 0) {
    const d = Math.max(0.45, 1 / (1 + (this.burstLoad || 0) * 0.3));
    for (let i = 0; i < 26 * d; i++) { // cogumelo: coluna que sobe e abre em cima
      const a = Math.random() * 6.283, s = Math.random() * 3;
      this.emit({ x: x + Math.cos(a) * 0.6, z: z + Math.sin(a) * 0.6, y: y0 + 1 + Math.random() * 2, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 14 + Math.random() * 12, g: 9, life: 0.7 + Math.random() * 0.5, s0: 3.5, s1: 8, c0: [1, 0.85, 0.35], c1: [0.75, 0.16, 0.03], a0: 1, a1: 0, drag: 2.2 });
    }
    for (let i = 0; i < 2; i++) this.chunk({ disc: true, x, y: y0 + 1.6, z, vx: rnd(-6, 6), vy: rnd(20, 30), vz: rnd(-6, 6), sx: 0.85, sy: 0.07, sz: 0.85, color: 0x8c1d16, gy: y0, life: rnd(4, 5), spin: 16, trail: 'smoke' });
    const plates = [0xc0281f, 0xa8231b, 0xd8402e, 0x3a2a26];
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * 6.283, s = rnd(8, 18);
      this.chunk({ x: x + Math.cos(a) * 0.4, y: y0 + rnd(0.5, 1.6), z: z + Math.sin(a) * 0.4, vx: Math.cos(a) * s, vy: rnd(7, 16), vz: Math.sin(a) * s,
        sx: rnd(0.5, 0.8), sy: rnd(0.6, 1), sz: 0.05, color: plates[i % 4], gy: y0, life: rnd(3, 4.5), spin: 18, trail: i < 3 ? 'fire' : null });
    }
    for (let i = 0; i < 6; i++) { // cacos em brasa que caem acesos
      const a = Math.random() * 6.283, s = rnd(5, 14);
      this.chunk({ x, y: y0 + 1, z, vx: Math.cos(a) * s, vy: rnd(10, 20), vz: Math.sin(a) * s, sx: 0.18, sy: 0.18, sz: 0.18, color: 0xff7a20, gy: y0, life: rnd(1.4, 2.2), trail: 'fire' });
    }
    this.burn(x, z, y0, 7, 1.3, 26 * d); // combustivel derramado queimando
    for (let i = 0; i < 10 * d; i++) this.emit({ x: x + rnd(-1, 1), z: z + rnd(-1, 1), y: y0 + 2, vx: rnd(-1, 1), vz: rnd(-1, 1), vy: 6 + Math.random() * 5, life: 2.6 + Math.random() * 1.5, s0: 4, s1: 13, c0: [0.12, 0.11, 0.11], a0: 0.8, a1: 0, drag: 0.8 });
  }

  clearSkids() {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < SKIDS; i++) this.skids.setMatrixAt(i, zero);
    this.skids.count = 0;
    this.skids.visible = false;
    this.skidN = 0;
    this.skidCount = 0;
    this.skids.instanceMatrix.needsUpdate = true;
    this.skidPrev.clear();
  }

  /** Marca do pneu `key` ate (x, y, z); `on` falso levanta o pneu (a proxima marca comeca do zero). */
  skid(key, on, x, y, z, w = 0.42) {
    const p = this.skidPrev.get(key);
    if (!on) { if (p) this.skidPrev.delete(key); return; }
    if (!p) { this.skidPrev.set(key, { x, y, z }); return; }
    const d = Math.hypot(x - p.x, y - p.y, z - p.z);
    if (d < 0.9) return;
    if (d < 6) { // salto maior que isso = teleporte ou respawn
      const { fx: f, sd, up, m } = this.skidTmp || (this.skidTmp = { fx: new THREE.Vector3(), sd: new THREE.Vector3(), up: new THREE.Vector3(), m: new THREE.Matrix4() });
      f.set((x - p.x) / d, (y - p.y) / d, (z - p.z) / d);
      sd.set(-f.z, 0, f.x).normalize();
      up.crossVectors(sd, f).normalize();
      m.makeBasis(f.multiplyScalar(d), up, sd.multiplyScalar(w)).setPosition((x + p.x) / 2, (y + p.y) / 2 + 0.05, (z + p.z) / 2);
      this.skids.setMatrixAt(this.skidN, m);
      this.skidN = (this.skidN + 1) % SKIDS;
      this.skidCount = Math.min(SKIDS, (this.skidCount || 0) + 1);
      this.skids.count = this.skidCount;
      this.skids.visible = true;
      this.skids.instanceMatrix.needsUpdate = true;
    }
    p.x = x; p.y = y; p.z = z;
  }

  /** Remove marcas de queimado (novo round). */
  clearScorch() { this.clearSkids(); for (const m of this.scorches) this.dropScorch(m); this.scorches.length = 0; }
  scorch(x, z, r = 4, y = 0.06) {
    const G = 6, h0 = this.ground ? this.ground(x, z, y) : y;
    if (Math.abs(h0 - y) > 3) return; // explodiu no ar ou sobre um telhado: nada a queimar no chao
    const v = Math.floor(Math.random() * 4), a = Math.random() * 6.283, half = r * 1.75, pos = [], uv = [], idx = [];
    for (let i = 0; i <= G; i++) for (let j = 0; j <= G; j++) {
      const u = i / G, w = j / G, dx = (u - 0.5) * 2 * half, dz = (w - 0.5) * 2 * half, px = x + dx * Math.cos(a) - dz * Math.sin(a), pz = z + dx * Math.sin(a) + dz * Math.cos(a);
      const g = this.ground ? this.ground(px, pz, y) : y;
      pos.push(px, (Math.abs(g - h0) < half * 0.7 ? g : h0) + 0.07, pz); uv.push((u * 0.98 + 0.01 + (v & 1)) / 2, (w * 0.98 + 0.01 + (v >> 1)) / 2);
      if (i < G && j < G) { const k = i * (G + 1) + j; idx.push(k, k + 1, k + G + 1, k + 1, k + G + 2, k + G + 1); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, this.scorchMat.clone());
    m.receiveShadow = true; m.userData.t = 0;
    this.scene.add(m);
    this.scorches.push(m);
    if (this.scorches.length > 14) this.dropScorch(this.scorches.shift());
  }
  dropScorch(m) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }

  /** Lascas de madeira e poeira empurradas na direcao do impacto (cerca quebrando). */
  woodChips(x, z, dx, dz, speed = 12, y = 1) {
    for (let i = 0; i < 18; i++) {
      const s = (0.4 + Math.random()) * speed;
      this.emit({ x, z, y: y + Math.random(), vx: dx * s + (Math.random() - 0.5) * 8, vz: dz * s + (Math.random() - 0.5) * 8, vy: 2 + Math.random() * 7, g: 22, life: 0.5 + Math.random() * 0.5, s0: 0.5, s1: 0.2, c0: [0.85, 0.7, 0.45], a0: 1, a1: 0.3 });
    }
    for (let i = 0; i < 8; i++) this.emit({ x, z, y: y * 0.5, vx: dx * speed * 0.3 + (Math.random() - 0.5) * 3, vz: dz * speed * 0.3 + (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2, life: 0.8, s0: 1.6, s1: 4.4, c0: [0.72, 0.64, 0.5], a0: 0.5, a1: 0, drag: 2.2 });
  }
  /** Folhas e galhos soltos por uma arvore atingida; `rock` solta lascas de pedra. */
  leaves(x, z, strength = 0.5, rock = false, y0 = 0) {
    const n = Math.round(8 + 14 * strength);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, s = 2 + Math.random() * 7 * (0.5 + strength);
      const c = rock ? [0.62, 0.58, 0.52] : Math.random() < 0.5 ? [0.35, 0.72, 0.25] : [0.55, 0.82, 0.3];
      this.emit({ x, z, y: y0 + (rock ? 1 : 3 + Math.random() * 3), vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rock ? 3 + Math.random() * 6 : 1 + Math.random() * 3, g: rock ? 24 : 5, life: rock ? 0.7 : 1 + Math.random() * 0.9, s0: rock ? 0.6 : 0.9, s1: rock ? 0.2 : 0.5, c0: c, a0: 1, a1: 0.2, drag: rock ? 0.6 : 2 });
    }
  }
  /** Arco eletrico (whomp): faiscas azuis em arco em volta do carro. */
  arcs(x, z, n = 16, y0 = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, r = Math.random() * 1.8;
      this.emit({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, y: y0 + 0.8 + Math.random() * 2, vx: Math.cos(a) * 9, vz: Math.sin(a) * 9, vy: 3 + Math.random() * 7, g: 16, life: 0.25 + Math.random() * 0.3, s0: 0.9, s1: 0.2, c0: [0.7, 0.9, 1], c1: [0.25, 0.55, 1], a0: 1, a1: 0 });
    }
  }

  emit(o) {
    const p = this.p[this.next];
    this.next = (this.next + 1) % MAX;
    p.life = p.max = o.life;
    p.x = o.x; p.y = o.y ?? 0.6; p.z = o.z;
    p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.g = o.g || 0; p.drag = o.drag ?? 1;
    p.s0 = o.s0; p.s1 = o.s1 ?? o.s0;
    p.r0 = o.c0[0]; p.g0 = o.c0[1]; p.b0 = o.c0[2];
    const c1 = o.c1 || o.c0;
    p.r1 = c1[0]; p.g1 = c1[1]; p.b1 = c1[2];
    p.a0 = o.a0 ?? 1; p.a1 = o.a1 ?? 0;
  }

  smoke(x, z, intensity = 1, y0 = 0) {
    this.emit({ x, z, y: y0 + 0.8, vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2, vy: 1.5, life: 0.7 * intensity + 0.2, s0: 1.4, s1: 4.2, c0: [0.75, 0.75, 0.78], a0: 0.5, a1: 0, drag: 2 });
  }
  dust(x, z, color = [0.7, 0.6, 0.45], y0 = 0) {
    this.emit({ x, z, y: y0 + 0.5, vx: (Math.random() - 0.5) * 4, vz: (Math.random() - 0.5) * 4, vy: 1, life: 0.6, s0: 1.2, s1: 3.6, c0: color, a0: 0.55, a1: 0, drag: 2.5 });
  }
  fire(x, z, dx, dz, y0 = 0) {
    this.emit({ x, z, y: y0 + 1.1, vx: dx * -8 + (Math.random() - 0.5) * 3, vz: dz * -8 + (Math.random() - 0.5) * 3, vy: 0.5, life: 0.35, s0: 2.2, s1: 0.4, c0: [1, 0.85, 0.2], c1: [1, 0.25, 0.05], a0: 0.95, a1: 0 });
  }
  sparks(x, z, n = 8, nx = 0, nz = 0, y0 = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, s = 6 + Math.random() * 14;
      this.emit({ x, z, y: y0 + 1.2, vx: Math.cos(a) * s + nx * 4, vz: Math.sin(a) * s + nz * 4, vy: 3 + Math.random() * 6, g: 26, life: 0.35 + Math.random() * 0.3, s0: 0.8, s1: 0.2, c0: [1, 0.95, 0.5], c1: [1, 0.5, 0.1], a0: 1, a1: 0.2 });
    }
  }
  /** Clarao com raios de luz e anel de choque. */
  flash(x, z, big = 1, y = 1.6, tint = 0xffffff) {
    const spr = new THREE.Sprite(this.burstMat.clone());
    spr.material.color.setHex(tint);
    spr.position.set(x, y, z);
    spr.material.rotation = Math.random() * 6.28;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: tint === 0xffffff ? 0xbfe6ff : tint, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.set(x, 0.5, z);
    this.scene.add(spr, ring);
    this.flashes.push({ spr, ring, t: 0, big });
  }

  explosion(x, z, big = 1, y0 = 0) {
    this.flash(x, z, big, y0 + 1.6);
    this.flash(x, z, big * 0.6, y0 + 3.2, 0xffc060);
    this.lightT = 0.45;
    this.light.position.set(x, y0 + 4, z);
    this.scorch(x, z, 3.2 * big, y0 + 0.06);
    // Evita sobrepor centenas de partículas translúcidas nas colisões
    // em cadeia. Preserva o clarão, o raio e a duração de cada explosão.
    const density = Math.max(0.4, 1 / (1 + (this.burstLoad || 0) * 0.35));
    this.burstLoad = (this.burstLoad || 0) + 1;
    // bola de fogo: sobe e se espalha
    for (let i = 0; i < 34 * big * density; i++) {
      const a = Math.random() * 6.283, s = (1 + Math.random() * 9) * big;
      this.emit({ x, z, y: y0 + 0.8 + Math.random() * 2, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 3 + Math.random() * 12, g: 6, life: 0.45 + Math.random() * 0.6, s0: 3 * big, s1: 7 * big, c0: [1, 0.9, 0.35], c1: [0.9, 0.2, 0.04], a0: 1, a1: 0, drag: 1.6 });
    }
    // coluna de fumaca escura que sobe devagar
    for (let i = 0; i < 22 * big * density; i++) {
      const a = Math.random() * 6.283, s = Math.random() * 3;
      this.emit({ x: x + Math.cos(a) * 0.8, z: z + Math.sin(a) * 0.8, y: y0 + 1.5 + Math.random() * 2, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 5 + Math.random() * 8, life: 1.6 + Math.random() * 1.4, s0: 3, s1: 10, c0: [0.2, 0.2, 0.22], a0: 0.75, a1: 0, drag: 0.9 });
    }
    // anel de poeira da onda de choque
    const ringCount = Math.round(24 * density);
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * 6.283;
      this.emit({ x, z, y: y0 + 0.4, vx: Math.cos(a) * 20 * big, vz: Math.sin(a) * 20 * big, vy: 0.5, life: 0.6, s0: 2, s1: 5, c0: [0.8, 0.72, 0.6], a0: 0.45, a1: 0, drag: 3 });
    }
    this.sparks(x, z, 22, 0, 0, y0);
  }
  /**
   * 1.1.2: anel da onda de choque no chao, do tamanho exato da area que mata (BLAST): abre em 0,3 s ate r e some em 0,5 s.
   */
  shockRing(x, z, r, y0 = 0) {
    if (!this.ringGeo) {
      this.ringGeo = new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2);
      this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -8 });
      this.rings = [];
    }
    const m = new THREE.Mesh(this.ringGeo, this.ringMat.clone());
    m.position.set(x, y0 + 0.25, z);
    m.renderOrder = 9;
    this.scene.add(m);
    this.rings.push({ m, r, t: 0 });
  }
  /** Impacto do gelo: anel de geada, nevoa branca e cristais subindo. */
  frost(x, z, y0 = 0, r = 9) {
    this.flash(x, z, 1.1, y0 + 1.5, 0x9fe6ff);
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * 6.283, s = Math.random() * r * 1.4;
      this.emit({ x, z, y: y0 + 0.5, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 2 + Math.random() * 6, g: 4, life: 0.8 + Math.random() * 0.8, s0: 2.4, s1: 6, c0: [0.85, 0.95, 1], c1: [0.55, 0.8, 1], a0: 0.7, a1: 0, drag: 2 });
    }
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.283, s = 4 + Math.random() * 12;
      this.emit({ x, z, y: y0 + 1, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 5 + Math.random() * 9, g: 26, life: 0.5 + Math.random() * 0.5, s0: 0.9, s1: 0.3, c0: [0.9, 0.98, 1], c1: [0.5, 0.8, 1], a0: 1, a1: 0.2 });
    }
  }
  /** Faiscas de gelo atras do morteiro. */
  iceTrail(x, z, y) {
    this.emit({ x: x + (Math.random() - 0.5), z: z + (Math.random() - 0.5), y, vx: (Math.random() - 0.5) * 3, vz: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 3, g: 6, life: 0.5, s0: 1.2, s1: 0.2, c0: [0.85, 0.97, 1], c1: [0.4, 0.75, 1], a0: 0.9, a1: 0 });
  }
  /** Agua do gelo derretendo: gotas e poca atras do cubo deslizando (so visual). */
  meltWater(x, z, y, vx, vz) {
    const a = Math.random() * 6.283, r = 0.8 + Math.random() * 1.8;
    this.emit({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, y: y + 0.3 + Math.random() * 0.6, vx: vx * 0.25 + Math.cos(a) * 1.5, vz: vz * 0.25 + Math.sin(a) * 1.5, vy: 1 + Math.random() * 2.5, g: 22, life: 0.45 + Math.random() * 0.3, s0: 0.9, s1: 0.5, c0: [0.6, 0.85, 1], c1: [0.35, 0.7, 1], a0: 0.85, a1: 0.1 });
    if (Math.random() < 0.35) this.emit({ x: x - vx * 0.04, z: z - vz * 0.04, y: y + 0.12, vx: 0, vz: 0, vy: 0, g: 0, life: 0.9, s0: 2.2, s1: 3.2, c0: [0.55, 0.8, 1], a0: 0.4, a1: 0, drag: 2 });
  }
  /** Vacuo: fiapos de ar claros que escorrem pelas laterais do carro (k = 0..1, forca do vacuo). */
  draftWind(c, k) {
    const hx = Math.cos(c.h), hz = Math.sin(c.h), side = Math.random() < 0.5 ? -1 : 1;
    const ox = -hz * side * (1.3 + Math.random() * 0.4), oz = hx * side * (1.3 + Math.random() * 0.4);
    const f = 1.8 + Math.random() * 1.2;
    this.emit({ x: c.x + hx * f + ox, z: c.z + hz * f + oz, y: (c.y || 0) + 0.7 + Math.random() * 0.8,
      vx: c.vx * 0.35, vz: c.vz * 0.35, vy: 0, life: 0.22 + Math.random() * 0.12, s0: 0.5, s1: 0.15,
      c0: [0.92, 0.96, 1], a0: 0.35 + 0.35 * k, a1: 0, drag: 0.5 });
  }
  splash(x, z) {
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * 6.283, s = 2 + Math.random() * 6;
      this.emit({ x, z, y: 0.5, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 8 + Math.random() * 8, g: 30, life: 0.9, s0: 1.4, s1: 0.8, c0: [0.85, 0.95, 1], a0: 0.9, a1: 0 });
    }
  }

  /** Feixe do laser: nucleo branco fino e halo magenta largo entre dois pontos, com centelhas ao longo dele. */
  beam(x0, y0, z0, x1, y1, z1, life = 0.4, tracer = false) { // tracer: rastro fino amarelo de bala (cowboys)
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1);
    const len = Math.max(0.01, a.distanceTo(b));
    const dir = b.clone().sub(a).divideScalar(len);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false };
    const grp = new THREE.Group();
    const layers = (tracer ? [[0.06, 0xfff4c0, 1], [0.16, 0xffb030, 0.5]] : [[0.12, 0xffffff, 1], [0.35, 0xff6ae8, 0.8], [0.9, 0xb020ff, 0.35]]).map(([r, color, op]) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10, 1, true).translate(0, len / 2, 0), new THREE.MeshBasicMaterial({ color, opacity: op, ...add }));
      m.userData.op = op;
      grp.add(m);
      return m;
    });
    grp.position.copy(a);
    grp.quaternion.copy(q);
    this.scene.add(grp);
    this.beams.push({ grp, layers, t: 0, life });
    for (let i = 0; i < (tracer ? 0 : 40); i++) {
      const k = Math.random();
      this.emit({ x: x0 + (x1 - x0) * k, z: z0 + (z1 - z0) * k, y: y0 + (y1 - y0) * k, vx: (Math.random() - 0.5) * 4, vz: (Math.random() - 0.5) * 4, vy: 1 + Math.random() * 3, g: 3, life: 0.3 + Math.random() * 0.4, s0: 0.9, s1: 0.1, c0: [1, 0.75, 1], c1: [0.7, 0.2, 1], a0: 1, a1: 0 });
    }
    this.flash(x0, z0, 0.45, y0, 0xff5ae0);
    this.flash(x1, z1, 0.6, y1, 0xff5ae0);
  }
  /** Troca de lugar (laser): coluna de energia magenta subindo de onde o carro sumiu e onde apareceu. */
  warp(x, z, y0 = 0) {
    this.flash(x, z, 0.9, y0 + 1.6, 0xd65cff);
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * 6.283, r = 1 + Math.random() * 2.2;
      this.emit({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, y: y0 + 0.3 + Math.random() * 1.5, vx: -Math.sin(a) * 4, vz: Math.cos(a) * 4, vy: 5 + Math.random() * 9, g: -2, life: 0.5 + Math.random() * 0.5, s0: 1.1, s1: 0.2, c0: [1, 0.8, 1], c1: [0.55, 0.15, 1], a0: 1, a1: 0, drag: 1.5 });
    }
  }
  /** Garra: tranco de metal (faiscas brancas) no ponto onde ela agarrou ou largou. */
  clang(x, z, y0 = 0) {
    this.flash(x, z, 0.4, y0 + 1.6, 0xfff1c0);
    this.sparks(x, z, 14, 0, 0, y0 + 0.4);
  }

  updateChunks(dt) {
    const { m, q, e, v, s } = this.tmp;
    for (let k = 0; k < 2; k++) {
      const list = this.chunks[k], mesh = this.chunkMeshes[k];
      let dirty = false, hi = 0;
      for (let i = 0; i < CHUNKS; i++) {
        const p = list[i];
        if (p.life <= 0) {
          if (p.drawn) { m.makeScale(0, 0, 0); mesh.setMatrixAt(i, m); p.drawn = false; dirty = true; }
          continue;
        }
        hi = i + 1;
        p.life -= dt;
        const f = Math.exp(-p.drag * dt);
        p.vx *= f; p.vz *= f; p.vy = p.vy * (p.drag > 1 ? f : 1) - p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
        const floor = p.gy + Math.min(p.sx, p.sy, p.sz) * 0.5;
        if (p.y < floor) {
          p.y = floor;
          p.vy = p.vy < -2 ? -p.vy * 0.3 : 0;
          const fr = Math.exp(-6 * dt);
          p.vx *= fr; p.vz *= fr; p.wx *= 0.8; p.wy *= 0.85; p.wz *= 0.8;
          if (p.vy === 0) { const fl = (a) => a + (Math.round(a / Math.PI) * Math.PI - a) * Math.min(1, dt * 10); p.rx = fl(p.rx); p.rz = fl(p.rz); }
        }
        if (p.trail && p.y > floor + 0.2 && (p.tt -= dt) <= 0) {
          p.tt = 0.035;
          if (p.trail === 'fire') this.emit({ x: p.x, z: p.z, y: p.y, vx: 0, vz: 0, vy: 0.5, life: 0.3, s0: 1.3, s1: 0.3, c0: [1, 0.8, 0.3], c1: [0.9, 0.2, 0.03], a0: 0.95, a1: 0 });
          else this.emit({ x: p.x, z: p.z, y: p.y, vx: 0, vz: 0, vy: 0.6, life: 0.9, s0: 0.9, s1: 2.6, c0: [0.3, 0.29, 0.28], a0: 0.55, a1: 0, drag: 1.5 });
        }
        const fade = Math.min(1, p.life / 0.4);
        e.set(p.rx, p.ry, p.rz); q.setFromEuler(e);
        m.compose(v.set(p.x, p.y, p.z), q, s.set(p.sx * fade, p.sy * fade, p.sz * fade));
        mesh.setMatrixAt(i, m);
        p.drawn = true; dirty = true;
      }
      mesh.count = hi;
      mesh.visible = hi > 0;
      if (dirty && hi > 0) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** scale = altura do buffer em px / (2 * tan(fov/2)); o tamanho do ponto diminui com a distancia. */
  /** Cria um de cada efeito (para compilar os shaders na carga da pista); `unwarm` apaga tudo em seguida. */
  warm() {
    const ground = this.ground; this.ground = null;
    this.flash(0, 0); this.explosion(0, 0); this.frost(0, 0); this.splash(0, 0);
    this.beam(0, 1, 0, 5, 1, 5); this.beam(0, 1, 0, 5, 1, 5, 0.1, true); this.warp(0, 0); this.clang(0, 0);
    this.scorch(0, 0); this.smoke(0, 0); this.sparks(0, 0); this.shockRing(0, 0, 7);
    this.barrelBlast(0, 0); this.wireSparks(0, 0, 1); this.bricks(0, 0, 1, 1, 0, 2); this.chunk({ disc: true, x: 0, y: 1, z: 0, sx: 1, sy: 1, sz: 1, color: 0xffffff });
    // sombra de malha avulsa com recorte (cerca, tela): so nasce quando algo cai
    this.cut = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: this.burstMat.map, alphaTest: 0.5 }));
    this.cut.castShadow = true; this.scene.add(this.cut);
    this.ground = ground;
  }
  unwarm() {
    this.scene.remove(this.cut); this.cut.geometry.dispose(); this.cut.material.dispose();
    this.burstLoad = 0;
    this.burns.length = 0;
    for (const list of this.chunks) for (const p of list) p.life = 0;
    this.update(60, 1);
    this.clearScorch?.();
  }
  update(dt, scale) {
    for (const m of this.scorches) if (m.userData.t < 9) { const t = (m.userData.t += dt); m.material.emissiveIntensity = 2.2 * Math.max(0, 1 - t / 9) ** 2 * (0.85 + 0.15 * Math.sin(t * 7)); } // brasa apagando
    this.updateChunks(dt);
    for (let i = this.burns.length - 1; i >= 0; i--) {
      const b = this.burns[i];
      b.t += dt;
      if (b.t >= b.dur) { this.burns.splice(i, 1); continue; }
      const k = 1 - b.t / b.dur, n = b.rate * k * dt;
      for (let j = 0; j < Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); j++) {
        const a = Math.random() * 6.283, r = Math.random() * b.r;
        this.emit({ x: b.x + Math.cos(a) * r, z: b.z + Math.sin(a) * r, y: b.y + 0.3, vx: rnd(-0.6, 0.6), vz: rnd(-0.6, 0.6), vy: 2.5 + Math.random() * 2.5, life: 0.4 + Math.random() * 0.35, s0: 1.6 + b.r, s1: 0.4, c0: [1, 0.82, 0.3], c1: [0.95, 0.25, 0.04], a0: 0.95, a1: 0, drag: 1 });
      }
      if (Math.random() < dt * 5 * k) this.emit({ x: b.x, z: b.z, y: b.y + 2, vx: rnd(-0.8, 0.8), vz: rnd(-0.8, 0.8), vy: 3 + Math.random() * 2, life: 2.2, s0: 2.5, s1: 8, c0: [0.16, 0.15, 0.15], a0: 0.6, a1: 0, drag: 0.7 });
    }
    if (this.rings) for (let i = this.rings.length - 1; i >= 0; i--) {
      const g = this.rings[i];
      g.t += dt;
      if (g.t >= 0.8) { this.scene.remove(g.m); g.m.material.dispose(); this.rings.splice(i, 1); continue; }
      const k = Math.min(1, g.t / 0.3);
      g.m.scale.setScalar(g.r * (1 - (1 - k) ** 3));
      g.m.material.opacity = g.t < 0.3 ? 0.85 : 0.85 * (1 - (g.t - 0.3) / 0.5);
    }
    if (this.burstLoad) this.burstLoad = Math.max(0, this.burstLoad - dt * 5);
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const fl = this.flashes[i];
      fl.t += dt;
      const k = fl.t / 0.45;
      if (k >= 1) {
        this.scene.remove(fl.spr, fl.ring);
        fl.spr.material.dispose(); fl.ring.geometry.dispose(); fl.ring.material.dispose();
        this.flashes.splice(i, 1);
        continue;
      }
      fl.spr.scale.setScalar((9 + 16 * Math.sqrt(k)) * fl.big);
      fl.spr.material.opacity = 1 - k * k;
      fl.ring.scale.setScalar(2 + 14 * k * fl.big);
      fl.ring.material.opacity = 0.9 * (1 - k);
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const bm = this.beams[i];
      bm.t += dt;
      const k = bm.t / bm.life;
      if (k >= 1) {
        this.scene.remove(bm.grp);
        for (const l of bm.layers) { l.geometry.dispose(); l.material.dispose(); }
        this.beams.splice(i, 1);
        continue;
      }
      const w = (1 - k) * (0.85 + Math.random() * 0.3);
      for (const l of bm.layers) { l.material.opacity = l.userData.op * (1 - k * k); l.scale.set(w + 0.15, 1, w + 0.15); }
    }
    this.mat.uniforms.uScale.value = scale;
    if (this.lightT > 0) { this.lightT -= dt; this.light.intensity = Math.max(0, this.lightT / 0.45) * 900; } else this.light.intensity = 0;
    const pos = this.pos, size = this.size, col = this.col;
    let moved = false, hi = 0;
    for (let i = 0; i < MAX; i++) {
      const p = this.p[i];
      if (p.life <= 0) {
        if (size[i]) { size[i] = 0; moved = true; }
        continue;
      }
      hi = i + 1;
      p.life -= dt; moved = true;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vz *= k;
      p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.1) { p.y = 0.1; p.vy = Math.abs(p.vy) * 0.3; }
      const t = 1 - Math.max(0, p.life) / p.max;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      size[i] = p.s0 + (p.s1 - p.s0) * t;
      col[i * 4] = p.r0 + (p.r1 - p.r0) * t;
      col[i * 4 + 1] = p.g0 + (p.g1 - p.g0) * t;
      col[i * 4 + 2] = p.b0 + (p.b1 - p.b0) * t;
      col[i * 4 + 3] = p.a0 + (p.a1 - p.a0) * t;
    }
    this.geo.setDrawRange(0, hi);
    this.points.visible = hi > 0;
    if (!moved) return;
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.size.needsUpdate = true;
    this.geo.attributes.pcol.needsUpdate = true;
  }
}
