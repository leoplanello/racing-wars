// node tools/check-music.js [pista=test]  -- musica no Chrome headless (1.2): no instante em que o VAI toca
// (audio.play('go')), onde a faixa sorteada esta contra o tempo forte que ela persegue. Cenarios: largada direta,
// largada com intro, intro pulada (OK), reinicio pelo menu de pausa, pausa de 2 s no meio da contagem, engasgo de
// 200 ms na contagem e reagrupamento. Limite: 30 ms. Precisa de public/host/music/ com o index.json analisado.
// A posicao vem do agendamento (start(when, offset) no relogio do AudioContext, exato na amostra); a diferenca entre
// grade e golpe real de cada faixa e medida a parte por tools/musica-check.js.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const track = process.argv[2] || 'test';
const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser, fail = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALHA ') + msg); if (!c) fail++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 960, height: 540 });
  page.on('pageerror', (e) => { console.error(e); fail++; });
  page.on('console', (m) => { if (/musica/.test(m.text())) console.log('  [page] ' + m.text()); });
  await page.goto(`http://127.0.0.1:${app.port}/?debug&q=low&track=${track}`);
  await page.waitForFunction(() => window.__rw && window.__start && window.__audio, { timeout: 60000 });
  await page.evaluate(async () => {
    const a = window.__audio;
    a.init();
    await a.ctx.resume();
    const { loopDiff } = await import('/host/audio.js');
    window.__gos = [];
    const play = a.play.bind(a);
    a.play = (name, arg) => {
      if (name === 'go') {
        const t = a.ctx.currentTime, m = a.track?.meta, pos = a.trackPos(t), target = a.cue?.target;
        window.__gos.push({ t, file: m?.file, sync: !!m?.sync, pos, target, go: m?.go, err: pos != null && target != null ? loopDiff(pos, target, m.loopStart, m.loopEnd) * 1000 : null, downbeat: m?.downbeats?.some((d) => Math.abs(d - target) < 1e-6), starts: a.cue?.fixT });
      }
      return play(name, arg);
    };
    window.__addBot(); window.__addBot();
  });
  const ctxState = await page.evaluate(() => window.__audio.ctx.state);
  ok(ctxState === 'running', `AudioContext ${ctxState}`);
  const tracks = await page.evaluate(() => window.__audio.tracks.length);
  ok(tracks > 0, `${tracks} faixas no index.json`);
  const waitGo = async (n, label) => {
    await page.waitForFunction((k) => window.__gos.length >= k, { timeout: 90000 }, n);
    const g = await page.evaluate((k) => window.__gos[k - 1], n);
    ok(g.sync && Math.abs(g.err) <= 30 && g.downbeat, `${label}: ${g.file}, VAI a ${g.err?.toFixed(1)} ms do tempo forte ${g.target?.toFixed(3)} s${g.target === g.go ? ' (o go da faixa)' : ''}`);
    return g;
  };
  const phase = () => page.evaluate(() => window.__rw.phase + ':' + window.__rw.game?.state);
  const untilCountdown = () => page.waitForFunction(() => window.__rw.phase === 'game' && window.__rw.game?.state === 'COUNTDOWN' && window.__rw.game.timer < 2.6, { timeout: 60000 });
  const press = async (key) => { await page.keyboard.press(key); await sleep(120); };
  // como no jogo (o lobby da tempo), a proxima faixa ja esta decodificada antes de cada largada
  const primed = () => page.evaluate(async () => { const a = window.__audio; a.preloadNext(); await a.next?.ready().catch(() => {}); });
  let n = 0;

  // 1) largada direta (sem intro)
  await primed();
  await page.evaluate(() => window.__start());
  await waitGo(++n, 'largada direta');
  // 2) largada com intro (12,8 s de voo + contagem)
  await primed();
  await page.evaluate(() => window.__start({ skipIntro: false }));
  await page.waitForFunction(() => window.__rw.phase === 'intro', { timeout: 60000 });
  await waitGo(++n, 'largada com intro');
  // 3) intro pulada no meio
  await primed();
  await page.evaluate(() => window.__start({ skipIntro: false }));
  await page.waitForFunction(() => window.__rw.phase === 'intro', { timeout: 60000 });
  await sleep(4000);
  await press('Enter');
  await waitGo(++n, 'intro pulada com OK');
  // 4) reinicio pelo menu de pausa (Esc, desce para "reiniciar corrida", OK)
  await primed();
  await sleep(1500);
  await press('Escape'); await press('ArrowDown'); await press('Enter');
  await waitGo(++n, 'reinicio pelo menu de pausa');
  // 5) pausa de 2 s no meio da contagem
  await primed();
  await page.evaluate(() => window.__start());
  await untilCountdown();
  await press('Escape'); await sleep(2000); await press('Escape');
  console.log('      (depois da pausa: ' + (await phase()) + ')');
  await waitGo(++n, 'pausa de 2 s na contagem');
  // 6) engasgo de 200 ms na contagem (o quadro trava; a simulacao atrasa)
  await primed();
  await page.evaluate(() => window.__start());
  await untilCountdown();
  await page.evaluate(() => { const t = performance.now(); while (performance.now() - t < 200); });
  await waitGo(++n, 'engasgo de 200 ms na contagem');
  // 7) reagrupamento no meio da corrida: nova contagem; o "1" mais perto cai no novo VAI
  await sleep(5000);
  await page.evaluate(() => window.__rw.game.regroup());
  await waitGo(++n, 'reagrupamento');
} catch (e) {
  console.error(e);
  fail++;
} finally {
  await browser?.close();
  app.close?.();
  console.log(fail ? `${fail} falha(s)` : 'tudo certo');
  process.exit(fail ? 1 : 0);
}
