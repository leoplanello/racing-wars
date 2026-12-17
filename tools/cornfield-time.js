// Mede quanto tempo o milharal da Farm Jump fica ocupado (algum carro dentro) a cada passagem, com bots, em varias sementes.
// A faixa do milharal (cornfield.mp3, ~84,5 s) toca sem repetir: cada passagem precisa caber nela com folga.
// node tools/cornfield-time.js [bots=8] [sementes=4]
import { buildTrack } from '../sim/track.js';
import farm from '../sim/tracks/farm.js';
import { Game } from '../sim/game.js';
import { makeBrain, think } from '../sim/ai.js';
import { makeRng } from '../sim/rng.js';

const n = Number(process.argv[2]) || 8, seeds = Number(process.argv[3]) || 4;
const track = buildTrack(farm);
const cf = farm.farm.cornfield, N = track.N;
let worst = 0;
const all = [];
for (let seed = 1; seed <= seeds; seed++) {
  const g = new Game(Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track, cup: 'war', seed });
  const rng = makeRng(seed + 7);
  const br = new Map(g.cars.map((c) => [c.id, makeBrain(rng, 0.6 + rng() * 0.4)]));
  let t = 0, inT = -1, gap = 0;
  const dt = 1 / 60;
  while (t < 900 && g.state !== 'MATCH_END') {
    for (const c of g.cars) if (c.alive && c.near) { const r = think(br.get(c.id), c, g, dt); g.setInput(c.id, r.steer, r.fire); }
    g.update(dt); g.drainEvents();
    t += dt;
    const occ = g.cars.some((c) => c.alive && c.near && c.near.idx / N >= cf.from - 0.004 && c.near.idx / N <= cf.to + 0.004 && Math.abs(c.near.d) <= cf.width);
    // a faixa so para depois de 2,6 s sem ninguem no milharal (audio.js): passagens com intervalo menor contam juntas
    if (occ) { if (inT < 0) inT = t; gap = 0; }
    else if (inT >= 0 && (gap += dt) > 2.6) { const d = t - gap - inT; all.push(d); worst = Math.max(worst, d); inT = -1; gap = 0; }
  }
}
all.sort((a, b) => a - b);
console.log('passagens', all.length, 'mediana', all[all.length >> 1]?.toFixed(1), 's · p90', all[Math.floor(all.length * 0.9)]?.toFixed(1), 's · pior', worst.toFixed(1), 's');
