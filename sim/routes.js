// Rotas que mudam com as acoes grandes (`def.routes`, mapa Europa): fonte unica de quais desvios estao abertos e do nivel da
// agua. O Game cria uma por partida; o celular aplica os mesmos estados com `apply`. Nas outras pistas so repete a regra antiga
// (o desvio de uma estrutura derrubada vira a rota, os demais sao atalhos).
//
// Em def.branches: `when(d)` = o desvio existe com as estruturas `d` (na ordem de def.bigActions) acionadas; `route: true` = e a
// rota obrigatoria enquanto `when` valer (senao e atalho); `door` = nome da acao pequena que abre o portao do atalho.
export const FLOOD = { rise: 18, sink: 1.7, shallow: 0.15 }; // s de subida; profundidade em que o carro afunda; a partir de onde e agua rasa
export const DOOR = { opening: 0.25, open: 6.25, again: 21.25 }; // 4.0: a porta abre no toque (0,25 s de giro)
// s desde o acionamento: abriu, fechou e pode abrir de novo
// `picket: true` = a boca e fechada por uma cerca branca: qualquer carro a quebra ao passar e o desvio vira atalho ate o fim da partida

import { creditDestruction } from './style.js';

const smooth = (t) => t * t * (3 - 2 * t);

export class Routes {
  constructor(track) {
    this.track = track;
    this.on = !!track.def.routes;
    this.sites = null; // sim/bigactions.js (estado da partida)
    this.d = (track.def.bigActions || []).map(() => false);
    this.doors = new Map(); // nome da porta -> s desde que foi acionada
    this.broken = new Set(); // cercas brancas quebradas (desvios)
    this.floodT = -1;
    this.level = track.terrain?.level ?? -1;
    this.obs = [];
    if (this.on) { this.gates = track.branches.map((b) => gate(track, b)); this.refresh(); }
  }

  /** O desvio existe agora (a porta, se houver, pode estar fechada)? */
  exists(b) { return !b.when || b.when(this.d); }
  /** Desvio que existe agora sob o carro (na altura dele). */
  under(c, extra) {
    const T = this.track, h = T.branchAt(c.x, c.z, extra, this._u || (this._u = {}), T.live);
    if (!h) return null;
    if (T.branchSide(h.b, c.x, c.z, h.f, this._us || (this._us = {}))) h.f = this._us.f; // `branchAt` para no primeiro trecho ao alcance (atras do carro)
    const dy = c.y - h.b.y[Math.round(h.f * (h.b.y.length - 1))];
    return dy > -1.6 && dy < 5 ? h : null; // embaixo do tabuleiro nao e o desvio
  }
  /** E a rota obrigatoria agora? (nao vale como atalho) */
  isRoute(b) { return this.on ? !!b.route && this.exists(b) : !!this.sites?.some((s) => s.br === b && s.state !== 'ready'); }
  /** Da para entrar agora? */
  open(b) { return this.broken.has(b) || this.exists(b) && (!b.door || this.doorOpen(b.door)); }
  doorOpen(name) { const t = this.doors.get(name); return t !== undefined && t >= DOOR.opening && t < DOOR.open; }

  /** Balsas (`float`): o tabuleiro sobe com a agua. */
  lift() {
    for (const b of this.track.branches) if (b.float) {
      b.y0 ??= b.y.slice();
      for (let k = 0; k < b.y.length; k++) b.y[k] = Math.max(b.y0[k], this.level + 1.8);
    }
  }

  refresh() {
    this.lift();
    const T = this.track;
    T.live = T.branches.filter((b) => this.exists(b) || this.broken.has(b));
    let m = 0;
    T.branches.forEach((b, i) => { if (b.picket || T.live.includes(b)) m |= 1 << i; });
    for (const b of T.branches) b.wall0.forEach((w, k) => { b.wall[k] = (w & 1 && !(b.lap[k][0] & m) ? 1 : 0) | (w & 2 && !(b.lap[k][1] & m) ? 2 : 0); });
    this.obs = this.gates.flatMap((g, i) => (T.branches[i].picket || T.branches.some((b, k) => (k === i || b.cover === T.branches[i].cover) && this.open(b)) ? [] : g)); // os dois finais do convés dividem a mesma boca
    T.water = this.level;
    for (const p of T.sandPatches) if (p.event !== undefined) p.off = !this.d[p.event];
  }

