// node tools/check-motors.js [exemplo.wav] — renderiza os próprios motores sem alto-falantes.
// 0.6.8: em velocidade constante o motor continua roncando (antes sumia); por isso cruise precisa ter som.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const pup = process.env.PUPPETEER_CORE || 'C:/nvm4w/nodejs/node_modules/hyperframes/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const { default: puppeteer } = await import(fs.existsSync(pup) ? pathToFileURL(pup).href : 'puppeteer-core');

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: fs.readFileSync('public/host/motors.js', 'utf8').replaceAll('export ', '') });
  const result = await page.evaluate(async demo => {
    const rate = 24000, ctx = new OfflineAudioContext(2, 12 * rate, rate);
    const noise = ctx.createBuffer(1, rate * 1.5, rate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const mixer = new Motors(ctx, ctx.destination, noise);
    const point = { set(x) { this.x = x; this.y = this.z = 0; }, distanceTo() { return 24; }, project() {} };
    const cars = Array.from({ length: 30 }, (_, id) => ({ id, alive: true, state: 'run', slip: 0, x: 0 }));
    let max = 0, reductions = 0, shifts = 0;
    const engage = mixer.shift.bind(mixer);
    mixer.shift = (...args) => {
      if (ctx.currentTime < 2) shifts++;
      if (ctx.currentTime >= 6 && ctx.currentTime < 8) reductions++;
      engage(...args);
    };
    const waits = [];
    for (let i = 0; i < 300; i++) {
      const t = i / 25;
      waits.push(ctx.suspend(t).then(() => {
        const k = t % 4, run = Math.floor(t / 4);
        const inputs = run === 2 ? cars : [cars[run]];
        for (const car of inputs) {
          car.speed = Math.min(52, k * 27);
          if (run === 1 && k >= 2) car.speed = Math.max(0, 52 - (k - 2) * 29);
          car.slip = k > 2.4 && k < 2.85 ? 10 : 0;
          car.x = run === 2 ? 0 : (run ? .7 : -.7);
        }
        if (t >= 10) mixer.stop();
        else mixer.update(inputs, [{}], point);
        max = Math.max(max, [...mixer.states.values()].filter(s => s.voice).length);
        return ctx.resume();
      }));
    }
    const audio = await ctx.startRendering();
    await Promise.all(waits);
    const left = audio.getChannelData(0), right = audio.getChannelData(1);
    const rms = (a, t) => Math.sqrt(a.slice(t * rate, (t + .25) * rate).reduce((v, x) => v + x*x, 0) / (rate / 4));
    const peak = a => a.reduce((v, x) => Math.max(v, Math.abs(x)), 0);
    const stats = { max, shifts, reductions, peak: Math.max(peak(left), peak(right)), left: rms(left, 1), right: rms(right, 1), second: rms(right, 5), skid: rms(left, 2.5), cruise: rms(left, 3.5), pause: rms(left, 11) };
    let wav = '';
    if (demo) {
      const bytes = new Uint8Array(44 + left.length * 4), view = new DataView(bytes.buffer);
      const tag = (i, s) => bytes.set(new TextEncoder().encode(s), i);
      tag(0, 'RIFF'); tag(8, 'WAVEfmt '); tag(36, 'data');
      for (const [i, n] of [[4, bytes.length - 8], [16, 16], [24, rate], [28, rate * 4], [40, bytes.length - 44]]) view.setUint32(i, n, true);
      for (const [i, n] of [[20, 1], [22, 2], [32, 4], [34, 16]]) view.setUint16(i, n, true);
      for (let i = 0; i < left.length; i++) {
        view.setInt16(44 + i * 4, left[i] * 32767, true);
        view.setInt16(46 + i * 4, right[i] * 32767, true);
      }
      for (let i = 0; i < bytes.length; i += 8192) wav += String.fromCharCode(...bytes.subarray(i, i + 8192));
      wav = btoa(wav);
    }
    return { stats, wav };
  }, !!process.argv[2]);
  const s = result.stats;
  console.log(s);
  if (!(s.shifts === 4 && s.reductions === 4 && s.max === 6 && s.peak < 1 && s.left > 2*s.right && s.second > .01 && s.skid > .001 && s.cruise > .005 && s.pause < .0001)) throw Error('Mistura fora do esperado');
  if (result.wav) fs.writeFileSync(process.argv[2], Buffer.from(result.wav, 'base64'));
} finally { await browser.close(); }
