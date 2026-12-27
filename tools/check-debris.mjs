// node tools/check-debris.mjs [pistas]  -- 4.0: nenhum destroco aparece antes da hora, em nenhuma acao grande
// Monta as estruturas de cada pista no Chrome sem tela (render/bigactions.js), derruba uma de cada vez em passos de 1/60 s e
// falha se: (1) um pedaco de entulho (pilha, vergalhao, tijolo, vidro...) tiver matriz visivel antes do impacto (site.dur);
// (2) um estilhaco estiver no ar, ou se pedir poeira, fumaca ou lasca, antes da primeira carga explodir.
// Fazenda (cenas proprias, render/fazendaBig.js): antes do impacto da cena (S.hit) nenhum entulho, monte, jato ou poca aparece, nenhuma
// peca nova surge, nenhuma sai voando, nada explode e os fardos ficam presos na carreta; no fim o entulho esta no lugar.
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
      const farm = (S) => {
        const why = [], hit = S.hit, said = new Set(), say = (k, txt) => { if (!said.has(k)) { said.add(k); why.push(`${txt} em t=${S.t.toFixed(2)} (impacto ${hit.toFixed(2)})`); } };
        const fx = new Proxy({}, { get: (_, k) => () => { if (S.t < hit - 1e-6 && ['explosion', 'chunk', 'bricks', 'woodChips'].includes(k)) say(k, k); return null; } });
        const inv = new THREE.Matrix4(), hold = new Map(), trailer = S.site.kind === 'haytruck' && S.parts[1].m;
        const loads = trailer ? S.group.children.filter((o) => o.isInstancedMesh && !S.covers.some((c) => c.im === o)) : [];
        for (const q of S.parts) q.keys.forEach((_, i) => { const b = q.keys[i + 1]; if (b?.[1].arc > 1 && q.keys[i][0] < hit - 1e-6) why.push(`peca voa desde t=${q.keys[i][0].toFixed(2)} (impacto ${hit.toFixed(2)})`); });
        S.reset(); S.start(0); S.advance(1 / 60, { fx });
        const there = S.parts.map((q) => q.m.visible);
        while (S.t < S.site.dur + 2.5) {
          S.advance(1 / 60, { fx });
          if (S.t >= hit - 1 / 30) continue; // ate 2 quadros antes: a troca da peca inteira pela rasgada
          for (const c of S.covers) for (let i = 0; i < c.im.count; i++) { c.im.getMatrixAt(i, m); if (shown(m)) { say('entulho', 'entulho visivel'); break; } }
          if (S.heaps?.some((h) => h.m.visible)) say('monte', 'monte visivel');
          if (S.flows?.some((h) => h.m.visible) || S.marks.some((h) => h.m.visible)) say('agua', 'jato ou poca visivel');
          S.parts.forEach((q, i) => { if (q.m.visible && !there[i]) say('peca' + i, `peca ${i} surge`); });
          for (const o of loads) { trailer.updateMatrix(); inv.copy(trailer.matrix).invert(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); p.setFromMatrixPosition(m).applyMatrix4(inv); const k = o.id + ':' + i; if (!hold.has(k)) hold.set(k, p.clone()); else if (hold.get(k).distanceTo(p) > 0.25) say('fardo', `fardo ${i} solto da carreta`); } }
        }
        const off = S.covers.reduce((n, c) => n + c.list.filter((q, i) => { c.im.getMatrixAt(i, m); return !shown(m) || Math.hypot(m.elements[12] - q.x, m.elements[14] - q.z) > 0.05; }).length, 0);
        if (off) why.push(`${off} pedacos fora do lugar 2,5 s depois do impacto`);
        S.reset();
        return why;
      };
      for (const st of view.list) {
        if (st.covers) { res.push({ i: st.site.i, kind: st.site.kind, why: farm(st).slice(0, 4) }); continue; }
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
    console.log(`${id}: ${out.length - skip.length} acoes conferidas, ${fails.length} com destroco antes da hora${skip.length ? `, ${skip.length} nao conferidas` : ''}`);
    for (const r of fails) { bad++; console.log(`  ${r.i} ${r.kind}: ${r.why.join('; ')}`); }
    await page.close();
  }
} finally { await browser.close(); await app.close(); }
process.exit(bad ? 1 : 0);
