// node tools/shot-race.js <pista> <saida-prefixo>  -- 3 fotos com 8 bots: camera do jogo, carro de perto e poderes (Chrome headless, ultra).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track, prefix] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  let errors = 0;
  page.on('pageerror', (e) => { errors++; console.error(String(e)); });
  page.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
  await page.goto('http://127.0.0.1:' + app.port + '/?track=' + track + '&q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start);
  await page.evaluate(async () => {
    for (let c = 0; c < 8; c++) window.__rw.bots.set(c, { color: c });
    await window.__start();
    const g = window.__rw.game;
    g.timer = 0.2;
    const t0 = performance.now();
    while (performance.now() - t0 < 4500) await new Promise(requestAnimationFrame);
  });
  await page.screenshot({ path: `${prefix}-jogo.png` });
  const near = (dist, alt, items) => page.evaluate(async (dist, alt, items) => {
    const g = window.__rw.game, dbg = window.__dbg;
    const lead = g.ranking()[0];
    if (items) g.cars.forEach((c, i) => { c.item = ['claw', 'laser', 'ice', 'nitro', 'missile', 'mine', 'whomp'][i % 7]; });
    dbg.on = true; dbg.free = true;
    dbg.rig = (cam) => { const a = lead.h + 0.75; cam.position.set(lead.x + Math.cos(a) * dist, lead.y + alt, lead.z + Math.sin(a) * dist); cam.lookAt(lead.x, lead.y + 1, lead.z); };
    for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
  }, dist, alt, items);
  await near(7, 4, false);
  await page.screenshot({ path: `${prefix}-carro.png` });
  await near(16, 9, true);
  await page.screenshot({ path: `${prefix}-poderes.png` });
  console.log(track, 'ok, erros:', errors);
} finally {
  await browser?.close();
  await app.close();
}
