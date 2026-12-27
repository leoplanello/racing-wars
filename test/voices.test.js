import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseVoice, cues } from '../public/host/voice-cues.js';
import { GameAudio } from '../public/host/audio.js';

test('42 cortes, sem sobreposição, e Wilhelm em 7% da distribuição', () => {
  assert.equal(cues.length, 42);
  for (const [i, [start, length]] of cues.entries()) {
    assert.ok(length > 0 && (!i || start >= cues[i-1][0] + cues[i-1][1]));
  }
  const counts = Array(43).fill(0);
  for (let i = 0; i < 4200; i++) counts[chooseVoice((i + .5) / 4200)]++;
  assert.deepEqual(counts, [...Array(42).fill(93), 294]);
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
