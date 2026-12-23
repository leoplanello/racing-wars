// Analise de ritmo das musicas de partida (offline, Node + ffmpeg): batidas, compassos, ponto de loop e tempo forte do VAI.
// Usado por tools/musicas.js (gera o index.json) e tools/musica-check.js (mede a emenda e o VAI).
// Nada aqui toca som: tudo trabalha em Float32Array, entao os testes usam sinais sinteticos (cliques).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export const FFMPEG = process.env.FFMPEG || (existsSync('C:/ffmpeg/bin/ffmpeg.exe') ? 'C:/ffmpeg/bin/ffmpeg.exe' : 'ffmpeg');
export const SR = 22050; // analise em mono a 22,05 kHz
const N = 1024, HOP = 128, NB = 24; // quadro de 46 ms, passo de 5,8 ms; NB bandas de timbre/harmonia
export const FPS = SR / HOP;
// o fluxo (log) dispara quando o ataque entra na janela, 37 ms antes do ataque de verdade (medido com cliques)
export const ONSET_LAG = 0.037;

export function ff(args, input) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-y', ...args], { input, maxBuffer: 2 ** 31 });
  if (r.status !== 0) throw new Error(String(r.stderr));
  return r;
}

/** Decodifica `src` (ate `dur` s) em Float32Array intercalado. */
export function decode(src, { sr = SR, ch = 1, dur = 0, from = 0 } = {}) {
  const raw = ff([...(from ? ['-ss', String(from)] : []), '-i', src, ...(dur ? ['-t', String(dur)] : []), '-ac', String(ch), '-ar', String(sr), '-f', 'f32le', '-']).stdout;
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}

/** Volume integrado (LUFS) e faixa de volume (LU) pelo filtro ebur128 do ffmpeg. */
export function loudness(src, { from = 0, dur = 0 } = {}) {
  const log = String(ff([...(from ? ['-ss', String(from)] : []), '-i', src, ...(dur ? ['-t', String(dur)] : []), '-af', 'ebur128=peak=true', '-f', 'null', '-']).stderr);
  const num = (re) => Number([...log.matchAll(re)].at(-1)?.[1]);
  return { lufs: num(/I:\s+(-?[\d.]+) LUFS/g), lra: num(/LRA:\s+(-?[\d.]+) LU/g), peak: num(/Peak:\s+(-?[\d.]+) dBFS/g) };
}

/** Volume momentaneo (janela de 400 ms, a cada 100 ms) de um PCM estereo 44,1 kHz, via ebur128. */
export function momentary(stereo, sr = 44100) {
  const log = String(ff(['-f', 'f32le', '-ar', String(sr), '-ac', '2', '-i', '-', '-af', 'ebur128=framelog=info', '-f', 'null', '-'], Buffer.from(stereo.buffer, stereo.byteOffset, stereo.byteLength)).stderr);
  return [...log.matchAll(/t:\s*([\d.]+)\s+TARGET.*?M:\s*(-?[\d.]+|-inf)/g)].map((m) => ({ t: Number(m[1]), m: m[2] === '-inf' ? -70 : Number(m[2]) }));
}

// ---------- detector independente (dominio do tempo), usado para conferir a grade ----------
/** Ataques no grave (30-150 Hz) de um PCM mono: inicio de cada golpe com ~1 ms de precisao e a subida em dB. */
export function lowOnsets(y, sr = 44100) {
  const k = (f) => 1 - Math.exp((-2 * Math.PI * f) / sr);
  const kh = k(30), kl = k(150), x = new Float32Array(y.length);
  let h = 0, l1 = 0, l2 = 0;
  for (let i = 0; i < y.length; i++) { h += kh * (y[i] - h); const v = y[i] - h; l1 += kl * (v - l1); l2 += kl * (l1 - l2); x[i] = l2; }
  const hop = Math.round(sr * 0.005), e = [];
  for (let i = 0; i + hop <= x.length; i += hop) { let s = 0; for (let j = i; j < i + hop; j++) s += x[j] * x[j]; e.push(10 * Math.log10(s / hop + 1e-12)); }
  const top = [...e].sort((a, b) => a - b)[Math.floor(e.length * 0.95)];
  const out = [];
  for (let i = 4; i < e.length; i++) {
    const base = Math.min(e[i - 4], e[i - 3], e[i - 2]), rise = e[i] - base;
    if (rise < 6 || e[i] < top - 18 || (out.length && i * hop - out.at(-1).i < 0.09 * sr)) continue;
    // inicio do golpe: primeira amostra em que o envelope passa da metade do pico dos 15 ms seguintes
    const a = (i - 2) * hop, b = Math.min(x.length, (i + 3) * hop);
    let peak = 0; for (let j = a; j < b; j++) peak = Math.max(peak, Math.abs(x[j]));
    let env = 0, t = a;
    for (let j = a; j < b; j++) { env += 0.2 * (Math.abs(x[j]) - env); if (env > peak * 0.35) { t = j; break; } }
    out.push({ i: i * hop, t: t / sr, rise });
  }
  return out;
}

