// Camera de kart no celular (1.2.3): fica ligada a corrida toda, escurecida; clareia e ganha borda vermelha so com o carro
// fora da pista. Aqui so a histerese do "fora da pista", para o aviso nao piscar na beirada. Puro (sem DOM nem Three).

export const KART_OFF = {
  onT: 0.05, // s fora antes de clarear
  offT: 0.35, // s de volta na pista antes de escurecer
};

/** Estado por jogador. */
export const newKartOff = () => ({ off: false, t: 0 });

/** Avanca a histerese com `out` = fora da pista agora. Devolve o estado. */
export function kartOffStep(st, out, dt) {
  st.t = out !== st.off ? st.t + dt : 0;
  if (st.t >= (st.off ? KART_OFF.offT : KART_OFF.onT) - 1e-6) { st.off = !st.off; st.t = 0; }
  return st.off;
}
