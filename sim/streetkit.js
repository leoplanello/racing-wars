// Kit de ruas reais (2.0, onda 3): a rota da corrida anda por ruas de verdade e, a cada trecho, invade uma area que nao e
// rua (lavoura, quintal, terreiro) por causa de um bloqueio visivel na rua, que continua do outro lado.
// Tudo em coordenadas de mundo (pista com scale 1). Usado pela definicao da pista (rota e fracoes), pela simulacao
// (colisores dos bloqueios, nada de arvore ou lavoura em cima das ruas) e pelo render (render/streetkit.js).
//
//  - rota: poligono fechado [[x, z, raio?], ...]; cada vertice com raio vira um arco de raio fixo (curva fechada medida)
//  - def.streets: [{ pts: [[x, z, raio?], ...], hw, surf: 'asphalt'|'dirt'|'gravel', name }] ruas abertas (desenhadas
//    onde a rota nao passa; onde passa, a propria pista e a rua)
//  - def.blocks: [{ kind, at: [x, z], dir: [dx, dz], hw, arrow: 'L'|'R'|null }] bloqueio atravessado na rua: `dir` e o
//    sentido de quem chega nele; viram colisores solidos (conteineres invisiveis) de borda a borda e o desenho do tipo
//  - def.signs: [{ at: [x, z], dir, arrow }] placa de seta avulsa (aviso antes da curva)

/** Poligono com cantos arredondados (raio por vertice) amostrado a cada `step` u nas retas e `arc` u nos arcos. */
export function fillet(poly, { closed = false, step = 20, arc = 5 } = {}) {
  const n = poly.length, out = [];
  const P = (i) => poly[((i % n) + n) % n];
  const corner = (i) => {
    const [x, z, r = 0] = P(i);
    if (!r || (!closed && (i === 0 || i === n - 1))) return { a: [x, z], b: [x, z], arc: null };
    const [px, pz] = P(i - 1), [qx, qz] = P(i + 1);
    let ux = px - x, uz = pz - z, vx = qx - x, vz = qz - z;
    const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz);
    ux /= lu; uz /= lu; vx /= lv; vz /= lv;
    const th = Math.acos(Math.max(-1, Math.min(1, ux * vx + uz * vz))); // angulo interno
    const t = r / Math.tan(th / 2); // distancia do vertice ao ponto de tangencia
    if (t > Math.min(lu, lv) * 0.5 + 1e-6) throw new Error(`fillet: raio ${r} grande demais no vertice ${i} (${x}, ${z})`);
    const a = [x + ux * t, z + uz * t], b = [x + vx * t, z + vz * t];
    const bx = ux + vx, bz = uz + vz, bl = Math.hypot(bx, bz);
    const cd = r / Math.sin(th / 2);
    const c = [x + (bx / bl) * cd, z + (bz / bl) * cd];
    let a0 = Math.atan2(a[1] - c[1], a[0] - c[0]), a1 = Math.atan2(b[1] - c[1], b[0] - c[0]);
    let da = a1 - a0;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    return { a, b, arc: { c, r, a0, da } };
  };
  const cs = poly.map((_, i) => corner(i));
  const line = (p, q, first) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.max(1, Math.round(len / step));
    for (let j = first ? 0 : 1; j < k; j++) out.push([p[0] + ((q[0] - p[0]) * j) / k, p[1] + ((q[1] - p[1]) * j) / k]);
  };
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const c = cs[i], d = cs[(i + 1) % n];
    if (c.arc) {
      const { c: o, r, a0, da } = c.arc, k = Math.max(2, Math.ceil((Math.abs(da) * r) / arc));
      for (let j = 0; j < k; j++) out.push([o[0] + Math.cos(a0 + (da * j) / k) * r, o[1] + Math.sin(a0 + (da * j) / k) * r]);
      line(c.b, d.a, true);
    } else line(c.b, d.a, true);
  }
  if (!closed) out.push(cs[n - 1].b);
  return out;
}

/** Rota fechada: pontos para `def.points` e `at(x, z)` = fracao da volta do ponto da rota mais perto de (x, z). */
export function makeRoute(poly) {
  const pts = fillet(poly, { closed: true, step: 5, arc: 4 }); // passo parecido nas retas e nos arcos: o Catmull-Rom nao faz quina na emenda
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1], b = pts[i % pts.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[pts.length];
  const at = (x, z) => {
    let best = Infinity, s = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / l2));
      const d = Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t);
      if (d < best) { best = d; s = cum[i] + Math.sqrt(l2) * t; }
    }
    return Math.round((s / total) * 10000) / 10000;
  };
  return { points: pts, at, length: total };
}

/** Ruas da pista ja amostradas (cache no objeto da pista). */
export function streetLines(track) {
  if (track._streets) return track._streets;
  return (track._streets = (track.def.streets || []).map((s) => {
    const pts = fillet(s.pts, { step: 6, arc: 4 }).map(([x, z]) => ({ x, z }));
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const hw = s.hw ?? 8;
    return { ...s, hw, pts, x0: x0 - hw, x1: x1 + hw, z0: z0 - hw, z1: z1 + hw };
  }));
}

