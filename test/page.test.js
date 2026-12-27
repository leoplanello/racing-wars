import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderPage } from '../tools/page.js';

test('importmap vem antes do modulepreload (senao /sim/ e /shared/ carregam sem versao)', () => {
  const html = '<head><link rel="modulepreload" href="/host/main.js"></head>';
  const out = renderPage(html, './', undefined, 'v1');
  assert.ok(out.indexOf('type="importmap"') < out.indexOf('rel="modulepreload"'));
  assert.ok(out.includes('./_v/v1/host/main.js'));
});

// 1.8.1: arrows.js importava '../../../sim/...' e o jogo inteiro parou de abrir no ar (404 em /_v/sim/)
test('todo import de public/ para sim/ e shared/ cai no endereco versionado, na raiz e atras de prefixo', () => {
  const pub = fileURLToPath(new URL('../public/', import.meta.url));
  const files = readdirSync(pub, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.js') && !/legacy\.js$/.test(f));
  for (const page of ['https://x.test/', 'https://x.test/racing-wars/']) {
    const { imports } = JSON.parse(/<script type="importmap">(.*?)<\/script>/.exec(renderPage('<head></head>', './', undefined, 'v1'))[1]);
    const map = Object.entries(imports).map(([k, v]) => [/^[./]/.test(k) ? new URL(k, page).href : k, new URL(v, page).href]).sort((a, b) => b[0].length - a[0].length);
    let n = 0;
    for (const f of files) for (const [, spec] of readFileSync(pub + f, 'utf8').matchAll(/(?:from|import\()\s*['"]([^'"]*\/(?:sim|shared)\/[^'"]+)['"]/g)) {
      const url = new URL(spec, `${page}_v/v1/${f}`).href, hit = map.find(([k]) => url.startsWith(k));
      assert.match(hit ? hit[1] + url.slice(hit[0].length) : url, new RegExp(`^${page}_v/v1/(sim|shared)/`), `${f}: ${spec}`);
      n++;
    }
    assert.ok(n > 20);
  }
});
