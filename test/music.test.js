// Musica de partida (1.2): pontos de loop, emenda no buffer, entrada sincronizada com o VAI. Sem som: sinais
// sinteticos (cliques) e um AudioContext falso que so guarda o agendamento.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameAudio, bakeSeam, entryPoint, loopDiff, loopPos, nearestDownbeat, trackMeta } from '../public/host/audio.js';
import { SR, analyze, chooseLoop } from '../tools/beats.js';

test('posicao no loop, diferenca e ponto de entrada', () => {
  assert.equal(loopPos(5, 3, 10, 20), 8); // ainda na introducao
  assert.equal(loopPos(18, 3, 10, 20), 11); // deu a volta
  assert.equal(loopPos(5, 37, 10, 20), 12); // intro + 3 voltas
  assert.ok(Math.abs(loopDiff(19.9, 10.1, 10, 20) + 0.2) < 1e-9); // perto pelos dois lados do corte
  assert.ok(Math.abs(loopDiff(10.1, 19.9, 10, 20) - 0.2) < 1e-9);
  assert.equal(loopDiff(3, 12, 10, 20), -9); // na introducao nao da a volta
  // de qualquer distancia, entrar em entryPoint e tocar `lead` s chega exatamente no alvo
  for (const lead of [0.5, 3, 12.8, 15.8, 40, 400]) {
    const p = entryPoint(14, lead, 10, 20);
    assert.ok(p >= 0 && p < 20);
    assert.ok(Math.abs(loopPos(p, lead, 10, 20) - 14) < 1e-9, `lead ${lead}`);
  }
  assert.equal(entryPoint(14, 3, 10, 20), 11); // cabe na faixa: entra na posicao natural
  const meta = { go: 12, loopStart: 10, loopEnd: 20, downbeats: [10, 12, 14, 16, 18] };
  assert.equal(nearestDownbeat(meta, 13.2), 14);
  assert.equal(nearestDownbeat(meta, 19.7), 10); // depois do ultimo "1", o mais perto e o loopStart (deu a volta)
});

test('index.json antigo continua tocando como antes (sem sincronia)', () => {
  const m = trackMeta({ file: '02.mp3', start: 5.11, length: 102.88 });
  assert.equal(m.sync, false);
  assert.ok(Math.abs(m.loopStart - 7.36) < 1e-9 && Math.abs(m.loopEnd - 110.24) < 1e-9);
  const n = trackMeta({ file: '01.mp3', start: 0, length: 140, go: 10.4, loopStart: 10.4, loopEnd: 139.6, lufs: -17, downbeats: [10.4] });
  assert.equal(n.sync, true);
  assert.ok(n.gain > trackMeta({ ...n, lufs: -15 }).gain * 1.25); // faixa 2 dB mais baixa sobe 2 dB
});

test('emenda no buffer: o loop nativo fica continuo e sem bossa de volume', () => {
  const sr = 1000, beat = 0.5, n = 30 * sr, a = 6, b = 22; // 32 batidas de loop
  const clicks = new Float32Array(n);
  for (let k = 0; k * beat * sr < n; k++) for (let i = 0; i < 20; i++) clicks[Math.round(k * beat * sr) + i] = Math.exp(-i / 4);
  const ch = [clicks.slice()];
  const r = bakeSeam(ch, sr, a, b, 0.6); // a emenda cobre um clique
  assert.ok(r.rho > 0.99); // mesmos trechos: fade linear
  // a saida do loop nativo: ate b e, sem pular amostra, a partir de a
  const out = [...ch[0].subarray(b * sr - 3000, b * sr), ...ch[0].subarray(a * sr, a * sr + 3000)];
  const hits = out.map((v, i) => (v === 1 || (v > 0.99 && v > (out[i - 1] ?? 0) && v >= (out[i + 1] ?? 0)) ? i : -1)).filter((i) => i >= 0);
  const gaps = hits.slice(1).map((h, i) => h - hits[i]);
  assert.ok(gaps.length >= 10 && gaps.every((g) => g === beat * sr), `intervalos ${gaps}`);
  // ruido sem correlacao: potencia constante (sem buraco nem bossa no meio da emenda)
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const noise = [Float32Array.from({ length: n }, rnd)];
  const r2 = bakeSeam(noise, sr, a, b, 2);
  assert.ok(r2.rho < 0.2);
  const pw = (x0, x1) => { let q = 0; for (let i = x0; i < x1; i++) q += noise[0][i] ** 2; return q / (x1 - x0); };
  const mid = b * sr - 1000; // meio da emenda
  assert.ok(Math.abs(10 * Math.log10(pw(mid - 300, mid + 300) / pw(0, 3000))) < 1.2);
  assert.equal(bakeSeam([new Float32Array(100)], 100, 0.1, 0.9, 0.2), null); // sem audio antes do loopStart: nao grava
});

