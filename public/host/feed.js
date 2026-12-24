// Mural de acoes (canto superior direito da TV), 1.0.0: frases variadas e engracadas, bots incluidos.
// Conta atropelamentos, bichos, cercas, pulos, derrapagens, quem eliminou quem e como, vinganca, morrer duas vezes
// no mesmo lugar, lider que nao larga o primeiro lugar e quem saiu do ultimo para o primeiro.

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const sec = (t) => t.toFixed(1).replace('.', ',');

const KILL = {
  missile: ['{k} mandou um míssil no {v}', '{k} acertou o {v} em cheio', '{v} ganhou um míssil de presente do {k}', '{k} entregou um míssil expresso para o {v}'],
  mine: ['{v} pisou na mina do {k}', '{k} plantou a mina e o {v} colheu', '{v} achou a mina do {k} do pior jeito'],
  trap: ['{k} derrubou uma árvore em cima do {v}', '{v} virou panqueca debaixo da árvore do {k}', '{k} fez a árvore cair bem no {v}'],
  trail: ['{v} passou no fogo do nitro do {k}', '{k} deixou um rastro de fogo e o {v} foi atrás'],
  claw: ['{k} agarrou e explodiu o {v}'],
  laser: ['{k} fritou o {v} no laser', '{k} derreteu o {v} com o laser'],
  barrel: ['{k} explodiu um barril do lado do {v}'],
  pump: ['{k} explodiu o posto com o {v} dentro'],
  dynamite: ['{k} acendeu a dinamite e o {v} pagou'],
  gas: ['{k} explodiu os botijões do lado do {v}', '{k} mandou um botijão no {v}', 'O {v} passou no gás errado, cortesia do {k}'],
  carbomb: ['{k} explodiu o carro parado do lado do {v}', '{k} usou um carro estacionado contra o {v}', 'O {v} levou um carro voando do {k}'],
  _: ['{k} explodiu o {v}', '{k} eliminou o {v}', '{k} mandou o {v} pelos ares'],
};
const RAM = {
  fall: ['{k} empurrou o {v} para o {agua}', '{k} deu um banho no {v}', '{v} foi nadar, cortesia do {k}'],
  chasm: ['{k} jogou o {v} no precipício', '{k} mostrou o precipício para o {v} de perto'],
  offroad: ['{k} tirou o {v} da pista', '{k} mandou o {v} passear no mato'],
  cut: ['{k} deixou o {v} para trás'],
  lava: ['{k} empurrou o {v} na lava', '{v} virou churrasco, empurrado pelo {k}'],
  wave: ['{k} entregou o {v} para a onda'],
  _: ['{k} derrubou o {v}', '{k} tirou o {v} do jogo na batida'],
};
const SOLO = {
  fall: ['{v} caiu no {agua}', '{v} foi nadar', '{v} esqueceu que carro não boia'],
  chasm: ['{v} caiu no precipício', '{v} quis ver o fundo do precipício'],
  cut: ['{v} ficou para trás', '{v} se perdeu do pelotão'],
  mine: ['{v} pisou numa mina'],
  barrel: ['{v} explodiu num barril'],
  missile: ['{v} levou um míssil'],
  trail: ['{v} passou no rastro do nitro'],
  offroad: ['{v} se perdeu no mato', '{v} saiu da pista e não voltou'],
  pump: ['{v} explodiu no posto'],
  dynamite: ['{v} explodiu na dinamite'],
  gas: ['{v} explodiu junto com os botijões', '{v} sentiu cheiro de gás tarde demais'],
  carbomb: ['{v} explodiu com um carro estacionado', '{v} parou do lado do carro errado'],
  stuck: ['{v} ficou preso', '{v} desistiu da vida ali mesmo'],
  wave: ['{v} foi levado pela onda', '{v} tentou surfar sem prancha'],
  lava: ['{v} derreteu na lava', '{v} achou que a lava era asfalto'],
  rock: ['{v} foi esmagado pelas pedras'],
  trap: ['{v} foi esmagado por uma árvore'],
  _: ['{v} explodiu'],
};
const OWN = {
  mine: ['{v} pisou na própria mina', '{v} esqueceu onde deixou a mina'],
  missile: ['{v} acertou o próprio míssil'],
  trap: ['{v} derrubou a árvore em cima de si mesmo'],
  _: ['{v} se explodiu sozinho'],
};
const RUN = ['{k} já atropelou {n} pessoas', 'Alguém segura o {k}: {n} atropelados', 'Os pedestres estão fugindo do {k} ({n})', '{k} não respeita a faixa: {n} pessoas'];
const ANIMAL = ['{k} já acertou {n} bichos', 'Os bichos fogem do {k} ({n})', 'O fazendeiro quer falar com o {k}: {n} animais'];
const FENCE = ['{k} já quebrou {n} cercas', '{k} não acredita em cerca: {n}', 'A conta das cercas vai para o {k} ({n})'];
// Acontecimentos sorteados da Fazenda (ninguem os aciona)
const AUTO = {
  stampede: ['A boiada estourou a cerca!', 'Estouro da boiada: siga pelo rastro do gado', 'O gado resolveu atravessar agora'],
  harvesters: ['Duas colheitadeiras se enroscaram na estrada', 'Colheitadeira contra colheitadeira: ninguém passa'],
  haytruck: ['A carreta de feno tombou!', 'Chuva de fardos na estrada'],
  pipe: ['O cano da irrigação estourou: lama na pista', 'Banho de irrigação: cuidado com a lama'],
  freight: ['Lá vem o trem! Corte pelo pátio da cooperativa', 'Trem na passagem de nível: saia pelo pátio'],
};
const MILE_RUN = new Set([5, 10, 20, 30, 50, 75, 100]), MILE_ANIMAL = new Set([5, 10, 20, 40, 80]), MILE_FENCE = new Set([10, 25, 50, 100]);

