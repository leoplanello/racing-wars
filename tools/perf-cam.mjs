// node tools/perf-cam.mjs [pistas=farm,mountain,ice,water,desert,test] [trechos=0.15,0.5,0.8]
// FPS com a camera do jogo (1.1.3) e 8 bots, no ultra travado no degrau maximo (sem o ajuste automatico cortar sombra
// ou detalhe), em cada trecho de cada pista. Mede o FPS medio, o 1% mais lento, os ms de CPU do quadro (JS inteiro do
// requestAnimationFrame) e de GPU (EXT_disjoint_timer_query), e as chamadas/triangulos do passe principal e da sombra.
// Aparelho por DEV: pc (1920x1080), tv (1920x1080, CPU 4x mais lenta), cel (915x412 DPR 2,6, toque, CPU 4x).
// Env: DUR (ms por trecho, padrao 6000), TOP=1 lista os grupos que mais pesam, JSON=arquivo grava tudo, AUTO=1 deixa o
// ajuste automatico ligado, PNG=prefixo grava uma foto por trecho, EXP='codigo' roda antes da medida (sc, S, g),
// PROF=1 grava o perfil de CPU do trecho e imprime os ms por quadro de cada sistema (tools/prof-sys.mjs; PROF=pasta salva).
import fs from 'node:fs';
import { bySystem } from './prof-sys.mjs';
import { pathToFileURL } from 'node:url';
import os from 'node:os';
import { start } from '../server/app.js';