/** Faixa sintetica: 128 bpm, bumbo (60 Hz) no "1", chimbal nas outras batidas e uma entrada de secao no compasso 4. */
function synthTrack(dur = 50, bpm = 128, t0 = 0.731) {
  const x = new Float32Array(SR * dur), beat = 60 / bpm;
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let k = 0; t0 + k * beat < dur - 1; k++) {
    const i0 = Math.round((t0 + k * beat) * SR), loud = t0 + k * beat >= t0 + 4 * 4 * beat ? 1 : 0.3;
    for (let i = 0; i < 0.12 * SR; i++) {
      const e = Math.exp(-i / (0.02 * SR));
      x[i0 + i] += loud * e * (k % 4 === 0 ? 0.9 * Math.sin((2 * Math.PI * 60 * i) / SR) : 0) + 0.25 * loud * Math.exp(-i / (0.004 * SR)) * rnd();
    }
  }
  return { x, beat, t0 };
}

test('analise: andamento, batidas e "1" de compasso de uma faixa sintetica', () => {
  const { x, beat, t0 } = synthTrack();
  const a = analyze(x);
  assert.ok(Math.abs(a.bpm - 128) < 0.05, `bpm ${a.bpm}`);
  for (const b of a.beats) {
    const k = Math.round((b - t0) / beat);
    assert.ok(Math.abs(b - (t0 + k * beat)) < 0.003, `batida em ${b}`);
  }
  for (const d of a.downbeats) {
    const k = Math.round((d - t0) / beat);
    assert.equal(((k % 4) + 4) % 4, 0, `"1" em ${d}`);
  }
  const L = chooseLoop(a, x, { usable: 48, bodyHint: 0 });
  const bars = (L.loopEnd - L.loopStart) / (4 * beat);
  assert.ok(Math.abs(bars - Math.round(bars)) < 0.01 && Math.round(bars) % 4 === 0, `compassos ${bars}`);
  assert.ok(L.loopStart >= t0 + 16 * beat - 0.01, 'o loop comeca no trecho cheio');
  assert.ok(L.go >= 3.6 && L.go >= L.loopStart && L.go < L.loopEnd);
  assert.ok(L.downbeats.some((d) => Math.abs(d - L.go) < 1e-9));
});

// ---------- sincronia com um AudioContext falso ----------
function fakeAudio(meta) {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setValueCurveAtTime() {}, setTargetAtTime() {} });
  const ctx = {
    currentTime: 0, state: 'running', starts: [],
    createGain: () => ({ gain: param(), connect() {} }),
    createBufferSource() {
      const s = { connect() {}, stop() {}, start: (when, pos) => ctx.starts.push({ when, pos }) };
      return s;
    },
  };
  const a = new GameAudio();
  Object.assign(a, { ctx, riffBus: { connect() {} }, music: { gain: param() }, musicOn: true, track: { meta: trackMeta(meta), buffer: { sampleRate: 44100 } }, firstGo: true });
  return a;
}

const META = { file: 't.mp3', start: 0, length: 60, bpm: 120, beat: 0.5, loopStart: 8, loopEnd: 40, xf: 0.2, go: 16, downbeats: Array.from({ length: 17 }, (_, i) => 8 + 2 * i), lufs: -15 };

/** Roda quadros de 1/60 s; `sim(t)` diz quantos segundos faltam para o VAI naquele instante (ou null fora da contagem). */
function run(a, t0, t1, sim) {
  for (let t = t0; t < t1 - 1e-9; t += 1 / 60) {
    a.ctx.currentTime = t;
    const r = sim(t);
    if (r != null && r > 0) a.syncGo(r);
  }
  a.ctx.currentTime = t1;
}

