// node tools/render-engine.js [saida.wav] — grava, sem alto-falante, o motor com as gravacoes reais (SampleVoices) numa volta roteirizada:
// marcha lenta com aceleradas, largada passando as cinco marchas, derrapagem no asfalto, alivio com estalos, reducoes,
// derrapagem na terra e, no fim, o motor de outra familia. Confere picos e silencios e grava o WAV para ouvir.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');
const out = process.argv[2];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(process.cwd() + '/package.json').href); // AudioWorklet so existe em contexto seguro (file:// conta)
  await page.addScriptTag({ content: fs.readFileSync('public/host/motors.js', 'utf8').replaceAll('export ', '') });
  const names = ['idle', 'low', 'mid', 'high', 'top', 'tires'];
  const wavs = names.map((n) => fs.readFileSync(`public/host/sounds/${n === 'tires' ? 'tires' : 'jeep-' + n}.wav`).toString('base64'));
  const res = await page.evaluate(async (names, wavs, wav) => {
    const rate = 44100, secs = 22, ctx = new OfflineAudioContext(2, secs * rate, rate);
    const bufs = await Promise.all(wavs.map((b) => ctx.decodeAudioData(Uint8Array.from(atob(b), (ch) => ch.charCodeAt(0)).buffer)));
    const noise = ctx.createBuffer(1, rate, rate); noise.getChannelData(0).forEach((_, i, a) => { a[i] = Math.random() * 2 - 1; });
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 6; comp.attack.value = .004; comp.release.value = .18;
    comp.connect(ctx.destination);
    const voices = new SampleVoices(ctx, comp, Object.fromEntries(names.map((n, i) => [n, bufs[i]])), noise);
    const point = { set() {}, distanceTo() { return 22; }, project() { this.x = 0; this.y = 0; this.z = 0; } };
    const jeep = { id: 0, alive: true, state: 'run', speed: 0, slip: 0, surf: 0, x: 0, y: 0, z: 0 };
    const four = { id: 2, alive: true, state: 'run', speed: 0, slip: 0, surf: 0, x: 0, y: 0, z: 0 };
    const waits = [];
    let shifts = 0, last = 0;
    for (let i = 0; i < secs * 50; i++) {
      const t = i / 50;
      waits.push(ctx.suspend(t).then(() => {
        const car = t < 17 ? jeep : four;
        const k = t < 17 ? t : t - 17;
        let v;
        if (k < 2.5) v = 0;                                  // marcha lenta, aceleradas no grid
        else if (k < 9) v = Math.min(55, (k - 2.5) * 10.5); // largada: passa as marchas
        else if (k < 10.5) v = 55;                          // cruzeiro
        else if (k < 12) v = 55 - (k - 10.5) * 6;           // alivia (estalos)
        else if (k < 14.5) v = Math.max(8, 46 - (k - 12) * 15); // freia e reduz
        else v = 8 + (k - 14.5) * 9;
        car.speed = v;
        car.slip = (k > 9.6 && k < 10.4) || (k > 15 && k < 16) ? 11 : 0;
        car.surf = k > 14.8 ? 2 : 0; // terra no fim
        voices.update([car], [{ position: {} }], point);
        const s = voices.states.get(car.id);
        if (s?.gear && s.gear !== last) { shifts++; last = s.gear; }
        return ctx.resume();
      }));
    }
    const buf = await ctx.startRendering();
    await Promise.all(waits);
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    const rms = (a, s0, s1 = s0 + .25) => Math.sqrt(a.slice(s0 * rate, s1 * rate).reduce((v, x) => v + x * x, 0) / ((s1 - s0) * rate));
    const peak = L.reduce((v, x) => Math.max(v, Math.abs(x)), 0);
    const stats = { peak, idle: rms(L, 1), launch: rms(L, 5), cruise: rms(L, 8.5), skid: rms(L, 9.8), overrun: rms(L, 11), dirt: rms(L, 15.3), four: rms(L, 20), shifts };
    let b64 = '';
    if (wav) {
      const bytes = new Uint8Array(44 + L.length * 4), view = new DataView(bytes.buffer);
      const tag = (i, s) => bytes.set(new TextEncoder().encode(s), i);
      tag(0, 'RIFF'); tag(8, 'WAVEfmt '); tag(36, 'data');
      for (const [i, n] of [[4, bytes.length - 8], [16, 16], [24, rate], [28, rate * 4], [40, bytes.length - 44]]) view.setUint32(i, n, true);
      for (const [i, n] of [[20, 1], [22, 2], [32, 4], [34, 16]]) view.setUint16(i, n, true);
      for (let i = 0; i < L.length; i++) { view.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); view.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
      for (let i = 0; i < bytes.length; i += 8192) b64 += String.fromCharCode(...bytes.subarray(i, i + 8192));
      b64 = btoa(b64);
    }
    return { stats, b64 };
  }, names, wavs, !!out);
  console.log(res.stats);
  const s = res.stats;
  if (!(s.peak < 1 && s.idle > .01 && s.cruise > .02 && s.skid > s.cruise * 0.9 && s.four > .01 && s.shifts >= 5)) throw Error('Motor fora do esperado');
  if (out) fs.writeFileSync(out, Buffer.from(res.b64, 'base64'));
} finally { await browser.close(); }
