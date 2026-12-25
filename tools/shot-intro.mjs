// node tools/shot-intro.mjs <pasta> [pistas]  : fotos da introducao, cinco por tomada, e onde a camera esta em cada uma.
// `perto` = superficie mais proxima da lente (u); `avesso` = raios que saem por dentro de uma malha (camera dentro de algo); `vista` = ate onde
// a linha de visao vai antes de bater, em % da distancia ao alvo. SEMFOTO=1 so confere.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [dir, only] = process.argv.slice(2);
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const { SHOTS, shotTimes } = await import('../public/host/intro.js');
const tracks = only ? only.split(',') : Object.keys(SHOTS);
fs.mkdirSync(dir, { recursive: true });
const app = await start(0), browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 300000 });
let bad = 0;
const probe = () => {
  const { THREE, scene, camera } = window.__sc, objs = [], sides = [];
  scene.traverseVisible((o) => { const m = Array.isArray(o.material) ? o.material[0] : o.material; if (o.isMesh && m && !m.transparent && !o.userData.sky && !(o.isInstancedMesh && !o.count)) objs.push(o); });
  for (const o of objs) for (const m of [o.material].flat()) { sides.push([m, m.side]); }
  const flip = new Map(sides); for (const m of flip.keys()) m.side = THREE.DoubleSide;
  const ray = new THREE.Raycaster(); ray.layers.enableAll();
  const cast = (d, far) => { ray.set(camera.position, d); ray.far = far; let h = null; for (const o of objs) { const r = ray.intersectObject(o, false)[0]; if (r && (!h || r.distance < h.distance)) h = r; } return h; };
  const N = new THREE.Vector3(), M = new THREE.Matrix4(), dirs = [];
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if ((x || y || z) && Math.abs(x) + Math.abs(y) + Math.abs(z) !== 2) dirs.push(new THREE.Vector3(x + 0.013, y + 0.017, z + 0.011).normalize());
  let near = 1e9, back = 0, who = '';
  for (const d of dirs) {
    const h = cast(d, 40); if (!h) continue;
    N.copy(h.face.normal); M.copy(h.object.matrixWorld); if (h.object.isInstancedMesh) { const q = new THREE.Matrix4(); h.object.getMatrixAt(h.instanceId, q); M.multiply(q); }
    N.transformDirection(M); if (N.dot(d) > 0 && flip.get([h.object.material].flat()[0]) !== THREE.DoubleSide) back++;
    if (h.distance < near) { near = h.distance; who = h.object.name || h.object.geometry.type; }
  }
  const shot = window.__rw.game.track.tourShot, to = new THREE.Vector3(shot.x, shot.y, shot.z).sub(camera.position), len = to.length();
  const v = cast(camera.getWorldDirection(new THREE.Vector3()), len * 1.5);
  for (const [m, s] of flip) m.side = s;
  return `perto ${near > 1e8 ? '>40' : near.toFixed(1)}${near < 2 ? '!! ' + who : ''} avesso ${back}/${dirs.length}${back > 4 ? '!!' : ''} vista ${v ? Math.round((100 * v.distance) / len) : '>150'}%`;
};
try {
  for (const track of tracks) {
    const page = await browser.newPage();
    await page.setViewport({ width: 960, height: 540 });
    page.setDefaultTimeout(300000);
    page.on('pageerror', (e) => { bad++; console.error(track, e.message); });
    await page.goto(`http://127.0.0.1:${app.port}/?track=${track}&q=ultra`);
    await page.waitForFunction(() => window.__rw && window.__start);
    await page.evaluate(async () => { window.__tourAt = 0; for (let c = 0; c < 6; c++) window.__rw.bots.set(c, { color: c }); await window.__start({ skipIntro: false }); });
    for (const [i, [t0, dur]] of shotTimes(track).entries()) for (const [k, f] of [0.02, 0.25, 0.5, 0.75, 0.98].entries()) {
      const at = await page.evaluate(async (t) => { window.__tourAt = t; for (let n = 0; n < 4; n++) await new Promise(requestAnimationFrame); const c = window.__sc.camera.position; return [c.x, c.y, c.z].map(Math.round).join(' '); }, t0 + dur * f);
      if (!process.env.SEMFOTO) await page.screenshot({ path: `${dir}/${track}-${i}-${k}.jpg`, type: 'jpeg', quality: 80 });
      console.log(track, i, k, at, await page.evaluate(probe));
    }
    await page.close();
  }
} finally { await browser.close(); await app.close(); process.exit(bad ? 1 : 0); }
