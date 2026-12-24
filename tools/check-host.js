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
  // Sala cheia e classificação sem perder o último piloto ou os botões.
  {
    const page = await open('test');
    for (const [width, height] of [[1280, 720], [960, 540]]) {
      await page.setViewport({ width, height });
      const result = await page.evaluate(async () => {
        const { UI, qrSvg } = await import('/host/ui.js');
        const ui = new UI();
        const rows = Array.from({ length: 30 }, (_, color) => ({
          color, kind: 'phone', place: color + 1, name: 'Piloto Teste ' + color, points: 20, time: '02:34.5'
        }));
        const visible = (selector, count) => {
          const list = [...document.querySelectorAll(selector)];
          return list.length === count && list.every(el => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
          });
        };
        ui.lobby({ slots: rows, code: 'ABCD', bots: 0, difficulty: 'Normal', qr: qrSvg('ABCD'), padUrl: 'jogar.test' });
        const lobby = visible('.slot.on', 30) && visible('.go-lobby', 1);
        ui.raceResults({ race: rows, total: rows, trackName: 'Teste', last: false, round: 1, rounds: 3 });
        const race = visible('.tables tr', 60) && visible('#screen button', 2);
        ui.results(rows, 'Fim', 'points');
        return { lobby, race, final: visible('.table tr', 30) && visible('#screen button', 1) };
      });
      for (const [name, passed] of Object.entries(result)) ok(passed, `30 jogadores em ${width}x${height} (${name})`);
    }
    await page.close();
  }
  // Teste integrado do relay, host e HUD. Os controles entram em paralelo e
  // usam o ID entregue pelo servidor, independente da ordem de conexão.
  {
    const page = await open('test');
    await page.waitForFunction(() => window.__rw.code);
    await page.evaluate(async () => {
      const { encodeInput } = await import('/shared/protocol.js');
      window.testPads = Array.from({ length: 30 }, (_, i) => {
        const ws = new WebSocket('ws://' + location.host + '/ws');
        ws.onopen = () => ws.send(JSON.stringify({
          t: 'join', room: window.__rw.code, clientId: 'test-' + i, name: 'Piloto ' + i
        }));
        ws.onmessage = ({ data }) => {
          const m = JSON.parse(data);
          if (m.t === 'joined') ws.send(encodeInput((m.id + 1) / 32, 0, 1));
        };
        return ws;
      });
    });
    await page.waitForFunction(() => window.__rw.devices.size === 30 &&
      [...window.__rw.devices.values()].every(d => Math.abs(d.steer - (d.id + 1) / 32) < 0.005));
    await page.evaluate(() => window.__start());
    await page.waitForFunction(() => { const r = [...document.querySelectorAll('.card-p .rk')]; return r.length === 30 && r.every((e) => e.textContent.trim()); }); // os cartoes nascem vazios ate o primeiro quadro
    const result = await page.evaluate(() => {
      const ranks = [...document.querySelectorAll('.card-p .rk')].map(el => el.textContent);
      return { phones: window.__rw.game.cars.filter(c => !c.isBot).length, ranks: new Set(ranks).size, last: ranks.includes('30º') };
    });
    ok(result.phones === 30 && result.ranks === 30 && result.last, '30 controles com direção própria e placar até 30º');
    await page.close();
  }
  // ---- 1) som da onda
  for (const [frac, expectSound] of [[0.3, true], [0.86, false]]) {
    const page = await open('water');
    await page.keyboard.press('Enter');
    const r = await page.evaluate(async (frac) => {
      const { Motors, SampleVoices } = await import('/host/motors.js');
      let heard = false;
      for (const K of [Motors, SampleVoices]) { // motor antigo ou as gravacoes da 0.7.0
        const start = K.prototype.start;
        K.prototype.start = function (...args) { heard = true; return start.apply(this, args); };
      }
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
      // Fase previsível. A simulação pode andar mais devagar que o relógio no Chrome headless.
      for (const wave of waves) wave.offset = wave.period - wave.warn - wave.active - .25;
      const last = waves.map((h) => h.phase);
      let transitions = 0, minDist = 1e9;
      const t0 = performance.now();
      while (game.time < 8 && performance.now() - t0 < 60000) {
        await frame();
        waves.forEach((h, i) => { if (h.phase !== last[i]) { if (h.phase !== 'idle') transitions++; last[i] = h.phase; } });
        for (const h of waves) minDist = Math.min(minDist, Math.hypot(window.__sc.camera.position.x - h.x, window.__sc.camera.position.z - h.z));
      }
      return { plays, transitions, heard, minDist: Math.round(minDist) };
    }, frac);
    console.log('  onda, largada em', frac, r);
    ok(r.heard, 'motores ativos durante a corrida');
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
    await pad.setViewport({ width: 860, height: 412, isMobile: true, hasTouch: true });
    pad.on('pageerror', (e) => { console.error(e); fail++; });
    await pad.evaluateOnNewDocument(() => { try { localStorage.setItem('rw-name', 'Teste'); } catch {} });
    await pad.goto(origin + '/pad/?room=' + code);
    await new Promise((r) => setTimeout(r, 3000)); // o celular entra na sala
    await pad.tap('#editp');
    await pad.waitForSelector('#carpaint', { visible: true });
    await pad.select('#carpaint', '12');
    await pad.tap('#carbody [data-b="3"]');
    await pad.tap('#pdone');
    await host.waitForFunction(() => window.__rw.devices.get(0)?.paint === 12 && window.__rw.devices.get(0).body === 3, { timeout: 5000 });
    await host.evaluate(async () => { await window.__start({ skipIntro: false }); });
    ok(await host.evaluate(() => window.__rw.game.cars.some(c => c.id === 0 && c.paint === 12 && c.color === 0 && c.body === 3)), 'pintura e modelo do celular chegam ao carro e preservam a cor do piloto');
    await host.bringToFront();
    await pad.waitForFunction(() => document.getElementById('mok').textContent.includes('PULAR'), { polling: 100 });
    ok(await host.evaluate(() => window.__rw.phase === 'intro' && window.__rw.game.time === 0), 'Master recebe PULAR antes da largada');
    await pad.evaluate(() => document.getElementById('mok').click());
    await pad.waitForFunction(() => !document.getElementById('pausebtn').hidden, { polling: 100, timeout: 15000 });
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
