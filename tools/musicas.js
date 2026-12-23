// Prepara as musicas de partida: node tools/musicas.js <pasta com os audios> public/host/music
// Para cada arquivo: iguala o volume, corta silencio e fade das pontas, casa o fim com o comeco (na batida)
// com crossfade e grava um MP3 com folga dos dois lados. O index.json guarda o periodo de cada loop.
// Depois analisa o ritmo de cada MP3 (tools/beats.js) e grava no index.json o que o jogo usa (1.2): bpm, beat (s),
// loopStart/loopEnd ("1"s de compasso com N compassos inteiros entre eles), xf (emenda que o audio.js grava no
// buffer), go (o tempo forte que cai no VAI), downbeats (os "1"s do loop), lufs e a confianca da deteccao.
// start/length continuam com o sentido antigo (o audio.js publicado ainda os le).
// So reanalisar os MP3 que ja existem, sem recodificar: node tools/musicas.js --analisar public/host/music [01.mp3 ...]
// A pasta de saida fica fora do git (repositorio publico). Usa C:/ffmpeg/bin/ffmpeg.exe ou o ffmpeg do PATH.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ff, decode as decodeMono, analyze, chooseLoop, loudness, momentary } from './beats.js';

const SR = 44100, HOP = 441, XF = 2, GUARD = 0.5; // HOP = 10 ms; XF = crossfade; GUARD = folga (s)
export const XF_SEAM = 0.2; // emenda cruzada (s) que o audio.js grava no buffer antes do loopEnd

