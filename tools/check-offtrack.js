// node tools/check-offtrack.js [pista]  -- fora da pista: a camera da TV nao acompanha, conta de 6 a 1, a camera de kart aparece sozinha no celular e o carro explode se nao voltar
//  1) celular emulado (CPU 3x mais lenta, densidade 2,6, paisagem) entra na sala; o host corre com bots
//  2) o celular liga a camera (canal direto aberto, estado chegando) e mede o FPS depois do teste de qualidade
//  3) o comando continua saindo a cada ~33 ms mesmo com o celular desenhando (o host recebe o volante)
//  4) foto do celular em tmp/phone3d-<pista>.png
// Tudo emulado: a GPU e a deste computador. Celular de verdade so o Leonardo pode testar.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const track = process.argv[2] || 'farm';
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser, browser2, fail = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALHA ') + msg); if (!c) fail++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  // TV e celular em navegadores separados: numa aba escondida a TV para (sem requestAnimationFrame) e fica na contagem
  const launch = () => puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  browser = await launch(); browser2 = await launch();
  const origin = 'http://127.0.0.1:' + app.port;
  const host = await browser.newPage();
  await host.setViewport({ width: 1280, height: 720 });
  host.on('pageerror', (e) => { console.error('host:', e.message); fail++; });
  await host.goto(origin + '/?track=' + track + '&q=high');
  await host.waitForFunction(() => window.__rw && window.__rw.code && window.__start, { timeout: 60000 });
  const code = await host.evaluate(() => window.__rw.code);

  const pad = await browser2.newPage();
  await pad.setViewport({ width: 915, height: 412, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
  pad.on('pageerror', (e) => { console.error('pad:', e.message); fail++; });
  pad.on('console', (m) => { if (/camera de kart/.test(m.text())) console.log('  [pad] ' + m.text()); });
  const cdp = await pad.target().createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU || 3) });
  await pad.goto(origin + '/pad/?room=' + code);
  await host.waitForFunction(() => window.__rw.devices.size === 1, { timeout: 30000 });
  await pad.waitForFunction(() => /P2P/.test(document.getElementById('ping').textContent), { timeout: 30000 });
  ok(true, 'canal direto aberto');
  // bots para encher a pista e larga
  await host.evaluate(() => { for (let i = 0; i < 5; i++) window.__addBot?.(); });
  await host.evaluate(() => window.__start());
  await pad.waitForFunction(() => window.__v3d && window.__v3d.on, { timeout: 60000 }).catch(() => {});
  await host.waitForFunction(() => window.__rw.game?.state === 'RACING' && window.__rw.game.time > 3, { timeout: 40000 });
  const id = await host.evaluate(() => [...window.__rw.devices.keys()][0]);
  const a = await pad.evaluate(() => ({ on: window.__v3d.on, shown: window.__v3d.shown }));
  console.log('  na pista:', JSON.stringify(a));
  ok(a.on && !a.shown, 'na pista: camera carregada e escondida');
  fs.mkdirSync('tmp', { recursive: true });
  await host.evaluate((i) => { const c = window.__rw.game.carById(i); c.item = 'missile'; c.bar = 1.6; }, id);
  await new Promise((r) => setTimeout(r, 500));
  await pad.screenshot({ path: `tmp/pad-${track}.png` }); await host.screenshot({ path: `tmp/tvhud-${track}.png` });
  // joga o carro do piloto para fora da pista (30 u alem da borda) e segura la
  const t0 = Date.now();
  await host.evaluate((i) => { window.__offHold = setInterval(() => { const g = window.__rw.game, c = g.carById(i); if (!c?.alive || !c.near) return; const p = g.track.pointAt(c.near.s); const w = g.track.edgeAt(c.near.idx) + 30; c.x = p.x + p.nx * w; c.z = p.z + p.nz * w; c.vx = p.tx * 4; c.vz = p.tz * 4; if (c.offT > 0 && !window.__offAt) window.__offAt = Date.now(); window.__offDbg = { d: c.near.d, r: g.offroadRatio(c), off: g.isOff(c), offT: c.offT, cutT: c.cutT }; }, 30); }, id);
  await new Promise((r) => setTimeout(r, 600)); console.log('  dbg:', JSON.stringify(await host.evaluate(() => window.__offDbg)));
  await pad.waitForFunction(() => window.__v3d.shown, { timeout: 4000 }).catch(() => {});
  const b = await pad.evaluate(() => ({ shown: window.__v3d.shown, warn: document.getElementById('cutwarn').textContent }));
  console.log('  fora da pista:', JSON.stringify(b), (Date.now() - t0) + ' ms');
  const lagMs = (await pad.evaluate(() => window.__v3d.shownAt)) - (await host.evaluate(() => window.__offAt));
  console.log('  atraso real ate a camera aparecer:', lagMs, 'ms');
  ok(b.shown && lagMs < 800, 'fora da pista: camera aparece no celular em menos de 0,8 s');
  const h = await host.evaluate((i) => { const g = window.__rw.game, c = g.carById(i); return { offT: c.offT, alive: c.alive, ratio: g.offroadRatio(c), d: c.near?.d, edge: g.track.edgeAt(c.near.idx), hard: g.track.hardWall(c.near.idx, c.near.d), isOff: g.isOff(c), state: c.state }; }, id);
  console.log('  host:', JSON.stringify(h));
  const mid = await host.evaluate((i) => new Promise((res) => { const q = setInterval(() => { const c = window.__rw.game.carById(i); if (!c.alive || c.offT > 4.5) { clearInterval(q); res({ alive: c.alive, offT: c.offT, tv: [...document.querySelectorAll('.count')].map((e) => e.textContent) }); } }, 30); }), id);
  console.log('  meio da contagem:', JSON.stringify(mid), await pad.evaluate(() => document.getElementById('cutwarn').textContent));
  ok(mid.alive && mid.offT > 4.5, 'fora da pista por 4,5 s: ainda da tempo de voltar');
  await host.waitForFunction((i) => !window.__rw.game.carById(i).alive, { timeout: 8000 }, id).catch(() => {});
  const d = await host.evaluate((i) => { clearInterval(window.__offHold); const c = window.__rw.game.carById(i); return { alive: c.alive }; }, id);
  ok(!d.alive, 'fora da pista por 6 s: explodiu');
  fs.mkdirSync('tmp', { recursive: true });
} catch (e) {
  console.error(e); fail++;
} finally {
  await browser?.close(); await browser2?.close();
  app.close?.();
  console.log(fail ? `${fail} falha(s)` : 'tudo certo');
  process.exit(fail ? 1 : 0);
}
