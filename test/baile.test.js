// Testes do audio do baile do Rio de Janeiro: proximidade 2D, filtro abafado + eco,
// crossfade continuo sem queda de volume e troca de faixa a cada nova aproximacao.
import test from 'node:test';
import assert from 'node:assert/strict';
import rio from '../sim/tracks/rio.js';
import { buildTrack } from '../sim/track.js';
import { BAILE_GAIN, BAILE_RADIUS, BAILE_XF, BailePlayer, baileProximity, baileZoneDistance, pickNextBaile } from '../public/host/baile-audio.js';

function fakeCtx() {
  const mkParam = (v = 0) => {
    const p = {
      value: v,
      targets: [],
      curves: [],
      ramps: [],
      setValueAtTime(val, t) { p.value = val; p.lastSet = { val, t }; },
      linearRampToValueAtTime(val, t) { p.ramps.push({ val, t }); p.value = val; },
      setTargetAtTime(val, t, tc) { p.targets.push({ val, t, tc }); p.value = val; },
      setValueCurveAtTime(curve, t, dur) { p.curves.push({ curve, t, dur }); },
      cancelScheduledValues() {},
    };
    return p;
  };
  const ctx = {
    currentTime: 0,
    starts: [],
    stops: [],
    createGain: () => ({ gain: mkParam(1), connect() {} }),
    createBiquadFilter: () => ({ type: 'lowpass', frequency: mkParam(1000), Q: mkParam(1), connect() {} }),
    createDelay: () => ({ delayTime: mkParam(0), connect() {} }),
    createBufferSource() {
      const s = {
        buffer: null,
        connect() {},
        start(when = 0, offset = 0) { ctx.starts.push({ src: s, buffer: s.buffer, when, offset }); },
        stop(when = 0) { ctx.stops.push({ src: s, when }); },
      };
      return s;
    },
  };
  return ctx;
}

test('baileProximity: limites e monotonicidade', () => {
  assert.equal(baileProximity(0), 1);
  assert.equal(baileProximity(-10), 1);
  assert.equal(baileProximity(BAILE_RADIUS), 0);
  assert.equal(baileProximity(BAILE_RADIUS + 50), 0);
  let prev = 1;
  for (let d = 10; d < BAILE_RADIUS; d += 10) {
    const p = baileProximity(d);
    assert.ok(p > 0 && p < prev, `prox(${d})=${p} deve cair monotonicamente`);
    prev = p;
  }
});

test('baileZoneDistance: 0 dentro do baile e distancia 2D positiva fora', () => {
  const track = buildTrack(rio);
  const mid = (rio.baile.from + rio.baile.to) / 2;
  const inside = track.pointAt(mid * track.length);
  assert.equal(baileZoneDistance(track, rio.baile, inside.x, inside.z), 0);
  const far = track.pointAt(0.05 * track.length);
  const distFar = baileZoneDistance(track, rio.baile, far.x, far.z);
  assert.ok(distFar > BAILE_RADIUS, `esperado longe (> ${BAILE_RADIUS}), obteve ${distFar}`);
  assert.equal(baileProximity(distFar), 0);
});

test('pickNextBaile: nunca repete a faixa anterior', () => {
  let last = 0;
  for (let i = 0; i < 200; i++) {
    const next = pickNextBaile(4, last);
    assert.ok(next >= 0 && next < 4);
    assert.notEqual(next, last);
    last = next;
  }
  assert.equal(pickNextBaile(1, 0), 0);
  assert.equal(pickNextBaile(0, -1), -1);
});

test('BailePlayer: filtro abafado + eco a distancia, crossfade continuo e troca a cada aproximacao', () => {
  const ctx = fakeCtx();
  const dest = ctx.createGain();
  const player = new BailePlayer(ctx, dest, { autoLoad: false });
  player.setBuffers([{ id: 0, duration: 30 }, { id: 1, duration: 28 }, { id: 2, duration: 26 }, { id: 3, duration: 32 }]);

  // Aproximacao distante: som bem abafado (24 dB/oit) e eco dominante sobre o seco
  player.setProximity(0.15, true);
  assert.equal(player.playing, true);
  const firstIdx = player.currentIndex;
  assert.ok(player.lpFilter.frequency.value < 220, `LP longe deveria ser bem abafado, foi ${player.lpFilter.frequency.value}`);
  assert.ok(player.echoGain.gain.value > player.dryGain.gain.value, 'eco deve dominar sobre o sinal seco de longe');
  const echoFar = player.echoGain.gain.value;

  // Dentro do baile: filtro totalmente aberto, menos eco e volume em 120% (3.0)
  player.setProximity(1, true);
  assert.ok(player.lpFilter.frequency.value > 17000, `LP perto deveria abrir, foi ${player.lpFilter.frequency.value}`);
  assert.ok(player.echoGain.gain.value < echoFar, 'eco deve diminuir ao entrar no baile');
  assert.equal(player.outBus.gain.value, BAILE_GAIN);
  assert.equal(BAILE_GAIN, 3.0);

  // Avanca ate perto do fim da faixa: deve agendar crossfade de potencia constante para outra faixa
  const cur = player.current;
  ctx.currentTime = cur.startT + cur.dur - BAILE_XF - 0.05;
  player.tick();
  assert.notEqual(player.currentIndex, firstIdx, 'crossfade deve trocar para outra faixa');
  assert.equal(ctx.starts.length, 2);
  assert.ok(player.current.gain.gain.curves.length >= 1, 'nova faixa deve entrar com curva sin');
  assert.ok(cur.gain.gain.curves.length >= 1, 'faixa anterior deve sair com curva cos');

  // Afasta-se do baile por mais de 1.2 s: para e, na proxima aproximacao, comeca com faixa diferente
  const playedBeforeLeave = player.currentIndex;
  ctx.currentTime += 3;
  player.setProximity(0, true);
  player.tick();
  assert.equal(player.playing, true); // ainda na tolerancia
  ctx.currentTime += 1.5;
  player.tick();
  assert.equal(player.playing, false);

  // Nova aproximacao: deve iniciar outra musica diferente da ultima
  player.setProximity(0.2, true);
  assert.equal(player.playing, true);
  assert.notEqual(player.currentIndex, playedBeforeLeave, 'cada aproximacao deve iniciar com faixa diferente');

  // Pausa e retomada preservam a faixa e a posicao
  const idxBeforePause = player.currentIndex;
  ctx.currentTime += 5;
  player.setPaused(true);
  assert.equal(player.playing, false);
  ctx.currentTime += 10;
  player.setPaused(false);
  assert.equal(player.playing, true);
  assert.equal(player.currentIndex, idxBeforePause);
  assert.ok(ctx.starts.at(-1).offset > 4.5, 'retomada deve continuar de onde parou');
});