export function createFeed({ post, nameOf, hexOf, game }) {
  const runs = new Map(), animals = new Map(), fences = new Map();
  const killedBy = new Map(); // vitima -> quem a eliminou por ultimo (para vinganca)
  const lastDeath = new Map(); // carro -> {x, z}
  let leader = -1, leadT = 0, leadShown = 0;
  const wasLast = new Set(), cameBack = new Set();
  const water = () => (game().track.theme?.kind === 'coast' ? 'mar' : 'rio');
  const say = (tpl, car, v) => post(fill(pick(tpl), v), hexOf(car));
  const count = (map, car, tpl, mile) => {
    const n = (map.get(car) || 0) + 1;
    map.set(car, n);
    if (mile.has(n)) say(tpl, car, { k: nameOf(car), n });
    return n;
  };

  return {
    reset() { runs.clear(); animals.clear(); fences.clear(); killedBy.clear(); lastDeath.clear(); leader = -1; leadT = 0; leadShown = 0; wasLast.clear(); cameBack.clear(); },
    ranOver(car) { return count(runs, car, RUN, MILE_RUN); },
    animal(car) { count(animals, car, ANIMAL, MILE_ANIMAL); },
    fence(car) { if (car >= 0) count(fences, car, FENCE, MILE_FENCE); },

    /** Morte (evento 'dead' do sim). */
    dead(e) {
      const v = nameOf(e.car), agua = water();
      if (e.by >= 0 && e.by !== e.car) {
        const k = nameOf(e.by);
        const tbl = e.how === 'ram' ? RAM : KILL;
        say(tbl[e.cause] || tbl._, e.by, { k, v, agua });
        if (killedBy.get(e.by) === e.car) say(['{k} se vingou do {v}', 'Vingança! {k} devolveu para o {v}', '{k} não esqueceu o que o {v} fez'], e.by, { k, v });
        killedBy.set(e.car, e.by);
      } else if (e.own) say(OWN[e.cause] || OWN._, e.car, { v });
      else say(SOLO[e.cause] || SOLO._, e.car, { v, agua });
      const p = lastDeath.get(e.car);
      if (p && Math.hypot(p.x - e.x, p.z - e.z) < 35) say(['{v} morreu de novo no mesmo lugar', '{v} gostou daquele lugar: morreu lá de novo', '{v} insiste no mesmo erro'], e.car, { v });
      lastDeath.set(e.car, { x: e.x, z: e.z });
    },

    /** Ganho de estilo (evento 'style'): so os momentos grandes viram linha. */
    style(e) {
      const k = nameOf(e.car);
      if (e.kind === 'air' && e.combo >= 3) say(['{k}: {n} pulos seguidos', '{k} não quer mais pisar no chão ({n} pulos)'], e.car, { k, n: e.combo });
      else if (e.kind === 'air' && e.t >= 1.6) say(['{k} voou {t} s', '{k} pediu brevê: {t} s no ar', '{k} ficou {t} s no ar'], e.car, { k, t: sec(e.t) });
      else if (e.kind === 'drift' && e.t >= 2.5) say(['{k} derrapou {t} s sem soltar', '{k} desenhou a curva de lado ({t} s)'], e.car, { k, t: sec(e.t) });
    },

    big(e, site) {
      if (site?.auto) { say(AUTO[site.kind] || [site.name], -1); return; }
      const what = site?.name || 'a estrutura'; if (e.by != null && e.by >= 0) say([`{k} vai mandar ${what} pelos ares`, `{k} vai redesenhar o mapa: adeus, ${what}`, `{k} chamou a demolição: ${what}`], e.by, { k: nameOf(e.by) }); else say([`${what} vai cair!`], -1); },
    bomb(e) { if (e.by != null && e.by >= 0) say(e.kind === 'dynamite' ? ['{k} acendeu a dinamite', '{k} achou que era fogos de artificio'] : e.kind === 'pump' ? ['{k} explodiu o posto', '{k} não vai pagar a gasolina'] : ['{k} detonou um barril', '{k} chutou o barril errado', 'O barril não gostou do {k}'], e.by, { k: nameOf(e.by) }); },
    trap(e) {
      if (e.by == null || e.by < 0) return;
      const lines = { // 1.1.2: frase de acordo com o que caiu
        tree: ['{k} derrubou uma árvore', '{k} gritou madeira!', '{k} abriu caminho na marra'],
        pole: ['{k} derrubou um poste', '{k} cortou a luz do bairro', '{k} jogou um poste na pista'],
        billboard: ['{k} derrubou o outdoor', '{k} acabou com a propaganda', 'Outdoor no chão, cortesia de {k}'],
        tank: ['{k} derrubou a caixa d\'água', '{k} lavou a pista', 'Caixa d\'água no chão: foi {k}'],
        scaffold: ['{k} derrubou o andaime', '{k} embargou a obra', 'Obra parada por culpa de {k}'],
        facade: ['{k} derrubou uma casa', '{k} demoliu a fachada', '{k} mandou o reboco pra pista'],
        tires: ['{k} espalhou pneus na pista', '{k} chutou a pilha de pneus', 'Chuva de pneus, cortesia de {k}'],
        crane: ['{k} soltou o contêiner', '{k} cortou o cabo do guindaste', 'Contêiner na pista! Foi {k}'],
        // Plano 2.0: tipos dos mapas reais
        gas: ['{k} explodiu os botijões', '{k} soltou os botijões voando', 'Botijão pelos ares: foi {k}'],
        rooftank: ['{k} derrubou a caixa d\'água do prédio', '{k} mandou a caixa d\'água do telhado pra pista', 'Choveu caixa d\'água: foi {k}'],
        shopsign: ['{k} derrubou o letreiro', '{k} fechou a loja na marra', 'Letreiro no chão, cortesia de {k}'],
        lamppost: ['{k} derrubou o poste de luz', '{k} deixou a rua no escuro', 'Fio solto na pista: foi {k}'],
        newsstand: ['{k} derrubou a banca de jornal', '{k} espalhou as notícias', 'Jornal voando: foi {k}'],
        stall: ['{k} derrubou a barraca da feira', '{k} fez salada de fruta na pista', 'Xepa na pista, cortesia de {k}'],
        parkedcar: ['{k} explodiu um carro estacionado', '{k} achou a vaga e explodiu', 'Carro parado pelos ares: foi {k}'],
      };
      const name = game().traps?.sites[e.id]?.name; // Rio: cada acao tem nome proprio
      say(lines[e.kind] || (name ? [`${name} no chão: foi {k}`, `{k} acabou com: ${name.toLowerCase()}`] : lines.tree), e.by, { k: nameOf(e.by) });
    },

    /** A cada quadro: lider que nao larga e quem saiu do ultimo para o primeiro. */
    tick(g, dt) {
      if (g.state !== 'RACING') return;
      const rank = g.ranking();
      if (rank.length < 3) return;
      const lead = rank[0].id;
      if (lead !== leader) { leader = lead; leadT = 0; leadShown = 0; } else leadT += dt;
      const mark = Math.floor(leadT / 30) * 30;
      if (mark >= 30 && mark > leadShown) { leadShown = mark; say(['{k} lidera há {n} s', '{k} não larga o primeiro lugar ({n} s)', 'Ninguém alcança o {k}: {n} s na frente'], lead, { k: nameOf(lead), n: mark }); }
      if (g.time > 8) wasLast.add(rank[rank.length - 1].id);
      if (wasLast.has(lead) && !cameBack.has(lead)) { cameBack.add(lead); say(['{k} saiu do último para o primeiro', 'Virada! {k} veio do último lugar', '{k} estava em último e agora lidera'], lead, { k: nameOf(lead) }); }
    },
  };
}
