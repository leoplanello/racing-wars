import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../sim/track.js';
import mountain from '../sim/tracks/mountain.js';
import mountainV1 from '../sim/tracks/mountain-v1.js';
import { CAR } from '../sim/car.js';

// A parede solida da subida (solidWalls, lado esquerdo) tem que ficar na rocha que se desenha (public/host/render/world.js):
// a rocha sai em HW + verge + 1.6 do centro, com espessura de 3 a 4,5. A linha de colisao do centro do carro e
// HW + verge - R. Para cada ponto da subida, a linha tem que cair entre a face interna mais funda e a mais rasa da rocha.
for (const [name, def] of [['v2', mountain], ['v1', mountainV1]]) {
  test(`passo da montanha (${name}): a parede de colisao coincide com a rocha desenhada na subida toda`, () => {
    const track = buildTrack(def);
    const w = def.solidWalls[0];
    const a = Math.floor(w.from * track.N), b = Math.ceil(w.to * track.N);
    let checked = 0;
    for (let i = a; i < b; i += 10) {
      const hw = track.hwAt(i), vg = track.verge;
      const line = hw + vg - CAR.circleR; // centro do carro encosta aqui
      const faceNear = hw + vg + 1.6 - 2.25; // rocha mais larga: face interna mais perto da pista
      const faceFar = hw + vg + 1.6 - 1.5; // rocha mais fina: face interna mais longe
      assert.ok(line >= faceNear - 1.0 && line <= faceFar + 1.0, `indice ${i}: parede ${line.toFixed(2)} fora da rocha ${faceNear.toFixed(2)}..${faceFar.toFixed(2)}`);
      checked++;
    }
    assert.ok(checked > 100, 'pontos verificados ' + checked);
  });
}

test('passo da montanha: a parede so existe onde a rocha e desenhada (faixa da subida, lado esquerdo)', () => {
  const track = buildTrack(mountain);
  const w = mountain.solidWalls[0];
  assert.equal(w.side, -1);
  assert.equal(w.from, 0.4713);
  assert.equal(w.to, 0.7675);
  const mid = Math.floor(((w.from + w.to) / 2) * track.N);
  assert.equal(track.hardWall(mid, -10), true, 'rocha a esquerda da subida bloqueia');
  assert.equal(track.hardWall(mid, 10), false, 'lado da queda continua aberto');
  // antes e depois da faixa nao ha parede (a rocha tambem nao e desenhada la)
  assert.equal(track.hardWall(Math.floor(0.46 * track.N), -20), false, 'antes da subida nao bloqueia');
  assert.equal(track.hardWall(Math.floor(0.771 * track.N), -20), false, 'entre o fim da subida e a ponte nao bloqueia (a ponte tem muro proprio)');
});
