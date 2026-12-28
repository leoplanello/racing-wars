// Nascer com o trajeto mudado: ninguem nasce entre a boca e a saida de um desvio obrigatorio, na agua nem diante de obstaculo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import { Game } from '../sim/game.js';

const MAPS = ['rio', 'europa', 'fazenda', 'mountain', 'desert', 'ice', 'water', 'farm', 'testcircuit', 'lab'];
const players = Array.from({ length: 8 }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));

/** Aciona as estruturas `list`; `fall` = espera todas cairem. */
function world(track, list, fall) {
  const g = new Game(players, { track, seed: 3, mode: 'race' });
  for (const i of list) g.big.arm(g.big.sites[i], g, -1);
  g.routes.update(1 / 60, []);
  if (fall) for (let t = 0; t < 30 && g.big.sites.some((s) => s.state === 'arming'); t += 1 / 60) { g.big.update(1 / 60, g); g.routes.update(1 / 60, []); }
  return g;
}
const mandatory = (g) => g.track.branches.filter((b) => g.routes.on ? b.route && b.when(g.routes.d) : g.big.sites.some((s) => s.br === b && s.state !== 'ready'));

function check(g, name, bad) {
  const T = g.track, det = mandatory(g);
  for (const c of g.cars) {
    const s = T.wrapS(c.progress), old = det.find((b) => s > b.sFrom && s < b.sTo);
    const onBr = old ? (g.routes.on ? g.routes.under(c, 3) : T.branchAt(c.x, c.z, 3)) : null;
    const onDetour = !!(onBr && g.routes.isRoute(onBr.b));
    if (old && !onDetour) bad.push(`${name}: pista antiga em ${s | 0} (desvio ${old.sFrom | 0}-${old.sTo | 0})`);
    else if (g.wetAt(c.x, c.z, c.y) || (!onDetour && g.routes.flooded(s))) bad.push(`${name}: agua em ${s | 0}`);
    else if (g.blockedAhead(c.x, c.z, c.h, c.y)) bad.push(`${name}: obstaculo em ${s | 0}`);
  }
}

for (const id of MAPS) test(`nascer com o trajeto mudado: ${id}`, async () => {
  const track = buildTrack((await import(`../sim/tracks/${id}.js`)).default), n = track.def.bigActions.length, all = [...Array(n).keys()];
  const combos = all.flatMap((i) => [[i], ...all.slice(i + 1).map((j) => [i, j])]); if (n > 2) combos.push(all);
  const bad = []; let births = 0;
  for (const list of combos) for (const fall of [false, true]) {
    const g = world(track, list, fall), name = `${list.map((i) => g.big.sites[i].kind).join('+')} ${fall ? 'no chao' : 'no toque'}`;
    const spans = [...mandatory(g).map((b) => [b.sFrom, b.sTo]), ...list.map((i) => g.big.sites[i]).filter((t) => !t.far).map((t) => [t.sFrom, t.sTo])];
    const step = list.length > 1 ? 45 : 15;
    for (const [a, b] of spans) for (let lead = a - 60, k = 0; lead < b + 40; lead += step, k++) {
      for (const c of g.cars) { c.alive = true; c.finished = false; c.state = 'run'; c.progress = track.length + lead - c.id * 3; }
      g.lastRegroupP = undefined; g.badSpots.length = 0;
      if (k % 2) g.startRound(track.length + lead); else g.regroup();
      check(g, name, bad); births++;
      const c = g.cars[0]; c.safes = [{ x: c.x, z: c.z, y: c.y, h: c.h, progress: track.length + lead, d: 0, t: 0 }]; c.progress = track.length + lead; c.lastRespawnT = c.lastStuckP = undefined;
      for (const o of g.cars.slice(1)) o.progress = 0;
      g.respawn(c, 'stuck'); { const all8 = g.cars; g.cars = [c]; check(g, name + ' (renascer)', bad); g.cars = all8; }
    }
  }
  assert.ok(births > 0);
  assert.equal(bad.length, 0, `${bad.length} em ${births} largadas: ` + [...new Set(bad)].slice(0, 12).join(' | '));
});

test('camera e spawn seguem a rota alternativa (desvio oficial) assim que a grande destruicao e acionada', async () => {
  for (const id of ['rio', 'europa', 'fazenda']) {
    const track = buildTrack((await import(`../sim/tracks/${id}.js`)).default);
    const g = world(track, [0], true);
    const det = mandatory(g);
    assert.ok(det.length > 0, `${id} tem desvio obrigatorio ativo`);
    const b = det[0];
    const mid = (b.sFrom + b.sTo) / 2;
    g.startRound(track.length + mid);
    assert.ok(g.camera.detours.includes(b), `${id}: camera inclui o desvio oficial`);
    const r = g.camera.route(track, track.length + mid);
    const bp = track.branchPoint(b, 0.5);
    assert.ok(Math.hypot(r.x - bp.x, r.z - bp.z) < 2, `${id}: camera.route segue o desvio e nao a pista original`);
    const onDetourCount = g.cars.filter((c) => {
      const h = g.routes.on ? g.routes.under(c, 3) : track.branchAt(c.x, c.z, 3);
      return !!(h && g.routes.isRoute(h.b));
    }).length;
    assert.ok(onDetourCount > 0, `${id}: carros nascem dentro do desvio oficial (${onDetourCount}/${g.cars.length})`);
  }
});
