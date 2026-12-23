// Garra e laser: acerto, destino, troca de lugar e progresso na volta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import testCircuit from '../sim/tracks/testcircuit.js';
import { placeCar, DT } from '../sim/car.js';
import { Game } from '../sim/game.js';
import { CLAW, OIL } from '../sim/items.js';

const track = buildTrack(testCircuit);
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));

/** Partida com os carros soltos em `progress` dados (faixa central), o resto longe. */
function setup(at) {
  const game = new Game(players(3), { track, cup: 'fast' });
  game.state = 'RACING';
  game.time = 5;
  game.cars.forEach((c, i) => {
    placeCar(c, track, at[i] ?? 400 + i * 30, at[i] === undefined ? 8 : 0);
    c.locked = false; c.state = 'run';
  });
  return game;
}

/** Acha um trecho quase reto da pista (para o tiro reto acertar o carro a frente). */
function straightAt() {
  for (let s = 50; s < track.length - 200; s += 10) {
    const a = track.pointAt(s), b = track.pointAt(s + 90);
    if (Math.abs(Math.atan2(a.tz, a.tx) - Math.atan2(b.tz, b.tx)) < 0.05) return s;
  }
  throw new Error('sem reta');
}

test('laser: troca de lugar com o carro a frente e o progresso segue o lugar', () => {
  const s = straightAt();
  const game = setup([s, s + 60]);
  const [a, b] = game.cars;
  const pa = { x: a.x, z: a.z, p: a.progress }, pb = { x: b.x, z: b.z, p: b.progress };
  a.item = 'laser';
  assert.equal(game.items.use(a, game), 'laser');
  assert.equal(game.items.lasers.length, 1, 'laser viaja antes de acertar');
  for (let i = 0; i < 180 && game.items.lasers.length; i++) game.items.update(DT, game);
  assert.equal(game.items.lasers.length, 0);
  assert.ok(Math.hypot(a.x - pb.x, a.z - pb.z) < 0.01, 'atirador foi para o lugar do alvo');
  assert.ok(Math.hypot(b.x - pa.x, b.z - pa.z) < 0.01, 'alvo foi para o lugar do atirador');
  assert.ok(Math.abs(a.progress - pb.p) < 0.5 && Math.abs(b.progress - pa.p) < 0.5, 'progresso trocado');
  assert.ok(game.events.some((e) => e.type === 'laserSwap' && e.car === a.id && e.target === b.id));
});

test('laser: trocar em cima da linha de chegada nao ganha nem perde volta', () => {
  const L = track.length;
  const game = setup([L - 10, L + 20]);
  const [a, b] = game.cars;
  b.x = a.x + Math.cos(a.h) * 30; b.z = a.z + Math.sin(a.h) * 30; // garante a linha de tiro
  track.nearest(b.x, b.z, -1, b.near); b.prevS = b.near.s;
  const before = a.progress + b.progress;
  a.item = 'laser';
  game.items.use(a, game);
  for (let i = 0; i < 180 && game.items.lasers.length; i++) game.items.update(DT, game);
  assert.ok(Math.abs(a.progress + b.progress - before) < 0.5, 'soma do progresso igual');
  assert.ok(a.progress > L && b.progress < L, 'quem foi para a frente da linha esta na volta seguinte');
});

test('laser: sem ninguem na linha nao troca nada', () => {
  const s = straightAt();
  const game = setup([s]);
  const a = game.cars[0];
  const x = a.x;
  a.item = 'laser';
  game.items.use(a, game);
  for (let i = 0; i < 180 && game.items.lasers.length; i++) game.items.update(DT, game);
  assert.equal(a.x, x);
  assert.ok(game.events.some((e) => e.type === 'laser' && e.hit === -1));
});

test('garra (1.1.2): prende o carro a frente, leva no teto e o segundo toque arremessa para a frente', () => {
  const s = straightAt();
  const game = setup([s, s + 40, s + 75]);
  const [a, b, c] = game.cars;
  a.item = 'claw';
  game.items.use(a, game);
  for (let i = 0; i < 240 && !a.cargo; i++) game.items.update(DT, game);
  assert.equal(a.cargo?.kind, 'car', 'alvo no teto');
  assert.ok(b.hooked && b.y > a.y + 2, 'alvo em cima do dono');
  game.useAction(a);
  assert.equal(a.cargo, null);
  assert.equal(b.hooked, false, 'solto no arremesso');
  const fwd = b.vx * Math.cos(a.h) + b.vz * Math.sin(a.h);
  assert.ok(fwd > CLAW.throwSpeed * 0.8 && b.vy > 0, 'voa para a frente e para cima');
  assert.ok(game.events.some((e) => e.type === 'clawThrow' && e.what === 'car'));
});