// ---------- FFT e envelope de ataques ----------
function fftSetup(n) {
  const rev = new Uint32Array(n), bits = Math.log2(n);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = -Math.sin((2 * Math.PI * i) / n); }
  return { rev, cos, sin };
}
function fft(re, im, { rev, cos, sin }) {
  const n = re.length;
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let s = 0; s < n; s += size) for (let k = 0; k < half; k++) {
      const wr = cos[k * step], wi = sin[k * step], a = s + k, b = a + half;
      const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
    }
  }
}

/** Fluxo espectral (ataques) em toda a faixa e so no grave (< 200 Hz: bumbo), mais o nivel RMS por quadro. */
export function onsets(x) {
  const frames = Math.max(0, Math.floor((x.length - N) / HOP) + 1);
  const all = new Float32Array(frames), low = new Float32Array(frames), rms = new Float32Array(frames), spec = new Float32Array(frames * NB);
  const setup = fftSetup(N), win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const re = new Float64Array(N), im = new Float64Array(N), bins = Math.round((8000 * N) / SR), lowBins = Math.round((200 * N) / SR);
  let prev = new Float64Array(bins), cur = new Float64Array(bins);
  const band = Int32Array.from({ length: bins }, (_, k) => Math.min(NB - 1, Math.max(0, Math.floor(NB * Math.log((k * SR) / N / 80) / Math.log(6000 / 80)))));
  for (let f = 0; f < frames; f++) {
    let s2 = 0;
    for (let i = 0; i < N; i++) { const v = x[f * HOP + i]; re[i] = v * win[i]; im[i] = 0; if (i >= N / 2 - HOP / 2 && i < N / 2 + HOP / 2) s2 += v * v; }
    rms[f] = Math.sqrt(s2 / HOP);
    fft(re, im, setup);
    let a = 0, l = 0;
    for (let k = 1; k < bins; k++) {
      cur[k] = Math.log1p(100 * Math.hypot(re[k], im[k]));
      const d = cur[k] - prev[k];
      if (d > 0) { a += d; if (k <= lowBins) l += d; }
      spec[f * NB + band[k]] += cur[k];
    }
    all[f] = a; low[f] = l;
    [prev, cur] = [cur, prev];
  }
  return { all: normalize(all), low: normalize(low), rms, spec };
}

/** Tira a media local (1 s) e divide pelo desvio: so os picos sobram. */
function normalize(e) {
  const w = Math.round(FPS / 2), out = new Float32Array(e.length);
  let sum = 0;
  const pre = new Float64Array(e.length + 1);
  for (let i = 0; i < e.length; i++) pre[i + 1] = pre[i] + e[i];
  for (let i = 0; i < e.length; i++) {
    const a = Math.max(0, i - w), b = Math.min(e.length, i + w + 1);
    out[i] = Math.max(0, e[i] - (pre[b] - pre[a]) / (b - a));
    sum += out[i] * out[i];
  }
  const sd = Math.sqrt(sum / (e.length || 1)) || 1;
  for (let i = 0; i < e.length; i++) out[i] /= sd;
  return out;
}

