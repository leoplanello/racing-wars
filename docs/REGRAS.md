# Regras do jogo

## Música

Cada partida (cada pista de um campeonato conta como uma) sorteia uma faixa, diferente da anterior, que toca em loop sem emenda até o fim. No milharal da Farm Jump entra a faixa do milharal, e a sorteada volta na saída.

## Sala e largada

- **Modelo do carro**. Cada piloto escolhe entre picape, muscle, buggy e van em **Perfil**, no celular, ou com **X** no lobby, quando joga pelo teclado. Os quatro têm o mesmo tamanho, peso e velocidade: muda só a aparência. Quem não escolhe recebe um modelo conforme o número de piloto. A escolha fica salva no aparelho.
- **Cor do carro**. No celular, abra **Perfil**, escolha **Cor do carro** e toque em **Pronto**. A escolha fica salva no aparelho. Selecione **Do piloto** para voltar à pintura original. No lobby, use **K** para entrar pelo teclado e **V** para trocar a pintura. A cor do controle e a do placar continuam as mesmas.
- **Motores**. Cada piloto tem um timbre próprio, independente da pintura. O áudio simula cinco marchas e ré. O giro cai quando o carro sobe uma marcha e dá um salto curto nas reduções. A troca é automática e não muda a velocidade nem os controles. Quando a velocidade estabiliza, o ronco desaparece. A derrapagem acompanha os pneus no chão. O jogo prioriza até seis carros visíveis e ajusta o volume e a posição estéreo conforme a câmera.

A sala aceita até **30 pilotos** entre celulares, teclado e bots. Até 16 carros largam em duas colunas. A partir de 17, o jogo procura um trecho largo para alinhar quatro carros por fila e manter o grupo na câmera. A classificação mostra as 30 posições. Na corrida, os oito primeiros pontuam.

## Objetivo
Ser o último carro vivo em cada rodada e chegar a **20 pontos**, ou ter mais pontos quando o líder completar **3 voltas**.

## Câmera e eliminação
- Câmera de **perseguição** alta, mas ainda inclinada (44°; ajustável no debug), sempre **atrás** do pelotão. A câmera segue a **média de todos os carros** (posição, velocidade e rumo da pista no ponto médio), com a âncora baixa na tela para mostrar **bastante pista à frente**; o zoom afasta para caber o primeiro e o último carro. A câmera dá zoom out para caber o último carro, até um **limite fixo**; ela sobe e desce com o terreno (rampas, plateau) e não treme com as batidas: a âncora segue o líder devagar na lateral, o rumo e o zoom têm zona morta, e o tremor de explosões é suave e tem teto. Em todas as pistas: mais perto (altura 12 e 21° com o pelotão junto; espalhado até 44 e 31°); com os carros escondidos em lavoura alta (milharal, girassol, trigo; detectado pelas lavouras que a pista já tem, `tallCover` em `sim/farm.js`) a câmera sobe até 24 e inclina até 9° a mais, aos poucos; quando há algo destrutível à frente do líder (estrutura, árvore, objeto ou barril) fora do quadro, a câmera gira e sobe um pouco para mostrá-lo, sem tirar o líder nem o pelotão do quadro.
- Passando do limite, a câmera favorece o líder. **Ninguém é eliminado por estar na frente**; só explode quem fica para trás (sai pela borda de baixo), e **não na hora**: quem sai do quadro vê a contagem no círculo vermelho da TV e "VOLTE PARA A TELA! N" no celular, e tem **3 s** (`RULES.cutWarn`) para voltar. De volta à tela (ou num atalho) a contagem para, e o aviso só some depois de 1 s (`RULES.cutBack`), para não piscar. Dentro de um **atalho** ou de um **caminho de volta** (ravina rasa) ninguém explode por sair do quadro.
- **Sair da pista** (1.0.0): quem se afasta mais de ~10 u da borda vê a contagem de **6 a 1** na TV e no celular (`RULES.offWarn`). A câmera da TV não vai atrás dele: continua no pelotão. No celular a câmera de kart fica clara, com borda vermelha, para ajudar a voltar. Enquanto essa contagem corre, a de sair da tela (3 s) não conta; ela recomeça quando o carro volta para a pista. Se não voltar em 6 s, ou se for longe demais, o carro explode. Árvores, pedras e casas são sólidas e as cercas quebram. Na ponte as vigas são sólidas; cair no rio afunda o carro.
- **Carros explodidos viram carcaças** que ficam no mapa (escuras, soltando fumaça) e **continuam sólidas**: batem nos outros, no cenário e nos muros, e **ficam na pista por uma volta** (veja Largada e destroços). A carcaça **mantém a velocidade** do carro (o motor "preso" ainda empurra ~1 s), é **~2,5× mais pesada** e capota e rola pela física, sem animação fixa. Os 4 **pneus saem do carro** como corpos físicos (veja Efeitos).
- **Pelotão junto** (`CATCHUP` em `sim/game.js`, `CAR.pack*`): a aceleração muda aos poucos conforme a distância ao meio do pelotão, medida pela rota oficial (desvios e atalhos incluídos). A menos de 6 u do meio nada muda; a 40 u o ajuste é total. Quem está muito atrás acelera **35% mais** e chega a uma velocidade até **14% maior**; quem está muito na frente acelera **25% menos** e perde até **3%** de velocidade. Vale igual para jogadores e bots, não mexe no nitro nem no vácuo e substitui o antigo bônus de +20% do retardatário.
- Um marcador pulsante com a contagem avisa que um carro está perto de ser cortado ou está fora da pista.
- **Perigos**. Observe a espuma, o vapor e as sombras. Os avisos dão tempo de desviar e não causam dano. Os bots também procuram o lado seguro. Escudo e imortalidade protegem contra os perigos temporizados. Manadas, trens e animais seguem trajetórias contínuas.
- **Câmera da TV (1.2.5).** É sempre a compartilhada: a tela dividida e a tecla C saíram; a câmera de kart só existe no celular. O **último carro** que ainda está na corrida fica perto da base da tela (`leaderNy`). A câmera aponta dele para a pista ~62 u à frente do líder (`yawLook`), então vira para a curva antes de ela chegar. O pelotão inteiro cabe dos lados. Quando ele se espalha (nitro), ela sobe, afasta e olha mais de cima (`spreadH`, `pitchMax`); lavoura alta, árvore ou casa na frente de um carro também a fazem subir. O que dá para destruir à frente entra no quadro; sem isso, um ponto bonito do cenário (`sim/viewpoints.js`). Com uma estrutura derrubada, ela segue o desvio (`camera.detours`). Medir: `node tools/cam-check.js` (`DOWN=1` testa os desvios); fotos: `node tools/shot-cam-all.mjs`.
- **Quem é cortado.** Só quem ficou a mais de 125 u do líder (`spreadMax`) ou se perdeu a mais de 60 u do lado (`sideMax`), e saiu da tela por 4 s. Enquanto a câmera ainda conta com o carro ele nunca é cortado. A ajuda de velocidade a quem está atrás depende da distância até o líder (`CATCHUP`, 32 a 78 u).
- **Atalho (1.2.5).** Dentro de um atalho, já fora da pista principal, ninguém morre por arma, explosão ou perigo da pista (cair no vazio ainda conta). A câmera da TV segue os outros e o celular fica claro, sem borda. Parado mais de 5 s, a proteção acaba. O desvio de uma estrutura derrubada não conta como atalho.
- **Seleção de mapas (1.2.6).** Duas fileiras, todas na tela sem rolar: em cima os mapas com pontos de estilo (V2, Rio, Campo de Provas), embaixo os sem (V1). Os mapas ficam pequenos e o escolhido cresce; a foto dele enche o fundo. Cima e baixo trocam de fileira no mesmo mapa. Fotos: `tools/shot-menu.mjs`; conferir: `tools/check-menu.mjs`.
- **Pista sem estilo (1.2.6).** Com `noStyle: true` na definição, ninguém junta ponto, não há coisas para derrubar nem ação grande, e o botão do meio some do celular. Poderes, perigos e atalhos continuam.
- **Pistas V1 e V2 (1.2.5).** As seis pistas antigas ficam guardadas sem alteração (`sim/tracks/<id>-v1.js`, cópias da 1.2.1). **Não editar.** Mapa reformulado entra como V2, V3...

