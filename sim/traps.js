// Armadilhas acionaveis (Fase 1): arvore a beira da pista que cai atravessada.
// Aciona de dois jeitos: pelos pontos de estilo do piloto (sim/style.js: derrapar, voar e eliminar enchem 3;
// a arvore gasta 1) ou por um poder que explode perto dela. Sempre ha ~1 s de aviso antes de cair.
// Quem esta embaixo na hora da queda explode; depois o tronco fica deitado como obstaculo, com uma passagem do outro lado.

import { inCornfield } from './farm.js';

export const TRAP = {
  warn: 0, // 4.0: sem aviso: o objeto comeca a cair no toque (pedido do Leonardo, 24-12-2026)
  land: 0.4, // s do toque ate o objeto chegar ao chao (render/traps.js: FALL_K ~0,35 s): so entao bate e mata
  cover: 0.62, // fracao da largura da pista coberta pelo tronco (sobra uma passagem)
  reachMin: 25, reachMax: 120, // a arvore precisa estar entre isso a frente de quem aciona (u)
  cost: 1, // partes da barra
  barMax: 3,
  blastR: 9, // explosao de poder a menos disso da arvore derruba ela
  bombFuse: 0, // 4.0: o barril/bomba/dinamite detonado a distancia explode no toque
};

const CIRCLE_R = 1.15, CIRCLE_GAP = 1.6;

/** 4.0: s do toque ate o objeto chegar ao chao, igual ao desenho (render/traps.js: tomba ~0,35 s, escorrega 0,7, carro que
 * explode e capota 1,05, despenca do alto ~0,8, espalha 0,55-0,9). So entao bate e mata. */
export function landTime(kind) {
  const K = kindOf(kind) || {};
  return K.slide && K.boom ? 1.05 : K.drop ? 0.8 : K.slide || K.scatter ? 0.7 : TRAP.land;
}

/**
 * 1.1.2: o que cai na pista, alem da arvore. `cover` = fracao da largura que fica bloqueada, `r` = raio dos circulos de
 * colisao. Quase todos tombam atravessados pela base (como a arvore); `scatter` = pilha que se espalha em pedacos soltos;
 * `drop` = carga que despenca de cima (guindaste) no meio da faixa do lado dele. Sempre sobra passagem.
 */
