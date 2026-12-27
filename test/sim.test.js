import test from 'node:test';
import { DRAFT } from '../sim/draft.js';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import testCircuit from './fixtures/testcircuit.js';
import { makeCar, placeCar, stepCar, updateProgress, hitCar, collideCars, hullPos, HULL, DT, CAR } from '../sim/car.js';
import { Game, scoreRound, RULES } from '../sim/game.js';
import { whompFactor, WHOMP, TRAIL, ICE, POWER } from '../sim/items.js';
import { makeWheel } from '../sim/body.js';
import { ChaseCamera, CAMERA } from '../sim/camera.js';
import { makeBrain, think, DIFFICULTY_ORDER } from '../sim/ai.js';
import { makeRng } from '../sim/rng.js';

const track = buildTrack(testCircuit);
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true }));

function runBots(game, seconds, hook) {
  const rng = makeRng(7);
  const brains = new Map(game.cars.map((c) => [c.id, makeBrain(rng, 0.85)]));
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    for (const c of game.cars) {
      if (!c.alive || !c.near) continue;
      const r = think(brains.get(c.id), c, game, dt);
      game.setInput(c.id, r.steer, r.fire);
    }
    game.update(dt);
    if (hook) hook(game);
  }
}

test('pista: fecha, curvas suaves e comprimento coerente', () => {
  assert.ok(track.length > 800);
  assert.ok(track.minRadius() > track.halfWidth + track.verge, 'raio minimo maior que a largura (sem dobrar a faixa)');
  const a = { x: track.X[0], z: track.Z[0] }, b = { x: track.X[track.N - 1], z: track.Z[track.N - 1] };
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 2, 'ultima amostra encosta na primeira');
});

test('pista: nearest devolve s e d coerentes e progresso e continuo ao dar a volta', () => {
  const near = track.newNear();
  const p = track.pointAt(100);
  track.nearest(p.x + p.nx * 4, p.z + p.nz * 4, -1, near);
  assert.ok(Math.abs(near.s - 100) < 1.5);
  assert.ok(Math.abs(near.d - 4) < 0.2);
  // percorre a linha central duas vezes
  const car = makeCar(0);
  placeCar(car, track, 0, 0);
  for (let s = 0; s < track.length * 2; s += 0.8) {
    const q = track.pointAt(s);
    track.nearest(q.x, q.z, car.near.idx, car.near);
    updateProgress(car, track);
  }
  assert.ok(Math.abs(car.progress - track.length * 2) < 3, 'progresso desenrolado: ' + car.progress);
});

test('carro: cruise control chega a velocidade de cruzeiro na reta', () => {
  const car = makeCar(0);
  placeCar(car, track, 0, 0);
  car.locked = false;
  for (let i = 0; i < 400; i++) { stepCar(car, track, DT, []); updateProgress(car, track); }
  assert.ok(car.speed > CAR.cruise * 0.9, 'velocidade ' + car.speed);
});

test('carro: parede nao e atravessada nem a 120 u/s (sem tunelamento)', () => {
  const wallTrack = buildTrack({ ...testCircuit, openLand: false, bridges: [] });
  const lim = wallTrack.halfWidth + wallTrack.verge;
  // varias partidas: perto da rampa em s~983 a lateral da rampa (cliffContact) empurrava o carro para fora do muro,
  // dependendo da trajetoria exata; inclui meio metro fora do centro
  for (const [s, off] of [[290, 0], [300, 0], [301, 0], [310, 0], [300, 0.5]]) {
    const car = makeCar(0);
    placeCar(car, wallTrack, s, off);
    car.locked = false;
    car.state = 'run';
    for (let i = 0; i < 1200; i++) {
      car.steer = 1; // vira o tempo todo para fora
      car.vx = Math.cos(car.h + 0.6) * 120;
      car.vz = Math.sin(car.h + 0.6) * 120;
      stepCar(car, wallTrack, DT, []);
      assert.ok(Math.abs(car.near.d) <= lim + 0.01, `atravessou a parede (s=${s}, off=${off}): d=${car.near.d}`);
    }
  }
});

test('carro: volante todo em alta velocidade nao abre a curva demais (raio em regime < 30, com drift do main)', () => {
  const tr = buildTrack({ ...testCircuit, bridges: [], baseSurface: 0 });
  const car = makeCar(0);
  placeCar(car, tr, 100, 0);
  car.locked = false;
  for (let i = 0; i < 600; i++) {
    car.steer = i > 240 ? 1 : 0;
    stepCar(car, tr, DT, []);
  }
  assert.ok(car.speed / Math.abs(car.w) < 30, 'raio em regime com o volante todo: ' + (car.speed / Math.abs(car.w)).toFixed(1));
});

test('carro: terra tem menos aderencia (curva mais aberta) e a tracao traseira patina', () => {
  const t2 = buildTrack({ ...testCircuit, bridges: [], baseSurface: 2 });
  const t0 = buildTrack({ ...testCircuit, bridges: [], baseSurface: 0 });
  // taxa de guinada em regime com o volante todo para a direita
  const yaw = (tr) => {
    const car = makeCar(0);
    placeCar(car, tr, 0, 0);
    car.locked = false;
    let sum = 0, n = 0;
    for (let i = 0; i < 480; i++) {
      car.steer = i > 240 ? 1 : 0;
      stepCar(car, tr, DT, []);
      if (i > 300 && i < 360) { sum += Math.abs(car.w); n++; }
    }
    return sum / n;
  };
  assert.ok(yaw(t0) > yaw(t2), 'asfalto vira mais que terra');
  // aceleracao do arranque limitada pela tracao (atrito) na roda traseira
  const launch = (tr) => {
    const car = makeCar(0);
    placeCar(car, tr, 0, 0);
    car.locked = false;
    for (let i = 0; i < 120; i++) stepCar(car, tr, DT, []);
    return car.speed;
  };
  assert.ok(launch(t0) > launch(t2), 'mais atrito = arranque mais forte');
});

test('carro: direcao dianteira - volante para a direita faz o carro virar a direita', () => {
  const car = makeCar(0);
  placeCar(car, track, 200, 0);
  car.locked = false;
  for (let i = 0; i < 360; i++) stepCar(car, track, DT, []);
  const h0 = car.h;
  car.steer = 0.5;
  for (let i = 0; i < 120; i++) stepCar(car, track, DT, []);
  assert.ok(car.w > 0.05, 'guinada positiva = direita: ' + car.w);
  assert.ok(car.h > h0, 'rumo aumentou');
});

test('colisao: bater por tras empurra o carro da frente e freia quem bate', () => {
  const g = new Game(players(2), { track, cup: 'fast' });
  g.state = 'RACING';
  for (const c of g.cars) { c.locked = false; c.state = 'run'; }
  const [a, b] = g.cars;
  // a parado a frente, b chegando por tras na mesma linha
  placeCar(a, track, 60, 0); placeCar(b, track, 52, 0);
  for (const c of [a, b]) { c.locked = false; c.state = 'run'; }
  const f = { x: Math.cos(b.h), z: Math.sin(b.h) };
  b.vx = f.x * 20; b.vz = f.z * 20;
  let hitAt = -1, va = 0;
  for (let i = 0; i < 240; i++) {
    stepCar(a, track, DT, []); stepCar(b, track, DT, []);
    const ev = [];
    collideCars(a, b, ev);
    if (hitAt < 0 && ev.some((e) => e.type === 'bump')) hitAt = i;
    // logo depois da batida: b volta a alcancar a, e uma segunda batida na traseira pode rodar o carro (e a mecanica do jogo)
    if (hitAt >= 0 && i === hitAt + 10) va = a.vx * f.x + a.vz * f.z;
  }
  assert.ok(hitAt >= 0, 'houve batida');
  const vb = b.vx * f.x + b.vz * f.z;
  assert.ok(va > 15, 'carro da frente foi empurrado: ' + va); // sozinho ele chegaria a ~11 nesse instante
  assert.ok(Math.abs(a.x - b.x) > 1 || Math.abs(a.z - b.z) > 1, 'nao ficam sobrepostos');
  void vb;
});

test('colisao: batida de lado gira o carro atingido (corpo rigido)', () => {
  const a = makeCar(0), b = makeCar(1);
  placeCar(a, track, 60, 0); placeCar(b, track, 60, 0);
  for (const c of [a, b]) { c.locked = false; c.state = 'run'; }
  const p = track.pointAt(60);
  a.x = p.x; a.z = p.z; a.vx = a.vz = 0;
  // b vem de lado (pela normal) e acerta a traseira de a
  b.h = a.h + Math.PI / 2;
  b.x = p.x - Math.cos(a.h) * 1.1 + p.nx * -2.0; b.z = p.z - Math.sin(a.h) * 1.1 + p.nz * -2.0;
  b.vx = p.nx * 14; b.vz = p.nz * 14;
  let w = 0;
  for (let i = 0; i < 60; i++) { collideCars(a, b, []); w = Math.max(w, Math.abs(a.w)); }
  assert.ok(w > 0.2, 'o carro atingido girou: ' + w);
});

test('pontuacao: sobrevivente +2, penultimo +1, primeiro morto -2, demais -1', () => {
  // 5 carros; mortes na ordem 3,1,4,0 ; sobrevivente 2
  const d = scoreRound([3, 1, 4, 0], 2, [0, 1, 2, 3, 4]);
  assert.deepEqual(d, { 0: 1, 1: -1, 2: 2, 3: -2, 4: -1 });
  // 2 jogadores
  assert.deepEqual(scoreRound([1], 0, [0, 1]), { 0: 2, 1: -2 });
  // 3 jogadores
  assert.deepEqual(scoreRound([2, 1], 0, [0, 1, 2]), { 0: 2, 1: 1, 2: -2 });
  // 0 vivos: ultimo a morrer conta como sobrevivente
  assert.deepEqual(scoreRound([1, 2, 0], 0, [0, 1, 2]), { 0: 2, 1: -2, 2: 1 });
});

/** Teleporta o carro e refaz a busca global na pista (a busca normal e por janela). */
function relocate(car, tr, x, z) {
  car.x = x; car.z = z;
  tr.nearest(x, z, -1, car.near);
  for (const nc of car.nearC) tr.nearest(x, z, -1, nc);
  car.prevS = car.near.s;
}

// carros sinteticos ao longo da pista, usados nos testes de camera
function fakeCars(list) {
  return list.map(([id, s]) => {
    const p = track.pointAt(s);
    return { id, x: p.x, z: p.z, progress: s, near: { s: track.wrapS(s) } };
  });
}
function settle(cam, cars, seconds = 6) {
  cam.computeTarget(cars, track);
  cam.snap();
  for (let t = 0; t < seconds; t += 1 / 60) {
    cam.computeTarget(cars, track);
    cam.update(1 / 60);
  }
}

test('camera: fica atras do pelotao (yaw segue a tangente da pista)', () => {
  const cam = new ChaseCamera(16 / 9);
  const cars = fakeCars([[0, 300], [1, 290]]);
  settle(cam, cars);
  const p = track.pointAt(300 + CAMERA.yawLook * 0.8), r = track.pointAt(290); // 1.2.5: do ultimo carro para a pista a frente do lider
  const want = Math.atan2(p.z - r.z, p.x - r.x);
  const diff = Math.atan2(Math.sin(cam.yaw - want), Math.cos(cam.yaw - want));
  assert.ok(Math.abs(diff) < 0.12, 'yaw ' + diff);
  // a camera esta atras do lider, no sentido contrario ao rumo
  const behind = (track.pointAt(300).x - cam.x) * Math.cos(cam.yaw) + (track.pointAt(300).z - cam.z) * Math.sin(cam.yaw);
  assert.ok(behind > 10, 'camera atras do lider: ' + behind);
});

