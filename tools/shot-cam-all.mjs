// node tools/shot-cam-all.mjs <pasta> [pistas,...] -- teste de fotos da camera da TV em todas as pistas: corrida com 6 bots e, em cada
// pista, uma foto por situacao assim que ela acontece (reta, curva fechada, rampa/salto, ponte, pelotao espalhado). Para cada foto
// confere com a pose de render se quem lidera esta na tela e imprime altura, inclinacao, campo de visao e onde lider e ultimo aparecem.
// Monta tambem <pasta>/folha.png com todas as fotos. Sai com erro se o lider ficar fora da tela em alguma foto.
// Variaveis: MAXT (segundos por pista, padrao 75), W/H (tamanho da tela).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [dir = 'shots-cam', list = 'test,mountain,ice,farm,water,desert,lab'] = process.argv.slice(2);
const MAXT = Number(process.env.MAXT || 75);
const KINDS = ['reta', 'curva', 'rampa', 'ponte', 'espalhado'];
fs.mkdirSync(dir, { recursive: true });
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
const W = Number(process.env.W || 1280), H = Number(process.env.H || 720);
let browser, bad = 0;
const shots = [];
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  for (const track of list.split(',')) {
    const page = await browser.newPage();
    await page.setViewport({ width: W, height: H });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + app.port + '/?track=' + track + '&q=ultra');
    await page.waitForFunction(() => window.__rw && window.__start, { timeout: 60000 });
    await page.evaluate(async () => {
      for (let c = 0; c < 6; c++) window.__rw.bots.set(c, { color: c });
      await window.__start();
    });
    const done = new Set(), t0 = Date.now();
    while (done.size < KINDS.length && Date.now() - t0 < MAXT * 1000) {
      await new Promise((r) => setTimeout(r, 120));
      const st = await page.evaluate((doneList) => {
        const g = window.__rw.game;
        if (!g || g.state !== 'RACING') return null;
        const cam = g.camera, tr = g.track;
        const alive = g.cars.filter((c) => c.alive && c.state !== 'falling').sort((a, b) => b.progress - a.progress);
        if (alive.length < 2) return null;
        const L = alive[0], last = alive.at(-1), o = {};
        const a = tr.pointAt(L.progress - 12), b = tr.pointAt(L.progress + 12);
        const turn = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz)) * 180 / Math.PI; // graus em 24 u
        const idx = L.near ? L.near.idx : 0, ws = tr.wallStyle ? tr.wallStyle(idx) : '';
        const spread = L.progress - last.progress;
        const sit = {
          reta: g.time > 5 && turn < 4,
          curva: turn > 26,
          rampa: !!L.air && (L.y - cam.groundOf(L, tr)) > 1.5,
          ponte: ws === 'truss' || ws === 'jersey',
          espalhado: spread > 45,
        };
        const kind = Object.keys(sit).find((k) => sit[k] && !doneList.includes(k));
        if (!kind) return null;
        const v = (c) => { cam.projectView(c.x, (c.y || 0) + 0.6, c.z, o); return { nx: o.nx, ny: o.ny, d: o.d }; };
        const lv = v(L), uv = v(last);
        return { kind, H: cam.H, pitch: (cam.rpitch ?? cam.pitch) * 180 / Math.PI, fov: cam.rfov ?? cam.fov, lift: cam.lift || 0, turn, spread, lv, uv,
          inView: lv.d > 0.1 && Math.abs(lv.nx) <= 1 && Math.abs(lv.ny) <= 1 };
      }, [...done]);
      if (!st) continue;
      const file = path.join(dir, `${track}-${st.kind}.png`);
      await page.screenshot({ path: file });
      done.add(st.kind);
      if (!st.inView) bad++;
      shots.push({ file, label: `${track} / ${st.kind}` });
      console.log(`${file} ${st.inView ? 'ok' : 'LIDER FORA'} H ${st.H.toFixed(1)} pitch ${st.pitch.toFixed(1)} fov ${st.fov.toFixed(1)} lift ${st.lift.toFixed(1)} curva ${st.turn.toFixed(0)}° espalhado ${st.spread.toFixed(0)} lider nx ${st.lv.nx.toFixed(2)} ny ${st.lv.ny.toFixed(2)} ultimo ny ${st.uv.ny.toFixed(2)}`);
    }
    const miss = KINDS.filter((k) => !done.has(k));
    if (miss.length) console.log(`${track}: sem ${miss.join(', ')} em ${MAXT} s`);
    if (errors.length) { console.error(track, 'ERROS', errors.slice(0, 3)); bad++; }
    await page.close();
  }
  // folha de contato
  if (shots.length) {
    const sheet = await browser.newPage();
    const cols = 5, tw = 384, th = 216;
    await sheet.setViewport({ width: cols * tw, height: Math.ceil(shots.length / cols) * (th + 20) });
    const html = '<body style="margin:0;background:#111;font:13px sans-serif;color:#eee;display:flex;flex-wrap:wrap">' + shots.map((s) =>
      `<div style="width:${tw}px;height:${th + 20}px"><img src="data:image/png;base64,${fs.readFileSync(s.file).toString('base64')}" style="width:${tw}px;height:${th}px;display:block"><div>${s.label}</div></div>`).join('') + '</body>';
    await sheet.setContent(html);
    await sheet.screenshot({ path: path.join(dir, 'folha.png'), fullPage: true });
    console.log('folha', path.join(dir, 'folha.png'));
  }
} finally {
  await browser?.close();
  app.close?.();
  if (bad) { console.error('FALHAS', bad); process.exitCode = 1; }
  process.exit();
}
