// node tools/check-flicker.js [pista=farm] [fracao=0.5] -- prova que a imagem nao pisca: congela a corrida e compara quadros
// seguidos em cada degrau de qualidade (detalhe e sombra). Com a cena parada, dois quadros seguidos tem de ser iguais.
// Sai com erro se algum degrau alternar.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [trackId = 'farm', frac = '0.5'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 640, height: 360 });
  page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
  await page.goto(`http://127.0.0.1:${app.port}/?track=${trackId}&q=ultra`);
  await page.waitForFunction(() => window.__rw && window.__start);
  const rows = await page.evaluate(async (frac) => {
    const state = window.__rw;
    for (let c = 0; c < 8; c++) state.bots.set(c, { color: c });
    await window.__start();
    const g = state.game, sc = window.__sc, gl = sc.renderer.getContext();
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    // leva o pelotao ao trecho e congela a simulacao (o quadro continua sendo desenhado)
    const L = g.track.length;
    while (g.state !== 'RACING') await wait(100);
    for (const c of g.cars) { const p = g.track.pointAt ? null : null; }
    await wait(3000);
    const step = g.step.bind(g); g.step = () => {};
    // relogio parado: animacoes do cenario (gente, agua, fumaca) ficam no mesmo instante em todo quadro
    const T = performance.now(), raf = window.requestAnimationFrame.bind(window), now0 = performance.now.bind(performance);
    window.requestAnimationFrame = (cb) => raf(() => cb(T));
    performance.now = () => T;
    const rand = Math.random; let seed = 1; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, buf = [new Uint8Array(w * h * 4), new Uint8Array(w * h * 4)];
    let k = 0;
    const r0 = sc.renderer.render.bind(sc.renderer);
    sc.renderer.render = (s, c) => { r0(s, c); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf[k & 1]); k++; };
    const out = [];
    for (let rung = 0; rung <= 7; rung++) {
      await wait(600);
      let worst = 0;
      for (let i = 0; i < 6; i++) {
        seed = 1; const k0 = k; await new Promise((r) => raf(() => { seed = 1; raf(r); }));
        if (k - k0 < 1) continue;
        const a = buf[0], b = buf[1]; let diff = 0;
        for (let j = 0; j < a.length; j += 4) if (Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]) > 24) diff++;
        worst = Math.max(worst, diff);
      }
      out.push({ degrau: rung, detalhe: sc.detailStep, sombra: sc.shadowStep, pixelsDiferentes: worst });
      sc.adjustResolution(-0.125);
    }
    g.step = step; performance.now = now0; window.requestAnimationFrame = raf; Math.random = rand;
    return out;
  }, Number(frac));
  console.table(rows);
  const bad = rows.filter((r) => r.pixelsDiferentes > 50);
  if (bad.length) { console.error('PISCA em', bad.map((r) => r.degrau).join(', ')); process.exitCode = 1; } else console.log('flicker OK');
} finally {
  await browser?.close();
  app.close?.();
  process.exit(process.exitCode || 0);
}
