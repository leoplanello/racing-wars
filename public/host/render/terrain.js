import { slabs } from './europa.js';
import { tileInstances } from './tiles.js';
// Malha do terreno (sim/terrain.js): cobre todo o mapa. Cor por vertice (pasto, floresta, cascalho, rocha, falesia, neve, areia do fundo
// do mar, leito de rio), x textura de detalhe; agua (mar/rios/desfiladeiro) e um plano translucido sobre o terreno baixo;
// vegetacao decorativa (pinheiros, rochas, tufos) sem colisao. Tudo procedural.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '/sim/rng.js';
import * as TX from './textures.js';
import { makeWaterMaterial, LAKE } from './water.js';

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
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1))); return t * t * (3 - 2 * t); };

const C = (hex) => new THREE.Color(hex);
const PAL = {
  moss: C(0x41834b), meadow: C(0x87b942), dry: C(0x8d8d58), gravel: C(0x7b766d), forest: C(0x215c48), scree: C(0x77706a),
  rock: C(0x80858f), cliff: C(0x434660), snow: C(0xf3f7fc), ice: C(0xc9dcee),
  sand: C(0xffda8f), dirt: C(0x8e6a46), wetSand: C(0xcdb98a), shallow: C(0x36cdc1), deep: C(0x123f68), bed: C(0x5b7a62), pit: C(0x090a0f), mud: C(0x6d6a48),
};
const RIO = { pave: C(0xb8bcc4), clay: C(0xa68468), granite: C(0x8a7468), leaf: C(0x4a7a34) };
const EU = { pave: C(0xc6ccd0), grass: C(0x8a9c44), gold: C(0xb09a4a), soil: C(0xa8984e), rock: C(0x94806f) };
/** Cor do terreno a partir de altura, inclinacao e ruido (reaproveitada pelo chao do mundo: h = 0). */
export const GROUND_COLOR = PAL.moss.clone().lerp(PAL.meadow, 0.45);

