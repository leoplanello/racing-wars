// Coisas que andam o tempo todo pelo mapa: manada de cavalos, trem, pinguins, bolas de neve, cães de trenó.
// A posição de cada uma sai só do tempo de jogo, então elas já estão em movimento quando o pelotão chega e nunca
// surgem do nada. Batem nos carros: tranco (`jolt`), enterra (`bury`) ou nada (`none`). Ninguém morre por elas.
//
// def.movers: [{
//   kind: 'horse' | 'train' | 'penguin' | 'snowball' | 'sled' | ...  (o render escolhe o modelo pelo `kind`)
//   path: [[fração, d], ...]      laço fechado em coordenadas da pista (d = deslocamento lateral, + = direita)
//   world: [[x, z], ...]          ou laço fechado em coordenadas do mundo (trilhos do trem)
//   count, spacing (u entre unidades ao longo do caminho), spread (u de espalhamento lateral, manada)
//   speed (u/s), r (raio de colisão), effect, kick (força do tranco), slow (fração da velocidade que sobra)
//   pingPong: true -> vai e volta no caminho aberto em vez de dar a volta
//   open: true, gap: u -> caminho aberto (de um tunel a outro): quem passa do fim fica escondido por `gap` u e volta no inicio
//   smoothY: u -> media movel da altura do chao (leito de trilho sem acompanhar cada duna)
// }]
import { makeRng } from './rng.js';

const STEP = 2; // u entre amostras do caminho

function catmull(pts, stepLen, open = false) {
  const out = [];
  const n = pts.length;
  const at = (i) => open ? pts[Math.max(0, Math.min(n - 1, i))] : pts[(i + n) % n];
  for (let i = 0; i < (open ? n - 1 : n); i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const seg = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / stepLen));
    for (let k = 0; k < seg; k++) {
      const t = k / seg, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  if (open) out.push(pts[n - 1].slice());
  return out;
}

/** Altura do chão em (x,z): tabuleiro da pista quando está sobre ela, senão o relevo. */
export function groundY(track, x, z, near) {
  track.nearest(x, z, -1, near);
  const onRoad = Math.abs(near.d) <= track.HW[near.idx] + track.verge + 0.5;
  const tY = track.terrain ? track.terrain.heightAt(x, z) : 0;
  return onRoad ? Math.max(track.elevAt(near.s), tY) : tY;
}

export function buildMovers(track, seed = 1) {
  const L = track.length;
  const rng = makeRng(((seed >>> 0) ^ 0x3a7f91c5) >>> 0);
  const near = {};
  return (track.def.movers || []).map((m, id) => {
    const ctrl = m.world || m.path.map(([f, d]) => {
      const p = track.pointAt((((f % 1) + 1) % 1) * L);
      return [p.x + p.nx * d, p.z + p.nz * d];
    });
    const xz = catmull(ctrl, STEP, !!m.open);
    const n = xz.length;
    const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), S = new Float32Array(n + 1);
    for (let i = 0; i < n; i++) {
      X[i] = xz[i][0]; Z[i] = xz[i][1];
      Y[i] = m.flat !== undefined ? m.flat : groundY(track, X[i], Z[i], near);
      if (i) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
    }
    if (m.smoothY) { // leito suave: media movel da altura
      const w = Math.max(1, Math.round(m.smoothY / STEP)), src = Y.slice();
      for (let i = 0; i < n; i++) { let a = 0, c = 0; for (let k = -w; k <= w; k++) { const j = m.open ? i + k : (i + k + n) % n; if (j < 0 || j >= n) continue; a += src[j]; c++; } Y[i] = a / c; }
    }
    S[n] = m.open ? S[n - 1] : S[n - 1] + Math.hypot(X[0] - X[n - 1], Z[0] - Z[n - 1]);
    const count = m.count ?? 1;
    const units = Array.from({ length: count }, (_, i) => ({
      i, along: -i * (m.spacing ?? 4) - (m.spread ? rng() * (m.spacing ?? 4) : 0),
      lat: m.spread ? (rng() - 0.5) * 2 * m.spread : 0,
      bob: rng() * 6.28, size: 0.85 + rng() * 0.35, tint: Math.floor(rng() * 1000),
      x: 0, y: 0, z: 0, h: 0, dx: 1, dz: 0,
    }));
    return {
      id, kind: m.kind, effect: m.effect ?? 'jolt', r: m.r ?? 1.6, kick: m.kick ?? 12, slow: m.slow ?? 0.5,
      speed: m.speed ?? 12, pingPong: !!m.pingPong, open: !!m.open, gap: m.open ? (m.gap ?? 0) : 0, phase: (m.phase ?? 0) * S[n], len: S[n],
      X, Y, Z, S, n, units, cross: [],
    };
  });
}