export const TRAP_KINDS = {
  tree: { cover: 0.62, r: 1.15 },
  pole: { cover: 0.6, r: 0.7 }, // poste com fiacao
  billboard: { cover: 0.55, r: 1.1 }, // outdoor
  tank: { cover: 0.5, r: 1.5 }, // caixa d'agua na torre
  scaffold: { cover: 0.55, r: 1.1 }, // andaime de obra
  facade: { cover: 0.45, r: 1.4, trunk: 2.2 }, // fachada de casa que desaba em entulho
  tires: { cover: 0.5, r: 0.75, scatter: 9 }, // pilha de pneus que estoura e espalha
  crane: { cover: 0.4, r: 1.6, drop: true, trunk: 2.2 }, // guindaste solta o conteiner
  // Plano 2.0 (mapas reais): `boom` = explode na base (causa 'gas' ou 'carbomb') (raio BLAST, acende barris e derruba o vizinho);
  // `slide` = tomba e escorrega para a pista (o desenho vai da base ate o fim dos circulos)
  gas: { cover: 0.5, r: 0.8, scatter: 7, boom: true }, // gaiola de botijoes de gas: explode e espalha os botijoes
  rooftank: { cover: 0.45, r: 1.5, drop: true, trunk: 2.4 }, // caixa d'agua no telhado do predio: despenca na pista
  shopsign: { cover: 0.55, r: 1.0 }, // letreiro de loja em dois pes
  lamppost: { cover: 0.6, r: 0.6, trunk: 0.7 }, // poste de luz: os fios arrebentam e ficam soltando faisca
  newsstand: { cover: 0.42, r: 1.4, slide: true, trunk: 1.8 }, // banca de jornal que tomba e escorrega
  stall: { cover: 0.5, r: 0.85, scatter: 8, trunk: 1.6 }, // barraca de feira: a lona desaba e os caixotes rolam
  parkedcar: { cover: 0.4, r: 1.5, slide: true, boom: true, trunk: 1.6 }, // carro estacionado que explode e capota na pista
  // Rio de Janeiro (render/rio.js desenha os tipos proprios)
  palm: { cover: 0.62, r: 0.8, trunk: 0.7 },
  beachtent: { cover: 0.5, r: 0.8, scatter: 8, trunk: 1.8 },
  kiosk: { cover: 0.42, r: 1.6, slide: true, trunk: 2.2 },
  taxi: { cover: 0.4, r: 1.5, slide: true, boom: true, trunk: 1.6 },
  marquee: { cover: 0.45, r: 1.4, drop: true, trunk: 1.4 },
  crates: { cover: 0.5, r: 0.9, scatter: 9, trunk: 1.6 },
  gate: { cover: 0.55, r: 0.7 },
  cart: { cover: 0.42, r: 1.2, slide: true, trunk: 1.4 },
  hoarding: { cover: 0.58, r: 0.7 },
  speakers: { cover: 0.62, r: 1.3, scatter: 9, trunk: 2.2 },
  spotlight: { cover: 0.6, r: 0.7 },
  truss: { cover: 0.55, r: 1.0 },
  generator: { cover: 0.4, r: 1.2, slide: true, boom: true, trunk: 1.8 },
  rocks: { cover: 0.5, r: 1.3, scatter: 7, trunk: 2.2 },
  pickup: { cover: 0.42, r: 1.6, slide: true, boom: true, trunk: 1.7 },
  pine: { cover: 0.62, r: 1.0 },
  railing: { cover: 0.55, r: 0.6 },
  // Europa (render/europa.js). `soft` = o que cai nao segura o carro: 'slick' (piso sem aderencia), 'fog' (so tapa a visao),
  // 'ramp' (vira rampa: quem passa em cima decola) ou 'door' (porta de atalho: abre e fecha; so sim/routes.js)
  awning: { cover: 0.32, r: 1.2, drop: true, trunk: 0.6 }, luggage: { cover: 0.5, r: 0.8, scatter: 9, trunk: 1.4 }, hydrant: { cover: 0.6, r: 5, soft: 'slick', trunk: 0.6 },
  taxigate: { cover: 0.42, r: 0.6, trunk: 0.5 }, van: { cover: 0.42, r: 1.6, slide: true, trunk: 1.8 }, cartload: { cover: 0.5, r: 0.8, scatter: 9, trunk: 1.4 },
  tourpanel: { cover: 0.5, r: 0.7, trunk: 0.7 }, cargonet: { cover: 0.42, r: 1.4, drop: true, trunk: 1 }, hump: { cover: 0.7, r: 4.5, soft: 'ramp', trunk: 1 },
  shutter: { cover: 0.5, r: 0.8, trunk: 0.8 }, coldroom: { cover: 0.7, r: 7, soft: 'fog', trunk: 1.8 }, flowercart: { cover: 0.5, r: 0.8, scatter: 9, trunk: 1.2 },
  pallets: { cover: 0.6, r: 4.2, soft: 'ramp', trunk: 1.4 }, jets: { cover: 0.8, r: 8, soft: 'fog', trunk: 0.6 }, tables: { cover: 0.58, r: 0.7, scatter: 10, trunk: 1.2 },
  bell: { cover: 0.45, r: 1.7, slide: true, trunk: 1.6 }, fabric: { cover: 0.55, r: 0.7, scatter: 8, trunk: 1.4 }, workshopdoor: { cover: 0.45, r: 0.8, trunk: 0.8 },
  toolcart: { cover: 0.58, r: 0.7, scatter: 10, trunk: 1.1 }, woodcart: { cover: 0.42, r: 1.4, slide: true, trunk: 1.7 }, mixer: { cover: 0.65, r: 5, soft: 'slick', trunk: 1.8 },
  jib: { cover: 0.42, r: 1.6, drop: true, trunk: 1.2 }, opengate: { cover: 0.45, r: 0.7, trunk: 0.5 }, vinefence: { cover: 0.58, r: 0.7, scatter: 9, trunk: 0.5 }, servicecar: { cover: 0.55, r: 4.2, soft: 'ramp', trunk: 1.6 },
  banner: { cover: 0.7, r: 6, soft: 'fog', trunk: 0.7 }, ashlar: { cover: 0.5, r: 1.1, scatter: 7, trunk: 1.8 }, casks: { cover: 0.5, r: 0.9, scatter: 8, trunk: 1.6 },
  sprinkler: { cover: 0.6, r: 5, soft: 'slick', trunk: 0.5 }, grapes: { cover: 0.65, r: 5, soft: 'slick', trunk: 1.8 }, press: { cover: 0.7, r: 7, soft: 'fog', trunk: 1.7 },
  board: { cover: 0.45, r: 1.3, drop: true, trunk: 0.7 }, lockers: { cover: 0.45, r: 0.8, trunk: 0.9 }, steam: { cover: 0.8, r: 8, soft: 'fog', trunk: 0.8 },
  cleaning: { cover: 0.4, r: 1.1, slide: true, trunk: 1.2 }, gangway: { cover: 0.55, r: 4.2, soft: 'ramp', trunk: 1 }, hose: { cover: 0.6, r: 5, soft: 'slick', trunk: 0.8 },
  terminalgate: { cover: 0.5, r: 0.7, trunk: 0.7 }, door: { cover: 0, r: 0, soft: 'door', trunk: 0.4 },
};
// Fazenda (render/fazendaTraps.js): fora de TRAP_KINDS para o Campo de Provas continuar igual
const FAZENDA_KINDS = {
  haybale: { cover: 0.42, r: 1.5, slide: true, trunk: 1.4 }, tireswing: { cover: 0.5, r: 0.8, scatter: 6, trunk: 0.6 }, stakes: { cover: 0.55, r: 0.7, scatter: 9, trunk: 0.8 }, haystack: { cover: 0.5, r: 1, scatter: 9, trunk: 1.8 },
  feedsacks: { cover: 0.5, r: 0.8, scatter: 9, trunk: 1.4 }, hoist: { cover: 0.4, r: 1.5, drop: true, trunk: 0.9 }, compressor: { cover: 0.7, r: 7, soft: 'fog', trunk: 1.4 }, trough: { cover: 0.6, r: 5, soft: 'slick', trunk: 1.5 },
  hopper: { cover: 0.62, r: 5, soft: 'slick', trunk: 1.8 }, conveyor: { cover: 0.55, r: 0.9, trunk: 1.3 }, graincart: { cover: 0.42, r: 1.6, slide: true, trunk: 1.8 }, wagondoor: { cover: 0.45, r: 1, trunk: 0.9 }, pricesign: { cover: 0.55, r: 1, trunk: 1 },
  valve: { cover: 0.6, r: 5, soft: 'slick', trunk: 1.2 }, logs: { cover: 0.5, r: 1.1, scatter: 7, trunk: 1.7 }, branches: { cover: 0.55, r: 1, trunk: 0.8 }, pump: { cover: 0.6, r: 5, soft: 'slick', trunk: 1.4 }, winch: { cover: 0.5, r: 0.8, trunk: 1.3 },
  pumpkins: { cover: 0.55, r: 0.8, scatter: 10, trunk: 1.8 },
  // mesmas medidas das pecas da Europa que substituem: cargonet, coldroom, jets, hump, opengate, taxigate e hose
  pivot: { cover: 0.42, r: 1.4, drop: true, trunk: 1 }, tanktower: { cover: 0.45, r: 1.4, trunk: 1.2 }, sprayer: { cover: 0.7, r: 7, soft: 'fog', trunk: 1.8 }, millpump: { cover: 0.8, r: 8, soft: 'fog', trunk: 1.2 }, paddle: { cover: 0.8, r: 8, soft: 'fog', trunk: 1.2 },
  chute: { cover: 0.7, r: 4.5, soft: 'ramp', trunk: 1.2 }, tiltbed: { cover: 0.7, r: 4.5, soft: 'ramp', trunk: 1.2 }, farmgate: { cover: 0.5, r: 0.7, trunk: 0.6 }, barrier: { cover: 0.42, r: 0.6, trunk: 0.5 }, hosereel: { cover: 0.6, r: 5, soft: 'slick', trunk: 1 },
  seedboxes: { cover: 0.5, r: 0.9, scatter: 8, trunk: 1.2 }, petals: { cover: 0.5, r: 0.8, trunk: 0.7 },
};
const kindOf = (k) => TRAP_KINDS[k] || FAZENDA_KINDS[k];
/** 4.0: legenda curta (2 a 3 palavras) de cada acao pequena: mural, TV e celular (`site.name`). */
export const BOMB_NAMES = { pump: 'Bomba de gasolina', dynamite: 'Dinamite', fuelbarrel: 'Barril explosivo' };
export const TRAP_NAMES = {
  tree: 'Árvore caindo',
  pole: 'Poste com fios',
  billboard: 'Outdoor',
  tank: "Caixa d'água",
  scaffold: 'Andaime',
  facade: 'Fachada',
  tires: 'Pilha de pneus',
  crane: 'Contêiner solto',
  gas: 'Botijões de gás',
  rooftank: "Caixa d'água",
  shopsign: 'Letreiro',
  lamppost: 'Poste de luz',
  newsstand: 'Banca de jornal',
  stall: 'Barraca de feira',
  parkedcar: 'Carro-bomba',
  palm: 'Coqueiro',
  beachtent: 'Barraca de praia',
  kiosk: 'Quiosque',
  taxi: 'Táxi-bomba',
  marquee: 'Marquise',
  crates: 'Caixotes',
  gate: 'Portão',
  cart: 'Carrinho',
  hoarding: 'Tapume',
  speakers: 'Caixas de som',
  spotlight: 'Holofote',
  truss: 'Treliça do palco',
  generator: 'Gerador',
  rocks: 'Pedras',
  pickup: 'Caminhonete-bomba',
  pine: 'Pinheiro',
  railing: 'Grade',
  awning: 'Toldo',
  luggage: 'Malas',
  hydrant: 'Hidrante',
  taxigate: 'Cancela',
  van: 'Van',
  cartload: 'Carroça',
  tourpanel: 'Painel turístico',
  cargonet: 'Rede de carga',
  hump: 'Lombada',
  shutter: 'Porta de aço',
  coldroom: 'Câmara fria',
  flowercart: 'Carrinho de flores',
  pallets: 'Paletes',
  jets: 'Chafariz',
  tables: 'Mesas',
  bell: 'Sino',
  fabric: 'Tecidos',
  workshopdoor: 'Porta da oficina',
  toolcart: 'Ferramentas',
  woodcart: 'Carroça de lenha',
  mixer: 'Betoneira',
  jib: 'Lança',
  opengate: 'Portão',
  vinefence: 'Cerca da vinha',
  servicecar: 'Carro de serviço',
  banner: 'Faixa',
  ashlar: 'Blocos de pedra',
  casks: 'Barris de vinho',
  sprinkler: 'Irrigador',
  grapes: 'Uvas',
  press: 'Prensa',
  board: 'Placa',
  lockers: 'Armários',
  steam: 'Vapor',
  cleaning: 'Carrinho de limpeza',
  gangway: 'Passarela',
  hose: 'Mangueira',
  terminalgate: 'Portão do terminal',
  door: 'Porta',
  haybale: 'Fardo de feno',
  tireswing: 'Balanço de pneu',
  stakes: 'Estacas',
  haystack: 'Monte de feno',
  feedsacks: 'Sacos de ração',
  hoist: 'Talha',
  compressor: 'Compressor',
  trough: 'Bebedouro',
  hopper: 'Tremonha',
  conveyor: 'Esteira',
  graincart: 'Carreta de grãos',
  wagondoor: 'Porta do vagão',
  pricesign: 'Placa de preço',
  valve: 'Válvula',
  logs: 'Toras',
  branches: 'Galhos',
  pump: 'Bomba',
  winch: 'Guincho',
  pumpkins: 'Abóboras',
  seedboxes: 'Caixas de sementes',
  petals: 'Pétalas',
};
/** Sequencia por pista (um tipo por lugar, em ordem; as pistas tem 2 a 8 lugares); pista sem lista: arvores. */
const KINDS_BY_TRACK = {
  test: ['pole', 'crane', 'lamppost', 'tires', 'billboard', 'facade', 'gas', 'stall'],
  mountain: ['tree', 'gas', 'parkedcar', 'tires', 'pole', 'billboard', 'scaffold', 'tank'],
  farm: ['tree', 'tank', 'pole', 'gas', 'tree', 'stall', 'billboard', 'tree'],
  ice: ['tree', 'lamppost', 'scaffold', 'tires', 'tree', 'billboard', 'tank', 'tree'],
  water: ['pole', 'crane', 'stall', 'tires', 'facade', 'rooftank', 'newsstand', 'shopsign'],
  desert: ['pole', 'gas', 'billboard', 'parkedcar', 'tires', 'facade', 'scaffold', 'crane'],
  lab: Object.keys(TRAP_KINDS), // Campo de Provas: um de cada (ganha lugares extras em autoFracs)
};

