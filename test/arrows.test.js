// Regra das setas virtuais em todas as pistas (render/arrows.js). Cada seta fica na entrada da curva ou da bifurcacao,
// do lado certo, na rua de chegada (nem na rua fechada, nem depois da curva, nem tao cedo que pareca outra rua) e aponta para a saida.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { buildTrack } from '../sim/track.js';
import { bigSites } from '../sim/bigactions.js';
import { cityBlocks } from '../sim/cityBlocks.js';
import { europaCity } from '../sim/europaCity.js';
import { blockArrow, branchArrow } from '../public/host/render/arrows.js';

const IDS = readdirSync(new URL('../sim/tracks/', import.meta.url)).filter((f) => f.endsWith('.js') && !/v1\.js$/.test(f)).map((f) => f.replace('.js', ''));
const CITY = { rio: cityBlocks, europa: europaCity };
// quais bloqueios ganham seta em cada render (rio.js e europa.js: todos com `arrow`; fazenda.js: manada e colheitadeira)
const withArrow = (id, b) => (id === 'fazenda' ? ['herd', 'combine'].includes(b.kind) : ['rio', 'europa'].includes(id) && !!b.arrow);

/** Medida independente da curva de um bloqueio: ultimo ponto da pista em cima do eixo da rua fechada, antes do bloqueio. */
function axisTurn(track, b) {
  const l = Math.hypot(...b.dir), fx = b.dir[0] / l, fz = b.dir[1] / l;
  let best = null;
  for (let s = 0; s < track.length; s += 1) { const p = track.pointAt(s), a = (p.x - b.at[0]) * fx + (p.z - b.at[1]) * fz, lat = -(p.x - b.at[0]) * fz + (p.z - b.at[1]) * fx; if (a < 0 && a > -300 && Math.abs(lat) < 1.5 && p.tx * fx + p.tz * fz > 0.995 && (!best || a > best.a)) best = { s, a }; }
  return best?.s;
}

for (const id of IDS) {
  test(`${id}: setas na entrada de cada curva, do lado certo e apontando para a saida`, async () => {
    const def = (await import(`../sim/tracks/${id}.js`)).default, track = buildTrack(def), L = track.length, nr = track.newNear();
    const bld = CITY[id] ? CITY[id](track).buildings : [], out = { x: 0, z: 0 };
    const list = [];
    for (const b of def.blocks || []) if (withArrow(id, b)) { const t = axisTurn(track, b); list.push({ what: `bloqueio ${b.kind} ${b.at}`, a: blockArrow(track, b, bld, 8), s0: t, out: t === undefined ? null : track.pointAt(t + 70) }); }
    const brs = new Set([...track.branches.filter((b) => b.route && ['europa', 'fazenda'].includes(id)), ...bigSites(track).filter((s) => s.br).map((s) => s.br)]);
    // desvio: a saida e o primeiro ponto dele a uma largura de rua da pista, medido aqui a parte
    const split = (br) => { for (let u = 6; u < br.len * 0.6; u += 3) { track.branchPoint(br, u / br.len, out); track.nearest(out.x, out.z, -1, nr); if (nr.dist > track.edgeAt(nr.idx) + br.hw + 2) return { ...out }; } return track.branchPoint(br, 0.5, {}); };
    for (const br of brs) list.push({ what: `desvio ${br.name}`, a: branchArrow(track, br, bld, 6), s0: br.sFrom, to: split(br) });
    if (!list.length) return;
    const bad = [];
    for (const { what, a, s0, out: o, to } of list) {
      const why = [];
      track.nearest(a.x, a.z, -1, nr);
      if (s0 !== undefined) {
        const before = ((s0 - nr.s + L * 1.5) % L) - L / 2; // + = antes da curva
        if (before < 4 || before > 36) why.push(`${Math.round(before)} u antes da curva (de 4 a 36)`);
      }
      if (nr.dist > track.edgeAt(nr.idx) + 1) why.push(`${Math.round(nr.dist)} u fora da rua de chegada`);
      if (Math.abs(((nr.s - a.s + L * 1.5) % L) - L / 2) > 6) why.push('perto de outro trecho da pista');
      const p = track.pointAt(a.s), side = Math.sign(a.dx * p.nx + a.dz * p.nz), lat = (a.x - p.x) * p.nx + (a.z - p.z) * p.nz;
      const turns = Math.abs(a.dx * p.nx + a.dz * p.nz) > 0.17; // desvio que segue reto (a pista e que vira): seta no meio serve
      if (turns && lat * side < -0.5) why.push('do lado contrario da curva');
      if (o && (a.dx * p.nx + a.dz * p.nz) * side < 0.45) why.push('quase reta numa curva fechada: parece "siga em frente"');
      if (to) { const ex = to.x - a.x, ez = to.z - a.z, l = Math.hypot(ex, ez), toLat = ex * p.nx + ez * p.nz; if ((a.dx * ex + a.dz * ez) / l < Math.cos((15 * Math.PI) / 180)) why.push('nao aponta para o desvio'); if (turns && Math.abs(toLat) > 3 && Math.sign(toLat) !== Math.sign(lat || toLat)) why.push('do lado contrario do desvio'); }
      if (o) { const sd = Math.sign(o.tx * p.nx + o.tz * p.nz); if (sd && sd !== side) why.push('aponta para o lado errado'); else if (a.dx * o.tx + a.dz * o.tz < Math.cos((40 * Math.PI) / 180) && Math.abs(o.tx * p.nx + o.tz * p.nz) > 0.5) why.push('longe da direcao da saida'); }
      if (bld.some((b) => { const ex = a.x - b.x, ez = a.z - b.z, c = Math.cos(b.yaw), n = Math.sin(b.yaw); return Math.abs(ex * c + ez * n) < b.w / 2 && Math.abs(-ex * n + ez * c) < b.depth / 2; })) why.push('dentro de um predio');
      if (why.length) bad.push(`${what}: ${why.join(', ')}`);
    }
    assert.deepEqual(bad, []);
  });
}
