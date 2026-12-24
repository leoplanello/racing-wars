// Cena da acao grande (1.1.0, refeita na 2.0): camera de cinema ao vivo na TV e nos celulares.
// Fase 1 (tempo da simulacao, em camera lenta): vista de tres quartos do outro lado da pista, para a queda cruzar o quadro.
//   Enquanto as cargas explodem, olha a estrutura inteira; da ultima carga ao impacto, o olhar desce da estrutura para o
//   ponto da pista onde ela cai e a camera se aproxima e baixa. Ponte: de lado, sobre o rio. Viaduto e passarela: da pista,
//   antes deles, olhando o tabuleiro ceder.
// Fase 2 (tempo real): voa para a pista principal antes da entrada do desvio e olha para dentro dele.
import { bigDur, bigLast } from '/sim/bigactions.js';

export const CINE = {
  slow: 0.5, // escala de tempo da simulacao durante a fase 1
  after: 0.9, // s (simulacao) depois do impacto ainda olhando o entulho
  detour: 2.2, // s (reais) da fase 2
  blendIn: 0.45, blendOut: 0.6, // s reais de transicao com a camera do jogo
};

/**
 * Rio: missil do submarino (`site.launch`). Escreve a posicao em `out` e devolve a fracao do voo (< 0 antes de sair).
 * Sai na vertical da agua e desce sobre a laje no instante da primeira carga.
 */
export const LAUNCH = 0.55;
export function missileAt(site, t, out) {
  const [x0, z0] = site.launch, k = (t - LAUNCH) / ((site.lead ?? 0) - LAUNCH), q = Math.min(1, Math.max(0, k)), e = q * q * (1.6 - 0.6 * q), y1 = site.y + 7;
  out.x = lerp(x0, site.x, e); out.z = lerp(z0, site.z, e); out.y = lerp(0, y1, Math.min(1, q * 1.6)) + Math.sin(Math.PI * Math.min(1, q)) * 62;
  return k >= 1 ? 1 : k;
}
const mA = {}, mB = {};

/** Duracao da fase 1 em tempo de simulacao. `site.brief` (Rio): cena de 6 a 8 s, com camera lenta so na queda. */
const BRIEF = { slow: 0.55, fast: 0.9, after: 0.7, detour: 1.9 }, AUTO = 1.1; // `auto` (sorteio da Fazenda): mostra o desvio so de passagem
export function cineSimDur(site) { return (site.dur ?? bigDur(site)) + (site.brief ? BRIEF.after : CINE.after); }
/** Escala de tempo da simulacao no instante `simT` da fase 1. */
export function cineRate(site, simT) { return !site?.brief ? CINE.slow : simT < bigLast(site) - 0.1 ? BRIEF.fast : BRIEF.slow; }
/** Segundos reais da fase 2 (o desvio). */
export function cineDetour(site) { return site?.auto ? AUTO : site?.brief ? BRIEF.detour : CINE.detour; }
/** Segundos reais que faltam da fase 1. */
export function cineLeft(site, simT) {
  const end = cineSimDur(site), cut = site.brief ? Math.min(end, Math.max(simT, bigLast(site) - 0.1)) : simT;
  return Math.max(0, cut - simT) / BRIEF.fast + Math.max(0, end - cut) / cineRate(site, end);
}

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, k) => a + (b - a) * k;

/**
 * Pose da camera. `simT`: tempo de simulacao desde o inicio; `realD`: s reais na fase 2 (0 enquanto na fase 1).
 * Devolve { x, y, z, lx, ly, lz } (posicao e ponto olhado).
 */
