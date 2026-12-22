// node tools/check-fullscreen.js -- o botao de tela cheia do controle em navegadores simulados:
// iPhone (sem API de tela cheia: mostra como adicionar a tela inicial), Xiaomi/antigo (so a versao webkit) e Chrome (API padrao).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
const cases = [
  { name: 'iPhone Safari', ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', api: 'none', want: 'hint-ios' },
  { name: 'Xiaomi (so webkit)', ua: 'Mozilla/5.0 (Linux; U; Android 13; 2201117TG) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/112.0 Mobile Safari/537.36 XiaoMi/MiuiBrowser/17.8', api: 'webkit', want: 'webkit' },
  { name: 'Chrome Android', ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36', api: 'std', want: 'std' },
];
let fail = 0, browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  for (const c of cases) {
    const page = await browser.newPage();
    await page.setUserAgent(c.ua);
    await page.setViewport({ width: 800, height: 380, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument((api) => {
      const E = Element.prototype;
      window.__fs = [];
      for (const k of ["requestFullscreen", "webkitRequestFullscreen", "webkitRequestFullScreen", "mozRequestFullScreen", "msRequestFullscreen"]) delete E[k];
      if (api === 'std') E.requestFullscreen = function (o) { window.__fs.push('std:' + JSON.stringify(o)); return Promise.reject(new Error('headless')); };
      if (api === 'webkit') E.webkitRequestFullscreen = function () { window.__fs.push('webkit'); };
    }, c.api);
    page.on('pageerror', (e) => console.log('ERRO', e.message)); page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
    await page.goto(`http://127.0.0.1:${app.port}/pad/`);
    await page.evaluate(() => { document.getElementById('join').hidden = true; document.getElementById('pad').hidden = false; });
    await page.evaluate(() => document.getElementById('fs').click());
    await new Promise((r) => setTimeout(r, 1500));
    const got = await page.evaluate(() => ({ calls: window.__fs, hint: !document.getElementById('fshint').hidden, text: document.getElementById('fstext').textContent }));
    const ok = c.want === 'hint-ios' ? got.hint && /Tela de Início/.test(got.text) : c.want === 'webkit' ? got.calls.includes('webkit') : got.calls.some((x) => x.startsWith('std:{"navigationUI":"hide"}'));
    console.log(ok ? 'OK  ' : 'FALHA', c.name, JSON.stringify(got.calls), got.hint ? 'dica: ' + got.text.slice(0, 70) : 'sem dica');
    if (!ok) fail++;
    await page.close();
  }
  const m = await (await fetch(`http://127.0.0.1:${app.port}/pad/manifest.webmanifest`)).json();
  const okM = m.display === 'fullscreen' && m.orientation === 'landscape';
  console.log(okM ? 'OK  ' : 'FALHA', 'manifest', m.display, m.orientation, m.start_url);
  if (!okM) fail++;
} finally {
  await browser?.close();
  app.close?.();
  process.exit(fail ? 1 : 0);
}
