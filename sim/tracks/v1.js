// Pistas V1 (1.2.5, pedido do Leonardo): as versoes antigas ficam guardadas SEM ALTERACAO, como estavam na 1.2.1, antes das ruas
// reais. Os arquivos <id>-v1.js nao se editam; mapa novo ou reformulado entra em outro arquivo (V2, V3...).
// O `id` da definicao continua o original (objetos das acoes pequenas dependem dele); `tour` aponta o sobrevoo proprio da V1.
import test from './test-v1.js';
import mountain from './mountain-v1.js';
import farm from './farm-v1.js';
import ice from './ice-v1.js';
import water from './water-v1.js';
import desert from './desert-v1.js';

const old = { test, mountain, farm, ice, water, desert };
// `noStyle` (1.2.6): corrida como era antes do estilo (1.0.0): sem pontos, sem botao de estilo e sem coisas de derrubar.
export const V1 = Object.fromEntries(Object.entries(old).map(([id, def]) => [id + '-v1', { ...def, tour: id + '-v1', noStyle: true }]));
