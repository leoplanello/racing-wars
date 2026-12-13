// Grava as tomadas do teaser sem ninguem no navegador (so desenvolvimento, fora do build e do Docker).
// Precisa do jogo (npm start, porta 3000) e do receptor de quadros (node tools/capture/server.js, porta 8791).
// O puppeteer-core nao e dependencia do projeto: aponte PUPPETEER_CORE para uma copia instalada (ex.: a do hyperframes)
// e CHROME para o executavel do Chrome, se nao estiverem nos caminhos padrao.
//   node tools/capture/auto.js shots mtn-open mtn-beach [--vertical]   grava as tomadas (todas, sem nomes)
//   node tools/capture/auto.js peek <arquivo.json>                     quadros parados para conferir o enquadramento
//     arquivo.json: { "track": "mountain", "seed": 1, "to": 600, "views": [{ "name": "lago", "pos": [x,y,z], "look": [x,y,z], "fov": 55 }] }
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const GAME = process.env.GAME_URL || 'http://localhost:3000';
const CAP = 'http://127.0.0.1:8791';
const PUP = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const { default: puppeteer } = await import(fs.existsSync(PUP) ? pathToFileURL(PUP).href : 'puppeteer-core');

/** Abre o jogo no tamanho do video, pronto para o roteiro (RIG). */
async function open(browser, { track, seed, vertical }) {
  const page = await browser.newPage();
  const [w, h] = vertical ? [1080, 1920] : [1920, 1080];
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('pagina:', e.message));
  await page.goto(`${GAME}/?debug&capture&seed=${seed}&track=${track}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__start && window.__rw && window.__sc, { timeout: 60000 });
  await new Promise((ok) => setTimeout(ok, 1500)); // pistas remotas e texturas
  return page;
}

async function shots(names, vertical) {
  const { SHOTS } = await import(pathToFileURL(path.resolve('tools/capture/shots.js')).href);
  const list = names.length ? names : Object.keys(SHOTS);
  const browser = await launch();
  try {
    for (const name of list) {
      const s = SHOTS[name];
      if (!s) throw new Error(`tomada desconhecida: ${name}`);
      const page = await open(browser, { track: s.track, seed: s.seed, vertical });
      const t0 = Date.now();
      const out = await page.evaluate(async (n, v, cap) => { const { run } = await import(`${cap}/shots.js?${Date.now()}`); return run(n, { vertical: v }); }, name, vertical, CAP);
      console.log(`${out} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
      await page.close();
    }
  } finally { await browser.close(); }
}

async function peek(file) {
  const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
  const dir = path.resolve('local-assets/peek');
  fs.mkdirSync(dir, { recursive: true });
  const browser = await launch();
  try {
    const page = await open(browser, { track: cfg.track, seed: cfg.seed ?? 1, vertical: !!cfg.vertical });
    await page.evaluate(async (cap, to) => { await import(`${cap}/rig.js?${Date.now()}`); await window.RIG.start(); window.RIG.to(to || 0); }, CAP, cfg.to);
    for (const v of cfg.views) {
      const data = await page.evaluate((view) => { window.RIG.peek(view); return window.__sc.renderer.domElement.toDataURL('image/png'); }, v);
      const out = path.join(dir, `${v.name}.png`);
      fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
      console.log(out);
    }
  } finally { await browser.close(); }
}

function launch() {
  return puppeteer.launch({
    executablePath: CHROME,
    headless: process.env.HEADFUL ? false : 'new',
    protocolTimeout: 0,
    args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required'],
  });
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'shots') await shots(rest.filter((a) => !a.startsWith('--')), rest.includes('--vertical'));
else if (cmd === 'peek') await peek(rest[0]);
else console.log('uso: node tools/capture/auto.js shots [nomes...] [--vertical] | peek <arquivo.json>');
