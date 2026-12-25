import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../sim/game.js';
import { buildTrack } from '../sim/track.js';
import rio from '../sim/tracks/rio.js';

const mk = (n) => new Game(Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track: buildTrack(rio), seed: 3 });
const racing = (g) => { for (let k = 0; k < 2400 && g.state !== 'RACING'; k++) g.step(1 / 120); };
const place = (g, car, x, z, more = {}) => { car.x = x; car.z = z; g.track.nearest(x, z, -1, (car.near = {})); Object.assign(car, more); };
const at = (g, f) => g.track.pointAt(f * g.track.length); // trechos do Rio em fracao da volta
const morro = rio.districts.find((d) => d.kind === 'morro');
const boom = (g) => { const t = g.big.sites.find((s) => s.launch); g.big.arm(t, g, -1); g.frozen = true; for (let k = 0; k < 120 * 12 && t.state !== 'down'; k++) g.step(1 / 120); g.frozen = false; return t; };

test('4.0: a bomba da laje mata na hora todo mundo na favela, ate em atalho, no ar ou recem-renascido; fora dela ninguem', () => {
  const g = mk(7);
  racing(g);
  const mid = (morro.from + morro.to) / 2, esc = g.track.branches.find((b) => /Escadaria/.test(b.name || '')), [c0, c1, c2, c3, c4, c5, c6] = g.cars;
  const p = at(g, mid); place(g, c0, p.x, p.z);
  const b = g.track.branchPoint(esc, 0.5, {}); place(g, c1, b.x, b.z); // atalho dentro da favela
  const q = at(g, morro.from + 0.01); place(g, c2, q.x, q.z, { air: true, y: 30 }); // no ar
  const r = at(g, morro.to - 0.01); place(g, c3, r.x, r.z, { shield: 5 }); // recem-renascido
  const lapa = g.big.sites.find((s) => s.kind === 'bridge'); place(g, c4, lapa.x, lapa.z); // Lapa
  const centro = at(g, morro.from - 0.015); place(g, c5, centro.x, centro.z); // centro, antes do morro
  const mata = at(g, morro.to + 0.02); place(g, c6, mata.x, mata.z); // mata do Corcovado
  const dead = [];
  g.events.length = 0;
  boom(g);
  for (const c of g.cars) if (!c.alive) dead.push(c.id);
  assert.deepEqual(dead.sort(), [0, 1, 2, 3], 'morrem os quatro da favela e mais ninguem');
});

test('4.0: todo mundo na favela quando a bomba cai: a rodada acaba pelas regras normais, sem travar', () => {
  const g = mk(3);
  racing(g);
  g.cars.forEach((c, i) => { const p = at(g, morro.from + 0.02 + i * 0.04); place(g, c, p.x, p.z); });
  boom(g);
  assert.ok(g.cars.every((c) => !c.alive));
  const st = g.state;
  for (let k = 0; k < 120 * 10 && g.state === st; k++) g.step(1 / 120);
  assert.notEqual(g.state, st, 'a rodada segue para o proximo estado');
});