/** Periodo da batida (em quadros) pela autocorrelacao do envelope, com preferencia suave por 120 bpm. */
export function tempo(env) {
  const lo = Math.floor((FPS * 60) / 200), hi = Math.ceil((FPS * 60) / 60);
  const ac = new Float64Array(hi + 2);
  for (let lag = lo - 1; lag <= hi + 1; lag++) { let s = 0; for (let i = lag; i < env.length; i++) s += env[i] * env[i - lag]; ac[lag] = s / (env.length - lag); }
  let best = lo, score = -1;
  for (let lag = lo; lag <= hi; lag++) {
    const bpm = (60 * FPS) / lag, w = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.8) ** 2);
    // reforca o periodo com os harmonicos (2x e 0,5x) para nao cair numa subdivisao
    const v = w * (ac[lag] + 0.5 * (ac[Math.min(hi + 1, lag * 2)] || 0) + 0.5 * (ac[Math.round(lag / 2)] || 0));
    if (v > score) { score = v; best = lag; }
  }
  const a = ac[best - 1], b = ac[best], c = ac[best + 1], den = a - 2 * b + c;
  return best + (den < 0 ? (0.5 * (a - c)) / den : 0);
}

/** Suaviza o envelope (gaussiana, sigma em quadros): o pico deixa de depender de um quadro so. */
function smooth(e, sigma = 1.5) {
  const r = Math.ceil(sigma * 3), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-0.5 * ((i - r) / sigma) ** 2));
  const ks = k.reduce((s, v) => s + v, 0), out = new Float32Array(e.length);
  for (let i = 0; i < e.length; i++) { let s = 0; for (let j = -r; j <= r; j++) s += (e[i + j] || 0) * k[j + r]; out[i] = s / ks; }
  return out;
}

/** Grade global: periodo (quadros) e fase que mais concentram os ataques quando a faixa e dobrada no periodo. */
export function gridFit(E, p0, span = 0.015) {
  const fold = (p) => {
    const nb = Math.round(p * 4), h = new Float64Array(nb);
    for (let i = 0; i < E.length; i++) if (E[i] > 0) h[Math.floor(((i % p) / p) * nb) % nb] += E[i];
    let best = -1, arg = 0;
    for (let b = 0; b < nb; b++) { const v = h[(b + nb - 1) % nb] + 2 * h[b] + h[(b + 1) % nb]; if (v > best) { best = v; arg = b; } }
    return { score: best, phase: ((arg + 0.5) / nb) * p };
  };
  let best = { score: -1 }, bp = p0;
  for (let r = -span; r <= span; r += 2e-4) { const f = fold(p0 * (1 + r)); if (f.score > best.score) { best = f; bp = p0 * (1 + r); } }
  const c = bp;
  for (let r = -2.5e-4; r <= 2.5e-4; r += 5e-6) { const f = fold(c * (1 + r)); if (f.score > best.score) { best = f; bp = c * (1 + r); } }
  return { period: bp, phase: best.phase };
}

/**
 * Batidas na grade global com um desvio local que acompanha a musica (janela de 32 batidas a cada 8), preso a
 * +-12% da batida em volta da grade global: segue um andamento que escorrega pouco sem ser arrastado para a sincope.
 */
export function localBeats(E, period, phase) {
  const at2 = (f) => { const i = Math.floor(f), u = f - i; return (E[i] || 0) * (1 - u) + (E[i + 1] || 0) * u; };
  const k0 = Math.ceil(-phase / period), k1 = Math.floor((E.length - 1 - phase) / period);
  const marks = [];
  let prev = 0;
  for (let c = k0; c <= k1; c += 8) {
    let best = -1, arg = prev, total = 0;
    for (let d = -0.12 * period; d <= 0.12 * period; d += 0.1) {
      let s = 0;
      for (let k = Math.max(k0, c - 16); k <= Math.min(k1, c + 16); k++) s += at2(phase + k * period + d);
      total += s;
      if (s > best) { best = s; arg = d; }
    }
    if (best > 1e-6) prev = arg; // janela sem ataque (silencio): mantem o desvio
    marks.push([c, prev]);
  }
  const offAt = (k) => {
    if (marks.length < 2) return marks[0]?.[1] || 0;
    let i = marks.findIndex(([c]) => c > k);
    if (i <= 0) return i === 0 ? marks[0][1] : marks.at(-1)[1];
    const [ca, da] = marks[i - 1], [cb, db] = marks[i];
    return da + ((db - da) * (k - ca)) / (cb - ca);
  };
  const beats = [];
  for (let k = k0; k <= k1; k++) beats.push(phase + k * period + offAt(k));
  return beats;
}