export class Traps {
  constructor(track) {
    this.track = track;
    this.game = null;
    this.sites = track.map || track.def?.noStyle ? [] : buildSites(track);
    this.reset();
  }

  reset() {
    for (const t of this.sites) { t.state = 'idle'; t.t = 0; t.trunk.active = !t.br; t.trunk.knock = -1; if (t.rails) for (const c of t.rails) c.dead = false; for (const c of t.circles) c.active = false; }
    const obs = this.obstacles; obs.length = 0;
    for (const t of this.sites) obs.push(t.trunk);
  }

  /** Circulos ativos (troncos deitados) para a colisao do carro. */
  get obstacles() { return this._obs || (this._obs = []); }

  /** Alvo fora de uso: debaixo d'agua, ou porta de um atalho que nao existe mais. */
  off(t) {
    const R = this.routes;
    if (!R?.on) return false;
    if (t.br) return !R.exists(t.br);
    return R.level > t.y + 0.3 || R.sites.some((s) => s.state !== 'ready' && !s.far && t.s > s.sFrom - 12 && t.s < s.sTo + 12);
  }

  /** Arvore idle mais proxima a frente do carro, dentro do alcance. */
  siteAhead(car) {
    if (!car.near) return null;
    const L = this.track.length;
    let best = null, bd = Infinity;
    for (const t of this.sites) {
      if (t.state !== 'idle' || this.off(t)) continue;
      let ds = t.s - (((car.progress % L) + L) % L);
      if (ds < 0) ds += L;
      if (ds >= TRAP.reachMin && ds <= TRAP.reachMax && ds < bd) { bd = ds; best = t; }
    }
    return best;
  }

