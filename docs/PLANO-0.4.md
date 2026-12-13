# Plano 0.3.9 → 0.4.1: Water Hill, Death Mountain e Vulcão

Decidido com o Leonardo em 13-12-2026:
- Três mapas: **Water Hill** (orla), **Death Mountain** (cânion desértico vermelho, sem lava, fiel ao `04_circuitos_e_level_design.md`) e **🌋 Vulcão** (`volcano`), que volta como mapa novo e fica com a lava.
- Um mapa por versão, cada um com deploy, conferência ao vivo e linha de rollback: 0.3.9 Water Hill, 0.4.0 Death Mountain, 0.4.1 Vulcão.
- Eventos especiais (onda grande, desmoronamento, lava) **eliminam o carro, sempre com aviso** visual e sonoro de 1 a 2 s antes.
- Regra de ouro: divertido e variado. Pelo menos 60% da volta fora de estrada marcada, clareiras largas (hw 22–26) alternando com gargalos de 1–2 carros (hw 6,5–7,5), ~5,5 mil u por volta (~2 min), como Geleira e Farm Jump.

## Passo 0 (base dos três): sistema de perigos na simulação

Hoje nada em `sim/` agenda um evento letal; gêiseres e set pieces são só visuais. Novo módulo `sim/hazards.js`:
- `def.hazards: [{ kind, from, to, side, offset, radius, period, phase, warn, active }]`: zona na volta (fração + deslocamento lateral) com ciclo determinístico em passo fixo (`DT`), fase sorteada por `rng.js` a partir da semente da partida.
- Estados `idle → warn → active`, expostos no estado do jogo para o render desenhar o aviso e tocar o som.
- Na fase `active`, carro dentro da zona → `game.kill(car, cause)` com causas novas `wave`, `rockslide`, `lava`. Na fase `warn` nunca mata.
- Bots: `ai.js` trata zona em `warn`/`active` como obstáculo (mesmo `hazardRange`), com erro maior no Fácil.
- Variante "fluxo": zona que avança pela pista com velocidade (onda varrendo a praia, rio de lava escorrendo).
- Testes: mesma semente → mesmo cronograma; nenhuma morte durante `warn`; morte durante `active`.
- `docs/REGRAS.md`: novas causas de eliminação.

## Passo 1: Water Hill (0.3.9), `sim/tracks/water.js`, tema `kind:'coast'`

Volta pela orla, quase toda em areia, pedra e tábua, sem estrada marcada.
- **Praia larga** (hw 24–26, `SURF.SAND`) com guarda-sóis, castelos de areia e caranguejos com ragdoll. **Ondas grandes** (perigo `wave`, variante fluxo): o mar recua (aviso), a onda varre a faixa da praia mais perto da água e elimina quem estiver nela; a faixa de cima fica segura.
- **Pontões e píeres estreitos sem grade** (`bridges` + hw 6,5–7): queda no mar (`chasms` com `water`). Píer em zigue-zague de 1 carro.
- **Porto e vila de pescadores**: cais com barcos balançando, guindaste girando, contêineres formando corredor estreito, redes e caixotes quebráveis, gaivotas levantando voo.
- **Farol no penhasco**: subida em espiral até o farol (luz girando), descida rápida com **cachoeira** caindo no mar e rampa de salto sobre uma enseada.
- **Mar vivo**: golfinhos saltando em arco, baleia soltando jato ao fundo, tartarugas na areia, veleiros e jet-skis passando.
- **Mangue/lagoa rasa**: trecho de água rasa que freia (respingo), com garças e caranguejos.
- **Fim de tarde tropical** com maré e espuma animadas.

## Passo 2: Death Mountain (0.4.0), `sim/tracks/desert.js`, tema `kind:'desert'`

