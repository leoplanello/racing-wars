// node tools/shot-models.mjs <saida.png> [nomes,...]
// Folha de estudio das maquinas da Fazenda (render/farmMachines.js) e das acoes pequenas dela: a peca de perto ao lado da
// versao de longe (farShape), na mesma pose, para conferir que a silhueta e as cores sao iguais. Imprime triangulos e pixels diferentes.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const [out, names = ''] = process.argv.slice(2), pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0), browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage(); page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
  await page.goto('http://127.0.0.1:' + app.port + '/'); await page.waitForFunction(() => window.__rw, { timeout: 90000 });
  const res = await page.evaluate(async (names) => {
    const base = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/render/')).replace(/\/render\/.*/, '/render/');
    const THREE = await import('three'), M = await import(base + 'farmMachines.js'), T = await import(base + 'fazendaTraps.js'), { farShape } = await import(base + 'tiles.js'), { join } = await import(base + 'rio.js');
    const full = (k) => { const d = T.FAZENDA_MODEL[k](), b = typeof d.body === 'function' ? d.body(8) : d.body; return join([d.base, b, d.piece?.getAttribute('color') && !b ? d.piece.clone().translate(0, 1.4, 0) : null].filter(Boolean)); };
    const own = { pickup: () => M.painted(M.pickup(), 0xb8322a), tractor: M.tractor, combine: M.combine, semi: M.semi, hayTrailer: M.hayTrailer, boxcar: () => M.boxcar(), hopperCar: M.hopperCar, diesel: M.diesel, roundBale: M.roundBale, squareBale: M.squareBale, plane: () => { const p = M.planeParts(); return join([p.body, p.wing(-1).translate(0, 0.6, -1), p.wing(1).translate(0, 0.6, 1), p.tail.translate(-5.2, 0.7, 0)]); }, wagon: () => join(M.wagon(0xb8322a)) };
    const list = names ? names.split(',') : Object.keys(own), W = 460, H = 300, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true;
    const sheet = document.createElement('canvas'), cols = 2; sheet.width = W * 2 * cols; sheet.height = H * Math.ceil(list.length / cols); const g2 = sheet.getContext('2d', { willReadFrequently: true }), info = [];
    list.forEach((n, i) => {
      const near = own[n] ? own[n]() : full(n), far = farShape(n === 'pickup' ? M.painted(M.pickup(false), 0xb8322a) : near); near.computeBoundingSphere(); const q = near.boundingSphere, px = [];
      [near, far].forEach((g, k) => {
        const s = new THREE.Scene(); s.background = new THREE.Color(0xa9bccb); s.add(new THREE.HemisphereLight(0xcfe0f0, 0x8a7a5a, 1.6)); const sun = new THREE.DirectionalLight(0xfff0d8, 3); sun.position.set(q.center.x + 20, 30, q.center.z + 24); sun.target.position.copy(q.center); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -q.radius * 1.5, right: q.radius * 1.5, top: q.radius * 1.5, bottom: -q.radius * 1.5 }); sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; s.add(sun, sun.target);
        const floor = new THREE.Mesh(new THREE.CircleGeometry(q.radius * 3, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9a8a68 })); floor.receiveShadow = true; near.computeBoundingBox(); floor.position.y = near.boundingBox.min.y; s.add(floor);
        const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; s.add(m);
        const cam = new THREE.PerspectiveCamera(28, W / H, 0.1, 400); cam.position.copy(q.center).add(new THREE.Vector3(1, 0.55, 1.25).normalize().multiplyScalar(q.radius * 3.6)); cam.lookAt(q.center); r.render(s, cam);
        const X = ((i % cols) * 2 + k) * W, Y = Math.floor(i / cols) * H; g2.drawImage(r.domElement, X, Y); px.push(g2.getImageData(X, Y, W, H).data); g2.fillStyle = '#000'; g2.font = '16px sans-serif'; g2.fillText(n + (k ? ' longe' : ' perto'), X + 8, Y + 20);
      });
      let bad = 0; for (let p = 0; p < px[0].length; p += 4) if (Math.max(Math.abs(px[0][p] - px[1][p]), Math.abs(px[0][p + 1] - px[1][p + 1]), Math.abs(px[0][p + 2] - px[1][p + 2])) > 40) bad++;
      const v = (g) => [(g.index || g.attributes.position).count / 3, g.attributes.position.count];
      info.push(`${n}: ${v(near)[0]} triangulos, ${v(near)[1]} -> ${v(far)[1]} vertices, ${((bad / (W * H)) * 100).toFixed(2)}% dos pixels mudam`);
    });
    return { url: sheet.toDataURL('image/png'), info };
  }, names);
  fs.writeFileSync(out, Buffer.from(res.url.split(',')[1], 'base64')); console.log(res.info.join('\n'));
} finally { await browser.close(); await app.close(); }
