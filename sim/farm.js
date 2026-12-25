// Lavouras do Farm Jump: retangulos determinísticos (mesma semente na simulacao e no render) nas areas abertas perto da
// estrada. A simulacao so usa para manter arvores e pedras fora delas; o render (public/host/render/farm.js) planta.
import { makeRng } from './rng.js';
import { onStreet } from './streetkit.js';

const CROPS = [['corn', 0.3], ['wheat', 0.28], ['sunflower', 0.14], ['plowed', 0.12], ['pasture', 0.16]];

/** (x, z) dentro do milharal que a estrada atravessa (`def.farm.cornfield`: {from, to, width})? */
export const inCornfield = (track, x, z) => inBand(track, track.def.farm?.cornfield, x, z);
/** (x, z) numa das outras lavouras que a corrida invade (`def.farm.bands`: flores e girassois)? Devolve a faixa. */
export const cropBand = (track, x, z) => (track.def.farm?.bands || []).find((b) => inBand(track, b, x, z));
function inBand(track, c, x, z) {
  if (!c) return false;
  const a = Math.floor(c.from * track.N), b = Math.ceil(c.to * track.N);
  for (let i = a; i <= b; i += 3) if (Math.hypot(x - track.X[i], z - track.Z[i]) < c.width) return true;
  return false;
}

// quanto cada lavoura esconde o carro (milho e girassol sao mais altos que ele; trigo cobre parte)
const TALL = { corn: 1, sunflower: 0.7, wheat: 0.5 };
/** Quanto a vegetacao em (x, z) esconde um carro: 0 (aberto) a 1 (milharal). Usa o milharal da pista e as lavouras ja geradas. */
export function tallCover(track, x, z) {
  if (!track.def?.farm) return 0;
  if (inCornfield(track, x, z)) return 1;
  const band = cropBand(track, x, z);
  if (band) return band.tall || 0;
  for (const f of track.fields || []) {
    const k = TALL[f.crop];
    if (k && Math.abs(x - f.x) < f.w / 2 && Math.abs(z - f.z) < f.d / 2) return k;
  }
  return 0;
}

/** dist(x, z): distancia ate a linha central (Infinity longe dela). Retorna [{x, z, w, d, crop}]. */
export function farmFields(track, dist) {
  const T = track.terrain;
  if (!T) return [];
  const rng = makeRng(7);
  const { N, X, Z, HW } = track;
  let edge = 0;
  for (let i = 0; i < N; i++) edge = Math.max(edge, HW[i] + track.verge);
  const L = track.length;
  // estruturas do terreiro (celeiro, silos...): as lavouras ficam a 30 u delas
  const yard = (track.def.objects || []).filter((o) => o.at && o.type !== 'hay' && typeof o.at[1] === 'number').map((o) => {
    const p = track.pointAt(o.at[0] * L);
    return [p.x + p.nx * o.at[1], p.z + p.nz * o.at[1]];
  });
  for (const o of track.def.decor || []) yard.push([o.x, o.z]); // 2.0: galpoes e casebres da beira da estrada
  const near = (x, z) => { let m = Infinity; for (let i = 0; i < N; i += 16) m = Math.min(m, Math.hypot(x - X[i], z - Z[i])); return m; };
  const fixed = (track.def.farm?.fields || []).map((f) => ({ ...f })); // 2.0: lavouras declaradas (miolo e volta das invasoes)
  if (track.def.farm?.only) return fixed; // Fazenda: planta propria, nada sorteado
  const ok = (cx, cz, w, d) => {
    if (near(cx, cz) > 640) return false; // so perto da estrada (o resto e pasto sob a nevoa)
    for (const f of fixed) if (Math.abs(f.x - cx) < (f.w + w) / 2 + 9 && Math.abs(f.z - cz) < (f.d + d) / 2 + 9) return false;
    for (const [yx, yz] of yard) if (Math.abs(yx - cx) < w / 2 + 30 && Math.abs(yz - cz) < d / 2 + 30) return false;
    for (let a = 0; a <= 6; a++) for (let b = 0; b <= 5; b++) {
      const x = cx - w / 2 - 4 + ((w + 8) * a) / 6, z = cz - d / 2 - 4 + ((d + 8) * b) / 5;
      if (dist(x, z) < edge + 14 || inCornfield(track, x, z) || (track.def.streets && onStreet(track, x, z, 22))) return false; // faixa de capim, arvores e cerca entre a rua e a lavoura
      const h = T.heightAt(x, z);
      if (h < -0.15 || h > 6.5) return false;
      if (Math.hypot(T.heightAt(x + 6, z) - T.heightAt(x - 6, z), T.heightAt(x, z + 6) - T.heightAt(x, z - 6)) / 12 > 0.22) return false;
    }
    return true;
  };
  const pick = () => { let r = rng(); for (const [c, p] of CROPS) { if ((r -= p) < 0) return c; } return 'pasture'; };
  const out = [...fixed];
  const [x0, z0, x1, z1] = T.box;
  const TW = 132, TD = 96, GAP = 9;
  for (let z = z0 + 60; z + TD < z1 - 60; z += TD + GAP) {
    const shift = rng() * TW; // fileiras desencontradas
    for (let x = x0 + 60 - shift; x + TW < x1 - 60; x += TW + GAP) {
      const parts = rng() < 0.4 ? [[x, TW / 2 - GAP / 2], [x + TW / 2 + GAP / 2, TW / 2 - GAP / 2]] : [[x, TW]];
      for (const [px, w] of parts) {
        const cx = px + w / 2, cz = z + TD / 2;
        const crop = pick();
        if (px >= x0 + 20 && ok(cx, cz, w, TD)) out.push({ x: cx, z: cz, w, d: TD, crop });
      }
    }
  }
  return out;
}

/**
 * Plantio de flores (1.0.0): canteiro QUADRADO e cercado que a estrada atravessa (os carros arrebentam a cerca e
 * invadem as fileiras). Um quadrado por zona de `living.flowerFarm`, centrado no meio da zona e alinhado com a estrada
 * ali. Mesma conta na simulacao (cerca e exclusao de arvores) e no render (terra molhada e fileiras).
 */
export function flowerSquares(track) {
  if (track._flowerSq) return track._flowerSq;
  const L = track.length, out = [];
  for (const z of track.def.living?.flowerFarm || []) {
    const pt = track.pointAt(((z.from + z.to) / 2) * L);
    const half = z.half ?? Math.min(50, ((z.to - z.from) * L) / 2);
    out.push({ cx: pt.x, cz: pt.z, ux: pt.tx, uz: pt.tz, vx: pt.nx, vz: pt.nz, half, yaw: Math.atan2(pt.tz, pt.tx) });
  }
  return (track._flowerSq = out);
}

/** (x, z) dentro de algum canteiro de flores (com folga `m`)? */
export function inFlowerSquare(track, x, z, m = 0) {
  for (const q of flowerSquares(track)) {
    const dx = x - q.cx, dz = z - q.cz;
    if (Math.abs(dx * q.ux + dz * q.uz) < q.half + m && Math.abs(dx * q.vx + dz * q.vz) < q.half + m) return true;
  }
  return false;
}
