// node tools/check-menu.mjs [pasta=tmp]  -- selecao de mapas: em varios tamanhos de tela, todos os mapas cabem sem rolar, o escolhido
// e bem maior, as setas andam na fileira e trocam de fileira no mesmo mapa. Roda com "reduzir movimento" ligado. Grava fotos.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';
const dir = process.argv[2] || 'tmp';
fs.mkdirSync(dir, { recursive: true });
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
let fail = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA ') + m); if (!c) fail++; };
try {
  const p = await b.newPage();
  p.on('pageerror', (e) => ok(false, 'erro: ' + e.message));
  p.on('response', (r) => { if (/maps\//.test(r.url()) && r.status() >= 400) ok(false, r.status() + ' ' + r.url()); });
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await p.setViewport({ width: 1280, height: 720 });
  await p.goto(`http://127.0.0.1:${app.port}/`);
  await p.waitForFunction(() => window.__rw && window.__goto);
  await p.evaluate(() => { window.__rw.folder = null; window.__goto('tracks'); });
  const sel = () => p.evaluate(() => window.__tracks[window.__rw.trackIdx].id);
  ok(await sel() === 'rio', 'abre com o Rio selecionado: ' + await sel());
  for (const [w, h] of [[1920, 1080], [1280, 720], [960, 540], [1024, 768], [2560, 1080]]) {
    await p.setViewport({ width: w, height: h });
    await wait(1300);
    const r = await p.evaluate(() => {
      const box = (e) => e.getBoundingClientRect(), cs = [...document.querySelectorAll('.pcard')], s = document.querySelector('.pcard.sel');
      const els = [...cs, ...document.querySelectorAll('.prow h3, .scr.pick .tfoot, .scr.pick .thead')];
      const out = els.filter((e) => { const q = box(e); return q.left < 0 || q.top < 0 || q.right > innerWidth + 1 || q.bottom > innerHeight + 1; }).length;
      const rows = [...document.querySelectorAll('.prow')].map(box), foot = box(document.querySelector('.scr.pick .tfoot'));
      const small = box(cs.find((c) => c !== s && c.parentNode === s.parentNode));
      const cut = cs.filter((c) => c !== s && c.querySelector('.pt').scrollHeight > c.clientHeight).length;
      return { n: cs.length, out, cut, ratio: box(s).width / small.width, over: rows[0].bottom > rows[1].top + 1 || rows[1].bottom > foot.top + 1, big: Math.round(box(s).width), small: Math.round(small.width) };
    });
    ok(!r.out && !r.over && !r.cut && r.ratio > 4, `${w}x${h}: ${r.n} mapas na tela, escolhido ${r.big}px, outros ${r.small}px ${r.out || r.over || r.cut ? JSON.stringify(r) : ''}`);
    await p.screenshot({ path: `${dir}/menu-${w}.png` });
  }
  await p.setViewport({ width: 1280, height: 720 });
  // o Rio ja vem selecionado: clicar nele com a selecao igual comecaria a partida, entao sai antes e volta
  await p.evaluate(() => document.querySelector('.pcard[data-i="2"]').click()); await wait(300);
  await p.evaluate(() => [...document.querySelectorAll('.pcard')].find((c) => /Rio de Janeiro/.test(c.textContent)).click());
  for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 768], [2560, 1080]]) { // a foto do Rio e 3:2: tem de aparecer inteira
    await p.setViewport({ width: w, height: h }); await wait(1300);
    const r = await p.evaluate(() => {
      const s = document.querySelector('.pcard.sel'), f = s.querySelector('.pf'), rows = [...document.querySelectorAll('.prow')].map((e) => e.getBoundingClientRect());
      return { rio: /rio\.jpg/.test(f.src), cut: Math.abs(f.clientHeight / f.clientWidth / (f.naturalHeight / f.naturalWidth) - 1), over: rows[0].bottom > rows[1].top + 1 || rows[1].bottom > document.querySelector('.scr.pick .tfoot').getBoundingClientRect().top + 1 || document.querySelector('.scr.pick .thead').getBoundingClientRect().top < 0 };
    });
    ok(r.rio && r.cut < 0.02 && !r.over, `${w}x${h}: foto do Rio inteira ${JSON.stringify(r)}`);
    await p.screenshot({ path: `${dir}/menu-rio-${w}.png` });
  }
  await p.setViewport({ width: 1280, height: 720 });
  await p.evaluate(() => document.querySelector('.pcard[data-i="2"]').click()); // Passo da Montanha (3a da fileira)
  await p.keyboard.press('ArrowRight'); const a = await sel();
  await p.keyboard.press('ArrowDown'); const c = await sel();
  ok(c === a + '-v1', `direita -> ${a}; baixo -> ${c}`);
  await wait(1200); await p.screenshot({ path: `${dir}/menu-baixo.png` });
  await p.keyboard.press('ArrowUp'); ok(await sel() === a, 'cima volta para ' + a);
  await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft');
  ok(await sel() === 'rio', 'esquerda ate o comeco da fileira: ' + await sel());
  await p.evaluate(() => document.querySelector('.pcard[data-i="5"]').click()); ok(await sel() === 'ice', 'clique escolhe');
} finally { await b.close(); await app.close(); }
process.exit(fail ? 1 : 0);
