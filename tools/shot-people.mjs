// node tools/shot-people.mjs <pista> <saida-prefixo> [roupas] [distancia] -- fotos de perto das pessoas (render/people.js)
// Camera parada de frente para um grupo de cada roupa pedida (lista separada por virgula, ex.: tourist,cowboy; padrao: uma
// de cada). DEMO=1 poe o grupo em cada animacao (andar, correr, fugir, dancar, torcer, voar, caido) e fotografa cada uma.
// CHECK=1 confere que a fase do passo nao salta. FPS=1 mede o FPS durante 6 s com a camera parada sobre a multidao (MASS=300 cria 300 pessoas perto da largada).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track = 'lab', prefix = 'people', outfits = '', dist = '5.5'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: Number(process.env.W || 1280), height: Number(process.env.H || 720) });
  page.on('pageerror', (e) => { errors.push(e.message); console.error(e); });
  // MASS=n: zona de teste com n pessoas (crowd) perto da largada; TEST='[zonas]' acrescenta zonas no formato de liv.people
  const zones = JSON.parse(process.env.TEST || '[]');
  if (process.env.MASS) zones.push({ test: true, crowd: true, from: 0.035, to: 0.1, count: Math.round(process.env.MASS / 4), outfit: process.env.MASS_OUTFIT || 'townsfolk', d0: 1, d1: 16, cross: 0, act: process.env.MASS_ACT });
  await page.evaluateOnNewDocument((z) => { globalThis.__peopleTest = z; }, zones);
  await page.goto('http://127.0.0.1:' + app.port + '/?debug&track=' + track + '&q=ultra');
  await page.addStyleTag({ content: '#debug, #soundhint { display: none !important; }' });
  await page.waitForFunction(() => window.__rw && window.__start);
  await page.evaluate(async () => {
    for (let c = 0; c < 4; c++) window.__rw.bots.set(c, { color: c });
    await window.__start();
  });
  await page.waitForFunction(() => globalThis.__people && window.__dbg, { timeout: 60000 });
  await sleep(1500);
  const list = await page.evaluate(() => {
    const seen = new Map();
    for (const r of globalThis.__people.all) if (!r.pts && !seen.has(r.outfit)) seen.set(r.outfit, r.outfit);
    return [...seen.keys()];
  });
  const want = outfits ? outfits.split(',') : list;
  const aim = (outfit, d, demo) => page.evaluate((outfit, d, demo) => {
    const P = globalThis.__people, all = P.all.filter((r) => r.outfit === outfit && !r.pts);
    if (!all.length) return false;
    const r = all[Math.floor(all.length / 2)];
    const near = all.filter((q) => (q.homeX - r.homeX) ** 2 + (q.homeZ - r.homeZ) ** 2 < 36);
    if (demo && P.demo) P.demo(near, demo);
    const yaw = r.ry, fx = Math.cos(yaw), fz = -Math.sin(yaw); // de frente para quem olha a pista
    const dbg = window.__dbg;
    dbg.on = true; dbg.free = true;
    dbg.rig = (cam) => { cam.position.set(r.x + fx * d + fz * 1.2, r.y + 1.7 + d * 0.12, r.z + fz * d - fx * 1.2); cam.lookAt(r.x, r.y + 1.15, r.z); };
    return true;
  }, outfit, Number(d), demo);
  const demos = process.env.DEMO ? ['walk', 'run', 'panic', 'dance', 'cheer', 'fly', 'down'] : [null];
  for (const o of want) for (const demo of demos) {
    if (!(await aim(o, dist, demo))) { console.log('sem', o); continue; }
    await sleep(demo === 'fly' ? 250 : 700);
    const file = `${prefix}-${o}${demo ? '-' + demo : ''}.png`;
    await page.screenshot({ path: file });
    console.log(file);
  }
  if (process.env.CHECK) { // passo sem saltos: maior velocidade da fase entre quem anda (rad/s; correr fica perto de 15)
    const res = await page.evaluate(async () => {
      const P = globalThis.__people, frame = () => new Promise(requestAnimationFrame), TAU = Math.PI * 2;
      let worst = 0, n = 0, prev = new Map(), stuck = 0, t0 = performance.now();
      for (let f = 0; f < 240; f++) {
        await frame();
        const t1 = performance.now(), dt = Math.min(0.05, (t1 - t0) / 1000); t0 = t1;
        for (const r of P.all) {
          const walking = r.sb === P.ACT.walk || r.sb === P.ACT.run || r.sb === P.ACT.panic;
          if (walking && prev.has(r)) { let d = Math.abs(r.ph - prev.get(r)); d = Math.min(d, TAU - d); worst = Math.max(worst, d / dt); n++; }
          prev.set(r, r.ph);
        }
      }
      for (const r of P.all) if (r.state === 'idle' && (r.sb === P.ACT.walk || r.sb === P.ACT.run) && !r.pts && !r.walkR && !r.fleeing) stuck++;
      return { worst: worst.toFixed(1), samples: n, stuck };
    });
    console.log('PASSO', JSON.stringify(res));
  }
  if (process.env.FPS) {
    const fps = await page.evaluate(async () => {
      const P = globalThis.__people, test = P.all.filter((q) => q.tz), list = test.length ? test : P.all;
      let x = 0, y = 0, z = 0;
      for (const q of list) { x += q.homeX; y += q.y; z += q.homeZ; }
      x /= list.length; y /= list.length; z /= list.length;
      const dbg = window.__dbg;
      dbg.on = true; dbg.free = true;
      dbg.rig = (cam) => { cam.position.set(x + 34, y + 26, z + 34); cam.lookAt(x, y, z); };
      const frame = () => new Promise(requestAnimationFrame);
      for (let k = 0; k < 60; k++) await frame();
      const t0 = performance.now(); let n = 0;
      while (performance.now() - t0 < 6000) { await frame(); n++; }
      const sc = window.__rw.sc, info = sc?.renderer?.info?.render;
      return { fps: (n / ((performance.now() - t0) / 1000)).toFixed(1), people: P.all.length, calls: info?.calls, tris: info?.triangles };
    });
    await page.screenshot({ path: `${prefix}-fps.png` });
    console.log('FPS', JSON.stringify(fps));
  }
} finally {
  await browser?.close();
  app.close?.();
  if (errors.length) { console.error('ERROS', errors.length); process.exitCode = 1; }
  process.exit();
}