/** Estereo intercalado a 44,1 kHz, em -15 LUFS. */
function decode(src) {
  const log = String(ff(['-i', src, '-af', 'ebur128', '-f', 'null', '-']).stderr);
  const gain = -15 - Number([...log.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1)[1]);
  const raw = ff(['-i', src, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.89:level=false`, '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-']).stdout;
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}

function envelope(x) {
  return Array.from({ length: Math.floor(x.length / 2 / HOP) }, (_, i) => {
    let s = 0;
    for (let j = i * HOP * 2; j < (i + 1) * HOP * 2; j += 2) s += ((x[j] + x[j + 1]) / 2) ** 2;
    return Math.sqrt(s / HOP + 1e-12);
  });
}

const avg = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const unit = (a) => { const m = avg(a), c = a.map((v) => v - m), l = Math.hypot(...c) + 1e-9; return c.map((v) => v / l); };

/** A introducao toca uma vez; o loop volta para S, onde a musica ja esta cheia.
 *  Devolve x[0..P] intacto, a emenda (XF s: fim caindo, trecho de S subindo) e a folga depois dela. */
function makeLoop(x) {
  const all = envelope(x);
  const med = [...all].sort((a, b) => a - b)[all.length >> 1];
  const smooth = all.map((_, i) => avg(all.slice(Math.max(0, i - 50), i + 50))); // media de 1 s
  const first = all.findIndex((v) => v > med * 0.03); // no comeco so sai silencio de verdade
  const last = smooth.findLastIndex((v) => v > med * 0.6); // no fim sai tambem o fade
  x = x.subarray(first * HOP * 2, (last + 1) * HOP * 2);
  const e = envelope(x);
  const onset = e.map((v, i) => Math.max(0, Math.log(v + 1e-4) - Math.log((e[i - 1] ?? 0) + 1e-4))); // ataques: onde cai a batida
  const n = Math.round((XF * SR) / HOP);
  const body = e.findIndex((_, i) => i < Math.min(4000, e.length * 0.2) && avg(e.slice(i, i + 200)) > med * 0.8); // introducao: ate 40 s ou 20% da faixa
  const from = Math.max(0, body);
  const head = unit(onset.slice(from, from + n));
  let best = -2, end = onset.length;
  for (let i = onset.length; i >= onset.length - 1200; i--) { // melhor corte nos ultimos 12 s, sem cair em trecho baixo
    if (avg(e.slice(i - n, i)) < med * 0.6) continue;
    const score = unit(onset.slice(i - n, i)).reduce((s, v, j) => s + v * head[j], 0);
    if (score > best) { best = score; end = i; }
  }
  const k = XF * SR, stop = end * HOP, P = stop - k, g = GUARD * SR, S = from * HOP;
  const data = new Float32Array((P + k + g) * 2);
  data.set(x.subarray(0, P * 2));
  for (let i = 0; i < k; i++) {
    const a = (i / k) * (Math.PI / 2);
    for (let c = 0; c < 2; c++) data[(P + i) * 2 + c] = x[(P + i) * 2 + c] * Math.cos(a) + x[(S + i) * 2 + c] * Math.sin(a);
  }
  data.set(x.subarray((S + k) * 2, (S + k + g) * 2), (P + k) * 2);
  const rel = (from, to) => (avg(e.slice(from, to)) / med).toFixed(2);
  const info = `corte inicio ${(first * HOP / SR).toFixed(1)}s, fim ${((all.length - first) * HOP - stop) / SR | 0}s; batida ${best.toFixed(2)}; `
    + `volume antes da emenda 6s/3s/1s ${rel(end - 600, end)}/${rel(end - 300, end)}/${rel(end - 100, end)}, depois ${rel(from, from + 300)} (loop volta em ${(S / SR).toFixed(1)}s)`;
  return { data, start: S / SR, length: (P - S) / SR, info };
}

/** Ritmo e volume de um MP3 ja pronto: so usa [0, start + length] (depois disso vem a emenda antiga). */
export function analyzeTrack(file, { start = 0, length } = {}) {
  const usable = start + length;
  const x = decodeMono(file, { dur: usable });
  const a = analyze(x);
  const L = chooseLoop(a, x, { usable, bodyHint: start, xf: XF_SEAM });
  const loud = loudness(file, { dur: usable });
  // degrau de volume no corte, medido como o ouvido mede (ebur128, 2 s de cada lado); o audio.js nivela com uma rampa
  const mom = (from) => { const M = momentary(decodeMono(file, { sr: 48000, ch: 2, from, dur: 2.4 }), 48000).filter((q) => q.t > 0.4 && q.m > -60); return M.reduce((p, q) => p + q.m, 0) / (M.length || 1); };
  const seamDb = Math.round((mom(L.loopStart) - mom(L.loopEnd - 2.4)) * 100) / 100;
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  return {
    bpm: Math.round(a.bpm * 1000) / 1000, beat: r4(a.period), bar: r4(L.bar), loopStart: r4(L.loopStart), loopEnd: r4(L.loopEnd),
    bars: L.bars, xf: XF_SEAM, go: r4(L.go), downbeats: L.downbeats.map(r4), lufs: loud.lufs, peak: loud.peak, seamDb,
    conf: { compasso: Math.round(a.downbeatConf * 100) / 100, indicios: a.agree, batida: Math.round(a.beatConf * 100) / 100, desvioMs: Math.round(a.drift * 1000) },
    info: `salto ${L.jump.toFixed(2)} dB, timbre ${L.timbre.toFixed(1)}, ajuste fino ${(L.fine.lag * 1000).toFixed(1)} ms (corr ${L.fine.corr.toFixed(2)}), subida no VAI ${L.goRise.toFixed(1)} dB`,
  };
}

function report(t) {
  console.log(t.file, `${t.bpm} bpm, loop ${t.loopStart}-${t.loopEnd} s (${t.bars} compassos), VAI em ${t.go} s, ${t.lufs} LUFS; ${t.info}; confianca do compasso ${t.conf.compasso} (${t.conf.indicios}/3 indicios)`);
}

const args = process.argv.slice(2);
if (args[0] === '--analisar') {
  const dir = args[1] || 'public/host/music', only = args.slice(2);
  const list = JSON.parse(readFileSync(path.join(dir, 'index.json'), 'utf8'));
  for (const t of list) {
    if (only.length && !only.includes(t.file)) continue;
    Object.assign(t, analyzeTrack(path.join(dir, t.file), t));
    report(t);
    writeFileSync(path.join(dir, 'index.json'), JSON.stringify(list)); // grava a cada faixa (a 08 demora)
  }
} else if (args.length === 2 && existsSync(args[0])) {
  const [src, out] = args;
  mkdirSync(out, { recursive: true });
  const tracks = readdirSync(src).sort().map((f, i) => {
    const { data, start, length, info } = makeLoop(decode(path.join(src, f)));
    const file = `${String(i + 1).padStart(2, '0')}.mp3`;
    ff(['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-', '-b:a', '160k', path.join(out, file)], Buffer.from(data.buffer));
    console.log(file, `${length.toFixed(2)}s`, info);
    return { file, start, length, ...analyzeTrack(path.join(out, file), { start, length }) };
  });
  writeFileSync(path.join(out, 'index.json'), JSON.stringify(tracks));
  tracks.forEach(report);
}
