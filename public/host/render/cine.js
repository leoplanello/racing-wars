// Cena da acao grande (1.1.0, refeita na 2.0): camera de cinema ao vivo na TV e nos celulares.
// Fase 1 (tempo da simulacao, em camera lenta): vista de tres quartos do outro lado da pista, para a queda cruzar o quadro.
//   Enquanto as cargas explodem, olha a estrutura inteira; da ultima carga ao impacto, o olhar desce da estrutura para o
//   ponto da pista onde ela cai e a camera se aproxima e baixa. Ponte: de lado, sobre o rio. Viaduto e passarela: da pista,
//   antes deles, olhando o tabuleiro ceder.
// Fase 2 (tempo real): voa para a pista principal antes da entrada do desvio e olha para dentro dele.
import { bigDur, bigLast, chargeAt } from '/sim/bigactions.js';

export const CINE = {
  slow: 0.5, // escala de tempo da simulacao durante a fase 1
  after: 0.9, // s (simulacao) depois do impacto ainda olhando o entulho
  detour: 2.2, // s (reais) da fase 2
  blendIn: 0.25, blendOut: 0.6, // s reais de transicao com a camera do jogo
};

/**
 * Rio: missil do submarino (`site.launch`), Plano 3.0 item 19. Fases (tempo da simulacao desde o toque):
 *  0 .. SUB.hatch   o submarino emerge e a escotilha abre (o missil ainda dentro, k < 0)
 *  .. SUB.ignite    ejecao a frio: sai da agua na vertical e sobe por inercia, perdendo velocidade, motor apagado
 *  .. site.lead     o motor acende: arco sobre Copacabana ate a favela
 * Escreve a posicao em `out` (out.motor = motor aceso) e devolve a fracao do voo (< 0 antes de sair, 1 no impacto).
 */
export const SUB = { rise: 1.3, hatch: 1.9, ignite: 3.0, coast: 24 };
export const LAUNCH = SUB.hatch;
export function missileAt(site, t, out) {
  const [x0, z0] = site.launch, lead = site.lead ?? 5, y1 = site.y + 7;
  out.motor = false;
  if (t < SUB.hatch) { out.x = x0 + 3; out.z = z0; out.y = -1.5; return (t - SUB.hatch) / SUB.hatch; }
  if (t < SUB.ignite) { // sobe por inercia: v cai linearmente ate parar perto do topo
    const q = (t - SUB.hatch) / (SUB.ignite - SUB.hatch);
    out.x = x0 + 3; out.z = z0; out.y = -1.5 + SUB.coast * (1 - (1 - q) * (1 - q));
    return 0.25 * q;
  }
  const q = Math.min(1, (t - SUB.ignite) / (lead - SUB.ignite)), e = q * q * (1.5 - 0.5 * q), top = -1.5 + SUB.coast;
  out.motor = q < 1;
  out.x = lerp(x0 + 3, site.x, e); out.z = lerp(z0, site.z, e);
  out.y = lerp(top, y1, e) + Math.sin(Math.PI * Math.min(1, e)) * 70;
  return q >= 1 ? 1 : 0.25 + 0.75 * q;
}
const mA = {}, mB = {};