## Rodadas
1. Contagem regressiva **3-2-1-GO**; carros travados até o GO.
2. Rodada em andamento: mortos ficam de fora (sem respawn individual).
3. Quando sobra **1 carro vivo** (ou 0), o jogo congela, a câmera dá um zoom rápido no sobrevivente por **0,5 s**, e os pontos são aplicados.
4. Nova contagem 3-2-1: **todos renascem ao mesmo tempo**, na pista, um pouco **antes** de onde o sobrevivente estava.

## Bots
Três dificuldades, escolhidas no lobby (**G** ou ▲▼; no celular Master, ▲▼):
- **Fácil**: lento, mais ruído, reflexo mais lento e **o bot que está na frente comete erros** de vez em quando (sai da linha ou "dorme" numa curva). Além disso, se um bot fica **mais de 5 s na frente** do grupo (só quando não há jogador real), ele **alivia o ritmo** até o grupo chegar perto (`DIFFICULTY.easy.rubber`).
- **Fácil e Médio — bot à frente dos jogadores reais**: o bot que abre vantagem sobre o jogador humano mais adiantado (Fácil > 0,8 s, Médio > 1,3 s) **reduz a velocidade** (60% / 75% do cruzeiro) até o humano chegar perto (`rubber.humanGap`, `rubber.humanThrottle`). No Difícil não há essa ajuda.
- **Todos os bots** desviam de carros (inclusive na mesma velocidade, e lado a lado) e têm **controle alto na largada** (reflexo rápido e desvio reforçado nos primeiros segundos).
- **Médio**: o padrão.
- **Difícil**: preciso, antecipa mais, usa itens cedo e quase não erra.
Os bots seguem a linha de corrida (por dentro das curvas), desviam de carros, carcaças, pneus soltos, minas e árvores, evitam a borda do plateau e do precipício, **seguram a faixa da vaga na largada e no spawn** (largada organizada) e escolhem faixas menos cheias.

## Pontuação
Todos começam com **5** pontos (mínimo 0, máximo 20).

| Situação na rodada | Pontos |
| :--- | :---: |
| Sobrevivente | +2 |
| Penúltimo a morrer | +1 |
| Primeiro a morrer | −2 |
| Demais mortos | −1 |

Com 2 jogadores: sobrevivente +2, outro −2. Se os últimos caírem juntos, o último a morrer conta como sobrevivente.
**Fim da partida**: alguém chega a 20 (vitória imediata) ou o líder completa 3 voltas (vence quem tem mais pontos; desempate pela ordem de chegada). A volta de todos passa a ser a do sobrevivente a cada nova rodada.

## Carros e física
- Picapes 4x4 de brinquedo, ~30% menores que na v0.2, em pistas largas.
- **Hitbox**: o casco de colisão é de 6 círculos (~3,6 × 2,56 u) e cobre o corpo **e as 4 rodas**: carros lado a lado, ou batendo roda com roda, não se atravessam. Pneus soltos também são sólidos (têm hitbox).
- **Tração 4x4, direção dianteira**: modelo de bicicleta dinâmico com pneus que saturam. O motor empurra os dois eixos (`CAR.frontDrive` = 25% na frente) e cada eixo consome o próprio atrito lateral, então acelerar forte em piso escorregadio ainda faz o carro escapar, mas arranca mais rápido. Há um controle de tração que tira o pé quando o carro derrapa. **Drift estável**: em curva forte (volante > ~55%) e acima de ~22 u/s a traseira perde até 20% da aderência (`CAR.driftLoss`), deixando o carro rodar de lado (desde a 1.6.2, deslize de ~5° com o volante cheio e ~4–7° com nitro; antes 13° e 16–19°; a rigidez da traseira, `CAR.alphaSatR` 0,1, é o que mais pesa). Sem um limite, essa perda criava um giro descontrolado: o torque de guinada nunca zerava, o ângulo de deslize passava de 30°, o giro dobrava, a velocidade caía e o carro levava ~1,7 s para voltar. Por isso há três travas: (1) **auto-limite** — a perda encolhe conforme o ângulo de deslize cresce (plena até `CAR.betaLo` 0,14 rad, nenhuma em `CAR.betaHi` 0,35 rad), o que dá um equilíbrio estável; (2) **contra-esterço** — volante para o lado do deslize devolve a aderência da traseira na hora (a inversão do giro leva ~0,13 s); (3) amortecimento do giro pelo ângulo de deslize (`CAR.slipDamp` 40). A perda entra e sai aos poucos (`car.drift`, sem degrau); o controle de tração só tira parte do pé (mínimo 55%); com nitro o efeito cai a 40%. **Direção em velocidade**: o auxílio de direção limita o volante pela aderência (`CAR.gripAssist` 1,75 × `mu` × `CAR.g` 122; cruzeiro 40,2 u/s e nitro 59,4), o que dá, segurando a seta em cruzeiro, raio ~10 no asfalto e 90° em ~0,66 s; as pistas pedem raio mínimo de 18 a 21. `node tools/dyn.js` mostra raio × velocidade. Pneus firmes (saturação menor). `node tools/dyn.js` mostra o cenário (deslize, recuperação e inversão). **Batida lateral escorregadia**: o atrito entre carros é mínimo (`CAR.carFriction`) e, em contato de lado, os dois ganham um empurrão leve para se afastar (`CAR.sideSlide`), então um não fica grudado no outro.
- Direção **progressiva**: o volante enche enquanto a seta fica apertada (`CAR.steerIn`, ~0,35 s até o máximo no cruzeiro e mais devagar com nitro, `CAR.steerSlow`) e volta ao centro em menos de 0,02 s ao soltar (`CAR.steerOut`). No cruzeiro, um toque de 60 ms corrige pouco mais de 1°, um de 200 ms vira ~14° e segurar 1 s vira ~155°. Celular e teclado dão o mesmo comando.
- **Borda da pista** (1.6.2): em toda volta com relevo, uma rampa de terra de ~14 u liga a borda ao terreno, igual na colisão e no desenho. Sair e voltar levanta o carro conforme a inclinação real do piso, sem trampolim. Trecho alto do Rio e cabeceiras das pontes da Europa têm mureta sólida; cerca branca de madeira sempre quebra e deixa passar.
- Quem é atingido (whomp, batidas) **gira de verdade** e fica virado para onde parou: **não há auto-correção** do rumo.
- **Roda traseira**: bater na traseira de um carro faz ele perder aderência atrás por ~0,5–1 s e rodopiar com facilidade.
- O ângulo do volante é limitado pela aderência (auxílio de direção): só esterçar não faz o carro rodar.
- **Colisões de corpo rígido**: cada carro tem massa e inércia. Bater por trás empurra o da frente, bater de lado o faz girar. Carro em nitro é bem mais pesado (`CAR.boostMass`): empurra quem está na frente para trás do enquadramento, eliminando-o. **Carros encostados não se prendem** (de lado, o carro desliza e se solta). **Bater na roda de trás de um carro o faz girar** (`CAR.rearSpin`, F4): a separação usa a normal média de todos os círculos em contato, o atrito entre carros é baixo e carcaça empurrada acorda.
- **Nitro = alto controle**: com nitro a aderência (`CAR.boostGrip`) e o esterço em alta velocidade (`CAR.boostSteer`) são próprios (2 e 0,9) e a tração toma menos do círculo de atrito: o carro vira mais rápido e quase não desliza (3° no asfalto, 5° na terra).
- **Raspar** (`scrape` e `scrapeStep` em `sim/car.js`): parede de pista ou de desvio, barranco, árvore, pedra e casa só tiram a velocidade contra elas; a que corre ao longo fica quase toda, e o nariz se alinha aos poucos. De frente, o carro continua empurrando e desliza para o lado da seta, do rumo da pista ou do meio dela. Se esse lado não abrir em 0,8 s, tenta o outro. **O carro nunca engata ré sozinho**, nem o bot. O que explode em alta velocidade (entulho de ação grande) continua explodindo.
- **Altura de verdade**: o carro tem altitude, gravidade e estado **no ar** (sem tração nem esterço, só inércia). Em rampas ele decola com a velocidade vertical da subida; **o carro nunca entra no chão**. Pouso muito forte (queda do plateau) capota; o impacto é medido relativo ao piso (normal da superfície) e quem decolou de uma rampa aguenta um pouso ~35% mais forte, então saltos de rampa não capotam. Carros em alturas diferentes não se tocam, e quem está no chão **bate** na lateral de uma área alta em vez de subir nela.
- Superfícies: asfalto (aderência 1,0), pedra (0,95), terra e madeira (0,85).

