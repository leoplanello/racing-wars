// node tools/check-brake.mjs [pista]  -- corrida (WINDOW=1: em janela visivel; com a tela bloqueada o Windows nao a desenha e a corrida nao anda) com um celular (toque de verdade) e o teclado:
// as duas setas freiam em velocidade de corrida e, seguradas, dao re. A janela abre atras das outras.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const track = process.argv[2] || 'farm';
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const launch = (headless) => puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless, args: ['--use-angle=d3d11', '--enable-gpu', '--window-size=1280,800', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion'] });
const A = await launch(!process.env.WINDOW), B = await launch(true);
const seen = new Set(), ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA ') + m); if (!c) process.exitCode = 1; };
try {
  const host = await A.newPage(), pad = await B.newPage();
  for (const [n, p] of [['tv', host], ['celular', pad]]) p.on('pageerror', (e) => { const m = `${n}: ${(e.stack || e.message).split('\n').slice(0, 4).join(' | ')}`; if (!seen.has(m)) { seen.add(m); ok(false, m); } });
  await host.goto(`http://127.0.0.1:${app.port}/?track=${track}`);
  await host.waitForFunction(() => window.__rw?.code && window.__start, { timeout: 60000 });
  await pad.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
  await pad.goto(`http://127.0.0.1:${app.port}/pad/?room=${await host.evaluate(() => window.__rw.code)}`);
  await host.waitForFunction(() => window.__rw.devices.size === 1, { timeout: 30000 });
  const id = await host.evaluate(() => { for (let k = 0; k < 4; k++) window.__addBot(); window.__rw.kbd = 20; return [...window.__rw.devices.keys()][0]; });
  await host.evaluate(() => window.__start());
  const speed = (who = id) => host.evaluate((i) => { const c = window.__rw.game.carById(i); return c.alive ? c.vx * Math.cos(c.h) + c.vz * Math.sin(c.h) : null; }, who);
  await host.waitForFunction(() => window.__rw.game?.state === 'RACING' && window.__rw.game.time > 3.1 && [0, 20].every((i) => window.__rw.game.carById(i)?.alive), { timeout: 90000 });
  const cdp = await pad.createCDPSession();
  const at = await pad.evaluate(() => ['btnL', 'btnR'].map((k) => { const r = document.getElementById(k).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.7 }; }));
  const both = async (down) => cdp.send('Input.dispatchTouchEvent', { type: down ? 'touchStart' : 'touchEnd', touchPoints: down ? at.map((p, k) => ({ ...p, id: k })) : [] });
  // sem piloto os carros batem logo: os dois voltam lado a lado para a reta da largada, a 43 u/s
  await host.evaluate((ids) => { const g = window.__rw.game, t = g.track; ids.forEach((i, k) => { const c = g.carById(i), p = t.pointAt(20), d = k * 8 - 4; c.x = p.x + p.nx * d; c.z = p.z + p.nz * d; t.nearest(c.x, c.z, -1, c.near); c.y = t.elevAt(20); c.h = Math.atan2(p.tz, p.tx); c.vx = p.tx * 43; c.vz = p.tz * 43; c.w = 0; }); }, [id, 20]);
  // os dois carros juntos, no comeco da reta: sem piloto eles so andam bem nos primeiros segundos
  await host.bringToFront();
  const v0 = [await speed(), await speed(20)];
  await Promise.all([both(true), host.keyboard.down('ArrowLeft'), host.keyboard.down('ArrowRight')]);
  await sleep(700);
  const v1 = [await speed(), await speed(20)], low = [...v1];
  for (let k = 0; k < 40 && Math.max(...low) > -5; k++) { await sleep(100); for (const q of [0, 1]) low[q] = Math.min(low[q], (await speed(q ? 20 : id)) ?? 99); }
  ['celular', 'teclado'].forEach((n, q) => {
    ok(v1[q] < v0[q] - 10, `${n}: freou de ${v0[q]?.toFixed(1)} para ${v1[q]?.toFixed(1)} u/s em 0,7 s`);
    ok(low[q] <= -5, `${n}: seguradas, deu re (${low[q]?.toFixed(1)} u/s)`);
  });
  await both(false);
  await host.waitForFunction((i) => { const c = window.__rw.game.carById(i); return c.vx * Math.cos(c.h) + c.vz * Math.sin(c.h) > 5; }, { timeout: 6000 }, id).then(() => ok(true, 'celular: soltou e voltou a andar para a frente'));
  await host.keyboard.up('ArrowLeft'); await host.keyboard.up('ArrowRight');
  if (process.env.SHOT) await host.screenshot({ path: process.env.SHOT });
} catch (e) { ok(false, `${e.message} ${await A.pages().then((p) => p.at(-1).evaluate(() => JSON.stringify({ fase: window.__rw?.phase, pausa: window.__rw?.paused, estado: window.__rw?.game?.state, t: window.__rw?.game?.time, carros: window.__rw?.game?.cars.map((c) => [c.id, c.alive, Math.round(c.speed)]) }))).catch(() => '')}`); } finally { await A.close(); await B.close(); await app.close(); }
process.exit();
