// Acontecimentos sorteados (`def.luck`, mapa Fazenda): de 2 a 4 por partida, sem repetir, espalhados pelas voltas. Sao as
// estruturas de `def.bigActions` marcadas com `auto`. O sorteio usa um gerador proprio (nao mexe no resto da partida) e o
// relogio e o avanco do lider, entao a TV e os celulares veem a mesma coisa (os celulares recebem o estado pronto).
import { makeRng } from './rng.js';

const CLEAR = 70, GAP = 9; // u sem carro em volta do lugar; s de folga depois de outra cena

export class Luck {
  constructor(track, seed = 1) {
    this.track = track;
    const rng = makeRng((seed ^ 0x5f3a) >>> 0), autos = (track.def.bigActions || []).flatMap((a, i) => (a.auto ? [i] : []));
    for (let i = autos.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [autos[i], autos[j]] = [autos[j], autos[i]]; }
    const n = Math.min(autos.length, 2 + Math.floor(rng() * 3)), laps = track.def.laps ?? 3;
    this.spare = autos.slice(n); // reservas: entram no lugar do trem quando os trilhos ja estao fechados
    // o primeiro depois que a largada se espalha, o ultimo antes do salto final do lider
    this.plan = autos.slice(0, n).map((i, k) => ({ i, at: 0.3 + ((k + 0.15 + rng() * 0.7) / n) * (laps - 0.75) }));
    this.wait = 0;
  }

  update(dt, game) {
    const S = game.big.sites, L = this.track.length;
    this.wait = S.some((s) => s.state === 'arming') ? GAP : Math.max(0, this.wait - dt);
    const p = this.plan[0];
    if (!p || this.wait > 0 || game.state !== 'RACING') return;
    if (S[p.i].kind === 'freight' && S.some((s) => s.kind === 'derail' && s.state !== 'ready')) {
      if (this.spare.length) p.i = this.spare.shift(); else this.plan.shift();
      return;
    }
    const alive = game.cars.filter((c) => c.alive), lead = Math.max(...alive.map((c) => c.progress), 0) / L;
    if (lead < p.at) return;
    const t = S[p.i], a = (t.br ? t.br.sFrom : t.s) - CLEAR, b = (t.br ? t.br.sTo : t.s) + 25;
    if (alive.some((c) => { const s = ((c.progress % L) + L) % L; return s > a && s < b; })) return; // ninguem perto: a cena nao tira a freada de quem chega
    this.plan.shift();
    game.big.arm(t, game, -1);
  }
}
