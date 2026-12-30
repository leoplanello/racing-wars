// Servidor: arquivos estaticos + relay WebSocket entre host (tela) e celulares (controles).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { renderPage } from '../tools/page.js';
import { createNotifier } from './notify.js';
import { MAX_PLAYERS, ROOM_CODE_LEN, ROOM_ALPHABET, PAD_INPUT, HOST_INPUT, cleanPaint, cleanBody, cleanAvatar } from '../shared/protocol.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.vtt': 'text/vtt; charset=utf-8',
};
const GZIP_EXT = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.vtt']);
const RESERVE_MS = 5 * 60 * 1000;
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 200;
const WINDOW_MS = 60 * 1000;
const MAX_HOSTS_PER_WINDOW = 10; // salas novas por IP por minuto
const MAX_MISSES_PER_WINDOW = 30; // codigos inexistentes por IP por minuto (anti-chute)

// Paginas HTML sao reescritas para caminhos relativos: o jogo roda na raiz e atras de um proxy com prefixo (/racing-wars/).
const PAGES = { '/': ['host', './'], '/host/index.html': ['host', '../'], '/pad/': ['pad', '../'], '/editor/': ['editor', '../'] };
const REDIRECTS = { '/pad': 'pad/', '/editor': 'editor/' };
const pageCache = new Map();
const VER = Date.now().toString(36); // muda a cada deploy/restart: URLs novas para JS/CSS
function renderFor(p) {
  const [dir, prefix] = PAGES[p];
  if (!pageCache.has(p)) pageCache.set(p, renderPage(fs.readFileSync(path.join(ROOT, 'public', dir, 'index.html'), 'utf8'), prefix, undefined, VER));
  return pageCache.get(p);
}

/** Contador por IP em janela fixa (limpo pelo timer do servidor). */
class Limiter {
  constructor() { this.m = new Map(); }
  hit(ip, max) {
    const now = Date.now();
    let e = this.m.get(ip);
    if (!e || now - e.t > WINDOW_MS) { e = { t: now, n: 0 }; this.m.set(ip, e); }
    return ++e.n <= max;
  }
  sweep() { const now = Date.now(); for (const [k, e] of this.m) if (now - e.t > WINDOW_MS) this.m.delete(k); }
}
/** IP do cliente (atras do Traefik/Cloudflare). So serve para limitar abuso. */
function clientIp(req) {
  const h = req.headers;
  return String(h['cf-connecting-ip'] || String(h['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '');
}

export function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list || []) {
      if (ni.family === 'IPv4' && !ni.internal) out.push(ni.address);
    }
  }
  const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : ip.startsWith('172.') ? 2 : 3);
  return out.sort((a, b) => rank(a) - rank(b));
}

export function resolveFile(urlPath) {
  const p = decodeURIComponent(urlPath.split('?')[0]);
  let base;
  let rel;
  if (p.startsWith('/sim/') || p.startsWith('/shared/')) {
    base = ROOT;
    rel = p;
  } else if (p.startsWith('/vendor/three/')) {
    base = path.join(ROOT, 'node_modules', 'three', 'build');
    rel = p.slice('/vendor/three'.length);
  } else if (p.startsWith('/vendor/three-addons/')) {
    base = path.join(ROOT, 'node_modules', 'three', 'examples', 'jsm');
    rel = p.slice('/vendor/three-addons'.length);
  } else if (p === '/vendor/jsqr.js') {
    base = path.join(ROOT, 'node_modules', 'jsqr', 'dist');
    rel = '/jsQR.js';
  } else if (p === '/vendor/qrcode.mjs') {
    base = path.join(ROOT, 'node_modules', 'qrcode-generator', 'dist');
    rel = '/qrcode.mjs';
  } else {
    base = path.join(ROOT, 'public');
    rel = p;
  }
  const full = path.resolve(base, '.' + rel);
  if (full !== base && !full.startsWith(base + path.sep)) return null; // path traversal
  return full;
}

// Cookie comum dos sites leoplanello.com (dzp): deixa o Leo Central pôr sala e mapa no cartão de quem jogou.
const visitorOf = (req) => /(?:^|;\s*)dzp=([a-f0-9]{24})(?:;|$)/.exec(req.headers.cookie || '')?.[1] || '';