/** Distancia de (x, z) ate a borda da rua mais perto (negativa = em cima da rua). Infinity sem ruas por perto (`reach`). */
export function streetEdgeDist(track, x, z, reach = 60) {
  let best = Infinity;
  for (const s of streetLines(track)) {
    if (x < s.x0 - reach || x > s.x1 + reach || z < s.z0 - reach || z > s.z1 + reach) continue;
    const P = s.pts;
    for (let k = 0; k < P.length - 1; k++) {
      const p = P[k], q = P[k + 1], ex = q.x - p.x, ez = q.z - p.z, l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - p.x) * ex + (z - p.z) * ez) / l2));
      best = Math.min(best, Math.hypot(x - p.x - ex * t, z - p.z - ez * t) - s.hw);
    }
  }
  return best;
}

/** (x, z) em cima de alguma rua (com folga `m`)? */
export const onStreet = (track, x, z, m = 0) => streetEdgeDist(track, x, z, m + 1) < m;

const unit = (d) => { const l = Math.hypot(d[0], d[1]) || 1; return [d[0] / l, d[1] / l]; };

/**
 * Colisores dos bloqueios: conteineres solidos invisiveis (render: false) de borda a borda da rua e mais `wing` u de cada
 * lado, em fileira atravessada. O desenho (trator tombado, arvore, porteira, obra...) fica em render/streetkit.js.
 */
export function blockObjects(blocks) {
  const out = [];
  for (const b of blocks) {
    const [dx, dz] = unit(b.dir), nx = -dz, nz = dx;
    const half = (b.hw ?? 8) + (b.wing ?? 3);
    const yaw = Math.atan2(nz, nx);
    for (let t = -half + 2.5; t <= half - 2.5 + 1e-6; t += 5) out.push({ type: 'container', x: b.at[0] + nx * t, z: b.at[1] + nz * t, yaw, render: false });
  }
  return out;
}

/** Colisores de bloqueios e construcoes saem em unidades do mapa: sim/scenery.js multiplica objects[].x/z pela escala, e o que ja esta em mundo vem dividido por S. */
export const toMapUnits = (list, S) => list.map((o) => ({ ...o, x: o.x / S, z: o.z / S }));

/** Construcoes miudas da beira da estrada (2.0): galpao aberto, caixa d'agua na torre, casebre e pilha de lenha. Pegada em u. */
export const DECOR = { shed: [11, 7], tank: [4.5, 4.5], shack: [8, 6.5], woodpile: [4, 1.8], tankfarm: [7, 7] };

/**
 * Espalha construcoes miudas pelas ruas, a `lat` u da borda, a cada `every` u (sorteado), longe da rota (`route`: pontos),
 * dos bloqueios, de `avoid` ([x, z, raio]) e de `rects` ({x, z, w, d}: lavouras). Deterministico pela semente. Retorna [{ kind, x, z, yaw }] (yaw: frente para a rua).
 */
export function roadsideDecor({ streets, route, blocks = [], avoid = [], rects = [], seed = 1, every = [45, 110], lat = [11, 19], clear = 22, kinds = ['shed', 'shack', 'tank', 'woodpile'] }) {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const nearRoute = (x, z) => { let m = Infinity; for (const [px, pz] of route) m = Math.min(m, Math.hypot(x - px, z - pz)); return m; };
  const out = [];
  for (const st of streets) {
    const P = fillet(st.pts, { step: 10 });
    for (let k = 1; k < P.length; k++) {
      const [ax, az] = P[k - 1], [bx, bz] = P[k], len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
      for (let d = rnd() * every[0]; d < len; d += every[0] + rnd() * (every[1] - every[0])) {
        const sg = rnd() < 0.5 ? -1 : 1, kind = kinds[Math.floor(rnd() * kinds.length)], [w, dd] = DECOR[kind];
        const off = sg * ((st.hw ?? 8) + lat[0] + rnd() * (lat[1] - lat[0]) + dd / 2);
        const x = ax + ux * d - uz * off, z = az + uz * d + ux * off;
        if (nearRoute(x, z) < clear + w / 2) continue;
        if (rects.some((r) => Math.abs(r.x - x) < r.w / 2 + w / 2 + 3 && Math.abs(r.z - z) < r.d / 2 + w / 2 + 3)) continue;
        if (blocks.some((b) => Math.hypot(b.at[0] - x, b.at[1] - z) < 30)) continue;
        if (avoid.some(([ox, oz, r]) => Math.hypot(ox - x, oz - z) < r + w / 2)) continue;
        if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 18)) continue;
        out.push({ kind, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, yaw: Math.atan2(-sg * ux, sg * uz) }); // yaw = frente, virada para a rua
        avoid.push([x, z, w]);
      }
    }
  }
  return out;
}

/** Colisores das construcoes miudas: conteineres invisiveis cobrindo a pegada. */
export function decorObjects(list) {
  const out = [];
  for (const o of list) {
    // largura w de lado (perpendicular a frente), fundo d na direcao da frente (yaw)
    const [w, d] = DECOR[o.kind] || [4, 4], fx = Math.cos(o.yaw), fz = Math.sin(o.yaw), sx = -fz, sz = fx;
    const nw = Math.max(1, Math.round(w / 5)), nd = Math.max(1, Math.round(d / 3));
    for (let i = 0; i < nw; i++) for (let j = 0; j < nd; j++) {
      const a = -w / 2 + ((i + 0.5) * w) / nw, b = -d / 2 + ((j + 0.5) * d) / nd;
      out.push({ type: o.kind === 'woodpile' ? 'pillar' : 'container', x: o.x + sx * a + fx * b, z: o.z + sz * a + fz * b, yaw: o.yaw + Math.PI / 2, render: false });
    }
  }
  return out;
}
