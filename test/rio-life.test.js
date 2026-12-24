// Pequenos acontecimentos e cenas curtas do Rio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../sim/rng.js';
import { buildTrack } from '../sim/track.js';
import rio from '../sim/tracks/rio.js';
import { bigSites } from '../sim/bigactions.js';
import { IncidentClock, RIO_EVENTS, SLOTS } from '../public/host/render/incidents.js';

test('acontecimentos: 8 a 16 s, sem repetir o ultimo nem o setor, e 15 s de calma depois de cena grande', () => {
  const c = new IncidentClock(makeRng(5)), kinds = ['orla', 'centro', 'morro', 'mata'], seen = [];
  let t = 0, last = -99, prev = null, slot = -1;
  while (t < 900) {
    t += 0.1;
    if (!c.tick(0.1, false)) continue;
    const at = Math.floor(t / 7) % SLOTS, name = c.choices(kinds[at >> 2], at)[0];
    if (!name) continue;
    assert.ok(t - last >= 7.9, `intervalo ${t - last}`); assert.notEqual(name, prev); assert.notEqual(at, slot);
    c.used(name, at); last = t; prev = name; slot = at; seen.push(name);
  }
  assert.ok(seen.length > 45); assert.equal(new Set(seen).size, new Set(Object.values(RIO_EVENTS).flat()).size);
  c.tick(0.1, true); let wait = 0; while (!c.tick(0.1, false)) wait += 0.1;
  assert.ok(wait > 14.8 && wait < 15.1);
});

test('as quatro acoes grandes do Rio tem cena curta e mostram o desvio', () => {
  const sites = bigSites(buildTrack(rio));
  assert.equal(sites.length, 4);
  for (const s of sites) { assert.ok(s.brief && s.detour && s.br, s.name); assert.ok(s.dur < 4.2, `${s.name} ${s.dur}`); }
});
