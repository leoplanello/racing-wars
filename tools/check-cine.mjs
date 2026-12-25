// node tools/check-cine.mjs [pistas]  -- 4.0: a camera da cena de cada acao grande atravessa ou fica tapada?
// Abre cada pista no Chrome headless, amostra a pose da cena (render/cine.js) em todos os planos (fase 1 e desvio) e testa,
// contra a geometria desenhada: (1) camera abaixo do terreno; (2) a linha camera -> alvo cortada por predio, terreno ou outra
// estrutura (a propria estrutura e a fumaca/vidro/agua nao contam). Lista cada plano que falha com o objeto que tapa.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const all = ['rio', 'europa', 'fazenda', 'lab', 'test', 'farm', 'mountain', 'ice', 'water', 'desert'];
const ids = (process.argv[2] || all.join(',')).split(',');
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0;
try {
  for (const id of ids) {
    const page = await browser.newPage();
    await page.setViewport({ width: 640, height: 360 });
    await page.goto('http://127.0.0.1:' + app.port + '/?track=' + id + '&q=high');
    await page.waitForFunction(() => window.__rw && window.__start, { timeout: 90000 });
    await page.evaluate(() => window.__start());
    await page.waitForFunction(() => window.__rw.game && window.__sc?.scene, { timeout: 120000 }).catch(() => {});
    const out = await page.evaluate(async () => {
      const g = window.__rw.game, sc = window.__sc, T = sc.THREE;
      if (!g?.big?.sites.length) return [];
      const src = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/render/cine.js'));
      const C = await import(src);
      for (let k = 0; k < 30; k++) await new Promise(requestAnimationFrame); // culler e lotes montados
      const terrain = g.track.terrain, res = [];
      const ray = new T.Raycaster(); ray.layers.enableAll();
      const skip = (o) => { for (let p = o; p; p = p.parent) { if (p.visible === false) return true; if (/^big-|fx|car|smoke|dust/i.test(p.name || '')) return 'own'; } const m = Array.isArray(o.material) ? o.material[0] : o.material; return !o.isMesh || !m || m.transparent || m.opacity < 1 || m.depthWrite === false || /water|sea|river|lake|mar\b|rio\b/i.test(o.name || ''); };
      const targets = []; sc.scene.traverse((o) => { if (o.isMesh && !skip(o)) targets.push(o); });
      
      g.big.sites.forEach((s, i) => {
        const end = C.cineSimDur(s), det = C.cineDetour(s), v = {};
        const samples = [];
        for (let k = 0; k <= 16; k++) samples.push([end * k / 16, 0]);
        for (let k = 1; k <= 4; k++) samples.push([end, det * k / 4]);
        for (const [t, rd] of samples) {
          C.cinePose(s, t, rd, v); C.cineGround(v, terrain?.contains ? (x, z) => (terrain.contains(x, z) ? terrain.heightAt(x, z) : null) : null); // a TV e o celular fazem o mesmo
          const plano = rd > 0 ? 'desvio' : s.launch && t < s.dur ? 'missil' : 'fase1';
          const gy = terrain?.contains?.(v.x, v.z) ? terrain.heightAt(v.x, v.z) : -1e9;
          if (v.y < gy + 0.3) { res.push({ i, kind: s.kind, name: s.name, t: +t.toFixed(2), rd: +rd.toFixed(2), plano, why: 'abaixo do terreno', d: +(gy - v.y).toFixed(1) }); continue; }
          const wl = g.routes?.on ? g.routes.level : 0; // nivel da agua (Europa: o do rio no momento)
          if ((terrain?.waterAt?.(v.x, v.z) || gy < wl) && v.y < wl + 0.5) { res.push({ i, kind: s.kind, name: s.name, t: +t.toFixed(2), rd: +rd.toFixed(2), plano, why: 'embaixo d agua', d: +(wl - v.y).toFixed(1) }); continue; }
          const o = new T.Vector3(v.x, v.y, v.z), d = new T.Vector3(v.lx - v.x, v.ly - v.y, v.lz - v.z), L = d.length();
          ray.set(o, d.normalize()); ray.far = L * 0.8; ray.near = 0.3;
          const hit = ray.intersectObjects(targets, false).find((h) => skip(h.object) !== 'own');
          if (hit) res.push({ i, kind: s.kind, name: s.name, t: +t.toFixed(2), rd: +rd.toFixed(2), plano, why: 'tapada', by: [hit.object, hit.object.parent, hit.object.parent?.parent].map((o) => o?.name).filter(Boolean).join('<') || hit.object.geometry?.type + '(' + (hit.object.isInstancedMesh ? 'inst ' + hit.object.count : 'malha') + ')', p: [hit.point.x, hit.point.y, hit.point.z].map((q) => q.toFixed(0)).join(','), gy: terrain?.contains?.(hit.point.x, hit.point.z) ? +terrain.heightAt(hit.point.x, hit.point.z).toFixed(1) : null, at: +hit.distance.toFixed(1), L: +L.toFixed(0) });
          // terreno entre camera e alvo (o relevo nao e malha raycastavel em todas as pistas)
          else if (terrain?.heightAt) for (let f = 0.1; f < 0.8; f += 0.1) { const x = v.x + (v.lx - v.x) * f, y = v.y + (v.ly - v.y) * f, z = v.z + (v.lz - v.z) * f; if (terrain.contains(x, z) && terrain.heightAt(x, z) > y + 0.5) { res.push({ i, kind: s.kind, name: s.name, t: +t.toFixed(2), rd: +rd.toFixed(2), plano, why: 'morro na frente', at: +(f * L).toFixed(0) }); break; } }
        }
      });
      return res.map((r) => ({ ...r, n: g.big.sites.length }));
    });
    const sites = new Map();
    for (const r of out) { const k = `${r.i} ${r.kind} (${r.name})`; (sites.get(k) || sites.set(k, []).get(k)).push(r); }
    console.log(`${id}: ${sites.size ? sites.size + ' acao(oes) com plano ruim' : 'ok'}`);
    for (const [k, l] of sites) { bad++; console.log('  ' + k + ': ' + l.map((r) => `${r.plano} t=${r.t}${r.rd ? ' d=' + r.rd : ''} ${r.why}${r.by ? ' por ' + r.by : ''}${r.at != null ? ' a ' + r.at + '/' + (r.L ?? '') : ''}${r.p ? ' em ' + r.p + ' chao ' + r.gy : ''}`).join('; ')); }
    await page.close();
  }
} finally { await browser.close(); await app.close(); }
process.exit(bad ? 1 : 0);