  /** Estado vindo do Game no celular: estruturas acionadas e portas abertas. */
  apply(d, doors = [], floodT = this.floodT, broken = []) {
    this.broken = new Set(broken.map((i) => this.track.branches[i])); this.d = d.slice(); this.doors = new Map(doors); this.setFlood(floodT); this.refresh();
  }

  setFlood(t) {
    this.floodT = t;
    const lo = this.track.terrain?.level ?? -1, hi = this.track.def.flood ?? lo;
    this.level = t < 0 ? lo : lo + (hi - lo) * smooth(Math.min(1, t / FLOOD.rise));
  }

  update(dt, cars = [], game = null) {
    if (!this.on) return;
    let ch = false;
    for (const g of this.gates) {
      const b = g.br, q = g.at;
      if (!b?.picket || !g.length || this.broken.has(b)) continue; // sem portao, `at` seria o metodo da lista
      const hit = cars.find((c) => c.alive && Math.abs(c.y - q.y) < 3 && Math.abs((c.x - q.x) * q.tx + (c.z - q.z) * q.tz) < 2.4 && Math.abs((c.z - q.z) * q.tx - (c.x - q.x) * q.tz) < b.hw + 1.4);
      if (hit) { this.broken.add(b); ch = true; if (game) creditDestruction(game, hit.id, 'fence'); }
    }
    this.sites.forEach((s, i) => {
      const on = s.state !== 'ready' && s.state !== 'gone'; // 'gone': o trem que passou libera a rua
      if (on !== this.d[i]) { this.d[i] = on; ch = true; }
      if (s.kind === 'dam' && s.state === 'down') { this.setFlood(Math.max(0, this.floodT) + dt); this.track.water = this.level; this.lift(); }
    });
    for (const [k, t] of this.doors) {
      const n = t + dt;
      if (n >= DOOR.again) this.doors.delete(k); else this.doors.set(k, n);
      if ((t < DOOR.opening) !== (n < DOOR.opening) || (t < DOOR.open) !== (n < DOOR.open)) ch = true;
    }
    if (ch) this.refresh();
  }

  /** Trecho da pista onde ninguem deve nascer: alagado ou entre a boca e a saida de um desvio obrigatorio, desde o toque na acao grande.
   *  So para o nascimento; a camera e a eliminacao usam `bypassed`, em que a pista volta a valer depois da estrutura. */
  closed(s) {
    const L = this.track.length, q = ((s % L) + L) % L;
    const lp = this.track.def.leap;
    if (lp && q > lp.from * L - 60 && q < lp.to * L + 30) return true; // ninguem nasce no salto nem no pe dele
    return this.flooded(q) || this.track.branches.some((b) => this.isRoute(b) && q > b.sFrom - 6 && q < b.sTo);
  }
  /** Progresso para renascer: num trecho fechado, volta para antes da boca do desvio. */
  entry(p) {
    for (let k = 0; k < 6 && this.closed(p); k++) { const e = this.before(p); if (e === p) break; p = e; } // a boca de um desvio pode cair dentro de outro
    return p;
  }
  before(p) {
    const L = this.track.length, q = ((p % L) + L) % L;
    const lp = this.track.def.leap;
    let best = lp && q > lp.from * L - 60 && q < lp.to * L + 30 ? p - (q - lp.from * L) - 110 : p;
    for (const b of this.track.branches) if (this.isRoute(b) && q > b.sFrom - 6 && q < b.sTo) best = Math.min(best, p - (q - b.sFrom) - 24);
    return best;
  }
  /** O trecho da pista principal em `s` esta (ou vai ficar) debaixo d'agua? */
  flooded(s) { return this.on && (this.floodT >= 0 || this.damArmed()) && this.track.elevAt(s) < (this.track.def.flood ?? 0) + 0.4; }
  damArmed() { return !!this.sites?.some((s) => s.kind === 'dam' && s.state !== 'ready'); }

