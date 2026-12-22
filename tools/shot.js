// node tools/shot.js <pista> <saida-prefixo> x,z[,dist[,alt[,rumo]]] ...  -- fotos de pontos do mapa (Chrome headless, ultra).
// Camera do debug (rig) olhando para (x, chao, z) de `dist` u de distancia, `alt` u acima, vindo do rumo `rumo` (graus).
// env FRAC: largada dos bots (fracao da volta); env T: segundos de corrida antes da foto; env W/H: tamanho; env TRAP: derruba a arvore-armadilha <id>.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track, prefix, ...pts] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: Number(process.env.W || 1280), height: Number(process.env.H || 720) });
  page.on('pageerror', (e) => console.error(e));
  await page.goto('http://127.0.0.1:' + app.port + '/?track=' + track + '&q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start);
  await page.evaluate(async (frac, t, trap, trapWait) => {
    const state = window.__rw;
    for (let c = 0; c < 8; c++) state.bots.set(c, { color: c });
    await window.__start();
    const g = state.game;
    g.startRound(g.track.length * frac);
    g.timer = 1;
    const frame = () => new Promise(requestAnimationFrame);
    while (g.state === 'COUNTDOWN') await frame();
    const t0 = performance.now();
    while (performance.now() - t0 < t * 1000) await frame();
    if (trap !== '') { // env TRAP=<id>: derruba essa arvore-armadilha antes das fotos (TRAPWAIT s depois; 0,5 = no meio do aviso)
      g.traps.start(g.traps.sites[Number(trap)], g, null);
      const t1 = performance.now();
      while (performance.now() - t1 < trapWait * 1000) await frame();
    }
  }, Number(process.env.FRAC || 0), Number(process.env.T || 1), process.env.TRAP ?? '', Number(process.env.TRAPWAIT ?? 2));
  let n = 0;
  for (const p of pts) {
    const [x, z, dist = 40, alt = 25, hdg = 210] = p.split(',').map(Number);
    await page.evaluate(async (x, z, dist, alt, hdg) => {
      const dbg = window.__dbg, g = window.__rw.game;
      const gy = g.track.groundAt(x, z, -1).y;
      const a = (hdg * Math.PI) / 180;
      dbg.on = true; dbg.free = true;
      dbg.rig = (cam) => { cam.position.set(x + Math.cos(a) * dist, gy + alt, z + Math.sin(a) * dist); cam.lookAt(x, gy + 1, z); };
      const frame = () => new Promise(requestAnimationFrame);
      for (let i = 0; i < 12; i++) await frame();
    }, x, z, dist, alt, hdg);
    const file = `${prefix}-${n++}.png`;
    await page.screenshot({ path: file });
    console.log(file, p);
  }
} finally {
  await browser?.close();
  await app.close();
}
