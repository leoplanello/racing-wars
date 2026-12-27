// node tools/check-load.mjs [pista,...]  -- abre cada pista no Chrome, larga com 6 bots e acusa erro de pagina, de shader ou desenho recusado pela placa.
// Os testes de `npm test` nao abrem a tela: rodar isto depois de mexer (ou juntar branches) no render. Sai com erro se algo falhar.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const ids = (process.argv[2] || 'test,farm,mountain,ice,water,desert,rio,europa,fazenda,lab,test-v1,farm-v1,mountain-v1,ice-v1,water-v1,desert-v1').split(',');
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu'] });
try {
  for (const id of ids) {
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push((e.stack || e.message).split('\n').slice(0, 3).join(' | ')));
    page.on('console', (m) => { if (/Shader Error|is not defined|GL_INVALID/.test(m.text())) errors.push(m.text().slice(0, 1500)); });
    const t0 = Date.now();
    let open = false;
    try {
      await page.goto(`http://127.0.0.1:${app.port}/?track=${id}&q=ultra`);
      await page.waitForFunction(() => window.__rw && window.__start);
      await page.evaluate(async () => { for (let c = 0; c < 6; c++) window.__rw.bots.set(c, { color: c }); await window.__start(); });
      open = await page.waitForFunction((id) => window.__rw.game?.track.def.id === id || window.__rw.game?.time > 1, { timeout: 45000 }, id).then(() => true, () => false);
      await new Promise((r) => setTimeout(r, 2500));
    } catch (e) { errors.push(e.message); }
    if (!open) errors.push('a corrida nao abriu');
    console.log(`${errors.length ? 'FALHA' : 'OK   '} ${id} ${((Date.now() - t0) / 1000).toFixed(1)}s ${errors.join('\n      ')}`);
    if (errors.length) process.exitCode = 1;
    await page.close();
  }
} finally { await browser.close(); await app.close(); }
