// node tools/cam-check.js [pistas,...] [segundos] -- o que a TV mostra de TODOS os carros da corrida (sem navegador), so com bots.
// Uma linha por pista e numero de carros (2, 3 e 6), em processos paralelos:
//  fora    % de (quadro x carro) fora da tela, dos carros com que a camera conta (camera.frameSet)
//  acao    % dos quadros com algo para destruir a frente em que ele esta na tela; rota: % em que a pista 50 u a frente do lider aparece
//  us      custo medio de computeTarget por passo (microssegundos)
// DOWN=1 derruba logo as estruturas com desvio (a rota passa a ser o desvio). N=2,6,12 escolhe o numero de carros.
//  ultimo  altura do ultimo desses na tela (-1 = base): percentis 5 / 50 / 95
//  frente  altura do lider na tela: 50 / 95
//  tam     comprimento do carro na tela (% da altura): mediana / percentil 1
//  tapado  % de (quadro x carro) com arvore, casa ou objeto alto na frente
//  curva   giro da camera ja feito, 1 s antes do lider entrar em curva fechada (% do giro da curva, mediana)
//  tranco, giro   maior mudanca de velocidade (u/quadro^2) e maior giro (graus/s) da camera
//  corte   carros cortados por minuto; H e incl. = faixa usada (percentis 5-95)
import { spawn } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { buildTrack } from '../sim/track.js';
import { V1 } from '../sim/tracks/v1.js';
import { Game } from '../sim/game.js';
import { makeBrain, think } from '../sim/ai.js';
import { makeRng } from '../sim/rng.js';
import { CAMERA } from '../sim/camera.js';

const FILE = { test: 'testcircuit' };
export const ALL = ['test', 'mountain', 'farm', 'ice', 'water', 'desert', 'lab', 'rio', 'europa', ...Object.keys(V1)];
const q = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN);
const T = (f) => Math.tan((f * Math.PI) / 360);

export async function check(id, n, secs, seed = 2) {
  const def = V1[id] || (await import(`../sim/tracks/${FILE[id] || id}.js`)).default;
  const track = buildTrack(def), L = track.length;
  const g = new Game(Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, color: i, isBot: true })), { track, cup: 'super', seed, mode: 'survival', aspect: 16 / 9 });
  const rng = makeRng(seed + 1), br = new Map(g.cars.map((c) => [c.id, makeBrain(rng, 0.5 + rng() * 0.5)]));
  const cam = g.camera, o = { nx: 0, ny: 0, d: 0 }, dt = 1 / 60;
  const r = { poiN: 0, poi: 0, roN: 0, ro: 0, us: 0, usN: 0, detN: 0, det: 0, n: 0, out: 0, occ: 0, occN: 0, last: [], lead: [], size: [], turn: [], acc: 0, spin: 0, cut: 0, H: [], P: [] };
  let snapped = true, pv = null, p = null, hist = [], t = 0, pend = [], cool = 0;
  const s0 = cam.snap.bind(cam); cam.snap = () => { snapped = true; s0(); };
  const ct = cam.computeTarget.bind(cam);
  cam.computeTarget = (...a) => { const t0 = performance.now(); ct(...a); r.us += performance.now() - t0; r.usN++; };
  const seen = (x, y, z) => { cam.projectView(x, y, z, o); return o.d > 0.1 && Math.abs(o.nx) <= 1 && Math.abs(o.ny) <= 1; };
  if (process.env.DOWN) for (const s of g.big.sites) if (s.br) { s.state = 'down'; g.big._obs = g.big._obs.filter((o) => !s.gate?.includes(o)); for (const q of s.rubble) { q.active = true; g.big._obs.push(q); } }
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  for (; t < secs && g.state !== 'MATCH_END'; t += dt) {
    for (const c of g.cars) if (c.alive && c.near) { const b = think(br.get(c.id), c, g, dt); g.setInput(c.id, b.steer, b.fire, b.rev); }
    g.update(dt);
    for (const e of g.drainEvents()) if (e.type === 'dead' && e.cause === 'cut') r.cut++;
    if (g.state !== 'RACING') { pv = p = null; hist = []; pend = []; snapped = false; continue; }
    const on = g.cars.filter((c) => c.alive && c.state !== 'falling' && !(c.offT > 0) && !(g.onShortcut ? g.onShortcut(c) : g.onBranch(c))).sort((a, b) => b.progress - a.progress);
    if (!on.length) { pv = p = null; continue; }
    const lead = on[0], set = on.filter((c) => cam.frameSet?.has(c));
    if (!set.length) continue;
    if (cam.poi && !cam.poiSoft) { r.poiN++; if (seen(cam.poi.x, cam.poi.y || 0, cam.poi.z)) r.poi++; }
    { const q = cam.route ? cam.route(track, lead.progress + 50) : track.pointAt(lead.progress + 50); r.roN++; if (seen(q.x, track.elevAt(lead.progress + 50), q.z)) r.ro++; }
    for (const c of on) if (g.onBranch(c)) { r.detN++; if (seen(c.x, (c.y || 0) + 0.6, c.z)) r.det++; }
    for (const c of set) {
      cam.projectView(c.x, (c.y || 0) + 0.6, c.z, o);
      const out = o.d <= 0.1 || Math.abs(o.nx) > 1 || Math.abs(o.ny) > 1;
      r.n++; if (out) r.out++;
      else r.size.push((3.3 / o.d / (2 * T(cam.rfov))) * 100);
      if (c === set.at(-1)) r.last.push(o.d > 0.1 ? o.ny : -9);
      if (c === lead) r.lead.push(o.d > 0.1 ? o.ny : 9);
      if (((t * 60) | 0) % 6 === 0) { r.occN++; if (blocked(track, cam, c)) r.occ++; }
    }
    r.H.push(cam.vy - cam.ay); r.P.push((cam.rpitch * 180) / Math.PI);
    // antecipacao: rumo da pista 1 s antes da curva contra 1,5 s depois
    hist.push(cam.ryaw); if (hist.length > 300) hist.shift();
    const a = track.pointAt(lead.progress - 5), b = track.pointAt(lead.progress + 35);
    const bend = wrap(Math.atan2(b.tz, b.tx) - Math.atan2(a.tz, a.tx));
    cool -= dt;
    if (Math.abs(bend) > 0.7 && cool <= 0 && hist.length > 60) { cool = 4; r.turn.push((wrap(cam.ryaw - Math.atan2(a.tz, a.tx)) / bend) * 100); }
    const v = p && { x: cam.vx - p.x, y: cam.vy - p.y, z: cam.vz - p.z };
    if (v && pv && !snapped && !cam.glide) r.acc = Math.max(r.acc, Math.hypot(v.x - pv.x, v.y - pv.y, v.z - pv.z));
    if (p && !snapped && !cam.glide) r.spin = Math.max(r.spin, Math.abs(wrap(cam.ryaw - p.yaw)) * 60 * 57.3);
    pv = snapped ? null : v; p = { x: cam.vx, y: cam.vy, z: cam.vz, yaw: cam.ryaw }; snapped = false;
  }
  for (const k of ['last', 'lead', 'size', 'turn', 'H', 'P']) r[k].sort((x, y) => x - y);
  const f = (x, d = 2) => x.toFixed(d);
  return `${id.padEnd(12)}${n} fora ${f((100 * r.out) / r.n)}%  ultimo ${f(q(r.last, 0.05))}/${f(q(r.last, 0.5))}/${f(q(r.last, 0.95))}  frente ${f(q(r.lead, 0.5))}/${f(q(r.lead, 0.95))}  acao ${f((100 * r.poi) / r.poiN, 0)}% rota ${f((100 * r.ro) / r.roN, 0)}%${r.detN ? ` desvio ${f((100 * r.det) / r.detN, 0)}% (${r.detN})` : ''}  ${f((1000 * r.us) / r.usN, 0)}us  tam ${f(q(r.size, 0.5), 1)}/${f(q(r.size, 0.01), 1)}%  tapado ${f((100 * r.occ) / r.occN, 1)}%  curva ${f(q(r.turn, 0.5), 0)}%  tranco ${f(r.acc)} giro ${f(r.spin, 0)}  corte ${f((r.cut / t) * 60, 1)}/min  H ${f(q(r.H, 0.05), 0)}-${f(q(r.H, 0.95), 0)} incl ${f(q(r.P, 0.05), 0)}-${f(q(r.P, 0.95), 0)}  ${f(t, 0)}s`;
}

