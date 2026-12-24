// Sorteio dos pequenos acontecimentos do Rio ("a cidade age sozinha" no estudo): um a cada 8 a 16 s, sem repetir o último
// acontecimento nem o último setor da volta, e nada nos 15 s seguintes a uma cena grande. Sem Three, para testar no Node.
export const RIO_EVENTS = {
  orla: ['bike', 'cart', 'birds', 'ball'],
  centro: ['bike', 'music', 'birds'],
  morro: ['ball', 'bike', 'birds'],
  mata: ['leaves', 'bike', 'birds'],
};
export const SLOTS = 16; // setores da volta

export class IncidentClock {
  constructor(rnd = Math.random) { this.rnd = rnd; this.wait = 5; this.last = null; this.slot = -1; }
  /** Avança o relógio; `big` = cena grande em andamento. Devolve true quando já pode acontecer algo. */
  tick(dt, big) { this.wait = big ? 15 : this.wait - dt; return this.wait <= 0; }
  /** Candidatos em ordem de sorteio para o trecho `kind` e o setor `slot` ([] = espera mudar de setor). */
  choices(kind, slot) {
    if (slot === this.slot) return [];
    return (RIO_EVENTS[kind] || []).filter((k) => k !== this.last).map((k) => [this.rnd(), k]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
  }
  used(name, slot) { this.last = name; this.slot = slot; this.wait = 8 + this.rnd() * 8; }
}
