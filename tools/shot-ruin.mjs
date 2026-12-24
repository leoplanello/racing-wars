// node tools/shot-ruin.mjs <pista> <saida-prefixo> -- Farm 2.0: a destruicao fica ate o fim da partida. Na rodada 1 derruba as
// estruturas das acoes grandes e todas as arvores-armadilha; depois comeca uma rodada nova perto de cada uma e fotografa com a
// camera do jogo (env T = segundos depois da largada, padrao 1,5; W/H).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track = 'farm', prefix = 'ruin'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: Number(process.env.W || 1280), height: Number(process.env.H || 720) });
  page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
  await page.goto('http://127.0.0.1:' + app.port + '/?track=' + track + '&q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start, { timeout: 90000 });
  await page.evaluate(async () => {
    for (let c = 0; c < 6; c++) window.__rw.bots.set(c, { color: c });
    await window.__start();
    const g = window.__rw.game, frame = () => new Promise(requestAnimationFrame);
    g.timer = 0.01;
    while (g.state === 'COUNTDOWN') await frame();
    for (const t of g.big.sites) g.big.arm(t, g, -1);
    for (const t of g.traps.sites) g.traps.start(t, g, 0);
    const t0 = performance.now();
    while (performance.now() - t0 < 40000 && !g.big.sites.every((t) => t.state === 'down')) await frame();
    while (performance.now() - t0 < 60000 && window.__rw.cine) await frame(); // a cena de cinema acaba antes da foto
  });
  const spots = await page.evaluate(() => {
    const g = window.__rw.game;
    return [...g.big.sites.map((t) => (t.br ? t.br.sFrom : t.s) - 70), ...g.traps.sites.slice(0, 2).map((t) => t.s - 60)];
  });
  let n = 0;
  for (const s of spots) {
    const info = await page.evaluate(async (s, T) => {
      const g = window.__rw.game, frame = () => new Promise(requestAnimationFrame);
      g.startRound(s); // rodada nova: nada se reconstroi
      g.timer = 1;
      while (g.state === 'COUNTDOWN') await frame();
      const t0 = performance.now();
      while (performance.now() - t0 < T * 1000) await frame();
      return { round: g.round, big: g.big.sites.map((t) => t.state).join(','), traps: g.traps.sites.filter((t) => t.state === 'down').length + '/' + g.traps.sites.length };
    }, s, Number(process.env.T || 1.5));
    const file = `${prefix}-${n++}.png`;
    await page.screenshot({ path: file });
    console.log(file, info);
  }
} finally {
  await browser?.close();
  await app.close();
}
