// Som de um motor de quatro tempos. A caixa afeta só o áudio, sem mudar a física.
const clamp = x => Math.max(0, Math.min(1, x));
const up = [16, 25, 34, 45, Infinity];
const down = [0, 12, 20, 28, 39];
const ratios = [362, 232, 170, 129, 98];
const firing = [
  [1, .52, .87, .62], [1, .94, .88, .92], [1, .72, .55, .85],
  [1, .89, .97, .79], [1, .58, .96, .76], [1, .75, .7, .45],
];
// Famílias de motor (0.6.8): cada piloto tem um motor de verdade no sintetizador físico (engine-worklet.js).
// cross = V8 de virabrequim cruzado (borbulha de Jeep/muscle), uneven = boxer, pipe = nota do escapamento.
export const FAMILIES = [
  { name: 'V8 Jeep', cyl: 8, cross: true, pipe: 92, boom: 62, idle: 900, red: 5600, lumpy: .32, squeal: 820 },
  { name: '6 em linha', cyl: 6, pipe: 128, boom: 78, idle: 950, red: 6400, lumpy: .12, squeal: 960 },
  { name: '4 cilindros', cyl: 4, pipe: 168, boom: 96, idle: 1000, red: 7600, lumpy: .1, squeal: 1080 },
  { name: 'V8 muscle', cyl: 8, cross: true, pipe: 80, boom: 55, idle: 880, red: 6200, lumpy: .4, squeal: 760 },
  { name: 'boxer', cyl: 4, uneven: true, pipe: 140, boom: 84, idle: 980, red: 7000, lumpy: .2, squeal: 1010 },
  { name: '6 off-road', cyl: 6, pipe: 104, boom: 66, idle: 900, red: 5200, lumpy: .18, squeal: 880 },
];
export function profile(id) {
  const type = id % firing.length;
  return { type, family: FAMILIES[type], pitch: [.88, 1.04, .96, 1.09, 1, .91][type] + .012 * Math.floor(id / firing.length) };
}

// Um ciclo longo por família de motor, compartilhado entre pilotos. Cada disparo
// excita o escape com pressão, ressonância e turbulência ligeiramente diferentes.
const reference = 3600;
function exhaust(ctx, type) {
  const rate = 24000, interval = 200, count = 96;
  const buffer = ctx.createBuffer(1, interval * count, rate);
  const a = buffer.getChannelData(0);
  let seed = 137 + type;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2147483648 - 1);
  const throat = [89, 151, 113, 175, 132, 98][type];
  const uneven = [14, 2, 8, 4, 7, 18][type];
  for (let i = 0; i < count; i++) {
    const offset = i * interval + Math.round(3 * rand()) + ((i & 1) ? uneven : 0);
    const level = firing[type][i % 4] * (1 + .12 * rand());
    let hiss = 0;
    for (let j = 0; j < 660; j++) {
      const t = j / rate, phase = 2 * Math.PI * t;
      hiss = .65 * hiss + .35 * rand();
      const pulse = Math.sin(phase * throat) + .56 * Math.sin(phase * (320 + 31 * type)) * Math.exp(-180*t)
        + (.32 * Math.sin(phase * 760) + .93 * hiss) * Math.exp(-340*t);
      a[(offset + j + a.length) % a.length] += level * pulse * Math.exp(-185*t);
    }
  }
  let mean = 0;
  for (let i = 0; i < a.length; i++) mean += (a[i] = Math.tanh(a[i] * 1.35));
  for (let i = 0; i < a.length; i++) a[i] = (a[i] - mean / a.length) * .85;
  return buffer;
}

