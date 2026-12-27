// node tools/check-live.mjs [endereço]  -- rode antes de juntar e de novo logo antes de trocar a imagem em produção.
// Falha se o HEAD não contém o commit que está no ar: publicar assim desfaria o trabalho de outra pessoa.
// O hash vem de /version.json, que o `git archive` preenche sozinho (.gitattributes, export-subst).
import { execFileSync } from 'node:child_process';

const url = (process.argv[2] || 'https://racing-wars.leoplanello.com').replace(/\/$/, '');
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const fail = (m) => { console.error('FALHA ' + m); process.exit(1); };

const live = await fetch(url + '/version.json', { cache: 'no-store', signal: AbortSignal.timeout(20000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
if (!/^[0-9a-f]{40}$/.test(live?.commit || '')) fail(`${url}/version.json não diz o commit. Compare os arquivos do servidor com o git antes de publicar.`);
try { git('fetch', '-q', '--all'); git('cat-file', '-e', live.commit + '^{commit}'); } catch { fail(`o commit no ar (${live.commit}) não está neste repositório. Peça a quem publicou para enviá-lo.`); }
const v = JSON.parse(git('show', live.commit + ':package.json')).version;
try { git('merge-base', '--is-ancestor', live.commit, 'HEAD'); } catch { fail(`no ar está a ${v} (${live.commit.slice(0, 7)}), e o HEAD não a contém. Junte esse commit primeiro.`); }
console.log(`OK no ar está a ${v} (${live.commit.slice(0, 7)}), contida no HEAD`);
