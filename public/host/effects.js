import { sounds } from './sound-index.js';

// Um canal reservado para avisos impede que um engavetamento esconda a largada.
const alerts = new Set(['count','go','cut','alarm','aim','win','finish','fanfare','bigArm','bombArm','subRise','hatch','eject','ignite']);
const levels = {
  menu: .22, pause: .32, resume: .32, join: .36, style: .19, barUp: .27, pickup: .32,
  offWarn: .44, cutWarn: .44, flight: .23, landing: .31, shift: .4, hit: .29,
  freeze: .32, sceneryFreeze: .24, sceneryHit: .29, respawn: .32, whistle: .41,
  bell: .33, gallop: .29, penguin: .24, aim: .34, bigRebuild: .27, bombArm: .38,
};
const gaps = { style: .65, barUp: .45, offWarn: .65, cutWarn: .65, respawn: .4,
  shift: .22, flight: .4, landing: .36, freeze: .24, sceneryFreeze: .35, aim: .45 };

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
    const decoder = Offline ? new Offline(1, 1, 24000) : this.ctx;
    for (const file of ['interface.mp3','impactos.mp3','poderes.mp3','explosoes.mp3','pistas.mp3','submarino.mp3']) {
      try {
        const response = await fetch(new URL(`./sounds/${file}`, import.meta.url));
        if (response.ok) this.buffers[file] = await decoder.decodeAudioData(await response.arrayBuffer());
      } catch { /* O sintetizador original continua disponível para este grupo. */ }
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
    const count = this.active.filter(v => v.alert === alert).length;
    if (count >= (alert ? 3 : 7)) return true;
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
    this.active.push({end: t + duration, alert});
    return true;
  }
}