export function drive(s, c, dt) {
  const p = s.profile ??= profile(c.id);
  const v = c.speed;
  if (!c.alive || c.hidden || (c.state !== 'run' && c.state !== 'grid')) {
    s.v = 0; s.load = 0; s.gear = 0; s.shift = 0;
    return { power: 0, skid: 0, hz: 0, gear: 0, change: 0, rpm: 0, load: 0 };
  }
  if (v < 2 || c.state === 'grid') { // parado no grid: marcha lenta com aceleradas de quem esta ansioso pela largada
    s.gear = 0; s.shift = 0; s.v = v;
    s.blip = Math.max(0, (s.blip || 0) - dt);
    if (!s.blip && Math.random() < dt * .25) s.blip = .35 + Math.random() * .25;
    const f = p.family, b = s.blip > .15 ? 1 : 0;
    s.load = Math.max(b * .9, (s.load || 0) - dt * 2.5);
    const rpm = f.idle + s.load * (f.red * .55 - f.idle);
    return { power: .55 + .45 * s.load, skid: 0, hz: rpm * p.pitch / 30, gear: 0, change: 0, rpm, load: .12 + .88 * s.load, cut: 0 };
  }
  const reverse = (c.rev > 0 || c.revIn) && (c.vx == null || c.vx * Math.cos(c.h) + c.vz * Math.sin(c.h) < 0);
  const old = s.gear || 0;
  let gear = Math.max(1, old);
  s.shift = Math.max(0, (s.shift || 0) - dt);
  if (reverse) gear = -1;
  else if (!c.air && (!s.shift || old <= 0)) {
    while (v >= up[gear - 1]) gear++;
    while (v < down[gear - 1]) gear--;
  }
  const change = old > 0 && gear > 0 ? Math.sign(gear - old) : 0;
  if (change) { s.direction = change; s.shift = .2; }
  if (gear < 0) s.shift = 0;
  s.gear = gear;
  const accel = (v - (s.v ?? 0)) / dt;
  s.v = v;
  // em velocidade constante o pe continua no acelerador (o motor segura a velocidade contra o vento); so solta freando
  const cruise = accel > -4 ? .55 * clamp((v - 5) / 12) : 0;
  const throttle = c.air ? .05 : c.boost > 0 ? 1 : Math.max(cruise, clamp((accel - 2) / 11));
  s.load = Math.max(throttle, (s.load || 0) - dt * 1.8);
  const clutch = s.direction > 0 ? clamp((s.shift - .035) / .105) : 0;
  const blip = s.direction < 0 ? s.shift / .2 : 0;
  const f = p.family, scale = f.red / 6800;
  const rpm = Math.min(f.red, Math.max(f.idle + 600 * s.load, v * scale * (reverse ? 295 : ratios[gear - 1])) + blip * 670 * scale + (c.air ? 900 * scale : 0));
  const hz = rpm * p.pitch / 30;
  // o motor nunca some: aliviado, ainda ronca baixo (freio-motor)
  const power = Math.max(.35 + .65 * s.load * (1 - .78 * clutch), .64 * blip);
  const skid = c.air ? 0 : clamp((c.slip - 3) / 9) * clamp((v - 5) / 12);
  return { power, skid, hz, gear, change, rpm, load: s.load * (1 - clutch) + blip * .6, cut: clutch > .3 ? 1 : 0 };
}

// Uma única posição estéreo por carro mesmo quando aparece em várias câmeras.
function listen(c, cams, point) {
  let volume = 0, pan = 0;
  for (const camera of cams) {
    point.set(c.x, c.y + 1, c.z);
    const distance = point.distanceTo(camera.position);
    if (distance > 195) continue;
    point.project(camera);
    if (Math.abs(point.z) > 1) continue;
    const weight = clamp((1.15 - Math.max(Math.abs(point.x), Math.abs(point.y))) * 3) / (1 + (distance / 115) ** 2);
    if (weight > volume) { volume = weight; pan = point.x * .68; }
  }
  return { volume, pan };
}

export class Motors {
  constructor(ctx, bus, noise) {
    this.ctx = ctx; this.bus = bus; this.noise = noise;
    this.states = new Map();
    this.loops = [];
    this.last = -1;
  }
  start(s, hz) {
    const ctx = this.ctx, pan = ctx.createStereoPanner?.() ?? ctx.createGain();
    pan.connect(this.bus);
    const motor = ctx.createBufferSource(), fire = ctx.createGain();
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.Q.value = .6;
    motor.buffer = this.loops[s.profile.type] ??= exhaust(ctx, s.profile.type);
    motor.loop = true;
    motor.playbackRate.value = hz * 30 / reference;
    fire.gain.value = 0;
    motor.connect(tone).connect(fire).connect(pan);
    const tire = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), rubber = ctx.createGain();
    tire.buffer = this.noise; tire.loop = true;
    filter.type = 'bandpass'; filter.Q.value = 3;
    rubber.gain.value = 0;
    tire.connect(filter).connect(rubber).connect(pan);
    motor.start(0, (s.profile.pitch * 13) % motor.buffer.duration);
    tire.start(0, s.profile.pitch);
    s.voice = { motor, tone, fire, pan, tire, filter, rubber };
  }
  shift(pan, level, time) {
    // Estalo curto do engate, na mesma posição do motor.
    const ctx = this.ctx, click = ctx.createBufferSource();
    const body = ctx.createBiquadFilter(), env = ctx.createGain();
    click.buffer = this.noise;
    body.type = 'lowpass'; body.frequency.value = 430; body.Q.value = 4;
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(level, time + .005);
    env.gain.exponentialRampToValueAtTime(.0001, time + .09);
    click.connect(body).connect(env).connect(pan);
    click.start(time, .2, .1);
  }
  release(s) {
    const v = s.voice;
    if (!v) return;
    const t = this.ctx.currentTime;
    for (const gain of [v.fire.gain, v.rubber.gain]) gain.setTargetAtTime(0, t, .024);
    v.motor.stop(t + .15); v.tire.stop(t + .15);
    v.motor.onended = () => v.pan.disconnect();
    s.voice = null;
  }
  stop() {
    for (const s of this.states.values()) this.release(s);
    this.states.clear(); this.last = -1;
  }
  update(cars, cams, point) {
    const t = this.ctx.currentTime, dt = Math.min(.1, t - this.last);
    if (dt < .03) return;
    this.last = t;
    const mix = [];
    for (const c of cars) {
      let s = this.states.get(c.id);
      if (!s) this.states.set(c.id, s = {});
      const { power, skid, hz, change } = drive(s, c, dt);
      if (!(power || skid)) continue;
      const { volume, pan } = listen(c, cams, point);
      const level = volume * Math.max(power, skid);
      if (level > .025) mix.push({ s, power, skid, hz, change, volume, pan, level, rank: level * (s.voice ? 1.35 : 1) });
    }
    // Limite de vozes e ganho compartilhado para largadas com 30 pilotos.
    mix.sort((a, b) => b.rank - a.rank);
    if (mix.length > 6) mix.length = 6;
    const gain = .23 / Math.max(1, mix.reduce((sum, v) => sum + v.level, 0) ** .78);
    for (const s of this.states.values()) if (s.voice && !mix.some(v => v.s === s)) this.release(s);
    for (const { s, power, skid, hz, change, volume, pan } of mix) {
      if (!s.voice) this.start(s, hz);
      const v = s.voice;
      v.motor.playbackRate.setTargetAtTime(hz * 30 / reference, t, change ? .045 : .026);
      v.tone.frequency.setTargetAtTime(440 + hz * 4 + power * 1900, t, .04);
      if (change) this.shift(v.pan, gain * volume * .65, t + .035);
      v.pan.pan?.setTargetAtTime(pan, t, .055);
      v.fire.gain.setTargetAtTime(gain * volume * power * 1.48, t, change ? .012 : .028);
      v.filter.frequency.setTargetAtTime(950 + hz * 4 + skid * 650, t, .055);
      v.rubber.gain.setTargetAtTime(gain * volume * skid * 1.45, t, .04);
    }
  }
}

