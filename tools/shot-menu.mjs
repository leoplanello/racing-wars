// node tools/shot-menu.mjs <pasta> <pistas,...> [trechos=0.05,0.3,0.55,0.8]  -- fotos dos mapas para a selecao (sem HUD, camera alta e
// baixa inclinacao, para ver a pista e o horizonte). Grava <pasta>/<pista>-<trecho>.jpg em 1600x900. Escolhida a melhor, ela vai para
// public/host/maps/ com: node tools/shot-menu.mjs salvar <foto.jpg> <pista>  (gera <pista>-foto.jpg 1280x720 e <pista>-mini.jpg 480x288).
// Variaveis: H (altura da camera, 24), BACK (recuo, 46), PITCH (graus, 17).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [dir, list, fracs = '0.05,0.3,0.55,0.8'] = process.argv.slice(2);
if (!list) throw new Error('Uso: node tools/shot-menu.mjs <pasta> <pistas> [trechos] | salvar <foto> <pista>');
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu'] });
let app;
try {
  if (dir === 'salvar') {
    const page = await browser.newPage(), src = 'data:image/jpeg;base64,' + fs.readFileSync(list).toString('base64');
    for (const [suf, w, h, q] of [['-foto', 1280, 720, 0.82], ['-mini', 480, 288, 0.85]]) {
      const out = await page.evaluate(async (src, w, h, q) => {
        const i = new Image(); i.src = src; await i.decode();
        const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), k = Math.max(w / i.width, h / i.height);
        const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
        x.drawImage(i, (w - i.width * k) / 2, (h - i.height * k) / 2, i.width * k, i.height * k);
        return c.toDataURL('image/jpeg', q).split(',')[1];
      }, src, w, h, q);
      fs.writeFileSync(`public/host/maps/${fracs}${suf}.jpg`, Buffer.from(out, 'base64'));
    }
  } else {
    fs.mkdirSync(dir, { recursive: true });
    app = await start(0);
    const [H, BACK, PITCH] = [Number(process.env.H || 24), Number(process.env.BACK || 46), (Number(process.env.PITCH || 17) * Math.PI) / 180];
    await Promise.all([list.split(',')].map(async (ids) => { for (const track of ids) {
      const page = await browser.newPage();
      await page.setViewport({ width: 1600, height: 900 });
      page.on('pageerror', (e) => { console.error(track, e.message); process.exitCode = 1; });
      await page.goto(`http://127.0.0.1:${app.port}/?track=${track}&q=ultra`);
      await page.waitForFunction(() => window.__rw && window.__start);
      await page.evaluate(async (H, BACK, PITCH) => {
        for (let c = 0; c < 6; c++) window.__rw.bots.set(c, { color: c });
        await window.__start();
        const st = document.createElement('style'); st.textContent = 'body > *:not(#gl):not(:has(#gl)) { visibility: hidden !important; }'; document.head.append(st);
        const sc = window.__sc, f = sc.frame; sc.adjustResolution = () => false;
        sc.frame = (c) => {
          const g = window.__rw.game, s = window.__s ?? 0, a = g.track.pointAt(s), b = g.track.pointAt(s + 40), yaw = Math.atan2(b.z - a.z, b.x - a.x);
          const o = { vx: c.vx, vy: c.vy, vz: c.vz, ryaw: c.ryaw, rpitch: c.rpitch, rfov: c.rfov };
          Object.assign(c, { vx: a.x - Math.cos(yaw) * BACK, vy: g.track.elevAt(s) + H, vz: a.z - Math.sin(yaw) * BACK, ryaw: yaw, rpitch: PITCH, rfov: 58 });
          f(c); Object.assign(c, o);
        };
      }, H, BACK, PITCH);
      for (const f of fracs.split(',')) {
        await page.evaluate(async (f) => {
          const g = window.__rw.game, raf = () => new Promise(requestAnimationFrame);
          window.__s = g.track.length * f; g.startRound(window.__s);
          for (let i = 0; i < 45; i++) { g.timer = 5; await raf(); }
        }, Number(f));
        await page.screenshot({ path: `${dir}/${track}-${f}.jpg`, type: 'jpeg', quality: 92 });
      }
      console.log('ok', track);
      await page.close();
    } }));
  }
} finally { await browser.close(); await app?.close(); }
