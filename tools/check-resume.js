// node tools/check-resume.js -- como o controle abre e volta a uma sala (Chrome headless + TV falsa por WebSocket):
// 1) icone da tela inicial com uma sala salva que ja fechou -> tela de entrar em ate 2 s, sem tentar entrar;
// 2) link de um QR novo (?room=) -> entra na sala e tira o ?room= do endereco;
// 3) queda curta no meio da partida -> reconecta sozinho com o mesmo jogador;
// 4) recarregou a aba e a TV ja tinha saido -> tela de entrar no prazo (8 s);
// 5) servidor que nunca responde -> tela de entrar no prazo.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import { start } from '../server/app.js';

const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const app = await start(0);
const base = `http://127.0.0.1:${app.port}/pad/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** TV falsa: cria a sala e responde a cada celular com um estado de lobby, como a tela de verdade faz. */
function fakeHost() {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${app.port}/ws`);
    const h = { ws, code: '', connects: [] };
    ws.on('open', () => ws.send(JSON.stringify({ t: 'host' })));
    ws.on('message', (d, bin) => {
      if (bin) return; // entrada dos celulares
      const m = JSON.parse(d.toString());
      if (m.t === 'room') { h.code = m.code; resolve(h); }
      if (m.t === 'connect') {
        h.connects.push({ id: m.id, clientId: m.clientId });
        ws.send(JSON.stringify({ t: 'to', id: m.id, data: { t: 'st', color: '#3a7bff', cname: 'Azul', name: 'Teste', master: true, mode: 'wait', title: 'Lobby teste' } }));
      }
    });
  });
}