test('camera (1.2.5): o ultimo carro fica na base da tela e sobra pista a frente', () => {
  assert.ok(CAMERA.pitch < 45 * Math.PI / 180, 'camera nao e quase vertical');
  const cam = new ChaseCamera(16 / 9);
  const cars = fakeCars([[0, 300], [1, 296], [2, 291]]);
  settle(cam, cars);
  const o = { nx: 0, ny: 0, d: 0 };
  cam.project(cars[2].x, CAMERA.carY, cars[2].z, o);
  assert.ok(Math.abs(o.ny - CAMERA.leaderNy) < 0.12, 'ultimo carro perto da base: ' + o.ny);
  cam.project(cars[0].x, CAMERA.carY, cars[0].z, o);
  assert.ok(o.ny > CAMERA.leaderNy && o.ny <= CAMERA.topNy + 0.05, 'lider acima do ultimo: ' + o.ny);
});

test('camera: acompanha a curva (yaw segue o rumo da pista a frente) e sobe com a rampa', () => {
  const cam = new ChaseCamera(16 / 9);
  // ao longo de um trecho curvo a camera termina sempre alinhada com a tangente a frente do lider
  let worst = 0;
  for (let s = 1000; s < 1500; s += 25) {
    settle(cam, fakeCars([[0, s], [1, s - 8]]), 3);
    const p = track.pointAt(s + CAMERA.yawLook * 0.6), r = track.pointAt(s - 8), want = Math.atan2(p.z - r.z, p.x - r.x); // do ultimo para a pista a frente do lider
    worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(cam.yaw - want), Math.cos(cam.yaw - want))));
  }
  assert.ok(worst < 0.35, 'yaw acompanha a curva: ' + worst);
  // sobe com o plateau (a camera usa a altura do chao sob o lider)
  const high = track.length * 0.8, flat = track.length * 0.3;
  settle(cam, fakeCars([[0, flat], [1, flat - 6]]));
  const yLow = cam.y;
  settle(cam, fakeCars([[0, high], [1, high - 6]]));
  assert.ok(cam.y > yLow + 6, 'camera sobe com o terreno: ' + (cam.y - yLow));
});

test('camera: sem tremor — o alvo nao pula com a velocidade ruidosa do lider', () => {
  const cam = new ChaseCamera(16 / 9);
  const cars = fakeCars([[0, 300], [1, 295]]);
  settle(cam, cars);
  let maxStep = 0, px = cam.x, pz = cam.z;
  for (let i = 0; i < 240; i++) {
    cars[0].vx = (i % 2 ? 1 : -1) * 40; cars[0].vz = (i % 3 ? 1 : -1) * 40; // velocidade ruidosa (batidas)
    cam.computeTarget(cars, track);
    cam.update(1 / 60);
    maxStep = Math.max(maxStep, Math.hypot(cam.x - px, cam.z - pz));
    px = cam.x; pz = cam.z;
  }
  assert.ok(maxStep < 0.6, 'passo maximo por quadro ' + maxStep);
});

test('camera: lider fica visivel e nunca e cortado, mesmo muito a frente', () => {
  const cam = new ChaseCamera(16 / 9);
  const cars = fakeCars([[0, 500], [1, 420]]); // lider 80 u a frente
  settle(cam, cars);
  const o = { nx: 0, ny: 0, d: 0 };
  cam.project(cars[0].x, CAMERA.carY, cars[0].z, o);
  assert.ok(o.ny <= CAMERA.topNy + 0.05, 'lider cabe na tela: ny=' + o.ny);
  assert.equal(cam.isCut(cars[0].x, cars[0].z), false);
  // mesmo que o lider dispare absurdamente para a frente, a ancora o segue
  const far = fakeCars([[0, 900], [1, 420]]);
  settle(cam, far);
  assert.equal(cam.isCut(far[0].x, far[0].z), false, 'lider nunca sai pela frente');
});

test('camera (1.1.3): com o pelotao espalhado o lider continua na tela e o ultimo e que sai', () => {
  const cam = new ChaseCamera(16 / 9);
  const cars = fakeCars([[0, 900], [1, 880], [2, 600], [3, 420]]); // dois na frente, dois muito atras
  settle(cam, cars);
  const o = { nx: 0, ny: 0, d: 0 };
  cam.project(cars[0].x, CAMERA.carY, cars[0].z, o);
  assert.ok(o.d > 0 && o.ny <= CAMERA.topNy + 0.05 && o.ny > -1, 'lider na tela: ny=' + o.ny);
  assert.equal(cam.isCut(cars[0].x, cars[0].z), false);
  assert.equal(cam.isCut(cars[1].x, cars[1].z), false, 'o segundo, perto do lider, tambem aparece');
  assert.equal(cam.isCut(cars[3].x, cars[3].z), true, 'o ultimo, muito atras, sai do quadro');
});

test('camera (1.1.3): pelotao junto = camera baixa; espalhado = sobe e inclina; rapido = abre o campo de visao', () => {
  const cam = new ChaseCamera(16 / 9);
  const close = fakeCars([[0, 300], [1, 297]]);
  settle(cam, close);
  const p0 = cam.pitch, f0 = cam.fov;
  assert.ok(Math.abs(p0 - CAMERA.pitch - cam.tilt) < 1e-6, 'baixa'); // 1.1.4: mais a inclinacao do declive a frente
  settle(cam, fakeCars([[0, 300], [1, 240]]));
  assert.ok(cam.pitch > p0 + 0.003 && cam.H > CAMERA.hMin, 'inclina com o zoom: ' + cam.pitch); // 1.2.2: teto 52 e pitchMax 30, a inclinacao sobe devagar
  for (const c of close) c.speed = 60;
  settle(cam, close);
  assert.ok(cam.fov > f0 + 3, 'campo de visao abre: ' + cam.fov);
});

test('camera: carros escondidos na vegetacao alta (milharal) = camera sobe e inclina com suavidade e volta ao sair', async () => {
  const farm = (await import('../sim/tracks/farm.js')).default;
  const { buildScenery } = await import('../sim/scenery.js');
  const { tallCover } = await import('../sim/farm.js');
  const zt = buildTrack(farm);
  buildScenery(zt); // gera as lavouras (track.fields)
  const L = zt.length, c = farm.farm.cornfield, cam = new ChaseCamera(16 / 9);
  const at = (s) => [0, 1].map((id) => { const p = zt.pointAt(s - id * 3); return { id, x: p.x, z: p.z, progress: s - id * 3, near: { s: zt.wrapS(s - id * 3) } }; });
  const mid = ((c.from + c.to) / 2) * L, out = (c.from - 0.08) * L;
  assert.equal(tallCover(zt, at(mid)[0].x, at(mid)[0].z), 1, 'o meio do milharal esconde');
  const run = (s0, s1, secs) => { let maxDH = 0, h0 = cam.H; for (let t = 0; t < secs; t += 1 / 60) { cam.computeTarget(at(s0 + (s1 - s0) * t / secs), zt, null, 1 / 60); cam.update(1 / 60); maxDH = Math.max(maxDH, Math.abs(cam.H - h0)); h0 = cam.H; } return maxDH; };
  cam.computeTarget(at(out - 60), zt); cam.snap();
  run(out - 60, out, 3);
  assert.equal(tallCover(zt, at(out)[0].x, at(out)[0].z), 0, 'antes do milharal: aberto');
  const h0 = cam.H, p0 = cam.pitch;
  const jump = run(out, mid, 8);
  assert.ok(cam.H > Math.max(h0, 20), 'no milho sobe: ' + cam.H);
  assert.ok(cam.pitch > p0 + 5 * Math.PI / 180, 'no milho inclina: ' + cam.pitch);
  assert.ok(jump < 0.5, 'sem tranco na altura: ' + jump);
  run(mid, (c.to + 0.08) * L, 10);
  assert.ok(cam.pitch < p0 + 2 * Math.PI / 180, 'saiu do milho: volta a inclinacao normal ' + cam.pitch);
});

test('camera: destrutivel a frente fora do quadro entra no quadro e o lider continua na tela', () => {
  const cam = new ChaseCamera(16 / 9), cars = fakeCars([[0, 300], [1, 296]]);
  settle(cam, cars);
  const p = track.pointAt(380), side = Math.sign(p.nx) || 1, o = { nx: 0, ny: 0, d: 0 };
  let poi = null;
  for (const k of [60, 80, 100, 120, 140]) { // o primeiro ponto ao lado que esta fora do quadro
    const q = { x: p.x + p.nx * k * side, y: 3, z: p.z + p.nz * k * side };
    cam.project(q.x, q.y, q.z, o);
    if (Math.abs(o.nx) > CAMERA.poiNx) { poi = q; break; }
  }
  assert.ok(poi, 'nao achou ponto fora do quadro');
  cam.poi = poi;
  let maxTurn = 0, y0 = cam.yaw;
  for (let t = 0; t < 4; t += 1 / 60) { cam.computeTarget(cars, track, null, 1 / 60); cam.update(1 / 60); maxTurn = Math.max(maxTurn, Math.abs(cam.yaw - y0)); y0 = cam.yaw; }
  cam.project(poi.x, poi.y, poi.z, o);
  const pin = Math.abs(o.nx) <= 1 && o.d > 0;
  cam.project(cars[0].x, CAMERA.carY, cars[0].z, o);
  assert.ok(Math.abs(o.nx) < CAMERA.raceSideNx + 0.05 && o.ny < CAMERA.topNy + 0.05 && o.ny > -1, 'o lider saiu do quadro');
  assert.ok(pin && cam.pw > 0.9, 'o destrutivel nao entrou no quadro');
  assert.ok(maxTurn < CAMERA.yawRate / 60 + 1e-6, 'giro sem tranco');
  cam.poi = null;
  for (let t = 0; t < 4; t += 1 / 60) { cam.computeTarget(cars, track, null, 1 / 60); cam.update(1 / 60); }
  assert.ok(cam.pw < 0.01, 'sem destrutivel o ajuste sai');
});

test('camera: zoom out acompanha o retardatario e respeita o limite', () => {
  const cam = new ChaseCamera(16 / 9);
  settle(cam, fakeCars([[0, 300], [1, 296]]));
  const hClose = cam.H;
  assert.equal(hClose, CAMERA.hMin);
  settle(cam, fakeCars([[0, 300], [1, 245]]));
  assert.ok(cam.H > hClose && cam.H < CAMERA.hMax, 'zoom out: ' + cam.H);
  settle(cam, fakeCars([[0, 300], [1, 150]]));
  assert.ok(cam.H <= CAMERA.hMax + 1e-9, 'limite: ' + cam.H); // 1.1.3: longe demais o ultimo sai do quadro e a camera fica com o lider
});

test('camera: retardatario alem do limite e cortado por tras', () => {
  const cam = new ChaseCamera(16 / 9);
  const cars = fakeCars([[0, 300], [1, 120]]);
  settle(cam, cars);
  assert.equal(cam.isCut(cars[1].x, cars[1].z), true, 'ficou para tras');
  assert.equal(cam.isCut(cars[0].x, cars[0].z), false);
  assert.ok(cam.edgeRatio(cars[1].x, cars[1].z) > 1);
});

// 1.1.4: carros andando pela pista (velocidade em u/s por carro) e medida do tranco da camera de render (mudanca de velocidade por quadro)
function drive(cam, cars, speeds, seconds, each) {
  const p = { x: cam.vx, y: cam.vy, z: cam.vz }, st = { acc: 0, out: 0 };
  let v = null;
  for (let t = 0; t < seconds; t += 1 / 60) {
    cars.forEach((c, i) => {
      const sp = typeof speeds[i] === 'function' ? speeds[i](t) : speeds[i];
      c.progress += sp / 60;
      const q = track.pointAt(c.progress);
      c.x = q.x; c.z = q.z; c.vx = q.tx * sp; c.vz = q.tz * sp; c.speed = sp; c.near = { s: track.wrapS(c.progress) };
    });
    each?.(t, cars);
    cam.computeTarget(cars.filter((c) => !c.gone), track, null, 1 / 60);
    cam.update(1 / 60);
    const nv = { x: cam.vx - p.x, y: cam.vy - p.y, z: cam.vz - p.z };
    if (v) st.acc = Math.max(st.acc, Math.hypot(nv.x - v.x, nv.y - v.y, nv.z - v.z));
    v = nv; p.x = cam.vx; p.y = cam.vy; p.z = cam.vz;
    const lead = cars.filter((c) => !c.gone).reduce((a, c) => (c.progress > a.progress ? c : a));
    const o = cam.projectView(lead.x, CAMERA.carY, lead.z);
    if (o.d <= 0.1 || Math.abs(o.nx) > 1 || o.ny > 1 || o.ny < -1) st.out++;
  }
  return st;
}

