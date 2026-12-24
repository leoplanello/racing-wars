// node tools/check-europa.mjs <pasta> [trechos,...|aereo] -- põe o pelotão em cada trecho da Europa e fotografa com a câmera da TV.
// DOWN=0,2,4 derruba essas estruturas antes (DOWN=all: todas); K=0..1 fixa a hora do dia; FPS=1 mede em cada trecho. Sai com erro se alguém ficar fora do quadro.
import { start } from '../server/app.js';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const SPOTS = { largada: [-8, 0], hoteis: [-60, 0], onibus: [-130, -8], calcadao: [-230, -30], van: [-400, 42], subidaPonte: [-450, 0], pontePedra: [-415, -190], saidaPonte: [-388, -330], cais: [-460, -372], esquinaMercado: [-598, -440], mercado: [-480, -505], mercado2: [-380, -505], catedral: [-225, -430], fonte: [-110, -400], torre: [40, -416], artesaos: [180, -430], artesaos2: [300, -470], cotovelo1: [560, -400], cotovelo2: [480, -500], cotovelo3: [560, -604], muralha: [470, -700], castelo: [560, -760], castelo2: [690, -760], vinhedo: [900, -668], vinhedo2: [1120, -694], vinhedo3: [1080, -583], descida: [850, -525], estacaoFora: [716, -440], estacao: [800, -400], trem: [900, -400], ferro: [985, -230], saidaFerro: [962, -20], porto: [840, 30], navio: [690, -10], coreto: [520, -10], hotel: [330, 18], volta: [220, 5], balsaIda: [-430, -30, 'Balsas', 0.12], balsaMeio: [-350, -180, 'Balsas', 0.5], balsaVolta: [-372, -308, 'Balsas', 0.88], descidaForte: [470, -625] };
const AIR = { aereoPoente: [120, 45, -110, -300, 0, -300], aereoDescida: [420, 150, -560, 640, 70, -690], aereoAtalhoForte: [440, 105, -600, 540, 74, -690], aereo: [-760, 330, 420, 150, 0, -330], aereoCentro: [-420, 170, -210, -120, 20, -560], aereoCastelo: [420, 190, -420, 640, 70, -760], aereoVinhas: [1330, 190, -380, 980, 30, -660], aereoEstacao: [640, 120, -250, 900, 10, -420], aereoPorto: [380, 130, -240, 800, 0, 20], aereoRio: [-640, 60, -200, 400, 0, -180], aereoRepresa: [1050, 80, -190, 1420, 20, -185], aereoCatedral: [-230, 50, -440, -105, 40, -590], aereoTopo: [280, 1500, -300, 280, 0, -301] };
const [dir = 'shots-europa', list] = process.argv.slice(2), names = list ? list.split(',') : [...Object.keys(SPOTS), ...Object.keys(AIR)];
mkdirSync(dir, { recursive: true });
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0), t0 = Date.now();
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => document.addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style>#debug,#soundhint{display:none!important}</style>')));
  page.on('console', (m) => { if (/error|warn/.test(m.type()) && !/AudioContext|GPU stall|X4122|PCFSoft|status of 40/.test(m.text())) console.log('CONSOLE', m.args().map((a) => a.remoteObject().description || a.remoteObject().value).join(' ').slice(0, 700)); });
  page.on('pageerror', (e) => { process.exitCode = 1; console.error('ERRO', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
  await page.setViewport({ width: Number(process.env.W || 1280), height: Number(process.env.H || 720) });
  await page.goto('http://127.0.0.1:' + app.port + '/?track=europa&q=ultra&debug');
  await page.waitForFunction(() => window.__start);
  await page.evaluate(async () => { for (let i = 0; i < 6; i++) window.__rw.bots.set(i, { color: i }); await window.__start(); });
  await page.waitForFunction(() => window.__rw.game?.time > 0.1, { timeout: 45000 });
  console.log('pista aberta em', ((Date.now() - t0) / 1000).toFixed(1), 's');
  if (process.env.DOWN) await page.evaluate((list) => { const g = window.__rw.game; for (const s of g.big.sites) if (list === 'all' || list.split(',').includes(String(s.i))) g.big.arm(s, g); }, process.env.DOWN);
  if (process.env.DOWN) { await page.waitForFunction(() => window.__rw.game.big.sites.every((s) => s.state !== 'arming'), { timeout: 60000 }); await page.evaluate(() => { window.__rw.cine = null; }); }
  for (const name of names) {
    const out = await page.evaluate(async (p, K, FPS) => {
      const { placeCar } = await import('/sim/car.js'), g = window.__rw.game, near = g.track.newNear();
      const frames = (n) => new Promise((ok) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); });
      if (p) {
        g.track.nearest(p[0], p[1], -1, near);
        const b = p[2] && g.track.branches.find((q) => q.name === p[2]), bf = p[3];
        g.cars.forEach((c, i) => { const s = near.s - 7 * Math.floor(i / 2); placeCar(c, g.track, s, i % 2 ? 3 : -3); if (b) { const q = g.track.branchPoint(b, Math.max(0.01, bf - (7 * Math.floor(i / 2)) / b.len), {}), e = i % 2 ? 3 : -3; c.x = q.x - q.tz * e; c.z = q.z + q.tx * e; c.y = b.y[Math.round(Math.max(0.01, bf - (7 * Math.floor(i / 2)) / b.len) * (b.y.length - 1))] + 0.9; c.yaw = Math.atan2(q.tx, q.tz); } c.progress = s; c.locked = true; c.cutT = c.offT = 0; });
        g.camera.ready = false; g.frameCamera(true);
      }
      g.nightK = K; await frames(6);
      let fps = 0, calls = 0; if (FPS) { const t = performance.now(); await frames(90); fps = Math.round(90000 / (performance.now() - t)); calls = window.__sc.renderer.info.render.calls; }
      const L = g.cars[0], v = g.camera.projectView(L.x, L.y + 0.6, L.z);
      return { fps, calls, f: (near.s / g.track.length).toFixed(3), lider: [v.nx?.toFixed(2), v.ny?.toFixed(2)], fora: g.cars.filter((c) => { const q = g.camera.projectView(c.x, c.y + 0.6, c.z); return !(q.d > 0 && Math.max(Math.abs(q.nx), Math.abs(q.ny)) < 1); }).length };
    }, SPOTS[name], Number(process.env.K || 0), !!process.env.FPS);
    if (AIR[name]) await page.evaluate(([x, y, z, lx, ly, lz]) => { const { renderer, scene, camera, THREE } = window.__sc, c = new THREE.PerspectiveCamera(50, camera.aspect, 1, 4000); c.layers.mask = camera.layers.mask; c.position.set(x, y, z); c.lookAt(lx, ly, lz); c.updateMatrixWorld(true); window.__sc.culler?.update([c], null); renderer.render(scene, c); window.__shot = renderer.domElement.toDataURL('image/png'); }, AIR[name]);
    const file = join(dir, name + '.png');
    if (AIR[name]) writeFileSync(file, Buffer.from((await page.evaluate(() => window.__shot)).split(',')[1], 'base64'));
    else { await page.screenshot({ path: file }); if (out.fora) process.exitCode = 1; }
    console.log(name, JSON.stringify(out), ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
} finally { await browser.close(); process.exit(); }
