// Baixa e prepara as musicas do baile do Rio de Janeiro: node tools/baile.js
// Usa yt-dlp para baixar os audios do YouTube em tmp/baile-src/ e ffmpeg para recortar os trechos exatos,
// remover fade-out/silencio final nos trechos abertos, normalizar em -15 LUFS e gerar MP3 + index.json
// em public/host/music/baile/ (fora do git porque public/host/music/ esta no .gitignore).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ff, FFMPEG, loudness } from './beats.js';

const SR = 44100;
const HOP = 441; // 10 ms
const TARGET_LUFS = -15;
const SRC_DIR = path.resolve('tmp/baile-src');
const OUT_DIR = path.resolve('public/host/music/baile');

const SOURCES = {
  harmonia: {
    query: 'ytsearch1:Dj Darge HARMONIA MANDELADA',
    title: 'HARMONIA MANDELADA - Dj Darge',
  },
  senta128: {
    query: 'ytsearch1:DJ Japão MISSIATTO DJ Cali Yuri Redicopa SENTA EM 128 BPM',
    title: 'SENTA EM 128 BPM - DJ Japão, MISSIATTO, DJ Cali, Yuri Redicopa',
  },
  submundo: {
    query: 'ytsearch1:Dj Clei DJ LL Mc Jhey Submundo Bailão',
    title: 'Submundo Bailão - Dj Clei, DJ LL, Mc Jhey, Submundo808',
  },
};

const CLIPS = [
  { file: '01.mp3', source: 'harmonia', start: 2, end: 35, trimEnd: false, label: 'HARMONIA MANDELADA (0:02-0:35)' },
  { file: '02.mp3', source: 'harmonia', start: 89, end: null, trimEnd: true, label: 'HARMONIA MANDELADA (1:29-fim)' },
  { file: '03.mp3', source: 'senta128', start: 60, end: null, trimEnd: true, label: 'SENTA EM 128 BPM (1:00-fim)' },
  { file: '04.mp3', source: 'submundo', start: 53, end: 79, trimEnd: false, label: 'Submundo Bailão (0:53-1:19)' },
];

function runYtDlp(args) {
  let r = spawnSync('python', ['-m', 'yt_dlp', ...args], { stdio: 'inherit' });
  if (r.error) r = spawnSync('yt-dlp', args, { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`yt-dlp falhou (codigo ${r.status})`);
}

function findSourceFile(key) {
  if (!existsSync(SRC_DIR)) return null;
  const f = readdirSync(SRC_DIR).find((n) => n.startsWith(`${key}.`) && !n.endsWith('.part'));
  return f ? path.join(SRC_DIR, f) : null;
}

function downloadSources() {
  mkdirSync(SRC_DIR, { recursive: true });
  const files = {};
  const ffDir = path.dirname(FFMPEG);
  for (const [key, src] of Object.entries(SOURCES)) {
    let f = findSourceFile(key);
    if (!f) {
      console.log(`Baixando ${src.title}...`);
      const outTpl = path.join(SRC_DIR, `${key}.%(ext)s`);
      const args = [
        '-f', 'bestaudio/best',
        '--no-playlist',
        '--js-runtimes', `node:${process.execPath}`,
        '-o', outTpl,
        ...(ffDir && ffDir !== '.' ? ['--ffmpeg-location', ffDir] : []),
        src.query,
      ];
      runYtDlp(args);
      f = findSourceFile(key);
      if (!f) throw new Error(`Arquivo baixado nao encontrado para ${key}`);
    } else {
      console.log(`Usando cache local: ${path.basename(f)}`);
    }
    files[key] = f;
  }
  return files;
}

function envelope(pcm) {
  const n = Math.floor(pcm.length / 2 / HOP);
  const env = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = i * HOP * 2; j < (i + 1) * HOP * 2; j += 2) {
      const m = (pcm[j] + pcm[j + 1]) * 0.5;
      s += m * m;
    }
    env[i] = Math.sqrt(s / HOP + 1e-12);
  }
  return env;
}

/** Remove fade-out e silencio do fim para a transicao nao cair o volume. */
function trimTrailingFade(pcm) {
  const env = envelope(pcm);
  if (env.length < 200) return pcm;
  const sorted = [...env].sort((a, b) => a - b);
  const med = sorted[sorted.length >> 1];
  let last = env.length - 1;
  for (let i = env.length - 1; i >= 100; i--) {
    let s = 0;
    const a = Math.max(0, i - 50);
    const b = Math.min(env.length, i + 50);
    for (let j = a; j < b; j++) s += env[j];
    if (s / (b - a) > med * 0.58) {
      last = i;
      break;
    }
  }
  const endSamples = Math.min(pcm.length, (last + 1) * HOP * 2);
  return pcm.subarray(0, endSamples);
}

function buildClip(srcFile, clip) {
  const sliceArgs = ['-ss', String(clip.start), '-i', srcFile];
  if (clip.end != null) sliceArgs.push('-t', String(clip.end - clip.start));

  // Decodifica para PCM estereo 44.1 kHz
  const raw = ff([...sliceArgs, '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-']).stdout;
  let pcm = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  if (clip.trimEnd) pcm = trimTrailingFade(pcm);

  // Mede LUFS do trecho recortado e normaliza em -15 LUFS
  const pcmBuf = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const log = String(ff(['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], pcmBuf).stderr);
  const measured = Number([...log.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1)?.[1] ?? TARGET_LUFS);
  const gainDb = TARGET_LUFS - measured;

  const outFile = path.join(OUT_DIR, clip.file);
  ff(
    [
      '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-',
      '-af', `volume=${gainDb.toFixed(2)}dB,alimiter=limit=0.89:level=false`,
      '-b:a', '160k',
      outFile,
    ],
    pcmBuf
  );

  const duration = Math.round((pcm.length / 2 / SR) * 1000) / 1000;
  const finalLoud = loudness(outFile);
  console.log(`${clip.file} | ${clip.label} | ${duration.toFixed(2)}s | ${finalLoud.lufs.toFixed(1)} LUFS`);
  return {
    file: clip.file,
    title: clip.label,
    duration,
    lufs: finalLoud.lufs,
  };
}

function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const sources = downloadSources();
  const manifest = CLIPS.map((clip) => buildClip(sources[clip.source], clip));
  writeFileSync(path.join(OUT_DIR, 'index.json'), JSON.stringify(manifest, null, 2));
  console.log(`\nPronto: ${manifest.length} faixas em ${OUT_DIR}`);
}

main();
