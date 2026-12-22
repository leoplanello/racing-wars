// Cidade Neon: centro da cidade a noite, chuva fina e neon, ~2 min por volta (~4,4 mil u).
// Grade de quarteiroes com esquinas arredondadas: avenida da largada, rua do mercado, a BALADA (a pista entra num galpao
// escuro com milhares de pessoas dancando dos dois lados e o DJ tocando ao vivo na curva), avenida larga com transito,
// rua do bairro antigo de paralelepipedo e volta a largada. Transito de verdade: carros e taxis andam pela pista e dao
// tranco (ninguem morre); carros estacionados, cones, lixeiras e hidrantes nas calcadas.
import { SURF } from '../track.js';

// cantos da volta (sentido horario na tela) e raio de cada esquina
const CORNERS = [[700, 0, 42], [700, 300, 36], [400, 300, 34], [400, 700, 46], [900, 700, 40], [900, 1000, 42], [-100, 1000, 44], [-100, 0, 40]];
const START = [100, 0];
const CROSS = []; // faixas de pedestre: logo antes e logo depois de cada esquina

/** Retas a cada ~40 u e esquinas em arco: o mesmo desenho de rua reta com esquina redonda da cidade real. */
function grid() {
  const n = CORNERS.length, out = [];
  const tan = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  let prev = START;
  for (let i = 0; i < n; i++) {
    const c = CORNERS[i], nx = CORNERS[(i + 1) % n], R = c[2];
    const din = tan(prev, c), dout = tan(c, i === n - 1 ? START : nx);
    const a = [c[0] - din[0] * R, c[1] - din[1] * R], b = [c[0] + dout[0] * R, c[1] + dout[1] * R];
    CROSS.push([a[0] - din[0] * 9, a[1] - din[1] * 9], [b[0] + dout[0] * 9, b[1] + dout[1] * 9]);
    const l = Math.hypot(a[0] - prev[0], a[1] - prev[1]), k = Math.max(1, Math.round(l / 40));
    for (let q = 0; q < k; q++) out.push([prev[0] + (a[0] - prev[0]) * q / k, prev[1] + (a[1] - prev[1]) * q / k]);
    // arco de 90 graus: centro no canto deslocado para dentro da curva
    const cx = a[0] + (b[0] - c[0]), cz = a[1] + (b[1] - c[1]);
    const a0 = Math.atan2(a[1] - cz, a[0] - cx), a1 = Math.atan2(b[1] - cz, b[0] - cx);
    let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    for (let q = 0; q < 6; q++) { const t = a0 + da * q / 6; out.push([cx + Math.cos(t) * R, cz + Math.sin(t) * R]); }
    prev = b;
  }
  const l = Math.hypot(START[0] - prev[0], START[1] - prev[1]), k = Math.max(1, Math.round(l / 40));
  for (let q = 0; q < k; q++) out.push([prev[0] + (START[0] - prev[0]) * q / k, prev[1] + (START[1] - prev[1]) * q / k]);
  return out.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
}

const points = grid();
// fracao da volta do ponto da pista mais perto de (x, z): os trechos abaixo se ancoram em esquinas, nao em numeros soltos
const CUM = [0];
for (let i = 1; i <= points.length; i++) { const a = points[i - 1], b = points[i % points.length]; CUM.push(CUM[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
const LAP = CUM[points.length];
function fr(x, z) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
    const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
    const d = Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z);
    if (d < bd) { bd = d; best = (CUM[i] + u * Math.sqrt(l2)) / LAP; }
  }
  return Math.round(best * 10000) / 10000;
}

// trechos da volta
const MARKET = [fr(700, 60), fr(700, 260)];       // rua do mercado (barracas e gente na calcada)
const CLUB = [fr(400, 330), fr(640, 700)];        // dentro da balada (galpao), com a curva do DJ no meio
const DJ = fr(400, 700);                          // cabine do DJ na parte de fora da curva
const AVE = [fr(860, 1000), fr(-60, 1000)];       // avenida larga com transito
const OLD = [fr(-100, 960), fr(-100, 60)];        // bairro antigo: paralelepipedo, rua mais estreita
const TAIL = [fr(-60, 0), fr(660, 0)];            // avenida da largada

// faixa de transito: pontos a cada ~0,4% da volta (o caminho dos carros segue a rua e as esquinas)
function lane(a, b, d) {
  const out = [], st = b >= a ? 0.004 : -0.004;
  for (let f = a; st > 0 ? f <= b : f >= b; f += st) out.push([Math.round((((f % 1) + 1) % 1) * 10000) / 10000, d]);
  return out;
}

