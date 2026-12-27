import { sounds } from './sound-index.js';

// Um canal reservado para avisos impede que um engavetamento esconda a largada.
const alerts = new Set(['count','go','aim','bigArm','bombArm','subRise','hatch','eject','ignite']);
const levels = {
  menu: .29, pause: .32, resume: .32, join: .36, style: .19, barUp: .27, pickup: .49,
  elimination: .48, win: .56, fanfare: .65, mine: .53, flight: .23, landing: .31, shift: .4, hit: .29,
  freeze: .32, sceneryFreeze: .24, sceneryHit: .29, respawn: .32, whistle: .41,
  bell: .33, gallop: .29, penguin: .24, aim: .34, bigRebuild: .27, bombArm: .38,
};
const gaps = { style: .65, barUp: .45, elimination: .32, menu: .045, respawn: .4,
  shift: .22, flight: .4, landing: .36, freeze: .24, sceneryFreeze: .35, aim: .45 };

const reserved = {
  menu: 2, join: 2, pause: 1, resume: 1, pickup: 3, mine: 3, elimination: 2,
  win: 1, fanfare: 1, finish: 2, count: 1, go: 1, blast: 3, alert: 3, normal: 7,
};

export class Effects {
  constructor(ctx, bus) {
    this.ctx = ctx;
    this.bus = bus;
    this.buffers = {};
    this.last = {};
    this.next = {};
    this.active = [];
  }

  async load() {
    // Decodifica um grupo por vez a 24 kHz para limitar o pico de memória nas TVs.
    const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
    let decoder = this.ctx;
    try { if (Offline) decoder = new Offline(1, 1, 24000); } catch { /* TV sem suporte a 24 kHz */ }
    const files = new Set(['novos.mp3', ...Object.values(sounds).map(list => list[0])]);
    for (const file of files) {
      this.buffers[file] = await loadSound(file, decoder, this.ctx);
    }
  }

  // false pede o som antigo. true também cobre eventos agrupados, para não duplicar a batida.
  play(name, strength = 1) {
    const list = sounds[name];
    const buffer = list && this.buffers[list[0]];
    if (!buffer) return false;
    const t = this.ctx.currentTime;
    const alert = alerts.has(name) || name.endsWith('Warn');
    const boom = name.startsWith('boom_');
    const group = boom ? 'blast' : name.startsWith('hit_') || name === 'bump' ? 'impact' : name;
    if (this.next[group] > t) return true;
    this.active = this.active.filter(v => v.end > t);
    const lane = reserved[group] ? group : alert ? 'alert' : 'normal';
    const count = this.active.filter(v => v.lane === lane).length;
    if (count >= reserved[lane]) return true;
    this.next[group] = t + (gaps[name] ?? (boom ? .16 : .085));
    const size = list.length - 1;
    let index = 1 + Math.floor(Math.random() * (this.last[name] ? size - 1 : size));
    if (this.last[name] && index >= this.last[name]) index++;
    this.last[name] = index;
    const [start, length] = list[index];
    const duration = length / 24000;
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    src.buffer = buffer;
    const base = levels[name] ?? (boom ? .94 : alert ? .75 : .58);
    gain.gain.value = base * Math.min(1, Math.max(.08, strength)) / Math.sqrt(1 + count * .55);
    src.connect(gain);
    gain.connect(this.bus);
    src.start(t, start / 24000, duration);
    this.active.push({end: t + duration, lane});
    return true;
  }
}

// Repetir a transferência também recupera um ArrayBuffer consumido por um decoder incompatível.
export async function loadSound(file, decoder, fallback) {
  for (const ctx of [decoder, fallback]) {
    try {
      const response = await fetch(new URL(`./sounds/${file}`, import.meta.url));
      if (!response.ok) throw Error(String(response.status));
      const data = await response.arrayBuffer();
      return await new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject));
    } catch (err) {
      if (ctx === fallback && decoder !== fallback) console.warn(file, err);
    }
  }
  console.warn('Som indisponível', file);
}
