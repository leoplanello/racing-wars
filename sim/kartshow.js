// Quando a camera de kart aparece no celular (1.2): exatamente quando o carro some da TV, e some quando ele volta.
// Puro (sem DOM nem Three): o host passa a matriz view-projection da camera que a TV desenha de verdade.
//
// "Sumiu da TV" = fora do quadro (todos os pontos do carro alem da borda, por tras, pelos lados ou pela frente),
// coberto (predio, celeiro, morro entre a camera da TV e o carro), fora da pista, no atalho ou no tunel.
// Histerese: liga depois de `onT` sumido; desliga so depois de `offT` com o carro bem dentro do quadro (`back`).

export const KART_SHOW = {
  out: 1.02, // |ndc| alem disso = fora do quadro (1 = borda da tela)
  back: 0.92, // volta a contar como visivel so dentro disso
  onT: 0.1, // s sumido antes de ligar
  offT: 0.35, // s visivel antes de desligar
  half: 1.9, // meio comprimento do carro: frente e traseira tambem precisam sair do quadro
  carY: 0.6, // altura do ponto medido acima do chao do carro
  occR: 1.8, // so cobrem objetos grossos (predio, celeiro, silo, casa); arvore e poste nao
  occN: 12, // amostras no raio camera -> carro
};

/** Estado por jogador. */
export const newKartShow = () => ({ hid: false, t: 0 });

/** Coordenadas de tela (-1..1) pela matriz `m` (16 numeros, coluna a coluna, como Matrix4.elements). d <= 0: atras da camera. */
export function ndcOf(m, x, y, z, out = { nx: 0, ny: 0, d: 0 }) {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  out.d = w;
  if (w <= 1e-6) { out.nx = 0; out.ny = 0; return out; }
  out.nx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w;
  out.ny = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
  return out;
}

/** Quanto o ponto esta fora do quadro: <1 dentro, >1 fora (9 = atras da camera). */
export function edgeOf(m, x, y, z) {
  const o = ndcOf(m, x, y, z, _o);
  return o.d <= 0.05 ? 9 : Math.max(Math.abs(o.nx), Math.abs(o.ny));
}
const _o = { nx: 0, ny: 0, d: 0 }, _q = [];

/** Algo grosso e solido (ou o relevo) entre a camera (cx,cy,cz) e o ponto (x,y,z)? */
export function sightBlocked(track, cx, cy, cz, x, y, z) {
  const N = KART_SHOW.occN, sc = track.scenery, ter = track.terrain;
  for (let i = 2; i < N; i++) { // a partir do carro: as primeiras amostras ficam na propria pista
    const f = i / N, px = x + (cx - x) * f, py = y + (cy - y) * f, pz = z + (cz - z) * f;
    if (ter && ter.heightAt && py < ter.heightAt(px, pz) - 1) return true;
    if (sc && sc.query) {
      for (const c of sc.query(px, pz, 8, _q)) {
        if (c.dead || c.r < KART_SHOW.occR || c.kind === 'tree') continue;
        if (py < (c.top ?? 0) && Math.hypot(c.x - px, c.z - pz) < c.r) return true;
      }
    }
  }
  return false;
}

/**
 * O carro `c` esta fora da TV? Devolve { gone, seen }: `gone` = sumiu de vez; `seen` = bem visivel (dentro de `back`).
 * Entre os dois (na borda) a histerese mantem o estado anterior. `flags` = fora da pista, atalho ou tunel.
 */
export function tvSight(track, m, cam, c, flags) {
  const K = KART_SHOW, y = (c.y || 0) + K.carY, fx = Math.cos(c.h || 0) * K.half, fz = Math.sin(c.h || 0) * K.half;
  const e0 = edgeOf(m, c.x, y, c.z), e1 = edgeOf(m, c.x + fx, y, c.z + fz), e2 = edgeOf(m, c.x - fx, y, c.z - fz);
  const out = Math.min(e0, e1, e2) > K.out;
  // coberto: o centro e as duas pontas atras de algo grosso
  const hid = !out && cam && sightBlocked(track, cam.x, cam.y, cam.z, c.x, y, c.z)
    && sightBlocked(track, cam.x, cam.y, cam.z, c.x + fx, y, c.z + fz) && sightBlocked(track, cam.x, cam.y, cam.z, c.x - fx, y, c.z - fz);
  return { gone: !!flags || out || hid, seen: !flags && !hid && e0 < K.back, edge: e0, covered: !!hid };
}

/** Avanca a histerese: liga depois de `onT` sumido, desliga depois de `offT` bem visivel. */
export function kartShowStep(st, sight, dt) {
  const K = KART_SHOW;
  if (!st.hid) {
    st.t = sight.gone ? st.t + dt : 0;
    if (st.t >= K.onT - 1e-6) { st.hid = true; st.t = 0; }
  } else {
    st.t = sight.seen ? st.t + dt : 0;
    if (st.t >= K.offT - 1e-6) { st.hid = false; st.t = 0; }
  }
  return st.hid;
}
