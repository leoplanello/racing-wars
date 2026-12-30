// Servidor: resolucao de arquivos (traversal), paginas relativas ao prefixo, redirects e limite de salas.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { start, resolveFile } from '../server/app.js';
import { wsUrl } from '../shared/wsurl.js';

test('resolveFile bloqueia path traversal', () => {
  assert.equal(resolveFile('/../package.json'), null);
  assert.equal(resolveFile('/sim/../../x'), null);
  assert.ok(resolveFile('/sim/car.js').endsWith('car.js'));
});

test('wsUrl funciona na raiz e sob prefixo', () => {
  assert.equal(wsUrl('https://a.com/'), 'wss://a.com/ws');
  assert.equal(wsUrl('https://a.com/racing-wars/'), 'wss://a.com/racing-wars/ws');
  assert.equal(wsUrl('https://a.com/racing-wars/pad/?room=ABCD'), 'wss://a.com/racing-wars/ws');
  assert.equal(wsUrl('http://localhost:3000/pad/'), 'ws://localhost:3000/ws');
  assert.equal(wsUrl('http://x/', 'wss://relay/ws'), 'wss://relay/ws');
});

test('paginas saem com caminhos relativos e redirect de /pad', async () => {
  const app = await start(0);
  try {
    const base = `http://127.0.0.1:${app.port}`;
    const host = await (await fetch(base + '/')).text();
    assert.ok(host.includes('/host/host.css"') && host.includes('importmap') && !host.includes('src="/host'));
    const pad = await (await fetch(base + '/pad/')).text();
    assert.match(pad, /src="\.\.\/_v\/[^/]+\/pad\/pad\.js"/);
    const r = await fetch(base + '/pad', { redirect: 'manual' });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), 'pad/');
  } finally {
    await app.close();
  }
});

test('hosts alem do limite por IP recebem busy', async () => {
  const app = await start(0);
  const socks = [];
  try {
    const reasons = [];
    for (let i = 0; i < 12; i++) {
      const ws = new WebSocket(`ws://127.0.0.1:${app.port}/ws`);
      socks.push(ws);
      await new Promise((r) => ws.on('open', r));
      const msg = new Promise((r) => ws.once('message', (d) => r(JSON.parse(d.toString()))));
      ws.send(JSON.stringify({ t: 'host' }));
      reasons.push((await msg).t === 'room' ? 'room' : 'busy');
    }
    assert.equal(reasons.filter((x) => x === 'room').length, 10);
    assert.equal(reasons.filter((x) => x === 'busy').length, 2);
  } finally {
    for (const w of socks) w.terminate();
    await app.close();
  }
});

test('perfil: avatar validado, repassado ao host e mantido na reconexao do host', async () => {
  const app = await start(0);
  const url = `ws://127.0.0.1:${app.port}/ws`;
  const socks = [];
  const open = async () => { const w = new WebSocket(url); socks.push(w); await new Promise((r) => w.on('open', r)); return w; };
  const wait = (w, pred) => new Promise((r) => w.on('message', (d, bin) => { if (bin) return; const m = JSON.parse(d.toString()); if (pred(m)) r(m); }));
  try {
    const host = await open();
    const room = wait(host, (m) => m.t === 'room');
    host.send(JSON.stringify({ t: 'host' }));
    const { code } = await room;
    const pad = await open();
    const joined = wait(pad, (m) => m.t === 'joined');
    pad.send(JSON.stringify({ t: 'join', room: code, clientId: 'p1', name: 'Ana', avatar: '<img onerror=x>' }));
    await joined;
    const photo = 'data:image/jpeg;base64,' + 'A'.repeat(100);
    let got = wait(host, (m) => m.t === 'from' && m.data.t === 'profile');
    pad.send(JSON.stringify({ t: 'profile', name: 'Bia', avatar: photo, paint: 12, body: 2 }));
    assert.deepEqual((await got).data, { t: 'profile', name: 'Bia', avatar: photo, paint: 12, body: 2 });
    for (const bad of ['data:image/svg+xml;base64,AAAA', 'data:image/png;base64,' + 'A'.repeat(13000), '<b>', 'javascript:x']) {
      got = wait(host, (m) => m.t === 'from' && m.data.t === 'profile');
      pad.send(JSON.stringify({ t: 'profile', name: 'Bia', avatar: bad }));
      assert.equal((await got).data.avatar, '', bad.slice(0, 30));
    }
    got = wait(host, (m) => m.t === 'from' && m.data.t === 'profile');
    pad.send(JSON.stringify({ t: 'profile', name: 'Bia', avatar: '🦊' }));
    assert.equal((await got).data.avatar, '🦊');
    host.close();
    const host2 = await open();
    const conn = wait(host2, (m) => m.t === 'connect');
    host2.send(JSON.stringify({ t: 'host', code }));
    const c = await conn;
    assert.equal(c.name, 'Bia');
    assert.equal(c.avatar, '🦊');
    assert.equal(c.paint, 12);
    assert.equal(c.body, 2);
  } finally {
    for (const w of socks) w.terminate();
    await app.close();
  }
});

