// Acoes grandes (1.1.0): com 3 pontos de estilo o piloto detona uma estrutura a frente (ponte, viaduto, predio, torre,
// silo, posto, outdoor, passarela, guindaste, conteineres). A demolicao e uma sequencia: cargas em cada apoio explodem uma
// depois da outra, a estrutura inclina (ou cede no meio) e cai. Depois disso o trecho fica bloqueado ate o fim da PARTIDA
// (o estado vive no Game, que e criado por partida):
//  - ponte: o tabuleiro some e quem estiver nele (ou entrar depois) despenca no vao;
//  - demais: os escombros viram pedacos solidos atravessados na pista.
// O desvio (def.branches[branch]) ja existe desde a largada; com a estrutura no chao ele vira a rota (bots e grade).
//
// def.bigActions: [{ kind, name, from, to, branch, side?, d?, charges? }]
//   from/to: trecho da pista principal que fica bloqueado (fracoes); branch: indice do desvio em def.branches
//   view: troca campos da cena do desvio (cx, cy, cz: camera; lx, ly, lz: alvo) quando o relevo esconde a entrada
//   side/d: de que lado fica a estrutura que cai na pista e a que distancia da borda; charges: numero de cargas
import { startFall, RUBBLE_KILL } from './car.js';

/** 4.0: legenda curta (2 a 3 palavras) de cada acao grande sem `name` proprio na pista. */
export const BIG_NAMES = {
  bridge: 'Ponte', overpass: 'Viaduto', footbridge: 'Passarela', building: 'Prédio', highrise: 'Edifício', tower: "Caixa d'água",
  silo: 'Silo', pylon: 'Torre de transmissão', crane: 'Guindaste', billboard: 'Outdoor gigante', gasstation: 'Posto de gasolina',
  containers: 'Contêineres', worksite: 'Obra', landslide: 'Deslizamento', dam: 'Barragem', clocktower: 'Torre do relógio',
  fortress: 'Fortaleza', train: 'Trem', ship: 'Navio', plane: 'Avião', grain: 'Silo de grãos', watertower: "Caixa d'água",
  derail: 'Trem descarrilado', stampede: 'Estouro da boiada', harvesters: 'Colheitadeiras', haytruck: 'Caminhão de feno',
  pipe: 'Cano rompido', freight: 'Trem de carga', laje: 'Míssil na favela',
};
export const BIG = {
  cost: 3, // pontos de estilo
  reachMin: 25, reachMax: 260, // a estrutura tem que estar a frente, entre estas distancias (ao longo da pista)
  lead: 0, // s ate a 1a carga (4.0: no toque; tipos com voo, como o missil, tem o proprio lead)
  gap: 0.05, // s entre cargas (4.0: rajada; a estrutura comeca a cair logo no toque)
  fall: 1.1, // s da ultima carga ate a estrutura cair de vez (padrao; cada tipo tem o seu em KINDS)
  blast: 6.5, // raio de cada carga: quem estiver dentro explode
  slow: 3.4, // s de camera lenta (o host decide a escala)
};

/**
 * 2.0: um registro por tipo de estrutura. A TV, o celular e a cena de cinema leem daqui.
 *  place: 'side' (ao lado da pista, cai atravessada nela), 'over' (cruza por cima da pista) ou 'span' (a pista passa nela)
 *  style: como cai: 'tip' (tomba inteira como um corpo rigido), 'pancake' (inclina pouco e desaba sobre si),
 *         'sag' (cede no meio e se parte) ou 'slide' (pilha que escorrega)
 *  tall: altura (u); foot: [ao longo da pista, na largura] da base; charges: cargas; fall: s da ultima carga ao impacto;
 *  d: distancia padrao da borda da pista ao centro; blast: raio de cada carga; tilt: inclinacao (rad) no momento do impacto
 */
