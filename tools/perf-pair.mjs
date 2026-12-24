// node tools/perf-pair.mjs <pasta da versao antiga> [pistas] [trecho=0.5] -- compara o FPS de duas versoes do jogo com a
// maquina ocupada. As duas ficam abertas no mesmo Chrome e se revezam em rajadas curtas do mesmo trecho (A B, B A, ...);
// a oscilacao da maquina pega as duas, e o ganho sai da mediana das razoes de cada par. Aparelho por DEV (pc, tv, cel,
// como em perf-cam.mjs). `thread` = ms de CPU da thread do jogo por quadro: nao conta o tempo em que outro programa tomou o
// processador, entao e o numero para confiar com a maquina ocupada. Env: PARES (8), DUR (ms por rajada, 2000), CPU (lentidao). Ultra travado no degrau maximo, 8 bots.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEVS = { pc: { w: 1920, h: 1080, dpr: 1, cpu: 1 }, tv: { w: 1920, h: 1080, dpr: 1, cpu: 4 }, cel: { w: 915, h: 412, dpr: 2.625, cpu: 4, mobile: true } };
const [old, list = 'farm,mountain,ice,water,desert,test,lab,rio', frac = '0.5'] = process.argv.slice(2);
if (!old) throw new Error('Uso: node tools/perf-pair.mjs <pasta da versao antiga> [pistas] [trecho]');
const dev = { ...DEVS[process.env.DEV || 'pc'], ...(process.env.CPU && { cpu: Number(process.env.CPU) }) }, pairs = Number(process.env.PARES || 8), dur = Number(process.env.DUR || 2000);
const roots = [path.resolve(old), path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')];
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const apps = [];
for (const r of roots) apps.push(await (await import(pathToFileURL(path.join(r, 'server/app.js')).href)).start(0));
const med = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return (s[(n - 1) >> 1] + s[n >> 1]) / 2; };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  for (const track of list.split(',')) {
    const sides = [];
    for (const app of apps) {
      const page = await browser.newPage(), cdp = await page.createCDPSession();
      await page.setViewport({ width: dev.w, height: dev.h, deviceScaleFactor: dev.dpr, isMobile: !!dev.mobile, hasTouch: !!dev.mobile });
      page.on('pageerror', (e) => { console.error(track, e.message); process.exitCode = 1; });
      await page.evaluateOnNewDocument(() => { // JS de cada quadro
        const raf = window.requestAnimationFrame.bind(window); window.__cpu = []; let at = -1;
        window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); cb(t); const d = performance.now() - a; if (t === at) window.__cpu[window.__cpu.length - 1] += d; else { window.__cpu.push(d); at = t; } });
      });
      await page.goto(`http://127.0.0.1:${app.port}/?track=${track}&q=ultra`);
      await page.waitForFunction(() => window.__rw && window.__start);
      await page.evaluate(async () => {
        for (let c = 0; c < 8; c++) window.__rw.bots.set(c, { color: c });
        await window.__start();
        const sc = window.__sc; window.__rw.camMode = 'classic';
        while (sc.adjustResolution(1)); sc.adjustResolution = () => false;
      });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: dev.cpu });
      await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
      const busy = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value * 1000;
      sides.push({ page, busy, runs: [] });
    }
    const burst = async (s, keep) => {
      await s.page.bringToFront();
      await s.page.evaluate(async (frac) => {
        const g = window.__rw.game, raf = () => new Promise(requestAnimationFrame);
        g.startRound(g.track.length * frac); g.timer = 0.1;
        while (g.state === 'COUNTDOWN') await raf();
        for (let i = 0; i < 5; i++) await raf();
      }, Number(frac));
      const b0 = await s.busy();
      const r = await s.page.evaluate(async (dur) => {
        const raf = () => new Promise(requestAnimationFrame);
        window.__cpu.length = 0;
        const t0 = performance.now(), ts = []; let last = t0;
        while (last - t0 < dur) { await raf(); const n = performance.now(); ts.push(n - last); last = n; }
        return { fps: 1000 * ts.length / (last - t0), ts, cpu: [...window.__cpu] };
      }, dur);
      r.thread = (await s.busy() - b0) / r.ts.length;
      if (keep) s.runs.push(r);
    };
    for (const s of sides) await burst(s, false); // aquecimento
    for (let i = 0; i < pairs; i++) for (const k of i % 2 ? [1, 0] : [0, 1]) await burst(sides[k], true);
    const sum = sides.map((s) => {
      const ts = s.runs.flatMap((r) => r.ts).sort((a, b) => b - a), slow = ts.slice(0, Math.max(1, Math.round(ts.length / 100)));
      return { thread: +med(s.runs.map((r) => r.thread)).toFixed(2), fps: +med(s.runs.map((r) => r.fps)).toFixed(1), melhor: +Math.max(...s.runs.map((r) => r.fps)).toFixed(1), low1: +(1000 * slow.length / slow.reduce((a, b) => a + b, 0)).toFixed(1), cpu: +med(s.runs.flatMap((r) => r.cpu)).toFixed(1) };
    });
    const ratio = sides[0].runs.map((r, i) => sides[1].runs[i].fps / r.fps).sort((a, b) => a - b);
    const th = sides[0].runs.map((r, i) => sides[1].runs[i].thread / r.thread);
    console.log(JSON.stringify({ track, dev: process.env.DEV || 'pc', antes: sum[0], depois: sum[1], thread: Math.round((med(th) - 1) * 100) + '%', thread_menor: th.filter((x) => x < 1).length + '/' + pairs, ganho: Math.round((med(ratio) - 1) * 100) + '%', pares_melhores: ratio.filter((x) => x > 1).length + '/' + pairs, faixa: ratio.map((x) => +x.toFixed(2)).filter((_, i) => i === 1 || i === pairs - 2) }));
    for (const s of sides) await s.page.close();
  }
} finally { await browser.close(); for (const a of apps) await a.close(); }
