// Prepara as musicas de partida: node tools/musicas.js <pasta com os audios> public/host/music
// Para cada arquivo: iguala o volume, corta silencio e fade das pontas, casa o fim com o comeco (na batida)
// com crossfade e grava um MP3 com folga dos dois lados. O index.json guarda o periodo de cada loop.
// A pasta de saida fica fora do git (repositorio publico). Precisa de ffmpeg no PATH.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const SR = 44100, HOP = 441, XF = 2, GUARD = 0.5; // HOP = 10 ms; XF = crossfade; GUARD = folga (s)

function ff(args, input) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-y', ...args], { input, maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(String(r.stderr));
  return r;
}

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

const [src, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const tracks = readdirSync(src).sort().map((f, i) => {
  const { data, start, length, info } = makeLoop(decode(path.join(src, f)));
  const file = `${String(i + 1).padStart(2, '0')}.mp3`;
  ff(['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-', '-b:a', '160k', path.join(out, file)], Buffer.from(data.buffer));
  console.log(file, `${length.toFixed(2)}s`, info);
  return { file, start, length };
});
writeFileSync(path.join(out, 'index.json'), JSON.stringify(tracks));