test('camera (1.1.4): retardatario saindo do enquadramento nao da tranco e o lider fica na tela', () => {
  const cam = new ChaseCamera(16 / 9);
  const cars = fakeCars([[0, 300], [1, 296], [2, 292]]);
  settle(cam, cars, 2);
  const st = drive(cam, cars, [45, 45, 25], 6); // o terceiro fica para tras ate sair do quadro
  assert.ok(cam.frameSet && !cam.frameSet.has(cars[2]), 'o retardatario saiu do enquadramento');
  assert.equal(st.out, 0, 'lider sempre na tela');
  assert.ok(st.acc < 0.35, 'tranco maximo ' + st.acc.toFixed(2));
});

test('camera (1.2.5): vira para a curva antes de ela chegar e poe o ultimo na base, com todos na tela', () => {
  // a curva mais fechada da pista
  let at = 0, best = 0;
  for (let s = 0; s < track.length; s += 10) { const a = track.pointAt(s), b = track.pointAt(s + 40), t = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz)); if (t > best) { best = t; at = s; } }
  const a = track.pointAt(at), b = track.pointAt(at + 40), turn = Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz);
  const cam = new ChaseCamera(16 / 9), cars = fakeCars([[0, at - 15], [1, at - 25], [2, at - 32]]), o = { nx: 0, ny: 0, d: 0 };
  settle(cam, cars, 3);
  const p = track.pointAt(at - 32), yawed = Math.atan2(Math.sin(cam.yaw - Math.atan2(p.tz, p.tx)), Math.cos(cam.yaw - Math.atan2(p.tz, p.tx)));
  assert.ok(yawed * Math.sign(turn) > 0.12, 'ja virou para o lado da curva: ' + yawed.toFixed(2) + ' de ' + turn.toFixed(2));
  for (const c of cars) { cam.project(c.x, CAMERA.carY, c.z, o); assert.ok(o.d > 0 && Math.abs(o.nx) < 0.9 && Math.abs(o.ny) < 0.95, 'carro ' + c.id + ' na tela'); }
  assert.ok(Math.abs(o.ny - CAMERA.leaderNy) < 0.15, 'ultimo na base: ' + o.ny);
});

test('camera (1.2.5): lider dispara com nitro = camera sobe, inclina e continua mostrando os dois', () => {
  const cam = new ChaseCamera(16 / 9), cars = fakeCars([[0, 300], [1, 294]]), o = { nx: 0, ny: 0, d: 0 };
  settle(cam, cars, 2);
  const h = cam.H, pt = cam.pitch;
  const st = drive(cam, cars, [62, 42], 3.2); // abre ~64 u: ainda dentro de spreadMax
  assert.equal(st.out, 0, 'lider sempre na tela');
  assert.ok(cam.H > h + 8 && cam.pitch > pt + 0.03, 'subiu e olha mais de cima: ' + cam.H);
  cam.projectView(cars[1].x, CAMERA.carY, cars[1].z, o);
  assert.ok(o.d > 0 && o.ny > -1 && Math.abs(o.nx) < 1, 'o de tras continua na tela: ' + o.ny);
  assert.ok(st.acc < 0.35, 'sem tranco: ' + st.acc);
});

test('camera (1.1.4): troca de lider, morte e renascer sem salto', () => {
  const cam = new ChaseCamera(16 / 9);
  const cars = fakeCars([[0, 300], [1, 299], [2, 290]]);
  settle(cam, cars, 2);
  // os dois da frente trocam de posicao toda hora; no meio, o terceiro some (morreu) e volta 40 u atras (renasceu)
  const st = drive(cam, cars, [(t) => 45 + 8 * Math.sin(t * 3), (t) => 45 - 8 * Math.sin(t * 3), 45], 6, (t, cs) => {
    if (t > 2 && t < 2.02) cs[2].gone = true;
    if (t > 3.5 && t < 3.52) { cs[2].gone = false; cs[2].progress -= 40; }
  });
  assert.equal(st.out, 0, 'lider sempre na tela');
  assert.ok(st.acc < 0.5, 'tranco maximo ' + st.acc.toFixed(2));
});

test('camera (1.1.4): curva fechada — o lider nunca escapa pela lateral e o giro tem teto', () => {
  const cam = new ChaseCamera(16 / 9);
  const cars = fakeCars([[0, 50], [1, 40]]);
  settle(cam, cars, 1);
  let yaw = cam.yaw, rate = 0;
  const st = drive(cam, cars, [50, 46], track.length / 48, () => {
    rate = Math.max(rate, Math.abs(Math.atan2(Math.sin(cam.yaw - yaw), Math.cos(cam.yaw - yaw))) * 60);
    yaw = cam.yaw;
  });
  assert.equal(st.out, 0, 'lider sempre na tela numa volta inteira');
  assert.ok(rate <= CAMERA.yawRate * 2 + 1e-6, 'giro ' + rate.toFixed(2) + ' rad/s');
});

test('camera (1.1.4): carro no ar nao derruba a camera e o salto continua na tela', () => {
  const cam = new ChaseCamera(16 / 9);
  const [c] = fakeCars([[0, 300]]);
  c.air = true; c.y = 20; // salto alto sobre chao baixo (canion): a camera nao mergulha
  assert.ok(cam.camGround(c, track) >= c.y - CAMERA.airDrop - 1e-9);
  c.air = false; c.y = 0;
  const cars = [c, ...fakeCars([[1, 294]])];
  settle(cam, cars, 2);
  const st = drive(cam, cars, [45, 45], 3, (t, cs) => { // pulo de 1,4 s (parabola de 12 u)
    const u = Math.min(1, Math.max(0, (t - 0.5) / 1.4));
    cs[0].y = 48 * u * (1 - u); cs[0].air = u > 0 && u < 1;
  });
  assert.equal(st.out, 0, 'lider no ar sempre na tela');
  assert.ok(st.acc < 0.35, 'tranco maximo ' + st.acc.toFixed(2));
});

test('camera (1.1.4): reagrupamento — regras pulam na hora, a imagem desliza', () => {
  const cam = new ChaseCamera(16 / 9);
  const cars = fakeCars([[0, 300], [1, 296]]);
  settle(cam, cars, 2);
  const old = { x: cam.vx, z: cam.vz };
  const ahead = fakeCars([[0, 420], [1, 416]]);
  cam.computeTarget(ahead, track);
  cam.snap();
  assert.ok(Math.hypot(cam.vx - old.x, cam.vz - old.z) < 0.5, 'a imagem comeca de onde estava');
  const want = { x: cam.x, z: cam.z };
  for (let i = 0; i < 150; i++) { cam.computeTarget(ahead, track); cam.update(1 / 60); }
  assert.ok(Math.hypot(cam.vx - cam.x, cam.vz - cam.z) < 0.5, 'e chega na pose nova');
  assert.ok(Math.hypot(want.x - cam.x, want.z - cam.z) < 1, 'regras ja estavam na pose nova');
});

test('partida: carencia de 1 s depois do GO sem corte', () => {
  const game = new Game(players(2), { track, cup: 'fast' });
  game.state = 'RACING';
  for (const c of game.cars) { c.locked = false; c.state = 'run'; }
  game.time = 0;
  // joga o carro 1 muito para tras
  const far = track.pointAt(game.cars[0].progress - 200);
  game.cars[1].x = far.x; game.cars[1].z = far.z;
  game.cars[1].progress -= 200;
  game.step(DT);
  assert.equal(game.cars[1].alive, true, 'dentro da carencia');
  game.time = 1.5;
  for (let t = 0; t < 4.2 && game.cars[1].alive; t += DT) game.step(DT);
  assert.equal(game.cars[1].alive, false, 'depois da carencia e dos 4 s de aviso e cortado');
  assert.equal(game.cars[0].alive, true, 'quem lidera nao e cortado');
});

test('partida: 8 bots — uma unica rodada termina por vez e todos renascem juntos', () => {
  const game = new Game(players(8), { track, cup: 'war', seed: 2 }); // 1.5.0: com a direcao nova, na semente 4 os 2 ultimos bots duelam ate o fim do tempo
  let roundEnds = 0, countdownStarts = 0;
  const alivePerCountdown = [];
  runBots(game, 240, (g) => {
    for (const e of g.drainEvents()) {
      if (e.type === 'roundEnd') {
        roundEnds++;
        assert.equal(g.aliveCars().length <= 1, true, 'so termina com no maximo 1 vivo');
      }
      if (e.type === 'countdown' && e.n === RULES.countdown) {
        countdownStarts++;
        alivePerCountdown.push(g.aliveCars().length);
      }
    }
  });
  assert.ok(roundEnds >= 1, 'pelo menos uma rodada terminou em 4 min');
  for (const n of alivePerCountdown) assert.equal(n, 8, 'todos renascem ao mesmo tempo');
  for (const [, p] of game.points) assert.ok(p >= 0 && p <= RULES.maxPoints);
});

test('partida: sobrevivente e mostrado 0,5 s antes da nova contagem', () => {
  const game = new Game(players(3), { track, cup: 'fast', seed: 3 });
  let sawStand = false, standTime = 0;
  const dt = 1 / 60;
  const rng = makeRng(1);
  const brains = new Map(game.cars.map((c) => [c.id, makeBrain(rng, 0.9)]));
  for (let t = 0; t < 400 && !sawStand; t += dt) {
    for (const c of game.cars) if (c.alive) { const r = think(brains.get(c.id), c, game, dt); game.setInput(c.id, r.steer, false); }
    game.update(dt);
    if (game.state === 'LAST_STAND') sawStand = true;
    // forca uma eliminacao se ninguem morrer sozinho
    if (t > 20 && game.state === 'RACING') game.kill(game.aliveCars()[0], 'cut');
  }
  assert.ok(sawStand);
  while (game.state === 'LAST_STAND') { game.update(dt); standTime += dt; }
  assert.ok(Math.abs(standTime - (RULES.zoomIn + RULES.hold)) < 0.1, 'duracao ' + standTime);
  assert.equal(game.state, 'COUNTDOWN');
  assert.equal(game.aliveCars().length, 3);
});

test('partida: regra de fim por 20 pontos', () => {
  const game = new Game(players(2), { track, cup: 'fast', seed: 9 });
  game.points.set(0, 19);
  game.state = 'RACING';
  for (const c of game.cars) { c.locked = false; c.state = 'run'; }
  game.time = 5;
  game.kill(game.carById(1), 'cut');
  game.step(DT); // avalia fim de rodada
  assert.equal(game.state, 'LAST_STAND');
  for (let i = 0; i < 200; i++) game.update(1 / 60);
  assert.equal(game.state, 'MATCH_END');
  assert.equal(game.winner, 0);
  assert.equal(game.endReason, 'points');
});

test('partida: fim por 3 voltas vence quem tem mais pontos', () => {
  const game = new Game(players(2), { track, cup: 'fast', seed: 9 });
  game.state = 'RACING';
  for (const c of game.cars) { c.locked = false; c.state = 'run'; }
  game.time = 5;
  game.points.set(0, 4);
  game.points.set(1, 8);
  game.carById(0).progress = track.length * RULES.laps + 1; // 0 cruza primeiro
  game.step(DT);
  assert.equal(game.state, 'MATCH_END');
  assert.equal(game.endReason, 'laps');
  assert.equal(game.winner, 1, 'mais pontos vence, mesmo sem cruzar primeiro');
});

