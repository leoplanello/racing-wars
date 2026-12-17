// Aviso ao Leo Central (bot do Telegram, servico dash) quando alguem entra numa sala.
// Vai pela rede interna do Swarm. Sem DASH_NOTIFY_URL ou sem o segredo, nao faz nada.
// Falha do aviso nunca afeta o jogo: timeout curto e erro engolido.
import fs from 'node:fs';

export function createNotifier({ url = process.env.DASH_NOTIFY_URL, secretFile = process.env.HUB_GAME_SECRET_FILE, secret, fetchFn = globalThis.fetch } = {}) {
  if (secret === undefined && secretFile) {
    try { secret = fs.readFileSync(secretFile, 'utf8').trim(); } catch { secret = ''; }
  }
  if (!url || !secret) return () => {};
  return (evt) => {
    fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${secret}` },
      body: JSON.stringify({ jogo: 'racing-wars', evento: 'entrou', ...evt }),
      signal: AbortSignal.timeout(3000),
    }).catch(() => {});
  };
}
