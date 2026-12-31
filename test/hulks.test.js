import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// cars.js usa as rotas do importmap ('/shared/'), então é empacotado como no navegador antes de rodar no Node.
test('carcaca de carro que saiu da frota ganha o proprio lote em vez de quebrar em setColorAt', async () => {
  const out = path.join(ROOT, 'tmp', 'cars.test.mjs');
  await build({ entryPoints: [path.join(ROOT, 'public/host/render/cars.js')], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
    plugins: [{ name: 'rotas', setup(b) { b.onResolve({ filter: /^\/(sim|shared|host)\// }, (a) => ({ path: path.join(ROOT, a.path.startsWith('/host/') ? 'public' : '', a.path.split('?')[0]) })); b.onResolve({ filter: /\?/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.split('?')[0]) })); } }] });
  // texturas de canvas (glowTexture etc.) rodam na importacao e na montagem: stub de canvas que aceita qualquer chamada
  const anyCtx = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : anyCtx), set: () => true, apply: () => anyCtx, construct: () => anyCtx });
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => anyCtx, addEventListener() {} }) };
  const mod = await import(pathToFileURL(out));
  const Fleet = Object.values(mod).find((v) => v?.prototype?.syncHulks);
  const THREE = await import('three');
  const self = Object.assign(Object.create(Fleet.prototype), { hulkLots: new Map(), hulkPose: new THREE.Object3D(), hulkColor: new THREE.Color(), hulkMat: new THREE.MeshBasicMaterial(), root: new THREE.Group() });
  self.syncHulks({ hulks: [{ x: 0, y: 0, z: 0, q: [0, 0, 0, 1], state: 'wreck', color: 0, body: 'nao-estava-na-frota' }] });
  assert.equal([...self.hulkLots.values()][0].count, 1);
});
