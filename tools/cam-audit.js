// node tools/cam-audit.js [pistas,...] [segundos] -- auditoria da camera da TV sem navegador: partida so com bots em cada pista,
// mede quadro a quadro (60 Hz) o que a camera de RENDER (vx,vy,vz) mostra e imprime uma linha por pista:
//  fora     quadros com o lider fora da tela (|nx|>1, ny>1, ny<-1 ou atras), em %; offT = desses, quantos com o lider fora da pista
//  tam      tamanho do lider na tela (comprimento do carro / altura da tela, %): mediana e percentil 1
//  ar       quadros com o lider no ar; nyAr = maior ny do lider no ar
//  tranco   maior mudanca de velocidade da camera entre dois quadros (u/quadro^2; ~0,8 u/quadro e andar a 48 u/s) e quando
//  giro     maior giro em um quadro (graus) e quando
//  chao     menor folga da camera sobre o chao (estrada ou relevo) sob ela
//  H, pitch faixa da altura e da inclinacao
//  corte    carros cortados; catchup medio de quem nao lidera; fim = quando a partida acabou
// Variaveis: MODE (survival|race, padrao survival), BOTS (6), SEED (2). Snaps de verdade (camera.snap) nao contam como tranco.
import { buildTrack } from '../sim/track.js';
import tc from '../sim/tracks/testcircuit.js';
import mountain from '../sim/tracks/mountain.js';
import ice from '../sim/tracks/ice.js';
import farm from '../sim/tracks/farm.js';
import water from '../sim/tracks/water.js';
import desert from '../sim/tracks/desert.js';
import rio from '../sim/tracks/rio.js';
import europa from '../sim/tracks/europa.js';
import lab from '../sim/tracks/lab.js';
import { Game } from '../sim/game.js';
import { makeBrain, think } from '../sim/ai.js';
import { makeRng } from '../sim/rng.js';
import { CAMERA } from '../sim/camera.js';

if (process.env.CAM) Object.assign(CAMERA, Object.fromEntries(Object.entries(JSON.parse(process.env.CAM)).map(([k, v]) => [k, /pitch/.test(k) ? (v * Math.PI) / 180 : v]))); // CAM='{"hMin":11,"pitchMax":40}' (graus)

export const DEFS = { test: tc, mountain, ice, farm, water, desert, lab, rio, europa };

