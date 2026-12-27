// Motor de audio do baile (mapa Rio de Janeiro): proximidade 2D, efeito abafado com eco a distancia,
// playlist aleatoria continua com crossfade de potencia constante e troca de faixa a cada aproximacao.
const BAILE_URL = (f) => new URL(`./music/baile/${f}`, import.meta.url).href;

export const BAILE_RADIUS = 250; // unidades de jogo em que o baile comeca a ser ouvido
export const BAILE_XF = 1.8; // segundos de crossfade entre faixas (sem parar nem cair volume)
export const BAILE_GAIN = 3.0; // 120% do volume base das musicas de partida (2.5 -> 3.0, -15 LUFS)
const LEAVE_RESET_S = 1.2; // tempo fora do raio antes de encerrar e sortear outra faixa na proxima chegada
const LP_MIN = 150; // Hz: som bem abafado (grave de paredao) de longe
const LP_MAX = 18000; // Hz: som aberto e limpo dentro do baile
const ECHO_LP_MIN = 420; // Hz: eco abafado quando longe
const ECHO_LP_MAX = 1400; // Hz: eco abrindo ao aproximar

const zoneCache = new WeakMap();

/** Amostra pontos do trecho do baile e devolve a menor distancia 2D ate a borda da rua (0 dentro do baile). */
export function baileZoneDistance(track, zone, x, z) {
  if (!track || !zone) return Infinity;
  let pts = zoneCache.get(track);
  if (!pts) {
    const s0 = zone.from * track.length;
    const s1 = zone.to * track.length;
    const span = Math.max(1, s1 - s0);
    const steps = Math.max(8, Math.ceil(span / 8));
    pts = [];
    for (let i = 0; i <= steps; i++) {
      const s = s0 + (span * i) / steps;
      const p = track.pointAt(s);
      const idx = Math.min(track.N - 1, Math.max(0, Math.round(s / track.ds) % track.N));
      pts.push({ x: p.x, z: p.z, hw: track.hwAt ? track.hwAt(idx) : (track.HW?.[idx] ?? 10) });
    }
    zoneCache.set(track, pts);
  }
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const d = Math.hypot(x - p.x, z - p.z) - p.hw;
    if (d <= 0) return 0;
    if (d < best) best = d;
  }
  return best;
}

/** Converte distancia 2D em proximidade suave 0..1 (0 fora do raio, 1 dentro do baile). */
export function baileProximity(dist, radius = BAILE_RADIUS) {
  if (!(dist < radius)) return 0;
  if (dist <= 0) return 1;
  const u = 1 - dist / radius;
  return u * u * (3 - 2 * u);
}

/** Sorteia o proximo indice sem repetir o anterior (quando ha mais de 1 faixa). */
export function pickNextBaile(count, lastIndex, rng = Math.random) {
  if (count <= 0) return -1;
  if (count === 1) return 0;
  const pick = Math.floor(rng() * (count - 1));
  return lastIndex >= 0 && pick >= lastIndex ? pick + 1 : pick;
}

function makeCurves(n = 16) {
  const cos = new Float32Array(n);
  const sin = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i / (n - 1)) * (Math.PI / 2);
    cos[i] = Math.cos(a);
    sin[i] = Math.sin(a);
  }
  return { cos, sin };
}

const XF_CURVES = makeCurves(16);

