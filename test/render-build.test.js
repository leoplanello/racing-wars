import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// O render importa '/sim/...' e '/shared/...' como no navegador, e usa document/window/Image.
// O teste roda em processo proprio (node --test), entao os globais e o hook nao vazam para outros testes.
const root = new URL('../', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`
const root = ${JSON.stringify(root)};
export async function resolve(spec, ctx, next) {
  if (spec.startsWith('/sim/') || spec.startsWith('/shared/')) return { url: root + spec.slice(1), shortCircuit: true };
  if (spec.startsWith('/')) return { url: root + 'public' + spec, shortCircuit: true };
  return next(spec, ctx);
}`));

const ctx2d = new Proxy(function () {}, {
  get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : typeof k === 'string' ? (t[k] ?? (() => ctx2d)) : undefined),
  set: () => true,
  apply: () => ctx2d,
});
const canvas = () => ({ width: 256, height: 256, style: {}, getContext: () => ctx2d, toDataURL: () => '', addEventListener() {}, removeEventListener() {} });
globalThis.document = {
  createElement: (t) => (t === 'canvas' ? canvas() : { style: {}, appendChild() {}, addEventListener() {}, getContext: () => ctx2d }),
  body: { appendChild() {}, style: {} },
  documentElement: { style: {}, classList: { add() {}, remove() {}, toggle() {} } },
  addEventListener() {}, removeEventListener() {}, getElementById: () => null, querySelector: () => null,
};
globalThis.window = globalThis;
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node', maxTouchPoints: 0, hardwareConcurrency: 4 }, configurable: true });
globalThis.location = { search: '', href: 'http://localhost/', hash: '' };
globalThis.requestAnimationFrame = () => 0;
globalThis.devicePixelRatio = 1;
globalThis.innerWidth = 1280; globalThis.innerHeight = 720;
globalThis.Image = class { set src(v) { this._s = v; setTimeout(() => this.onload?.(), 0); } };

const TRACKS = ['testcircuit', 'mountain', 'farm', 'ice', 'water', 'rio', 'europa', 'fazenda', 'lab', 'desert'];
const cases = TRACKS.map((id) => [id, async () => (await import(root + `sim/tracks/${id}.js`)).default]);
const v1 = Object.keys((await import(root + 'sim/tracks/v1.js')).V1);
for (const id of v1) cases.push([id, async () => (await import(root + 'sim/tracks/v1.js')).V1[id]]);

for (const [label, load] of cases) {
  test(`render monta e anda com as acoes grandes: ${label}`, async () => {
    const { buildTrack } = await import(root + 'sim/track.js');
    const { Game } = await import(root + 'sim/game.js');
    const { buildWorld } = await import(root + 'public/host/render/world.js');
    const track = buildTrack(await load());
    const game = new Game([{ id: 0, name: 'P', color: 0, isBot: true }], { track, cup: 'war', seed: 3 });
    const world = buildWorld(track, 'high', {});
    const sites = game.big?.sites || [];
    for (const s of sites) if (s.state === 'ready') game.big.arm(s, game, -1); // dispara todas de uma vez
    for (let i = 0; i < 360; i++) { // 12 s de corrida a 30 quadros por segundo
      game.update(1 / 30);
      world.update(i / 30, game.cars);
      world.setBigDown(game.big.sites.filter((s) => s.state === 'down').map((s) => s.i));
    }
    for (const s of sites) assert.notEqual(s.state, 'ready', `acao ${s.i} nao foi acionada`);
  });
}
