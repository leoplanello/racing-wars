// node tools/check-rio.mjs <pasta> [trechos,...|aereo] -- põe o pelotão em cada trecho do Rio e fotografa com a câmera da TV.
// DOWN=1 derruba as quatro estruturas antes (portões abertos, ruínas e fogo no morro). Sai com erro se alguém ficar fora do quadro.
import { start } from '../server/app.js';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const SPOTS = { largada: [-8, 0], palace: [40, 0], onibus: [118, -12], areia: [215, -46], obras: [575, 0], orla: [700, 0], lapa: [865, 160], viaduto: [805, 225], arcos: [880, 415], ladeira: [700, 541], escadaria: [560, 674], baile: [508, 778], mata: [40, 609], serra: [-95, 480], subida: [-240, 324], cristo: [-500, 100], salto: [-430, -46], pouso: [-205, -46], viaduto2: [805, 300], viaduto1: [830, 185], escadariaFim: [585, 778], emendaAreia: [122, -20], emendaVolta: [368, -20], emendaMorro: [853, 522], emendaBaile: [596, 778], emendaCimento: [262, 780] };
const AIR = { aereo: [330, 210, -360, 330, 0, 260], aereoCidade: [560, 120, -230, 760, 0, 330], aereoMorro: [820, 170, 420, 480, 40, 740], aereoPalace: [-70, 62, -95, 5, 16, 45], aereoCristo: [-640, 250, -190, -480, 215, 30], baseCristo: [-380, 238, 95, -462, 224, 35], garagem: [866, 22, 78, 881, 4, 128], garagemBoca: [880, 8, 118, 880, 1, 170], garagemSaida: [880, 14, 452, 880, 2, 392], rampa: [-505, 246, -78, -424, 232, -46], aereoMar: [420, 60, 40, 200, 12, -500], grade: [-497, 233, 108, -476, 230, 88], letreiro: [682, 5, -4, 690, 4, 18], andaime: [798, 5, -3, 806, 4, 18], rua: [600, 9, 154, 720, 2, 150], esquina: [610, 26, 128, 640, 0, 168], quadras: [500, 75, 120, 660, 0, 330] };
const [dir = 'shots-rio', list] = process.argv.slice(2), names = list ? list.split(',') : [...Object.keys(SPOTS), ...Object.keys(AIR)];
mkdirSync(dir, { recursive: true });
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0), t0 = Date.now();
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => document.addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style>#debug,#soundhint{display:none!important}</style>')));
  page.on('pageerror', (e) => { process.exitCode = 1; console.error('ERRO', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); });
  await page.setViewport({ width: Number(process.env.W || 1280), height: Number(process.env.H || 720) });
  await page.goto('http://127.0.0.1:' + app.port + '/?track=rio&q=ultra&debug');
  await page.waitForFunction(() => window.__start);
  await page.evaluate(async () => { for (let i = 0; i < 6; i++) window.__rw.bots.set(i, { color: i }); await window.__start(); });
  await page.waitForFunction(() => window.__rw.game?.time > 0.1, { timeout: 90000 });
  console.log('pista aberta em', ((Date.now() - t0) / 1000).toFixed(1), 's');
  if (process.env.DOWN) await page.evaluate(() => { const g = window.__rw.game; for (const s of g.big.sites) g.big.arm(s, g); });
  if (process.env.DOWN) { await page.waitForFunction(() => window.__rw.game.big.sites.every((s) => s.state === 'down'), { timeout: 60000 }); await page.evaluate(async () => { const t = performance.now(); while (performance.now() - t < 14000) { window.__rw.cine = null; await new Promise(requestAnimationFrame); } }); } // espera a onda do míssil passar
  for (const name of names) {
    const out = await page.evaluate(async (p) => {
      const { placeCar } = await import('/sim/car.js'), g = window.__rw.game, near = g.track.newNear();
      const frames = (n) => new Promise((ok) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); });
      if (p) {
        g.track.nearest(p[0], p[1], -1, near);
        g.cars.forEach((c, i) => { const s = near.s - 7 * Math.floor(i / 2); placeCar(c, g.track, s, i % 2 ? 3 : -3); c.progress = s; c.locked = true; c.cutT = c.offT = 0; });
        g.camera.ready = false; g.frameCamera(true);
      }
      await frames(6);
      const L = g.cars[0], v = g.camera.projectView(L.x, L.y + 0.6, L.z);
      return { f: (near.s / g.track.length).toFixed(3), lider: [v.nx?.toFixed(2), v.ny?.toFixed(2)], fora: g.routes?.bypassed(near.s) ? 'rua fechada' : g.cars.filter((c) => { const q = g.camera.projectView(c.x, c.y + 0.6, c.z); return !(q.d > 0 && Math.max(Math.abs(q.nx), Math.abs(q.ny)) < 1); }).length };
    }, SPOTS[name]);
    if (AIR[name]) await page.evaluate(([x, y, z, lx, ly, lz]) => { const { renderer, scene, camera, THREE } = window.__sc, c = new THREE.PerspectiveCamera(50, camera.aspect, 1, 4000); c.layers.mask = camera.layers.mask; c.position.set(x, y, z); c.lookAt(lx, ly, lz); renderer.render(scene, c); window.__shot = renderer.domElement.toDataURL('image/png'); }, AIR[name]);
    const file = join(dir, name + '.png');
    if (AIR[name]) writeFileSync(file, Buffer.from((await page.evaluate(() => window.__shot)).split(',')[1], 'base64'));
    else { await page.screenshot({ path: file }); if (out.fora > 0) process.exitCode = 1; }
    console.log(name, JSON.stringify(out), ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
} finally { await browser.close(); process.exit(); }