/** Objeto alto do cenario entre a camera de render e o carro? Copa de arvore conta mais larga que o tronco. */
const buf = [];
function blocked(track, cam, c) {
  const sc = track.scenery; if (!sc?.query) return false;
  const y1 = (c.y || 0) + 1.2, len = Math.hypot(cam.vx - c.x, cam.vz - c.z), N = Math.max(4, Math.ceil(len / 4));
  for (let i = 1; i < N; i++) {
    const f = i / N, x = c.x + (cam.vx - c.x) * f, z = c.z + (cam.vz - c.z) * f, y = y1 + (cam.vy - y1) * f;
    if (y > 24) break;
    for (const k of sc.query(x, z, 8, buf)) if (!k.dead && (k.y0 ?? 0) + (k.top ?? 0) > y && (k.top ?? 0) < 90 && Math.hypot(k.x - x, k.z - z) < (k.kind === 'tree' ? k.r * 2.4 : k.r)) return true;
  }
  return false;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.env.ONE) { const [id, n, s] = process.env.ONE.split(','); console.log(await check(id, +n, +s)); }
  else {
    const ids = !process.argv[2] || process.argv[2] === 'all' ? ALL : process.argv[2].split(','), secs = process.argv[3] || 60;
    const jobs = ids.flatMap((id) => (process.env.N || '2,3,6').split(',').map(Number).map((n) => [id, n, secs].join(','))), out = [];
    const run = async () => { for (let i; (i = out.length) < jobs.length;) { out.push(''); out[i] = await new Promise((ok) => { let s = ''; const p = spawn(process.execPath, [process.argv[1]], { env: { ...process.env, ONE: jobs[i] } }); p.stdout.on('data', (d) => (s += d)); p.stderr.on('data', (d) => (s += d)); p.on('close', () => ok(s.trim())); }); } };
    await Promise.all(Array.from({ length: Math.min(6, Math.max(2, os.cpus().length >> 1)) }, run));
    console.log(out.join('\n'));
  }
}
