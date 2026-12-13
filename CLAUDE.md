# Racing Wars

Jogo web: host (tela principal) + celulares como controle. UI em português (pt-BR). Regras em `docs/REGRAS.md`, arquitetura em `docs/ARQUITETURA.md`.

## Comandos
- `npm start`: servidor em http://localhost:3000
- `npm test`: testes da simulação (`node --test test/`)
- `npm run smoke`: teste de rede com host e 15 celulares falsos (MAX_PLAYERS)

## Convenções
- `sim/` e `shared/` não podem importar DOM, Three nem APIs só do Node: rodam nos dois ambientes.
- Simulação determinística por passo fixo (`DT = 1/120`); o render só lê o estado.
- Nada de assets binários: modelos, áudio e QR são gerados em código. Única exceção (aprovada pelo Leonardo, 27-10-2026): o logo em `public/host/logo.png` (256x256) e `public/host/favicon.png` (48x48), gerados de `logo-rw.png` e servidos por `/host/` nas três telas. Segunda exceção (aprovada pelo Leonardo, 13-12-2026): o teaser em `public/host/teaser/` (`teaser-16x9` e `teaser-9x16` em MP4 e WebM, mais os pôsteres JPG), até 3 MB por arquivo, gravado e montado com `tools/capture/` (veja o README da pasta). Qualquer outro binário continua proibido.
- Ao mudar regras, atualize `docs/REGRAS.md` e os testes em `test/`.
- Editor de mapa dedicado em `/editor/` (`public/editor/`); salva em localStorage e o jogo usa com `?debug`.
- Debug: `?debug` ou F3; F4 abre o editor (valores ao vivo, pista, seleção de área para pedir edições); V congela.
- `node tools/dyn.js` inspeciona a dinâmica do carro; `node tools/balance.js [bots] [copa] [pista]` simula partidas só com bots (pista: `test`, `mountain`, `ice` ou `farm`).
- Câmera: tecla C (lobby e partida) alterna entre o estilo atual e a tela dividida com câmera de kart por jogador (`KartCamera`, `shared/layout.js`); é só visual.
- **SRB2Kart** (dados locais, nunca versionados): `node tools/srb2kart/extract.js` extrai do instalador (`other-games/Kart-Public-1.6/*.exe`, via UnRAR) para `local-assets/srb2kart/`; `node tools/srb2kart/build.js race` gera `public/tracks/srb2kart/*.json` + texturas PNG (`index.json` lista as pistas e o menu as carrega sozinho). Ferramentas de diagnostico: `list.js`, `preview.js MAPxx` (SVG), `route-test.js`, `sim-test.js <id>`, `debug-point.js`. A fisica de mapa vive em `sim/mapworld.js` + `sim/maptrack.js` e os ganchos `track.map` em `sim/car.js`.
- Pistas SRB2Kart no menu: a pasta "Pistas Sonic" so aparece com o debug ligado (F3 ou `?debug`); so as `playable` (`node tools/srb2kart/validate.js` atualiza); `node tools/srb2kart/thumbs.js` gera as miniaturas; ▲▼ no seletor de pistas escolhe o campeonato (1/3/5 pistas, `sim/champ.js`).
- Atalho de teste: `/?debug&track=mountain&autostart` abre a partida direto; `/editor/?track=mountain` edita a pista.
- Geleira (`sim/tracks/ice.js`, tema `kind:'snow'`): o render específico fica em `public/host/render/snow.js`; `world.js` e `details.js` só têm ramos que o chamam. O servidor versiona as URLs na partida (`_v/<hora>`): depois de mexer no render, reinicie o servidor para o navegador não usar o cache.
- **Farm Jump** (`sim/tracks/farm.js`, tema `kind:'farm'`): lavouras geradas por `sim/farm.js` (`track.fields`; árvores e pedras ficam fora delas), estruturas sólidas e fardos de feno como props (`PROPS.barn/silo/windmill/farmhouse/tractor/hay` em `sim/scenery.js`, posição por `objects[].at`), tudo desenhado em `public/host/render/farm.js` (ramos `theme.kind === 'farm'` em `world.js`, `terrain.js`, `debris.js`). Zona de terreno `mode:'hill'` = morro suave em volta da estrada. Milharal derrubável: `def.farm.cornfield` (trecho da volta; `inCornfield` em `sim/farm.js` tira lavouras e árvores dali), pés instanciados com grade espacial em `cornfield()` de `render/farm.js` (só visual, `restore()` na rodada nova); `world.farm.occupied` liga a música de órgão (`audio.setCornfield`).
- Objetos do SRB2Kart (cenario, molas, plateia): `tools/srb2kart/objects.js` le a `info.c` do codigo-fonte em `other-games/` (doomednum -> sprite/quadros); `build.js` grava `props`/`propTypes`/`spr` na pista e os sprites em `tex/s_*.png`; o render (`buildProps` em `public/host/render/mapworld.js`) desenha billboards instanciados. O SRB2Kart nao tem aneis. `node tools/srb2kart/check-tex.js MAP01 ...` lista texturas/flats que faltam.
- **Servidor/deploy**: varias salas simultaneas (codigo de 4 letras; `MAX_ROOMS`, limite de salas novas e de chutes de codigo por IP). O servidor entrega HTML com caminhos relativos (`tools/page.js`) e o WebSocket sai de `shared/wsurl.js`, entao o jogo roda na raiz e atras de proxy com prefixo (`/racing-wars/`). Producao: `Dockerfile` + `deploy/stack.yml` (Swarm/Traefik do repo privado `leoplanello/infra`): racing-wars.leoplanello.com e leoplanello.com/racing-wars/. A imagem nao leva os mapas SRB2Kart. `replicas: 1` (salas ficam em memoria).
