import { icon } from '/shared/icons.js';
import { createFeed } from './feed.js';
import { flight, frameTour, duration, hasTour, SHOT } from './intro.js';
import { updateMovers } from '/sim/movers.js';
import { resolutionControl } from './render/resolution.js';
import { bounce } from './render/collide.js';
import { buildTraps } from './render/traps.js';
import { buildLabSigns } from './render/lab.js';
import { BigView } from './render/bigactions.js';
import { LeapSlow } from './render/leapslow.js';
import { SUB, cineDetour, cineGround, cineLeft, cinePose, cineRate, cineWeight, cineSimDur } from './render/cine.js';
// Host: orquestra menus, rede, simulacao e render.
import { encodeViewState } from '/shared/protocol.js';
import { newKartOff, kartOffStep } from '/sim/kartshow.js';
import { BOMB_NAMES } from '/sim/traps.js';
import { lateInput, COLORS, ITEM_LABEL, MAX_PLAYERS, BTN_FIRE, BTN_AWAY, BTN_REV, BTN_TRAP, cleanPaint, cleanBody, CARS, cleanAvatar } from '/shared/protocol.js';
import { buildTrack } from '/sim/track.js';
import { Game, WRECKS } from '/sim/game.js';
import { creditDestruction, creditRunOver } from '/sim/style.js';
import { CAMERA, KartCamera, kartFovV } from '/sim/camera.js';
import { splitRects } from '/shared/layout.js';
import { sortMenu } from '/shared/menuorder.js';
import { Championship, playlistFrom } from '/sim/champ.js';
import { CAR, HULL, placeCar } from '/sim/car.js';
import { makeBrain, think, DIFFICULTY_LABEL, DIFFICULTY_ORDER } from '/sim/ai.js';
import { makeRng } from '/sim/rng.js';
import testCircuit from '/sim/tracks/testcircuit.js';
import mountain from '/sim/tracks/mountain.js';
import ice from '/sim/tracks/ice.js';
import farm from '/sim/tracks/farm.js';
import { V1 } from '/sim/tracks/v1.js';
import water from '/sim/tracks/water.js';
import desert from '/sim/tracks/desert.js';
import rio from '/sim/tracks/rio.js';
import europa from '/sim/tracks/europa.js';
import fazenda from '/sim/tracks/fazenda.js';
import { DOOR, FLOOD } from '/sim/routes.js';
import lab from '/sim/tracks/lab.js';
import { HostNet } from './net.js';
import { UI, qrSvg } from './ui.js';
import { GameAudio } from './audio.js?v=2';
import { baileProximity, baileZoneDistance } from './baile-audio.js';
import { Keyboard } from './kbd.js';
import { buildMapTrack } from '/sim/maptrack.js';

