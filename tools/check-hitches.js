// node tools/check-hitches.js [pista=farm] [segundos=180] -- corrida com 8 bots desde a contagem; lista todo quadro acima
// de 50 ms (travada) com a fase da corrida e o que o jogo estava fazendo. Sai com erro se houver travada fora do carregamento.
// env BIG=1: derruba as estruturas das acoes grandes uma a uma (a cada BIG_GAP s, padrao 6) durante a corrida.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [trackId = 'farm', secs = '180'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
  await page.goto(`http://127.0.0.1:${app.port}/?track=${trackId}&q=ultra`);
  await page.waitForFunction(() => window.__rw && window.__start);
  const res = await page.evaluate(async (secs, big) => {
    const state = window.__rw;
    for (let c = 0; c < 8; c++) state.bots.set(c, { color: c });
    const hitches = [], ev = [];
    let last = 0, n = 0, progs = 0, texs = 0, geos = 0;
    const t0 = performance.now();
    const loop = (t) => {
      const info = window.__sc?.renderer.info, p = info?.programs?.length ?? 0, tx = info?.memory.textures ?? 0, ge = info?.memory.geometries ?? 0;
      if (last) { const d = t - last; n++; if (d > 50) hitches.push({ s: +((t - t0) / 1000).toFixed(1), ms: Math.round(d), fase: state.game?.state ?? '-', shaders: p - progs, quais: p > progs ? info.programs.slice(progs).map((x) => x.name + ':' + x.cacheKey.slice(0, 60)).join(' | ') : '', texturas: tx - texs, malhas: ge - geos }); }
      if (p > progs && progs && state.game && state.game.state !== '-') {
        // quem usou os programas novos: caminho do objeto na cena e tipo do material
        const fresh = new Set(info.programs.slice(progs)), who = [];
        window.__sc.scene.traverse((o) => {
          for (const m of [].concat(o.material || [])) {
            const pr = window.__sc.renderer.properties.get(m).currentProgram;
            if (pr && fresh.has(pr)) { let path = []; for (let q = o; q && path.length < 4; q = q.parent) path.push(q.name || q.type); who.push(m.type + '@' + path.join('<')); }
          }
        });
        hitches.push({ s: +((t - t0) / 1000).toFixed(1), ms: 0, fase: state.game.state, shaders: p - progs, quais: ([...new Set(who)].join(' | ') || 'fora') + ' KEYS ' + info.programs.slice(progs).map((x) => x.cacheKey).join(' ## ') });
      }
      progs = p; texs = tx; geos = ge;
      last = t;
      if (t - t0 < secs * 1000) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    await window.__start();
    if (big) { // derruba uma estrutura por vez (o Campo de Provas reconstroi tudo no fim e recomeca)
      const tick = () => {
        const g = state.game;
        if (g?.big && g.state === 'RACING' && !state.cine) {
          const t = g.big.sites.find((s) => s.state === 'ready');
          if (t) { g.big.arm(t, g, -1); ev.push(t.kind); } else g.big.rebuild(g);
        }
      };
      const iv = setInterval(tick, big * 1000);
      setTimeout(() => clearInterval(iv), secs * 1000);
    }
    await new Promise((r) => setTimeout(r, secs * 1000));
    return { hitches, frames: n, ev };
  }, Number(secs), process.env.BIG ? Number(process.env.BIG_GAP || 6) : 0);
  for (const h of res.hitches.filter((h) => h.quais)) console.log(h.s, h.fase, h.ms + 'ms', h.quais);
  console.table(res.hitches.filter((h) => h.ms > 90 || h.shaders || h.texturas).slice(0, 40).map(({ quais, ...h }) => h));
  if (res.ev.length) console.log('derrubadas:', res.ev.join(' '));
  console.log(`${res.hitches.length} travadas acima de 50 ms em ${res.frames} quadros`);
} finally {
  await browser?.close();
  app.close?.();
  process.exit(process.exitCode || 0);
}
