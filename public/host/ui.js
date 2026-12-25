// Interface DOM do host: menus, HUD, banners, rotulos e marcadores de perigo.
import qrcode from 'qrcode';
import { COLORS, ITEM_ICON, cleanAvatar, CARS, carSvg } from '/shared/protocol.js';
import { icon, avatarSvg, ICONS } from '/shared/icons.js';

// dicas da tela de carregamento: [icone, titulo, texto]
const TIPS = [
  ['blast', 'Pontos de estilo', 'Derrapar, pular de rampa e eliminar rivais enche os 3 pontos do botão do meio do celular.'],
  ['tree', 'Ação pequena', 'Com 1 ponto, o botão do meio derruba a árvore marcada à frente. Ela explode no tronco e cai atravessada na pista.'],
  ['blast', 'Barris e dinamite', 'O ícone de explosão sobre um barril, um posto ou uma caixa de dinamite quer dizer que dá para detonar. Gaste 1 ponto quando o rival passar do lado.'],
  ['star', 'Ação grande', 'Com 3 pontos dá para mudar a pista até o fim da partida, como explodir uma ponte e obrigar todo mundo a pegar o desvio.'],
  ['skull', 'Eliminar dá ponto', 'Explodir um rival com um poder ou empurrar ele para o rio, o precipício ou o mato também vale ponto de estilo.'],
  ['warning', 'Saiu da pista?', 'Você tem 3 segundos para voltar. O celular mostra a câmera do seu carro para você achar o caminho.'],
  ['monitor', 'Olhe para a TV', 'Tudo que importa aparece na tela grande. O celular vibra quando você pega poder, é atingido ou está saindo do quadro.'],
  ['video', 'Ficou para trás?', 'Quem sai do quadro da câmera tem 4 segundos para voltar antes de explodir. O líder nunca é cortado.'],
  ['missile', 'Míssil', 'Vai reto para a frente. Mire num rival alinhado com você.'],
  ['mine', 'Mina', 'Fica no chão atrás de você. Cuidado para não passar por cima da própria mina.'],
  ['nitro', 'Nitro', 'Um empurrão de velocidade. Use numa reta e o rastro de fogo queima quem vem atrás.'],
  ['claw', 'Garra', 'Agarra o carro da frente e joga ele para trás de você.'],
  ['oil', 'Óleo', 'Deixa uma poça escorregadia atrás de você.'],
  ['ice', 'Gelo', 'Lança uma bomba de gelo à frente que congela quem estiver lá.'],
  ['laser', 'Laser', 'Raio longo para a frente que derrete quem estiver na linha.'],
  ['whomp', 'Whomp', 'Empurra para longe todo mundo que estiver em volta de você.'],
  ['gamepad', 'Controle no celular', 'Segure a seta da esquerda ou da direita para virar. As duas juntas dão ré.'],
  ['keyboard', 'Teclado', 'No computador, as setas viram, Espaço usa o poder e Shift (ou E) aciona o botão de estilo.'],
  ['bridge', 'Atalhos', 'Algumas pistas têm atalhos e caminhos alternativos. Quem está no atalho não é cortado pela câmera.'],
];

const LOGO = new URL('./logo.png', import.meta.url).href;
const ART_MS = 5000; // da cidade inteira a destruida, no carregamento (igual a animacao `ruin` em host.css)
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** Foto (data URL) ou emoji do perfil do celular; '' sem avatar. Revalida porque vem da rede. */
const avatarHtml = (av) => {
  const a = cleanAvatar(av);
  return !a ? '' : a.startsWith('data:') ? `<img class="avatar" src="${a}" alt="">` : `<span class="avatar">${avatarSvg(a)}</span>`;
};

export function qrSvg(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true });
}

export class UI {
  constructor() {
    this.screen = $('screen');
    this.hud = $('hud');
    this.bannerEl = $('banner');
    this.labelsEl = $('labels');
    this.loaderEl = $('loader');
    this.teaserWrap = $('teaser-bg');
    this.teaserVid = $('bg-teaser');
    this.teaserCap = $('teaser-cap');
    this._teaserInit = false;
    this.nav = () => {};
    this.chips = new Map();
    this.labelEls = new Map();
    this.dangerEls = new Map();
    this.bannerTimer = 0;
    this.debug = false;
    this.screen.addEventListener('click', (e) => {
      const t = e.target.closest('[data-nav]');
      if (t) this.nav(t.dataset.nav, t.dataset.i !== undefined ? Number(t.dataset.i) : undefined);
    });
    const p = new URLSearchParams(location.search).get('safe');
    if (p) {
      const [t, r, b, l] = p.split(',').map((n) => `${Number(n) || 0}px`);
      const s = document.documentElement.style;
      s.setProperty('--u-t', t); s.setProperty('--u-r', r); s.setProperty('--u-b', b); s.setProperty('--u-l', l);
    }
  }

