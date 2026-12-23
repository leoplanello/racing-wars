// node tools/shot-cam.mjs <pista> <saida-prefixo> [segundos,...] -- corrida com 6 bots e a camera do jogo; fotos nos tempos dados
// e, para cada uma, altura/inclinacao/campo de visao da camera e onde o lider e o ultimo aparecem na tela (1.1.3).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track, prefix, times = '4,12,24,40'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
const errors = [];
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: Number(process.env.W || 1280), height: Number(process.env.H || 720) });
  page.on('pageerror', (e) => { errors.push(e.message); console.error(e); });
  await page.goto('http://127.0.0.1:' + app.port + '/?track=' + track + '&q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start);
  await page.evaluate(async () => {
    for (let c = 0; c < 6; c++) window.__rw.bots.set(c, { color: c });
    await window.__start();
  });
  const t0 = Date.now();
  let n = 0;
  for (const t of times.split(',').map(Number)) {
    const wait = t * 1000 - (Date.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const file = `${prefix}-${n++}.png`;
    await page.screenshot({ path: file });
    const st = await page.evaluate(() => {
      const g = window.__rw.game, cam = g.camera, o = {};
      const alive = g.cars.filter((c) => c.alive).sort((a, b) => b.progress - a.progress);
      const sc = (c) => { cam.project(c.x, (c.y || 0) + 0.6, c.z, o); return o.ny.toFixed(2); };
      return `H ${cam.H.toFixed(1)} pitch ${(cam.pitch * 180 / Math.PI).toFixed(1)} fov ${cam.fov.toFixed(1)} vivos ${alive.length} lider ny ${alive[0] ? sc(alive[0]) : '-'} ultimo ny ${alive.at(-1) ? sc(alive.at(-1)) : '-'} espalhado ${alive.length ? (alive[0].progress - alive.at(-1).progress).toFixed(0) : 0}`;
    });
    console.log(file, st);
  }
} finally {
  await browser?.close();
  app.close?.();
  if (errors.length) { console.error('ERROS', errors.length); process.exitCode = 1; }
  process.exit();
}
