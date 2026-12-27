// node tools/check-phone3d.js [pista]  -- camera de kart no celular, no Chrome headless:
//  1) celular emulado (CPU 3x mais lenta, densidade 2,6, paisagem) entra na sala; o host corre com bots
//  2) o celular liga a camera (canal direto aberto, estado chegando) e mede o FPS depois do teste de qualidade
//  3) o comando continua saindo a cada ~33 ms mesmo com o celular desenhando (o host recebe o volante)
//  4) foto do celular em tmp/phone3d-<pista>.png
//  5) 1.6.5 (use `desert`, a pista do tornado): 20 s de corrida sem a camera cair, 7 perdas de WebGL seguidas (volta sempre),
//     troca de pista na mesma sala (zera a contagem) e duas abas do mesmo celular (a antiga para, sem ficar trocando)
// Tudo emulado: a GPU e a deste computador. Celular de verdade so o Leonardo pode testar.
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
try {
  // TV e celular em navegadores separados: numa aba escondida a TV para (sem requestAnimationFrame) e fica na contagem
  const launch = () => puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  browser = await launch(); browser2 = await launch();
  const origin = 'http://127.0.0.1:' + app.port;
  const host = await browser.newPage();
  await host.setViewport({ width: 1280, height: 720 });
  host.on('pageerror', (e) => { console.error('host:', e.message); fail++; });
  await host.goto(origin + '/?track=' + track + '&q=high');
  await host.waitForFunction(() => window.__rw && window.__rw.code && window.__start, { timeout: 60000 });
  const code = await host.evaluate(() => window.__rw.code);

  const pad = await browser2.newPage();
  await pad.setViewport({ width: 915, height: 412, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
  pad.on('pageerror', (e) => { console.error('pad:', e.message); fail++; });
  pad.on('console', (m) => { if (/camera de kart/.test(m.text())) console.log('  [pad] ' + m.text()); });
  const cdp = await pad.target().createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU || 3) });
  await pad.evaluateOnNewDocument(() => { window.__rwRetryMs = [300, 300, 300, 300, 300, 300]; }); // esperas curtas so no teste
  await pad.goto(origin + '/pad/?3d&room=' + code);
  await host.waitForFunction(() => window.__rw.devices.size === 1, { timeout: 30000 });
  await pad.waitForFunction(() => /P2P/.test(document.getElementById('ping').textContent), { timeout: 30000 });
  ok(true, 'canal direto aberto');
  // bots para encher a pista e larga
  await host.evaluate(() => { for (let i = 0; i < 5; i++) window.__addBot?.(); });
  await host.evaluate(() => window.__start());
  await pad.waitForFunction(() => window.__v3d && window.__v3d.on, { timeout: 60000 }).catch(() => {});
  const on = await pad.evaluate(() => !!window.__v3d?.on);
  ok(on, 'camera de kart ligada no celular');
  // espera o teste de qualidade terminar (ou desligar)
  await pad.waitForFunction(() => !window.__v3d.on || window.__v3d.test === 2, { timeout: 30000 }).catch(() => {});
  await sleep(3000);
  const st = await pad.evaluate(() => ({ on: window.__v3d.on, scale: window.__v3d.scale, fps: window.__v3d.view ? window.__v3d.view.fps(2000) : 0, failed: window.__v3d.failed }));
  console.log('  celular:', JSON.stringify(st));
  ok(st.on && st.fps >= 30, 'camera >= 30 FPS no celular fraco emulado (' + st.fps.toFixed(1) + ' FPS, escala ' + st.scale + ')');
  // comando independente do desenho: o host recebe o volante novo em pouco tempo
  const id = await host.evaluate(() => [...window.__rw.devices.keys()][0]);
  const lat = [];
  for (const steer of [-1, 1, -1, 1]) {
    const t0 = Date.now();
    await pad.evaluate((s) => { window.__rwPad.steer = s; }, steer);
    await host.waitForFunction((i, s) => Math.abs((window.__rw.devices.get(i)?.steer ?? 0) - s) < 0.05, { timeout: 3000, polling: 20 }, id, steer).catch(() => {});
    lat.push(Date.now() - t0);
    if (lat[lat.length - 1] > 400) console.log('  sem volante:', JSON.stringify(await host.evaluate((i) => { const d = window.__rw.devices.get(i), c = window.__rw.game?.carById(i); return { steer: d?.steer, phase: window.__rw.phase, state: window.__rw.game?.state, alive: c?.alive }; }, id)), 'pad', JSON.stringify(await pad.evaluate(() => ({ steer: window.__rwPad.steer, mode: window.__rwPad.mode }))));
  }
  console.log('  latencia do volante (ms):', lat.join(', '));
  ok(lat.every((l) => l < 400), 'volante chega no host com a camera ligada');
  // o celular desenha o mesmo que a TV: caixas, minas, carcacas, arvores e fase dos perigos
  const why = await host.evaluate(() => ({ phase: window.__rw.phase, state: window.__rw.game?.state, t: window.__rw.game?.time, paused: window.__rw.paused }));
  console.log('  host antes:', JSON.stringify(why));
  await host.waitForFunction(() => window.__rw.game?.state === 'RACING' && window.__rw.game.time > 6, { timeout: 40000 }).catch(() => console.log('  (corrida nao andou 6 s)'));
  await new Promise((r) => setTimeout(r, 1500));
  const H = await host.evaluate(() => { const g = window.__rw.game; return { boxes: g.items.boxes.length, mines: g.items.mines.length, hulks: g.hulks.length, traps: (g.traps?.sites || []).map((t) => t.state).join(''), hz: (g.hazards?.list || []).map((h) => h.phase).join(','), t: g.time }; });
  const P = await pad.evaluate(() => { const m = window.__v3d.view?.mirror; if (!m?.game) return null; const g = m.game; return { boxes: g.items.boxes.length, mines: g.items.mines.length, hulks: g.hulks.length, traps: (m.traps?.sites || []).map((t) => t.state).join(''), hz: (m.hz?.list || []).map((h) => h.phase).join(','), t: m.hz?.lastT }; });
  console.log('  TV     :', JSON.stringify(H));
  console.log('  celular:', JSON.stringify(P));
  ok(P && P.boxes === H.boxes && P.mines === H.mines && P.hulks === H.hulks, 'poderes e carcacas iguais no celular');
  ok(P && P.traps === H.traps, 'arvores iguais no celular');
  ok(P && P.hz === H.hz, 'perigos na mesma fase no celular');
  fs.mkdirSync('tmp', { recursive: true });
  await pad.screenshot({ path: `tmp/phone3d-${track}.png` });
  await host.screenshot({ path: `tmp/tv-${track}.png` });
  console.log('  foto: tmp/phone3d-' + track + '.png');
  // acao grande (pistas com estruturas): a cena de cinema aparece no celular com a mesma demolicao
  const nBig = await host.evaluate(() => window.__rw.game.big?.sites.length || 0);
  if (nBig) {
    await host.evaluate(() => { const g = window.__rw.game; g.big.arm(g.big.sites[0], g, -1); });
    await pad.waitForFunction(() => { const v = window.__v3d.view; return v && v.cineOn; }, { timeout: 15000 }).catch(() => {});
    ok(await pad.evaluate(() => !!window.__v3d.view?.cineOn), 'cena da acao grande no celular');
    for (let k = 0; k < 3; k++) { await sleep(2500); await pad.screenshot({ path: `tmp/phone3d-${track}-big${k}.png` }); }
    const down = await pad.evaluate(() => window.__v3d.view?.bigState);
    console.log('  celular, estruturas:', JSON.stringify(down));
  }
  // ---- 5) a camera nunca desiste
  const v3 = () => pad.evaluate(() => ({ fails: window.__v3d.fails, failed: window.__v3d.failed, shown: window.__v3d.shown, on: window.__v3d.on, retry: !!window.__v3d.retryT, avisos: [...window.__v3d.warned] }));
  await host.evaluate(() => { const g = window.__rw.game; g.debug.noCut = true; });
  await sleep(20000);
  const r20 = await v3();
  ok(r20.fails === 0 && r20.shown, '20 s de corrida sem a camera cair ' + JSON.stringify(r20));
  for (let k = 1; k <= 7; k++) {
    await pad.waitForFunction(() => window.__v3d.view && window.__v3d.shown, { timeout: 20000 }).catch(() => {});
    await pad.evaluate(() => window.__v3d.view?.renderer.getContext().getExtension('WEBGL_lose_context')?.loseContext());
    await pad.waitForFunction((k) => window.__v3d.fails >= k && window.__v3d.view && window.__v3d.shown, { timeout: 20000 }, k).catch(() => {});
  }
  const r7 = await v3();
  ok(r7.fails === 7 && !r7.failed && r7.shown, '7 perdas de WebGL: a camera voltou todas as vezes ' + JSON.stringify(r7));
  await pad.waitForFunction(() => window.__v3d.view && window.__v3d.view.fps(1500) > 0 && performance.now() - window.__v3d.view.lastPacket < 1000, { timeout: 15000 }).catch(() => {});
  ok(await pad.evaluate(() => window.__v3d.view && window.__v3d.view.fps(1500) > 0), 'depois da 7a perda a camera desenha');
  // troca de pista na mesma sala (Death Mountain e depois o Rio, sem codigo novo): antes, a camera morta seguia morta
  const NEXT = process.env.NEXT || 'rio';
  const before = await pad.evaluate(() => window.__v3d.raceKey);
  await host.evaluate((n) => { const S = window.__rw; S.phase = 'lobby'; S.trackIdx = window.__trackIdx(n); window.__start(); }, NEXT);
  await pad.waitForFunction((b) => window.__v3d.raceKey && window.__v3d.raceKey !== b && window.__v3d.shown && window.__v3d.view?.fps(1500) > 0, { timeout: 90000 }, before).catch(() => {});
  const rt = await v3();
  ok(rt.fails === 0 && rt.shown && rt.on && (await pad.evaluate((b) => window.__v3d.raceKey !== b, before)), 'pista nova na mesma sala (' + NEXT + '): camera ligada e contagem zerada ' + JSON.stringify({ ...rt, pista: await pad.evaluate(() => window.__v3d.raceKey) }));
  // duas abas do mesmo celular (mesmo clientId): a antiga estaciona, sem trocar a vaga a cada 2 s
  const pad2 = await browser2.newPage();
  await pad2.setViewport({ width: 915, height: 412, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
  await pad2.goto(origin + '/pad/?room=' + code);
  await pad2.waitForFunction(() => window.__rwPad.joined, { timeout: 30000 }).catch(() => {});
  const ws2 = await pad2.evaluateHandle(() => window.__rwPad.ws);
  await sleep(8000);
  const tabs = { velha: await pad.evaluate(() => ({ parada: !!window.__rwPad.parked, ws: !!window.__rwPad.ws, txt: document.getElementById('msg').textContent })),
    nova: await pad2.evaluate((w) => ({ joined: window.__rwPad.joined, mesmaConexao: window.__rwPad.ws === w, aberta: window.__rwPad.ws?.readyState === 1 }), ws2),
    host: await host.evaluate(() => window.__rw.devices.size) };
  ok(tabs.velha.parada && !tabs.velha.ws && tabs.nova.joined && tabs.nova.mesmaConexao && tabs.nova.aberta && tabs.host === 1, 'duas abas: a antiga parou e a nova ficou 8 s sem troca ' + JSON.stringify(tabs));
  await pad.bringToFront(); await pad.mouse.click(400, 200); // toque na antiga: ela volta a ser o controle e a outra para
  await pad.waitForFunction(() => window.__rwPad.joined && window.__rwPad.ws?.readyState === 1 && !window.__rwPad.parked, { timeout: 15000 }).catch(() => {});
  await sleep(3000);
  ok(await pad.evaluate(() => window.__rwPad.ws?.readyState === 1 && !window.__rwPad.parked) && await pad2.evaluate(() => !!window.__rwPad.parked), 'toque na aba antiga: ela volta e a nova para');
} catch (e) {
  console.error(e); fail++;
} finally {
  await browser?.close(); await browser2?.close();
  app.close?.();
  console.log(fail ? `${fail} falha(s)` : 'tudo certo');
  process.exit(fail ? 1 : 0);
}