const qs = new URLSearchParams(location.search);
// Ultra em qualquer aparelho (TV inclusive): a resolucao interna e a sombra se ajustam sozinhas para manter 60 FPS.
// ?q=low (modo leve) e ?q=high (sem ultra) continuam disponiveis para teste.
const quality = qs.get('q') === 'low' ? 'low' : qs.get('q') === 'high' ? 'high' : 'ultra';
// Gravacao do teaser (so desenvolvimento): ?capture tira o jogo do requestAnimationFrame (o roteiro avanca com
// S.tick) e esconde a interface; ?seed=N troca o Math.random por um gerador fixo para a partida se repetir igual.
const capture = qs.has('capture');
// O gerador so vale dentro de withSim (largada e ticks do roteiro): timers do som e da interface continuam no
// Math.random normal e nao desalinham a partida.
let simRand = Math.random;
const reseed = (n) => {
  let a = Number(n) >>> 0;
  simRand = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
const withSim = (fn) => { const prev = Math.random; Math.random = simRand; try { return fn(); } finally { Math.random = prev; } };
if (qs.has('seed')) { reseed(qs.get('seed')); window.__reseed = reseed; window.__withSim = withSim; }
if (capture) document.head.insertAdjacentHTML('beforeend', '<style>#debug,#hud,#labels,#mutes,#banner{display:none!important}</style>');

const CUPS = [
  { id: 'fast', icon: 'flag', name: 'Fast Cup', desc: 'Condução limpa e precisão. Sem armas: só você, a pista e a câmera.' },
  { id: 'super', icon: 'bolt', name: 'Super Cup', desc: 'Corrida arcade clássica com itens táticos espaçados na pista.' },
  { id: 'war', icon: 'blast', name: 'War Cup', desc: 'Caos total: caixas de item por toda parte. Sobreviva.' },
];
const TRACKS = [
  { id: 'test', icon: 'bridge', name: 'Ponte do Rio', desc: 'Circuito (~1,5 min por volta): ponte sobre o rio, rampas de salto, curvas fechadas e uma área alta sem grades.', def: testCircuit },
  { id: 'mountain', icon: 'mountain', name: 'Passo da Montanha', desc: 'Serra de terra e pedra (~2 min por volta): ponte no desfiladeiro, grampos de serra, precipícios sem grade, rampas de salto e um platô alto no cume.', def: mountain },
  { id: 'farm', icon: 'wheat', name: 'Farm Jump', desc: 'Estrada de terra entre lavouras ao meio-dia (~3 min por volta): quatro rampas de salto, morros suaves, ponte sobre o açude e o terreiro com celeiro, silos e moinho.', def: farm },
  { id: 'ice', icon: 'snow', name: 'Geleira', desc: 'Serra nevada: lago congelado e geleira de gelo liso (o carro desliza), ponte sobre o desfiladeiro, precipícios e rampas de salto.', def: ice },
  { id: 'water', icon: 'wave', name: 'Water Hill', desc: 'Orla tropical (~2 min por volta): praias largas com ondas gigantes que varrem a areia, penhasco do farol sem grade, píer estreito, corredor de contêineres no porto, vila de pescadores e mangue.', def: water },
  { id: 'rio', icon: 'wave', name: 'Rio de Janeiro', desc: 'Copacabana, Arcos da Lapa, morro, baile funk e o salto do mirante do Corcovado até a praia (~1,6 min por volta).', def: rio },
  { id: 'europa', icon: 'bridge', name: 'Europa', desc: 'Hotéis, ponte de pedra, mercado, catedral, castelo, vinhedos, estação e porto, do entardecer à noite. As destruições mudam o caminho (~2,3 min por volta).', def: europa },
  { id: 'fazenda', icon: 'wheat', name: 'Fazenda', desc: 'Fazenda americana no verão: celeiro por dentro, milharal, cidade com ferrovia, ponte de madeira e um salto por cima do açude. As destruições mudam o caminho (~1,8 min por volta).', def: fazenda },
  { id: 'lab', icon: 'edit', name: 'Campo de Provas', desc: 'Pista de testes: anda livre (sem corte, sem eliminacao, corrida infinita), com todos os objetos, carros, pessoas, bichos, perigos e acoes grandes. F3 mostra as teclas.', def: lab },
  { id: 'desert', icon: 'cactus', name: 'Death Mountain', desc: 'Desfiladeiro vermelho (~2 min por volta): planalto de cascalho com redemoinhos e cactos, ponte de corda sem guarda-corpo sobre ravina seca, cânion estreito, arco natural de pedra, desmoronamentos, mina com dinamite e cidade fantasma.', def: desert },
];
// 1.2.5: cada pista tem a versao antiga guardada sem alteracao (V1, sim/tracks/v1.js) e a nova (V2), lado a lado no menu
for (const [id, def] of Object.entries(V1)) {
  const i = TRACKS.findIndex((t) => t.id === def.id), v2 = TRACKS[i];
  TRACKS.splice(i + 1, 0, { ...v2, id, name: v2.name + ' V1', subtitle: 'Versão original', def });
  v2.name += ' V2'; v2.subtitle = 'Ruas reais';
}
// 1.2.6: a selecao mostra duas fileiras: com pontos de estilo e sem (as V1, como eram antes do estilo)
for (const t of TRACKS) t.row = t.def?.noStyle ? 1 : 0;

// 1.2.4: mapa com arte em host/maps/<id>.jpg (inteiro), <id>-ruina.jpg (destruido, mesmo enquadramento) e <id>-mini.jpg (480x288):
// a selecao mostra a arte no lugar do tracado e o carregamento vai da inteira para a destruida
const MAP_ART = new Set(['rio', 'europa', 'fazenda']);
for (const t of TRACKS) if (t.def) {
  if (MAP_ART.has(t.id)) {
    const at = (f) => new URL('./maps/' + t.id + f + '.jpg', import.meta.url).href;
    t.art = { whole: at(''), ruin: at('-ruina') };
    t.photo = t.art.whole;
  } else t.photo = new URL('./maps/' + t.id + '-foto.jpg', import.meta.url).href; // foto tirada no jogo (tools/shot-menu.mjs)
  t.thumb = new URL('./maps/' + t.id + '-mini.jpg', import.meta.url).href;
  t.padThumb = '../host/maps/' + t.id + '-mini.jpg'; // relativo a /pad/
}
const CHAMP_LENS = [1, 3, 5]; // pistas por campeonato (corrida)

// Pistas importadas do SRB2Kart (opcionais): tools/srb2kart/build.js gera public/tracks/srb2kart/index.json a partir do jogo instalado.
const REMOTE_BASE = (document.baseURI.includes('/host/') ? '../' : '') + 'tracks/srb2kart/';
// So existem no PC (a pasta esta no .gitignore): no site publico nao pedir, para nao dar 404 no console de quem joga.
const LOCAL_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(location.hostname);
async function loadRemoteTracks() {
  if (!LOCAL_HOST && !qs.has('track') && !qs.has('debug')) return;
  try {
    const r = await fetch(REMOTE_BASE + 'index.json');
    if (!r.ok) return;
    const idx = await r.json();
    const want = qs.get('track');
    // so as pistas que os bots completam (playable); com ?track=<id> a pista pedida entra mesmo assim (teste)
    const list = idx.tracks.filter((t) => t.ok && (t.playable || t.id === want)).map((t) => ({
      id: t.id, icon: 'ring', group: 'sonic', name: t.name, race: true, laps: t.laps, subtitle: t.subtitle || 'SRB2Kart',
      desc: `${t.subtitle || 'SRB2Kart'} · ${t.laps} voltas · ~${Math.round(t.length / 34 / 60 * 10) / 10} min`,
      remote: REMOTE_BASE + t.file,
      thumb: t.thumb ? REMOTE_BASE + t.thumb : '', padThumb: t.thumb ? '../tracks/srb2kart/' + t.thumb : '', // relativo a /pad/ (o servidor redireciona /pad para /pad/)
    }));
    if (list.length) {
      // as pistas do Sonic ficam numa pasta: na raiz do menu aparece so o item-pasta
      const folder = { id: 'folder:sonic', folder: 'sonic', icon: 'ring', name: 'Pistas Sonic', subtitle: `${list.length} pistas`, desc: `Pasta com ${list.length} pistas do SRB2Kart (campeonatos de 1, 3 ou 5 pistas). OK abre a pasta, VOLTAR sai dela.`, thumb: list[0].thumb, padThumb: list[0].padThumb };
      TRACKS.splice(2, 0, folder, ...list);
    }
    if (want) selectTrack(want);
    if (S.phase === 'tracks') refresh();
  } catch {}
}

/** Pistas visiveis no menu: a raiz (sem `group`) ou o conteudo da pasta aberta (`S.folder`). */
// 1.2.6: primeiro a fileira com estilo, depois a sem; 2.x: Rio, Fazenda e Passo primeiro (shared/menuorder.js)
const visibleTracks = () => sortMenu(TRACKS.filter((t) => (S.folder ? t.group === S.folder : !t.group)));
/** Seleciona uma pista pelo id, abrindo a pasta dela se for o caso. */
function selectTrack(id) {
  const i = TRACKS.findIndex((t) => t.id === id);
  if (i < 0) return;
  S.trackIdx = i;
  S.folder = TRACKS[i].group || null;
}
/** Move a selecao `d` posicoes dentro da fileira atual (circular). */
function stepTrack(d) {
  const cur = TRACKS[S.trackIdx], vis = visibleTracks().filter((t) => S.folder || (t.row || 0) === (cur.row || 0)), n = vis.length;
  S.trackIdx = TRACKS.indexOf(vis[(Math.max(0, vis.indexOf(cur)) + d + n) % n]);
}
/** Troca de fileira (com estilo / sem estilo): vai para o mesmo mapa na outra versao; sem par, para o da mesma posicao. */
function stepTrackRow(dir) {
  const cur = TRACKS[S.trackIdx], vis = visibleTracks();
  if (S.folder) { stepTrack(dir); return; }
  const mine = vis.filter((t) => (t.row || 0) === (cur.row || 0)), other = vis.filter((t) => (t.row || 0) !== (cur.row || 0));
  if (!other.length) return;
  const next = other.find((t) => t.def && t.def.id === cur.def?.id) || other[Math.min(other.length - 1, mine.indexOf(cur))];
  S.trackIdx = TRACKS.indexOf(next);
}

const ui = new UI();
const audio = new GameAudio();
let soundPoint;
document.addEventListener('visibilitychange', () => { if (document.hidden) audio.motors?.stop(); else keepAwake(); });
// 1.1.1: TV/PC sem descanso de tela nem suspensao durante a partida (a tela principal sumia e os celulares viam "desconectada")
let wake = null;
function keepAwake() {
  if (!navigator.wakeLock || wake || document.hidden) return;
  navigator.wakeLock.request('screen').then((w) => { wake = w; w.addEventListener('release', () => { wake = null; }); }).catch(() => {});
}
addEventListener('pointerdown', keepAwake, { passive: true });
addEventListener('keydown', keepAwake);
keepAwake();
// O navegador so libera o som depois de um clique, toque ou tecla NESTA tela. Quem comeca pelo celular nunca clicou aqui:
// qualquer gesto destrava, e enquanto o som estiver preso um aviso pede o clique.
for (const ev of ['pointerdown', 'keydown', 'touchstart']) document.addEventListener(ev, () => { if (S.phase !== 'splash' || audio.ctx) audio.init(); }, { capture: true, passive: true });
const soundHint = Object.assign(document.createElement('div'), { id: 'soundhint', textContent: 'Clique ou toque nesta tela para ligar o som' });
soundHint.insertAdjacentHTML('afterbegin', icon('soundOff') + ' ');
soundHint.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:60;padding:10px 18px;border-radius:12px;background:rgba(10,14,30,.88);color:#ffd23a;font:700 18px system-ui,sans-serif;display:none;pointer-events:none';
document.body.appendChild(soundHint);
setInterval(() => { soundHint.style.display = S.phase !== 'splash' && (!audio.ctx || audio.ctx.state !== 'running') ? 'block' : 'none'; soundHint.classList.toggle('corner', S.phase === 'tracks'); }, 500);
const kbd = new Keyboard();

const mutesEl = document.getElementById('mutes');
/** Mostra os botoes de musica/som apenas quando ha musica ou som tocando (durante a corrida). */
const syncMutes = () => { if (mutesEl) mutesEl.hidden = capture || S.phase !== 'game'; };
for (const [id, kind, on, off] of [['mute-music', 'music', 'music', 'musicOff'], ['mute-sfx', 'sfx', 'sound', 'soundOff']]) {
  const b = document.getElementById(id);
  const sync = () => { const m = audio.mute[kind]; b.classList.toggle('off', m); b.innerHTML = icon(m ? off : on); b.setAttribute('aria-pressed', m); };
  b.addEventListener('click', () => { audio.setMuted(kind, !audio.mute[kind]); sync(); b.blur(); });
  sync();
}

// Motor 3D (Three.js + render/*) carregado em segundo plano depois que a tela inicial aparece, para abrir o site rapido
let sc = null, fx = null, actors = null, debris = null, scrap = null, dbg = null, editor = null;
let buildWorld = null, buildMapWorld = null, preloadMapAssets = null;
let engPromise = null;
function ensureEngine() {
  if (sc) return Promise.resolve(sc);
  if (!engPromise) {
    engPromise = import('./render/engine.js').then(({ createEngine }) => {
      const e = createEngine(document.getElementById('gl'), quality, {
        getGame: () => S.game,
        getTrackId: () => TRACKS[S.trackIdx].id,
        baseDef: (id) => TRACKS.find((t) => t.id === id).def,
        applyTrack: () => { if (S.game) startGame({ skipIntro: true }); },
      });
      ({ sc, fx, actors, debris, scrap, dbg, editor, buildWorld, buildMapWorld, preloadMapAssets } = e);
      debris.probe = scrap.probe = debrisProbe;
      debris.collide = scrap.collide = (p, px, py, pz) => bounce(S.game?.track, p, px, py, pz, groundY);
      dbg.onToggle = (on) => {
        ui.setDebug(on);
        if (!on) {
          editor.hide();
          const cur = TRACKS[S.trackIdx];
          if (S.phase === 'tracks' && (S.folder || cur?.folder || cur?.group)) { S.folder = null; selectTrack('test'); }
        }
        if (S.phase === 'tracks') refresh();
      };
      ui.debug = dbg.on;
      window.__sc = sc;
      window.__dbg = dbg;
      window.__ed = editor;
      if (dbg.on && S.phase === 'splash') ui.splash();
      return sc;
    });
  }
  return engPromise;
}
let world = null;
let trapsView = null; // arvores-armadilha (render/traps.js)
let bigView = null; // estruturas das acoes grandes (render/bigactions.js)

const S = {
  phase: 'splash',
  code: '',
  devices: new Map(), // id -> { id, name, connected, steer, fireHeld, fireQueued, away, rtt, sent }
  bots: new Map(), // color -> { color }
  kbd: null, kbdPaint: null, kbdBody: null,
  masterId: -1,
  cupIdx: 1,
  geysers: [],
  trackIdx: Math.max(0, TRACKS.findIndex((t) => t.id === (qs.get('track') || 'rio'))), // o Rio abre selecionado
  folder: null, // pasta aberta no seletor de circuitos (ex.: 'sonic')
  ips: [],
  ipIdx: 0,
  port: location.port || 80,
  game: null,
  brains: new Map(),
  difficulty: 'medium', // dificuldade dos bots: easy | medium | hard
  paused: false,
  names: new Map(),
  resultsTimer: 0,
  champLen: 1, // pistas do proximo campeonato (CHAMP_LENS)
  champ: null, // Championship em andamento (so corridas)
  preload: null, // { id, p } proxima pista ja baixando
  camMode: 'classic', // a TV mostra sempre a camera compartilhada (1.2.5); 'split' so nas ferramentas de medicao (tools/)
  kcams: new Map(), // id -> KartCamera (so visual)
};


// ---------------------------------------------------------------- jogadores
const phoneName = (d) => d.name || `Jogador ${d.id + 1}`;
function usedColors() {
  const u = new Set(S.devices.keys());
  for (const c of S.bots.keys()) u.add(c);
  if (S.kbd !== null) u.add(S.kbd);
  return u;
}
function freeColor() {
  const u = usedColors();
  for (let i = MAX_PLAYERS - 1; i >= 0; i--) if (!u.has(i)) return i;
  return -1;
}
function addBot() {
  const c = freeColor();
  if (c >= 0) S.bots.set(c, { color: c });
}
function removeBot() {
  const keys = [...S.bots.keys()].sort((a, b) => a - b);
  if (keys.length) S.bots.delete(keys[0]);
}
function slots() {
  const out = Array(MAX_PLAYERS).fill(null);
  for (const d of S.devices.values()) out[d.id] = { kind: 'phone', paint: d.paint, body: d.body, name: phoneName(d), avatar: d.avatar, master: d.id === S.masterId, connected: d.connected };
  for (const c of S.bots.keys()) out[c] = { kind: 'bot', name: 'Bot ' + COLORS[c].name };
  if (S.kbd !== null) out[S.kbd] = { kind: 'kbd', paint: S.kbdPaint, body: S.kbdBody, name: 'Teclado' };
  return out;
}
function participants() {
  const list = [];
  slots().forEach((s, i) => {
    if (!s) return;
    if (s.kind === 'phone' && !s.connected) return;
    list.push({ id: i, color: i, paint: s.paint ?? i, body: s.body ?? null, name: s.name, isBot: s.kind === 'bot', kind: s.kind });
  });
  return list;
}

// ---------------------------------------------------------------- rede
const net = new HostNet({
  onStatus: () => {},
  onRoom: (code) => { S.code = code; refresh(); },
  onConnect: (m) => {
    let d = S.devices.get(m.id);
    if (!d) { d = { id: m.id, name: '', connected: true, steer: 0, fireHeld: false, fireQueued: false, away: false, rev: false, rtt: 0, sent: '' }; S.devices.set(m.id, d); }
    d.seq = undefined; // o celular que recarrega recomeca a contagem
    d.connected = true; d.name = m.name || d.name; d.paint = cleanPaint(m.paint); d.body = cleanBody(m.body); d.avatar = cleanAvatar(m.avatar ?? d.avatar); d.sent = '';
    if (S.bots.has(m.id)) { S.bots.delete(m.id); addBot(); }
    if (S.kbd === m.id) { S.kbd = null; const c = freeColor(); if (c >= 0) S.kbd = c; }
    audio.play('join');
    refresh();
  },
  onDisconnect: (m) => {
    const d = S.devices.get(m.id);
    if (!d) return;
    if (m.gone || S.phase !== 'game') S.devices.delete(m.id);
    else { d.connected = false; d.steer = 0; }
    refresh();
  },
  onMaster: (id) => { S.masterId = id; refresh(); },
  onInput: (r) => {
    const d = S.devices.get(r.id);
    if (!d) return;
    if (lateInput(r.seq, d.seq)) return;
    d.seq = r.seq;
    if (r.steer && r.steer !== d.steer) d.tap = r.steer; // toque mais curto que um quadro da tela tambem conta
    d.steer = r.steer;
    const fire = !!(r.buttons & BTN_FIRE);
    if (fire && !d.fireHeld) d.fireQueued = true;
    d.fireHeld = fire;
    const trap = !!(r.buttons & BTN_TRAP);
    if (trap && !d.trapHeld) d.trapQueued = true;
    d.trapHeld = trap;
    d.away = !!(r.buttons & BTN_AWAY);
    d.rev = !!(r.buttons & BTN_REV);
  },
  onFrom: (id, m) => {
    const d = S.devices.get(id);
    if (!d) return;
    if (m.t === 'menu' && id === S.masterId) nav(m.k, m.i, true);
    else if (m.t === 'rtt') d.rtt = m.ms;
    else if (m.t === 'view3d') d.view3d = !!m.on; // o celular ligou/desligou a camera de kart
    else if (m.t === 'profile') { d.name = String(m.name || '').slice(0, 14); d.paint = cleanPaint(m.paint); d.body = cleanBody(m.body); d.avatar = cleanAvatar(m.avatar); refresh(); }
  },
});
net.connect();

const vib = (id, pattern) => { if (S.devices.has(id)) net.sendTo(id, { t: 'vib', p: pattern }); };

/** Hora do dia do mapa com noite (Europa): 0 no por do sol, 1 na noite fechada; anda com o lider da corrida e nunca volta. */
function nightOf(g) {
  const p = Math.max(0, ...g.cars.map((c) => c.progress)) / (g.track.length * (g.track.def.laps ?? 3)), t = Math.min(1, Math.max(0, (p - 0.12) / 0.5));
  return (g.nightK = Math.max(g.nightK || 0, t * t * (3 - 2 * t)));
}
/** Estado das rotas para o celular (sim/routes.js `apply`), em passos largos para nao reenviar a cada quadro. */
function routeState(g) {
  const R = g.routes, step = (t) => (t < DOOR.opening ? 0 : t < DOOR.open ? DOOR.opening : DOOR.open);
  return { d: R.d.map(Number), doors: [...R.doors].map(([n, t]) => [n, step(t)]), f: R.floodT < 0 ? -1 : Math.min(FLOOD.rise, Math.floor(R.floodT / 3) * 3), k: Math.round(nightOf(g) * 20) / 20, bk: [...R.broken].map((b) => R.track.branches.indexOf(b)) };
}
function phoneView(id) {
  const d = S.devices.get(id);
  const isMaster = id === S.masterId;
  const pc = COLORS[d?.paint ?? id] || COLORS[id]; // cor do celular = pintura escolhida do carro (1.1.1)
  const base = { t: 'st', color: pc.hex, cname: pc.name, name: phoneName(d), master: isMaster };
  // camera de kart no celular: pista e carros da corrida (so pistas de curva; o celular decide se aguenta)
  const g = S.game;
  if (g && !g.track.map && (S.phase === 'game' || S.phase === 'intro' || S.phase === 'loading') && g.carById(id)) {
    const mc = g.carById(id);
    // a camera do celular fica sempre ligada, escura; `off` (fora da pista, kartTick) clareia e poe a borda vermelha
    const off = !!d?.kart?.off;
    base.v3d = { track: TRACKS[S.trackIdx].id, me: id, seed: g.seed ?? 1, off, cars: g.cars.map((c) => [c.id, c.paint ?? c.color, c.body ?? c.id % CARS.length]) }; // carroceria igual a da TV (kindOf); com `?? 0` a carcaca de um bot nao achava o lote e o desenho quebrava
    // acao grande: a cena aparece em todos os celulares (camera 3D ligada durante ela)
    if (S.cine) base.v3d.cine = { i: S.cine.i, simT: Math.round(S.cine.simT * 100) / 100 };
    const down = g.big?.sites.filter((t) => t.state === 'down').map((t) => t.i);
    if (down?.length) base.v3d.big = down;
    if (g.routes?.on) base.v3d.rt = routeState(g);
  }
  if (S.phase === 'game' && S.game) {
    const c = S.game.carById(id);
    if (c) return { ...base, mode: S.paused && isMaster ? 'menu' : c.alive ? 'drive' : 'dead', item: c.item ? ITEM_LABEL[c.item] + '|' + c.item : null, bar: Math.floor((c.bar || 0) * 8) / 8, nosty: !!S.game.track.def?.noStyle, trap: S.game.big.canTrigger(c) ? 'big' : S.game.traps.canTrigger(c) ? S.game.traps.bestTarget(c, S.game).kind : false, act: actName(S.game, c), pts: S.game.points.get(id), title: S.paused ? 'Jogo pausado' : '' };
    return { ...base, mode: 'wait', title: 'Aguardando a próxima partida' };
  }
  if (S.phase === 'loading' || S.phase === 'intro') {
    const intro = S.phase === 'intro';
    return { ...base, mode: intro && isMaster ? 'menu' : 'wait',
      title: (intro ? 'Sobrevoo · ' : 'Carregando · ') + TRACKS[S.trackIdx].name, ok: 'PULAR ▸' };
  }
  const titles = { splash: 'Clique na tela principal', lobby: 'Lobby: ◂ ▸ bots · ▴▾ dificuldade · OK escolher copa', cups: 'Escolha a copa', tracks: 'Escolha o circuito', results: 'Fim de jogo: OK volta ao lobby' };
  const v = { ...base, mode: isMaster ? 'menu' : 'wait', title: titles[S.phase] || '' };
  if (S.phase === 'cups') v.info = { name: CUPS[S.cupIdx].name, sub: CUPS[S.cupIdx].desc };
  else if (S.phase === 'tracks') {
    const t = TRACKS[S.trackIdx], vis = visibleTracks();
    v.title = `${S.folder ? 'Pasta Sonic' : t.row ? 'Sem pontos de estilo' : 'Com pontos de estilo'} · ◂ ▸ mapa${S.folder ? '' : ' · ▴ ▾ fileira'}`;
    v.info = { name: t.name, sub: t.locked ? 'Em breve' : t.subtitle || '', thumb: t.padThumb || '', extra: t.race ? `${t.laps} voltas · campeonato: ${S.champLen} ${S.champLen > 1 ? 'pistas' : 'pista'} (▴▾)` : '' };
    v.ok = t.locked ? 'EM BREVE' : t.folder ? 'ABRIR ▸' : 'COMEÇAR';
  } else if (S.phase === 'results' && S.champ) {
    v.title = S.champ.isLast ? 'Fim do campeonato' : `Pista ${S.champ.round}/${S.champ.tracks.length} concluída`;
    v.ok = S.champ.isLast ? 'LOBBY' : 'PRÓXIMA ▸';
  } else if (S.phase === 'lobby') v.ok = 'COPAS ▸';
  return v;
}
function syncPhone(d) {
  if (!d.connected) return;
  const view = phoneView(d.id);
  const v = JSON.stringify(view);
  if (v !== d.sent) { d.sent = v; net.sendTo(d.id, view); }
}
/** Legenda da acao que o botao dispara agora (2 a 3 palavras): `short` da frente de acoes; sem ele, o nome do lugar. */
function actName(g, c) {
  const a = !g.big.canTrigger(c) && g.traps.canTrigger(c) ? g.traps.bestTarget(c, g) : null;
  const n = g.big.canTrigger(c) ? g.big.bestSite(c, g)?.name : a?.t ? a.t.name : a?.p ? BOMB_NAMES[a.p.type] || 'Explosivo' : '';
  return n ? String(n).split(/\s+/).slice(0, 3).join(' ') : '';
}
function syncPhones() { for (const d of S.devices.values()) syncPhone(d); }
setInterval(syncPhones, 120);
// 1.2.3: a camera de kart do celular fica ligada a corrida toda, escurecida; fora da pista ela clareia com borda vermelha
// ou em atalho ela clareia com borda vermelha (sim/kartshow.js, com histerese).
let kartLast = 0;
const KART_PLAYING = new Set(['RACING', 'LAST_STAND']);
function kartTick() {
  const now = performance.now(), dt = kartLast ? Math.min(0.2, (now - kartLast) / 1000) : 0.05;
  kartLast = now;
  const g = S.game;
  if (S.paused) return; // pausado: congela
  const live = g && !g.track.map && S.phase === 'game' && KART_PLAYING.has(g.state);
  for (const d of S.devices.values()) {
    const st = d.kart || (d.kart = newKartOff()), was = st.off;
    const c = live && g.carById(d.id);
    if (!c || !c.alive || c.state === 'falling') { st.off = false; st.t = 0; }
    // fora do caminho oficial da TV, ou ficou para tras e sumiu do quadro (Plano 4.0: antes seguia escura na contagem do corte)
    else kartOffStep(st, c.place === 'off' || c.place === 'shortcut' || c.place === 'closed' || (S.camMode !== 'split' && !g.camera.onScreen(c)), dt);
    if (st.off !== was) syncPhone(d); // envia na hora (nao espera o proximo syncPhones)
  }
}
// estado da corrida para os celulares com a camera de kart ligada: ~20x/s
let viewBuf = null, viewTick = 0;
setInterval(() => {
  kartTick();
  const g = S.game;
  if (!g || g.track.map || (S.phase !== 'game' && S.phase !== 'intro')) return;
  viewTick++;
  let built = false, b64 = null;
  const wsOk = net.wsClear(16384);
  for (const d of S.devices.values()) {
    if (!d.connected || !d.view3d) continue;
    if (!built) { viewBuf = encodeViewState(g.cars, g.time || 0, viewBuf); built = true; }
    if (net.hasDirect(d.id)) { net.sendDirect(d.id, viewBuf); continue; }
    // sem canal direto (WebSocket TCP): evita saturar o socket compartilhado com o controle quando o celular esta escuro (na TV)
    if (!wsOk) continue;
    const focused = !!d.kart?.off || !!S.cine;
    if (!focused && viewTick % 2 !== 0) continue; // ~10 Hz no escuro via WS; 20 Hz fora da pista ou cena
    if (b64 === null) b64 = btoa(String.fromCharCode(...new Uint8Array(viewBuf)));
    net.sendTo(d.id, { t: 'vs', b: b64 });
  }
  if (built && ++worldTick % 2 === 0) { // ~10x/s: poderes, carcacas, arvores e explosoes (so o que mudou; tudo a cada 1 s)
    const msg = worldSnap(g, worldTick % 20 === 0);
    let parsed = null;
    for (const d of S.devices.values()) if (d.connected && d.view3d) {
      if (net.hasDirect(d.id)) net.sendDirect(d.id, msg);
      else if (wsOk && (d.kart?.off || S.cine || worldTick % 4 === 0)) net.sendTo(d.id, parsed || (parsed = JSON.parse(msg)));
    }
  }
}, 50);
// O canal direto nao reenvia o que se perde: por isso o envio completo a cada segundo.
let worldTick = 0;
const worldLast = new Map(), phoneFx = [];
const ITEM_KEYS = ['boxes', 'mines', 'missiles', 'mortars', 'oils', 'trails', 'claws', 'lasers', 'shocks'];
const SNAP_DROP = new Set(['near', 'hit', 'ref', 'cols', 'track', 'game', 'rng']);
const snapRep = (k, v) => (SNAP_DROP.has(k) || v instanceof Set || v instanceof Map ? undefined : typeof v === 'number' ? Math.round(v * 100) / 100 : v);
/** Arvores, pedras e objetos destruidos ate agora: [tipo, idx, queimado]. */
function deadScenery(sc) {
  const out = [], seen = new Set();
  for (const c of sc?.colliders || []) if (c.dead && !seen.has(c.ref)) { seen.add(c.ref); out.push([c.kind, c.idx, c.ref.burnt ? 1 : 0]); }
  return out;
}
function worldSnap(g, full) {
  const parts = [];
  const add = (k, json) => { if (full || worldLast.get(k) !== json) { worldLast.set(k, json); parts.push(`"${k}":${json}`); } };
  for (const k of ITEM_KEYS) add(k, JSON.stringify(g.items[k] || [], snapRep));
  // `from` (carro de origem): sem ele a carroceria da carcaca sem `body` saia NaN no celular e o lote quebrava (setColorAt)
  add('hulks', JSON.stringify(g.hulks.map((h) => ({ x: h.x, y: h.y, z: h.z, q: h.q, state: h.state, fall: h.fall, paint: h.paint, color: h.color, body: h.body, from: h.from })), snapRep));
  add('traps', JSON.stringify((g.traps?.sites || []).map((t) => [t.state, Math.round(t.t * 100) / 100])));
  add('scn', JSON.stringify(deadScenery(g.track.scenery))); // cenario destruido na partida: o celular apaga o mesmo (e quem entra depois tambem)
  // 1.2: garra (o que vai no teto) e arremessos em voo; sem `t`/`age` que mudam todo passo (o diff so manda o que mudou)
  add('cargo', JSON.stringify(g.cars.filter((c) => c.cargo).map((c) => [c.id, c.cargo.kind, c.cargo.prop ?? 0, c.cargo.idx ?? -1, c.cargo.boom ? 1 : 0, c.cargo.critter ?? 0])));
  add('throws', JSON.stringify((g.items.throws || []).map((p) => (p.loot
    ? { kind: p.kind, loot: 1, x: p.x, y: p.y, z: p.z }
    : { kind: p.kind, prop: p.prop, idx: p.idx, boom: p.boom ? 1 : 0, critter: p.critter, x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz, age: p.age })), snapRep));
  parts.push(`"lb":${Math.round(g.hazards?.lapBest || 0)}`);
  if (phoneFx.length) parts.push(`"fx":${JSON.stringify(phoneFx.splice(0))}`);
  return `{"t":"w",${parts.join(',')}}`;
}

// ---------------------------------------------------------------- menus
async function loadIps() {
  if (window.RW?.static) { refresh(); return; }
  try {
    // a raiz do app (sem /host/index.html), como o padUrl: funciona com prefixo (/racing-wars/) e em /host/
    const r = await (await fetch(new URL('api/lan', document.baseURI.replace(/host\/(index\.html)?$/, '')))).json();
    S.ips = r.ips; S.port = r.port;
  } catch {}
  refresh();
}
loadIps();

function padUrl() {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  // o codigo vem do servidor (onRoom); ate la o QR nao e mostrado
  const code = S.code || '';
  // dominio publico (ou proxy com prefixo): a URL do celular sai da propria pagina, qualquer que seja o prefixo
  const pad = new URL('pad/', document.baseURI.replace(/host\/(index\.html)?$/, ''));
  if (!local || location.protocol === 'https:') {
    return { base: pad.host + pad.pathname.replace(/\/pad\/$/, ''), url: `${pad.href}?room=${code}` };
  }
  // rede local: troca localhost pelo IP da maquina para o celular alcancar
  const host = S.ips[S.ipIdx] ? `${S.ips[S.ipIdx]}:${S.port}` : location.host;
  return { base: host, url: `http://${host}${pad.pathname}?room=${code}` };
}

function refresh() {
  if (S.phase === 'splash') ui.splash();
  else if (S.phase === 'lobby') {
    const p = padUrl();
    const m = S.devices.get(S.masterId);
    ui.lobby({
      qr: S.code ? qrSvg(p.url) : '', code: S.code || '····', padUrl: `${p.base}/pad`,
      slots: slots(), bots: S.bots.size, difficulty: DIFFICULTY_LABEL[S.difficulty], kbd: S.kbd !== null, masterName: m ? phoneName(m) : '',
      ips: S.ips.length, ipIdx: S.ipIdx,
    });
  } else if (S.phase === 'cups') ui.cups(CUPS, S.cupIdx);
  else if (S.phase === 'tracks') { const vis = visibleTracks(); ui.tracks(vis, Math.max(0, vis.indexOf(TRACKS[S.trackIdx])), S.champLen, S.folder); }
  syncPhones();
}

function goto(phase) {
  S.phase = phase;
  syncMutes();
  refresh();
}

function cycleDifficulty(step) {
  const i = DIFFICULTY_ORDER.indexOf(S.difficulty);
  S.difficulty = DIFFICULTY_ORDER[(i + step + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length];
  refresh();
}

function nav(k, idx, fromPhone = false) {
  if (S.phase === 'splash') {
    if (k === 'ok' || k === 'pick') { audio.init(); goto('lobby'); }
    return;
  }
  audio.init();
  if (S.phase !== 'game') audio.play('menu');
  switch (S.phase) {
    case 'loading':
      if (k === 'back') cancelStart();
      return;
    case 'intro':
      if (k === 'back') cancelStart();
      else if (k === 'ok') beginCountdown();
      return;
    case 'lobby':
      if (k === 'right') { if (participants().length < MAX_PLAYERS) addBot(); refresh(); }
      else if (k === 'left') { removeBot(); refresh(); }
      else if (k === 'up' || k === 'down') cycleDifficulty(k === 'up' ? 1 : -1);
      else if (k === 'ok') goto('cups');
      else if (k === 'back') goto('splash');
      break;
    case 'cups':
      if (k === 'left' || k === 'up') { S.cupIdx = (S.cupIdx + CUPS.length - 1) % CUPS.length; refresh(); }
      else if (k === 'right' || k === 'down') { S.cupIdx = (S.cupIdx + 1) % CUPS.length; refresh(); }
      else if (k === 'pick') { S.cupIdx = idx; refresh(); }
      else if (k === 'ok') goto('tracks');
      else if (k === 'back') goto('lobby');
      break;
    case 'tracks':
      if (k === 'left') { stepTrack(-1); refresh(); }
      else if (k === 'right') { stepTrack(1); refresh(); }
      else if (k === 'up') { stepTrackRow(-1); refresh(); }
      else if (k === 'down') { stepTrackRow(1); refresh(); }
      else if (k === 'champ') {
        if (TRACKS[S.trackIdx].race) { S.champLen = CHAMP_LENS[(CHAMP_LENS.indexOf(S.champLen) + 1) % CHAMP_LENS.length]; refresh(); }
      }
      else if (k === 'pick') {
        const picked = visibleTracks()[idx];
        const nextIdx = TRACKS.indexOf(picked);
        if (nextIdx === S.trackIdx && !picked.locked) {
          if (picked.folder) { S.folder = picked.folder; S.trackIdx = TRACKS.findIndex((x) => x.group === picked.folder); refresh(); }
          else startGame();
        } else {
          S.trackIdx = nextIdx;
          refresh();
        }
      }
      else if (k === 'ok') {
        const t = TRACKS[S.trackIdx];
        if (t.folder) { S.folder = t.folder; S.trackIdx = TRACKS.findIndex((x) => x.group === t.folder); refresh(); }
        else if (!t.locked) startGame();
      }
      else if (k === 'back') {
        if (S.folder) { S.trackIdx = TRACKS.findIndex((x) => x.folder === S.folder); S.folder = null; refresh(); }
        else goto('cups');
      }
      break;
    case 'game':
      // 1.1.3: menu de pausa (continuar, reiniciar a corrida, sair), navegado com cima/baixo e OK
      if (k === 'back' && !S.paused) { S.paused = true; S.pauseSel = 0; ui.pause(S.pauseSel); audio.motors?.stop(); audio.play('pause'); audio.setPaused(true); }
      else if (S.paused && (k === 'up' || k === 'down' || k === 'left' || k === 'right')) { S.pauseSel = (S.pauseSel + (k === 'up' || k === 'left' ? 2 : 1)) % 3; ui.pause(S.pauseSel); audio.play('menu'); }
      else if (S.paused && typeof k === 'string' && k.startsWith('pause:')) { S.pauseSel = Number(k.slice(6)) || 0; pausePick(); }
      else if (S.paused && k === 'ok') pausePick();
      else if (S.paused && k === 'back') { S.paused = false; ui.clear(); audio.setPaused(false); audio.play('resume'); }
      break;
    case 'results':
      if (k === 'ok' && S.champ && !S.champ.isLast) nextRace();
      else if (k === 'ok' || k === 'back') quitToLobby();
      break;
  }
  syncPhones();
}
ui.nav = nav;
kbd.onNav = (k, repeat) => {
  if (S.phase === 'game' && !S.paused && k !== 'back') return;
  if (k === 'back' && repeat) return;
  if (!repeat || S.phase !== 'game') nav(k);
};
kbd.onKey = (ch) => {
  if (S.phase === 'lobby') {
    if (ch === 'b') { if (participants().length < MAX_PLAYERS) addBot(); refresh(); }
    else if (ch === 'k') { if (S.kbd !== null) S.kbd = null; else { const c = freeColor(); if (c >= 0) S.kbd = c; } refresh(); }
    else if (ch === 'v' && S.kbd !== null) {
      S.kbdPaint = ((S.kbdPaint ?? S.kbd) + 1) % COLORS.length;
      refresh();
    }
    else if (ch === 'x' && S.kbd !== null) { S.kbdBody = ((S.kbdBody ?? S.kbd % CARS.length) + 1) % CARS.length; refresh(); }
    else if (ch === 'g') cycleDifficulty(1);
    else if (ch === 'i') { S.ipIdx = (S.ipIdx + 1) % Math.max(1, S.ips.length); refresh(); }
  }
  if (S.phase === 'game' && ch === 'p') nav('back');
};

// ---------------------------------------------------------------- partida
/** Baixa o JSON de uma pista remota (usa a pre-carga se for a mesma). */
async function fetchTrackData(entry) {
  if (S.preload && S.preload.id === entry.id) { const p = S.preload.p; S.preload = null; return p; }
  return (await fetch(entry.remote)).json();
}

/** Pre-carga da proxima pista do campeonato enquanto a atual e disputada. */
function preloadNext() {
  const id = S.champ && S.champ.nextTrackId;
  const entry = id && TRACKS.find((t) => t.id === id);
  if (!entry || !entry.remote || (S.preload && S.preload.id === id)) return;
  const p = fetch(entry.remote).then((r) => r.json());
  S.preload = { id, p };
  p.then((d) => preloadMapAssets?.(d, REMOTE_BASE)).catch(() => { if (S.preload && S.preload.id === id) S.preload = null; });
}

/** Proxima pista do campeonato (botao PROXIMA da tela de resultados). */
function nextRace() {
  if (!S.champ || !S.champ.advance()) { quitToLobby(); return; }
  selectTrack(S.champ.trackId);
  ui.bannerClear();
  ui.clearHud();
  startGame({ next: true });
}

// Duas animações dão ao navegador um quadro completo para pintar a etapa
// antes de executar a próxima tarefa síncrona de construção do cenário.
function paint() {
  // Uma aba em segundo plano pode passar minutos sem requestAnimationFrame.
  if (document.hidden) return Promise.resolve();
  return new Promise(resolve => {
    const done = () => {
      document.removeEventListener('visibilitychange', done);
      resolve();
    };
    document.addEventListener('visibilitychange', done);
    requestAnimationFrame(() => requestAnimationFrame(done));
  });
}
let generation = 0, tourTime = 0, tourCut = -1;

function cancelStart() {
  generation++;
  ui.clear();
  quitToLobby('tracks');
}

async function startGame(opts = {}) {
  if (S.phase === 'loading' || S.phase === 'intro') return;
  const token = ++generation;
  const entry = TRACKS[S.trackIdx];
  const stage = async text => {
    if (token !== generation) return false;
    ui.trackLoading(entry, text);
    if (!capture) await paint();
    return token === generation;
  };
  S.phase = 'loading';
  ui.clearHud();
  ui.bannerClear();
  syncPhones();
  try {
    if (!await stage('Preparando a pista…')) return;
    await ui.artReady(); // as duas artes decodificadas: a transicao comeca antes do trabalho pesado
    if (token !== generation) return;
    await ensureEngine();
    if (token !== generation) return;
    await prepareGame(entry, opts, stage);
  } catch (error) {
    if (token !== generation) return;
    console.error(error);
    cancelStart();
    ui.toast('Falha ao carregar a pista. Tente novamente.');
  }
}

async function prepareGame(entry, opts, stage) {
  if (participants().length < 2) while (participants().length < 4 && freeColor() >= 0) addBot();
  const list = participants();
  let track;
  if (opts.track) track = opts.track; // reinicio: a pista ja montada (o Game novo restaura o cenario dela)
  else if (entry.remote) {
    const data = await fetchTrackData(entry);
    if (!await stage('Montando o circuito…')) return;
    track = buildMapTrack(data);
  } else {
    const def = (dbg.on && editor.trackOverride(entry.id)) || entry.def; // debug: pista editada
    track = buildTrack(def);
  }
  const music = capture ? null : audio.prepareTrack(track.def.music); // em paralelo com a montagem
  const cup = CUPS[S.cupIdx].id;
  // pistas do SRB2Kart sao corridas (voltas, colocacao, renasce); as locais seguem na sobrevivencia
  const mode = entry.race ? 'race' : 'survival';
  if (!opts.next) {
    const ids = playlistFrom(TRACKS.filter((t) => t.race).map((t) => t.id), entry.id, S.champLen);
    S.champ = entry.race ? new Championship(ids, list.map((p) => p.id)) : null;
    S.preload = null;
  }
  if (!await stage('Montando o cenário…')) return;
  const seed = (Math.random() * 1e9) | 0;
  const game = new Game(list, { track, cup, seed, aspect: sc.size.aspect, mode });
  game.seed = seed; // o celular com camera de kart refaz os perigos com a mesma semente
  for (const c of game.cars) { const p = list.find((q) => q.id === c.id); c.paint = p?.paint ?? c.color; c.body = p?.body ?? null; }
  S.game = game;
  game.critterAt = (x, z, r) => world?.living?.grab(x, z, r) ?? null; // 1.1.2: a garra pega pessoa ou bicho (bonecos da TV)
  S.geysers = [];
  S.paused = false;
  audio.setPaused(false);
  S.names = new Map(list.map((p) => [p.id, p.name]));
  S.avatars = new Map(list.map((p) => [p.id, S.devices.get(p.id)?.avatar || '']));
  S.kinds = new Map(list.map((p) => [p.id, p.kind]));
  S.kcams.clear();
  const rng = makeRng(game.rng() * 1e9);
  S.brains = new Map(list.filter((p) => p.isBot).map((p) => [p.id, makeBrain(rng, null, S.difficulty)]));
  if (world) {
    sc.scene.remove(world.group);
    sc.forgetWorld?.(world.group);
    const geometries = new Set();
    world.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.isMesh) geometries.add(o.geometry);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const m of world.matClones || []) m.dispose();
  }
  sc.resetQuality?.();
  resolution(0);
  sc.applyTheme(track.theme);
  if (track.map && track.map.d.skyTex) sc.setSkyImage(`${REMOTE_BASE}tex/t_SKY${track.map.d.sky}.png`);
  world = track.map ? buildMapWorld(track, { base: REMOTE_BASE }) : buildWorld(track, quality);
  world.matClones = sc.splitSharedMaterials(world.group);
  if (track.def.lab) buildLabSigns(track, world.group); // Campo de Provas: nomes no chao
  bigView = track.def.bigActions?.length ? new BigView(track, world.group, (x, z) => (track.terrain ? track.terrain.heightAt(x, z) : 0)) : null;
  S.cine = S.cineNext = null;
  trapsView = buildTraps(game, world.group, {
    land: (t) => { // o tronco bateu no chao: tremor, poeira ao longo dele e o estalo
      if (!onScreen(t.bx, t.y + 2, t.bz, 16)) return;
      const k = t.kind || 'tree';
      // 1.1.2: som e poeira de acordo com o que caiu
      if (k === 'tree') audio.play('treeFall');
      else if (k === 'facade' || k === 'crane') { audio.boom('collapse'); audio.hit('wall', 1); }
      else if (k === 'tires') audio.hit('can', 0.8);
      else audio.hit('metal', 1);
      S.game.camera.shake = Math.max(S.game.camera.shake, k === 'tires' ? 0.8 : 2.2);
      const dust = k === 'facade' ? [0.62, 0.5, 0.42] : k === 'tank' ? [0.75, 0.82, 0.9] : [0.55, 0.45, 0.32];
      for (const m of t.circles) if (Math.random() < 0.7) { fx.dust(m.x, m.z, dust, t.y); if (k === 'tree' && Math.random() < 0.4) fx.leaves(m.x, m.z, 0.6, false, t.y); }
      if (k === 'tank') for (const m of t.circles) fx.splash(m.x, m.z); // a agua da caixa espalha
      if (k === 'facade') for (const m of t.circles) for (let i = 0; i < 3; i++) debris.piece({ x: m.x + (Math.random() - 0.5) * 3, y: t.y + 1 + Math.random() * 2, z: m.z + (Math.random() - 0.5) * 3, vx: (Math.random() - 0.5) * 8, vy: 2 + Math.random() * 5, vz: (Math.random() - 0.5) * 8, sx: 0.6, sy: 0.4, sz: 0.5, color: i % 2 ? 0xa4553a : 0xb8b2a6, gy: t.y });
    },
  });
  sc.scene.add(world.group);
  sc.setWorld(world.group);
  actors.setup(game);
  S.ranOver = new Map();
  feed.reset();
  debris.clear(); scrap.clear();
  fx.clearScorch();
  { const g = { y: 0, nx: 0, ny: 1, nz: 0 }; fx.ground = (x, z) => track.groundAt(x, z, -1, g).y; } // marcas de queimado acompanham o chao
  // pre-compila os shaders antes da largada para evitar engasgos no meio da corrida
  if (!await stage('Preparando luzes e sombras…')) return;
  sc.frame(game.camera);
  warmShaders();
  const tour = !capture && !opts.skipIntro && hasTour(entry.id);
  if (!capture) { if (!await rehearse(tour, stage) || !await stage('Afinando a música…')) return; await music; }
  if (!await stage('Tudo pronto!')) return;
  if (!capture) { await ui.artDone(); if (!await stage('Tudo pronto!')) return; } // a destruicao chega ao fim antes de abrir a pista
  ui.clear();
  audio.setMusic(true, track.def.music);
  if (tour) {
    S.phase = 'intro';
    tourTime = 0;
    tourCut = -1;
    ui.showTour(entry.name);
    showFlight(0, performance.now());
    syncPhones();
    return;
  }
  beginCountdown();
}

