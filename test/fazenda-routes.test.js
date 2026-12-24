// Fazenda com as estruturas no chao: 0 aviao, 1 silo, 2 torre, 3 vagoes, 4 ponte, 5 boiada, 6 colheitadeiras, 7 carreta, 8 irrigacao.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../sim/game.js';
import { buildTrack } from '../sim/track.js';
import fazenda from '../sim/tracks/fazenda.js';
import { bots, drive, down } from './fixtures/europa.js';

for (const [name, list, laps] of [['so o aviao', [0], 1], ['so o silo', [1], 1], ['so a torre', [2], 1], ['so os vagoes', [3], 1], ['so a ponte', [4], 1], ['silo, vagoes e irrigacao', [1, 3, 8], 1]]) {
  test(`Fazenda: bots completam ${laps} volta(s) com ${name}`, () => {
    const g = new Game(bots(4), { track: buildTrack({ ...fazenda, laps: 9 }), seed: 5 }), dead = [];
    g.luck = null;
    drive(g, { time: 4 });
    down(g, ...list);
    const t = drive(g, { laps, time: 135 * laps + 15, dead }), log = () => dead.map((e) => e.cause + '@' + (e.x | 0) + ',' + (e.z | 0)).join(' ');
    assert.ok(t.some((l) => l.length >= laps), `ninguem completou: ${g.cars.map((c) => (c.progress / g.track.length).toFixed(2))} ${log()}`);
    assert.ok(dead.filter((e) => e.cause === 'big').length <= laps, 'bots batendo no entulho: ' + log());
    assert.ok(g.cars.filter((c) => c.progress > (laps - 0.15) * g.track.length).length >= 3, `pelotao ficou para tras: ${g.cars.map((c) => (c.progress / g.track.length).toFixed(2))} ${log()}`);
  });
}
