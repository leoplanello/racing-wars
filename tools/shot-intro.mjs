// node tools/shot-intro.mjs <pasta> [pistas]  : fotos da introducao, cinco por tomada, e onde a camera esta em cada uma
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [dir, only] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const { SHOTS, shotTimes } = await import('../public/host/intro.js');
const tracks = only ? only.split(',') : Object.keys(SHOTS);
fs.mkdirSync(dir, { recursive: true });
const app = await start(0), browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 300000 });
let bad = 0;
try {
  for (const track of tracks) {
    const page = await browser.newPage();
    await page.setViewport({ width: 960, height: 540 });
    page.setDefaultTimeout(300000);
    page.on('pageerror', (e) => { bad++; console.error(track, e.message); });
    await page.goto(`http://127.0.0.1:${app.port}/?track=${track}&q=ultra`);
    await page.waitForFunction(() => window.__rw && window.__start);
    await page.evaluate(async () => { window.__tourAt = 0; for (let c = 0; c < 6; c++) window.__rw.bots.set(c, { color: c }); await window.__start({ skipIntro: false }); });
    for (const [i, [t0, dur]] of shotTimes(track).entries()) for (const [k, f] of [0.02, 0.25, 0.5, 0.75, 0.98].entries()) {
      const at = await page.evaluate(async (t) => { window.__tourAt = t; for (let n = 0; n < 4; n++) await new Promise(requestAnimationFrame); const c = window.__sc.camera.position; return [c.x, c.y, c.z].map(Math.round).join(' '); }, t0 + dur * f);
      await page.screenshot({ path: `${dir}/${track}-${i}-${k}.jpg`, type: 'jpeg', quality: 80 });
      if (k === 2) console.log(track, i, at);
    }
    await page.close();
  }
} finally { await browser.close(); await app.close(); process.exit(bad ? 1 : 0); }