/**
 * Vozes do motor físico (engine-worklet.js): um AudioWorkletNode por carro audível, mesmo mixador e limite de vozes do
 * Motors acima. `ready` só é verdadeiro depois que o navegador carregou o módulo; até lá (e em TV sem AudioWorklet)
 * o jogo usa o Motors antigo.
 */
export class EngineVoices {
  constructor(ctx, bus) {
    this.ctx = ctx; this.bus = bus;
    this.states = new Map();
    this.last = -1;
  }
  start(s) {
    const ctx = this.ctx, f = s.profile.family;
    const pan = ctx.createStereoPanner?.() ?? ctx.createGain();
    pan.connect(this.bus);
    const node = new AudioWorkletNode(ctx, 'rw-engine', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { ...f, seed: s.profile.type * 31 + 7 + Math.floor(s.profile.pitch * 1000) } });
    node.connect(pan);
    const P = (k) => node.parameters.get(k);
    s.voice = { node, pan, P: { rpm: P('rpm'), load: P('load'), cut: P('cut'), skid: P('skid'), speed: P('speed'), dirt: P('dirt'), gain: P('gain') } };
  }
  release(s) {
    const v = s.voice;
    if (!v) return;
    const t = this.ctx.currentTime;
    v.P.gain.setTargetAtTime(0, t, .03);
    setTimeout(() => { try { v.node.disconnect(); v.pan.disconnect(); } catch {} }, 250);
    s.voice = null;
  }
  stop() {
    for (const s of this.states.values()) this.release(s);
    this.states.clear(); this.last = -1;
  }
  update(cars, cams, point) {
    const t = this.ctx.currentTime, dt = Math.min(.1, t - this.last);
    if (dt < .02) return;
    this.last = t;
    const mix = [];
    for (const c of cars) {
      let s = this.states.get(c.id);
      if (!s) this.states.set(c.id, s = {});
      const d = drive(s, c, dt);
      if (!(d.power || d.skid)) continue;
      const { volume, pan } = listen(c, cams, point);
      const level = volume * Math.max(d.power, d.skid);
      if (level > .02) mix.push({ s, c, d, volume, pan, level, rank: level * (s.voice ? 1.35 : 1) });
    }
    mix.sort((a, b) => b.rank - a.rank);
    if (mix.length > 7) mix.length = 7;
    const gain = .34 / Math.max(1, mix.reduce((sum, v) => sum + v.level, 0) ** .7);
    for (const s of this.states.values()) if (s.voice && !mix.some(v => v.s === s)) this.release(s);
    for (const { s, c, d, volume, pan } of mix) {
      if (!s.voice) this.start(s);
      const P = s.voice.P;
      P.rpm.setTargetAtTime(d.rpm, t, d.change ? .03 : .05);
      P.load.setTargetAtTime(d.load, t, .04);
      P.cut.setValueAtTime(d.cut || 0, t);
      P.skid.setTargetAtTime(d.skid, t, .05);
      P.speed.setTargetAtTime(c.speed || 0, t, .1);
      // terra, areia, cascalho e neve raspam; asfalto, pedra, madeira e gelo cantam
      P.dirt.setTargetAtTime([2, 4, 5, 6, 8, 9, 10, 11].includes(c.surf) ? 1 : 0, t, .15);
      P.gain.setTargetAtTime(gain * volume * Math.max(d.power, d.skid * 1.1), t, .04);
      s.voice.pan.pan?.setTargetAtTime(pan, t, .05);
    }
  }
}
