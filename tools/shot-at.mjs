// node tools/shot-at.mjs <pista> <saida-prefixo> f1,f2,... -- fotos com a CAMERA DO JOGO em pontos escolhidos da volta:
// para cada fracao f, recomeça a rodada com 8 bots em f e fotografa T s depois da largada (env T, padrao 2,5; W/H).
// Para comparar antes e depois do mesmo trecho (2.0, ruas reais).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track, prefix, list = '0'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: Number(process.env.W || 1280), height: Number(process.env.H || 720) });
  page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
  await page.goto('http://127.0.0.1:' + app.port + '/?track=' + track + '&q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start, { timeout: 90000 });
  await page.evaluate(async () => {
    for (let c = 0; c < 8; c++) window.__rw.bots.set(c, { color: c });
    await window.__start();
  });
  let n = 0;
  for (const f of list.split(',').map(Number)) {
    const info = await page.evaluate(async (f, t) => {
      const g = window.__rw.game, frame = () => new Promise(requestAnimationFrame);
      g.startRound(g.track.length * f);
      g.timer = 1;
      while (g.state === 'COUNTDOWN') await frame();
      const t0 = performance.now();
      while (performance.now() - t0 < t * 1000) await frame();
      const lead = [...g.cars].sort((a, b) => b.progress - a.progress)[0];
      return { x: lead.x.toFixed(0), z: lead.z.toFixed(0), f: (lead.near.s / g.track.length).toFixed(3) };
    }, f, Number(process.env.T || 2.5));
    const file = `${prefix}-${n++}.png`;
    await page.screenshot({ path: file });
    console.log(file, 'f', f, 'lider', info);
  }
} finally {
  await browser?.close();
  await app.close();
}
