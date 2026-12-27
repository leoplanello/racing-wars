import { Effects, loadSound } from './effects.js';
import { cues, chooseVoice } from './voice-cues.js';
import { Motors, SampleVoices, LOOPS } from './motors.js';
import { BailePlayer } from './baile-audio.js';
const SOUND_URL = (name) => new URL(`./sounds/${name}.wav`, import.meta.url).href;
// Audio procedural (WebAudio): motor, pneus, efeitos, riff de rock em loop e faixa do milharal (Farm Jump: cornfield.mp3 com fallback de orgao).
const CORNFIELD_URL = new URL('./cornfield.mp3', import.meta.url).href;
// musicas de partida (tools/musicas.js; fora do git). Sem a pasta, ficam o riff, o milharal e a balada
const MUSIC_URL = (f) => new URL(`./music/${f}`, import.meta.url).href;
// 1.2: faixas um pouco mais altas (antes 2.0 = +6 dB sobre -15 LUFS) e cada uma acertada pelo LUFS medido (index.json)
const TRACK_GAIN = 2.5;
const TRACK_LUFS = -15; // volume em que tools/musicas.js grava as faixas
const MUSIC_GAIN = 0.22; // volume geral da musica (antes 0.16); vale tambem para milharal, balada e riff
// sincronia com o VAI: a partida informa a cada quadro quanto falta (syncGo); passando disto, a faixa salta para o tempo certo
const SYNC_TOL = 0.025; // s (4.0: era 0,012; abaixo de ~25 ms a oscilacao dos quadros lentos virava salto)
// o 'go' e tratado no quadro seguinte ao instante previsto: em media meio quadro depois (o quadro e medido em syncGo)

// ---------- loop e sincronia (puro: os testes importam daqui) ----------
/** Posicao no arquivo depois de tocar `elapsed` s a partir de `pos`, com loop nativo em [a, b). */
export function loopPos(pos, elapsed, a, b) {
  const p = pos + elapsed;
  return p < b ? p : a + ((p - a) % (b - a));
}
/** Diferenca p - q entre duas posicoes, pelo caminho mais curto quando as duas estao dentro do loop. */
export function loopDiff(p, q, a, b) {
  const d = p - q, L = b - a;
  return p >= a && q >= a ? ((((d + L / 2) % L) + L) % L) - L / 2 : d;
}
/** Onde entrar agora para chegar em `target` daqui a `lead` s. Antes do comeco do arquivo, entra pelo loop. */
export function entryPoint(target, lead, a, b) {
  const p = target - lead;
  return p >= 0 ? p : a + ((((p - a) % (b - a)) + (b - a)) % (b - a));
}
/** O "1" de compasso do loop mais perto de `pos` (dando a volta no loop). */
export function nearestDownbeat(meta, pos) {
  let best = meta.go, d0 = Infinity;
  for (const d of meta.downbeats || []) {
    const e = Math.abs(loopDiff(pos, d, meta.loopStart, meta.loopEnd));
    if (e < d0) { d0 = e; best = d; }
  }
  return best;
}
/** Metadados do index.json com o que o jogo usa. Sem `go` (index.json antigo): loop de antes, sem sincronia. */
export function trackMeta(t) {
  const gain = TRACK_GAIN * 10 ** ((TRACK_LUFS - (Number.isFinite(t.lufs) ? t.lufs : TRACK_LUFS)) / 20);
  if (Number.isFinite(t.go) && t.loopEnd > t.loopStart) return { ...t, gain, sync: true };
  // o arquivo comeca limpo; a emenda (2 s) fica depois do periodo, entao so entra a partir da segunda volta
  return { ...t, gain, sync: false, loopStart: 2.25 + t.start, loopEnd: 2.25 + t.start + t.length, xf: 0, go: null, downbeats: [] };
}
/**
 * Grava a emenda cruzada no proprio buffer: os `xf` s antes de `loopEnd` passam aos poucos para os `xf` s antes de
 * `loopStart`, entao o salto do loop nativo cai entre amostras iguais. A curva compensa a correlacao dos dois trechos
 * (iguais: fade linear; diferentes: potencia constante). Devolve os indices do corte e a correlacao.
 */
export function bakeSeam(channels, sr, loopStart, loopEnd, xf, gainDb = 0) {
  const n = Math.round(xf * sr), i0 = Math.round(loopEnd * sr) - n, j0 = Math.round(loopStart * sr) - n;
  if (n <= 0 || j0 < 0 || i0 <= j0) return null;
  // nivela o volume: o fim do loop chega ao volume do loopStart numa rampa de 3 s que termina 2 s antes do corte
  // (seamDb, medido com ebur128 por tools/musicas.js); devagar demais para ouvir, e o corte fica sem degrau
  if (gainDb) {
    const r1 = Math.round((loopEnd - 2) * sr), r0 = Math.max(Math.round(loopStart * sr), r1 - 3 * sr), end = Math.round(loopEnd * sr);
    for (const c of channels) for (let i = r0; i < end; i++) c[i] *= 10 ** ((gainDb * Math.min(1, (i - r0) / Math.max(1, r1 - r0))) / 20);
  }
  let sab = 0, saa = 0, sbb = 0;
  for (const c of channels) for (let i = 0; i < n; i++) { const x = c[i0 + i], y = c[j0 + i]; sab += x * y; saa += x * x; sbb += y * y; }
  const rho = Math.max(0, Math.min(1, sab / Math.sqrt(saa * sbb + 1e-20)));
  for (const c of channels) {
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, ga = 1 - u, gb = u, k = 1 / Math.sqrt(ga * ga + gb * gb + 2 * rho * ga * gb);
      c[i0 + i] = (c[i0 + i] * ga + c[j0 + i] * gb) * k;
    }
  }
  return { from: i0, to: i0 + n, rho };
}
// 1.1.1: volume de cada gravacao igualado (ffmpeg ebur128): explosoes em -18 LUFS, batidas em -19, rangido -22, sirene -24,
// sem passar de -1 dBFS de pico. Antes iam de -9 a -27 LUFS (a sirene e o desabamento cobriam tudo, metal e cerca sumiam).
const REC_NORM = { 'barrel-a': 0.55, 'barrel-b': 0.56, can: 0.93, 'car-a': 0.62, 'car-b': 0.76, collapse: 0.39, crash: 0.46, creak: 1.02, explosion: 0.61, 'fence-a': 0.82, 'fence-b': 1.3, glass: 0.79, laser: 0.85, 'metal-a': 1.08, 'metal-b': 1.41, metal: 0.59, 'mine-b': 0.51, mine: 0.59, 'missile-a': 1.0, 'missile-b': 0.83, snap: 0.99, 'tree-hit': 1.11, 'wall-a': 0.78, 'wall-b': 0.56 };
const REC_VOICES = 10; // gravacoes tocando ao mesmo tempo, no maximo (dez batidas no mesmo quadro nao viram ruido)
const CORN_GAIN = 3.0; // faixa do milharal sobre a musica (antes 1.8): bem presente sem clipar (pico ~0.6 no master)

const fallback = {
  chasm: 'fall', wet: 'fall', land: 'bump', trainHit: 'bump', snowball: 'avalanche',
  clawMiss: 'clawDrop', clawLoad: 'clawDrop', clawThrow: 'bump', clawSmash: 'bump',
  throwLand: 'bump', finish: 'win', bigArm: 'creak', bombArm: 'creak', hazardHit: 'whomp',
  pause: 'menu', resume: 'menu',
};

