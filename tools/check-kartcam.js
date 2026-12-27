// node tools/check-kartcam.js [pista]  -- camera de kart no celular: ligada a corrida toda, escura; clara e com borda vermelha so fora da pista (1.2.3)
// No Chrome headless, TV e celular em navegadores separados. O script segura o carro do piloto num lugar e confere o celular:
//  - pelotao na rota: camera ligada e escura, sem borda; muito atras (fora do quadro da TV) e atalho: clara, com borda (Plano 4.0)
//  - fora da pista: clareia e fica vermelha em <= 300 ms; de volta ao pelotao escurece em <= 1,2 s
//  - a camera nunca some durante a corrida. Depois: fotos com a garra, um arremesso em voo e uma segunda corrida no mesmo celular.
//  - contexto WebGL perdido no meio da corrida: a camera volta sozinha (antes so recarregando a pagina)
// Fotos em tmp/kartcam-<pista>-*.png. Env: CPU (lentidao do celular, padrao 3), PADQ=legacy (versao compativel: npm run legacy antes),
// VISIBLE=1 (TV e controle em janelas de verdade: a corrida em tempo real que o Plano 4.0 pede antes de publicar).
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
  const launch = () => puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: !process.env.VISIBLE, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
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
  await pad.goto(origin + '/pad/?room=' + code + (process.env.PADQ ? '&' + process.env.PADQ : ''));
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
    await host.waitForFunction(() => window.__rw.game?.state === 'RACING' && window.__rw.game.time > 4, { timeout: 90000 }) // PC carregado: a TV a 6 FPS anda devagar
      .catch(async (e) => { console.log('  host sem largar:', JSON.stringify(await host.evaluate(() => ({ fase: window.__rw.phase, st: window.__rw.game?.state, t: window.__rw.game?.time, pausa: window.__rw.paused })))); throw e; });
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
    H.put = (c, x, z, h) => { if (Math.hypot(c.x - x, c.z - z) > 25) { const T = window.__rw.game.track; c.near.br = null; T.nearest(x, z, -1, c.near); } c.x = x; c.z = z; c.h = h; c.vx = c.vz = c.vy = 0; c.speed = 0; c.stuckT = c.lostT = c.watchT = 0; c.watchP = c.progress; };
    H.hold = setInterval(() => {
      const g = window.__rw.game, c = g?.carById(me);
      if (!g || !c?.alive || !H.mode) return;
      const T = g.track, L = T.length, lead = g.cars.filter((o) => o !== c && o.alive).sort((a, b) => b.progress - a.progress)[0];
      const s = lead?.near ? lead.near.s : c.near.s, p = T.pointAt(((s - (H.mode === 'pack' ? 12 : 0)) % L + L) % L);
      const hd = Math.atan2(p.tz, p.tx);
      if (H.mode === 'pack') H.put(c, p.x, p.z, hd);
      else if (H.mode === 'behind') { const q = T.pointAt(((s - 260) % L + L) % L); H.put(c, q.x, q.z, Math.atan2(q.tz, q.tx)); }
      else if (H.mode === 'off') { let w = T.edgeAt(p.idx) + 16, o = p; if (T.def.id === 'europa') { o = { ...T.pointAt(H.offS ??= T.nearest(-110, -400, -1, T.newNear()).s) }; w = -T.edgeAt(o.idx) - 16; } H.put(c, o.x + o.nx * w, o.z + o.nz * w, Math.atan2(o.tz, o.tx)); } // Europa: no meio da praca (a borda da pista pode ser o rio)
      else if (H.mode === 'act') { H.put(c, H.act.x, H.act.z, H.act.h); c.progress = H.act.s; c.bar = 3; } // barra cheia antes da acao
      else if (H.mode === 'branch') { const b = T.branches.find((e) => !e.door && (!e.when || e.when([]))) || T.branches[0], q = T.branchPoint(b, 0.5); if (T.terrain && !b.deck) c.y = T.terrain.heightAt(q.x, q.z); H.put(c, q.x, q.z, Math.atan2(q.tz, q.tx)); }
    }, 30);
    // relogio de verdade sobre o ultimo quadro que a TV desenhou (o que ela mostra agora): quando o carro sumiu e quando
    // voltou (bem dentro, sem fora da pista nem atalho). A cada 16 ms, e nao so por quadro: com a TV lenta continua medindo.
    const frame = () => { requestAnimationFrame(frame); H.frames = (H.frames || 0) + 1; };
    requestAnimationFrame(frame);
    const tick = () => {
      const g = window.__rw.game, c = g?.carById(me);
      if (!g || !c?.alive || !H.mode) return;
      const pts = seen(c), flag = g.isOff(c);
      if (H.mode === 'pack') { if (!H.backAt && !flag) H.backAt = Date.now(); }
      else if (!H.goneAt && flag) H.goneAt = Date.now();
      if (H.mode === 'off' && !H.sentAt && window.__rw.devices.get(me)?.kart?.off) H.sentAt = Date.now(); // a TV decidiu avisar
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
  // o que o celular mostra agora (a pelicula ja assentada) e quando a borda vermelha mudou
  await pad.evaluate(() => {
    const L = (window.__off = { on: 0, out: 0, hid: 0 }), b = document.body;
    let was = b.classList.contains('offtrack');
    new MutationObserver(() => {
      const now = b.classList.contains('offtrack');
      if (now !== was) { was = now; L[now ? 'on' : 'out'] = Date.now(); }
      if (!b.classList.contains('v3d')) L.hid++;
    }).observe(b, { attributes: true, attributeFilter: ['class'] });
  });
  const look = () => pad.evaluate(() => ({
    cam: window.__v3d.shown && !document.getElementById('v3d').hidden,
    dim: Number(getComputedStyle(document.getElementById('v3dim')).opacity),
    red: getComputedStyle(document.body, '::after').borderTopWidth === '12px',
    cena: !!window.__v3d.view?.mirror && document.body.classList.contains('cine'),
  }));
  const hold = (m) => host.evaluate((m) => { const H = window.__kc; H.goneAt = H.backAt = 0; H.mode = m; }, m);
  const dark = async (mode) => {
    await hold(mode); await sleep(1800);
    const v = await look();
    if (v.red) console.log('  pelotao:', await host.evaluate(() => { const g = window.__rw.game, c = g.carById(window.__kc.me); return JSON.stringify({ x: c.x, z: c.z, y: c.y, chao: g.track.groundAt?.(c.x, c.z, c.near.idx)?.y, s: c.near.s, d: c.near.d, br: c.near.br?.name, off: c.offT, st: c.state, lider: g.cars.filter((o) => o !== c && o.alive).map((o) => [o.near.s, o.near.br?.name]) }); }));
    ok(v.cam && v.dim > 0.5 && !v.red, `${mode}: camera ligada e escura ${JSON.stringify(v)}`);
    await shot(mode);
  };
  const off = async () => {
    await hold('pack'); await sleep(1500);
    await hold('off'); await sleep(1200);
    const v = await look(), gone = await host.evaluate(() => window.__kc.goneAt), on = await pad.evaluate(() => window.__off.on);
    ok(v.cam && v.dim < 0.05 && v.red, `off: camera clara com borda vermelha ${JSON.stringify(v)}`);
    const sent = await host.evaluate(() => window.__kc.sentAt); // separa atraso da TV do atraso do celular
    ok(gone && on >= gone - 20 && on - gone <= 300, `off: avisou ${on - gone} ms depois de sair da pista (<= 300); a TV decidiu em ${sent - gone} ms`);
    await shot('off');
    await hold('pack'); await sleep(1800);
    const w = await look(), back = await host.evaluate(() => window.__kc.backAt), out = await pad.evaluate(() => window.__off.out);
    ok(w.cam && w.dim > 0.5 && !w.red && back && out - back <= 1200, `off: escureceu ${out - back} ms depois de voltar (<= 1200)`);
  };
  const f0 = await host.evaluate(() => window.__kc.frames || 0); await sleep(2000);
  console.log('  TV a ' + (((await host.evaluate(() => window.__kc.frames || 0)) - f0) / 2).toFixed(0) + ' FPS');
  const clear = async (mode) => {
    await hold(mode); await sleep(1500);
    const v = await look();
    ok(v.cam && v.dim < 0.05 && v.red, `${mode}: sumiu da TV, a camera fica clara, com borda vermelha ${JSON.stringify(v)}`);
    await shot(mode);
  };
  await dark('pack'); await clear('behind'); await off();
  if (await host.evaluate(() => window.__rw.game.track.branches.length > 0)) {
    await hold('branch'); await sleep(1500);
    const v = await look();
    if (v.red || v.dim > 0.05) console.log('  atalho:', await host.evaluate((me) => { const g = window.__rw.game, c = g.carById(me); return JSON.stringify({ x: c.x, z: c.z, y: c.y, d: c.near.d, off: c.offT, parado: c.shStop, protegido: g.onShortcut(c), st: c.state }); }, await host.evaluate(() => window.__kc.me)));
    ok(v.cam && v.dim < 0.05 && v.red, `branch: no atalho a camera fica clara, com borda vermelha ${JSON.stringify(v)}`);
    await shot('branch');
  }
  else console.log('  (pista sem atalho: caso do atalho pulado)');
  // ---- legenda da acao: barra cheia antes de uma acao grande, uma pequena e um explosivo; o botao mostra o nome curto
  const spots = await host.evaluate(() => {
    const g = window.__rw.game, T = g.track, out = [], nr = T.newNear();
    const at = (s, kind, name) => { const L = T.length, q = T.pointAt((((s - 40) % L) + L) % L); out.push({ kind, name, x: q.x, z: q.z, h: Math.atan2(q.tz, q.tx), s: (((s - 40) % L) + L) % L }); };
    const big = g.big.sites.find((t) => t.state === 'ready' && !t.far && !t.auto); if (big) at(big.sFrom, 'grande', big.name);
    const L = T.length, nearBig = (s) => g.big.sites.some((b) => !b.auto && (((b.sFrom - s + 40) % L) + L) % L <= 340); // a grande tem a vez no botao
    const tr = g.traps.sites?.find((t) => t.state === 'idle' && !g.traps.off(t) && !nearBig(t.s - 40)); if (tr) at(tr.s, 'pequena', tr.name);
    const p = T.scenery?.pumps?.find((p) => !p.lit && !p.burnt && !p.dead); if (p) { T.nearest(p.x, p.z, -1, nr); at(nr.s, 'explosivo', null); }
    return out;
  });
  for (const sp of spots) {
    // apaga o botao antes (senao a leitura pega a legenda da parada anterior)
    await host.evaluate(() => { const H = window.__kc; H.mode = 'pack'; window.__rw.game.carById(H.me).bar = 0; });
    await pad.waitForFunction(() => !document.getElementById('trapbtn').classList.contains('ready'), { timeout: 3000, polling: 50 }).catch(() => {});
    await host.evaluate((a) => { const H = window.__kc; H.act = a; H.mode = 'act'; }, sp);
    const hint = await pad.waitForFunction(() => document.getElementById('trapbtn').classList.contains('ready') && document.getElementById('traphint').textContent, { timeout: 4000, polling: 50 }).then((h) => h.jsonValue()).catch(() => '');
    const words = String(hint).trim().split(/\s+/).filter(Boolean).length;
    if (!hint) console.log(`  legenda ${sp.kind}: botao nao acendeu (alvo fora do alcance nesta pista)`);
    else ok(words >= 1 && words <= 3 && !/^(TOQUE!|DERRUBAR!)$/.test(hint) && (!sp.name || hint === sp.name.split(/\s+/).slice(0, 3).join(' ')), `legenda ${sp.kind}: "${hint}"${sp.name ? ' (' + sp.name + ')' : ''}`);
  }
  await host.evaluate(() => { const c = window.__rw.game.carById(window.__kc.me); c.bar = 0; });
  ok((await pad.evaluate(() => window.__off.hid)) === 0, 'a camera nao sumiu nenhuma vez durante a corrida');
  // ---- contexto WebGL perdido (tela bloqueada, troca de app, memoria): volta sozinha com tela nova e mais leve
  await hold('pack'); await sleep(800);
  await pad.evaluate(() => window.__v3d.view.renderer.getContext().getExtension('WEBGL_lose_context').loseContext());
  await pad.waitForFunction(() => window.__v3d.fails >= 1 && window.__v3d.view && window.__v3d.shown, { timeout: 8000 }).catch(() => {});
  const rec = await pad.evaluate(() => ({ fails: window.__v3d.fails, shown: window.__v3d.shown, failed: window.__v3d.failed, scale: window.__v3d.scale }));
  ok(rec.fails === 1 && rec.shown && !rec.failed, 'contexto perdido: a camera voltou sozinha ' + JSON.stringify(rec));
  // celular emulado lento: a tela nova compila os shaders antes do primeiro quadro (ate 8 s)
  await pad.waitForFunction(() => window.__v3d.view && window.__v3d.view.fps(1500) > 0 && performance.now() - window.__v3d.view.lastPacket < 1000, { timeout: 8000 }).catch(() => {});
  const nv = await pad.evaluate(() => ({ pacote: Math.round(performance.now() - window.__v3d.view.lastPacket), fps: Math.round(window.__v3d.view.fps(1500)), on: window.__v3d.on, fails: window.__v3d.fails, shown: window.__v3d.shown, perdido: window.__v3d.view.renderer.getContext().isContextLost(), canvas: document.getElementById('v3d') === window.__v3d.view.renderer.domElement, esc: document.getElementById('v3d').hidden }));
  ok(nv.pacote < 1000 && nv.fps > 0, 'contexto perdido: a camera nova desenha e recebe o estado ' + JSON.stringify(nv));
  await pad.evaluate(() => { window.__off.hid = 0; });

  // ---- garra: caixa e barril no teto, depois o arremesso em voo (fora da pista, para a camera estar na tela)
  await hold('off'); await sleep(600);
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
  const fly = await pad.waitForFunction(() => window.__v3d.view.mirror.game.items.throws.length, { timeout: 1000, polling: 20 }).then((h) => h.jsonValue()).catch(() => 0);
  ok(fly > 0, `arremesso em voo chegou ao celular (${fly})`);
  await shot('arremesso');

  // ---- morto: a camera continua escura atras da caveira, mesmo na cena de cinema (a acao grande que matou abre a cena)
  const site = await host.evaluate((me) => { const g = window.__rw.game, t = g.big.sites.findIndex((t) => t.state === 'ready' && !t.auto && !t.far); if (t >= 0) g.big.arm(g.big.sites[t], g, me); return t; }, id);
  if (site >= 0) await host.waitForFunction(() => !!window.__rw.cine, { timeout: 5000, polling: 30 }).catch(() => {});
  await host.evaluate((me) => { const g = window.__rw.game; clearInterval(window.__kc.hold); delete g.kill; delete g.explodeCar; const c = g.carById(me); if (c.alive) g.explodeCar(c, 'offroad'); }, id);
  // a TV rapida pode renascer o carro em menos de 1 s: olha assim que a caveira aparece
  await pad.waitForFunction(() => !document.getElementById('skull').hidden && !document.body.classList.contains('offtrack'), { timeout: 3000, polling: 30 }).catch(() => {});
  await sleep(500); // a pelicula escura assenta (transicao de opacidade)
  const dead = await look();
  dead.cenaTV = await host.evaluate(() => !!window.__rw.cine); // a acao grande que matou abre a cena de cinema
  if (site >= 0 && !dead.cenaTV) console.log('  (a cena de cinema acabou antes da foto do morto)');
  ok(dead.cam && dead.dim > 0.5 && !dead.red && await pad.evaluate(() => !document.getElementById('skull').hidden), 'morto: camera escura atras da caveira ' + JSON.stringify(dead));
  await pad.screenshot({ path: `tmp/kartcam-${track}-morto.png` });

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
