// Controle do celular: direcao cega (metade esquerda) + item (metade direita).
import { encodeInput, BTN_FIRE, BTN_AWAY, BTN_REV, BTN_TRAP, cleanPaint, cleanBody, CARS, carSvg, COLORS, cleanAvatar, MAX_PLAYERS } from '/shared/protocol.js';
import { wsUrl } from '/shared/wsurl.js';
import { icon, avatarSvg, AVATARS } from '/shared/icons.js';
// icones SVG fixos da pagina (<span class="i" data-i="nome">): nada de emoji
for (const el of document.querySelectorAll('.i[data-i]')) el.innerHTML = icon(el.dataset.i);

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch {} return null; };

let paint = cleanPaint(Number(store('rw-paint') || -1));
let body = cleanBody(Number(store('rw-body') || -1));
const G3D = { view: null, loading: false, failed: false };
function garageSync() {
  const curBody = body ?? (S.id >= 0 ? S.id % CARS.length : 0);
  const hex = COLORS[paint ?? S.id]?.hex || '#e8202a';
  const colorName = COLORS[paint ?? S.id]?.name || '';
  if ($('garage-name')) $('garage-name').textContent = `${CARS[curBody].name}${colorName ? ' · ' + colorName : ''}`;
  if ($('garage-fb')) $('garage-fb').innerHTML = carSvg(curBody, hex);
  if (G3D.view) G3D.view.setCar(curBody, hex);
}
function openGarage() {
  garageSync();
  if (G3D.failed || LEGACY) {
    if ($('garage3d')) $('garage3d').hidden = true;
    if ($('garage-fb')) $('garage-fb').hidden = false;
    return;
  }
  if (G3D.view) { G3D.view.start(); garageSync(); return; }
  if (G3D.loading) return;
  G3D.loading = true;
  const src = '/pad/garage3d.js';
  import(src).then((mod) => {
    G3D.loading = false;
    if ($('prof').hidden) return;
    try {
      G3D.view = mod.createGaragePreview($('garage3d'));
      $('garage3d').hidden = false;
      $('garage-fb').hidden = true;
      garageSync();
      G3D.view.start();
    } catch {
      G3D.failed = true;
      $('garage3d').hidden = true;
      $('garage-fb').hidden = false;
    }
  }).catch(() => {
    G3D.loading = false;
    G3D.failed = true;
    if ($('garage3d')) $('garage3d').hidden = true;
    if ($('garage-fb')) $('garage-fb').hidden = false;
  });
}
function closeGarage() {
  if (G3D.view) {
    try { G3D.view.dispose(); } catch {}
    G3D.view = null;
    const old = $('garage3d');
    if (old) old.replaceWith(old.cloneNode(false));
  }
}
function previewPaint() {
  const curPaint = paint ?? (S.id >= 0 ? S.id : null);
  const hex = COLORS[curPaint]?.hex || document.body.style.backgroundColor || '#c9ced8';
  const cur = body ?? (S.id >= 0 ? S.id % CARS.length : -1);
  if ($('paintgrid')) {
    $('paintgrid').innerHTML = COLORS.map((c, i) => `<button type="button" data-p="${i}" title="${c.name}" aria-label="${c.name}" aria-checked="${i === curPaint}" class="${i === curPaint ? 'sel' : ''}" style="background:${c.hex}"></button>`).join('');
  }
  $('carbody').innerHTML = CARS.map((c, i) => `<button type="button" data-b="${i}" class="${i === cur ? 'sel' : ''}" aria-pressed="${i === cur}">${carSvg(i, hex)}${c.name}</button>`).join('');
  garageSync();
}
$('carbody').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  body = cleanBody(Number(b.dataset.b));
  store('rw-body', body);
  previewPaint();
  clearTimeout(profTimer);
  sendProfile();
});
$('paintgrid').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  paint = cleanPaint(Number(b.dataset.p));
  store('rw-paint', paint ?? '');
  if (COLORS[paint]) {
    document.body.style.background = COLORS[paint].hex;
    document.documentElement.style.setProperty('--bg', COLORS[paint].hex);
  }
  previewPaint();
  clearTimeout(profTimer);
  sendProfile();
});

let clientId = store('rw-cid');
if (!clientId) { clientId = Math.random().toString(36).slice(2) + Date.now().toString(36); store('rw-cid', clientId); }

const S = { ws: null, room: '', joined: false, mode: 'join', master: false, retry: 0, steer: 0, fire: false, seq: 0, rtt: 0, timer: 0, rev: false, live: false, dl: 0, rt: 0, pongAt: 0, iceOk: false, lastPktAt: 0, lastSentAt: 0, lastSteerB: 999, lastBtns: -1, ui: {} };
const buf = new Uint8Array(4);
let lastVibAt = 0;
function vibSafe(p) {
  if (!navigator.vibrate) return;
  const now = performance.now();
  if (now - lastVibAt < 80) return;
  lastVibAt = now;
  try { navigator.vibrate(p); } catch {}
}

