// node tools/hazcheck.js <pista> <fracao> <segundos> <prefixo> [kind] -- roda bots no Chrome headless, conta eventos de perigo
// e erros de pagina; foto na camera do jogo quando um perigo `kind` fica ativo (ou 'tunnel': carro dentro do tunel),
// e outra na camera de kart (tecla C). kind: herd | avalanche | lava@0.398 | tunnel | plane | wait.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track, frac = '0', secs = '30', prefix = 'hz', kind = ''] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser, errors = 0;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  // O teste local não deve registrar visitas na telemetria de produção.
  await page.setRequestInterception(true);
  page.on('request', r => {
    const url = new URL(r.url());
    if (url.protocol === 'https:') return r.respond({ status: 204 });
    return r.continue();
  });
  page.on('response', r => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url().split('?')[0]); });
  page.on('pageerror', (e) => { errors++; console.error('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors++; console.error('CONSOLE', m.text()); } });
  await page.goto('http://127.0.0.1:' + app.port + '/?track=' + track + '&q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start);
  const res = await page.evaluate(async (frac, secs, kind) => {
    const state = window.__rw;
    for (let c = 0; c < 8; c++) state.bots.set(c, { color: c });
    await window.__start();
    const g = state.game;
    g.startRound(g.track.length * frac);
    g.timer = 1;
    const tally = {};
    const upd = g.update.bind(g);
    g.update = (dt) => { const r = upd(dt); for (const e of g.events) { const k = e.type === 'hazard' ? 'hazard:' + e.kind + ':' + e.phase : e.type === 'hazardHit' ? 'hit:' + e.kind : e.type; tally[k] = (tally[k] || 0) + 1; } return r; };
    const frame = () => new Promise(requestAnimationFrame);
    while (g.state === 'COUNTDOWN') await frame();
    const t0 = performance.now();
    let found = null;
    while (performance.now() - t0 < secs * 1000) {
      await frame();
      if (found || !kind) continue;
      if (kind === 'plane') { // aviao agricola da fazenda em cima do pelotao
        const pl = window.__plane, c = g.cars.find((c) => c.alive);
        if (pl?.visible && c && Math.hypot(pl.position.x - c.x, pl.position.z - c.z) < 25) found = { x: c.x, z: c.z };
      } else if (kind === 'wait') { // so espera: foto no fim, no lider
        if (performance.now() - t0 < secs * 1000 - 50) continue;
        const c = g.cars.find((c) => c.alive) || g.cars[0];
        found = { x: c.x, z: c.z };
      } else if (kind === 'tunnel') {
        const tn = g.track.def.tunnel, L = g.track.length;
        const c = g.cars.find((c) => c.alive && c.near && g.track.wrapS(c.near.s - tn.from * L) > 30 && g.track.wrapS(c.near.s - tn.from * L) < (tn.to - tn.from) * L - 30);
        if (c) found = { x: c.x, z: c.z };
      } else {
        const [kd, at] = kind.split('@'); // 'lava@0.398': so o perigo que comeca nessa fracao
        const h = g.hazards.list.find((h) => h.kind === kd && (!at || Math.abs(h.s0 / g.track.length - Number(at)) < 0.004) && h.phase === 'active' && h.k > 0.35 && h.k < 0.6);
        if (h) found = { x: h.x, z: h.z };
      }
      if (found) { window.__found = found; return { tally, found }; }
    }
    return { tally, found };
  }, Number(frac), Number(secs), kind);
  console.log(JSON.stringify(res.tally), 'found', JSON.stringify(res.found));
  if (res.found) {
    await page.screenshot({ path: prefix + '-game.png' });
    await page.evaluate(async () => { // foto apontada para o perigo (camera livre do debug)
      const dbg = window.__dbg, g = window.__rw.game, { x, z } = window.__found;
      const gy = g.track.groundAt(x, z, -1).y;
      dbg.on = true; dbg.free = true;
      dbg.rig = (cam) => { cam.position.set(x + 45, gy + 38, z + 45); cam.lookAt(x, gy + 1, z); };
      const frame = () => new Promise(requestAnimationFrame);
      for (let i = 0; i < 3; i++) await frame();
    });
    await page.screenshot({ path: prefix + '-spot.png' });
    await page.evaluate(() => { window.__dbg.on = false; window.__dbg.free = false; window.__dbg.rig = null; });
    await page.keyboard.press('c');
    await page.evaluate(() => new Promise((r) => { let n = 0; const f = () => (++n > 10 ? r() : requestAnimationFrame(f)); f(); }));
    await page.screenshot({ path: prefix + '-kart.png' });
    console.log(prefix + '-game.png', prefix + '-kart.png');
  }
} finally {
  console.log('erros de pagina:', errors);
  await browser?.close();
  await app.close();
}