/** Ensaia atras da tela de carregamento tudo o que a camera vai ver: cada tomada da introducao, a contagem e a volta inteira na
 *  altura da corrida. O que so nasceria na primeira vez que aparece na tela (textura, malha, shader, sombra) nasce aqui. */
async function rehearse(tour, stage) {
  const g = S.game, cam = g.camera, text = 'Ensaiando a corrida…';
  sc.setCutscene?.(tour);
  sc.fullDetail = tour; // modelos de perto em tudo durante o voo (render/cull.js); a volta e a corrida usam os normais
  if (tour) for (let t = 0; t < duration(g.track); t += SHOT) for (const k of [0, 0.25, 0.5, 0.75, 0.98]) { drawFlight(t + SHOT * k, performance.now()); if (!await stage(text)) return false; }
  g.track.tourShot = g.track.tourPlane = null;
  sc.setCutscene?.(false);
  sc.fullDetail = false;
  const back = Math.hypot(cam.x - cam.ax, cam.z - cam.az), up = cam.y - cam.ay, n = Math.ceil(g.track.length / 60);
  for (let i = 0; i < n && !g.track.map; i++) {
    const s = (i / n) * g.track.length, p = g.track.pointAt(s), y = g.track.elevAt(s), x = p.x - p.tx * back, z = p.z - p.tz * back, yaw = Math.atan2(p.tz, p.tx);
    sc.frame(Object.assign(Object.create(cam), { x, y: y + up, z, vx: x, vy: y + up, vz: z, ax: p.x, ay: y, az: p.z, yaw, ryaw: yaw }));
    sc.render();
    if (!await stage(text)) return false;
  }
  // o primeiro quadro da contagem inteiro, sem o tempo andar: simulacao, bots, placar, efeitos e semaforo tambem nasciam na tela
  const { timer, countN } = g, early = g.drainEvents(); // os eventos da abertura ficam para a contagem de verdade
  g.countN = 0;
  ui.initHud(g, S.names, S.avatars);
  ui.bannerEl.classList.add('rehearsal'); // quase invisivel, por cima do carregamento: escondido atras dele, o navegador nao o pintaria
  ui.banner(trafficLight(3));
  try {
    for (let i = 0; i < 3; i++) {
      g.step(1 / 120);
      S.phase = 'game';
      try { tick(0, performance.now()); } finally { S.phase = 'loading'; }
      if (!await stage(text)) return false;
    }
  } finally {
    g.timer = timer; g.countN = countN; g.events.push(...early);
    audio.motors?.stop();
    ui.bannerClear(); ui.bannerEl.classList.remove('rehearsal'); ui.clearHud();
  }
  if (tour) { sc.setCutscene?.(true); sc.fullDetail = true; drawFlight(0, performance.now()); } // a troca das listas fica fora do primeiro quadro do voo
  const gl = sc.renderer.getContext();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); // espera a placa terminar a fila
  return true;
}

