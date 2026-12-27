// node tools/shot-arrows.mjs <pista> <saida-prefixo> : uma foto com a CAMERA DO JOGO chegando em cada seta virtual da pista
// (bloqueios e bocas de desvio, render/arrows.js). Para cada uma, recomeca a rodada com 8 bots PRE u antes da curva e fotografa
// T s depois da largada. KART=1: um bot so, com a camera de kart (a do celular). DOWN=1 derruba antes as estruturas das acoes grandes (setas dos desvios). Env W/H, T (2,2), PRE (100),
// SIGNS=1: placas grandes de curva (def.signs). ONE=i: derruba so a acao grande i e fotografa o desvio dela.
// ARROWS = caminho de outro render/arrows.js (para fotografar a versao antiga com as mesmas posicoes).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { start } from '../server/app.js';
import { buildTrack } from '../sim/track.js';
import { bigSites } from '../sim/bigactions.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const [id, prefix] = process.argv.slice(2);
const { blockTurn, signSpots } = await import(pathToFileURL(process.env.ARROWS || path.join(here, '../public/host/render/arrows.js')).href);
const def = (await import(pathToFileURL(path.join(here, `../sim/tracks/${id}.js`)).href)).default, track = buildTrack(def), L = track.length;
const one = process.env.ONE === undefined ? -1 : Number(process.env.ONE), down = !!process.env.DOWN || one >= 0, PRE = Number(process.env.PRE || 100);
const spots = process.env.SIGNS ? signSpots(track).map((g) => ({ what: `placa ${g.arrow} ${Math.round(g.x)},${Math.round(g.z)}`, s0: g.s }))
  : down
  ? bigSites(track).filter((s, i) => s.br && (one < 0 || i === one)).map((s) => ({ what: `desvio ${s.name}`, s0: s.br.sFrom }))
  : (def.blocks || []).filter((b) => b.arrow && ['rio', 'europa', 'fazenda'].includes(id)).map((b) => ({ what: `bloqueio ${b.kind} ${b.at}`, s0: blockTurn(track, b).s0 }));
if (process.env.DRY) { console.log(spots.map((s) => `${s.what} ${Math.round(s.s0)}`).join('\n')); process.exit(0); }
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: Number(process.env.W || 1280), height: Number(process.env.H || 720) });
  page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
  await page.goto('http://127.0.0.1:' + app.port + '/?track=' + id + '&q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start, { timeout: 90000 });
  await page.evaluate(async (k) => { for (let c = 0; c < (k ? 1 : 8); c++) window.__rw.bots.set(c, { color: c }); await window.__start(); if (k) window.__rw.camMode = 'split'; }, !!process.env.KART);
  if (down) await page.evaluate(async (one) => {
    const g = window.__rw.game, frame = () => new Promise(requestAnimationFrame);
    while (g.state === 'COUNTDOWN') await frame();
    const pick = g.big.sites.filter((t, i) => one < 0 || i === one);
    for (const t of pick) g.big.arm(t, g, -1);
    const t0 = performance.now();
    while (performance.now() - t0 < 30000 && !pick.every((t) => t.state === 'down')) await frame();
  }, one);
  let n = 0;
  for (const sp of spots) {
    const info = await page.evaluate(async (s, t) => {
      const g = window.__rw.game, frame = () => new Promise(requestAnimationFrame);
      g.startRound(s);
      g.timer = 1;
      while (g.state === 'COUNTDOWN') await frame();
      const t0 = performance.now();
      while (performance.now() - t0 < t * 1000) await frame();
      const lead = [...g.cars].sort((a, b) => b.progress - a.progress)[0];
      return { x: Math.round(lead.x), z: Math.round(lead.z), s: Math.round(lead.near.s) };
    }, (sp.s0 - PRE + L) % L, Number(process.env.T || 2.2));
    const file = `${prefix}-${n++}.png`;
    await page.screenshot({ path: file });
    console.log(file, sp.what, 'curva s', Math.round(sp.s0), 'lider', info);
  }
} finally {
  await browser?.close();
  await app.close();
}