test('nao ha falso vencedor durante a contagem (fim so avaliado em RACING)', () => {
  const game = new Game(players(4), { track, cup: 'fast' });
  assert.equal(game.state, 'COUNTDOWN');
  for (const c of game.cars.slice(1)) c.alive = false; // corrida de estados
  for (let i = 0; i < 200; i++) game.step(DT);
  assert.notEqual(game.state, 'LAST_STAND');
});

test('nitro NAO da invulnerabilidade contra minas', () => {
  const game = new Game(players(2), { track, cup: 'fast' });
  game.state = 'RACING';
  for (const c of game.cars) { c.locked = false; c.state = 'run'; }
  const [a, b] = game.cars;
  a.item = 'nitro';
  game.items.use(a, game);
  assert.ok(a.boost > 0);
  game.items.mines.push({ x: a.x + 0.5, z: a.z, owner: b.id, age: 5 });
  game.items.update(DT, game);
  assert.equal(a.alive, false, 'carro em nitro foi destruido pela mina');
  assert.equal(a.state, 'wreck');
});

test('missil anda sempre em linha reta (nao persegue ninguem)', () => {
  const game = new Game(players(3), { track, cup: 'super' });
  game.state = 'RACING';
  game.time = 5;
  const [a, b] = game.cars;
  for (const c of game.cars) { c.locked = false; c.state = 'run'; }
  a.item = 'missile';
  game.items.use(a, game);
  const m = game.items.missiles[0];
  assert.ok(m && m.target === undefined, 'sem alvo');
  const h0 = m.h;
  b.x = m.x + 30; b.z = m.z + 60; // alvo fora da linha: o missil nao vira
  for (let i = 0; i < 60; i++) game.items.update(DT, game);
  assert.equal(game.items.missiles[0]?.h ?? h0, h0);
});

test('rastro do nitro: explode quem cruza (menos o dono)', () => {
  const game = new Game(players(3), { track, cup: 'super' });
  game.state = 'RACING';
  game.time = 5;
  for (const c of game.cars) { c.locked = false; c.state = 'run'; c.vx = c.vz = 0; }
  const [a, b, c] = game.cars;
  a.x = 0; a.z = 0; a.h = 0; a.boost = 2;
  b.x = 500; b.z = 500; c.x = -500; c.z = -500;
  for (let i = 0; i < 240; i++) { a.x += 0.3; game.items.update(DT, game); }
  assert.ok(game.items.trails.length > 3, 'deixou rastro');
  assert.equal(a.alive, true, 'dono imune');
  const t = game.items.trails[0];
  b.x = t.x; b.z = t.z;
  game.items.update(DT, game);
  assert.equal(b.alive, false);
  assert.equal(c.alive, true);
  assert.ok(game.events.some((e) => e.type === 'explode' && e.kind === 'trail'));
});

test('retardatario perto da borda de tras ganha velocidade; lider nao', () => {
  const game = new Game(players(3), { track, cup: 'fast' });
  game.state = 'RACING';
  game.time = 5;
  for (const c of game.cars) { c.locked = false; c.state = 'run'; }
  const [a, b, c] = game.cars;
  a.progress = 300; b.progress = 245;
  // posiciona b bem atras de a, no limite de baixo do quadro (c junto de a)
  const pa = track.pointAt(300), pb = track.pointAt(245), pc = track.pointAt(296);
  a.x = pa.x; a.z = pa.z; b.x = pb.x; b.z = pb.z; c.x = pc.x; c.z = pc.z; c.progress = 296;
  game.frameCamera(true);
  game.updateCatchup(1);
  assert.ok(b.catchup > 0.3, 'retardatario acelera: ' + b.catchup);
  assert.equal(a.catchup, 0);
});

test('bater na roda traseira desestabiliza (destab so na traseira)', () => {
  const mk = (circleIdx) => {
    const v = makeCar(0), hit = makeCar(1);
    for (const c of [v, hit]) { c.alive = true; c.state = 'run'; c.locked = false; }
    v.x = 0; v.z = 0; v.h = 0; v.vx = 25;
    // o outro bate de lado no circulo `circleIdx` do alvo
    const off = circleIdx === 2 ? -1.1 : 1.1;
    hit.x = off; hit.z = 1.6; hit.h = -Math.PI / 2; hit.vx = 25; hit.vz = -8;
    collideCars(v, hit, []);
    return v;
  };
  const rear = mk(2), front = mk(0);
  assert.ok(rear.destab > 0.2, 'destab: ' + rear.destab);
  assert.ok(front.destab === 0);
});

test('carro atingido gira de verdade e NAO volta sozinho a direcao original', () => {
  const car = makeCar(0);
  placeCar(car, track, 100, 0);
  car.state = 'run'; car.locked = false;
  const h0 = car.h;
  hitCar(car, 1, 1);
  for (let i = 0; i < 400 && car.state === 'stun'; i++) stepCar(car, track, DT, []);
  assert.equal(car.state, 'run');
  assert.ok(Math.abs(Math.atan2(Math.sin(car.h - h0), Math.cos(car.h - h0))) > 0.5 || Math.abs(car.h - h0) > 1, 'ficou virado para outro lado');
});

test('debug: corrida infinita nao acaba por voltas e mortos renascem', () => {
  const game = new Game(players(3), { track, cup: 'fast' });
  game.debug.infinite = true;
  game.state = 'RACING';
  game.time = 5;
  for (const c of game.cars) { c.locked = false; c.state = 'run'; }
  game.cars[0].progress = track.length * 3 + 5;
  game.explodeCar(game.cars[1], 'mine');
  game.explodeCar(game.cars[2], 'mine');
  for (let i = 0; i < 600; i++) game.step(DT);
  assert.equal(game.state, 'RACING');
  assert.ok(game.cars.every((c) => c.alive), 'todos renasceram');
});

test('whomp empurra os vizinhos e poupa o dono', () => {
  const game = new Game(players(2), { track, cup: 'fast' });
  game.state = 'RACING';
  for (const c of game.cars) { c.locked = false; c.state = 'run'; c.vx = c.vz = 0; }
  const [a, b] = game.cars;
  b.x = a.x + 5; b.z = a.z;
  a.item = 'whomp';
  game.items.use(a, game);
  for (let i = 0; i < 60; i++) game.items.update(DT, game);
  assert.ok(b.vx > 10, 'empurrado para longe');
  assert.equal(a.vx, 0, 'dono nao e afetado');
});

test('mina: dono nao dispara a propria mina logo apos soltar', () => {
  const game = new Game(players(2), { track, cup: 'super' });
  game.state = 'RACING';
  for (const c of game.cars) { c.locked = false; c.state = 'run'; }
  const a = game.cars[0];
  a.item = 'mine';
  game.items.use(a, game);
  game.items.update(DT, game);
  assert.equal(game.items.mines.length, 1);
  assert.equal(a.alive, true);
  hitCar(a); // sanidade da funcao
  assert.equal(a.state, 'stun');
});

test('copas: Fast sem caixas, War com mais caixas que Super', () => {
  const n = (cup) => new Game(players(2), { track, cup }).items.boxes.length;
  assert.equal(n('fast'), 0);
  assert.ok(n('war') > n('super') && n('super') > 0);
});

const fwdSpeed = (c) => c.vx * Math.cos(c.h) + c.vz * Math.sin(c.h);
const cruising = (v) => { const c = makeCar(0); placeCar(c, track, 60, 0); c.locked = false; stepCar(c, track, DT, []); c.vx = Math.cos(c.h) * v; c.vz = Math.sin(c.h) * v; return c; };
const braked = (c, secs) => { for (let i = 0; i < secs * 120; i++) stepCar(c, track, DT, []); return fwdSpeed(c); };

test('duas setas: freiam na hora em qualquer velocidade, ate com nitro, e seguradas dao re em linha reta', () => {
  for (const v of [15, 43, 70]) for (const boost of [0, 5]) for (const pad of [false, true]) {
    const car = cruising(v), h0 = car.h, tag = `${v} u/s nitro ${boost} celular ${pad}`;
    car.boost = boost; car.revIn = true; car.revPad = pad; car.steer = pad ? 1 : 0; // o celular segue mandando a ultima seta tocada
    const v1 = braked(car, 0.5);
    assert.ok(v1 < v - 8, `${tag}: em 0,5 s so caiu para ${v1.toFixed(1)}`);
    if (pad) assert.ok(Math.abs(car.w) < 0.3, `${tag}: freia sem virar, giro ${car.w.toFixed(2)}`);
    let low = 0, h = car.h;
    for (let k = 0; k < 35 && low > -8; k++) low = Math.min(low, braked(car, 0.1));
    assert.ok(low <= -8, `${tag}: nao entrou em re, ${low.toFixed(1)}`);
    assert.ok(Math.abs(car.h - h) < 0.3 && Math.abs(car.h - h0) < 0.6, tag + ': re torta');
  }
});

test('duas setas: trocar rapido de seta com os dedos cruzados nao da tranco', () => {
  for (const v of [5, 43]) {
    const car = cruising(v), free = cruising(v);
    for (const c of [car, free]) { c.steer = -1; c.revPad = true; braked(c, 0.1); c.steer = 1; }
    car.revIn = true; braked(car, 0.08); braked(free, 0.08); car.revIn = false;
    const loss = free.speed - car.speed;
    assert.ok(loss < 5, `perdeu ${loss.toFixed(1)} u/s a ${v}`);
    assert.ok(Math.abs(car.w - free.w) < 1.5, `a curva mudou: ${car.w.toFixed(2)} x ${free.w.toFixed(2)}`);
    assert.ok(fwdSpeed(car) > 0);
  }
});

test('duas setas: nos 3 s da largada o carro freia mas nao anda de re', () => {
  const car = cruising(43);
  car.revIn = true; car.noRev = 3;
  for (let i = 0; i < 360; i++) { stepCar(car, track, DT, []); assert.ok(fwdSpeed(car) > -0.3, 're na largada: ' + fwdSpeed(car)); }
  assert.ok(car.speed < 1);
});

test('whomp: forca cai exponencialmente com a distancia e some fora do alcance', () => {
  assert.ok(whompFactor(2) > whompFactor(5) && whompFactor(5) > whompFactor(10));
  assert.ok(Math.abs(whompFactor(2) / whompFactor(5) - Math.exp(3 / WHOMP.lambda)) < 1e-9);
  assert.equal(whompFactor(WHOMP.radius + 1), 0);
  assert.ok(WHOMP.push * whompFactor(2) > 100, 'colado e forte');
  assert.ok(WHOMP.push * whompFactor(WHOMP.radius * 0.95) < 12, 'na borda do alcance quase nao empurra');
  assert.ok(WHOMP.radius >= 28, 'alcance grande');
});

test('whomp: carro colado e jogado longe e sai do chao; o de longe quase nao sente', () => {
  const game = new Game(players(3), { track, cup: 'fast' });
  game.state = 'RACING';
  for (const c of game.cars) { c.locked = false; c.state = 'run'; c.vx = c.vz = 0; }
  const [a, near, far] = game.cars;
  const p = track.pointAt(60);
  a.x = p.x; a.z = p.z;
  near.x = p.x + p.nx * 2.2; near.z = p.z + p.nz * 2.2;
  far.x = p.x - p.nx * (WHOMP.radius + 4); far.z = p.z - p.nz * (WHOMP.radius + 4);
  a.item = 'whomp';
  game.items.use(a, game);
  let maxY = 0;
  for (let i = 0; i < 90; i++) { game.items.update(DT, game); maxY = Math.max(maxY, near.y); }
  assert.ok(Math.hypot(near.vx, near.vz) > 30, 'colado voa: ' + Math.hypot(near.vx, near.vz));
  assert.ok(near.vy > 3 || maxY > 0.05, 'sai do chao');
  assert.ok(Math.hypot(far.vx, far.vz) < 5, 'longe nao sente');
  assert.equal(a.vx, 0);
});

