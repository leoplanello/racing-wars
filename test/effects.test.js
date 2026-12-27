import test from 'node:test';
import assert from 'node:assert/strict';
import { GameAudio } from '../public/host/audio.js';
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
  fx.play('count');
  assert.equal(events.length, 2);
  ctx.currentTime = 2;
  fx.play('bump');
  assert.notEqual(events[0][1], events[2][1]);
  assert.equal(fx.play('scream'), false);
  fx.buffers = {};
  assert.equal(fx.play('nitro'), false);
});

test('sem sirenes e com espaço para itens, eliminação e vitória em pista cheia', () => {
  const {fx, events} = setup();
  for (const name of ['alarm','cutWarn','offWarn']) assert.equal(fx.play(name), false);
  for (const name of ['flight','landing','shift','bump','land','wet','hit','count','go','subRise']) fx.play(name);
  const before = events.length;
  for (const name of ['pickup','mine','menu','elimination','win']) fx.play(name);
  assert.equal(events.length, before + 5);
});

test('explosão clássica tem prioridade e não se empilha no mesmo quadro', () => {
  const g = new GameAudio();
  g.ctx = { currentTime: 0 };
  const picks = [];
  g.recPick = list => { picks.push(list); return true; };
  g.effects = { play() { assert.fail('o pacote secundário encobriu o original'); } };
  g.tone = g.duck = () => {};
  g.boom('car');
  g.boom('car');
  g.boom('mine');
  assert.deepEqual(picks, [['explosion','car-a','car-b'], ['mine','mine-b']]);
});

test('o último sobrevivente recebe um toque curto, separado da fanfarra final', () => {
  for (const [, length] of sounds.win.slice(1)) assert.ok(length <= .85 * 24000);
  for (const [, length] of sounds.fanfare.slice(1)) assert.ok(length > 2 * 24000);
});