export const KINDS = {
  bridge: { place: 'span', style: 'sag', tall: 3, charges: 6, fall: 1.1, tilt: 0 },
  overpass: { place: 'over', style: 'sag', tall: 9, charges: 4, fall: 1.2, tilt: 0 },
  footbridge: { place: 'over', style: 'sag', tall: 6.5, charges: 4, fall: 1.0, tilt: 0 },
  building: { place: 'side', style: 'pancake', tall: 16, foot: [16, 12], charges: 4, fall: 1.3, d: 14, tilt: 0.32 },
  highrise: { place: 'side', style: 'pancake', tall: 33, foot: [14, 14], charges: 6, fall: 1.55, d: 16, tilt: 0.42 },
  tower: { place: 'side', style: 'tip', tall: 31, foot: [7, 7], charges: 4, fall: 1.35, d: 10, tilt: 1.1 },
  silo: { place: 'side', style: 'tip', tall: 28, foot: [9, 9], charges: 4, fall: 1.35, d: 10, tilt: 1.15 },
  pylon: { place: 'side', style: 'tip', tall: 36, foot: [8, 8], charges: 4, fall: 1.5, d: 10, tilt: 1.2 },
  crane: { place: 'side', style: 'tip', tall: 34, foot: [4, 4], charges: 4, fall: 1.5, d: 9, tilt: 1.25 },
  billboard: { place: 'side', style: 'tip', tall: 16, foot: [14, 2], charges: 2, fall: 1.1, d: 8, tilt: 1.3 },
  gasstation: { place: 'side', style: 'pancake', tall: 7, foot: [18, 12], charges: 5, fall: 1.0, d: 10, blast: 8.5, tilt: 0.18 },
  containers: { place: 'side', style: 'slide', tall: 8, foot: [19, 6], charges: 4, fall: 0.9, d: 6, tilt: 0.25 },
  // Rio: `lead` = s ate a primeira carga (na laje, o voo do missil do submarino)
  worksite: { place: 'side', style: 'pancake', tall: 36, foot: [20, 14], charges: 6, fall: 1.55, d: 16, tilt: 0.42 },
  landslide: { place: 'side', style: 'slide', tall: 24, foot: [30, 12], charges: 3, fall: 1.4, d: 8, tilt: 0.25 },
  // Europa: `far` = fora da pista (a barragem, em `pos`): vale de qualquer ponto da volta e nao deixa entulho na rua
  dam: { place: 'far', style: 'slide', tall: 46, foot: [60, 10], charges: 5, fall: 1.6, tilt: 0.1 },
  clocktower: { place: 'side', style: 'tip', tall: 44, foot: [10, 10], charges: 4, fall: 1.7, d: 11, tilt: 1.2 },
  fortress: { place: 'side', style: 'slide', tall: 30, foot: [26, 14], charges: 5, fall: 1.5, d: 10, tilt: 0.35 },
  train: { place: 'side', style: 'slide', tall: 9, foot: [40, 8], charges: 3, lead: 1.4, fall: 1.2, d: 14, tilt: 0.3 },
  ship: { place: 'side', style: 'slide', tall: 24, foot: [60, 16], charges: 3, lead: 1.0, fall: 1.8, d: 22, tilt: 0.25 },
  // Fazenda (render/fazendaBig.js). `auto` na definicao = acontecimento sorteado (sim/luck.js), que piloto nenhum aciona
  plane: { place: 'side', style: 'slide', tall: 5, foot: [9, 6], charges: 1, lead: 1.1, fall: 0.35, d: -10, blast: 9, tilt: 0.1, rows: 2, rScale: 0.58, spanFrac: 0.56 },
  grain: { place: 'side', style: 'tip', tall: 24, foot: [12, 12], charges: 3, fall: 1.5, d: 13, tilt: 1.1 },
  watertower: { place: 'side', style: 'tip', tall: 30, foot: [9, 9], charges: 4, fall: 1.5, d: 10, tilt: 1.2 },
  derail: { place: 'side', style: 'slide', tall: 6, foot: [30, 6], charges: 2, lead: 0.5, fall: 1.0, d: 6, tilt: 0.2 },
  stampede: { place: 'side', style: 'slide', tall: 3, foot: [16, 12], charges: 0, lead: 0.6, fall: 1.4, d: 14, tilt: 0 },
  harvesters: { place: 'side', style: 'slide', tall: 6, foot: [16, 8], charges: 0, lead: 0.8, fall: 1.2, d: -10, tilt: 0 },
  haytruck: { place: 'side', style: 'slide', tall: 5, foot: [18, 5], charges: 0, lead: 0.8, fall: 1.4, d: -9, tilt: 0 },
  pipe: { place: 'side', style: 'slide', tall: 9, foot: [6, 6], charges: 0, lead: 0.6, fall: 1.2, d: 4, tilt: 0 },
  freight: { place: 'side', style: 'slide', tall: 6, foot: [60, 6], charges: 0, lead: 1.2, fall: 1.2, d: 14, tilt: 0 },
  laje: { place: 'side', style: 'pancake', tall: 13, foot: [24, 12], charges: 1, lead: 5.2, fall: 1.0, d: 9, blast: 12, tilt: 0.2 },
};
export const kindOf = (k) => KINDS[k] || KINDS.building;

