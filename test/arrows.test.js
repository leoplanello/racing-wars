// Regra das setas virtuais em todas as pistas (render/arrows.js), com as mesmas chamadas que a TV faz. Cada seta fica na entrada
// da curva ou da bifurcacao, na rua de chegada e do lado da curva (nem na rua fechada, nem depois da curva, nem tao cedo que pareca
// outra rua), aponta para a saida virada o bastante para ser lida de tras, e da para ve-la de 30 a 70 u antes (o tempo de reagir).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { buildTrack } from '../sim/track.js';
import { bigSites } from '../sim/bigactions.js';
import { cityBlocks } from '../sim/cityBlocks.js';
import { europaCity } from '../sim/europaCity.js';
import { blockArrow, branchArrow, arrowFoot, arrowY, signSpots } from '../public/host/render/arrows.js';

const IDS = readdirSync(new URL('../sim/tracks/', import.meta.url)).filter((f) => f.endsWith('.js') && !/v1\.js$/.test(f)).map((f) => f.replace('.js', ''));
const CITY = { rio: cityBlocks, europa: europaCity };
// bloqueios com seta em cada render: rio.js (raio 8) e europa.js (6) todos com `arrow`; fazenda.js manada e colheitadeira
const withArrow = (id, b) => (id === 'fazenda' ? ['herd', 'combine'].includes(b.kind) : ['rio', 'europa'].includes(id) && !!b.arrow);
const inside = (b, x, z) => { const ex = x - b.x, ez = z - b.z, c = Math.cos(b.yaw), n = Math.sin(b.yaw); return Math.abs(ex * c + ez * n) < b.w / 2 && Math.abs(-ex * n + ez * c) < b.depth / 2; };

/** Curva de um bloqueio medida pelo eixo da rua fechada: ultimo ponto da pista em cima dele, antes do bloqueio. */
function axisTurn(track, b) {
  const l = Math.hypot(...b.dir), fx = b.dir[0] / l, fz = b.dir[1] / l;
  let best = null;
  for (let s = 0; s < track.length; s += 1) { const p = track.pointAt(s), a = (p.x - b.at[0]) * fx + (p.z - b.at[1]) * fz, lat = -(p.x - b.at[0]) * fz + (p.z - b.at[1]) * fx; if (a < 0 && a > -300 && Math.abs(lat) < 1.5 && p.tx * fx + p.tz * fz > 0.995 && (!best || a > best.a)) best = { s, a }; }
  return best?.s;
}
/** Num T (a rua fechada nao continua a reta de chegada): onde a direcao da pista comeca a mudar antes do ponto mais perto do bloqueio. */
function headingTurn(track, b) {
  const nr = track.nearest(b.at[0], b.at[1], -1, track.newNear()), h = (s) => { const p = track.pointAt(s); return Math.atan2(p.tz, p.tx); };
  let s = nr.s, d = (u) => Math.abs(Math.atan2(Math.sin(h(u + 3) - h(u - 3)), Math.cos(h(u + 3) - h(u - 3))));
  for (let k = 0; k < 120 && d(s) < 0.02; k++) s -= 1; // volta da reta ate a curva
  for (let k = 0; k < 200 && d(s - 1) >= 0.012; k++) s -= 1; // e ate onde ela comeca
  return d(s) >= 0.012 ? track.wrapS(s) : undefined;
}

