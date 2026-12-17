// node tools/floating.js [pista...]  -- procura objetos do cenario flutuando (base acima do chao) em cada pista.
// Monta o mundo no Chrome headless e, para cada instancia de malha fixa, compara a base da caixa com o chao
// (tabuleiro da pista ou terreno) no centro dela. Lista as malhas suspeitas com contagem e exemplos.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const tracks = process.argv.slice(2).length ? process.argv.slice(2) : ['ice', 'water', 'desert', 'volcano', 'farm', 'mountain', 'test'];
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser, total = 0;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  for (const id of tracks) {
    const page = await browser.newPage();
    await page.setViewport({ width: 800, height: 450 });
    page.on('pageerror', (e) => console.error(e));
    await page.goto('http://127.0.0.1:' + app.port + '/?track=' + id + '&q=ultra');
    await page.waitForFunction(() => window.__rw && window.__start);
    const out = await page.evaluate(async (MIN) => {
      const state = window.__rw;
      for (let c = 0; c < 2; c++) state.bots.set(c, { color: c });
      await window.__start();
      const g = state.game, T = window.__sc.THREE, tr = g.track;
      const m = new T.Matrix4(), w = new T.Matrix4(), v = new T.Vector3(), bb = new T.Box3(), b2 = new T.Box3();
      const gtmp = { y: 0, nx: 0, ny: 1, nz: 0 };
      const ground = (x, z) => {
        const gy = tr.groundAt(x, z, -1, gtmp).y;
        const ty = tr.terrain ? tr.terrain.heightAt(x, z) : gy;
        const wl = tr.terrain?.waterAt?.(x, z) ? (tr.terrain.waterLevel ?? 0) : -1e9;
        return { lo: Math.min(gy, ty), hi: Math.max(gy, ty, wl) };
      };
      const res = new Map(), items = [], support = new Map();
      window.__sc.scene.updateMatrixWorld(true);
      window.__sc.scene.traverse((o) => {
        if (!o.isMesh || !o.visible || !o.geometry) return;
        let p = o, skip = false;
        while (p) { if (p.userData?.fly || p.userData?.anim || p.name === 'sky') skip = true; p = p.parent; }
        if (skip) return;
        const geo = o.geometry;
        if (!geo.boundingBox) geo.computeBoundingBox();
        const n = o.isInstancedMesh ? o.count : 1;
        if (n > 4000 || (!o.isInstancedMesh && (geo.boundingBox.max.x - geo.boundingBox.min.x) > 40)) return; // terreno, estrada, malhas grandes
        for (let i = 0; i < n; i++) {
          if (o.isInstancedMesh) { o.getMatrixAt(i, m); w.multiplyMatrices(o.matrixWorld, m); } else w.copy(o.matrixWorld);
          if (Math.abs(w.determinant()) < 1e-6) continue; // instancia escondida (escala 0)
          b2.copy(geo.boundingBox).applyMatrix4(w);
          const cx = (b2.min.x + b2.max.x) / 2, cz = (b2.min.z + b2.max.z) / 2;
          if (b2.max.x - b2.min.x > 30 || b2.max.z - b2.min.z > 30 || Math.hypot(cx, cz) < 6) continue; // malhas modelo na origem
          // menor folga entre a base e o chao (centro e cantos: objeto em encosta encosta num canto)
          let lowest = Infinity;
          for (const [x, z] of [[b2.min.x, b2.min.z], [b2.max.x, b2.min.z], [b2.min.x, b2.max.z], [b2.max.x, b2.max.z], [cx, cz]]) lowest = Math.min(lowest, b2.min.y - ground(x, z).hi);
          if (lowest > 25) continue;
          const key = (o.name || o.parent?.name || '') + ' ' + geo.type + ' ' + (o.material?.color?.getHexString?.() || '') + ' v' + geo.attributes.position.count;
          items.push([cx, cz, lowest, key]);
          // apoio por celula: peca de cima (copa, telhado) se apoia na de baixo (tronco, parede) da mesma celula
          const ck = Math.round(cx / 2) + ',' + Math.round(cz / 2);
          support.set(ck, Math.min(support.get(ck) ?? Infinity, lowest));
        }
      });
      for (const [cx, cz, lowest, key] of items) {
        if (lowest <= MIN) continue;
        let base = Infinity;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) base = Math.min(base, support.get((Math.round(cx / 2) + a) + ',' + (Math.round(cz / 2) + b)) ?? Infinity);
        if (base <= MIN) continue;
        const r = res.get(key) || { n: 0, ex: [] };
        r.n++;
        if (r.ex.length < 3) r.ex.push([Math.round(cx), Math.round(cz), +lowest.toFixed(1)]);
        res.set(key, r);
      }
      return [...res.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 25);
    }, Number(process.env.MIN || 0.6));
    console.log('== ' + id);
    for (const [k, r] of out) { console.log('  ' + r.n + 'x ' + k + ' ' + JSON.stringify(r.ex)); total += r.n; }
    await page.close();
  }
} finally {
  await browser?.close();
  await app.close();
}
console.log('total suspeitos:', total);