  /** Desvios em uso (rota oficial agora): a camera da TV, o spawn, as setas e a eliminacao seguem por eles. */
  detours(out) {
    if (this.on) { for (const b of this.track.branches) if (b.route && this.exists(b)) out.push(b); }
    else for (const s of this.sites || []) if (s.br && s.state !== 'ready' && s.state !== 'gone') out.push(s.br);
    return out;
  }
  /** Ponto da rota oficial no progresso `prog` (desvio obrigatorio ativo se `s` cai dentro dele; senao, pista principal). */
  pointAt(prog, out = {}) {
    const T = this.track, s = T.wrapS(prog);
    const det = this.detours(this._pt ? ((this._pt.length = 0), this._pt) : (this._pt = []));
    for (const b of det) {
      if (s > b.sFrom && s < b.sTo) {
        const f = (s - b.sFrom) / (b.sTo - b.sFrom);
        const q = T.branchPoint(b, f, this._pq || (this._pq = {}));
        const y = b.y ? b.y[Math.round(f * (b.y.length - 1))] : (T.terrain ? T.terrain.heightAt(q.x, q.z) : T.elevAt(prog));
        out.x = q.x; out.z = q.z; out.y = y;
        out.tx = q.tx; out.tz = q.tz; out.nx = -q.tz; out.nz = q.tx;
        out.hw = b.hw; out.br = b; out.f = f;
        return out;
      }
    }
    const p = T.pointAt(prog);
    out.x = p.x; out.z = p.z; out.y = T.elevAt(prog);
    out.tx = p.tx; out.tz = p.tz; out.nx = p.nx; out.nz = p.nz;
    out.hw = T.hwAt(p.idx); out.br = null; out.f = 0;
    return out;
  }
  /** 1.5.0: `s` da pista principal esta no pedaco que o desvio oficial pulou, antes da estrutura caida (depois dela a pista vale de novo)? */
  bypassed(s) {
    const L = this.track.length, q = ((s % L) + L) % L;
    for (const b of this.detours(this._dt ? ((this._dt.length = 0), this._dt) : (this._dt = []))) {
      if (q <= b.sFrom + 12 || q >= b.sTo) continue;
      let end = -1;
      for (const t of this.sites || []) if (t.state === 'down' && !t.far && t.s > b.sFrom && t.s < b.sTo) end = Math.max(end, t.s + 4);
      if (end < 0 || q < end || this.flooded(q)) return true;
    }
    return false;
  }
}

/** Portao: circulos solidos de borda a borda, onde a boca ja saiu da pista e nao divide o chao com outro desvio. */
function gate(track, b) {
  if ((!b.when || b.open) && !b.door) return []; // campo aberto: nada para fechar
  const nr = track.newNear(), hit = {}, M = b.pts.length - 1, others = track.branches.filter((o) => o.cover !== b.cover);
  for (let k = 3; k < M * 0.6; k++) {
    const p = b.pts[k];
    track.nearest(p.x, p.z, -1, nr);
    if (nr.dist < track.edgeAt(nr.idx) + b.hw * 0.7 || track.branchAt(p.x, p.z, b.hw + 1, hit, others)) continue;
    const q = track.branchPoint(b, k / M, {}), out = [], y = b.y ? b.y[k] : track.terrain.heightAt(p.x, p.z);
    for (let d = -b.hw; d <= b.hw + 0.01; d += b.hw / 3) out.push({ x: q.x - q.tz * d, z: q.z + q.tx * d, r: 1.4, y, active: true, gate: true });
    return Object.assign(out, { at: { x: q.x, z: q.z, y, tx: q.tx, tz: q.tz }, br: b });
  }
  return Object.assign([], { br: b });
}
