import { tileInstances, dedupe } from './tiles.js';
// Mundo 3D: ponte/estrada com texturas, rio, muros por trecho, largada e cenario (tudo procedural).
import * as THREE from 'three';
import { buildRio, alleyTexture, slabTexture } from './rio.js';
import { buildFazenda } from './fazenda.js';
import { buildEuropa, floorAt, setts, slabs, gravel as saibro, asphalt as euAsphalt } from './europa.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '/sim/rng.js';
import { buildScenery } from '/sim/scenery.js';
import { gridSlot } from '/sim/game.js';
import { ditchY } from '/sim/track.js';
import * as TX from './textures.js';
import { buildStartGantry } from './models.js';
import { buildCity } from './city.js';
import { buildClub } from './club.js';
import { PropsView } from './props.js';
import { buildStructures } from './structures.js';
import { buildTerrainView, GROUND_COLOR } from './terrain.js';
import { makeWaterMaterial } from './water.js';
import { buildDetails } from './details.js';
import * as SNOW from './snow.js';
import * as DESERT from './desert.js';
import * as VOLCANO from './volcano.js';
import { PROPS } from '/sim/scenery.js';
import { buildFarm, gravelTexture } from './farm.js';
import { buildStreetKit, streetRoadMaterials } from './streetkit.js';
import { buildLivingWorld } from './critters.js';
import { buildHazardsView } from './hazards.js';

const RIVER_HALF = 34; // meia-largura do rio em volta da ponte
const WATER_Y = -1.1;
const BK_CELL = 10;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const ICE_TINT = new THREE.Color(0x9fdcff);

const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), ps = new THREE.Vector3(), sc = new THREE.Vector3();

function matrix(x, y, z, yaw, sx, sy, sz, roll = 0) {
  eu.set(0, -yaw, roll, 'YXZ');
  qt.setFromEuler(eu);
  return m4.compose(ps.set(x, y, z), qt, sc.set(sx, sy, sz)).clone();
}

function instanced(geo, mat, mats, { cast = true, receive = true } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, mats.length));
  mats.forEach((m, i) => im.setMatrixAt(i, m));
  im.count = mats.length;
  im.castShadow = cast;
  im.receiveShadow = receive;
  im.instanceMatrix.needsUpdate = true;
  return im;
}

// Indices locais, atributos compartilhados. As normais ja foram calculadas
// na malha inteira, sem emendas de iluminacao entre os setores.
function tileGround(parent, source) {
  const { index, attributes } = source.geometry;
  const pos = attributes.position;
  if (!index || index.count < 60000) { parent.add(source); return; }
  const cells = new Map();
  const p = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    p.fromBufferAttribute(pos, index.array[i]);
    const key = Math.floor(p.x / 240) + ',' + Math.floor(p.z / 240);
    let cell = cells.get(key);
    if (!cell) cells.set(key, cell = { ids: [], box: new THREE.Box3() });
    for (let j = i; j < i + 3; j++) {
      const id = index.array[j];
      cell.ids.push(id);
      cell.box.expandByPoint(p.fromBufferAttribute(pos, id));
    }
  }
  for (const { ids, box } of cells.values()) {
    const geo = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(attributes)) geo.setAttribute(name, attr);
    geo.setIndex(ids);
    geo.boundingBox = box;
    geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(geo, source.material);
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = source.castShadow;
    mesh.receiveShadow = source.receiveShadow;
    parent.add(mesh);
  }
}

function setObstacle(item, matrix) {
  const mesh = item.crown || item.rockMesh;
  mesh.setMatrixAt(item.slot, matrix);
  mesh.instanceMatrix.needsUpdate = true;
  if (item.trunk) {
    item.trunk.setMatrixAt(item.slot, matrix);
    item.trunk.instanceMatrix.needsUpdate = true;
  }
}

function tintObstacle(item, color) {
  const mesh = item.crown || item.rockMesh;
  mesh.setColorAt(item.slot, color);
  mesh.instanceColor.needsUpdate = true;
}

// ---- Arvores (1.0.0): copa de folhagem em tufos irregulares com normais suaves para fora (luz macia de folhagem),
// tronco afinando com galhos e pinheiros em camadas recortadas. Cor por vertice: sombra azulada embaixo, sol no topo.
function jitterGeo(geo, amt, seed) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position;
  const key = (x, y, z) => `${Math.round(x * 100)},${Math.round(y * 100)},${Math.round(z * 100)}`;
  const off = new Map();
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < pos.count; i++) {
    const k = key(pos.getX(i), pos.getY(i), pos.getZ(i));
    if (!off.has(k)) off.set(k, [(rnd() - 0.5) * amt, (rnd() - 0.5) * amt, (rnd() - 0.5) * amt]);
    const o = off.get(k);
    pos.setXYZ(i, pos.getX(i) + o[0], pos.getY(i) + o[1], pos.getZ(i) + o[2]);
  }
  return g;
}
function foliageShade(geo, cx, cy, cz, y0, y1, soft = 0.75) {
  geo.computeVertexNormals();
  const pos = geo.attributes.position, nor = geo.attributes.normal, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let ox = x - cx, oy = (y - cy) * 0.8, oz = z - cz;
    const l = Math.hypot(ox, oy, oz) || 1;
    ox /= l; oy /= l; oz /= l;
    let nx = nor.getX(i) * (1 - soft) + ox * soft, ny = nor.getY(i) * (1 - soft) + oy * soft, nz = nor.getZ(i) * (1 - soft) + oz * soft;
    const m = Math.hypot(nx, ny, nz) || 1;
    nor.setXYZ(i, nx / m, ny / m, nz / m);
    const h = THREE.MathUtils.clamp((y - y0) / (y1 - y0), 0, 1);
    const n = 0.88 + 0.24 * (Math.sin(x * 2.1 + z * 1.7) * 0.5 + 0.5); // manchas de luz entre os tufos
    col[i * 3] = (0.42 + h * 0.98) * n; col[i * 3 + 1] = (0.6 + h * 0.62) * n; col[i * 3 + 2] = (0.92 - h * 0.4) * n;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.deleteAttribute('uv');
  return geo;
}
/** Cada face do icosaedro com detail 1 sao 4 triangulos seguidos: fica so o triangulo dos 3 cantos (os que aparecem uma vez no grupo). */
function corners(g) {
  const p = g.attributes.position, out = [], v = (i) => new THREE.Vector3().fromBufferAttribute(p, i);
  for (let i = 0; i < p.count; i += 12) {
    const all = Array.from({ length: 12 }, (_, q) => v(i + q)), [a, b, c] = all.filter((x) => all.filter((y) => y.distanceToSquared(x) < 1e-8).length === 1);
    const n = all[1].clone().sub(all[0]).cross(all[2].clone().sub(all[0])); // o mesmo lado de fora do primeiro triangulo
    const same = b.clone().sub(a).cross(c.clone().sub(a)).dot(n) > 0;
    for (const x of same ? [a, b, c] : [a, c, b]) out.push(x.x, x.y, x.z);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
}
/** `lite` (nas tres geometrias de arvore): a versao de longe, a mesma forma com menos vertices. */
export function leafyCrownGeometry(lite = false) {
  // tufos (centro, raio) em volta de um nucleo: silhueta irregular de copa de verdade, nao tres bolas
  const lumps = [[0, 8.6, 0, 4.4], [2.9, 10.2, 1.1, 3.3], [-2.7, 9.9, -1.3, 3.2], [0.6, 11.9, -0.4, 3.0], [-1.2, 8.0, 2.8, 2.9], [1.8, 7.9, -2.6, 2.8], [-3.4, 8.2, 1.4, 2.4], [3.6, 8.4, -0.9, 2.3], [0.2, 13.3, 0.6, 2.0]];
  const parts = lumps.map(([x, y, z, r], k) => {
    const g = jitterGeo(new THREE.IcosahedronGeometry(r, 1), r * 0.2, k + 1);
    return (lite ? corners(g).scale(1.09, 1.09, 1.09) : g).translate(x, y, z); // 1.09: devolve o volume que os cantos sozinhos perdem
  });
  // faces enterradas em outro tufo nunca aparecem (0.75 r = esfera que cabe dentro do tufo, ja com o deslocamento dos vertices)
  const v = new THREE.Vector3();
  parts.forEach((g, k) => {
    const p = g.attributes.position, keep = [];
    for (let i = 0; i < p.count; i += 3) {
      const buried = lumps.some(([x, y, z, r], j) => j !== k && [0, 1, 2].every((q) => v.fromBufferAttribute(p, i + q).sub({ x, y, z }).length() < r * 0.75));
      if (!buried) for (let q = 0; q < 3; q++) keep.push(p.getX(i + q), p.getY(i + q), p.getZ(i + q));
    }
    parts[k] = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  });
  return dedupe(foliageShade(mergeGeometries(parts), 0, 9.6, 0, 5, 14.5, 0.9));
}
export function pineCrownGeometry(lite = false) {
  // camadas de galhos caidos, recortadas (pontas desencontradas) e afinando ate a ponta
  const parts = [];
  const layers = [[4.9, 3.6, 4.6], [4.3, 3.4, 7.0], [3.6, 3.2, 9.3], [2.9, 3.0, 11.4], [2.1, 2.8, 13.3], [1.3, 2.6, 15.0]];
  layers.forEach(([r, h, y], k) => {
    const g = new THREE.ConeGeometry(r, h, 14, lite ? 1 : 2, true).toNonIndexed();
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      const a = Math.atan2(pz, px), base = py < 0;
      const tooth = base ? 1 + 0.16 * Math.sin(a * 7 + k * 1.3) : 1; // pontas dos galhos
      pos.setXYZ(i, px * tooth, py - (base ? 0.35 * (Math.sin(a * 7 + k * 1.3) * 0.5 + 0.5) : 0), pz * tooth);
    }
    parts.push(g.translate(0, y, 0));
    parts.push(new THREE.CircleGeometry(r * 0.96, 14).rotateX(Math.PI / 2).translate(0, y - h / 2 + 0.05, 0).toNonIndexed()); // fundo da camada (sem buraco)
  });
  return dedupe(foliageShade(mergeGeometries(parts), 0, 9.5, 0, 3, 16.5, 0.55));
}
export function treeTrunkGeometry(pine, lite = false) {
  const bark = 0x6b4426;
  const trunk = jitterGeo(new THREE.CylinderGeometry(pine ? 0.55 : 0.62, pine ? 1.05 : 1.2, pine ? 7 : 8.5, lite ? 5 : 9, lite ? 1 : 4), 0.12, 3).translate(0, pine ? 3.5 : 4.25, 0);
  const parts = [colored(trunk, bark)];
  if (!pine) for (const [ang, y, len, tilt] of [[0.4, 5.6, 3.2, 0.9], [2.5, 6.4, 2.8, 0.85], [4.3, 5.9, 3.0, 0.95]]) { // galhos subindo para a copa
    const br = new THREE.CylinderGeometry(0.18, 0.36, len, lite ? 3 : 6).translate(0, len / 2, 0).rotateZ(-tilt).rotateY(ang).translate(0, y, 0);
    parts.push(colored(br, bark));
  }
  // raizes aparentes na base
  for (let k = 0; k < 4; k++) parts.push(colored(new THREE.ConeGeometry(0.55, 1.6, lite ? 3 : 5).rotateZ(Math.PI / 2 - 0.35).translate(0.9, 0.35, 0).rotateY((k / 4) * Math.PI * 2 + 0.3), 0x5a381f));
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return dedupe(g);
}

function colored(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex);
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}

/**
 * opts.fast: reconstrucao rapida para o editor (so pista, cercas, portico): nao gera o cenario decorativo
 * (arvores, casas, montanhas...). O decor fica num grupo `userData.decor` que o editor reaproveita.
 */
