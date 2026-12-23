// Cena da acao grande (1.1.0): camera de cinema ao vivo na TV e nos celulares.
// Fase 1 (tempo da simulacao, em camera lenta): gira devagar em volta da estrutura enquanto as cargas explodem e ela cai.
// Fase 2 (tempo real): sobe e vira para a entrada do desvio, para todo mundo ver por onde seguir.
import { BIG } from '/sim/bigactions.js';

export const CINE = {
  slow: 0.5, // escala de tempo da simulacao durante a fase 1
  after: 0.8, // s (simulacao) depois do desabamento ainda olhando a estrutura
  detour: 1.8, // s (reais) da fase 2
  blendIn: 0.45, blendOut: 0.6, // s reais de transicao com a camera do jogo
};

/** Duracao da fase 1 em tempo de simulacao. */
export function cineSimDur(site) { return BIG.lead + site.charges.length * BIG.gap + BIG.fall + CINE.after; }

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Pose da camera. `simT`: tempo de simulacao desde o inicio; `realD`: s reais na fase 2 (0 enquanto na fase 1).
 * Devolve { x, y, z, lx, ly, lz } (posicao e ponto olhado).
 */
export function cinePose(site, simT, realD, out = {}) {
  const tall = site.bridge ? 3 : site.kind === 'tower' ? 14 : site.kind === 'silo' ? 12 : site.kind === 'building' ? 8 : 3;
  const R = site.bridge ? 62 : 46, cx = site.x, cz = site.z, cy = site.y + tall * 0.5;
  const d1 = cineSimDur(site), u = Math.min(1, simT / d1);
  // do lado de fora da pista, girando ~50 graus durante a demolicao
  const side = site.side || 1, base = Math.atan2(site.nz ?? 0, site.nx ?? 1);
  const a = base + (side > 0 ? 0.55 : Math.PI + 0.55) - u * 0.9;
  const h = 26 - 8 * u;
  let x = cx + Math.cos(a) * R, y = cy + h, z = cz + Math.sin(a) * R;
  let lx = cx, ly = cy, lz = cz;
  if (realD > 0 && site.detourAt) {
    const k = smooth(0, CINE.detour, realD);
    const [dx, dz] = site.detourAt, dy = site.y;
    // acima e atras da entrada do desvio, olhando para ela
    const bx = dx - (dx - cx) * 0.15, bz = dz - (dz - cz) * 0.15;
    x += (bx + (cx - dx) * 0.6 - x) * k; y += (dy + 30 - y) * k; z += (bz + (cz - dz) * 0.6 - z) * k;
    lx += (dx - lx) * k; ly += (dy - ly) * k; lz += (dz - lz) * k;
  }
  out.x = x; out.y = y; out.z = z; out.lx = lx; out.ly = ly; out.lz = lz;
  return out;
}

/** Peso da cena sobre a camera do jogo (0..1) dados os tempos reais desde o inicio e o total. */
export function cineWeight(realT, total) {
  return smooth(0, CINE.blendIn, realT) * (1 - smooth(total - CINE.blendOut, total, realT));
}
