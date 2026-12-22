// Geleira (theme.kind 'snow'): tudo que e especifico da neve, chamado por ramos pequenos em world.js e details.js.
// Texturas em canvas (neve compactada com sulcos, gelo liso, lago congelado, detalhe de neve com brilho), mapa de ambiente
// de ceu frio (reflexo no gelo), recoloracao do terreno (neve, rocha exposta, gelo azul da geleira, fendas), lago e rio
// congelados, pinheiros com neve, pedras com capa de gelo, montes de neve, balizas de estrada, cabanas de pesca no gelo,
// seracs na geleira e boneco de neve na largada. Tudo procedural.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '/sim/rng.js';
import { tileInstances } from './tiles.js';
import { SURF } from '/sim/track.js';

const NL = String.fromCharCode(10);
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1))); return t * t * (3 - 2 * t); };
const hash = (ix, iz) => {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const vnoise = (x, z) => {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

// ---------------------------------------------------------------- texturas
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function toTex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
const memo = (fn) => { let v; return () => v || (v = fn()); };
/** Desenha `draw(g, rng)` 9 vezes deslocado de +-S (mesma semente): o que passa da borda volta do outro lado (textura sem costura). */
function seamless(S, seed, draw) {
  const [c, g] = canvas(S, S);
  for (const dx of [0, -S, S]) for (const dy of [0, -S, S]) { g.save(); g.translate(dx, dy); draw(g, makeRng(seed)); g.restore(); } // o fundo da 1a passada (0,0) nao cobre as outras
  return c;
}

/** Neve compactada da estrada: branco-azulado, granulado e sulcos de pneu (no sentido da pista, eixo v; periodica). */
export const snowRoadTexture = memo(() => {
  const S = 512;
  return toTex(seamless(S, 911, (g, rng) => {
    g.fillStyle = '#e4eaf1'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1400; i++) { // manchas suaves (neve mais fofa / mais batida)
      const v = 205 + rng() * 50;
      g.fillStyle = `rgba(${v - 6},${v - 2},${v + 4},${0.1 + rng() * 0.15})`;
      g.beginPath(); g.ellipse(rng() * S, rng() * S, 4 + rng() * 26, 3 + rng() * 14, rng() * 3.14, 0, 7); g.fill();
    }
    // sulcos de pneu: faixas mais escuras e lisas, com ondulacao periodica no comprimento
    for (const u of [0.13, 0.37, 0.63, 0.87]) {
      for (let pass = 0; pass < 3; pass++) {
        g.strokeStyle = pass === 0 ? 'rgba(150,162,180,.35)' : pass === 1 ? 'rgba(178,190,206,.35)' : 'rgba(250,252,255,.25)';
        g.lineWidth = pass === 0 ? 26 : pass === 1 ? 16 : 3;
        g.beginPath();
        for (let y = 0; y <= S; y += 8) {
          const x = u * S + Math.sin((y / S) * Math.PI * 2 + u * 9) * 2.5 + (pass === 2 ? 5 : 0);
          if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
    }
    // marcas da banda de rodagem dentro dos sulcos
    for (const u of [0.13, 0.37, 0.63, 0.87]) for (let y = 0; y < S; y += 9) {
      const x = u * S + Math.sin((y / S) * Math.PI * 2 + u * 9) * 2.5;
      g.fillStyle = `rgba(120,132,150,${0.1 + rng() * 0.12})`;
      g.fillRect(x - 9, y, 18, 3);
    }
    for (let i = 0; i < 5000; i++) { // granulado e cristais
      const v = 200 + rng() * 55;
      g.fillStyle = `rgba(${v},${v + 2},${Math.min(255, v + 8)},${0.3 + rng() * 0.4})`;
      g.fillRect(rng() * S, rng() * S, 1 + rng() * 1.6, 1 + rng() * 1.6);
    }
    for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(rng() * S, rng() * S, 1.5, 1.5); }
  }));
});

/** Gelo liso da estrada: azul profundo e transparente, bolhas, rachaduras brancas e riscos de patinacao. */
export const iceRoadTexture = memo(() => {
  const S = 512;
  return toTex(seamless(S, 313, (g, rng) => {
    g.fillStyle = '#7fb6d6'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i++) { // profundidade: manchas escuras e claras
      const x = rng() * S, y = rng() * S, r = 30 + rng() * 110, dark = rng() < 0.55;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, dark ? 'rgba(40,96,140,.35)' : 'rgba(210,240,255,.35)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.lineCap = 'round';
    for (let i = 0; i < 70; i++) { // riscos de patinacao/derrapagem no sentido da pista
      g.strokeStyle = `rgba(235,248,255,${0.12 + rng() * 0.25})`; g.lineWidth = 0.6 + rng() * 1.2;
      const x = rng() * S, y = rng() * S, l = 40 + rng() * 160;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (rng() - 0.5) * 30, y + l / 2, x + (rng() - 0.5) * 50, y + l); g.stroke();
    }
    for (let i = 0; i < 22; i++) { // rachaduras ramificadas
      let x = rng() * S, y = rng() * S;
      g.strokeStyle = `rgba(255,255,255,${0.45 + rng() * 0.4})`; g.lineWidth = 0.8 + rng() * 1.4;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        const nx = x + (rng() - 0.5) * 70, ny = y + (rng() - 0.5) * 70;
        g.lineTo(nx, ny);
        if (rng() < 0.35) { g.moveTo(nx, ny); g.lineTo(nx + (rng() - 0.5) * 40, ny + (rng() - 0.5) * 40); g.moveTo(nx, ny); }
        x = nx; y = ny;
      }
      g.stroke();
    }
    for (let i = 0; i < 160; i++) { // bolhas presas no gelo
      const r = 0.8 + rng() * 3;
      g.fillStyle = `rgba(240,250,255,${0.35 + rng() * 0.4})`;
      g.beginPath(); g.arc(rng() * S, rng() * S, r, 0, 7); g.fill();
    }
    for (let i = 0; i < 40; i++) { // poeira de neve soprada
      const x = rng() * S, y = rng() * S;
      g.fillStyle = 'rgba(245,250,255,.25)';
      g.beginPath(); g.ellipse(x, y, 6 + rng() * 30, 2 + rng() * 6, rng() * 0.5, 0, 7); g.fill();
    }
  }));
});