/** Duracao da demolicao (s de simulacao): do disparo ao impacto (quando o entulho passa a bater). */
export const bigDur = (site) => (site.lead ?? BIG.lead) + site.charges.length * BIG.gap + (site.fall ?? BIG.fall);
/** Instante da ultima carga (a estrutura comeca a inclinar). */
export const bigLast = (site) => chargeAt(site, site.charges.length - 1);
/** Instante da carga k. */
export const chargeAt = (site, k) => (site.lead ?? BIG.lead) + k * BIG.gap;

// 1.1.3: os escombros sao pedacos de entulho (sem parede invisivel): cada um e um circulo com o tamanho do pedaco que a TV
// desenha no mesmo lugar. Bater rapido explode o carro; devagar ele so raspa.
// 2.0: o entulho e uma PILHA fechada atravessando a pista inteira: pedacos grandes em fileiras, sobrepostos (a soma dos
// raios vizinhos passa do passo da grade), entao nao sobra vao por onde um carro passe. O trecho so se atravessa pelo desvio.
export const RUBBLE = {
  rMin: 2.0, rMax: 2.6, // raio de cada pedaco
  along: 3.4, across: 3.4, // passo da grade (ao longo da pista e na largura): menor que 2 * rMin, os pedacos se encostam
  jitter: 0.35, // deslocamento sorteado de cada pedaco dentro da celula (u)
  rows: 4, // fileiras ao longo da pista (a pilha tem ~4 x 3,4 = 13,6 u de fundo), centradas na estrutura
  get killSpeed() { return RUBBLE_KILL; }, // (lido so no uso: car.js e a cidade do Rio se importam em ciclo) u/s: acima disso, bater num pedaco explode o carro (sim/car.js)
  under: 1.2, // folga (u) alem do raio: quem estiver embaixo de um pedaco quando a estrutura cai explode
};
// sorteio fixo por estrutura e pedaco (mesmo resultado na TV, no celular e na simulacao)
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Dados fixos de cada estrutura (cargas, escombros, desvio), guardados na pista: a TV e o celular desenham a partir deles. */
export function bigSites(track) {
  if (track.bigSites) return track.bigSites;
  const L = track.length;
  track.bigSites = (track.def.noStyle ? [] : track.def.bigActions || []).map((d, i) => {
      const kind = KINDS[d.kind] ? d.kind : 'building', K = KINDS[kind];
      const sFrom = d.from * L, sTo = d.to * L, s = ((sFrom + sTo) / 2) % L;
      const pt = track.pointAt(s), hw = track.HW[pt.idx];
      const bridge = K.place === 'span', over = K.place === 'over', far = K.place === 'far';
      const side = d.side ?? 1, off = K.place === 'side' ? side * (hw + (d.d ?? K.d ?? 14)) : 0;
      const n = d.charges ?? K.charges;
      const cx = far ? d.pos[0] : pt.x + pt.nx * off, cz = far ? d.pos[2] : pt.z + pt.nz * off, y0 = far ? d.pos[1] : track.elevAt(s);
      // cargas: na ponte, nos apoios ao longo do vao (alternando os lados); no viaduto e na passarela, nos pilares dos dois
      // lados da pista; nas demais, nos cantos e no meio dos lados da base (no outdoor, nas duas pernas)
      const charges = [];
      const [fw, fd] = K.foot || [8, 8];
      const ring = n <= 2 ? [[-0.3, 0], [0.3, 0]] : [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5], [0, 0.5], [0, -0.5], [-0.5, 0], [0.5, 0]];
      for (let k = 0; k < n; k++) {
        if (far) charges.push({ x: cx, z: cz + ((k + 0.5) / n - 0.5) * (d.span ?? fw), y: y0 + K.tall * 0.4, s });
        else if (bridge) {
          const sk = sFrom + ((k + 0.5) / n) * (sTo - sFrom), q = track.pointAt(sk), sd = (k % 2 ? 1 : -1) * (hw - 1);
          charges.push({ x: q.x + q.nx * sd, z: q.z + q.nz * sd, y: track.elevAt(sk) - 1.5, s: sk });
        } else if (over) {
          const sk = s + (n > 2 ? ((k >> 1) % 2 ? 2.6 : -2.6) : 0), q = track.pointAt(sk), sd = (k % 2 ? 1 : -1) * (hw + track.verge + 2.6);
          charges.push({ x: q.x + q.nx * sd, z: q.z + q.nz * sd, y: track.elevAt(sk) + 0.4, s: sk });
        } else {
          // a base da estrutura: a = ao longo da pista, b = na largura (positivo = lado da pista); um pouco para fora da parede
          const [ua, ub] = ring[k % ring.length], a = ua * (fw + 1.2), b = ub * (fd + 1.2) * side;
          charges.push({ x: cx + pt.tx * a - pt.nx * b, z: cz + pt.tz * a - pt.nz * b, y: y0 + 0.5, s });
        }
      }
      // escombros: pedacos espalhados pelo trecho, numa grade com sorteio fixo e vaos entre eles (so estruturas que caem na pista)
      const rubble = [];
      if (!bridge && !far) {
        const R = RUBBLE, rScale = d.rScale ?? K.rScale ?? 1, spanFrac = d.spanFrac ?? K.spanFrac ?? 1;
        const rows = d.free ? 0 : Math.max(1, Math.min(d.rows ?? K.rows ?? R.rows, Math.floor((sTo - sFrom) / (R.along * rScale)) + 1));
        let n = 0;
        for (let row = 0; row < rows; row++) {
          const sk = s + (row - (rows - 1) / 2) * (R.along * rScale), q = track.pointAt(sk), h = (track.HW[q.idx] + track.verge) * spanFrac;
          // a fileira cobre a largura da estrutura: no aviao caido fica justa na fuselagem/asas
          const stepAcross = R.across * rScale;
          const cnt = Math.max(2, Math.ceil((2 * h) / stepAcross) + 1), step = (2 * h) / (cnt - 1);
          for (let c = 0; c < cnt; c++, n++) {
            const r = (R.rMin + (R.rMax - R.rMin) * hash(i * 7919 + 2, n)) * rScale;
            const ja = (hash(i * 7919 + 3, n) - 0.5) * 2 * R.jitter * rScale, jd = (c === 0 || c === cnt - 1) ? 0 : (hash(i * 7919 + 4, n) - 0.5) * 2 * R.jitter * rScale;
            const dd = -h + c * step + jd, qq = track.pointAt(sk + ja);
            rubble.push({ x: qq.x + qq.nx * dd, z: qq.z + qq.nz * dd, r, y: track.elevAt(sk + ja), active: false, rubble: true, deadly: true, seed: hash(i * 7919 + 5, n), row });
          }
        }
      }
      const br = track.branches[d.branch ?? -1] || null;
      const ent = br ? track.branchPoint(br, 0.12, {}) : null;
      // 2.0: para a cena mostrar o desvio: entrada, um ponto mais para dentro dele e uma camera na pista principal antes da
      // entrada, um pouco para o lado do desvio
      let detour = null;
      if (br) {
        const far = track.branchPoint(br, 0.34, {}), back = track.pointAt(((br.sFrom - 34) % L + L) % L);
        const dsd = Math.sign((ent.x - back.x) * back.nx + (ent.z - back.z) * back.nz) || 1;
        detour = { x: ent.x, z: ent.z, lx: far.x, lz: far.z, cx: back.x + back.nx * dsd * 6, cz: back.z + back.nz * dsd * 6, cy: track.elevAt(((br.sFrom - 34) % L + L) % L), ...d.view };
      }
      const site = {
        i, ...d, name: d.name || BIG_NAMES[kind] || 'Demolição', kind, place: K.place, style: K.style, tall: K.tall, foot: K.foot || null, tilt: K.tilt, fall: d.fall ?? K.fall, lead: d.lead ?? K.lead, blast: K.blast ?? BIG.blast,
        bridge, over, far, sFrom, sTo, s, x: cx, z: cz, y: y0, hw: hw + track.verge, nx: pt.nx, nz: pt.nz, tx: pt.tx, tz: pt.tz, side, off, charges, rubble, br,
        detourAt: ent ? [ent.x, ent.z] : null, detour,
      };
      site.gate = br?.gate && !track.def.routes ? gateOf(track, br) : [];
      site.dur = bigDur(site);
      return site;
    });
  return track.bigSites;
}

