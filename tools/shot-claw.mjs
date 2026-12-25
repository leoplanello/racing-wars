// node tools/shot-claw.mjs <pista> <alvo: box|critter|car> <saida-prefixo> [segundos,...] -- o carro 0 usa a garra num alvo a frente,
// (caixa e bicho vao ao teto e saem em 1,4 s; carro cai atras do dono); fotografa a TV nos tempos pedidos (a partir do disparo)
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track = 'farm', what = 'box', prefix = 'tmp/claw', times = '0.3,0.9,1.6,2.0'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
const errors = [];
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('pageerror', (e) => { errors.push(e.message); console.error(e); });
  await page.goto('http://127.0.0.1:' + app.port + '/?track=' + track + '&q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start);
  const info = await page.evaluate(async (what) => {
    const state = window.__rw;
    for (let c = 0; c < 3; c++) state.bots.set(c, { color: c });
    await window.__start();
    const g = state.game, frame = () => new Promise(requestAnimationFrame);
    g.timer = 0.5;
    while (g.state === 'COUNTDOWN') await frame();
    for (let k = 0; k < 90; k++) await frame();
    const a = g.cars[0];
    a.isBot = false;
    const fx = Math.cos(a.h), fz = Math.sin(a.h);
    if (what === 'box') g.items.boxes[0] && Object.assign(g.items.boxes[0], { x: a.x + fx * 30, z: a.z + fz * 30, active: true, h: 0 });
    if (what === 'critter') { const at = { x: a.x + fx * 30, z: a.z + fz * 30 }; const real = g.critterAt; g.critterAt = (x, z, r) => (Math.hypot(x - at.x, z - at.z) < 4 ? real(x, z, 40) : null); }
    if (what === 'car') { const b = g.cars[1]; Object.assign(b, { x: a.x + fx * 28, z: a.z + fz * 28, y: a.y, h: a.h, vx: a.vx, vz: a.vz }); g.track.nearest(b.x, b.z, a.near.idx, b.near); b.prevS = b.near.s; b.progress = a.progress + 28; }
    a.item = 'claw'; a.wantFire = true;
    const t0 = performance.now();
    (async () => { while (performance.now() - t0 < 1400) await frame(); if (a.cargo) a.wantFire = true; })();
    return { cargoAt: what };
  }, what);
  console.log(JSON.stringify(info));
  const t0 = Date.now();
  let n = 0;
  for (const t of times.split(',').map(Number)) {
    const wait = t * 1000 - (Date.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const file = `${prefix}-${n++}.png`;
    await page.screenshot({ path: file });
    console.log(file, t, await page.evaluate(() => { const g = window.__rw.game, a = g.cars[0]; return JSON.stringify({ cargo: a.cargo?.kind || null, atras: +((a.x - g.cars[1].x) * Math.cos(a.h) + (a.z - g.cars[1].z) * Math.sin(a.h)).toFixed(1), altura: +(g.cars[1].y - a.y).toFixed(1), preso: g.cars[1].hooked, claws: g.items.claws.length, throws: g.items.throws.length }); }));
  }
} finally {
  await browser?.close();
  await app.close();
}
if (errors.length) process.exitCode = 1;