/** Desenha a introducao no instante `t`, sem avancar nada. */
function drawFlight(t, now) {
  const g = S.game, shot = flight(g.track, t);
  g.track.tourShot = shot;
  g.track.hzLive = g.hazards;
  updateMovers(g.hazards?.movers || [], t - duration(g.track), null);
  actors.update(g, now / 1000, 0);
  world.update(now / 1000, []);
  world.hazards?.update(g, now / 1000, null);
  frameTour(sc, g, shot);
  sc.render();
  return shot;
}

function showFlight(dt, now) {
  const g = S.game;
  if (window.__tourAt >= 0) tourTime = window.__tourAt; // tools/shot-intro.mjs: para a introducao num instante
  const shot = drawFlight(tourTime, now), total = duration(g.track);
  if (tourCut !== shot.index) {
    tourCut = shot.index;
    ui.tourCut(shot);
  }
  if (!document.hidden) tourTime += dt;
  audio.syncGo(total - tourTime + g.timer); // musica: o tempo forte cai no VAI (a contagem vem depois da intro)
  if (tourTime >= total) beginCountdown();
}

function beginCountdown() {
  const game = S.game;
  game.track.tourShot = null;
  game.track.tourPlane = null;
  sc.setCutscene?.(false);
  resolution(0);
  updateMovers(game.hazards?.movers || [], 0, null);
  kbd.takeFire();
  for (const d of S.devices.values()) d.fireQueued = false;
  ui.clear();
  ui.initHud(game, S.names, S.avatars);
  S.phase = 'game';
  const curTrack = TRACKS[S.trackIdx];
  S.matchMeta = { mapa: curTrack?.name || curTrack?.id || 'Mapa', modo: game.mode === 'race' ? 'Corrida' : 'Sobrevivência', bots: S.bots.size, kbd: S.kbd !== null, startedAt: Date.now(), ended: false };
  net.sendTelemetry({ ev: 'race_start', mapa: S.matchMeta.mapa, modo: S.matchMeta.modo, bots: S.matchMeta.bots, kbd: S.matchMeta.kbd });
  syncMutes();
  handleEvents(game.drainEvents());
  syncPhones();
  preloadNext();
}

/** Opcao escolhida no menu de pausa. */
function pausePick() {
  const sel = S.pauseSel || 0;
  if (sel === 0) { S.paused = false; ui.clear(); audio.setPaused(false); audio.play('resume'); }
  else if (sel === 1) restartRace();
  else quitToLobby();
}

/** 1.1.3: reinicia a corrida atual do zero (mesma pista; no campeonato, a mesma etapa). */
function reportMatchEnd(motivo, vencedor = '') {
  const m = S.matchMeta;
  if (!m || m.ended) return;
  m.ended = true;
  const duracao = Math.max(0, Math.round((Date.now() - m.startedAt) / 1000));
  net.sendTelemetry({ ev: 'race_end', mapa: m.mapa, duracao, motivo, vencedor, bots: m.bots, kbd: m.kbd });
}

function restartRace() {
  reportMatchEnd('reiniciou');
  clearTimeout(S.resultsTimer);
  // 1.5.0: tudo volta ao comeco (cenario, placar, estilo, introducao) com a MESMA musica desde o inicio
  const track = S.game && !S.game.track.map ? S.game.track : null;
  audio.repeatTrack();
  audio.setMusic(false);
  audio.motors?.stop();
  actors?.clear();
  debris?.clear(); scrap?.clear();
  fx?.clearScorch();
  S.paused = false;
  audio.setPaused(false);
  ui.clear();
  startGame({ next: true, track });
}

function quitToLobby(destination = 'lobby') {
  reportMatchEnd('saiu');
  clearTimeout(S.resultsTimer);
  audio.setMusic(false);
  audio.motors?.stop();
  ui.bannerClear();
  ui.clearHud();
  actors?.clear();
  debris?.clear(); scrap?.clear();
  fx?.clearScorch();
  S.game = null;
  S.champ = null;
  S.preload = null;
  S.paused = false;
  audio.setPaused(false);
  for (const d of [...S.devices.values()]) if (!d.connected) S.devices.delete(d.id);
  for (const d of S.devices.values()) d.sent = '';
  goto(destination);
}

function trafficLight(n) {
  // 1.1.1: as luzes enchem de vermelho a cada numero (3 = uma, 2 = duas, 1 = tres) e todas ficam verdes no VAI
  const lit = n === 'go' ? 3 : 4 - n, c = n === 'go' ? 'g' : 'r';
  const lamp = (i) => `<i class="${c}${i < lit ? ' on' : ''}"></i>`;
  return `<div class="tl"><div class="lamps">${lamp(0)}${lamp(1)}${lamp(2)}</div><div class="num">${n === 'go' ? 'VAI!' : n}</div></div>`;
}

const nameOf = (id) => S.names.get(id) || 'Piloto';
const paintOf = (id) => {
  const c = S.game?.carById?.(id);
  if (c) return c.paint ?? c.color;
  const d = S.devices.get(id);
  if (d) return d.paint ?? id;
  if (S.kbd === id) return S.kbdPaint ?? id;
  return id;
};
const hexOf = (id) => COLORS[paintOf(id)]?.hex ?? '#ffd650'; // sem piloto (placa do Campo de Provas): amarelo
const feed = createFeed({ post: (t, c) => ui.killfeed(t, c), nameOf, hexOf, game: () => S.game });