export class BailePlayer {
  constructor(ctx, dest, { autoLoad = true } = {}) {
    this.ctx = ctx;
    this.dest = dest;
    this.buffers = [];
    this.ready = false;
    this.active = false;
    this.prox = 0;
    this.paused = false;
    this.playing = false;
    this.currentIndex = -1;
    this.lastIndex = -1;
    this.current = null;
    this.fading = [];
    this.awaySince = null;
    this.pausedState = null;

    // Cadeia de sinal: entrada -> seco (low-pass dinamico) + eco abafado -> ganho de saida
    this.inBus = ctx.createGain();
    this.outBus = ctx.createGain();
    this.outBus.gain.value = 0;
    this.outBus.connect(dest);

    // Dois low-pass em serie (24 dB/oitava): abafamento forte de longe sem vazar agudos
    this.lpFilter = ctx.createBiquadFilter();
    this.lpFilter.type = 'lowpass';
    this.lpFilter.frequency.value = LP_MIN;
    this.lpFilter.Q.value = 0.7;

    this.lpFilter2 = ctx.createBiquadFilter();
    this.lpFilter2.type = 'lowpass';
    this.lpFilter2.frequency.value = LP_MIN;
    this.lpFilter2.Q.value = 0.7;

    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 0.25;

    this.inBus.connect(this.lpFilter);
    this.lpFilter.connect(this.lpFilter2);
    this.lpFilter2.connect(this.dryGain);
    this.dryGain.connect(this.outBus);

    // Eco de distancia: atrasos mais longos e filtrados dominando o som quando longe
    this.echoLp = ctx.createBiquadFilter();
    this.echoLp.type = 'lowpass';
    this.echoLp.frequency.value = ECHO_LP_MIN;
    this.echoLp.Q.value = 0.6;

    this.delay1 = ctx.createDelay(1.0);
    this.delay1.delayTime.value = 0.24;
    this.delay2 = ctx.createDelay(1.0);
    this.delay2.delayTime.value = 0.41;

    this.echoFb = ctx.createGain();
    this.echoFb.gain.value = 0.48;

    this.echoGain = ctx.createGain();
    this.echoGain.gain.value = 1.05;

    this.inBus.connect(this.echoLp);
    this.echoLp.connect(this.delay1);
    this.delay1.connect(this.delay2);
    this.delay2.connect(this.echoFb);
    this.echoFb.connect(this.echoLp);
    this.delay1.connect(this.echoGain);
    this.delay2.connect(this.echoGain);
    this.echoGain.connect(this.outBus);

    if (autoLoad) this.load();
  }

  /** Carrega a lista de MP3s do baile (public/host/music/baile/index.json). Sem a pasta, fica inativo (usa fallback). */
  async load() {
    try {
      const res = await fetch(BAILE_URL('index.json'));
      if (!res.ok) return;
      const list = await res.json();
      if (!Array.isArray(list) || !list.length) return;
      const decoded = await Promise.all(
        list.map(async (item) => {
          const r = await fetch(BAILE_URL(item.file));
          if (!r.ok) return null;
          const ab = await r.arrayBuffer();
          return this.ctx ? await this.ctx.decodeAudioData(ab) : null;
        })
      );
      this.setBuffers(decoded.filter(Boolean));
    } catch {
      // Sem arquivos de baile: fallback procedural no GameAudio assume
    }
  }

  /** Injeta buffers ja decodificados (usado pelo load e pelos testes unitarios). */
  setBuffers(buffers) {
    this.buffers = buffers || [];
    this.ready = this.buffers.length > 0;
  }

  /** Atualiza proximidade (0..1) e se o baile esta ativo (mapa Rio e Casario de pe). */
  setProximity(prox, active) {
    if (!this.ctx) return;
    const p = active ? Math.max(0, Math.min(1, prox || 0)) : 0;
    this.active = !!active;
    this.prox = p;
    const t = this.ctx.currentTime;

    this.outBus.gain.setTargetAtTime(p * BAILE_GAIN, t, 0.1);
    // Curva quadratica: mantem o som bem abafado de longe e abre rapido ao chegar perto do paredao
    const open = p * p;
    const freq = LP_MIN * Math.pow(LP_MAX / LP_MIN, open);
    this.lpFilter.frequency.setTargetAtTime(freq, t, 0.1);
    this.lpFilter2.frequency.setTargetAtTime(freq, t, 0.1);
    const echoFreq = ECHO_LP_MIN * Math.pow(ECHO_LP_MAX / ECHO_LP_MIN, p);
    this.echoLp.frequency.setTargetAtTime(echoFreq, t, 0.1);
    // De longe: eco abafado domina sobre o sinal seco; perto: som direto forte (120%) e limpo
    const echoAmt = 0.05 + 1.05 * Math.pow(1 - p, 1.3);
    const dryAmt = 0.25 + 0.75 * open;
    this.echoGain.gain.setTargetAtTime(echoAmt, t, 0.1);
    this.dryGain.gain.setTargetAtTime(dryAmt, t, 0.1);

    if (!this.ready) return;

    if (!this.active) {
      this.stopSources(0.25);
      this.playing = false;
      this.awaySince = null;
      this.pausedState = null;
      return;
    }

    if (p > 0) {
      this.awaySince = null;
      if (!this.playing && !this.paused) {
        this.startNewTrack(0, 0.25);
      }
    } else if (this.playing) {
      if (this.awaySince == null) this.awaySince = t;
    }
  }

