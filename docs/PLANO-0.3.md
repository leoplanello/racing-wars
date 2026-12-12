# Plano 0.3: garra, laser, Geleira e Fazenda

Pedido do Leonardo em 12-12-2026. Três frentes que andam em paralelo, cada uma numa sessão e branch própria, juntadas na `main` no fim.

## 1. Poderes novos (sessão principal)

### Garra (`claw`)
- Montada no teto do carro: base giratória, braço articulado e uma garra de três dedos de aço com cabo enrolado num carretel.
- Ao usar, a garra dispara para a frente presa ao cabo (alcance ~60 u, ~140 u/s). Para em árvore, pedra ou fora da pista.
- Se acertar um carro, os dedos fecham nele e o cabo recolhe em ~0,6 s. O alvo é arrastado e fica **logo à frente** de quem atirou, com a direção e a velocidade do atirador, sem encostar no para-choque.
- O ponto de chegada é ajustado ao chão válido (`track.nearest` / `groundAt`). Se cair em muro, precipício, cenário ou outro carro, recua pela linha central.
- Não prende carro caindo, destruído, congelado ou já preso.

### Laser (`laser`)
- Uma arminha de laser no teto: corpo com aletas de dissipação, cano com anéis que brilham e carregam antes do disparo.
- Disparo instantâneo para a frente (alcance ~140 u, tolerância lateral ~3 u). O primeiro carro na linha troca de lugar com quem atirou: posição, altura, direção e velocidade.
- O progresso na volta (índice na pista, setor, checkpoint, ponto de respawn) vai junto com o lugar, para não contar volta duas vezes nem perder volta. Há teste para a troca em cima da linha de chegada.
- Visual: feixe com núcleo branco e halo, brilho nos dois carros e um rastro de partículas entre o lugar antigo e o novo.

### Onde mexe
`shared/protocol.js` (ITEMS, rótulo, ícone), `sim/items.js` (disparo, voo, acerto, arraste, troca), `sim/game.js` (estado `hooked`), `sim/ai.js` (bots só atiram com alvo na linha; laser de preferência quando estão atrás), `public/host/render/models.js` (modelos no teto), `fx.js` (cabo e feixe), `main.js` (eventos), `audio.js` (sons gerados em código), `docs/REGRAS.md` e `test/`.

## 2. Geleira (sessão `mapa-gelo`)
- Arquivo `sim/tracks/ice.js`, id `ice`. Volta de ~7–8 mil u, com o mesmo nível de detalhe do Passo da Montanha, mas traçado próprio.
- Estrada de neve compactada, com trechos de **gelo liso** (`SURF.ICE`, aderência 0,25) em retas e curvas abertas: um lago congelado e um trecho de geleira.
- Picos nevados, desfiladeiro com ponte, rampas de salto em reta, pinheiros com neve, pedras com gelo, neve caindo, céu frio.
- Render: ramo `theme.kind === 'snow'` chamando um arquivo novo `public/host/render/snow.js`; texturas de neve e gelo em `textures.js`.

## 3. Fazenda (sessão `mapa-fazenda`)
- Arquivo `sim/tracks/farm.js`, id `farm`, substitui o "Farm Jump" bloqueado do menu. Volta de ~7–8 mil u.
- Estrada de terra entre plantações (milho, trigo, girassol), celeiro, silo, moinho, cercas de madeira, fardos de feno, açude com ponte, morros suaves, rampas de salto (o nome é Farm Jump).
- Render: ramo `theme.kind === 'farm'` chamando `public/host/render/farm.js`.

## Regras para as três sessões
- Mudanças em arquivos compartilhados (`main.js`, `world.js`, `details.js`, `textures.js`, `editor.js`, `tools/balance.js`) são pequenas e só acrescentam: uma entrada na lista, um ramo que chama o arquivo novo. Assim a junção não dá conflito.
- Nada de binários: tudo gerado em código.
- Pronto quando: `npm test` passa, `node tools/balance.js 6 war <id>` mostra os bots completando voltas, `npm run build:check` passa e a pista abre em `/?debug&track=<id>&autostart` sem erro no console.

## Entrega
Juntar as branches na `main`, rodar tudo de novo, subir a versão para 0.3.0, fazer backup da imagem atual no servidor e publicar em produção.
