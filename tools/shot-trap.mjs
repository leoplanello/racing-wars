// node tools/shot-trap.mjs [pista]  -- derruba a arvore mais proxima do pelotao e fotografa a queda (tmp/trap-*.png)
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const track = process.argv[2] || 'test';
const app = await start(0);
const origin = 'http://127.0.0.1:' + app.port;
const b = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await b.newPage();
await page.setViewport({ width: 1280, height: 720 });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
fs.mkdirSync('tmp', { recursive: true });
try {
  await page.goto(origin + '/?debug&track=' + track);
  await page.waitForFunction(() => window.__rw && window.__start);
  for (let i = 0; i < 3; i++) await page.evaluate(() => window.__addBot());
  await page.evaluate(() => window.__start());
  await page.waitForFunction(() => window.__rw.game?.state === 'RACING' && window.__rw.game.time > 2, { timeout: 60000 });
  // a arvore idle mais a frente do lider entre 40 e 90 u; trava o tempo do jogo na hora da queda para fotografar
  const id = await page.evaluate(() => {
    const g = window.__rw.game, L = g.track.length, lead = g.ranking()[0];
    let best = null, bd = 1e9;
    for (const t of g.traps.sites) { let ds = t.s - (lead.progress % L); if (ds < 0) ds += L; if (t.state === 'idle' && ds < bd) { bd = ds; best = t; } }
    // teleporta o pelotao para perto da arvore para a camera enquadrar
    for (const c of g.cars) { c.debugTp = true; }
    g.traps.start(best, g, lead.id);
    window.__trapSite = best;
    return best.id;
  });
  // segura a camera na arvore (debug: posiciona todos os carros 30 u antes dela, parados)
  await page.evaluate(() => {
    const g = window.__rw.game, t = window.__trapSite;
    const p = g.track.pointAt(t.s - 35);
    g.cars.forEach((c, i) => { c.x = p.x + p.nx * (i - 1.5) * 4; c.z = p.z + p.nz * (i - 1.5) * 4; c.vx = c.vz = 0; c.h = Math.atan2(p.tz, p.tx); });
    g.frameCamera(true);
  });
  for (const [ms, name] of [[300, 'a-aviso'], [800, 'b-fim-aviso'], [1080, 'c-explosao'], [1250, 'd-caindo'], [1500, 'e-chao'], [2300, 'f-deitada']]) {
    await page.waitForFunction((ms) => { const t = window.__trapSite; return (t.state === 'warn' ? t.t * 1000 : t.state === 'down' ? 1000 + t.t * 1000 : 99999) >= ms; }, { timeout: 15000 }, ms);
    await page.screenshot({ path: `tmp/trap-${name}.png` });
  }
  console.log('arvore', id, 'erros:', errs);
} finally { await b.close(); await app.close(); }