/** Duracao da fase 1 em tempo de simulacao. `site.brief` (Rio): cena de 6 a 8 s, com camera lenta so na queda. */
const BRIEF = { slow: 0.55, fast: 0.9, after: 0.7, detour: 1.9 }, AUTO = 1.1; // `auto` (sorteio da Fazenda): mostra o desvio so de passagem
// 4.0 (item 18): cada estrutura tem a sua duracao: a alta fica mais tempo no ar e na poeira; o missil tem a cena mais longa
const afterOf = (site) => site.launch ? 4.2 : site.brief ? BRIEF.after : CINE.after + Math.min(0.9, (site.tall ?? 10) * 0.025);
const slowOf = (site) => site.launch ? 0.8 : (site.tall ?? 10) > 16 ? 0.38 : (site.tall ?? 10) > 9 ? 0.45 : CINE.slow;
export function cineSimDur(site) { return (site.dur ?? bigDur(site)) + afterOf(site); }
/** Escala de tempo da simulacao no instante `simT` da fase 1. */
export function cineRate(site, simT) {
  if (site?.launch) return simT < (site.dur ?? bigDur(site)) + 0.2 ? slowOf(site) : 0.5; // o cogumelo sobe devagar
  return !site?.brief ? slowOf(site ?? {}) : simT < bigLast(site) - 0.1 ? BRIEF.fast : BRIEF.slow;
}
/** Segundos reais da fase 2 (o desvio). */
export function cineDetour(site) { return site?.auto ? AUTO : site?.brief ? BRIEF.detour : CINE.detour; }
/** Segundos reais que faltam da fase 1. */
export function cineLeft(site, simT) {
  const end = cineSimDur(site);
  if (site.launch) { const td = (site.dur ?? bigDur(site)) + 0.2; return Math.max(0, td - simT) / slowOf(site) + Math.max(0, end - Math.max(simT, td)) / 0.5; }
  const cut = site.brief ? Math.min(end, Math.max(simT, bigLast(site) - 0.1)) : simT;
  return Math.max(0, cut - simT) / (site.brief ? BRIEF.fast : slowOf(site)) + Math.max(0, end - cut) / cineRate(site, end);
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
  if (site.view?.hit) { // enquadramento proprio da queda (Rio: a favela inteira sendo varrida), recuando devagar
    const v = site.view.hit, nuke = site.launch ? smooth(td, cineSimDur(site), simT) : 0, b = 1 + 0.12 * u + 1.9 * nuke; // missil: recua para caber o cogumelo inteiro (~600 u de altura, render/bigactions.js NK)
    [lx, ly, lz] = v.slice(3); x = lx + (v[0] - lx) * b; y = ly + (v[1] - ly) * b - nuke * 200; z = lz + (v[2] - lz) * b; ly += nuke * 270; // recua pelo alvo original (acima dos predios) e so a mira sobe
  }
  if (site.launch && simT < td) { // item 19: o submarino emerge, a escotilha abre, o missil sobe apagado, acende e cruza a orla
    const [sx, sz] = site.launch;
    missileAt(site, simT, mA);
    if (simT < SUB.hatch) { // 1: rente a agua, o casco sobe
      const q = simT / SUB.hatch;
      return shake(site, simT, setOut(out, sx - 30 + q * 6, 3.2 + q, sz - 34 + q * 8, sx + 3, 1.5 + q * 2, sz), 0);
    }
    if (simT < SUB.ignite) { // 2: de perto, a escotilha aberta e o missil saindo da agua, subindo e perdendo forca
      return shake(site, simT, setOut(out, sx - 9, 2.4, sz - 13, mA.x, Math.max(2, mA.y * 0.85), mA.z), 0);
    }
    if (simT < site.lead - 0.7) { // 3: atras do missil, o motor aceso, passando sobre Copacabana rumo ao morro
      missileAt(site, simT + 0.25, mB);
      const dx = mB.x - mA.x, dz = mB.z - mA.z, l = Math.hypot(dx, dz) || 1;
      return setOut(out, mA.x - (dx / l) * 30 + (dz / l) * 9, mA.y + 9, mA.z - (dz / l) * 30 - (dx / l) * 9, mA.x + (dx / l) * 50, mA.y - 10, mA.z + (dz / l) * 50);
    }
    // 4: da favela, o missil chegando (a pose de queda, logo abaixo)
  }
  // 4.0 (item 18): planos com corte seco. A: a estrutura inteira com as cargas; B: de baixo e perto enquanto inclina;
  // C: a queda (a pose de cima); D: rente ao chao, na poeira; o desvio vem na fase 2. Camera sempre sobre a pista.
  if (!site.far && !site.launch && !site.view?.hit && realD <= 0) { // enquadramento proprio (view.hit) fica com a cena toda
    const a1 = Math.max(tl + 0.12, 0.6), b1 = a1 + (td - a1) * 0.5, span = site.bridge || site.over;
    const ox = span ? site.x : site.x - nx * side * Math.abs(site.off ?? 0), oz = span ? site.z : site.z - nz * side * Math.abs(site.off ?? 0);
    const vx = nx * side, vz = nz * side, top = y0 + tall;
    if (site.street) { // viaduto entre predios: todos os planos ao longo da propria rua (nada de camera dentro de predio)
      const q = smooth(0, cineSimDur(site), simT), [back, up, look] = simT < a1 ? [90 - 10 * q, 20, y0] : simT < b1 ? [30, 5, y0 + 2] : simT >= td + 0.25 ? [40 + 6 * q, 7, y0 - 4] : [0, 0, 0];
      if (back) return shake(site, simT, setOut(out, site.x - tx * back, y0 + up, site.z - tz * back, site.x, look, site.z), 1);
    } else if (simT < a1) {
      const q = smooth(0, a1, simT), back = (48 + tall * 0.9) * (1 - 0.12 * q);
      if (site.bridge) setOut(out, site.x + nx * 70 - tx * 30, y0 + 14, site.z + nz * 70 - tz * 30, site.x, y0, site.z);
      else setOut(out, ox - tx * back - vx * hw * 0.5, y0 + 7 + tall * 0.35, oz - tz * back - vz * hw * 0.5, site.x, y0 + tall * 0.45, site.z);
      return shake(site, simT, out, 0.4);
    }
    if (!site.street && site.kind !== 'landslide' && simT < b1) { // encosta: de baixo so se ve ceu (foto r7)
      if (site.bridge) setOut(out, site.x + nx * 42 - tx * 16, y0 + 9, site.z + nz * 42 - tz * 16, site.x, y0 - 1, site.z); // acima do cais, longe o bastante para o tabuleiro caber
      else if (site.over) setOut(out, site.x - tx * 10 + vx * hw * 0.6, y0 + 1.5, site.z - tz * 10 + vz * hw * 0.6, site.x + tx * 4, top, site.z + tz * 4);
      else setOut(out, ox - vx * (hw - 2.5) + tx * (4 + tall * 0.25), y0 + 1.4, oz - vz * (hw - 2.5) + tz * (4 + tall * 0.25), (site.x + ox) / 2, y0 + tall * 0.75, (site.z + oz) / 2);
      return shake(site, simT, out, 1);
    }
    if (!site.street && simT >= td + 0.25) {
      const q = smooth(td + 0.25, cineSimDur(site), simT);
      if (site.bridge) setOut(out, site.x + nx * 26 - tx * 12, y0 + 1 + q * 2, site.z + nz * 26 - tz * 12, site.x, y0 - 4, site.z);
      else setOut(out, ox - tx * (22 + 6 * q) - vx * hw * 0.45, y0 + 3.2 + q, oz - tz * (22 + 6 * q) - vz * hw * 0.45, ox, y0 + 2, oz); // fora da pilha (fundo ~14 u), rente a poeira
      return shake(site, simT, out, 1);
    }
  }
  if (realD > 0 && site.detour) {
    // fase 2: sobe num arco e para na pista principal, antes da entrada do desvio, olhando para dentro dele
    const d = site.view?.way || site.detour, m = site.far || site.brief ? 1 : smooth(0, cineDetour(site) * 0.75, realD); // de longe e no Rio: corte seco, sem atravessar a cidade (o voo passava atras de predio)
    // 4.0: o desvio e visto de cima (inclinacao de ~27 graus ou mais): na cidade a rota nova entra entre predios e, rente a rua,
    // a camera so enxergaria parede (tools/check-cine.mjs)
    const lyD = d.ly ?? (d.cy ?? y0) + 1, cy = Math.max((d.cy ?? y0) + 12, lyD + Math.hypot(d.lx - d.cx, d.lz - d.cz) * 0.5);
    x = lerp(x, d.cx, m); z = lerp(z, d.cz, m); y = lerp(y, cy, m) + Math.sin(Math.PI * m) * 25; // arco alto: passa sobre os telhados
    lx = lerp(lx, d.lx, m); lz = lerp(lz, d.lz, m); ly = lerp(ly, lyD, m);
  } else if (realD > 0 && site.detourAt) {
    const [dx, dz] = site.detourAt, m = smooth(0, CINE.detour, realD);
    x = lerp(x, dx - (dx - site.x) * 0.4, m); z = lerp(z, dz - (dz - site.z) * 0.4, m); y = lerp(y, y0 + 30, m);
    lx = lerp(lx, dx, m); lz = lerp(lz, dz, m); ly = lerp(ly, y0, m);
  }
  setOut(out, x, y, z, lx, ly, lz);
  return realD > 0 ? out : shake(site, simT, out, 1);
}