  trackLoading(entry, stage) {
    this.setTeaser(false);
    const el = this.loaderEl;
    if (!el.classList.contains('track-loading')) this.showTip(!!entry.def?.noStyle); // dica nova a cada pista carregando
    el.classList.add('track-loading');
    el.querySelector('.ld-title').textContent = entry.name;
    const img = el.querySelector(':scope > img');
    if (entry.thumb && img.getAttribute('src') !== entry.thumb) img.src = entry.thumb;
    this.showArt(entry.art);
    this.setLoading(true, stage);
  }

  /** Arte do mapa no carregamento: a cidade inteira vai virando a destruida. So `opacity` anima (roda no compositor, entao
   *  segue lisa enquanto a pista e montada). */
  showArt(art) {
    const el = this.loaderEl;
    el.classList.toggle('has-art', !!art);
    let box = el.querySelector('.ld-art');
    if (!art) { box?.remove(); this.art = null; return; }
    if (box) return; // ja esta rodando neste carregamento
    box = document.createElement('div');
    box.className = 'ld-art';
    box.innerHTML = `<img src="${esc(art.whole)}" alt=""><img class="ruin" src="${esc(art.ruin)}" alt="">`;
    el.prepend(box);
    const a = (this.art = { ends: 0 });
    a.ready = Promise.race([
      Promise.all([...box.children].map((i) => i.decode())).then(() => { box.classList.add('go'); a.ends = performance.now() + ART_MS; }),
      new Promise((r) => setTimeout(r, 3000)), // rede lenta nao segura a corrida
    ]).catch((e) => console.warn('arte do mapa:', e.message));
  }
  artReady() { return this.art?.ready; }
  /** Espera a transicao acabar (mais um respiro com tudo destruido). */
  artDone() { return new Promise((r) => setTimeout(r, this.art?.ends ? Math.max(0, this.art.ends + 500 - performance.now()) : 0)); }

  showTour(name) {
    this.screen.innerHTML = `<div class="tour">
      <div class="tour-caption"><strong>${esc(name)}</strong>
      <div><span class="tour-count"></span><span class="tour-place"></span></div></div>
      <button class="tour-skip" data-nav="ok">Pular ${icon('next')}</button>
      <div class="ld-tip tour-tip">${this.tipHtml || ''}</div>
    </div>`;
  }

  tourCut(shot) {
    const caption = this.screen.querySelector('.tour-caption');
    caption.querySelector('.tour-count').textContent = `0${shot.index + 1} / 0${shot.count}`;
    caption.querySelector('.tour-place').textContent = shot.label;
    caption.classList.toggle('alt', shot.index % 2 === 1);
  }

  /** Dica na tela de carregamento: sorteia uma que nao saiu nas ultimas vezes. */
  showTip(noStyle = false) {
    let el = this.loaderEl.querySelector('.ld-tip');
    if (!el) { el = document.createElement('div'); el.className = 'ld-tip'; this.loaderEl.appendChild(el); }
    this.tipSeen ||= [];
    const pool = TIPS.map((_, i) => i).filter((i) => !this.tipSeen.includes(i) && !(noStyle && /estilo|\d pontos? /i.test(TIPS[i][1] + ' ' + TIPS[i][2]))); // pista sem estilo: sem dica de estilo
    const i = pool[Math.floor(Math.random() * pool.length)];
    this.tipSeen.push(i); if (this.tipSeen.length > TIPS.length - 3) this.tipSeen.shift();
    const [ic, title, text] = TIPS[i];
    this.tipHtml = `<span class="tip-ic">${icon(ic)}</span><div><b>${esc(title)}</b><p>${esc(text)}</p></div>`;
    el.innerHTML = this.tipHtml; // a mesma dica continua no sobrevoo da pista
  }

  /** Esconde o loader inicial (index.html) ou exibe com mensagem customizada. */
  setLoading(on, text = 'Carregando…') {
    if (!this.loaderEl) return;
    if (!on && this.loaderEl.classList.contains('track-loading')) {
      this.loaderEl.classList.remove('track-loading');
      this.showArt(null);
      this.loaderEl.querySelector('img').src = LOGO;
      this.loaderEl.querySelector('.ld-title').textContent = 'RACING WARS';
    }
    const t = this.loaderEl.querySelector('.ld-txt');
    if (t) t.textContent = text;
    this.loaderEl.hidden = !on;
  }

