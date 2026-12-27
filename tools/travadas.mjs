// node tools/travadas.mjs [pistas] [segundos]  : corre a pista ao vivo (8 bots, 1080p, ultra) e lista cada quadro acima de LIM ms (padrao 34)
// com o que aconteceu nele: shader ligado, textura ou buffer novo, coleta de lixo, JS do quadro e o evento do jogo. BIG=1 derruba as acoes grandes, uma a cada 8 s.
// TRACE=1 liga o rastreio do Chrome, que diz a coleta de lixo de cada quadro mas deixa tudo bem mais lento (Rio: pior quadro 255 ms com ele, 65 sem).
// INTRO=1 mede a introducao desde o primeiro quadro, mais 3 s da contagem, e as etapas do carregamento. RESTART=1 mede em seguida o reinicio.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const tracks = (process.argv[2] || 'rio').split(','), secs = +process.argv[3] || 45, LIM = +process.env.LIM || 34;
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0), browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 300000 });
try {
  for (const track of tracks) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    await page.evaluateOnNewDocument(() => {
      const L = window.__L = { gl: {}, js: 0, big: [] }, P = WebGL2RenderingContext.prototype;
      const wrap = (n, size) => { const o = P[n]; P[n] = function (...a) { const t = performance.now(), r = o.apply(this, a), d = performance.now() - t, e = L.gl[n] ||= [0, 0, 0]; e[0]++; e[1] += d; e[2] += size ? size(a) : 0; return r; }; };
      const bytes = (a) => a.reduce((s, x) => s + (x?.byteLength || (x?.width || 0) * (x?.height || 0) * 4), 0);
      for (const n of ['compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'getActiveUniform', 'generateMipmap', 'readPixels']) wrap(n);
      for (const n of ['texImage2D', 'texSubImage2D', 'texStorage2D', 'bufferData', 'bufferSubData']) wrap(n, bytes);
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); try { cb(t); } finally { L.js += performance.now() - a; } });
    });
    const t0 = Date.now();
    await page.goto(`http://127.0.0.1:${app.port}/?track=${track}&q=ultra`);
    await page.waitForFunction(() => window.__rw && window.__start);
    const menu = Date.now() - t0;
    await page.keyboard.press('Enter'); // gesto de verdade: sem ele nao ha som, e a decodificacao da musica ficaria fora da medida
    console.log('som:', await page.waitForFunction(() => window.__audio?.ctx && window.__audio.tracks.length, { timeout: 15000 }).then(() => 'ligado', () => 'DESLIGADO'));
    await page.waitForFunction(() => window.__sc); // o motor 3D carrega em segundo plano no menu
    await page.evaluate(() => { const sc = window.__sc; while (sc.adjustResolution(1)); sc.adjustResolution = () => false; }); // qualidade travada no maximo: o ajuste automatico cederia sombra e esconderia a lentidao
    for (const again of process.env.RESTART ? [0, 1] : [0]) {
    const load = again ? { ms: 0, gl: {} } : await page.evaluate(async (INTRO) => { for (let c = 0; c < 8; c++) window.__rw.bots.set(c, { color: c }); const t = performance.now(); if (!INTRO) await window.__start(); return { ms: Math.round(performance.now() - t), js: Math.round(window.__L.js), gl: Object.fromEntries(Object.entries(window.__L.gl).map(([k, v]) => [k, `${v[0]}x ${Math.round(v[1])}ms ${(v[2] / 1e6).toFixed(0)}MB`])) }; }, !!process.env.INTRO);
    console.log(`== ${track}: menu ${menu} ms, abrir a pista ${load.ms} ms ${JSON.stringify(load.gl)}`);
    const file = path.join(os.tmpdir(), `travadas-${process.pid}.json`);
    if (process.env.TRACE) await page.tracing.start({ path: file, categories: ['devtools.timeline', 'v8', 'disabled-by-default-v8.gc', 'blink.user_timing'] });
    const R = await page.evaluate(async (secs, LIM, BIG, INTRO, again) => {
      let outro = 0; const cuts = {};
      const L = window.__L, S = window.__rw, sc = window.__sc, info = sc.renderer.info, out = [], all = [];
      const raf = () => new Promise(requestAnimationFrame);
      const snap = () => ({ prog: info.programs.length, geo: info.memory.geometries, tex: info.memory.textures, heap: performance.memory?.usedJSHeapSize || 0 });
      const etapas = {}, abriu = performance.now();
      const pronto = () => { performance.mark('inicio'); return performance.now(); };
      if (!INTRO) { await raf(); pronto(); }
      let last = performance.now(), t0 = last, s0 = snap(), nextBig = 8, k = 0;
      // quem pediu cada shader novo: a malha desenhada quando o material ganhou um programa que ele ainda nao tinha
      const rb = sc.renderer.renderBufferDirect, seen = new WeakMap(); let asked = [];
      for (const pr of info.programs) seen.set(pr, 1);
      // campos da chave em que o shader novo difere do mais parecido que ja existia
      const near = (P) => { const k = P.at(-1).cacheKey.split(','); let best = null; for (const q of P.slice(0, -1)) { const z = q.cacheKey.split(','); if (z.length !== k.length) continue; const d = k.map((v, i) => (v === z[i] ? 0 : `${i}:${z[i].slice(0, 30)}>${v.slice(0, 30)}`)).filter(Boolean); if (!best || d.length < best.length) best = d; } return best ? ' dif ' + best.join(' ') : ''; };
      sc.renderer.renderBufferDirect = function (cam, scn, geo, mat, o) {
        const n = info.programs.length, r = rb.apply(this, arguments);
        if (info.programs.length > n) { let q = o, path = []; while (q && path.length < 4) { path.push(q.name || q.userData.src || q.type); q = q.parent; } asked.push(`${scn ? 'tela' : 'SOMBRA'} ${mat.type}${mat.name ? ':' + mat.name : ''}${mat.transparent ? ' transp' : ''}${mat.map ? ' map' : ''}${mat.side === 2 ? ' 2lados' : ''}${mat.vertexColors ? ' cores' : ''} ${geo.type} inst=${!!o.isInstancedMesh} cor=${!!o.instanceColor} sombra=${o.receiveShadow} em ${path.join('<')}${near(info.programs)}`); }
        return r;
      };
      if (INTRO) { // o primeiro quadro medido e o que abre a introducao
        if (again) window.__restart(); else window.__start({ skipIntro: false });
        let was = performance.now();
        while (S.phase !== 'intro') {
          await raf();
          const now = performance.now(), txt = document.querySelector('#loader .ld-txt')?.textContent || '?';
          const key = txt + (S.game?.track.tourShot ? ' (voo)' : '');
          etapas[key] = (etapas[key] || 0) + now - was; was = now;
        }
        etapas.TOTAL = performance.now() - abriu; asked = [];
        last = t0 = pronto(); s0 = snap();
      }
      L.gl = {}; L.js = 0;
      while (last - t0 < secs * 1000 && !(INTRO && outro && last - outro > 3000)) {
        const g = S.game, before = g?.state;
        if (BIG && g?.big?.sites?.[k] && last - t0 > nextBig * 1000) { g.big.arm(g.big.sites[k++], g); nextBig += 8; out.push({ t: +((last - t0) / 1000).toFixed(1), big: k }); }
        await raf();
        const now = performance.now(), d = now - last, s = snap();
        all.push(d);
        if (INTRO) { if (S.phase !== 'intro') outro ||= now; (cuts[S.phase === 'intro' ? S.game.track.tourShot.label : 'Contagem'] ||= []).push(d); }
        if (d > LIM) out.push({ t: +((now - t0) / 1000).toFixed(2), a: now - d - t0, b: now - t0, ms: Math.round(d), js: Math.round(L.js), prog: s.prog - s0.prog, geo: s.geo - s0.geo, tex: s.tex - s0.tex, gl: Object.entries(L.gl).filter(([, v]) => v[1] > 1 || v[2] > 2e5).map(([n, v]) => `${n} ${v[0]}x ${v[1].toFixed(0)}ms ${(v[2] / 1e6).toFixed(1)}MB`).join(' '), estado: before === g?.state ? g?.state : `${before}>${S.game?.state}`, frac: g ? +((Math.max(...g.cars.map((c) => c.s || 0)) / g.track.length) % 1).toFixed(2) : 0 });
        if (asked.length) { out.push({ t: +((now - t0) / 1000).toFixed(2), asked }); asked = []; }
        last = now; s0 = s; L.gl = {}; L.js = 0;
      }
      all.sort((a, b) => a - b);
      const tomadas = Object.entries(cuts).map(([k, v]) => { v.sort((a, b) => a - b); return `${k}: ${(1000 * v.length / v.reduce((a, b) => a + b, 0)).toFixed(0)} FPS, p95 ${v[Math.floor(v.length * 0.95)].toFixed(1)}, pior ${v.at(-1).toFixed(0)} ms`; });
      return { etapas, tomadas, out, n: all.length, fps: +(1000 * all.length / all.reduce((a, b) => a + b, 0)).toFixed(1), p50: +all[all.length >> 1].toFixed(1), p95: +all[Math.floor(all.length * 0.95)].toFixed(1), p99: +all[Math.floor(all.length * 0.99)].toFixed(1) };
    }, secs, LIM, !!process.env.BIG, !!process.env.INTRO, !!again);
    if (process.env.INTRO) console.log(`${again ? 'REINICIO' : 'ABERTURA'} ${Object.entries(R.etapas).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}s`).join(' | ')}`);
    let ev = [];
    if (process.env.TRACE) { await page.tracing.stop(); ev = JSON.parse(fs.readFileSync(file, 'utf8')).traceEvents; fs.unlinkSync(file); }
    const z = ev.find((e) => e.name === 'inicio')?.ts || 0;
    const gc = ev.filter((e) => /^(MinorGC|MajorGC|V8\.GCFinalizeMC|V8\.GCScavenger|V8\.GCIncrementalMarking)$/.test(e.name) && e.dur > 1000).map((e) => ({ a: (e.ts - z) / 1000, b: (e.ts + e.dur - z) / 1000, n: e.name.replace('V8.GC', ''), ms: e.dur / 1000 }));
    console.log(`${track}: ${R.n} quadros, ${R.fps} FPS, p50 ${R.p50} p95 ${R.p95} p99 ${R.p99} ms; ${R.out.filter((x) => x.ms).length} acima de ${LIM} ms, ${R.out.filter((x) => x.ms > 50).length} acima de 50, ${R.out.filter((x) => x.ms > 100).length} acima de 100; ${process.env.TRACE ? `lixo ${gc.length}x, pior ${Math.max(0, ...gc.map((g) => g.ms)).toFixed(0)} ms` : 'sem rastreio'}`);
    for (const c of R.tomadas) console.log('  ' + c);
    for (const x of R.out) {
      if (x.big) { console.log(`  ${String(x.t).padStart(6)}s ---- acao grande ${x.big} armada`); continue; }
      if (x.asked) { for (const q of x.asked) console.log('           shader: ' + q); continue; }
      if (x.ms < 50 && !process.env.TUDO) continue;
      const g = gc.filter((q) => q.a < x.b && q.b > x.a).map((q) => `${q.n} ${q.ms.toFixed(0)}ms`).join(' ');
      console.log(`  ${String(x.t).padStart(6)}s ${String(x.ms).padStart(4)} ms  js ${String(x.js).padStart(4)}  volta ${x.frac} ${x.estado}${x.prog ? ` +${x.prog} shader` : ''}${x.geo ? ` ${x.geo > 0 ? '+' : ''}${x.geo} malha` : ''}${x.tex ? ` ${x.tex > 0 ? '+' : ''}${x.tex} textura` : ''} ${x.gl}${g ? ' LIXO ' + g : ''}`);
    }
    }
    await page.close();
  }
} finally { await browser.close(); await app.close(); }
