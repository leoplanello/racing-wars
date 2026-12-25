import { cityBlocks } from './cityBlocks.js';
import { europaCity } from './europaCity.js';
import { fazendaPlan } from './fazendaPlan.js';
// Cenario solido determinístico: arvores, pedras e casas viram colisores circulares.
// Usado pela simulacao (colisao) e pelo render (posicoes), entao os dois sempre concordam.
import { makeRng } from './rng.js';
import { farmFields, inCornfield, cropBand, flowerSquares, inFlowerSquare } from './farm.js';
import { onStreet } from './streetkit.js';

const CELL = 24;

/**
 * Props urbanos (Downtown). Cada tipo: raio do colisor (r), altura (top), comportamento:
 *  knock (tomba/quebra ao toque, tira `soft` da velocidade), solid (obstaculo), blast (poderes derrubam),
 *  immune (nada derruba), explosive (bomba de combustivel: explode e queima ate o fim da partida).
 * `circles`: deslocamentos ao longo do rumo para colisores em fila (ponto de onibus).
 */
export const PROPS = {
  lamp: { r: 0.4, top: 9, solid: true, blast: true, snap: 14, soft: 0.12 },
  light: { r: 0.5, top: 7, solid: true, blast: true, snap: 14, soft: 0.12 }, // semaforo
  orlapalm: { r: 0.45, top: 9, solid: true, blast: true, snap: 14, soft: 0.14 }, // palmeira e poste do Rio (desenho em render/rio.js)
  orlalamp: { r: 0.35, top: 7, solid: true, blast: true, snap: 12, soft: 0.1 },
  sign: { r: 0.35, top: 3, knock: true, soft: 0.08 }, // placa de pare
  hydrant: { r: 0.55, top: 1.1, knock: true, soft: 0.2 },
  cone: { r: 0.5, top: 1, knock: true, soft: 0.04 },
  busstop: { r: 1.3, top: 3.4, knock: true, soft: 0.14, circles: [-2.2, 0, 2.2] },
  pump: { r: 1.15, top: 3, explosive: true },
  pillar: { r: 0.8, top: 9, solid: true, immune: true },
  crate: { r: 1.3, top: 2.6, solid: true, blast: true }, // caixote/lixeira grande
  bldg: { r: 4.6, top: 40, solid: true, immune: true }, // trecho de predio (cadeia de circulos)
  fountain: { r: 2.7, top: 2.4, solid: true, immune: true }, // fonte da praca
  // fazenda (Farm Jump): modelos em public/host/render/farm.js
  barn: { r: 7, top: 16, solid: true, immune: true, circles: [-6.5, 0, 6.5] }, // celeiro
  silo: { r: 3.8, top: 20, solid: true, immune: true },
  windmill: { r: 2.2, top: 14, solid: true, immune: true }, // moinho (base da torre)
  farmhouse: { r: 5.5, top: 12, solid: true, immune: true, circles: [-4, 4] },
  tractor: { r: 1.9, top: 3.4, solid: true, immune: true, circles: [-1.2, 1.2] },
  hay: { r: 1.25, top: 1.9, knock: true, soft: 0.15 }, // fardo de feno redondo
  // orla (Water Hill): modelos em public/host/render/props.js
  container: { r: 1.5, top: 3, solid: true, immune: true, circles: [-1.7, 0, 1.7] }, // conteiner de 6 u (ao longo da pista)
  boat: { r: 1.4, top: 2.2, solid: true, immune: true, circles: [-1.8, 0, 1.8] }, // barco de pesca na areia
  hut: { r: 3.6, top: 7, solid: true, immune: true, circles: [-2.6, 2.6] }, // casa de pescador / quiosque
  lifeguard: { r: 1.5, top: 5, solid: true, immune: true }, // torre do guarda-vidas
  barrel: { r: 0.7, top: 1.3, knock: true, soft: 0.1 }, // barril (rola longe)
  umbrella: { r: 0.45, top: 2.6, knock: true, soft: 0.03 }, // guarda-sol
  // deserto (Death Mountain): cidade fantasma, mina e dinamite
  saloon: { r: 4.6, top: 10, solid: true, immune: true, circles: [-3.4, 3.4] },
  watertower: { r: 2.0, top: 13, solid: true, immune: true },
  windpump: { r: 1.5, top: 12, solid: true, immune: true },
  djtruck: { r: 1.5, top: 5, solid: true, immune: true, circles: [-2.4, 0, 2.4] }, // caminhonete do DJ no meio do baile (render/rio.js)
  minecart: { r: 1.3, top: 2.0, solid: true, blast: true, circles: [-0.9, 0.9] },
  dynamite: { r: 0.95, top: 1.8, explosive: true },
  fuelbarrel: { r: 0.75, top: 1.8, explosive: true, respawn: true }, // barril vermelho (todas as pistas): volta na partida nova
  skull: { r: 0.85, top: 1.4, knock: true, soft: 0.06 },
  // vulcao (Vulcano): colunas hexagonais de basalto e estacao vulcanologica
  mossRock: { r: 1.65, top: 2.8, solid: true, immune: true },
  basalt: { r: 1.4, top: 8, solid: true, immune: true },
  volcStation: { r: 3.8, top: 8, solid: true, immune: true, circles: [-2.6, 2.6] },
  jeep: { r: 1.6, top: 2.6, solid: true, immune: true, circles: [-1.1, 1.1] },
  // cidade de beira de estrada (Death Mountain, estilo Rota 66): modelos em public/host/render/props.js
  gasstation: { r: 4.4, top: 8, solid: true, immune: true, circles: [-4.5, 0, 4.5] }, // posto antigo com cobertura
  motel: { r: 4.2, top: 7, solid: true, immune: true, circles: [-7, -2.4, 2.4, 7] },
  diner: { r: 4.4, top: 7, solid: true, immune: true, circles: [-3.6, 3.6] }, // lanchonete cromada
  garage: { r: 4.6, top: 8, solid: true, immune: true, circles: [-3.6, 3.6] }, // oficina com porta de enrolar
  oldcar: { r: 1.25, top: 2.2, solid: true, immune: true, circles: [-1.2, 1.2] }, // carro antigo parado
  neonsign: { r: 0.6, top: 10, solid: true, immune: true }, // placa alta de neon
  // vila do garimpo (Death Mountain): modelos em public/host/render/props.js
  store: { r: 4.4, top: 9, solid: true, immune: true, circles: [-2.8, 2.8] },
  sheriff: { r: 4.2, top: 9, solid: true, immune: true, circles: [-2.6, 2.6] },
  station: { r: 4.0, top: 7, solid: true, immune: true, circles: [-6, -2, 2, 6] },
  wagon: { r: 1.2, top: 3, solid: true, blast: true, circles: [-1.2, 1.2] },
  trough: { r: 0.6, top: 1, knock: true, soft: 0.04, circles: [-0.8, 0.8] },
  hitchrail: { r: 0.4, top: 1.3, knock: true, soft: 0.02, circles: [-1.4, 0, 1.4] },
  tent: { r: 2.2, top: 3, knock: true, soft: 0.05 },
  haybale: { r: 0.8, top: 1, knock: true, soft: 0.03 },
  // destrutiveis espalhados perto da pista em todos os mapas (def.breakables): quebram e voam, quase sem atrasar
  woodfence: { r: 0.5, top: 1.4, knock: true, soft: 0.03, circles: [-1.4, 0, 1.4] }, // trecho de cerca de madeira
  mailbox: { r: 0.4, top: 1.5, knock: true, soft: 0.02 },
  woodsign: { r: 0.45, top: 2.4, knock: true, soft: 0.03 }, // placa de madeira
  tires: { r: 0.8, top: 1.4, knock: true, soft: 0.05 }, // pilha de pneus
  smallcrate: { r: 0.6, top: 1.2, knock: true, soft: 0.03 }, // caixote de madeira
  trashcan: { r: 0.45, top: 1.2, knock: true, soft: 0.02 },
  snowman: { r: 0.75, top: 2.2, knock: true, soft: 0.03 },
  smallcactus: { r: 0.45, top: 1.8, knock: true, soft: 0.03 },
  iceblock: { r: 0.7, top: 1.3, knock: true, soft: 0.04 },
  beachchair: { r: 0.5, top: 1.0, knock: true, soft: 0.02 },
  pot: { r: 0.45, top: 1.0, knock: true, soft: 0.02 }, // vaso de barro
  lantern: { r: 0.3, top: 2.2, knock: true, soft: 0.02 }, // poste de lampiao de madeira
  // estruturas de set-pieces (tunel de gelo, vila esquimo, chales, quiosques, torres): fisica sincronizada com o visual
  serac: { r: 2.4, top: 15, solid: true, immune: true }, // paredao/cristal de gelo do tunel de gelo
  igloo: { r: 3.1, top: 4.5, solid: true, immune: true },
  chalet: { r: 4.2, top: 9, solid: true, immune: true, circles: [-2.4, 2.4] },
  kiosk: { r: 3.6, top: 8, solid: true, immune: true, circles: [-2.5, 2.5] },
  skitower: { r: 1.4, top: 14, solid: true, immune: true },
};
/** Bomba de combustivel: raio da explosao que mata carros, alcance da reacao em cadeia, atraso e velocidade minima do toque. */
export const PUMP = { radius: 9, chain: 7, fuse: 0.16, first: 0.04, minSpeed: 4 };

