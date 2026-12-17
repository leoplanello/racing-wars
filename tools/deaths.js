// Onde os bots morrem: node tools/deaths.js [pista] [segundos] -- agrupa mortes por causa e fracao da volta (0,01)
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';
import { makeBrain, think } from '../sim/ai.js';
import { makeRng } from '../sim/rng.js';
const id = process.argv[2] || 'desert', secs = Number(process.argv[3] || 300);
const def = (await import(`../sim/tracks/${id === 'test' ? 'testcircuit' : id}.js`)).default;
const track = buildTrack(def);
const g = new Game(Array.from({ length: 8 }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track, cup: 'war', seed: 3 });
const rng = makeRng(7);
const br = new Map(g.cars.map((c) => [c.id, makeBrain(rng, 0.85, 'medium')]));
const where = {};
const kill0 = g.kill.bind(g);
g.kill = (c, cause, ...a) => { if (c.alive && c.near) { const k = cause + '@' + (c.near.s / track.length).toFixed(2); where[k] = (where[k] || 0) + 1; } return kill0(c, cause, ...a); };
const dt = 1 / 60;
for (let t = 0; t < secs; t += dt) {
  for (const c of g.cars) if (c.alive && c.near) { const r = think(br.get(c.id), c, g, dt); g.setInput(c.id, r.steer, r.fire); }
  g.update(dt);
  if (g.state === 'MATCH_END') break;
}
console.log(Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 25));
