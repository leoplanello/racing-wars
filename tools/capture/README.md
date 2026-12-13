# Gravação do teaser

Ferramenta só de desenvolvimento: não entra no build nem no Docker. Os quadros ficam em `local-assets/teaser/`, que o Git ignora.

1. Suba o jogo (`npm start`) e o receptor de quadros (`node tools/capture/server.js`, porta 8791).
2. Abra o jogo no tamanho do vídeo: 1920x1080 para o PC e 1080x1920 para o celular. Use a URL da tomada, por exemplo `/?debug&capture&seed=1&track=mountain`.
   - `?capture` tira o jogo do `requestAnimationFrame` e esconde a interface.
   - `?seed=N` deixa a partida igual a cada vez.
3. No console, rode `const { run } = await import('http://127.0.0.1:8791/shots.js'); await run('mtn-missile', { vertical: false })`. Recarregue a página antes de cada tomada, porque uma partida anterior na mesma aba muda a seguinte.
4. Monte o vídeo com `pwsh tools/capture/edit.ps1 -Variant 16x9` (ou `9x16`). O resultado sai em `public/host/teaser/`.

As tomadas estão em `shots.js`: pista, seed, tick e câmera de cada uma. Para achar momentos novos, use `rig.js` direto:
- `RIG.start()` e `RIG.skip(n)` para avançar a partida;
- `RIG.events()` para listar mísseis, explosões e lasers com o tick de cada um;
- `RIG.cars()` para ver as posições;
- `RIG.peek({pos, look})` para conferir o enquadramento.
- `RIG.drive[id] = (car, steerDoBot) => steer` para assumir o volante de um carro e encenar um lance (veja `mtn-push` e `mtn-crash`); `RIG.aim` e `RIG.hold` ajudam a mirar num ponto ou a seguir a pista.

Câmera lenta: `slow: 0.5` grava um quadro a cada tick do jogo (metade da velocidade, sem repetir quadro e sem mudar a partida). Mais lento que isso repetiria quadros, porque o jogo só avança em passos fixos de 1/60 s.

Os letreiros não entram no vídeo: o `edit.ps1` grava `public/host/teaser/teaser.vtt`, e a página mostra cada deixa em HTML na faixa livre de baixo, sem o escurecimento do vídeo e sem o corte do `object-fit`.