## Copas
| Copa | Caixas de item | Foco |
| :--- | :--- | :--- |
| Fast Cup | nenhuma | condução limpa |
| Super Cup | moderadas | corrida + itens |
| War Cup | muitas | combate |

## Itens
Caixotes de madeira com símbolo azul brilhante (grupos de 5 na War Cup e de 3 na Super Cup) dão um item **sorteado de forma uniforme**, um por vez. O poder guardado **fica montado no carro** (visível para todos) até ser usado. No celular, toque no botão de ação.
- **Míssil** (míssil armado no teto): muito rápido e **sempre em linha reta** (não persegue). O carro atingido **explode**. Quem está na linha de tiro ouve um alarme e o celular vibra.
- **Nitro** (turbina atrás + aerofólio grande): ~2 s de velocidade muito alta. Não dá invulnerabilidade. Deixa um **rastro de fogo curto e colado no carro** (~0,3 s, uns 15 u): qualquer outro carro que cruzar o rastro **explode** (o dono é imune). A **turbina e o aerofólio ficam montados até o nitro acabar**.
- **Magnético** (cubo azul em cima do carro): onda de choque de **curto alcance** com força **exponencial** na distância (`F = P·e^(−d/λ)`). Quem está colado é empurrado e dá um **pulinho** (sai do chão); **alcance grande (~30 u)** e força bem maior (`WHOMP`); só na borda do alcance quase não sente. O carro **mantém o rumo**: não entra em atordoamento nem rodopia (giro limitado); só carcaças e pneus soltos recebem o impulso físico completo. Ganha domo de energia, anéis e raios elétricos.
- **Poderes afetam o cenário**: míssil, bomba e Whomp (até `WHOMP.sceneryRadius`) **derrubam árvores e pedras** (o colisor some; voltam na rodada seguinte) e **quebram cercas** no raio; o míssil explode ao bater em árvore/pedra/casa; o gelo deixa o cenário azulado. Casas resistem. Whomp: `push` 160, `maxSpin` 1.7.
- **Velocidade dos poderes**: `POWER.speedScale` (F4 › Itens) multiplica a velocidade de míssil, onda do Whomp e morteiro.
- **Canhão de gelo** (canhão sobre o teto do carro enquanto equipado): lança uma bola de gelo como **morteiro, em arco bem alto** (`ICE.lob` = altura do arco; `ICE.flight` = tempo mínimo de voo) que cai **35 u à frente** (`ICE.range`). No impacto, todos os carros num raio de `ICE.radius` (13 u, menos o dono) ficam **congelados `ICE.time` s** (4 s) dentro de um **cubo de gelo** (soltando água ao deslizar — só visual): sem esterço, sem tração e sem item, **rumo travado**. O carro congelado **mantém a velocidade que tinha e vai desacelerando até 85% da velocidade normal** (`CAR.iceKeep`, `CAR.iceDecel`) — nunca abaixo disso. O cubo se estilhaça ao fim; mina, míssil e rastro ainda explodem o carro congelado. Árvores e pedras no raio ficam azuladas.
- **Garra** (lança amarela com carretel de cabo e garra de três dedos no teto): dispara a garra presa ao cabo, reta para a frente (`CLAW.range` 60 u, `CLAW.speed` 150 u/s). Se pegar um carro, os dedos fecham e o cabo arrasta o alvo **pelo ar** em `CLAW.pull` s (0,6) até ficar **`CLAW.behind` u atrás** de quem atirou, com o rumo e a velocidade do atirador. Se esse ponto cair fora da estrada, em abismo, água, cenário ou em cima de outro carro, vale a linha da pista um pouco mais atrás. Enquanto preso, o alvo não dirige, não usa item e não colide com nenhum carro (passa por cima do dono). Não prende carro congelado, caindo, destruído ou já preso. Caixa, objeto, pessoa ou bicho vão para o teto e o segundo toque arremessa; carro nunca fica no teto. Errou (passou do alcance, bateu em árvore/pedra ou saiu da pista): a garra volta vazia. Se o dono morre, o cabo solta o alvo onde ele estiver.
- **Laser** (arminha com aletas e anéis magenta que pulsam, no teto): dispara um raio viajante para a frente (`LASER.range` 140 u, `LASER.speed` 190 u/s, tolerância lateral `LASER.width` 3 u). O **primeiro carro atingido troca de lugar** com quem atirou: posição, altura, rumo e velocidade. O progresso na volta segue o lugar (anda pela pista, no máximo meia volta), então trocar em cima da linha de chegada não ganha nem perde volta. Feixe com núcleo branco e halo magenta e uma coluna de energia nos dois pontos. Sem ninguém na linha, o tiro se perde.
- Bots só usam garra e laser com alguém na linha de tiro (laser só com o alvo à frente na corrida). Qualquer item menos o nitro é gasto depois de 9 s sem alvo: sem isso, dois bots emparelhados seguravam o item para sempre e a rodada não acabava.
- **Óleo** (tambor preto no teto): deixa uma poça de `OIL.radius` 3,4 u atrás do carro por `OIL.life` 14 s. Quem passa roda por `OIL.slip` 0,75 s, com `CAR.oilGrip` 30% da aderência, e perde o nitro. O dono só fica imune à própria poça nos primeiros 1,5 s. Carro no ar, congelado, preso na garra ou gigante não escorrega.
- **Gigante** (setas verdes no teto): por `GIANT.time` 6 s o carro cresce 1,75x, anda 8% mais rápido e esmaga (explode) quem encostar, menos outro gigante. Mina, míssil, rastro de nitro, bomba, dinamite ou barril só o fazem encolher, sem explodir. A garra e o laser não o pegam. Abismo, água e corte da câmera eliminam como sempre. O casco da simulação não muda de tamanho.
- **Mina** (mina no teto): fica **parada exatamente onde foi ativada** (posição e altura; no ar ela fica suspensa e só pega quem passa na mesma altura, `POWER.mineReachY`). O dono só a aciona depois de sair de cima dela. **Quem a tocar com qualquer parte do casco explode.** Se ao ativar houver um carro **encostado na TRASEIRA** do carro com a bomba (atrás dele, tocando as hitboxes traseiras; `POWER.mineTouch`), ele explode na hora e a mina não é largada. Carro ao lado ou à frente não conta.