export function buildWorld(track, quality = 'high', opts = {}) {
  const fast = !!opts.fast;
  const low = quality === 'low';
  const group = new THREE.Group();

  const decor = new THREE.Group();
  decor.userData.decor = true;
  if (!fast) group.add(decor);
  const rng = makeRng(99);
  if (!track.scenery && !fast) track.scenery = buildScenery(track);
  const rio = track.theme?.kind === 'rio' ? buildRio(track, group, { fast, low }) : null;
  const eu = track.theme?.kind === 'europa' ? buildEuropa(track, group, { fast, low }) : null, town = rio || eu;
  const faz = track.def.id === 'fazenda' ? buildFazenda(track, group, { fast, low }) : null, blend = town || faz; // blend: um piso se desfaz no outro
  const breakables = []; // trechos de cerca que quebram quando um carro passa
  const onBranch = (x, z, m = 0) => (track.branches?.length ? !!track.branchAt(x, z, m) : false);
  const meshes = {};
  const { N, X, Z, TX: TXs, TZ: TZs, NX, NZ, ELEV, BRIDGE, SURFACE } = track;
  // pontes de acao grande (render/bigactions.js desenha o tabuleiro em pecas que desabam): sem tabuleiro, pilar nem guarda-corpo aqui
  const BIGB = new Uint8Array(N);
  for (const a of track.def.bigActions || []) if (a.kind === 'bridge') for (let i = Math.floor(a.from * N); i <= Math.ceil(a.to * N); i++) BIGB[(i + N) % N] = 1;
  const HWa = track.HW, vg = track.verge;
  const hw = track.halfWidth, edge = hw + vg; // largura-base (largada)
  const HWf = (k) => HWa[k % N], EDGEf = (k) => HWa[k % N] + vg;
  const theme = track.theme || {};
  const city = theme.kind === 'city';
  const snow = theme.kind === 'snow'; // Geleira: relevo de montanha com neve e gelo (snow.js)
  const coast = theme.kind === 'coast'; // Water Hill: orla com mar, praias e penhasco
  const desert = theme.kind === 'desert'; // Death Mountain: desfiladeiro vermelho, arenito e cidade fantasma
  const volcano = theme.kind === 'volcano'; // Vulcao: cinza, basalto negro e rios de lava
  const mountain = theme.kind === 'mountain' || snow || coast;
  const useTerrain = !!track.terrain;
  let maxHW = 0;
  for (let i = 0; i < N; i++) maxHW = Math.max(maxHW, HWa[i]);
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
  for (let i = 0; i < N; i++) { bx0 = Math.min(bx0, X[i]); bx1 = Math.max(bx1, X[i]); bz0 = Math.min(bz0, Z[i]); bz1 = Math.max(bz1, Z[i]); }
  const GROUND_R = Math.max(1400, Math.max(bx1 - bx0, bz1 - bz0) / 2 + 800); // o chao cobre pistas grandes
  const L = track.length, ds = track.ds;

  // ------------------------------------------------------------ materiais
  const rep = (t, x, y) => { t.repeat.set(x, y); return t; };
  const M = {
    wood: new THREE.MeshStandardMaterial({ map: TX.woodTexture(), roughness: 0.85 }),
    asphalt: new THREE.MeshStandardMaterial({ map: TX.asphaltTexture(), roughness: 0.92 }),
    dirt: new THREE.MeshStandardMaterial({ map: TX.dirtTexture(), roughness: 1 }),
    cobble: new THREE.MeshStandardMaterial({ map: theme.kind === 'farm' ? gravelTexture() : TX.cobbleTexture(), roughness: 0.9 }),
    sand: new THREE.MeshStandardMaterial({ map: TX.sandTexture(), roughness: 1 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x1a1d26, roughness: 0.45, metalness: 0.6 }),
    steel: new THREE.MeshStandardMaterial({ map: TX.steelTexture(), roughness: 0.5, metalness: 0.4 }),
    logs: new THREE.MeshStandardMaterial({ map: TX.woodTexture(), roughness: 0.9, color: 0xd9b48a }),
    verge: new THREE.MeshStandardMaterial({ map: eu ? slabs() : city || rio ? TX.sidewalkTexture() : TX.dirtTexture(), roughness: 1, side: THREE.DoubleSide }),
    paint: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xffd23a, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };
  const skirtDirt = new THREE.MeshStandardMaterial({ map: TX.dirtTexture(), roughness: 1, side: THREE.DoubleSide });
  for (const k of ['wood', 'asphalt', 'dirt', 'cobble', 'sand', 'logs']) M[k].side = THREE.DoubleSide;
  if (snow) Object.assign(M, SNOW.snowRoadMaterials()); // neve compactada e gelo liso
  if (desert) Object.assign(M, DESERT.desertRoadMaterials()); // cascalho, areia vermelha e arenito do deserto
  if (volcano) Object.assign(M, VOLCANO.volcanoRoadMaterials()); // cinza vulcanica, lajes de basalto e rocha escura
  if (track.def.streets && (!track.theme?.kind || track.theme.kind === 'farm' || track.def.ruralRoad)) Object.assign(M, streetRoadMaterials(), faz ? { verge: new THREE.MeshStandardMaterial({ map: gravelTexture(), color: 0xd2bd96, roughness: 1, side: THREE.DoubleSide }) } : null); // 2.0: ruas reais (render/streetkit.js): terra com trilhas, asfalto gasto
  if (faz) M.dirt.color.setRGB(1.12, 1.24, 1.42); // terra clara do estudo
  if (theme.night) M.asphalt.roughness = 0.5; // asfalto molhado da chuva: brilho do neon e dos postes
  if (theme.kind === 'farm' || coast) M.steel = M.logs; // fazenda e pier da orla: ponte toda de madeira

  // ------------------------------------------------------------ faixas (pista)
  const HSK = track.HSKIN;
  const UNM = track.UNMARKED;
  const onLaje = (i) => rio && i / N >= track.def.baile.from && i / N <= track.def.baile.to;
  if (rio) M.laje = new THREE.MeshStandardMaterial({ map: TX.concreteTexture(), color: 0xd8cabb, roughness: 0.95, side: THREE.DoubleSide });
  const cem = track.def.cement, onCement = (i) => !!cem && i / N >= cem.from && i / N <= cem.to;
  if (rio) { M.dirt = new THREE.MeshStandardMaterial({ map: alleyTexture(), roughness: 0.96, side: THREE.DoubleSide }); M.cement = new THREE.MeshStandardMaterial({ map: slabTexture(), roughness: 0.9, side: THREE.DoubleSide }); }
  if (eu) for (const [k, f] of Object.entries({ dirt: saibro, cobble: setts, cement: slabs, asphalt: euAsphalt })) M[k] = new THREE.MeshStandardMaterial({ map: f(), roughness: k === 'asphalt' ? 0.72 : 0.88, side: THREE.DoubleSide });
  const classOf = (i) => (blend && BIGB[i] ? 'vao' : eu ? floorAt(track, i) : onLaje(i) ? 'laje' : onCement(i) ? 'cement' : BRIDGE[i] === 2 ? (faz ? 'wood' : 'cobble') : BRIDGE[i] ? (volcano ? 'cobble' : rio ? 'asphalt' : 'wood') : HSK[i] === 1 ? 'steel' : UNM?.[i] && SURFACE[i] !== 7 ? 'unmarked' : SURFACE[i] === 10 && M.gravel ? 'gravel' : SURFACE[i] === 8 ? 'sand' : SURFACE[i] === 7 && M.ice ? 'ice' : SURFACE[i] === 3 ? 'cobble' : SURFACE[i] === 2 ? 'dirt' : SURFACE[i] === 1 ? 'wood' : 'asphalt');
  const runs = [];
  {
    let s = 0;
    for (let i = 1; i <= N; i++) if (i === N || classOf(i) !== classOf(s)) { runs.push({ cls: classOf(s), a: s, b: i }); s = i; }
  }

  function strip(a, b, o0, o1, yOff, uSc, vSc, step = 1, abs = false) {
    const pos = [], uv = [], idx = [];
    const list = [];
    for (let i = a; i < b; i += step) list.push(i);
    list.push(b);
    let vi = 0;
    for (const i of list) {
      const k = i % N;
      const y = (abs ? 0 : ELEV[k]) + yOff;
      const v = (i * ds) / vSc;
      const p0 = typeof o0 === 'function' ? o0(k) : o0, p1 = typeof o1 === 'function' ? o1(k) : o1;
      pos.push(X[k] + NX[k] * p0, y, Z[k] + NZ[k] * p0, X[k] + NX[k] * p1, y, Z[k] + NZ[k] * p1);
      uv.push(p0 / uSc, v, p1 / uSc, v);
      if (vi > 0) idx.push(vi - 2, vi - 1, vi, vi - 1, vi + 1, vi);
      vi += 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const n = g.getAttribute('normal');
    for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    return g;
  }
  const add = (geo, mat, { receive = true, cast = false } = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = receive;
    m.castShadow = cast;
    group.add(m);
    return m;
  };

  for (const r of runs) {
    if (r.cls === 'unmarked') continue; // trecho aberto sem estrada marcada: carros andam direto sobre o terreno
    if ((desert && BRIDGE[r.a] === 1) || BIGB[r.a]) continue; // ponte bamba: tabuas proprias que balancam (render/desert.js)
    const half = (BRIDGE[r.a] && (r.cls === 'wood' || volcano)) || r.cls === 'steel' ? EDGEf : HWf;
    add(strip(r.a, r.b, (k) => -half(k), half, 0.02, r.cls === 'dirt' || r.cls === 'sand' || r.cls === 'gravel' ? 12.8 : r.cls === 'cobble' ? 12.8 : 6.4, r.cls === 'cobble' || r.cls === 'gravel' ? 12.8 : 6.4), M[r.cls]);
    if ((!BRIDGE[r.a] || (r.cls !== 'wood' && !volcano)) && r.cls !== 'steel') {
      // berma de pedra entre a pista e o muro
      add(strip(r.a, r.b, HWf, EDGEf, 0.01, 12.8, 6.4), r.cls === 'sand' ? M.sand : (rio || faz) && r.cls === 'dirt' ? M.dirt : M.verge);
      add(strip(r.a, r.b, (k) => -EDGEf(k), (k) => -HWf(k), 0.01, 12.8, 6.4), r.cls === 'sand' ? M.sand : (rio || faz) && r.cls === 'dirt' ? M.dirt : M.verge);
    }
    if (eu) continue; // rua de cidade: sem linha de pista
    // linhas laterais brancas (a estrada de terra/areia/cascalho/gelo e pontes de deserto/vulcao nao tem)
    if (r.cls === 'laje' || r.cls === 'cement' || r.cls === 'dirt' || r.cls === 'gravel' || r.cls === 'steel' || r.cls === 'sand' || r.cls === 'ice' || ((desert || volcano) && (r.cls === 'wood' || r.cls === 'cobble'))) continue;
    add(strip(r.a, r.b, (k) => HWf(k) - 1.3, (k) => HWf(k) - 0.8, 0.06, 1, 1, 2), M.paint, { receive: false });
    add(strip(r.a, r.b, (k) => -HWf(k) + 0.8, (k) => -HWf(k) + 1.3, 0.06, 1, 1, 2), M.paint, { receive: false });
  }
  // Rio: cada piso se desfaz no seguinte (copia do piso por cima, sumindo aos poucos e com borda irregular)
  const faded = new Map();
  const fadeMat = (m) => { if (!faded.has(m)) { const f = m.clone(); Object.assign(f, { transparent: true, depthWrite: false, forceSinglePass: true, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); faded.set(m, f); } return faded.get(m); };
  const fadeA = (t, x, z) => { const q = Math.min(1, Math.max(0, 1 - t + Math.min(1, t * 5) * (0.17 * Math.sin(x * 0.31 + z * 0.17) + 0.13 * Math.sin(z * 0.53 - x * 0.41)))) * (t < 0.12 ? 1 : 1 - (t - 0.12) / 0.88); return q * q * (3 - 2 * q); };
  const fadeGeo = (rows, cols, at) => { // at(linha 0..1, coluna 0..1) -> [x, y, z, u, v]
    const pos = [], uv = [], col = [], idx = [], w = cols + 1;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const p = at(i / rows, j / cols);
      pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); col.push(1, 1, 1, fadeA(i / rows, p[0], p[2]) * (p[5] ?? 1) + (p[6] ?? 0));
      if (i && j) { const a = (i - 1) * w + j - 1; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(idx); g.computeVertexNormals();
    if (g.getAttribute('normal').getY(w + 1) < 0) { g.setIndex(idx.reverse()); g.computeVertexNormals(); } // de costas o piso sai preto
    return g;
  };
  if (blend) M.vao = eu ? M.cobble : faz ? M.wood : new THREE.MeshStandardMaterial({ color: 0x4d5162, roughness: 0.88, side: THREE.DoubleSide }); // tom do tabuleiro do viaduto (render/bigactions.js)
  if (blend) for (let q = 1; q < runs.length; q++) {
    const A = runs[q - 1], B = runs[q], back = B.cls === 'vao', src = back ? B : A, dst = back ? A : B;
    if (A.cls === 'unmarked' || B.cls === 'unmarked') continue; // na praia a rua acaba no meio-fio (render/streetkit.js segue a avenida)
    const len = Math.min(72, (dst.b - dst.a) * ds * 0.8), i0 = B.a, dir = back ? -1 : 1, vSc = src.cls === 'cobble' ? 12.8 : 6.4, uSc = /dirt|cobble/.test(src.cls) ? 12.8 : 6.4;
    const berm = src.cls === 'dirt' ? M.dirt : src.cls === 'vao' ? M.vao : M.verge;
    for (const [m, o0, o1, us] of [[M[src.cls], (k) => -HWf(k), HWf, uSc], [berm, HWf, EDGEf, 12.8], [berm, (k) => -EDGEf(k), (k) => -HWf(k), 12.8]]) add(fadeGeo(Math.ceil(len / 2), us === 12.8 && m === berm ? 2 : 10, (t, c) => {
      const f = i0 + (dir * t * len) / ds, k = ((Math.round(f) % N) + N) % N, d = o0(k) + (o1(k) - o0(k)) * c;
      return [X[k] + NX[k] * d, ELEV[k] + 0.09, Z[k] + NZ[k] * d, d / us, (Math.round(f) * ds) / vSc, Math.abs(d) > EDGEf(k) - 0.1 ? Math.max(0, 1 - t * 4) : 1];
    }), fadeMat(m));
  }
  if (eu) for (const r of runs) if (r.cls === 'vao') { const m = add(strip(r.a, r.b, (k) => -EDGEf(k), EDGEf, 0.03, 12.8, 12.8), M.cobble); eu.span = m; } // calcamento da ponte que cai
  const BR = blend ? { dirt: M.dirt.clone(), cobble: M.cobble.clone(), asphalt: M.asphalt.clone(), cement: (M.cement || M.verge).clone(), tile: (M.cement || M.verge).clone() } : null; // desvio colado no relevo: ganha do terreno, perde da pista
  if (town) BR.tile.color.set(0xfff1dc); // galeria: piso claro de loja
  if (blend) for (const m of Object.values(BR)) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; }
  // atalhos (track.branches): faixa de terra sobre o chao, um pouco abaixo do asfalto (nos cruzamentos o asfalto aparece por cima)
  for (const b of track.branches || []) {
    if ((eu || faz) && b.deck) continue; // tabuleiro proprio em europa.js
    if (faz && b.open) continue; // Fazenda: desvio por dentro da lavoura, sem estrada
    const pos = [], uv = [], idx = [], P = b.pts, ter = track.terrain, across = blend ? 8 : 1; // Rio: segue o relevo da ladeira na largura
    let v = 0;
    for (let k = 0; k < P.length; k++) {
      const p = P[k], q = P[Math.min(P.length - 1, k + 1)], o = P[Math.max(0, k - 1)];
      const tx = q.x - o.x, tz = q.z - o.z, l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l;
      if (k) v += Math.hypot(p.x - P[k - 1].x, p.z - P[k - 1].z);
      for (let j = 0; j <= across; j++) {
        const sg = (2 * j) / across - 1, x = p.x + nx * sg * b.hw, z = p.z + nz * sg * b.hw;
        pos.push(x, (ter && ter.contains(x, z) ? ter.heightAt(x, z) : 0) + (blend ? 0.1 : 0.012), z);
        uv.push(sg * b.hw / 12.8, v / 12.8);
      }
      if (k) for (let j = 0; j < across; j++) { const w = across + 1, a = (k - 1) * w + j; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const nrm = g.getAttribute('normal');
    for (let i = 0; i < nrm.count; i++) if (nrm.getY(i) < 0) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i));
    const ownFloor = rio && !/casas|escada/.test(b.cover);
    if (ownFloor || eu || faz) { // galeria, garagem e túnel: piso próprio que começa no meio-fio (na galeria, depois do calçadão)
      const keep = [], nr = track.newNear(), A = g.getIndex().array, c = [0, 0];
      for (let t = 0; t < A.length; t += 3) {
        for (const q of [0, 1]) c[q] = (pos[A[t] * 3 + q * 2] + pos[A[t + 1] * 3 + q * 2] + pos[A[t + 2] * 3 + q * 2]) / 3;
        track.nearest(c[0], c[1], -1, nr);
        if (nr.dist > EDGEf(nr.idx) - 0.4 && !(b.cover === 'galeria' && c[1] < 23)) keep.push(A[t], A[t + 1], A[t + 2]);
      }
      g.setIndex(keep);
    }
    if (blend && !ownFloor) for (const end of [0, 1]) { // boca do desvio: o piso da rua entra uns metros e some; onde os dois se encostam, a rua cobre
      const sE = end ? b.sTo : b.sFrom, clsE = classOf(((Math.round(sE / ds) % N) + N) % N), W = across + 1, nr = track.newNear(), over = [], id = (i, j) => (end ? P.length - 1 - i : i) * W + j;
      let n = 1, l = 0;
      for (; n < P.length * 0.45; n++) {
        const i = end ? P.length - 1 - n : n, j = end ? i + 1 : i - 1; l += Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z);
        track.nearest(P[i].x, P[i].z, -1, nr);
        if (l > 58 && nr.dist > EDGEf(nr.idx) + b.hw + 5) break;
      }
      for (let i = 0; i <= n; i++) for (let j = 0; j <= across; j++) { const v0 = id(i, j) * 3; track.nearest(pos[v0], pos[v0 + 2], -1, nr); over.push([classOf(nr.idx), Math.min(1, Math.max(0, 1 - (nr.dist - EDGEf(nr.idx)) / 5)), nr.dist < EDGEf(nr.idx) - 0.4]); }
      for (const cls of new Set([clsE, ...over.map((o) => o[0])])) {
        if (!M[cls]) continue;
        add(fadeGeo(n, across, (t, c) => {
          const i = Math.round(t * n), j = Math.round(c * across), v0 = id(i, j), o = over[i * W + j];
          return [pos[v0 * 3], pos[v0 * 3 + 1] + 0.05, pos[v0 * 3 + 2], uv[v0 * 2] * 2, uv[v0 * 2 + 1] * 2, (eu || faz) && o[2] ? 0 : cls === clsE ? 1 : 0, (eu || faz) && o[2] ? 0 : o[0] === cls ? o[1] : 0];
        }), fadeMat(M[cls]));
      }
    }
    add(g, eu ? ({ descida: BR.dirt, escada: BR.cobble, galeria: BR.asphalt, alfandega: BR.asphalt }[b.cover] || BR.cement) : rio ? ({ casas: BR.dirt, escada: BR.cobble, tunel: BR.cement, garagem: BR.cement, galeria: BR.tile }[b.cover] || BR.asphalt) : (BR || M).dirt);
  }
  // tracejado central (so asfalto/terra)
  {
    const pos = [], idx = [];
    let vi = 0;
    for (let s = 0; s < L; s += 12) {
      const i0 = Math.floor(s / ds) % N;
      if (BRIDGE[i0] || SURFACE[i0] !== 0 || onLaje(i0) || onCement(i0) || (rio && UNM?.[i0]) || (eu && classOf(i0) !== 'asphalt')) continue;
      const i1 = (i0 + 5) % N;
      const w = 0.3;
      for (const [k, sg] of [[i0, 1], [i1, 1]]) {
        pos.push(X[k] + NX[k] * w, ELEV[k] + 0.06, Z[k] + NZ[k] * w, X[k] - NX[k] * w, ELEV[k] + 0.06, Z[k] - NZ[k] * w);
      }
      idx.push(vi, vi + 2, vi + 1, vi + 1, vi + 2, vi + 3); // 2.0: face para cima (a ordem antiga deixava o tracejado de costas, iluminado por baixo)
      vi += 4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const n = g.getAttribute('normal');
    for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    const mm = add(g, new THREE.MeshStandardMaterial({ color: eu ? 0xd8d2c8 : 0xffd23a, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { receive: false });
    mm.name = 'dashes';
  }

  // taludes/fachada laterais onde a pista fica acima do chao (terra, ponte de aco ou carreta)
  {
    const build = (pred, bottomOf) => {
      const pos = [], idx = [];
      let open = false, lastK = -1;
      const capAt = (k) => {
        // tampa da ponta abrupta (labio do salto): fecha o corte transversal
        if (ELEV[k] < 0.5) return;
        const b = pos.length / 3;
        const o = EDGEf(k), y0 = ELEV[k] + 0.02, yb = bottomOf(k);
        for (const sg of [1, -1]) pos.push(X[k] + NX[k] * o * sg, y0, Z[k] + NZ[k] * o * sg, X[k] + NX[k] * o * sg, yb, Z[k] + NZ[k] * o * sg);
        idx.push(b, b + 1, b + 3, b, b + 3, b + 2);
      };
      for (let i = 0; i <= N; i++) {
        const k = i % N;
        const ok = ELEV[k] >= 0.02 && pred(k);
        if (!ok) { if (open && lastK >= 0) capAt(lastK); open = false; continue; }
        for (const sg of [1, -1]) {
          const o = EDGEf(k) * sg, bottom = bottomOf(k);
          pos.push(X[k] + NX[k] * o, ELEV[k] + 0.02, Z[k] + NZ[k] * o, X[k] + NX[k] * o, bottom, Z[k] + NZ[k] * o);
        }
        const n4 = pos.length / 3;
        if (open) {
          const a = n4 - 8; // quatro vertices do passo anterior, quatro deste
          idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); // lado +
          idx.push(a + 2, a + 3, a + 6, a + 3, a + 7, a + 6); // lado -
        }
        open = true;
        lastK = k;
      }
      if (!pos.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const uv = [];
      for (let i = 0; i < pos.length / 3; i++) uv.push(pos[i * 3] / 6, (pos[i * 3 + 1]) / 3);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const gd = build((k) => !BRIDGE[k] && !HSK[k] && !UNM?.[k], (k) => 0);
    const gv = build((k) => HSK[k] === 2, (k) => Math.max(0, ELEV[k] - 1.4));
    const gb = build((k) => BRIDGE[k] === 1 && ELEV[k] < 6 && !desert && !BIGB[k], () => -1.3);
    const gt = build((k) => HSK[k] === 1, () => 0.4);
    if (gd) add(gd, snow || desert || volcano ? M.skirt : city ? new THREE.MeshStandardMaterial({ map: TX.concreteTexture(), roughness: 0.9, side: THREE.DoubleSide }) : mountain ? new THREE.MeshStandardMaterial({ map: TX.rockDetailTexture(), color: 0x8b8e98, roughness: 1, side: THREE.DoubleSide }) : skirtDirt);
    if (gv) add(gv, new THREE.MeshStandardMaterial({ map: TX.concreteTexture(), roughness: 0.9, side: THREE.DoubleSide }));
    if (gb) add(gb, volcano ? M.skirt : theme.kind === 'farm' || coast || desert ? M.logs : new THREE.MeshStandardMaterial({ map: TX.steelTexture(), roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }));
    if (gt) add(gt, new THREE.MeshStandardMaterial({ map: TX.steelTexture(), color: 0xff9a3c, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }), { cast: true });
  }

  // piso das zonas abertas (praca, beco, lote ao lado da pista): calcada no lado sem muro
  for (const z of track.def.openZones || []) {
    const w = z.floor ?? 24;
    if (!w) continue;
    const a = Math.floor(z.from * N);
    let b = Math.ceil(z.to * N);
    if (z.to < z.from) b += N;
    for (const sg of z.side === 0 || z.side === undefined ? [-1, 1] : [z.side]) {
      add(strip(a, b, (k) => sg * EDGEf(k), (k) => sg * (EDGEf(k) + w), 0.008, 12.8, 6.4), M.verge);
    }
  }
  // praia: faixa de areia entre a estrada e o mar (`gap`), faixa do lado de terra e ESPUMA das ondas que sobem na areia
  const foams = [];
  for (const c of track.def.chasms || []) {
    if (!c.water) continue;
    const a = Math.floor(c.from * N);
    let b = Math.ceil(c.to * N);
    if (c.to < c.from) b += N;
    const sg = c.side === 1 ? 1 : -1;
    // `strip` exige o menor deslocamento primeiro (senao o enrolamento inverte e a faixa fica sem luz)
    const lo = (f, g2) => (k) => Math.min(sg * f(k), sg * g2(k)), hi = (f, g2) => (k) => Math.max(sg * f(k), sg * g2(k));
    // (a areia ao redor da praia vem da cor do terreno: transicao suave para o pasto, sem faixas de borda dura)
    // ondas: faixa estreita que sobe na areia e outra mais larga e lenta no mar
    for (const [w0, w1, tex, op, name] of [[-9, 7, TX.foamTexture(), 0.9, 'near'], [8, 70, TX.foamTexture(), 0.45, 'far']]) {
      const f0 = (k) => EDGEf(k) + track.CHG[k] + w0, f1 = (k) => EDGEf(k) + track.CHG[k] + w1;
      const m = add(strip(a, b, lo(f0, f1), hi(f0, f1), name === 'near' ? 0.05 : -0.85, (w1 - w0) / (name === 'near' ? 1 : 2.5), 9, 2, true), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, fog: true }), { receive: false });
      foams.push({ tex, mat: m.material, name, op, sg });
    }
  }
  // rodas das carretas (colinas com skin 'truck'): eixos duplos sob a plataforma, nos dois lados
  {
    const wm = [];
    const Ltot = track.length;
    for (const h of track.def.hills || []) {
      if (h.skin !== 'truck') continue;
      const a = h.from * Ltot, flat = ((((h.to - h.from) % 1) + 1) % 1) * Ltot;
      const spots = flat > 6 ? [0.18, 0.5, 0.82].map((f) => a + flat * f) : [a - 3, a - 8]; // carreta sem plataforma plana: rodas sob a ponta da rampa
      for (const s0 of spots) for (const dd of [-0.9, 0.9]) {
        const p = track.pointAt(s0 + dd);
        const yaw = Math.atan2(p.tz, p.tx), k = p.idx;
        if (track.elevAt(s0 + dd) < 2.7) continue;
        for (const sg of [-1, 1]) wm.push(matrix(p.x + p.nx * sg * (EDGEf(k) - 0.7), 1.3, p.z + p.nz * sg * (EDGEf(k) - 0.7), yaw, 1, 1, 1));
      }
    }
    if (wm.length) {
      const wg = new THREE.CylinderGeometry(1.3, 1.3, 1.1, 14).rotateX(Math.PI / 2);
      group.add(instanced(wg, new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.9 }), wm));
    }
  }

  // ------------------------------------------------------------ rio e terreno
  const W = RIVER_HALF;
  const bridgeRuns = [];
  {
    let i = 0;
    while (i < N && BRIDGE[i]) i++; // avanca ate fora da ponte (se comecar dentro)
    const start = i;
    let cur = null;
    for (let n = 0; n < N; n++) {
      const k = (start + n) % N;
      if (BRIDGE[k]) { if (!cur) { cur = []; bridgeRuns.push(cur); } cur.push(k); } else cur = null;
    }
    if (!BRIDGE.some((v) => v)) bridgeRuns.length = 0;
  }
  // precipicios: faixas ao lado da pista, da borda (+gap) ate `width`; viram furos no terreno (poligonos).
  // Os de agua (`water`, o oceano) ganham a superficie da agua; os demais o fundo preto.
  const chasmPolys = [], seaPolys = [];
  if (track.hasChasm) {
    for (const water of [0, 1]) for (const sg of [-1, 1]) {
      let run = [];
      const flush = () => {
        if (run.length > 1) {
          const pick = run.filter((_, j) => j % 3 === 0 || j === run.length - 1);
          const pts = [];
          for (const k of pick) pts.push([X[k] + NX[k] * sg * (EDGEf(k) + track.CHG[k]), Z[k] + NZ[k] * sg * (EDGEf(k) + track.CHG[k])]);
          for (const k of pick.slice().reverse()) pts.push([X[k] + NX[k] * sg * (EDGEf(k) + track.CHW[k]), Z[k] + NZ[k] * sg * (EDGEf(k) + track.CHW[k])]);
          (water ? seaPolys : chasmPolys).push(pts);
        }
        run = [];
      };
      for (let i = 0; i < N; i++) {
        const c = track.CH[i];
        if ((c === sg || c === 2) && track.CHWATER[i] === water) run.push(i); else flush();
      }
      flush();
    }
  }
  // ravinas rasas (`ditches`): furo na grama + malha com o perfil do barranco (o mesmo da simulacao)
  const ditchPolys = [], ditchRuns = [];
  if (track.hasDitch) for (const sg of [-1, 1]) {
    let run = [];
    const flush = () => {
      if (run.length > 1) {
        const pts = [];
        for (const k of run) pts.push([X[k] + NX[k] * sg * (EDGEf(k) - 0.3), Z[k] + NZ[k] * sg * (EDGEf(k) - 0.3)]);
        for (const k of run.slice().reverse()) pts.push([X[k] + NX[k] * sg * (EDGEf(k) + track.DITW[k] + 0.3), Z[k] + NZ[k] * sg * (EDGEf(k) + track.DITW[k] + 0.3)]);
        ditchPolys.push(pts); ditchRuns.push({ run, sg });
      }
      run = [];
    };
    for (let i = 0; i < N; i++) if (track.DITCH[i] === sg) run.push(i); else flush();
    flush();
  }
  const riverMat = makeWaterMaterial({ depth: false, flat: 2.6 });
  const holes = [];
  const poly = [];
  for (const run of bridgeRuns) {
    const pts = [];
    const pick = run.filter((_, j) => j % 2 === 0 || j === run.length - 1);
    const wave = (k, s) => W + Math.sin(k * 0.075 + s) * 3.2 + Math.cos(k * 0.17 + s * 2.1) * 1.6;
    for (const k of pick) { const w = wave(k, 0); pts.push([X[k] + NX[k] * w, Z[k] + NZ[k] * w]); }
    for (const k of pick.slice().reverse()) { const w = wave(k, 1.9); pts.push([X[k] - NX[k] * w, Z[k] - NZ[k] * w]); }
    poly.push(pts);
  }
  if (useTerrain) { poly.length = 0; chasmPolys.length = 0; seaPolys.length = 0; } // o terreno ja tem rio, mar e fossos
  if (!useTerrain) {
    // centro e tamanho da area
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < N; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R = GROUND_R;
    const shape = new THREE.Shape();
    shape.moveTo(cx - R, -(cz - R)); shape.lineTo(cx + R, -(cz - R)); shape.lineTo(cx + R, -(cz + R)); shape.lineTo(cx - R, -(cz + R)); shape.closePath();
    for (const pts of poly) {
      const h = new THREE.Path();
      pts.forEach(([x, z], i) => (i ? h.lineTo(x, -z) : h.moveTo(x, -z)));
      h.closePath();
      shape.holes.push(h);
      holes.push(pts);
    }
    for (const pts of [...chasmPolys, ...seaPolys, ...ditchPolys]) {
      const h = new THREE.Path();
      pts.forEach(([x, z], i) => (i ? h.lineTo(x, -z) : h.moveTo(x, -z)));
      h.closePath();
      shape.holes.push(h);
    }
    const gg = new THREE.ShapeGeometry(shape);
    gg.rotateX(-Math.PI / 2);
    const grassT = city ? TX.cityGroundTexture() : mountain ? TX.rockGroundTexture() : TX.grassTexture();
    grassT.repeat.set(1 / 9, 1 / 9);
    const uv = gg.getAttribute('uv'), p = gg.getAttribute('position');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: grassT, roughness: 1 }));
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    group.add(ground);
    // fundo das ravinas: grama nas bordas escurecendo para terra no fundo
    for (const { run, sg } of ditchRuns) {
      const COLS = 14, pos = [], col = [], uvs = [], idx = [];
      const cG = new THREE.Color(0xffffff), cD = new THREE.Color(0x9a7650);
      run.forEach((k, r) => {
        for (let c = 0; c <= COLS; c++) {
          const a = -0.3 + (track.DITW[k] + 0.6) * (c / COLS), off = sg * (EDGEf(k) + a);
          const y = ditchY(a, track.DITW[k], track.DITD[k] * track.DITK[k]) - 0.02;
          const x = X[k] + NX[k] * off, z = Z[k] + NZ[k] * off;
          pos.push(x, y, z); uvs.push(x, -z);
          const t = Math.min(1, -y / 3);
          col.push(cG.r + (cD.r - cG.r) * t, cG.g + (cD.g - cG.g) * t, cG.b + (cD.b - cG.b) * t);
          if (r && c) { const q = r * (COLS + 1) + c; idx.push(q - COLS - 2, q - 1, q - COLS - 1, q - 1, q, q - COLS - 1); }
        }
      });
      const dg = new THREE.BufferGeometry();
      dg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      dg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      dg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      dg.setIndex(sg > 0 ? idx : idx.map((_, j) => idx[j - (j % 3) + 2 - (j % 3)]));
      dg.computeVertexNormals();
      const dm = new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ map: grassT, vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
      dm.receiveShadow = true;
      group.add(dm);
    }

    // agua + barrancos inclinados suaves (rio da ponte e oceano)
    for (const pts of [...holes, ...seaPolys]) {
      const wg = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))));
      wg.rotateX(-Math.PI / 2);
      const wuv = wg.getAttribute('uv'), wp = wg.getAttribute('position');
      for (let i = 0; i < wuv.count; i++) wuv.setXY(i, wp.getX(i) / 14, wp.getZ(i) / 14);
      const water = new THREE.Mesh(wg, riverMat);
      water.position.y = WATER_Y;
      water.receiveShadow = true;
      group.add(water);
      // barranco inclinado: desce da grama ate abaixo da linha d'agua em rampa suave (sem parede vertical dura)
      const n = pts.length;
      let cx = 0, cz = 0;
      for (const [px, pz] of pts) { cx += px; cz += pz; }
      cx /= n; cz /= n;
      const bp = [], bi = [], buv = [], bcol = [];
      const cTop = new THREE.Color(0x5d8b3e), cMid = new THREE.Color(0x8a7554), cBot = new THREE.Color(0x5a6e58);
      for (let i = 0; i < n; i++) {
        const [x, z] = pts[i];
        const prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n];
        // normal apontando para dentro da agua (media das arestas)
        let tx = next[0] - prev[0], tz = next[1] - prev[1];
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl; tz /= tl;
        let inx = -tz, inz = tx;
        if (inx * (cx - x) + inz * (cz - z) < 0) { inx = -inx; inz = -inz; }
        bp.push(
          x - inx * 0.4, 0.01, z - inz * 0.4,
          x + inx * 2.2, WATER_Y + 0.18, z + inz * 2.2,
          x + inx * 5.2, WATER_Y - 0.65, z + inz * 5.2,
        );
        buv.push(i * 0.5, 0, i * 0.5, 0.5, i * 0.5, 1);
        bcol.push(cTop.r, cTop.g, cTop.b, cMid.r, cMid.g, cMid.b, cBot.r, cBot.g, cBot.b);
        const j = (i + 1) % n;
        const a0 = i * 3, b0 = j * 3;
        bi.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0, a0 + 1, a0 + 2, b0 + 1, a0 + 2, b0 + 2, b0 + 1);
      }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
      bg.setAttribute('uv', new THREE.Float32BufferAttribute(buv, 2));
      bg.setAttribute('color', new THREE.Float32BufferAttribute(bcol, 3));
      bg.setIndex(bi);
      bg.computeVertexNormals();
      group.add(new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: TX.grassDetailTexture(), vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })));
    }
  }
  // paredes de rocha e fundo escuro dos precipicios
  {
    const DEPTH = 80;
    const wallMat = new THREE.MeshStandardMaterial({ map: TX.dirtTexture(), color: 0x8a6a48, roughness: 1, side: THREE.DoubleSide });
    for (const pts of chasmPolys) {
      const bp = [], bi = [], buv = [];
      pts.forEach(([x, z], i) => {
        bp.push(x, -0.02, z, x, -DEPTH, z);
        buv.push(i * 0.5, 0, i * 0.5, DEPTH / 6);
        if (i) bi.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
      });
      const n = pts.length;
      bi.push(n * 2 - 2, n * 2 - 1, 0, n * 2 - 1, 1, 0);
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
      bg.setAttribute('uv', new THREE.Float32BufferAttribute(buv, 2));
      bg.setIndex(bi);
      bg.computeVertexNormals();
      group.add(new THREE.Mesh(bg, wallMat));
      const fg = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))));
      fg.rotateX(-Math.PI / 2);
      const floor = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0x07080c }));
      floor.position.y = -DEPTH;
      group.add(floor);
    }
  }
  if (useTerrain) {
    // chao so FORA da caixa do terreno (o terreno cobre o mapa todo, com mar e rios): quadrado com um furo retangular
    const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2, R = GROUND_R, [tx0, tz0, tx1, tz1] = track.terrain.box;
    const shape = new THREE.Shape();
    shape.moveTo(cx - R, -(cz - R)); shape.lineTo(cx + R, -(cz - R)); shape.lineTo(cx + R, -(cz + R)); shape.lineTo(cx - R, -(cz + R)); shape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(tx0 + 1, -(tz0 + 1));
    if (eu) for (const [x, z] of [[tx0 + 1, -312], [cx - R + 1, -312], [cx - R + 1, -58], [tx0 + 1, -58]]) hole.lineTo(x, -z); // o rio segue ate o horizonte
    if (rio) { // o oceano segue ate o horizonte, na frente e dos dois lados da caixa do terreno
      const sh = track.def.terrain.ocean.shore, zl = sh[0][1], zr = sh.at(-1)[1], x0 = cx - R + 1, x1 = cx + R - 1, z0 = cz - R + 1;
      hole.curves.length = 0; hole.moveTo(tx0 + 1, -zl);
      for (const [x, z] of [[x0, zl], [x0, z0], [x1, z0], [x1, zr], [tx1 - 1, zr]]) hole.lineTo(x, -z);
      hole.lineTo(tx1 - 1, -(tz1 - 1)); hole.lineTo(tx0 + 1, -(tz1 - 1)); hole.closePath();
      const sea = new THREE.Shape([[x0, z0], [x1, z0], [x1, zr], [tx1, zr], [tx1, tz0], [tx0, tz0], [tx0, zl], [x0, zl]].map(([x, z]) => new THREE.Vector2(x, -z)));
      const far = new THREE.Mesh(new THREE.ShapeGeometry(sea).rotateX(-Math.PI / 2), rio.sea = makeWaterMaterial({ depth: false, flat: 14 }));
      far.position.y = -1.1; far.renderOrder = 2; group.add(far);
    } else {
      hole.lineTo(tx0 + 1, -(tz1 - 1)); hole.lineTo(tx1 - 1, -(tz1 - 1)); hole.lineTo(tx1 - 1, -(tz0 + 1)); hole.closePath();
    }
    shape.holes.push(hole);
    const gg = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
    const uv = gg.getAttribute('uv'), gp = gg.getAttribute('position');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, gp.getX(i) / 11, gp.getZ(i) / 11);
    const dt = TX.rockDetailTexture();
    const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: snow ? SNOW.snowDetailTexture() : desert ? DESERT.desertRockTexture()  : volcano ? TX.grassDetailTexture() : dt, color: snow ? 0xf2f6fa : desert ? 0x9b4623 : volcano ? 0x3f8a34 : GROUND_COLOR, roughness: 1 }));
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    if (volcano) { ground.material = new THREE.MeshStandardMaterial({ color: 0x1b7fa3, roughness: 0.25, metalness: 0.1 }); ground.position.y = -1.1; } // ilha: mar aberto ate o horizonte
    group.add(ground);
  } else if (!poly.length && !chasmPolys.length && !seaPolys.length) {
    const gg = new THREE.PlaneGeometry(GROUND_R * 2, GROUND_R * 2).translate((bx0 + bx1) / 2, (bz0 + bz1) / 2, 0).rotateX(-Math.PI / 2);
    const grassT = city ? TX.cityGroundTexture() : mountain ? TX.rockGroundTexture() : TX.grassTexture();
    grassT.repeat.set(GROUND_R * 2 / 9, GROUND_R * 2 / 9);
    const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: grassT, roughness: 1 }));
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    group.add(ground);
  }

  // montanhas: malha do terreno (sim/terrain.js) cobrindo o mapa + agua (mar, rios, desfiladeiro) + vegetacao decorativa
  let terrainView = null;
  if (useTerrain) {
    terrainView = buildTerrainView(track, { low, fast: fast || snow || desert || volcano || !!town });
    if (snow) terrainView.decor = SNOW.snowTerrain(terrainView, track, { low, fast }); // neve, gelo e vegetacao propria
    if (desert) { terrainView.decor = DESERT.desertTerrain(terrainView, track, { low, fast }); track.terrainMat = terrainView.mesh.material; track.terrainMesh = terrainView.mesh; } // arenito; a capa do tunel usa o mesmo material
    if (volcano) terrainView.decor = VOLCANO.volcanoTerrain(terrainView, track, { low, fast }); // basalto e lago de lava
    terrainView.mesh.material.userData.last = 1; // desenhado depois dos outros opacos (scene.js)
    tileGround(group, terrainView.mesh);
    if (terrainView.water) group.add(terrainView.water);
    if (terrainView.lava) group.add(terrainView.lava);
    if (terrainView.decor) decor.add(terrainView.decor);
  }
  if (rio) // chao que o missil queima
    { for (const m of new Set([...Object.values(M), ...Object.values(BR), terrainView?.mesh.material])) if (m?.isMeshStandardMaterial) rio.charred(m); }
  // pilares do viaduto (colinas com skin 'viaduct')
  {
    const pil = [], beams = [];
    const stepP = Math.round(18 / ds);
    for (let k = 0; k < N; k += stepP) {
      if (HSK[k] !== 2 || ELEV[k] < 2.2) continue;
      const yaw = Math.atan2(TZs[k], TXs[k]);
      const h = ELEV[k] - 1.2;
      for (const sg of [-1, 1]) pil.push(matrix(X[k] + NX[k] * sg * (HWf(k) * 0.6), h / 2, Z[k] + NZ[k] * sg * (HWf(k) * 0.6), yaw, 2.2, h, 2.2));
      beams.push(matrix(X[k], ELEV[k] - 1.8, Z[k], yaw, 2.0, 1.0, EDGEf(k) * 2));
    }
    if (pil.length) {
      const cm = new THREE.MeshStandardMaterial({ map: TX.concreteTexture(), roughness: 0.9 });
      group.add(instanced(new THREE.BoxGeometry(1, 1, 1), cm, pil));
      group.add(instanced(new THREE.BoxGeometry(1, 1, 1), cm, beams));
    }
  }
  // ------------------------------------------------------------ pilares da ponte
  {
    const pil = [], beams = [];
    // pistas por baixo da ponte (a ponte alta passa por cima da espiral): sem pilar em cima delas
    const lowG = new Map(), LG = 24, lkey = (cx, cz) => cx * 73856093 ^ cz * 19349663;
    for (let i = 0; i < N; i += 2) {
      if (BRIDGE[i] && ELEV[i] > 6) continue;
      const kk = lkey(Math.floor(X[i] / LG), Math.floor(Z[i] / LG));
      if (!lowG.has(kk)) lowG.set(kk, []);
      lowG.get(kk).push(i);
    }
    const underRoad = (k) => {
      if (ELEV[k] < 6) return false;
      const cx = Math.floor(X[k] / LG), cz = Math.floor(Z[k] / LG);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        for (const i of lowG.get(lkey(cx + a, cz + b)) || []) {
          if (ELEV[i] < ELEV[k] - 3 && Math.hypot(X[i] - X[k], Z[i] - Z[k]) < EDGEf(i) + 6) return true;
        }
      }
      return false;
    };
    const high = [];
    for (const run of eu || faz ? [] : bridgeRuns) { // Europa: arcos e trelica em europaMarks.js
      const hi = ELEV[run[Math.floor(run.length / 2)]] > 6;
      for (let j = 0; j < run.length; j += Math.round((hi ? 30 : 18) / ds)) {
        const k = run[j];
        if (underRoad(k) || (desert && BRIDGE[k] === 1) || BIGB[k]) continue; // ponte bamba: sem pilar
        const yaw = Math.atan2(TZs[k], TXs[k]);
        const h = ELEV[k] + 2.4, wd = ELEV[k] > 6 ? 3 : 1.8;
        for (const sg of [-1, 1]) {
          const o = sg * (HWf(k) * 0.62);
          pil.push(matrix(X[k] + NX[k] * o, ELEV[k] - h / 2 + 0.1, Z[k] + NZ[k] * o, yaw, wd, h, wd));
        }
        beams.push(matrix(X[k], ELEV[k] - 1, Z[k], yaw, 1.6, 1.4, EDGEf(k) * 2));
      }
      if (hi) high.push(run);
    }
    // ponte alta: laje inferior continua (sem a cortina de aco ate o chao)
    // viaduto de pedra (deserto): laje e pilares de rocha em vez de aco
    const PM = desert ? new THREE.MeshStandardMaterial({ map: TX.rockDetailTexture(), color: 0xc98a5e, roughness: 1, side: THREE.DoubleSide }) : volcano ? new THREE.MeshStandardMaterial({ map: VOLCANO.volcanoRockTexture(), color: 0x6a5450, roughness: 1, side: THREE.DoubleSide }) : M.steel; // vulcao: viaduto de basalto
    for (const run of high) add(strip(run[0], run[run.length - 1] + 1, (k) => -EDGEf(k), (k) => EDGEf(k), -1.4, 6.4, 6.4), PM);
    if (pil.length) {
      group.add(instanced(new THREE.BoxGeometry(1, 1, 1), PM, pil));
      group.add(instanced(new THREE.BoxGeometry(1, 1, 1), PM, beams));
    }
  }

  // ------------------------------------------------------------ muros por trecho
  {
    const posts = [], rails = [], diags = [];
    const lposts = [], lrails = [], pickets = [], jersey = [];
    const H = 6.2, seg = Math.round(6 / ds);
    // sem cerca na beira do precipicio: nem no trecho, nem nos ~12 u antes/depois dele
    const nearChasm = (k, sg) => {
      const m = Math.ceil(12 / ds);
      for (let q = -m; q <= m; q++) { const k2 = (k + q + N) % N, c = track.CH[k2]; if (c === sg || c === 2 || (track.DITCH && track.DITCH[k2] === sg)) return true; }
      return false;
    };
    for (const r of runs) {
      if (r.cls === 'unmarked') continue; // trecho aberto sem cerca de metal (guiado pelo cenario)
      const isBridge = !!BRIDGE[r.a];
      if (isBridge && (eu || faz || rio || BIGB[r.a])) continue; // ponte de acao grande: guarda-corpo proprio (no Rio a trelica seguia rua afora, sem colisao)
      for (const sg of [-1, 1]) {
        let flip = 1;
        for (let i = r.a; i < r.b; i += seg) {
          const j = Math.min(i + seg, r.b);
          const k0 = i % N, k1 = j % N;
          if (track.OPEN[k0] & (sg > 0 ? 2 : 1)) continue; // zona aberta: sem muro
          const o = (EDGEf(k0) + 0.45) * sg, o1 = (EDGEf(k1) + 0.45) * sg;
          const wst = track.wallStyle(k0);
          const x0 = X[k0] + NX[k0] * o, z0 = Z[k0] + NZ[k0] * o, y0 = ELEV[k0];
          const x1 = X[k1] + NX[k1] * o1, z1 = Z[k1] + NZ[k1] * o1, y1 = ELEV[k1];
          const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 1;
          const yaw = Math.atan2(dz, dx);
          if (isBridge && track.def.bridgeWalls !== false) { // pier da orla: sem guarda-corpo
            posts.push(matrix(x0, y0 + H / 2, z0, yaw, 0.9, H, 0.9));
            rails.push(matrix((x0 + x1) / 2, y0 + H, (z0 + z1) / 2, yaw, len, 0.85, 0.85));
            rails.push(matrix((x0 + x1) / 2, y0 + 0.5, (z0 + z1) / 2, yaw, len, 0.9, 0.9));
            const dl = Math.hypot(len, H - 0.5);
            diags.push(matrix((x0 + x1) / 2, y0 + H / 2 + 0.25, (z0 + z1) / 2, yaw, dl, 0.5, 0.5, flip * Math.atan2(H - 0.5, len)));
            flip = -flip;
          } else if (wst === 'jersey') {
            jersey.push(matrix((x0 + x1) / 2, y0 + 0.55, (z0 + z1) / 2, yaw, len + 0.1, 1.1, 0.7));
          } else if (wst === 'fence' && track.RAILS[k0] && SURFACE[k0] !== 8 && !nearChasm(k0, sg) && !onBranch((x0 + x1) / 2, (z0 + z1) / 2, 2)) { // sem cerca na praia nem na boca do atalho
            const bk = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: y0, kind: 'iron', broken: false, parts: [['lposts', lposts.length], ['lrails', lrails.length], ['lrails', lrails.length + 1]] };
            if (eu) { // parapeito de pedra no lugar da grade
              lposts.push(matrix(x0, y0 + 0.75, z0, yaw, 1, 1.5, 1)); lrails.push(matrix((x0 + x1) / 2, y0 + 0.5, (z0 + z1) / 2, yaw, len, 1, 0.62), matrix((x0 + x1) / 2, y0 + 1.08, (z0 + z1) / 2, yaw, len, 0.18, 0.84));
              breakables.push(bk); continue;
            }
            lposts.push(matrix(x0, y0 + 1.8, z0, yaw, 0.38, 3.6, 0.38));
            lrails.push(matrix((x0 + x1) / 2, y0 + 3.0, (z0 + z1) / 2, yaw, len, 0.16, 0.16));
            lrails.push(matrix((x0 + x1) / 2, y0 + 1.1, (z0 + z1) / 2, yaw, len, 0.16, 0.16));
            for (let q = 0.0; q < 1; q += 1 / 3) {
              const px = x0 + dx * q, pz = z0 + dz * q;
              bk.parts.push(['pickets', pickets.length]);
              pickets.push(matrix(px, y0 + 1.5, pz, yaw, 0.12, 3.0, 0.12));
            }
            breakables.push(bk);
          }
        }
      }
    }
    const box = new THREE.BoxGeometry(1, 1, 1);
    if (posts.length) {
      group.add(instanced(box, M.steel, posts));
      group.add(instanced(box, M.steel, rails));
      group.add(instanced(box, M.steel, diags));
    }
    if (jersey.length) group.add(instanced(box, new THREE.MeshStandardMaterial({ map: TX.concreteTexture(), roughness: 0.9 }), jersey));
    if (lposts.length) {
      const mat = eu ? new THREE.MeshStandardMaterial({ map: TX.rockDetailTexture(), color: 0xe6d3b4, roughness: 0.95 }) : M.iron;
      group.add((meshes.lposts = instanced(box, mat, lposts)));
      group.add((meshes.lrails = instanced(box, mat, lrails)));
      if (pickets.length) group.add((meshes.pickets = instanced(box, M.iron, pickets)));
    }
  }

  // ------------------------------------------------------------ montanha: parede solida (`solidWalls`) + encosta rochosa com neve
  if (!fast) for (const w of track.def.solidWalls || []) {
    const a = Math.floor(w.from * N);
    let b = Math.ceil(w.to * N);
    if (w.to < w.from) b += N;
    const seg = Math.max(1, Math.round(7 / ds));
    const rockT = TX.rockDetailTexture();
    const blocks = [];
    for (const sg of w.side === 0 || w.side === undefined ? [-1, 1] : [w.side === 1 ? 1 : -1]) {
      for (let i = a; i < b; i += seg) {
        const k0 = i % N, k1 = Math.min(i + seg, b) % N;
        const o = (EDGEf(k0) + 1.6) * sg, o1 = (EDGEf(k1) + 1.6) * sg;
        const x0 = X[k0] + NX[k0] * o, z0 = Z[k0] + NZ[k0] * o, x1 = X[k1] + NX[k1] * o1, z1 = Z[k1] + NZ[k1] * o1;
        const len = Math.hypot(x1 - x0, z1 - z0) + 0.4, yaw = Math.atan2(z1 - z0, x1 - x0);
        if (desert) { // canion: a parede e o proprio relevo; no pe dela so pedras soltas irregulares (nada de bloco quadrado)
          if (rng() < 0.55) { const s = 1.6 + rng() * 2.6; blocks.push(matrix((x0 + x1) / 2 + NX[k0] * sg * 1.5, ELEV[k0] + s * 0.25, (z0 + z1) / 2 + NZ[k0] * sg * 1.5, rng() * 6.28, s * 1.3, s, s * 1.1)); }
          continue;
        }
        const h = volcano ? 9.5 + rng() * 5.0 : 5 + rng() * 3;
        blocks.push(matrix((x0 + x1) / 2, ELEV[k0] + h / 2 - 0.5, (z0 + z1) / 2, yaw, len, h, 3 + rng() * 1.5));
      }
    }
    group.add(instanced(desert ? new THREE.DodecahedronGeometry(0.62, 0) : new THREE.BoxGeometry(1, 1, 1), (desert || volcano) && M.wallRock ? M.wallRock : new THREE.MeshStandardMaterial({ map: rockT, color: 0xb9bcc6, roughness: 1 }), blocks));
  }

  // ------------------------------------------------------------ largada: linha, vagas e portico
  let gantry = null;
  {
    const p0 = track.pointAt(0);
    const ang = Math.atan2(p0.tz, p0.tx);
    const y0 = track.elevAt(0);
    const cols = 2, rows = Math.round((HWf(0) * 2) / 1.6);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(3.2, HWf(0) * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TX.checkerTexture(cols, rows) }));
    line.position.set(p0.x, y0 + 0.07, p0.z);
    line.rotation.y = -ang;
    group.add(line);

    // vagas pintadas em "U" (abertas para a frente), uma por carro
    const slots = [];
    for (let i = 0; i < 8; i++) {
      const sl = gridSlot(i);
      const pr = -4 - sl.back;
      const p = track.pointAt(pr);
      const d = sl.side * HWf(0) * 0.36;
      const cx = p.x + p.nx * d, cz = p.z + p.nz * d, y = track.elevAt(pr) + 0.09;
      const yaw = Math.atan2(p.tz, p.tx);
      const bar = (lx, lz, sx, sz) => {
        const c = Math.cos(yaw), s = Math.sin(yaw);
        // local x = frente, local z = direita
        const wx = cx + c * lx + -s * lz, wz = cz + s * lx + c * lz;
        slots.push(matrix(wx, y, wz, yaw, sx, 0.05, sz));
      };
      bar(-2.3, 0, 0.25, 3.3);
      bar(-0.1, -1.6, 4.4, 0.25);
      bar(-0.1, 1.6, 4.4, 0.25);
    }
    group.add(instanced(new THREE.BoxGeometry(1, 1, 1), M.paint, slots, { cast: false, receive: false }));

    if (!faz) { // a largada da Fazenda e o portal de toras (render/fazenda.js)
    gantry = buildStartGantry(EDGEf(0) + 2.5);
    const pg = track.pointAt(9);
    gantry.group.position.set(pg.x, track.elevAt(9), pg.z);
    gantry.group.rotation.y = -Math.atan2(pg.tz, pg.tx);
    group.add(gantry.group);
    }
  }

  // ------------------------------------------------------------ cenario
  addScenery(group, track, { rng, low, bridgeRuns, W, edge: maxHW + vg, breakables, meshes, fast, decor, city });

  const cityView = !fast && city ? buildCity(track, { group, decor, rng, low, EDGEf }) : null; // chuva da cidade a noite
  const clubView = !fast && track.def.club ? buildClub(track, group, { low }) : null; // balada da Cidade Neon (render/club.js)
  if (!fast) buildStructures(track, decor, { low });
  const propsView = !fast && track.scenery?.props?.length ? new PropsView(track, decor, { low }) : null;
  const farmView = !fast && (theme.kind === 'farm' || track.def.lab) ? buildFarm(track, decor, { low, propsView }) : null; // lavouras e terreiro (render/farm.js)
  const kit = !fast && track.def.streets ? buildStreetKit(track, decor, { low }) : null; // 2.0: ruas, bloqueios, setas, cercas e postes
  if (!fast && !city && !town) {
  // montanhas rochosas laranja ao fundo
  {
    let cx = 0, cz = 0;
    for (let i = 0; i < N; i += 8) { cx += X[i]; cz += Z[i]; }
    cx /= Math.ceil(N / 8); cz /= Math.ceil(N / 8);
    let span = 0; // distancia do ponto mais longe da pista ao centro: as montanhas ficam alem disso
    for (let i = 0; i < N; i += 4) span = Math.max(span, Math.hypot(X[i] - cx, Z[i] - cz));
    if (desert) DESERT.buildDesertHorizon(decor, cx, cz, span, rng, low);
    else if (volcano) VOLCANO.buildVolcanoHorizon(decor, cx, cz, span, rng, low);
    else {
    const mats = [];
    const peaks = [];
    for (let i = 0; i < (low ? 8 : 16); i++) {
      const a = (i / (low ? 8 : 16)) * Math.PI * 2 + rng() * 0.3, r = Math.max(520, span + (mountain ? 200 : 300)) + rng() * 140;
      const h = mountain ? 180 + rng() * 170 : theme.kind === 'farm' ? 28 + rng() * 26 : 90 + rng() * 120, w = mountain ? 130 + rng() * 90 : theme.kind === 'farm' ? 240 + rng() * 140 : 110 + rng() * 80;
      if (coast && Math.sin(a) > -0.2) continue; // orla: morros so do lado de terra (o mar fica ao sul)
      peaks.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r, coast ? h * 0.42 : h, w]);
    }
    const mg = mergeGeometries(peaks.map(([x, z, h, w], i) => {
      // cone fechado e soldado: deslocamento so por coordenadas (nunca por indice k), zerado no pico -> sem fendas nem pontas rasgadas
      const g = new THREE.ConeGeometry(w, h, 16, 6, true);
      const pos = g.getAttribute('position');
      const ph1 = i * 1.7 + 0.4, ph2 = i * 2.9 + 1.1;
      for (let k = 0; k < pos.count; k++) {
        const px = pos.getX(k), py = pos.getY(k), pz = pos.getZ(k);
        const yNorm = (py + h / 2) / h; // 0 na base, 1 no cume
        const r = Math.hypot(px, pz);
        if (r > 1e-4) {
          const ang = Math.atan2(pz, px);
          const ridge = Math.sin(ang * 3 + ph1) * 0.14 + Math.cos(ang * 5 + ph2) * 0.08 + Math.sin(ang * 2 - ph2 + yNorm * 2.2) * 0.07;
          const taper = (1 - Math.pow(Math.max(0, yNorm), 1.5)) * Math.min(1, yNorm * 5 + 0.35);
          const scR = 1 + ridge * taper;
          pos.setXYZ(k, px * scR, py + ridge * h * 0.06 * taper, pz * scR);
        }
      }
      g.translate(x, h / 2 - 18, z);
      g.computeVertexNormals();
      if (coast) { // morros verdes de mata atlantica com topo rochoso
        const baseHex = [0x4f7f4a, 0x5d8c50, 0x466f44][i % 3];
        const c = colored(g, baseHex), cp = c.getAttribute('position'), cc = c.getAttribute('color');
        const cBase = new THREE.Color(baseHex), cTop = new THREE.Color(0x8a8f84);
        for (let k = 0; k < cp.count; k++) {
          const t = Math.max(0, Math.min(1, (cp.getY(k) + 18 - h * 0.7) / (h * 0.25)));
          if (t > 0) { const m = cBase.clone().lerp(cTop, t * 0.7); cc.setXYZ(k, m.r, m.g, m.b); }
        }
        return c;
      }
      if (mountain) {
        // rocha cinza-azulada com capa de neve natural (linha ondulada)
        const baseHex = [0x6f7684, 0x5f6675, 0x7a8190][i % 3];
        const c = colored(g, baseHex), cp = c.getAttribute('position'), cc = c.getAttribute('color');
        const cBase = new THREE.Color(baseHex), cSnow = new THREE.Color(0xf3f7ff);
        const snowLine = h * (snow ? 0.2 : 0.56);
        for (let k = 0; k < cp.count; k++) {
          const lx = cp.getX(k) - x, ly = cp.getY(k) + 18, lz = cp.getZ(k) - z;
          const wob = Math.sin(Math.atan2(lz, lx) * 4 + ph1) * h * 0.05;
          const t = Math.max(0, Math.min(1, (ly - (snowLine + wob)) / (h * 0.14)));
          if (t > 0) {
            const m = cBase.clone().lerp(cSnow, t);
            cc.setXYZ(k, m.r, m.g, m.b);
          }
        }
        return c;
      }
      if (theme.kind === 'farm') return colored(g, [0x7a8a8c, 0x6e8086, 0x86938f][i % 3]); // serras baixas azuladas ao longe
      // Ponte do Rio: montanhas alaranjadas com topo claro suave
      const baseHex = [0xc98a3c, 0xb8742f, 0xd89b4a][i % 3];
      const c = colored(g, baseHex), cp = c.getAttribute('position'), cc = c.getAttribute('color');
      const cBase = new THREE.Color(baseHex), cTop = new THREE.Color(0xe8c48c);
      for (let k = 0; k < cp.count; k++) {
        const ly = cp.getY(k) + 18;
        const t = Math.max(0, Math.min(1, (ly - h * 0.65) / (h * 0.3)));
        if (t > 0) { const m = cBase.clone().lerp(cTop, t * 0.65); cc.setXYZ(k, m.r, m.g, m.b); }
      }
      return c;
    }));
    decor.add(new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, fog: theme.kind !== 'farm' })));
    void mats;
    }
  }

  // nuvens
  {
    const ct = TX.cloudTexture();
    for (let i = 0; i < (low ? 6 : 14); i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, transparent: true, opacity: 0.9, fog: false, depthWrite: false }));
      const a = rng() * Math.PI * 2, r = 380 + rng() * 240;
      s.position.set(Math.cos(a) * r, 130 + rng() * 70, Math.sin(a) * r);
      s.scale.set(180 + rng() * 140, 80 + rng() * 40, 1);
      decor.add(s);
    }
  }
  }

  // detalhes de cenario (so visuais): fauna, flores, bandeirinhas, placas de curva...
  const details = fast || city || town ? null : buildDetails(track, { low });
  if (details) group.add(details.group);
  const living = fast ? null : buildLivingWorld(track, group, { low });
  const hazardsView = fast ? null : buildHazardsView(track, group); // onda/lava/pedras com aviso (render/hazards.js)

  // Depois dos ajustes de geometria e cor de cada bioma.
  if (meshes.scn) {
    const scn = meshes.scn;
    for (const key of ['crown', 'trunk', 'rockMesh']) {
      const source = scn[key];
      if (!source) continue;
      const items = key === 'rockMesh' ? scn.rock : scn.tree;
      tileInstances(decor, source, 180, (id, mesh, slot) => {
        items[id][key] = mesh;
        items[id].slot = slot;
      }, 0, 330); // na tela dividida, cada camera de kart pula os setores distantes
      source.removeFromParent();
      delete scn[key];
    }
  }

  const fenceSlots = {};
  for (const tag of ['wposts', 'wrailsA', 'wrailsB']) {
    const source = meshes[tag];
    if (!source) continue;
    const slots = fenceSlots[tag] = [];
    tileInstances(group, source, 150, (id, mesh, slot) => { slots[id] = { mesh, slot }; });
    source.removeFromParent();
    delete meshes[tag];
  }
  if (farmView) {
    fenceSlots.pasto = farmView.fence.slots;
    farmView.fence.list.forEach((f, k) => breakables.push({ ...f, kind: 'rustic', broken: false, parts: [0, 1, 2].map((j) => ['pasto', k * 3 + j]) }));
  }
  fenceSlots.placa = [...(kit?.signs || []), ...(details?.signs || [])]; // placas de curva, grandes e pequenas
  fenceSlots.placa.forEach((s, k) => breakables.push({ x: s.x, z: s.z, y: s.y, r: s.r, kind: 'iron', broken: false, parts: [['placa', k]] }));
  function hideFence(tag, id) {
    const part = fenceSlots[tag]?.[id];
    const mesh = part?.mesh || meshes[tag];
    if (!mesh) return;
    mesh.setMatrixAt(part?.slot ?? id, ZERO);
    mesh.instanceMatrix.needsUpdate = true;
  }
  const bkGrid = new Map();
  for (const bk of breakables) {
    const k = Math.floor(bk.x / BK_CELL) * 100003 + Math.floor(bk.z / BK_CELL);
    if (!bkGrid.has(k)) bkGrid.set(k, []);
    bkGrid.get(k).push(bk);
  }

  return {
    group,
    gantry,
    faz, // Fazenda: portoes e setas dos desvios (render/fazenda.js)
    eu, // Europa: rotas, nivel da agua e hora do dia (render/europa.js)
    /** Rio: estruturas ja derrubadas (portoes dos desvios abertos, baile em ruinas). */
    setBigDown(down) {
      rio?.setDown(down);
      if (track.def.baile) living?.endDance(down.includes(track.def.baile.action));
    },
    living, // 1.1.2: a garra pega pessoas e bichos (grab/hold/fling)
    /** Poder (explosao, whomp, missil, gelo) quebra todas as cercas no raio. Retorna os trechos quebrados. */
    breakFencesIn(x, z, r) {
      living?.blast(x, z, r);
      const broke = [];
      const n = Math.ceil(r / BK_CELL) + 1, cx = Math.floor(x / BK_CELL), cz = Math.floor(z / BK_CELL);
      for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
        const list = bkGrid.get((cx + a) * 100003 + (cz + b));
        if (!list) continue;
        for (const bk of list) {
          const d = Math.hypot(bk.x - x, bk.z - z);
          if (bk.broken || d > r) continue;
          bk.broken = true;
          for (const [tag, idx] of bk.parts) {
            hideFence(tag, idx);
          }
          broke.push({ x: bk.x, z: bk.z, y: bk.y, kind: bk.kind, dx: d > 0.1 ? (bk.x - x) / d : 1, dz: d > 0.1 ? (bk.z - z) / d : 0, speed: 14 });
        }
      }
      return broke;
    },
    /** Arvore/pedra destruida por um poder: some do cenario. */
    props: propsView,
    hazards: hazardsView,
    club: clubView, // Cidade Neon: `club.occupied` = algum carro dentro da balada (musica do DJ)
    farm: farmView, // Farm Jump: `farm.occupied` = algum carro no milharal (musica)
    /** Bomba de combustivel explodiu: troca pelo modelo queimado. */
    burnPump(idx) { propsView?.burn(idx); },
    hideScenery(kind, idx) {
      if (kind === 'orlapalm' || kind === 'orlalamp') { rio?.hideProp(idx); return; }
      if (kind === 'post') return;
      if (PROPS[kind]) { propsView?.hide(idx); return; }
      const s = meshes.scn;
      if (!s) return;
      const item = kind === 'tree' ? s.tree[idx] : kind === 'rock' ? s.rock[idx] : null;
      if (item) setObstacle(item, ZERO);
    },
    /** Gelo: arvore/pedra ficam azuladas. */
    freezeScenery(kind, idx) {
      const s = meshes.scn;
      const item = kind === 'tree' ? s?.tree[idx] : kind === 'rock' ? s?.rock[idx] : null;
      if (item) tintObstacle(item, ICE_TINT);
    },
    /** Nova rodada: tudo volta ao lugar (arvores, pedras, cores). Cercas quebradas continuam quebradas. */
    restoreScenery() {
      propsView?.restore(); rio?.restoreProps();
      farmView?.restore(); // milharal de pe de novo
      const s = meshes.scn;
      if (!s) return;
      for (const list of [s.tree, s.rock]) for (const item of list) {
        setObstacle(item, item.m);
        tintObstacle(item, item.c);
      }
    },
    /** Anima a agua e quebra cercas atravessadas por carros. Retorna os trechos quebrados ({x,z,y,kind,dx,dz,speed}). */
    update(t, cars = []) {
      if (terrainView?.waterMat) terrainView.waterMat.userData.uTime.value = t;
      if (terrainView?.lavaMat?.userData.uTime) terrainView.lavaMat.userData.uTime.value = t;
      riverMat.userData.uTime.value = t;
      if (rio?.sea) rio.sea.userData.uTime.value = t;
      details?.update(t, cars);
      for (const f of foams) { // ondas rolando para a areia: a espuma anda em direcao a estrada e pulsa
        const sp = f.name === 'near' ? 0.16 : 0.07;
        f.tex.offset.x = f.sg * ((t * sp) % 1);
        f.mat.opacity = f.op * (f.name === 'near' ? 0.55 + 0.45 * Math.sin(t * 1.4) : 0.8 + 0.2 * Math.sin(t * 0.8 + 1));
      }
      propsView?.update(t);
      farmView?.update(t, cars);
      clubView?.update(t, cars);
      rio?.update(t, cars);
      eu?.update(t, cars);
      faz?.update(t, cars);
      cityView?.update(t, cars, !!clubView?.occupied);
      living?.update(t, cars);
      const broke = [];
      broke.landings = living?.landings?.length ? living.landings.splice(0) : null;
      broke.hits = living ? living.hits.splice(0) : []; // pessoas atropeladas
      for (const c of cars) {
        if (!(c.alive || c.state === 'wreck') || c.speed < 4) continue;
        const cx = Math.floor(c.x / BK_CELL), cz = Math.floor(c.z / BK_CELL);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const list = bkGrid.get((cx + a) * 100003 + (cz + b));
          if (!list) continue;
          for (const bk of list) {
            if (bk.broken || Math.hypot(bk.x - c.x, bk.z - c.z) > (bk.r ?? 3.3)) continue;
            bk.broken = true;
            for (const [tag, idx] of bk.parts) {
              hideFence(tag, idx);
            }
            const sp = c.speed || 1;
            broke.push({ x: bk.x, z: bk.z, y: bk.y, kind: bk.kind, dx: c.vx / sp, dz: c.vz / sp, speed: c.speed, car: c.id });
          }
        }
      }
      if (faz) broke.push(...faz.broke.splice(0));
      return broke;
    },
  };
}

