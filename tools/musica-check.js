// Mede as musicas de partida (1.2):  node tools/musica-check.js [pasta=public/host/music] [01.mp3 ...]
// Tudo por medidas proprias, no dominio do tempo (envelope de energia a cada 1 ms no grave 30-150 Hz e no agudo
// acima de 2 kHz), separadas da analise espectral de tools/beats.js que gerou o index.json:
//  1) grade: o envelope de ataques dobrado no periodo da batida, no trecho do loop; o pico contra a fase da grade
//     (go) e o desvio sistematico da grade em relacao aos golpes reais, em ms (centenas de batidas somadas)
//  2) emenda, na saida ja em loop (buffer com a emenda gravada por bakeSeam, como o jogo toca):
//     - volume: volume momentaneo (ebur128 do ffmpeg, 400 ms) nos 2 s antes contra os 2 s depois do corte; ao
//       lado, o mesmo numero no loopStart e no loopEnd sem corte (variacao natural da musica nesses pontos)
//     - ritmo: correlacao cruzada dos envelopes de ataque em volta do loopEnd e do loopStart: o atraso entre os dois
//       e o salto de ritmo do corte (0 = o que entra cai na mesma grade do que sai)
//     - amostra: o passo entre amostras no corte, em vezes o passo tipico ali perto
//  3) VAI: entra na faixa como o jogo entra (entryPoint, com 3 s de contagem e com a intro de 15,8 s); onde fica o
//     pico de ataque mais perto do VAI e quao forte ele e perto dos outros "1"s do loop.
// O agendamento no navegador (engasgo, pausa, reinicio, reagrupamento) e medido por tools/check-music.js.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { decode, momentary } from './beats.js';
import { bakeSeam, entryPoint, loopPos, trackMeta } from '../public/host/audio.js';

const SR = 48000, MS = SR / 1000; // 48 amostras por ms (o envelope anda de 1 em 1 ms)
const args = process.argv.slice(2);
const dir = args[0] && !args[0].endsWith('.mp3') ? args.shift() : 'public/host/music';
const list = JSON.parse(readFileSync(path.join(dir, 'index.json'), 'utf8')).filter((t) => !args.length || args.includes(t.file));

/** Envelope de ataque (subida de energia em dB, a cada 1 ms) de um PCM mono, numa banda. */
export function attackEnv(y, band) {
  const k = (f) => 1 - Math.exp((-2 * Math.PI * f) / SR);
  const x = new Float32Array(y.length);
  if (band === 'low') {
    const kh = k(30), kl = k(150);
    let h = 0, l1 = 0, l2 = 0;
    for (let i = 0; i < y.length; i++) { h += kh * (y[i] - h); const v = y[i] - h; l1 += kl * (v - l1); l2 += kl * (l1 - l2); x[i] = l2; }
  } else {
    const kl = k(2000);
    let l = 0;
    for (let i = 0; i < y.length; i++) { l += kl * (y[i] - l); x[i] = y[i] - l; }
  }
  const n = Math.floor(y.length / MS), e = new Float32Array(n), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * MS; j < (i + 1) * MS; j++) s += x[j] * x[j]; e[i] = 10 * Math.log10(s / MS + 1e-10); }
  // subida em 5 ms contra o minimo dos 10 ms anteriores: o golpe, sem contar a cauda das notas
  for (let i = 15; i < n; i++) { let m = Infinity; for (let j = i - 15; j < i - 5; j++) m = Math.min(m, e[j]); out[i] = Math.max(0, e[i] - m - 3); }
  return out;
}

const mono = (st) => { const m = new Float32Array(st.length / 2); for (let i = 0; i < m.length; i++) m[i] = (st[2 * i] + st[2 * i + 1]) / 2; return m; };
const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const wrap = (v, p) => ((((v + p / 2) % p) + p) % p) - p / 2;