- **Vácuo** (`sim/draft.js`, `DRAFT`): atrás de outro carro, alinhado e a uma distância média (4,5 a 22 u), o ganho sobe aos poucos (~0,5 s) até **8% de velocidade** e some aos poucos ao sair da esteira. Bots também usam. Riscos de vento aparecem atrás do carro que está no vácuo. O pelotão fica mais junto, então a regra de aliviar o líder no fácil dispara menos.
- **Destrutíveis** (`def.breakables`): cercas, caixas de correio, placas, pneus, caixotes, lixeiras, bonecos de neve, cactos pequenos, blocos de gelo, cadeiras de praia, vasos e lampiões ficam na beira da pista. Quebram e voam ao toque, tirando quase nada de velocidade, e só voltam numa partida nova.
- **Pessoas** (`living.people`, `render/people.js`): cowboys, esquimós, moradores, campistas, turistas, cientistas, esquiadores e fazendeiros, homens, mulheres e crianças, com roupa, pele e cabelo variados. Ficam sozinhas ou em grupinhos na beira da pista, passeiam e levantam os braços quando um carro passa perto. **Algumas atravessam a pista** (`CROSS`; `cross: 0` na zona desliga): umas correm assustadas quando o pelotão chega, outras seguem no passo delas. **Dá para atropelar**: a pessoa voa, fica 25 s caída e volta para a beira. O celular vibra, toca um gritinho, a tela avisa a cada 5 do mesmo piloto e atropelar soma pontos de estilo (pessoas e bichos), sem frear o carro; os bots não desviam. Na Cidade Neon ninguém atravessa.
- **Paredes para tudo**: pedaços de destroços e bichos atropelados quicam nas paredes da pista e nos colisores do cenário em vez de atravessar.

## Pontos de estilo e ações (1.0.0)
- **3 pontos de estilo** (`sim/style.js`), mostrados no anel do botão do meio do celular. Enchem ao **derrapar** em velocidade, ao **voar** de uma rampa, ao **destruir** objetos quebráveis, cercas, postes, barris ou cenário com poderes, ao **atropelar** pessoas e bichos, e ao **eliminar** alguém, com explosão de poder ou batendo até tirar o rival do jogo (vale a batida dos últimos 2,5 s). Vácuo e raspão não contam mais. Os pontos continuam de uma rodada para outra e no reinício geral; só zeram quando o piloto morre. O placar da TV mostra os pontos de cada piloto em 3 marcas que enchem ao lado do nome.
- Cada manobra mostra uma placa junto do carro na TV e no celular: "DERRAPAGEM 2,1 s", "PULO 1,4 s", "3 PULOS", "ELIMINOU AZUL", "DERRUBOU AZUL".
- **Ação pequena e atalho (1 ponto)**: o botão do meio aciona **qualquer alvo visível na tela da TV**, mesmo que o seu carro já tenha passado por ele (atrás, ao lado ou à frente). Quando há mais de uma ação na tela, prioriza a ação destrutiva mais próxima de um rival (para derrubar em quem vem atrás ou na frente) e, sem rival perto, a mais próxima do próprio carro (incluindo portas de atalho). A TV mostra ícones coloridos sobre todas as ações visíveis na tela que alguém já pode ativar, e o botão do celular acompanha a cor e o símbolo do alvo prioritário: **verde-ciano** para atalho, **âmbar** para destruição pequena e **vermelho vivo** (maior e pulsando) para destruição grande. No teclado é **Shift** ou **E**. O botão não depende do poder.
  - **Árvore** (`sim/traps.js`): uma carga explode no tronco, a árvore tomba girando sobre a base quebrada, quica e fica atravessada cobrindo ~62% da largura (sempre sobra uma brecha). Quem estiver embaixo é esmagado. O tronco fica caído até o fim da partida (a árvore não volta). Explosões de poder também derrubam árvores próximas.
  - **Explosivo** (barril, bomba de combustível, caixa de dinamite a até ~14 u da pista): o pavio acende, o ícone pisca e ele explode. Quem estiver no raio explode, e a eliminação conta para quem detonou.
- **Ação grande (3 pontos)**: muda o caminho da pista de vez (ponte que cai, prédio/torre que desaba, passagem que abre). Ativável sempre que a estrutura estiver visível na tela (além das exceções remotas: barragem da Europa e míssil do submarino no Rio), com prioridade sobre ações pequenas quando o piloto tem 3 pontos. A TV exibe um ícone vermelho maior e pulsando com 3 marcas sobre cada estrutura pronta na tela.
- Os bots usam as duas ações quando um rival vai passar no alvo na hora certa.
- **A destruição fica até o fim da partida** (todas as pistas): estruturas derrubadas com o entulho e o desvio como rota, árvores caídas, objetos, cercas, barris e milho tombado não voltam na rodada nova nem no reinício geral. O que estava caindo na troca de rodada termina de cair antes da contagem. Tudo volta numa partida nova (e com a tecla R no Campo de Provas). O celular desenha o mesmo cenário destruído.
- **Setas de caminho** (todas as pistas): a placa de aviso de curva sai 2,2x maior (`SIGN_SCALE` em `render/streetkit.js`), as placas pequenas por fora das curvas fechadas usam o mesmo modelo (`arrowBoard`, em `details.js`), as duas quebram quando um carro bate e as placas de chevrons dos bloqueios são mais largas, com setas grossas; a posição de cada placa continua a do mapa. Com uma estrutura de ação grande no chão, uma placa de chevrons aparece na entrada do desvio.

