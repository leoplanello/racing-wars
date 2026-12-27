import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseVoice, cues } from '../public/host/voice-cues.js';
import { GameAudio } from '../public/host/audio.js';

test('Wilhelm em 7% de cada grupo, sem cruzar os cortes masculinos e femininos', () => {
  assert.equal(cues.length, 40);
  for (const [i, [start, length]] of cues.entries()) {
    assert.ok(length > 0 && (!i || start >= cues[i-1][0] + cues[i-1][1]));
  }
  for (const woman of [true, false]) {
    const size = woman ? 11 : 29;
    const counts = Array(41).fill(0);
    for (let i = 0; i < size * 100; i++) counts[chooseVoice((i + .5) / (size * 100), woman)]++;
    assert.equal(counts.pop(), size * 7);
    counts.forEach((n, i) => assert.equal(n, (i >= 29) === woman ? 93 : 0));
  }
});

test('vários atropelamentos tocam até dezesseis vozes e a bomba tem canal próprio', () => {
  const g = new GameAudio(), played = [];
  g.ctx = { currentTime: 1, createBufferSource: () => ({ connect() {}, start(...args) { played.push(args); } }),
    createGain: () => ({ gain: {}, connect() {} }) };
  g.duck = () => {};
  g.recVoices = 10;
  g.samples = { pedestres: {}, wilhelm: {duration: 1.62}, nuclear: {duration: 8.8} };
  for (let i=0; i<20; i++) g.play('scream');
  assert.equal(played.length, 16);
  assert.equal(played[0][0], played[1][0]);
  assert.ok(played.every(([when]) => when >= 1 && when <= 1.42));
  assert.ok(played.every(([when,, duration]) => when + duration > played[15][0]));
  g.boom('nuke'); g.boom('nuke');
  assert.equal(played.length, 17);
  g.ctx.currentTime = 12;
  g.play('scream');
  assert.equal(played.length, 18);
});

test('grupo divide o volume e o espaço estéreo sem repetir o mesmo recorte', () => {
  const g = new GameAudio(), gains = [], pans = [], clips = [];
  g.samples = { pedestres: {} };
  g.ctx = {
    currentTime: 0,
    createBufferSource: () => ({ connect() {}, start(t, start) { clips.push(start); } }),
    createGain() { const gain = {}; gains.push(gain); return { gain, connect() {} }; },
    createStereoPanner() { const pan = {}; pans.push(pan); return { pan, connect() {} }; }
  };
  for (let i = 0; i < 16; i++) g.play('scream', false);
  assert.equal(new Set(clips).size, 16);
  assert.ok(pans.some(p => p.value < -.5) && pans.some(p => p.value > .5));
  assert.ok(gains.reduce((sum, g) => sum + g.value ** 2, 0) < .65);
  g.ctx.currentTime = 3;
  g.play('scream', true);
  assert.equal(gains.at(-1).value, .55);
  assert.equal(pans.at(-1).value, 0);
});

test('grupo feminino usa os onze cortes antes de repetir e mantém as 16 vozes', () => {
  const g = new GameAudio();
  g.samples = { pedestres: {} };
  g.ctx = { currentTime: 0, createBufferSource: () => ({ connect() {}, start() {} }),
    createGain: () => ({ gain: {}, connect() {} }) };
  for (let i = 0; i < 16; i++) g.play('scream', true);
  assert.equal(g.voices.length, 16);
  assert.equal(new Set(g.voices.slice(0, 11).map(v => v.index)).size, 11);
  assert.ok(g.voices.every(v => v.index >= 29 && v.index < 40));
  assert.equal(new Set(g.voices.slice(11).map(v => v.index)).size, 5);
});