/** Portao do desvio (`gate`): circulos solidos de borda a borda, logo depois de a boca sair da pista. Abre quando a estrutura cai. */
function gateOf(track, br) {
  const nr = track.newNear();
  for (let k = 6; k < br.pts.length; k++) {
    const p = br.pts[k];
    track.nearest(p.x, p.z, -1, nr);
    if (nr.dist < track.edgeAt(nr.idx) + br.hw + 1) continue;
    const q = track.branchPoint(br, k / (br.pts.length - 1), {}), out = [], y = track.terrain ? track.terrain.heightAt(p.x, p.z) : 0;
    for (let d = -br.hw; d <= br.hw + 0.01; d += br.hw / 3) out.push({ x: q.x - q.tz * d, z: q.z + q.tx * d, r: 1.4, y, active: true, gate: true });
    return out;
  }
  return [];
}

export class BigActions {
  constructor(track) {
    this.track = track;
    this.game = null;
    // estado por partida (a pista pode ser a mesma de outra partida): copias com os escombros proprios
    this.sites = bigSites(track).map((d) => ({ ...d, rubble: d.rubble.map((r) => ({ ...r })), state: 'ready', t: 0, k: 0, by: -1 }));
    this._obs = this.sites.flatMap((t) => t.gate);
  }

  /** Circulos solidos dos escombros (estruturas ja derrubadas). */
  get obstacles() { return this._obs; }