test('mina e missil explodem o carro, que fica na pista como carcaca ate o respawn', () => {
  const game = new Game(players(3), { track, cup: 'fast' });
  game.state = 'RACING';
  game.time = 5;
  for (const c of game.cars) { c.locked = false; c.state = 'run'; }
  const [a, b] = game.cars;
  game.items.mines.push({ x: b.x, z: b.z, owner: a.id, age: 3 });
  game.items.update(DT, game);
  assert.equal(b.alive, false);
  assert.equal(b.state, 'wreck');
  assert.equal(b.hidden, false, 'carcaca continua visivel');
  const x0 = b.x;
  for (let i = 0; i < 600; i++) { stepCar(b, track, DT, []); }
  assert.ok(Math.abs(b.speed) < 1, 'carcaca para por atrito');
  assert.ok(Math.abs(b.x - x0) < 60);
  // outro carro bate na carcaca: colide
  const c = game.cars[2];
  const f = { x: Math.cos(b.h), z: Math.sin(b.h) };
  c.x = b.x - f.x * 6; c.z = b.z - f.z * 6; c.h = b.h; c.vx = f.x * 20; c.vz = f.z * 20;
  let bumped = false;
  for (let i = 0; i < 120; i++) { const ev = []; collideCars(c, b, ev); if (ev.length) bumped = true; stepCar(c, track, DT, ev); stepCar(b, track, DT, ev); }
  assert.ok(bumped, 'colidiu com a carcaca');
  // novo spawn remove a carcaca
  game.endRound();
  for (let i = 0; i < 150; i++) game.update(1 / 60);
  assert.equal(game.state, 'COUNTDOWN');
  assert.equal(b.alive, true);
  assert.notEqual(b.state, 'wreck');
});

test('terra aberta: sair da estrada e permitido, mas longe demais explode', () => {
  const game = new Game(players(2), { track, cup: 'fast' });
  game.state = 'RACING';
  game.time = 0.2; // dentro da carencia: sem corte de camera
  for (const c of game.cars) { c.locked = false; c.state = 'run'; }
  const a = game.cars[0];
  const edge = track.halfWidth + track.verge;
  // acha um trecho de terra onde afastar 40 u da estrada nao encosta em outro pedaco da pista
  const probe = track.newNear();
  let land = -1, sg = 1;
  for (let s = 400; s < track.length - 300 && land < 0; s += 25) {
    const q = track.pointAt(s);
    if (track.BRIDGE[q.idx]) continue;
    for (const cand of [1, -1]) {
      track.nearest(q.x + q.nx * (edge + 40) * cand, q.z + q.nz * (edge + 40) * cand, -1, probe);
      if (Math.abs(probe.d) > edge + 36) { land = s; sg = cand; break; }
    }
  }
  assert.ok(land > 0, 'trecho encontrado');
  const p = track.pointAt(land);
  placeCar(a, track, land, 0);
  a.locked = false; a.state = 'run';
  relocate(a, track, p.x + p.nx * (edge + 6) * sg, p.z + p.nz * (edge + 6) * sg); a.vx = a.vz = 0;
  game.frameCamera(true);
  game.step(DT);
  assert.equal(a.alive, true, 'perto da estrada: ainda vivo');
  assert.ok(game.offroadRatio(a) > 0 && game.offroadRatio(a) < 1);
  relocate(a, track, p.x + p.nx * (edge + 40) * sg, p.z + p.nz * (edge + 40) * sg); a.vx = a.vz = 0;
  game.frameCamera(true);
  game.step(DT);
  assert.equal(a.alive, true, 'fora da pista: contagem, nao explode na hora');
  assert.ok(a.offT > 0, 'contagem de 6 a 1 correndo');
  assert.equal(RULES.offWarn, 6); assert.equal(RULES.cutWarn, 3, 'fora da tela da TV continua em 3 s');
  for (let t = 0; t < 5.8; t += DT) { a.vx = 1; a.vz = 2; game.step(DT); }
  assert.equal(a.alive, true, 'ainda da tempo de voltar aos 5,8 s');
  for (let t = 0; t < 0.4 && a.alive; t += DT) { a.vx = a.vz = 0; game.step(DT); }
  assert.equal(a.alive, false, 'fora da pista por 6 s: explode');
  assert.equal(a.state, 'wreck');
});

test('cenario solido: bater numa arvore tira a velocidade do carro, sem atravessar', () => {
  const game = new Game(players(2), { track, cup: 'fast' });
  const sc = game.track.scenery;
  const tree = sc.trees.find((t) => sc.query(t.x, t.z, 14).filter((o) => Math.hypot(o.x - t.x, o.z - t.z) < 14).length === 1);
  assert.ok(tree, 'arvore isolada');
  const car = game.cars[0];
  placeCar(car, track, 100, 0);
  car.locked = false; car.state = 'run';
  car.h = 0; relocate(car, track, tree.x - 7, tree.z); car.vx = 25; car.vz = 0;
  let minx = Infinity, minv = Infinity;
  for (let i = 0; i < 120; i++) {
    stepCar(car, track, DT, []);
    minx = Math.min(minx, Math.hypot(car.x - tree.x, car.z - tree.z));
    minv = Math.min(minv, car.vx);
  }
  assert.ok(minx >= tree.r + CAR.circleR - 0.8, 'nao atravessou o tronco: ' + minx);
  assert.ok(minv < 10, 'perdeu velocidade: ' + minv);
});

// ---------------------------------------------------------------- relevo, corpo rigido, carcacas e pneus
const GND = { y: 0, nx: 0, ny: 1, nz: 0 };
const groundY = (c) => track.groundAt(c.x, c.z, c.near ? c.near.idx : -1, GND).y;

function runnerAt(s, d = 0, speed = 34) {
  const car = makeCar(0);
  placeCar(car, track, s, d);
  car.locked = false; car.state = 'run';
  car.vx = Math.cos(car.h) * speed; car.vz = Math.sin(car.h) * speed;
  return car;
}

test('pista: tem rampas de salto, curvas fechadas e area alta sem cerca', () => {
  assert.ok(track.length > 2200, 'pista maior: ' + track.length);
  assert.ok(track.minRadius() < 26, 'curvas fechadas: raio ' + track.minRadius());
  assert.ok(track.minRadius() > 16, 'ainda dirigivel: raio ' + track.minRadius());
  const L = track.length;
  assert.ok(track.elevAt(0.37 * L - 1) > 3, 'topo da rampa de salto 1');
  assert.ok(track.elevAt(0.64 * L - 1) > 3, 'topo da rampa de salto 2');
  assert.ok(track.elevAt(0.8 * L) > 8, 'plateau alto');
  assert.equal(track.RAILS[Math.floor(0.8 * L)], 0, 'plateau sem guardrail');
  assert.equal(track.RAILS[Math.floor(0.5 * L)], 1, 'resto da pista com cerca');
  const p = track.pointAt(0.8 * L), edge = track.halfWidth + track.verge;
  assert.ok(track.groundAt(p.x, p.z, -1, { y: 0 }).y > 8, 'chao no plateau');
  assert.equal(track.groundAt(p.x + p.nx * (edge + 3), p.z + p.nz * (edge + 3), -1, { y: 0 }).y, 0, 'fora da borda o chao e o terreno');
});

test('rampa de salto: o carro decola de verdade, voa e pousa sem entrar no chao', () => {
  const car = runnerAt(0.36 * track.length);
  let maxY = 0, air = 0, under = 0;
  const events = [];
  for (let i = 0; i < 480; i++) {
    stepCar(car, track, DT, events);
    maxY = Math.max(maxY, car.y);
    if (car.air) air++;
    if (car.y < groundY(car) - 0.02) under++;
  }
  assert.ok(maxY > track.elevAt(0.37 * track.length) + 0.8, 'passou da altura do labio (salto): ' + maxY);
  assert.ok(air > 30, 'ficou no ar: ' + air);
  assert.equal(under, 0, 'nunca abaixo do chao');
  assert.equal(car.state, 'run');
  assert.ok(Math.abs(car.y - groundY(car)) < 0.05, 'pousou');
  assert.ok(events.some((e) => e.type === 'land'));
  assert.ok(!events.some((e) => e.crash), 'pouso de rampa nao capota');
});

test('rampa de salto: nao capota nem em velocidade acima da de cruzeiro', () => {
  for (const sp of [42, 50, 55]) {
    const car = runnerAt(0.36 * track.length);
    car.vx *= sp / 42; car.vz *= sp / 42;
    for (let i = 0; i < 480; i++) {
      stepCar(car, track, DT, []);
      assert.notEqual(car.state, 'stun', `capotou a ${sp} u/s no passo ${i}`);
    }
  }
});

test('area alta sem guardrail: da para cair; pouso brusco nao vira o carro, que fica sobre o chao', () => {
  const s = 0.8 * track.length;
  const car = runnerAt(s, 0, 10);
  const p = track.pointAt(s);
  car.vx = p.nx * 40 + p.tx * 10; car.vz = p.nz * 40 + p.tz * 10; // para fora da borda (40: com a aderencia atual, 30 nao alcanca a borda)
  car.h = Math.atan2(p.nz, p.nx); // de frente para a borda
  let maxY = 0, under = 0, crashed = false, tilt = 0;
  const events = [];
  for (let i = 0; i < 1200; i++) {
    stepCar(car, track, DT, events);
    maxY = Math.max(maxY, car.y);
    tilt = Math.max(tilt, Math.abs(car.roll), Math.abs(car.pitch)); assert.equal(car.state, 'run');
    if (car.y < groundY(car) - 0.05) under++;
    if (events.some((e) => e.crash)) crashed = true;
  }
  assert.ok(maxY > 8, 'comecou la em cima');
  assert.ok(car.y < 3, 'caiu da area alta: y=' + car.y);
  assert.equal(under, 0, 'nunca atravessou o chao');
  assert.ok(crashed, 'queda grande: pouso violento');
  assert.ok(tilt < 0.7, 'nunca vira: inclinou ' + tilt);
});

test('falesia: carro no chao nao "sobe" a lateral do plateau (bate e fica de fora)', () => {
  const s = 0.8 * track.length, edge = track.halfWidth + track.verge;
  const p = track.pointAt(s);
  const car = runnerAt(s, 0, 0);
  placeCar(car, track, s, edge + 6); car.locked = false; car.state = 'run'; car.y = 0;
  car.vx = -p.nx * 25; car.vz = -p.nz * 25; car.h = Math.atan2(-p.nz, -p.nx);
  for (let i = 0; i < 360; i++) stepCar(car, track, DT, []);
  assert.ok(car.y < 0.3, 'continua no chao: ' + car.y);
  assert.ok(Math.abs(car.near.d) >= edge + CAR.circleR - 1.2, 'ficou do lado de fora: ' + car.near.d);
});

test('carros em alturas diferentes (plateau x chao) nao colidem', () => {
  const a = makeCar(0), b = makeCar(1);
  placeCar(a, track, 300, 0); placeCar(b, track, 300, 0);
  a.locked = b.locked = false; a.state = b.state = 'run';
  a.y = 9; b.y = 0;
  const ev = [];
  collideCars(a, b, ev);
  assert.equal(ev.length, 0);
  assert.equal(a.vx, 0);
});

test('invariante: nenhum carro vivo atravessa o chao numa partida de bots (rampas e plateau incluidos)', () => {
  const game = new Game(players(8), { track, cup: 'war', seed: 3 });
  game.debug.infinite = true;
  let under = 0, air = 0;
  runBots(game, 100, () => {
    for (const c of game.cars) {
      if (c.state === 'dead' || c.state === 'falling') continue;
      if (c.state === 'wreck') { if (c.y < groundY(c) - 0.8) under++; continue; } // carcaca apoia o casco (sem pneus) ~0,5 acima da origem
      if (c.air) air++;
      if (c.y < groundY(c) - 0.35) under++;
    }
  });
  assert.equal(under, 0, 'frames abaixo do chao');
  assert.ok(air > 0, 'houve voo');
});

