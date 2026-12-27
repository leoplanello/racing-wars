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

test('vários atropelamentos não empilham vozes e a bomba tem canal próprio', () => {
  const g = new GameAudio(), played = [];
  g.ctx = { currentTime: 1, createBufferSource: () => ({ connect() {}, start(...args) { played.push(args); } }),
    createGain: () => ({ gain: {}, connect() {} }) };
  g.duck = () => {};
  g.recVoices = 10;
  g.samples = { pedestres: {}, wilhelm: {duration: 1.62}, nuclear: {duration: 8.8} };
  for (let i=0; i<20; i++) g.play('scream');
  assert.equal(played.length, 1);
  g.boom('nuke'); g.boom('nuke');
  assert.equal(played.length, 2);
  g.ctx.currentTime = 12;
  g.play('scream');
  assert.equal(played.length, 3);
});