export function buildScenery(track, seed = 99) {
  const rng = makeRng(seed);
  const { N, X, Z } = track;
  let maxHW = 0;
  for (let i = 0; i < track.N; i++) maxHW = Math.max(maxHW, track.HW[i]);
  const edge = maxHW + track.verge;

  // hash espacial das amostras da pista
  const grid = new Map();
  const key = (cx, cz) => (cx * 73856093) ^ (cz * 19349663);
  for (let i = 0; i < N; i += 2) {
    const k = key(Math.floor(X[i] / CELL), Math.floor(Z[i] / CELL));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }
  const dist = (x, z, onlyBridge = false) => {
    let m = Infinity;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const l = grid.get(key(cx + a, cz + b));
      if (!l) continue;
      for (const i of l) {
        if (onlyBridge && !track.BRIDGE[i]) continue;
        m = Math.min(m, Math.hypot(x - X[i], z - Z[i]));
      }
    }
    return m;
  };
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
  const pad = 150;
  const river = track.riverHalf ?? 34;
  const hasBridge = track.BRIDGE.some((v) => v);
  const clear = edge + 9;
  const onBranch = (x, z, m) => track.branches?.length > 0 && !!track.branchAt(x, z, m);
  // lavouras da fazenda: sem arvores nem pedras dentro (o render planta as lavouras)
  const fields = track.def.farm ? (track.fields ||= farmFields(track, dist)) : [];
  const inField = (x, z) => fields.some((f) => Math.abs(x - f.x) < f.w / 2 + 4 && Math.abs(z - f.z) < f.d / 2 + 4) || inCornfield(track, x, z) || !!cropBand(track, x, z) || inFlowerSquare(track, x, z, 5);
  const spots = (n, minD, maxD = Infinity) => {
    const out = [];
    let guard = n * 60;
    while (out.length < n && guard-- > 0) {
      const x = x0 - pad + rng() * (x1 - x0 + pad * 2), z = z0 - pad + rng() * (z1 - z0 + pad * 2);
      const d = dist(x, z);
      if (d < clear + minD || d > maxD) continue;
      if (hasBridge && dist(x, z, true) < river + 4) continue;
      if (track.chasmContains(x, z) || track.ditchContains?.(x, z) || track.inSolidZone?.(x, z) || (track.terrain && !track.terrain.sceneryOk(x, z))) continue; // nada no precipicio, na encosta, na agua nem em encostas ingremes
      if (fields.length && inField(x, z)) continue;
      if (onBranch(x, z, 9)) continue; // atalho: nada de arvore, pedra ou casa em cima
      if (track.def.streets && onStreet(track, x, z, 7)) continue; // 2.0: ruas reais (sim/streetkit.js) livres
      out.push([x, z]);
    }
    return out;
  };

  const cnt = track.def.scenery || {}; // quantidades editaveis (debug)
  // sem arvores colisoras na praia (la so palmeiras, so visuais)
  const trees = spots(cnt.trees ?? 300, 2).filter(([x, z]) => !track.nearSurface(x, z, 8, 260)).map(([x, z]) => {
    const s = 0.8 + rng() * 1.1;
    return { x, z, y: track.terrain ? track.terrain.heightAt(x, z) : 0, s, yaw: rng() * 6.28, sy: s * (0.9 + rng() * 0.4), hue: rng(), light: rng(), r: 1.15 * s };
  });
  const rocks = spots(cnt.rocks ?? 90, -3).map(([x, z]) => {
    const s = 0.5 + rng() * 1.6;
    return { x, z, y: track.terrain ? track.terrain.heightAt(x, z) : 0, s, yaw: rng() * 6, tone: rng(), r: 1.5 * s };
  });
  const houses = spots(cnt.houses ?? 22, 14, edge + 110).map(([x, z]) => ({
    x, z, y: track.terrain ? track.terrain.heightAt(x, z) : 0, yaw: Math.floor(rng() * 4) * (Math.PI / 2), brick: rng() < 0.5, hue: rng(),
  }));

  // props urbanos: lista a partir de regras (`def.props`) e de objetos com posicao na pista ({type, at:[fracao, deslocamento]})
  const props = [];
  const addProp = (type, x, z, yaw, extra = {}) => {
    const spec = PROPS[type];
    if (!spec) return;
    if (onBranch(x, z, (spec.r ?? 1) + 1)) return; // o atalho fica livre
    const p = { type, x, z, yaw, idx: props.length, dead: false, burnt: false, lit: false, fuse: 0, cols: [], y: extra.y ?? 0, ...extra };
    props.push(p);
    return p;
  };
  const L = track.length;
  const edgeAt = (k) => track.HW[k] + track.verge;
  for (const rule of track.def.props || []) {
    // regra: {type, every, from, to, side: -1|1|0 (dois lados, alternando), at: deslocamento da faixa (padrao: sobre a calcada)}
    const a = (rule.from ?? 0) * L, b = ((rule.to ?? 1) <= (rule.from ?? 0) ? (rule.to ?? 1) + 1 : (rule.to ?? 1)) * L;
    let n = 0;
    for (let q = a; q < b; q += rule.every) {
      const pt = track.pointAt(q);
      const sides = rule.side === 0 || rule.side === undefined ? [n % 2 ? 1 : -1] : [rule.side];
      for (const sg of sides) {
        if (track.OPEN[pt.idx] & (sg > 0 ? 2 : 1) && !rule.inOpen) continue;
        const d = rule.d !== undefined ? rule.d * sg : (edgeAt(pt.idx) - (rule.inset ?? 0.7)) * sg;
        addProp(rule.type, pt.x + pt.nx * d, pt.z + pt.nz * d, Math.atan2(pt.tz, pt.tx) + (sg > 0 ? Math.PI : 0) + (rule.yaw ?? 0), { y: Math.abs(d) <= edgeAt(pt.idx) ? track.elevAt(q) : 0 });
      }
      n++;
    }
  }
  // destrutiveis espalhados (`def.breakables`: [{from, to, types:[...], count, d0?, d1?, road?}]): na beira da pista
  // (da borda ate d1 u alem dela), alguns no acostamento; deterministico (semente da pista)
  {
    const brng = makeRng(4242);
    for (const r of track.def.breakables || []) {
      const span = ((r.to <= r.from ? r.to + 1 : r.to) - r.from) * L;
      for (let n = 0; n < r.count; n++) {
        const q = (r.from * L + brng() * span) % L;
        const pt = track.pointAt(q);
        const sg = brng() < 0.5 ? -1 : 1;
        if (track.BRIDGE[pt.idx] || (track.OPEN[pt.idx] & (sg > 0 ? 2 : 1))) continue;
        const onRoad = r.road && brng() < r.road; // alguns no meio do caminho (obstaculo leve)
        const d = onRoad ? (brng() - 0.5) * 1.6 * track.HW[pt.idx] : sg * (edgeAt(pt.idx) + (r.d0 ?? 0.6) + brng() * ((r.d1 ?? 7) - (r.d0 ?? 0.6)));
        const x = pt.x + pt.nx * d, z = pt.z + pt.nz * d;
        if (track.terrain && !onRoad) {
          if (track.terrain.waterAt?.(x, z)) continue;
          const gh = track.terrain.heightAt(x, z);
          if (Math.abs(gh - track.elevAt(q)) > 2.5) continue; // nada em barranco/precipicio (sem flutuar)
        }
        const type = r.types[Math.floor(brng() * r.types.length)];
        const y = onRoad ? track.elevAt(q) : (track.terrain ? track.terrain.heightAt(x, z) : 0);
        addProp(type, x, z, Math.atan2(pt.tz, pt.tx) + (sg > 0 ? Math.PI : 0) + (brng() - 0.5) * 0.5, { y, breakable: true });
      }
    }
  }
  for (let o of track.def.objects || []) {
    if (!PROPS[o.type]) continue;
    if (o.at) {
      const pt = track.pointAt(o.at[0] * L);
      // deslocamento 'R'/'L' = sobre a calcada da direita/esquerda (borda menos `inset`), seguindo a largura do trecho
      if (o.at[1] === 'R' || o.at[1] === 'L') o = { ...o, at: [o.at[0], (o.at[1] === 'R' ? 1 : -1) * (edgeAt(pt.idx) - (o.inset ?? 0.8))] };
      const px = pt.x + pt.nx * o.at[1], pz = pt.z + pt.nz * o.at[1];
      const baseY = Math.abs(o.at[1]) <= edgeAt(pt.idx) ? track.elevAt(o.at[0] * L) : (track.terrain ? track.terrain.heightAt(px, pz) : 0);
      addProp(o.type, px, pz, Math.atan2(pt.tz, pt.tx) + (o.at[1] > 0 ? Math.PI : 0) + (o.yaw ?? 0), { y: o.y ?? baseY, text: o.text, h: o.h, render: o.render, label: o.label });
    } else {
      const ox = o.x * (track.def.scale || 1), oz = o.z * (track.def.scale || 1);
      addProp(o.type, ox, oz, o.yaw ?? 0, { y: o.y ?? (track.def.streets && track.terrain ? track.terrain.heightAt(ox, oz) : 0), text: o.text, h: o.h, render: o.render });
    }
  }
  // cerca de madeira em volta do canteiro de flores: inteira, a estrada passa por cima dela (os carros invadem quebrando)
  for (const q of flowerSquares(track)) {
    const SEG = 4.2, n = Math.max(2, Math.round((q.half * 2) / SEG));
    for (const [ex, ez, dx, dz] of [[q.vx, q.vz, q.ux, q.uz], [-q.vx, -q.vz, q.ux, q.uz], [q.ux, q.uz, q.vx, q.vz], [-q.ux, -q.uz, q.vx, q.vz]]) {
      for (let k = 0; k < n; k++) {
        const t = -q.half + ((k + 0.5) * q.half * 2) / n;
        const x = q.cx + ex * q.half + dx * t, z = q.cz + ez * q.half + dz * t;
        if (track.terrain?.waterAt?.(x, z)) continue;
        const near = track.nearest(x, z, -1, {});
        const y = Math.abs(near.d) <= edgeAt(near.idx) ? track.elevAt(near.s) : (track.terrain ? track.terrain.heightAt(x, z) : 0);
        addProp('woodfence', x, z, Math.atan2(dz, dx), { y, breakable: true });
      }
    }
  }
  // objetos colocados a mao no editor de mapa: def.objects = [{type:'tree'|'rock'|'house', x, z, yaw?, s?}]
  for (const o of track.def.objects || []) {
    if (PROPS[o.type]) continue;
    const x = o.x * (track.def.scale || 1), z = o.z * (track.def.scale || 1), yaw = o.yaw ?? 0, s = o.s ?? 1;
    if (o.type === 'tree') trees.push({ x, z, y: o.y ?? (track.terrain ? track.terrain.heightAt(x, z) : 0), s, yaw, sy: o.sy ?? s, hue: rng(), light: rng(), r: 1.15 * s });
    else if (o.type === 'rock') rocks.push({ x, z, s, yaw, tone: rng(), r: 1.5 * s });
    else if (o.type === 'house') houses.push({ x, z, yaw, brick: o.brick ?? rng() < 0.5, hue: rng() });
  }

  // fisica dos set-pieces (tunel de gelo, iglus, chales, quiosques, teleferico, acampamento):
  // posicoes deterministicas compartilhadas com o render para nada ficar sem colisao
  const liv = track.def.living || {};
  const gySim = (x, z, fallback = 0) => (track.terrain ? track.terrain.heightAt(x, z) : fallback);
  const atFracSim = (f, lat = 0) => {
    const s = ((((f % 1) + 1) % 1) * L);
    const pt = track.pointAt(s);
    const x = pt.x + pt.nx * lat, z = pt.z + pt.nz * lat;
    return { x, z, y: gySim(x, z, track.elevAt(s)), yaw: Math.atan2(pt.tz, pt.tx), i: pt.idx };
  };
  const iceSeracs = [];
  if (liv.iceCanyon?.length) {
    const srng = makeRng(7331);
    for (const z of liv.iceCanyon) {
      const a = Math.floor(z.from * N), b = Math.ceil(z.to * N);
      const step = Math.max(1, Math.round(6.5 / track.ds));
      for (let i = a; i <= b; i += step) {
        const k = i % N;
        for (const sg of [-1, 1]) {
          const lat = sg * (track.HW[k] + 3.4 + srng() * 2.2);
          const x = X[k] + track.NX[k] * lat, z0 = Z[k] + track.NZ[k] * lat;
          const y = gySim(x, z0, track.ELEV[k]);
          const sx = 3.2 + srng() * 2.2, sy = 9 + srng() * 11, sz = 3.2 + srng() * 2.2;
          const rx = (srng() - 0.5) * 0.22, ry = srng() * 6.28, rz = (srng() - 0.5) * 0.22;
          iceSeracs.push({ x, y, z: z0, sx, sy, sz, rx, ry, rz });
          addProp('serac', x, z0, ry, { y, render: false });
        }
      }
      // blocos de gelo quebraveis nas bordas internas do tunel de gelo (estouram em cacos ao toque)
      for (let i = a + 2; i < b; i += Math.max(2, Math.round(14 / track.ds))) {
        const k = i % N;
        const sg = srng() < 0.5 ? -1 : 1;
        const lat = sg * (track.HW[k] + 1.0 + srng() * 1.4);
        const x = X[k] + track.NX[k] * lat, z0 = Z[k] + track.NZ[k] * lat;
        addProp('iceblock', x, z0, srng() * 6.28, { y: track.ELEV[k], breakable: true });
      }
      // pilares dos 3 arcos de gelo
      for (const frac of [0.25, 0.55, 0.82]) {
        const p = atFracSim(z.from + (z.to - z.from) * frac, 0);
        const rad = track.HW[p.i] + 5.5;
        for (const sg of [-1, 1]) {
          const px = p.x + track.NX[p.i] * sg * rad, pz = p.z + track.NZ[p.i] * sg * rad;
          addProp('serac', px, pz, p.yaw, { y: gySim(px, pz, p.y), render: false });
        }
      }
    }
  }
  const igloos = [];
  if (liv.eskimoVillage) {
    const ev = liv.eskimoVillage, irng = makeRng(8421);
    for (let n = 0; n < (ev.count ?? 12); n++) {
      const f = ev.from + irng() * (ev.to - ev.from);
      const i = ((Math.floor(f * N) % N) + N) % N;
      const sg = irng() < 0.5 ? -1 : 1;
      const lat = sg * (track.HW[i] + track.verge + 4 + irng() * 9);
      const p = atFracSim(f, lat);
      const roadY = track.elevAt(f * L);
      if (Math.abs(p.y - roadY) > 2.5) continue;
      const yaw = p.yaw + (sg > 0 ? Math.PI / 2 : -Math.PI / 2);
      const sc = 0.85 + irng() * 0.4;
      igloos.push({ x: p.x, y: p.y - 0.2, z: p.z, yaw, sc });
      addProp('igloo', p.x, p.z, yaw, { y: p.y, render: false });
    }
  }
  for (const ch of liv.chalets || []) {
    const p = atFracSim(ch.at, ch.lat);
    addProp('chalet', p.x, p.z, p.yaw, { y: p.y, render: false });
  }
  for (const f of liv.kiosks || []) {
    const p = atFracSim(f, 24);
    addProp('kiosk', p.x, p.z, p.yaw, { y: p.y, render: false });
  }
  if (liv.skiLift) {
    const sl = liv.skiLift, sp = sl.span ?? 40;
    for (const lat of [-sp, sp]) {
      const p = atFracSim(sl.at, lat);
      addProp('skitower', p.x, p.z, p.yaw, { y: p.y, render: false });
    }
  }
  if (liv.camp) {
    const p = atFracSim(liv.camp.at, liv.camp.lat);
    const cy = Math.cos(-p.yaw), sy = Math.sin(-p.yaw);
    for (const [lx, lz] of [[0, 0], [8, -5], [-7, -6], [4, 8]]) {
      const wx = p.x + lx * cy + lz * sy, wz = p.z - lx * sy + lz * cy;
      addProp('tent', wx, wz, p.yaw, { y: gySim(wx, wz, p.y), render: false });
    }
  }

  // Rio (1.5.0): palmeiras e postes da orla, da Lapa e da serra sao de verdade (quebram com o carro rapido); desenho em render/rio.js
  if (track.theme?.kind === 'rio' && track.terrain) {
    const T = track.terrain, cb = cityBlocks(track), nr = track.newNear(), r2 = makeRng(2016), def = track.def;
    const gy = (x, z) => (T.contains(x, z) ? T.heightAt(x, z) : -4);
    const free = (x, z, m) => { track.nearest(x, z, -1, nr); return nr.dist > track.edgeAt(nr.idx) + m && !track.branchAt(x, z, m); };
    const put = (type, x, z, yaw, s = 1) => addProp(type, x, z, yaw, { y: gy(x, z), s, render: false });
    for (let x = -295; x < 1150; x += 15) {
      const z = -21 + (r2() - 0.5) * 3, a = r2() * 6, b = r2() * 0.35;
      if (free(x, z, 1.5) && !cb.blocks(x, z, 7, gy(x, z) + 14)) put('orlapalm', x, z, a, 0.9 + b);
      if (free(x + 7, 17.5, 1.5) && !cb.blocks(x + 7, 17.5, 7, gy(x + 7, 17.5) + 14)) put('orlapalm', x + 7, 17.5, a * 0.7, 0.8 + b);
    }
    for (let x = -178; x < 1150; x += 30) for (const z of [-15.6, 15]) if (free(x, z, 0.5)) put('orlalamp', x, z, Math.PI / 2);
    for (let s = 0; s < L; s += 26) {
      const f = s / L; if (f < def.districts[1].from || f > def.districts[3].to || (def.bigActions || []).some((b) => Math.abs(((b.from + b.to) / 2) * L - s) < 22)) continue;
      const p = track.pointAt(s), sg = Math.round(s / 26) % 2 ? 1 : -1, d = sg * (track.edgeAt(p.idx) + 1.4), x = p.x + p.nx * d, z = p.z + p.nz * d;
      if (Math.abs(gy(x, z) - track.elevAt(s)) < 2 && free(x, z, 0.5)) put('orlalamp', x, z, Math.atan2(p.nz, p.nx));
    }
  }

  // barris explosivos em toda pista: grupos de 3 na beirada, longe da largada, de ponte, abismo, tunel e trecho aberto
  if (track.boundary === 'wall' && !track.map && track.def.barrels !== false) {
    const step = L / 12, liv = track.def.living || {};
    const crops = [liv.sunflowers, liv.wheat, liv.flowerFarm].flatMap((z) => z || []); // dentro da plantacao ninguem veria o barril
    for (let g = 1; g < 12; g++) {
      const sg = g % 2 ? 1 : -1;
      for (let k = 0; k < 3; k++) {
        const q = g * step + k * 2.1, pt = track.pointAt(q), i = pt.idx;
        if (track.HW[i] < 8 || track.BRIDGE[i] || track.CH[i] || track.OPEN[i] || track.inTunnel?.({ idx: i, d: 0 }) || crops.some((z) => q / L > z.from - 0.005 && q / L < z.to + 0.005)) continue;
        const d = sg * (edgeAt(i) - 1.2 - (k % 2) * 0.9), x = pt.x + pt.nx * d, z = pt.z + pt.nz * d, y = track.elevAt(q);
        if (track.terrain?.waterAt?.(x, z) || inField(x, z) || props.some((p) => Math.abs(p.y - y) < 6 && Math.hypot(p.x - x, p.z - z) < (p.type === 'fuelbarrel' ? 1.5 : 4 + PROPS[p.type].r))) continue;
        addProp('fuelbarrel', x, z, k, { y });
      }
    }
  }

  // colisores (circulos) + grade para consulta rapida
  const city = track.theme?.kind === 'rio' ? cityBlocks(track) : track.theme?.kind === 'europa' ? europaCity(track) : track.def.id === 'fazenda' ? fazendaPlan(track) : null;
  const colliders = city?.colliders || [];
  // dead: arvore/pedra destruida por um poder (some do cenario); idx = indice no array do render
  // Geleira: arvores e blocos de gelo/neve tem fisica (tombam e quebram ao toque, tiram um pouco da velocidade) em vez de parede
  const icy = track.def.theme?.kind === 'snow';
  const ICY_TREE = { knock: true, soft: 0.22, icy: true }, ICY_ROCK = { knock: true, soft: 0.3, icy: true };
  trees.forEach((t, idx) => { t.dead = false; const col = { x: t.x, z: t.z, r: t.r, kind: 'tree', top: (t.y || 0) + 6 * t.sy, idx, ref: t, dead: false, beh: icy ? ICY_TREE : undefined }; t.cols = [col]; colliders.push(col); });
  rocks.forEach((r, idx) => { r.dead = false; const col = { x: r.x, z: r.z, r: r.r, kind: 'rock', top: (r.y || 0) + 2.2 * r.s, idx, ref: r, dead: false, beh: icy ? ICY_ROCK : undefined }; r.cols = [col]; colliders.push(col); });
  houses.forEach((h, idx) => {
    h.frozen = false;
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
    for (const off of [-3.2, 0, 3.2]) colliders.push({ x: h.x + c * off, z: h.z + s * off, r: 4.6, kind: 'house', top: (h.y || 0) + 9, idx, ref: h, dead: false });
  });
  for (const p of props) {
    const spec = PROPS[p.type];
    const c = Math.cos(p.yaw), sn = Math.sin(p.yaw);
    for (const off of spec.circles || [0]) {
      const col = { x: p.x + c * off, z: p.z + sn * off, r: spec.r, kind: p.type, top: p.y + spec.top, idx: p.idx, ref: p, dead: false, beh: spec, prop: true };
      colliders.push(col);
      p.cols.push(col);
    }
  }
  const pumps = props.filter((p) => PROPS[p.type]?.explosive);
  /** Acende uma bomba (fuse = atraso ate explodir). */
  const ignite = (p, fuse) => {
    if (p.burnt || p.lit) return false;
    p.lit = true; p.fuse = fuse;
    return true;
  };
  const cgrid = new Map();
  const CC = 16;
  colliders.forEach((c, i) => {
    const k = key(Math.floor(c.x / CC), Math.floor(c.z / CC));
    if (!cgrid.has(k)) cgrid.set(k, []);
    cgrid.get(k).push(i);
  });

  return {
    city, blocks:city?.blocks, trees, rocks, houses, props, pumps, ignite, colliders, dist, inField, iceSeracs, igloos,
    /** Colisores num raio em torno de (x,z). */
    query(x, z, r, out = []) {
      out.length = 0;
      const cx = Math.floor(x / CC), cz = Math.floor(z / CC);
      const n = Math.ceil((r + 6) / CC);
      for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
        const l = cgrid.get(key(cx + a, cz + b));
        if (l) for (const i of l) if (!colliders[i].dead) out.push(colliders[i]);
      }
      return out;
    },
    /** Poder que acerta (x,z) com raio r: destroi arvores e pedras (casas resistem). Retorna os destruidos [{kind, idx, x, z}]. */
    blast(x, z, r) {
      const hit = [];
      for (const c of colliders) {
        if (c.dead || c.kind === 'house' || (c.beh && c.beh.immune)) continue;
        if (Math.hypot(c.x - x, c.z - z) > r + c.r) continue;
        if (c.beh && c.beh.explosive) { ignite(c.ref, PUMP.fuse); continue; } // poderes acendem as bombas
        c.dead = c.ref.dead = true;
        hit.push({ kind: c.kind, idx: c.idx, x: c.x, z: c.z, h: c.top });
      }
      return hit;
    },
    /** Gelo: marca casas/arvores/pedras no raio como congeladas (so visual). Retorna os alvos novos. */
    freeze(x, z, r) {
      const hit = [];
      for (const c of colliders) {
        if (c.dead || c.ref.frozen || c.kind === 'traffic' || c.kind === 'facade') continue;
        if (Math.hypot(c.x - x, c.z - z) > r + c.r) continue;
        c.ref.frozen = true;
        hit.push({ kind: c.kind, idx: c.idx, x: c.x, z: c.z });
      }
      return hit;
    },
    /** Rodada nova: o que foi destruido fica ate o fim da partida; pavio aceso queima de vez (nao explode na contagem). */
    settle() {
      const burnt = [];
      for (const c of colliders) if (c.ref.lit && !c.ref.burnt) { c.ref.burnt = true; c.ref.lit = false; c.ref.dead = c.dead = true; burnt.push(c.ref); }
      return burnt;
    },
    /** Partida nova (e tecla R do Campo de Provas): tudo volta ao lugar. */
    restore() {
      for (const c of colliders) if (c.beh?.respawn) c.ref.burnt = c.ref.lit = false;
      for (const c of colliders) {
        if (c.ref.lit && !c.ref.burnt) { c.ref.burnt = true; c.ref.lit = false; c.ref.dead = c.dead = true; continue; } // cadeia interrompida pelo fim da rodada: queima de vez
        if (c.ref.burnt) continue; // bomba queimada: fica assim ate o fim da partida
        c.dead = false; c.ref.dead = false; c.ref.frozen = false;
        if (c.ref.lit) { c.ref.lit = false; c.ref.fuse = 0; }
      }
    },
  };
}
