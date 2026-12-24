// Camera de kart no celular (1.2.3): clara e com borda vermelha so fora da pista, sem piscar na beirada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KART_OFF, newKartOff, kartOffStep } from '../sim/kartshow.js';

const run = (st, out, s) => { for (let t = 0; t < s - 1e-9; t += 0.05) kartOffStep(st, out, 0.05); return st.off; };

test('celular: fora da pista clareia logo e na pista fica escuro', () => {
  const st = newKartOff();
  assert.equal(run(st, false, 3), false, 'na pista');
  assert.equal(run(st, true, KART_OFF.onT), true, 'saiu: na hora');
  assert.equal(run(st, true, 2), true, 'continua fora');
  assert.equal(run(st, false, KART_OFF.offT - 0.05), true, 'ainda nao escureceu');
  assert.equal(run(st, false, 0.1), false, 'voltou');
});

test('celular: na beirada da pista o aviso nao pisca', () => {
  const st = newKartOff();
  run(st, true, 0.1);
  let flips = 0;
  for (let i = 0; i < 60; i++) { const was = st.off; kartOffStep(st, i % 3 === 0, 0.05); if (st.off !== was) flips++; }
  assert.equal(flips, 0);
});
