// node tools/check-fazenda.mjs <pasta> [trechos,...|aereo] -- põe o pelotão em cada trecho da Fazenda e fotografa com a câmera da TV.
// cena0..9 e jogo0..9 = cada estrutura (com DOWN). DOWN=0,2,4 derruba essas estruturas antes (DOWN=all: todas); FPS=1 mede em cada trecho. Sai com erro se alguém ficar fora do quadro.
import { start } from '../server/app.js';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const SPOTS = {"coopAntes": [312, -600], "patio": [285, -614, "Pátio da cooperativa", 0.06], "patioAlto": [400, -600, "Pátio da cooperativa", 0.5], "barragem": [860, -520, "Crista da barragem", 0.55], "portal": [-20, 0], "boiada": [-150, 0], "pasto": [-330, 74], "floresIni": [-500, -60], "flores": [-500, -180], "colheitadeira": [-500, -300], "celeiro": [-450, -340], "dentro": [-395, -340], "curral": [-300, -340], "terreiro": [-160, -370], "silos": [-280, -560], "silosPerto": [-400, -560], "milharal": [-470, -720], "milhoAlto": [-250, -830], "descida": [-60, -790], "rua": [40, -760], "torre": [100, -760], "ruaLeste": [200, -760], "oficina": [275, -690], "coop": [330, -600], "trilhos": [425, -600], "carreta": [560, -600], "ponteEntrada": [740, -535], "ponte": [860, -520], "encosta": [1040, -420], "subida": [960, -285], "rampa": [850, -235], "girassois": [420, -48], "irrigacao": [290, 68], "chegada": [130, 40]};
const AIR = {"aereoBebedouro": [-178, 9, -392, -160, 1, -378], "aereoBoca": [1052, 22, -330, 1028, 8, -385], "aereoRua": [130, 16, -760, 550, 4, -760], "aereoVertedouro": [905, 24, -392, 850, 0, -465], "aereoGalpao": [328, 13, -588, 392, 2, -628], "aereoColheita": [-478, 15, -362, -500, 3, -388], "aereoBarragem": [835, 16, -395, 885, 2, -470], "aereo": [-900, 420, 560, 120, 0, -330], "aereoFlores": [-420, 70, 60, -520, 0, -220], "aereoCeleiro": [-250, 60, -250, -400, 0, -350], "aereoSilos": [-230, 70, -480, -370, 5, -600], "aereoCidade": [330, 130, -620, 60, 0, -790], "aereoCoop": [600, 90, -480, 400, 5, -660], "aereoPonte": [1010, 60, -380, 840, 0, -520], "aereoLago": [420, 110, 60, 840, 10, -240], "aereoPortal": [60, 40, 90, -90, 4, -10], "aereoTrem": [520, 60, -420, 430, 0, -640]};
const [dir = 'shots-fazenda', list] = process.argv.slice(2), names = list ? list.split(',') : [...Object.keys(SPOTS), ...Object.keys(AIR)];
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
  await page.goto('http://127.0.0.1:' + app.port + '/?track=fazenda&q=ultra&debug');
  await page.waitForFunction(() => window.__start);
  await page.evaluate(async () => { for (let i = 0; i < 6; i++) window.__rw.bots.set(i, { color: i }); await window.__start(); });
  await page.waitForFunction(() => window.__rw.game?.time > 0.1, { timeout: 45000 });
  console.log('pista aberta em', ((Date.now() - t0) / 1000).toFixed(1), 's');
  await page.evaluate(() => { window.__rw.game.luck = null; }); // sem sorteio: a foto e do trecho, nao de uma cena
  if (process.env.DOWN) await page.evaluate((list) => { const g = window.__rw.game; for (const s of g.big.sites) if (list === 'all' || list.split(',').includes(String(s.i))) g.big.arm(s, g); }, process.env.DOWN);
  if (process.env.DOWN) { await page.waitForFunction(() => window.__rw.game.big.sites.every((s) => s.state !== 'arming'), { timeout: 60000 }); await page.evaluate(() => { window.__rw.cine = null; }); }
  for (const name of names) {
    const out = await page.evaluate(async (p, FPS) => {
      const { placeCar } = await import('/sim/car.js'), g = window.__rw.game, near = g.track.newNear();
      const frames = (n) => new Promise((ok) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); });
      if (p) {
        g.track.nearest(p[0], p[1], -1, near);
        const b = p[2] && g.track.branches.find((q) => q.name === p[2]), bf = p[3];
        g.cars.forEach((c, i) => { const s = near.s - 7 * Math.floor(i / 2); placeCar(c, g.track, s, i % 2 ? 3 : -3); if (b) { const q = g.track.branchPoint(b, Math.max(0.01, bf - (7 * Math.floor(i / 2)) / b.len), {}), e = i % 2 ? 3 : -3; c.x = q.x - q.tz * e; c.z = q.z + q.tx * e; c.y = b.y[Math.round(Math.max(0.01, bf - (7 * Math.floor(i / 2)) / b.len) * (b.y.length - 1))] + 0.9; c.yaw = Math.atan2(q.tx, q.tz); } c.progress = s; c.locked = true; c.cutT = c.offT = 0; });
        g.camera.ready = false; g.frameCamera(true);
      }
      await frames(6);
      let fps = 0, calls = 0; if (FPS) { const t = performance.now(); await frames(90); fps = Math.round(90000 / (performance.now() - t)); calls = window.__sc.renderer.info.render.calls + "/" + Math.round(window.__sc.renderer.info.render.triangles / 1000) + "k"; }
      const L = g.cars[0], v = g.camera.projectView(L.x, L.y + 0.6, L.z);
      return { fps, calls, f: (near.s / g.track.length).toFixed(3), lider: [v.nx?.toFixed(2), v.ny?.toFixed(2)], fora: g.cars.filter((c) => { const q = g.camera.projectView(c.x, c.y + 0.6, c.z); return !(q.d > 0 && Math.max(Math.abs(q.nx), Math.abs(q.ny)) < 1); }).length };
    }, SPOTS[name], !!process.env.FPS);
    if (process.env.RUN) await page.evaluate(async (d) => { const g = window.__rw.game, t = g.time; if (g.state !== 'RACING') await new Promise((ok) => setTimeout(ok, 4000)); for (const c of g.cars) c.locked = false; while (g.time < t + d) await new Promise(requestAnimationFrame); }, Number(process.env.RUN)); // RUN=4: fotografa depois de 4 s de corrida
    const cena = /^(cena|jogo)(\d)$/.exec(name); // cena3 = estrutura 3 vista do alto, jogo3 = da altura de quem chega (usar com DOWN)
    if (cena) AIR[name] = await page.evaluate((i, low) => { const g = window.__rw.game, s = g.big.sites[i], q = g.track.pointAt(s.s), y = g.track.elevAt(s.s), f = s.detour ? Math.sign((s.detour.lx - q.x) * s.nx + (s.detour.lz - q.z) * s.nz) || 1 : -s.side, p = (a, d) => [q.x + s.tx * a + s.nx * d, q.z + s.tz * a + s.nz * d], [x, z] = low ? p(-34, f * 9) : p(-46, f * 30), [lx, lz] = p(low ? 6 : 0, 0); return [x, y + (low ? 9 : 34), z, lx, y + 2, lz]; }, Number(cena[2]), cena[1] === 'jogo');
    if (AIR[name]) await page.evaluate(([x, y, z, lx, ly, lz]) => { const { renderer, scene, camera, THREE } = window.__sc, c = new THREE.PerspectiveCamera(50, camera.aspect, 1, 4000); c.layers.mask = camera.layers.mask; c.position.set(x, y, z); c.lookAt(lx, ly, lz); c.updateMatrixWorld(true); window.__sc.culler?.update([c], null); renderer.render(scene, c); window.__shot = renderer.domElement.toDataURL('image/png'); }, AIR[name]);
    const file = join(dir, name + '.png');
    if (AIR[name]) writeFileSync(file, Buffer.from((await page.evaluate(() => window.__shot)).split(',')[1], 'base64'));
    else { await page.screenshot({ path: file }); if (out.fora) process.exitCode = 1; }
    console.log(name, JSON.stringify(out), ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
} finally { await browser.close(); process.exit(); }
