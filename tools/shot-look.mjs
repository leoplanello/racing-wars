// node tools/shot-look.mjs <prefixo> [pistas=test,mountain,ice,farm,water,desert,lab] [trechos=0.15,0.5,0.8]
// Fotos com a camera do jogo sempre na mesma pose: em cada trecho a rodada recomeca ali e a contagem fica parada (carros no
// grid, camera assentada), entao duas versoes do codigo dao fotos comparaveis quadro a quadro. Para antes/depois de luz e ceu.
// W/H = tamanho da janela (padrao 1280x720); PITCH=graus troca a inclinacao da camera (horizonte na tela). Grava <prefixo>-<pista>-<trecho>.png.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [prefix, list = 'test,mountain,ice,farm,water,desert,lab', fracs = '0.15,0.5,0.8'] = process.argv.slice(2);
if (!prefix) throw new Error('Uso: node tools/shot-look.mjs <prefixo> [pistas] [trechos]');
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  for (const track of list.split(',')) {
    const page = await browser.newPage();
    await page.setViewport({ width: Number(process.env.W || 1280), height: Number(process.env.H || 720) });
    page.on('pageerror', (e) => { console.error(track, e.message); process.exitCode = 1; });
    await page.goto(`http://127.0.0.1:${app.port}/?track=${track}&q=ultra`);
    await page.waitForFunction(() => window.__rw && window.__start);
    await page.evaluate(async (pitch) => {
      for (let c = 0; c < 6; c++) window.__rw.bots.set(c, { color: c });
      await window.__start();
      const sc = window.__sc, f = sc.frame;
      sc.adjustResolution = () => false;
      // PITCH=graus: camera menos inclinada que a do jogo, para ver o horizonte (como nas tomadas de abertura)
      if (pitch) sc.frame = (c) => { const p = c.rpitch; c.rpitch = (pitch * Math.PI) / 180; f(c); c.rpitch = p; };
    }, Number(process.env.PITCH || 0));
    for (const f of fracs.split(',')) {
      await page.evaluate(async (f) => {
        const g = window.__rw.game, raf = () => new Promise(requestAnimationFrame);
        g.startRound(g.track.length * Number(f));
        for (let i = 0; i < 150; i++) { g.timer = 5; await raf(); } // contagem parada: a camera assenta no grid
      }, f);
      const file = `${prefix}-${track}-${f}.png`;
      await page.screenshot({ path: file });
      console.log(file);
    }
    await page.close();
  }
} finally {
  await browser?.close();
  await app.close();
}
