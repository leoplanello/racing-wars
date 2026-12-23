// node tools/shot-barrel.mjs <pista> <n-do-grupo> <saida-prefixo> [segundos,...] -- acende o primeiro barril do n-esimo
// grupo de barris (vizinhos a menos de PUMP.chain: explodem em cadeia) e fotografa a TV com a camera parada sobre eles.
// Roda em ?capture: a simulacao so anda quando o roteiro manda (S.tick). env: W, H, DIST (distancia da camera)
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track, idx = '0', prefix, times = '0.15,0.45,0.9,2.2'] = process.argv.slice(2);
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
  await page.goto('http://127.0.0.1:' + app.port + '/?debug&capture&track=' + track + '&q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start);
  const info = await page.evaluate(async (i, dist) => {
    const S = window.__rw;
    for (let c = 0; c < 4; c++) S.bots.set(c, { color: c });
    await window.__start();
    const g = S.game, bar = g.track.scenery.pumps.filter((p) => p.type === 'fuelbarrel');
    const groups = bar.map((b) => bar.filter((o) => Math.hypot(o.x - b.x, o.z - b.z) < 7)).filter((gr) => gr.length >= 3);
    const grp = groups[Number(i) % groups.length] || [bar[Number(i)]], site = grp[0];
    g.startRound(g.track.nearest(site.x, site.z, -1, g.track.newNear()).s - Number(window.BACK || 60));
    g.timer = 0.5;
    for (let k = 0; k < 200 && g.state === 'COUNTDOWN'; k++) S.tick(1 / 30, 1);
    S.tick(1 / 30, 2);
    const mx = grp.reduce((a, b) => a + b.x, 0) / grp.length, mz = grp.reduce((a, b) => a + b.z, 0) / grp.length, D = Number(dist) || 20;
    const d = window.__dbg;
    if (d) { d.on = true; d.free = true; d.rig = (cm) => { cm.position.set(mx + D * 0.7, site.y + D * 0.6, mz + D * 0.7); cm.lookAt(mx, site.y + 2.5, mz); }; }
    g.track.scenery.ignite(site, 0.05);
    window.__t0 = 0; window.__grp = grp;
    return grp.length;
  }, idx, process.env.DIST || '');
  let n = 0;
  for (const t of times.split(',').map(Number)) {
    await page.evaluate((T) => { const S = window.__rw; while (window.__t0 < T - 1e-6) { S.tick(1 / 30, 1); window.__t0 += 1 / 30; } }, t);
    const file = `${prefix}-${n++}.png`;
    await page.screenshot({ path: file });
    console.log(file, t, 'barris no grupo:', info, 'estourados:', await page.evaluate(() => window.__grp.filter((p) => p.burnt).length));
  }
} finally {
  await browser?.close();
  await app.close();
}
if (errors.length) process.exitCode = 1;