  /** Liga/desliga o video teaser persistente no fundo (continua tocando nos menus e retoma sem travar ao sair da corrida). */
  setTeaser(show, { captions = false } = {}) {
    const wrap = this.teaserWrap, v = this.teaserVid;
    if (!wrap || !v) return;
    clearTimeout(this._teaserWatch);
    if (!show) {
      wrap.hidden = true;
      if (this.teaserCap) this.teaserCap.classList.remove('on');
      if (!v.paused) v.pause();
      return;
    }
    wrap.hidden = false;
    if (this.teaserCap) this.teaserCap.hidden = !captions;
    if (navigator.connection?.saveData) return;
    v.muted = true;
    v.defaultMuted = true;
    v.loop = true;
    v.playsInline = true;
    if (!this._teaserInit) {
      this._teaserInit = true;
      const tt = v.textTracks?.[0];
      if (tt && this.teaserCap) {
        tt.mode = 'hidden';
        tt.oncuechange = () => {
          const c = tt.activeCues?.[0];
          if (c) this.teaserCap.textContent = c.text;
          this.teaserCap.classList.toggle('on', !!c && !this.teaserCap.hidden);
        };
      }
      const tryPlay = () => { if (!wrap.hidden && v.paused) v.play().catch(() => {}); };
      v.addEventListener('canplay', tryPlay);
      v.addEventListener('loadeddata', tryPlay);
      ['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, tryPlay, { passive: true }));
    }
    // ao voltar de uma partida, o decoder de video pausado/oculto pode travar no Chrome: garante retomada no proximo frame + vigia
    const resume = () => {
      if (wrap.hidden) return;
      if (v.readyState < 2) v.load();
      v.play().catch(() => {});
      const t0 = v.currentTime;
      this._teaserWatch = setTimeout(() => {
        if (wrap.hidden) return;
        if (v.paused || Math.abs(v.currentTime - t0) < 0.01) {
          try { v.currentTime = (t0 + 0.05) % (v.duration || 28); } catch {}
          v.play().catch(() => {});
        }
      }, 450);
    };
    requestAnimationFrame(resume);
  }

  clear() { this.setLoading(false); this.setTeaser(false); this.screen.innerHTML = ''; }

  splash() {
    this.setLoading(false);
    this.setTeaser(true, { captions: true });
    // o editor de mapa so aparece com o debug ligado (F3 ou ?debug)
    this.screen.innerHTML = `<div class="scr splash" data-nav="ok">
      <div class="streaks" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="logo"><img src="${LOGO}" alt="" width="256" height="256">RACING<br>WARS<small>ATÉ 30 JOGADORES · CELULAR É O CONTROLE</small></div>
      <button class="btn go" data-nav="ok">${icon('play')} CLIQUE PARA COMEÇAR</button>
      ${this.debug ? '<a class="btn btn2" href="editor/" onclick="event.stopPropagation()">EDITOR DE MAPA</a>' : ''}
      <div class="how"><div><i>${icon('monitor')}</i>Esta tela mostra a corrida</div><div><i>${icon('phone')}</i>Escaneie o QR Code com o celular</div><div><i>${icon('gamepad')}</i>Celular vira volante</div></div>
      <div class="hint">O clique libera o som do jogo.</div></div>`;
  }

  /** Liga/desliga o debug: na tela inicial, mostra ou esconde o editor de mapa. */
  setDebug(on) {
    this.debug = on;
    if (this.screen.querySelector('.splash')) this.splash();
  }

  lobby(o) {
    this.setLoading(false);
    this.setTeaser(true, { captions: false });
    const slots = o.slots.map((s, i) => {
      if (!s) return `<div class="slot" style="--c:${COLORS[i].hex}"><span class="dot" style="opacity:.25"></span><span style="opacity:.4">livre</span></div>`;
      const tag = icon(s.kind === 'phone' ? (s.master ? 'crown' : 'phone') : s.kind === 'bot' ? 'bot' : 'keyboard');
      return `<div class="slot on" style="--c:${COLORS[i].hex}">${avatarHtml(s.avatar) || '<span class="dot"></span>'}<span class="sname">${esc(s.name)}</span><span class="scar" title="${CARS[s.body ?? i % CARS.length].name} · ${COLORS[s.paint ?? i].name}">${carSvg(s.body ?? i % CARS.length, COLORS[s.paint ?? i].hex)}</span><span class="tag">${tag}${s.connected === false ? ' · off' : ''}</span></div>`;
    }).join('');
    const cells = [...String(o.code)].map((ch) => `<span>${esc(ch)}</span>`).join('');
    this.screen.innerHTML = `<div class="scr lobbyscr">
      <div class="ltitle"><img src="${LOGO}" alt="" width="256" height="256">RACING WARS</div>
      <div class="lobby">
        <div class="joincard">
          <div class="jhead"><i>${icon('phone')}</i>APONTE A CÂMERA DO CELULAR</div>
          <div class="qr">${o.qr}</div>
          <div class="or">ou digite o código</div>
          <div class="code" aria-label="Código da sala">${cells}</div>
          <div class="url">${esc(o.padUrl)}</div>
          ${o.ips > 1 ? `<div class="hint">IP errado? Aperte <b>I</b> (${o.ipIdx + 1}/${o.ips})</div>` : ''}
        </div>
        <div class="lobby-right">
          <div class="slots">${slots}</div>
          <div class="lobby-ctrls">
            <span class="hint">Bots: <b>${o.bots}</b> <button class="btn sm" data-nav="left">−</button> <button class="btn sm" data-nav="right">+</button></span>
            <span class="hint">Teclado (<b>K</b>): <b>${o.kbd ? 'ligado · V cor · X modelo' : 'off'}</b></span>
            <span class="hint">IA (<b>G</b>): <button class="btn sm" data-nav="up">${o.difficulty} ▸</button></span>
          </div>
          <button class="btn go-lobby" data-nav="ok">ESCOLHER COPA ${icon('right')}</button>
          <div class="hint">${o.masterName ? `<b>${esc(o.masterName)}</b> (Master) controla os menus pelo celular.` : 'Conecte um celular para ser o Master, ou aperte Enter.'}</div>
        </div>
      </div></div>`;
  }

  cups(list, sel) {
    this.setTeaser(true, { captions: false });
    this.screen.innerHTML = `<div class="scr cups"><h2>Escolha a copa</h2>
      <div class="cards">${list.map((c, i) => `<div class="card ${i === sel ? 'sel' : ''}" data-nav="pick" data-i="${i}"><h3>${icon(c.icon)} ${c.name}</h3><p>${c.desc}</p></div>`).join('')}</div>
      <div class="hint"><b>${icon('left')} ${icon('right')}</b> escolher · <b>OK</b> confirmar · <b>VOLTAR</b> lobby</div>
      <button class="btn" data-nav="ok">CONFIRMAR</button></div>`;
  }

  /**
   * Seletor de pistas (1.2.6): duas fileiras, com e sem pontos de estilo, todas na tela sem rolar. Os mapas ficam pequenos e o
   * escolhido cresce; a foto dele enche o fundo. A tela so e montada uma vez: mudar a escolha troca classes, para animar.
   */
  tracks(list, sel, champLen = 1, folder = null) {
    if (folder) return this.trackFolder(list, sel, champLen, folder);
    this.setTeaser(false);
    const cur = list[sel], key = list.map((c) => c.id).join();
    let scr = this.screen.querySelector('.scr.pick');
    if (!scr || scr.dataset.key !== key) {
      const card = (c, i) => `<div class="pcard${c.folder ? ' folder' : ''}" data-nav="pick" data-i="${i}"><img class="pm" src="${esc(c.thumb || '')}" alt=""><div class="pt"><b>${esc(c.name.replace(/ V\d$/, ''))}</b>${/ V\d$/.test(c.name) ? `<i>${c.name.slice(-2)}</i>` : ''}<p>${esc(c.desc)}</p></div></div>`;
      const row = (r, ic, title, sub) => `<section class="prow r${r}"><h3>${icon(ic)} ${title}<small>${sub}</small></h3><div class="pcards">${list.map((c, i) => ((c.row || 0) === r ? card(c, i) : '')).join('')}</div></section>`;
      this.screen.innerHTML = `<div class="scr tracks pick"><div class="pbg"></div>
        <div class="thead"><button class="btn sm btn2" data-nav="back" title="Voltar (ESC)">${icon('left')} VOLTAR</button><h2>Escolha o mapa</h2><span class="pspace"></span></div>
        <div class="prows">${row(0, 'blast', 'Com pontos de estilo', 'derrube pontes, prédios e árvores')}${row(1, 'flag', 'Sem pontos de estilo', 'os mapas originais, só corrida e poderes')}</div>
        <div class="tfoot"><span class="hint"><b>${icon('left')}${icon('right')}</b> mapa · <b>${icon('up')}${icon('down')}</b> com ou sem estilo · <b>ESC</b> copas</span><button class="btn" data-nav="ok"></button></div></div>`;
      scr = this.screen.querySelector('.scr.pick');
      scr.dataset.key = key;
    }
    for (const el of scr.querySelectorAll('.pcard')) {
      const on = Number(el.dataset.i) === sel;
      el.classList.toggle('sel', on);
      const c = list[el.dataset.i];
      if (on && c.photo && !el.querySelector('.pf')) { // a foto grande so e baixada quando o mapa e escolhido
        const im = Object.assign(new Image(), { className: 'pf', alt: '' });
        im.onload = () => { el.style.setProperty('--ar', im.naturalHeight / im.naturalWidth); im.classList.add('on'); }; // o cartao toma a proporcao da foto: nada e cortado
        im.src = c.photo; el.querySelector('.pm').after(im);
      }
    }
    for (const r of scr.querySelectorAll('.prow')) r.classList.toggle('on', !!r.querySelector('.pcard.sel'));
    scr.querySelector('.tfoot .btn').textContent = cur.folder ? 'ABRIR ▸' : 'LARGAR!';
    const bg = scr.querySelector('.pbg'), src = cur.photo || cur.thumb || '';
    if (bg.dataset.src !== src) {
      bg.dataset.src = src;
      const im = Object.assign(new Image(), { alt: '' });
      im.onload = () => { // cruza com a foto anterior; quem chegou atrasado (a escolha ja mudou) nao entra
        if (bg.dataset.src !== src) return;
        const old = [...bg.children]; bg.append(im); im.getBoundingClientRect(); im.classList.add('on');
        setTimeout(() => old.forEach((o) => o.remove()), 600);
      };
      im.src = src;
    }
    if (cur.art) new Image().src = cur.art.ruin; // ja baixa a destruida, para o carregamento comecar na hora
  }

  /** Conteudo de uma pasta (pistas importadas, so no PC): grade com miniatura que rola. */
  trackFolder(list, sel, champLen, folder) {
    this.setTeaser(true, { captions: false });
    const cur = list[sel];
    const fallback = (icon) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120"><rect width="200" height="120" fill="#20262d"/><g transform="translate(70 30) scale(2.5)" fill="#f0b429">${ICONS[icon] || ''}</g></svg>`);
    const card = (c, i) => `<div class="tcard ${i === sel ? 'sel' : ''} ${c.art ? 'art' : ''} ${c.locked ? 'lock' : ''} ${c.folder ? 'folder' : ''}" data-nav="pick" data-i="${i}">${c.folder ? '<span class="tl">' + icon('folder') + ' PASTA</span>' : c.locked ? '<span class="tl tl-lock">' + icon('lock') + ' BLOQUEADO</span>' : ''}<img src="${esc(c.thumb || fallback(c.icon))}" alt="" loading="lazy"><div class="tn">${icon(c.icon)} ${esc(c.name)}</div><div class="ts">${esc(c.locked ? 'Em breve' : c.folder ? `${c.subtitle} · abrir ▸` : c.subtitle || (c.def ? 'Circuito próprio' : ''))}</div></div>`;
    this.screen.innerHTML = `<div class="scr tracks">
      <div class="thead">
        <button class="btn sm btn2" data-nav="back" title="Voltar (ESC)">${icon('left')} VOLTAR</button>
        <h2>Circuitos › Sonic</h2>
        <div class="tnav">
          <button class="btn sm tnav-btn" data-nav="up" title="Subir na lista">${icon('up')}</button>
          <button class="btn sm tnav-btn" data-nav="down" title="Descer na lista">${icon('down')}</button>
        </div>
      </div>
      <div class="tgrid">${list.map((c, i) => (c.locked && !list[i - 1]?.locked ? '<div class="tbreak"></div>' : '') + card(c, i)).join('')}</div>
      <div class="tinfo"><b>${icon(cur.icon)} ${esc(cur.name)}</b> — ${esc(cur.locked ? 'Mapa temporariamente bloqueado.' : cur.desc)}</div>
      <div class="tfoot">
        ${cur.race ? `<span class="hint">Campeonato: <button class="btn sm" data-nav="champ">${champLen} ${champLen > 1 ? 'pistas' : 'pista'} ▸</button></span>` : ''}
        <span class="hint"><b>${icon('up')}${icon('down')}${icon('left')}${icon('right')}</b> escolher · <b>OK</b> largar · <b>ESC</b> ${folder ? 'sai da pasta' : 'copas'}</span>
        <button class="btn ${cur.locked ? 'btn-lock' : ''}" data-nav="ok" ${cur.locked ? 'disabled' : ''}>${cur.locked ? icon('lock') + ' BLOQUEADO' : cur.folder ? 'ABRIR ▸' : 'LARGAR!'}</button>
      </div></div>`;
    this.screen.querySelector('.tcard.sel')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /** Menu de pausa (1.1.3): a opcao `sel` fica destacada (0 continuar, 1 reiniciar, 2 sair). */
  pause(sel = 0) {
    const opts = [['play', 'CONTINUAR'], ['restart', 'REINICIAR CORRIDA'], ['home', 'SAIR DA PARTIDA']];
    const items = opts.map(([ic, label], i) => `<button class="pmenu-it${i === sel ? ' sel' : ''}" data-nav="pause:${i}">${i === sel ? '▶ ' : ''}${label}</button>`).join('');
    this.screen.innerHTML = `<div class="scr clear pmenu"><h2 style="font-size:60px">PAUSADO</h2>${items}<span class="hint"><b>${icon('up')}${icon('down')}</b> escolher · <b>OK</b> confirmar · <b>ESC</b> continuar</span></div>`;
  }

  /** Fim de uma corrida: colocacao, tempo e pontos; com campeonato, a classificacao acumulada e o botao da proxima pista. */
  raceResults({ race, total, trackName, round, rounds, last }) {
    this.setTeaser(false);
    const medal = (p) => (p === 1 ? icon('trophy') : p + 'º');
    const raceRows = race.map((r) => `<tr class="${r.place === 1 ? 'first' : ''}" style="--c:${COLORS[r.color].hex}"><td>${medal(r.place)}</td><td><span class="dot"></span>${esc(r.name)}</td><td>${esc(r.time)}</td><td>+${r.points}</td></tr>`).join('');
    const totRows = total ? total.map((r) => `<tr class="${r.place === 1 ? 'first' : ''}" style="--c:${COLORS[r.color].hex}"><td>${medal(r.place)}</td><td><span class="dot"></span>${esc(r.name)}</td><td>${r.points} pts</td></tr>`).join('') : '';
    const champion = total && last ? total[0] : null;
    const title = champion ? `${icon('trophy')} ${esc(champion.name)} é o campeão!` : esc(trackName || 'Fim da corrida');
    const sub = rounds > 1 ? `Pista ${round} de ${rounds}${last ? ' — fim do campeonato' : ''}` : 'Fim da corrida';
    this.screen.innerHTML = `<div class="scr"><div class="logo" style="font-size:min(7vw,11vh,64px)">${title}</div>
      <div class="hint">${sub}</div>
      <div class="tables${race.length > 10 ? ' many' : ''}"><div><h3>${esc(trackName)}</h3><table class="table">${raceRows}</table></div>
      ${total ? `<div><h3>Classificação geral</h3><table class="table">${totRows}</table></div>` : ''}</div>
      <button class="btn" data-nav="ok">${last ? 'VOLTAR AO LOBBY' : 'PRÓXIMA PISTA ' + icon('right')}</button>
      ${last ? '' : '<button class="btn btn2" data-nav="back" style="margin:0">SAIR PARA O LOBBY</button>'}</div>`;
  }

  results(rows, title, reason) {
    this.setTeaser(false);
    const body = rows.map((r, i) => `<tr class="${i === 0 ? 'first' : ''}" style="--c:${COLORS[r.color].hex}"><td>${i === 0 ? icon('trophy') : i + 1 + 'º'}</td><td><span class="dot"></span>${esc(r.name)}</td><td>${r.points} pts</td></tr>`).join('');
    this.screen.innerHTML = `<div class="scr"><div class="logo" style="font-size:min(9vw,84px)">${esc(title)}</div>
      <div class="hint">${reason === 'points' ? 'Chegou ao máximo de pontos!' : 'Fim da corrida — vence quem tem mais pontos.'}</div>
      <table class="table${rows.length > 10 ? ' many' : ''}">${body}</table><button class="btn" data-nav="ok">VOLTAR AO LOBBY</button></div>`;
  }

  // ---------- HUD ----------
  initHud(game, names, avatars = new Map()) {
    this.vpRoot = null; this.vpEls = null; this.vpKey = '';
    this.laps = game.track.def.laps ?? 3;
    this.race = game.mode === 'race';
    this.hud.classList.toggle('race', this.race);
    this.hud.innerHTML = `<div class="cards"></div><div class="lap"><b>LAP <span class="lapn">1/${this.laps}</span></b><small class="info"></small></div><div class="kill"></div>`;
    this.chips.clear();
    const top = this.hud.querySelector('.cards');
    top.classList.toggle('crowded', game.cars.length > 16);
    top.classList.toggle('nosty', !!game.track.def.noStyle);
    const GLYPH = ['▲', '●', '■', '◆', '★', '✚', '⬢', '✦'];
    for (const c of game.cars) {
      const el = document.createElement('div');
      el.className = 'card-p';
      el.style.setProperty('--c', COLORS[c.color].hex);
      const ticks = Array.from({ length: 20 }, () => '<i></i>').join('');
      el.innerHTML = `<div class="av">${avatarHtml(avatars.get(c.id)) || GLYPH[c.color % 8]}</div><div class="bd"><div class="l1"><span class="nm">${esc(names.get(c.id) || 'Piloto')}</span><span class="rk"></span><span class="sty" title="Pontos de estilo"><i></i><i></i><i></i></span><span class="it"></span></div><div class="bar">${ticks}</div></div>`;
      top.appendChild(el);
      this.chips.set(c.id, { el, it: el.querySelector('.it'), rk: el.querySelector('.rk'), ticks: [...el.querySelectorAll('.bar i')], sty: [...el.querySelectorAll('.sty i')], last: -1 });
    }
    this.info = this.hud.querySelector('.info');
    this.killEl = this.hud.querySelector('.kill');
    for (const e of this.labelEls.values()) e?.remove();
    for (const e of this.dangerEls.values()) e.remove();
    this.labelEls.clear();
    this.dangerEls.clear();
    for (const c of game.cars) {
      this.labelEls.set(c.id, null); // sem nametags sobre os carros
      const d = document.createElement('div');
      d.className = 'danger';
      d.style.color = d.style.borderColor = COLORS[c.color].hex;
      d.style.display = 'none';
      this.labelsEl.appendChild(d);
      this.dangerEls.set(c.id, d);
    }
  }


  clearHud() {
    this.vpRoot = null; this.vpEls = null; this.vpKey = '';
    document.body.classList.remove('split');
    this.hud.innerHTML = '';
    this.labelsEl.innerHTML = '';
    this.chips.clear();
    this.labelEls.clear();
    this.dangerEls.clear();
  }

  /** Colocacao: vivos por progresso; mortos por ordem inversa de morte. */
  order(game) {
    if (game.mode === 'race') return game.raceOrder().map((c) => c.id);
    const alive = game.ranking().map((c) => c.id);
    const dead = game.deaths.slice().reverse().filter((id) => !alive.includes(id));
    const order = [...alive, ...dead];
    for (const c of game.cars) if (!order.includes(c.id)) order.push(c.id);
    return order;
  }

  /** Numero flutuante (+2 / -1) ao lado do cartao do piloto; fica ate `fadeDeltas` (proximo spawn). */
  showDelta(id, d) {
    const ch = this.chips.get(id);
    if (!ch || this.race) return;
    if (!ch.delta) {
      ch.delta = document.createElement('span');
      ch.delta.className = 'pdelta';
      ch.el.appendChild(ch.delta);
    }
    ch.delta.textContent = d > 0 ? `+${d}` : `${d}`;
    ch.delta.classList.toggle('up', d > 0);
    ch.delta.classList.remove('fade');
    ch.delta.style.opacity = 1;
  }

  fadeDeltas() {
    for (const ch of this.chips.values()) if (ch.delta) { ch.delta.classList.add('fade'); ch.delta.style.opacity = 0; }
  }

  updateHud(game) {
    const order = this.order(game);
    for (const c of game.cars) {
      const ch = this.chips.get(c.id);
      if (!ch) continue;
      const pts = game.points.get(c.id);
      if (ch.last !== pts) {
        if (ch.last >= 0) { ch.el.classList.add('pop'); setTimeout(() => ch.el.classList.remove('pop'), 350); }
        ch.ticks.forEach((t, i) => t.classList.toggle('on', i < pts));
        ch.last = pts;
      }
      // pontos de estilo: 3 marcas que enchem aos poucos (como o anel do botao no celular)
      const sb = Math.floor(Math.max(0, Math.min(3, c.bar || 0)) * 8) / 8;
      if (ch.sb !== sb) { ch.sb = sb; ch.sty.forEach((m, i) => { const f = Math.max(0, Math.min(1, sb - i)); m.style.setProperty('--f', f); m.classList.toggle('full', f >= 1); }); }
      ch.el.classList.toggle('dead', !c.alive);
      const pos = order.indexOf(c.id);
      if (ch.pos !== pos) {
        ch.pos = pos;
        ch.el.style.order = pos;
        ch.rk.textContent = pos < 0 ? '' : (pos + 1) + 'º';
      }
      const ic = c.alive && c.item ? c.item : '';
      if (ch.itKind !== ic) { ch.itKind = ic; ch.it.innerHTML = ic ? icon(ITEM_ICON[ic]) : ''; }
    }
    const lead = this.race ? game.raceOrder()[0] : game.ranking()[0];
    const lap = lead ? Math.min(game.lapOf(lead), this.laps) : 1;
    const lapLabel = this.hud.querySelector('.lapn');
    const lapText = `${lap}/${this.laps}`;
    if (lapLabel.textContent !== lapText) lapLabel.textContent = lapText;
    if (this.race) {
      const t = Math.max(0, game.time || 0), m = Math.floor(t / 60);
      this.info.textContent = `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`;
    } else {
      const info = `Rodada ${game.round} · ${game.aliveCars().length} vivos`;
      if (this.info.textContent !== info) this.info.textContent = info;
    }
  }

  killfeed(text, color) {
    if (!this.killEl) return;
    const s = document.createElement('span');
    s.innerHTML = `<b style="color:${color}">●</b> ${esc(text)}`;
    this.killEl.appendChild(s);
    setTimeout(() => s.remove(), 4200);
    while (this.killEl.children.length > 5) this.killEl.firstChild.remove();
  }

  updateLabels(game, project, cam) {
    const W = innerWidth, H = innerHeight;
    for (const c of game.cars) {
      const d = this.dangerEls.get(c.id);
      if (!d) continue;
      if (!c.alive || c.hidden) { d.style.display = 'none'; continue; }
      // perigo: o carro esta perto de ficar para tras (borda de baixo) ou de sair pelos lados
      const r = game.state === 'RACING' ? Math.max(cam.edgeRatio(c.x, c.z, c.y), game.offroadRatio(c)) : 0;
      // fora do quadro (3 s) ou fora da pista (3 s): contagem ate explodir
      const left = c.offT > 0 ? String(Math.max(1, Math.ceil(3 - c.offT))) : c.cutT > 0 ? String(Math.max(1, Math.ceil(3 - c.cutT))) : '';
      if (d.textContent !== left) d.textContent = left;
      d.classList.toggle('count', !!left);
      if (r > 0.72 || left) {
        const q = project(c.x, c.y, c.z);
        const m = 30;
        d.style.display = 'block';
        d.style.left = Math.max(m, Math.min(W - m, q.behind ? W / 2 : q.x)) + 'px';
        d.style.top = (q.behind ? H - m : Math.max(m, Math.min(H - m, q.y))) + 'px';
      } else d.style.display = 'none';
    }
    // placas de estilo: sobem acima do carro e somem em 1,4 s
    const now = performance.now();
    for (let i = (this.pops || []).length - 1; i >= 0; i--) {
      const p = this.pops[i], age = (now - p.t0) / 1400;
      if (age >= 1) { p.el.remove(); this.pops.splice(i, 1); continue; }
      const c = game.carById(p.car);
      if (c) { const q = project(c.x, c.y, c.z); if (!q.behind) { p.x = q.x; p.y = q.y; } }
      if (p.x == null) { p.el.style.display = 'none'; continue; }
      p.el.style.display = 'block';
      p.el.style.left = Math.max(80, Math.min(W - 80, p.x)) + 'px';
      p.el.style.top = Math.max(96, Math.min(H - 40, p.y - 54 - age * 40 - p.stack * 30)) + 'px';
      p.el.style.opacity = age < 0.75 ? 1 : 1 - (age - 0.75) / 0.25;
    }
  }

  /** Placa de estilo sobre o carro (DERRAPAGEM 1,8 s, PULO 1,4 s, ELIMINOU AZUL). */
  stylePop(car, text, color) {
    this.pops ||= [];
    const el = document.createElement('div');
    el.className = 'spop';
    el.style.setProperty('--c', color);
    el.textContent = text;
    document.body.appendChild(el);
    const stack = this.pops.filter((p) => p.car === car).length; // duas placas juntas no mesmo carro: uma acima da outra
    this.pops.push({ car, el, t0: performance.now(), stack, x: null, y: null });
    while (this.pops.length > 8) this.pops.shift().el.remove();
  }

  /** Esconde os avisos de perigo da camera compartilhada (na tela dividida cada celula tem o seu). */
  hideDanger() {
    for (const d of this.dangerEls.values()) d.style.display = 'none';
  }

  // ---------- tela dividida ----------
  /**
   * Monta/atualiza o HUD de cada celula. cells: [{ id, rect, warn }]; spare = retangulo livre (classificacao) ou null.
   * Sem cells (modo normal) remove tudo e devolve o HUD de sempre.
   */
  splitHud(game, cells, spare, names) {
    document.body.classList.toggle('split', !!cells);
    const cardsEl = this.hud.querySelector('.cards');
    if (cardsEl) {
      if (cells && spare && spare.h > game.cars.length * 31 + 16) Object.assign(cardsEl.style, { left: spare.x + 8 + 'px', top: spare.y + 8 + 'px', display: 'flex', maxHeight: spare.h - 16 + 'px' });
      else if (cells) cardsEl.style.display = 'none';
      else { cardsEl.style.left = cardsEl.style.top = cardsEl.style.maxHeight = ''; cardsEl.style.display = ''; }
    }
    if (!cells) { if (this.vpRoot) { this.vpRoot.remove(); this.vpRoot = null; this.vpEls = null; this.vpKey = ''; } return; }
    const key = cells.map((c) => `${c.id}:${c.rect.x | 0},${c.rect.y | 0},${c.rect.w | 0},${c.rect.h | 0}`).join('|');
    if (!this.vpRoot) { this.vpRoot = document.createElement('div'); this.vpRoot.id = 'vps'; this.hud.appendChild(this.vpRoot); }
    if (key !== this.vpKey) {
      this.vpKey = key;
      this.vpRoot.classList.toggle('tiny', cells.length > 12);
      this.vpRoot.innerHTML = '';
      this.vpEls = new Map();
      for (const c of cells) {
        const car = game.carById(c.id);
        const el = document.createElement('div');
        el.className = 'vp';
        el.style.cssText = `left:${c.rect.x}px;top:${c.rect.y}px;width:${c.rect.w}px;height:${c.rect.h}px;--c:${COLORS[car ? car.color : c.id].hex}`;
        el.innerHTML = '<div class="vp-top"><span class="vp-name"></span><span class="vp-lap"></span></div><div class="vp-rank"></div><div class="vp-item"></div><div class="vp-pts"></div><div class="vp-warn">' + icon('warning') + ' VOLTE PARA O PELOTÃO!</div>';
        this.vpRoot.appendChild(el);
        this.vpEls.set(c.id, { el, name: el.querySelector('.vp-name'), lap: el.querySelector('.vp-lap'), rank: el.querySelector('.vp-rank'), item: el.querySelector('.vp-item'), pts: el.querySelector('.vp-pts'), warn: el.querySelector('.vp-warn') });
      }
    }
    const order = this.order(game);
    for (const c of cells) {
      const e = this.vpEls.get(c.id), car = game.carById(c.id);
      if (!e || !car) continue;
      const nm = names.get(c.id) || 'Piloto';
      if (e.name.textContent !== nm) e.name.textContent = nm;
      const lap = Math.min(game.lapOf(car), this.laps);
      if (e.lapV !== lap) { e.lapV = lap; e.lap.textContent = `LAP ${lap}/${this.laps}`; }
      const rank = car.alive ? (order.indexOf(c.id) + 1) + 'º' : '×';
      if (e.rankV !== rank) { e.rankV = rank; e.rank.textContent = rank; }
      e.rank.classList.toggle('dead', !car.alive);
      const ic = car.alive && car.item ? car.item : '';
      if (e.itemKind !== ic) { e.itemKind = ic; e.item.innerHTML = ic ? icon(ITEM_ICON[ic]) : ''; e.item.classList.toggle('on', !!ic); }
      const pts = game.points.get(c.id) ?? 0;
      if (e.ptsV !== pts) { e.ptsV = pts; e.pts.textContent = '●'.repeat(pts) + '○'.repeat(Math.max(0, 20 - pts)); }
      e.warn.style.display = c.warn ? 'block' : 'none';
    }
  }

  /** Aviso curto no topo da tela (ex.: troca de camera). */
  toast(text, ms = 1400) {
    if (!this.toastEl) { this.toastEl = document.createElement('div'); this.toastEl.id = 'toast'; document.body.appendChild(this.toastEl); }
    this.toastEl.textContent = text;
    this.toastEl.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('on'), ms);
  }

  // ---------- banner ----------
  banner(html, ms = 0) {
    this.bannerEl.innerHTML = html;
    clearTimeout(this.bannerTimer);
    if (ms) this.bannerTimer = setTimeout(() => (this.bannerEl.innerHTML = ''), ms);
  }
  bannerClear() { clearTimeout(this.bannerTimer); this.bannerEl.innerHTML = ''; }
}
