// node tools/check-restart.mjs [pista]  -- 1.5.0: celular acompanha o carro (queda, sem canal direto, reinicio), piloto automatico do F3 e reinicio completo da corrida.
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
  await host.goto(origin + '/?track=' + track + '&q=high&debug');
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
    await host.evaluate(() => { window.__oldGame = window.__rw.game; window.__start(); });
    await host.waitForFunction(() => window.__rw.game && window.__rw.game !== window.__oldGame, { timeout: 40000 });
    // o teste segura o carro fora: nada explode, e o carro do piloto nao morre (bots e armadilhas o matariam e ele ficaria
    // morto ate a rodada seguinte; o teste mediria outra coisa). So nesta instancia do jogo.
    await host.evaluate((me) => {
      const g = window.__rw.game;
      g.debug.noCut = true;
      for (const f of ['kill', 'explodeCar']) { const orig = g[f].bind(g); g[f] = (car, ...a) => (car && car.id === me ? undefined : orig(car, ...a)); }
    }, id);
    await pad.waitForFunction(() => window.__v3d && window.__v3d.on, { timeout: 60000 }).catch(() => {});
    await host.waitForFunction(() => window.__rw.game?.state === 'RACING' && window.__rw.game.time > 4, { timeout: 40000 });
  };
  await host.evaluate(() => { for (let i = 0; i < 5; i++) window.__addBot?.(); });
  await race();
  ok(await pad.evaluate(() => !!window.__v3d.on), 'camera de kart carregada no celular');

  const follow = async (name) => {
    let worst = 0;
    for (let k = 0; k < 6; k++) {
      const a = await pad.evaluate((me) => { const c = window.__v3d.view?.mirror.game?.cars.find((q) => q.id === me); return c ? [c.x, c.z] : null; }, id);
      const b = await host.evaluate((me) => { const c = window.__rw.game.carById(me); return [c.x, c.z]; }, id);
      worst = Math.max(worst, a ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 999);
      await sleep(250);
    }
    ok(worst < 40, `${name}: o celular acompanha o carro (diferenca maxima ${worst.toFixed(0)} u)`);
  };
  const direct = () => host.evaluate((me) => !!window.__net.hasDirect(me), id);
  await follow('corrida');
  await pad.screenshot({ path: `tmp/restart-${track}.png` });
  await pad.evaluate(() => window.__rwPad.ws.close()); await sleep(3500);
  await follow('depois de cair a conexao');
  await host.evaluate(() => { const n = window.__net; n.hasDirect = () => false; n.sendDirect = () => { throw new Error('usou o canal direto'); }; }); await sleep(2500);
  ok(!(await direct()), 'canal direto desligado de verdade');
  await follow('sem canal direto');

  // ---- piloto automatico (F3 + O): o carro do jogador anda sozinho
  const bot = () => host.evaluate((me) => { const g = window.__rw.game, c = g.carById(me); return { t: g.time, brain: window.__rw.brains.has(me), d: Math.abs(c.near.d), v: c.speed, p: c.progress, steer: c.steer ?? c.steerSm }; }, id);
  await host.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', bubbles: true })); });
  const b0 = await bot(); await host.waitForFunction((t) => window.__rw.game.time > t + 4, { timeout: 25000 }, b0.t).catch(() => {}); const b1 = await bot();
  ok(b1.brain && b1.v > 20, `piloto automatico: ${(b1.p - b0.p).toFixed(0)} u em ${(b1.t - b0.t).toFixed(1)} s de corrida ${JSON.stringify(b1)}`);
  await host.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', bubbles: true })); });

  // ---- reiniciar: estrutura e poste de pe, pontos e estilo zerados, mesma musica do inicio
  const before = await host.evaluate((me) => {
    const g = window.__rw.game, c = g.carById(me); c.bar = 2; g.points.set(me, 7);
    for (const s of g.big.sites) g.big.arm(s, g, -1);
    for (const p of g.track.scenery.props.slice(0, 40)) p.dead = true;
    window.__oldGame = g; window.__cur = window.__audio.cur;
    return { sites: g.big.sites.length, cur: String(window.__cur) };
  }, id);
  await sleep(6000);
  const down = await host.evaluate(() => window.__rw.game.big.sites.map((s) => s.state).join());
  await host.evaluate(() => window.__restart());
  await host.waitForFunction(() => window.__rw.game !== window.__oldGame && window.__rw.game?.track, { timeout: 40000 });
  const now = await host.evaluate((me) => { const g = window.__rw.game, c = g.carById(me); return { sites: g.big.sites.map((s) => s.state).join(), dead: g.track.scenery.props.filter((p) => p.dead).length, bar: c.bar || 0, pts: g.points.get(me), same: window.__audio.cur === window.__cur, track: g.track.def.id }; }, id);
  console.log('  antes', JSON.stringify(before), down, '| depois', JSON.stringify(now));
  ok(now.sites.split(',').every((s) => !s || s === 'ready') && !now.dead && !now.bar && now.track === track, 'reiniciar: mapa inteiro, poderes e estilo do zero');
  ok(now.same, 'reiniciar: a mesma musica');
  await host.waitForFunction(() => window.__rw.game?.state === 'RACING' && window.__rw.game.time > 1, { timeout: 60000 });
  await follow('depois de reiniciar');
} catch (e) {
  console.error(e); fail++;
} finally {
  await browser?.close(); await browser2?.close();
  app.close?.();
  console.log(fail ? `${fail} falha(s)` : 'tudo certo');
  process.exit(fail ? 1 : 0);
}
