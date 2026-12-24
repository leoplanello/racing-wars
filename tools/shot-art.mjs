// node tools/shot-art.mjs <pista> [pasta]  -- arte do mapa: foto da selecao e do carregamento (inteira -> destruida)
// Confere: cartao e fundo com a arte, a transicao saindo aos poucos na tela ate a destruida, antes de a pista abrir.
// Roda com "reduzir movimento" ligado: a transicao tem de acontecer do mesmo jeito. Fotos em tmp/art-<pista>-*.png
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track = 'rio', folder = ''] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser, fail = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA ') + m); if (!c) fail++; };
fs.mkdirSync('tmp', { recursive: true });
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.setViewport({ width: 1280, height: 720 });
  page.on('pageerror', (e) => ok(false, 'erro: ' + e.message));
  page.on('response', (r) => { if (/maps\//.test(r.url()) && r.status() >= 400) ok(false, r.status() + ' ' + r.url()); });
  await page.goto(`http://127.0.0.1:${app.port}/?track=${track}`);
  await page.waitForFunction(() => window.__rw?.code && window.__start, { timeout: 60000 });
  await page.evaluate((folder) => { window.__rw.folder = folder || null; window.__goto('tracks'); }, folder);
  await page.waitForSelector('.scr.pick .pbg img.on', { timeout: 5000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 800));
  ok(await page.evaluate(() => [...document.querySelectorAll('.pbg img, .pcard.sel .pf')].filter((i) => i.naturalWidth > 0).length === 2), 'selecao: arte no fundo e no cartao');
  await page.screenshot({ path: `tmp/art-${track}-selecao.png` });
  // quadros que saem na tela (screencast), e nao o que o JS ve: montar a pista trava a pagina, e a transicao roda no compositor
  const cdp = await page.target().createCDPSession(), frames = [];
  cdp.on('Page.screencastFrame', (f) => { frames.push([f.metadata.timestamp * 1000, f.data]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 640, maxHeight: 360 });
  const t0 = Date.now();
  await page.evaluate(() => { window.__start().then(() => { window.__loaded = Date.now(); }); });
  await page.waitForFunction(() => window.__loaded, { timeout: 90000 });
  const end = await page.evaluate(() => ({ at: window.__loaded, hidden: document.getElementById('loader').hidden, left: !!document.querySelector('.ld-art') }));
  await cdp.send('Page.stopScreencast');
  // brilho medio da metade de cima: a arte inteira e clara, a destruida e escura
  const load = frames.filter((f) => f[0] >= t0 && f[0] < end.at - 60);
  const lum = await page.evaluate(async (list) => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 18; const x = c.getContext('2d', { willReadFrequently: true }), out = [];
    for (const d of list) { const i = new Image(); i.src = 'data:image/jpeg;base64,' + d; await i.decode(); x.drawImage(i, 0, 0, i.width, i.height / 2, 0, 0, 64, 18); const p = x.getImageData(0, 0, 64, 18).data; let s = 0; for (let k = 0; k < p.length; k += 4) s += p[k] + p[k + 1] + p[k + 2]; out.push(s / (64 * 18 * 3)); }
    return out;
  }, load.map((f) => f[1]));
  const hi = Math.max(...lum), lo = lum.at(-1), k = lum.map((v) => (hi - v) / (hi - lo)), T = load.map((f) => f[0] - t0);
  const mid = k.map((v, i) => [Math.round(T[i]), v]).filter(([, v]) => v > 0.03 && v < 0.97);
  const jump = Math.max(0, ...k.slice(1).map((v, i) => v - k[i])), gap = Math.max(0, ...mid.slice(1).map((m, i) => m[0] - mid[i][0]));
  console.log(`  ${load.length} quadros em ${Math.round(end.at - t0)} ms; transicao de ${mid[0]?.[0]} a ${mid.at(-1)?.[0]} ms, ${mid.length} quadros; maior salto ${(jump * 100).toFixed(0)}%, maior pausa ${gap} ms`);
  for (const want of [0.02, 0.35, 0.65, 1]) { const i = k.reduce((b, v, n) => (Math.abs(v - want) < Math.abs(k[b] - want) ? n : b), 0); fs.writeFileSync(`tmp/art-${track}-${Math.round(want * 100)}.jpg`, Buffer.from(load[i][1], 'base64')); }
  ok(jump <= 0.2, 'transicao gradual: nenhum salto acima de 20%');
  ok(end.hidden && !end.left, 'pista aberta e arte removida');
} catch (e) { console.error(e); fail++; } finally { await browser?.close(); app.close?.(); process.exit(fail ? 1 : 0); }