  /**
   * Explosivo do cenario (barril, bomba de combustivel, dinamite) a frente, dentro do alcance e perto da pista:
   * a acao pequena detona ele a distancia. Mesma regua da arvore (distancia ao longo da pista).
   */
  bombAhead(car) {
    const sc = this.track.scenery;
    if (!car.near || !sc?.pumps?.length) return null;
    const L = this.track.length, nr = {};
    let best = null, bd = Infinity;
    for (const p of sc.pumps) {
      if (p.lit || p.burnt || p.dead) continue;
      if (p._s === undefined) { this.track.nearest(p.x, p.z, -1, nr); p._s = nr.s; p._d = Math.abs(nr.d) - this.track.HW[nr.idx]; }
      if (p._d > 14) continue; // longe demais da pista: ninguem passaria no raio
      let ds = p._s - (((car.progress % L) + L) % L);
      if (ds < 0) ds += L;
      if (ds >= TRAP.reachMin && ds <= TRAP.reachMax && ds < bd) { bd = ds; best = p; }
    }
    return best ? { p: best, ds: bd } : null;
  }

  /** O que a acao pequena acionaria a frente (usado pela camera em poiAhead e como fallback sem camera). */
  targetAhead(car) {
    const t = this.siteAhead(car), b = this.bombAhead(car);
    if (!t && !b) return null;
    if (!b) return { kind: 'tree', t };
    if (!t) return { kind: 'bomb', p: b.p };
    const L = this.track.length;
    let dt = t.s - (((car.progress % L) + L) % L);
    if (dt < 0) dt += L;
    return dt <= b.ds ? { kind: 'tree', t } : { kind: 'bomb', p: b.p };
  }