test('arquivos versionados (_v/<ver>/) furam o cache a cada deploy', async () => {
  const app = await start(0);
  try {
    const base = `http://127.0.0.1:${app.port}`;
    const html = await (await fetch(base + '/')).text();
    const ver = html.match(/\.\/_v\/([^/]+)\/host\/main\.js/)?.[1];
    assert.ok(ver, 'script versionado');
    assert.ok(html.includes(`"/sim/":"./_v/${ver}/sim/"`) && html.includes(`href="./_v/${ver}/host/host.css"`));
    const js = await fetch(`${base}/_v/${ver}/host/main.js`);
    assert.equal(js.status, 200);
    assert.match(js.headers.get('cache-control'), /immutable/);
    assert.equal((await fetch(`${base}/host/main.js`)).headers.get('cache-control'), 'no-cache');
    const pad = await (await fetch(base + '/pad/')).text();
    assert.ok(pad.includes(`src="../_v/${ver}/pad/pad.js"`));
    const bad = await fetch(`${base}/_v/x/%2e%2e/%2e%2e/package.json`);
    assert.notEqual(bad.status, 200);
  } finally {
    await app.close();
  }
});

test('Leo Central: aviso de sala, entrada, saida, mapa e dispositivos; reconexao dentro do prazo nao avisa', async () => {
  const avisos = [];
  const app = await start(0, { notify: (e) => avisos.push(e), notifyDelay: 60, leaveGrace: 300 });
  const socks = [];
  const abrir = async (headers) => { const ws = new WebSocket(`ws://127.0.0.1:${app.port}/ws`, { headers }); socks.push(ws); await new Promise((r) => ws.on('open', r)); return ws; };
  const msg = (ws) => new Promise((r) => ws.once('message', (d) => r(JSON.parse(d.toString()))));
  try {
    const hostUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0';
    const liviaUa = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1';
    const leoUa = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) Chrome/130.0 Mobile';
    const host = await abrir({ 'user-agent': hostUa, 'cf-ipcountry': 'BR' });
    let m = msg(host); host.send(JSON.stringify({ t: 'host' }));
    const code = (await m).code;
    assert.deepEqual(avisos[0], { evento: 'sala_aberta', sala: code, pais: 'BR', ua: hostUa });

    const pad = await abrir({ 'cf-ipcountry': 'BR', 'user-agent': liviaUa });
    m = msg(pad); pad.send(JSON.stringify({ t: 'join', room: code, clientId: 'c1', name: '' })); await m;
    pad.send(JSON.stringify({ t: 'profile', name: 'Livia', avatar: '' }));
    await new Promise((r) => setTimeout(r, 150));
    assert.deepEqual(avisos[1], {
      evento: 'entrou', nome: 'Livia', sala: code, jogadores: 1, pais: 'BR', ua: liviaUa,
      lista: [{ nome: 'Livia', ua: liviaUa, pais: 'BR' }],
    });

    pad.terminate();
    const volta = await abrir({ 'cf-ipcountry': 'BR', 'user-agent': liviaUa });
    m = msg(volta); volta.send(JSON.stringify({ t: 'join', room: code, clientId: 'c1', name: 'Livia' })); await m;
    const outro = await abrir({ 'user-agent': leoUa, cookie: `x=1; dzp=${'b'.repeat(24)}` });
    m = msg(outro); outro.send(JSON.stringify({ t: 'join', room: code, clientId: 'c2', name: 'Leo' })); await m;
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(avisos[2].evento, 'entrou');
    assert.equal(avisos[2].nome, 'Leo');
    assert.equal(avisos[2].ua, leoUa);
    assert.equal(avisos[2].lista.length, 2);
    assert.deepEqual(avisos[2].visitors, ['b'.repeat(24)]); // cookie comum vai junto, para o cartão da pessoa

    // Telemetria de inicio e fim de mapa enviada pelo host
    host.send(JSON.stringify({ t: 'telemetry', data: { ev: 'race_start', mapa: 'Death Mountain', modo: 'Sobrevivência', bots: 2, kbd: false } }));
    host.send(JSON.stringify({ t: 'telemetry', data: { ev: 'race_end', mapa: 'Death Mountain', duracao: 142, motivo: 'fim', vencedor: 'Livia', bots: 2, kbd: false } }));
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(avisos[3].evento, 'mapa_inicio');
    assert.equal(avisos[3].mapa, 'Death Mountain');
    assert.equal(avisos[3].hostUa, hostUa);
    assert.equal(avisos[3].lista.length, 2);
    assert.equal(avisos[4].evento, 'mapa_fim');
    assert.equal(avisos[4].duracao, 142);
    assert.equal(avisos[4].vencedor, 'Livia');

    outro.terminate();
    await new Promise((r) => setTimeout(r, 450));
    const saida = avisos[5];
    assert.equal(avisos.length, 6); // Livia reconectou dentro do prazo: sem aviso de saida
    assert.equal(saida.evento, 'saiu');
    assert.equal(saida.nome, 'Leo');
    assert.equal(saida.ua, leoUa);
    assert.equal(saida.jogadores, 1);
    assert.ok(saida.minutos >= 0 && saida.minutos < 0.1);
    const denovo = await abrir({ 'user-agent': leoUa });
    m = msg(denovo); denovo.send(JSON.stringify({ t: 'join', room: code, clientId: 'c2', name: 'Leo' })); await m;
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(avisos[6].evento, 'entrou');
    assert.equal(avisos[6].nome, 'Leo');
  } finally {
    for (const w of socks) w.terminate();
    await app.close();
  }
});

test('Leo Central: sem URL ou segredo o aviso fica desligado; erro de rede nao derruba nada', async () => {
  const { createNotifier } = await import('../server/notify.js');
  let chamadas = 0;
  createNotifier({ url: '', secret: 'x', fetchFn: () => { chamadas++; } })({});
  createNotifier({ url: 'http://dash/hub/game/event', secret: '', fetchFn: () => { chamadas++; } })({});
  assert.equal(chamadas, 0);
  let pedido;
  createNotifier({ url: 'http://dash/hub/game/event', secret: 's', fetchFn: async (u, o) => { pedido = { u, o }; throw new Error('rede'); } })({ nome: 'A', sala: 'ABCD', jogadores: 1, pais: '' });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(pedido.o.headers.authorization, 'Bearer s');
  assert.deepEqual(JSON.parse(pedido.o.body), { jogo: 'racing-wars', evento: 'entrou', nome: 'A', sala: 'ABCD', jogadores: 1, pais: '' });
});