## Barris explosivos

Barris vermelhos em grupos de 3 na beirada da estrada, em até 11 pontos por volta (`PROPS.fuelbarrel`, raio de explosão 4,5 u). Explodem com batida, poder ou a ação pequena e acendem os vizinhos. Só voltam numa partida nova. Não aparecem na largada, em ponte, abismo, túnel, trecho estreito nem lavoura. A Death Mountain não usa a regra automática (`barrels: false`): tem barris e caixas de dinamite colocados na borda da trilha, fora da linha de pouso das rampas.

## Pistas
Itens: nitro, mina, míssil, magnético, gelo, garra, laser, óleo e gigante (sorteio uniforme entre os nove).

Pistas disponíveis, nesta ordem: **Ponte do Rio**, **Passo da Montanha**, **Farm Jump**, **Geleira**, **Water Hill** e **Death Mountain**, mais a pasta **Pistas Sonic** (SRB2Kart). A Cidade Neon saiu do jogo na 1.0.0.

Ao confirmar uma das seis pistas, a tela mostra o desenho do circuito e a etapa do carregamento. Antes da contagem, a câmera sobrevoa três pontos e termina na largada. O voo dura cerca de 13 segundos e acontece uma vez por partida, inclusive na tela dividida. Para pular, pressione Enter ou espaço, clique em **Pular** ou use o botão do Master no celular. Esc volta à escolha de pista.

### Ponte do Rio
~1,5 min por volta: ponte de madeira com vigas de aço sobre o rio, estrada de terra com sulcos entre cercas de ferro, um zigue-zague de **curvas fechadas** na praça de paralelepípedo, **2 rampas de salto** e uma **área alta (plateau) sem guardrails** de onde é possível cair (cai na grama e segue).
- **Ravina rasa** (0.9.0, no lugar do antigo precipício) na parte externa da curva grande do leste (`ditches` em `sim/tracks/testcircuit.js`, perfil `ditchY` em `sim/track.js`): sem cerca; quem sai da pista desce o barranco (~5 m), anda no fundo e **sobe de volta**. Cair nela não mata, e lá dentro ninguém explode por sair do quadro nem por estar longe da estrada.
- **Atalho do pasto** (0.9.0, `branches`): trilha de terra estreita (2 carros) por um lado só das curvas em S, ~1,4 s mais curta. A volta conta igual para quem pega e quem não pega (o progresso é sempre medido na estrada principal); fora da trilha valem as regras normais. Os bots decidem na chegada, uma vez por volta (Difícil pega mais).
- Precipício fundo (`chasms`) ainda existe em outras pistas: quem cai despenca e é eliminado ao **sair do enquadramento** (ou após `RULES.chasmFallMax` = 3 s).

### Passo da Montanha (~3,4 min por volta, ~7,9 mil u)
Mesmo estilo da Ponte do Rio, numa serra (tema `kind:'mountain'`: céu frio, picos com neve, pinheiros). A volta é **horária**. Em ordem: ponte de madeira no desfiladeiro da largada, **garganta estreita**, subida até um patamar, **grampos de serra** em pedra com **duas rampas de salto** (em reta: o carro decola reto e pousa na estrada), precipícios nas curvas, **platô alto no cume sem guardrails** de onde é possível cair e, no fim da volta, três trechos:
1. **Praia e costa oeste**: reta de areia (`SURF.SAND`, um pouco menos de aderência) com o **mar à esquerda**; o **oceano cobre todo o lado oeste do mapa** (do sul da borda oeste até o noroeste), com fundo que desce da areia ao azul-escuro e **ondas** (espuma animada) que sobem até a areia. Cair no mar (ou em qualquer água) elimina o carro. Só palmeiras e sem arbustos na praia. Na planicie noroeste corre um **rio** que desagua no mar.
2. **Montanha A**: uma montanha de verdade, com **pico** (~100 u). A estrada sobe em **espiral de 2 voltas à esquerda** (piso de 0 a ~58 u): **montanha (parede sólida) à esquerda**, **queda à direita** (falésia: quem sai da estrada cai no terreno de baixo e é eliminado por sair da pista) e **caixas na beirada da queda** (`boxRows`).
3. **Ponte alta e montanha B**: do cume a ponte reta segue por cima das voltas de baixo e de um desfiladeiro (com rio) até o topo da **montanha B**; curva larga, **descida reta sem voltas** com uma **rampa de salto** e a curva final para a largada.

### Geleira

A largada passa pelos chalés e pelo teleférico. No lago, desvie dos pinguins e observe as rachaduras. Na segunda volta elas se espalham. Na última, o gelo abre à esquerda. Passe pela direita.

Os gêiseres lançam os carros para cima. Depois da rampa, os arcos azuis formam a caverna. O teto fica transparente quando o pelotão entra, na câmera de cima. Renas e um trenó passam entre os pinheiros a caminho da ponte da cachoeira congelada e da vila de iglus.

Na descida, as bolas de neve e as avalanches enterram o carro por alguns segundos. A última rampa leva ao slalom de bandeiras derrubáveis.

### Farm Jump (~3,2 min por volta, ~7,4 mil u)
Estrada de terra batida numa fazenda ao meio-dia (tema `kind:'farm'`: céu azul, sol alto, sombras curtas, morros suaves). Volta **horária**, terreno aberto (dá para sair da estrada e cortar pelas lavouras; plantas não seguram o carro). Em ordem: reta de largada com a **rampa 1**; curva nordeste por cima de um morro; reta leste com a **rampa 2** e uma lombada; reta sul com a **rampa 3** e a **ponte de madeira sobre o açude** (cair na água elimina); curva sudoeste e a reta do **terreiro de cascalho** (`SURF.STONE`) com a **rampa 4**, passando entre celeiro, silos, moinho, casa e trator; grampo num morro, volta pelo meio das lavouras e cascalho no morro oeste.
- Celeiro, silos, moinho, casa e tratores são **sólidos e indestrutíveis**.
- **Fardos de feno** (barreiras do lado de fora das curvas e pilhas no terreiro) quebram ao toque e tiram 15% da velocidade; só voltam numa partida nova.
- **Plantações** (girassóis, trigo, flores, milho): tombam no instante em que o para-choque dianteiro encosta (sem atraso atrás do carro). O **plantio de flores** é um canteiro quadrado e cercado que a estrada atravessa: fileiras retas e densas de uma cor em camalhões de terra molhada. Os carros arrebentam a cerca na entrada e na saída e abrem rastro nas flores. Os pastos têm muitas vacas, porcos, ovelhas e galinhas que voam quando atropelados (só visual).
- **Milharal** encurtado (0,70–0,81 da volta): cada passagem cabe na faixa do milharal (`cornfield.mp3`, ~84 s), que toca **uma vez, sem repetir**; se acabar com alguém ainda dentro, volta a música normal. `node tools/cornfield-time.js` mede a ocupação com bots.
- As cercas de madeira do pasto, a alguns metros da estrada, quebram como as cercas brancas.
- **Milharal alto** (58 u para cada lado da estrada): o milho é mais alto que o carro. Só tomba o pé que o carro realmente toca (caixa do carro orientada), sem círculo em volta; os corredores abertos ficam até o fim da partida. É só visual (não freia nem segura carro). Enquanto algum carro está no milharal, a música de rock fica muda e toca a faixa do milharal (`public/host/cornfield.mp3`). Se o MP3 não carregar, entra a trilha procedural de órgão com tique-taque (`setCornfield` em `public/host/audio.js`).
- Fazendeiros, visitantes e destrutíveis (cercas, caixas de correio, caixotes, pneus, vasos) na beira da pista.
- **Caixas das rampas no ar** (regra de todas as pistas): o grupo de caixas a até 15 u de uma rampa de salto flutua ~18 u depois do lábio, a ~6,4 u do chão (o meio do salto a ~37 u/s, `RAMP_BOX` em `sim/items.js`); só pega quem passa voando. As outras caixas ficam no chão.
- O avião agrícola passa sobre as lavouras quando o pelotão chega, no máximo uma vez por volta.

