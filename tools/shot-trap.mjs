// node tools/shot-trap.mjs <pista> <n-ou-tipo> <saida-prefixo> [segundos,...] -- derruba a armadilha (numero do lugar ou
// tipo: arvore, poste, botijao...) e fotografa a TV. Roda em ?capture: a simulacao so anda quando o roteiro manda
// (S.tick), entao cada foto sai no instante exato depois do acionamento (o aviso dura 1 s).
// env: W, H (tela), CAM=top (camera de cima) ou o padrao em diagonal, DIST (distancia da camera),
//      KINDS=gas,stall (troca a sequencia de tipos da pista: fotografa qualquer tipo num trecho limpo)
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [track, idx, prefix, times = '0.6,1.15,1.5,2.4'] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
const errors = [];
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: Number(process.env.W || 1280), height: Number(process.env.H || 720) });
  page.on('pageerror', (e) => { errors.push(e.message); console.error(e); });
  await page.goto('http://127.0.0.1:' + app.port + '/?debug&capture&track=' + track + '&q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start);
  const kind = await page.evaluate(async (i, cam, dist, kinds, tr) => {
    const S = window.__rw;
    if (kinds) { const e = window.__tracks.find((x) => x.id === tr); e.def = { ...e.def, trapKinds: kinds.split(',') }; }
    for (let c = 0; c < 4; c++) S.bots.set(c, { color: c });
    await window.__start();
    const g = S.game, site = isNaN(Number(i)) ? g.traps.sites.find((t) => t.kind === i) : g.traps.sites[Number(i)];
    if (!site) throw new Error('sem armadilha ' + i + ': ' + g.traps.sites.map((t) => t.kind).join(' '));
    for (const c of g.cars) c.god = true;
    g.startRound(site.s - 40); g.debug.noCut = true;
    g.timer = 0.5;
    for (let k = 0; k < 200 && g.state === 'COUNTDOWN'; k++) S.tick(1 / 30, 1);
    S.tick(1 / 30, 2);
    const c0 = site.circles[0], c1 = site.circles[site.circles.length - 1], mx = (c0.x + c1.x) / 2, mz = (c0.z + c1.z) / 2;
    const d = window.__dbg; // camera parada olhando o lugar (os carros seguem correndo)
    const D = Number(dist) || 26, ox = mx - site.bx, oz = mz - site.bz, ol = Math.hypot(ox, oz) || 1;
    if (d) {
      d.on = true; d.free = true;
      d.rig = cam === 'top'
        ? (cm) => { cm.position.set(mx + 0.01, site.y + D * 1.4, mz); cm.lookAt(mx, site.y, mz); }
        : (cm) => { cm.position.set(mx - site.nz * D + (ox / ol) * D * 0.55, site.y + D * 0.62, mz + site.nx * D + (oz / ol) * D * 0.55); cm.lookAt(mx + (ox / ol) * 3, site.y + 2, mz + (oz / ol) * 3); };
    }
    window.__site = site;
    window.__t0 = 0;
    g.traps.start(site, g, 0);
    return site.kind;
  }, idx, process.env.CAM || '', process.env.DIST || '', process.env.KINDS || '', track);
  let n = 0;
  for (const t of times.split(',').map(Number)) {
    await page.evaluate((T) => { const S = window.__rw; while (window.__t0 < T - 1e-6) { S.tick(1 / 30, 1); window.__t0 += 1 / 30; } }, t);
    const file = `${prefix}-${n++}.png`;
    await page.screenshot({ path: file });
    console.log(file, kind, t, await page.evaluate(() => window.__site.state));
  }
} finally {
  await browser?.close();
  await app.close();
}
if (errors.length) process.exitCode = 1;
