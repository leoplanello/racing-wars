// Bots na Europa: usado por europa.test.js e europa-routes.test.js.
import { makeBrain, think } from '../../sim/ai.js';
import { placeCar } from '../../sim/car.js';
import { makeRng } from '../../sim/rng.js';

export const bots = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));
/** Dirige os bots por `time` s ou até alguém completar `laps`; devolve os tempos de passagem de cada um. */
export function drive(g, { time, laps: want = Infinity, dead = [] }) {
  const L = g.track.length, rng = makeRng(7), laps = g.cars.map(() => []), t0 = g._t || 0;
  g._br ||= g.cars.map(() => makeBrain(rng, 0.7));
  g.debug.infinite = true;
  for (let t = t0; t < t0 + time && !laps.some((l) => l.length >= want); t += 1 / 60) {
    g._t = t;
    for (const c of g.cars) if (c.alive && c.near) { c.bar = 0; g.setInput(c.id, think(g._br[c.id], c, g, 1 / 60).steer, false); }
    g.update(1 / 60);
    for (const e of g.drainEvents()) if (e.type === 'dead') dead.push({ ...e, t });
    for (const c of g.cars) if (c.progress / L >= laps[c.id].length + 1) laps[c.id].push(t);
  }
  return laps;
}
export const down = (g, ...list) => { for (const i of list) g.big.arm(g.big.sites[i], g, -1); };
export function place(g, id, s) { const c = g.cars[id]; placeCar(c, g.track, s, 0); c.state = 'run'; c.locked = false; c.progress = s; c.watchP = undefined; }