/** Fase (ms dentro da batida) onde o envelope dobrado no periodo `beat` tem mais ataque, em [t0, t1) s. */
function foldPeak(env, beat, t0, t1) {
  const P = beat * 1000, nb = Math.round(P), h = new Float64Array(nb);
  for (let i = Math.round(t0 * 1000); i < Math.min(env.length, t1 * 1000); i++) h[Math.floor(i % P) % nb] += env[i];
  let best = -1, arg = 0;
  for (let b = 0; b < nb; b++) { let v = 0; for (let k = -3; k <= 3; k++) v += h[(b + k + nb) % nb] * (4 - Math.abs(k)); if (v > best) { best = v; arg = b; } }
  const sorted = [...h].sort((p, q) => p - q);
  return { ms: arg + 0.5, peak: best / 16 / (sorted[nb >> 1] || 1e-9) }; // peak: quantas vezes a mediana
}

/** Atraso (ms) que alinha o envelope em volta de `b` ao envelope em volta de `a` (+-`max` ms), e a correlacao. */
function lagBetween(env, a, b, span = 4, max = 60) {
  const A = env.subarray(Math.round((a - span) * 1000), Math.round((a + span) * 1000)), B0 = Math.round((b - span) * 1000);
  let best = -Infinity, lag = 0, na = 0, nb = 0;
  for (let i = 0; i < A.length; i++) na += A[i] * A[i];
  for (let l = -max; l <= max; l++) {
    let s = 0, q = 0;
    for (let i = 0; i < A.length; i++) { const v = env[B0 + i + l] || 0; s += A[i] * v; q += v * v; }
    if (s > best) { best = s; lag = l; nb = q; }
  }
  return { ms: lag, corr: best / Math.sqrt(na * nb + 1e-12) };
}

/** Volume momentaneo medio de [a, b) s num trecho estereo. */
function seamLoud(st, cut) {
  const M = momentary(st, SR);
  const win = (a, b) => mean(M.filter((m) => m.t - 0.2 >= a && m.t - 0.2 < b && m.m > -60).map((m) => m.m)); // valor no fim da janela de 400 ms
  return win(cut + 0.2, cut + 2) - win(cut - 2, cut - 0.2);
}