const gtmp = { y: 0, nx: 0, ny: 1, nz: 0 };
const ptmp = { y: 0, nx: 0, ny: 1, nz: 0 };
/** Chao para os detritos: altura sob (x,z) e se e precipicio/rio (a peca cai em vez de flutuar). */
const gyTmp = { y: 0, nx: 0, ny: 1, nz: 0 };
/** Altura do chao em (x, z) na pista atual (tabuleiro dentro da faixa, terreno fora). */
function groundY(x, z, near) {
  const t = S.game?.track;
  if (!t) return 0;
  if (near && !t.map) return t.groundFromNear(near, gyTmp, x, z).y;
  return t.groundAt(x, z, -1, gyTmp).y;
}
function debrisProbe(x, z, out, hint = -1) {
  const t = S.game && S.game.track;
  if (!t) { out.y = 0; out.pit = false; return; }
  out.y = t.groundAt(x, z, hint, ptmp).y;
  const nr = t._gn;
  out.pit = !!nr && out.y <= 0.3 && (t.inWater(nr) || (t.hasChasm && t.chasmAt(nr)));
}

/** Pessoa atropelada: grito, poeira, tranco no celular e aviso a cada 5 do mesmo piloto. */
function ranOver(h) {
  const n = (S.ranOver.get(h.car) || 0) + 1;
  S.ranOver.set(h.car, n);
  vib(h.car, [45]);
  feed.ranOver(h.car);
  if (!onScreen(h.x, h.y, h.z)) return;
  fx.dust(h.x, h.z, [0.8, 0.74, 0.64], h.y + 0.6);
  audio.play('flight');
  audio.play('scream', h.woman);
}

/** Explosoes do mesmo piloto em ate 3 s viram aviso de combo. */
function combo(e) {
  if (!(e.owner >= 0) || !(e.car >= 0) || e.owner === e.car) return;
  const t = S.game.time, last = S.combo?.get(e.owner), n = last && t >= last.t && t - last.t < 3 ? last.n + 1 : 1;
  (S.combo ||= new Map()).set(e.owner, { n, t });
  if (n > 1) ui.killfeed(`${nameOf(e.owner)} explodiu ${n} em sequência!`, hexOf(e.owner));
}

function handleEvents(events) {
  const g = S.game;
  const cam = g.camera;
  /** altura do chao em (x,z) e do carro `id` (para posicionar efeitos no plateau/rampas) */
  const gnd = (x, z) => g.track.groundAt(x, z, -1, gtmp).y;
  const yOf = (id) => { const c = g.solids.find((o) => o.id === id); return c ? c.y : 0; };
  for (const e of events) {
    switch (e.type) {
      case 'countdown':
        if (e.n === 3) { debris.clear(); ui.fadeDeltas(); world?.living?.releaseAll(); actors.clearHoles(); }
        world?.gantry?.countdown(e.n);
        ui.banner(trafficLight(e.n), 1100);
        audio.play('count');
        break;
      case 'go':
        world?.gantry?.go();
        ui.banner(trafficLight('go'), 900);
        audio.play('go');
        break;
      case 'pickup': audio.play('pickup'); vib(e.car, [25]); fx.sparks(e.x, e.z, 6, 0, 0, yOf(e.car)); break;
      case 'use':
        audio.play(e.item);
        if (e.item === 'whomp') {
          const c0 = g.carById(e.car);
          if (c0) fx.flash(c0.x, c0.z, 1.1, c0.y + 1.4, 0x6fc4ff);
          cam.shake = Math.max(cam.shake, 2.4);
          vib(e.car, [60]);
        }
        break;
      case 'oilSlip':
        vib(e.car, [60, 30, 60, 30, 60]);
        if (!onScreen(e.x, e.y, e.z)) break;
        for (let i = 0; i < 8; i++) fx.dust(e.x + (Math.random() - 0.5) * 2, e.z + (Math.random() - 0.5) * 2, [0.08, 0.07, 0.1], e.y);
        audio.play('slip');
        break;
      case 'explode': {
        combo(e);
        const big = e.kind === 'missile' ? 1.25 : 1;
        const c = e.car >= 0 ? g.carById(e.car) : null;
        const y0 = c ? c.y : gnd(e.x, e.z);
        // O corte elimina grupos inteiros fora do enquadramento. A simulação,
        // a classificação e a vibração continuam independentes do efeito.
        if (e.kind === 'cut' && !onScreen(e.x, y0 + 1, e.z, 6)) break;
        fx.explosion(e.x, e.z, big, y0);
        if (phoneFx.length < 24) phoneFx.push([Math.round(e.x * 10) / 10, Math.round(e.z * 10) / 10, big, Math.round(y0 * 10) / 10]);
        if (c) {
          const sp = Math.hypot(c.vx, c.vz) || 1;
          scrap.born = c.progress;
          scrap.carBlast(e.x, e.z, parseInt(COLORS[c.paint ?? c.color].hex.slice(1), 16), c.vx, c.vz, gnd(e.x, e.z), big, c.vx / sp, c.vz / sp);
        }
        audio.boom(e.kind === 'missile' ? 'missile' : e.kind === 'mine' ? 'mine' : e.kind === 'barrel' ? 'barrel' : e.kind === 'pump' ? 'pump' : e.kind === 'dynamite' ? 'dynamite' : 'car'); // cada causa com o proprio som
        cam.shake = Math.max(cam.shake, e.kind === 'cut' ? 1.6 : 3.4);
        break;
      }
      case 'hit': audio.play('hit'); vib(e.car, [250]); break;
      case 'clawHit': if (e.what === 'prop') world?.hideScenery(e.prop, e.idx);
        fx.clang(e.x, e.z, e.y); audio.play('clawHit'); vib(e.target, [80, 40, 160]); vib(e.car, [40]); cam.shake = Math.max(cam.shake, 1.2); break;
      case 'clawMiss': audio.play('clawMiss'); break;
      // 1.1.2: garra pega objeto/pessoa/bicho, leva no teto e arremessa
      case 'clawLoad': audio.play('clawLoad'); vib(e.car, [30]); break;
      case 'clawThrow': audio.play('clawThrow'); fx.dust(e.x, e.z, undefined, e.y - 2); vib(e.car, [60]); break;
      case 'clawSmash': fx.clang(e.x, e.z, e.y); fx.sparks(e.x, e.z, 14, 0, 0, e.y); audio.play('clawSmash'); vib(e.target, [120, 60, 160]); cam.shake = Math.max(cam.shake, 1.2); break;
      case 'throwLand':
        if (e.what === 'critter') world?.living?.fling(e.critter, e.vx, 5, e.vz);
        else { fx.dust(e.x, e.z, undefined, e.y); audio.play('throwLand'); }
        break;
      case 'clawDrop': fx.clang(e.x, e.z, e.y); fx.dust(e.x, e.z, undefined, e.y); audio.play('clawDrop'); cam.shake = Math.max(cam.shake, 0.8); break;
      case 'laser': fx.sparks(e.x1, e.z1, 14, 0, 0, e.y1); if (e.hit >= 0) { audio.play('hit'); cam.shake = Math.max(cam.shake, 1); } break; // 1.5.0: o feixe e um so (o que voa, render/cars.js); aqui so a faisca do impacto
      case 'laserSwap': fx.warp(e.ax, e.az, e.ay); fx.warp(e.bx, e.bz, e.by); audio.play('laserSwap'); vib(e.car, [60]); vib(e.target, [60, 30, 60]); break;
      case 'blast': {
        if (e.kind === 'mine' || e.kind === 'missile' || e.kind === 'pump' || e.kind === 'barrel') fx.shockRing(e.x, e.z, e.radius, gnd(e.x, e.z));
        // poderes quebram as cercas no raio
        for (const b of world?.breakFencesIn(e.x, e.z, e.radius) || []) {
          debris.fence(b.x, b.z, b.dx, b.dz, b.speed, b.y, b.kind);
          if (b.kind === 'iron') fx.sparks(b.x, b.z, 8, 0, 0, b.y); else fx.woodChips(b.x, b.z, b.dx, b.dz, b.speed, b.y + 1);
        }
        break;
      }
      case 'sceneryHit': {
        if (onScreen(e.x, gnd(e.x, e.z), e.z, 5)) audio.play('sceneryHit');
        world?.hideScenery(e.kind, e.idx);
        fx.leaves(e.x, e.z, 1.2, e.kind === 'rock', gnd(e.x, e.z));
        break;
      }
      case 'hop': // passou por cima de um poste ou arvore caida
        vib(e.car, [40, 30, 40]);
        if (onScreen(e.x, e.y, e.z, 6)) { fx.dust(e.x, e.z, [0.7, 0.65, 0.6], e.y); audio.hit('wood', 0.5 + 0.5 * e.strength); }
        break;
      case 'propHit': {
        world?.hideScenery(e.kind, e.idx);
        if (!onScreen(e.x, gnd(e.x, e.z), e.z, 6)) break;
        // Geleira: arvore nevada tomba soltando neve e galhos; bloco de gelo/neve estoura em cacos
        if (e.kind === 'tree') { const g0 = gnd(e.x, e.z); fx.leaves(e.x, e.z, 1.4, false, g0); debris.fence(e.x, e.z, e.vx / (Math.hypot(e.vx, e.vz) || 1), e.vz / (Math.hypot(e.vx, e.vz) || 1), Math.hypot(e.vx, e.vz), g0, 'rustic'); for (let i = 0; i < 6; i++) debris.piece({ x: e.x + (Math.random() - 0.5) * 2, y: g0 + 2 + Math.random() * 3, z: e.z + (Math.random() - 0.5) * 2, vx: e.vx * 0.3 + (Math.random() - 0.5) * 6, vy: 3 + Math.random() * 5, vz: e.vz * 0.3 + (Math.random() - 0.5) * 6, sx: 0.5, sy: 0.4, sz: 0.5, color: i % 2 ? 0xf4f8fc : 0x2f5a3a, gy: g0 }); audio.hit('tree', 0.6); break; }
        if (e.kind === 'rock') { debris.iceShards(e.x, e.z, e.vx, e.vz, gnd(e.x, e.z)); audio.play('iceBurst'); break; }
        const sp = Math.hypot(e.vx, e.vz) || 1, g0 = gnd(e.x, e.z);
        const pal = { cone: [0xff6a1a, 0xffffff], sign: [0xd3221f, 0x8d9199], hydrant: [0xd8392b], busstop: [0x9bd8ff, 0x3b3f4a], hay: [0xd6b264, 0xc9a14f], barrel: [0x2f6fb0, 0x5a5f66], umbrella: [0xf25c54, 0xffd23a],
          woodfence: [0x96693f, 0x7a5332], mailbox: [0x2f5fa8, 0x6b4a2e], woodsign: [0xc79a5c, 0x6b4a2e], tires: [0x1d1f24, 0x2b2e36], smallcrate: [0xb58450, 0x7f5a33], trashcan: [0x2e8b57, 0x5a5f66],
          snowman: [0xf4f8fc, 0xf4f8fc, 0xd8392b, 0x1d1f24], smallcactus: [0x3f7a3a, 0x2f5f2c], iceblock: [0xbfe6f7, 0xd9f2fb], beachchair: [0xf25c54, 0xd8d8d8], pot: [0xb5643a, 0x4c8a3c], lantern: [0x5c3a1e, 0xffcf6a], lamp: [0x3a3f47, 0xffe9b0], light: [0x3a3f47, 0xd3221f], orlalamp: [0x4a4640, 0xffd58a], post: [0x4a4640, 0x8d9199], orlapalm: [0x7a5a3a, 0x3f8a3a] }[e.kind] ?? [0xcccccc];
        for (let i = 0; i < (e.kind === 'busstop' || e.kind === 'woodfence' ? 9 : 6); i++) debris.piece({ x: e.x + (Math.random() - 0.5), y: g0 + 0.6 + Math.random(), z: e.z + (Math.random() - 0.5), vx: (e.vx / sp) * (6 + Math.random() * 8) + (Math.random() - 0.5) * 5, vy: 4 + Math.random() * 5, vz: (e.vz / sp) * (6 + Math.random() * 8) + (Math.random() - 0.5) * 5, sx: 0.3 + Math.random() * 0.4, sy: 0.3 + Math.random() * 0.4, sz: 0.3 + Math.random() * 0.4, color: pal[i % pal.length], gy: g0 });
        if (e.kind === 'woodfence' || e.kind === 'smallcrate' || e.kind === 'woodsign') fx.woodChips(e.x, e.z, e.vx / sp, e.vz / sp, sp, g0 + 0.8);
        if (e.kind === 'lamp' || e.kind === 'light' || e.kind === 'orlalamp' || e.kind === 'orlapalm') { // poste ou palmeira: o tronco sai rodando inteiro, em tres pedacos
          const wood = e.kind === 'orlapalm'; if (wood) fx.leaves(e.x, e.z, 1.3, false, g0);
          for (let i = 0; i < 3; i++) debris.piece({ x: e.x, y: g0 + 1 + i * 2, z: e.z, vx: e.vx * (0.35 + i * 0.2), vy: 5 + i * 2, vz: e.vz * (0.35 + i * 0.2), sx: 0.3, sy: 2, sz: 0.3, color: wood ? 0x7a5a3a : 0x4a4640, gy: g0 });
        }
        if (e.kind === 'iceblock') debris.iceShards(e.x, e.z, e.vx, e.vz, g0);
        if (e.kind === 'snowman') for (let i = 0; i < 5; i++) fx.dust(e.x, e.z, [0.95, 0.97, 1], g0 + 0.5);
        audio.hit({ woodfence: 'wood', smallcrate: 'wood', woodsign: 'wood', hay: 'wood', mailbox: 'can', trashcan: 'can', barrel: 'can', hydrant: 'metal', sign: 'metal', tires: 'wood', busstop: 'glass', lantern: 'glass', iceblock: 'glass', pot: 'glass', cone: 'can', lamp: 'metal', light: 'metal', orlalamp: 'metal', post: 'metal' }[e.kind] || 'wood', 0.6);
        if (e.kind === 'hydrant') S.geysers.push({ x: e.x, z: e.z, t: 3.2 });
        break;
      }
      case 'pumpBurn': world?.burnPump(e.idx); break; // pavio aceso na troca de rodada: queimou sem explodir
      case 'pumpBoom': {
        world?.burnPump(e.idx);
        fx.explosion(e.x, e.z, 1.5, e.y);
        fx.flash(e.x, e.z, 1.6, e.y + 2, 0xffa040);
        fx.scorch(e.x, e.z, 6, e.y + 0.06);
        if (e.kind === 'fuelbarrel') { debris.barrel(e.x, e.z, e.y ?? gnd(e.x, e.z)); fx.explosion(e.x, e.z, 2.2, e.y); } // o barril se parte e voa
        audio.boom(e.kind === 'fuelbarrel' ? 'barrel' : e.kind === 'dynamite' ? 'dynamite' : 'pump');
        cam.shake = Math.max(cam.shake, 3.4);
        break;
      }
      case 'sceneryFreeze': if (onScreen(e.x, gnd(e.x, e.z), e.z, 5)) audio.play('sceneryFreeze'); world?.freezeScenery(e.kind, e.idx); break;
      case 'sceneryReset': world?.restoreScenery(); break;
      case 'iceBurst': fx.frost(e.x, e.z, e.y, e.radius); audio.play('iceBurst'); cam.shake = Math.max(cam.shake, 0.6); break;
      case 'freeze': if (S.kinds.get(e.car) !== 'bot') audio.play('freeze'); vib(e.car, [60, 40, 60]); break;
      case 'unfreeze': {
        const c = g.carById(e.car);
        debris.iceShards(e.x, e.z, c ? c.vx : 0, c ? c.vz : 0, gnd(e.x, e.z));
        audio.play('shatter');
        break;
      }
      case 'whompHit': {
        vib(e.car, [120]);
        const c = g.carById(e.car);
        if (c) { if (onScreen(c.x, c.y, c.z)) audio.play('whompHit'); fx.arcs(c.x, c.z, 10 + Math.round(e.force * 22), c.y); fx.flash(c.x, c.z, 0.35 + e.force * 0.5, c.y + 1.4, 0x6fc4ff); cam.shake = Math.max(cam.shake, 1 + e.force * 2); }
        break;
      }
      case 'wall':
        if (!onScreen(e.x, yOf(e.car), e.z)) { vib(e.car, [30 + Math.round(e.strength * 60)]); break; }
        if (e.what === 'tree' || e.what === 'rock') fx.leaves(e.x, e.z, e.strength, e.what === 'rock', yOf(e.car));
        else fx.sparks(e.x, e.z, 6 + Math.round(e.strength * 8), 0, 0, yOf(e.car));
        audio.hit(e.what === 'tree' ? 'tree' : e.what === 'rock' ? 'rock' : 'wall', e.strength);
        cam.shake = Math.max(cam.shake, 0.4 + e.strength);
        vib(e.car, [30 + Math.round(e.strength * 60)]);
        break;
      case 'land': {
        // pouso: poeira em volta e tremor leve; pouso violento (capotou) solta faiscas e treme mais
        const y0 = gnd(e.x, e.z);
        vib(e.car, [40 + Math.round(e.strength * 80)]);
        if (!onScreen(e.x, y0, e.z)) break; // pouso fora da tela: sem som nem tremor (bots longe batiam sem parar)
        for (let i = 0; i < 4 + Math.round(e.strength * 8); i++) fx.dust(e.x + (Math.random() - 0.5) * 3, e.z + (Math.random() - 0.5) * 3, undefined, y0);
        if (e.crash) fx.sparks(e.x, e.z, 14, 0, 0, y0);
        audio.play('land', .3 + .7 * e.strength);
        cam.shake = Math.max(cam.shake, 0.3 + e.strength * 0.7);
        break;
      }
      case 'moverHit': // atropelou a manada, o pinguim, a bola de neve, o trem...
        vib(e.car, [60, 30, 60]);
        if (!onScreen(e.x, yOf(e.car), e.z)) break;
        fx.dust(e.x, e.z, e.kind === 'snowball' || e.kind === 'penguin' ? [0.95, 0.97, 1] : [0.8, 0.66, 0.48], yOf(e.car));
        audio.play(e.kind === 'horse' || e.kind === 'rider' ? 'herd' : e.kind === 'snowball' ? 'snowball' : e.kind === 'train' ? 'trainHit' : 'bump', 0.7);
        g.camera.shake = Math.max(g.camera.shake, e.kind === 'train' ? 1.2 : 0.5);
        break;
      case 'bump': vib(e.a, [30]); vib(e.b, [30]); if (onScreen(e.x, yOf(e.a), e.z)) { fx.sparks(e.x, e.z, 4, 0, 0, yOf(e.a)); audio.play('bump', e.strength); } break;
      case 'alarm': vib(e.car, [70, 40, 70]); break;
      case 'fall': if (e.cause !== 'chasm') fx.splash(e.x, e.z); audio.play(e.cause === 'chasm' ? 'chasm' : 'wet'); break;
      case 'hazard': { // perigo avisando ou disparando (sim/hazards.js)
        // onda e geiser: o som (e o tremor) so entram quando a camera realmente mostra o perigo
        // (todos os perigos: um desmoronamento fora da tela era uma batida periodica sem motivo aparente)
        hzSound.set(e.id, e);
        break;
      }
      case 'hazardHit': {
        const g0 = gnd(e.x, e.z);
        if (e.kind === 'herd' || e.kind === 'avalanche') {
          vib(e.car, [200, 50, 200]);
          if (!onScreen(e.x, g0, e.z, 6)) break;
          for (let i = 0; i < 6; i++) fx.dust(e.x + (Math.random() - 0.5) * 3, e.z + (Math.random() - 0.5) * 3, e.kind === 'herd' ? [0.8, 0.66, 0.48] : [0.96, 0.98, 1], g0);
          audio.play('hazardHit', 0.8);
          break;
        }
        fx.splash(e.x, e.z); vib(e.car, [300, 60, 300]); break;
      }
      case 'aim': { // cowboy mirando: brilho no cano
        if (onScreen(e.x, e.y, e.z, 4)) { audio.play('aim'); fx.flash(e.x, e.z, 0.25, e.y, 0xfff2a0); }
        break;
      }
      case 'shot': { // tiro do cowboy: rastro, clarao no cano e poeira/faiscas no ponto atingido
        const gy0 = gnd(e.x, e.z);
        if (e.hit) vib(e.car, [90, 30, 90]);
        if (!onScreen(e.x0, e.y0, e.z0, 6) && !onScreen(e.x, gy0, e.z, 6)) break;
        fx.beam(e.x0, e.y0, e.z0, e.x, gy0 + 1, e.z, 0.12, true);
        fx.flash(e.x0, e.z0, 0.35, e.y0, 0xffd27a);
        if (e.hit) { fx.sparks(e.x, e.z, 14, 0, 0, gy0 + 1.2); actors.bulletHole(e.car); } else for (let i = 0; i < 4; i++) fx.dust(e.x + (Math.random() - 0.5) * 1.5, e.z + (Math.random() - 0.5) * 1.5, [0.8, 0.66, 0.48], gy0);
        audio.play('gunshot', e.hit ? 1 : 0.6);
        break;
      }
      case 'twister': { // tornado levantou um carro
        const g0 = gnd(e.x, e.z);
        vib(e.car, [150, 40, 150]);
        if (!onScreen(e.x, g0, e.z, 8)) break;
        for (let i = 0; i < 8; i++) fx.dust(e.x + (Math.random() - 0.5) * 6, e.z + (Math.random() - 0.5) * 6, [0.86, 0.68, 0.48], g0);
        audio.play('twister');
        break;
      }
      case 'trapWarn': { // 4.0: a acao pequena cai no toque (trapFall vem no mesmo quadro); o rangido acompanha a queda
        const t = g.traps.sites[e.id];
        if (t && onScreen(t.bx, t.y + 4, t.bz, 14)) audio.play('creak');
        feed.trap(e);
        break;
      }
      case 'bigArm': { // acao grande: cargas piscando, camera lenta e a cena na TV e nos celulares
        bigView?.start(e.i);
        const site = g.big.sites[e.i];
        const scene = { i: e.i, real: 0, simT: 0, realD: 0, simDur: cineSimDur(site) };
        if (S.cine && site.auto) S.cineNext = scene; else S.cine = scene; // sorteio durante outra cena espera a vez
        audio.play(site.launch ? 'subRise' : 'bigArm', 0.9);
        S.game.camera.shake = Math.max(S.game.camera.shake, 0.8);
        feed.big?.(e, site);
        for (const d of S.devices.values()) d.buzz?.('big');
        break;
      }
      case 'bigCharge':
        audio.boom(e.last || g.big.sites[e.i]?.kind === 'gasstation' ? 'pump' : 'charge'); // posto: toda carga e bomba de combustivel
        S.game.camera.shake = Math.max(S.game.camera.shake, e.last ? 3 : 1.8);
        break;
      case 'bigCollapse':
        if (g.big.sites[e.i]?.launch) { audio.boom('nuke'); S.game.camera.shake = Math.max(S.game.camera.shake, 6); break; } // 4.0: bomba da laje
        audio.boom('collapse');
        audio.hit(e.kind === 'bridge' ? 'wood' : 'metal', 1);
        S.game.camera.shake = Math.max(S.game.camera.shake, 3.5);
        break;
      case 'bigRebuild':
        if (S.phase === 'game') audio.play('bigRebuild');
        bigView?.rebuild();
        S.cine = S.cineNext = null;
        break;
      case 'bombArm': { // acao pequena: explosivo do cenario detonado a distancia (pavio curto com faisca)
        if (onScreen(e.x, e.y + 2, e.z, 14)) audio.play('bombArm', 0.5);
        trapsView?.arm?.(e);
        feed.bomb(e);
        break;
      }
      case 'trapFall': {
        const t = g.traps.sites[e.id];
        // a carga explode no tronco: fogo, lascas e fumaca na base; o impacto no chao vem quando o tronco deita (trapLand)
        if (t && onScreen(t.bx, t.y + 2, t.bz, 16)) {
          const gy = g.track.terrain?.contains(t.bx, t.bz) ? g.track.terrain.heightAt(t.bx, t.bz) : t.y;
          fx.explosion(t.bx, t.bz, 0.55, gy + 1.2); fx.flash(t.bx, t.bz, 0.7, gy + 1.4, 0xffaa55);
          const c0 = t.circles[0], c1 = t.circles[t.circles.length - 1], L = Math.hypot(c1.x - c0.x, c1.z - c0.z) || 1;
          if (!t.kind || t.kind === 'tree') { fx.woodChips(t.bx, t.bz, (c1.x - c0.x) / L, (c1.z - c0.z) / L, 16, gy + 1.3); fx.woodChips(t.bx, t.bz, -(c1.z - c0.z) / L, (c1.x - c0.x) / L, 10, gy + 1.3); }
          else fx.sparks(t.bx, t.bz, 18, (c1.x - c0.x) / L, (c1.z - c0.z) / L, gy + 1.3);
          fx.smoke(t.bx, t.bz, 0.8, gy + 1);
          audio.boom('charge');
          cam.shake = Math.max(cam.shake, 1.2);
        }
        break;
      }
      case 'style': { // ganhou estilo: sinal curto para jogadores locais
        // 1.1.1: sem placa sobre o carro nem no celular; a manobra aparece so no mural (feed)
        if (S.kinds.get(e.car) !== 'bot') audio.play('style');
        feed.style(e);
        break;
      }
      case 'barUp': if (S.kinds.get(e.car) !== 'bot') { audio.play('barUp'); vib(e.car, [25, 30, 25]); } break;
      case 'offWarn': // fora da pista: 6 a 1 no celular (e a camera de kart aparece para achar a volta)
        if (e.left > 0) { vib(e.car, [80]); if (S.devices.has(e.car)) net.sendTo(e.car, { t: 'cutWarn', left: e.left, off: true }); }
        else if (S.devices.has(e.car)) net.sendTo(e.car, { t: 'cutWarn', left: 0 });
        syncPhones();
        break;
      case 'cutWarn': // fora do quadro: aviso no celular a cada segundo
        if (e.left > 0) { vib(e.car, [60]); if (S.devices.has(e.car)) net.sendTo(e.car, { t: 'cutWarn', left: e.left }); }
        else if (S.devices.has(e.car)) net.sendTo(e.car, { t: 'cutWarn', left: 0 });
        break;
      case 'geyserHit': if (onScreen(e.x, yOf(e.car), e.z)) audio.play('geyserHit'); fx.splash(e.x, e.z); vib(e.car, [120, 40, 120]); break;
      case 'dead': {
        feed.dead(e);
        if (g.mode !== 'race' && e.pd != null) ui.showDelta(e.car, e.pd);
        audio.play('elimination');
        vib(e.car, [400]);
        break;
      }
      case 'finish': {
        const ord = ['1º', '2º', '3º', '4º', '5º', '6º', '7º', '8º'];
        ui.killfeed(`${nameOf(e.car)} terminou em ${ord[e.place - 1] || e.place + 'º'}`, hexOf(e.car));
        if (S.kinds.get(e.car) !== 'bot') { audio.play('finish'); vib(e.car, [80, 50, 160]); }
        break;
      }
      case 'respawn': if (S.kinds.get(e.car) !== 'bot') audio.play('respawn'); if (e.cause !== 'fall') vib(e.car, [40]); break;
      case 'roundEnd': {
        world?.gantry?.off();
        for (const [id, dv] of Object.entries(e.delta)) ui.showDelta(Number(id), dv);
        const d = e.delta[e.survivor];
        ui.banner(`<div style="position:relative;top:22vh"><div class="mid" style="color:${hexOf(e.survivor)}">${nameOf(e.survivor)} sobreviveu!</div><div class="sub">+${d} pontos</div></div>`, 1100);
        audio.play('win');
        vib(e.survivor, [80, 50, 80, 50, 160]);
        break;
      }
      case 'matchEnd': {
        reportMatchEnd('fim', nameOf(e.winner));
        audio.setMusic(false);
        audio.play('fanfare');
        ui.banner(`<div class="mid" style="color:${hexOf(e.winner)}">${icon('trophy')} ${nameOf(e.winner)} venceu!</div>`, 0);
        if (g.mode === 'race' && S.champ) S.champ.addRace(e.results);
        S.resultsTimer = setTimeout(showResults, 2600);
        vib(e.winner, [100, 60, 100, 60, 400]);
        break;
      }
    }
  }
}

