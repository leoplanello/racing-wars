// node tools/perf-farm.js [high|low] [largura] [altura]
// Usa o mesmo Chrome e puppeteer-core opcionais das ferramentas de captura.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [quality = 'high', width = '1280', height = '720'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  const origin = 'http://127.0.0.1:' + app.port;
  await page.setViewport({ width: Number(width), height: Number(height) });
  await page.setRequestInterception(true);
  page.on('request', r => {
    const url = new URL(r.url());
    if (url.protocol === 'https:' || (url.protocol === 'http:' && url.origin !== origin)) return r.respond({ status: 204 });
    return r.continue();
  });
  page.on('pageerror', e => { console.error(e); process.exitCode = 1; });
  await page.goto(origin + '/?track=farm&q=' + encodeURIComponent(quality));
  await page.waitForFunction(() => window.__rw && window.__start);
  const result = await page.evaluate(async () => {
    const state = window.__rw;
    for (let color = 0; color < 8; color++) state.bots.set(color, { color });
    await window.__start();
    const game = state.game, canvas = document.querySelector('#gl');
    if (game.track.def.id !== 'farm' || game.cars.length !== 8) throw Error('Cenario incorreto');
    game.startRound(game.track.length * 0.74);
    game.timer = 1;
    const frame = () => new Promise(requestAnimationFrame);
    while (game.state === 'COUNTDOWN') await frame();
    const times = [], sizes = new Set();
    const start = performance.now();
    let last = start;
    while (last - start < 7500) {
      await frame();
      const now = performance.now();
      times.push(now - last);
      sizes.add(canvas.width + 'x' + canvas.height);
      last = now;
    }
    times.sort((a, b) => a - b);
    return {
      fps: +(1000 * times.length / (last - start)).toFixed(2),
      medianMs: +times[Math.floor(times.length * 0.5)].toFixed(2),
      p95Ms: +times[Math.floor(times.length * 0.95)].toFixed(2),
      worstMs: +times[times.length - 1].toFixed(2),
      over33ms: times.filter(t => t > 33.34).length,
      resolutions: [...sizes],
      endProgress: Math.round(Math.max(...game.cars.map(c => c.progress)) / game.track.length * 100),
    };
  });
  console.log({ quality, width, height, ...result });
} finally {
  await browser?.close();
  await app.close();
}