// ---------------------------------------------------------------- decoracao
function addScenery(group, track, { rng, low, bridgeRuns, W, edge, breakables, meshes, fast, decor, city }) {
  const sc0 = track.scenery;
  const { N, X, Z, NX, NZ, ELEV, BRIDGE, SURFACE } = track;
  // hash espacial das amostras da pista para medir distancia
  const cell = 24, grid = new Map();
  const key = (cx, cz) => (cx * 73856093) ^ (cz * 19349663);
  for (let i = 0; i < N; i += 2) {
    const k = key(Math.floor(X[i] / cell), Math.floor(Z[i] / cell));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }
  const dist = (x, z, onlyBridge = false) => {
    let m = Infinity;
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const l = grid.get(key(cx + a, cz + b));
      if (!l) continue;
      for (const i of l) {
        if (onlyBridge && !BRIDGE[i]) continue;
        m = Math.min(m, Math.hypot(x - X[i], z - Z[i]));
      }
    }
    return m;
  };
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
  const pad = 150;
  const clear = edge + 9;
  const spots = (n, minD, maxD = Infinity) => {
    const out = [];
    let guard = n * 60;
    while (out.length < n && guard-- > 0) {
      const x = x0 - pad + rng() * (x1 - x0 + pad * 2), z = z0 - pad + rng() * (z1 - z0 + pad * 2);
      const d = dist(x, z);
      if (d < clear + minD || d > maxD) continue;
      if (bridgeRuns.length && dist(x, z, true) < W + 4) continue;
      if (track.chasmContains(x, z) || track.ditchContains?.(x, z) || track.inSolidZone?.(x, z) || (track.terrain && !track.terrain.sceneryOk(x, z))) continue;
      if (track.scenery?.inField?.(x, z)) continue; // lavouras da fazenda
      if (track.branches?.length && track.branchAt(x, z, 6)) continue; // atalho de terra livre
      out.push([x, z]);
    }
    return out;
  };
  const desert = track.theme?.kind === 'desert';
  const volcano = track.theme?.kind === 'volcano';
  const barren = desert || volcano || ['rio', 'europa'].includes(track.theme?.kind);
  const mtn = track.theme?.kind === 'mountain' || track.theme?.kind === 'snow' || track.theme?.kind === 'coast';
  const gy = (x, z) => (track.terrain ? track.terrain.heightAt(x, z) : 0); // altura do chao (montanhas)
  const f = low ? 0.4 : 1;
  const tint = new THREE.Color();

  if (!fast && !city) {
  // arvores redondas (copa dupla + tronco) e pinheiros
  const trunkG = treeTrunkGeometry(mtn);
  const crownG = mtn ? pineCrownGeometry() : leafyCrownGeometry();
  const treeM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }); // sombreamento suave: copa com normais para fora (folhagem macia)
  const trees = sc0.trees;
  const crown = new THREE.InstancedMesh(crownG, treeM, trees.length);
  const trunk = new THREE.InstancedMesh(trunkG, treeM, trees.length);
  crown.castShadow = trunk.castShadow = true;
  if (track.theme?.kind !== 'snow') { // a Geleira troca o tronco e poe capas de neve rentes a copa (snow.js)
    trunk.userData.farGeos = [[treeTrunkGeometry(mtn, true), 160]];
    crown.userData.farGeos = [mtn ? [pineCrownGeometry(true), 160] : [leafyCrownGeometry(true), 300]];
  }
  const scn = (meshes.scn = { tree: [], rock: [], crown, trunk });
  trees.forEach((t, i) => {
    const m = matrix(t.x, t.y || 0, t.z, t.yaw, t.s, t.sy, t.s);
    crown.setMatrixAt(i, m);
    trunk.setMatrixAt(i, m);
    if (mtn) tint.setHSL(0.36 + t.hue * 0.05, 0.4, 0.17 + t.light * 0.1); else tint.setHSL(0.24 + t.hue * 0.14, 0.68, 0.34 + t.light * 0.14);
    crown.setColorAt(i, tint);
    scn.tree.push({ m: m.clone(), c: tint.clone() });
  });
  decor.add(crown, trunk);

  // palmeiras
  {
    // tronco com copa redonda pequena (sem folhas triangulares)
    const palm = (lite) => {
      const parts = [
        colored(new THREE.CylinderGeometry(0.35, 0.6, 9, lite ? 4 : 6).translate(0, 4.5, 0), 0x9a6a3a),
        colored(new THREE.IcosahedronGeometry(1.1, 0).translate(0, 9.3, 0), 0x6b8f2a),
      ];
      for (let i = 0; i < 8; i++) { // folhas: lâminas compridas que caem para fora (de longe, sem a espessura)
        const leaf = (lite ? new THREE.PlaneGeometry(5.4, 1.3).rotateX(-Math.PI / 2) : new THREE.BoxGeometry(5.4, 0.12, 1.3)).translate(2.7, 0, 0);
        leaf.rotateZ(-0.42 - (i % 2) * 0.18).rotateY((i / 8) * Math.PI * 2).translate(0, 9.5, 0);
        parts.push(colored(leaf, i % 2 ? 0x2f9e3f : 0x3dae4a));
      }
      return mergeGeometries(parts);
    };
    const palmG = palm(false);
    const palms = mtn || barren || track.theme?.kind === 'farm' ? [] : spots(Math.round(70 * f), 0, edge + 60);
    if (track.theme?.kind === 'coast') { // praia: so palmeiras (sem arvores comuns): fileiras junto da areia e um coqueiral mais para dentro
      const sand = [];
      for (let i = 0; i < N; i += 3) if (SURFACE[i] === 8) sand.push(i);
      for (let q = 0; q < sand.length; q += 3) {
        const i = sand[q];
        if (rng() < 0.2) continue;
        const o = track.HW[i] + track.verge + 5 + rng() * 9;
        const x = X[i] + NX[i] * o, z = Z[i] + NZ[i] * o;
        if ((track.terrain && (track.terrain.heightAt(x, z) < 0.25 || track.terrain.waterAt(x, z))) || dist(x, z) < edge + 5) continue;
        palms.push([x, z]);
      }
      for (let n = Math.round(160 * f); n > 0 && sand.length; n--) { // coqueiral no lado de terra
        const i = sand[Math.floor(rng() * sand.length)], o = track.HW[i] + track.verge + 16 + rng() * 120;
        const x = X[i] + NX[i] * o, z = Z[i] + NZ[i] * o;
        if ((track.terrain && (track.terrain.heightAt(x, z) < 0.25 || track.terrain.waterAt(x, z))) || dist(x, z) < edge + 6) continue;
        palms.push([x, z]);
      }
    }
    const pm = new THREE.InstancedMesh(palmG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true, side: THREE.DoubleSide }), palms.length);
    pm.castShadow = true;
    pm.userData.farGeos = [[palm(true), 200]];
    palms.forEach(([x, z], i) => pm.setMatrixAt(i, matrix(x, gy(x, z) - 0.1, z, rng() * 6.28, 1 + rng() * 0.5, 1 + rng() * 0.5, 1 + rng() * 0.5)));
    decor.add(pm);
  }

  // arbustos e pedras
  {
    const bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.6, 1), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), Math.round(220 * f));
    const bs = barren ? [] : spots(bush.count, -4, edge + 70).filter(([x, z]) => !track.nearSurface(x, z, 8, 260)); // sem arbustos na praia/deserto/vulcao
    bush.count = bs.length;
    bs.forEach(([x, z], i) => {
      const s = 0.7 + rng() * 1.1;
      bush.setMatrixAt(i, matrix(x, gy(x, z) + 0.5, z, rng() * 6, s * 1.3, s, s));
      tint.setHSL(0.27 + rng() * 0.08, 0.6, 0.3 + rng() * 0.12);
      bush.setColorAt(i, tint);
    });
    bush.castShadow = true;
    bush.userData.farGeos = [[corners(new THREE.IcosahedronGeometry(1.6, 1).scale(1.09, 1.09, 1.09)), 250]];
    decor.add(bush);
    const rocks = sc0.rocks;
    const rk = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.6, 0), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), rocks.length);
    scn.rockMesh = rk;
    rocks.forEach((r, i) => {
      const m = matrix(r.x, (r.y || 0) + 0.2, r.z, r.yaw, r.s * 1.3, r.s * 0.8, r.s);
      rk.setMatrixAt(i, m);
      if (desert) tint.setHSL(0.04 + r.tone * 0.03, 0.52, 0.34 + r.tone * 0.14);
      else if (track.theme?.kind === 'volcano') tint.setHSL(0.07, 0.12, 0.3 + r.tone * 0.18); // pedra de lava cinza (ilha clara)
      else tint.setHSL(0.08, 0.05, 0.4 + r.tone * 0.2);
      rk.setColorAt(i, tint);
      scn.rock.push({ m: m.clone(), c: tint.clone() });
    });
    rk.castShadow = true;
    decor.add(rk);
    if (track.theme?.kind === 'snow') SNOW.snowScenery(scn, bush); // neve nas arvores, gelo nas pedras
  }

  // tufos de grama (planos cruzados com alfa)
  {
    const gt = new THREE.PlaneGeometry(2.6, 2.0).translate(0, 1.0, 0);
    const cross = mergeGeometries([gt.clone(), gt.clone().rotateY(Math.PI / 2), gt.clone().rotateY(Math.PI / 4)]);
    const mat = new THREE.MeshStandardMaterial({ map: TX.tuftTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
    const n = mtn || barren ? 0 : Math.round(2600 * f); // nas montanhas/deserto os tufos vem do terreno
    const tufts = [];
    let guard = n * 30;
    while (tufts.length < n && guard-- > 0) {
      const i = Math.floor(rng() * N);
      const side = rng() < 0.5 ? -1 : 1;
      const o = (edge + 2.5 + rng() * 55) * side;
      const x = X[i] + NX[i] * o + (rng() - 0.5) * 6, z = Z[i] + NZ[i] * o + (rng() - 0.5) * 6;
      if (dist(x, z) < edge + 2.2) continue;
      if (bridgeRuns.length && dist(x, z, true) < W + 2) continue;
      if (track.chasmContains(x, z) || track.ditchContains?.(x, z) || track.inSolidZone?.(x, z) || (track.terrain && !track.terrain.sceneryOk(x, z)) || track.nearSurface(x, z, 8, 260)) continue;
      if (track.scenery?.inField?.(x, z)) continue;
      tufts.push([x, z]);
    }
    const im = new THREE.InstancedMesh(cross, mat, tufts.length);
    tufts.forEach(([x, z], i) => {
      const s = 0.8 + rng() * 1.1;
      im.setMatrixAt(i, matrix(x, gy(x, z), z, rng() * 6.28, s, s * (0.8 + rng() * 0.6), s));
      tint.setHSL(0.27 + rng() * 0.08, 0.55, 0.62 + rng() * 0.3); if (track.def.id === 'fazenda') tint.multiplyScalar(1.9);
      im.setColorAt(i, tint);
    });
    decor.add(im);
  }
  }

  // cercas brancas dos dois lados (so em terra)
  if (!city && !mtn && !barren && !track.def.streets) { // 2.0: ruas reais tem cerca de arame da propriedade (render/streetkit.js)
    const posts = [], railsA = [], railsB = [];
    const step = Math.round(2.2 / track.ds) || 2;
    for (const sg of [-1, 1]) {
      for (let i = 0; i < N; i += step) {
        const j = (i + step) % N;
        if (BRIDGE[i] || BRIDGE[j] || ELEV[i] > 0.05 || dist(X[i] + NX[i] * sg * (edge + 6), Z[i] + NZ[i] * sg * (edge + 6), true) < W + 5) continue;
        if (track.hasChasm && [6, 14, 24].some((q) => track.chasmContains(X[i] + NX[i] * sg * (edge + q), Z[i] + NZ[i] * sg * (edge + q)))) continue;
        const o = (edge + 6) * sg;
        const x0 = X[i] + NX[i] * o, z0 = Z[i] + NZ[i] * o, x1 = X[j] + NX[j] * o, z1 = Z[j] + NZ[j] * o;
        if (track.branches?.length && track.branchAt((x0 + x1) / 2, (z0 + z1) / 2, 2)) continue; // passagem do atalho
        if (track.hasDitch && (track.ditchContains(x0, z0) || track.ditchContains(x1, z1))) continue; // sem cerca sobre a ravina
        const yaw = Math.atan2(z1 - z0, x1 - x0), len = Math.hypot(x1 - x0, z1 - z0);
        breakables.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: 0, kind: track.theme?.kind === 'farm' ? 'rustic' : 'wood', broken: false, parts: [['wposts', posts.length], ['wposts', posts.length + 1], ['wrailsA', railsA.length], ['wrailsB', railsB.length]] });
        posts.push(matrix(x0, 0.85, z0, yaw, 0.28, 1.7, 0.16));
        posts.push(matrix((x0 + x1) / 2, 0.75, (z0 + z1) / 2, yaw, 0.22, 1.5, 0.12));
        railsA.push(matrix((x0 + x1) / 2, 0.55, (z0 + z1) / 2, yaw, len, 0.14, 0.1));
        railsB.push(matrix((x0 + x1) / 2, 1.2, (z0 + z1) / 2, yaw, len, 0.14, 0.1));
      }
    }
    const white = track.theme?.kind === 'farm' ? new THREE.MeshStandardMaterial({ map: TX.woodTexture(), color: 0xb08a66, roughness: 0.9 }) : new THREE.MeshStandardMaterial({ color: 0xf6f3ea, roughness: 0.7 });
    const box = new THREE.BoxGeometry(1, 1, 1);
    group.add((meshes.wposts = instanced(box, white, posts, { receive: false })));
    group.add((meshes.wrailsA = instanced(box, white, railsA, { receive: false })));
    group.add((meshes.wrailsB = instanced(box, white, railsB, { receive: false })));
  }

  // casinhas (tijolo ou parede branca), com janela
  if (!fast && !city) {
    const houses = sc0.houses;
    const bodyG = new THREE.BoxGeometry(11, 7, 9).translate(0, 3.5, 0);
    const roofG = new THREE.ConeGeometry(9, 5, 4).rotateY(Math.PI / 4).translate(0, 9.5, 0);
    const brick = new THREE.InstancedMesh(bodyG, new THREE.MeshStandardMaterial({ map: TX.brickTexture(), roughness: 0.85 }), houses.length);
    const white = new THREE.InstancedMesh(bodyG, new THREE.MeshStandardMaterial({ map: TX.wallTexture(), roughness: 0.85 }), houses.length);
    const roofs = new THREE.InstancedMesh(roofG, new THREE.MeshStandardMaterial({ map: TX.roofTexture(), roughness: 0.8 }), houses.length);
    const wins = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshStandardMaterial({ map: TX.windowTexture(), roughness: 0.6 }), houses.length * 2);
    let bi = 0, wi = 0, wn = 0;
    houses.forEach((h) => {
      const { x, z, yaw } = h;
      const hy = track.terrain ? Math.min(track.terrain.heightAt(x, z), track.terrain.heightAt(x + 4, z + 4), track.terrain.heightAt(x - 4, z - 4)) - 0.2 : 0;
      const m = matrix(x, hy, z, yaw, 1, 1, 1);
      if (h.brick) brick.setMatrixAt(bi++, m); else white.setMatrixAt(wi++, m);
      roofs.setMatrixAt(wn, m);
      for (const off of [-2.6, 2.6]) {
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const lx = 5.52, lz = off; // parede "da frente" em local +x
        // plano olha para +z local: gira para +x local
        eu.set(0, -yaw + Math.PI / 2, 0, 'YXZ');
        qt.setFromEuler(eu);
        m4.compose(ps.set(x + c * lx - s * lz, hy + 3.7, z + s * lx + c * lz), qt, sc.set(1, 1, 1));
        wins.setMatrixAt(wn * 2 + (off > 0 ? 1 : 0), m4);
      }
      wn++;
    });
    brick.count = bi; white.count = wi; roofs.count = wn; wins.count = wn * 2;
    for (const im of [brick, white, roofs]) im.castShadow = true;
    decor.add(brick, white, roofs, wins);
  }
}