// ------------------------------------------------------------------ rede
// Entrar ou voltar a uma sala tem prazo: sem estado da TV em RESUME_MS (sala fechada, TV fora, servidor mudo), volta a tela de entrar.
const RESUME_MS = 8000;
// Com o app em segundo plano o prazo nao expulsa: a volta a frente rearma (visibilitychange).
function arm() { clearTimeout(S.dl); S.dl = setTimeout(() => { S.dl = 0; if (!document.hidden) leave('Não deu para voltar à sala. Entre de novo.'); }, RESUME_MS); }
const saveRoom = () => { try { if (S.room) sessionStorage.setItem('rw-room', S.room + '|' + Date.now()); } catch {} };
function leave(msg) {
  clearTimeout(S.dl); clearTimeout(S.rt); S.dl = 0;
  S.room = ''; S.joined = false; S.live = false; S.parked = false;
  try { sessionStorage.removeItem('rw-room'); } catch {}
  if (S.ws) { S.ws.onclose = S.ws.onmessage = null; try { S.ws.close(); } catch {} S.ws = null; }
  try { S.pc?.close(); } catch {}
  S.pc = null; S.dc = null;
  if (V.view || V.on) view3dOff();
  showMode('join');
  $('pad').hidden = true; $('join').hidden = false;
  document.body.classList.remove('landscape', 'offtrack', 'cine', 'shortcut');
  document.body.style.background = ''; document.documentElement.style.removeProperty('--bg');
  $('err').textContent = msg || '';
}
function connect() {
  if (!S.room) return; // leave() cancelou; um reenvio atrasado nao pode entrar sem sala
  if (S.ws && S.ws.readyState <= 1) return; // ja conectando ou conectado (a volta a frente e o onclose podem chamar juntos)
  const cfg = window.RW || {};
  if (cfg.static && !cfg.relay) {
    $('err').textContent = 'Este site não tem servidor para os celulares. Rode o jogo localmente (npm start).';
    S.room = ''; clearTimeout(S.dl); S.dl = 0;
    return;
  }
  const ws = new WebSocket(wsUrl(document.baseURI, cfg.relay));
  S.ws = ws;
  ws.onopen = () => {
    S.retry = 0;
    ws.send(JSON.stringify({ t: 'join', room: S.room, clientId, name: store('rw-name') || '', avatar: store('rw-avatar') || '', paint, body }));
  };
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    switch (m.t) {
      case 'joined':
        S.joined = true; S.master = m.master; S.id = m.id;
        saveRoom(); // so a mesma aba volta sozinha (queda curta); o icone da tela inicial sempre abre a tela de entrar
        if (params.has('room')) { params.delete('room'); const q = params.toString(); history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); }
        $('join').hidden = true; $('pad').hidden = false;
        document.body.classList.add('landscape');
        showMode('wait', { title: 'Conectado!' });
        break;
      case 'err':
        leave(m.reason === 'noroom' ? 'Sala não encontrada. Confira o código.' : m.reason === 'busy' ? 'Muitas tentativas. Aguarde um instante.' : `Sala cheia (${MAX_PLAYERS} jogadores).`);
        break;
      case 'role': S.master = m.master; showPause(); break;
      case 'st': S.live = true; clearTimeout(S.dl); S.dl = 0; applyState(m); break;
      case 'vib': vibSafe(m.p); break;
      case 'style': // ganhou estilo: a mesma placa da TV sobe do botao especial (sem forced reflow)
        { const el = $('spop'); el.textContent = m.text; el.classList.remove('on'); requestAnimationFrame(() => el.classList.add('on')); }
        break;
      case 'cutWarn': // ficou para tras: volte ao quadro em N s
        { const w = $('cutwarn'); clearTimeout(w._t); w.hidden = !(m.left > 0); if (m.left > 0) { w.textContent = (m.off ? "VOLTE PARA A PISTA! " : "VOLTE PARA A TELA! ") + m.left; w._t = setTimeout(() => { w.hidden = true; }, 1300); } }
        break;
      case 'pong':
        S.pongAt = performance.now();
        if (S.live) saveRoom();
        S.rtt = Math.round(performance.now() - m.ts);
        $('ping').style.color = S.dc && S.iceOk ? '#4dff88' : S.rtt < 60 ? '#4dff88' : S.rtt < 140 ? '#ffd60a' : '#ff6b6b';
        $('ping').lastChild.textContent = S.dc && S.iceOk ? ' P2P' : ` servidor ${S.rtt}ms`;
        send({ t: 'rtt', ms: S.rtt });
        break;
      case 'rtc': onRtc(m); break;
      case 'vs': V.view?.push(Uint8Array.from(atob(m.b), (c) => c.charCodeAt(0)).buffer); break; // sem canal direto: o estado vem pelo servidor
      case 'w': V.view?.world(m); break;
      case 'hostgone': S.live = false; showMode('wait', { title: 'Tela principal desconectada', sub: 'Aguardando reconexão…' }); break;
    }
  };
  ws.onclose = (ev) => {
    if (!S.room) return;
    S.live = false;
    // 1.6.5: 4000 = o servidor deu a vaga a outra aba/app com o mesmo clientId. Reconectar aqui derrubava a outra, que
    // derrubava esta, a cada ~2 s (e a camera nunca firmava). Esta aba para e espera um toque para voltar a ser o controle.
    if (ev && ev.code === 4000 && ws === S.ws) { S.parked = true; S.ws = null; clearTimeout(S.dl); S.dl = 0; view3dOff(); showMode('wait', { title: 'Controle aberto em outra aba', sub: 'Toque aqui para usar este' }); return; }
    if (!S.dl) arm(); // o prazo conta da queda, nao de cada nova tentativa
    if (S.joined) showMode('wait', { title: 'Reconectando…' });
    S.rt = setTimeout(connect, Math.min(3000, 300 * ++S.retry));
  };
  ws.onerror = () => ws.close();
}
const send = (o) => { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(o)); };

// ------------------------------------------------------------------ estados
function applyState(m) {
  S.last = m;
  S.master = m.master;
  const u = S.ui;
  if (u.color !== m.color) {
    u.color = m.color;
    document.body.style.background = m.color;
    document.documentElement.style.setProperty('--bg', m.color);
  }
  if (u.name !== m.name) { u.name = m.name; $('who').textContent = m.name; }
  const ptsTxt = m.pts !== undefined && m.mode !== 'menu' && m.mode !== 'wait' && m.mode !== 'dead' ? `${m.pts} pts` : '';
  if (u.pts !== ptsTxt) { u.pts = ptsTxt; $('pts').textContent = ptsTxt; }
  if (m.mode === 'drive') {
    const entering = S.mode !== 'drive';
    if (entering) {
      $('drive').hidden = false; $('menu').hidden = true; $('msg').hidden = true; $('skull').hidden = true; $('editp').hidden = true; closeProfile();
    }
    const [label, id] = (m.item || '').split('|');
    if ($('ico').dataset.k !== (id || '')) { $('ico').dataset.k = id || ''; $('ico').innerHTML = id ? icon(id) : ''; }
    const lbl = label || '';
    if (u.itl !== lbl) { u.itl = lbl; $('itl').textContent = lbl; }
    const fhint = m.item ? 'TOQUE PARA USAR' : 'SEM PODER';
    if (u.fhint !== fhint) { u.fhint = fhint; $('firehint').textContent = fhint; }
    const op = m.item ? '1' : '0.6';
    if (u.op !== op) { u.op = op; $('act').style.opacity = op; }
    const nosty = !!m.nosty;
    if (u.nosty !== nosty) { u.nosty = nosty; document.body.classList.toggle('nosty', nosty); invalidateZones(); } // pista sem estilo: sem o botao do meio
    const trapOn = !!m.trap;
    const trapCat = m.trap === 'big' ? 'big' : m.trap === 'shortcut' ? 'shortcut' : m.trap ? 'small' : '';
    if (u.trapOn !== trapOn || u.trapCat !== trapCat) {
      u.trapOn = trapOn; u.trapCat = trapCat;
      const tb = $('trapbtn');
      tb.classList.toggle('ready', trapOn);
      tb.classList.toggle('t-big', trapCat === 'big');
      tb.classList.toggle('t-shortcut', trapCat === 'shortcut');
      tb.classList.toggle('t-small', trapCat === 'small');
    }
    // anel do botao especial: 3 pontos de estilo, cada terco enche aos poucos
    const b = Math.max(0, Math.min(3, m.bar || 0));
    if (S.ringB !== b) {
      S.ringB = b;
      const L = (2 * Math.PI * 42) / 3 - 7;
      for (const c of $('trapbtn').querySelectorAll('.rf')) { const f = Math.max(0, Math.min(1, b - +c.dataset.k)); c.setAttribute('stroke-dasharray', `${(L * f).toFixed(1)} 999`); c.style.opacity = f > 0.02 ? 1 : 0; }
      $('trapn').textContent = Math.floor(b) + '/3';
    }
    const thint = m.trap ? (m.act || (m.trap === 'big' ? 'DERRUBAR!' : m.trap === 'shortcut' ? 'ATALHO!' : 'TOQUE!')) : 'ESTILO';
    if (u.thint !== thint) { u.thint = thint; $('traphint').textContent = thint; } // legenda da acao (Plano 4.0)
    const tk = m.trap === 'shortcut' ? 'shortcut' : m.trap === 'tree' ? 'tree' : m.trap === 'big' ? 'demolish' : 'blast'; // o que o botao vai acionar: atalho, arvore, grande ou explosivo
    if ($('trapico').dataset.k !== tk) { $('trapico').dataset.k = tk; $('trapico').innerHTML = icon(tk); }
    S.mode = 'drive';
    if (entering) { invalidateZones(); showPause(); homeSync(); }
  } else if (m.mode === 'menu') {
    showMode('menu', m);
  } else if (m.mode === 'dead') {
    showMode('dead');
  } else showMode('wait', { title: m.title || 'Aguardando…', sub: m.master ? '' : 'O Master controla os menus' });
  // Atualiza o 3D DEPOIS de liberar o controle na tela (nunca trava o toque na largada)
  scheduleView3d(m);
}