test('garra (1.1.2): carro no teto sai sozinho em poucos segundos', () => {
  const s = straightAt();
  const game = setup([s, s + 40]);
  const [a, b] = game.cars;
  a.isBot = false; a.item = 'claw';
  game.items.use(a, game);
  let t = 0;
  for (; t < 10 && (b.hooked || !a.cargo) && t < 10; t += DT) { game.items.update(DT, game); if (!b.hooked && !a.cargo && t > 1) break; }
  assert.ok(!b.hooked && t < CLAW.autoCar + 1.5, `soltou em ${t.toFixed(1)} s`);
});

test('garra (1.1.2): pega caixa, objeto e bicho; o arremesso acerta o rival a frente e a caixa vira poder no chao', () => {
  const s = straightAt();
  for (const kind of ['box', 'prop', 'critter']) {
    const game = setup([s, s + 33]);
    const [a, b] = game.cars;
    a.isBot = false; a.item = 'claw';
    const fx = Math.cos(a.h), fz = Math.sin(a.h), x = a.x + fx * 25, z = a.z + fz * 25;
    if (kind === 'box') game.items.boxes.push({ x, z, s: 0, active: true, timer: 0 });
    if (kind === 'critter') game.critterAt = (px, pz, r) => (Math.hypot(px - x, pz - z) < r ? { id: 7, person: false } : null);
    if (kind === 'prop') {
      const sc = game.track.scenery;
      const col = { kind: 'cone', idx: 0, x, z, r: 0.5, top: 1, beh: { knock: true }, ref: {}, dead: false };
      sc.query = (qx, qz, r, out = []) => { out.length = 0; if (!col.dead) out.push(col); return out; };
    }
    game.items.use(a, game);
    for (let i = 0; i < 240 && !a.cargo; i++) game.items.update(DT, game);
    assert.equal(a.cargo?.kind, kind, kind + ': no teto');
    game.useAction(a);
    let smashed = false, loot = false;
    for (let i = 0; i < 360; i++) { game.items.update(DT, game); smashed ||= game.events.some((e) => e.type === 'clawSmash' && e.target === b.id); loot ||= game.items.throws.some((p) => p.loot); }
    assert.ok(smashed, kind + ': acertou o rival a frente');
    assert.equal(b.state, 'stun', kind + ': rival tomou tranco');
    if (kind === 'box') assert.ok(loot, 'a caixa ficou no chao como poder');
  }
});

test('garra: errou volta vazia; carro preso nao usa item', () => {
  const s = straightAt();
  const game = setup([s]);
  const a = game.cars[0];
  a.item = 'claw';
  game.items.use(a, game);
  for (let i = 0; i < 400 && game.items.claws.length; i++) game.items.update(DT, game);
  assert.equal(game.items.claws.length, 0, 'garra recolhida');
  a.hooked = true; a.item = 'missile';
  assert.equal(game.items.use(a, game), null);
});

test('laser e garra na ponte alta da montanha (estrada por cima dela mesma): o progresso segue o trecho de cima', async () => {
  const mountain = (await import('../sim/tracks/mountain.js')).default;
  const mt = buildTrack(mountain);
  const L = mt.length;
  // acha o ponto da ponte alta que passa bem em cima de outro trecho da estrada (bem mais baixo)
  const { N, X, Z, ELEV } = mt;
  let sTop = -1;
  for (let i = 0; i < N && sTop < 0; i++) for (let j = 0; j < N; j++) {
    if (Math.min(Math.abs(i - j), N - Math.abs(i - j)) * (L / N) < 200) continue;
    if (Math.hypot(X[i] - X[j], Z[i] - Z[j]) < 6 && ELEV[i] - ELEV[j] > 10) { sTop = (i / N) * L; break; }
  }
  for (const item of ['laser', 'claw']) for (const lane of [-6, -3, 0, 3, 6]) {
    const game = new Game(players(3), { track: mt, cup: 'fast' });
    game.state = 'RACING'; game.time = 5;
    const at = [sTop - 25, sTop + 15];
    game.cars.forEach((c, i) => {
      const s = at[i] ?? 100 + i * 30;
      placeCar(c, mt, s, i < 2 ? lane : 0);
      // como chegaria dirigindo: o trecho da pista vem da dica (placeCar busca sem dica e pode pegar o trecho de baixo)
      mt.nearest(c.x, c.z, Math.round((s / L) * N) % N, c.near); c.prevS = c.near.s; c.progress = s;
      c.locked = false; c.state = 'run';
    });
    const [a, b] = game.cars;
    const pa = a.progress, pb = b.progress;
    a.item = item;
    game.items.use(a, game);
    for (let i = 0; i < 240 && (game.items.claws.length || game.items.lasers.length); i++) game.items.update(DT, game);
    for (const c of [a, b]) assert.ok(Math.abs(c.progress - sTop) < 60, `${item} faixa ${lane}: progresso continua na ponte (${Math.round(c.progress)} vs ${Math.round(sTop)})`);
    if (item === 'laser') assert.ok(Math.abs(a.progress - pb) < 1 && Math.abs(b.progress - pa) < 1, 'laser trocou o progresso');
  }
});

