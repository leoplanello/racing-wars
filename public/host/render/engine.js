// Motor 3D carregado sob demanda (mantem Three.js e os modulos de render fora do carregamento inicial da landing page).
import { createScene } from './scene.js';
import { buildWorld } from './world.js';
import { buildMapWorld, preloadMapAssets } from './mapworld.js';
import { Actors } from './cars.js';
import { FX } from './fx.js';
import { Debris } from './debris.js';
import { DebugTools } from '../debug.js';
import { DebugEditor } from '../debug-editor.js';

export function createEngine(canvas, quality, editorOpts) {
  const sc = createScene(canvas, quality);
  const fx = new FX(sc.scene);
  const actors = new Actors(sc.scene, { shadows: sc.shadows });
  const debris = new Debris(sc.scene);
  const scrap = new Debris(sc.scene, true);
  const dbg = new DebugTools(sc);
  const editor = new DebugEditor({ dbg, sc, ...editorOpts });
  dbg.onEditor = () => editor.toggle();
  dbg.onSelectMode = () => editor.toggleSelect();
  return { sc, fx, actors, debris, scrap, dbg, editor, buildWorld, buildMapWorld, preloadMapAssets };
}
