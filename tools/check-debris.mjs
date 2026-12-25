// node tools/check-debris.mjs [pistas]  -- 4.0: nenhum destroco aparece antes da hora, em nenhuma acao grande
// Monta as estruturas de cada pista no Chrome sem tela (render/bigactions.js), derruba uma de cada vez em passos de 1/60 s e
// falha se: (1) um pedaco de entulho (pilha, vergalhao, tijolo, vidro...) tiver matriz visivel antes do impacto (site.dur);
// (2) um estilhaco estiver no ar, ou se pedir poeira, fumaca ou lasca, antes da primeira carga explodir.
// A Fazenda tem cenas proprias (render/fazendaBig.js): ali so os itens que usam a mesma estrutura sao conferidos.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const all = ['rio', 'europa', 'fazenda', 'lab', 'test', 'farm', 'mountain', 'ice', 'water', 'desert'];
const ids = (process.argv[2] || all.join(',')).split(',');
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
let bad = 0;
try {
  for (const id of ids) {
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:' + app.port + '/?track=' + id + '&q=low');
    await page.waitForFunction(() => window.__rw && window.__start, { timeout: 90000 });
    await page.evaluate(() => window.__start());
    await page.waitForFunction(() => window.__rw.game?.track, { timeout: 120000 });
    const out = await page.evaluate(async () => {
      const g = window.__rw.game, track = g.track;
      if (!track.def.bigActions?.length) return null;
      const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((u) => u.includes(n));
      const { BigView } = await import(url('/render/bigactions.js'));
      const { chargeAt } = await import(url('/sim/bigactions.js'));
      const THREE = window.__sc.THREE, m = new THREE.Matrix4(), p = new THREE.Vector3();
      const shown = (mm) => { const e = mm.elements; return Math.abs(e[0]) + Math.abs(e[1]) + Math.abs(e[2]) + Math.abs(e[5]) + Math.abs(e[10]) > 1e-6; }; // matriz zero = escondido
      const view = new BigView(track, new THREE.Group(), (x, z) => (track.terrain ? track.terrain.heightAt(x, z) : 0));
      const res = [];
      for (const st of view.list) {
        if (!st.chunks) { res.push({ i: st.site.i, kind: st.site.kind, skip: true }); continue; }
        const s = st.site, first = s.charges.length ? chargeAt(s, 0) : s.dur, why = [];
        let t = 0;
        const rec = (k) => () => { if (st.t < first - 1e-6 && !s.launch) why.push(`${k} em t=${st.t.toFixed(2)} (1a carga ${first.toFixed(2)})`); return null; };
        const fx = new Proxy({}, { get: (_, k) => (k === 'emit' || k === 'dust' || k === 'explosion' || k === 'chunk' || k === 'bricks' || k === 'woodChips' || k === 'sparks' ? rec(k) : () => null) });
        const debris = { piece: rec('lasca') };
        st.reset(); st.start(0);
        for (; t < s.dur + 2.5; ) {
          st.advance(1 / 60, { fx, debris }); t = st.t;
          if (t < s.dur - 1e-6) for (const c of st.chunks) { c.im.getMatrixAt(c.slot, m); if (shown(m)) { why.push(`entulho visivel em t=${t.toFixed(2)} (impacto ${s.dur.toFixed(2)})`); break; } }
          if (t < first - 1e-6 && st.frags.some((f) => f.live)) why.push(`estilhaco no ar em t=${t.toFixed(2)}`);
          if (why.length > 3) break;
        }
        // depois do impacto, todo o entulho fica parado no lugar da colisao
        const off = st.chunks.filter((c) => { c.im.getMatrixAt(c.slot, m); return !shown(m) || p.setFromMatrixPosition(m).distanceTo(c.to) > 0.05; }).length;
        if (off) why.push(`${off} pedacos fora do lugar 2,5 s depois do impacto`);
        res.push({ i: s.i, kind: s.kind, why: why.slice(0, 4) });
        st.reset();
      }
      return res;
    });
    if (!out) { console.log(`${id}: sem acoes grandes`); await page.close(); continue; }
    const fails = out.filter((r) => r.why?.length), skip = out.filter((r) => r.skip);
    console.log(`${id}: ${out.length - skip.length} acoes conferidas, ${fails.length} com destroco antes da hora${skip.length ? `, ${skip.length} cenas proprias da Fazenda nao conferidas` : ''}`);
    for (const r of fails) { bad++; console.log(`  ${r.i} ${r.kind}: ${r.why.join('; ')}`); }
    await page.close();
  }
} finally { await browser.close(); await app.close(); }
process.exit(bad ? 1 : 0);