function fmtTime(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; }

function showResults() {
  const g = S.game;
  if (!g) return;
  if (g.mode === 'race') { showRaceResults(g); return; }
  const rows = g.cars.map((c) => ({ color: c.paint ?? c.color, name: nameOf(c.id), points: g.points.get(c.id), prog: c.progress, win: c.id === g.winner }));
  rows.sort((a, b) => (b.win - a.win) || (b.points - a.points) || (b.prog - a.prog));
  ui.bannerClear();
  S.phase = 'results';
  syncMutes();
  ui.results(rows, `${rows[0].name} venceu!`, g.endReason);
  syncPhones();
}

/** Resultado de uma corrida: colocacao, tempo e pontos; com campeonato, a classificacao acumulada. */
function showRaceResults(g) {
  const champ = S.champ;
  const race = g.results.map((r) => { const c = g.carById(r.id); return { color: c.paint ?? c.color, name: nameOf(r.id), place: r.place, time: r.finished && r.time != null ? fmtTime(r.time) : 'não terminou', points: r.points }; });
  const total = champ && champ.tracks.length > 1 ? champ.standings().map((r) => { const c = g.carById(r.id); return { color: c.paint ?? c.color, name: nameOf(r.id), points: r.points, place: r.place }; }) : null;
  const track = TRACKS.find((t) => t.id === (champ ? champ.trackId : TRACKS[S.trackIdx].id));
  ui.bannerClear();
  S.phase = 'results';
  syncMutes();
  ui.raceResults({ race, total, trackName: track ? track.name : '', round: champ ? champ.round : 1, rounds: champ ? champ.tracks.length : 1, last: !champ || champ.isLast });
  syncPhones();
}

/** Compila todos os shaders da cena (inclusive objetos escondidos, fora do quadro e de sombra) antes da largada:
 *  sem isso cada objeto novo na tela (efeito, destroco, perigo) compila na hora e trava o quadro por ~100 ms. */
