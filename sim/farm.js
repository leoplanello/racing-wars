// Lavouras do Farm Jump: retangulos determinísticos (mesma semente na simulacao e no render) nas areas abertas perto da
// estrada. A simulacao so usa para manter arvores e pedras fora delas; o render (public/host/render/farm.js) planta.
import { makeRng } from './rng.js';

const CROPS = [['corn', 0.3], ['wheat', 0.28], ['sunflower', 0.14], ['plowed', 0.12], ['pasture', 0.16]];

/** (x, z) dentro do milharal que a estrada atravessa (`def.farm.cornfield`: {from, to, width})? */
export function inCornfield(track, x, z) {
  const c = track.def.farm?.cornfield;
  if (!c) return false;
  const a = Math.floor(c.from * track.N), b = Math.ceil(c.to * track.N);
  for (let i = a; i <= b; i += 3) if (Math.hypot(x - track.X[i], z - track.Z[i]) < c.width) return true;
  return false;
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
  const near = (x, z) => { let m = Infinity; for (let i = 0; i < N; i += 16) m = Math.min(m, Math.hypot(x - X[i], z - Z[i])); return m; };
  const ok = (cx, cz, w, d) => {
    if (near(cx, cz) > 640) return false; // so perto da estrada (o resto e pasto sob a nevoa)
    for (const [yx, yz] of yard) if (Math.abs(yx - cx) < w / 2 + 30 && Math.abs(yz - cz) < d / 2 + 30) return false;
    for (let a = 0; a <= 6; a++) for (let b = 0; b <= 5; b++) {
      const x = cx - w / 2 - 4 + ((w + 8) * a) / 6, z = cz - d / 2 - 4 + ((d + 8) * b) / 5;
      if (dist(x, z) < edge + 14 || inCornfield(track, x, z)) return false;
      const h = T.heightAt(x, z);
      if (h < -0.15 || h > 6.5) return false;
      if (Math.hypot(T.heightAt(x + 6, z) - T.heightAt(x - 6, z), T.heightAt(x, z + 6) - T.heightAt(x, z - 6)) / 12 > 0.22) return false;
    }
    return true;
  };
  const pick = () => { let r = rng(); for (const [c, p] of CROPS) { if ((r -= p) < 0) return c; } return 'pasture'; };
  const out = [];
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