  /** Ha alguma estrutura derrubada cobrindo o progresso `p` (com folga `m` antes)? Usado pela grade de largada. */
  blockedAt(p, m = 30) {
    const L = this.track.length, s = ((p % L) + L) % L;
    for (const t of this.sites) {
      if (t.state === 'ready' || t.state === 'gone' || t.far || (t.free && t.state === 'down')) continue; // `free`: so fecha a rua enquanto passa
      const a = (t.br?.sync ? t.br.sFrom : t.sFrom) - m, b = t.sTo + 10;
      if ((s >= a && s <= b) || (s + L >= a && s + L <= b) || (s - L >= a && s - L <= b)) return true;
    }
    return false;
  }

  /** Estrutura pronta mais proxima a frente do carro, dentro do alcance. */
  siteAhead(car) {
    if (!car.near) return null;
    const L = this.track.length, s0 = ((car.progress % L) + L) % L;
    let best = null, bd = Infinity;
    for (const t of this.sites) {
      if (t.state !== 'ready' || t.far || t.auto) continue;
      if (t.launch) {
        // o missil do baile funk so pode ser acionado perto do submarino (orla)
        if (Math.hypot(car.x - t.launch[0], car.z - t.launch[1]) < 320 && !best) { best = t; bd = 0; }
        continue;
      }
      let ds = t.sFrom - s0;
      if (ds < -40) ds += L;
      if (ds >= BIG.reachMin - 40 && ds <= BIG.reachMax && ds < bd) { bd = ds; best = t; }
    }
    return best || this.sites.find((t) => t.far && t.state === 'ready') || null; // a barragem responde de qualquer setor
  }

  /** Estruturas prontas visiveis na tela da TV (mais remotas `far` e missil `launch` se `car` estiver no alcance). */
  visibleSites(camera, car = null) {
    const out = [];
    const L = this.track.length;
    const s0 = car?.near ? ((car.progress % L) + L) % L : -1;
    for (const t of this.sites) {
      if (t.state !== 'ready' || t.auto) continue;
      if (t.far) {
        if (car) out.push(t);
        continue;
      }
      if (t.launch) {
        // o missil do baile funk so pode ser acionado perto do submarino (nunca pela visibilidade da laje na favela)
        if (car && Math.hypot(car.x - t.launch[0], car.z - t.launch[1]) < 320) out.push(t);
        continue;
      }
      let seen = false;
      if (camera?.ready) {
        const pt = this.track.pointAt(t.s);
        const py = this.track.elevAt(t.s);
        seen = camera.pointOnScreen(t.x, t.y + Math.min(t.tall * 0.45, 14), t.z, 1.06)
          || camera.pointOnScreen(pt.x, py + 3, pt.z, 1.04);
      }
      if (seen) out.push(t);
    }
    return out;
  }