// Espera o nome chegar (o controle manda o perfil logo depois de entrar) antes de avisar o Leo Central.
const NOTIFY_DELAY_MS = 5000;
// Celular que cai e volta nesse prazo (tela bloqueada, Wi-Fi) nao gera aviso de saida.
const LEAVE_GRACE_MS = 90 * 1000;

export function start(port = 3000, opts = {}) {
  const quiet = !opts.logDrops; // so o servidor de verdade (index.js) registra as quedas; testes ficam calados
  const notify = opts.notify ?? createNotifier();
  const notifyDelay = opts.notifyDelay ?? NOTIFY_DELAY_MS;
  const leaveGrace = opts.leaveGrace ?? LEAVE_GRACE_MS;
  const conectados = (r) => { let n = 0; for (const x of r.devices.values()) if (x.ws) n++; return n; };
  const listaJogadores = (r, includeKbd = false) => {
    const out = [];
    for (const x of r.devices.values()) if (x.ws) out.push({ nome: x.name, ua: x.ua || '', pais: x.country || '' });
    if (includeKbd) out.push({ nome: 'Teclado (Host)', ua: r.hostUa || '', pais: r.hostCountry || '' });
    return out;
  };
  const com = (ids) => (ids.some(Boolean) ? { visitors: ids.filter(Boolean) } : {});
  const quemEsta = (r) => [r.hostVisitor, ...[...r.devices.values()].filter((x) => x.ws).map((x) => x.visitor)];
  function avisarEntrada(r, d, country) {
    d.desde = Date.now();
    d.saiu = false;
    const t = setTimeout(() => notify({
      evento: 'entrou',
      nome: d.name,
      sala: r.code,
      jogadores: Math.max(conectados(r), 1),
      pais: country,
      ua: d.ua || '',
      lista: listaJogadores(r),
      ...com([d.visitor]),
    }), notifyDelay);
    t.unref?.();
  }
  const rooms = new Map();
  const hostLimit = new Limiter();
  const missLimit = new Limiter();

  const server = http.createServer((req, res) => {
    const urlPath = req.url.split('?')[0];
    if (REDIRECTS[urlPath]) {
      res.writeHead(302, { location: REDIRECTS[urlPath] + (req.url.includes('?') ? '?' + req.url.split('?')[1] : '') }).end();
      return;
    }
    const pageKey = PAGES[urlPath] ? urlPath : urlPath === '/pad/index.html' ? '/pad/' : urlPath === '/editor/index.html' ? '/editor/' : null;
    if (pageKey) {
      res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-cache' });
      res.end(renderFor(pageKey));
      return;
    }
    if (urlPath === '/api/lan') {
      res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ips: lanAddresses(), port: server.address().port }));
      return;
    }
    // arquivos versionados (_v/<ver>/...): a URL muda a cada versao, entao podem ficar em cache para sempre
    const versioned = /^\/_v\/[^/]+\//.test(urlPath);
    let file;
    try {
      file = resolveFile(versioned ? req.url.replace(/^\/_v\/[^/]+/, '') : req.url);
    } catch {
      file = null;
    }
    if (!file) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Nao encontrado');
        return;
      }
      const headers = {
        'content-type': MIME[path.extname(file)] || 'application/octet-stream',
        'cache-control': versioned ? 'public, max-age=31536000, immutable' : 'no-cache',
        'accept-ranges': 'bytes',
      };
      // Range de um trecho so (o Safari do iOS exige para tocar <video>); multi-range ou malformado cai no 200 completo
      let status = 200;
      let from = 0;
      let to = st.size - 1;
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (m && (m[1] || m[2])) {
        if (m[1]) {
          from = Number(m[1]);
          if (m[2]) to = Math.min(Number(m[2]), st.size - 1);
        } else from = Math.max(0, st.size - Number(m[2]));
        if (from > to) {
          res.writeHead(416, { 'content-range': `bytes */${st.size}`, 'accept-ranges': 'bytes' }).end();
          return;
        }
        status = 206;
        headers['content-range'] = `bytes ${from}-${to}/${st.size}`;
      }
      const ext = path.extname(file);
      const canGzip = status === 200 && st.size > 512 && GZIP_EXT.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
      if (canGzip) {
        headers['content-encoding'] = 'gzip';
        headers['vary'] = 'accept-encoding';
        res.writeHead(200, headers);
        if (req.method === 'HEAD') return res.end();
        fs.createReadStream(file).on('error', () => res.destroy()).pipe(zlib.createGzip({ level: 6 })).pipe(res);
        return;
      }
      headers['content-length'] = st.size ? to - from + 1 : 0;
      res.writeHead(status, headers);
      if (!st.size || req.method === 'HEAD') return res.end();
      fs.createReadStream(file, { start: from, end: to }).on('error', () => res.destroy()).pipe(res);
    });
  });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024, perMessageDeflate: false });

  function newCode() {
    for (;;) {
      let c = '';
      for (let i = 0; i < ROOM_CODE_LEN; i++) c += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
      if (!rooms.has(c)) return c;
    }
  }
  const send = (ws, obj) => {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  };

  function pickMaster(room) {
    const cur = room.devices.get(room.masterId);
    if (cur && cur.ws) return;
    let next = null;
    for (const d of room.devices.values()) if (d.ws && (!next || d.joinedAt < next.joinedAt)) next = d;
    const prev = room.masterId;
    room.masterId = next ? next.id : -1;
    if (room.masterId !== prev) {
      send(room.host, { t: 'master', id: room.masterId });
      for (const d of room.devices.values()) if (d.ws) send(d.ws, { t: 'role', master: d.id === room.masterId });
    }
  }

  wss.on('connection', (ws, req) => {
    req.socket?.setNoDelay?.(true); // desliga Nagle: pacotes de 4/5 bytes de controle saem na hora
    const ip = clientIp(req);
    const country = /^[A-Z]{2}$/.test(String(req.headers['cf-ipcountry'] || '')) ? req.headers['cf-ipcountry'] : '';
    const ua = String(req.headers['user-agent'] || '').slice(0, 300);
    const visitor = visitorOf(req);
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));
    const since = Date.now();
    let room = null;
    let dev = null; // dispositivo (se for celular)
    let isHost = false;
    const relayPkt = Buffer.allocUnsafe(5);
    relayPkt[0] = HOST_INPUT;

    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        if (dev && room && data.length === 4 && data[0] === PAD_INPUT && room.host && room.host.readyState === 1) {
          relayPkt[1] = dev.id; relayPkt[2] = data[1]; relayPkt[3] = data[2]; relayPkt[4] = data[3];
          room.host.send(relayPkt, { binary: true });
        }
        return;
      }
      let m;
      try {
        m = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (!m || typeof m.t !== 'string') return;

      if (m.t === 'host' && !room) {
        let r = typeof m.code === 'string' ? rooms.get(m.code) : null;
        if (r && r.host && r.host.readyState === 1) r = null; // sala ja tem host vivo
        if (!r) {
          if (rooms.size >= MAX_ROOMS || !hostLimit.hit(ip, MAX_HOSTS_PER_WINDOW)) {
            send(ws, { t: 'err', reason: 'busy' });
            ws.close();
            return;
          }
          r = { code: m.code && !rooms.has(m.code) && /^[A-Z]{4}$/.test(m.code) ? m.code : newCode(), host: null, hostUa: ua, hostCountry: country, hostVisitor: visitor, openedAt: Date.now(), races: 0, activeRace: null, devices: new Map(), masterId: -1 };
          rooms.set(r.code, r);
          notify({ evento: 'sala_aberta', sala: r.code, pais: country, ua, ...com([visitor]) });
        }
        r.host = ws;
        r.hostUa = ua || r.hostUa;
        r.hostVisitor = visitor || r.hostVisitor;
        r.hostCountry = country || r.hostCountry;
        r.hostGone = 0;
        room = r;
        isHost = true;
        send(ws, { t: 'room', code: r.code });
        for (const d of r.devices.values()) {
          if (d.ws) send(ws, { t: 'connect', id: d.id, name: d.name, avatar: d.avatar, paint: d.paint, body: d.body, clientId: d.clientId });
        }
        pickMaster(r);
        send(ws, { t: 'master', id: r.masterId });
        return;
      }

      if (m.t === 'join' && !room) {
        const r = rooms.get(String(m.room || '').toUpperCase());
        if (!r) return send(ws, { t: 'err', reason: missLimit.hit(ip, MAX_MISSES_PER_WINDOW) ? 'noroom' : 'busy' });
        const clientId = String(m.clientId || '').slice(0, 40) || Math.random().toString(36).slice(2);
        const name = String(m.name || '').slice(0, 14);
        let d = null;
        for (const x of r.devices.values()) if (x.clientId === clientId) d = x;
        if (d) {
          if (d.ws && d.ws !== ws) d.ws.close(4000, 'replaced');
        } else {
          const used = new Set([...r.devices.keys()]);
          let id = -1;
          for (let i = 0; i < MAX_PLAYERS; i++) if (!used.has(i)) { id = i; break; }
          if (id < 0) {
            // sala "cheia" so por reservas de quem caiu: expulsa a mais antiga
            let old = null;
            for (const x of r.devices.values()) if (!x.ws && (!old || x.leftAt < old.leftAt)) old = x;
            if (!old) return send(ws, { t: 'err', reason: 'full' });
            id = old.id;
            r.devices.delete(id);
            send(r.host, { t: 'disconnect', id, gone: true });
          }
          d = { id, clientId, name, avatar: '', ws: null, ua, country, joinedAt: Date.now(), leftAt: 0, saiu: true };
          r.devices.set(id, d);
        }
        if (ua) d.ua = ua;
        if (visitor) d.visitor = visitor;
        if (country) d.country = country;
        if (name) d.name = name;
        d.paint = cleanPaint(m.paint);
        d.body = cleanBody(m.body);
        if (m.avatar !== undefined) d.avatar = cleanAvatar(m.avatar);
        clearTimeout(d.saida);
        // aviso so para quem entra de novo; reconexao dentro do prazo nao avisa
        if (d.saiu) avisarEntrada(r, d, country);
        d.ws = ws;
        room = r;
        dev = d;
        if (r.masterId < 0 || !r.devices.get(r.masterId)?.ws) r.masterId = -1;
        pickMaster(r);
        send(ws, { t: 'joined', id: d.id, master: d.id === r.masterId, room: r.code });
        // sala sem TV (fechada ha pouco ou recarregando): o celular sabe na hora que nao ha jogo, em vez de ficar em "Conectado!"
        if (!r.host || r.host.readyState !== 1) send(ws, { t: 'hostgone' });
        send(r.host, { t: 'connect', id: d.id, name: d.name, avatar: d.avatar, paint: d.paint, body: d.body, clientId: d.clientId });
        send(r.host, { t: 'master', id: r.masterId });
        return;
      }

      if (!room) return;
      if (isHost) {
        if (m.t === 'to') {
          const d = room.devices.get(m.id);
          if (d) send(d.ws, m.data);
        } else if (m.t === 'all') {
          for (const d of room.devices.values()) if (d.ws) send(d.ws, m.data);
        } else if (m.t === 'telemetry' && m.data && typeof m.data === 'object') {
          const d = m.data;
          if (d.ev === 'race_start') {
            room.activeRace = { mapa: String(d.mapa || '').slice(0, 48), startedAt: Date.now(), bots: Number(d.bots) || 0, kbd: !!d.kbd };
            notify({
              evento: 'mapa_inicio',
              sala: room.code,
              mapa: room.activeRace.mapa,
              modo: String(d.modo || '').slice(0, 24),
              bots: room.activeRace.bots,
              hostUa: room.hostUa || '',
              lista: listaJogadores(room, room.activeRace.kbd),
              ...com(quemEsta(room)),
            });
          } else if (d.ev === 'race_end') {
            room.races = (room.races || 0) + 1;
            const duracao = Number.isFinite(d.duracao) && d.duracao >= 0
              ? Math.round(d.duracao)
              : (room.activeRace ? Math.max(0, Math.round((Date.now() - room.activeRace.startedAt) / 1000)) : 0);
            const mapa = String(d.mapa || room.activeRace?.mapa || '').slice(0, 48);
            const kbd = d.kbd !== undefined ? !!d.kbd : !!room.activeRace?.kbd;
            room.activeRace = null;
            notify({
              evento: 'mapa_fim',
              sala: room.code,
              mapa,
              duracao,
              motivo: String(d.motivo || 'fim').slice(0, 16),
              vencedor: String(d.vencedor || '').slice(0, 24),
              bots: Number(d.bots) || 0,
              hostUa: room.hostUa || '',
              lista: listaJogadores(room, kbd),
              ...com(quemEsta(room)),
            });
          }
        }
      } else if (dev) {
        if (m.t === 'ping') return send(ws, { t: 'pong', ts: m.ts });
        // Plano 4.0: por que a camera de kart do celular caiu (docker service logs). Sem nome nem IP: sala, numero do celular e o motivo
        if (m.t === 'diag') {
          if (!quiet) console.log(JSON.stringify({ camera3d: String(m.what || '').slice(0, 20), sala: room.code, id: dev.id, motivo: String(m.why || '').slice(0, 160), tentativa: Math.min(99, m.n | 0), compat: !!m.legacy, nav: String(m.nav || '').slice(0, 40) }));
          return;
        }
        if (m.t === 'profile') {
          // guardado no servidor para sobreviver a reconexao do host; o host recebe a versao validada
          dev.name = String(m.name || '').slice(0, 14);
          dev.avatar = cleanAvatar(m.avatar);
          if (m.paint !== undefined) dev.paint = cleanPaint(m.paint);
          if (m.body !== undefined) dev.body = cleanBody(m.body);
          return send(room.host, { t: 'from', id: dev.id, data: { t: 'profile', name: dev.name, avatar: dev.avatar, paint: dev.paint, body: dev.body } });
        }
        send(room.host, { t: 'from', id: dev.id, data: m });
      }
    });

    ws.on('close', (code, why) => {
      if (!room) return;
      // 1.1.1: registro de cada queda (docker service logs): quem caiu, codigo (1006 = rede, 1001 = pagina saiu,
      // 1009 = mensagem grande, 4000 = trocado por outra conexao) e quanto tempo ficou conectado
      if (!quiet) console.log(JSON.stringify({ queda: isHost ? 'tela' : 'celular', sala: room.code, id: dev?.id, codigo: code, motivo: String(why || '').slice(0, 40), segundos: Math.round((Date.now() - since) / 1000), batimento: ws.isAlive }));
      if (isHost) {
        if (room.host === ws) {
          room.host = null;
          room.hostGone = Date.now();
          for (const d of room.devices.values()) send(d.ws, { t: 'hostgone' });
        }
      } else if (dev && dev.ws === ws) {
        dev.ws = null;
        dev.leftAt = Date.now();
        send(room.host, { t: 'disconnect', id: dev.id });
        pickMaster(room);
        const d = dev, r = room;
        clearTimeout(d.saida);
        d.saida = setTimeout(() => {
          if (d.ws || d.saiu) return;
          d.saiu = true;
          notify({
            evento: 'saiu',
            nome: d.name,
            sala: r.code,
            jogadores: conectados(r),
            minutos: (d.leftAt - d.desde) / 60000,
            ua: d.ua || '',
            pais: d.country || '',
            lista: listaJogadores(r),
            ...com([d.visitor]),
          });
        }, leaveGrace);
        d.saida.unref?.();
      }
    });
    ws.on('error', () => {});
  });

  const timer = setInterval(() => {
    const now = Date.now();
    hostLimit.sweep();
    missLimit.sweep();
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
    for (const [code, r] of rooms) {
      for (const [id, d] of r.devices) {
        if (!d.ws && now - d.leftAt > RESERVE_MS) {
          r.devices.delete(id);
          send(r.host, { t: 'disconnect', id, gone: true });
        }
      }
      if (!r.host && r.hostGone && now - r.hostGone > 10 * 60 * 1000) {
        if (r.activeRace) {
          r.races = (r.races || 0) + 1;
          notify({
            evento: 'mapa_fim',
            sala: r.code,
            mapa: r.activeRace.mapa,
            duracao: Math.max(0, Math.round((r.hostGone - r.activeRace.startedAt) / 1000)),
            motivo: 'saiu',
            vencedor: '',
            bots: r.activeRace.bots,
            hostUa: r.hostUa || '',
            lista: listaJogadores(r, r.activeRace.kbd),
            ...com(quemEsta(r)),
          });
          r.activeRace = null;
        }
        notify({ evento: 'sala_fechada', sala: r.code, ua: r.hostUa || '', minutos: (r.hostGone - r.openedAt) / 60000, partidas: r.races || 0, ...com([r.hostVisitor]) });
        // a sala acabou: quem ainda estiver preso nela volta para a tela de entrar
        for (const d of r.devices.values()) send(d.ws, { t: 'err', reason: 'noroom' });
        rooms.delete(code);
      }
    }
  }, 15000);
  timer.unref();

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => {
      resolve({
        server,
        rooms,
        port: server.address().port,
        close: () => {
          clearInterval(timer);
          for (const ws of wss.clients) ws.terminate();
          return new Promise((r) => server.close(() => r()));
        },
      });
    });
  });
}