const at = (e, f) => { const i = Math.floor(f), u = f - i; return (e[i] || 0) * (1 - u) + (e[i + 1] || 0) * u; };
const peakNear = (e, f, r = 3) => { let m = 0; for (let k = -r; k <= r; k++) m = Math.max(m, at(e, f + k)); return m; };

/** Analise completa de um PCM mono (SR): batidas, compassos (fase do "1" pelo bumbo) e confianca de cada coisa. */
export function analyze(x) {
  const { all, low, rms, spec } = onsets(x);
  // o grave manda na fase (bumbo na batida); o agudo sozinho puxaria para o chimbal do contratempo
  const env = Float32Array.from(all, (v, i) => 0.5 * v + low[i]);
  const period = tempo(env);
  const E = smooth(env);
  const grid = gridFit(E, period);
  let beats = localBeats(E, grid.period, grid.phase);
  // batida no contratempo? compara o ataque nas batidas com o ataque entre elas
  const on = beats.reduce((s, b) => s + peakNear(env, b), 0), off = beats.slice(1).reduce((s, b, i) => s + peakNear(env, (b + beats[i]) / 2), 0);
  if (off > on * 1.15) beats = beats.slice(1).map((b, i) => (b + beats[i]) / 2);
  // fase do compasso (4/4), por tres indicios somados em cada uma das 4 fases: o bumbo na batida, a troca de
  // harmonia/timbre (o acorde muda no "1") e a entrada de secao (o volume sobe de uma vez num "1")
  const novelty = beatNovelty(spec, beats);
  const lv = (f0, f1) => { let q = 0; const i0 = Math.max(0, Math.round(f0)), i1 = Math.min(rms.length, Math.round(f1)); for (let i = i0; i < i1; i++) q += rms[i] * rms[i]; return 10 * Math.log10(q / Math.max(1, i1 - i0) + 1e-12); };
  const rise = beats.map((b) => Math.max(0, lv(b, b + 2 * grid.period) - lv(b - 2 * grid.period, b) - 1.5));
  const votes = { kick: [0, 0, 0, 0], harmony: [0, 0, 0, 0], section: [0, 0, 0, 0] };
  beats.forEach((b, i) => { votes.kick[i % 4] += peakNear(low, b, 2) + 0.25 * peakNear(all, b, 2); votes.harmony[i % 4] += novelty[i]; votes.section[i % 4] += rise[i]; });
  const unitize = (v) => { const m = v.reduce((p, q) => p + q, 0) / 4 || 1; return v.map((q) => q / m - 1); }; // quanto cada fase passa da media
  const parts = Object.fromEntries(Object.entries(votes).map(([k, v]) => [k, unitize(v)]));
  const mean = [0, 1, 2, 3].map((i) => parts.kick[i] + parts.harmony[i] + 2 * parts.section[i]);
  const phase = mean.indexOf(Math.max(...mean));
  const second = Math.max(...mean.filter((_, i) => i !== phase));
  const downbeatConf = (mean[phase] - second) / (Math.abs(mean[phase]) + 1e-9);
  const agree = Object.values(parts).filter((v) => v.indexOf(Math.max(...v)) === phase).length; // quantos indicios concordam
  // regularidade: quanto o envelope bate na grade contra o contratempo
  const beatConf = on / (on + off || 1);
  const bpm = (60 * FPS) / grid.period;
  const sec = (f) => f / FPS + ONSET_LAG;
  const k0 = Math.round((beats[0] - grid.phase) / grid.period), drift = Math.max(...beats.map((b, i) => Math.abs(b - grid.phase - (k0 + i) * grid.period))) / FPS;
  const downbeats = beats.filter((_, i) => i % 4 === phase).map(sec);
  return { bpm, beats: beats.map(sec), downbeats, downbeatConf, agree, votes: parts, beatConf, drift, env, low, rms, period: grid.period / FPS };
}

