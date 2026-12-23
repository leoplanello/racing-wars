// node tools/check-animals.mjs [pista=farm] [segundos=30] -- corrida com 6 bots; a cada 0,5 s confere se algum bicho em casa
// (pastando, andando ou fugindo, nao arremessado) esta dentro de um colisor do cenario (arvore, pedra, casa, cerca, prop)
// ou na agua. Imprime quantos bichos ha, quantos andaram e os encostos por especie; sai com erro se houver algum.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track = 'farm', secs = '30'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser, bad = 0;
const errors = [];
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 640, height: 360 });
  page.on('pageerror', (e) => { errors.push(e.message); console.error(e); });
  await page.goto('http://127.0.0.1:' + app.port + '/?track=' + track + '&q=low');
  await page.waitForFunction(() => window.__rw && window.__start);
  const res = await page.evaluate(async (secs) => {
    for (let c = 0; c < 6; c++) window.__rw.bots.set(c, { color: c });
    await window.__start();
    const g = window.__rw.game, tr = g.track, sc = tr.scenery, T = tr.terrain;
    const all = Object.entries(tr.animalLots || {}).flatMap(([k, l]) => l.map((r) => [k, r]));
    const hit = {}, moved = new Set(), start = new Map(all.map(([, r]) => [r, [r.x, r.z]]));
    const near = [];
    let samples = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < secs * 1000) {
      await new Promise((r) => setTimeout(r, 500));
      samples++;
      for (const [k, r] of all) {
        if (r.state !== 'idle' || r.fy > 0.5 || r.belly) continue;
        const [x0, z0] = start.get(r);
        if ((r.x - x0) ** 2 + (r.z - z0) ** 2 > 0.25) moved.add(r);
        let worst = 0;
        for (const c of sc?.query ? sc.query(r.x, r.z, 4, near) : []) worst = Math.max(worst, c.r + r.rad * 0.5 - Math.hypot(r.x - c.x, r.z - c.z));
        if (worst > 0 || (T && T.waterAt(r.x, r.z))) { hit[k] = (hit[k] || 0) + 1; r._bad = 1; }
      }
    }
    const modes = {}, walkR = {};
    for (const [k, r] of all) { modes[r.mode] = (modes[r.mode] || 0) + 1; walkR[r.walkR > 0.3 ? 'anda' : 'parado'] = (walkR[r.walkR > 0.3 ? 'anda' : 'parado'] || 0) + 1; }
    return { n: all.length, moved: moved.size, samples, hit, badAnimals: all.filter(([, r]) => r._bad).length, modes, walkR };
  }, Number(secs));
  bad = res.badAnimals;
  console.log(track, res);
} finally {
  await browser?.close();
  app.close?.();
  if (errors.length) console.error('ERROS', errors.length);
  process.exitCode = errors.length || bad ? 1 : 0;
  process.exit();
}