  /** Todas as acoes pequenas e atalhos visiveis na tela da TV (frente, lado ou tras). */
  visibleTargets(camera) {
    if (!camera?.ready) return [];
    const out = [];
    for (const t of this.sites) {
      if (t.state !== 'idle' || this.off(t)) continue;
      if (camera.pointOnScreen(t.bx, t.y + 3, t.bz, 1.04) || camera.pointOnScreen(t.mx, t.y + 2, t.mz, 1.04)) {
        out.push({ kind: t.br ? 'shortcut' : 'tree', t, x: t.bx, z: t.bz });
      }
    }
    const sc = this.track.scenery;
    if (sc?.pumps?.length) {
      const nr = this._nr || (this._nr = {});
      for (const p of sc.pumps) {
        if (p.lit || p.burnt || p.dead) continue;
        if (p._s === undefined) { this.track.nearest(p.x, p.z, -1, nr); p._s = nr.s; p._d = Math.abs(nr.d) - this.track.HW[nr.idx]; }
        if (p._d > 14) continue;
        if (camera.pointOnScreen(p.x, (p.y || 0) + 2, p.z, 1.04)) {
          out.push({ kind: 'bomb', p, x: p.x, z: p.z });
        }
      }
    }
    return out;
  }

  /** Alvo prioritario na tela para `car`: destrutivo mais perto de um rival (< 42 u); senao, qualquer alvo (incl. atalho) mais perto do proprio carro. */
  bestTarget(car, game = this.game) {
    const cam = game?.camera;
    if (!cam?.ready) {
      const g = this.targetAhead(car);
      if (!g) return null;
      return g.kind === 'tree' && g.t.br ? { kind: 'shortcut', t: g.t } : g;
    }
    const list = this.visibleTargets(cam);
    if (!list.length) return null;
    const cars = game.cars || [];
    let bestRival = null, brd = 42;
    for (const item of list) {
      if (item.kind === 'shortcut') continue;
      const tx = item.kind === 'tree' ? item.t.mx : item.x;
      const tz = item.kind === 'tree' ? item.t.mz : item.z;
      for (const o of cars) {
        if (o === car || !o.alive || o.state !== 'run') continue;
        const d = Math.hypot(o.x - tx, o.z - tz);
        if (d < brd) { brd = d; bestRival = item; }
      }
    }
    if (bestRival) return bestRival;
    let bestSelf = null, bsd = Infinity;
    for (const item of list) {
      const d = Math.hypot(car.x - item.x, car.z - item.z);
      if (d < bsd) { bsd = d; bestSelf = item; }
    }
    return bestSelf;
  }

  canTrigger(car, game = this.game) { return car.alive && (car.bar || 0) >= TRAP.cost && !!this.bestTarget(car, game); }

  /** Piloto aciona pela barra: derruba a arvore, abre o atalho ou detona o explosivo na tela. */
  trigger(car, game = this.game) {
    const g = (car.bar || 0) >= TRAP.cost ? this.bestTarget(car, game) : null;
    if (!g) return false;
    car.bar -= TRAP.cost;
    if (g.kind === 'tree' || g.kind === 'shortcut') this.start(g.t, game, car.id);
    else this.detonate(g.p, game, car.id);
    return true;
  }

