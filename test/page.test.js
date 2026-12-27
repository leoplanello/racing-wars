import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderPage } from '../tools/page.js';

test('importmap vem antes do modulepreload (senao /sim/ e /shared/ carregam sem versao)', () => {
  const html = '<head><link rel="modulepreload" href="/host/main.js"></head>';
  const out = renderPage(html, './', undefined, 'v1');
  assert.ok(out.indexOf('type="importmap"') < out.indexOf('rel="modulepreload"'));
  assert.ok(out.includes('./_v/v1/host/main.js'));
});

test('nenhum arquivo do navegador importa por caminho relativo para fora de public/ (404 em _v/<versao>/)', async () => {
  const { readdirSync, readFileSync } = await import('node:fs'), root = new URL('../public/', import.meta.url), bad = [];
  for (const f of readdirSync(root, { recursive: true })) {
    if (!f.endsWith('.js') || /legacy\.js$/.test(f)) continue;
    const at = new URL(f.replaceAll('\\', '/'), root);
    for (const m of readFileSync(at, 'utf8').matchAll(/^\s*(?:import|export)\b[^'"\n]*['"](\.[^'"]+)['"]/gm)) if (!new URL(m[1], at).href.startsWith(root.href)) bad.push(`${f}: ${m[1]}`);
  }
  assert.deepEqual(bad, []);
});