// Master (jogador 1) pausa a partida pelo celular; pausado, o controle vira o menu (OK continua, VOLTAR sai)
function showPause() { $('pausebtn').hidden = !(S.master && (S.mode === 'drive' || S.mode === 'dead')); }
function pressPause() {
  if (navigator.vibrate) navigator.vibrate(20);
  $('pausebtn').classList.add('pressed');
  setTimeout(() => $('pausebtn').classList.remove('pressed'), 150);
  send({ t: 'menu', k: 'back' });
}

function showMode(kind, m) {
  $('drive').hidden = kind !== 'drive';
  $('menu').hidden = kind !== 'menu';
  $('msg').hidden = kind !== 'msg' && kind !== 'wait';
  $('skull').hidden = kind !== 'dead';
  $('editp').hidden = kind === 'drive' || kind === 'dead';
  if (kind === 'drive' || kind === 'dead') closeProfile();
  S.mode = kind;
  showPause();
  homeSync();
  S.steer = 0; S.fire = false; S.rev = false; S.trap = false; S.lastTrap = false; S.lastRev = false; S.held = { L: false, R: false }; touches.clear();
  prevBtn.L = prevBtn.R = prevBtn.A = prevBtn.T = false;
  $('btnL').classList.remove('pressed'); $('btnR').classList.remove('pressed'); $('act').classList.remove('pressed'); $('trapbtn').classList.remove('pressed');
  if (kind === 'menu') {
    $('mtitle').textContent = m.title || '';
    const info = m.info;
    $('minfo').hidden = !info;
    if (info) {
      $('mname').textContent = info.name || '';
      $('msub').textContent = info.sub || '';
      $('mextra').textContent = info.extra || '';
      if (info.thumb) { if ($('mthumb').getAttribute('src') !== info.thumb) $('mthumb').src = info.thumb; $('mthumb').hidden = false; } else $('mthumb').hidden = true;
    }
    $('mok').textContent = m.ok || 'OK';
  }
  if (kind === 'msg' || kind === 'wait') $('msg').innerHTML = `${m.title || ''}${m.sub ? `<small>${m.sub}</small>` : ''}`;
}

// ------------------------------------------------------------------ toque
// Layout: faixa de cima = ACAO (item); embaixo, metade esquerda = seta ESQUERDA, direita = seta DIREITA.
// As duas setas juntas = FREIO e, parado, RE em linha reta. Zonas grandes, por posicao (da para jogar sem olhar).
const touches = new Map(); // id -> 'L' | 'R' | 'A' | 'T'
let lastFire = false;
const prevBtn = { L: false, R: false, A: false, T: false };
let ZONES = null;
function invalidateZones() { ZONES = null; }
addEventListener('resize', invalidateZones, { passive: true });
addEventListener('orientationchange', invalidateZones, { passive: true });

function measureZones() {
  const r = $('drive').getBoundingClientRect();
  const actBottom = $('act').getBoundingClientRect().bottom + 4;
  const tb = $('trapbtn').getBoundingClientRect();
  const hasTrap = tb.width > 0 && tb.height > 0;
  ZONES = {
    midX: r.left + r.width / 2,
    actBottom,
    hasTrap,
    tL: tb.left - 4, tR: tb.right + 4, tT: tb.top - 4, tB: tb.bottom + 4,
  };
  return ZONES;
}

function zoneAt(x, y) {
  const z = ZONES || measureZones();
  if (z.hasTrap && x >= z.tL && x <= z.tR && y >= z.tT && y <= z.tB) return 'T';
  if (y < z.actBottom) return 'A';
  return x < z.midX ? 'L' : 'R';
}

function readTouches() {
  let L = false, R = false, A = false, T = false;
  for (const z of touches.values()) { if (z === 'L') L = true; else if (z === 'R') R = true; else if (z === 'T') T = true; else A = true; }
  S.trap = T;
  if (T !== prevBtn.T) { prevBtn.T = T; $('trapbtn').classList.toggle('pressed', T); }
  S.held = { L, R };
  S.rev = L && R; // freia na hora e, parado, da re (sim/car.js); no comeco vale a ultima seta tocada, para a troca rapida nao perder a curva
  if (L && !S.wasL) S.lastDir = -1; if (R && !S.wasR) S.lastDir = 1; S.wasL = L; S.wasR = R;
  // direcao direta: a suavizacao fica so na simulacao (CAR.steerIn); rampa aqui so atrasava
  const nextSteer = S.rev ? (S.lastDir || 0) : (R ? 1 : 0) - (L ? 1 : 0);
  const changed = nextSteer !== S.steer || A !== S.fire || T !== (S.lastTrap || false) || S.rev !== (S.lastRev || false);
  S.steer = nextSteer;
  S.fire = A;
  S.lastTrap = T;
  S.lastRev = S.rev;
  if (L !== prevBtn.L) { prevBtn.L = L; $('btnL').classList.toggle('pressed', L); }
  if (R !== prevBtn.R) { prevBtn.R = R; $('btnR').classList.toggle('pressed', R); }
  if (A !== prevBtn.A) { prevBtn.A = A; $('act').classList.toggle('pressed', A); }
  if (A && !lastFire) vibSafe(8);
  lastFire = A;
  if (changed) V.view?.noteInput?.();
  return changed;
}

function sendInput(heartbeat = false) {
  if (!S.ws || S.ws.readyState !== 1 || !S.joined) return;
  const buttons = (S.fire ? BTN_FIRE : 0) | (document.hidden ? BTN_AWAY : 0) | (S.rev ? BTN_REV : 0) | (S.trap ? BTN_TRAP : 0);
  const steerB = Math.round(Math.max(-1, Math.min(1, S.steer)) * 127) & 0xff;
  const changed = steerB !== S.lastSteerB || buttons !== S.lastBtns;
  const now = performance.now();
  const dcReady = !!(S.dc && S.dc.readyState === 'open' && S.iceOk);
  // Em heartbeat sem mudanca: no P2P reenvia a cada ~40ms (UDP pode perder); no WS (TCP confiavel) so a cada 120ms e pula se houver fila
  if (heartbeat && !changed) {
    const minGap = dcReady ? 35 : 120;
    if (now - S.lastSentAt < minGap) return;
    if (!dcReady && S.ws.bufferedAmount > 2048) return;
  }
  S.lastSteerB = steerB;
  S.lastBtns = buttons;
  S.lastSentAt = now;
  const pkt = encodeInput(S.steer, buttons, S.seq++, buf);
  if (dcReady && S.dc.bufferedAmount <= 512) {
    try {
      S.dc.send(pkt);
      // Em mudanca de comando com P2P sem trafego recente (Wi-Fi instavel), espelha no WS; o host deduplica por seq
      if (changed && S.lastPktAt && now - S.lastPktAt > 600 && S.ws.bufferedAmount <= 1024) S.ws.send(pkt);
      return;
    } catch {}
  }
  S.ws.send(pkt);
}


