// node tools/shot-nuke.mjs <pasta> [w] [h]  -- 4.0: sequencia da bomba da laje (Rio), de perto (camera da cena) e da praia
// Fotos em <pasta>/nuke-<fase>-{perto,praia}.jpg nos instantes depois do impacto: clarao 0,1 s, bola 0,8, coluna 1,8,
// chapeu 3,6 e 20 s. A foto da praia e um segundo desenho do mesmo quadro com a camera na areia de Copacabana.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [dir, W = '1920', H = '1080'] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const PHASES = [['clarao', 0.1], ['bola', 0.8], ['coluna', 1.8], ['chapeu', 3.6], ['20s', 20]];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: +W, height: +H });
  page.on('pageerror', (e) => console.error('erro:', e.message));
  await page.goto('http://127.0.0.1:' + app.port + '/?debug&track=rio&q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start, { timeout: 90000 });
  await page.evaluate(() => { for (let k = 0; k < 3; k++) window.__addBot?.(); window.__start(); });
  await page.waitForFunction(() => window.__rw.game?.state === 'RACING' && window.__rw.game.time > 2, { timeout: 180000 });
  const i = await page.evaluate(() => { const g = window.__rw.game, i = g.big.sites.findIndex((s) => s.launch); g.big.arm(g.big.sites[i], g, 0); return i; });
  await page.waitForFunction(() => window.__rw.cine, { timeout: 10000 });
  const dur = await page.evaluate((i) => window.__rw.game.big.sites[i].dur, i);
  // depois da cena o relogio da estrutura segue o tempo do jogo: conta pelo relogio da pagina a partir do fim da cena
  for (const [name, tau] of PHASES) {
    if (tau < 10) await page.waitForFunction((t) => (window.__rw.cine?.simT ?? 99) >= t, { timeout: 120000, polling: 16 }, dur + tau);
    else { await page.waitForFunction(() => !window.__rw.cine, { timeout: 120000 }); await page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), (tau - 6) * 1000); }
    await page.screenshot({ path: `${dir}/nuke-${name}-perto.jpg`, type: 'jpeg', quality: 85 });
    const url = await page.evaluate(() => {
      const sc = window.__sc, cam = sc.camera, p = cam.position.clone(), q = cam.quaternion.clone(), f = cam.fov;
      const s = window.__rw.game.big.sites.find((x) => x.launch);
      cam.position.set(s.launch[0] - 40, 6, s.launch[1] + 60); cam.fov = 55; cam.updateProjectionMatrix();
      cam.lookAt(s.x, s.y + 260, s.z); cam.updateMatrixWorld();
      sc.render(); const u = sc.renderer.domElement.toDataURL('image/jpeg', 0.85);
      cam.position.copy(p); cam.quaternion.copy(q); cam.fov = f; cam.updateProjectionMatrix();
      return u;
    });
    fs.writeFileSync(`${dir}/nuke-${name}-praia.jpg`, Buffer.from(url.split(',')[1], 'base64'));
    console.log(name, 'ok');
  }
} finally { await browser.close(); await app.close(); }
