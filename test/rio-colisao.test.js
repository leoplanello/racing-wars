// Colisao do Rio: viaduto (guarda-corpo, muro do vale, antes e depois da queda), Arcos e o que a TV desenha ao alcance do carro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import rio from '../sim/tracks/rio.js';
import { Game } from '../sim/game.js';
import { placeCar, DT } from '../sim/car.js';
import { cityBlocks, powerLines } from '../sim/cityBlocks.js';

const track = buildTrack(rio), L = track.length, B = rio.bridges[0], s0 = B.from * L, s1 = B.to * L;
const game = (down) => {
  const g = new Game([{ id: 0, name: 'A', color: 0, isBot: false }], { track, seed: 3, mode: 'race' });
  g.debug.noCut = true;
  if (down) { const t = g.big.sites[1]; t.state = 'down'; t.k = 99; }
  return g;
};
/** Solta o carro em (x, z), rumo h, velocidade v, e anda `time` s so com a fisica do jogo; devolve o caminho. */
function drive(g, x, z, h, v, time, y = null) {
  const c = g.cars[0], path = [];
  placeCar(c, track, track.nearest(x, z, -1, track.newNear()).s, 0);
  Object.assign(c, { x, z, h, locked: false, state: 'run', alive: true, vx: Math.cos(h) * v, vz: Math.sin(h) * v, w: 0, offT: 0 });
  track.nearest(x, z, -1, c.near);
  c.y = y ?? track.groundFromNear(c.near, {}, x, z).y;
  g.state = 'RACING'; g.time = g.sinceGo = 9;
  for (let t = 0; t < time && c.alive; t += DT) { g.step(DT); path.push({ x: c.x, z: c.z, y: c.y, d: c.near.d, s: c.near.s, state: c.state }); }
  return path;
}

test('viaduto: encostado em cada lado, da entrada a saida, o carro nao passa do guarda-corpo nem cai', () => {
  for (const sg of [-1, 1]) for (const from of [2, 30, 60, 88]) {
    const p = track.pointAt(s0 + from), h = Math.atan2(p.tz, p.tx) + sg * 0.3;
    const path = drive(game(false), p.x + p.nx * sg * 9, p.z + p.nz * sg * 9, h, 35, 0.6).filter((q) => q.s > s0 && q.s < s1);
    assert.ok(path.length > 10, `lado ${sg} em ${from}: carro parado`);
    assert.ok(path.some((q) => Math.abs(q.d) > 10), `lado ${sg} em ${from}: nao encostou`);
    for (const q of path) assert.ok(Math.abs(q.d) < 11.3 && q.y > 5.8, `lado ${sg} em ${from}: d ${q.d.toFixed(1)} y ${q.y.toFixed(1)}`);
  }
});

test('viaduto: de baixo, o carro para no muro dos dois lados, de pe ou caido, e nunca aparece em cima da ponte', () => {
  let hits = 0;
  for (const down of [false, true]) for (const sg of [-1, 1]) for (const v of [12, 40]) for (const at of [20, 30, 75, 85]) {
    const p = track.pointAt(s0 + at), d = sg * 19;
    const path = drive(game(down), p.x + p.nx * d, p.z + p.nz * d, Math.atan2(-p.nz * sg, -p.nx * sg), v, 1.5);
    for (const q of path) assert.ok(q.d * sg > 14 && q.y < 4.5, `${down ? 'caido' : 'de pe'} lado ${sg} v ${v} em ${at}: d ${q.d.toFixed(1)} y ${q.y.toFixed(1)}`);
    if (path.some((q) => q.d * sg < 15.8)) hits++;
  }
  assert.ok(hits >= 24, `so ${hits} de 32 chegaram ao muro`);
});

test('viaduto caido: quem entra no vao pela pista despenca', () => {
  const p = track.pointAt(s0 + 5), path = drive(game(true), p.x, p.z, Math.atan2(p.tz, p.tx), 35, 1.2);
  assert.ok(path.some((q) => q.state === 'falling'));
});

test('Arcos da Lapa: os pilares seguram o carro dos dois lados e a rua continua livre', () => {
  const a = track.pointAt(rio.landmarks.find((l) => l.kind === 'lapa').at * L);
  for (const o of [-26.5, -14.65, 14.65, 26.5]) for (const e of [-1, 1]) {
    const x = a.x + a.nx * o - a.tx * 9 * e, z = a.z + a.nz * o - a.tz * 9 * e;
    const path = drive(game(false), x, z, Math.atan2(a.tz * e, a.tx * e), 30, 0.8);
    for (const q of path) assert.ok(!(Math.abs((q.x - a.x) * a.nx + (q.z - a.z) * a.nz - o) < 1.6 && Math.abs((q.x - a.x) * a.tx + (q.z - a.z) * a.tz) < 3), `atravessou o pilar ${o}`);
  }
  for (const o of [-9, 0, 9]) {
    const path = drive(game(false), a.x + a.nx * o - a.tx * 12, a.z + a.nz * o - a.tz * 12, Math.atan2(a.tz, a.tx), 30, 0.8);
    assert.ok(path.some((q) => (q.x - a.x) * a.tx + (q.z - a.z) * a.tz > 6), `vao da rua fechado em ${o}`);
  }
});

test('tudo que a TV desenha com corpo tem colisor: fachada inteira, quiosque, poste e tronco perto da rota', () => {
  const g = game(false), city = cityBlocks(track), near = track.newNear(), scen = track.scenery;
  const solid = (x, z, y) => scen.query(x, z, 8, []).some((o) => y < o.top && Math.hypot(o.x - x, o.z - z) < o.r + 0.75);
  const close = (x, z, m) => track.nearest(x, z, -1, near).dist < track.edgeAt(near.idx) + m;
  let n = 0;
  for (const b of city.buildings) {
    if (!close(b.x, b.z, 20)) continue;
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    for (let k = -1; k <= 1; k += 0.1) for (const [p, q] of [[k, -1], [k, 1], [-1, k], [1, k]]) { const a = (p * b.w) / 2, d = (q * b.depth) / 2; n++; assert.ok(solid(b.x + a * c - d * s, b.z + a * s + d * c, b.y + b.base + 0.1), `${b.kind} aberto em ${b.x.toFixed(0)},${b.z.toFixed(0)}`); }
  }
  assert.ok(n > 5000);
  for (const o of [...city.kiosks, ...powerLines(track).flatMap((l) => l.nodes), ...city.trees.filter((t) => close(t.x, t.z, 20))]) assert.ok(solid(o.x, o.z, o.y + 0.5), `aberto em ${o.x.toFixed(0)},${o.z.toFixed(0)}`);
  assert.ok(g.cars.length);
});