Cânion de rocha vermelha e laranja, cascalho e terra que fazem o carro derrapar.
- **Planalto aberto** de cascalho (hw 24) com cactos derrubáveis, tumbleweeds rolando no vento e **redemoinhos de poeira** que empurram o carro.
- **Grampos de serra** com bermas abertas para o abismo (`chasms` sem grade) e descidas rápidas.
- **Desmoronamento** (perigo `rockslide`): poeira e pedrinhas caindo do paredão (aviso), depois pedregulhos rolam e cruzam a pista; ficam como obstáculo até a rodada seguinte.
- **Fenda estreita** (slot canyon, hw 6,5) entre paredões altos de arenito em camadas, de 1 carro.
- **Arco de pedra natural** e **mina abandonada** com trilho, vagonetes, caixas de dinamite (explodem em cadeia como as bombas de combustível do Downtown) e túnel curto.
- **Cidade-fantasma**: saloon, caixa-d'água, moinho; atravessável pela rua principal.
- **Animais**: abutres circulando, coiotes, lagartos e serpentes com ragdoll, bando de cavalos selvagens correndo ao lado da pista.
- **Ponte de corda** sobre a ravina (estreita, sem grade).

## Passo 3: Vulcão (0.4.1), `sim/tracks/volcano.js`, tema `kind:'volcano'`, card 🌋 no `TRACKS`

Rocha negra, cinzas e brilho de lava; céu escuro e alaranjado.
- **Erupções** (perigo `lava`): o chão treme e racha brilhando (aviso), depois um **jato de lava explode** do solo e mata quem está na área; bombas de lava caem em arco e deixam poça por alguns segundos.
- **Rio de lava escorrendo pela pista** (variante fluxo): uma língua de lava desce a encosta e cruza a estrada em ciclos; dá para passar antes ou esperar.
- **Ponte de basalto estreita** sobre o lago de lava (hw 6,5), sem grade; queda = `lava`.
- **Campo de colunas de basalto** (hexagonais) formando slalom e corredores estreitos.
- **Floresta queimada** com árvores em brasa que quebram e **campo de fumarolas** com vapor.
- **Tubo de lava** (túnel) iluminado por dentro e saída para uma rampa sobre a cratera.
- **Planície de cinzas** larga (hw 24) com cinza caindo e relâmpagos vulcânicos na nuvem de cinzas.
- **Animais**: bandos de pássaros fugindo das erupções, cabras-monteses nas encostas, salamandras.
- **Estação de vulcanologia** com sensores e jipe abandonado.
- Atualizar `docs/ROADMAP.md` (tirar Volcano de "Fora do escopo") e `04_circuitos_e_level_design.md` (marcar como ativo).

## O que cada mapa toca

`sim/tracks/<id>.js`; ramo `theme.kind` novo em `world.js`, `terrain.js`, `debris.js`; módulo de render próprio (no padrão de `snow.js`/`farm.js`); set pieces em `setpieces.js`; bichos e objetos derrubáveis como `living.*` em `critters.js` (InstancedMesh + grade espacial da 0.3.7); som do aviso e do evento em `audio.js`; card em `main.js`; lista de pistas em `tools/balance.js` e no editor; respeitar `low` (TVs, 0.3.8). Tudo procedural: nenhum binário novo.

## Conferência por versão

- Teste por mapa: fração `unmarked` ≥ 0,6, pelo menos um trecho hw ≤ 7,5 e um hw ≥ 22, volta entre 5 e 6 mil u.
- `npm test`, `npm run build:check`, `npm run legacy`.
- `node tools/balance.js 8 war <id>`: partidas só com bots completam voltas sem pular contagem (o bug da ponte alta da 0.3.0).
- Jogar no navegador local com `?debug&track=<id>&autostart`, olhar FPS e erros no console, ver os avisos e as mortes por perigo.
- Deploy da imagem `racing-wars:<versão>`, conferência ao vivo em `racing-wars.leoplanello.com` e rollback para a versão anterior.
- Atualizar `CLAUDE.md` do repo, `3. Projetos/Status/racing-wars.md` no vault e commit + push nas duas `main`.

## Ordem

Passo 0 → Water Hill → Death Mountain → Vulcão, nesta sessão e em sequência: os três mexem em `main.js`, `world.js`, `critters.js` e no módulo de perigos, então sessões paralelas iriam conflitar.
