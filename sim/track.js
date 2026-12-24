import { buildTerrain } from './terrain.js';
import { fillet } from './streetkit.js';

// Pista: spline fechada amostrada uniformemente. Coordenadas: x para a direita, z para baixo (tela).
// Rumo h: frente = (cos h, sin h); aumentar h = virar para a direita. Normal "direita" = (-tz, tx).

// OFF1..OFF3 = fora de pista do SRB2Kart (forca 1-3: velocidade x0,5 / x0,33 / x0,25); ICE = gelo (so pistas de mapa)
/** Perfil da ravina: a = distancia a borda, w = largura, d = profundidade (0 nas bordas, -d no fundo). */
export function ditchY(a, w, d) {
  if (a <= 0 || a >= w) return 0;
  const u = a / w, sm = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  return -d * sm(0, 0.42, u) * (1 - sm(0.58, 1, u)); // barrancos de ~30 graus: carro desce e sobe sem travar
}

export const SURF = { ASPHALT: 0, WOOD: 1, DIRT: 2, STONE: 3, OFF1: 4, OFF2: 5, OFF3: 6, ICE: 7, SAND: 8, SHALLOW: 9, GRAVEL: 10, SOFTSAND: 11 }; // SOFTSAND = manchas de areia fofa (def.sandPatches) // SHALLOW = agua rasa (mangue); GRAVEL = cascalho solto (deserto)
// coeficiente de atrito por superficie (escala a aderencia dos pneus) e fator da velocidade de cruzeiro
export const SURF_MU = [1.0, 0.85, 0.85, 0.95, 0.7, 0.55, 0.45, 0.25, 0.8, 0.72, 0.72, 0.7];
export const SURF_SPEED = [1, 0.98, 0.97, 1, 0.5, 0.34, 0.25, 1, 0.97, 0.8, 0.96, 0.75];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Altura do perfil [[u, y], ...] em u (dois pontos no mesmo u = degrau). */
function profAt(p, u) {
  for (let i = p.length - 1; i >= 0; i--) if (u >= p[i][0]) { const n = p[i + 1]; return n ? p[i][1] + ((n[1] - p[i][1]) * (u - p[i][0])) / (n[0] - p[i][0] || 1) : p[i][1]; }
  return p[0][1];
}

/** Polilinha reamostrada a cada ~2 u: { pts: [{x, z}], len }. */
function evenPath(p) {
  const cum = [0];
  for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const len = cum[cum.length - 1], n = Math.ceil(len / 2), pts = [];
  for (let j = 0, k = 0; j <= n; j++) {
    const s = (j / n) * len;
    while (k < p.length - 2 && cum[k + 1] < s) k++;
    const f = (s - cum[k]) / (cum[k + 1] - cum[k] || 1);
    pts.push({ x: p[k][0] + (p[k + 1][0] - p[k][0]) * f, z: p[k][1] + (p[k + 1][1] - p[k][1]) * f });
  }
  return { pts, len };
}

/**
 * def: { name, points:[[x,z]..], scale, halfWidth, verge, boundary:'wall'|'void',
 *        surfaces:[{from,to,type}] (fracao 0..1 da volta), boxGroups:[fracao..], theme }
 */
