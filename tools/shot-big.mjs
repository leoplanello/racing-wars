// node tools/shot-big.mjs <pista> <indice> <saida-prefixo> [segundos,...] -- dispara a acao grande <indice> e fotografa a TV
// (camera de cinema) nos instantes pedidos (s reais desde o disparo). env W/H: tamanho.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track, idx, prefix, times = '0.5,1.5,2.5,3.5,4.5,6,7.5,9'] = process.argv.slice(2);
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
  await page.evaluate(async (i) => {
    const state = window.__rw;
    for (let c = 0; c < 4; c++) state.bots.set(c, { color: c });
    await window.__start();
    const g = state.game, site = g.big.sites[i];
    g.startRound(site.sFrom - 120);
    g.timer = 0.5;
    const frame = () => new Promise(requestAnimationFrame);
    while (g.state === 'COUNTDOWN') await frame();
    for (let k = 0; k < 30; k++) await frame();
    g.big.arm(site, g, 0);
  }, Number(idx));
  let t0 = Date.now(), n = 0;
  for (const t of times.split(',').map(Number)) {
    const wait = t * 1000 - (Date.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const file = `${prefix}-${n++}.png`;
    await page.screenshot({ path: file });
    const st = await page.evaluate((i) => { const g = window.__rw.game; return g.big.sites[i].state + ' cine=' + !!window.__rw.cine; }, Number(idx));
    console.log(file, t, st);
  }
} finally {
  await browser?.close();
  await app.close();
}
if (errors.length) process.exitCode = 1;
