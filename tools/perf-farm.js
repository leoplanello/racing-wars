// node tools/perf-farm.js [ultra|high|low] [largura] [altura] [pista=farm] [fracao=0.74] [png] [split]
// Mede FPS com BOTS bots (padrão 8) num trecho da pista (Chrome headless com WebGL); png grava um quadro do trecho; split liga a camera de kart.
// Usa o mesmo Chrome e puppeteer-core opcionais das ferramentas de captura.
// Atencao: com split, o Chrome headless perde o vsync e marca ~42-48 FPS mesmo com o quadro leve (nem resolucao,
// nem triangulos, nem sombra mudam o numero). Num Chrome visivel na mesma Iris Xe as 4 telas ficam em 58-60. Use o
// split daqui so para comparar versoes; para o numero real meça no navegador visivel. O top com split conta so o que
// entra na primeira celula.
import fs from 'node:fs';
import { MAX_PLAYERS } from '../shared/protocol.js';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [quality = 'ultra', width = '1280', height = '720', trackId = 'farm', frac = '0.74', png = '', split = ''] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const bots = Number(process.env.BOTS || 8);
if (!Number.isInteger(bots) || bots < 1 || bots > MAX_PLAYERS || !Number.isInteger(+split) || +split < 0 || +split > bots) {
  throw new Error(`Use BOTS entre 1 e ${MAX_PLAYERS} e até uma câmera por piloto.`);
}
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  const origin = 'http://127.0.0.1:' + app.port;
  // aparelho emulado: DPR (densidade), MOBILE=1 (toque) e CPU=n (processador n vezes mais lento, como celular/TV)
  await page.setViewport({ width: Number(width), height: Number(height), deviceScaleFactor: Number(process.env.DPR || 1), isMobile: !!process.env.MOBILE, hasTouch: !!process.env.MOBILE });
  if (process.env.CPU) await (await page.createCDPSession()).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU) });
  await page.setRequestInterception(true);
  page.on('request', r => {
    const url = new URL(r.url());
    if (url.protocol === 'https:' || (url.protocol === 'http:' && url.origin !== origin)) return r.respond({ status: 204 });
    return r.continue();
  });
  page.on('pageerror', e => { console.error(e); process.exitCode = 1; });
  page.on('console', m => { if (process.env.PRE) console.log('[page]', m.text()); });
  await page.goto(origin + '/?track=' + trackId + '&q=' + encodeURIComponent(quality));
  await page.waitForFunction(() => window.__rw && window.__start);
  const profiler = process.env.PROFILE ? await page.createCDPSession() : null;
  if (profiler) {
    await profiler.send('Profiler.enable');
    await page.exposeFunction('startProfile', () => profiler.send('Profiler.start'));
  }
  const result = await page.evaluate(async (trackId, frac, split, dur, pre, bots) => {
    const state = window.__rw;
    for (let color = 0; color < bots; color++) state.bots.set(color, { color });
    await window.__start();
    const game = state.game, canvas = document.querySelector('#gl');
    if (game.track.def.id !== trackId || game.cars.length !== bots) throw Error('Cenario incorreto');
    // Os bots continuam pilotando. Trocar o tipo para teclado deixava os carros
    // parados e, depois do corte, todas as câmeras seguiam o mesmo líder.
    state.camMode = Number(split) > 0 ? 'split' : 'classic';
    state.previewBots = Number(split);
    game.startRound(game.track.length * frac);
    if (pre) new Function('game', 'state', pre)(game, state); // ajuste de cena para inspecao (env PRE)
    game.timer = 1;
    const frame = () => new Promise(requestAnimationFrame);
    while (game.state === 'COUNTDOWN') await frame();
    if (window.startProfile) await window.startProfile();
    const times = [], sizes = new Set(), tail = [], slow = [];
    const info = window.__sc.renderer.info;
    const seen = new Set((info.programs || []).map((q) => q.name + '|' + q.cacheKey)), newProgs = [];
    let progs = info.programs?.length || 0, dprPrev = window.__sc.dpr, shPrev = window.__sc.shadowStep;
    const start = performance.now();
    const added = [];
    const O3 = window.__sc.THREE.Object3D.prototype, add0 = O3.add;
    if (window.startProfile) O3.add = function (...objs) { for (const o of objs) if (o && o.material && added.length < 80) added.push(Math.round(performance.now() - start) + ' ' + o.type + ' ' + (o.material.type || '') + ' ' + (o.name || '') + '<' + (this.name || this.type) + ' ' + (new Error().stack.split('\n')[2] || '').trim().slice(0, 90)); return add0.apply(this, objs); };
    let last = start;
    while (last - start < dur) {
      await frame();
      const now = performance.now();
      times.push(now - last);
      const pn = info.programs?.length || 0, dp = window.__sc.dpr, sh = window.__sc.shadowStep;
      if (now - last > 33.34 || pn !== progs || dp !== dprPrev || sh !== shPrev) slow.push([Math.round(now - start), Math.round(now - last), pn - progs, dp !== dprPrev ? 'dpr' + dp : '', sh !== shPrev ? 'sh' + sh : ''].filter((v) => v !== '').join(' '));
      if (pn !== progs) for (const q of info.programs) { const k = q.name + '|' + q.cacheKey; if (!seen.has(k)) { seen.add(k); { const f = (q.cacheKey || '').split(','); let best = null, bd = 1e9; for (const k2 of seen) { const g = k2.split('|')[1]?.split(',') || []; if (g[0] !== f[0] || k2 === k) continue; let d = 0; const df = []; for (let j = 0; j < Math.max(f.length, g.length); j++) if (f[j] !== g[j]) { d++; df.push(j + ':' + g[j] + '>' + f[j]); } if (d < bd) { bd = d; best = df.slice(0, 6).join(' '); } } newProgs.push(Math.round(now - start) + ' ' + f[0] + ' ' + best); } } }
      progs = pn; dprPrev = dp; shPrev = sh;
      if (now - start > dur - 3000) tail.push(now - last);
      sizes.add(canvas.width + 'x' + canvas.height);
      last = now;
    }
    times.sort((a, b) => a - b);
    // maiores malhas da cena (triangulos x instancias), para achar o que pesa
    function process_top() {
      const out = [];
      // com split, conta so o que entra no frustum da primeira celula (o que a placa realmente desenha)
      const vc = Number(split) > 0 && window.__sc.viewCams?.[0], T3 = window.__sc.THREE;
      const fr = vc && new T3.Frustum().setFromProjectionMatrix(new T3.Matrix4().multiplyMatrices(vc.projectionMatrix, vc.matrixWorldInverse));
      window.__sc.scene.traverse((o) => {
        if (!o.isMesh || !o.visible || !o.layers.isEnabled(0)) return; // camada 31 = original escondida pelo Culler
        for (let p = o.parent; p; p = p.parent) if (!p.visible) return;
        if (fr && o.frustumCulled) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.isInstancedMesh && !o.boundingSphere) o.computeBoundingSphere?.(); const bs = (o.boundingSphere || o.geometry.boundingSphere).clone().applyMatrix4(o.matrixWorld); if (!fr.intersectsSphere(bs)) return; }
        const g = o.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
        let p = o, path = []; while (p && path.length < 3) { path.push(p.name || p.type); p = p.parent; }
        out.push([Math.round(t), path.join('<') + ' ' + (o.userData.detail || '') + ' ' + (o.material?.map ? 'tex ' : '') + (o.material?.type || '') + ' ' + (g.type || '') + ' n=' + (o.count || 1)]);
      });
      const agg = new Map();
      for (const [t, k] of out) { const kk = k.replace(/n=\d+/, ''); agg.set(kk, (agg.get(kk) || 0) + t); }
      return [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16);
    }
    return {
      fps: +(1000 * times.length / (last - start)).toFixed(2),
      fpsLast3s: +(1000 * tail.length / tail.reduce((a, b) => a + b, 0)).toFixed(1),
      medianMs: +times[Math.floor(times.length * 0.5)].toFixed(2),
      p95Ms: +times[Math.floor(times.length * 0.95)].toFixed(2),
      worstMs: +times[times.length - 1].toFixed(2),
      over33ms: times.filter(t => t > 33.34).length,
      resolutions: [...sizes],
      endProgress: Math.round(Math.max(...game.cars.map(c => c.progress)) / game.track.length * 100),
      shadowStep: window.__sc.shadowStep, detailStep: window.__sc.detailStep, dpr: window.__sc.dpr,
      slow: slow.slice(0, 40), newProgs, added,
      top: process_top(),
      calls: window.__sc.renderer.info.render.calls, tris: window.__sc.renderer.info.render.triangles,
      gpu: (() => { const gl = window.__sc.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })(),
    };
  }, trackId, Number(frac), split, Number(process.env.DUR || 7500), process.env.PRE || '', bots);
  if (profiler) {
    const { profile } = await profiler.send('Profiler.stop');
    const samples = new Map();
    for (const { callFrame: f, hitCount } of profile.nodes) {
      const key = f.url.split('/').pop() + ':' + (f.lineNumber + 1) + ' ' + f.functionName;
      samples.set(key, (samples.get(key) || 0) + hitCount);
    }
    console.table([...samples].sort((a,b) => b[1] - a[1]).slice(0, 24));
  }
  if (png) await page.screenshot({ path: png });
  console.log({ bots, split: Number(split), quality, width, height, ...result });
} finally {
  await browser?.close();
  await app.close();
}