function touchStart(e) {
  // os botoes do cabecalho ficam fora das zonas de direcao (o preventDefault abaixo engoliria o clique)
  if (e.target.closest?.('#pausebtn')) { e.preventDefault(); pressPause(); return; }
  if (e.target.closest?.('#btn3d')) return;
  if (S.mode !== 'drive') return;
  e.preventDefault();
  for (const t of e.changedTouches) touches.set(t.identifier, zoneAt(t.clientX, t.clientY));
  if (readTouches()) sendInput(false);
}
function touchMove(e) {
  if (S.mode !== 'drive') return;
  e.preventDefault();
  let moved = false;
  for (const t of e.changedTouches) {
    const prev = touches.get(t.identifier);
    if (prev === undefined) continue;
    const next = zoneAt(t.clientX, t.clientY);
    if (next !== prev) { touches.set(t.identifier, next); moved = true; }
  }
  // Celulares Samsung/Xiaomi disparam touchmove a 120-240 Hz mesmo sem trocar de zona: nao envia nada se o comando nao mudou
  if (moved && readTouches()) sendInput(false);
}
function touchEnd(e) {
  for (const t of e.changedTouches) touches.delete(t.identifier);
  // Reconcilia com e.touches: gestos de borda/3 dedos (MIUI/OneUI) podem omitir um touchcancel e travar a seta
  if (e.touches && touches.size) {
    const alive = new Set();
    for (const t of e.touches) alive.add(t.identifier);
    for (const id of [...touches.keys()]) if (typeof id === 'number' && !alive.has(id)) touches.delete(id);
  }
  const changed = readTouches();
  if (S.mode === 'drive') { e.preventDefault(); if (changed) sendInput(false); }
}
const opt = { passive: false };
document.addEventListener('touchstart', touchStart, opt);
document.addEventListener('touchmove', touchMove, opt);
document.addEventListener('touchend', touchEnd, opt);
document.addEventListener('touchcancel', touchEnd, opt);
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());

// mouse (teste no desktop): clicar nas zonas; tecla Espaco nao e usada aqui
let mouseDown = false;
document.addEventListener('mousedown', (e) => {
  if (e.target.closest?.('#pausebtn')) { pressPause(); return; }
  if (S.mode !== 'drive') return;
  mouseDown = true;
  touches.set('m', zoneAt(e.clientX, e.clientY));
  readTouches(); sendInput();
});
document.addEventListener('mousemove', (e) => {
  if (!mouseDown) return;
  touches.set('m', zoneAt(e.clientX, e.clientY));
  readTouches(); sendInput();
});
document.addEventListener('mouseup', () => { mouseDown = false; touches.delete('m'); readTouches(); if (S.mode === 'drive') sendInput(); });
// teclado (teste no desktop): setas e espaco
const keys = new Set();
document.addEventListener('keydown', (e) => {
  if (S.mode !== 'drive' || e.repeat) return;
  if (e.key === 'ArrowLeft') touches.set('kL', 'L');
  else if (e.key === 'ArrowRight') touches.set('kR', 'R');
  else if (e.key === ' ') touches.set('kA', 'A');
  else return;
  keys.add(e.key); readTouches(); sendInput();
});
document.addEventListener('keyup', (e) => {
  touches.delete(e.key === 'ArrowLeft' ? 'kL' : e.key === 'ArrowRight' ? 'kR' : e.key === ' ' ? 'kA' : '');
  readTouches(); if (S.mode === 'drive') sendInput();
});

// botoes de menu (Master)
$('menu').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-k]');
  if (!b) return;
  if (navigator.vibrate) navigator.vibrate(12);
  send({ t: 'menu', k: b.dataset.k });
});

// tela cheia: API padrao, variantes antigas (Xiaomi, Samsung, navegadores velhos) e, onde o navegador nao deixa (iPhone),
// o controle instalado na tela inicial, que abre sem as barras (manifest com display fullscreen)
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement || document.webkitCurrentFullScreenElement)
  || navigator.standalone === true || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
let installPrompt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });
function fsHint() {
  // prompt() exige um toque ainda valido (a tentativa de tela cheia o consome): sem ele, mostra a dica e guarda o convite
  if (installPrompt && navigator.userActivation?.isActive !== false) { installPrompt.prompt(); installPrompt = null; return; }
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  $('fstext').innerHTML = ios
    ? 'No iPhone, o controle só abre em tela cheia pela tela de início. Toque em Compartilhar ' + icon('share') + ' na barra do Safari, depois em <b>Adicionar à Tela de Início</b>. Abra o Racing Wars pelo ícone novo e digite o código da sala.'
    : 'No menu do navegador (os três pontos), toque em <b>Adicionar à tela inicial</b> ou <b>Instalar app</b>. Abra o Racing Wars pelo ícone novo: ele abre em tela cheia.';
  $('fshint').hidden = false;
}
$('fsok').addEventListener('click', () => { $('fshint').hidden = true; });
function goFull() {
  const el = document.documentElement;
  if (!(el.requestFullscreen || el.webkitRequestFullscreen || el.webkitRequestFullScreen || el.mozRequestFullScreen || el.msRequestFullscreen)) { fsHint(); return; } // iPhone
  let p = null;
  try {
    if (el.requestFullscreen) p = el.requestFullscreen({ navigationUI: 'hide' });
    else if (el.webkitRequestFullscreen) p = el.webkitRequestFullscreen();
    else if (el.webkitRequestFullScreen) p = el.webkitRequestFullScreen();
    else if (el.mozRequestFullScreen) p = el.mozRequestFullScreen();
    else if (el.msRequestFullscreen) p = el.msRequestFullscreen();
  } catch { p = null; }
  // alguns navegadores nao devolvem promessa ou ignoram o pedido em silencio: confere o resultado depois de um instante
  Promise.resolve(p).catch(() => {}).then(() => setTimeout(() => {
    if (isFull()) screen.orientation?.lock?.('landscape').catch(() => {});
    else fsHint();
  }, 450));
}
$('fs').addEventListener('click', goFull);
$('addhome').addEventListener('click', fsHint);
const installed = () => navigator.standalone === true || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
function homeSync() { $('addhome').hidden = installed() || S.mode === 'drive' || S.mode === 'dead'; }
const fsSync = () => { $('fs').hidden = isFull() && !document.fullscreenElement && !document.webkitFullscreenElement; homeSync(); };
fsSync();
matchMedia('(display-mode: fullscreen), (display-mode: standalone)').addEventListener?.('change', fsSync);