function warmShaders() {
  const hidden = [], culled = [], empty = [];
  fx.warm?.();
  // um de cada destroco (pedaco, cerca, gelo, carcaca de carro): os materiais e lotes deles so nasceriam no meio da corrida
  for (const d of [debris, scrap]) {
    d.piece({ x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, sx: 1, sy: 1, sz: 1, color: 0x888888, gy: -60 });
    d.fence(0, 0, 1, 0, 1, -50, 'wood'); d.fence(0, 0, 1, 0, 1, -50, 'rustic');
    d.iceShards(0, 0, 0, 0, -50);
    d.carBlast(0, 0, 0xcc2222, 0, 0, -50, 1, 1, 0);
  }
  sc.scene.traverse((o) => {
    if (!o.visible) { hidden.push(o); o.visible = true; }
    if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; }
    // lote de instancias vazio (destrocos, gente que ainda nao apareceu) nao e desenhado e so compilaria no meio da corrida
    if (o.isInstancedMesh && o.count === 0 && o.instanceMatrix.count > 0) { empty.push(o); o.count = 1; }
  });
  // pre-calcula esferas e blocos do Culler no carregamento (evita engasgo nos primeiros 20 quadros da intro)
  sc.culler?.prewarm?.();
  const auto = sc.sun.shadow.autoUpdate;
  sc.sun.shadow.autoUpdate = true; sc.sun.shadow.needsUpdate = true;
  try {
    sc.renderer.compile(sc.scene, sc.camera); // pede todos os shaders de uma vez, sem esperar: o navegador os compila em paralelo
    sc.renderer.render(sc.scene, sc.camera); // na propria tela (mesmo espaco de cor e tonemapping): o quadro seguinte sobrescreve
  } finally {
    sc.sun.shadow.autoUpdate = auto;
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
    for (const o of empty) o.count = 0;
    fx.unwarm?.(); debris.clear(); scrap.clear();
  }
  sc.render(); // um quadro pelo caminho normal (corte de objetos, sombra so do que a luz enxerga): compila o que o aquecimento nao pega
}

// ---------------------------------------------------------------- laco principal
let last = performance.now(), fpsAcc = 0, fpsN = 0, fps = 0;
const fpsWin = []; // intervalos da janela de meio segundo: o FPS usado no ajuste e a mediana (um engasgo isolado nao baixa a qualidade)
const resolution = resolutionControl();
const scr = { x: 0, y: 0 };

function frame(now) {
  requestAnimationFrame(frame);
  if (capture) return; // quem avanca e o roteiro de gravacao, via S.tick
  tick(Math.min(0.05, (now - last) / 1000), now);
  last = now;
}

function tick(dt, now, runAi = true) {
  if (!sc) return; // motor 3D ainda carregando em segundo plano (splash/lobby nao usam o canvas)
  if (S.phase === 'loading') return;
  sc.fullDetail = S.phase === 'intro' || !!S.cine; // 4.0: introducao e cena de acao grande no modelo de perto (gancho da rw-desempenho; fora delas desliga)
  sc.setCutscene?.(sc.fullDetail); // mantem ultra, sombras 2048 e maximo detalhe durante todas as cutscenes
  if (S.phase === 'intro') { showFlight(dt, now); return; }
  // Mede o intervalo real entre quadros. O dt da simulacao tem teto de 50 ms.
  const elapsed = (now - last) / 1000;
  if (!capture && !document.hidden && elapsed > 0 && elapsed < 1) {
    fpsAcc += elapsed;
    fpsN++;
    fpsWin.push(elapsed);
    if (fpsAcc >= 0.5) {
      fps = Math.round(fpsN / fpsAcc);
      fpsWin.sort((a, b) => a - b);
      const med = Math.round(1 / fpsWin[fpsWin.length >> 1]);
      fpsAcc = fpsN = 0; fpsWin.length = 0;
      sc.adjustResolution(resolution(S.phase === 'game' && !S.paused && !S.cine ? med : 0));
    }
  } else {
    fpsAcc = fpsN = 0; fpsWin.length = 0;
    resolution(0);
  }
  const g = S.game;
  let drawn = false; // a tela dividida ja desenhou este quadro

  if (g && S.phase !== 'splash') {
    if (S.phase === 'game' && !S.paused) {
      g.camera.aspect = sc.size.aspect;
      if (runAi) for (const c of g.cars) {
        const kind = S.kinds.get(c.id);
        if (kind === 'bot') {
          if (c.alive && c.near) {
            const r = think(S.brains.get(c.id), c, g, capture ? 1 / 60 : dt);
            g.setInput(c.id, r.steer, r.fire);
          }
        } else if (dbg.on && (dbg.free || dbg.auto)) {
          // freecam ligada (WASD move a camera): o carro humano dirige sozinho, como um bot; [O] liga o piloto automatico sem mexer na camera
          if (c.alive && c.near) {
            let br = S.brains.get(c.id);
            if (!br) S.brains.set(c.id, (br = makeBrain(makeRng(c.id + 11), 1, 'hard'))); // o melhor bot
            const r = think(br, c, g, capture ? 1 / 60 : dt);
            g.setInput(c.id, r.steer, r.fire);
          }
          if (kind === 'kbd') kbd.takeFire(); else { const d = S.devices.get(c.id); if (d) d.fireQueued = false; }
        } else if (kind === 'kbd') {
          g.setInput(c.id, kbd.takeSteer(), kbd.takeFire(), kbd.rev, kbd.takeTrap(), true);
        } else {
          const d = S.devices.get(c.id);
          if (d) {
            g.setInput(c.id, d.connected && !d.away ? d.steer || d.tap || 0 : 0, d.fireQueued, d.connected && !d.away && d.rev, d.trapQueued, true);
            d.trapQueued = false; d.tap = 0;
            d.fireQueued = false;
          }
        }
      }
      const gd = dbg.flags;
      const isLab = !!g.track.def.lab; // Campo de Provas: modo livre sempre (sem corte, corrida infinita)
      dbg.lab = isLab;
      g.debug.infinite = gd.infinite || isLab;
      g.debug.noCut = gd.noCut || isLab;
      for (const c of g.cars) c.god = dbg.on && dbg.god && S.kinds.get(c.id) !== 'bot';
      debugActions(g);
      const TS = dbg.timeScale * cineSlow() * (S.cine ? 1 : leapSlow.rate(g, dt)); // camera lenta da acao grande e do salto do Rio (na acao, so a destruicao anda: a corrida fica congelada)
      g.frozen = !!S.cine; // 4.0: carros totalmente parados na cena inteira, inclusive na parte do desvio
      g.update(dt * TS);
      if (g.state === 'COUNTDOWN' && dt * TS > 0 && !g.frozen) audio.syncGo((g.timer - g.acc) / TS); // musica: o tempo forte cai no VAI
      for (let n = dbg.takeStep(); n > 0; n--) g.update(1 / 60); // freeze: avanca so quando pedido
      const ev = g.drainEvents();
      if (ev.length) { handleEvents(ev); syncPhones(); }
      feed.tick(g, dt * TS);
      ambient(g, dt * TS);
      bigView?.update(dt * TS, { fx, debris, cars: g.cars, cam: sc.camera.position, game: g });
      cineTick(dt);
    }
    sc.frame(g.camera);
    cineCamera(g);
    dbg.applyCamera(dt);
    const split = splitViews(g, S.paused ? 0 : dt * dbg.timeScale);
    dbg.updateHitboxes(g, HULL, CAR.circleR);
    actors.update(g, now / 1000, dt);
    for (const o of actors.cargoNow) if (o.kind === 'critter') world?.living?.hold(o.critter, o.x, o.y, o.z, o.yaw, now / 1000);
    if (!S.paused) for (const c of g.cars) if (c.alive && c.draft > 0.25 && Math.random() < c.draft * 0.9) fx.draftWind(c, c.draft); // vacuo
    g.track.hzLive = g.hazards; // render dos set-pieces (ponte bamba, cowboys, tunel) le o estado vivo do sim
    g.track.kartView = !!split; // camera de kart: teto do tunel fica opaco (o carro entra no escuro)
    trapsView?.update(S.paused ? 0 : dt, now / 1000);
    if (world) {
      const broke = world.update(now / 1000, g.cars);
      for (const h of broke.landings || []) if (onScreen(h.x, h.y, h.z)) audio.play('landing');
      for (const h of broke.hits || []) {
        creditRunOver(g, h.car, !!h.person);
        if (h.person) ranOver(h); else feed.animal(h.car);
      }
      for (const b of broke) {
        if (b.car != null && b.car >= 0) creditDestruction(g, b.car, 'fence');
        feed.fence(b.car ?? -1);
        if (!onScreen(b.x, b.y, b.z, 6)) continue; // cerca quebrada longe da tela: sem pedacos nem som
        debris.fence(b.x, b.z, b.dx, b.dz, b.speed, b.y, b.kind);
        if (b.kind === 'iron') fx.sparks(b.x, b.z, 8); else fx.woodChips(b.x, b.z, b.dx, b.dz, b.speed, b.y + 1);
        audio.hit(b.kind === 'iron' ? 'metal' : 'wood', 0.5);
      }
      if (g.events.length) { handleEvents(g.drainEvents()); syncPhones(); }
    }
    world?.hazards?.update(g, now / 1000, S.paused ? null : fx); // aviso e evento dos perigos (onda, lava, pedras) e coisas andando
    if (!S.paused) {
      const zone = g.track.def.baile;
      const ended = zone && g.big.sites[zone.action]?.state === 'down';
      world?.faz?.sync(g.routes);
      if (world?.eu) { world.eu.sync(g.routes); const k = nightOf(g); world.eu.mood = k; sc.setMood(k); }
      world?.setBigDown(g.big.sites.filter((s) => s.state === 'down').map((s) => s.i));
      let prox = 0;
      if (zone && !ended) {
        let minDist = Infinity;
        for (const c of g.cars) {
          if (!c.alive || !onScreen(c.x, c.y, c.z)) continue; // 1.7.1: so quem a TV mostra; antes qualquer carro perto do baile abafava a musica de todos
          const d = baileZoneDistance(g.track, zone, c.x, c.z);
          if (d < minDist) minDist = d;
        }
        prox = baileProximity(minDist);
      }
      audio.setBaile(prox, !!(zone && !ended));
      audio.setClub(!!world?.club?.occupied, false);
    } // Cidade Neon: o DJ toca enquanto algum carro estiver na balada
    if (!S.paused) audio.setCornfield(!!world?.farm?.occupied); // Farm Jump: faixa do milharal (pausar nao reinicia a faixa)
    if (!split || (split.spare && split.spare.h > g.cars.length * 31 + 16)) ui.updateHud(g);
    let fovV = g.camera?.fov ?? CAMERA.fov, hFrac = 1;
    if (split) {
      ui.hideDanger();
      const cells = split.views.map((v) => {
        const c = g.carById(v.id);
        return { id: v.id, rect: v.rect, warn: !!c && c.alive && g.state === 'RACING' && Math.max(g.camera.edgeRatio(c.x, c.z, c.y), g.offroadRatio(c)) > 0.72 };
      });
      ui.splitHud(g, cells, split.spare, S.names);
      sc.setSunShadow(true); // uma sombra so para todas as celulas (renderViews)
      fovV = split.views[0].fov; hFrac = split.views[0].rect.h / sc.size.h;
    } else {
      ui.splitHud(g, null, null, S.names);
      sc.setSunShadow(true);
      ui.updateLabels(g, (x, y, z) => sc.toScreen(x, y, z, scr), g.camera);
    }
    debris.update(S.paused ? 0 : dt * dbg.timeScale * cineSlow());
    scrap.update(S.paused ? 0 : dt * dbg.timeScale, S.game?.cars, S.game ? Math.max(...S.game.cars.map((c) => (c.alive ? c.progress : -1e9))) - S.game.track.length - WRECKS.tail : undefined);
    fx.update(S.paused ? 0 : dt * dbg.timeScale * cineSlow(), (sc.renderer.domElement.height * hFrac) / (2 * Math.tan((fovV * Math.PI) / 360)));
    if (split) { sc.renderViews(split.views); drawn = true; }
    hazardSounds(g, split);
  }
  if (!drawn) sc.render(g?.cars.length > 16);
  if (dbg.on) {
    const rt = [...S.devices.values()].map((d) => `${d.id}:${d.rtt}ms${d.away ? '(away)' : ''}`).join(' ');
    dbg.text(fps, `fase ${S.phase}${g ? ' · ' + g.state + ' · rodada ' + g.round : ''}
${rt}`);
  }
}

// ------------------------------------------------------------ acao grande: camera lenta e cena (render/cine.js)
/** Escala de tempo da simulacao: lenta durante a demolicao, volta ao normal enquanto a cena mostra o desvio. */
const leapSlow = new LeapSlow();
function cineSlow() {
  const c = S.cine;
  if (!c) return 1;
  const site = S.game.big.sites[c.i], r = cineRate(site, c.simT);
  if (c.realD <= 0) return c.real < 0.35 ? 1 - (1 - r) * (c.real / 0.35) : r;
  return r + (1 - r) * Math.min(1, c.realD / cineDetour(site));
}
function cineTick(dt) {
  const c = S.cine;
  if (!c) return;
  const previous = c.simT;
  const st = bigView?.list[c.i];
  c.real += dt;
  c.simT = st ? st.t : c.simT + dt * cineRate(S.game?.big.sites[c.i], c.simT);
  if (S.game?.big.sites[c.i].launch) {
    if (previous < SUB.rise && c.simT >= SUB.rise) audio.play('hatch');
    if (previous < SUB.hatch && c.simT >= SUB.hatch) audio.play('eject');
    if (previous < SUB.ignite && c.simT >= SUB.ignite) audio.play('ignite');
  }
  if (c.simT >= c.simDur) c.realD += dt;
  if (c.realD >= cineDetour(S.game?.big.sites[c.i])) { c.total = c.real; S.cine = S.cineNext || null; S.cineNext = null; }
}
const cineV = {};
let camLook = null, camDir = null;
function cineCamera(g) {
  const c = S.cine;
  if (!c) return;
  const site = g.big.sites[c.i];
  const est = c.real + cineLeft(site, c.simT) + Math.max(0, cineDetour(site) - c.realD); // duracao total prevista
  const w = cineWeight(c.real, est);
  cinePose(site, c.simT, c.realD, cineV); cineGround(cineV, g.track.terrain?.contains ? (x, z) => (g.track.terrain.contains(x, z) ? g.track.terrain.heightAt(x, z) : null) : null);
  const cam = sc.camera;
  camLook ||= cam.position.clone(); camDir ||= cam.position.clone();
  cam.getWorldDirection(camDir);
  camLook.copy(cam.position).addScaledVector(camDir, 60);
  cam.position.set(cam.position.x + (cineV.x - cam.position.x) * w, cam.position.y + (cineV.y - cam.position.y) * w, cam.position.z + (cineV.z - cam.position.z) * w);
  camLook.set(camLook.x + (cineV.lx - camLook.x) * w, camLook.y + (cineV.ly - camLook.y) * w, camLook.z + (cineV.lz - camLook.z) * w);
  cam.lookAt(camLook);
  cam.updateMatrixWorld();
  // centraliza a sombra no ponto da cutscene (estrutura caindo / desvio), mantendo nitidez total
  sc.aimSun?.(
    g.camera.ax + (cineV.lx - g.camera.ax) * w,
    g.camera.ay + (cineV.ly - g.camera.ay) * w,
    g.camera.az + (cineV.lz - g.camera.az) * w,
  );
}

