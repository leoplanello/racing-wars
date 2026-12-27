import test from 'node:test';
import assert from 'node:assert/strict';
import { Effects } from '../public/host/effects.js';
import { sounds } from '../public/host/sound-index.js';
import { statSync } from 'node:fs';

function setup() {
  const events = [];
  const ctx = {
    currentTime: 0, createGain: () => ({ gain: {}, connect() {} }),
    createBufferSource: () => ({connect() {}, start(...args) { events.push(args); }})
  };
  const fx = new Effects(ctx, {});
  for (const [file] of Object.values(sounds)) fx.buffers[file] = {};
  return {fx, ctx, events};
}

test('todas as variações têm duração positiva e arquivo', () => {
  for (const [file, ...clips] of Object.values(sounds)) {
    assert.ok(statSync(new URL('../public/host/sounds/'+file, import.meta.url)).size);
    assert.ok(clips.length >= 5);
    for (const [start, duration] of clips) assert.ok(start >= 0 && duration > 0);
  }
});

test('impactos não se empilham, alertas têm vaga e a gravação não se repete', () => {
  const {fx, ctx, events} = setup();
  for (let i=0;i<30;i++) assert.equal(fx.play('bump'), true);
  assert.equal(events.length, 1);
  fx.play('offWarn');
  assert.equal(events.length, 2);
  ctx.currentTime = 2;
  fx.play('bump');
  assert.notEqual(events[0][1], events[2][1]);
  assert.equal(fx.play('scream'), false);
  fx.buffers = {};
  assert.equal(fx.play('nitro'), false);
});
