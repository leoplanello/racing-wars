// node tools/check-kartcam.js [pista]  -- camera de kart no celular liga quando o carro some da TV e desliga quando ele volta (1.2)
// No Chrome headless, TV e celular em navegadores separados. Para cada caso o script segura o carro do piloto num lugar e mede:
//  - "sumiu": pela camera Three que a TV desenhou (todos os pontos do carro fora da tela), independente da regra do host;
//    fora da pista e atalho: o instante em que o carro passou a estar la (g.isOff / g.onBranch)
//  - o instante em que o celular mostrou a camera (window.__v3d.shownAt): precisa ser <= 300 ms depois
//  - a volta: carro de novo no meio do pelotao; o celular precisa esconder (window.__v3d.hiddenAt) em ate 1,2 s
// Casos: muito atras, pelo lado, fora da pista, atalho (pista com `branches`). Depois: fotos com a garra (caixa e barril no teto),
// um arremesso em voo, e uma segunda corrida no mesmo celular (o canvas reaberto precisa funcionar).
// Fotos em tmp/kartcam-<pista>-*.png. Env: CPU (lentidao do celular, padrao 3).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const track = process.argv[2] || 'test';
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser, browser2, fail = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALHA ') + msg); if (!c) fail++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync('tmp', { recursive: true });
try {
  const launch = () => puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  browser = await launch(); browser2 = await launch();
  const origin = 'http://127.0.0.1:' + app.port;
  const host = await browser.newPage();
  await host.setViewport({ width: 1280, height: 720 });
  host.on('pageerror', (e) => { console.error('host:', e.message); fail++; });
  await host.goto(origin + '/?track=' + track + '&q=high');
  await host.waitForFunction(() => window.__rw && window.__rw.code && window.__start && window.__sc, { timeout: 60000 });
  const code = await host.evaluate(() => window.__rw.code);
  const pad = await browser2.newPage();
  await pad.setViewport({ width: 915, height: 412, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
  pad.on('pageerror', (e) => { if (!fail) console.error('pad (pilha):', e.stack); console.error('pad:', e.message); fail++; });
  pad.on('console', (m) => { if (/camera de kart/.test(m.text())) console.log('  [pad] ' + m.text()); });
  const cdp = await pad.target().createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU || 3) });
  await pad.goto(origin + '/pad/?room=' + code);
  await host.waitForFunction(() => window.__rw.devices.size === 1, { timeout: 30000 });
  await pad.waitForFunction(() => /P2P/.test(document.getElementById('ping').textContent), { timeout: 30000 });
  const id = await host.evaluate(() => [...window.__rw.devices.keys()][0]);

  // ---- ferramentas no host: segurar o carro num lugar e medir pela camera Three da TV
  const race = async () => {
    await host.evaluate(() => window.__start());
    await pad.waitForFunction(() => window.__v3d && window.__v3d.on, { timeout: 60000 }).catch(() => {});
    await host.waitForFunction(() => window.__rw.game?.state === 'RACING', { timeout: 40000 });
    // o teste segura o carro fora: nada explode, e o carro do piloto nao morre (bots e armadilhas o matariam e ele ficaria
    // morto ate a rodada seguinte; o teste mediria outra coisa). So nesta instancia do jogo.
    await host.evaluate((me) => {
      const g = window.__rw.game;
      g.debug.noCut = true;
      for (const f of ['kill', 'explodeCar']) { const orig = g[f].bind(g); g[f] = (car, ...a) => (car && car.id === me ? undefined : orig(car, ...a)); }
    }, id);
    await host.waitForFunction(() => window.__rw.game?.state === 'RACING' && window.__rw.game.time > 4, { timeout: 40000 }); // sem piloto nestes segundos: a protecao vem antes
  };
  await host.evaluate(() => { for (let i = 0; i < 5; i++) window.__addBot?.(); });
  await race();
  ok(await pad.evaluate(() => !!window.__v3d.on), 'camera de kart carregada no celular');

  await host.evaluate((me) => {
    const H = (window.__kc = { me, mode: null, goneAt: 0, backAt: 0 });
    const P = (x, y, z, out = {}) => { // dentro da tela (|ndc| <= lim) pela camera que a TV desenhou
      const cam = window.__sc.camera, v = new cam.position.constructor(x, y, z).project(cam);
      out.in = v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1; out.e = v.z >= 1 ? 9 : Math.max(Math.abs(v.x), Math.abs(v.y));
      return out;
    };
    const seen = (c) => { const fx = Math.cos(c.h) * 1.9, fz = Math.sin(c.h) * 1.9, y = (c.y || 0) + 0.6; return [P(c.x, y, c.z), P(c.x + fx, y, c.z + fz), P(c.x - fx, y, c.z - fz)]; };
    // parado de proposito: zera os vigias de "preso" e "perdido" (senao renasce e o teste mede outra coisa)
    H.put = (c, x, z, h) => { c.x = x; c.z = z; c.h = h; c.vx = c.vz = c.vy = 0; c.speed = 0; c.stuckT = c.lostT = c.watchT = 0; c.watchP = c.progress; };
    H.hold = setInterval(() => {
      const g = window.__rw.game, c = g?.carById(me);
      if (!g || !c?.alive || !H.mode) return;
      const T = g.track, L = T.length, lead = g.cars.filter((o) => o !== c && o.alive).sort((a, b) => b.progress - a.progress)[0];
      const s = lead?.near ? lead.near.s : c.near.s, p = T.pointAt(((s - (H.mode === 'pack' ? 12 : 0)) % L + L) % L);
      const hd = Math.atan2(p.tz, p.tx);
      if (H.mode === 'pack') H.put(c, p.x, p.z, hd);
      else if (H.mode === 'behind') { const q = T.pointAt(((s - 260) % L + L) % L); H.put(c, q.x, q.z, Math.atan2(q.tz, q.tx)); }
      else if (H.mode === 'side') { const w = 70; H.put(c, p.x + p.nx * w, p.z + p.nz * w, hd); }
      else if (H.mode === 'off') { const w = T.edgeAt(p.idx) + 16; H.put(c, p.x + p.nx * w, p.z + p.nz * w, hd); }
      else if (H.mode === 'branch') { const b = T.branches[0], q = T.branchPoint(b, 0.5); H.put(c, q.x, q.z, Math.atan2(q.tz, q.tx)); }
    }, 30);
    // relogio de verdade sobre o ultimo quadro que a TV desenhou (o que ela mostra agora): quando o carro sumiu e quando
    // voltou (bem dentro, sem fora da pista nem atalho). A cada 16 ms, e nao so por quadro: com a TV lenta continua medindo.
    const frame = () => { requestAnimationFrame(frame); H.frames = (H.frames || 0) + 1; };
    requestAnimationFrame(frame);
    const tick = () => {
      const g = window.__rw.game, c = g?.carById(me);
      if (!g || !c?.alive || !H.mode) return;
      const pts = seen(c), out = pts.every((o) => !o.in), flag = g.isOff(c) || g.onBranch(c);
      if (H.mode === 'pack') { if (!H.backAt && !flag && pts[0].e < 0.85) H.backAt = Date.now(); }
      else if (!H.goneAt && (H.mode === 'off' || H.mode === 'branch' ? flag : out)) H.goneAt = Date.now();
      H.e = pts[0].e; H.flag = flag;
    };
    setInterval(tick, 16);
  }, id);

  // foto do celular e outra so com o 3D (sem o controle por cima), para conferir carro, carga e arremesso
  const shot = async (name) => {
    await pad.screenshot({ path: `tmp/kartcam-${track}-${name}.png` });
    await pad.evaluate(() => { for (const el of document.body.children) if (el.id !== 'v3d') { el.dataset.vis = el.style.visibility; el.style.visibility = 'hidden'; } });
    await pad.screenshot({ path: `tmp/kartcam-${track}-${name}-limpa.png` });
    await pad.evaluate(() => { for (const el of document.body.children) if (el.id !== 'v3d') el.style.visibility = el.dataset.vis || ''; });
  };
  const kase = async (mode) => {
    // volta para o pelotao e espera a camera do celular sumir
    await host.evaluate(() => { const H = window.__kc; H.mode = 'pack'; H.backAt = 0; });
    await pad.waitForFunction(() => !window.__v3d.shown, { timeout: 5000 }).catch(() => {});
    await sleep(600);
    if (await pad.evaluate(() => window.__v3d.shown)) { ok(false, `${mode}: a camera nao sumiu com o carro no pelotao`); return; }
    await host.evaluate((m) => { const H = window.__kc; H.goneAt = 0; H.mode = m; }, mode);
    await pad.waitForFunction(() => window.__v3d.shown, { timeout: 3000 }).catch(() => {});
    if (process.env.DBG2) console.log('  dbg2 ida', JSON.stringify(await host.evaluate((me) => { const H = window.__kc, g = window.__rw.game, c = g.carById(me); return { mode: H.mode, gone: H.goneAt, off: g.isOff(c), ratio: g.offroadRatio(c), d: c.near?.d, edge: g.track.edgeAt(c.near.idx), alive: c.alive, kart: window.__rw.devices.get(me).kart }; }, id)));
    const gone = await host.evaluate(() => window.__kc.goneAt), shownAt = await pad.evaluate(() => (window.__v3d.shown ? window.__v3d.shownAt : 0));
    const lag = shownAt && gone ? shownAt - gone : NaN;
    ok(gone && shownAt && lag <= 300, `${mode}: camera apareceu ${lag} ms depois de o carro sumir da TV (<= 300)`);
    await sleep(400);
    await shot(mode);
    // volta
    await host.evaluate(() => { const H = window.__kc; H.mode = 'pack'; H.backAt = 0; });
    await pad.waitForFunction(() => !window.__v3d.shown, { timeout: 4000 }).catch(() => {});
    if (process.env.DBG2) for (let i = 0; i < 4; i++) { console.log('  dbg2', JSON.stringify(await host.evaluate((me) => { const H = window.__kc, g = window.__rw.game, c = g.carById(me); return { f: H.frames, mode: H.mode, e: H.e, flag: H.flag, gone: H.goneAt, off: g.isOff(c), ratio: g.offroadRatio(c), d: c.near?.d, edge: g.track.edgeAt(c.near.idx), back: H.backAt, alive: c.alive, kart: window.__rw.devices.get(me).kart?.hid, ph: window.__rw.phase, st: g.state, paused: window.__rw.paused }; }, id))); await sleep(700); }
    if (process.env.DBG) for (let i = 0; i < 6; i++) { console.log('  dbg', JSON.stringify(await host.evaluate((me) => { const H = window.__kc, g = window.__rw.game, c = g.carById(me), d = window.__rw.devices.get(me); return { e: H.e, flag: H.flag, back: H.backAt, kart: d.kart, alive: c.alive, st: c.state, off: g.isOff(c), br: g.onBranch(c), d: c.near?.d }; }, id)), JSON.stringify(await pad.evaluate(() => ({ shown: window.__v3d.shown, hid: window.__v3d.hiddenAt })))); await sleep(300); }
    const back = await host.evaluate(() => window.__kc.backAt), hidAt = await pad.evaluate(() => (window.__v3d.shown ? 0 : window.__v3d.hiddenAt));
    ok(back && hidAt && hidAt - back <= 1200, `${mode}: camera sumiu ${hidAt - back} ms depois de o carro voltar (<= 1200)`);
  };
  const f0 = await host.evaluate(() => window.__kc.frames || 0); await sleep(2000);
  console.log('  TV a ' + (((await host.evaluate(() => window.__kc.frames || 0)) - f0) / 2).toFixed(0) + ' FPS');
  const CASES = (process.env.CASES ?? 'behind,side,off,branch').split(',').filter(Boolean);
  for (const m of CASES.filter((m) => m !== 'branch')) await kase(m);
  if (!CASES.includes('branch')) {}
  else if (await host.evaluate(() => window.__rw.game.track.branches.length > 0)) await kase('branch');
  else console.log('  (pista sem atalho: caso do atalho pulado)');
  // borda: carro parado no pelotao por 3 s nao liga a camera nenhuma vez
  await host.evaluate(() => { window.__kc.mode = 'pack'; });
  await sleep(1500);
  const before = await pad.evaluate(() => window.__v3d.shownAt || 0);
  await sleep(3000);
  ok((await pad.evaluate(() => window.__v3d.shownAt || 0)) === before, 'no pelotao: a camera nao pisca');

  // ---- garra: caixa e barril no teto, depois o arremesso em voo (fora da pista, para a camera estar na tela)
  await host.evaluate(() => { window.__kc.mode = 'off'; });
  await pad.waitForFunction(() => window.__v3d.shown, { timeout: 3000 }).catch(() => {});
  for (const [name, cargo] of [['caixa', { kind: 'box' }], ['barril', { kind: 'prop', prop: 'barrel', idx: -1, boom: true }]]) {
    // reaplica: o carro parado do piloto anda no autopiloto e arremessaria sozinho antes da foto
    await host.evaluate((me, cg) => { clearInterval(window.__kcCargo); window.__kcCargo = setInterval(() => { const c = window.__rw.game.carById(me); if (!c.cargo || c.cargo.kind !== cg.kind || c.cargo.prop !== cg.prop) c.cargo = { ...cg, t: 0 }; c.cargo.t = 0; }, 20); }, id, cargo);
    await sleep(900);
    const got = await pad.evaluate((me) => window.__v3d.view.mirror.game.cars.find((c) => c.id === me)?.cargo?.kind, id);
    if (process.env.DBG) console.log('  dbg garra', JSON.stringify(await host.evaluate((me) => { const c = window.__rw.game.carById(me), d = window.__rw.devices.get(me); return { cargo: c.cargo, v3d: d.view3d }; }, id)));
    ok(got === cargo.kind, `garra: ${name} no teto chegou ao celular (${got})`);
    await shot('garra-' + name);
  }
  await host.evaluate((me) => { clearInterval(window.__kcCargo); window.__kc.mode = null; const g = window.__rw.game, c = g.carById(me); c.cargo = { kind: 'prop', prop: 'barrel', idx: -1, boom: false, t: 0 }; g.items.throwCargo(c, g); }, id);
  await sleep(180);
  const fly = await pad.evaluate(() => window.__v3d.view.mirror.game.items.throws.length);
  ok(fly > 0, `arremesso em voo chegou ao celular (${fly})`);
  await shot('arremesso');

  // ---- segunda corrida no mesmo celular: o lobby desliga a camera (dispose); a corrida nova precisa reabrir
  await host.evaluate(() => { clearInterval(window.__kc.hold); window.__rw.phase = 'lobby'; });
  await pad.waitForFunction(() => !window.__v3d.on, { timeout: 5000 }).catch(() => {});
  await race();
  await sleep(1500);
  const v2 = await pad.evaluate(() => ({ on: window.__v3d.on, failed: window.__v3d.failed }));
  ok(v2.on && !v2.failed, 'segunda corrida: camera de kart reabriu no celular ' + JSON.stringify(v2));
} catch (e) {
  console.error(e); fail++;
} finally {
  await browser?.close(); await browser2?.close();
  app.close?.();
  console.log(fail ? `${fail} falha(s)` : 'tudo certo');
  process.exit(fail ? 1 : 0);
}
