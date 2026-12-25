// 4.0: cada acao pequena e grande de todos os mapas tem uma legenda curta (`name`, 2 a 3 palavras no maximo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { buildTrack } from '../sim/track.js';
import { bigSites } from '../sim/bigactions.js';
import { buildSites, TRAP_KINDS, TRAP_NAMES, BOMB_NAMES } from '../sim/traps.js';

const words = (n) => String(n || '').trim().split(/\s+/).filter(Boolean).length;
const ok = (n) => words(n) >= 1 && words(n) <= 3;

test('4.0: toda acao tem nome de 1 a 3 palavras em todos os mapas', async () => {
  for (const k of Object.keys(TRAP_KINDS)) assert.ok(ok(TRAP_NAMES[k]), 'sem nome curto: ' + k);
  for (const n of Object.values(BOMB_NAMES)) assert.ok(ok(n), n);
  const bad = [];
  for (const f of readdirSync(new URL('../sim/tracks/', import.meta.url))) {
    const def = (await import(`../sim/tracks/${f}`)).default;
    if (!def?.id || def.importer) continue;
    let track;
    try { track = buildTrack(def); } catch { continue; } // mapa importado/sem spline
    for (const s of bigSites(track)) if (!ok(s.name)) bad.push(`${f} grande ${s.kind}: "${s.name}"`);
    for (const s of buildSites(track)) if (!ok(s.name)) bad.push(`${f} pequena ${s.kind}: "${s.name}"`);
  }
  assert.deepEqual(bad, []);
});