// ------------------------------------------------------------------ P2P
// A tela abre canais diretos (WebRTC): 'input' para os comandos de 4 bytes e 'view' para o 3D. Sem canal, usa o WebSocket.
const ICE = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];
let rtcChain = Promise.resolve();
let rtcPendingCands = [];
let rtcGen = 0, rtcDiagT = 0;
function candKind(c) {
  const s = c?.candidate || '';
  const m = s.match(/typ (\w+)/);
  if (!m) return '?';
  if (m[1] === 'host' && s.includes('.local')) return 'mdns';
  return m[1];
}
function onRtc(m) {
  if (m.cand) {
    if (m.gen && rtcGen && m.gen !== rtcGen) return;
    if (!S.pc || !S.pc.remoteDescription) { rtcPendingCands.push(m); return; }
  }
  rtcChain = rtcChain.then(async () => {
    if (m.sdp) {
      clearTimeout(rtcDiagT);
      S.pc?.close();
      S.dc = null;
      rtcGen = m.gen || (rtcGen + 1);
      const gen = rtcGen;
      const pc = new RTCPeerConnection({ iceServers: ICE, iceCandidatePoolSize: 2, bundlePolicy: 'max-bundle', rtcpMuxPolicy: 'require' });
      S.pc = pc;
      S.iceOk = false;
      const locKinds = new Set(), remKinds = new Set();
      const syncLink = () => {
        if (S.pc !== pc) return;
        const st = pc.iceConnectionState;
        S.iceOk = st === 'connected' || st === 'completed' || st === 'checking' || st === 'new';
        if (st === 'disconnected' || st === 'failed' || st === 'closed') { S.dc = null; S.iceOk = false; }
        $('ping').lastChild.textContent = S.dc && S.iceOk ? ' P2P' : (S.rtt ? ` servidor ${S.rtt}ms` : ' servidor');
      };
      const bindInput = (dc) => {
        dc.binaryType = 'arraybuffer';
        const mark = () => { if (S.pc === pc) { S.dc = dc.readyState === 'open' ? dc : null; if (S.dc) { S.iceOk = true; clearTimeout(rtcDiagT); } syncLink(); } };
        dc.onopen = dc.onclose = mark;
        dc.onmessage = (ev) => {
          S.lastPktAt = performance.now();
          if (!V.view) return;
          if (typeof ev.data !== 'string') V.view.push(ev.data);
          else { try { const msg = JSON.parse(ev.data); if (msg.t === 'w') V.view.world(msg); } catch {} }
        };
        if (dc.readyState === 'open') mark(); // em Android/Samsung o canal pode ja chegar aberto
      };
      const bindView = (dc) => {
        dc.binaryType = 'arraybuffer';
        dc.onmessage = (ev) => {
          S.lastPktAt = performance.now();
          if (!V.view) return;
          if (typeof ev.data !== 'string') V.view.push(ev.data);
          else { try { const msg = JSON.parse(ev.data); if (msg.t === 'w') V.view.world(msg); } catch {} }
        };
      };
      // Canais negociados (id 0 input, id 1 view): abre sem esperar ondatachannel
      bindInput(pc.createDataChannel('input', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 }));
      bindView(pc.createDataChannel('view', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }));
      // Fallback caso o host antigo abra canal nao-negociado
      pc.ondatachannel = (e) => { if (e.channel.label === 'view') bindView(e.channel); else bindInput(e.channel); };
      pc.oniceconnectionstatechange = syncLink;
      pc.onconnectionstatechange = syncLink;
      pc.onicecandidate = (e) => {
        if (!e.candidate) return;
        locKinds.add(candKind(e.candidate));
        send({ t: 'rtc', gen, cand: e.candidate.toJSON() });
      };
      await pc.setRemoteDescription(m.sdp);
      const keep = rtcPendingCands.filter((x) => !x.gen || x.gen === gen);
      rtcPendingCands = [];
      for (const x of keep) {
        remKinds.add(candKind(x.cand));
        try { await pc.addIceCandidate(x.cand); } catch {}
      }
      await pc.setLocalDescription(await pc.createAnswer());
      send({ t: 'rtc', gen, sdp: pc.localDescription.toJSON() });
      S._remKinds = remKinds;
      // Diagnostico no servidor se o P2P nao fechar em 6.5 s (mostra se foi mDNS, NAT, 4G, etc.)
      rtcDiagT = setTimeout(() => {
        if (S.pc === pc && (!S.dc || S.dc.readyState !== 'open')) {
          send({ t: 'diag', what: 'rtc', why: `ice=${pc.iceConnectionState} gather=${pc.iceGatheringState} loc=[${[...locKinds]}] rem=[${[...remKinds]}] rtt=${S.rtt}ms`, n: gen, legacy: LEGACY, nav: navTag() });
        }
      }, 6500);
    } else if (m.cand && S.pc) {
      S._remKinds?.add(candKind(m.cand));
      await S.pc.addIceCandidate(m.cand);
    }
  }).catch(() => {});
}

// ------------------------------------------------------------------ perfil (nome + foto/emoji), editavel fora da corrida
const avatarHtml = (a) => (a && a.startsWith('data:') ? `<img src="${a}" alt="">` : avatarSvg(a));
function showAvatar() {
  const a = store('rw-avatar') || '';
  $('pav').innerHTML = avatarHtml(a);
  $('me').innerHTML = a ? `<span class="pav">${avatarHtml(a)}</span>` : '';
  for (const b of $('emojis').children) b.classList.toggle('sel', b.dataset.av === a);
}
let profTimer = 0;
function sendProfile() {
  send({ t: 'profile', name: store('rw-name') || '', avatar: store('rw-avatar') || '', paint, body });
}
function pushProfile() {
  clearTimeout(profTimer);
  profTimer = setTimeout(sendProfile, 150);
}
function setAvatar(a) {
  store('rw-avatar', cleanAvatar(a));
  showAvatar();
  pushProfile();
}
function closeProfile() { $('prof').hidden = true; closeGarage(); }
$('emojis').innerHTML = AVATARS.map((a) => `<button type="button" data-av="${a}" aria-label="${a.slice(3)}">${icon(a)}</button>`).join('');
$('emojis').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setAvatar(b.dataset.av); });
$('editp').addEventListener('click', () => { $('pname').value = store('rw-name') || ''; showAvatar(); previewPaint(); $('prof').hidden = false; openGarage(); });
$('pdone').addEventListener('click', closeProfile);
$('pclear').addEventListener('click', () => setAvatar(''));
$('pname').addEventListener('input', () => { store('rw-name', $('pname').value.trim()); $('name').value = $('pname').value; pushProfile(); });
$('pfile').addEventListener('change', async () => {
  const f = $('pfile').files[0];
  $('pfile').value = '';
  if (!f) return;
  try {
    // foto reduzida a 64x64 (recorte central) no proprio celular: ~3 KB, cabe no limite do servidor
    const img = await createImageBitmap(f);
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const k = Math.min(img.width, img.height);
    c.getContext('2d').drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 0, 0, 64, 64);
    setAvatar(c.toDataURL('image/jpeg', 0.7));
  } catch {}
});
showAvatar();