  /** Detona um explosivo do cenario (pavio curto); a explosao conta para quem acionou. */
  detonate(p, game, by) {
    if (!this.track.scenery.ignite(p, TRAP.bombFuse)) return false;
    p.by = by;
    game.events.push({ type: 'bombArm', idx: p.idx, kind: p.type, name: BOMB_NAMES[p.type] || 'Explosivo', x: p.x, y: p.y, z: p.z, by });
    return true;
  }

  /** Explosao de poder em (x,z): derruba a arvore proxima sem gastar barra. */
  blast(x, z, game, by = null) {
    for (const t of this.sites) {
      if (t.state !== 'idle') continue;
      if (Math.hypot(t.bx - x, t.bz - z) < TRAP.blastR) this.start(t, game, by);
    }
  }

  start(t, game, by) {
    if (t.br) { // porta de atalho: abre para todos por alguns segundos e volta a fechar (sim/routes.js)
      if (this.routes.doors.has(t.name)) return;
      this.routes.doors.set(t.name, 0);
      t.state = 'open';
      game.events.push({ type: 'doorOpen', id: t.id, kind: 'door', name: t.name, x: t.bx, y: t.y, z: t.bz, by });
      return;
    }
    // 4.0: cai no toque (o desenho comeca a queda ja); a colisao e a morte valem quando chega ao chao (TRAP.land)
    t.state = 'down'; t.t = 0; t.by = by; t.hit = false;
    game.events.push({ type: 'trapWarn', id: t.id, kind: t.kind, name: t.name, x: t.bx, z: t.bz, by });
    game.events.push({ type: 'trapFall', id: t.id, kind: t.kind, name: t.name, x: t.bx, z: t.bz, by });
  }

  /** O objeto chegou ao chao: passa a bater, arrebenta o que esta no caminho e mata quem esta embaixo. */
  land(t, game) {
    t.hit = true;
    for (const c of t.circles) c.active = !t.soft;
    if (t.soft) return;
    // o que cai arrebenta o que esta no caminho: cerca, placa, arbusto, arvore pequena (e acende barril)
    if (game.items) {
      game.items.blastWorld(game, t.fx, t.fz, 4, 'trapFall'); // onde a queda cruza a cerca da beira (o trecho e marcado pelo meio)
      for (const c of t.circles) game.items.blastWorld(game, c.x, c.z, c.r + 0.8, 'trapFall');
    }
    // botijao e carro estacionado: explodem onde estao, na beira (o mesmo raio de barril e mina); quem esta embaixo
    // do que se espalhou na pista morre esmagado logo abaixo, como nos outros tipos
    if (kindOf(t.kind)?.boom && game.items) game.items.explode(game, t.bx, t.bz, t.kind === 'gas' ? 'gas' : 'carbomb', 1, t.by ?? -1);
    // quem esta embaixo do tronco na hora da queda explode
    for (const car of game.cars) {
      if (!car.alive || car.state === 'falling') continue;
      if (car.y > t.y + 3.5) continue;
      for (const c of t.circles) if (Math.hypot(car.x - c.x, car.z - c.z) < c.r + 1.3) { game.explodeCar(car, 'trap', t.by ?? -1); break; }
    }
  }

  update(dt, game) {
    if (!this.sites.length) return;
    const obs = this.obstacles;
    obs.length = 0;
    for (const t of this.sites) {
      if (t.trunk.knock >= 0) { const by = t.trunk.knock; t.trunk.knock = -1; t.trunk.active = false; if (t.state === 'idle' && !this.off(t)) this.start(t, game, by); } // 1.5.0: poste ou palmeira batidos com forca caem
      if (t.state !== 'down') obs.push(t.trunk); // em pe (ou rangendo): tronco solido na beira
      if (t.state === 'idle') continue;
      if (t.state === 'open') { if (!this.routes.doors.has(t.name)) t.state = 'idle'; continue; }
      if (t.state === 'down' && t.hit === false) { t.t += dt; if (t.t >= landTime(t.kind)) { t.t = 0; this.land(t, game); } else continue; } // caindo
      if (t.state === 'down' && t.soft) { this.softHit(t, game); t.t = Math.min(30, t.t + dt); continue; }
      if (t.state === 'down') { t.t = Math.min(30, t.t + dt); for (const c of t.circles) obs.push(c); continue; } // caida ate o fim da partida
    }
  }

  /** O que ficou na pista sem segurar o carro: piso escorregadio e rampa. */
  softHit(t, game) {
    if (t.soft !== 'slick' && t.soft !== 'ramp') return;
    for (const c of game.cars) {
      if (!c.alive || c.air || c.state !== 'run' || Math.abs(c.y - t.y) > 2.5) continue;
      if (!t.circles.some((o) => Math.hypot(c.x - o.x, c.z - o.z) < o.r)) continue;
      if (t.soft === 'slick') c.destab = Math.max(c.destab, 0.25); // a traseira solta enquanto passa pelo molhado
      else if (c.speed > 14 && c.near && c.vx * c.near.tx + c.vz * c.near.tz > 0) { c.vy = Math.min(8.5, 3 + c.speed * 0.11); c.y += 0.05; c.air = true; c.rampJump = true; }
    }
  }

