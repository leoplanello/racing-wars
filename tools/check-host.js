// node tools/check-host.js  -- verificacoes do host no Chrome headless:
//  1) som da onda (Water Hill) so toca quando a onda aparece na camera
//  2) DETAIL (setores de detalhe) nao acumula ao trocar de pista
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';

const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser, fail = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALHA ') + msg); if (!c) fail++; };
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const origin = 'http://127.0.0.1:' + app.port;
  async function open(track) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
    page.on('pageerror', (e) => { console.error(e); fail++; });
    await page.goto(origin + '/?track=' + track + '&q=ultra');
    await page.waitForFunction(() => window.__rw && window.__start);
    return page;
  }
  // ---- 1) som da onda
  for (const [frac, expectSound] of [[0.3, true], [0.86, false]]) {
    const page = await open('water');
    const r = await page.evaluate(async (frac) => {
      const { GameAudio } = await import('/host/audio.js?v=2');
      const plays = [];
      const orig = GameAudio.prototype.play;
      GameAudio.prototype.play = function (name, ...a) { if (/^wave/.test(name)) plays.push(name); return orig.call(this, name, ...a); };
      const state = window.__rw;
      for (let color = 0; color < 6; color++) state.bots.set(color, { color });
      await window.__start();
      const game = state.game;
      game.startRound(game.track.length * frac);
      game.timer = 1;
      const frame = () => new Promise(requestAnimationFrame);
      while (game.state === 'COUNTDOWN') await frame();
      const waves = game.hazards.list.filter((h) => h.kind === 'wave');
      const last = waves.map((h) => h.phase);
      let transitions = 0, minDist = 1e9;
      const t0 = performance.now();
      while (performance.now() - t0 < 14000) {
        await frame();
        waves.forEach((h, i) => { if (h.phase !== last[i]) { if (h.phase !== 'idle') transitions++; last[i] = h.phase; } });
        for (const h of waves) minDist = Math.min(minDist, Math.hypot(window.__sc.camera.position.x - h.x, window.__sc.camera.position.z - h.z));
      }
      return { plays, transitions, minDist: Math.round(minDist) };
    }, frac);
    console.log('  onda, largada em', frac, r);
    ok(r.transitions > 0, 'onda mudou de fase durante o teste (' + frac + ')');
    ok(expectSound ? r.plays.length > 0 : r.plays.length === 0, expectSound ? 'com a onda na tela o som tocou' : 'com a onda fora da tela, nenhum som de onda');
    await page.close();
  }
  // ---- 2) DETAIL nao acumula
  {
    const page = await open('farm');
    const sizes = await page.evaluate(async () => {
      const { DETAIL } = await import('/host/render/tiles.js');
      const state = window.__rw, out = [];
      for (let color = 0; color < 4; color++) state.bots.set(color, { color });
      const frame = () => new Promise(requestAnimationFrame);
      const ids = window.__tracks.map((t) => t.id);
      for (const id of ['farm', 'ice', 'farm', 'ice', 'farm']) {
        state.trackIdx = ids.indexOf(id);
        await window.__start();
        state.camMode = 'split';
        for (let i = 0; i < 20; i++) await frame();
        out.push(id + ':' + DETAIL.size);
      }
      return out;
    });
    console.log('  DETAIL por troca:', sizes.join(' '));
    const n = sizes.map((s) => +s.split(':')[1]);
    ok(n[2] <= n[0] + 2 && n[4] <= n[0] + 2, 'DETAIL nao cresce ao voltar para a mesma pista');
  }
  // ---- 3) botao de pausa do Master no celular, por toque (TouchEvent, o caminho real de um telefone)
  {
    const host = await open('farm');
    await host.waitForFunction(() => window.__rw.code, { timeout: 20000 });
    const code = await host.evaluate(() => window.__rw.code);
    const pad = await browser.newPage();
    await pad.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
    pad.on('pageerror', (e) => { console.error(e); fail++; });
    await pad.evaluateOnNewDocument(() => { try { localStorage.setItem('rw-name', 'Teste'); } catch {} });
    await pad.goto(origin + '/pad/?room=' + code);
    await new Promise((r) => setTimeout(r, 3000)); // o celular entra na sala
    await host.evaluate(async () => { await window.__start(); });
    await pad.waitForFunction(() => !document.getElementById('pausebtn').hidden, { timeout: 15000 });
    await host.waitForFunction(() => window.__rw.game?.state === 'RACING' || window.__rw.game?.state === 'COUNTDOWN');
    ok(!(await host.evaluate(() => window.__rw.paused)), 'jogo rodando antes do toque');
    await pad.evaluate(() => {
      const b = document.getElementById('pausebtn'), r = b.getBoundingClientRect();
      const t = new Touch({ identifier: 7, target: b, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 });
      b.dispatchEvent(new TouchEvent('touchstart', { touches: [t], targetTouches: [t], changedTouches: [t], bubbles: true, cancelable: true }));
      b.dispatchEvent(new TouchEvent('touchend', { touches: [], targetTouches: [], changedTouches: [t], bubbles: true, cancelable: true }));
    });
    await host.waitForFunction(() => window.__rw.paused, { timeout: 5000 }).catch(() => {});
    ok(await host.evaluate(() => window.__rw.paused), 'toque no PAUSAR do celular pausa o jogo');
    await pad.close(); await host.close();
  }
} finally {
  await browser?.close();
  await app.close();
}
process.exit(fail ? 1 : 0);