// ------------------------------------------------------------------ entrada
function join() {
  const code = $('code').value.trim().toUpperCase();
  if (code.length !== 4) { $('err').textContent = 'O código tem 4 letras.'; return; }
  store('rw-name', $('name').value.trim());
  $('err').textContent = '';
  S.room = code;
  if (S.ws) { S.ws.onclose = null; S.ws.close(); S.ws = null; }
  S.live = false; S.retry = 0; clearTimeout(S.rt);
  arm();
  connect();
}
$('go').addEventListener('click', join);
$('code').addEventListener('keydown', (e) => e.key === 'Enter' && join());

// casas do codigo: o input fica invisivel por cima delas, e elas so mostram as letras
function paintCode() {
  const inp = $('code');
  const v = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  if (inp.value !== v) inp.value = v;
  const focused = document.activeElement === inp;
  document.querySelectorAll('.codebox .cell').forEach((c, i) => {
    c.textContent = v[i] || '';
    c.classList.toggle('full', !!v[i]);
    c.classList.toggle('cur', focused && i === Math.min(v.length, 3));
  });
}
['input', 'focus', 'blur'].forEach((e) => $('code').addEventListener(e, paintCode));
$('code').addEventListener('input', () => { if ($('code').value.length === 4) $('name').focus(); });

// ------------------------------------------------------------------ leitor de QR
// BarcodeDetector nativo (Chrome no Android); sem ele (iPhone), o jsQR, baixado so quando a camera abre.
const SCAN = { stream: null, raf: 0, detector: null, jsqr: null, canvas: null, busy: false };
function loadJsQR() {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = new URL('../vendor/jsqr.js', import.meta.url).href;
    s.onload = () => (window.jsQR ? ok(window.jsQR) : fail(new Error('jsQR')));
    s.onerror = fail;
    document.head.appendChild(s);
  });
}
/** Le o texto do QR: link do controle (?room=ABCD) ou so o codigo. Devolve { room, url } ou null. */
function parseScan(text) {
  const t = String(text || '').trim();
  if (/^[A-Za-z0-9]{4}$/.test(t)) return { room: t.toUpperCase(), url: null };
  let u;
  try { u = new URL(t); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const room = (u.searchParams.get('room') || '').toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(room) || !/\/pad\/?$/.test(u.pathname)) return null;
  return { room, url: u.origin === location.origin ? null : u.href };
}
function scanMsg(t) { $('scanmsg').textContent = t; }
function stopScan() {
  cancelAnimationFrame(SCAN.raf);
  if (SCAN.stream) SCAN.stream.getTracks().forEach((t) => t.stop());
  SCAN.stream = null;
  $('cam').srcObject = null;
  $('scanner').hidden = true;
  $('scanner').classList.remove('ok');
}
function scanHit(text) {
  const r = parseScan(text);
  if (!r) { scanMsg('Esse QR Code não é de uma sala do Racing Wars.'); return false; }
  $('scanner').classList.add('ok');
  scanMsg(`Sala ${r.room} encontrada!`);
  if (navigator.vibrate) navigator.vibrate(40);
  setTimeout(() => {
    stopScan();
    // a tela mostra o endereco da rede local (outro servidor): abre o controle de la
    if (r.url) { location.href = r.url; return; }
    $('code').value = r.room; paintCode();
    join();
  }, 350);
  return true;
}
async function scanFrame() {
  const v = $('cam');
  if (!SCAN.stream) return;
  if (!SCAN.busy && v.readyState >= 2 && v.videoWidth) {
    SCAN.busy = true;
    try {
      let text = null;
      if (SCAN.detector) {
        const codes = await SCAN.detector.detect(v);
        text = codes[0]?.rawValue || null;
      } else if (SCAN.jsqr) {
        const w = Math.min(640, v.videoWidth), h = Math.round(w * v.videoHeight / v.videoWidth);
        const c = SCAN.canvas || (SCAN.canvas = document.createElement('canvas'));
        c.width = w; c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(v, 0, 0, w, h);
        text = SCAN.jsqr(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })?.data || null;
      }
      if (text && scanHit(text)) { SCAN.busy = false; return; }
    } catch {}
    SCAN.busy = false;
  }
  SCAN.raf = requestAnimationFrame(scanFrame);
}
async function startScan() {
  $('err').textContent = '';
  if (!navigator.mediaDevices?.getUserMedia) {
    $('err').textContent = window.isSecureContext ? 'Este navegador não abre a câmera. Use a câmera do celular ou digite o código.' : 'A câmera só abre em https. Use a câmera do celular ou digite o código.';
    return;
  }
  scanMsg('Abrindo a câmera…');
  $('scanner').hidden = false;
  try {
    if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats?.() || ['qr_code']).includes('qr_code')) {
      SCAN.detector = new BarcodeDetector({ formats: ['qr_code'] });
    } else {
      SCAN.jsqr = await loadJsQR();
    }
    SCAN.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    if ($('scanner').hidden) { stopScan(); return; } // cancelou enquanto pedia permissao
    const v = $('cam');
    v.srcObject = SCAN.stream;
    await v.play();
    scanMsg('');
    SCAN.raf = requestAnimationFrame(scanFrame);
  } catch (e) {
    stopScan();
    $('err').textContent = e && e.name === 'NotAllowedError' ? 'Sem permissão para a câmera. Libere nas configurações ou digite o código.' : 'Não deu para abrir a câmera. Digite o código.';
  }
}
$('scan').addEventListener('click', startScan);
$('scanclose').addEventListener('click', stopScan);
document.addEventListener('visibilitychange', () => { if (document.hidden && SCAN.stream) stopScan(); });
$('name').value = store('rw-name') || '';
// Volta sozinho so na mesma aba e logo depois (recarregou ou caiu no meio da partida). O icone da tela inicial abre limpo.
let saved = null;
try { const [room, at] = (sessionStorage.getItem('rw-room') || '').split('|'); if (room && Date.now() - Number(at) < 120e3) saved = room; } catch {}
try { localStorage.removeItem('rw-last'); } catch {} // a volta de 2 h das versoes antigas
const urlRoom = (params.get('room') || '').toUpperCase();
$('code').value = urlRoom || saved || '';
paintCode();
if (urlRoom.length === 4 || (saved && saved.length === 4)) join();
else if (params.has('scan')) startScan(); // veio do botao "Escanear" da pagina principal aberta no celular

