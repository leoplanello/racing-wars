// node tools/shot-big.mjs <pista> <indices> <saida-prefixo> [fases|segundos,...]  (fases = um quadro por plano da cena)
// Dispara as acoes grandes <indices> (ex.: 0 ou 0,5,7), uma de cada vez, e fotografa a TV.
//  - fases (padrao): antes, cargas, inclinando, queda, desvio e entulho, cada foto tirada pelo estado da simulacao
//    (o Chrome sem tela roda devagar, entao o relogio nao serve): <prefixo>-<indice>-<fase>.png
//  - segundos: fotos nos instantes pedidos (s reais desde o disparo), como antes: <prefixo>-<n>.png
// env W/H: tamanho; TOP=1 (modo segundos): vista de cima do entulho depois da queda.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track, idxs, prefix, mode = 'fases'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
const errors = [];
const frames = (page, n) => page.evaluate(async (n) => { for (let k = 0; k < n; k++) await new Promise(requestAnimationFrame); }, n);
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: Number(process.env.W || 1280), height: Number(process.env.H || 720) });
  page.on('pageerror', (e) => { errors.push(e.message); console.error(e); });
  await page.goto('http://127.0.0.1:' + app.port + '/?track=' + track + '&q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start, { timeout: 90000 });
  await page.evaluate(async () => {
    const state = window.__rw;
    for (let c = 0; c < 4; c++) state.bots.set(c, { color: c });
    await window.__start();
  });
  // posiciona a rodada antes da estrutura e espera a largada
  const setup = (i) => page.evaluate(async (i) => {
    const g = window.__rw.game, site = g.big.sites[i];
    if (g.big.sites.some((t) => t.state !== 'ready')) g.big.rebuild(g);
    window.__rw.cine = null;
    g.startRound(site.sFrom - 120);
    g.timer = 0.5;
    while (g.state === 'COUNTDOWN') await new Promise(requestAnimationFrame);
    for (let k = 0; k < 20; k++) await new Promise(requestAnimationFrame);
  }, i);
  // camera fixa por roteiro (debug livre): 'pose' = a pose da cena em simT 0; 'top' = de cima do trecho derrubado
  const rig = (i, kind) => page.evaluate(async (i, kind) => {
    const g = window.__rw.game, s = g.big.sites[i], d = window.__dbg;
    if (!d) return;
    if (!kind) { d.free = false; d.rig = null; return; }
    const src = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/render/cine.js'));
    const { cinePose } = src ? await import(src) : {};
    const p = g.track.pointAt(s.s), v = {};
    if (kind === 'pose' && cinePose) cinePose(s, 0, 0, v);
    else Object.assign(v, { x: p.x - p.tx * 30 - p.nx * 14 * (s.side || 1), y: s.y + 26, z: p.z - p.tz * 30 - p.nz * 14 * (s.side || 1), lx: p.x, ly: s.y, lz: p.z });
    d.on = true; d.free = true;
    d.rig = (cam) => { cam.position.set(v.x, v.y, v.z); cam.lookAt(v.lx, v.ly, v.lz); };
    for (let k = 0; k < 4; k++) await new Promise(requestAnimationFrame);
  }, i, kind);
  const shoot = async (file, i) => {
    await page.screenshot({ path: file });
    const st = await page.evaluate((i) => { const g = window.__rw.game, s = g.big.sites[i]; return `${s.kind} ${s.state} t=${(window.__rw.cine?.simT ?? -1).toFixed(2)} desvio=${(window.__rw.cine?.realD ?? -1).toFixed(2)}`; }, i);
    console.log(file, st);
  };
  for (const i of idxs.split(',').map(Number)) {
    await setup(i);
    if (mode !== 'fases') {
      await page.evaluate((i) => { const g = window.__rw.game; g.big.arm(g.big.sites[i], g, 0); }, i);
      const t0 = Date.now();
      let n = 0;
      for (const t of mode.split(',').map(Number)) {
        const wait = t * 1000 - (Date.now() - t0);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        if (process.env.TOP) await rig(i, 'top');
        await shoot(`${prefix}-${n++}.png`, i);
      }
      await rig(i, null);
      continue;
    }
    // antes: a estrutura de pe, vista da posicao em que a cena comeca
    await rig(i, 'pose');
    await shoot(`${prefix}-${i}-antes.png`, i);
    await rig(i, null);
    // 4.0: um quadro por plano da cena, pelo tempo da cena (__rw.cine.simT); missil: emerge, escotilha, motor, chegada, cogumelo
    const T = await page.evaluate((i) => {
      const g = window.__rw.game, s = g.big.sites[i]; g.big.arm(s, g, 0);
      const tl = (s.lead ?? 0) + 0.05 * (s.charges.length - 1), td = s.dur, a1 = Math.max(tl + 0.12, 0.35);
      return s.launch ? [['emerge', 0.9], ['escotilha', 2.5], ['motor', 3.8], ['chegada', td - 0.3], ['clarao', td + 0.4], ['cogumelo', td + 3.5]]
        : [['cargas', a1 * 0.6], ['inclinando', a1 + (td - a1) * 0.3], ['queda', td - 0.1], ['poeira', td + 0.7]];
    }, i);
    await page.waitForFunction(() => window.__rw.cine, { timeout: 60000, polling: 'raf' }); // a cena comeca no quadro seguinte ao disparo
    for (const [name, simT] of T) {
      await page.waitForFunction((simT) => (window.__rw.cine?.simT ?? 0) >= simT || !window.__rw.cine, { timeout: 120000, polling: 'raf' }, simT);
      await shoot(`${prefix}-${i}-${name}.png`, i);
    }
    await page.waitForFunction(() => (window.__rw.cine?.realD ?? 0) > 1.1 || !window.__rw.cine, { timeout: 120000, polling: 'raf' });
    await shoot(`${prefix}-${i}-desvio.png`, i);
    await page.waitForFunction(() => !window.__rw.cine, { timeout: 120000, polling: 'raf' });
    await frames(page, 30);
    await rig(i, 'top');
    await shoot(`${prefix}-${i}-entulho.png`, i);
    await rig(i, null);
  }
} finally {
  await browser?.close();
  await app.close();
}
if (errors.length) process.exitCode = 1;