  /** Inicia uma faixa sorteada diferente da ultima tocada. */
  startNewTrack(offset = 0, fadeIn = 0.25, forcedIndex = -1) {
    if (!this.ready || !this.ctx) return;
    const idx = forcedIndex >= 0 ? forcedIndex : pickNextBaile(this.buffers.length, this.lastIndex);
    if (idx < 0) return;
    const buf = this.buffers[idx];
    const now = this.ctx.currentTime;
    const startT = now + 0.02;
    const safeOffset = Math.max(0, Math.min(offset, Math.max(0, buf.duration - 0.1)));

    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = buf;
    gain.gain.setValueAtTime(0, startT);
    gain.gain.linearRampToValueAtTime(1, startT + Math.max(0.02, fadeIn));
    src.connect(gain);
    gain.connect(this.inBus);
    src.start(startT, safeOffset);

    this.current = { src, gain, startT, offset: safeOffset, dur: buf.duration };
    this.currentIndex = idx;
    this.lastIndex = idx;
    this.playing = true;
    this.awaySince = null;
  }

  /** Agenda a proxima faixa aleatoria com crossfade de potencia constante antes do fim da atual. */
  crossfadeToNext(when) {
    if (!this.ready || !this.current) return;
    const prev = this.current;
    const nextIdx = pickNextBaile(this.buffers.length, this.currentIndex);
    if (nextIdx < 0) return;
    const nextBuf = this.buffers[nextIdx];
    const xf = Math.min(BAILE_XF, prev.dur * 0.4, nextBuf.duration * 0.4);

    // Fade-out de potencia constante na faixa que termina
    prev.gain.gain.cancelScheduledValues(when);
    prev.gain.gain.setValueCurveAtTime(XF_CURVES.cos, when, xf);
    try { prev.src.stop(when + xf + 0.05); } catch {}
    this.fading.push({ src: prev.src, gain: prev.gain, endT: when + xf + 0.05 });

    // Fade-in de potencia constante na proxima faixa
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = nextBuf;
    gain.gain.setValueAtTime(0, when);
    gain.gain.setValueCurveAtTime(XF_CURVES.sin, when, xf);
    src.connect(gain);
    gain.connect(this.inBus);
    src.start(when, 0);

    this.current = { src, gain, startT: when, offset: 0, dur: nextBuf.duration };
    this.currentIndex = nextIdx;
    this.lastIndex = nextIdx;
  }

  /** Chamado periodicamente (ex.: GameAudio.tick) para agendar crossfades e resetar quando afastado. */
  tick() {
    if (!this.ctx || !this.ready || this.paused) return;
    const now = this.ctx.currentTime;

    // Limpa fontes que ja terminaram o fade-out
    if (this.fading.length) {
      this.fading = this.fading.filter((f) => f.endT > now);
    }

    if (!this.playing || !this.current) return;

    // Se os carros sairam do raio por tempo suficiente, para e limpa para iniciar outra faixa na proxima chegada
    if (this.prox <= 0 && this.awaySince != null && now - this.awaySince >= LEAVE_RESET_S) {
      this.stopSources(0.15);
      this.playing = false;
      this.awaySince = null;
      return;
    }

    // Agenda a proxima faixa antes de a atual terminar para manter fluxo continuo sem queda de volume
    const endT = this.current.startT + (this.current.dur - this.current.offset);
    const xf = Math.min(BAILE_XF, this.current.dur * 0.4);
    const crossfadeAt = endT - xf;
    if (now >= crossfadeAt - 0.15) {
      this.crossfadeToNext(Math.max(now + 0.02, crossfadeAt));
    }
  }

  setPaused(p) {
    if (!this.ctx || !!p === this.paused) return;
    this.paused = !!p;
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    if (this.paused) {
      if (this.playing && this.current) {
        const elapsed = Math.max(0, now - this.current.startT);
        const offset = Math.min(this.current.dur - 0.1, this.current.offset + elapsed);
        this.pausedState = { index: this.currentIndex, offset };
      }
      this.stopSources(0.08);
      this.playing = false;
    } else if (this.pausedState && this.active && this.prox > 0) {
      const { index, offset } = this.pausedState;
      this.pausedState = null;
      this.startNewTrack(offset, 0.08, index);
    } else {
      this.pausedState = null;
    }
  }

  stop() {
    this.active = false;
    this.prox = 0;
    this.playing = false;
    this.awaySince = null;
    this.pausedState = null;
    this.stopSources(0.15);
    if (this.ctx) {
      this.outBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  stopSources(fade = 0.1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const list = this.current ? [...this.fading, this.current] : [...this.fading];
    this.current = null;
    this.fading = [];
    for (const s of list) {
      try {
        s.gain.gain.cancelScheduledValues(t);
        s.gain.gain.setValueAtTime(s.gain.gain.value, t);
        s.gain.gain.linearRampToValueAtTime(0, t + fade);
        s.src.stop(t + fade + 0.05);
      } catch {}
    }
  }
}
