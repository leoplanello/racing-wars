// node tools/shot-plane.mjs <prefixo> [fracao=0.14] [segundos=0.3,0.9] -- aviao agricola da Farm Jump parado no ponto
// `fracao` da volta (o mesmo modo de previa da intro, track.tourShot), fotografado de perto em tres angulos e na camera do jogo.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [prefix = 'plane', frac = '0.14', times = '0.3,0.9'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
const errors = [];
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('pageerror', (e) => { errors.push(e.message); console.error(e); });
  await page.goto('http://127.0.0.1:' + app.port + '/?track=farm&q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start);
  await page.evaluate(async (frac) => {
    const state = window.__rw;
    for (let c = 0; c < 4; c++) state.bots.set(c, { color: c });
    await window.__start();
    const g = state.game, L = g.track.length;
    for (const c of g.cars) c.god = true;
    g.startRound(frac * L - 40); g.debug.noCut = true; g.timer = 0.5;
    const frame = () => new Promise(requestAnimationFrame);
    while (g.state === 'COUNTDOWN') await frame();
    g.track.tourShot = { subject: 'plane', s: frac * L };
  }, Number(frac));
  // angulos em volta do aviao: [dx, dy, dz] no referencial do mundo, olhando para o aviao
  const views = [['lado', 0, 2, 13], ['frente', 12, 3, 6], ['cima', -8, 9, 8], ['tras', -14, 1, -4]];
  let n = 0;
  for (const [name, dx, dy, dz] of views) {
    await page.evaluate((dx, dy, dz) => new Promise((res) => {
      const d = window.__dbg, pl = window.__plane;
      d.on = true; d.free = true;
      d.rig = (cam) => { const p = pl.position; cam.position.set(p.x + dx, p.y + dy, p.z + dz); cam.lookAt(p.x, p.y, p.z); };
      let k = 0; const f = () => (++k > 8 ? res() : requestAnimationFrame(f)); f();
    }), dx, dy, dz);
    for (const t of times.split(',').map(Number).slice(0, name === 'lado' ? 2 : 1)) {
      await new Promise((r) => setTimeout(r, t * 300));
      const file = `${prefix}-${name}-${n++}.png`;
      await page.screenshot({ path: file });
      console.log(file);
    }
  }
  // camera do jogo com o aviao voando de verdade por cima do pelotao
  await page.evaluate(() => new Promise((res) => {
    const d = window.__dbg; d.on = false; d.free = false; d.rig = null;
    const g = window.__rw.game, L = g.track.length;
    // o aviao fica uns metros a frente do lider, como no voo de verdade
    let k = 0; const f = () => {
      const lead = g.cars.filter((c) => c.alive && c.near).sort((a, b) => b.progress - a.progress)[0];
      if (lead) g.track.tourShot = { subject: 'plane', s: (lead.near.s + 14) % L };
      if (++k > 90) res(); else requestAnimationFrame(f);
    }; f();
  }));
  await page.screenshot({ path: `${prefix}-jogo.png` });
  console.log(`${prefix}-jogo.png`);
} finally {
  console.log('erros de pagina:', errors.length, errors.slice(0, 3).join(' | '));
  await browser?.close();
  await app.close();
}
