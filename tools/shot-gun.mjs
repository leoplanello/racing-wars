// node tools/shot-wind.mjs <pista> <n-do-tornado> <saida-prefixo> [segundos,...] -- camera parada seguindo o tornado n; fotografa a TV
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track, idx, prefix, times = '0.5,1.6,2.6'] = process.argv.slice(2);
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
    const g = state.game, gf = g.track.def.gunfight[i], L = g.track.length, pt = g.track.pointAt(gf.at * L), w = { x: pt.x + pt.nx * gf.side * 25, z: pt.z + pt.nz * gf.side * 25, y: g.track.elevAt(gf.at * L), s0: gf.at * L, s1: gf.at * L };
    for (const c of g.cars) c.god = true;
    g.startRound(((w.s0 + w.s1) / 2) - 30); g.debug.noCut = true;
    g.timer = 0.5;
    const frame = () => new Promise(requestAnimationFrame);
    while (g.state === 'COUNTDOWN') await frame();
    const d = window.__dbg;
    if (d) { d.on = true; d.free = true; d.rig = (cam) => { cam.position.set(w.x - pt.nx * gf.side * 22 + pt.tx * 10, w.y + 16, w.z - pt.nz * gf.side * 22 + pt.tz * 10); cam.lookAt(w.x, w.y + 1, w.z); }; }
  }, Number(idx));
  let t0 = Date.now(), n = 0;
  for (const t of times.split(',').map(Number)) {
    const wait = t * 1000 - (Date.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const file = `${prefix}-${n++}.png`;
    await page.screenshot({ path: file });
    const st = '';
    console.log(file, t, st);
  }
} finally {
  await browser?.close();
  await app.close();
}
if (errors.length) process.exitCode = 1;
