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
  for (const s of sites) { assert.ok(s.brief && s.detour && s.br, s.name); assert.ok(s.dur < (s.launch ? 6.5 : 4.2), `${s.name} ${s.dur}`); } // 4.0 item 19: o missil tem a cena mais longa
});

test('o missil do baile funk so pode ser acionado perto do submarino', async () => {
  const { BigActions } = await import('../sim/bigactions.js');
  const { Game } = await import('../sim/game.js');
  const track = buildTrack(rio), big = new BigActions(track), laje = big.sites.find((s) => s.launch);
  const near = {};
  const carAt = (s) => { const p = track.pointAt(s); track.nearest(p.x, p.z, -1, near); return { alive: true, bar: 3, x: p.x, z: p.z, near: { ...near }, progress: s }; };
  assert.equal(big.siteAhead(carAt(355)), laje, 'orla, perto do submarino: pode acionar');
  assert.notEqual(big.siteAhead(carAt(laje.sFrom - 400)), laje, 'antes da favela: longe do submarino, nao aciona');
  assert.notEqual(big.siteAhead(carAt(laje.sFrom + 30)), laje, 'ao lado da laje na favela: longe do submarino, nao aciona');

  // tambem com a camera pronta mirando na laje da favela: nao aciona sem estar perto do submarino
  const g = new Game([{ id: 0, name: 'P0', color: 0 }], { track, seed: 1 });
  const c = g.cars[0];
  const pFavela = track.pointAt(laje.sFrom - 30);
  c.x = pFavela.x; c.z = pFavela.z; c.y = track.elevAt(laje.sFrom - 30); c.progress = laje.sFrom - 30; c.bar = 3; c.alive = true;
  track.nearest(c.x, c.z, -1, c.near);
  g.frameCamera(true);
  assert.notEqual(g.big.bestSite(c, g), laje, 'na favela com a laje na tela nao aciona o missil');

  const pOrla = track.pointAt(355);
  c.x = pOrla.x; c.z = pOrla.z; c.y = track.elevAt(355); c.progress = 355; c.bar = 3;
  track.nearest(c.x, c.z, -1, c.near);
  g.frameCamera(true);
  assert.equal(g.big.bestSite(c, g)?.kind, 'laje', 'perto do submarino na orla aciona o missil');
});