function setOut(out, x, y, z, lx, ly, lz) { out.x = x; out.y = y; out.z = z; out.lx = lx; out.ly = ly; out.lz = lz; return out; }
/** Tremor da camera nas cargas e no impacto. Funcao do tempo (sem sorteio): TV e celulares tremem igual. */
function shake(site, t, out, k) {
  if (!k) return out;
  const td = site.dur ?? bigDur(site), n = site.charges?.length ?? 0;
  let a = 0;
  for (let i = 0; i < n; i++) { const tc = chargeAt(site, i); if (t > tc) a = Math.max(a, 0.35 * Math.exp(-(t - tc) * 6)); }
  if (t > td) a = Math.max(a, Math.min(1.4, 0.5 + (site.tall ?? 10) / 18) * Math.exp(-(t - td) * 3.5));
  a *= k;
  out.x += Math.sin(t * 71) * a * 0.6; out.y += Math.sin(t * 59 + 1) * a * 0.4; out.z += Math.sin(t * 83 + 2) * a * 0.6;
  out.lx += Math.sin(t * 67 + 3) * a; out.ly += Math.sin(t * 61 + 4) * a * 0.6;
  return out;
}

/** A camera da cena nunca fica abaixo do chao (encosta, morro). `ground(x, z)`: altura do terreno, ou null. */
export function cineGround(v, ground) { const g = ground?.(v.x, v.z); if (g != null && v.y < g + 2.5) v.y = g + 2.5; return v; }

/** Peso da cena sobre a camera do jogo (0..1) dados os tempos reais desde o inicio e o total. */
export function cineWeight(realT, total) {
  return smooth(0, CINE.blendIn, realT) * (1 - smooth(total - CINE.blendOut, total, realT));
}
