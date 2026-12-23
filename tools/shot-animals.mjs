// node tools/shot-animals.mjs <saida-prefixo> [bicho,...] -- fotos de perto de cada bicho no Campo de Provas (pista lab).
// Os carros ficam parados na largada perto da zona (bicho a mais de 170 u dos carros nao anda), 3 fotos por bicho com a
// camera livre a poucos metros; no fim `atropelo`: os carros passam pelo pasto e a camera mostra a fuga e as quedas.
// Com `track.animalLots` (render/animals.js) a camera segue um bicho; sem ele (versao antiga), enquadra o meio da zona.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

// nome -> [zona em def.living (ou sp de extra), lote, distancia da camera]
const ALL = {
  vaca: ['pasture', 'cow', 6], porco: ['pasture', 'pig', 4.5], ovelha: ['pasture', 'sheep', 4.5], galinha: ['chickens', 'chickenW', 3],
  pinguim: ['penguins', 'penguin', 3.5], caranguejo: ['crabs', 'crab', 3], tartaruga: ['turtles', 'turtle', 4], gaivota: ['gulls', 'gull', 3.5],
  coiote: ['coyotes', 'coyote', 4.5], lagarto: ['lizards', 'lizard', 3], cabra: ['goats', 'goat', 4.5], foca: ['seal', 'seal', 4],
  raposa: ['fox', 'fox', 3.5], alce: ['moose', 'moose', 8], boi: ['longhorn', 'longhorn', 7], papaleguas: ['roadrunner', 'roadrunner', 3],
  cobra: ['snake', 'snake', 2.6], cachorro: ['dog', 'dog', 3.5], atropelo: ['pasture', null, 0],
  // malhas de bicho fora dos lotes (render/animals.js usado direto por outro arquivo): [null, null, distancia, pista]
  cavalos: [null, null, 11, 'desert'], 'gaivotas-voando': [null, null, 9, 'water'], 'pinguins-lago': [null, null, 4, 'ice'],
};
const [prefix, only] = process.argv.slice(2);
const names = only ? only.split(',') : Object.keys(ALL);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
const errors = [];
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: Number(process.env.W || 800), height: Number(process.env.H || 500) });
  page.on('pageerror', (e) => { errors.push(e.message); console.error(e); });
  let open = null;
  for (const name of names) {
    const [zone, lot, dist, track = 'lab'] = ALL[name];
    if (open !== track) {
      open = track;
      await page.goto('http://127.0.0.1:' + app.port + '/?debug&track=' + track + '&q=ultra');
      await page.waitForFunction(() => window.__rw && window.__start);
      await page.evaluate(async () => {
        for (let c = 0; c < 4; c++) window.__rw.bots.set(c, { color: c });
        await window.__start();
        for (const c of window.__rw.game.cars) c.god = true;
      });
      await page.addStyleTag({ content: '#debug,#hud,#banner,#labels,#mutes,#soundhint,#screen{display:none!important}' });
    }
    const run = name === 'atropelo';
    if (!zone) { // malha solta: a camera segue a primeira instancia visivel dela
      await page.evaluate((dist) => {
        const g = window.__rw.game, tr = g.track, inLots = new Set(Object.values(tr.animalLots || {}).flatMap((l) => [l[0].sp.im, l[0].sp.far]));
        let im = null;
        window.__sc.scene.traverse((o) => { if (!im && o.isInstancedMesh && !o.userData.mirror && !inLots.has(o) && o.material?.customProgramCacheKey?.() === 'animals') im = o; });
        const M = new im.matrixWorld.constructor(), V = new window.__sc.camera.position.constructor();
        let k = 0;
        for (; k < im.count; k++) { im.getMatrixAt(k, M); if (Math.abs(M.elements[0]) + Math.abs(M.elements[2]) > 0) break; }
        im.getMatrixAt(k, M); V.setFromMatrixPosition(M);
        const near = tr.newNear(); tr.nearest(V.x, V.z, -1, near);
        window.__hold = true; g.startRound(near.s - 30); g.debug.noCut = true;
        const d = window.__dbg; d.on = true; d.free = true;
        d.rig = (cam) => {
          g.timer = 99;
          im.getMatrixAt(k, M); V.setFromMatrixPosition(M).applyMatrix4(im.matrixWorld);
          cam.position.set(V.x + dist * 0.7, V.y + dist * 0.55, V.z + dist * 0.6); cam.lookAt(V.x, V.y + 0.8, V.z);
        };
      }, dist);
    } else await page.evaluate(async (zone, lot, dist, run) => {
      const g = window.__rw.game, tr = g.track, liv = tr.def.living;
      const z = liv[zone]?.[0] || liv.extra.find((e) => e.sp === zone);
      const mid = (z.from + z.to) / 2, L = tr.length;
      g.startRound(mid * L - (run ? 70 : 30)); g.debug.noCut = true;
      const pt = tr.pointAt(mid * L), i = pt.idx, hw = tr.HW[i] + 5;
      const fx = pt.x + pt.nx * hw, fz = pt.z + pt.nz * hw;
      const list = lot && tr.animalLots?.[lot];
      // entre os 8 mais perto da zona, o que tem o vizinho mais longe (para nenhum outro bicho tapar a foto)
      const others = Object.values(tr.animalLots || {}).flat(), room = (a) => Math.min(...others.filter((o) => o !== a).map((o) => (o.x - a.x) ** 2 + (o.z - a.z) ** 2));
      const r = list && [...list].filter((a) => !a.belly).sort((a, b) => (a.x - fx) ** 2 + (a.z - fz) ** 2 - ((b.x - fx) ** 2 + (b.z - fz) ** 2)).slice(0, 8).sort((a, b) => room(b) - room(a))[0];
      window.__hold = !run;
      if (run) g.timer = 0.3; // segura a largada: os carros ficam parados (e o bicho anda)
      const d = window.__dbg;
      d.on = true; d.free = true;
      d.rig = (cam) => {
        if (window.__hold) g.timer = 99;
        if (run) { // atras e acima do primeiro carro, olhando a beira da pista a frente dele
          const c = [...g.cars].sort((a, b) => b.progress - a.progress)[0], q = tr.pointAt((c.progress % tr.length) + 14), sd = 1;
          cam.position.set(c.x - q.tx * 14 + q.nx * 10 * sd, c.y + 11, c.z - q.tz * 14 + q.nz * 10 * sd);
          cam.lookAt(q.x + q.nx * 6, tr.ELEV[q.idx], q.z + q.nz * 6); return;
        }
        const tx = r ? r.x : fx, ty = r ? r.y : tr.ELEV[i], tz = r ? r.z : fz, D = r ? dist : 12;
        // de lado e um pouco a frente do bicho (sem ele, olhando a zona da beira da pista)
        const fw = r ? [Math.cos(r.yaw), Math.sin(r.yaw)] : [pt.tx, pt.tz], sd = r ? [-fw[1], fw[0]] : [pt.nx, pt.nz];
        cam.position.set(tx + sd[0] * D * 0.85 + fw[0] * D * 0.45, ty + D * 0.36, tz + sd[1] * D * 0.85 + fw[1] * D * 0.45);
        cam.lookAt(tx, ty + (r ? dist * 0.1 : 0.8), tz);
      };
    }, zone, lot, dist, run);
    const times = run ? [2.5, 3.5, 4.5, 6] : [0.8, 1.3, 1.8];
    const t0 = Date.now();
    for (let k = 0; k < times.length; k++) {
      const wait = times[k] * 1000 - (Date.now() - t0);
      if (wait > 0) await new Promise((res) => setTimeout(res, wait));
      await page.screenshot({ path: `${prefix}-${name}-${k}.png` });
    }
    console.log(name, 'ok');
  }
  const info = await page.evaluate(() => {
    const r = window.__sc?.renderer?.info?.render, lots = window.__rw.game.track.animalLots || {};
    const tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
    const per = Object.entries(lots).map(([k, l]) => `${k} ${l.length}x ${tri(l[0].sp.im.geometry)}/${tri(l[0].sp.far.geometry)}`).join(', ');
    return (r ? `tris ${r.triangles} calls ${r.calls}\n` : '') + per;
  });
  console.log(info);
} finally {
  await browser?.close();
  app.close?.();
  if (errors.length) { console.error('ERROS', errors.length); process.exitCode = 1; }
  process.exit();
}