test('bots completam uma volta na pista nova (sem ficar presos)', () => {
  const game = new Game(players(8), { track, cup: 'fast', seed: 5 });
  game.debug.infinite = true; game.debug.noCut = true;
  let best = 0;
  runBots(game, 150, () => { for (const c of game.cars) if (c.alive) best = Math.max(best, c.progress); });
  assert.ok(best > track.length * 0.98, 'volta completa: ' + (best / track.length).toFixed(2));
});

function raceStart(n = 3) {
  const game = new Game(players(n), { track, cup: 'fast', seed: 11 });
  game.state = 'RACING'; game.time = 5; game.debug.noCut = true;
  for (const c of game.cars) { c.locked = false; c.state = 'run'; }
  return game;
}

test('explosao: a carcaca mantem a velocidade (nao zera); pneus saem como corpos fisicos', () => {
  const game = raceStart(3);
  const [a, b, c] = game.cars;
  const p = track.pointAt(0.55 * track.length); // reta de terra aberta
  relocate(a, track, p.x, p.z); a.h = Math.atan2(p.tz, p.tx);
  a.vx = Math.cos(a.h) * 34; a.vz = Math.sin(a.h) * 34; a.y = groundY(a);
  relocate(b, track, p.x + p.nx * 40, p.z + p.nz * 40); relocate(c, track, p.x - p.nx * 40, p.z - p.nz * 40);
  for (let i = 0; i < 10; i++) game.step(DT);
  const v0 = a.speed;
  game.explodeCar(a, 'mine', -1, a.x - Math.cos(a.h) * 2, a.z - Math.sin(a.h) * 2); // explosao logo atras
  assert.equal(a.state, 'wreck');
  assert.ok(Math.hypot(a.vx, a.vz) > v0 * 0.9, 'continua com a velocidade: ' + Math.hypot(a.vx, a.vz));
  assert.equal(game.wheels.length, 4, 'quatro pneus soltos');
  assert.ok(Math.hypot(a.ox, a.oz, a.w) > 1, 'o giro nasceu do impulso fora do centro');
  let under = 0;
  for (let i = 0; i < 120 * 20; i++) {
    game.step(DT);
    if (a.y < groundY(a) - 0.05) under++;
    for (const w of game.wheels) if (!w.dead && w.y < track.groundAt(w.x, w.z, -1, GND).y + 0.1) under++;
  }
  assert.equal(under, 0, 'carcaca e pneus nunca abaixo do chao');
  assert.ok(a.asleep && a.speed < 0.2, 'carcaca parada');
  assert.ok(game.wheels.every((w) => w.dead || w.asleep || Math.hypot(w.v[0], w.v[2]) < 6), 'pneus rolaram e quase pararam');
  assert.ok(game.wheels.some((w) => Math.hypot(w.x - a.x, w.z - a.z) > 4), 'pneus foram para longe da carcaca');
});

test('pneu solto tem colisao: bate num carro e volta', () => {
  const game = raceStart(2);
  const [a, b] = game.cars;
  const p = track.pointAt(0.55 * track.length);
  relocate(a, track, p.x, p.z); a.h = Math.atan2(p.tz, p.tx); a.vx = a.vz = 0; a.y = groundY(a);
  relocate(b, track, p.x + p.nx * 80, p.z + p.nz * 80);
  a.locked = true; // carro parado na frente do pneu
  const fx = Math.cos(a.h), fz = Math.sin(a.h);
  game.wheels.push(makeWheel(0, a.x - fx * 8, a.y + 0.7, a.z - fz * 8, [fx * 20, 0, fz * 20], [0, 0, 0], [0, 0, 0, 1], a.near.idx));
  const w = game.wheels[0];
  let vmin = 0;
  for (let i = 0; i < 240; i++) { game.step(DT); vmin = Math.min(vmin, w.v[0] * fx + w.v[2] * fz); }
  assert.ok(vmin < -1, 'quicou de volta: ' + vmin);
});

test('magnetico: carro vivo recebe empurrao e pulinho, mas mantem o rumo (sem rodopiar)', () => {
  const game = raceStart(3);
  const [a, near, far] = game.cars;
  const p = track.pointAt(0.55 * track.length); // reta aberta
  const h = Math.atan2(p.tz, p.tx);
  relocate(a, track, p.x, p.z); a.h = h; a.y = groundY(a);
  relocate(near, track, p.x + p.nx * 3, p.z + p.nz * 3);
  relocate(far, track, p.x - p.nx * 60, p.z - p.nz * 60);
  for (const c of [a, near, far]) { c.h = h; c.y = groundY(c); c.vx = Math.cos(h) * 34; c.vz = Math.sin(h) * 34; }
  a.item = 'whomp';
  game.items.use(a, game);
  let maxDh = 0, hop = 0, spin = 0;
  for (let i = 0; i < 110; i++) { // ~0,9 s depois da onda (depois o carro pode bater no cenario)
    game.step(DT);
    maxDh = Math.max(maxDh, Math.abs(Math.atan2(Math.sin(near.h - h), Math.cos(near.h - h))));
    hop = Math.max(hop, near.y - groundY(near));
    spin = Math.max(spin, Math.abs(near.w));
  }
  assert.equal(near.state === 'stun', false, 'nao vira estado de atordoamento');
  assert.ok(hop > 0.02, 'sai do chao: ' + hop);
  assert.ok(maxDh < 1.3, 'mantem o rumo mais ou menos: ' + maxDh);
  assert.ok(spin < 3.5, 'sem giro violento: ' + spin);
});

test('nitro: o rastro de fogo e curto e colado no carro', () => {
  assert.ok(TRAIL.life <= 0.5, 'rastro dura pouco: ' + TRAIL.life);
  const game = raceStart(2);
  const a = game.cars[0];
  const p = track.pointAt(0.55 * track.length);
  relocate(a, track, p.x, p.z); a.h = Math.atan2(p.tz, p.tx); a.y = groundY(a);
  relocate(game.cars[1], track, p.x + p.nx * 60, p.z + p.nz * 60);
  a.item = 'nitro'; game.items.use(a, game);
  let far = 0;
  for (let i = 0; i < 120; i++) {
    game.step(DT);
    for (const t of game.items.trails) far = Math.max(far, Math.hypot(t.x - a.x, t.z - a.z));
  }
  assert.ok(game.items.trails.length > 2, 'deixou rastro');
  assert.ok(far < 22, 'rastro curto (distancia maxima ao carro ' + far.toFixed(1) + ')');
});

test('hitbox das rodas: dois carros lado a lado nao se atravessam (casco cobre as 4 rodas)', () => {
  const a = makeCar(0), b = makeCar(1);
  placeCar(a, track, 300, 0); placeCar(b, track, 300, 0);
  for (const c of [a, b]) { c.locked = false; c.state = 'run'; }
  const p = track.pointAt(300);
  a.x = p.x; a.z = p.z; a.h = Math.atan2(p.tz, p.tx);
  b.h = a.h; b.x = p.x + p.nx * 2.9; b.z = p.z + p.nz * 2.9; // rodas se encostam: 2,56 de largura cada
  // empurra um contra o outro devagar; nunca podem se sobrepor no nivel das rodas (4 rodas de cada carro)
  const wheelPts = (c) => [[1.15, 0.99], [1.15, -0.99], [-1.15, 0.99], [-1.15, -0.99]].map(([lx, lz]) => [
    c.x + Math.cos(c.h) * lx - Math.sin(c.h) * lz, c.z + Math.sin(c.h) * lx + Math.cos(c.h) * lz]);
  let minGap = Infinity;
  for (let i = 0; i < 240; i++) {
    a.vx = p.nx * 3; a.vz = p.nz * 3; b.vx = -p.nx * 3; b.vz = -p.nz * 3;
    a.x += a.vx * DT; a.z += a.vz * DT; b.x += b.vx * DT; b.z += b.vz * DT;
    collideCars(a, b, []);
    for (const [ax, az] of wheelPts(a)) for (const [bx, bz] of wheelPts(b)) minGap = Math.min(minGap, Math.hypot(ax - bx, az - bz));
  }
  assert.ok(minGap > 0.55, 'rodas (largura 0,56) nao se sobrepoem: ' + minGap);
});

// ---------------------------------------------------------------- v0.6: controle, nitro, gelo, precipicio, bots, camera
const openTrack = buildTrack({
  ...testCircuit, bridges: [], hills: [], chasms: [], baseSurface: 2, openLand: true, halfWidth: 300, verge: 0, scale: 1,
  points: [[0, 0], [300, 0], [600, 0], [900, 0], [1200, 0], [1500, 0], [1500, 3000], [0, 3000]],
});

test('controle: o volante vira rapido e com folga (guinada alta logo depois do toque, sem rodar)', () => {
  const car = makeCar(0);
  placeCar(car, openTrack, 100, 0);
  car.locked = false; car.state = 'run'; car.vx = 34; car.vz = 0;
  const w = [];
  for (let i = 0; i < 120 * 3; i++) {
    car.steer = i >= 60 ? 1 : 0;
    stepCar(car, openTrack, DT, []);
    w.push(car.w);
  }
  const steady = w[w.length - 1];
  // na terra a curva so de aderencia da ~0,84; o drift estavel fica acima disso (antes ~1,6, que era o giro descontrolado)
  assert.ok(steady > 1.1, 'guinada estavel alta: ' + steady);
  const t90 = w.findIndex((v, i) => i >= 60 && v >= 0.9 * steady) - 60;
  assert.ok(t90 < 0.3 * 120, 'chega a 90% da guinada em < 0,3 s: ' + t90 / 120);
  // meio volante tambem responde (curva do volante mais sensivel perto do centro)
  const half = makeCar(1);
  placeCar(half, openTrack, 100, 0);
  half.locked = false; half.state = 'run'; half.vx = 34; half.vz = 0;
  for (let i = 0; i < 120 * 2; i++) { half.steer = i >= 30 ? 0.5 : 0; stepCar(half, openTrack, DT, []); }
  assert.ok(half.w > 0.4, 'meio volante: ' + half.w);
});

test('nitro: nao tomba nas rampas nem nas curvas (nunca atordoa nem vira de cabeca para baixo)', () => {
  for (const s of [0.355, 0.635]) {
    const car = runnerAt(s * track.length, 0, 52);
    car.boost = 2;
    let worstUp = 1;
    for (let i = 0; i < 600; i++) {
      car.boost = Math.max(car.boost, 0.5); // nitro ligado o tempo todo
      stepCar(car, track, DT, []);
      worstUp = Math.min(worstUp, car.upY);
      assert.notEqual(car.state, 'stun', 'rampa ' + s + ' passo ' + i);
    }
    assert.ok(worstUp > 0.7, 'ficou de pe: ' + worstUp);
  }
  // curva fechada a toda com o nitro
  const car = runnerAt(0.52 * track.length, 0, 52);
  for (let i = 0; i < 120 * 6; i++) {
    car.boost = 1;
    const p = track.pointAt(car.near.s + 14);
    const want = Math.atan2(p.z - car.z, p.x - car.x);
    car.steer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(want - car.h), Math.cos(want - car.h)) * 2.5));
    stepCar(car, track, DT, []);
    assert.notEqual(car.state, 'stun');
  }
});