### Water Hill

A corrida começa no calçadão. Na praia leste e na praia do surfe, o recuo da espuma avisa que vem onda. A cada volta, a água avança mais três unidades. O lado de terra continua livre.

Depois do farol, siga o centro da correnteza para ganhar até 35% na velocidade de cruzeiro. A pista desce sob a enseada por um túnel de vidro. As laterais seguram os carros. Na saída vêm a praia do surfe, o porto com guindaste, a vila e o mangue. A água rasa do mangue reduz a velocidade.

### Death Mountain

A rua de terra da vila leva às dunas. Os cowboys trocam tiros entre si. Os cavalos e o trem dão um tranco ao bater, e os redemoinhos levantam os carros.

A rampa joga o pelotão no leito seco do cânion. A trilha sobe e cruza o mesmo trecho por uma ponte de tábuas com espaço para dois carros. Cair da ponte elimina o jogador. Na mina, o teto desaparece para a câmera de cima quando um carro entra.

## Modo corrida (pistas do SRB2Kart)
- As pistas importadas do SRB2Kart rodam em `mode:'race'` (`sim/game.js`): corrida clássica de N voltas (`track.def.laps`, de 2 a 5), sem rodadas (sair do quadro da câmera explode o carro, como na sobrevivência, exceto o líder). As pistas locais (Ponte do Rio, Passo da Montanha, Farm Jump) seguem na sobrevivência.
- **Chegada**: quem completa as voltas ganha a colocação (evento `finish`). A corrida acaba quando todos chegam ou 30 s depois do primeiro (`RULES.finishCountdown`); quem não chegou fica por progresso.
- **Pontos da corrida** (`RACE_POINTS`): 10, 8, 6, 5, 4, 3, 2, 1 do 1º ao 8º; depois, 0.
- **Câmera**: a mesma câmera compartilhada da sobrevivência: enquadra o pelotão (média dos carros vivos que não estão despencando, zoom até `hMax`) e segue o rumo da pista pelo progresso médio. Quem sai da área da câmera (por trás ou pelos lados) **explode** (`cut`), exceto o líder, depois de `cutGrace` segundos do GO; o reinício geral que se segue põe todo mundo junto de novo.
- **Reinício geral com semáforo**: carro que cai, explode (inclusive por corte da câmera) ou fica preso/perdido (`stuckTime`, `lostTime`, `watchDist` em `watchTime` — esses **explodem**, causa `stuck`) fica de fora como carcaça. Quando **sobra só um carro vivo** (e as carcaças já assentaram, `respawnAfter`; mínimo `regroupCooldown` = 4 s desde o último GO), todos os carros que ainda não terminaram são recolocados juntos numa grade `regroupAhead` (8 u) à frente do sobrevivente (em chão firme), ordenados pelo progresso, invulneráveis por `shieldTime`, e o semáforo 3-2-1 roda de novo (`countdown`/`go`; eventos `respawn` com `cause:'regroup'`). Voltas, progresso e tempo da corrida continuam. `Game.respawn` (ponto seguro individual) segue existindo para debug/testes.
- **Campeonato** (`sim/champ.js`): no seletor de pistas, ▲▼ escolhe 1, 3 ou 5 pistas; a playlist é a pista escolhida e as seguintes da lista (voltando ao começo). Depois de cada corrida aparecem o resultado e a classificação geral; OK vai para a próxima pista (já pré-carregada durante a corrida). Desempate: mais vitórias, depois melhor colocação na última pista.
- **Menu**: as pistas do Sonic ficam numa **pasta** ("Pistas Sonic"): OK abre, VOLTAR sai (a raiz mostra só as pistas próprias). Só aparecem as pistas que os bots completam (`playable` em `public/tracks/srb2kart/index.json`, gravado por `tools/srb2kart/validate.js`); com `?track=<id>` a pista pedida entra mesmo assim, para teste. Cada pista tem miniatura do traçado (`thumb`).
- Batalha (arenas `MAPB*`) ainda não existe: ver `docs/ARQUITETURA.md`.

## Efeitos
- Cercas (brancas e de ferro) **se estilhaçam** com física: tábuas e postes voam na direção do carro, quicam e somem; árvores soltam folhas e pedras soltam lascas.
- Carros explodidos recebem um impulso do epicentro fora do centro de massa e **capotam em 3D pela física** (corpo rígido com contato dos cantos da caixa com o chão). Soltam destroços (portas, para-choques), bola de fogo, coluna de fumaça, marca queimada e luz. Os **pneus viram corpos físicos** (cilindros): herdam velocidade e giro, quicam, **rolam** pelo mapa, **colidem** com carros, carcaças, cenário e muros e ficam até o próximo spawn. O whomp arremessa com arcos elétricos.
- Controle do celular de quem morreu mostra só uma **caveira** até o próximo spawn.

## Modo debug
`?debug` na URL ou tecla **F3** abre o painel em qualquer fase: corrida infinita (mortos renascem junto do pelotão), sem corte, imortal, freecam (WASD move, Z/Q sobe/desce, arrastar o mouse; enquanto ligada o carro humano dirige como bot; velocidade em F4 › Freecam: `FREECAM.speed`/`fast`), dar itens (1–5), slow-mo (T), **freeze** (V congela a simulação; `.` avança 1 quadro), hitboxes (H, inclui as rodas), renascer (R) e explodir bots (X). Nada disso afeta a partida com o painel fechado.

**Editor (F4)**: painel com todos os valores numéricos ao vivo (cada valor tem um **↺** para voltar ao original e um texto de ajuda ao passar o mouse; botões **Itens** dão o item ao jogador, inclusive o gelo) (câmera com ajuste fino, carro, itens, regras, IA e dificuldades), salvos no navegador, com "Copiar mudanças" (JSON) e "Resetar tudo". A seção **Pista** edita tamanho, largura, colinas, precipícios, superfícies, pontes, pontos de controle, caixas e a quantidade de cenário, e **Aplicar pista** reconstrói tudo. **Seleção de área (E)**: arraste um retângulo no chão; o painel mostra coordenadas, trecho da pista (fração da volta e metros), definições e objetos dentro, com "Copiar descrição" e um campo de nota para colar na conversa e pedir a edição.


