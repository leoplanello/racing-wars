// Motor e pneus de um carro, sintetizados amostra por amostra (AudioWorklet).
// Motor: o virabrequim gira; em cada angulo de ignicao um cilindro solta um pulso de pressao no escapamento.
// O pulso passa por dois tubos ressonantes (guias de onda com perda), pelo abafador e pelo ronco da carroceria.
// V8 de virabrequim cruzado solta os pulsos em intervalos irregulares: e dai que vem o "borbulhar" de Jeep e muscle car.
// Pneus: no asfalto o atrito gruda e solta (stick-slip) e canta em duas notas que tremem; na terra o pneu raspa cascalho.
// Parametros (k-rate): rpm, load (acelerador 0..1), cut (ignicao cortada na troca de marcha), skid (0..1), speed (u/s),
// dirt (0 asfalto .. 1 terra/areia), gain.

class Biquad {
  constructor() { this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = 0; this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  set(type, f, q, sr) {
    const w = 2 * Math.PI * Math.min(f, sr * 0.45) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
    let b0, b1, b2;
    const a0 = 1 + al;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; } // passa-banda (ganho 1 no pico)
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

/** Tubo com reflexao: atraso com realimentacao e perda nas altas (cada volta no tubo escurece o som). */
class Pipe {
  constructor(len) { this.buf = new Float32Array(Math.max(4, len | 0)); this.i = 0; this.lp = 0; }
  run(x, fb, damp) {
    const b = this.buf, out = b[this.i];
    this.lp += (out - this.lp) * damp;
    b[this.i] = x + this.lp * fb;
    this.i = (this.i + 1) % b.length;
    return out;
  }
}

class Engine extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return ['rpm', 'load', 'cut', 'skid', 'speed', 'dirt', 'gain'].map((name) => ({ name, defaultValue: name === 'rpm' ? 800 : 0, automationRate: 'k-rate' }));
  }
  constructor({ processorOptions: o = {} }) {
    super();
    const sr = sampleRate;
    this.cyl = o.cyl || 8;
    // angulos de ignicao (graus no ciclo de 720) e forca de cada pulso
    const even = 720 / this.cyl;
    const jag = o.cross ? [0, 14, -9, 6, 0, -12, 10, -7] : o.uneven ? [0, 22, 0, -18, 0, 20, 0, -16] : [0, 3, -2, 2, 0, -3, 2, -1];
    this.fire = Array.from({ length: this.cyl }, (_, k) => (k * even + jag[k % jag.length] + 720) % 720 * Math.PI / 180).sort((a, b) => a - b);
    this.amp = Array.from({ length: this.cyl }, (_, k) => (o.cross ? [1, .74, .93, .68, .98, .8, .88, .71] : [1, .9, .96, .88, .97, .92])[k % (o.cross ? 8 : 6)]);
    this.phi = 0; this.next = 0;
    this.pipeA = new Pipe(sr / (o.pipe || 110));
    this.pipeB = new Pipe(sr / ((o.pipe || 110) * 1.47));
    this.pulse = 0; this.pulseLp = 0;
    this.muffler = new Biquad(); this.boom = new Biquad(); this.intake = new Biquad(); this.dc = new Biquad();
    this.sq1 = new Biquad(); this.sq2 = new Biquad(); this.grit = new Biquad(); this.roar = new Biquad();
    this.dc.set('hp', 65, 0.7, sr); // corta o ronco de navio: nada util abaixo de ~65 Hz num carro pequeno
    this.boom.set('bp', (o.boom || 75) * 1.6, 0.8, sr);
    this.rasp = new Biquad(); this.rasp2 = new Biquad(); this.raspEnv = 0;
    this.seed = (o.seed || 1) * 2654435761 >>> 0;
    this.squeal = o.squeal || 900;
    this.walk = 0; this.flut = 0; this.flutHz = 22 + (o.seed || 1) % 13;
    this.idleJitter = o.lumpy || 0.15;
    this.pop = 0; this.crackle = 0;
    this.t = 0;
  }
  rand() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 2147483648 - 1; }
  process(_, outputs, P) {
    const out = outputs[0][0];
    if (!out) return true;
    const sr = sampleRate, n = out.length;
    const rpm = P.rpm[0], load = P.load[0], cut = P.cut[0], skid = P.skid[0], speed = P.speed[0], dirt = P.dirt[0], gain = P.gain[0];
    const dphi = 2 * Math.PI * rpm / 60 / sr;
    const r = Math.min(1, rpm / 7000);
    // o abafador abre com acelerador e giro; o pulso fica mais curto em giro alto
    this.muffler.set('lp', 1600 + 3800 * load * (0.4 + r) + 1500 * r, 0.6, sr);
    // aspereza da combustao: ruido que so existe durante cada explosao (e o que tira o som de 'nota pura')
    this.rasp.set('bp', 900 + 1400 * r, 0.6, sr); this.rasp2.set('bp', 2600 + 1800 * r, 0.9, sr);
    this.intake.set('bp', 1800 + 2200 * r, 2.2, sr);
    const pk = Math.exp(-1 / (sr * (0.0009 + 0.0024 * (1 - r))));
    const fb = 0.18 + 0.06 * (1 - r), damp = 0.25 + 0.3 * load;
    // pneu: a nota do grito sobe um pouco com a derrapagem e anda ao acaso (nunca dois gritos iguais)
    const sqf = this.squeal * (1 + 0.18 * skid) * (1 + 0.05 * this.walk);
    this.sq1.set('bp', sqf, 28, sr); this.sq2.set('bp', sqf * 1.93, 24, sr);
    this.grit.set('bp', 380 + 9 * speed, 0.9, sr);
    this.roar.set('lp', 160 + 7 * speed, 0.7, sr);
    const asphalt = 1 - dirt, squealAmp = Math.pow(skid, 1.25) * asphalt, scrub = skid * dirt;
    const overrun = load < 0.12 && rpm > 3200 && !cut; // tirou o pe em giro alto: estalos no escapamento
    for (let i = 0; i < n; i++) {
      // ---- virabrequim e ignicao
      this.phi += dphi;
      if (this.phi >= 4 * Math.PI) { this.phi -= 4 * Math.PI; this.next = 0; }
      let kick = 0;
      while (this.next < this.cyl && this.phi >= this.fire[this.next]) {
        const k = this.next++;
        let a = this.amp[k] * (0.22 + 0.78 * load) * (1 + (0.06 + this.idleJitter * (1 - r) * (1 - load)) * this.rand());
        if (cut > 0.5) a *= 0.12;
        if (overrun && this.rand() > 0.8) this.pop = 0.6 + 0.6 * Math.abs(this.rand()); // mistura queimando no escapamento
        kick += a;
      }
      if (cut > 0.5 && this.rand() > 0.99994) this.pop = 0.9; // um estalo ou outro na troca
      // pulso de pressao: sobe rapido e decai conforme o giro
      this.pulse = this.pulse * pk + kick;
      this.pulseLp += (this.pulse - this.pulseLp) * 0.35;
      // estalo: explosao no escapamento, entra no tubo (soa grave e oco, nao chiado)
      let pop = 0;
      if (this.pop > 0.01) { pop = this.pop * (this.rand() * 0.5 + 0.5); this.pop *= 0.996; }
      const p = this.pulseLp + 0.015 * load * this.rand() + pop;
      // ---- escapamento: dois tubos ressonantes + abafador + ronco grave da carroceria
      const ex = this.pipeA.run(p, fb, damp) * 0.3 + this.pipeB.run(p, fb * 0.9, damp) * 0.2 + p;
      let eng = this.muffler.run(ex) * 0.8 + this.boom.run(ex) * 0.35;
      // envelope da explosao com ruido: cada pulso vira um 'tapa' aspero, como num escapamento de verdade
      this.raspEnv += (Math.min(2, this.pulse) - this.raspEnv) * 0.08;
      const rn = this.rand();
      eng += (this.rasp.run(rn) * 1.1 + this.rasp2.run(rn) * 0.45 * r) * this.raspEnv * (0.8 + 0.6 * load);
      // admissao e mecanica: chiado agudo que acompanha as explosoes
      eng += this.intake.run(this.rand()) * (0.02 + 0.06 * load) * r * (0.4 + Math.min(1, this.pulse));
      // ---- pneus e rodagem
      this.walk += (this.rand() * 0.02 - this.walk * 0.0008);
      this.flut += 2 * Math.PI * this.flutHz / sr;
      const tremble = 0.55 + 0.45 * Math.sin(this.flut + 2 * this.walk);
      const nz = this.rand();
      let tire = 0;
      if (squealAmp > 0.002) tire += (this.sq1.run(nz) * 4.5 + this.sq2.run(nz) * 1.6) * squealAmp * tremble;
      if (scrub > 0.002 || dirt > 0.5) {
        const g = this.grit.run(nz) * (0.25 + (this.rand() > 0.92 ? 1.5 : 0)); // pedrinhas batendo
        tire += g * (scrub * 0.9 + dirt * Math.min(1, speed / 40) * 0.12);
      }
      tire += this.roar.run(nz) * Math.min(1, speed / 45) * (0.06 + 0.1 * dirt);
      const y = this.dc.run(eng * 0.9 + tire);
      out[i] = Math.tanh(y * 1.3) * gain;
    }
    return true;
  }
}

registerProcessor('rw-engine', Engine);
