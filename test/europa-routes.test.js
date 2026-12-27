// Europa com as estruturas no chão: 0 ponte, 1 torre, 2 barragem, 3 fortaleza, 4 trem, 5 navio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../sim/game.js';
import { buildTrack } from '../sim/track.js';
import europa from '../sim/tracks/europa.js';
import { bots, drive, down } from './fixtures/europa.js';

for (const [name, list, laps] of [['as 6 estruturas no chão', [0, 1, 2, 3, 4, 5], 3], ['só a barragem', [2], 1], ['tudo menos a barragem', [0, 1, 3, 4, 5], 1]]) {
  test(`Europa: bots completam ${laps} volta(s) com ${name}`, () => {
    const g = new Game(bots(4), { track: buildTrack({ ...europa, laps: 9 }), seed: 5 }), dead = [];
    drive(g, { time: 4 });
    down(g, ...list);
    const t = drive(g, { laps, time: 200 * laps + 15, dead });
    assert.ok(t.some((l) => l.length >= laps), `ninguém completou: ${g.cars.map((c) => (c.progress / g.track.length).toFixed(2))} ${dead.map((e) => e.cause + '@' + (e.x | 0) + ',' + (e.z | 0)).join(' ')}`);
    assert.ok(dead.filter((e) => e.cause === 'big').length <= laps, 'bots batendo no entulho');
    assert.ok(g.cars.filter((c) => c.progress > (laps - 0.1) * g.track.length).length >= 3, 'pelotão ficou para trás');
  });
}