// heartbeat de entrada + ping
// reenvio periodico: o canal P2P nao retransmite, entao um pacote perdido se corrige no proximo
setInterval(() => { if (S.joined && S.mode === 'drive') sendInput(true); }, 33);
setInterval(() => { if (S.joined && S.mode !== 'drive') sendInput(true); }, 500);
setInterval(() => send({ t: 'ping', ts: performance.now() }), 2000);
document.addEventListener('pointerdown', () => { if (S.parked && S.room) { S.parked = false; S.retry = 0; arm(); showMode('wait', { title: 'Reconectando…' }); connect(); } });
document.addEventListener('visibilitychange', () => {
  sendInput();
  if (document.hidden) { saveRoom(); return; }
  keepAwake();
  if (!S.room || S.parked) return; // estacionada: a outra aba e o controle
  if (!S.live) arm(); // timers congelam em segundo plano: o prazo recomeca na volta, sem expulsar quem ia reconectar
  if (S.ws && S.ws.readyState > 1) { clearTimeout(S.rt); connect(); return; } // conexao morta: reconecta ja, sem esperar o atraso
  // o celular pode voltar com o socket "aberto" mas morto: sem resposta ao ping em 3 s, troca por um novo
  const ws = S.ws, t = performance.now();
  send({ t: 'ping', ts: t });
  setTimeout(() => { if (S.ws === ws && ws && S.pongAt < t && S.room) { ws.onclose = null; ws.close(); S.ws = null; S.live = false; if (!S.dl) arm(); connect(); } }, 3000);
});
// 1.1.1: tela acesa enquanto o controle esta aberto. Sem isso o celular apagava entre as rodadas, o navegador congelava a
// pagina e a conexao caia e voltava ("os celulares ficam desconectando"). O pedido vale ate a pagina sair da frente.
let wake = null;
function keepAwake() {
  if (!navigator.wakeLock || wake || document.hidden) return;
  navigator.wakeLock.request('screen').then((w) => { wake = w; w.addEventListener('release', () => { wake = null; }); }).catch(() => {});
}
addEventListener('pointerdown', keepAwake, { passive: true }); // o iOS so concede depois de um toque

