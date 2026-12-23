// node tools/check-animals.mjs [pista=farm] [grupos=4] [segundos por grupo=14] -- confere os bichos de render/animals.js.
// Para cada grupo (bichos espalhados pela volta), poe os carros parados na largada ao lado dele por `segundos` (o bicho so
// anda perto dos carros) e depois solta a corrida por 4 s (fuga e atropelo). A cada 0,25 s, todo bicho em casa (nao
// arremessado nem voando) precisa estar fora de qualquer colisor do cenario (arvore, pedra, casa, cerca de madeira, prop),
// longe da cerca/muro da beira da pista e fora da agua, com folga de 95% do raio do corpo. Tambem conta quantos dos bichos
// perto dos carros andaram e por que o caminho foi recusado. Sai com erro se algum bicho encostar ou se quase ninguem andar.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track = 'farm', groups = '4', secs = '14'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser, fail = false;
const errors = [];
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 640, height: 360 });
  page.on('pageerror', (e) => { errors.push(e.message); console.error(e); });
  await page.goto('http://127.0.0.1:' + app.port + '/?debug&track=' + track + '&q=low');
  await page.waitForFunction(() => window.__rw && window.__start);
  const res = await page.evaluate(async (groups, secs) => {
    for (let c = 0; c < 6; c++) window.__rw.bots.set(c, { color: c });
    await window.__start();
    const g = window.__rw.game, tr = g.track, sc = tr.scenery, T = tr.terrain, fence = tr.animalFence;
    for (const c of g.cars) c.god = true;
    const all = Object.entries(tr.animalLots || {}).flatMap(([k, l]) => l.map((r) => [k, r]));
    const hit = {}, bad = new Set(), near = [], nr = tr.newNear();
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const look = () => {
      for (const [k, r] of all) {
        if (r.state !== 'idle' || r.fy > 0.5) continue;
        let worst = 0, what = '';
        for (const c of sc?.query ? sc.query(r.x, r.z, 4, near) : []) {
          const v = c.r + r.rad * 0.95 - Math.hypot(r.x - c.x, r.z - c.z);
          if (v > worst) { worst = v; what = c.kind; }
        }
        const f = fence?.(r.x, r.z);
        if (f && Math.abs(f.gap) < r.rad * 0.95) { worst = 1; what = 'cerca da pista'; }
        if (T && T.waterAt(r.x, r.z)) { worst = 1; what = 'agua'; }
        if (worst > 0.05) { const key = k + ' em ' + what; hit[key] = (hit[key] || 0) + 1; bad.add(r); }
      }
    };
    let active = 0, moved = 0;
    const picks = all.filter((_, i) => i % Math.max(1, Math.floor(all.length / groups)) === 0).slice(0, groups);
    for (const [, a] of picks) {
      tr.nearest(a.homeX, a.homeZ, -1, nr);
      g.startRound(nr.s - 15); g.debug.noCut = true;
      const box = (r) => g.cars.some((c) => Math.abs(c.x - r.homeX) < 160 && Math.abs(c.z - r.homeZ) < 160);
      await wait(400);
      const mine = all.filter(([, r]) => r.walkR > 0.3 && !r.belly && box(r)).map(([, r]) => [r, r.x, r.z]);
      const t0 = performance.now();
      while (performance.now() - t0 < secs * 1000) { g.timer = 99; look(); await wait(250); }
      active += mine.length;
      moved += mine.filter(([r, x, z]) => (r.x - x) ** 2 + (r.z - z) ** 2 > 0.04).length;
      g.timer = 0.2;
      for (let k = 0; k < 16; k++) { look(); await wait(250); }
    }
    return { animals: all.length, active, moved, hit, bad: bad.size, why: tr.animalStats };
  }, Number(groups), Number(secs));
  console.log(track, JSON.stringify(res));
  fail = res.bad > 0 || res.moved < res.active * 0.3;
} finally {
  await browser?.close();
  app.close?.();
  if (errors.length) console.error('ERROS', errors.length);
  process.exitCode = errors.length || fail ? 1 : 0;
  process.exit();
}