/** Pagina do controle com o WebSocket vigiado (mode 'mute' = servidor que nunca responde). */
async function padPage(ctx, mode = '', session = null) {
  const page = await ctx.newPage();
  await page.setViewport({ width: 800, height: 380, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument((mode, session) => {
    if (session) sessionStorage.setItem('rw-room', session.replace('NOW', Date.now()));
    // segundo plano simulado: __setHidden(true/false) muda document.hidden e avisa a pagina
    Object.defineProperty(document, 'hidden', { get: () => !!window.__hidden, configurable: true });
    Object.defineProperty(document, 'visibilityState', { get: () => (window.__hidden ? 'hidden' : 'visible'), configurable: true });
    window.__setHidden = (h) => { window.__hidden = h; document.dispatchEvent(new Event('visibilitychange')); };
    const W = window.WebSocket;
    window.__ws = []; window.__sent = [];
    if (mode === 'mute') {
      window.WebSocket = class { constructor() { this.readyState = 0; window.__ws.push(this); } send() {} close() { this.readyState = 3; } };
      return;
    }
    window.WebSocket = class extends W {
      // __block = rede fora: a conexao nova falha (porta fechada)
      constructor(url, ...a) { super(window.__block ? 'ws://127.0.0.1:9/ws' : url, ...a); window.__ws.push(this); }
      send(d) { window.__sent.push(String(d)); super.send(d); }
    };
  }, mode, session);
  page.on('pageerror', (e) => console.log('ERRO', e.message));
  return page;
}
const ui = (page) => page.evaluate(() => ({
  join: !document.getElementById('join').hidden, pad: !document.getElementById('pad').hidden,
  msg: document.getElementById('msg').textContent, err: document.getElementById('err').textContent,
  joins: window.__sent.filter((s) => s.includes('"t":"join"')).length, url: location.href,
}));
async function until(page, fn, ms) {
  try { await page.waitForFunction(fn, { timeout: ms, polling: 50 }); return true; } catch { return false; }
}
const onJoinScreen = () => !document.getElementById('join').hidden && document.getElementById('pad').hidden;
const inLobby = () => !document.getElementById('pad').hidden && /Lobby teste/.test(document.getElementById('msg').textContent);

let fail = 0, browser;
const report = (ok, name, info) => { console.log(ok ? 'OK  ' : 'FALHA', name, info ? JSON.stringify(info) : ''); if (!ok) fail++; };
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const ctx = await browser.createBrowserContext(); // localStorage compartilhado entre as abas, como no celular

  // 2) QR novo: entra e limpa o endereco
  const h1 = await fakeHost();
  const p2 = await padPage(ctx);
  await p2.goto(`${base}?room=${h1.code}`);
  const ok2 = await until(p2, inLobby, 5000);
  const u2 = await ui(p2);
  report(ok2 && !/room=/.test(u2.url), 'QR novo entra na sala', { sala: h1.code, url: u2.url.replace(base, '/pad/') });

  // 3) queda curta no meio da partida: derruba o socket e espera voltar sozinho com o mesmo jogador
  const before = h1.connects.length;
  await p2.evaluate(() => window.__ws.at(-1).close());
  const ok3 = await until(p2, () => window.__ws.length >= 2 && window.__ws.at(-1).readyState === 1, 6000)
    && await until(p2, inLobby, 4000);
  await sleep(300);
  const c = h1.connects;
  const same = c.length > before && c.at(-1).id === c[0].id && c.at(-1).clientId === c[0].clientId;
  report(ok3 && same, 'queda curta reconecta sozinho', { conexoes: c.length, ids: c.map((x) => x.id) });

  // 1) a TV fecha; o app e fechado e aberto pelo icone (aba nova, sem ?room=, com a chave rw-last das versoes antigas)
  await p2.close();
  h1.ws.close();
  await sleep(300);
  const p1 = await padPage(ctx);
  await p1.evaluateOnNewDocument((code) => localStorage.setItem('rw-last', code + '|' + Date.now()), h1.code);
  const t0 = Date.now();
  await p1.goto(base);
  const ok1 = await until(p1, onJoinScreen, 2000);
  const dt = Date.now() - t0;
  await sleep(1500); // e continua la, sem tentar entrar sozinho
  const u1 = await ui(p1);
  report(ok1 && u1.join && !u1.pad && u1.joins === 0, 'icone com sala fechada abre a tela de entrar', { ms: dt, tentativas: u1.joins, codigo: await p1.$eval('#code', (e) => e.value) });
  await p1.close();

  // 4) recarregou a aba logo depois da TV sair (sala ainda existe no servidor, sem TV)
  const h4 = await fakeHost();
  const p4 = await padPage(ctx);
  await p4.goto(`${base}?room=${h4.code}`);
  await until(p4, inLobby, 5000);
  h4.ws.close();
  await sleep(300);
  const t4 = Date.now();
  await p4.reload();
  const ok4 = await until(p4, onJoinScreen, 10000);
  const u4 = await ui(p4);
  report(ok4 && u4.joins === 1, 'recarregar com a TV fora volta a tela de entrar', { ms: Date.now() - t4, aviso: u4.err });
  await p4.close();

  // 5) servidor mudo: a aba tinha uma sala recente, mas nada responde
  const p5 = await padPage(ctx, 'mute', 'ZZZZ|NOW');
  const t5 = Date.now();
  await p5.goto(base);
  const ok5 = await until(p5, () => !document.getElementById('join').hidden && document.getElementById('err').textContent.length > 0, 10000);
  const u5 = await ui(p5);
  report(ok5 && u5.join && !u5.pad, 'servidor mudo volta a tela de entrar', { ms: Date.now() - t5, aviso: u5.err });
  await p5.close();

  // 6) sala que nao existe mais no servidor (codigo da aba): resposta noroom, tela de entrar na hora
  const p6 = await padPage(ctx, '', 'QQQQ|NOW');
  const t6 = Date.now();
  await p6.goto(base);
  await sleep(200);
  const ok6 = await until(p6, () => !document.getElementById('join').hidden && /não encontrada/.test(document.getElementById('err').textContent), 3000);
  report(ok6, 'sala inexistente volta a tela de entrar', { ms: Date.now() - t6 });
  await p6.close();

  // 7) app em segundo plano, a TV fecha, o app volta a frente (o icone so retoma a pagina) -> tela de entrar no prazo
  const h7 = await fakeHost();
  const p7 = await padPage(ctx);
  await p7.goto(`${base}?room=${h7.code}`);
  await until(p7, inLobby, 5000);
  await p7.evaluate(() => window.__setHidden(true));
  h7.ws.close();
  await sleep(1000);
  const t7 = Date.now();
  await p7.evaluate(() => window.__setHidden(false));
  const ok7 = await until(p7, onJoinScreen, 10000);
  report(ok7, 'volta do segundo plano com a TV fora abre a tela de entrar', { ms: Date.now() - t7 });
  await p7.close();

  // 8) em segundo plano a rede cai por mais que o prazo; volta a frente com a sala viva -> mesma sala, mesmo jogador
  const h8 = await fakeHost();
  const p8 = await padPage(ctx);
  await p8.goto(`${base}?room=${h8.code}`);
  await until(p8, inLobby, 5000);
  await p8.evaluate(() => { window.__setHidden(true); window.__block = true; window.__ws.at(-1).close(); });
  await sleep(9500);
  const hid8 = await ui(p8);
  await p8.evaluate(() => { window.__block = false; window.__setHidden(false); });
  const ok8 = await until(p8, () => window.__ws.at(-1).readyState === 1, 5000) && await until(p8, inLobby, 4000);
  const c8 = h8.connects;
  report(!hid8.join && ok8 && c8.length >= 2 && c8.at(-1).id === c8[0].id, 'rede fora em segundo plano volta a mesma sala', { ids: c8.map((x) => x.id) });

  // 9) a pagina e recarregada no meio de uma partida longa (carimbo antigo): o pong renova e a recarga volta a sala
  await p8.evaluate(() => sessionStorage.setItem('rw-room', sessionStorage.getItem('rw-room').split('|')[0] + '|' + (Date.now() - 300e3)));
  await sleep(2600); // um ping/pong (a cada 2 s)
  await p8.reload();
  const ok9 = await until(p8, inLobby, 5000);
  report(ok9, 'recarga no meio da partida volta a sala', { conexoes: h8.connects.length });
  await p8.close();
} finally {
  await browser?.close();
  app.close?.();
  process.exit(fail ? 1 : 0);
}