## Largada e destroços
- **Os destroços ficam por uma volta** (`WRECKS`, `sim/game.js`). No spawn o piloto recebe um carro novo e a carcaça antiga continua onde parou (`game.hulks`), sólida e empurrável, com os 4 pneus. As peças de lataria também ficam no chão, só como visual, e voam quando um carro passa por cima. Tudo some quando o líder passa pelo mesmo ponto uma volta depois, com 90 u de folga para o resto do pelotão ver. Limites: 16 carcaças, 64 pneus e 480 peças; passando disso, saem as mais antigas. Os bots desviam. O que estiver na área da grade vai para a beira da pista antes da largada (`clearGrid`).
- Ninguém nasce dentro de outro carro: a grade tem espaçamento maior, o respawn do debug usa vagas distintas e a contagem regressiva separa qualquer sobreposição antes do GO.
- **Ninguém nasce no trajeto antigo**: desde o toque na ação grande, o trecho da pista entre a boca e a saída do desvio obrigatório fica fechado para largada, reinício e renascimento (`Routes.closed`, `sim/routes.js`). A grade inteira vai para antes da boca ou para depois da saída.
- **Ninguém nasce de cara para um objeto sólido**: na largada, no reinício geral e ao renascer, o corredor de `spawnAhead` (24 u) à frente de cada vaga (meia-largura `spawnHalf`) precisa estar livre de cenário que segura o carro (barcos, contêineres, tratores, casas, pedras, pedregulhos do desmoronamento). Se não estiver, a grade avança (`clearFront`) ou o ponto seguro é trocado. A largura lateral da grade acompanha a pista (`gridSide`). Teste em `test/spawn.test.js`.
- **Freio e ré**: as duas setas juntas freiam na hora, em qualquer velocidade e até com nitro; continuando seguradas, o carro para e anda de ré em linha reta. O freio chega à força toda em 0,15 s (`CAR.revRamp`), para trocar de seta com os dedos cruzados não dar tranco. Nos 3 s da largada ele só freia.
- **Renascer é sempre para a frente**: o rumo é o da pista quando o ponto salvo apontava para outro lado, e a ré do jogador (duas setas) só volta a valer depois de soltar as setas (`car.revHold`).
- Pneus, carcaças e detritos que saem da pista sobre um **precipício ou rio** caem e somem (não flutuam).

## Editor de mapa
Página dedicada em **`/editor/`** (no Pages: `editor/`). Mostra a pista real em 3D (mesmo render do jogo). Botão esquerdo usa a ferramenta; direito gira; Shift/botão do meio/arrastar o fundo move; roda dá zoom; WASD move; **F** enquadra; **Delete** remove a seleção.
**Ferramentas visuais**: Rampa (9), Ponte (0), Precipício (C) e Piso (P) — clique no início e no fim sobre a pista; o trecho criado já vem selecionado com alças arrastáveis (verde início, vermelha fim, amarela **altura** da rampa, laranja subida/descida). Pontos, caixas, alças e campos numéricos atualizam a pista, as cercas e o semáforo **em tempo real** (reconstrução rápida que reaproveita o cenário decorativo; ao soltar, o mundo completo é refeito). Clicar num trecho da pista seleciona a rampa/ponte/precipício/piso daquele lugar.
- **Pontos da pista**: arraste para mover, ＋ insere no trecho clicado, － remove (mín. 4). Aviso se a curva for fechada demais.
- **Rampas/colinas, precipícios, pontes e materiais do piso** (asfalto, madeira, terra, paralelepípedo): listas com início/fim (sliders, destacados na pista), altura, subida, descida (0 = lábio), grades, lado e largura.
- **Objetos à mão** (`def.objects`: árvore, pedra, casa) e **grupos de caixas de item** (`def.boxGroups`), além da quantidade de cenário aleatório.
- Abra uma pista específica com **`/editor/?track=mountain`**.
- **Salvar** grava em `localStorage` (`rw-debug-track:<id>`, a mesma chave do F4); **Testar no jogo** abre o jogo com `?debug`, que usa a pista salva. Exportar/Importar JSON.

## Olhar para a TV (1.0.0)
- O jogo se olha na TV. Não há anel nem plaquinha de nome em volta dos carros. O que importa aparece junto do carro: as placas de estilo, a contagem de quem está saindo do quadro ou da pista e o ícone sobre a árvore ou o explosivo que dá para acionar.
- **Mural** no canto superior direito (`public/host/feed.js`): frases curtas e variadas para cada eliminação (por causa, por batida, vingança, morte no mesmo lugar), manobras grandes, árvores e explosivos acionados, marcos de atropelamento ("aquilo lá já atropelou 20 pessoas"), bichos e cercas, líder que não larga e quem saiu do último para o primeiro. Vale para bots também.
- **Dicas** na tela de carregamento da pista: poderes, estilo, ações, sair da pista e controles.
- O celular vibra quando o piloto pega poder, é atingido, tem ação pronta ou está saindo do quadro (o iPhone não vibra por site).
- Nenhum emoji no jogo: ícones em SVG (`shared/icons.js`) que cabem dentro dos botões.

## Câmera de kart no celular (sempre ligada desde a 1.2.3)
- A câmera de kart fica **ligada a corrida toda** atrás dos botões, **escurecida** no tom da cor do carro, para o olho ficar na TV. Só quando o piloto **sai da pista** ela fica clara, com **borda vermelha**, e escurece ~0,35 s depois que ele volta. No **atalho** ela também clareia, sem borda (1.2.5). Muito atrás ou no túnel ela continua escura. Na cena de ação grande ela clareia, sem borda. Não há mais opção no perfil. Só nas pistas de curva (não nas do SRB2Kart).
- Mostra o mesmo que a TV: caixas, minas, mísseis, óleo, garras, carcaças, árvores-armadilha, explosões e os perigos (o celular roda a mesma simulação dos perigos com a semente e o relógio do computador; poderes, carcaças e árvores chegam ~10×/s pelo canal direto). Quando a partida começa, o celular carrega o motor 3D (`public/host/render/phone.js`, import dinâmico) e desenha a câmera de kart atrás do próprio carro; os botões ficam transparentes por cima.
- O computador continua mandando na corrida e envia o estado dos carros ~20×/s **só pelo canal direto** (WebRTC; `encodeViewState` em `shared/protocol.js`, 24 bytes por carro). Sem canal direto, o celular fica como controle.
- Antes da largada um teste curto escolhe a qualidade (resolução cheia → 75% → 55%, depois menos detalhe e sombra) e ela não muda na corrida. Se nem a mais leve passa de **30 FPS**, ela continua no degrau mais leve. Se o 3D falhar, o celular vira só controle, e a borda vermelha continua avisando. O comando continua saindo a cada 33 ms, independente do desenho.
- `?no3d` na URL do controle desliga a câmera. `node tools/check-phone3d.js [pista]` testa com um celular emulado.

### Rio de Janeiro

Corrida normal de três voltas, com corte e eliminação; a volta leva uns 105 s.