/** Quanto o espectro medio de cada batida difere do da batida anterior (distancia de cosseno). */
function beatNovelty(spec, beats) {
  const mean = beats.map((b, i) => {
    const a = Math.round(b), e = Math.round(beats[i + 1] ?? b + (b - (beats[i - 1] ?? b - 80))), v = new Float64Array(NB);
    for (let f = a; f < e; f++) for (let k = 0; k < NB; k++) v[k] += spec[f * NB + k] || 0;
    let m = 0; for (let k = 0; k < NB; k++) m += v[k]; m /= NB;
    for (let k = 0; k < NB; k++) v[k] -= m; // so a forma do espectro
    return v;
  });
  return mean.map((v, i) => {
    if (!i) return 0;
    const u = mean[i - 1]; let d = 0, nu = 0, nv = 0;
    for (let k = 0; k < NB; k++) { d += u[k] * v[k]; nu += u[k] * u[k]; nv += v[k] * v[k]; }
    return 1 - d / Math.sqrt(nu * nv + 1e-12);
  });
}

/** Nivel RMS em dB de [t0, t1) segundos (do envelope por quadro). */
export function level(rms, t0, t1) {
  const a = Math.max(0, Math.round(t0 * FPS)), b = Math.min(rms.length, Math.round(t1 * FPS));
  let s = 0; for (let i = a; i < b; i++) s += rms[i] * rms[i];
  return 10 * Math.log10(s / Math.max(1, b - a) + 1e-12);
}

/** Bandas de um trecho (grave/medio/agudo em dB) para comparar compassos. */
function bands(x, t0, t1) {
  const a = Math.max(0, Math.round(t0 * SR)), b = Math.min(x.length, Math.round(t1 * SR));
  let lp = 0, lp2 = 0, sl = 0, sm = 0, sh = 0, prev = 0;
  const k1 = 1 - Math.exp((-2 * Math.PI * 250) / SR), k2 = 1 - Math.exp((-2 * Math.PI * 2500) / SR);
  for (let i = a; i < b; i++) {
    const v = x[i]; lp += k1 * (v - lp); lp2 += k2 * (v - lp2);
    sl += lp * lp; sm += (lp2 - lp) ** 2; sh += (v - lp2) ** 2; prev = v;
  }
  const n = Math.max(1, b - a), db = (s) => 10 * Math.log10(s / n + 1e-12);
  return [db(sl), db(sm), db(sh)];
}

/** Ajuste fino (sub-quadro) de um compasso B contra o compasso A: correlacao do envelope de ataque, +-15 ms. */
export function fineLag(x, a, b, span = 0.4, maxLag = 0.015) {
  const hp = (t) => {
    const i0 = Math.round((t - span) * SR), n = Math.round(2 * span * SR), out = new Float32Array(n);
    let p = 0, e = 0;
    for (let i = 0; i < n; i++) { const v = x[i0 + i] || 0, d = v - p; p = v; e += 0.05 * (Math.abs(d) - e); out[i] = e; }
    return out;
  };
  const A = hp(a), B = hp(b), L = Math.round(maxLag * SR);
  let best = 0, lag = 0, na = 0, nb = 0;
  for (let i = 0; i < A.length; i++) { na += A[i] * A[i]; nb += B[i] * B[i]; }
  for (let l = -L; l <= L; l++) {
    let s = 0;
    for (let i = L; i < A.length - L; i++) s += A[i] * B[i + l];
    if (s > best) { best = s; lag = l; }
  }
  return { lag: lag / SR, corr: best / Math.sqrt(na * nb + 1e-12) };
}

/**
 * Escolhe o loop em compassos inteiros: loopStart e loopEnd sao "1"s com N compassos entre eles (N multiplo de 4),
 * loopStart no trecho cheio (depois de `bodyHint`, ate 40% da faixa) e loopEnd antes de `usable` s. Entre os pares
 * sem salto (volume do compasso que sai contra o que entra ate 1 dB, timbre do que viria depois do corte perto do
 * que toca no lugar), fica o loop mais longo. `go` e o "1" de mais impacto (entrada de secao) que cai no VAI.
 */