export function buildTrack(def, spacing = 1) {
  const sc = def.scale || 1;
  const pts = def.points.map(([x, z]) => [x * sc, z * sc]);
  const n = pts.length;
  // amostragem densa
  const dense = [];
  const denseAt = []; // indice denso de cada ponto de controle (para `def.profile`)
  for (let i = 0; i < n; i++) {
    denseAt.push(dense.length);
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const chord = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const k = Math.max(8, Math.ceil(chord * 4));
    for (let j = 0; j < k; j++) dense.push(catmull(p0, p1, p2, p3, j / k));
  }
  // comprimento acumulado e reamostragem uniforme
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1];
  const N = Math.round(total / spacing);
  const ds = total / N;
  const X = new Float64Array(N), Z = new Float64Array(N);
  let k = 0;
  for (let i = 0; i < N; i++) {
    const target = i * ds;
    while (cum[k + 1] < target) k++;
    const f = (target - cum[k]) / (cum[k + 1] - cum[k] || 1);
    const a = dense[k], b = dense[(k + 1) % dense.length];
    X[i] = a[0] + (b[0] - a[0]) * f;
    Z[i] = a[1] + (b[1] - a[1]) * f;
  }
  const TX = new Float64Array(N), TZ = new Float64Array(N), NX = new Float64Array(N), NZ = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N, b = (i + 1) % N;
    let tx = X[b] - X[a], tz = Z[b] - Z[a];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l; tz /= l;
    TX[i] = tx; TZ[i] = tz; NX[i] = -tz; NZ[i] = tx;
  }
  const SURFACE = new Uint8Array(N).fill(def.baseSurface ?? 0);
  const BRIDGE = new Uint8Array(N);
  const UNMARKED = new Uint8Array(N); // trechos abertos sem estrada desenhada (pasto, flores, neve virgem, pinguins...)
  // marca um intervalo (fracao da volta); from > to significa que passa pela linha de largada
  const mark = (from, to, fn) => {
    const a = Math.floor(from * N);
    let b = Math.ceil(to * N);
    if (to < from) b += N;
    for (let i = a; i < b; i++) fn(((i % N) + N) % N);
  };
  for (const s of def.surfaces || []) mark(s.from, s.to, (i) => (SURFACE[i] = s.type));
  // ponte: 1 = sobre ravina/rio (sem mureta se bridgeWalls=false; cair = morte); 2 = viaduto (`overpass`): passa por cima da
  // propria pista, com mureta, sem escavar ravina embaixo
  for (const b of def.bridges || []) mark(b.from, b.to, (i) => { BRIDGE[i] = b.overpass ? 2 : 1; SURFACE[i] = b.surface ?? (b.overpass ? 0 : 1); });
  for (const u of def.unmarked || []) mark(u.from, u.to, (i) => (UNMARKED[i] = 1));
  const LEAP = new Uint8Array(N); // vao do salto garantido (`leap`): sem chao nem estrada, o carro passa voando (sim/car.js)
  if (def.leap) mark(def.leap.from, def.leap.to, (i) => (LEAP[i] = UNMARKED[i] = 1));
  // elevacao visual do tabuleiro (a fisica continua 2D): rampas suaves nas cabeceiras
  const deck = def.deckHeight ?? 1.6;
  const ramp = def.rampLength ?? 45;
  const ELEV = new Float32Array(N);
  if (def.bridges && def.bridges.length) {
    const dist = new Float64Array(N).fill(Infinity);
    for (let i = 0; i < N; i++) if (BRIDGE[i]) dist[i] = 0;
    for (let pass = 0; pass < 2 * N; pass++) {
      const i = pass % N, j = (i + 1) % N;
      dist[j] = Math.min(dist[j], dist[i] + ds);
    }
    for (let pass = 2 * N; pass > 0; pass--) {
      const i = pass % N, j = (i - 1 + N) % N;
      dist[j] = Math.min(dist[j], dist[i] + ds);
    }
    for (let i = 0; i < N; i++) {
      const t = Math.min(1, dist[i] / ramp);
      ELEV[i] = deck * (1 - t * t * (3 - 2 * t));
    }
  }
  // perfil de altura por ponto de controle (`profile: [[indice, altura], ...]`): linear ao longo da pista, suavizado (~30 u)
  if (def.profile && def.profile.length > 1) {
    const prof = def.profile.map(([ci, h]) => [ci === def.points.length ? N * ds : cum[denseAt[ci]] * (N * ds) / total, h]); // indice = numero de pontos: fecha a volta; s (comprimento reamostrado) de cada ponto
    const raw = new Float32Array(N).fill(-1);
    for (let i = 0; i < N; i++) {
      const sv = i * ds;
      if (sv < prof[0][0] || sv > prof[prof.length - 1][0]) continue;
      let q = 0;
      while (q < prof.length - 2 && sv > prof[q + 1][0]) q++;
      const [s0, h0] = prof[q], [s1, h1] = prof[q + 1];
      raw[i] = h0 + (h1 - h0) * ((sv - s0) / (s1 - s0 || 1));
    }
    const win = Math.max(1, Math.round(15 / ds));
    for (let i = 0; i < N; i++) {
      if (raw[i] < 0) continue;
      let a = 0, c = 0;
      for (let o = -win; o <= win; o++) { const v = raw[(i + o + N) % N]; if (v >= 0) { a += v; c++; } }
      ELEV[i] = Math.max(ELEV[i], a / c);
    }
  }
  // colinas/rampas: subida suave de `rise` unidades, topo plano e descida suave (`fall`) ou labio abrupto (fall = 0)
  const RAILS = new Uint8Array(N).fill(1);
  const HSKIN = new Uint8Array(N); // 1 = a colina e uma carreta (visual: chassi de aco, rodas)
  const smooth = (t) => t * t * (3 - 2 * t);
  const Ltot = N * ds;
  const BASEH = ELEV.slice(); // piso antes das colinas (`add: true` soma a altura da colina a ele: rampa sobre uma descida)
  for (const h of def.hills || []) {
    const rise = h.rise ?? 24, fall = h.fall ?? 24;
    const a = h.from * Ltot, flat = ((((h.to - h.from) % 1) + 1) % 1) * Ltot;
    const span = rise + flat + fall;
    for (let i = 0; i < N; i++) {
      const u = ((((i * ds - (a - rise)) % Ltot) + Ltot) % Ltot);
      if (u > span) continue;
      let k;
      if (u < rise) k = fall > 0 ? smooth(u / rise) : (u / rise) * (u / rise); // rampa de salto: curva que empina ate o labio
      else if (u < rise + flat) k = 1;
      else k = fall > 0 ? 1 - smooth((u - rise - flat) / fall) : 0;
      ELEV[i] = Math.max(ELEV[i], (h.add ? BASEH[i] : 0) + h.height * k);
      if (h.rails === false) RAILS[i] = 0;
      if (h.skin === 'truck' && k > 0.02) HSKIN[i] = 1;
      if (h.skin === 'viaduct' && k > 0.02) HSKIN[i] = 2;
    }
  }
  // A entrada e a saída do túnel têm a mesma inclinação do tabuleiro.
  const submerged = (def.bridges || []).filter(b => b.dip);
  const tunnel = new Uint8Array(N);
  for (const b of submerged) mark(b.from, b.to, i => {
    const u = Math.max(0, Math.min(1, (i / N - b.from) / (b.to - b.from)));
    tunnel[i] = 1;
    ELEV[i] -= b.dip * Math.sin(Math.PI * u) ** 2;
  });
  // precipicios: fosso fundo ao lado da pista (side: 1 direita, -1 esquerda, 0 os dois); sem cerca desse lado
  // `gap`: distancia entre a borda e o inicio do precipicio (praia); `water`: oceano (render com agua)
  const CH = new Int8Array(N), CHW = new Float32Array(N), CHG = new Float32Array(N).fill(0.3), CHWATER = new Uint8Array(N);
  for (const c of def.chasms || []) {
    const sv = c.side === 0 ? 2 : c.side === 1 ? 1 : -1;
    mark(c.from, c.to, (i) => { CH[i] = CH[i] && CH[i] !== sv ? 2 : sv; CHW[i] = Math.max(CHW[i], c.width ?? 60); CHG[i] = c.gap ?? 0.3; if (c.water) CHWATER[i] = 1; });
  }
  // ravinas rasas (`ditches`: {from,to,side,width,depth}): o carro cai, anda no fundo e sobe o barranco de volta (nao mata)
  const DITCH = new Int8Array(N), DITW = new Float32Array(N), DITD = new Float32Array(N), DITK = new Float32Array(N);
  for (const c of def.ditches || []) {
    const a = Math.floor(c.from * N), b = Math.ceil(c.to * N), n = b - a;
    mark(c.from, c.to, (i) => {
      const k = ((i - a + N) % N) / Math.max(1, n); // 0..1 ao longo da ravina: entra e sai suave nas pontas
      DITCH[i] = c.side; DITW[i] = c.width ?? 30; DITD[i] = c.depth ?? 6; DITK[i] = Math.min(1, Math.min(k, 1 - k) / 0.18);
    });
  }
  // paredes solidas por lado em terra aberta (`solidWalls`: {from,to,side}): ex.: a parede da montanha
  const SOLID = new Uint8Array(N);
  const WSLOPE = new Float32Array(N).fill(1.1); // inclinacao da parede de rocha (1,1 = encosta; 3+ = paredao de canion)
  for (const z of def.solidWalls || []) {
    const bit = z.side === 0 || z.side === undefined ? 3 : z.side === 1 ? 2 : 1;
    mark(z.from, z.to, (i) => { SOLID[i] |= bit; if (z.slope) WSLOPE[i] = Math.max(WSLOPE[i], z.slope); });
  }
  const RWALL = new Uint8Array(N); // muro baixo continuo na beira (`walls`: {from,to}), aberto nas bocas dos desvios; sem encosta
  const halfWidth = def.halfWidth ?? 10;
  const HW = new Float64Array(N).fill(halfWidth);
  // larguras por trecho (`widths`: {from,to,hw,blend}): transicao suave de `blend` unidades nas pontas
  for (const w of def.widths || []) {
    const blend = w.blend ?? 50;
    const a = w.from * Ltot, flat = ((((w.to - w.from) % 1) + 1) % 1) * Ltot;
    for (let i = 0; i < N; i++) {
      const u = ((((i * ds - a) % Ltot) + Ltot) % Ltot);
      const dd = u <= flat ? 0 : Math.min(u - flat, Ltot - u);
      const k = 1 - smooth(Math.min(1, dd / blend));
      if (k > 0) HW[i] += (w.hw - HW[i]) * k;
    }
  }
  // zonas abertas (`openZones`: {from,to,side}): sem muro nesse lado (praca, beco, brecha do guard-rail)
  const OPEN = new Uint8Array(N);
  for (const z of def.openZones || []) {
    const bit = z.side === 0 || z.side === undefined ? 3 : z.side === 1 ? 2 : 1;
    mark(z.from, z.to, (i) => { OPEN[i] |= bit; });
  }
  // estilo do muro por trecho (`walls`: {from,to,style}); padrao `wallStyle` da pista
  const WALLS = ['fence', 'building', 'jersey', 'none'];
  const WALL = new Uint8Array(N).fill(Math.max(0, WALLS.indexOf(def.wallStyle || 'fence')));
  for (const w of def.walls || []) mark(w.from, w.to, (i) => { WALL[i] = Math.max(0, WALLS.indexOf(w.style)); });

  // Limites por trecho permitem descartar blocos inteiros na busca global.
  const stride = 32, bounds = [];
  for (let i = 0; i < N; i += stride) {
    const end = Math.min(N, i + stride);
    const xs = X.subarray(i, end), zs = Z.subarray(i, end);
    bounds.push({ i, end, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
  }
  const track = {
    def, name: def.name, N, ds, length: N * ds,
    X, Z, TX, TZ, NX, NZ, SURFACE, HW, BRIDGE, UNMARKED, LEAP, ELEV, RAILS, CH, CHW, CHG, CHWATER, DITCH, DITW, DITD, DITK, SOLID, WSLOPE, OPEN, WALL, HSKIN,
    halfWidth, verge: def.verge ?? 0, boundary: def.boundary || 'wall',
    theme: def.theme || {},
    newNear: () => ({ idx: -1, s: 0, d: 0, nx: 0, nz: 1, tx: 1, tz: 0, cx: 0, cz: 0, dist: 0 }),
    wrapS(s) { const L = this.length; return ((s % L) + L) % L; },
    idxAt(s) { return Math.floor(this.wrapS(s) / ds) % N; },
    hwAt(i) { return HW[i]; },
    /** Borda da faixa (largura + berma) no indice i. */
    edgeAt(i) { return HW[i] + this.verge; },
    /** Ponto da linha central em s (posicao + tangente). */
    pointAt(s, out = { x: 0, z: 0, tx: 1, tz: 0, nx: 0, nz: 1, idx: 0 }) {
      const w = this.wrapS(s);
      const i = Math.floor(w / ds) % N, j = (i + 1) % N;
      const f = w / ds - Math.floor(w / ds);
      out.x = X[i] + (X[j] - X[i]) * f;
      out.z = Z[i] + (Z[j] - Z[i]) * f;
      let tx = TX[i] + (TX[j] - TX[i]) * f, tz = TZ[i] + (TZ[j] - TZ[i]) * f;
      const l = Math.hypot(tx, tz) || 1;
      out.tx = tx / l; out.tz = tz / l; out.nx = -out.tz; out.nz = out.tx; out.idx = i;
      return out;
    },
    /** Ponto mais proximo da linha central. hint<0 = busca global. Preenche e retorna `out`. */
    nearest(x, z, hint, out) {
      let best = Infinity, bi = 0;
      if (hint < 0) {
        for (const b of bounds) {
          const u = Math.max(0, b.x0 - x, x - b.x1), v = Math.max(0, b.z0 - z, z - b.z1);
          if (u * u + v * v >= best) continue;
          for (let i = b.i; i < b.end; i++) {
            const dx = x - X[i], dz = z - Z[i], d2 = dx * dx + dz * dz;
            if (d2 < best) { best = d2; bi = i; }
          }
        }
      } else {
        const W = 40;
        let i = (hint - W + N) % N;
        for (let o = -W; o <= W; o++, i++) {
          if (i === N) i = 0;
          const dx = x - X[i], dz = z - Z[i], d2 = dx * dx + dz * dz;
          if (d2 < best) { best = d2; bi = i; }
        }
      }
      // refina na projecao sobre os dois segmentos vizinhos
      let bd = Infinity, bs = 0, bcx = 0, bcz = 0, bnx = 0, bnz = 0, btx = 1, btz = 0;
      for (let o = -1; o <= 0; o++) {
        const a = (bi + o + N) % N, b = (a + 1) % N;
        const ex = X[b] - X[a], ez = Z[b] - Z[a];
        const t = Math.max(0, Math.min(1, ((x - X[a]) * ex + (z - Z[a]) * ez) / (ex * ex + ez * ez || 1)));
        const cx = X[a] + ex * t, cz = Z[a] + ez * t;
        const d2 = (x - cx) * (x - cx) + (z - cz) * (z - cz);
        if (d2 < bd) {
          bd = d2; bcx = cx; bcz = cz;
          const l = Math.hypot(ex, ez) || 1;
          btx = ex / l; btz = ez / l; bnx = -btz; bnz = btx;
          bs = (a + t) * ds;
        }
      }
      out.idx = bi;
      out.s = bs % this.length;
      out.cx = bcx; out.cz = bcz; out.tx = btx; out.tz = btz; out.nx = bnx; out.nz = bnz;
      out.d = (x - bcx) * bnx + (z - bcz) * bnz;
      out.dist = Math.sqrt(bd);
      return out;
    },
    surfaceAt(idx) { return SURFACE[idx]; },
    /** Mancha de areia fofa sob (x,z)? (`def.sandPatches`: [{at, d, r}], posicoes em `sandPatches`) */
    sandAt(x, z) {
      for (const p of this.sandPatches) { if (p.off) continue; const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz < p.r * p.r) return true; }
      return false;
    },
    /** Altura visual do tabuleiro em s (interpolada). */
    elevAt(s) {
      const w = this.wrapS(s) / ds;
      const i = Math.floor(w) % N, j = (i + 1) % N, f = w - Math.floor(w);
      return ELEV[i] + (ELEV[j] - ELEV[i]) * f;
    },
    /** Declive do tabuleiro (altura por unidade de s) em s. */
    slopeAt(s) { return (this.elevAt(s + 0.75) - this.elevAt(s - 0.75)) / 1.5; },
    /**
     * Chao sob (x,z): tabuleiro (ELEV) dentro da faixa da pista, terreno (0) fora dela.
     * `out` = {y, nx, ny, nz} (normal da superficie). `hint` = indice proximo da pista (ou -1).
     */
    groundAt(x, z, hint, out = { y: 0, nx: 0, ny: 1, nz: 0 }) {
      const nr = this._gn || (this._gn = this.newNear());
      this.nearest(x, z, hint ?? -1, nr);
      return this.groundFromNear(nr, out, x, z);
    },
    /** Igual a groundAt, mas a partir de um `near` ja calculado. */
    groundFromNear(nr, out, x, z) {
      if (this.decks?.length && x !== undefined && Math.abs(nr.d) > HW[nr.idx] + this.verge) {
        const y = this.deckAt(x, z, out);
        if (y !== null) { out.y = y; return out; }
      }
      if (Math.abs(nr.d) > HW[nr.idx] + this.verge && this.terrain && x !== undefined && this.terrain.contains(x, z)) {
        // fora da estrada: relevo da montanha (so pistas com `def.terrain`)
        out.y = this.terrain.heightAt(x, z);
        this.terrain.normalAt(x, z, out);
      } else if (Math.abs(nr.d) <= HW[nr.idx] + this.verge) {
        out.y = this.elevAt(nr.s);
        const e = this.slopeAt(nr.s);
        const l = Math.hypot(e, 1);
        out.nx = (-e * nr.tx) / l; out.nz = (-e * nr.tz) / l; out.ny = 1 / l;
      } else if (DITCH[nr.idx] && Math.sign(nr.d) === DITCH[nr.idx]) {
        // ravina rasa: barranco interno, fundo plano e barranco externo (perfil suave, da para subir de volta)
        const i = nr.idx, a = Math.abs(nr.d) - HW[i] - this.verge, w = DITW[i];
        const y = ditchY(a, w, DITD[i] * DITK[i]), dy = (ditchY(a + 0.5, w, DITD[i] * DITK[i]) - ditchY(a - 0.5, w, DITD[i] * DITK[i]));
        const sg = nr.d > 0 ? 1 : -1, l = Math.hypot(dy, 1);
        out.y = y; out.nx = (-dy * sg * nr.nx) / l; out.nz = (-dy * sg * nr.nz) / l; out.ny = 1 / l;
      } else {
        out.y = 0; out.nx = 0; out.ny = 1; out.nz = 0;
      }
      return out;
    },
    /** (x,z) dentro de uma ravina rasa (so para cenario e render). */
    ditchContains(x, z) {
      if (!this.hasDitch) return false;
      const nr = this.nearest(x, z, -1, this._dc || (this._dc = this.newNear()));
      if (!DITCH[nr.idx] || Math.sign(nr.d) !== DITCH[nr.idx]) return false;
      const a = Math.abs(nr.d) - HW[nr.idx] - this.verge;
      return a > -1 && a < DITW[nr.idx] + 2;
    },
    hasDitch: DITCH.some((v) => v !== 0),
    /**
     * Falesia: um ponto (x,z) com altura y abaixo do tabuleiro e a menos de `R` da borda dele bate na lateral
     * da area alta. Devolve true e preenche out = {pen, nx, nz} (normal do ponto para o obstaculo).
     */
    cliffAt(x, z, y, R, hint, out) {
      const nr = this._cn || (this._cn = this.newNear());
      this.nearest(x, z, hint ?? -1, nr);
      const lim = HW[nr.idx] + this.verge + R, ad = Math.abs(nr.d);
      if (ad >= lim || ELEV[nr.idx] - y <= 2.4 || nr.dist > lim + 4) return false; // dist: num desvio longe da pista a busca local para num ponto que nao e o vizinho
      const sg = nr.d >= 0 ? 1 : -1;
      out.pen = lim - ad; out.nx = -sg * nr.nx; out.nz = -sg * nr.nz;
      return true;
    },
    /** O ponto (dado seu `near`) esta dentro de um precipicio ao lado da pista? */
    chasmAt(near) {
      const c = CH[near.idx];
      if (!c) return false;
      const side = near.d > 0 ? 1 : -1;
      if (c !== 2 && c !== side) return false;
      const a = Math.abs(near.d), edge = HW[near.idx] + this.verge;
      return a > edge + CHG[near.idx] && a < edge + CHW[near.idx];
    },
    hasChasm: CH.some((v) => v !== 0),
    /** (x,z) cai dentro de algum precipicio? (busca global; so para cenario) */
    chasmContains(x, z) {
      if (!this.hasChasm) return false;
      return this.chasmAt(this.nearest(x, z, -1, this._cc || (this._cc = this.newNear())));
    },
    /** A pista tem trechos acima do chao (rampas, plateau, ponte)? */
    hasElev: ELEV.some((v) => v > 0.05),
    wallStyle(i) { return BRIDGE[i] === 2 ? 'jersey' : BRIDGE[i] ? (def.bridgeWalls === false ? 'none' : 'truss') : WALLS[WALL[i]]; },
    /**
     * Muro solido neste ponto? Em pistas com `openLand`, so a ponte tem muro; em terra da para sair.
     * Nas `openZones` o lado aberto (d>=0 direita) nao tem muro.
     */
    hardWall(i, d = 0) {
      if (tunnel[i]) return true;
      if (def.openLand) return BRIDGE[i] === 2 || (BRIDGE[i] === 1 && def.bridgeWalls !== false) || ((SOLID[i] | RWALL[i]) & (d >= 0 ? 2 : 1)) !== 0;
      const o = OPEN[i];
      if (!o) return true;
      return !(o & (d >= 0 ? 2 : 1));
    },
    hasSolid: SOLID.some((v) => v !== 0),
    /** (x,z) cai na encosta da parede solida (`solidWalls`, ate `reach` alem da borda)? So para cenario. */
    inSolidZone(x, z, reach = 150) {
      if (!this.hasSolid) return false;
      const nr = this.nearest(x, z, -1, this._sz || (this._sz = this.newNear()));
      return (SOLID[nr.idx] & (nr.d >= 0 ? 2 : 1)) !== 0 && Math.abs(nr.d) < HW[nr.idx] + this.verge + reach;
    },
    /** Ha pista com superficie `type` a menos de `reach` de (x,z)? (so para cenario) */
    nearSurface(x, z, type, reach = 140) {
      const cache = this._sl || (this._sl = {});
      let list = cache[type];
      if (!list) { list = []; for (let i = 0; i < N; i += 4) if (SURFACE[i] === type) list.push(i); cache[type] = list; }
      for (const i of list) {
        const dx = x - X[i], dz = z - Z[i];
        if (dx * dx + dz * dz < reach * reach) return true;
      }
      return false;
    },
    /** A pista tem `openZones`? */
    hasOpen: OPEN.some((v) => v !== 0),
    riverHalf: def.riverHalf ?? 34,
    bridgeDeathCause: def.bridgeDeathCause || (def.bridgeWater === false ? 'chasm' : 'fall'),
    inTunnel(near) {
      return !!tunnel[near.idx] && Math.abs(near.d) <= HW[near.idx] + this.verge;
    },
    inWater(near) {
      return def.openLand && def.bridgeWater !== false && BRIDGE[near.idx] === 1 && Math.abs(near.d) > HW[near.idx] + this.verge + 0.5 && Math.abs(near.d) < (def.riverHalf ?? 34);
    },
    /** Menor raio de curvatura (unidades) — usado nos testes. */
    minRadius() {
      let m = Infinity;
      for (let i = 0; i < N; i++) {
        const j = (i + 3) % N;
        const dot = Math.max(-1, Math.min(1, TX[i] * TX[j] + TZ[i] * TZ[j]));
        const ang = Math.acos(dot);
        if (ang > 1e-4) m = Math.min(m, (3 * ds) / ang);
      }
      return m;
    },
  };
  // manchas de areia fofa: circulos na pista (fracao `at`, deslocamento lateral `d`, raio `r`)
  track.sandPatches = (def.sandPatches || []).map((p) => {
    const pt = track.pointAt(p.at * track.length);
    return { x: pt.x + pt.nx * (p.d ?? 0), z: pt.z + pt.nz * (p.d ?? 0), r: p.r ?? 7, y: track.elevAt(p.at * track.length), event: p.event, off: p.event !== undefined }; // `event`: lama que so existe depois da acao grande desse indice (sim/routes.js)
  });
  // ramos (atalhos): reta de terra que sai da linha central em `from` e volta em `to` (fracoes da volta), cortando as curvas.
  // O progresso, a volta e o renascimento continuam medidos na pista principal; so as checagens laterais sabem do ramo.
  track.branches = (def.branches || []).map((b) => {
    const L = track.length, a = track.pointAt(b.from * L), c = track.pointAt(b.to * L);
    let len = Math.hypot(c.x - a.x, c.z - a.z);
    const n = Math.max(2, Math.ceil(len / 2));
    let pts = [];
    if (b.via) ({ pts, len } = evenPath(fillet([[a.x, a.z], ...b.via, [c.x, c.z]], { step: 6, arc: 3 }))); // `via`: caminho com curvas, no lugar da reta com arco
    else for (let k = 0; k <= n; k++) {
      const f = k / n, bow = Math.sin(Math.PI * f) * (b.bow || 0); // bow: curva leve para o lado (+ = direita da reta)
      const ux = (c.x - a.x) / len, uz = (c.z - a.z) / len;
      pts.push({ x: a.x + (c.x - a.x) * f - uz * bow, z: a.z + (c.z - a.z) * f + ux * bow });
    }
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const q of pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
    const hw = b.hw ?? 5.5;
    return { ...b, hw, pts, len, sFrom: b.from * L, sTo: b.to * L, x0: x0 - hw, x1: x1 + hw, z0: z0 - hw, z1: z1 + hw };
  });
  /** Ramo em (x,z) (dentro da largura `hw + extra`) ou null. Preenche `out` com { f (0-1 ao longo do ramo), d (lateral) }. */
  track.branchAt = function (x, z, extra = 0, out = {}, list = this.branches) {
    for (const b of list) {
      if (x < b.x0 - extra || x > b.x1 + extra || z < b.z0 - extra || z > b.z1 + extra) continue;
      const P = b.pts, m = P.length - 1;
      for (let k = 0; k < m; k++) {
        const p = P[k], q = P[k + 1], ex = q.x - p.x, ez = q.z - p.z, l2 = ex * ex + ez * ez || 1;
        const t = Math.max(0, Math.min(1, ((x - p.x) * ex + (z - p.z) * ez) / l2));
        const dx = x - (p.x + ex * t), dz = z - (p.z + ez * t), l = Math.sqrt(l2);
        if (dx * dx + dz * dz <= (b.hw + extra) ** 2) { out.b = b; out.f = (k + t) / m; out.d = (dx * -ez + dz * ex) / l; return out; }
      }
    }
    return null;
  };
  /** Ponto do ramo na fracao f (0-1), com a direcao. */
  track.branchPoint = function (b, f, out = {}) {
    const m = b.pts.length - 1, u = Math.max(0, Math.min(m - 1e-6, f * m)), k = Math.floor(u), t = u - k;
    const p = b.pts[k], q = b.pts[k + 1];
    const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    out.x = p.x + (q.x - p.x) * t; out.z = p.z + (q.z - p.z) * t; out.tx = (q.x - p.x) / l; out.tz = (q.z - p.z) / l;
    return out;
  };
  /**
   * Progresso medido no desvio (`sync`): nos 50 u de cada boca anda junto com a pista e no meio estica ate cobrir o trecho
   * que o desvio pula. Sem isso o carro num desvio longo ficaria preso ao ponto da pista em que saiu dela.
   */
  const syncs = track.branches.some((b) => b.sync), hit = {}, tan = {}, side = {};
  track.follow = function (x, z, out) {
    // bocas em comum (`def.routes`): quem ja esta num desvio continua nele enquanto couber
    const h = syncs && ((def.routes && out.br && this.branchAt(x, z, 5, hit, [out.br])) || (this.live && this.branchAt(x, z, 5, hit, this.live)) || this.branchAt(x, z, 5, hit));
    if (!h || !h.b.sync) { out.br = null; return this.nearest(x, z, out.idx, out); }
    if (def.routes && this.branchSide(h.b, x, z, h.f, side)) h.f = side.f; // `branchAt` para no primeiro trecho ao alcance (atras do carro)
    const b = h.b, m = def.routes ? Math.min(50, b.len * 0.35, (b.sTo - b.sFrom) * 0.35) : 50, v = h.f * b.len;
    this.nearest(x, z, this.idxAt(h.f < 0.5 ? b.sFrom + v : b.sTo - b.len + v), out);
    if (out.dist <= HW[out.idx] + this.verge) { out.br = null; return out; } // ainda (ou ja) em cima da pista
    out.br = b; out.brF = h.f;
    out.s = this.wrapS(v < m ? b.sFrom + v : v > b.len - m ? b.sTo - b.len + v : b.sFrom + m + ((v - m) / (b.len - 2 * m)) * (b.sTo - b.sFrom - 2 * m));
    out.idx = this.idxAt(out.s);
    this.branchPoint(b, h.f, tan);
    out.tx = tan.tx; out.tz = tan.tz; out.nx = -tan.tz; out.nz = tan.tx;
    out.d = (out.d < 0 ? -1 : 1) * Math.max(out.dist, HW[out.idx] + this.verge + 0.1); // sempre fora da pista: o chao e o terreno
    return out;
  };
  // desvios com tabuleiro proprio (`deck`: terraco, varanda, balsas, telhados): sobem da boca ate `top` e descem na saida
  track.decks = track.branches.filter((b) => b.deck);
  for (const b of track.decks) {
    const M = b.pts.length - 1, nr = track.newNear(), road = b.pts.map((p) => { track.nearest(p.x, p.z, -1, nr); return { on: nr.dist <= track.edgeAt(nr.idx), y: track.elevAt(nr.s) }; });
    let k1 = 0, k2 = M;
    while (k1 < M && road[k1].on) k1++;
    while (k2 > k1 && road[k2].on) k2--;
    const st = b.len / M, ramp = Math.max(1, Math.min(b.ramp ?? 70, (k2 - k1) * st * 0.45));
    // `prof` [[u desde a boca, altura], ...]: perfil livre (rampa que acaba em labio: o tabuleiro cai para o chao)
    if (b.prof) { b.y = road.map((r, k) => (k < k1 || k > k2 ? r.y : r.y + profAt(b.prof, (k - k1) * st))); continue; }
    b.y = road.map((r, k) => (k < k1 || k > k2 ? r.y : (road[k1].y + (b.top - road[k1].y) * smooth(Math.min(1, ((k - k1) * st) / ramp))) + (road[k2].y - b.top) * (1 - smooth(Math.min(1, ((k2 - k) * st) / ramp)))));
  }
  // paredes dos desvios (`def.routes`): continuas dos dois lados, abertas onde a boca encontra a pista ou outro desvio
  if (def.routes) {
    // `wall0`/`lap`: parede fixa e, por lado, quais desvios (bits) passam por ela; sim/routes.js deixa abertas so as dos que existem
    const nr = track.newNear(), q = {}, h2 = {};
    for (const b of track.branches) {
      const M = b.pts.length - 1, lap = (x, z) => track.branches.reduce((m, o, i) => (o !== b && track.branchAt(x, z, -0.6, h2, [o]) ? m | (1 << i) : m), 0);
      b.lap = [];
      b.wall0 = b.pts.map((_, k) => {
        track.branchPoint(b, k / M, q);
        let bits = 0;
        b.lap[k] = [0, 0];
        if (b.open) return 0; // desvio em campo aberto (lavoura, pasto): sem parede nenhuma
        for (const e of [1, -1]) {
          const x = q.x - q.tz * e * (b.hw + 1.2), z = q.z + q.tx * e * (b.hw + 1.2);
          track.nearest(x, z, -1, nr);
          b.lap[k][e > 0 ? 1 : 0] = lap(x, z);
          if (nr.dist >= track.edgeAt(nr.idx) + 1.2) bits |= e > 0 ? 2 : 1;
        }
        return bits;
      });
      b.wall = b.wall0.map((w, k) => (w & 1 && !b.lap[k][0] ? 1 : 0) | (w & 2 && !b.lap[k][1] ? 2 : 0));
    }
    for (const w of def.walls || []) mark(w.from, w.to, (i) => {
      const p = track.pointAt(i * ds);
      for (const e of [1, -1]) { const o = e * (HW[i] + track.verge + 1); if (!track.branchAt(p.x + p.nx * o, p.z + p.nz * o, 3, h2)) RWALL[i] |= e > 0 ? 2 : 1; }
    });
  }
  /** Ponto do desvio `b` mais perto de (x,z), procurando em volta da fracao `f`: { k, d (direita +), nx, nz }. */
  track.branchSide = function (b, x, z, f, out) {
    const P = b.pts, m = P.length - 1, c = Math.round(f * m);
    let best = Infinity;
    for (let k = Math.max(0, c - 5); k < Math.min(m, c + 16); k++) {
      const p = P[k], ex = P[k + 1].x - p.x, ez = P[k + 1].z - p.z, l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - p.x) * ex + (z - p.z) * ez) / l2)), dx = x - p.x - ex * t, dz = z - p.z - ez * t, d2 = dx * dx + dz * dz;
      if (d2 >= best) continue;
      best = d2;
      const l = Math.sqrt(l2), sg = dz * ex - dx * ez >= 0 ? 1 : -1, d = Math.sqrt(d2);
      out.k = k; out.f = (k + t) / m; out.d = sg * d; out.nx = d > 0.01 ? (dx * sg) / d : -ez / l; out.nz = d > 0.01 ? (dz * sg) / d : ex / l;
    }
    return best < Infinity;
  };
  const dk = {};
  /** Tabuleiro de desvio em (x,z): a altura mais alta entre eles, ou null. `out` recebe a normal. */
  track.deckAt = function (x, z, out) {
    let y = null;
    for (const b of this.decks) {
      if (!this.branchAt(x, z, 2.4, dk, [b])) continue;
      if (this.branchSide(b, x, z, dk.f, side)) dk.f = side.f; // `branchAt` para no primeiro trecho ao alcance, atras do carro: na rampa ele flutuava ou afundava
      const m = b.pts.length - 1, u = Math.min(m - 1e-6, dk.f * m), k = Math.floor(u), v = k + 1 === b.lip ? b.y[k] : b.y[k] + (b.y[k + 1] - b.y[k]) * (u - k); // labio: degrau seco
      if (y !== null && v <= y) continue;
      y = v;
      if (out) { const p = b.pts[k], q = b.pts[k + 1], d = Math.hypot(q.x - p.x, q.z - p.z) || 1, e = (b.y[k + 1] - b.y[k]) / d, l = Math.hypot(e, 1); out.nx = (-e * (q.x - p.x)) / d / l; out.nz = (-e * (q.z - p.z)) / d / l; out.ny = 1 / l; }
    }
    return y;
  };
  track.terrain = buildTerrain(track);
  for (const b of track.decks) if (b.prof && !b.grade && track.terrain) { // depois do labio (altura 0 do perfil) nao ha tabuleiro: o carro pousa no terreno
    const lip = b.y.indexOf(Math.max(...b.y), 0);
    let k = lip; while (k < b.y.length && b.y[k] > b.y[lip] - 3) k++;
    b.lip = k;
    for (; k < b.y.length; k++) b.y[k] = track.terrain.heightAt(b.pts[k].x, b.pts[k].z);
  }
  return track;
}