/** Lago congelado: gelo escuro e liso com rachaduras longas, bolhas e placas de neve soprada. */
export const lakeIceTexture = memo(() => {
  const S = 1024;
  return toTex(seamless(S, 4242, (g, rng) => {
    g.fillStyle = '#5f97bb'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 90; i++) {
      const x = rng() * S, y = rng() * S, r = 60 + rng() * 200, dark = rng() < 0.5;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, dark ? 'rgba(20,60,100,.35)' : 'rgba(170,215,240,.35)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.lineCap = 'round';
    for (let i = 0; i < 40; i++) { // rachaduras longas de pressao
      let x = rng() * S, y = rng() * S, a = rng() * 6.28;
      g.strokeStyle = `rgba(235,248,255,${0.35 + rng() * 0.4})`; g.lineWidth = 0.8 + rng() * 1.6;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 14; k++) { a += (rng() - 0.5) * 0.9; x += Math.cos(a) * 22; y += Math.sin(a) * 22; g.lineTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(235,248,255,${0.3 + rng() * 0.4})`; g.beginPath(); g.arc(rng() * S, rng() * S, 0.8 + rng() * 2.4, 0, 7); g.fill(); }
    for (let i = 0; i < 70; i++) { // placas e linguas de neve soprada
      const x = rng() * S, y = rng() * S, w = 30 + rng() * 140, h = 8 + rng() * 40, a = 0.3 + (rng() - 0.5) * 0.4;
      const rg = g.createRadialGradient(x, y, 0, x, y, w);
      rg.addColorStop(0, 'rgba(245,250,255,.85)'); rg.addColorStop(0.6, 'rgba(240,247,255,.45)'); rg.addColorStop(1, 'rgba(240,247,255,0)');
      g.save(); g.translate(x, y); g.rotate(a); g.scale(1, h / w); g.translate(-x, -y);
      g.fillStyle = rg; g.fillRect(x - w, y - w, w * 2, w * 2); g.restore();
    }
  }));
});

/** Detalhe de neve do terreno (multiplica a cor por vertice): ondulacoes de vento, quase branco; tileavel. */
export const snowDetailTexture = memo(() => {
  const S = 256;
  return toTex(seamless(S, 77, (g, rng) => {
    g.fillStyle = '#f2f5f9'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 700; i++) {
      const v = 215 + rng() * 40, x = rng() * S, y = rng() * S, rx = 4 + rng() * 22, ry = 1.5 + rng() * 4;
      for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
        g.fillStyle = `rgba(${v - 8},${v - 3},${v + 4},${0.12 + rng() * 0.14})`;
        g.beginPath(); g.ellipse(x + dx, y + dy, rx, ry, 0.25, 0, 7); g.fill();
      }
    }
    for (let i = 0; i < 2600; i++) { const v = 220 + rng() * 35; g.fillStyle = `rgba(${v},${v},${Math.min(255, v + 6)},.35)`; g.fillRect(rng() * S, rng() * S, 1, 1); }
  }));
});

/** Pontos de brilho (cristais de neve que cintilam com o movimento da camera). */
const sparkleTexture = memo(() => {
  const rng = makeRng(5), S = 256;
  const [c, g] = canvas(S, S);
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 500; i++) { const v = 120 + rng() * 135 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rng() * S | 0, rng() * S | 0, 1, 1); }
  const t = toTex(c, false);
  t.minFilter = THREE.NearestFilter; t.magFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
});

/** Mapa de ambiente: ceu frio em cima, horizonte claro, neve embaixo e o brilho do sol baixo (reflexo do gelo). */
export const skyEnv = memo(() => {
  const S = 128;
  const face = (kind) => {
    const [c, g] = canvas(S, S);
    if (kind === 'up') { g.fillStyle = '#5d88b8'; g.fillRect(0, 0, S, S); return c; }
    if (kind === 'down') { g.fillStyle = '#dfe7ef'; g.fillRect(0, 0, S, S); return c; }
    const gr = g.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, '#5d88b8'); gr.addColorStop(0.45, '#b6cde2'); gr.addColorStop(0.52, '#eef4fa'); gr.addColorStop(0.6, '#cfdbe6'); gr.addColorStop(1, '#e8eef4');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    if (kind === 'sun') {
      const rg = g.createRadialGradient(S * 0.5, S * 0.4, 0, S * 0.5, S * 0.4, S * 0.5);
      rg.addColorStop(0, 'rgba(255,236,200,1)'); rg.addColorStop(0.15, 'rgba(255,220,170,.7)'); rg.addColorStop(1, 'rgba(255,220,170,0)');
      g.fillStyle = rg; g.fillRect(0, 0, S, S);
    }
    return c;
  };
  // ordem: +x, -x, +y, -y, +z, -z (o sol fica a oeste/sul, como theme.sun)
  const t = new THREE.CubeTexture([face('side'), face('sun'), face('up'), face('down'), face('sun'), face('side')]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
});

// ---------------------------------------------------------------- materiais da estrada
/** Substitui terra/berma por neve compactada e cria o material de gelo liso (classe 'ice' da estrada). */
export function snowRoadMaterials() {
  const snow = new THREE.MeshStandardMaterial({ map: snowRoadTexture(), roughness: 0.78, side: THREE.DoubleSide });
  const verge = new THREE.MeshStandardMaterial({ map: snowDetailTexture(), color: 0xf4f7fb, roughness: 0.9, side: THREE.DoubleSide });
  const iceMap = iceRoadTexture();
  iceMap.repeat.set(0.25, 0.2); // a estrada usa tiles de 6,4 u: o gelo cobre ~26 x 32 u sem repeticao visivel
  const ice = new THREE.MeshStandardMaterial({ map: iceMap, color: 0xe6f6ff, roughness: 0.06, metalness: 0.35, envMap: skyEnv(), envMapIntensity: 1.1, side: THREE.DoubleSide });
  // talude sob a estrada elevada: rocha clara coberta de geada (a rocha escura da montanha destoa na neve)
  const skirt = new THREE.MeshStandardMaterial({ map: snowDetailTexture(), color: 0xdfe7f0, roughness: 0.95, side: THREE.DoubleSide });
  return { dirt: snow, verge, ice, skirt };
}

// ---------------------------------------------------------------- terreno
const PAL = {
  snow: new THREE.Color(0xf5f8fc), shade: new THREE.Color(0xd3e0ee), packed: new THREE.Color(0xd9dee6),
  rock: new THREE.Color(0x4f5561), rockLight: new THREE.Color(0x737b88), glacier: new THREE.Color(0xa9d6ee), glacierDeep: new THREE.Color(0x5fa8d4),
  crevasse: new THREE.Color(0x1d4f78), pit: new THREE.Color(0x0b2238), bank: new THREE.Color(0xc3d3e2),
};

/**
 * Terreno nevado: recolore a malha de buildTerrainView (neve, rocha exposta nas paredes, gelo azul na geleira, fendas azuis),
 * troca o material (detalhe de neve com brilho) e congela a agua (lago e rio viram gelo reflexivo). Retorna a vegetacao propria.
 */
export function snowTerrain(view, track, { low = false, fast = false } = {}) {
  const T = track.terrain;
  const { nx, nz, cell, H, RD } = T;
  const [x0, z0] = T.box;
  const g = view.mesh.geometry;
  const nrm = g.getAttribute('normal'), col = g.getAttribute('color'), rockA = g.getAttribute('aRock');
  let pk = 1;
  for (let i = 0; i < H.length; i++) if (H[i] > pk && H[i] < 200) pk = H[i];

  // distancia ate a geleira (trechos de gelo acima do vale) e lado do macico
  const GD = new Float32Array(nx * nz).fill(999), GS = new Int8Array(nx * nz);
  const { N, X, Z, NX, NZ, SURFACE, ELEV, SOLID } = track;
  for (let i = 0; i < N; i += 4) {
    if (SURFACE[i] !== SURF.ICE || ELEV[i] < 4) continue;
    const rad = 240;
    const jx0 = Math.max(0, Math.floor((X[i] - rad - x0) / cell)), jx1 = Math.min(nx - 1, Math.ceil((X[i] + rad - x0) / cell));
    const jz0 = Math.max(0, Math.floor((Z[i] - rad - z0) / cell)), jz1 = Math.min(nz - 1, Math.ceil((Z[i] + rad - z0) / cell));
    for (let jz = jz0; jz <= jz1; jz++) for (let jx = jx0; jx <= jx1; jx++) {
      const x = x0 + jx * cell, z = z0 + jz * cell, k = jz * nx + jx, d = Math.hypot(x - X[i], z - Z[i]);
      if (d < GD[k]) { GD[k] = d; const sg = (x - X[i]) * NX[i] + (z - Z[i]) * NZ[i] >= 0 ? 1 : -1; GS[k] = SOLID[i] & (sg > 0 ? 2 : 1) ? 1 : 0; }
    }
  }

  const c = new THREE.Color();
  for (let jz = 0; jz < nz; jz++) for (let jx = 0; jx < nx; jx++) {
    const k = jz * nx + jx, x = x0 + jx * cell, z = z0 + jz * cell, h = H[k];
    const ny = nrm.getY(k), slope = 1 - ny;
    const n = hash(jx, jz), patch = vnoise(x / 60, z / 60), patch2 = vnoise(x / 170 + 7, z / 170 - 3);
    let rock = 0;
    if (h < -6) c.copy(PAL.pit).lerp(PAL.crevasse, sm(-45, -20, h)).lerp(PAL.glacierDeep, sm(-20, -6, h)); // fenda/precipicio: gelo azul que escurece no fundo
    else {
      // neve com sombras azuladas nas encostas e manchas sopradas pelo vento
      c.copy(PAL.snow).lerp(PAL.shade, sm(0.05, 0.3, slope) * 0.6 + sm(0.55, 0.9, patch) * 0.25);
      // rocha so nas paredes de verdade; taludes da estrada ficam cobertos de neve
      const steep = sm(0.33, 0.55, slope + (patch2 - 0.5) * 0.12) * sm(0.5, 5, h) * (0.3 + 0.7 * sm(6, 30, RD[k]));
      if (steep > 0) {
        c.lerp(PAL.rock.clone().lerp(PAL.rockLight, patch), steep * 0.92);
        if (steep > 0.3) c.multiplyScalar(0.88 + 0.12 * Math.sin(h * 1.7 + patch2 * 6)); // estratos
      }
      rock = steep;
      // geleira: lingua de gelo azul ao longo da subida, larga do lado do macico, com faixas de fluxo
      const gw = GD[k] < 999 ? 1 - sm(20, GS[k] ? 210 : 55, GD[k] + (patch - 0.5) * 40) : 0;
      if (gw > 0) {
        const flow = 0.5 + 0.5 * Math.sin(GD[k] * 0.18 + patch2 * 9);
        c.lerp(PAL.glacier.clone().lerp(PAL.glacierDeep, flow * 0.35 + steep * 0.4), gw * 0.85 * (1 - steep * 0.5));
        rock *= 1 - gw * 0.7;
      }
      if (h < 0.6 && h > -6) c.lerp(PAL.bank, sm(0.6, -1.5, h) * 0.6); // margem do lago e do rio: neve umida
      // perto da estrada: neve batida e um pouco acinzentada
      if (RD[k] < 12 && rock < 0.7) c.lerp(PAL.packed, (1 - sm(1, 10, RD[k])) * 0.5);
    }
    c.multiplyScalar(0.96 + n * 0.06);
    col.setXYZ(k, c.r, c.g, c.b);
    rockA.setX(k, rock);
  }
  col.needsUpdate = true; rockA.needsUpdate = true;

  // material: neve (planos) x rocha (paredes) e brilho de cristais que cintila com a camera
  const rockMap = view.mesh.material.map, snowMap = snowDetailTexture(), spark = sparkleTexture();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: rockMap, roughness: 0.92 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.snowMap = { value: snowMap };
    sh.uniforms.sparkMap = { value: spark };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', ['#include <common>', 'attribute float aRock;', 'varying float vRock;'].join(NL))
      .replace('#include <begin_vertex>', ['#include <begin_vertex>', 'vRock = aRock;'].join(NL));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', ['#include <common>', 'uniform sampler2D snowMap;', 'uniform sampler2D sparkMap;', 'varying float vRock;'].join(NL))
      .replace('#include <map_fragment>', [
        'vec4 rockD = texture2D( map, vMapUv );',
        'vec4 snowD = texture2D( snowMap, vMapUv * 1.3 );',
        'float macro = 0.92 + 0.16 * texture2D( snowMap, vMapUv * 0.11 ).r;',
        'diffuseColor *= mix( snowD, rockD, vRock ) * macro;',
      ].join(NL))
      .replace('#include <emissivemap_fragment>', [
        '#include <emissivemap_fragment>',
        'float spA = texture2D( sparkMap, vMapUv * 2.3 ).r;',
        'float spB = texture2D( sparkMap, vMapUv * 2.3 + vViewPosition.xy * 0.0035 ).r;',
        'totalEmissiveRadiance += vec3( 0.95, 0.98, 1.0 ) * smoothstep( 0.55, 0.95, spA * spB ) * 1.4 * ( 1.0 - vRock );',
      ].join(NL));
  };
  mat.customProgramCacheKey = () => 'snow-terrain';
  view.mesh.material = mat;

  // agua congelada: lago e rio viram gelo liso e reflexivo, com borda suave pela profundidade (aDepth) sem serrilhado de grade
  const lake = lakeIceTexture();
  lake.repeat.set(1 / 3, 1 / 3);
  const lakeMat = new THREE.MeshStandardMaterial({ map: lake, color: 0xeaf6ff, roughness: 0.12, metalness: 0.3, envMap: skyEnv(), envMapIntensity: 1.2, transparent: true, depthWrite: false });
  lakeMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', ['#include <common>', 'attribute float aDepth;', 'varying float vDepth;'].join(NL))
      .replace('#include <begin_vertex>', ['#include <begin_vertex>', 'vDepth = aDepth;'].join(NL));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', ['#include <common>', 'varying float vDepth;'].join(NL))
      .replace('#include <map_fragment>', [
        '#include <map_fragment>',
        'float ln = texture2D( map, vMapUv * 2.3 ).r;',
        'float le = vDepth + ( ln - 0.5 ) * 0.45;',
        'float lshore = 1.0 - smoothstep( 0.05, 0.85, le );',
        'diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.90, 0.94, 0.98 ), lshore * 0.7 );',
        'diffuseColor.a = smoothstep( -0.05, 0.65, le );',
      ].join(NL));
  };
  lakeMat.customProgramCacheKey = () => 'snow-lake-ice';
  view.water.material = lakeMat;
  view.water.renderOrder = 1;
  { // sem gelo sobre as fendas e precipicios (buracos fundos): so no lago e no rio
    const idx = view.water.geometry.index.array, keep = [];
    for (let i = 0; i < idx.length; i += 3) if (H[idx[i]] > -10 && H[idx[i + 1]] > -10 && H[idx[i + 2]] > -10) keep.push(idx[i], idx[i + 1], idx[i + 2]);
    view.water.geometry.setIndex(keep);
  }
  view.water.position.y = 0.15; // o gelo cobre a lamina e quase encosta no aterro

  return fast ? null : snowDecor(track, { low, pk }); // editor (reconstrucao rapida): sem vegetacao
}

// ---------------------------------------------------------------- vegetacao e pedras (sem colisao)
function flat(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const c = new THREE.Color(hex), n = g.getAttribute('position').count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}
/** Neve sobre um andar do pinheiro (cone de raio R, altura h, centro yc): cobre a ponta ate a fracao f, com borda irregular. */
function snowCap(R, h, yc, f = 0.55, hex = 0xf4f8fc) {
  const ch = h * f, top = yc + h / 2;
  const g = new THREE.ConeGeometry(R * f * 1.07, ch, 8, 2).translate(0, top - ch / 2 + 0.08, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) if (p.getY(i) < top - ch * 0.7) p.setY(i, p.getY(i) + Math.sin(i * 2.3) * 0.25);
  return flat(g, hex);
}
/** Pinheiro com neve: tronco, tres andares verde-escuros e capas de neve (cores na geometria). */
export function snowPineGeometry(c1 = 0x1f3d2a, c2 = 0x25472f, c3 = 0x2b5135, trunk = 0x5a3b22) {
  return mergeGeometries([
    flat(new THREE.CylinderGeometry(0.5, 0.8, 4, 6).translate(0, 2, 0), trunk),
    flat(new THREE.ConeGeometry(4.2, 6, 8).translate(0, 6.5, 0), c1),
    snowCap(4.2, 6, 6.5),
    flat(new THREE.ConeGeometry(3.2, 5.5, 8).translate(0, 10, 0), c2),
    snowCap(3.2, 5.5, 10),
    flat(new THREE.ConeGeometry(2.1, 5, 8).translate(0, 13.5, 0), c3),
    snowCap(2.1, 5, 13.5, 0.7),
  ]);
}
/** Pedra com capa de neve/gelo por cima (cor por vertice: rocha embaixo, neve em cima). */
export function snowRockGeometry(r = 1.6) {
  const g = new THREE.DodecahedronGeometry(r, 1).toNonIndexed();
  const p = g.getAttribute('position'), arr = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { // achata e deforma um pouco
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = 1 + 0.18 * Math.sin(x * 3.1 + z * 2.3);
    p.setXYZ(i, x * w, y * 0.85, z * w);
  }
  g.computeVertexNormals();
  const n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i += 3) { // por face: neve onde a face olha para cima
    const up = (n.getY(i) + n.getY(i + 1) + n.getY(i + 2)) / 3;
    const s = up > 0.45 ? 1 : 0, ice = up > 0.1 && up <= 0.45 ? 1 : 0;
    const cc = s ? [0.97, 0.98, 1] : ice ? [0.62, 0.78, 0.9] : [0.42, 0.44, 0.49];
    for (let v = 0; v < 3; v++) arr.set(cc, (i + v) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}

function snowDecor(track, { low, pk }) {
  const T = track.terrain;
  const { nx, nz, cell, H, CORR } = T;
  const [x0, z0] = T.box;
  const rng = makeRng(417);
  const decor = new THREE.Group();
  const hAt = (jx, jz) => H[Math.max(0, Math.min(nz - 1, jz)) * nx + Math.max(0, Math.min(nx - 1, jx))];
  const slopeAt = (jx, jz) => Math.hypot(hAt(jx + 1, jz) - hAt(jx - 1, jz), hAt(jx, jz + 1) - hAt(jx, jz - 1)) / (2 * cell);
  const pick = (want, ok) => {
    const out = [];
    let guard = want * 40;
    while (out.length < want && guard-- > 0) {
      const jx = 2 + Math.floor(rng() * (nx - 5)), jz = 2 + Math.floor(rng() * (nz - 5)), k = jz * nx + jx;
      if (CORR[k]) continue;
      const x = x0 + (jx + rng() - 0.5) * cell, z = z0 + (jz + rng() - 0.5) * cell;
      const r = ok(x, z, H[k], slopeAt(jx, jz));
      if (r) out.push([x, T.heightAt(x, z), z, r, rng() * 6.28]);
    }
    return out;
  };
  const inst = (geo, list, mat, cast = !low) => {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    list.forEach(([x, y, z, s, yaw], i) => { e.set(0, yaw, 0); qt.setFromEuler(e); im.setMatrixAt(i, m4.compose(p.set(x, y, z), qt, sc.set(s, s * (0.9 + rng() * 0.35), s))); });
    im.count = list.length;
    im.castShadow = cast;
    return im;
  };
  const vmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  // pinheiros em bosques nas encostas baixas e medias (acima da linha das arvores so neve e rocha)
  const pines = pick(low ? 900 : 3000, (x, z, h, s) => {
    if (h < 0.5 || h > pk * 0.42 || s > 0.75) return 0;
    if (vnoise(x / 110, z / 110) < 0.42 + rng() * 0.12) return 0;
    return (0.6 + rng() * 0.9) * (1 - sm(pk * 0.25, pk * 0.42, h) * 0.5);
  });
  const half = Math.floor(pines.length * 0.6);
  // em setores: cada camera (e a da sombra) descarta setores fora da vista; na tela dividida os distantes somem (detail)
  const add = (im, detail) => tileInstances(decor, im, 220, null, 0, detail);
  add(inst(snowPineGeometry(), pines.slice(0, half), vmat), 450);
  add(inst(snowPineGeometry(0x2a4a33, 0x30553a, 0x376041), pines.slice(half), vmat), 450);
  // pinheiros secos/pequenos espalhados (quebram o branco)
  add(inst(snowPineGeometry(0x354a3c, 0x3b5442, 0x425c49, 0x4b3420), pick(low ? 150 : 500, (x, z, h, s) => (h > 0.5 && h < pk * 0.5 && s < 0.6 ? 0.35 + rng() * 0.35 : 0)), vmat), 300);
  // pedras com neve nas encostas
  add(inst(snowRockGeometry(), pick(low ? 220 : 800, (x, z, h, s) => (h > -0.2 && h < pk * 0.8 && (s > 0.15 || rng() < 0.2) ? 0.6 + rng() * 2 : 0)), vmat), 350);
  // montes de neve soprada (elipsoides baixos) nas planicies
  const drift = flat(new THREE.SphereGeometry(3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.8, 0.45, 1), 0xf2f6fb);
  add(inst(drift, pick(low ? 150 : 600, (x, z, h, s) => (h > 0.2 && h < 20 && s < 0.25 ? 0.6 + rng() * 1.4 : 0)), vmat, false), 300);
  return decor;
}

/** Cenario solido de world.js (arvores e pedras que os carros batem): pinheiros com neve, pedras com gelo e arbustos nevados. */
export function snowScenery(scn, bush) {
  const t = new THREE.Color();
  // arvores: a copa (cor por instancia) fica verde-escura; a neve vai na geometria do tronco (some junto quando a arvore cai)
  const trunk = mergeGeometries([
    flat(new THREE.CylinderGeometry(0.55, 1.05, 7, 9).translate(0, 3.5, 0), 0x5a3b22),
    // mesmas camadas do pinheiro de world.js (pineCrownGeometry): uma capa de neve por andar
    ...[[4.9, 3.6, 4.6], [4.3, 3.4, 7.0], [3.6, 3.2, 9.3], [2.9, 3.0, 11.4], [2.1, 2.8, 13.3], [1.3, 2.6, 15.0]].map(([r, h, y], k) => snowCap(r, h, y, k === 5 ? 0.75 : 0.5)),
  ]);
  scn.trunk.geometry.dispose();
  scn.trunk.geometry = trunk;
  scn.tree.forEach((o, i) => { t.setHSL(0.38 + (i % 7) * 0.006, 0.35, 0.14 + (i % 5) * 0.015); o.c.copy(t); scn.crown.setColorAt(i, t); });
  if (scn.crown.instanceColor) scn.crown.instanceColor.needsUpdate = true;
  if (scn.rockMesh) {
    scn.rockMesh.geometry = snowRockGeometry();
    scn.rockMesh.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
    scn.rock.forEach((o, i) => { t.setHSL(0.6, 0.08, 0.82 + (i % 4) * 0.04); o.c.copy(t); scn.rockMesh.setColorAt(i, t); });
    if (scn.rockMesh.instanceColor) scn.rockMesh.instanceColor.needsUpdate = true;
  }
  if (bush) { // arbustos viram montinhos de neve
    for (let i = 0; i < bush.count; i++) { t.setHSL(0.58, 0.25, 0.9 + (i % 3) * 0.03); bush.setColorAt(i, t); }
    if (bush.instanceColor) bush.instanceColor.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- detalhes (details.js)
/**
 * Montes de neve na beira da estrada, balizas vermelhas, cabanas de pesca e buracos no lago congelado, seracs azuis na geleira,
 * boneco de neve na largada. `ctx` vem de buildDetails.
 */
export function buildSnowDetails(track, { group, rng, low, side, EDGE, gy, okGround }) {
  const T = track.terrain;
  const { N, TX: TXs, TZ: TZs, BRIDGE, ELEV, SURFACE, CH } = track;
  const q = low ? 0.5 : 1;
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const mat4 = (x, y, z, yaw, sx = 1, sy = sx, sz = sx) => { E.set(0, -yaw, 0, 'YXZ'); Q.setFromEuler(E); return M4.compose(P.set(x, y, z), Q, S.set(sx, sy, sz)).clone(); };
  const vmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  const addInst = (geo, mat, mats, cast = false) => {
    if (!mats.length) return;
    const im = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = false;
    group.add(im);
  };
  const yaw = (i) => Math.atan2(TZs[i], TXs[i]);

  // montes de neve empurrada pelo limpa-neve nos dois lados (fora da ponte e do lado do precipicio)
  {
    const berm = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const bm = new THREE.MeshStandardMaterial({ map: snowDetailTexture(), color: 0xf6f9fc, roughness: 0.95 });
    const list = [], step = Math.max(1, Math.round(3.2 / track.ds));
    for (let i = 0; i < N; i += step) {
      if (BRIDGE[i] || ELEV[i] > 0.4 && Math.abs(ELEV[i] - gy(track.X[i], track.Z[i])) > 1.5) continue;
      for (const sg of [-1, 1]) {
        if (CH[i] === sg || CH[i] === 2) continue;
        if (track.SOLID[i] & (sg > 0 ? 2 : 1)) continue;
        if (rng() < 0.12) continue;
        const p = side(i, sg * (EDGE(i) + 1.6 + rng() * 1.2)), h = gy(p.x, p.z);
        if (Math.abs(h - ELEV[i]) > 1.2) continue;
        list.push(mat4(p.x, h - 0.15, p.z, yaw(i) + (rng() - 0.5) * 0.3, 2.6 + rng() * 1.8, 0.7 + rng() * 0.6, 1.2 + rng() * 0.7));
      }
    }
    addInst(berm, bm, list);
  }

  // balizas de neve: postes finos vermelhos com faixas refletivas, dos dois lados
  {
    const pole = new THREE.CylinderGeometry(0.09, 0.11, 2.6, 5).translate(0, 1.3, 0);
    const pg = mergeGeometries([flat(pole, 0xd8322a), flat(new THREE.CylinderGeometry(0.12, 0.12, 0.25, 5).translate(0, 2.2, 0), 0xf2f2ee), flat(new THREE.CylinderGeometry(0.12, 0.12, 0.25, 5).translate(0, 1.7, 0), 0xf2f2ee)]);
    const list = [], step = Math.max(1, Math.round(24 / track.ds));
    for (let i = 0; i < N; i += step) {
      if (BRIDGE[i]) continue;
      for (const sg of [-1, 1]) {
        if (track.SOLID[i] & (sg > 0 ? 2 : 1)) continue;
        const p = side(i, sg * (EDGE(i) + 0.9)), h = gy(p.x, p.z);
        if (Math.abs(h - ELEV[i]) > 1.5) continue;
        list.push(mat4(p.x, h - 0.1, p.z, 0));
      }
    }
    addInst(pg, vmat, list, true);
  }

  // lago congelado: cabanas de pesca no gelo, com buraco, banquinho e trilha de pegadas
  if (T) {
    const lakeIdx = [];
    for (let i = 0; i < N; i += 8) if (SURFACE[i] === SURF.ICE && ELEV[i] < 1) lakeIdx.push(i);
    const hut = mergeGeometries([
      flat(new THREE.BoxGeometry(3.2, 2.4, 2.6).translate(0, 1.2, 0), 0x9c3b2a),
      flat(new THREE.BoxGeometry(0.9, 1.7, 0.06).translate(0.6, 0.85, 1.32), 0x5b2a1d),
      flat(new THREE.BoxGeometry(0.6, 0.5, 0.06).translate(-0.8, 1.5, 1.32), 0xbfe4ff),
      flat(new THREE.ConeGeometry(2.6, 1.3, 4).rotateY(Math.PI / 4).scale(1.2, 1, 1).translate(0, 3.0, 0), 0xf4f7fb),
      flat(new THREE.CylinderGeometry(0.12, 0.12, 1.0, 5).translate(1.1, 3.6, -0.6), 0x45464b),
    ]);
    const hole = flat(new THREE.CircleGeometry(0.7, 10).rotateX(-Math.PI / 2), 0x0d2c47);
    const ring = flat(new THREE.TorusGeometry(0.75, 0.16, 4, 12).rotateX(Math.PI / 2).scale(1, 0.6, 1), 0xf3f7fb);
    const huts = [], holes = [], rings = [];
    for (let n = 0, tries = 0; n < Math.round(12 * q) && tries < 400 && lakeIdx.length; tries++) {
      const i = lakeIdx[Math.floor(rng() * lakeIdx.length)], sg = rng() < 0.5 ? -1 : 1;
      const p = side(i, sg * (EDGE(i) + 40 + rng() * 80));
      if (!T.waterAt(p.x, p.z) || !T.waterAt(p.x + 6, p.z) || !T.waterAt(p.x - 6, p.z) || !T.waterAt(p.x, p.z + 6) || !T.waterAt(p.x, p.z - 6)) continue;
      const y = -0.95, a = rng() * 6.28;
      huts.push(mat4(p.x, y, p.z, a));
      for (let h = 0; h < 2; h++) {
        const hx = p.x + Math.cos(a + 1.2 + h) * (3.5 + h * 2), hz = p.z + Math.sin(a + 1.2 + h) * (3.5 + h * 2);
        holes.push(mat4(hx, y + 0.02, hz, 0)); rings.push(mat4(hx, y + 0.03, hz, 0));
      }
      n++;
    }
    addInst(hut, vmat, huts, true);
    addInst(hole, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2 }), holes);
    addInst(ring, vmat, rings);
  }

  // geleira: seracs (blocos de gelo azul translucido) alem da fenda e na borda do macico
  {
    const sg0 = new THREE.DodecahedronGeometry(1, 0);
    const p = sg0.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 1.6);
    sg0.computeVertexNormals();
    const iceM = new THREE.MeshStandardMaterial({ color: 0x9fd3f0, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88, envMap: skyEnv(), envMapIntensity: 0.9, flatShading: true });
    const list = [];
    for (let i = 0; i < N; i += Math.max(1, Math.round(9 / track.ds))) {
      if (SURFACE[i] !== SURF.ICE || ELEV[i] < 4) continue;
      for (const sg of [-1, 1]) {
        if (rng() < 0.45) continue;
        const chasm = CH[i] === sg || CH[i] === 2;
        const lat = sg * (EDGE(i) + (chasm ? track.CHW[i] + 4 + rng() * 25 : 6 + rng() * 28));
        const c = side(i, lat), h = gy(c.x, c.z);
        if (h < ELEV[i] - 6) continue;
        const s = 1.4 + rng() * 3.2;
        list.push(mat4(c.x, h + s * 0.4, c.z, rng() * 6.28, s, s * (0.8 + rng() * 0.8), s * (0.6 + rng() * 0.5)));
      }
    }
    addInst(sg0, iceM, list, true);
  }

  // boneco de neve ao lado da largada
  {
    const sn = mergeGeometries([
      flat(new THREE.SphereGeometry(1.1, 12, 8).translate(0, 1.0, 0), 0xf6f9fc),
      flat(new THREE.SphereGeometry(0.8, 12, 8).translate(0, 2.5, 0), 0xf6f9fc),
      flat(new THREE.SphereGeometry(0.55, 12, 8).translate(0, 3.6, 0), 0xf6f9fc),
      flat(new THREE.ConeGeometry(0.1, 0.6, 6).rotateZ(-Math.PI / 2).translate(0.75, 3.6, 0), 0xf07a1f),
      flat(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 10).translate(0, 4.3, 0), 0x222428),
      flat(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 12).translate(0, 4.05, 0), 0x222428),
      flat(new THREE.TorusGeometry(0.6, 0.12, 5, 12).rotateX(Math.PI / 2).translate(0, 3.15, 0), 0xc4262e),
      flat(new THREE.BoxGeometry(0.05, 0.05, 1.6).rotateX(0.6).translate(0, 2.6, 0.9), 0x4b3420),
      flat(new THREE.BoxGeometry(0.05, 0.05, 1.6).rotateX(-0.6).translate(0, 2.6, -0.9), 0x4b3420),
    ]);
    const list = [];
    for (const [s, lat] of [[30, 1], [60, -1]]) {
      const i = Math.round(s / track.ds) % N, c = side(i, lat * (EDGE(i) + 7));
      if (okGround(c.x, c.z, 60)) list.push(mat4(c.x, gy(c.x, c.z), c.z, yaw(i) + Math.PI / 2 * lat, 1.3));
    }
    addInst(sn, vmat, list, true);
  }
}