test('gelo: o morteiro cai ICE.range u a frente e congela os carros da area (menos o dono)', () => {
  const game = raceStart(4);
  const [a, near, edge, far] = game.cars;
  const p = track.pointAt(0.55 * track.length), h = Math.atan2(p.tz, p.tx);
  const fx = Math.cos(h), fz = Math.sin(h);
  for (const c of game.cars) { relocate(c, track, p.x, p.z); c.h = h; c.y = groundY(c); c.vx = c.vz = 0; c.locked = true; }
  const tx = p.x + fx * ICE.range, tz = p.z + fz * ICE.range;
  relocate(near, track, tx + 2, tz); relocate(edge, track, tx - 7, tz); relocate(far, track, tx + 30, tz);
  for (const c of [near, edge, far]) { c.locked = false; c.vx = Math.cos(h) * 20; c.vz = Math.sin(h) * 20; c.h = h; }
  a.locked = false; a.item = 'ice';
  game.items.use(a, game);
  assert.equal(game.items.mortars.length, 1);
  assert.ok(game.items.mortars[0].vy > 10, 'arco alto (morteiro): vy ' + game.items.mortars[0].vy);
  let apex = 0;
  for (let i = 0; i < 120 * 3 && game.items.mortars.length; i++) {
    for (const c of [near, edge, far]) { c.vx = Math.cos(h) * 0; c.vz = 0; } // alvos parados na area
    game.step(DT);
    apex = Math.max(apex, game.items.mortars[0]?.y ?? 0);
  }
  assert.ok(apex > 2.5, 'subiu bastante: ' + apex);
  assert.equal(game.items.mortars.length, 0, 'caiu');
  assert.ok(game.events.some((e) => e.type === 'iceBurst'));
  assert.ok(near.freeze > 2, 'perto: congelado ' + near.freeze);
  assert.ok(edge.freeze > 0, 'na borda da area: congelado');
  assert.equal(far.freeze, 0, 'fora da area: livre');
  assert.equal(a.freeze, 0, 'dono imune');
});

test('gelo: carro congelado desliza em linha reta, sem esterco nem tracao, e depois descongela', () => {
  const game = raceStart(2);
  const [a] = game.cars;
  const p = track.pointAt(0.55 * track.length), h = Math.atan2(p.tz, p.tx);
  relocate(a, track, p.x, p.z); a.h = h; a.y = groundY(a); a.vx = Math.cos(h) * CAR.cruise; a.vz = Math.sin(h) * CAR.cruise;
  relocate(game.cars[1], track, p.x + p.nx * 80, p.z + p.nz * 80);
  game.freezeCar(a, 2);
  const x0 = a.x, z0 = a.z;
  let maxDev = 0, minV = 99;
  for (let i = 0; i < 120 * 1.8; i++) {
    a.steer = i % 40 < 20 ? 1 : -1; // tentar virar nao adianta
    game.step(DT);
    const d = (a.x - x0) * -Math.sin(h) + (a.z - z0) * Math.cos(h); // desvio lateral
    maxDev = Math.max(maxDev, Math.abs(d));
    minV = Math.min(minV, a.speed);
  }
  assert.ok(maxDev < 0.5, 'linha reta: ' + maxDev);
  assert.ok(Math.abs(Math.atan2(Math.sin(a.h - h), Math.cos(a.h - h))) < 0.05, 'rumo travado');
  assert.ok(minV > 15, 'mantem a velocidade, so desacelera ate 85% do normal: ' + minV);
  assert.ok(minV >= CAR.iceKeep * CAR.cruise - 0.5, 'nunca abaixo de 85% da velocidade normal: ' + minV);
  assert.ok(a.freeze > 0, 'ainda congelado');
  for (let i = 0; i < 120 * 0.5; i++) game.step(DT);
  assert.equal(a.freeze, 0, 'descongelou');
  assert.ok(game.events.some((e) => e.type === 'unfreeze'));
  // sem item usavel enquanto congelado
  game.freezeCar(a, 1); a.item = 'nitro';
  assert.equal(game.items.use(a, game), null);
});

test('precipicio: quem sai da pista para o fosso cai e e eliminado ("caiu no precipicio")', () => {
  // a Ponte do Rio trocou o fosso por ravina rasa (0.9.0): o fosso fundo continua valendo onde existir
  const track = buildTrack({ ...testCircuit, ditches: [], chasms: [{ from: 0.17, to: 0.29, side: -1, width: 55 }] });
  assert.ok(track.hasChasm);
  const game = new Game(players(3), { track, cup: 'fast', seed: 11 });
  game.state = 'RACING'; game.time = 5; game.debug.noCut = true;
  for (const c of game.cars) { c.locked = false; c.state = 'run'; }
  const [a] = game.cars;
  const s = 0.23 * track.length, edge = track.halfWidth + track.verge;
  const p = track.pointAt(s);
  relocate(a, track, p.x - p.nx * (edge + 6), p.z - p.nz * (edge + 6)); // lado esquerdo (-1) = fosso
  a.y = 0; a.vx = a.vz = 0;
  relocate(game.cars[1], track, p.x + p.nx * 90, p.z + p.nz * 90); relocate(game.cars[2], track, p.x + p.nx * 100, p.z + p.nz * 100);
  assert.ok(track.chasmAt(a.near), 'dentro do fosso');
  game.step(DT);
  assert.equal(a.state, 'falling');
  // nao morre na hora: cai (visivel) e so e eliminado ao sair do enquadramento (ou no limite de seguranca)
  for (let i = 0; i < 30; i++) game.step(DT);
  assert.equal(a.state, 'falling');
  assert.equal(a.alive, true, 'queda sem morte instantanea');
  assert.ok(!a.hidden, 'continua visivel enquanto cai');
  for (let i = 0; i < 120 * (RULES.chasmFallMax + 0.5); i++) game.step(DT);
  assert.equal(a.alive, false);
  assert.ok(game.events.some((e) => e.type === 'dead' && e.cause === 'chasm'));
  // o outro lado da pista (direita) e terra comum
  const b = game.cars[1];
  relocate(b, track, p.x + p.nx * (edge + 6), p.z + p.nz * (edge + 6)); b.vx = b.vz = 0;
  assert.equal(track.chasmAt(b.near), false);
});

function playBots(level, seconds, seed = 4) {
  const game = new Game(players(8), { track, cup: 'war', seed });
  game.debug.infinite = true; game.debug.noCut = true;
  const rng = makeRng(seed);
  const brains = new Map(game.cars.map((c) => [c.id, makeBrain(rng, null, level)]));
  const out = { game, brains, bumpsStart: 0, leaderMistakeFrames: 0, best: 0 };
  const dt = 1 / 60;
  let tt = 0;
  for (; tt < seconds; tt += dt) {
    for (const c of game.cars) {
      if (!c.near) continue;
      const r = think(brains.get(c.id), c, game, dt);
      game.setInput(c.id, r.steer, r.fire);
    }
    game.update(dt);
    for (const e of game.drainEvents()) if (e.type === 'bump' && tt > 3 && tt < 7.5) out.bumpsStart++;
    const lead = game.leaderId();
    if (lead >= 0 && brains.get(lead).mistake) out.leaderMistakeFrames++;
    for (const c of game.cars) out.best = Math.max(out.best, c.progress);
  }
  return out;
}

test('bots: 3 dificuldades; no Facil o bot na frente comete erros, no Medio e Dificil nao', () => {
  assert.deepEqual(DIFFICULTY_ORDER, ['easy', 'medium', 'hard']);
  const easy = playBots('easy', 100), medium = playBots('medium', 100), hard = playBots('hard', 100);
  assert.ok(easy.leaderMistakeFrames > 60, 'facil: lider erra (' + easy.leaderMistakeFrames + ' quadros)');
  assert.equal(medium.leaderMistakeFrames, 0);
  assert.equal(hard.leaderMistakeFrames, 0);
  // o Facil e mais devagar/erra mais que o Dificil
  assert.ok(hard.best > easy.best, 'dificil anda mais: ' + hard.best + ' x ' + easy.best);
});

test('bots: largada organizada (poucas batidas nos primeiros segundos, ninguem trava) e completam voltas em qualquer dificuldade', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    const r = playBots(level, 125);
    assert.ok(r.bumpsStart < (level === 'easy' ? 40 : 14), level + ': batidas na largada ' + r.bumpsStart);
    assert.ok(r.best > track.length * 0.9, level + ': volta quase completa ' + (r.best / track.length).toFixed(2));
  }
});

test('camera: nao acompanha o balanco lateral rapido do lider (menos movimento)', () => {
  const cam = new ChaseCamera(16 / 9);
  const cars = fakeCars([[0, 300], [1, 295]]);
  settle(cam, cars);
  const p = track.pointAt(300);
  const base = { x: cars[0].x, z: cars[0].z };
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 180; i++) {
    const off = Math.sin(i * 0.6) * 3; // o lider balanca 3 u para os lados
    cars[0].x = base.x + p.nx * off; cars[0].z = base.z + p.nz * off;
    cam.computeTarget(cars, track);
    cam.update(1 / 60);
    if (i > 60) { const lat = (cam.x - base.x) * p.nx + (cam.z - base.z) * p.nz; lo = Math.min(lo, lat); hi = Math.max(hi, lat); }
  }
  assert.ok(hi - lo < 1.2, 'amplitude lateral da camera: ' + (hi - lo));
  assert.ok(CAMERA.pitch < 28 * Math.PI / 180 && CAMERA.pitchMax > CAMERA.pitch, '1.1.3: camera baixa que inclina com o zoom');
});

function minHullGap(game) {
  const a = { x: 0, z: 0 }, b = { x: 0, z: 0 };
  let m = Infinity;
  const cs = game.cars.filter((c) => c.alive);
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    for (let p = 0; p < HULL.length; p++) for (let q = 0; q < HULL.length; q++) {
      hullPos(cs[i], p, a); hullPos(cs[j], q, b);
      m = Math.min(m, Math.hypot(a.x - b.x, a.z - b.z));
    }
  }
  return m;
}

test('largada: nenhum carro nasce dentro de outro (grade e respawn do debug)', () => {
  const game = new Game(players(8), { track, seed: 3 });
  for (let s = 0; s < track.length; s += track.length / 10) {
    game.startRound(s);
    assert.ok(minHullGap(game) > 2 * CAR.circleR, 'grade em s=' + s.toFixed(0) + ': ' + minHullGap(game).toFixed(2));
  }
  // respawn do debug: varios mortos renascem ao mesmo tempo
  game.debug.infinite = true; game.debug.noCut = true;
  game.startRound(100);
  for (let i = 0; i < 120; i++) game.step(DT);
  game.state = 'RACING';
  for (const c of game.cars.slice(2)) { c.alive = false; c.state = 'dead'; }
  game.debugRespawn();
  assert.ok(minHullGap(game) > 2 * CAR.circleR, 'respawn: ' + minHullGap(game).toFixed(2));
});

test('bots (Facil): quem fica mais de 5 s na frente alivia o ritmo; Medio nao', () => {
  const run = (level) => {
    const game = new Game(players(4), { track: buildTrack({ ...testCircuit, branches: [], traps: [], ditches: [], chasms: [{ from: 0.17, to: 0.29, side: -1, width: 55 }] }), cup: 'fast', seed: 9 }); // sem atalho nem armadilha: mede so a regra do Facil
    game.debug.infinite = true; game.debug.noCut = true;
    const rng = makeRng(5);
    const brains = new Map(game.cars.map((c) => [c.id, makeBrain(rng, 0.9, level)]));
    let slowSeen = false;
    const dt = 1 / 60;
    for (let t = 0; t < 90; t += dt) {
      for (const c of game.cars) {
        if (!c.near) continue;
        const r = think(brains.get(c.id), c, game, dt);
        game.setInput(c.id, r.steer, r.fire);
      }
      game.update(dt);
      const lead = game.cars.reduce((a, b) => (b.progress > a.progress ? b : a)); // quem lidera depende da fisica
      if (lead.throttle < 1) slowSeen = true;
    }
    return slowSeen;
  };
  const boost = DRAFT.boost, pa = CAR.packAccel;
  DRAFT.boost = 0; CAR.packAccel = 0.35; // mede so a regra do Facil sem interferencia de vacuo/catchup forte
  try {
    assert.equal(run('medium'), false, 'medio nunca segura o ritmo');
    assert.equal(run('easy'), true, 'facil segura o ritmo depois de passar do tempo na frente');
  } finally { DRAFT.boost = boost; CAR.packAccel = pa; }
});