  /** Rodada nova: o que esta caindo termina de cair (nada cai na grade durante a contagem); o que caiu fica. */
  settle() {
    for (const t of this.sites) if (t.state === 'warn' || (t.state === 'down' && t.hit === false)) { t.state = 'down'; t.t = 30; t.hit = true; for (const c of t.circles) c.active = !t.soft; }
    const obs = this.obstacles; obs.length = 0;
    for (const t of this.sites) { if (t.state !== 'down') obs.push(t.trunk); else if (!t.soft) for (const c of t.circles) obs.push(c); }
  }

  /** Bots: acionam quando tem barra, um rival a frente esta chegando na arvore e ninguem do proprio lado embaixo. */
  botWants(car, game) {
    if ((car.bar || 0) < TRAP.cost) return false;
    const g = this.targetAhead(car);
    if (!g) return false;
    if (g.kind === 'bomb') { // rival chegando perto do explosivo na hora da explosao
      for (const o of game.cars) {
        if (o === car || !o.alive || o.progress <= car.progress) continue;
        const d = Math.hypot(o.x - g.p.x, o.z - g.p.z), tArr = (d - 4) / Math.max(10, o.speed);
        if (tArr > 0 && tArr < 0.35) return true; // 4.0: explode no toque
      }
      return false;
    }
    const t = g.t;
    const L = this.track.length;
    for (const o of game.cars) {
      if (o === car || !o.alive || !o.near) continue;
      let ds = t.s - (((o.progress % L) + L) % L);
      if (ds < 0) ds += L;
      const tWarn = ds / Math.max(10, o.speed);
      if (tWarn > TRAP.land * 0.6 && tWarn < TRAP.land + 0.5 && o.progress > car.progress) return true; // o rival chega na arvore perto da queda
    }
    return false;
  }
}

/** Lugares das arvores: espalhados na volta, longe de ponte, precipicio, tunel, rampa e atalho; nunca em lavoura, agua ou lago. */
export function buildSites(track) {
  const def = track.def, L = track.length;
  const fracs = def.traps ?? autoFracs(track);
  const sites = [], doors = (track.branches || []).filter((b) => b.door);
  const T = track.terrain;
  const fields = track.fields || [];
  const sunZones = [
    ...(def.living?.sunflowers || []),
    ...(def.farm?.bands || []).filter((b) => b.kind === 'girassois'),
  ];
  const inSunflowers = (f) => {
    const ff = ((f % 1) + 1) % 1;
    return sunZones.some((z) => (z.from <= z.to ? ff >= z.from && ff <= z.to : ff >= z.from || ff <= z.to));
  };
  const blocked = (x, z, f) => (T && T.contains(x, z) && (T.waterAt(x, z) || T.heightAt(x, z) < -0.3))
    || inCornfield(track, x, z) || (f !== undefined && inSunflowers(f))
    || fields.some((fl) => Math.abs(x - fl.x) < fl.w / 2 + 3 && Math.abs(z - fl.z) < fl.d / 2 + 3)
    || track.chasmContains(x, z) || (track.branches?.length && track.branchAt(x, z, def.routes ? 1.5 : 4));
  fracs.forEach((spec, n) => {
    const at0 = typeof spec === 'number' ? spec : spec.at;
    const pref = (typeof spec === 'object' && spec.side) || (n % 2 ? 1 : -1);
    // procura um lado e um ponto proximos que nao caiam em lavoura/agua (o tronco tambem nao pode cair na agua)
    for (let k = 0; k < 9; k++) {
      const at = at0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.006;
      for (const side of [pref, -pref]) {
        const kinds = def.trapKinds || KINDS_BY_TRACK[def.id] || ['tree'];
        const site = makeSite(track, at * L, side, sites.length, (typeof spec === 'object' && spec.kind) || kinds[sites.length % kinds.length]);
        if (spec.name) site.name = spec.name;
        if (!track.def.routes || !track.BRIDGE[site.idx]) if (blocked(site.bx, site.bz, at) || site.circles.some((c) => T && T.contains(c.x, c.z) && T.waterAt(c.x, c.z))) continue;
        if (sites.some((o) => Math.abs(o.s - site.s) < 60)) continue;
        sites.push(site);
        return;
      }
    }
  });
  // uma porta por atalho fechado: o alvo fica na boca, do lado para onde o atalho sai
  for (const b of doors) {
    const q = track.branchPoint(b, Math.min(1, 26 / b.len)), n = track.nearest(q.x, q.z, track.idxAt(b.sFrom + 20), track.newNear());
    const t = makeSite(track, b.sFrom + 14, n.d >= 0 ? 1 : -1, sites.length, 'door');
    t.name = b.door; t.br = b; t.trunk.active = false; t.bx = q.x; t.bz = q.z; t.circles.length = 0;
    sites.push(t);
  }
  return sites;
}

