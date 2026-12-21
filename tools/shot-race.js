// node tools/shot-race.js <pista> <saida-prefixo>  -- 4 fotos com 8 bots: frota na largada, camera do jogo, carro de perto e poderes (Chrome headless, ultra).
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
  const near = (dist, alt, items, turn = 0.75) => page.evaluate(async (dist, alt, items, turn) => {
    const g = window.__rw.game, dbg = window.__dbg;
    const lead = g.ranking()[0];
    if (items) g.cars.forEach((c, i) => { c.item = ['oil', 'giant', 'laser', 'ice', 'claw', 'missile', 'mine', 'whomp'][i % 8]; });
    if (items) { lead.giant = 6; const o = g.ranking()[1]; g.items.oils.push({ x: o.x, y: g.track.groundAt(o.x, o.z, -1, {}).y, z: o.z, owner: o.id, age: 0.5 }); }
    dbg.on = true; dbg.free = true;
    dbg.rig = (cam) => { const a = lead.h + turn; cam.position.set(lead.x + Math.cos(a) * dist, lead.y + alt, lead.z + Math.sin(a) * dist); cam.lookAt(lead.x, lead.y + 1, lead.z); };
    for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
  }, dist, alt, items, turn);
  await page.evaluate(async () => {
    for (let c = 0; c < 8; c++) window.__rw.bots.set(c, { color: c });
    await window.__start();
  });
  await near(11, 5, false);
  await page.screenshot({ path: `${prefix}-frota.png` });
  await page.evaluate(async () => {
    window.__dbg.free = false;
    const g = window.__rw.game;
    g.timer = 0.2;
    const t0 = performance.now();
    while (performance.now() - t0 < 4500) await new Promise(requestAnimationFrame);
  });
  await page.screenshot({ path: `${prefix}-jogo.png` });
  await near(7, 4, false);
  await page.screenshot({ path: `${prefix}-carro.png` });
  await near(16, 9, true);
  await page.screenshot({ path: `${prefix}-poderes.png` });
  console.log(track, 'ok, erros:', errors);
} finally {
  await browser?.close();
  await app.close();
}