test('o tempo forte cai no VAI: largada direta, com intro e com intro pulada', () => {
  // sem intro: contagem de 3 s, VAI em t = 4 (o 'go' e tratado meio quadro depois)
  let a = fakeAudio(META);
  a.trackSrc = null;
  a.musicOn = true;
  run(a, 1, 4, (t) => 4 - t);
  assert.ok(Math.abs(loopDiff(a.trackPos(4 + 0.008), 16, 8, 40)) < 0.002);
  // intro de 12,8 s + contagem: entra na faixa ja no ponto certo (go - 15,8 < 0: pelo loop)
  a = fakeAudio(META);
  run(a, 0, 15.8, (t) => 15.8 - t);
  assert.ok(Math.abs(loopDiff(a.trackPos(15.808), 16, 8, 40)) < 0.002);
  assert.equal(a.ctx.starts.length, 1); // sem ressincronia no caminho
  // intro pulada em t = 5 (OK): a contagem comeca ali e a faixa salta uma vez
  a = fakeAudio(META);
  run(a, 0, 8, (t) => (t < 5 ? 15.8 - t : 8 - t));
  assert.ok(Math.abs(loopDiff(a.trackPos(8.008), 16, 8, 40)) < 0.002);
  assert.equal(a.ctx.starts.length, 2);
});

test('engasgo de 200 ms, pausa no meio da contagem e faixa carregando atrasada', () => {
  // engasgo: a simulacao para 0,2 s em t = 2 e o VAI atrasa 0,2 s
  let a = fakeAudio(META);
  run(a, 0, 4.2, (t) => (t < 2 ? 4 - t : t < 2.2 ? 2 : 4.2 - t));
  assert.ok(Math.abs(loopDiff(a.trackPos(4.208), 16, 8, 40)) < 0.002);
  // pausa de 5 s em t = 2: a musica para, guarda o ponto e volta dele; o VAI fica em t = 9
  a = fakeAudio(META);
  run(a, 0, 2, (t) => 4 - t);
  a.setPaused(true);
  assert.equal(a.trackSrc, null);
  run(a, 2, 7, () => null);
  a.setPaused(false);
  run(a, 7, 9, (t) => 9 - t);
  assert.ok(Math.abs(loopDiff(a.trackPos(9.008), 16, 8, 40)) < 0.002);
  // a faixa so termina de carregar em t = 2,5 (contagem ja andando): entra no ponto certo de primeira
  a = fakeAudio(META);
  const track = a.track;
  a.track = null;
  run(a, 1, 2.5, (t) => 4 - t);
  a.track = track;
  a.resumeTrack();
  run(a, 2.5, 4, (t) => 4 - t);
  assert.ok(Math.abs(loopDiff(a.trackPos(4.008), 16, 8, 40)) < 0.002);
  assert.equal(a.ctx.starts.length, 1);
});

test('rodada nova, reagrupamento e renascimento nao mexem na faixa; reinicio volta ao go', () => {
  const a = fakeAudio(META);
  run(a, 1, 4, (t) => 4 - t); // largada: go no VAI
  const n = a.ctx.starts.length, p0 = a.trackPos(4);
  run(a, 4, 20.3, () => null); // correndo
  run(a, 20.3, 23.3, (t) => 23.3 - t); // reagrupamento: nova contagem de 3 s
  assert.equal(a.ctx.starts.length, n); // 4.0: a musica segue sem salto
  assert.ok(Math.abs(loopDiff(a.trackPos(23.3), loopPos(p0, 19.3, 8, 40), 8, 40)) < 1e-9);
  // reinicio da corrida: a mesma faixa (repeatTrack) recomeca e a primeira largada usa o go de novo
  a.stopTrack();
  assert.equal(a.track, null);
  assert.equal(a.cue, null);
});

test('quadros lentos e irregulares: uma correcao no maximo, nenhuma nas rodadas seguintes', () => {
  const a = fakeAudio(META);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const frames = (t0, go) => {
    const n = a.ctx.starts.length;
    // quadro de 30 a 60 ms; o relogio do audio e lido ate 25 ms depois do quadro, em blocos de 10 ms
    for (let T = t0; T < go; T += 0.03 + rnd() * 0.03) { a.ctx.currentTime = Math.floor((T + rnd() * 0.025) / 0.01) * 0.01; a.syncGo(go - T); }
    return a.ctx.starts.length - n;
  };
  assert.ok(frames(1, 4) <= 2); // a entrada e no maximo um ajuste (antes: 9 reinicios)
  assert.ok(Math.abs(loopDiff(a.trackPos(4.022), 16, 8, 40)) < 0.03);
  assert.equal(frames(20, 23), 0); // antes: 11 reinicios
});