/** Amostra o caminho na distância `u` (já reduzida a [0, len)). */
function sample(g, u, out) {
  const { S, n } = g;
  let lo = 0, hi = n;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (S[mid] <= u) lo = mid; else hi = mid; }
  const j = (lo + 1) % n, seg = (S[lo + 1] - S[lo]) || 1, t = (u - S[lo]) / seg;
  const dx = g.X[j] - g.X[lo], dz = g.Z[j] - g.Z[lo], l = Math.hypot(dx, dz) || 1;
  out.x = g.X[lo] + dx * t; out.z = g.Z[lo] + dz * t; out.y = g.Y[lo] + (g.Y[j] - g.Y[lo]) * t;
  out.dx = dx / l; out.dz = dz / l;
  return out;
}

/** Posiciona tudo para o tempo `time` e aplica o efeito em quem foi atingido. */
export function updateMovers(movers, time, game) {
  const tmp = {};
  for (const g of movers) {
    for (const u of g.units) {
      let a = g.phase + time * g.speed + u.along, dir = 1;
      if (g.pingPong) {
        const per = 2 * g.len, q = ((a % per) + per) % per;
        if (q > g.len) { a = per - q; dir = -1; } else a = q;
      } else if (g.open) {
        const per = g.len + g.gap;
        a = ((a % per) + per) % per;
        u.hidden = a >= g.len; // dentro do tunel
        if (u.hidden) a = g.len - 0.001;
      } else a = ((a % g.len) + g.len) % g.len;
      sample(g, Math.min(a, g.len - 0.001), tmp);
      u.dx = tmp.dx * dir; u.dz = tmp.dz * dir;
      u.x = tmp.x - u.dz * u.lat; u.z = tmp.z + u.dx * u.lat; u.y = tmp.y;
      u.h = Math.atan2(u.dz, u.dx);
    }
    if (!game || game.state !== 'RACING' || g.effect === 'none') continue;
    for (const c of game.cars) {
      if (!c.alive || c.state !== 'run' || c.god || c.shield > 0) continue;
      if (c.moverHitT > time) continue;
      for (const u of g.units) {
        if (u.hidden || Math.abs(c.y - u.y) > 3.2) continue;
        const dx = c.x - u.x, dz = c.z - u.z, rr = g.r * u.size + 1.2;
        if (dx * dx + dz * dz > rr * rr) continue;
        hit(g, u, c, game, time);
        break;
      }
    }
  }
}

function hit(g, u, c, game, time) {
  c.moverHitT = time + 1.2;
  // empurra para o lado em que a coisa anda (e um pouco para fora dela) e corta parte da velocidade
  const dl = Math.hypot(c.x - u.x, c.z - u.z) || 1;
  const px = u.dx * 0.7 + ((c.x - u.x) / dl) * 0.5, pz = u.dz * 0.7 + ((c.z - u.z) / dl) * 0.5;
  c.vx = c.vx * g.slow + px * g.kick; c.vz = c.vz * g.slow + pz * g.kick;
  c.w += (Math.sign(u.dx * (c.z - u.z) - u.dz * (c.x - u.x)) || 1) * 2.2;
  c.destab = Math.max(c.destab || 0, 0.6);
  if (g.effect === 'bury') c.buried = Math.max(c.buried || 0, 2.2);
  game.events.push({ type: 'moverHit', kind: g.kind, x: c.x, z: c.z, car: c.id });
}