/** Partida andando (fisica completa, com colisoes): os carros ja saem a 30 u/s. Os outros testes so rodam `items.update`. */
function rolling(at) {
  const game = setup(at);
  game.debug.noCut = game.debug.infinite = true;
  for (const c of game.cars) { c.vx = Math.cos(c.h) * 30; c.vz = Math.sin(c.h) * 30; }
  return game;
}
const jolt = (c, f) => { const { vx, vz } = c; f(); return Math.hypot(c.vx - vx, c.vz - vz); };

test('garra com a corrida andando: o alvo passa por cima do dono sem dar tranco em ninguem', () => {
  const s = straightAt();
  for (const gap of [12, 25, 40]) {
    const game = rolling([s, s + gap, s - 3.5]); // o terceiro vem colado atras: esta no caminho do alvo
    const [a, b, c] = game.cars;
    a.isBot = false; a.item = 'claw'; a.wantFire = true;
    let hooked = false;
    for (let i = 0; i < 240 && !a.cargo; i++) {
      let worst = 0;
      const own = jolt(a, () => { worst = jolt(c, () => game.step(DT)); });
      hooked ||= b.hooked;
      if (b.hooked) assert.ok(own < 5 && worst < 5, `gap ${gap}: tranco de ${own.toFixed(1)} no dono e ${worst.toFixed(1)} no terceiro`);
    }
    assert.ok(hooked && a.cargo, `gap ${gap}: prendeu e levou ao teto`);
    assert.ok(a.vx * Math.cos(a.h) + a.vz * Math.sin(a.h) > 25, 'dono segue para a frente');
  }
});

test('garra: se o alvo explode no meio do puxao, a carcaca nao sai na velocidade do cabo', () => {
  const s = straightAt();
  const game = rolling([s, s + 40]);
  const [a, b] = game.cars;
  a.item = 'claw'; a.wantFire = true;
  for (let i = 0; i < 240 && !b.hooked; i++) game.step(DT);
  for (let i = 0; i < 36; i++) game.step(DT); // meio do puxao: o cabo esta na velocidade maxima
  assert.ok(b.hooked);
  game.explodeCar(b, 'mine');
  game.items.update(DT, game);
  assert.equal(b.hooked, false);
  const fwd = b.vx * Math.cos(a.h) + b.vz * Math.sin(a.h);
  assert.ok(fwd > 0, `a carcaca segue o embalo da corrida, nao o do cabo (${fwd.toFixed(0)} u/s)`);
});

test('oleo: quem passa roda, o dono nao escorrega na propria poca ao largar, e a poca seca', () => {
  const s = straightAt();
  const game = rolling([s + 14, s]);
  const [a, b] = game.cars;
  a.item = 'oil'; a.wantFire = true;
  let own = false, spin = 0;
  for (let i = 0; i < 180; i++) { game.step(DT); own ||= a.oil > 0; if (b.oil > 0) spin = Math.max(spin, Math.abs(b.w)); }
  assert.ok(game.events.some((e) => e.type === 'oilSlip' && e.car === b.id), 'o de tras escorregou');
  assert.ok(spin > 3, `rodou (${spin.toFixed(1)} rad/s)`);
  assert.equal(own, false);
  assert.ok(b.alive);
  for (let i = 0; i < OIL.life / DT; i++) game.items.updateOil(DT, game);
  assert.equal(game.items.oils.length, 0);
});

test('barris explosivos: as pistas tem, ficam fora da largada, matam de perto e voltam na rodada nova', async () => {
  for (const id of ['testcircuit', 'mountain', 'ice', 'farm', 'water']) { // desert usa dinamite (barrels: false)
    const t = buildTrack((await import(`../sim/tracks/${id}.js`)).default);
    const game = new Game(players(3), { track: t, cup: 'fast' });
    const barrels = t.scenery.pumps.filter((p) => p.type === 'fuelbarrel');
    assert.ok(barrels.length >= 12, `${id}: ${barrels.length} barris`);
    for (const p of barrels) {
      const n = t.nearest(p.x, p.z, -1, t.newNear());
      assert.ok(n.s > 0.05 * t.length && n.s < 0.95 * t.length, `${id}: barril na largada`);
      const hw = t.HW[n.idx];
      assert.ok(Math.abs(n.d) > hw - 1.5, `${id}: barril no meio da estrada (d ${n.d.toFixed(1)} de ${hw.toFixed(1)} em ${(n.s / t.length).toFixed(3)})`);
    }
    if (id !== 'testcircuit') continue;
    const p = barrels[0], c = game.cars[0];
    game.state = 'RACING'; game.time = 5;
    c.locked = false; c.state = 'run'; c.x = p.x + 3; c.z = p.z; c.y = p.y;
    t.scenery.ignite(p, 0);
    game.updatePumps(DT);
    assert.ok(p.burnt && !c.alive);
    assert.ok(game.events.some((e) => e.type === 'dead' && e.cause === 'barrel'));
    t.scenery.restore();
    assert.ok(!p.burnt && !p.dead && p.cols.every((k) => !k.dead), 'barril voltou inteiro');
  }
});