/**
 * Tela dividida: uma celula por jogador humano (celular/teclado), cada uma com a sua camera de kart seguindo o
 * proprio carro (ou o lider, se ele morreu). So visual: as regras seguem a camera compartilhada. Devolve null
 * no modo normal, com a freecam do debug, ou sem humanos.
 */
const kfwd = { x: 0, y: 0, z: 0 };
function splitViews(g, dt) {
  if (S.camMode !== 'split' || S.phase === 'results' || (dbg.on && dbg.free)) return null;
  const humans = LOCAL_HOST && S.previewBots
    ? g.cars.slice(0, S.previewBots)
    : g.cars.filter((c) => S.kinds.get(c.id) !== 'bot').sort((a, b) => a.id - b.id);
  if (!humans.length) return null;
  const lay = splitRects(humans.length, sc.size.w, sc.size.h);
  const lead = g.ranking()[0];
  const views = humans.map((c, i) => {
    const tgt = c.alive || !lead ? c : lead;
    let kc = S.kcams.get(c.id);
    if (!kc) S.kcams.set(c.id, (kc = new KartCamera()));
    if (kc.target !== tgt.id) { kc.target = tgt.id; kc.ready = false; }
    kc.update(dt, tgt, { top: CAR.cruise, track: g.track });
    kc.forward(kfwd);
    const rect = lay.rects[i];
    return { id: c.id, rect, fov: kartFovV(rect.w / rect.h, humans.length), x: kc.x, y: kc.vy, z: kc.z, fx: kfwd.x, fy: kfwd.y, fz: kfwd.z, sunAt: { x: tgt.x, y: tgt.y || 0, z: tgt.z } };
  });
  return { views, spare: lay.spare };
}

/** Som de onda/geiser pendente: toca quando o perigo entra no quadro (camera classica ou alguma celula da tela dividida). */
const hzSound = new Map();
let hzFrustum = null, hzSphere = null, hzMat = null, lastCams = null;
/** O ponto aparece em alguma camera do ultimo quadro (normal ou celulas da tela dividida)? Sons de batida, pouso e
 *  perigo so tocam assim: o que acontece longe, fora da tela, nao faz barulho. */
function onScreen(x, y, z, r = 4, cams = lastCams) {
  if (!sc || !cams || !cams.length) return true;
  const T = sc.THREE;
  if (!hzFrustum) { hzFrustum = new T.Frustum(); hzSphere = new T.Sphere(); hzMat = new T.Matrix4(); }
  hzSphere.center.set(x, y || 0, z);
  hzSphere.radius = r;
  return cams.some((c) => {
    hzMat.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    hzFrustum.setFromProjectionMatrix(hzMat);
    return hzFrustum.intersectsSphere(hzSphere) && c.position.distanceTo(hzSphere.center) < 520;
  });
}
function hazardSounds(g, split) {
  lastCams = split ? split.views.map((v) => v.cam).filter(Boolean) : [sc.camera];
  if (audio.motors) {
    if (S.phase === 'game' && (g.state === 'RACING' || g.state === 'COUNTDOWN') && !S.paused && !document.hidden && !audio.mute.sfx)
      audio.motors.update(g.cars, lastCams, soundPoint ??= new sc.THREE.Vector3());
    else audio.motors.stop();
  }
  moverSounds(g);
  if (!hzSound.size) return;
  if (S.paused || S.phase !== 'game' || !g.hazards) { if (S.phase !== 'game') hzSound.clear(); return; }
  for (const [id, e] of hzSound) {
    const h = e.kind === 'geyser' ? g.hazards.geysers?.[Number(String(id).slice(1))] : g.hazards.list[id];
    if (!h || h.phase !== e.phase) { hzSound.delete(id); continue; } // a fase passou sem aparecer na tela: sem som
    const y = h.y ?? g.track.elevAt(h.s0 + h.len / 2);
    if (!onScreen(h.x, y + 2, h.z, e.kind === 'geyser' ? 6 : Math.max(10, (h.r || 20) * 0.7))) continue;
    hzSound.delete(id);
    audio.play(e.phase === 'warn' ? e.kind + 'Warn' : e.kind);
    const big = e.kind === 'wave' ? 0.8 : e.kind === 'geyser' ? 0.5 : e.kind === 'herd' ? 0.6 : e.kind === 'avalanche' ? 1.0 : 1.6;
    if (e.phase === 'active') g.camera.shake = Math.max(g.camera.shake, big);
    else if (e.kind !== 'wave') g.camera.shake = Math.max(g.camera.shake, 0.5);
  }
}

/** Sons das coisas que andam: sino e apito do trem chegando na passagem de nivel, tropel da manada, pinguins. */
const mvSound = { bell: 0, gallop: 0, whistle: new Set(), penguin: 0 };
function moverSounds(g) {
  const gs = g.hazards?.movers;
  if (!gs || S.paused || S.phase !== 'game') return;
  const t = performance.now() / 1000;
  // tiroteio de faroeste (render/desert.js): estampido so com os atiradores na tela
  const gf = g.track.gunfire;
  if (gf?.length) { for (const s of gf) if (onScreen(s.x, s.y, s.z, 2)) { audio.play('gunshot', 0.55); break; } gf.length = 0; }
  for (const m of gs) {
    if (m.kind === 'train') {
      const h = m.units[0];
      for (const c of world?.hazards?.trainCrossings?.(m.id) || []) {
        const d = Math.hypot(c.x - h.x, c.z - h.z), key = m.id + ':' + c.s;
        if (d > 240) mvSound.whistle.delete(key);
        if (!onScreen(c.x, h.y + 2, c.z, 10)) continue;
        if (d < 150 && t > mvSound.bell) { mvSound.bell = t + 0.5; audio.play('bell'); }
        if (d < 220 && !mvSound.whistle.has(key)) { mvSound.whistle.add(key); audio.play('whistle'); }
      }
    } else if ((m.kind === 'horse' || m.kind === 'rider') && t > mvSound.gallop) {
      if (m.units.some((u) => onScreen(u.x, u.y + 1, u.z, 3))) { mvSound.gallop = t + 0.45; audio.play('gallop', m.kind === 'horse' ? 1 : 0.6); }
    } else if (m.kind === 'penguin' && t > mvSound.penguin) {
      if (m.units.some((u) => onScreen(u.x, u.y + 1, u.z, 2))) { mvSound.penguin = t + 2.5 + Math.random() * 2; audio.play('penguin'); }
    }
  }
}

/** Acoes de debug pedidas pelo teclado (dar item, renascer, explodir bots). */
function debugActions(g) {
  for (const a of dbg.takeActions()) {
    const humans = g.cars.filter((c) => S.kinds.get(c.id) !== 'bot');
    if (a.type === 'item') { const tg = humans.some((c) => c.alive) ? humans : g.cars; for (const c of tg) if (c.alive) c.item = a.item; }
    else if (a.type === 'respawn' && g.track.def.lab) { // Campo de Provas: reconstroi tudo e todo mundo renasce
      g.big.rebuild(g);
      g.traps.reset();
      if (g.track.scenery?.restore) { g.track.scenery.restore(); g.events.push({ type: 'sceneryReset' }); }
      for (const c of g.cars) if (!c.alive) c.wreckT = 9;
    }
    else if (a.type === 'respawn') { for (const c of humans) if (!c.alive && c.state === 'wreck') c.wreckT = 9; }
    else if (a.type === 'jump') { // trechos principais: placas do Campo de Provas; nas pistas, acoes grandes, atalhos e perigos
      const d = g.track.def, L = g.track.length;
      const stops = (d.labSigns ? d.labSigns.map((s) => s[1]) : [...(d.bigActions || []).map((b) => b.from - 0.02), ...(d.branches || []).map((b) => b.from - 0.01), ...(d.hazards || []).map((h) => (h.from ?? h.at ?? 0) - 0.02)])
        .map((f) => ((f % 1) + 1) % 1).sort((a, b) => a - b);
      const tg = humans.length ? humans : g.cars;
      const lead = tg.find((c) => c.alive) || tg[0];
      if (lead && stops.length) {
        const lap = Math.floor(lead.progress / L), f = (lead.progress / L) - lap;
        const next = stops.find((s) => s > f + 0.005);
        const prog = (next === undefined ? (lap + 1 + stops[0]) : (lap + next)) * L;
        tg.forEach((c, k) => { placeCar(c, g.track, prog - k * 8, (k % 2 ? 1 : -1) * 3); c.locked = false; c.state = 'run'; c.hidden = false; c.progress = prog - k * 8; });
      }
    }
    else if (a.type === 'points') { for (const c of humans.length ? humans : g.cars) if (c.alive) c.bar = 3; }
    else if (a.type === 'big') {
      const me = humans.find((c) => c.alive) || g.cars.find((c) => c.alive);
      const t = me && g.big.siteAhead(me);
      if (t) g.big.arm(t, g, me.id);
    }
    else if (a.type === 'killbots') for (const c of g.cars) if (S.kinds.get(c.id) === 'bot') g.explodeCar(c, 'mine');
  }
}

/** Efeitos continuos: fumaca, fogo do nitro, motor e guincho. */
function ambient(g, dt) {
  for (const m of g.items.mortars) fx.iceTrail(m.x, m.z, m.y);
  for (const c of g.cars) {
    if (c.state === 'wreck') {
      if (!onScreen(c.x, c.y, c.z, 8)) continue;
      // carcaca: fumaca escura e chamas nos primeiros segundos
      if (Math.random() < dt * (c.wreckT < 4 ? 26 : 9)) fx.smoke(c.x + (Math.random() - 0.5) * 1.5, c.z + (Math.random() - 0.5) * 1.5, 1.4, c.y);
      if (c.wreckT < 4 && Math.random() < dt * 18) fx.fire(c.x, c.z, 0, 0, c.y);
      continue;
    }
    if (!c.alive || c.hidden) continue;
    const fx0 = Math.cos(c.h), fz0 = Math.sin(c.h);
    if (c.boost > 0) fx.fire(c.x - fx0 * 2.6, c.z - fz0 * 2.6, fx0, fz0, c.y);
    const onGround = c.state === 'run' && !c.air;
    // marcas dos pneus de tras quando derrapa, roda ou arranca de nitro
    const mark = onGround && c.state === 'run' && (c.slip > 2.7 || c.oil > 0 || c.boost > 0) && !(c.freeze > 0);
    for (const sd of [1, -1]) fx.skid(c.id * 2 + (sd > 0), mark, c.x - fx0 * 1.15 - fz0 * sd * 0.98, c.y, c.z - fz0 * 1.15 + fx0 * sd * 0.98);
    if (onGround && c.slip > 2.4 && Math.random() < dt * 40) fx.smoke(c.x - fx0 * 1.5, c.z - fz0 * 1.5, 0.6, c.y);
    if (onGround && c.speed > 8 && (c.onVerge || c.surf === 2 || c.surf === 8 || c.surf === 10) && Math.random() < dt * 30) {
      const dsK = g.track.theme?.kind === 'desert', vK = g.track.theme?.kind === 'volcano';
      const col = c.surf === 8 ? (dsK ? [0.78, 0.44, 0.25] : [0.88, 0.78, 0.56]) : c.surf === 10 ? (vK ? [0.28, 0.26, 0.30] : [0.76, 0.52, 0.36]) : vK ? [0.24, 0.22, 0.26] : dsK ? [0.74, 0.44, 0.26] : undefined;
      fx.dust(c.x - fx0 * 1.6, c.z - fz0 * 1.6, col, c.y);
    }
    if (onGround && c.speed > 5 && c.surf === 9 && Math.random() < dt * 38) {
      for (const sg of [-0.9, 0.9]) fx.emit({ x: c.x - fx0 * 1.2 - fz0 * sg, z: c.z - fz0 * 1.2 + fx0 * sg, y: c.y + 0.35, vx: -c.vx * 0.15 + (Math.random() - 0.5) * 4, vz: -c.vz * 0.15 + (Math.random() - 0.5) * 4, vy: 2.5 + Math.random() * 3.5, g: 24, life: 0.4, s0: 0.9, s1: 0.3, c0: [0.85, 0.96, 1], a0: 0.85, a1: 0 });
    }
    if (c.freeze > 0 && c.speed > 2 && Math.random() < dt * Math.min(90, 20 + c.speed * 2.5)) fx.meltWater(c.x, c.z, c.y, c.vx, c.vz);
    if (c.state === 'stun' && Math.random() < dt * 40) fx.smoke(c.x, c.z, 1, c.y);
    if (c.state === 'stun' && c.stun > 0.3 && Math.random() < dt * 30) fx.arcs(c.x, c.z, 2, c.y);
  }
  // bombas queimadas: fogo e fumaca ate o fim da partida; hidrantes quebrados soltam agua
  const pumps = g.track.scenery?.pumps;
  if (pumps) for (const p of pumps) if (p.burnt && p.type !== 'fuelbarrel') {
    if (Math.random() < dt * 22) fx.fire(p.x + (Math.random() - 0.5) * 0.8, p.z + (Math.random() - 0.5) * 0.8, 0, 0, p.y + 0.8);
    if (Math.random() < dt * 7) fx.smoke(p.x, p.z, 1.6, p.y + 2);
  }
  for (let i = S.geysers.length - 1; i >= 0; i--) {
    const gz = S.geysers[i];
    gz.t -= dt;
    if (gz.t <= 0) { S.geysers.splice(i, 1); continue; }
    if (Math.random() < dt * 50) fx.splash(gz.x + (Math.random() - 0.5) * 0.6, gz.z + (Math.random() - 0.5) * 0.6);
  }
}

requestAnimationFrame(frame);
syncMutes();
ui.splash();
window.__rw = S; // depuracao
window.__goto = goto;
window.__tracks = TRACKS;
window.__audio = audio;
// As ferramentas de simulação acessam a largada diretamente.
window.__restart = restartRace; window.__net = net; window.__start = (opts = {}) => startGame({ skipIntro: true, ...opts });
window.__trackIdx = (id) => TRACKS.findIndex((t) => t.id === id); // testes (tools/check-phone3d.js: troca de pista na sala)
window.__addBot = () => { if (participants().length < MAX_PLAYERS) addBot(); }; // testes (tools/check-phone3d.js)
// carrega o motor 3D em segundo plano (ou na hora, em modo ?capture/?debug/?autostart)
const boot3d = capture || qs.has('debug') || qs.has('autostart')
  ? ensureEngine()
  : new Promise((ok) => setTimeout(() => ensureEngine().then(ok), 150));
loadRemoteTracks().then(async () => { if (qs.has('autostart')) { await boot3d; startGame(); } }); // atalho de teste: /?debug&track=...&autostart
let clock = 0; // relogio virtual do S.tick: a gravacao nao depende da velocidade da maquina
S.tick = (dt = 1 / 60, n = 1, runAi = true) => { for (let i = 0; i < n; i++) withSim(() => tick(dt, capture ? (clock += dt * 1000) : performance.now(), runAi)); };
