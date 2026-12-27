// node tools/check-intro.js [destino das capturas]
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { start } from '../server/app.js';
import { SHOT, SHOTS } from '../public/host/intro.js';

const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
let browser;
const errors = [], dir = process.argv[2];
if (dir) fs.mkdirSync(dir, {recursive:true});
try {
  browser = await puppeteer.launch({executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, protocolTimeout: 900000});
  const page = await browser.newPage();
  const origin = 'http://127.0.0.1:' + app.port;
  await page.setViewport({width: 800, height: 450});
  page.setDefaultTimeout(600000); // Rio, Europa e Fazenda levam mais de 30 s para montar no Chrome sem placa
  await page.setRequestInterception(true);
  page.on('request', r => {
    const url = new URL(r.url());
    if (/^https?:/.test(url.protocol) && url.origin !== origin) return r.respond({status:204});
    return r.continue();
  });
  page.on('pageerror', e => { if (!errors.length) console.error(e.stack); errors.push(e.message); });
  page.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('Failed to load')) console.warn(m.text().slice(0,220)); });
  await page.goto(origin + '/?q=ultra');
  await page.waitForFunction(() => window.__rw && window.__start);
  const ids = await page.evaluate(() => window.__tracks.filter(t => t.def && !t.group).map(t => t.id));
  for (const id of ['test','mountain','farm','ice','water','desert','rio','europa','fazenda']) assert.ok(ids.includes(id), id); // 4.0: toda pista do menu tem sobrevoo
  console.log('pistas', ids.join(' '));
  const key = k => page.keyboard.press(k);
  for (let i = 0; i < 3; i++) await key('Enter');
  await page.waitForFunction(() => window.__rw.phase === 'tracks');
  await key('Enter');
  await page.waitForSelector('#loader.track-loading', {visible:true});
  await key('Escape');
  await page.waitForFunction(() => window.__rw.phase === 'tracks' && document.querySelector('#loader').hidden);
  console.log('OK cancelar carregamento');
  for (const id of ids) {
    if (id === 'lab' || (process.env.ONLY && !process.env.ONLY.split(',').includes(id))) continue; // Campo de Provas: sem sobrevoo
    await page.evaluate(id => {
      window.__rw.trackIdx = window.__tracks.findIndex(t => t.id === id);
    },id);
    await key('Enter');
    await page.waitForFunction(() => window.__rw.phase === 'loading' && !document.querySelector('#loader').hidden);
    if (dir && id === 'test') await page.screenshot({path: dir + '/loader.png'});
    await page.waitForFunction(() => window.__rw.phase === 'intro');
    for (let i = 0; i < SHOTS[id].length; i++) {
      await page.waitForFunction(i => window.__rw.game.track.tourShot?.index === i && window.__rw.game.track.tourShot.t >= .38, {}, i);
      assert.equal(errors.length,0);
      const status = await page.evaluate(() => {
        const g = window.__rw.game;
        return [g.time, g.state, g.track.def.tour || g.track.def.id, !!window.__plane?.visible, document.querySelector('#loader').hidden];
      });
      assert.deepEqual(status,[0,'COUNTDOWN',id,id.startsWith('farm') && i === 0,true]);
      if (dir) await page.screenshot({path: dir + '/' + id + i + '.png'});
      await page.evaluate(shot => {
        const st = window.__rw;
        if (st.phase === 'intro') st.tick(shot * (1 - st.game.track.tourShot.t) + .04);
      }, SHOT);
    }
    await page.waitForFunction(() => window.__rw.phase === 'game' && window.__rw.game.state === 'COUNTDOWN');
    console.log('OK',id);
    await key('Escape'); // menu de pausa (1.1.3): para cima = sair
    await key('ArrowUp');
    await key('Enter');
    await page.waitForFunction(() => window.__rw.phase !== 'game');
    await page.evaluate(() => window.__goto('tracks'));
  }
  await key('Enter');
  await page.waitForSelector('.tour-skip');
  await page.click('.tour-skip');
  await page.waitForFunction(() => window.__rw.phase === 'game' && window.__rw.game.state === 'COUNTDOWN');
  assert.deepEqual(errors,[]);
  console.log('OK pular e largar');
} finally {
  await browser?.close();
  await app.close();
}