const DEVS = {
  pc: { w: 1920, h: 1080, dpr: 1 },
  tv: { w: 1920, h: 1080, dpr: 1, cpu: 4 },
  cel: { w: 915, h: 412, dpr: 2.625, cpu: 4, mobile: true },
};
const [tracksArg = 'farm,mountain,ice,water,desert,test', fracArg = '0.15,0.5,0.8'] = process.argv.slice(2);
const dev = DEVS[process.env.DEV || 'pc'];
if (!dev) throw new Error('DEV = pc, tv ou cel');
const dur = Number(process.env.DUR || 6000);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
const origin = 'http://127.0.0.1:' + app.port;
const all = [];
// ocupacao da CPU da maquina (todas as sessoes) em 300 ms, para julgar se o numero vale
const cpuSnap = () => os.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y, 0); return [a[0] + t - c.times.idle, a[1] + t]; }, [0, 0]);
const busy = (a, b) => Math.round(100 * (b[0] - a[0]) / (b[1] - a[1] || 1));
let browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  for (const track of tracksArg.split(',')) {
    const page = await browser.newPage();
    await page.setViewport({ width: dev.w, height: dev.h, deviceScaleFactor: dev.dpr, isMobile: !!dev.mobile, hasTouch: !!dev.mobile });
    const cdp = await page.createCDPSession();
    // a CPU lenta so entra com a pista carregada: a medida e a mesma e o carregamento nao leva 4x mais
    await page.exposeFunction('__slow', () => cdp.send('Emulation.setCPUThrottlingRate', { rate: dev.cpu || 1 }));
    let prof = null;
    if (process.env.PROF) {
      await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
      cdp.on('Profiler.consoleProfileFinished', (e) => { prof = e.profile; });
    }
    await page.setRequestInterception(true);
    page.on('request', (r) => { const u = new URL(r.url()); if (u.origin !== origin) return r.respond({ status: 204 }); return r.continue(); });
    page.on('console', (m) => { if (m.text().startsWith('#')) console.log(track, m.text()); }); // EXP pode imprimir com console.log('#...')
    page.on('pageerror', (e) => { console.error(track, e.message); process.exitCode = 1; });
    // mede o JS de cada quadro: embrulha os callbacks do requestAnimationFrame antes do jogo carregar
    await page.evaluateOnNewDocument(() => {
      const raf = window.requestAnimationFrame.bind(window);
      // soma por quadro (mesmo timestamp): o laco do jogo e os awaits desta ferramenta caem no mesmo quadro
      window.__cpu = []; let at = -1;
      window.requestAnimationFrame = (cb) => raf((t) => {
        const a = performance.now(); cb(t); const d = performance.now() - a;
        if (t === at) window.__cpu[window.__cpu.length - 1] += d; else { window.__cpu.push(d); at = t; }
      });
    });
    await page.goto(origin + '/?track=' + track + '&q=ultra');
    await page.waitForFunction(() => window.__rw && window.__start);
    for (const frac of fracArg.split(',').map(Number)) {
      const snap0 = cpuSnap();
      prof = null;
      const r = await page.evaluate(async (frac, dur, auto, top, exp, prof) => {
        const S = window.__rw;
        if (!S.game) {
          if (top) { // marca cada malha com o arquivo:linha de quem a pôs na cena (o espelho do Culler herda da original)
            const T = await import('three'), add0 = T.Object3D.prototype.add;
            T.Object3D.prototype.add = function (...objs) {
              const st = new Error().stack.split('\n').slice(2).map((l) => (l.match(/\/([\w.-]+\.js):(\d+)/) || [])).find((m) => m[1] && !m[1].startsWith('three') && m[1] !== 'tiles.js');
              for (const o of objs) if (o && !o.userData.src) o.userData.src = o.userData.mirror ? this.userData.src : st ? st[1] + ':' + st[2] : '?';
              return add0.apply(this, objs);
            };
          }
          for (let c = 0; c < 8; c++) S.bots.set(c, { color: c });
          await window.__start();
        }
        const sc = window.__sc, R = sc.renderer, gl = R.getContext(), g = S.game;
        S.camMode = 'classic';
        if (!auto) { while (sc.adjustResolution(1)); sc.adjustResolution = () => false; } // degrau maximo, fixo
        g.startRound(g.track.length * frac);
        await window.__slow();
        g.timer = 1;
        if (exp) await new Function('sc', 'S', 'g', 'return (async () => {' + exp + '})()')(sc, S, g); // experimento (env EXP)
        const frame = () => new Promise(requestAnimationFrame);
        while (g.state === 'COUNTDOWN') await frame();
        for (let i = 0; i < 30; i++) await frame(); // passa a largada e o primeiro aquecimento
        // FPS e CPU: primeiro sem nenhuma consulta de GPU (cada uma e uma ida e volta ao processo grafico, ~3 ms por quadro)
        window.__cpu.length = 0;
        const times = [], free = performance.now();
        if (prof) console.profile('m');
        for (let last = free; last - free < dur;) { await frame(); const now = performance.now(); times.push(now - last); last = now; }
        const wall = performance.now() - free, cpu = [...window.__cpu].sort((a, b) => a - b);
        if (prof) console.profileEnd('m');
        // GPU e contagens: segunda passada, curta, com uma consulta por chamada de render() do quadro
        const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
        const pend = [], gpu = [];
        const r0 = R.render;
        let calls = { main: 0, shadow: 0 }, tris = { main: 0, shadow: 0 }, frames = 0;
        const groups = new Map(), flips = new Map(), dist = {}, far = new Map(), V = new (await import('three')).Vector3();
        const label = (o) => { let p = o; while (p && !p.userData.src) p = p.parent; return (o.userData.mirror ? o.parent.userData.src : p?.userData.src || '?') + ' ' + (o.name || o.parent?.name || '') + ' ' + o.geometry.type.replace('Geometry', '') + (o.isInstancedMesh ? ' I' : '') + (o.userData.detail ? ' d' + o.userData.detail : ''); };
        const rb0 = R.renderBufferDirect;
        // sem TOP, so os totais do renderer.info (a sombra separada embrulhando shadowMap.render): nada por chamada
        const info = R.info, sm = R.shadowMap, sr0 = sm.render;
        info.autoReset = false;
        sm.render = function () { const c = info.render.calls, t = info.render.triangles; const o = sr0.apply(this, arguments); calls.shadow += info.render.calls - c; tris.shadow += info.render.triangles - t; return o; };
        if (top) R.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
          const pass = scene ? 'main' : 'shadow';
          const n = (geometry.index ? geometry.index.count : geometry.attributes.position?.count || 0) / 3 * (object.isInstancedMesh ? object.count : 1);
          if (top && scene) { // triangulos do passe principal por distancia da camera (setor pelo centro; espelho do Culler = 'esp')
            const bin = (d) => d < 150 ? '0-150' : d < 300 ? '150-300' : d < 600 ? '300-600' : d < 1000 ? '600-1000' : '1000+';
            if (object.userData.mirror && object.isInstancedMesh) { // espelho do Culler: cada instancia pela sua posicao
              const a = object.instanceMatrix.array, per = n / Math.max(1, object.count);
              for (let i = 0; i < object.count; i++) { V.set(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]).applyMatrix4(object.matrixWorld); const b = bin(V.distanceTo(camera.position)); dist[b] = (dist[b] || 0) + per; if (b[0] === '6' || b[0] === '1') far.set(label(object), (far.get(label(object)) || 0) + per); }
            } else {
              const bs = object.boundingSphere || geometry.boundingSphere;
              const b = bs ? bin(V.copy(bs.center).applyMatrix4(object.matrixWorld).distanceTo(camera.position)) : '?';
              dist[b] = (dist[b] || 0) + n;
              if (b[0] === '6' || b[0] === '1') far.set(label(object), (far.get(label(object)) || 0) + n);
            }
          }
          if (top) { const k = pass[0] + ' ' + label(object); const e = groups.get(k) || [0, 0]; e[0]++; e[1] += n; groups.set(k, e); }
          // material que troca de programa no meio do quadro (instancia x malha, cor por instancia, sombra...): CPU cara
          const mp = R.properties.get(material), before = mp.currentProgram;
          const out = rb0.apply(this, arguments);
          if (before && mp.currentProgram !== before) { const k = 'FLIP ' + pass[0] + ' ' + material.type + ' ' + label(object); flips.set(k, (flips.get(k) || 0) + 1); }
          return out;
        };
        R.render = function () {
          const q = ext && gl.createQuery();
          if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
          const out = r0.apply(this, arguments);
          if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); pend.push(q); }
          return out;
        };
        info.reset();
        let last = performance.now();
        const t0 = last;
        let gpuFrame = 0, gpuDone = [];
        while (last - t0 < Math.min(dur, 700)) {
          await frame();
          const now = performance.now();
          last = now; frames++;
          // recolhe as consultas prontas (chegam alguns quadros depois)
          while (pend.length && gl.getQueryParameter(pend[0], gl.QUERY_RESULT_AVAILABLE)) {
            const q = pend.shift();
            if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
            gl.deleteQuery(q);
          }
        }
        R.render = r0; R.renderBufferDirect = rb0; sm.render = sr0; info.autoReset = true;
        calls.main = info.render.calls - calls.shadow; tris.main = info.render.triangles - tris.shadow;
        const sorted = [...times].sort((a, b) => a - b), gs = [...gpu].sort((a, b) => a - b);
        const pct = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0;
        const slow1 = sorted.slice(Math.floor(sorted.length * 0.99));
        const out = {
          frac, frames: times.length, fps: +(1000 * times.length / wall).toFixed(1),
          low1: +(1000 / (slow1.reduce((a, b) => a + b, 0) / slow1.length)).toFixed(1),
          cpu10: +pct(cpu, 0.1).toFixed(1), cpuMs: +pct(cpu, 0.5).toFixed(1), cpu95: +pct(cpu, 0.95).toFixed(1),
          gpu10: +pct(gs, 0.1).toFixed(1), gpuMs: +pct(gs, 0.5).toFixed(1), gpu95: +pct(gs, 0.95).toFixed(1),
          callsMain: Math.round(calls.main / frames), callsShadow: Math.round(calls.shadow / frames),
          trisMain: Math.round(tris.main / frames / 1000) + 'k', trisShadow: Math.round(tris.shadow / frames / 1000) + 'k',
          worst: Math.round(sorted[sorted.length - 1]), over50: times.filter((t) => t > 50).length,
          gpuName: (() => { const d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL).replace(/ANGLE \(|Direct3D.*|\(0x.*?\)/g, '').trim() : '?'; })(),
          px: R.domElement.width + 'x' + R.domElement.height, shadow: sc.shadowStep, detail: sc.detailStep,
        };
        if (top) out.dist = Object.fromEntries(Object.entries(dist).map(([k, v]) => [k, Math.round(v / frames / 1000) + 'k']));
        if (top) out.far = [...far].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, t]) => 'FAR ' + Math.round(t / frames / 1000) + 'k ' + k);
        if (top) out.flips = [...flips].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, c]) => (c / frames).toFixed(1) + '/q ' + k);
        if (top) out.top = [...groups].sort((a, b) => b[1][1] - a[1][1]).slice(0, 25).map(([k, [c, t]]) => `${Math.round(t / frames / 1000)}k ${Math.round(c / frames)}x ${k}`)
          .concat('-- por chamadas --', [...groups].sort((a, b) => b[1][0] - a[1][0]).slice(0, 30).map(([k, [c, t]]) => `${Math.round(c / frames)}x ${Math.round(t / frames / 1000)}k ${k}`));
        return out;
      }, frac, dur, !!process.env.AUTO, !!process.env.TOP, process.env.EXP || '', !!process.env.PROF);
      if (process.env.PNG) await page.screenshot({ path: `${process.env.PNG}-${track}-${frac}.png` });
      const { top, flips, far: farL, ...row } = r;
      r.cpuPct = row.cpuPct = busy(snap0, cpuSnap()); // CPU da maquina inteira durante o trecho (outras sessoes inclusive)
      all.push({ track, ...r });
      console.log(JSON.stringify({ track, ...row, sys: undefined }));
      if (top) console.log(top.join('\n') + '\n' + farL.join('\n') + '\n' + flips.join('\n'));
      if (process.env.PROF) {
        for (let i = 0; i < 50 && !prof; i++) await new Promise((ok) => setTimeout(ok, 100));
        if (!prof) console.log('sem perfil');
        else {
          if (process.env.PROF !== '1') fs.writeFileSync(`${process.env.PROF}/${track}-${frac}.cpuprofile`, JSON.stringify(prof));
          r.sys = bySystem(prof, r.frames);
          console.log(r.sys.map(([k, v]) => v.toFixed(2).padStart(7) + ' ' + k).join('\n'));
        }
      }
    }
    await page.close();
  }
  if (process.env.JSON) fs.writeFileSync(process.env.JSON, JSON.stringify(all, null, 1));
} finally {
  await browser?.close();
  await app.close();
}