export function cinePose(site, simT, realD, out = {}) {
  const tall = site.tall ?? 10, td = site.dur ?? bigDur(site), tl = bigLast(site);
  const u = smooth(0, cineSimDur(site), simT), k = smooth(tl - 0.15, td + 0.15, simT);
  const tx = site.tx ?? -(site.nz ?? 0), tz = site.tz ?? (site.nx ?? 1), nx = site.nx ?? 1, nz = site.nz ?? 0, side = site.side || 1;
  const hw = site.hw ?? 18, y0 = site.y;
  let x, y, z, lx, ly, lz;
  if (site.far) {
    // barragem: do rio, quase no nivel da agua, recuando enquanto a parede rompe e a onda vem
    x = site.x - 150 - 30 * u; z = site.z + 34 - 20 * u; y = y0 + 34 + 10 * u;
    lx = site.x; lz = site.z; ly = lerp(y0 + tall * 0.7, y0 + tall * 0.35, k);
  } else if (site.bridge && site.street) {
    // viaduto entre predios: a camera fica na propria rua, acima dos carros
    const back = 62 - 12 * u;
    x = site.x - tx * back; z = site.z - tz * back; y = y0 + 17 - 3 * u;
    lx = site.x; lz = site.z; ly = lerp(y0 + 1, y0 - 4, k);
  } else if (site.bridge) {
    // de lado, fora do rio, baixo: o tabuleiro cede, se parte e cai na agua
    const back = 16 - 10 * u, R = 50 - 8 * u;
    x = site.x + nx * R - tx * back; z = site.z + nz * R - tz * back; y = y0 + 9 - 3 * u;
    lx = site.x; lz = site.z; ly = lerp(y0, y0 - 4, k);
  } else if (site.over) {
    // na pista, antes do viaduto e um pouco ao lado: o tabuleiro sobre a cabeca cede e despenca na pista
    const back = 36 - 10 * u;
    x = site.x - tx * back + nx * 12; z = site.z - tz * back + nz * 12; y = y0 + tall * 0.55 + 2 - 1.5 * u;
    lx = site.x; lz = site.z; ly = lerp(y0 + tall, y0 + 1.5, k);
  } else {
    // ao lado: do outro lado da pista, recuado ao longo dela (tres quartos); a estrutura cai na direcao da camera
    const vx = nx * side, vz = nz * side, rx = site.x - vx * Math.abs(site.off ?? 0), rz = site.z - vz * Math.abs(site.off ?? 0);
    // a camera fica sobre a borda de la da pista: a pista corta o quadro na diagonal, na frente da estrutura
    const back = 24 + tall * 0.7 - 8 * u, across = hw - 3;
    x = rx - vx * across - tx * back; z = rz - vz * across - tz * back;
    y = y0 + tall * 0.3 + 4 - (tall * 0.12 + 1) * u;
    // o olhar sai da estrutura (um pouco abaixo do meio, com a pista embaixo) e desce ate a pista onde ela cai
    lx = lerp(site.x - vx * 4, (site.x + rx) / 2, k); lz = lerp(site.z - vz * 4, (site.z + rz) / 2, k); ly = lerp(y0 + tall * 0.33, y0 + 1.5, k);
  }
  if (site.view?.hit) { // enquadramento proprio da fase 1 (Rio: a favela inteira sendo varrida), recuando devagar
    const v = site.view.hit, b = 1 + 0.12 * u;
    [lx, ly, lz] = v.slice(3); x = lx + (v[0] - lx) * b; y = ly + (v[1] - ly) * b; z = lz + (v[2] - lz) * b;
  }
  if (site.launch && simT < site.lead) {
    if (simT < 1.05) { // o submarino emerge na baia e dispara, com a orla e o morro ao fundo
      const [sx, sz] = site.launch, u2 = simT / 1.05; missileAt(site, simT, mA);
      out.x = sx - 34 + u2 * 6; out.z = sz - 46 + u2 * 8; out.y = 9 + u2 * 3; out.lx = sx + 3; out.lz = sz; out.ly = 7 + Math.max(0, mA.y) * 0.45;
      return out;
    }
    if (simT < site.lead - 0.55) { // atras do missil, passando sobre Copacabana rumo ao morro
      missileAt(site, simT, mA); missileAt(site, simT + 0.25, mB);
      const dx = mB.x - mA.x, dz = mB.z - mA.z, l = Math.hypot(dx, dz) || 1;
      out.x = mA.x - (dx / l) * 30 + (dz / l) * 9; out.z = mA.z - (dz / l) * 30 - (dx / l) * 9; out.y = mA.y + 9; out.lx = mA.x + (dx / l) * 50; out.lz = mA.z + (dz / l) * 50; out.ly = mA.y - 10;
      return out;
    }
  }
  if (realD > 0 && site.detour) {
    // fase 2: sobe num arco e para na pista principal, antes da entrada do desvio, olhando para dentro dele
    const d = site.view?.way || site.detour, m = site.far ? 1 : smooth(0, cineDetour(site) * (site.brief ? 0.5 : 0.75), realD); // de longe: corte seco, sem atravessar a cidade
    const cy = (d.cy ?? y0) + 8;
    x = lerp(x, d.cx, m); z = lerp(z, d.cz, m); y = lerp(y, cy, m) + Math.sin(Math.PI * m) * 10;
    lx = lerp(lx, d.lx, m); lz = lerp(lz, d.lz, m); ly = lerp(ly, d.ly ?? (d.cy ?? y0) + 1, m);
  } else if (realD > 0 && site.detourAt) {
    const [dx, dz] = site.detourAt, m = smooth(0, CINE.detour, realD);
    x = lerp(x, dx - (dx - site.x) * 0.4, m); z = lerp(z, dz - (dz - site.z) * 0.4, m); y = lerp(y, y0 + 30, m);
    lx = lerp(lx, dx, m); lz = lerp(lz, dz, m); ly = lerp(ly, y0, m);
  }
  out.x = x; out.y = y; out.z = z; out.lx = lx; out.ly = ly; out.lz = lz;
  return out;
}

/** Peso da cena sobre a camera do jogo (0..1) dados os tempos reais desde o inicio e o total. */
export function cineWeight(realT, total) {
  return smooth(0, CINE.blendIn, realT) * (1 - smooth(total - CINE.blendOut, total, realT));
}