test('jogo em camera lenta (abaixo de 20 FPS): o tempo forte cai no VAI mesmo assim, sem arrastar a faixa', () => {
  // 12 FPS: quadros de 83 ms em que a intro e a contagem andam so 50 ms (60% do relogio)
  let a = fakeAudio(META), rem = 15.8, t = 0;
  for (; rem > 0; t += 1 / 12, rem -= 0.05) { a.ctx.currentTime = t; a.syncGo(rem); }
  assert.ok(a.ctx.starts.length <= 2, `saltos: ${a.ctx.starts.length}`); // antes: um salto por segundo
  // o 'go' toca no primeiro quadro com a contagem zerada (t)
  assert.ok(Math.abs(loopDiff(a.trackPos(t), 16, 8, 40)) < 0.06, `erro no VAI: ${loopDiff(a.trackPos(t), 16, 8, 40)}`);
  // FPS oscilando entre 6 e 15: a faixa nao e arrastada
  a = fakeAudio(META); rem = 15.8; t = 0;
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  while (rem > 0) { a.ctx.currentTime = t; a.syncGo(rem); const dt = 1 / (6 + 9 * rnd()); t += dt; rem -= Math.min(dt, 0.05); }
  assert.ok(a.ctx.starts.length <= 3, `saltos com FPS oscilando: ${a.ctx.starts.length}`);
});

// ---------- 1.7.1: estrondos seguidos, mudo e som suspenso ----------
function recAudio() {
  const ev = [];
  const param = (name) => ({ value: 0.22, cancelScheduledValues() {}, setValueAtTime(v, t) { ev.push([name, 'set', v, t]); }, setTargetAtTime(v, t) { ev.push([name, 'target', v, t]); } });
  const a = new GameAudio();
  const resumes = [];
  a.ctx = { currentTime: 0, state: 'running', resume: () => { resumes.push(a.ctx.currentTime); return Promise.resolve(); } };
  Object.assign(a, { music: { gain: param('music') }, sfx: { gain: param('sfx') }, mute: { music: false, sfx: false }, musicOn: true });
  return { a, ev, resumes };
}

test('estrondos seguidos nao seguram a musica embaixo', () => {
  const { a, ev } = recAudio();
  for (let i = 0; i < 25; i++) { a.ctx.currentTime = i * 0.3; a.duck(0.5); } // 25 explosoes, uma a cada 0,3 s
  const dips = ev.filter((e) => e[0] === 'music' && e[1] === 'target' && e[2] < 0.2);
  assert.ok(dips.length <= 8, `${dips.length} abaixadas`);
  for (let i = 1; i < dips.length; i++) assert.ok(dips[i][3] - dips[i - 1][3] >= 0.99); // a volta de cada uma chega a acontecer
  a.ctx.currentTime = 7.35; const n = ev.length; a.duck(0.15); // a bomba, mais forte, aprofunda mesmo dentro da janela
  assert.ok(ev.slice(n).some((e) => e[1] === 'target' && Math.abs(e[2] - 0.22 * 0.15) < 1e-9));
});

test('mudo vale mesmo logo depois de um estrondo', () => {
  const { a, ev } = recAudio();
  a.duck(0.5);
  a.ctx.currentTime = 0.1; a.mute.music = true; a.applyMute();
  const last = ev.filter((e) => e[0] === 'music').at(-1);
  assert.deepEqual(last.slice(1, 3), ['set', 0]); // o set vem depois do cancel: a volta agendada pelo duck sumiu
});

test('som suspenso pelo navegador volta sozinho, sem toque na tela', () => {
  const { a, resumes } = recAudio();
  a.paused = true; // atalho: tick para logo depois da checagem
  a.ctx.state = 'suspended'; a.tick();
  assert.equal(resumes.length, 0); // antes do primeiro gesto o navegador nao deixa: nao insiste
  a.ctx.state = 'running'; a.tick();
  for (const st of ['suspended', 'interrupted']) {
    a.resumeAt = 0; a.ctx.state = st; a.tick(); a.tick();
    assert.equal(resumes.length, st === 'suspended' ? 1 : 2); // uma tentativa por segundo
  }
});