  /** Estrutura prioritaria na tela para `car`: na tela mais perto de rival (< 70 u), senao mais perto de `car`; por ultimo remota (`far`). */
  bestSite(car, game = this.game) {
    const cam = game?.camera;
    if (!cam?.ready) return this.siteAhead(car);
    const list = this.visibleSites(cam, car);
    if (!list.length) return null;
    const onScr = list.filter((t) => !t.far);
    if (onScr.length) {
      const cars = game.cars || [];
      let bestRival = null, brd = 70;
      for (const t of onScr) {
        for (const o of cars) {
          if (o === car || !o.alive || o.state !== 'run') continue;
          const d = Math.hypot(o.x - t.x, o.z - t.z);
          if (d < brd) { brd = d; bestRival = t; }
        }
      }
      if (bestRival) return bestRival;
      let bestSelf = null, bsd = Infinity;
      for (const t of onScr) {
        const tx = t.launch ? t.launch[0] : t.x, tz = t.launch ? t.launch[1] : t.z;
        const d = Math.hypot(car.x - tx, car.z - tz);
        if (d < bsd) { bsd = d; bestSelf = t; }
      }
      return bestSelf;
    }
    return list[0];
  }

  canTrigger(car, game = this.game) { return car.alive && (car.bar || 0) >= BIG.cost && !!this.bestSite(car, game); }

  trigger(car, game = this.game) {
    const t = (car.bar || 0) >= BIG.cost ? this.bestSite(car, game) : null;
    if (!t) return false;
    car.bar -= BIG.cost;
    this.arm(t, game, car.id);
    return true;
  }

  /** Comeca a sequencia de demolicao (tambem chamado pelas placas do Campo de Provas, com by = -1). */
  arm(t, game, by = -1) {
    if (t.state !== 'ready') return false;
    if (t.kind === 'derail') for (const o of this.sites) if (o.pass && o.state !== 'gone') this.clear(o); // e o mesmo trem que descarrila
    t.state = 'arming'; t.t = 0; t.k = 0; t.by = by;
    const dur = t.dur;
    const entry = t.br ? this.track.branchPoint(t.br, 0.12, {}) : null;
    game.events.push({
      type: 'bigArm', i: t.i, kind: t.kind, name: t.name || '', by, x: t.x, y: t.y, z: t.z, s: t.s, dur, slow: BIG.slow,
      charges: t.charges.map((c) => [c.x, c.y, c.z]), detour: entry ? [entry.x, entry.z] : null,
    });
    return true;
  }

  /** Trem que passou (`pass`: s com a rua fechada): a cancela abre e o trecho volta ao normal. */
  clear(t) {
    t.state = 'gone';
    this._obs = this._obs.filter((o) => !t.rubble.includes(o));
    for (const r of t.rubble) r.active = false;
  }

  /** Volta tudo ao normal (Campo de Provas, tecla R). Numa partida normal nada se reconstroi. */
  rebuild(game) {
    for (const t of this.sites) { t.state = 'ready'; t.t = 0; t.k = 0; t.by = -1; for (const r of t.rubble) r.active = false; }
    this._obs = this.sites.flatMap((t) => t.gate);
    game?.events.push({ type: 'bigRebuild' });
  }

