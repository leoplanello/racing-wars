// node tools/check-som.mjs [pistas=rio,fazenda,desert,test-v1]  -- musica com o jogo inteiro no Chrome headless (1.7.1).
// Mede o volume que sai do barramento de musica (analisador em paralelo, nao muda o som) e o estado do audio na
// introducao, contagem, corrida, explosoes seguidas, acao grande, segunda rodada, reinicio, segunda partida e menu;
// tambem som suspenso sem ninguem chamar resume e o botao de mudo. Falha quando a musica deveria tocar e esta muda.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const tracks = (process.argv[2] || 'rio,fazenda,desert,test-v1').split(',');
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser, fail = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIN = 0.004; // rms minimo da musica tocando (a faixa mais baixa no barramento fica perto de 0,03)
try {
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--js-flags=--expose-gc'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 960, height: 540 });
  page.on('pageerror', (e) => { console.error('  [erro] ' + e.message); fail++; });
  page.on('console', (m) => { if (/musica|audio|decod/i.test(m.text())) console.log('  [page] ' + m.text()); });
  await page.goto(`http://127.0.0.1:${app.port}/?debug&q=low`);
  await page.waitForFunction(() => window.__rw && window.__start && window.__audio, { timeout: 60000 });
  await page.evaluate(async () => {
    const a = window.__audio;
    a.init();
    await a.ctx.resume();
    const an = a.ctx.createAnalyser(); an.fftSize = 4096; a.music.connect(an);
    const buf = new Float32Array(an.fftSize);
    window.__som = () => {
      an.getFloatTimeDomainData(buf);
      let q = 0; for (const v of buf) q += v * v;
      const g = window.__rw.game;
      return { phase: window.__rw.phase, st: g?.state, ctx: a.ctx.state, rms: Math.sqrt(q / buf.length), gain: a.music.gain.value, riff: a.riffBus.gain.value,
        src: !!a.trackSrc, file: a.track?.meta?.file || a.cur?.track?.file, mem: performance.memory?.usedJSHeapSize };
    };
    window.__addBot(); window.__addBot(); window.__addBot();
  });
  const som = () => page.evaluate(() => window.__som());
  // media de 6 leituras em 1,2 s (o intervalo entre batidas nao conta como silencio)
  const listen = async (label, want = true) => {
    let best = null;
    for (let i = 0; i < 6; i++) { const s = await som(); if (!best || s.rms > best.rms) best = s; await sleep(200); }
    const good = want ? best.rms > MIN : best.rms < MIN;
    if (!good) fail++;
    console.log(`${good ? 'OK   ' : 'FALHA'} ${label.padEnd(30)} rms ${best.rms.toFixed(4)}  ${best.phase}:${best.st}  ctx ${best.ctx}  ganho ${best.gain.toFixed(3)}  riff ${best.riff.toFixed(2)}  faixa ${best.file || '-'}${best.src ? '' : ' (parada)'}${best.mem ? `  heap ${(best.mem / 1e6).toFixed(0)} MB` : ''}`);
    return best;
  };
  const press = async (key) => { await page.keyboard.press(key); await sleep(150); };
  const until = (fn, arg, timeout = 120000) => page.waitForFunction(fn, { timeout, polling: 200 }, arg);

  for (const id of tracks) {
    console.log(`\n== ${id}`);
    await page.evaluate((t) => { window.__rw.trackId = t; }, id);
    const sel = await page.evaluate((t) => { const i = window.__tracks.findIndex((x) => x.id === t); window.__rw.trackIdx = i; return i; }, id);
    if (sel < 0) { console.log('FALHA pista nao encontrada'); fail++; continue; }
    await page.evaluate((t) => window.__start({ skipIntro: false, track: undefined, id: t }), id);
    await until(() => ['intro', 'game'].includes(window.__rw.phase) && window.__audio.musicOn);
    if (await page.evaluate(() => window.__rw.phase === 'intro')) { await sleep(3000); await listen('introducao'); }
    await until(() => window.__rw.game?.state === 'COUNTDOWN');
    await sleep(800); await listen('contagem');
    await until(() => window.__rw.game?.state === 'RACING');
    await sleep(5000); await listen('corrida');
    // 25 explosoes, uma a cada 0,3 s: durante e 2 s depois
    await page.evaluate(() => { let n = 0; const iv = setInterval(() => { window.__audio.boom('car'); if (++n >= 25) clearInterval(iv); }, 300); });
    await sleep(4000); await listen('durante 25 explosoes');
    await sleep(5500); await listen('2 s depois das explosoes');
    // acao grande (a primeira estrutura de pe)
    const big = await page.evaluate(() => { const g = window.__rw.game, s = g.big?.sites?.find((x) => x.state !== 'down'); if (!s) return false; g.big.arm(s, g, -1); return true; });
    if (big) { await sleep(2500); await listen('acao grande'); await until(() => !window.__rw.game?.frozen, undefined, 60000).catch(() => {}); await sleep(1500); await listen('depois da acao grande'); }
    // som suspenso pelo navegador, sem toque na tela (PC que dormiu, saida de som trocada)
    await page.evaluate(() => window.__audio.ctx.suspend());
    await sleep(2500); await listen('voltou da suspensao');
    // mudo e volta
    await page.evaluate(() => { window.__audio.boom('car'); window.__audio.setMuted('music', true); });
    await sleep(1200); await listen('mudo depois de explosao', false);
    await page.evaluate(() => window.__audio.setMuted('music', false));
    await sleep(800); await listen('mudo desligado');
    // segunda rodada: so um sobrevive
    await page.evaluate(() => { const g = window.__rw.game; for (const c of g.cars.slice(1)) if (c.alive) g.kill(c, 'teste'); });
    await until(() => window.__rw.game?.state === 'COUNTDOWN' || window.__rw.phase !== 'game', undefined, 60000).catch(() => {});
    await sleep(800); await listen('segunda rodada');
    // reinicio pelo menu de pausa
    await press('Escape'); await sleep(600); await listen('pausado', false);
    await press('ArrowDown'); await press('Enter');
    await until(() => ['intro', 'game'].includes(window.__rw.phase) && window.__rw.game?.state && window.__audio.musicOn, undefined, 120000);
    await until(() => window.__rw.game?.state === 'RACING' || window.__rw.phase === 'intro');
    await sleep(3000); await listen('depois de reiniciar');
    // volta ao menu e segunda partida
    await press('Escape'); await press('ArrowDown'); await press('ArrowDown'); await press('Enter');
    await until(() => window.__rw.phase !== 'game' && window.__rw.phase !== 'intro', undefined, 30000).catch(() => {});
    await sleep(1500); await listen('menu', false);
  }
  // segunda partida seguida na ultima pista, sem intro, com a memoria da primeira
  await page.evaluate(() => { try { globalThis.gc?.(); } catch {} window.__start(); });
  await until(() => window.__rw.game?.state === 'RACING');
  await sleep(3000); await listen('segunda partida');
} catch (e) {
  console.error(e);
  fail++;
} finally {
  await browser?.close();
  app.close?.();
  console.log(fail ? `\n${fail} falha(s)` : '\ntudo certo');
  process.exit(fail ? 1 : 0);
}