- **Orla:** largada em frente ao Palace. Um ônibus atravessado trava a Avenida Atlântica e uma seta amarela gigante manda para a areia. O asfalto segue reto na avenida; os carros sobem o meio-fio e cruzam o calçadão. Na praia não há pista: os carros passam entre banhistas e guarda-sóis, que caem sem quase atrasar, e manchas de areia fofa seguram quem passa por cima.
- **Lapa:** sobrados, viaduto e os Arcos com o bonde. Outra fila de carros empurra para a ladeira.
- **Morro:** beco de terra estreito, íngreme e esburacado, entre barracos de madeira. A escadaria de azulejo corta a última curva.
- **Baile:** a multidão ocupa a laje e a caminhonete do DJ fica parada no meio da rua (sólida). Dá para passar dos dois lados dela.
- **Corcovado:** estrada de cimento que sobe até 230 u, com o Cristo no alto, em cima de um mirante de cimento. No fim há uma rampa: todo carro ganha impulso para cima, do mais lento ao que vem no nitro, e voa até a praia. Quando o primeiro carro chega à beirada, a corrida fica em câmera lenta por cerca de 2 s (não repete para os de trás). No ar o volante move o carro para os lados. A fileira interna de caixas leva à areia firme; a externa leva à areia fofa se o piloto não corrigir. O pouso não tem armadilhas.

As ladeiras pesam um terço do normal no motor (`climbEase`), senão ninguém subiria nessa inclinação.

**Quatro ações grandes** (3 pontos, permanentes até o fim da partida). Cada desvio fica fechado por um tapume até a estrutura cair, e as paredes da galeria, da garagem e do túnel são sólidas:

1. Prédio em obras cai na avenida: rota pela galeria ao lado do Palace.
2. Viaduto da Lapa cede: rota pela garagem subterrânea.
3. Deslizamento no Corcovado: rota pelo túnel de manutenção.
4. Um submarino dispara um míssil na laje: a onda de choque arrasa a favela inteira. As casas viram ruínas em chamas, todos os moradores e o público do baile morrem e o morro fica queimado até o fim da partida. Os carros só explodem perto da laje. A rota passa pelas ruínas.

Cada uma tem uma cena curta (7 a 8 s em câmera lenta leve) que mostra a queda e depois a entrada do desvio (`brief` e `view` em `bigActions`).

**A cidade age sozinha** (`render/incidents.js`, `render/riolife.js`): a cada 8 a 16 s acontece algo perto dos carros, sem repetir o último trecho: ciclista que cai e levanta, carrinho de picolé solto, músico que tropeça, bola com um menino atrás, revoada, rajada de folhas. É só visual, não vale ponto nem atrasa ninguém. Depois de uma ação grande há 15 s de calma.

**32 ações pequenas** com nome próprio, espalhadas pelos cinco trechos (`traps` em `sim/tracks/rio.js`). Todas deixam passagem.

`node tools/check-rio.mjs <pasta>` fotografa cada trecho com a câmera da TV; `DOWN=1` derruba as estruturas antes.

## Europa

Corrida normal de três voltas, com corte e eliminação; a volta leva uns 2 min 20 s com tudo de pé e até 2 min 40 s com tudo destruído. São dez setores: avenida dos hotéis, Ponte dos Reis, Mercado das Flores, Praça da Catedral, Rua dos Artesãos, Subida das Muralhas, pátio do castelo, vinhedos, Estação Central e Ponte de Ferro com o porto. A partida começa no pôr do sol e escurece até a noite.

**Seis ações grandes** (3 pontos, permanentes até o fim da partida). Cada uma fecha um trecho e abre uma rota. As estruturas se combinam: a rota aberta depende de tudo o que já caiu (`when` em `sim/tracks/europa.js`).

1. Ponte dos Reis: a travessia passa a ser por balsas.
2. Torre do Relógio: a rota entra pela nave da catedral.
3. Barragem: o rio sobe em 18 s e alaga as ruas baixas. A corrida continua pelo terraço dos restaurantes, a varanda do mercado, a arcada, o mezanino da estação e as coberturas do porto.
4. Muralha da fortaleza: descida de terra por trás do castelo.
5. Trem na estação: mezanino.
6. Navio no porto: convés do navio, que segue até o hotel se a cidade estiver alagada.

Água rasa só atrasa. Quem é pego num trecho baixo quando a barragem rompe tem tempo de sair antes de afundar.

**12 atalhos.** Oito têm uma porta: gastar uma ação pequena nela abre a passagem para todos por 6 s, e a porta pode ser aberta de novo 15 s depois de fechar. Os outros quatro não têm porta (dois deles só existem depois de uma destruição).

**45 ações pequenas** com nome próprio, quatro ou cinco por setor. Todas deixam passagem.

`node tools/check-europa.mjs <pasta> [trechos]` fotografa cada trecho com a câmera da TV. `DOWN=all` ou `DOWN=0,2` derruba as estruturas antes e `K=0..1` fixa a hora do dia.

## Fazenda

Corrida normal de três voltas ao meio-dia de verão, com corte e eliminação; a volta leva perto de 1 min 45 s. São sete setores: portal e pasto, celeiro e curral, silos e milharal, rua principal e ferrovia, ponte e encosta, salto do açude, girassóis e chegada.

**Desvios fixos.** A boiada fecha o asfalto e a saída é pela cerca do pasto. Uma colheitadeira parada manda todos por dentro do celeiro. O pasto, o campo de flores e o milharal não têm estrada marcada: os carros passam por cima das plantas, que não tiram velocidade, caem ao toque e ficam caídas até o fim da partida. O salto do açude dura de 4 a 6 s, com caixas flutuando no caminho; quem chega devagar recebe o impulso mínimo. O pouso é dentro do campo de girassóis.

**Cinco ações grandes** (3 pontos, permanentes até o fim da partida):

1. Avião pulverizador: passagem entre a asa e a fuselagem.
2. Silo de grãos: entrada pelo milho.
3. Torre de água: por dentro da oficina azul.
4. Trem de carga: rampa de vagões sobre os trilhos.
5. Ponte do açude: crista da barragem.

**Acontecimentos sorteados.** De 2 a 4 por partida, sem repetir, com cena na TV e nos celulares. Ninguém pontua. Boiada, colheitadeiras, carreta de feno e irrigação ficam até o fim; o trem fecha a rua por 6 s e manda pelo pátio da cooperativa.

**12 atalhos.** Dez abrem com uma ação pequena na porta; o Pomar do moinho e o Claro dos pinheiros são livres.

**Cercas brancas.** Toda cerca branca quebra ao toque, sem ponto de estilo. As que fecham a oficina azul, a rampa dos vagões, o acostamento dos fardos e o pátio da cooperativa também: o primeiro carro arrebenta a cerca e o caminho vira atalho até o fim da partida. Porta vermelha continua pedindo um ponto.

**45 ações pequenas** com nome próprio. Todas deixam passagem.

`node tools/check-fazenda.mjs <pasta> [trechos]` fotografa cada trecho com a câmera da TV. `DOWN=all` ou `DOWN=0,2` derruba as estruturas antes; `RUN=5` fotografa depois de 5 s de corrida. `cena0` a `cena9` e `jogo0` a `jogo9` mostram cada estrutura do alto e da altura de quem chega (use com `DOWN`).