const fmt = (v, d = 1) => (Number.isFinite(v) ? (v >= 0 ? '+' : '') + v.toFixed(d) : '  -  ');
const rows = [];
for (const t of list) {
  const m = trackMeta(t);
  if (!m.sync) { console.log(t.file, 'sem metadados de ritmo (rode node tools/musicas.js --analisar)'); continue; }
  const st = decode(path.join(dir, t.file), { sr: SR, ch: 2 });
  const orig = st.slice();
  const L = [new Float32Array(st.length / 2), new Float32Array(st.length / 2)];
  for (let i = 0; i < L[0].length; i++) { L[0][i] = st[2 * i]; L[1][i] = st[2 * i + 1]; }
  const seam = bakeSeam(L, SR, m.loopStart, m.loopEnd, m.xf, m.seamDb || 0);
  for (let i = 0; i < L[0].length; i++) { st[2 * i] = L[0][i]; st[2 * i + 1] = L[1][i]; }
  const y = mono(orig), env = { low: attackEnv(y, 'low'), high: attackEnv(y, 'high') };
  // 1) grade contra os golpes reais
  const grid = wrap(m.go * 1000, m.beat * 1000);
  const bias = {};
  for (const b of ['low', 'high']) { const f = foldPeak(env[b], m.beat, m.loopStart, m.loopEnd); bias[b] = { ms: wrap(f.ms - grid, m.beat * 1000), peak: f.peak }; }
  const main = bias.low.peak >= 1.5 || bias.low.peak >= bias.high.peak ? 'low' : 'high'; // o bumbo, se marcado (o agudo costuma ter o chimbal no contratempo)
  // 2) emenda
  const s0 = Math.round(m.loopStart * SR), s1 = Math.round(m.loopEnd * SR), W = Math.min(8 * SR, s0 + 1, st.length / 2 - s1 - 1);
  const looped = new Float32Array(4 * W);
  looped.set(st.subarray((s1 - W) * 2, s1 * 2));
  looped.set(st.subarray(s0 * 2, (s0 + W) * 2), 2 * W);
  const jump = seamLoud(looped, W / SR);
  const nat0 = seamLoud(orig.subarray((s0 - W) * 2, (s0 + W) * 2), W / SR), nat1 = seamLoud(orig.subarray((s1 - W) * 2, (s1 + W) * 2), W / SR);
  const lag = lagBetween(env[main], m.loopStart, m.loopEnd, Math.min(4, W / SR - 0.1));
  const lagNat = lagBetween(env[main], m.loopStart, m.loopStart + 4 * m.bar, 4); // mesma medida 4 compassos adiante, sem corte
  const ym = mono(looped);
  let d2 = 0; for (let i = W - SR / 2; i < W + SR / 2; i++) d2 += (ym[i] - ym[i - 1]) ** 2;
  const click = Math.abs(ym[W] - ym[W - 1]) / Math.sqrt(d2 / SR);
  // 3) VAI, entrando como o jogo
  const downStrength = (e, at) => { let v = 0; for (let k = -30; k <= 30; k++) v = Math.max(v, e[Math.round(at * 1000) + k] || 0); return v; };
  const medDown = [...m.downbeats].map((d) => downStrength(env[main], d)).sort((p, q) => p - q)[m.downbeats.length >> 1] || 1e-9;
  const goAt = (lead) => {
    const p = entryPoint(m.go, lead, m.loopStart, m.loopEnd), n = Math.round((lead + 1) * SR), out = new Float32Array(n);
    for (let i = 0; i < n; i++) { const j = Math.round(loopPos(p, i / SR, m.loopStart, m.loopEnd) * SR); out[i] = (L[0][j] + L[1][j]) / 2; }
    const e = attackEnv(out, main), c = Math.round(lead * 1000);
    let best = 0, arg = NaN;
    for (let k = -60; k <= 60; k++) { const v = e[c + k] || 0; if (v > best) { best = v; arg = k; } }
    return { ms: arg, strength: best / medDown };
  };
  const g3 = goAt(3), g16 = goAt(15.8);
  rows.push({ file: t.file, m, bias: bias[main], jump, nat0, nat1, lag, lagNat, click, g3, g16, rho: seam?.rho });
  console.log(`${t.file}  ${m.bpm} bpm  loop ${m.loopStart.toFixed(3)}-${m.loopEnd.toFixed(3)} s (${m.bars} compassos), VAI em ${m.go} s  ${t.lufs} LUFS`);
  console.log(`   grade: desvio ${fmt(bias.low.ms)} ms no grave (pico ${bias.low.peak.toFixed(1)}x), ${fmt(bias.high.ms)} ms no agudo (pico ${bias.high.peak.toFixed(1)}x)`);
  console.log(`   emenda: volume ${fmt(jump, 2)} dB (sem corte no loopStart ${fmt(nat0, 2)}, no loopEnd ${fmt(nat1, 2)}); ritmo ${fmt(lag.ms, 0)} ms (corr ${lag.corr.toFixed(2)}; 4 compassos adiante sem corte ${fmt(lagNat.ms, 0)} ms, corr ${lagNat.corr.toFixed(2)}); amostra ${click.toFixed(2)}x; correlacao da emenda ${seam?.rho.toFixed(2)}`);
  console.log(`   VAI: pico de ataque a ${fmt(g3.ms, 0)} ms (${g3.strength.toFixed(1)}x a mediana dos "1"s) com 3 s de contagem; ${fmt(g16.ms, 0)} ms (${g16.strength.toFixed(1)}x) entrando na intro`);
}
const bad = rows.filter((r) => !(Math.abs(r.jump) <= 1) || !(Math.abs(r.lag.ms) <= 5) || r.click > 4 || !(Math.abs(r.bias.ms) <= 15) || !(Math.abs(r.g3.ms) <= 30));
console.log(bad.length ? `ATENCAO: ${bad.map((r) => r.file).join(', ')} passam de algum limite (volume 1 dB, ritmo 5 ms, amostra 4x, grade 15 ms, VAI 30 ms)` : 'Todas as faixas dentro dos limites (volume <= 1 dB, ritmo <= 5 ms, amostra < 4x, grade <= 15 ms, VAI <= 30 ms)');
process.exitCode = bad.length ? 1 : 0;