for (const id of IDS) {
  test(`${id}: setas na entrada de cada curva, do lado certo, legiveis e vistas a tempo`, async () => {
    const def = (await import(`../sim/tracks/${id}.js`)).default, track = buildTrack(def), L = track.length, nr = track.newNear();
    const bld = CITY[id] ? CITY[id](track).buildings : [], q = { x: 0, z: 0 };
    const list = [], bad = [];
    for (const b of def.blocks || []) if (withArrow(id, b)) {
      const s0 = axisTurn(track, b) ?? headingTurn(track, b);
      if (s0 === undefined) { bad.push(`bloqueio ${b.at}: curva nao encontrada`); continue; }
      list.push({ what: `bloqueio ${b.kind} ${b.at}`, a: blockArrow(track, b, id === 'rio' ? bld : undefined, id === 'rio' ? 8 : undefined), s0, out: track.pointAt(s0 + 70) });
    }
    // desvio: a saida e o primeiro ponto dele a mais de uma largura de rua da pista, medido aqui a parte
    const split = (br) => { for (let u = 6; u < br.len * 0.6; u += 3) { track.branchPoint(br, u / br.len, q); track.nearest(q.x, q.z, -1, nr); if (nr.dist > track.edgeAt(nr.idx) + br.hw + 2) return { x: q.x, z: q.z }; } return track.branchPoint(br, 0.5, {}); };
    const routes = ['europa', 'fazenda'].includes(id) ? track.branches.filter((b) => b.route) : [];
    const brs = new Set([...routes, ...bigSites(track).filter((s) => s.br).map((s) => s.br)]); // as rotas desenham a propria seta; o resto vem de render/bigactions.js
    for (const br of brs) list.push({ what: `desvio ${br.name}`, a: branchArrow(track, br), s0: br.sFrom, to: split(br) });
    for (const { what, a, s0, out: o, to } of list) {
      const why = [];
      track.nearest(a.x, a.z, -1, nr);
      const along = ((nr.s - s0 + L * 1.5) % L) - L / 2; // + = depois do comeco da curva/boca
      if (to) {
        if (along < -24 || along > 12) why.push(`desvio a ${Math.round(along)} u da boca (de -24 a 12)`);
      } else {
        if (along < -16 || along > 34) why.push(`bloqueio a ${Math.round(along)} u do comeco da curva (de -16 a 34)`);
      }
      if (nr.dist > track.edgeAt(nr.idx) + 1) why.push(`${Math.round(nr.dist)} u fora da rua`);
      if (Math.abs(((nr.s - a.s + L * 1.5) % L) - L / 2) > 6) why.push('perto de outro trecho da pista');
      const p = track.pointAt(a.s), turn = a.dx * p.nx + a.dz * p.nz, lat = (a.x - p.x) * p.nx + (a.z - p.z) * p.nz;
      if (a.ahead) {
        if (!to) why.push('"siga em frente" num bloqueio');
        else { const ex = to.x - a.x, ez = to.z - a.z; if (Math.abs((ex * p.nx + ez * p.nz) / Math.hypot(ex, ez)) > 0.3) why.push('"siga em frente" num desvio que vira'); }
        if (Math.abs(lat) > 1) why.push('"siga em frente" fora do meio da rua');
      } else {
        if (Math.abs(turn) < 0.75) why.push(`virada so ${Math.round((Math.asin(Math.abs(turn)) * 180) / Math.PI)} graus: de lado para quem chega`);
        if (lat * Math.sign(turn) > 0.5) why.push('do lado de dentro da curva/desvio (no meio do caminho)');
        const ex = to ? to.x - p.x : o.tx, ez = to ? to.z - p.z : o.tz, side = Math.sign(ex * p.nx + ez * p.nz);
        if (side && side !== Math.sign(turn)) why.push('aponta para o lado errado');
        if (o && Math.abs(o.tx * p.nx + o.tz * p.nz) > 0.8 && a.dx * o.tx + a.dz * o.tz < Math.cos((40 * Math.PI) / 180)) why.push('longe da direcao da saida');
      }
      if (bld.some((b) => inside(b, a.x, a.z))) why.push('dentro de um predio');
      // a seta inteira (com o vaivem) fora de parede e acima do chao: a altura sai de arrowY, como nos renders
      const k = 1.2, gy = (x, z) => (track.terrain ? track.terrain.heightAt(x, z) : 0), y = arrowY(track, a, gy, k), { pts, drop } = arrowFoot(a, k);
      if (pts.some(([x, z]) => Math.max(gy(x, z), track.elevAt(a.s)) > y - drop - 1)) why.push('ponta dentro do chao');
      if (pts.some(([x, z]) => bld.some((b) => inside(b, x, z)))) why.push('ponta dentro de um predio');
      for (const d of [30, 50, 70]) {
        const c = track.pointAt(a.s - d), n = Math.ceil(Math.hypot(a.x - c.x, a.z - c.z) / 2);
        for (let k = 1; k < n; k++) if (bld.some((b) => inside(b, c.x + ((a.x - c.x) * k) / n, c.z + ((a.z - c.z) * k) / n))) { why.push(`um predio tapa a seta ${d} u antes`); break; }
      }
      if (why.length) bad.push(`${what}: ${why.join(', ')}`);
    }
    // placas grandes de curva (def.signs): no comeco de uma curva fechada, do lado de fora, de frente para quem chega, fora da pista
    for (const g of signSpots(track)) {
      const why = [], p = track.pointAt(g.s), lat = (g.x - p.x) * p.nx + (g.z - p.z) * p.nz, a = track.pointAt(g.s - 20), h = (u) => { const q = track.pointAt(u); return Math.atan2(q.tz, q.tx); };
      let turn = h(g.s + 40) - h(g.s - 4); turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      if (Math.abs(turn) < Math.PI / 9) why.push(`a curva so comeca depois: ${Math.round((turn * 180) / Math.PI)} graus nos 40 u seguintes`);
      if (Math.sign(turn) * lat > 0) why.push('do lado de dentro da curva');
      if (Math.abs(lat) - 4 < track.edgeAt(p.idx) - 0.5) why.push('a placa entra na pista');
      if ((g.arrow === 'R') !== turn > 0) why.push('seta para o lado errado');
      if (g.dir[0] * a.tx + g.dir[1] * a.tz < 0.98) why.push('de lado para quem chega');
      if (bld.some((b) => inside(b, g.x, g.z))) why.push('dentro de um predio');
      if (why.length) bad.push(`placa ${g.arrow} ${Math.round(g.x)},${Math.round(g.z)}: ${why.join(', ')}`);
    }
    assert.deepEqual(bad, []);
  });
}
