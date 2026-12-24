// node tools/check-people.mjs [pistas=rio,mountain,water] [trechos=0.1,0.35,0.5,0.7] -- ninguem pode aparecer do nada.
// Corrida com 8 bots na camera da TV; depois de cada quadro confere cada pessoa dentro da tela (com 3 px ou mais de altura):
// `ausente` = estava la e nao foi desenhada; `salto` = mudou de lugar mais de 3 u num quadro. Env: DUR (ms por trecho, 6000).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [list = 'rio,mountain,water', fracs = '0.1,0.35,0.5,0.7'] = process.argv.slice(2), dur = Number(process.env.DUR || 6000);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  for (const track of list.split(',')) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
    page.on('pageerror', (e) => { console.error(track, e.message); process.exitCode = 1; });
    await page.goto(`http://127.0.0.1:${app.port}/?track=${track}&q=ultra`);
    await page.waitForFunction(() => window.__rw && window.__start);
    await page.evaluate(async () => {
      for (let c = 0; c < 8; c++) window.__rw.bots.set(c, { color: c });
      await window.__start();
      window.__rw.camMode = 'classic';
      while (window.__sc.adjustResolution(1)); window.__sc.adjustResolution = () => false;
    });
    for (const frac of fracs.split(',').map(Number)) {
      const r = await page.evaluate(async (frac, dur) => {
        const g = window.__rw.game, sc = window.__sc, { all } = globalThis.__people, raf = () => new Promise(requestAnimationFrame);
        g.startRound(g.track.length * frac); g.timer = 0.1;
        while (g.state === 'COUNTDOWN') await raf();
        for (let i = 0; i < 20; i++) await raf();
        const round = g.round, v = new sc.THREE.Vector3(), key = (x, z) => Math.round(x * 20) + ',' + Math.round(z * 20);
        const last = new Map(), out = { quadros: 0, vistas: 0, ausentes: new Map(), saltos: [], ex: [] }, t0 = performance.now();
        while (performance.now() - t0 < dur && g.round === round) {
          await raf();
          const drawn = new Set(), cam = sc.camera, H = 360 / Math.tan((cam.fov * Math.PI) / 360);
          sc.scene.traverseVisible((o) => {
            if (!o.isInstancedMesh || !o.geometry.attributes.rig || o.layers.mask !== 1) return;
            const a = o.instanceMatrix.array;
            for (let i = 0; i < o.count; i++) if (a[i * 16 + 5] || a[i * 16] || a[i * 16 + 4]) drawn.add(key(a[i * 16 + 12], a[i * 16 + 14]));
          });
          out.quadros++;
          all.forEach((r, i) => {
            if (r.state === 'absent' || r.state === 'dead' || r.state === 'held') { last.delete(i); return; }
            v.set(r.x, r.y + 1, r.z); const d = v.distanceTo(cam.position), px = (2 * r.s * H) / d; v.project(cam);
            const on = v.z < 1 && Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.97 && px >= 3, p = last.get(i);
            if (on) {
              out.vistas++;
              let ok = false; // arredondamento: a chave vizinha tambem vale
              for (let a = -1; a <= 1 && !ok; a++) for (let b = -1; b <= 1 && !ok; b++) ok = drawn.has((Math.round(r.x * 20) + a) + ',' + (Math.round(r.z * 20) + b));
              if (!ok) { const e = out.ausentes.get(i) || { n: 0, px: 0, d: 0, st: r.state }; e.n++; if (px > e.px) { e.px = +px.toFixed(1); e.d = Math.round(d); } out.ausentes.set(i, e); }
              if (p && Math.hypot(r.x - p.x, r.z - p.z) > 3 && r.state !== 'fly') out.saltos.push({ de: p.st, para: r.state, px: Math.round(px), d: Math.round(d) });
            }
            last.set(i, { x: r.x, z: r.z, st: r.state });
          });
        }
        const A = [...out.ausentes.values()].sort((a, b) => b.px - a.px);
        return { quadros: out.quadros, vistas: Math.round(out.vistas / out.quadros), ausentes: A.length, piores: A.slice(0, 3), saltos: out.saltos.length, exSaltos: out.saltos.slice(0, 3), nevoa: sc.scene.fog && { near: sc.scene.fog.near, far: sc.scene.fog.far } };
      }, frac, dur);
      if (r.ausentes || r.saltos) process.exitCode = 1;
      console.log(r.ausentes || r.saltos ? 'FALHA' : 'OK   ', JSON.stringify({ track, frac, ...r }));
    }
    await page.close();
  }
} finally { await browser.close(); await app.close(); }