const objects = [];
// carros estacionados no acostamento das avenidas largas (solidos: quem bate para)
for (const [a, b, side] of [[AVE[0] + 0.01, AVE[1] - 0.01, 1], [AVE[0] + 0.02, AVE[1] - 0.02, -1], [TAIL[0] + 0.02, TAIL[1] - 0.04, -1]]) {
  for (let f = a; f < b; f += 0.0105) if (Math.sin(f * 917) > -0.35) objects.push({ type: 'oldcar', at: [Math.round(f * 10000) / 10000, side * 15.6] });
}
// semaforos e placas nas esquinas fora da balada
for (const [x, z] of [[700, 0], [700, 300], [900, 700], [900, 1000], [-100, 1000], [-100, 0]]) {
  const f = fr(x, z);
  objects.push({ type: 'light', at: [(f + 0.012) % 1, 'R'], inset: 0.9 }, { type: 'sign', at: [(f + 0.998) % 1, 'L'], inset: 0.8 });
}
for (const f of [0.03, TAIL[1] - 0.02, (AVE[0] + AVE[1]) / 2, OLD[0] + 0.03]) objects.push({ type: 'busstop', at: [f, 'L'], inset: 2.0 });
// placas altas de neon nas calcadas
for (let f = 0.01; f < 1; f += 0.037) if (f < CLUB[0] - 0.01 || f > CLUB[1] + 0.01) objects.push({ type: 'neonsign', at: [Math.round(f * 10000) / 10000, (Math.round(f * 100) % 2 ? 'L' : 'R')], inset: 0.5 });
// obra na avenida: cones fechando metade da pista, como desvio de verdade
for (let q = 0; q < 10; q++) objects.push({ type: 'cone', at: [Math.round((AVE[0] + 0.12 + q * 0.0022) * 10000) / 10000, q % 2 ? 4 : -4] });

export default {
  traps: [], // 0.9.0: arvore que cai nao combina com o deserto nem com a cidade (outras armadilhas virao)
  id: 'city',
  name: 'Cidade Neon',
  scale: 1,
  halfWidth: 13,
  verge: 2.5, // calcada
  boundary: 'wall',
  baseSurface: SURF.ASPHALT,
  wallStyle: 'building', // fachadas dos dois lados (muro solido)
  laps: 3,
  points,
  widths: [
    { from: AVE[0], to: AVE[1], hw: 18, blend: 40 },  // avenida larga com faixa de estacionamento
    { from: OLD[0], to: OLD[1], hw: 10, blend: 30 },  // bairro antigo
    { from: CLUB[0], to: CLUB[1], hw: 12, blend: 20 }, // corredor da pista de danca
  ],
  surfaces: [{ from: OLD[0], to: OLD[1], type: SURF.STONE }],
  hills: [
    { from: fr(900, 780), to: fr(900, 780), height: 2.4, rise: 22, fall: 0, rails: false, add: true }, // lombada na descida para a avenida
  ],
  boxGroups: [0.06, MARKET[0] + 0.02, (CLUB[0] + CLUB[1]) / 2, AVE[0] + 0.06, AVE[1] - 0.08, OLD[0] + 0.08, OLD[1] - 0.04],
  props: [
    { type: 'lamp', every: 34, from: CLUB[1] + 0.005, to: CLUB[0] - 0.005, side: 0 },
    { type: 'hydrant', every: 150, from: CLUB[1] + 0.01, to: CLUB[0] - 0.01, side: 0 },
  ],
  objects,
  scenery: { trees: 0, rocks: 0, houses: 0 },
  // transito: carros e taxis andando na mao da pista (os pilotos ultrapassam) e alguns na contramao da avenida
  movers: [
    // sai da balada pela rua de tras, da a volta pela cidade e some de novo antes da porta (caminho aberto)
    { kind: 'traffic', path: lane(CLUB[1] + 0.012, CLUB[0] - 0.014 + 1, 6.5), open: true, gap: (CLUB[1] - CLUB[0]) * LAP, count: 12, spacing: 300, speed: 19, r: 2.0, effect: 'jolt', kick: 12, slow: 0.45 },
    { kind: 'traffic', path: lane(AVE[1] - 0.01, AVE[0] + 0.01, -11), pingPong: true, count: 5, spacing: 70, speed: 15, r: 2.0, effect: 'jolt', kick: 14, slow: 0.4 },
  ],
  living: {
    people: [
      { from: MARKET[0], to: MARKET[1], count: 46, outfit: 'clubber', d0: -2.3, d1: -0.6, walkR: 0 },
      { from: TAIL[0], to: TAIL[1], count: 40, outfit: 'clubber', d0: -2.3, d1: -0.6 },
      { from: AVE[0], to: AVE[1], count: 50, outfit: 'townsfolk', d0: -2.3, d1: -0.6 },
      { from: OLD[0], to: OLD[1], count: 34, outfit: 'vendor', d0: -2.3, d1: -0.6 },
      { from: CLUB[0] - 0.012, to: CLUB[0] - 0.002, count: 30, outfit: 'clubber', d0: -2.3, d1: -0.6 }, // fila na porta da balada
    ],
  },
  breakables: [
    { from: CLUB[1] + 0.01, to: CLUB[0] - 0.015, count: 120, types: ['trashcan', 'smallcrate', 'cone', 'hydrant', 'tires'], d0: -2.2, d1: -0.4 },
  ],
  crosswalks: CROSS.map(([x, z]) => fr(x, z)).filter((f) => f < CLUB[0] - 0.01 || f > CLUB[1] + 0.01),
  club: { from: CLUB[0], to: CLUB[1], dj: DJ, roof: 16 },
  theme: {
    kind: 'city',
    night: true,
    sky: ['#04050d', '#0d1030', '#2a1640'],
    fog: [0x120e24, 120, 620],
    hemi: [0x7f8fdc, 0x3a2c4a, 1.05],
    sun: [0x8fa4ff, 0.9, -60, 120, 40],
    exposure: 1.35,
  },
};
