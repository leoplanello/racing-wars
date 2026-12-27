import test from 'node:test';
import assert from 'node:assert/strict';
import { sortMenu } from '../shared/menuorder.js';

// mesma ordem de TRACKS do host: V2 com estilo (row 0) e V1 sem (row 1, logo depois do par), mais o Campo de Provas
const t = (id, row = 0) => ({ id, row, def: { id: id.replace(/-v1$/, '') } });
const list = [t('test'), t('test-v1', 1), t('mountain'), t('mountain-v1', 1), t('farm'), t('ice'), t('water'), t('rio'), t('europa'), t('fazenda'), t('lab'), t('desert')];

test('menu: Rio, Fazenda e Passo da Montanha primeiro, depois os outros na ordem de sempre', () => {
  const v2 = sortMenu(list).filter((x) => x.row === 0).map((x) => x.id);
  assert.deepEqual(v2, ['rio', 'fazenda', 'mountain', 'test', 'farm', 'ice', 'water', 'europa', 'desert', 'lab']);
});

test('menu: a fileira das V1 (sem estilo) continua separada e na mesma ordem relativa', () => {
  const v1 = sortMenu(list).filter((x) => x.row === 1).map((x) => x.id);
  assert.deepEqual(v1, ['mountain-v1', 'test-v1']);
});

test('menu: pastas ficam depois das pistas da raiz (o Campo de Provas antes da pasta, como antes)', () => {
  const folder = { id: 'folder:sonic', folder: 'sonic', row: 0 };
  const out = sortMenu([folder, t('lab'), t('rio')]).map((x) => x.id);
  assert.deepEqual(out, ['rio', 'lab', 'folder:sonic']);
});

test('menu: a lista de entrada nao e alterada', () => {
  const before = list.map((x) => x.id).join();
  sortMenu(list);
  assert.equal(list.map((x) => x.id).join(), before);
});