test('colisao: carro encostado na lateral/traseira de outro nao fica preso (escorrega e se solta)', () => {
  for (const wreck of [false, true]) {
    const a = makeCar(0), b = makeCar(1);
    placeCar(a, track, 20, 2.3); placeCar(b, track, 20, 0);
    for (const c of [a, b]) { c.locked = false; c.state = 'run'; }
    if (wreck) { b.state = 'wreck'; b.asleep = true; }
    a.vx = Math.cos(a.h) * 20; a.vz = Math.sin(a.h) * 20;
    const fx = Math.cos(a.h), fz = Math.sin(a.h);
    for (let i = 0; i < 120 * 4; i++) {
      a.steer = i < 120 ? -0.5 : 0.3; // encosta no outro e depois alivia
      stepCar(a, track, DT, []); stepCar(b, track, DT, []); collideCars(a, b, []);
    }
    const lon = (a.x - b.x) * fx + (a.z - b.z) * fz;
    assert.ok(a.speed > 5 || Math.abs(lon) > 8, (wreck ? 'carcaca' : 'carro') + ': nao ficou preso, v=' + a.speed + ' lon=' + lon);
  }
});

test('nitro: alto controle - mesma curva com nitro derrapa menos do que sem', () => {
  const run = (boost) => {
    const car = makeCar(0);
    placeCar(car, openTrack, 100, 0);
    car.locked = false; car.state = 'run'; car.vx = 40; car.vz = 0;
    let slip = 0;
    for (let i = 0; i < 120 * 2; i++) {
      if (boost) car.boost = 1;
      car.steer = i > 20 ? 0.5 : 0;
      stepCar(car, openTrack, DT, []);
      slip = Math.max(slip, car.slip / Math.max(car.speed, 1));
    }
    return slip;
  };
  const withBoost = run(true), without = run(false);
  assert.ok(withBoost <= without * 1.1, 'derrapagem com nitro ' + withBoost + ' vs ' + without);
});

/** Volante total por `hold` s a partir de 1 s; depois `after` (-1 inverte, 0 solta). Devolve metricas do deslize. */
function driftRun(after, { boost = false, hold = 5, T = 9 } = {}) {
  const car = makeCar(0);
  placeCar(car, openTrack, 100, 0);
  car.locked = false; car.state = 'run'; car.vx = 40; car.vz = 0;
  const m = { maxBeta: 0, wEnd: 0, flip: null, rec: null, wMax: 0 };
  for (let i = 0; i < 120 * T; i++) {
    const t = i * DT;
    if (boost && t < hold + 1) car.boost = 1;
    car.steer = t < 1 ? 0 : t < 1 + hold ? 1 : after;
    stepCar(car, openTrack, DT, []);
    const c = Math.cos(car.h), s = Math.sin(car.h);
    const u = car.vx * c + car.vz * s, v = -car.vx * s + car.vz * c;
    const beta = Math.abs(Math.atan2(v, u));
    if (t > 1 && t < 1 + hold) { m.maxBeta = Math.max(m.maxBeta, beta); m.wEnd = car.w; }
    if (t >= 1 + hold) {
      m.wMax = Math.max(m.wMax, Math.abs(car.w));
      if (m.flip === null && after < 0 && car.w < 0) m.flip = t - 1 - hold;
      if (m.rec === null && beta < 0.05 && Math.abs(car.w) < 0.15) m.rec = t - 1 - hold;
    }
  }
  return m;
}

test('drift: volante total mantido nao vira giro descontrolado (deslize limitado e velocidade mantida)', () => {
  const m = driftRun(0);
  assert.ok(m.maxBeta < 0.32, 'deslize maximo ' + (m.maxBeta * 57.3).toFixed(0) + ' graus');
  assert.ok(m.wEnd < 2.9, 'giro em regime ' + m.wEnd); // 1.5.0: curva bem mais fechada, pedido do Leonardo; 0.9.0: 1,6 x 1,15 (mesma curva 15% mais rapida)
});

test('direcao em velocidade: volante total a 42 u/s fecha a curva (raio < 25) e responde em 0,25 s', () => {
  const road = buildTrack({ ...testCircuit, bridges: [], baseSurface: 0 });
  road.hwAt = () => 1e6; road.hardWall = () => false; road.boundary = 'none';
  const car = makeCar(0);
  placeCar(car, road, 100, 0);
  car.locked = false; car.state = 'run'; car.vx = 42; car.vz = 0;
  let w25 = 0;
  for (let i = 0; i < 120 * 3; i++) {
    car.steer = i >= 60 ? 1 : 0;
    stepCar(car, road, DT, []);
    if (i === 60 + 30) w25 = car.w;
  }
  const u = car.vx * Math.cos(car.h) + car.vz * Math.sin(car.h);
  assert.ok(w25 > 1.3, 'giro 0,25 s depois do toque: ' + w25);
  assert.ok(u / car.w < 25, 'raio em regime: ' + u / car.w); // antes da mudanca de aderencia: ~29 (as pistas pedem raio minimo de 18 a 21)
});

test('drift: soltar o volante endireita o carro rapido (sem ficar escorregando)', () => {
  const m = driftRun(0);
  assert.ok(m.rec !== null && m.rec < 0.7, 'recuperacao ' + m.rec);
});

test('drift: inverter o volante responde logo para o outro lado e nao roda', () => {
  const m = driftRun(-1);
  assert.ok(m.flip !== null && m.flip < 0.35, 'inversao do giro em ' + m.flip);
  assert.ok(m.wMax < 4.1, 'giro maximo apos inverter ' + m.wMax); // 1.5.0; 0.9.0: 1,8 x 1,15
});

test('drift: com nitro continua firme (sem regressao)', () => {
  const m = driftRun(0, { boost: true });
  assert.ok(m.maxBeta < 0.34, 'deslize com nitro ' + m.maxBeta);
});

test('mina: so explode quem encosta na TRASEIRA do carro com a bomba (lado a lado nao conta)', () => {
  const game = raceStart(3);
  const [a, b, c] = game.cars;
  const p = track.pointAt(0.55 * track.length), h = Math.atan2(p.tz, p.tx);
  const fx = Math.cos(h), fz = Math.sin(h);
  // lado a lado, encostado: nao explode, a mina e largada
  relocate(a, track, p.x, p.z); relocate(b, track, p.x + p.nx * 2.7, p.z + p.nz * 2.7);
  relocate(c, track, p.x + p.nx * 40, p.z + p.nz * 40);
  for (const k of [a, b, c]) { k.h = h; k.y = groundY(k); k.vx = k.vz = 0; }
  a.item = 'mine';
  game.items.use(a, game);
  assert.equal(b.alive, true, 'lateral nao explode');
  assert.equal(game.items.mines.length, 1, 'a mina foi largada');
  // colado atras (para-choque com traseira): explode na hora
  const g3 = raceStart(3);
  const [a3, b3, c3] = g3.cars;
  relocate(a3, track, p.x, p.z); relocate(b3, track, p.x - fx * 3.6, p.z - fz * 3.6);
  relocate(c3, track, p.x + p.nx * 40, p.z + p.nz * 40);
  for (const k of [a3, b3, c3]) { k.h = h; k.y = groundY(k); k.vx = k.vz = 0; }
  a3.item = 'mine';
  g3.items.use(a3, g3);
  assert.equal(b3.alive, false, 'o encostado atras explodiu');
  assert.equal(c3.alive, true);
  assert.equal(g3.items.mines.length, 0, 'a mina nao foi largada');
  // longe: a mina e largada normalmente
  const g2 = raceStart(2);
  relocate(g2.cars[1], track, p.x + p.nx * 60, p.z + p.nz * 60);
  g2.cars[0].item = 'mine';
  g2.items.use(g2.cars[0], g2);
  assert.equal(g2.items.mines.length, 1);
});

test('bots: o bot que abre vantagem sobre o jogador real alivia o ritmo (Facil e Medio); Dificil nao', () => {
  for (const [level, expectSlow] of [['easy', true], ['medium', true], ['hard', false]]) {
    const game = new Game([{ id: 0, name: 'H', color: 0, isBot: false }, { id: 1, name: 'B', color: 1, isBot: true }], { track, cup: 'fast', seed: 3 });
    game.state = 'RACING'; game.time = 5; game.debug.noCut = true;
    for (const c of game.cars) { c.locked = false; c.state = 'run'; }
    const [h, bot] = game.cars;
    bot.progress = h.progress + 120; // bot muito a frente do humano
    const brain = makeBrain(makeRng(1), 0.9, level);
    think(brain, bot, game, 1 / 60);
    assert.equal(bot.throttle < 1, expectSlow, level + ' throttle ' + bot.throttle);
  }
});

test('colisao: bater na roda de tras gira o carro atingido e quem bate nao fica preso na lateral', () => {
  const a = makeCar(0), b = makeCar(1);
  placeCar(a, track, 20, 0); placeCar(b, track, 30, 0);
  for (const c of [a, b]) { c.locked = false; c.state = 'run'; }
  // a vem por tras e um pouco de lado: acerta a roda traseira de b
  const p = track.pointAt(20), h = a.h;
  a.x = b.x - Math.cos(h) * 3.2 + p.nx * 0.9 - p.nx * 0; a.z = b.z - Math.sin(h) * 3.2 + p.nz * 0.9;
  a.vx = Math.cos(h) * 30; a.vz = Math.sin(h) * 30;
  b.vx = Math.cos(h) * 20; b.vz = Math.sin(h) * 20;
  let maxW = 0;
  for (let i = 0; i < 120 * 2; i++) {
    stepCar(a, track, DT, []); stepCar(b, track, DT, []); collideCars(a, b, []);
    maxW = Math.max(maxW, Math.abs(b.w));
  }
  assert.ok(maxW > 0.8, 'o carro atingido girou: ' + maxW);
  assert.ok(a.speed > 5, 'quem bateu continua andando: ' + a.speed);
});

test('cenario: explosao destroi arvores e pedras no raio (casas resistem) e a corrida nova restaura', () => {
  const game = raceStart(2);
  const sc = game.track.scenery;
  const tree = sc.trees[0];
  const house = sc.houses[0];
  const before = sc.query(tree.x, tree.z, 3).length;
  game.items.explode(game, tree.x, tree.z, 'mine', 2.6, 0, null);
  assert.ok(game.events.some((e) => e.type === 'sceneryHit' && e.kind === 'tree'), 'evento de arvore destruida');
  assert.ok(game.events.some((e) => e.type === 'blast'), 'evento blast para quebrar cercas');
  assert.ok(sc.query(tree.x, tree.z, 3).length < before, 'colisor da arvore sumiu');
  if (house) {
    const n = sc.query(house.x, house.z, 8).filter((o) => o.kind === 'house').length;
    game.items.explode(game, house.x, house.z, 'missile', 3.2, 0, null);
    assert.equal(sc.query(house.x, house.z, 8).filter((o) => o.kind === 'house').length, n, 'casa resiste');
  }
  sc.restore();
  assert.equal(sc.query(tree.x, tree.z, 3).length, before, 'restaurado');
});

test('gelo: o morteiro sobe alto (apogeu ~ICE.lob) e o gelo marca o cenario', () => {
  const game = raceStart(2);
  const [a] = game.cars;
  const p = track.pointAt(0.55 * track.length), h = Math.atan2(p.tz, p.tx);
  relocate(a, track, p.x, p.z); a.h = h; a.y = groundY(a); a.locked = false; a.item = 'ice';
  relocate(game.cars[1], track, p.x + p.nx * 80, p.z + p.nz * 80);
  game.items.use(a, game);
  let apex = 0;
  for (let i = 0; i < 120 * 6 && game.items.mortars.length; i++) { game.step(DT); apex = Math.max(apex, game.items.mortars[0]?.y ?? 0); }
  assert.ok(apex > ICE.lob * 0.8, 'apogeu alto: ' + apex);
  assert.ok(game.events.some((e) => e.type === 'iceBurst'));
});
