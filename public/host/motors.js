// Combustão sintetizada. O número do piloto fixa o timbre, mesmo se trocar a pintura.
const clamp = x => Math.max(0, Math.min(1, x));
const voices = [
  [39, .86, .48, .2], [54, .42, .67, .36], [45, .74, .27, .45],
  [62, .34, .41, .19], [48, .55, .72, .14], [42, .93, .34, .33],
];
export function profile(id) {
  const [base, second, third, fourth] = voices[id % voices.length];
  const variant = Math.floor(id / voices.length);
  return { base: base + variant * 1.7, harmonics: [0, 1, second, third, fourth, .12 + variant * .05, .16, .09, .07] };
}

export function drive(s, c, dt) {
  const p = s.profile ??= profile(c.id);
  const v = c.speed;
  if (!c.alive || c.hidden || c.state !== 'run' || v < 2) {
    s.v = 0; s.load = 0; s.gear = 0;
    return { power: 0, skid: 0, hz: p.base };
  }
  // Histerese para não ficar trocando de marcha no limite.
  let gear = s.gear || 0;
  while (gear < 4 && v >= 16 + 10 * gear) gear++;
  while (gear > 0 && v < 4 + 10 * gear) gear--;
  if (gear !== s.gear) s.shift = .11;
  s.gear = gear;
  const rpm = clamp((v - 9 * gear) / (gear === 4 ? 26 : 16));
  const accel = (v - (s.v ?? 0)) / dt;
  s.v = v;
  const throttle = c.air ? 0 : c.boost > 0 ? 1 : clamp((accel - 2) / 11) + .22 * clamp((-accel - 6) / 18);
  s.load = Math.max(throttle, (s.load || 0) - dt * 1.8);
  s.shift = Math.max(0, (s.shift || 0) - dt);
  const power = s.load * clamp((v - 2) / 5) * (s.shift ? .56 : 1) * (c.air ? .16 : 1);
  const skid = c.air ? 0 : clamp((c.slip - 4) / 10) * clamp((v - 6) / 14);
  return { power, skid, hz: p.base * (1 + 1.55 * rpm) };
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
    this.last = -1;
  }
  start(s, hz) {
    const ctx = this.ctx, pan = ctx.createStereoPanner?.() ?? ctx.createGain();
    pan.connect(this.bus);
    const osc = ctx.createOscillator(), fire = ctx.createGain();
    const h = s.profile.harmonics;
    s.wave ??= ctx.createPeriodicWave(new Float32Array(h.length), new Float32Array(h));
    osc.setPeriodicWave(s.wave);
    osc.frequency.value = hz;
    fire.gain.value = 0;
    osc.connect(fire).connect(pan);
    const tire = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), rubber = ctx.createGain();
    tire.buffer = this.noise; tire.loop = true;
    filter.type = 'bandpass'; filter.Q.value = 3;
    rubber.gain.value = 0;
    tire.connect(filter).connect(rubber).connect(pan);
    osc.start(); tire.start(0, s.profile.base % 1.37);
    s.voice = { osc, fire, pan, tire, filter, rubber };
  }
  release(s) {
    const v = s.voice;
    if (!v) return;
    const t = this.ctx.currentTime;
    for (const gain of [v.fire.gain, v.rubber.gain]) gain.setTargetAtTime(0, t, .024);
    v.osc.stop(t + .15); v.tire.stop(t + .15);
    v.osc.onended = () => v.pan.disconnect();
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
      const { power, skid, hz } = drive(s, c, dt);
      if (!(power || skid)) continue;
      const { volume, pan } = listen(c, cams, point);
      const level = volume * Math.max(power, skid);
      if (level > .025) mix.push({ s, power, skid, hz, volume, pan, level, rank: level * (s.voice ? 1.35 : 1) });
    }
    // Limite de vozes e ganho compartilhado para largadas com 30 pilotos.
    mix.sort((a, b) => b.rank - a.rank);
    if (mix.length > 6) mix.length = 6;
    const gain = .23 / Math.max(1, mix.reduce((sum, v) => sum + v.level, 0) ** .78);
    for (const s of this.states.values()) if (s.voice && !mix.some(v => v.s === s)) this.release(s);
    for (const { s, power, skid, hz, volume, pan } of mix) {
      if (!s.voice) this.start(s, hz);
      const v = s.voice;
      v.osc.frequency.setTargetAtTime(hz, t, .048);
      v.pan.pan?.setTargetAtTime(pan, t, .055);
      v.fire.gain.setTargetAtTime(gain * volume * power, t, .035);
      v.filter.frequency.setTargetAtTime(950 + hz * 4 + skid * 650, t, .055);
      v.rubber.gain.setTargetAtTime(gain * volume * skid * 1.45, t, .04);
    }
  }
}
