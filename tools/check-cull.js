// node tools/check-cull.js [pista...] -- prova que render/cull.js nao muda a imagem e mede o que ele economiza.
// Em 6 pontos da volta, com a corrida andando, desenha o mesmo quadro com e sem o Culler e compara os pixels; depois mede
// o tempo de CPU e GPU (primeiro quartil / mediana, em ms) de cada modo. Sai com erro se a imagem mudar.
// W/H = tamanho da janela; FRAC = ponto da volta da medicao (padrao 0.17); SO=pixels, SO=dividida (4 cameras de kart, visao longa)
// ou SO=tempo faz uma parte so; SO=folga e SO=folga-dividida comparam no limite em que as listas ainda nao foram refeitas.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const ids = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  for (const id of ids.length ? ids : ['farm']) {
    const page = await browser.newPage();
    await page.setViewport({ width: +(process.env.W || 1920), height: +(process.env.H || 1080) });
    page.on('pageerror', (e) => { console.error(String(e)); process.exitCode = 1; });
    if (process.env.DETALHE === 'tudo') await page.evaluateOnNewDocument(() => { window.__allDetail = true; });
    if (process.env.DUMP) await page.exposeFunction('__dump', (f, a, b) => { for (const [k, u] of [['com', a], ['sem', b]]) fs.writeFileSync(`${process.env.DUMP}-${id}-${f}-${k}.png`, Buffer.from(u.split(',')[1], 'base64')); });
    await page.evaluateOnNewDocument(() => { globalThis.__fullShadow = true; }); // a sombra simples das pessoas (people.js) mudaria so o contorno
    await page.goto(`http://127.0.0.1:${app.port}/?track=${id}&q=ultra`);
    await page.waitForFunction(() => window.__rw && window.__start);
    const r = await page.evaluate(async (frac, only) => {
      const S = window.__rw, raf = () => new Promise(requestAnimationFrame);
      for (let c = 0; c < 8; c++) S.bots.set(c, { color: c });
      await window.__start({ skipIntro: true });
      const sc = window.__sc, R = sc.renderer, gl = R.getContext(), g = S.game, cu = sc.culler, update = cu.update.bind(cu);
      sc.adjustResolution = () => false;
      // DETALHE=tudo: alcance do detalhe miudo sem limite nos dois lados. Na tela dividida o espelho de grupo mostra o detalhe
      // perto de qualquer camera (e o lado sem corte, so o da celula): sem o limite, qualquer diferenca e objeto que sumiu.
      if (window.__allDetail) sc.scene.traverse((o) => { if (o.userData.detail) o.userData.detail = 1e6; });
      const all = [...cu.inst, ...cu.parts];
      const use = (on) => {
        for (const { o, p } of all) { o.layers.set(on ? 31 : 0); p.layers.set(on ? 0 : 31); }
        cu.update = on ? update : () => {};
        sc.noFar = !on; // sem Culler tambem sem a distancia de desenho (fim da nevoa e meio pixel)
        if (!on) { for (const { o } of cu.casters) o.castShadow = true; } else for (const f of cu.fresh) f.list = [];
      };
      const during = async (ms) => { for (const t = performance.now(); performance.now() - t < ms;) await raf(); };
      const go = async (f, n) => { g.startRound(g.track.length * f); g.timer = 0.1; for (const c of g.cars) c.god = true; for (let i = 0; i < n; i++) await raf(); };
      // SO=dividida: tela dividida em 4, cada camera atras de um carro
      let off = { p: 0, a: 0 };
      const draw = !only.includes('dividida') ? () => sc.render() : () => sc.renderViews(g.cars.slice(0, 4).map((c, i) => {
        const rumo = c.h + off.a, fx = Math.cos(rumo), fz = Math.sin(rumo), w = innerWidth / 2, h = innerHeight / 2;
        return { x: c.x - fx * 14 + off.p, y: (c.y || 0) + 7, z: c.z - fz * 14, fx, fy: -0.1, fz, fov: 70, rect: { x: (i % 2) * w, y: (i >> 1) * h, w, h } };
      }));
      const pixels = [];
      if (only !== 'tempo') for (const f of [0, 0.17, 0.34, 0.5, 0.67, 0.84]) {
        await go(f, 12);
        await during(1500); // corrida em velocidade: as listas testadas sao as que o jogo estava usando
        const folga = only.includes('folga');
        if (folga) { // pior caso: camera no limite de HOLD (cull.js) sem deixar refazer as listas
          for (const fr of cu.fresh) fr.list = [];
          draw();
          const cam = sc.camera;
          off = { p: 15, a: 0.038 };
          if (!only.includes('dividida')) { cam.translateX(10.6); cam.translateZ(-10.6); cam.rotateOnWorldAxis(cam.up, off.a); }
          cu.held = () => true; cu.age = -99;
        }
        const W = R.domElement.width, H = R.domElement.height;
        const shot = () => { sc.sun.shadow.needsUpdate = true; draw(); const b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
        const a = shot(), ta = R.info.render.triangles, ca = R.info.render.calls;
        use(false);
        const b = shot(), tb = R.info.render.triangles, cb = R.info.render.calls;
        use(true);
        delete cu.held; off = { p: 0, a: 0 };
        let n = 0, max = 0;
        for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > 2) { n++; max = Math.max(max, d); } }
        if (n > 200 && window.__dump) { // DUMP=prefixo: grava com/sem corte para ver o que mudou
          const png = (buf) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d'), im = cx.createImageData(W, H);
            for (let y = 0; y < H; y++) im.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); cx.putImageData(im, 0, 0); return cv.toDataURL(); };
          await window.__dump(f, png(a), png(b));
        }
        pixels.push({ volta: f, diferentes: n, maior: max, 'mil triangulos': `${Math.round(tb / 1000)} -> ${Math.round(ta / 1000)}`, chamadas: `${cb} -> ${ca}` });
      }
      const time = {};
      if (!only || only === 'tempo') {
        const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), render = sc.render, qs = [];
        let mode = null;
        cu.update = (a, b) => { const t = performance.now(); update(a, b); if (mode) (time[mode].cull ||= []).push(performance.now() - t); };
        const timed = cu.update;
        sc.render = (...a) => {
          if (!mode) return render(...a);
          const q = ext && gl.createQuery(), t = performance.now();
          if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
          render(...a);
          if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push([mode, q]); }
          (time[mode].cpu ||= []).push(performance.now() - t);
        };
        await go(frac, 20);
        for (let k = 0; k < 4; k++) for (const m of ['com', 'sem']) { // blocos de 2,5 s alternados na mesma corrida
          mode = null; use(m === 'com'); if (m === 'com') cu.update = timed;
          await during(700);
          mode = m; time[m] ||= {};
          await during(2500);
        }
        mode = null;
        for (let i = 0; i < 20; i++) await raf();
        for (const [m, q] of qs) if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) (time[m].gpu ||= []).push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        for (const m in time) for (const k in time[m]) { const v = time[m][k].sort((a, b) => a - b); time[m][k] = `${v[v.length >> 2].toFixed(1)} / ${v[v.length >> 1].toFixed(1)}`; }
      }
      return { pixels, time };
    }, +(process.env.FRAC || 0.17), process.env.SO || '');
    console.log(`== ${id}`);
    if (r.pixels.length) console.table(r.pixels);
    if (Object.keys(r.time).length) console.table(r.time);
    if (r.pixels.some((p) => p.diferentes > 200)) { console.error(`${id}: a imagem mudou`); process.exitCode = 1; }
    await page.close();
  }
} finally {
  await browser?.close();
  await app.close();
}