// ------------------------------------------------------------------ camera de kart no celular (0.9.0)
// Ligada por padrao: quando a corrida comeca o celular carrega o motor 3D (import dinamico, nunca quebra o controle),
// recebe o estado pelo canal direto e desenha a camera atras do proprio carro. Um teste curto escolhe a resolucao;
// se nem a mais leve passa de 30 FPS, ou qualquer coisa falhar, volta sozinho a ser so controle.
// 1.2.3: ligada a corrida toda, escurecida para o olho ficar na TV; clareia e ganha borda vermelha so fora da pista
// (o host decide: sim/kartshow.js). ?no3d desliga; ?3d liga tambem fora da corrida
const FORCE3D = /[?&]3d\b/.test(location.search);
let userNo3d = !FORCE3D && store('rw-no3d') === '1';
const V = { view: null, loading: false, failed: /[?&]no3d\b/.test(location.search) || userNo3d, key: '', on: false, test: 0, scale: 1, t0: 0, shown: false, hideT: 0, fails: 0, retryT: 0, lite: false, raceKey: '', warned: new Set() };
function sync3dBtn() {
  const b = $('btn3d');
  if (!b) return;
  b.classList.toggle('off', V.failed);
  b.textContent = V.failed ? '3D OFF' : '3D';
}
$('btn3d')?.addEventListener('click', () => {
  userNo3d = !V.failed;
  store('rw-no3d', userNo3d ? '1' : '0');
  V.failed = userNo3d;
  sync3dBtn();
  if (V.failed) { if (V.view || V.on) view3dOff(); }
  else if (S.last) scheduleView3d(S.last);
});
sync3dBtn();
// Plano 4.0: no celular de verdade a camera caia e so voltava recarregando a pagina (contexto WebGL perdido ao bloquear a tela
// ou trocar de app, erro de carga, erro no desenho). Agora tenta de novo com tela nova e mais leve, e avisa o servidor do motivo.
const RETRY_MS = [1500, 4000, 10000, 20000, 40000, 60000]; // 1.6.5: depois do ultimo, tenta a cada 60 s (nunca desiste)
// sem WebGL nenhum no aparelho: ai sim fica sem camera (o controle e a borda vermelha continuam)
const noWebGL = () => { try { const c = document.createElement('canvas'); return !(c.getContext('webgl2') || c.getContext('webgl')); } catch { return true; } };
const LEGACY = typeof __rwSrc !== 'undefined'; // so a versao compativel (tools/legacy.js) define __rwSrc
const navTag = () => { const u = navigator.userAgent, os = /iPhone|iPad/.test(u) ? 'iOS' : /Android/.test(u) ? 'Android' : 'outro', b = u.match(/(CriOS|FxiOS|SamsungBrowser|Firefox|Chrome|Version)\/(\d+)/); return os + ' ' + (b ? (b[1] === 'Version' ? 'Safari' : b[1]) + ' ' + b[2] : '?'); };
function view3dFail(reason) {
  V.fails++;
  send({ t: 'diag', what: 'kart', why: String(reason).slice(0, 160), n: V.fails, legacy: LEGACY, nav: navTag() });
  console.warn('camera de kart caiu (' + V.fails + '):', reason);
  view3dOff();
  if (/^WebGL:/.test(reason) && noWebGL()) { V.failed = true; return; }
  V.lite = true; // a proxima tentativa ja comeca no degrau mais leve
  clearTimeout(V.retryT);
  V.retryT = setTimeout(function again() {
    if (document.hidden) { V.retryT = setTimeout(again, 1000); return; } // tela apagada: espera voltar
    V.retryT = 0;
    if (S.last) view3d(S.last);
  }, (window.__rwRetryMs || RETRY_MS)[Math.min(V.fails, RETRY_MS.length) - 1]); // __rwRetryMs: so o teste (tools/check-phone3d.js)
}
// parte do desenho que parou (perigo, enfeite): a camera segue; avisa o servidor uma vez por parte e corrida
function view3dWarn(why) {
  if (V.warned.has(why)) return;
  V.warned.add(why);
  send({ t: 'diag', what: 'kart-parte', why: String(why).slice(0, 160), n: V.warned.size, legacy: LEGACY, nav: navTag() });
}
function view3dOff(reason) {
  if (reason) { view3dFail(reason); return; }
  if (V.view) {
    try { V.view.dispose(); } catch {}
    // 1.2: o dispose perde o contexto WebGL de proposito; a proxima corrida precisa de um canvas novo (no mesmo pegaria o perdido e falharia)
    const old = $('v3d'), fresh = old.cloneNode(false);
    old.replaceWith(fresh);
  }
  V.view = null; V.on = false; V.key = ''; V.shown = false; clearTimeout(V.hideT); V.hideT = 0;
  document.body.classList.remove('v3d');
  invalidateZones();
  $('v3d').hidden = true;
  send({ t: 'view3d', on: false });
}
/** O motor 3D do celular: modulo (versao moderna) ou o pacote classico public/pad/phone3d.js (versao compativel, sem import map). */
function loadPhone3d() {
  if (!LEGACY) { const src = '/host/render/phone.js'; return import(src); } // caminho em variavel: o esbuild nao embute
  if (window.RWPhone3D) return Promise.resolve(window.RWPhone3D);
  return new Promise((ok, bad) => {
    const sc = document.createElement('script');
    sc.src = __rwSrc.replace(/legacy\.js(\?.*)?$/, 'phone3d.js');
    sc.onload = () => (window.RWPhone3D ? ok(window.RWPhone3D) : bad(new Error('phone3d.js sem RWPhone3D')));
    sc.onerror = () => { sc.remove(); bad(new Error('phone3d.js nao carregou')); };
    document.head.appendChild(sc);
  });
}
let view3dTimer = 0;
function scheduleView3d(m) {
  // Flags leves visuais (borda vermelha/cine) aplicam na hora; carga e montagem 3D rodam apos o paint do controle
  const off = m.mode === 'drive' && !!m.v3d?.off;
  const cine = !!m.v3d?.cine && m.mode !== 'dead';
  document.body.classList.toggle('offtrack', off);
  document.body.classList.toggle('cine', cine);
  // Quando o jogador esta na TV (tela 93% escura), reduz o ritmo do 3D para o toque nunca disputar CPU/GPU
  V.view?.setDimmed?.(!FORCE3D && !off && !cine);
  if (view3dTimer) return;
  view3dTimer = setTimeout(() => {
    view3dTimer = 0;
    if (S.last) view3d(S.last);
  }, 16);
}
function view3d(m) {
  // sem 3D (aparelho sem WebGL, ?no3d) a borda vermelha continua avisando
  document.body.classList.toggle('offtrack', m.mode === 'drive' && !!m.v3d?.off);
  document.body.classList.toggle('cine', !!m.v3d?.cine && m.mode !== 'dead'); // morto fica escuro mesmo na cena de cinema (a acao grande que matou abre a cena)
  const want = !!m.v3d && !V.failed && (m.mode === 'drive' || m.mode === 'dead' || m.mode === 'wait' || m.mode === 'menu');
  if (!want) { if (V.view || V.on) view3dOff(); return; }
  // corrida ou pista nova: zera a contagem e tenta ja (nao espera o prazo da ultima queda)
  const rk = m.v3d.track + '|' + m.v3d.seed;
  if (rk !== V.raceKey) { V.raceKey = rk; V.fails = 0; V.warned.clear(); if (V.retryT) { clearTimeout(V.retryT); V.retryT = 0; } }
  if (V.retryT) return; // caiu ha pouco: espera a nova tentativa
  if (!V.view) {
    if (V.loading) return;
    V.loading = true;
    loadPhone3d().then((mod) => {
      V.loading = false;
      if (V.failed || V.retryT) return;
      const cv = $('v3d');
      cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (V.view) view3dOff('contexto WebGL perdido'); }, { once: true });
      try { V.view = mod.createPhoneView(cv, { onError: (e) => view3dOff('desenho: ' + (e && e.message)), onWarn: view3dWarn }); } catch (e) { view3dOff('WebGL: ' + (e && e.message)); return; }
      V.scale = 1; V.test = 0;
      if (V.lite) { V.scale = 0.55; V.view.setScale(0.55); V.view.lighter(); V.view.lighter(); V.steps = 2; }
      scheduleView3d(S.last || m); // o ultimo estado (o `m` de quando comecou a carregar pode estar velho)
    }).catch((e) => { V.loading = false; view3dOff('falha ao carregar: ' + (e && e.message)); });
    return;
  }
  const { off, cine, big, rt, ...race } = m.v3d;
  const key = JSON.stringify(race);
  if (key !== V.key) {
    if (V.building) return;
    V.building = true;
    setTimeout(() => {
      V.building = false;
      if (!V.view || V.failed || V.retryT) return;
      try { V.view.setRace(race); } catch (e) { view3dOff('pista: ' + e.message); return; }
      V.key = key;
      if (!V.on) { V.on = true; send({ t: 'view3d', on: true }); }
      if (S.last) view3d(S.last);
    }, 32);
    return;
  }
  if (rt) V.view.setRoutes?.(rt); // Europa: desvios, enchente e hora do dia
  V.view.setBig?.(cine || null, big || []); // acao grande: a mesma cena da TV
  show3d(m.mode === 'drive' || m.mode === 'dead' || !!cine || FORCE3D);
}
/** Mostra ou esconde a camera, com um respiro curto antes de esconder. */
function show3d(want) {
  if (want) { clearTimeout(V.hideT); V.hideT = 0; }
  if (want && !V.shown) {
    V.shown = true; V.shownAt = Date.now();
    V.view.setDimmed?.(!FORCE3D && !document.body.classList.contains('offtrack') && !document.body.classList.contains('cine'));
    V.view.start();
    $('v3d').hidden = false;
    document.body.classList.add('v3d');
    invalidateZones();
    if (!V.test) { V.test = 1; V.t0 = performance.now(); setTimeout(qualityTest, 1500); }
  } else if (!want && V.shown && !V.hideT) { // 1.2: arma uma vez (antes cada mensagem nova reiniciava o prazo e ela podia nunca sumir)
    V.hideT = setTimeout(() => {
      V.hideT = 0;
      V.shown = false; V.hiddenAt = Date.now();
      V.view?.stop();
      $('v3d').hidden = true;
      document.body.classList.remove('v3d');
      invalidateZones();
    }, 250);
  }
}
// teste de FPS antes da largada: resolucao cheia -> 75% -> 55%, depois menos detalhe e sombra (escada da TV);
// abaixo de 30 FPS no degrau mais leve, desliga. Escolhido aqui e fixo na corrida (nao muda no meio, nao pisca).
function qualityTest() {
  if (!V.view) return;
  if (!V.shown) { V.test = 0; return; } // escondeu antes do fim: mede na proxima vez
  if (V.view.isDimmed) { setTimeout(qualityTest, 2000); return; } // no modo escuro o ritmo e reduzido de proposito; mede quando abrir
  const fps = V.view.fps(1500), fresh = performance.now() - V.view.lastPacket < 1000;
  if (!fresh) { setTimeout(qualityTest, 1000); return; } // ainda sem estado: espera
  if (fps >= 30) { V.test = 2; console.info('camera de kart: ' + fps.toFixed(0) + ' FPS, escala ' + V.scale + ', degraus ' + (V.steps || 0)); return; }
  if (V.scale > 0.55) { V.scale = V.scale > 0.8 ? 0.75 : 0.55; V.view.setScale(V.scale); setTimeout(qualityTest, 2000); return; }
  if (V.view.lighter()) { V.view.lighter(); V.steps = (V.steps || 0) + 2; setTimeout(qualityTest, 2000); return; } // dois degraus por vez
  V.test = 2; // 1.1.1: no degrau mais leve a camera continua (antes desligava para sempre e nunca mais aparecia)
  console.info('camera de kart: ' + fps.toFixed(0) + ' FPS no degrau mais leve');
}
// caiu a conexao e voltou: o computador esqueceu que este celular quer o estado, e a camera ficava parada longe do carro
setInterval(() => { if (V.fails && V.shown && V.view && Date.now() - V.shownAt > 60000 && V.view.fps(1500) > 0) V.fails = 0; }, 5000); // 1 min funcionando: zera
setInterval(() => { if (V.on && V.shown && S.joined && performance.now() - Math.max(V.view?.lastPacket || 0, V.askT || 0) > 1000) { V.askT = performance.now(); send({ t: 'view3d', on: true }); } }, 500);
window.__v3d = V; // testes (tools/check-phone3d.js)
window.__rwPad = S;