export function buildTerrainView(track, { low = false, fast = false } = {}) {
  const T = track.terrain;
  const nr = track.newNear?.(), open = track.def.id === 'fazenda' ? (x, z) => { track.nearest(x, z, -1, nr); return track.UNMARKED[nr.idx] > 0; } : null; // trecho sem estrada: capim ate as rodas
  const { nx, nz, cell, H, ROAD, CORR } = T;
  const [x0, z0, x1, z1] = T.box;
  let pk = 1;
  for (let i = 0; i < H.length; i++) if (H[i] > pk && H[i] < 200) pk = H[i];
  if (track.theme?.kind === 'farm' || track.def.terrain?.lowland) pk = 400; // fazenda e vilas (2.0, `terrain.lowland`): so pasto e capim (sem floresta, rocha nem neve nos morros baixos)

  const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), rockA = new Float32Array(nx * nz);
  const c = new THREE.Color();
  const hAt = (jx, jz) => H[Math.max(0, Math.min(nz - 1, jz)) * nx + Math.max(0, Math.min(nx - 1, jx))];
  const { RD, SANDD, SD } = T;
  const verge = track.def.dirtVerge !== false, rio = track.theme?.kind === 'rio', eur = track.theme?.kind === 'europa';
  for (let jz = 0; jz < nz; jz++) {
    for (let jx = 0; jx < nx; jx++) {
      const k = jz * nx + jx;
      const x = x0 + jx * cell, z = z0 + jz * cell;
      const h = H[k];
      // a pista fica um tico acima do terreno para nao brigar com o piso (transicao suave pela distancia RD, sem degrau)
      const roadDip = RD[k] < 4 ? 0.35 * (1 - sm(0, 3.5, RD[k])) : 0;
      pos[k * 3] = x; pos[k * 3 + 1] = h - roadDip; pos[k * 3 + 2] = z;
      uv[k * 2] = x / 11; uv[k * 2 + 1] = z / 11;
      const gx = (hAt(jx + 1, jz) - hAt(jx - 1, jz)) / (2 * cell), gz = (hAt(jx, jz + 1) - hAt(jx, jz - 1)) / (2 * cell);
      const slope = 1 - 1 / Math.hypot(gx, 1, gz); // 0 = plano, 1 = vertical
      const n = hash(jx, jz), patch = vnoise(x / 70, z / 70), patch2 = vnoise(x / 190 + 9, z / 190 - 4), wob = vnoise(x / 9, z / 9);
      let rock = 0;
      if (h < -20) c.copy(PAL.pit);
      else {
        const rel = Math.max(0, h) / pk;
        // chao baixo: manchas de musgo, pasto, capim seco e cascalho
        c.copy(PAL.moss).lerp(PAL.meadow, sm(0.35, 0.7, patch)).lerp(PAL.dry, sm(0.55, 0.85, patch2) * 0.7).lerp(PAL.gravel, sm(0.72, 0.95, patch) * 0.45); if (open) c.lerp(PAL.meadow, 0.38); // Fazenda: pasto de verao, mais verde
        // altitude: floresta -> cascalho -> rocha -> gelo/neve
        c.lerp(PAL.forest, sm(0.02, 0.14, rel) * (1 - sm(0.22, 0.34, rel)) * 0.9);
        c.lerp(PAL.scree, sm(0.18, 0.36, rel));
        c.lerp(PAL.rock, sm(0.32, 0.52, rel));
        const steep = sm(0.1, 0.27, slope) * sm(0.3, 4.5, h); // margens baixas nao viram falesia escura
        c.lerp(PAL.cliff, steep * 0.88);
        if (steep > 0.25) c.multiplyScalar(0.86 + 0.14 * Math.sin(h * 1.9 + patch2 * 7)); // estratos horizontais nas paredes
        const snow = sm(0.58 + steep * 0.2, 0.7 + steep * 0.2, rel);
        c.lerp(PAL.ice, snow * 0.4).lerp(PAL.snow, snow);
        rock = Math.max(sm(0.2, 0.45, rel), steep);
        c.lerp(PAL.mud, (1 - sm(-0.2, 1.8, h)) * 0.52); // barro umido na linha d'agua
        // praia: areia ao redor da margem do mar e das estradas de areia, com a borda irregular (transicao suave para o pasto)
        const sdl = SD[k] > -900 ? -SD[k] : 999; // distancia da margem, do lado de terra
        const sandNear = 1 - sm(14 + wob * 8, 40 + wob * 14, Math.min(sdl, SANDD[k]));
        if (sandNear > 0) { const sc = PAL.sand.clone().lerp(PAL.wetSand, sm(8, 0, sdl) * 0.6 + n * 0.1); c.lerp(sc, sandNear * (1 - steep)); rock *= 1 - sandNear; }
        // fundo do mar / rio / lago: mistura continua com a margem (sem corte quadriculado na isolinha)
        const uw = sm(0.2, -1.1, h);
        if (uw > 0) {
          const bedC = PAL.wetSand.clone().lerp(PAL.shallow, sm(0.2, 2.4, -h)).lerp(PAL.deep, sm(2.4, 12, -h));
          if (h > -3.4 && SD[k] < -900) bedC.lerp(PAL.bed, 0.25);
          c.lerp(bedC, uw);
          rock *= 1 - uw;
        }
      }
      // acostamento: perto da pista o chao puxa para a cor do caminho (a borda da estrada some no terreno)
      if (verge && RD[k] < 14 && h > -0.25 && rock < 0.8 && !(open && open(x, z))) {
        const dv = 1 - sm(1, 11 + wob * 5, RD[k]);
        c.lerp(PAL.dirt, dv * 0.55 * (1 - Math.min(1, SANDD[k] < 60 ? 1 : 0)));
      }
      if (rio && h > -0.6) { // Rio: areia ate o calcadao, calcada na cidade, barro e concreto no morro, mata e granito na serra
        const steep = sm(0.12, 0.3, slope);
        c.copy(PAL.forest).lerp(PAL.moss, patch * 0.6).lerp(RIO.leaf, sm(0.4, 0.8, patch2) * 0.5);
        const town = sm(-335, -300, x) * (z < 560 ? 1 : 0) * (1 - sm(9, 14, h)), hill = sm(130, 190, x) * (1 - sm(840, 900, x)) * sm(440, 475, z) * (1 - sm(900, 960, z)) * (1 - sm(128, 150, h));
        c.lerp(RIO.pave, town).lerp(RIO.clay, hill * 0.85);
        rock = Math.max(steep, town * 0.7, hill * 0.6);
        c.lerp(RIO.granite, steep * (1 - hill));
        if (steep > 0.2 && h > 8) c.multiplyScalar(0.82 + 0.18 * Math.sin(x * 0.19 + z * 0.13 + patch * 8)); // escorridos na pedra
        const beach = (1 - (x < -190 ? sm(-20, -16, z) : sm(-29, -25, z))) * (1 - sm(5, 10, h));
        c.lerp(PAL.sand, beach).lerp(PAL.wetSand, beach * sm(9, 1, -SD[k]) * 0.8);
        rock *= 1 - beach;
      }
      if (eur && h > -0.6) { // Europa: lajes na cidade, capim dourado nas colinas, terra nos vinhedos e rocha nas encostas
        const steep = sm(0.12, 0.3, slope), low9 = 1 - sm(9, 15, h);
        c.copy(EU.grass).lerp(EU.gold, patch * 0.7).lerp(PAL.moss, sm(0.5, 0.9, patch2) * 0.4);
        const paved = Math.max((z > -474 || x < 780 ? 1 : 0) * low9, (1 - sm(135, 165, Math.hypot(x - 592, (z + 795) * 1.5))) * sm(84, 90, h)), vine = sm(790, 815, x) * (1 - sm(1290, 1315, x)) * sm(-825, -805, z) * (1 - sm(-485, -470, z)) * sm(9, 14, h);
        c.lerp(EU.soil, vine * 0.75).lerp(EU.pave, paved);
        rock = Math.max(steep * (1 - paved), vine * 0.25); // acima de 1: lajes no lugar da rocha
        if (paved > 0.02) rock = 1 + paved;
        c.lerp(EU.rock, steep * (1 - paved) * 0.9);
      }
      c.multiplyScalar(0.92 + n * 0.16);
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
      rockA[k] = rock;
    }
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let q = 0;
  for (let jz = 0; jz < nz - 1; jz++) {
    for (let jx = 0; jx < nx - 1; jx++) {
      const a = jz * nx + jx, b = a + 1, d = a + nx, e = d + 1;
      // escolhe a diagonal de menor desnivel (evita serrilhado diagonal nas margens e encostas curvas)
      if (Math.abs(H[a] - H[e]) <= Math.abs(H[b] - H[d])) {
        idx[q++] = a; idx[q++] = d; idx[q++] = e; idx[q++] = a; idx[q++] = e; idx[q++] = b;
      } else {
        idx[q++] = a; idx[q++] = d; idx[q++] = b; idx[q++] = b; idx[q++] = d; idx[q++] = e;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aRock', new THREE.BufferAttribute(rockA, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  // material: detalhe de pasto nas partes planas e de rocha nas encostas (misturados por vertice), mais uma escala grande para quebrar a repeticao
  const grassMap = TX.grassDetailTexture();
  const tmat = new THREE.MeshStandardMaterial({ vertexColors: true, map: TX.rockDetailTexture(), roughness: 1 });
  const NL = String.fromCharCode(10);
  tmat.onBeforeCompile = (sh) => {
    sh.uniforms.grassMap = { value: grassMap }; if (eur) sh.uniforms.paveMap = { value: slabs() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', ['#include <common>', 'attribute float aRock;', 'varying float vRock;', 'varying vec3 vTW;', 'varying float vUp;'].join(NL))
      .replace('#include <begin_vertex>', ['#include <begin_vertex>', 'vRock = aRock; vTW = position; vUp = normal.y;'].join(NL));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', ['#include <common>', 'uniform sampler2D grassMap;', eur ? 'uniform sampler2D paveMap;' : '', 'varying float vRock;', 'varying vec3 vTW;', 'varying float vUp;'].join(NL))
      .replace('#include <map_fragment>', [
        'vec4 rockD = texture2D( map, vMapUv );',
        'vec4 grassD = texture2D( grassMap, vMapUv * 1.7 );',
        'float macro = 0.8 + 0.4 * texture2D( map, vMapUv * 0.13 ).r;',
        eur ? 'rockD = mix( rockD, texture2D( paveMap, vMapUv * 0.92 ) * 1.25, clamp( vRock - 1.0, 0.0, 1.0 ) );' : '',
        eur ? [ // calcada em desenho: quadros de 14 u com moldura escura e losango claro no meio
          'if ( vRock > 1.02 ) {',
          '  vec2 pq = vTW.xz / 14.0, pf = abs( fract( pq ) - 0.5 ); float ph = fract( sin( dot( floor( pq ), vec2( 12.9, 78.2 ) ) ) * 437.5 ), pw = fwidth( pq.x ) + fwidth( pq.y );',
          '  float frame = smoothstep( 0.462 - pw, 0.47, max( pf.x, pf.y ) ), dia = 1.0 - smoothstep( 0.2, 0.2 + pw, pf.x + pf.y );',
          '  rockD.rgb *= mix( vec3( 1.0 ), mix( vec3( 0.94 + 0.12 * ph ) + dia * 0.12, vec3( 0.62, 0.6, 0.62 ), frame ), ( 1.0 - smoothstep( 0.1, 0.4, pw ) ) * clamp( vRock - 1.0, 0.0, 1.0 ) );',
          '}'].join(NL) : '',
        'diffuseColor *= mix( grassD, rockD, min( vRock, 1.0 ) ) * macro;',
        track.def.id === 'fazenda' ? 'float lush = smoothstep( 0.3, 0.7, texture2D( map, vMapUv * 0.37 ).r ), blade = texture2D( grassMap, vMapUv * 7.0 ).g; diffuseColor.rgb *= mix( vec3( 1.0 ), mix( vec3( 0.8, 0.92, 0.66 ), vec3( 1.22, 1.12, 0.86 ), lush ) * ( 0.55 + 0.75 * blade ), 1.0 - min( vRock, 1.0 ) );' : '', // pasto: manchas e capim fino
        eur ? [ // paredoes: textura projetada de lado (de cima ela estica) e camadas de rocha com sulco entre elas
          'float wallK = smoothstep( 0.45, 0.85, vRock ) * ( 1.0 - smoothstep( 1.0, 1.05, vRock ) ) * ( 1.0 - smoothstep( 0.86, 0.95, vUp ) );',
          'if ( wallK > 0.0 ) {',
          '  vec2 sideUv = vec2( ( vTW.x + vTW.z ) * 0.05, vTW.y * 0.09 );',
          '  float bend = texture2D( map, sideUv * 0.21 ).r, layer = vTW.y * 0.3 + bend * 2.2 + ( vTW.x - vTW.z ) * 0.012, id = floor( layer ), f = fract( layer );',
          '  float tone = 0.72 + 0.4 * fract( sin( id * 12.9 ) * 437.5 );',
          '  vec3 strata = vec3( 1.15, 1.08, 1.02 ) * tone * ( 0.7 + 0.7 * texture2D( map, sideUv ).r ) * mix( 0.5, 1.0, smoothstep( 0.0, 0.16, f ) );',
          '  diffuseColor.rgb = mix( diffuseColor.rgb, strata, wallK * 0.9 );',
          '}'].join(NL) : '',
      ].join(NL));
  };
  tmat.customProgramCacheKey = () => 'chao-' + (eur ? 'europa' : track.def.id === 'fazenda' ? 'fazenda' : ''); // o texto de onBeforeCompile e igual em todas as pistas
  const mesh = new THREE.Mesh(g, tmat);
  mesh.receiveShadow = true;
  mesh.castShadow = !low;

  // agua: malha na altura do mar sobre o terreno baixo (pistas secas como Death Mountain pulam a agua)
  let water = null, waterMat = null, lava = null;
  if (!T.noWater && !eur) { // a Europa tem agua propria, que sobe na enchente (europaSky.js)
    const WL = -1.1;
    const wpos = new Float32Array(nx * nz * 3), wuv = new Float32Array(nx * nz * 2), wdep = new Float32Array(nx * nz);
    for (let jz = 0; jz < nz; jz++) {
      for (let jx = 0; jx < nx; jx++) {
        const k = jz * nx + jx;
        wpos[k * 3] = x0 + jx * cell; wpos[k * 3 + 1] = WL; wpos[k * 3 + 2] = z0 + jz * cell;
        wuv[k * 2] = (x0 + jx * cell) / 60; wuv[k * 2 + 1] = (z0 + jz * cell) / 60;
        wdep[k] = Math.max(-3, WL - H[k]);
      }
    }
    const widx = [], lidx = [], LV = T.LAVA;
    for (let jz = 0; jz < nz - 1; jz++) for (let jx = 0; jx < nx - 1; jx++) {
      const a = jz * nx + jx, b = a + 1, d = a + nx, e = d + 1;
      if (H[a] > WL + 1 && H[b] > WL + 1 && H[d] > WL + 1 && H[e] > WL + 1) continue; // terra firme: sem agua
      const out = LV && (LV[a] || LV[b] || LV[d] || LV[e]) ? lidx : widx; // canal de lava: malha propria (mesma mascara do sim)
      if (Math.abs(H[a] - H[e]) <= Math.abs(H[b] - H[d])) out.push(a, d, e, a, e, b);
      else out.push(a, d, b, b, d, e);
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.BufferAttribute(wpos, 3));
    wg.setAttribute('uv', new THREE.BufferAttribute(wuv, 2));
    wg.setAttribute('aDepth', new THREE.BufferAttribute(wdep, 1));
    wg.setIndex(new THREE.BufferAttribute(new Uint32Array(widx), 1));
    wg.computeVertexNormals();
    waterMat = makeWaterMaterial({ depth: true, ...(track.def.id === 'fazenda' && { tone: LAKE }) });
    if (T.tunnelDistance) {
      // O mar continua acima do túnel, mas a câmera de cima enxerga os carros.
      const tint = new Float32Array(nx * nz * 4).fill(1);
      for (let k = 0; k < nx * nz; k++) tint[4 * k + 3] = Math.min(1, 0.13 + Math.max(0, T.tunnelDistance[k] - 11) / 14);
      wg.setAttribute('color', new THREE.BufferAttribute(tint, 4));
      waterMat.vertexColors = true;
    }
    water = new THREE.Mesh(wg, waterMat);
    water.renderOrder = 2;
    water.receiveShadow = true;
    if (lidx.length) { // mesma grade, so os triangulos de lava (o material de lava vem do tema)
      const lg = new THREE.BufferGeometry();
      for (const n of ['position', 'uv', 'aDepth']) lg.setAttribute(n, wg.getAttribute(n));
      lg.setIndex(new THREE.BufferAttribute(new Uint32Array(lidx), 1));
      lg.computeVertexNormals();
      lava = new THREE.Mesh(lg, waterMat);
      lava.renderOrder = 2;
    }
  }

  // vegetacao decorativa (sem colisao)
  const decor = new THREE.Group();
  if (!fast) {
    const rng = makeRng(417);
    const flat = (geo, hex) => { const gg = geo.index ? geo.toNonIndexed() : geo.clone(); const cc = new THREE.Color(hex); const n = gg.getAttribute('position').count; const arr = new Float32Array(n * 3); for (let i = 0; i < n; i++) { arr[i * 3] = cc.r; arr[i * 3 + 1] = cc.g; arr[i * 3 + 2] = cc.b; } gg.setAttribute('color', new THREE.BufferAttribute(arr, 3)); gg.deleteAttribute('uv'); return gg; };
    const mkPine = (c1, c2, c3) => mergeGeometries([
      flat(new THREE.CylinderGeometry(0.5, 0.8, 4, 6).translate(0, 2, 0), 0x6a4528),
      flat(new THREE.ConeGeometry(4.2, 6, 7).translate(0, 6.5, 0), c1),
      flat(new THREE.ConeGeometry(3.2, 5.5, 7).translate(0, 10, 0), c2),
      flat(new THREE.ConeGeometry(2.1, 5, 7).translate(0, 13.5, 0), c3),
    ]);
    // orla (Water Hill): mata tropical de copas redondas no lugar dos pinheiros
    const mkBroad = (c1, c2) => mergeGeometries([
      flat(new THREE.CylinderGeometry(0.35, 0.55, 6, 6).translate(0, 3, 0), 0x6b4f35),
      flat(new THREE.IcosahedronGeometry(3.6, 0).scale(1.2, 0.85, 1.2).translate(0, 7.5, 0), c1),
      flat(new THREE.IcosahedronGeometry(2.6, 0).translate(1.8, 9, 0.6), c2),
      flat(new THREE.IcosahedronGeometry(2.4, 0).translate(-1.6, 8.6, -1), c2),
    ]);
    const coastK = track.theme?.kind === 'coast';
    const pineA = coastK ? mkBroad(0x2f7a3a, 0x3c8f45) : mkPine(0x23472c, 0x2a5333, 0x2f5c38), pineB = coastK ? mkBroad(0x4a9440, 0x5aa64c) : mkPine(0x31602f, 0x3a7137, 0x468443);
    // pinheiros em manchas (bosques), nos taludes e planicies sem chegar perto da pista
    const sand = (x, z) => track.nearSurface(x, z, 8, 120);
    const want = track.theme?.kind === 'farm' ? 0 : low ? 700 : 2400, listA = [], listB = []; // fazenda: arvores so as do cenario
    let guard = want * 30;
    while (listA.length + listB.length < want && guard-- > 0) {
      const jx = 2 + Math.floor(rng() * (nx - 5)), jz = 2 + Math.floor(rng() * (nz - 5)), k = jz * nx + jx, h = H[k];
      if (h < 0.4 || h > pk * 0.5 || CORR[k]) continue;
      const x = x0 + (jx + rng() - 0.5) * cell, z = z0 + (jz + rng() - 0.5) * cell;
      if (vnoise(x / 120, z / 120) < 0.4 + rng() * 0.12) continue; // so dentro de bosques
      const gx = (hAt(jx + 1, jz) - hAt(jx - 1, jz)) / (2 * cell), gz = (hAt(jx, jz + 1) - hAt(jx, jz - 1)) / (2 * cell);
      if (Math.hypot(gx, gz) > 0.8 || sand(x, z)) continue;
      (rng() < 0.35 ? listB : listA).push([x, track.terrain.heightAt(x, z) - 0.3, z, 0.7 + rng() * 0.9, rng() * 6.28]);
    }
    // floresta densa ao redor da ponte alta (vale e encostas ao longo dela)
    {
      const bs = [];
      for (let i = 0; i < track.N; i += 6) if (track.BRIDGE[i] === 1 && track.ELEV[i] > 6) bs.push(i);
      const extra = low ? 500 : 2600;
      let tried = extra * 40, got = 0;
      while (bs.length && got < extra && tried-- > 0) {
        const i = bs[Math.floor(rng() * bs.length)];
        const along = (rng() - 0.5) * 70, lat = (rng() < 0.5 ? -1 : 1) * (14 + Math.pow(rng(), 0.8) * 230);
        const x = track.X[i] + track.NX[i] * lat + track.TX[i] * along, z = track.Z[i] + track.NZ[i] * lat + track.TZ[i] * along;
        const jx = Math.round((x - x0) / cell), jz = Math.round((z - z0) / cell);
        if (jx < 2 || jz < 2 || jx > nx - 3 || jz > nz - 3) continue;
        const k = jz * nx + jx, h = H[k];
        if (h < 0.3 || h > pk * 0.55 || CORR[k]) continue;
        const gx = (hAt(jx + 1, jz) - hAt(jx - 1, jz)) / (2 * cell), gz = (hAt(jx, jz + 1) - hAt(jx, jz - 1)) / (2 * cell);
        if (Math.hypot(gx, gz) > 0.85) continue;
        (rng() < 0.4 ? listB : listA).push([x, track.terrain.heightAt(x, z) - 0.3, z, 0.8 + rng() * 1.0, rng() * 6.28]);
        got++;
      }
    }
    const inst = (geo, list, mat) => {
      const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
      const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
      list.forEach(([x, y, z, s, yaw], i) => { e.set(0, yaw, 0); qt.setFromEuler(e); im.setMatrixAt(i, m4.compose(p.set(x, y, z), qt, sc.set(s, s * (0.9 + rng() * 0.4), s))); });
      im.count = list.length;
      im.castShadow = !low;
      return im;
    };
    const pineMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
    tileInstances(decor, inst(pineA, listA, pineMat), 220, null, 0, 450);
    tileInstances(decor, inst(pineB, listB, pineMat), 220, null, 0, 450);

    // rochas e pedregulhos nos taludes e nas margens
    const rockList = [];
    guard = (low ? 200 : 700) * 30;
    while (rockList.length < (track.theme?.kind === 'farm' ? 60 : low ? 200 : 700) && guard-- > 0) {
      const jx = 2 + Math.floor(rng() * (nx - 5)), jz = 2 + Math.floor(rng() * (nz - 5)), k = jz * nx + jx, h = H[k];
      if (h < -0.2 || h > pk * 0.75 || CORR[k]) continue;
      const x = x0 + (jx + rng() - 0.5) * cell, z = z0 + (jz + rng() - 0.5) * cell;
      const gx = (hAt(jx + 1, jz) - hAt(jx - 1, jz)) / (2 * cell), gz = (hAt(jx, jz + 1) - hAt(jx, jz - 1)) / (2 * cell);
      const slope = Math.hypot(gx, gz);
      if (slope < 0.12 && rng() < 0.8) continue; // mais rochas nas encostas
      rockList.push([x, track.terrain.heightAt(x, z) - 0.1, z, 0.6 + rng() * 1.8, rng() * 6.28]);
    }
    const rg = new THREE.DodecahedronGeometry(1.5, 0).scale(1.3, 0.8, 1);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x8b8e97, roughness: 1, flatShading: true });
    tileInstances(decor, inst(rg, rockList, rockMat), 260, null, 0, 350);

    // tufos de capim nos pastos (planos cruzados com alfa)
    const gt = new THREE.PlaneGeometry(2.6, 2.0).translate(0, 1.0, 0);
    const cross = mergeGeometries([gt.clone(), gt.clone().rotateY(Math.PI / 2), gt.clone().rotateY(Math.PI / 4)]);
    const tm = new THREE.MeshStandardMaterial({ map: TX.tuftTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
    const tl = [];
    guard = (low ? 900 : 3200) * 30;
    while (tl.length < (low ? 900 : 3200) && guard-- > 0) {
      const jx = 2 + Math.floor(rng() * (nx - 5)), jz = 2 + Math.floor(rng() * (nz - 5)), k = jz * nx + jx, h = H[k];
      if (h < 0.2 || h > 22 || CORR[k]) continue;
      const x = x0 + (jx + rng() - 0.5) * cell, z = z0 + (jz + rng() - 0.5) * cell;
      if (sand(x, z) || vnoise(x / 60 + 3, z / 60) < 0.38) continue;
      tl.push([x, track.terrain.heightAt(x, z), z, 0.7 + rng() * 0.9, rng() * 6.28]);
    }
    const tufts = inst(cross, tl, tm);
    const tint = new THREE.Color();
    tl.forEach((_, i) => { tint.setHSL(0.22 + rng() * 0.1, 0.5, 0.45 + rng() * 0.3); tufts.setColorAt(i, tint); });
    tufts.castShadow = false;
    tileInstances(decor, tufts, 220, null, 0, 200);
  }
  return { mesh, water, waterMat, lava, decor };
}