export function audit(name, secs = 180, opts = {}) {
  const track = buildTrack(DEFS[name]);
  const n = opts.bots ?? 6;
  const g = new Game(Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track, cup: 'fast', seed: opts.seed ?? 2, mode: opts.mode || 'survival', aspect: 16 / 9 });
  const rng = makeRng(opts.seed ?? 3);
  const br = new Map(g.cars.map((c) => [c.id, makeBrain(rng, 0.6 + rng() * 0.4)]));
  const cam = g.camera, o = { nx: 0, ny: 0, d: 0 };
  let snapped = true;
  const snap0 = cam.snap.bind(cam);
  cam.snap = () => { snapped = true; snap0(); };
  const dt = 1 / 60;
  const r = { frames: 0, out: 0, outOff: 0, air: 0, nyAir: -9, sizes: [], acc: 0, accAt: '', turn: 0, turnAt: '', clear: 99, clearAt: '', hMin: 99, hMax: 0, pMin: 99, pMax: 0, cut: 0, cu: 0, cuN: 0, outAt: [], finishT: -1 };
  let pv = null, px = 0, py = 0, pz = 0, pyaw = 0;
  for (let t = 0; t < secs && g.state !== 'MATCH_END'; t += dt) {
    for (const c of g.cars) if (c.alive && c.near) { const b = think(br.get(c.id), c, g, dt); g.setInput(c.id, b.steer, b.fire, b.rev); }
    g.update(dt);
    for (const e of g.drainEvents()) {
      if (e.type === 'dead' && e.cause === 'cut') r.cut++;
      if (e.type === 'matchEnd' && r.finishT < 0) r.finishT = t;
    }
    if (g.state === 'MATCH_END') break;
    r.frames++;
    const tag = t.toFixed(1) + g.state[0];
    const lid = g.leaderId(), L = g.cars.find((c) => c.id === lid);
    if (g.state !== 'COUNTDOWN') for (const c of g.cars) if (c.alive && c.id !== lid) { r.cu += c.catchup; r.cuN++; }
    if (L && g.state !== 'COUNTDOWN') {
      cam.projectView(L.x, (L.y || 0) + CAMERA.carY, L.z, o);
      const out = o.d <= 0.1 || Math.abs(o.nx) > 1 || o.ny > 1 || o.ny < -1;
      const air = L.air || (L.y || 0) - cam.groundOf(L, track) > 1.5;
      if (out) { r.out++; if (L.offT > 0) r.outOff++; else if (r.outAt.length < 6) r.outAt.push(tag + (air ? '/ar' : '')); }
      if (air) { r.air++; if (o.d > 0.1) r.nyAir = Math.max(r.nyAir, o.ny); }
      if (o.d > 0.1) r.sizes.push((3.3 / o.d / (2 * Math.tan((cam.fov * Math.PI) / 360))) * 100);
    }
    const cl = cam.vy - cam.floorAt(cam.vx, cam.vz, cam.vy); // chao/relevo sob a camera (viaduto por cima nao conta)
    if (cl < r.clear) { r.clear = cl; r.clearAt = tag; }
    r.hMin = Math.min(r.hMin, cam.H); r.hMax = Math.max(r.hMax, cam.H);
    r.pMin = Math.min(r.pMin, cam.pitch); r.pMax = Math.max(r.pMax, cam.pitch);
    const v = { x: cam.vx - px, y: cam.vy - py, z: cam.vz - pz };
    if (pv && !snapped) {
      const a = Math.hypot(v.x - pv.x, v.y - pv.y, v.z - pv.z);
      if (a > r.acc) { r.acc = a; r.accAt = tag; }
      const tu = Math.abs(Math.atan2(Math.sin(cam.ryaw - pyaw), Math.cos(cam.ryaw - pyaw))) * 180 / Math.PI;
      if (tu > r.turn) { r.turn = tu; r.turnAt = tag; }
    }
    pv = snapped ? null : v;
    snapped = false;
    px = cam.vx; py = cam.vy; pz = cam.vz; pyaw = cam.ryaw;
  }
  r.sizes.sort((a, b) => a - b);
  r.sizeMed = r.sizes[r.sizes.length >> 1] || 0;
  r.sizeMin = r.sizes[Math.floor(r.sizes.length * 0.01)] || 0;
  delete r.sizes;
  r.catchup = r.cuN ? r.cu / r.cuN : 0;
  return r;
}

export function line(nm, r) {
  const pct = (a, b) => (b ? ((100 * a) / b).toFixed(2) : '0') + '%';
  return `${nm.padEnd(9)} fora ${pct(r.out - r.outOff, r.frames)} (+offT ${r.outOff}) [${r.outAt.join(' ')}] tam ${r.sizeMed.toFixed(1)}/${r.sizeMin.toFixed(1)}% ar ${pct(r.air, r.frames)} nyAr ${r.nyAir.toFixed(2)} tranco ${r.acc.toFixed(2)}@${r.accAt} giro ${r.turn.toFixed(2)}°@${r.turnAt} chao ${r.clear.toFixed(1)}@${r.clearAt} H ${r.hMin.toFixed(1)}-${r.hMax.toFixed(1)} pitch ${(r.pMin * 57.3).toFixed(1)}-${(r.pMax * 57.3).toFixed(1)} corte ${r.cut} catchup ${r.catchup.toFixed(3)} fim ${r.finishT.toFixed(0)}s`;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').slice(-2).join('/'));
if (isMain) {
  const names = (process.argv[2] || Object.keys(DEFS).join(',')).split(',');
  const secs = Number(process.argv[3]) || 180;
  for (const nm of names) {
    const r = audit(nm, secs, { mode: process.env.MODE, bots: process.env.BOTS ? +process.env.BOTS : undefined, seed: process.env.SEED ? +process.env.SEED : undefined });
    console.log(line(nm, r));
  }
}