  update(dt, game) {
    for (const t of this.sites) {
      if (t.state === 'arming') {
        t.t += dt;
        while (t.k < t.charges.length && t.t >= chargeAt(t, t.k)) {
          const c = t.charges[t.k];
          game.events.push({ type: 'bigCharge', i: t.i, k: t.k, x: c.x, y: c.y, z: c.z, last: t.k === t.charges.length - 1 });
          // a carga mata quem estiver dentro do raio
          for (const car of game.cars) {
            if (!car.alive || car.state === 'falling') continue;
            if (Math.hypot(car.x - c.x, car.z - c.z) < t.blast && Math.abs((car.y || 0) - c.y) < 8) game.explodeCar(car, 'big', t.by, c.x, c.z);
          }
          t.k++;
        }
        if (t.t >= t.dur) {
          t.state = 'down';
          if (t.gate.length) this._obs = this._obs.filter((o) => !t.gate.includes(o));
          for (const r of t.rubble) { r.active = true; this._obs.push(r); }
          game.events.push({ type: 'bigCollapse', i: t.i, kind: t.kind, x: t.x, y: t.y, z: t.z });
          // quem esta no trecho quando a estrutura cai: despenca (ponte) ou, embaixo de um pedaco de entulho, e esmagado
          for (const car of game.cars) if (car.alive && (t.bridge ? this.onSpan(t, car) : this.under(t, car))) this.hit(t, car, game);
          if (t.launch) this.nukeKill(t, game);
        }
      } else if (t.state === 'down' && t.pass) {
        t.t += dt;
        // o ultimo vagao passou: a rua abre na hora e o desvio continua valendo mais um pouco para quem ja escolheu
        if (t.t >= t.dur + t.pass && t.rubble[0]?.active) { this._obs = this._obs.filter((o) => !t.rubble.includes(o)); for (const r of t.rubble) r.active = false; }
        if (t.t >= t.dur + t.pass + 5 && !(t.br && game.cars.some((c) => c.alive && game.routes?.under(c, 6)?.b === t.br))) this.clear(t); // espera o desvio esvaziar
      } else if (t.state === 'down' && t.bridge) {
        // ponte no chao: quem entra no vao pela pista principal despenca
        for (const car of game.cars) if (car.alive && car.state === 'run' && !car.air && this.onSpan(t, car)) this.hit(t, car, game);
      }
    }
    // entulho ja caido nao explode mais quem bate (morte apenas quando cai em cima em `under`)
    for (const car of game.cars) car.rubbleHit = 0;
  }

  /** 4.0: a bomba da laje (Rio) mata na hora todo mundo na favela, o trecho `morro` de `def.districts` (e os atalhos que
   *  saem dele), inclusive no ar, em atalho ou recem-renascido. Lapa e centro vem antes do trecho; a mata do Corcovado, depois. */
  nukeKill(t, game) {
    const z = (this.track.def.districts || []).find((d) => d.kind === 'morro');
    if (!z) return;
    const L = this.track.length;
    for (const car of game.cars) {
      const n = car.near;
      if (!car.alive || !n || Math.abs(n.d) > 160) continue;
      const s = ((n.s % L) + L) % L;
      const a = z.from * L, b = z.to * L; // trechos em fracao da volta (at() de sim/tracks/rio.js)
      if (a <= b ? s < a || s > b : s < a && s > b) continue;
      game.events.push({ type: 'explode', kind: 'big', x: car.x, z: car.z, owner: t.by, car: car.id });
      game.kill(car, 'big', t.by);
    }
  }

  /** O carro esta embaixo de algum pedaco de entulho da estrutura `t` (na hora da queda)? */
  under(t, car) {
    if (car.state === 'falling') return false;
    for (const r of t.rubble) if (Math.hypot(r.x - car.x, r.z - car.z) < r.r + RUBBLE.under && Math.abs((car.y || 0) - r.y) < 6) return true;
    return false;
  }

  /** O carro esta na pista principal dentro do trecho da estrutura (e nao no desvio)? */
  onSpan(t, car) {
    const n = car.near;
    if (!n || car.state === 'falling') return false;
    if (t.br && this.track.branchAt(car.x, car.z, 2)) return false;
    const L = this.track.length, s = ((n.s % L) + L) % L;
    const inS = (s >= t.sFrom && s <= t.sTo) || (t.sTo > L && s + L <= t.sTo);
    return inS && Math.abs(n.d) <= this.track.HW[n.idx] + this.track.verge + 0.5;
  }

  hit(t, car, game) {
    if (t.bridge) { car.killBy = t.by; startFall(car, game.events, 'chasm'); }
    else game.explodeCar(car, 'big', t.by);
  }

  /** Bot com 3 pontos: detona quando um rival a frente esta chegando no trecho (e ele proprio ainda longe). */
  botWants(car, game) {
    const t = this.canTrigger(car) ? this.siteAhead(car) : null;
    if (!t) return false;
    if (t.far) return game.rng() < 0.01; // a barragem nao mira ninguem: de vez em quando
    const dur = t.dur;
    for (const o of game.cars) {
      if (o === car || !o.alive || o.progress <= car.progress) continue;
      const L = this.track.length, so = ((o.progress % L) + L) % L;
      let ds = t.sFrom - so;
      if (ds < -20) ds += L;
      const tArr = ds / Math.max(12, o.speed);
      if (tArr > dur * 0.6 && tArr < dur * 1.2) return true;
    }
    return false;
  }
}
