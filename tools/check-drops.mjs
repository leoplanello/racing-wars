// node tools/check-drops.mjs [pista=farm] [segundos=240] -- TV no Chrome headless + 4 celulares (WebSocket) numa corrida longa;
// conta quedas da TV e dos celulares (registro do servidor) e o maior pacote que a TV manda. Sai com erro se alguem cair.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import { start } from '../server/app.js';
import { encodeInput } from '../shared/protocol.js';

const [track = 'farm', secs = '240'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const drops = [];
const log = console.log;
console.log = (...a) => { const s = a.join(' '); if (s.includes('"queda"')) drops.push(JSON.parse(s)); else log(...a); };
const app = await start(0, { logDrops: true });
let browser, fail = 0, maxOut = 0;
const phones = [];
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  const host = await browser.newPage();
  await host.setViewport({ width: 1280, height: 720 });
  host.on('pageerror', (e) => { console.error('host:', e.message); fail++; });
  await host.evaluateOnNewDocument(() => { const send = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { window.__maxOut = Math.max(window.__maxOut || 0, d.length || d.byteLength || 0); return send.call(this, d); }; });
  await host.goto('http://127.0.0.1:' + app.port + '/?track=' + track);
  await host.waitForFunction(() => window.__rw && window.__rw.code && window.__start, { timeout: 60000 });
  const code = await host.evaluate(() => window.__rw.code);
  for (let i = 0; i < 4; i++) {
    const ws = new WebSocket(`ws://127.0.0.1:${app.port}/ws`);
    const p = { ws, closes: 0, hostgone: 0, seq: 0, t: Math.random() * 9 };
    ws.on('open', () => ws.send(JSON.stringify({ t: 'join', room: code, clientId: 'fake' + i, name: 'F' + i })));
    ws.on('message', (d) => { try { const m = JSON.parse(d.toString()); if (m.t === 'hostgone') p.hostgone++; } catch {} });
    ws.on('close', () => p.closes++);
    p.timer = setInterval(() => { if (ws.readyState === 1) { p.t += 0.033; ws.send(encodeInput(Math.sin(p.t), false, ++p.seq & 255)); } }, 33);
    p.ping = setInterval(() => { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping', ts: Date.now() })); }, 2000);
    phones.push(p);
  }
  await host.waitForFunction(() => window.__rw.devices.size === 4, { timeout: 20000 });
  await host.evaluate(() => window.__start());
  const t0 = Date.now();
  while (Date.now() - t0 < Number(secs) * 1000) await new Promise((r) => setTimeout(r, 5000));
  maxOut = await host.evaluate(() => window.__maxOut || 0);
} catch (e) { console.error(e); fail++; } finally {
  for (const p of phones) { clearInterval(p.timer); clearInterval(p.ping); p.ws.close(); }
  await browser?.close();
  await new Promise((r) => setTimeout(r, 300));
  const during = drops.filter((d) => d.segundos > 2);
  log('quedas registradas pelo servidor:', JSON.stringify(during.slice(0, 10)));
  log('celulares: fechou', phones.map((p) => p.closes).join(','), ' tela sumiu', phones.map((p) => p.hostgone).join(','));
  log('maior pacote da TV:', maxOut, 'bytes (limite do servidor 16384)');
  await app.close();
  const bad = phones.some((p) => p.closes > 1 || p.hostgone) || maxOut > 16384;
  log(bad || fail ? 'FALHA' : 'sem quedas');
  process.exit(bad || fail ? 1 : 0);
}