export function chooseLoop(a, x, { usable, bodyHint = 0, xf = 0.2, lead = 3.6, maxJump = 0.7 } = {}) {
  const D = a.downbeats.filter((d) => d + 0.05 < usable);
  if (D.length < 9) throw new Error('faixa curta demais para um loop de 8 compassos');
  const bar = (D.at(-1) - D[0]) / (D.length - 1);
  const med = level(a.rms, 0, usable);
  const lv = D.map((d, i) => level(a.rms, d, D[i + 1] ?? d + bar)); // nivel de cada compasso
  const full = (i) => lv[i] > med - 3 && (lv[i + 1] ?? lv[i]) > med - 3;
  const feat = D.map((d) => bands(x, d, Math.min(usable, d + 2 * bar))); // timbre dos 2 compassos a partir de cada "1"
  const dist = (p, q) => Math.hypot(...p.map((v, k) => v - q[k]));
  // volume percebido (aprox. da curva K do ebur128: grave -3 dB, agudo +2 dB) nos 2 s antes do corte e depois do loopStart
  const kdb = (b) => 10 * Math.log10(0.5 * 10 ** (b[0] / 10) + 10 ** (b[1] / 10) + 1.6 * 10 ** (b[2] / 10));
  const before = D.map((d) => kdb(bands(x, d - 2, d - 0.2))), after = D.map((d) => kdb(bands(x, d + 0.2, Math.min(usable, d + 2))));
  const cands = [];
  for (const limit of [0.4, 1]) for (let i = 0; i < D.length && !(limit === 1 && cands.length); i++) { // faixa curta: o inicio pode ir alem de 40%
    if (D[i] < Math.max(xf + 0.05, bodyHint - bar / 2) || D[i] > limit * usable || !full(i)) continue;
    for (let j = i + 8; j < D.length; j += 4) {
      const jump = Math.abs(before[j] - after[i]); // o que sai contra o que entra
      // perto do fim do arquivo compara so o pedaco que existe depois do corte com o mesmo tanto depois do loopStart
      const room = usable - D[j];
      if (room < 0.5 * bar) continue;
      const timbre = room >= 2 * bar ? dist(feat[j], feat[i]) : dist(bands(x, D[j], usable), bands(x, D[i], D[i] + room));
      cands.push({ i, j, jump, timbre, len: D[j] - D[i] });
    }
  }
  if (!cands.length) throw new Error('nenhum par de compassos para o loop');
  const best = Math.min(...cands.map((c) => c.timbre + c.jump));
  const good = cands.filter((c) => c.jump <= maxJump && c.timbre <= best + 2);
  const pick = good.length ? good.reduce((p, c) => (c.len > p.len + 1e-6 ? c : p)) : cands.reduce((p, c) => (c.timbre + c.jump < p.timbre + p.jump ? c : p));
  if (process.env.LOOP_DEBUG) console.log('   pares', cands.length, 'bons', good.length, 'melhor', best.toFixed(1), 'escolhido', pick);
  let loopStart = D[pick.i], loopEnd = D[pick.j];
  const fine = fineLag(x, loopStart, loopEnd);
  if (fine.corr > 0.6 && Math.abs(fine.lag) < 0.012) loopEnd += fine.lag; // no limite da busca o pico e falso
  // VAI: o primeiro "1" de frase (a cada 4 compassos do loopStart) com folga para a contagem; se houver uma entrada
  // de secao clara (volume sobe 3 dB ou mais) nos primeiros 40 s do loop, ela
  const rise = (k) => (lv[k] ?? 0) - (lv[k - 1] ?? lv[k]);
  // sem entrada clara, o "1" de frase de ataque mais forte (bumbo) nos primeiros 24 s
  const hit = (k) => peakNear(a.env, (D[k] - ONSET_LAG) * FPS, 2);
  let go = null, drop = null;
  for (let k = pick.i; k < pick.j && D[k] < Math.max(lead, loopStart) + 40; k += 4) {
    if (D[k] < lead) continue;
    if (D[k] < Math.max(lead, loopStart) + 24 && (go === null || hit(k) > hit(go) * 1.2)) go = k;
    if (rise(k) >= 3 && (drop === null || rise(k) > rise(drop))) drop = k;
  }
  if (drop !== null) go = drop;
  if (go === null) go = D.findIndex((d) => d >= Math.max(lead, loopStart));
  const goT = D[go];
  return { loopStart, loopEnd, go: goT, goRise: rise(go), bars: pick.j - pick.i, bar, jump: pick.jump, timbre: pick.timbre, fine, downbeats: D.filter((d) => d >= loopStart - 1e-6 && d <= loopEnd + 1e-6) };
}