function makeSite(track, s, side, id, kind = 'tree') {
  const K = kindOf(kind) || TRAP_KINDS.tree;
  const p = track.pointAt(s), i = p.idx;
  const hw = track.HW[i], edge = hw + track.verge;
  const out = track.def.routes && track.BRIDGE[i] ? -1 : 4; // na ponte da Europa o objeto fica em cima do tabuleiro, junto ao parapeito
  const bx = p.x + p.nx * side * (edge + out), bz = p.z + p.nz * side * (edge + out), y = track.ELEV[i] || 0;
  const tx = -p.nz, tz = p.nx; // ao longo da pista
  const d0 = side * (edge + 3), d1 = side * (edge - 2 * hw * K.cover);
  const circles = [];
  const at = (d, a, r) => circles.push({ x: p.x + p.nx * d + tx * a, z: p.z + p.nz * d + tz * a, r, y, active: false, trap: true, log: true });
  if (K.scatter) { // pneus espalhados: posicoes fixas por lugar (deterministico), do pe da pilha ate cobrir `cover`
    for (let k = 0; k < K.scatter; k++) {
      const u = (Math.sin(id * 12.9898 + k * 78.233) * 43758.5453) % 1, v = (Math.sin(id * 39.346 + k * 11.135) * 24634.6345) % 1;
      at(d0 + (d1 - d0) * Math.abs(u), (Math.abs(v) - 0.5) * 12, K.r);
    }
  } else if (K.soft) { // poca, nuvem ou rampa: uma mancha larga no meio do trecho coberto
    const d = side * hw * (1 - K.cover);
    if (K.soft !== 'door') for (const a of [-K.r * 0.7, 0, K.r * 0.7]) at(d, a, K.r);
  } else if (K.drop) { // carga deitada ao longo da pista, no meio do trecho coberto do asfalto (antes caia quase toda na margem)
    const d = side * hw * (1 - K.cover);
    for (const a of [-2.4, 0, 2.4]) at(d + a, 0, K.r); // atravessada: a carga gira no ar e cai de lado
  } else { // tomba atravessado pela base
    const n2 = Math.max(2, Math.ceil(Math.abs(d1 - d0) / CIRCLE_GAP));
    for (let k = 0; k <= n2; k++) at(d0 + (d1 - d0) * (k / n2), 0, K.r);
  }
  const trunk = { x: bx, z: bz, r: K.trunk ?? 1.0, y, active: true, trap: true }; // em pe: base solida
  const mid = p.x + p.nx * (d0 + d1) / 2, miz = p.z + p.nz * (d0 + d1) / 2;
  const fx = p.x + p.nx * side * (edge + 0.45), fz = p.z + p.nz * side * (edge + 0.45); // cerca da beira (render/world.js)
  return { id, kind, name: TRAP_NAMES[kind] || TRAP_NAMES.tree, s, idx: i, side, bx, bz, y, nx: p.nx, nz: p.nz, trunk, len: Math.abs(d1 - d0) + 2, circles, soft: K.soft, mx: mid, mz: miz, fx, fz, state: 'idle', t: 0 };
}

function autoFracs(track) {
  const L = track.length, out = [];
  const bad = (f) => {
    const s = f * L;
    for (let ds = -30; ds <= 30; ds += 5) {
      const i = track.idxAt(s + ds);
      if (track.BRIDGE[i] || track.CH[i] || track.ELEV[i] > 0.4 || track.HW[i] < 7 || track.inTunnel?.({ idx: i, d: 0 })) return true;
    }
    for (const b of track.branches || []) if (s > b.sFrom - 40 && s < b.sTo + 40) return true;
    return f < 0.08 || f > 0.95; // longe da largada
  };
  // Campo de Provas: um lugar para cada tipo (grade fina; buildSites mantem 60 u entre eles)
  const want = track.def.lab ? Object.keys(TRAP_KINDS).length + 2 : 8; // folga: um lugar pode cair em lavoura ou agua
  const bases = track.def.lab ? Array.from({ length: 40 }, (_, k) => 0.1 + k * 0.022) : [0.15, 0.26, 0.37, 0.48, 0.59, 0.7, 0.8, 0.9];
  for (const base of bases) { // 1.1.2: mais coisas para derrubar por volta
    if (out.length >= want) break;
    for (let k = 0; k < 12; k++) {
      const f = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.012;
      if (!bad(f)) { out.push(+f.toFixed(3)); break; }
    }
  }
  return out;
}
