// Ordem do seletor de pistas no menu (pedido do Leonardo, 2.x): Rio de Janeiro, Fazenda e Passo da Montanha primeiro,
// o resto na ordem de sempre. Vale para as V1 tambem (pelo id original da definicao). A ordem da campanha/playlist
// continua a de TRACKS: so o que aparece no menu muda.
export const FIRST_TRACKS = ['rio', 'fazenda', 'mountain'];

export function menuRank(t) {
  const i = FIRST_TRACKS.indexOf(t.def?.id ?? t.id);
  return i < 0 ? FIRST_TRACKS.length : i;
}

/** Lista visivel do menu: fileira com estilo primeiro, depois Rio/Fazenda/Passo, o resto, o Campo de Provas e por ultimo as pastas. */
export function sortMenu(list) {
  return list.slice().sort((a, b) => (a.row || 0) - (b.row || 0) || menuRank(a) - menuRank(b) || !!a.folder - !!b.folder || (a.id === 'lab') - (b.id === 'lab'));
}
