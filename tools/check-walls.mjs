// node tools/check-walls.mjs [pistas]  -- nada de parede invisivel depois de explodir (acoes pequenas e grandes)
// Abre a partida de cada pista no Chrome sem tela, derruba todas as acoes pequenas (sim/traps.js) e grandes (sim/bigactions.js),
// espera assentar e, para cada circulo que ainda bate no carro (game.obstacleList()), lanca raios de cima para baixo no
// centro e em 8 pontos a 0,8 do raio, do topo da colisao ate o chao. Conta so o que esta visivel e acima do chao.
// Acusa: circulo sem nada desenhado embaixo, ou com menos da metade da borda coberta (raio maior que a peca).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const all = ['rio', 'europa', 'fazenda', 'lab', 'test', 'farm', 'mountain', 'ice', 'water', 'desert'];
const ids = (process.argv[2] || all.join(',')).split(',');
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
try {
  for (const id of ids) {
    const page = await browser.newPage();
    await page.setViewport({ width: 960, height: 540 });
    page.on('pageerror', (e) => console.error(id, 'erro:', e.message));
    await page.goto('http://127.0.0.1:' + app.port + '/?debug&track=' + id + '&q=low');
    await page.waitForFunction(() => window.__rw && window.__start, { timeout: 90000 });
    await page.evaluate(() => window.__start());
    await page.waitForFunction(() => window.__rw.game?.state === 'RACING' && window.__rw.game.time > 1, { timeout: 180000 });
    // derruba tudo; as cenas de cinema sao puladas (o jogo segue e as estruturas caem no tempo normal)
    const n = await page.evaluate(() => {
      const g = window.__rw.game, S = window.__rw;
      for (const c of g.cars) c.godT = 1e9;
      let k = 0;
      for (const t of g.traps?.sites || []) if (!t.br && t.state === 'idle') { g.traps.start(t, g, -1); k++; }
      for (const t of g.big?.sites || []) if (t.state === 'ready') { g.big.arm(t, g, -1); k++; }
      window.__noCine = setInterval(() => { S.cine = S.cineNext = null; }, 16);
      return k;
    });
    await page.waitForFunction(() => { const g = window.__rw.game; return (g.big?.sites || []).every((t) => t.state === 'down' && t.t > t.dur + 6) && (g.traps?.sites || []).every((t) => t.state !== 'down' || t.hit !== false); }, { timeout: 120000, polling: 250 }).catch(() => {});
    await sleep(3000);
    const out = await page.evaluate(() => {
      clearInterval(window.__noCine);
      const g = window.__rw.game, sc = window.__sc, THREE = sc.THREE, track = g.track;
      const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
      const meshes = [];
      sc.scene.traverse((o) => {
        if (!(o.isMesh || o.isInstancedMesh) || !shown(o) || o.material?.transparent && o.material.opacity < 0.2) return;
        if (o.isInstancedMesh) o.computeBoundingSphere(); else if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const bs = (o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere).clone().applyMatrix4(o.matrixWorld);
        if (bs.radius > 400) return; // chao, ceu e agua inteiros
        meshes.push({ o, bs });
      });
      const ray = new THREE.Raycaster(); ray.layers.enableAll();
      const down = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3();
      const gy = (x, z) => track.groundAt ? track.groundAt(x, z, -1, { y: 0 }).y : 0;
      const hit = (x, z, top, near) => {
        from.set(x, top, z); ray.set(from, down); ray.far = top - gy(x, z) + 0.5;
        const floor = gy(x, z) + 0.06, h = ray.intersectObjects(near, false).find((q) => q.point.y > floor);
        return h ? h.point.y - floor : 0;
      };
      const res = [];
      for (const o of g.obstacleList()) {
        if (!o.active || !(o.trap || o.rubble || o.gate || o.log)) continue;
        const top = (o.y || 0) + o.r * 1.4 + 0.2;
        const near = meshes.filter((m) => m.bs.center.distanceTo(new THREE.Vector3(o.x, m.bs.center.y, o.z)) < m.bs.radius + o.r + 6).map((m) => m.o);
        const c = hit(o.x, o.z, top, near);
        let ring = 0;
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; if (hit(o.x + Math.cos(a) * o.r * 0.8, o.z + Math.sin(a) * o.r * 0.8, top, near)) ring++; }
        if (c && ring >= 4) continue;
        const ts = g.traps?.sites.find((t) => t.trunk === o || t.circles.includes(o)), bs = g.big?.sites.find((t) => t.rubble.includes(o) || t.gate.includes(o));
        const who = ts ? `pequena ${ts.kind} #${ts.id} (${ts.trunk === o ? 'base' : 'caida'}, ${ts.state})` : bs ? `grande ${bs.i} ${bs.kind} (${o.gate ? 'portao' : 'entulho'}, ${bs.state})` : 'outro';
        // peca visivel mais proxima (para separar peca fina de peca fora do lugar)
        let best = null;
        for (let dx = -6; dx <= 6; dx += 0.5) for (let dz = -6; dz <= 6; dz += 0.5) { const d = Math.hypot(dx, dz); if (d > 6 || (best && d >= best.d)) continue; const hh = hit(o.x + dx, o.z + dz, top + 4, near); if (hh) best = { d, h: hh }; }
        res.push({ who, r: o.r, c, ring, at: [Math.round(o.x), Math.round(o.z)], best });
      }
      return { total: g.obstacleList().filter((o) => o.active).length, res };
    });
    const groups = {};
    for (const r of out.res) (groups[r.who] ||= []).push(r);
    const keys = Object.keys(groups);
    console.log(`${id}: ${n} acoes derrubadas, ${out.total} circulos ativos, ${out.res.length} sem peca visivel do tamanho`);
    for (const k of keys) { bad++; const l = groups[k]; console.log(`  ${k}: ${l.length} circulos, ex. r=${l[0].r.toFixed(2)} centro ${l[0].c ? 'coberto' : 'VAZIO'} borda ${l[0].ring}/8 em ${l[0].at}; peca mais perto ${l[0].best ? l[0].best.d.toFixed(1) + ' u (alt ' + l[0].best.h.toFixed(2) + ')' : 'nenhuma a 6 u'}`); }
    await page.close();
  }
} finally { await browser.close(); await app.close(); }
process.exit(bad ? 1 : 0);