// Posição estéreo e atraso de entrada em segundos. Até a voz mais curta
// ainda está tocando quando o último participante do grupo começa.
const crowd = [
  [0, 0], [-.68, 0], [.68, .032], [-.32, .060], [.32, .084], [-.88, .103],
  [.88, .122], [.12, .157], [-.51, .174], [.51, .196], [-.15, .225],
  [.77, .262], [-.77, .296], [.43, .331], [-.43, .370], [.21, .415],
];

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.musicOn = false;
    this.step = 0;
    this.nextT = 0;
    this.mute = { music: false, sfx: false };
    try { Object.assign(this.mute, JSON.parse(localStorage.getItem('rw-mute') || '{}')); } catch {}
  }

  setMuted(kind, on) {
    this.mute[kind] = !!on;
    try { localStorage.setItem('rw-mute', JSON.stringify(this.mute)); } catch {}
    this.applyMute();
  }

  applyMute() {
    if (!this.ctx) return;
    // 1.7.1: cancela a volta agendada por um estrondo (duck); sem isso o mudo durava so ate o fim dela
    const t = this.ctx.currentTime;
    for (const [g, v] of [[this.music.gain, this.mute.music || this.paused ? 0 : MUSIC_GAIN], [this.sfx.gain, this.mute.sfx ? 0 : 0.7]]) {
      g.cancelScheduledValues(t);
      g.setValueAtTime(v, t);
    }
    this.duckEnd = 0;
  }

  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    // compressor no fim: 7 motores, musica e explosoes juntos nunca estouram (e o som fica mais encorpado)
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -14; this.limiter.knee.value = 8; this.limiter.ratio.value = 6;
    this.limiter.attack.value = 0.004; this.limiter.release.value = 0.18;
    this.master.connect(this.limiter); this.limiter.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.7; this.sfx.connect(this.master);
    this.music = ctx.createGain(); this.music.gain.value = MUSIC_GAIN; this.music.connect(this.master);
    // ruido branco e ruido quente (marrom + branco, 2.5 s) reutilizaveis para foguete/turbo
    const len = Math.floor(ctx.sampleRate * 2.5);
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    this.warmNoiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0), dw = this.warmNoiseBuf.getChannelData(0);
    let lastW = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      d[i] = w;
      lastW = (lastW + 0.14 * w) / 1.14;
      dw[i] = Math.max(-1, Math.min(1, lastW * 1.9 + w * 0.45));
    }
    this.motors = new Motors(ctx, this.sfx, this.noiseBuf);
    // gravacoes reais (0.7.0): troca as vozes quando os loops do Jeep e do pneu terminam de carregar; sem eles fica o antigo
    const names = [...LOOPS.map(([n]) => n), 'tires'];
    Promise.all(names.map((n) => fetch(SOUND_URL(n === 'tires' ? 'tires' : 'jeep-' + n)).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b))))
      .then((bufs) => {
        this.motors?.stop();
        this.motors = new SampleVoices(ctx, this.sfx, Object.fromEntries(names.map((n, i) => [n, bufs[i]])), this.noiseBuf, this.effects);
      }).catch(() => {});
    // efeitos gravados (0.9.1, Mixkit): explosao, mina, metal, batida, sirene, arvore; sem o arquivo fica o som gerado
    this.effects = new Effects(ctx, this.sfx);
    this.effects.load().catch(() => {});
    this.samples = {};
    for (const file of ['pedestres.mp3', 'wilhelm.ogg', 'nuclear.mp3']) {
      loadSound(file, ctx, ctx).then(buffer => {
        if (buffer) this.samples[file.split('.')[0]] = buffer;
      });
    }
    this.rec = {}; this.recLast = {};
    for (const n of ['explosion', 'mine', 'metal', 'crash', 'creak', 'snap', 'car-a', 'car-b', 'missile-a', 'missile-b', 'mine-b', 'barrel-a', 'barrel-b', 'tree-hit', 'metal-a', 'metal-b', 'wall-a', 'wall-b', 'fence-a', 'fence-b', 'glass', 'can', 'collapse', 'laser']) {
      loadSound('sfx-' + n + '.mp3', ctx, ctx).then(buffer => {
        if (buffer) this.rec[n] = buffer;
      });
    }
    // distorcao para a guitarra
    this.dist = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 512) - 1; curve[i] = Math.tanh(x * 6); }
    this.dist.curve = curve;
    this.gtrF = ctx.createBiquadFilter(); this.gtrF.type = 'lowpass'; this.gtrF.frequency.value = 2600;
    // riff passa por um ganho proprio (abaixa quando a musica do milharal entra)
    this.riffBus = ctx.createGain(); this.riffBus.connect(this.music);
    this.dist.connect(this.gtrF); this.gtrF.connect(this.riffBus);
    // musica do milharal (Farm Jump): faixa MP3 (cornTrackBus, sem lowpass) + fallback procedural de orgao (cornBus)
    this.cornBus = ctx.createGain(); this.cornBus.gain.value = 0;
    this.cornF = ctx.createBiquadFilter(); this.cornF.type = 'lowpass'; this.cornF.frequency.value = 2400;
    this.cornBus.connect(this.cornF); this.cornF.connect(this.music);
    this.cornTrackBus = ctx.createGain(); this.cornTrackBus.gain.value = 0;
    this.cornTrackBus.connect(this.music);
    this.cornBuf = null; this.cornSrc = null; this.cornStopTimer = null;
    this.loadCornTrack();
    // balada da Cidade Neon: techno de 124 bpm composto aqui (nenhum arquivo), entra quando um carro passa pela porta
    this.clubBus = ctx.createGain(); this.clubBus.gain.value = 0; this.clubBus.connect(this.music);
    this.clubOn = false; this.clubUntil = 0; this.clubNext = 0; this.clubStep = 0;
    this.baile = new BailePlayer(ctx, this.music);
    this.baileProx = 0;
    this.tracks = []; this.trackSrc = null; this.trackToken = 0; this.lastTrack = null;
    this.track = null; this.cue = null; this.pausedAt = null; // faixa carregada, largada que ela persegue, ponto da pausa
    fetch(MUSIC_URL('index.json')).then((r) => (r.ok ? r.json() : [])).then((list) => {
      this.tracks = list;
      this.preloadNext();
      if (this.musicOn) this.startTrack(); // a partida comecou antes de a lista chegar
    }).catch(() => {});
    this.applyMute();
    this.timer = setInterval(() => this.tick(), 25);
  }

  /** Pre-carrega e decodifica cornfield.mp3 para tocar sem atraso ao entrar no milharal. */
  loadCornTrack() {
    if (!this.ctx || this.cornLoading || this.cornBuf) return;
    this.cornLoading = true;
    fetch(CORNFIELD_URL)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((ab) => (ab && this.ctx ? this.ctx.decodeAudioData(ab) : null))
      .then((buf) => {
        this.cornBuf = buf;
        // se ja estava no milharal quando terminou de carregar, troca para o MP3 na hora
        if (buf && this.cornOn) this.startCornMp3();
      })
      .catch(() => {});
  }

  startCornMp3() {
    if (!this.ctx || !this.cornBuf) return;
    clearTimeout(this.cornStopTimer);
    if (this.cornEnded) return; // a faixa ja tocou inteira nesta passagem: nao repete (volta a musica normal)
    if (!this.cornSrc) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.cornBuf;
      src.loop = false; // toca uma vez; o milharal foi encurtado para cada passagem caber nela
      src.connect(this.cornTrackBus);
      src.onended = () => {
        if (this.cornSrc !== src) return;
        this.cornSrc = null;
        if (!this.cornOn) return;
        this.cornEnded = true;
        const t1 = this.ctx.currentTime;
        this.cornTrackBus.gain.setTargetAtTime(0, t1, 0.3);
        this.riffBus.gain.setTargetAtTime(1, t1, 0.85);
      };
      src.start(0);
      this.cornSrc = src;
    }
    const t = this.ctx.currentTime;
    this.cornBus.gain.setTargetAtTime(0, t, 0.25);
    this.cornTrackBus.gain.setTargetAtTime(CORN_GAIN, t, 0.4);
  }

  /** Liga no comeco de cada partida (sorteia a faixa) e desliga no fim. */
  /** Pausa do jogo (1.1.1): a musica para no ponto em que estava e volta dali (velocidade 0 nas faixas, riff parado). */
  setPaused(p) {
    if (!this.ctx || !!p === !!this.paused) return;
    this.paused = !!p;
    const t = this.ctx.currentTime;
    // 1.1.3: cancela a volta do volume agendada por um estrondo (duck); sem isso, pausar logo depois de uma explosao
    // deixava a musica voltar sozinha 0,35 s depois
    this.music.gain.cancelScheduledValues(t);
    this.music.gain.setValueAtTime(this.music.gain.value, t);
    this.music.gain.setTargetAtTime(p || this.mute.music ? 0 : MUSIC_GAIN, t, 0.06);
    if (this.cornSrc) this.cornSrc.playbackRate.setValueAtTime(p ? 0 : 1, p ? t + 0.3 : t);
    this.baile?.setPaused(p);
    // 1.2: a faixa sorteada para de verdade e guarda o ponto; na volta, recomeca dali (e a sincronia segue valendo)
    // a contagem para junto: o VAI previsto anda o tempo da pausa
    if (p) this.pausedT = t;
    else if (this.cue && this.pausedT != null) { const d = t - this.pausedT; this.cue.goT += d; this.cue.ests = this.cue.ests.map(([a, b]) => [a + d, b + d]); this.cue.hist = this.cue.hist.map(([a, b]) => [a + d, b]); }
    if (p && this.trackSrc) {
      this.pausedAt = this.trackPos(t + 0.08);
      this.fadeOut(this.trackSrc, t, 0.08);
      this.trackSrc = null;
    } else if (!p) this.resumeTrack();
  }

  /** Posicao da faixa sorteada no instante `t` do ctx (null sem faixa tocando). */
  trackPos(t) {
    const s = this.trackSrc, m = this.track?.meta;
    if (!s || !m) return null;
    return t <= s.t0 ? s.pos0 : loopPos(s.pos0, t - s.t0, m.loopStart, m.loopEnd);
  }

  fadeOut(s, t, fade) {
    const g = s.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + fade);
    try { s.src.stop(t + fade + 0.05); } catch {}
  }

  /** Unica forma de tocar a faixa (inicio, volta da pausa, ressincronia): toca de `pos` em `when`, com emenda cruzada. */
  playAt(pos, when, fade = 0.05) {
    const { buffer, meta } = this.track, ctx = this.ctx;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffer;
    src.loop = true;
    // nas amostras exatas: o corte gravado por bakeSeam termina na amostra do loopEnd
    src.loopStart = Math.round(meta.loopStart * buffer.sampleRate) / buffer.sampleRate;
    src.loopEnd = Math.round(meta.loopEnd * buffer.sampleRate) / buffer.sampleRate;
    pos = Math.max(0, Math.min(pos, meta.loopEnd - 0.001));
    const old = this.trackSrc;
    if (old) {
      // potencia constante: os dois trechos sao pontos diferentes da musica
      const n = 16, cos = new Float32Array(n), sin = new Float32Array(n);
      for (let i = 0; i < n; i++) { const a = (i / (n - 1)) * Math.PI / 2; cos[i] = Math.cos(a) * meta.gain; sin[i] = Math.sin(a) * meta.gain; }
      const g = old.gain.gain;
      g.cancelScheduledValues(when);
      g.setValueCurveAtTime(cos, when, fade);
      try { old.src.stop(when + fade + 0.05); } catch {}
      gain.gain.setValueCurveAtTime(sin, when, fade);
    } else {
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(meta.gain, when + fade);
    }
    src.connect(gain); gain.connect(this.riffBus); // o milharal abaixa a faixa sorteada
    src.start(when, pos);
    this.trackSrc = { src, gain, t0: when, pos0: pos };
  }

  /** Comeca (ou volta a) tocar a faixa carregada, no ponto certo para a largada que estiver em curso. */
  resumeTrack() {
    if (!this.ctx || !this.musicOn || this.paused || !this.track || this.trackSrc) return;
    const now = this.ctx.currentTime, m = this.track.meta, when = now + 0.03;
    if (this.pausedAt != null) { const p = this.pausedAt; this.pausedAt = null; this.playAt(p, when, 0.08); return; }
    if (!m.sync) { this.playAt(0, when, 0.02); return; }
    // a largada em curso, ou a que acabou de passar (faixa que so ficou pronta depois do VAI: entra na grade dele)
    const cue = this.cue && this.cue.goT > now - 120 ? this.cue : null;
    if (cue && cue.target == null) cue.target = m.go; // a faixa acabou de carregar: primeira largada dela
    const target = cue?.target ?? m.go, lead = cue ? cue.goT - when : 3; // sem largada informada: como se a contagem comecasse agora
    this.playAt(lead >= 0 ? entryPoint(target, lead, m.loopStart, m.loopEnd) : loopPos(target, -lead, m.loopStart, m.loopEnd), when, 0.3);
  }

  /**
   * Chamado a cada quadro antes do VAI (intro e contagem), com os segundos que faltam. So a primeira largada de cada
   * faixa e sincronizada: o tempo forte `go` cai no VAI. 4.0: rodadas seguintes, reagrupamento e renascimento nao mexem
   * mais na posicao (antes a faixa saltava para o "1" mais perto a cada contagem). A previsao do VAI e a mediana dos
   * ultimos quadros e a faixa so salta se ela errar mais de SYNC_TOL: com FPS baixo a leitura de cada quadro oscila
   * dezenas de ms e a correcao a cada 0,25 s reiniciava a faixa varias vezes (o engasgo).
   */
  syncGo(remaining) {
    if (!this.ctx || this.paused || !this.musicOn || !(remaining > 0) || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.cue && now > this.cue.goT + 0.2) this.firstGo = false; // o VAI desta faixa ja passou: nunca mais mexe
    if (!this.firstGo) return;
    const dt = now - (this.lastSync ?? -1);
    this.lastSync = now;
    if (dt > 0.004 && dt < 0.1) this.frameDt = (this.frameDt ?? 1 / 60) * 0.9 + dt * 0.1; // media dos quadros
    // 4.0: velocidade do jogo nos ultimos 0,5 s. Abaixo de 20 FPS cada quadro avanca no maximo 50 ms e a contagem anda
    // mais devagar que o relogio: o VAI cai em agora + falta / velocidade
    if (!this.cue) this.cue = { target: null, fixT: -1, ests: [], hist: [] };
    const h = this.cue.hist;
    if (h.length && h[h.length - 1][1] - remaining > 0.5) { h.length = 0; this.cue.ests.length = 0; this.cue.fixes = 0; } // intro pulada
    h.push([now, remaining]);
    while (h.length > 2 && now - h[1][0] >= 0.5) h.shift();
    let rate = h.length > 1 && now - h[0][0] > 0.2 ? (h[0][1] - remaining) / (now - h[0][0]) : 1;
    rate = rate > 0.92 ? 1 : Math.max(0.2, rate);
    const est = now + remaining / rate + Math.min(0.03, (this.frameDt ?? 1 / 60) / 2);
    const e = this.cue.ests;
    e.push([now, est]);
    if (e.length > 9) e.shift();
    this.cue.goT = e.map((q) => q[1]).sort((x, y) => x - y)[e.length >> 1];
    // so corrige com a previsao parada nos ultimos quadros: engasgo, intro pulada e FPS oscilando ficam de fora ate assentar
    const span = now - e[0][0], steady = e.length >= 5 && Math.abs(est - e[0][1]) < 0.1 * span + 0.03;
    const m = this.track?.meta;
    if (!m?.sync) return; // ainda carregando (resumeTrack entra no ponto certo) ou index.json antigo
    if (this.cue.target == null) this.cue.target = m.go;
    if (!this.trackSrc) { if (steady || remaining < 0.5 || span > 2) this.resumeTrack(); return; }
    const goT = this.cue.goT, err = loopDiff(this.trackPos(goT), this.cue.target, m.loopStart, m.loopEnd);
    if (!steady || Math.abs(err) <= SYNC_TOL || now - this.cue.fixT < 0.5 || remaining < 0.1) return;
    // no maximo duas correcoes por largada (FPS oscilando nunca assenta); a intro pulada zera a conta (abaixo)
    if ((this.cue.fixes || 0) >= 2) return;
    this.cue.fixes = (this.cue.fixes || 0) + 1;
    const when = now + 0.03;
    this.cue.fixT = now;
    this.playAt(entryPoint(this.cue.target, goT - when, m.loopStart, m.loopEnd), when, Math.abs(err) < 0.08 ? 0.04 : 0.3);
  }

  /** Abaixa a musica por um instante (estrondo) e volta em ~1 s: a explosao nao briga com a faixa. */
  duck(k = 0.5) {
    if (!this.ctx || this.paused || this.mute.music) return;
    const t = this.ctx.currentTime, g = this.music.gain;
    // 1.7.1: estrondos seguidos nao empilham: dentro de 1 s do ultimo so um mais forte aprofunda; antes cada um cancelava
    // a volta do anterior e a musica ficava pela metade enquanto durassem as explosoes
    if (t < (this.duckEnd || 0) && k >= this.duckK) return;
    this.duckK = k; this.duckEnd = t + 1;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.setTargetAtTime(MUSIC_GAIN * k, t, 0.03);
    g.setTargetAtTime(MUSIC_GAIN, t + 0.35, 0.35);
  }

  setMusic(on, file = '') {
    this.musicOn = on;
    if (!on) { this.baile?.stop(); this.baileProx = 0; }
    this.stopTrack();
    if (on) this.startTrack(file);
  }
  /** A proxima partida toca de novo a faixa atual (reinicio da corrida). */
  repeatTrack() { if (this.cur) this.again = this.cur; }

  stopTrack() {
    this.trackToken = (this.trackToken || 0) + 1; // cancela o carregamento em andamento
    this.track = null; this.cue = null; this.pausedAt = null;
    if (!this.trackSrc) return;
    const { src, gain } = this.trackSrc, t = this.ctx.currentTime;
    this.trackSrc = null;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.setTargetAtTime(0, t, 0.1);
    src.stop(t + 0.5);
  }

  /** Sorteia a proxima faixa (nunca a mesma da partida anterior). */
  pickTrack() {
    const options = this.tracks.filter((x) => x.file !== this.lastTrack);
    return options[Math.floor(Math.random() * options.length)] || this.tracks[0];
  }

  /** Busca e decodifica uma faixa e grava a emenda do loop; faixa longa (> 300 s) so busca agora e decodifica na hora. */
  loadTrack(track) {
    const decode = async (data) => {
      // faixa longa decodificada a 32 kHz para gastar menos memoria na TV
      const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const decoder = track.start + track.length > 300 && Off ? new Off(2, 1, 32000) : this.ctx;
      const buffer = await decoder.decodeAudioData(data);
      const meta = trackMeta(track);
      if (meta.sync) {
        const chans = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
        if (!bakeSeam(chans, buffer.sampleRate, meta.loopStart, meta.loopEnd, meta.xf || 0.2, meta.seamDb || 0)) meta.sync = false;
      }
      return { meta, buffer };
    };
    const bytes = fetch(MUSIC_URL(track.file)).then((r) => r.arrayBuffer());
    let ready = track.start + track.length > 300 ? null : bytes.then(decode);
    bytes.catch(() => {}); ready?.catch(() => {});
    return { track, ready: () => (ready ||= bytes.then(decode)) }; // decodifica uma vez so (o ArrayBuffer e consumido)
  }

  /** Deixa a primeira faixa pronta quando a lista chega. As seguintes vem no carregamento de cada partida (prepareTrack): decodificar
   *  e gravar a emenda durante a introducao travava. */
  preloadNext() {
    if (this.ctx && this.tracks.length && !this.next) this.next = this.loadTrack(this.pickTrack());
  }

  /** Busca e decodifica ja a faixa que startTrack(file) vai tocar: decodificar com a corrida na tela travava. */
  async prepareTrack(file = '') {
    if (!this.ctx || !this.tracks?.length) return;
    const own = file && this.tracks.find((x) => x.file === file);
    if (!this.again || (own && this.again.track !== own)) {
      if (own) this.again = this.loadTrack(own);
      else { this.again = this.next || this.loadTrack(this.pickTrack()); this.next = null; }
    }
    await Promise.race([this.again.ready(), new Promise((r) => setTimeout(r, 8000))]).catch(() => {}); // rede lenta nao segura a corrida
  }

  /**
   * Uma faixa sorteada (nunca a mesma da partida anterior), em loop ate o fim da partida (matchEnd e a saida chamam
   * setMusic(false); no milharal ela fica muda por baixo da cornfield.mp3). 1.2: loop em compassos inteiros com a
   * emenda gravada no buffer, e a entrada sincronizada para o tempo forte `go` cair no VAI (syncGo).
   */
  async startTrack(file = '') {
    if (!this.ctx || !this.tracks?.length) return;
    // 1.2: a faixa ja vem pre-carregada (preloadNext); buscar e decodificar na hora levava ~2,5 s com o jogo carregando
    const own = file && this.tracks.find((x) => x.file === file); // pista com musica propria (def.music)
    let next = this.again;
    this.again = null;
    if (!next || (own && next.track !== own)) next = own ? this.loadTrack(own) : null;
    if (!next) { next = this.next || this.loadTrack(this.pickTrack()); this.next = null; }
    this.cur = next;
    this.lastTrack = next.track.file;
    const token = ++this.trackToken;
    try {
      const { meta, buffer } = await next.ready();
      if (token !== this.trackToken) return;
      this.track = { meta, buffer };
      this.firstGo = true; // a primeira largada desta faixa cai no tempo forte `go`
      this.resumeTrack(); // pausado: espera a volta
    } catch (error) {
      console.warn('musica', next.track.file, error);
    }
  }

  /** Algum carro no milharal: silencia totalmente a musica normal e toca a faixa do milharal; volta em fade ao sair. */
  setCornfield(on) {
    if (!this.ctx || !!on === !!this.cornOn) return;
    this.cornOn = !!on;
    const t = this.ctx.currentTime;
    this.riffBus.gain.setTargetAtTime(on ? 0 : 1, t, on ? 0.3 : 0.85);
    if (on) {
      clearTimeout(this.cornStopTimer); // voltou ao milharal antes de a faixa parar: continua de onde estava
      if (this.cornEnded) { this.riffBus.gain.setTargetAtTime(1, t, 0.3); return; }
      if (this.cornBuf) {
        this.startCornMp3();
      } else {
        if (!(this.cornUntil > t)) { this.cornNext = t + 0.05; this.cornStep = 0; this.cornHeat = 0; }
        this.cornBus.gain.setTargetAtTime(1.0, t, 0.55);
      }
    } else {
      this.cornBus.gain.setTargetAtTime(0, t, 0.7);
      this.cornTrackBus.gain.setTargetAtTime(0, t, 0.65);
      this.cornUntil = t + 3.5;
      clearTimeout(this.cornStopTimer);
      this.cornStopTimer = setTimeout(() => {
        if (this.cornOn) return;
        this.cornEnded = false; // milharal vazio: a proxima passagem comeca a faixa do inicio
        if (this.cornSrc) {
          const src = this.cornSrc;
          this.cornSrc = null;
          try { src.stop(); } catch {}
          try { src.disconnect(); } catch {}
        }
      }, 2600);
    }
  }

  /** Baile do Rio de Janeiro: proximidade 2D gradual (abafado + eco longe, limpo perto) em crossfade com a musica. */
  setBaile(prox, active) {
    if (!this.ctx) return;
    const p = active ? Math.max(0, Math.min(1, prox || 0)) : 0;
    this.baileProx = p;
    this.baile?.setProximity(p, active);
    const t = this.ctx.currentTime;
    if (!this.cornOn && !this.clubOn) {
      this.riffBus.gain.setTargetAtTime(Math.cos(p * Math.PI / 2), t, 0.12); // potencia constante: no meio do caminho o som total nao cai pela metade
    }
    if (!this.baile?.ready) {
      this.setClub(p > 0.02, true);
      if (this.clubOn && this.funk) this.clubBus.gain.setTargetAtTime(p * 2.5, t, 0.12);
    }
  }

  /** Algum carro na balada: o riff abaixa e o DJ assume; ao sair, o som da balada some em fade atras da porta. */
  setClub(on, funk = false) {
    if (!this.ctx || (on && !funk && this.tracks.length) || !!on === this.clubOn) return;
    this.clubOn = !!on;
    if (on) this.funk = funk;
    const t = this.ctx.currentTime;
    this.riffBus.gain.setTargetAtTime(on ? 0 : 1, t, on ? 0.25 : 0.9);
    this.clubBus.gain.setTargetAtTime(on ? (funk ? 2.5 : 1.6) : 0, t, on ? 0.3 : 0.6);
    if (on && !(this.clubUntil > t)) { this.clubNext = t + 0.05; this.clubStep = 0; }
    if (!on) this.clubUntil = t + 3;
  }
  /** Um passo de semicolcheia do techno: bumbo reto, palma no 2 e 4, chimbal no contratempo, baixo e acorde a cada 2 compassos. */
  clubPlay(step, t, s16) {
    const ctx = this.ctx, i = step % 16, bar = Math.floor(step / 16);
    const out = this.clubBus;
    if (this.funk) {
      // Tamborzão em duas respostas, grave alternado com caixa seca.
      if ([0,3,6,8,11,14].includes(i)) {
        const drum = ctx.createOscillator(), env = ctx.createGain();
        const low = i === 0 || i === 8 || i === 11;
        drum.frequency.setValueAtTime(low ? 145 : 260, t);
        drum.frequency.exponentialRampToValueAtTime(low ? 48 : 118, t + .085);
        env.gain.setValueAtTime(low ? .94 : .48, t);
        env.gain.exponentialRampToValueAtTime(.001, t + .2);
        drum.connect(env); env.connect(out); drum.start(t); drum.stop(t + .22);
      }
      if ([2,5,10,13,15].includes(i)) this.noise(t,.08,1700,900,.37,'bandpass',out);
      if (i % 2) this.noise(t,.034,8200,8000,.12,'highpass',out);
      return;
    }
    if (i % 4 === 0) { // bumbo
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      g.gain.setValueAtTime(1.0, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.3);
    }
    if (i === 4 || i === 12) this.noise(t, 0.12, 1400, 900, 0.5, 'bandpass', out); // palma
    if (i % 4 === 2) this.noise(t, 0.09, 8000, 8000, 0.35, 'highpass', out); // chimbal aberto no contratempo
    else if (i % 2 === 1) this.noise(t, 0.03, 9000, 9000, 0.12, 'highpass', out);
    // baixo rolando nas semicolcheias fora do bumbo (la menor, muda a cada 4 compassos)
    const roots = [55, 55, 49, 61.74], root = roots[Math.floor(bar / 4) % 4];
    if (i % 4 !== 0) {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = root * (i % 4 === 3 ? 2 : 1);
      f.type = 'lowpass'; f.frequency.setValueAtTime(380 + 500 * ((bar % 8) / 8), t); f.Q.value = 6;
      g.gain.setValueAtTime(0.32, t); g.gain.exponentialRampToValueAtTime(0.001, t + s16 * 0.9);
      o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + s16);
    }
    if (i === 0 && bar % 2 === 0) { // acorde curto (stab) com filtro abrindo
      for (const m of [2, 2.378, 2.997, 4]) {
        const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.value = root * m * 2;
        f.type = 'lowpass'; f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(3200, t + 0.08);
        g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
      }
    }
  }

  // ---------- musica ----------
  tick() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    // 1.7.1: a TV nao recebe toque (os celulares mandam pela rede): se o navegador suspender o som (PC que dormiu, saida de
    // som trocada, 'interrupted'), ninguem chamava resume e a musica ficava muda ate alguem tocar na tela
    if (ctx.state === 'running') this.ran = true;
    else if (this.ran && ctx.state !== 'closed' && !(Date.now() < this.resumeAt)) { this.resumeAt = Date.now() + 1000; ctx.resume?.()?.catch?.(() => {}); }
    if (!this.musicOn) { this.nextT = ctx.currentTime + 0.1; this.setCornfield(false); this.setClub(false); this.setBaile(0, false); return; }
    if (this.paused) { this.nextT = ctx.currentTime + 0.1; this.clubNext = this.cornNext = ctx.currentTime + 0.1; return; } // pausado: riff, balada e orgao esperam
    this.baile?.tick();
    if (this.clubOn || this.clubUntil > ctx.currentTime) {
      const s16 = 60 / (this.funk ? 130 : 124) / 4;
      while (this.clubNext < ctx.currentTime + 0.15) { this.clubPlay(this.clubStep, this.clubNext, s16); this.clubStep++; this.clubNext += s16; }
    }
    if (!this.cornBuf && (this.cornOn || this.cornUntil > ctx.currentTime)) {
      const s16 = 60 / 66 / 4; // semicolcheia a 66 bpm
      while (this.cornNext < ctx.currentTime + 0.15) {
        this.cornPlay(this.cornStep, this.cornNext, s16);
        this.cornStep++;
        this.cornNext += s16;
      }
    }
    if (this.tracks.length) return; // tocando a faixa sorteada, sem o riff
    const spb = 60 / 158 / 2; // colcheia
    while (this.nextT < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextT, spb);
      this.step = (this.step + 1) % 64;
      this.nextT += spb;
    }
  }
  playStep(step, t, spb) {
    const bar = Math.floor(step / 8) % 8, i = step % 8;
    const roots = [82.41, 82.41, 98.0, 82.41, 110.0, 98.0, 82.41, 123.47];
    const root = roots[bar];
    // riff: palm mute nas colcheias, acentos nas notas 0,3,6
    const accent = i === 0 || i === 3 || i === 6;
    const f = root * (i === 5 ? 1.5 : i === 7 && bar % 2 ? 1.335 : 1);
    this.guitar(f * 2, t, spb * (accent ? 1.6 : 0.7), accent ? 0.9 : 0.55);
    if (accent) this.guitar(f * 3, t, spb * 1.6, 0.5); // quinta
    // bateria
    if (i === 0 || i === 4) this.kick(t);
    // caixa e hi-hat desligados: o ruido agudo constante incomodava
    // if (i === 2 || i === 6) this.snare(t);
    // this.hat(t, i % 2 ? 0.4 : 0.8);
  }
  // ---------- milharal: composicao original (mi menor dorico, 66 bpm, 4/4, ciclo de 8 compassos) ----------
  cornPlay(step, t, s16) {
    const bar = Math.floor(step / 16), i = step % 16, cyc = Math.floor(bar / 8);
    // acordes em semitons acima de E2 (82,4 Hz): Em, C, G/B, D, Em, Am, C, B7sus4
    const CH = [[0, 7, 12, 15, 19], [-4, 8, 12, 15, 19], [-5, 7, 12, 15, 19], [-2, 10, 14, 17, 22], [0, 7, 12, 14, 19], [5, 12, 15, 19, 24], [-4, 8, 15, 19, 22], [-5, 7, 12, 17, 21]];
    const ch = CH[bar % 8], hz = (n) => 82.41 * Math.pow(2, n / 12);
    if (i === 0) { // orgao: acorde do compasso inteiro (baixo + vozes)
      this.organ(hz(ch[0] - 12), t, s16 * 16, 0.5);
      for (const n of ch) this.organ(hz(n), t, s16 * 16, 0.22);
    }
    if (i % 4 === 0) this.clock(t, (i / 4) % 2 === 0); // tique-taque em cada tempo
    // arpejo em colcheias que vai ficando mais denso e mais alto a cada ciclo
    this.cornHeat = Math.min(1, (this.cornHeat || 0) + 1 / 256);
    const dense = cyc >= 1 || this.cornHeat > 0.5;
    if (i % 2 === 0 && (dense || i % 4 === 0)) {
      const up = [1, 2, 3, 4, 3, 2, 4, 1][(i / 2) % 8] + (cyc % 2 && i >= 8 ? 1 : 0);
      const n = ch[Math.min(ch.length - 1, up)] + 12;
      this.organ(hz(n), t, s16 * 1.8, 0.12 + 0.16 * this.cornHeat, true);
    }
  }
  /** Tubo de orgao: soma de harmonicos (registros 8', 4', 2 2/3', 2') com ataque e soltura lentos; `pluck` = nota curta. */
  organ(f, t, dur, vol, pluck = false) {
    const ctx = this.ctx, g = ctx.createGain();
    const att = pluck ? 0.02 : 0.35, rel = pluck ? 0.25 : 0.9;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + att);
    g.gain.setValueAtTime(vol, t + Math.max(att, dur - 0.05));
    g.gain.linearRampToValueAtTime(0, t + dur + rel);
    g.connect(this.cornBus);
    for (const [h, a] of [[1, 0.6], [2, 0.32], [3, 0.16], [4, 0.12]]) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.value = f * h; o.detune.value = (h - 2) * 2; og.gain.value = a;
      o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + rel + 0.05);
    }
  }
  /** Relogio: clique curto agudo (tique) ou um pouco mais grave (taque). */
  clock(t, tick) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = tick ? 2100 : 1500;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g); g.connect(this.cornBus); o.start(t); o.stop(t + 0.07);
  }
  guitar(f, t, dur, vol) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = f * 1.006;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * 0.5, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); o2.connect(g); g.connect(this.dist);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  kick(t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g); g.connect(this.riffBus); o.start(t); o.stop(t + 0.25);
  }
  snare(t) { this.noise(t, 0.14, 1800, 5000, 0.7, 'highpass'); }
  hat(t, v) { this.noise(t, 0.04, 7000, 7000, 0.22 * v, 'highpass', this.music); }

  // ---------- efeitos ----------
  noise(t, dur, f0, f1, vol, type = 'lowpass', dest = this.sfx) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  /** Batida de carro: baque grave da carroceria, lata amassando (varias notas metalicas curtas) e vidro/pecas soltas. */
  crash(t, strength = 0.5, light = false) {
    const s = Math.min(1, strength);
    this.tone(110 + 40 * Math.random(), 45, 0.18, 'sine', 0.35 + 0.5 * s);
    this.noise(t, 0.16, 1400, 180, 0.3 + 0.45 * s);
    const n = light ? 2 : 4 + Math.round(4 * s);
    for (let k = 0; k < n; k++) {
      const f = 700 + Math.random() * 2600;
      this.noise(t + k * 0.012 + Math.random() * 0.03, 0.06 + Math.random() * 0.08, f, f * 0.7, (0.1 + 0.25 * s) * (light ? 0.5 : 1), 'bandpass');
    }
    if (!light && s > 0.5) this.noise(t + 0.05, 0.35, 7000, 3500, 0.12 * s, 'highpass'); // estilhacos
  }
  tone(f0, f1, dur, type = 'sine', vol = 0.4, delay = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  /** Toca uma gravacao (false se ainda nao carregou). dur corta com fade; gap evita empilhar a mesma. */
  recPlay(n, gain = 1, rate = 1, dur = 0, gap = 0.06) {
    const b = this.rec?.[n];
    if (!b) return false;
    const t = this.ctx.currentTime;
    if (t - (this.recLast[n] || -1) < gap) return true;
    if ((this.recVoices || 0) >= REC_VOICES) return true;
    this.recLast[n] = t;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = b; src.playbackRate.value = rate;
    gain *= REC_NORM[n] ?? 1;
    g.gain.value = gain;
    this.recVoices = (this.recVoices || 0) + 1;
    src.onended = () => { this.recVoices--; };
    src.connect(g); g.connect(this.sfx);
    if (dur) { g.gain.setValueAtTime(gain, t + dur * 0.65); g.gain.linearRampToValueAtTime(0.0001, t + dur); src.start(t, 0, dur); }
    else src.start(t);
    return true;
  }

  /** Toca uma gravacao sorteada do grupo (sem repetir a ultima), com tom e volume levemente variados. Falso se nada carregou. */
  recPick(list, gain = 1, rate = 1, dur = 0, gap = 0.06) {
    const ok = list.filter((n) => this.rec?.[n]);
    if (!ok.length) return false;
    const key = list.join('|'), last = this.recPickLast?.[key];
    const pool = ok.length > 1 ? ok.filter((n) => n !== last) : ok;
    const n = pool[Math.floor(Math.random() * pool.length)];
    (this.recPickLast ||= {})[key] = n;
    return this.recPlay(n, gain * (0.88 + Math.random() * 0.2), rate * (0.9 + Math.random() * 0.2), dur, gap);
  }

  /**
   * Explosao por tipo (1.0.1), cada um com variacoes gravadas: 'car' (carro), 'missile', 'mine', 'barrel', 'pump' (posto,
   * com desabamento), 'dynamite', 'charge' (carga no tronco da arvore). Sem gravacao cai no estrondo gerado.
   */
  playSample(buffer, volume, start = 0, duration = buffer.duration, when = this.ctx.currentTime, pan = null) {
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = volume;
    source.connect(gain);
    if (pan !== null && this.ctx.createStereoPanner) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = pan;
      gain.connect(panner);
      panner.connect(this.sfx);
    } else gain.connect(this.sfx);
    source.start(when, start, duration);
    return gain.gain;
  }

  playScream(t, woman) {
    const { pedestres, wilhelm } = this.samples || {};
    if (!pedestres) return;
    const active = (this.voices || []).filter(v => v.end > t);
    if (active.length >= crowd.length) return;
    let index = chooseVoice(wilhelm ? Math.random() : .07 + Math.random() * .93, woman);
    const original = index === cues.length;
    if (!original) {
      // Em grupos com mais de onze mulheres, reutiliza o corte menos recente.
      const first = woman ? 29 : 0, size = woman ? cues.length - first : 29;
      const recent = active.map(v => v.index);
      let oldest = recent.lastIndexOf(index);
      for (let i = 1, candidate = index; i < size && oldest >= 0; i++) {
        candidate = first + (candidate - first + 1) % size;
        const last = recent.lastIndexOf(candidate);
        if (last < oldest) { index = candidate; oldest = last; }
      }
    }
    const slot = crowd.findIndex((_, i) => !active.some(v => v.slot === i));
    if (!active.length) this.crowdStart = t;
    const when = Math.max(t, this.crowdStart + crowd[active.length][1]);
    // Divide a potência entre todos, inclusive quem começou primeiro.
    const scale = 1 / Math.sqrt(1 + active.length * .55);
    for (const v of active) {
      if (v.gain.setTargetAtTime) v.gain.setTargetAtTime(v.level * scale, t, .008);
      else v.gain.value = v.level * scale;
    }
    const level = original ? .46 : .55;
    const start = original ? 0 : cues[index][0] / 24000;
    const duration = original ? wilhelm.duration : cues[index][1] / 24000;
    const gain = this.playSample(original ? wilhelm : pedestres, level * scale, start, duration, when,
      original ? null : crowd[slot][0]);
    active.push({ index, end: when + duration, slot, gain, level });
    this.voices = active;
  }

  boom(kind = 'car') {
    if (!this.ctx) return;
    // A bomba não disputa as dez vagas de batidas e explosões comuns.
    if (kind === 'nuke' && this.samples?.nuclear) {
      const t = this.ctx.currentTime;
      if (t < this.nuclearUntil) return;
      this.nuclearUntil = t + this.samples.nuclear.duration;
      this.duck(0.15);
      this.playSample(this.samples.nuclear, 0.72);
      return;
    }
    // Restaura a mixagem original e agrupa explosões idênticas no mesmo instante.
    if (kind !== 'nuke') {
      const next = this.nextBlast ||= {};
      if (next[kind] > this.ctx.currentTime) return;
      next[kind] = this.ctx.currentTime + .16;
    }
    const sub = () => this.tone(80, 26, 0.5, 'sine', 0.5); // grave por baixo de todas
    const ok = {
      car: () => this.recPick(['explosion', 'car-a', 'car-b'], 0.95, 1, 3.2),
      missile: () => this.recPick(['missile-a', 'missile-b'], 1, 1, 2.4) && (this.recPick(['car-a', 'car-b', 'explosion'], 0.55, 1.1, 2.6, 0) || true),
      mine: () => this.recPick(['mine', 'mine-b'], 0.95, 1, 2.6),
      barrel: () => this.recPick(['barrel-a', 'barrel-b'], 1, 1, 3),
      pump: () => this.recPick(['barrel-b', 'barrel-a'], 1, 0.85, 3.4) && (this.recPlay('collapse', 0.55, 1, 3.2) || true),
      dynamite: () => this.recPick(['mine-b', 'barrel-a'], 1, 0.95, 3),
      charge: () => this.recPick(['missile-a', 'mine-b'], 0.55, 1.15, 1.4),
      collapse: () => this.recPlay('collapse', 0.95, 0.85, 4.2) && (this.recPick(['barrel-a', 'barrel-b'], 0.5, 0.7, 3, 0) || true), // estrutura inteira caindo
      // 4.0: bomba da laje: estrondo grave e longo, ronco que fica e o eco da onda de choque chegando depois
      nuke: () => this.recPlay('explosion', 1, 0.5, 6) && (this.recPlay('collapse', 1, 0.55, 7, 0) || true) && (this.tone(48, 16, 7, 'sine', 0.95) || true) && (this.noise(this.ctx.currentTime, 8, 700, 35, 0.8) || true) && (this.tone(70, 22, 3, 'sine', 0.6, 1.4) || true),
    }[kind]?.();
    this.duck(kind === 'charge' ? 0.75 : kind === 'nuke' ? 0.15 : 0.5);
    if (ok) { sub(); return; }
    if (this.effects?.play('boom_' + kind)) return;
    this.play('explode', kind === 'missile' || kind === 'pump' || kind === 'barrel' ? 2 : kind === 'mine' ? 0.5 : kind === 'charge' ? 0.45 : 1);
  }

  /** Batida por material (1.0.1): 'wood', 'metal', 'glass', 'can', 'wall', 'tree', 'rock'. s = forca 0..1. */
  hit(mat, s = 0.5) {
    if (!this.ctx) return;
    const g = Math.min(1, 0.25 + s * 0.8);
    if (this.effects?.play('hit_' + mat, g)) return;
    const ok = {
      wood: () => this.recPick(['fence-a', 'fence-b', 'snap'], g * 0.8, 1, 1.4),
      metal: () => this.recPick(['metal', 'metal-a', 'metal-b'], g * 0.7, 1.05, 1.2),
      glass: () => this.recPick(['glass', 'metal-b'], g * 0.75, 1, 1.2),
      can: () => this.recPick(['can', 'metal-b'], g * 0.8, 1, 1.2),
      tree: () => this.recPick(['tree-hit', 'wall-a'], g, 0.9, 1),
      rock: () => this.recPick(['wall-a', 'wall-b'], g, 0.8, 1),
      wall: () => s > 0.8 ? this.recPick(['crash', 'wall-b'], g, 1, 1.8) : this.recPick(['wall-a', 'wall-b', 'metal-a'], g * 0.9, 1, 1.2),
    }[mat]?.();
    if (!ok) this.play(mat === 'metal' ? 'bump' : 'wall', s);
  }

  /** Rugido organico com curva de filtro (usado no Nitro Foguete + Turbo). */
  roar(buf, t, dur, f0, fPeak, f1, peakAt, vol, type = 'lowpass', q = 0.9) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, fPeak), t + peakAt);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.06, peakAt));
    g.gain.setValueAtTime(vol * 0.9, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx);
    s.start(t); s.stop(t + dur + 0.05);
  }

  /** Assobio organico de turbina automotiva (ar pressurizado em bandpass estreito, sem oscilador robotico). */
  turboSpool(t, dur, f0, fPeak, f1, vol, q = 9) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(fPeak, t + dur * 0.45);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.14);
    g.gain.setValueAtTime(vol * 0.85, t + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx);
    s.start(t); s.stop(t + dur + 0.05);
  }

  play(name, arg) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (name === 'elimination') {
      if (this.nextThunder > t) return;
      this.nextThunder = t + .32;
      this.effects?.play(name);
      name = 'lose'; // estrondo grave original sob o trovão
    }
    // 1.8.0: sons organicos sem timbre robotico/tech (whomp antigo, nitro foguete+turbo 1, mina assobio 1 e auditoria limpa)
    if (name === 'nitro') {
      this.tone(110, 36, 0.42, 'sine', 0.85);
      this.roar(this.warmNoiseBuf, t, 1.8, 280, 820, 210, 0.16, 1.15, 'lowpass', 0.85);
      this.roar(this.noiseBuf, t + 0.02, 1.5, 900, 1900, 520, 0.2, 0.42, 'bandpass', 0.8);
      this.turboSpool(t, 1.65, 1300, 3600, 2100, 0.55, 8.5);
      this.turboSpool(t + 0.02, 1.55, 2200, 5200, 3000, 0.22, 12);
      return;
    }
    if (name === 'mine') {
      this.tone(1650, 780, 0.22, 'sine', 0.42);
      this.roar(this.noiseBuf, t, 0.2, 1900, 1400, 950, 0.04, 0.14, 'bandpass', 6);
      return;
    }
    const organic = new Set(['scream', 'whomp', 'whompHit', 'laser', 'laserSwap', 'claw', 'style', 'barUp', 'respawn']);
    if (!organic.has(name) && this.effects?.play(name, arg ?? 1)) return;
    // Enquanto os arquivos chegam, mantém os sinais que já existiam.
    name = fallback[name] || name;
    const jit = () => 0.92 + Math.random() * 0.16;
    switch (name) {
      // gravacoes primeiro; o som gerado abaixo fica de reserva
      case 'explode':
        if (arg === 0.5 ? this.recPlay('mine', 0.95, jit()) : this.recPlay('explosion', arg > 1 ? 1 : 0.85, jit(), 3.2)) { this.tone(80, 26, 0.5, 'sine', 0.5); return; }
        break;
      case 'wall': if ((arg || 0) > 0.55 && this.recPick(['crash', 'wall-b', 'wall-a'], Math.min(1, arg), 1, 1.8)) return; break;
      case 'bump': if ((arg || 0) > 0.35 && this.recPick(['metal', 'metal-a', 'metal-b'], 0.15 + arg * 0.55, 1.1)) return; break;
      case 'clawHit': if (this.recPlay('metal', 0.9, 0.85)) { this.noise(t, 0.14, 1800, 450, 0.25, 'bandpass'); return; } break;
      case 'laser': if (this.recPlay('laser', 1.0, jit())) return; break;
      case 'creak': if (this.recPlay('creak', 0.9, 0.75)) return; break;
      case 'treeFall': if (this.recPlay('snap', 1, 0.8)) { this.recPlay('tree-hit', 0.9, 0.75); this.tone(62, 28, 0.7, 'sine', 0.75); this.noise(t, 0.7, 1800, 80, 0.6); return; } break;
    }
    switch (name) {
      case 'count': this.tone(78, 38, 0.5, 'sine', 0.75); this.noise(t, 0.35, 700, 60, 0.55); this.noise(t, 0.05, 3800, 1500, 0.12, 'highpass'); break; // golpe surdo
      case 'go': this.tone(60, 30, 0.9, 'sine', 0.85); this.noise(t, 0.9, 2600, 70, 0.7); [523, 1131, 1873].forEach((f) => this.tone(f, f * 0.995, 0.8, 'triangle', 0.07)); this.noise(t + 0.05, 0.8, 900, 6000, 0.2, 'bandpass'); break; // impacto + metal soando
      case 'pickup': this.noise(t, .06, 1800, 700, .25); this.noise(t + .065, .045, 3000, 900, .2); break;
      case 'missile': this.noise(t, 0.5, 2400, 500, 0.45, 'bandpass'); this.tone(180, 70, 0.38, 'sine', 0.3); break;
      case 'ice': this.tone(300, 900, 0.25, 'triangle', 0.3); this.noise(t, 0.35, 5000, 1500, 0.3, 'highpass'); break;
      case 'iceBurst': this.noise(t, 0.5, 6000, 800, 0.5, 'highpass'); [1800, 2400, 3000].forEach((x, i) => this.tone(x, x * 0.5, 0.25, 'triangle', 0.18, i * 0.04)); break;
      case 'shatter': this.noise(t, 0.3, 7000, 1500, 0.45, 'highpass'); this.tone(2200, 700, 0.15, 'triangle', 0.2); break;
      case 'claw': this.noise(t, 0.24, 900, 2600, 0.42, 'bandpass'); this.noise(t, 0.08, 3200, 1200, 0.25, 'highpass'); this.tone(150, 75, 0.14, 'sine', 0.35); break;
      case 'clawHit': this.noise(t, 0.14, 3200, 850, 0.45, 'bandpass'); this.tone(180, 65, 0.2, 'sine', 0.4); break;
      case 'clawDrop': this.tone(140, 55, 0.18, 'sine', 0.35); this.noise(t, 0.2, 1500, 200, 0.35); break;
      case 'laser': this.roar(this.noiseBuf, t, 0.22, 2800, 1600, 480, 0.04, 0.55, 'bandpass', 2.0); this.noise(t, 0.12, 4200, 1400, 0.3, 'highpass'); break;
      case 'laserSwap': this.roar(this.noiseBuf, t, 0.32, 320, 2200, 800, 0.14, 0.5, 'bandpass', 1.4); this.roar(this.noiseBuf, t + 0.08, 0.28, 2000, 1100, 360, 0.08, 0.4, 'bandpass', 1.4); break;
      case 'oil': this.noise(t, 0.35, 500, 160, 0.5, 'bandpass'); this.tone(240, 70, 0.3, 'sine', 0.3); this.tone(180, 60, 0.18, 'sine', 0.25, 0.16); break; // glub da poca
      case 'slip': this.noise(t, 0.45, 2600, 1300, 0.22, 'bandpass'); this.tone(620, 260, 0.4, 'sine', 0.14); break;
      case 'whomp': this.tone(180, 30, 0.7, 'sine', 0.8); this.noise(t, 0.5, 900, 80, 0.5); break;
      case 'whompHit': this.tone(150, 38, 0.28, 'sine', 0.7); this.noise(t, 0.22, 850, 120, 0.45, 'lowpass'); break;
      case 'style': this.tone(587, 587, 0.14, 'triangle', 0.22); this.tone(880, 880, 0.18, 'sine', 0.16, 0.04); this.noise(t, 0.04, 2400, 900, 0.12, 'bandpass'); break;
      case 'barUp': this.tone(523, 523, 0.2, 'triangle', 0.22); this.tone(659, 659, 0.22, 'triangle', 0.2, 0.06); this.tone(784, 784, 0.28, 'sine', 0.22, 0.12); break;
      case 'respawn': this.tone(140, 52, 0.28, 'sine', 0.45); this.roar(this.noiseBuf, t, 0.3, 1200, 500, 180, 0.06, 0.3, 'lowpass', 0.8); break;
      case 'explode': { // estrondo grave, bola de fogo, estilhacos caindo e eco
        const big = arg > 1 ? 1.35 : 1;
        this.tone(95, 24, 0.9 * big, 'sine', 0.95);
        this.noise(t, 1.1 * big, 1800, 50, 0.95);
        this.noise(t, 0.08, 6000, 2000, 0.6, 'highpass');
        for (let k = 0; k < 9; k++) this.noise(t + 0.18 + Math.random() * 0.9, 0.05, 2500 + Math.random() * 3000, 900, 0.12, 'bandpass'); // pecas caindo
        this.noise(t + 0.35, 1.4 * big, 500, 60, 0.25);
        break;
      }
      case 'wall': this.crash(t, arg || 0.4); break;
      case 'bump': this.crash(t, 0.25 + 0.5 * (arg || 0), true); break;
      case 'fall': this.tone(700, 70, 0.9, 'sine', 0.3); this.noise(t + 0.8, 0.4, 1800, 200, 0.4); break;
      case 'cut': this.tone(160, 40, 0.4, 'sine', 0.55); this.noise(t, 0.5, 1800, 100, 0.6); break;
      case 'win': this.tone(520, 520, .5, 'sine', .24); break; // toque único do sobrevivente
      case 'lose': this.tone(90, 25, 1.4, 'sine', 0.7); this.noise(t, 1.2, 500, 40, 0.5); break; // estrondo que cai
      case 'fanfare': [0, 0.42, 0.84].forEach((d, i) => { this.tone(62 - i * 6, 30, 0.7, 'sine', 0.7, d); this.noise(t + d, 0.6, 2200, 70, 0.55); }); this.noise(t + 0.84, 2.2, 8000, 3000, 0.2, 'highpass'); break; // tres impactos e prato
      // perigos (sim/hazards.js): aviso e evento de cada tipo
      case 'waveWarn': this.noise(t, 1.6, 300, 1400, 0.35); this.tone(220, 180, 0.3, 'triangle', 0.12, 0.2); this.tone(220, 180, 0.3, 'triangle', 0.12, 0.8); break;
      case 'wave': this.noise(t, 2.2, 2200, 250, 0.75); this.noise(t + 0.15, 1.6, 600, 120, 0.5); break;
      case 'geyserWarn': this.noise(t, 1.3, 180, 700, 0.3); this.tone(70, 110, 1.2, 'sine', 0.18); break;
      case 'geyser': this.noise(t, 1.6, 900, 4200, 0.6); this.noise(t + 0.1, 1.2, 3000, 1200, 0.35, 'highpass'); break;
      case 'creak': this.noise(t, 0.9, 260, 140, 0.35); this.tone(110, 70, 0.9, 'triangle', 0.14); this.tone(160, 95, 0.7, 'triangle', 0.1); break; // tronco rangendo
      case 'treeFall': this.noise(t, 0.7, 1800, 80, 0.85); this.tone(62, 28, 0.7, 'sine', 0.75); this.noise(t + 0.05, 0.25, 5000, 1800, 0.3, 'highpass'); break; // arvore batendo no chao
      case 'rockWarn': this.noise(t, 1.2, 180, 90, 0.5); this.tone(60, 45, 1.2, 'sine', 0.4); break;
      case 'rock': this.noise(t, 1.4, 900, 60, 0.8); this.tone(70, 30, 0.9, 'sine', 0.6); break;
      case 'lavaWarn': this.tone(45, 70, 1.4, 'sine', 0.3); this.noise(t, 1.4, 120, 400, 0.45); break;
      case 'lava': this.noise(t, 1.1, 2600, 90, 0.85); this.tone(90, 28, 0.8, 'sine', 0.7); this.noise(t + 0.2, 1.5, 4000, 1500, 0.25, 'highpass'); break;
      case 'snap': { // destrutivel quebrando: estalo curto e agudo (madeira/plastico), sem grave; no maximo 1 a cada 150 ms
        if (t - (this.lastSnap || 0) < 0.15) break;
        this.lastSnap = t;
        this.noise(t, 0.06, 5200, 2400, 0.16, 'highpass');
        this.tone(900 + Math.random() * 500, 500, 0.05, 'triangle', 0.08);
        break;
      }
      case 'gunshot': this.noise(t, 0.09, 5000, 900, 0.35 * (arg || 1)); this.tone(180, 48, 0.12, 'sine', 0.22 * (arg || 1)); this.noise(t + 0.1, 0.5, 1400, 300, 0.08, 'bandpass'); break; // estampido + eco
      case 'twister': this.noise(t, 1.4, 300, 2600, 0.35, 'bandpass'); this.noise(t + 0.3, 1.0, 2600, 500, 0.2, 'bandpass'); break;
      case 'herdWarn': for (let k = 0; k < 8; k++) this.noise(t + k * 0.16, 0.06, 500, 150, 0.22 + k * 0.02); break; // galope chegando
      case 'herd': for (let k = 0; k < 14; k++) this.noise(t + k * 0.11, 0.07, 600, 160, 0.38); this.tone(330, 260, 0.5, 'triangle', 0.07, 0.2); break; // tropel + relincho
      case 'avalancheWarn': this.noise(t, 1.6, 120, 60, 0.5); this.tone(50, 40, 1.4, 'sine', 0.35); break;
      case 'avalanche': this.noise(t, 2.2, 1600, 120, 0.7); this.tone(60, 30, 1.2, 'sine', 0.5); break;
      case 'bell': this.tone(1320, 1320, 0.18, 'triangle', 0.16); this.tone(1980, 1980, 0.12, 'sine', 0.06); break; // sino da passagem de nivel
      case 'whistle': this.tone(560, 600, 1.1, 'triangle', 0.07); this.tone(700, 740, 1.1, 'sine', 0.05); this.noise(t, 1.1, 2500, 2500, 0.06, 'bandpass'); break; // apito do trem
      case 'gallop': for (let k = 0; k < 4; k++) this.noise(t + k * 0.09, 0.05, 520, 140, 0.13 * (arg || 1)); break; // tropel de passagem
      case 'scream': this.playScream(t, arg); break;
      case 'penguin': this.tone(900, 1300, 0.09, 'triangle', 0.07); this.tone(1300, 800, 0.1, 'triangle', 0.06, 0.1); break;
      case 'menu': this.noise(t, .045, 1100, 320, .13); break;
      case 'join': this.tone(500, 900, 0.14, 'triangle', 0.3); break;
    }
  }
}
