// Versao compativel (TVs Samsung/LG e navegadores antigos sem import map ou sem `static {}` do three r186):
// junta host e controle num script classico cada (public/{host,pad}/legacy.js e legacy.css, fora do git).
// O index.html so carrega estes arquivos quando o navegador nao roda a versao moderna.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nm = (...p) => path.join(ROOT, 'node_modules', ...p);

// Mesmas rotas do importmap de tools/page.js
const paths = {
  name: 'rw-paths',
  setup(b) {
    b.onResolve({ filter: /^\/(sim|shared|host|pad)\// }, (a) => ({ path: path.join(ROOT, /^\/(host|pad)\//.test(a.path) ? 'public' : '', a.path.split('?')[0]) }));
    b.onResolve({ filter: /\?/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.split('?')[0]) }));
    b.onResolve({ filter: /^three$/ }, () => ({ path: nm('three', 'build', 'three.module.js') }));
    b.onResolve({ filter: /^three\/addons\// }, (a) => ({ path: nm('three', 'examples', 'jsm', a.path.slice('three/addons/'.length)) }));
    b.onResolve({ filter: /^qrcode$/ }, () => ({ path: nm('qrcode-generator', 'dist', 'qrcode.mjs') }));
  },
};

// APIs (nao sintaxe) que o esbuild nao converte
const polyfills = `(function(){function at(n){n=Math.trunc(n)||0;if(n<0)n+=this.length;return n<0||n>=this.length?undefined:this[n]}
[Array,String,Int8Array,Uint8Array,Uint8ClampedArray,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array,Float64Array].forEach(function(C){if(C&&!C.prototype.at)Object.defineProperty(C.prototype,'at',{value:at,writable:true,configurable:true})});
if(typeof globalThis==='undefined')window.globalThis=window;
if(!Object.hasOwn)Object.hasOwn=function(o,k){return Object.prototype.hasOwnProperty.call(o,k)};
if(!String.prototype.replaceAll)String.prototype.replaceAll=function(a,b){return typeof a==='string'?this.split(a).join(b):this.replace(a,b)};})();
var __rwSrc=document.currentScript&&document.currentScript.src;`;

export async function buildLegacy() {
  const common = {
    bundle: true, format: 'iife', minify: true, legalComments: 'none', logLevel: 'warning',
    target: ['es2017', 'chrome58'], // es2017 cobre Safari/iOS antigos (o alvo safari1x do esbuild recusa destructuring)
    banner: { js: polyfills }, define: { 'import.meta.url': '__rwSrc' }, plugins: [paths],
  };
  await build({ ...common, entryPoints: [path.join(ROOT, 'public/host/main.js')], outfile: path.join(ROOT, 'public/host/legacy.js') });
  await build({ ...common, entryPoints: [path.join(ROOT, 'public/pad/pad.js')], outfile: path.join(ROOT, 'public/pad/legacy.js') });
  // Plano 4.0: o 3D do celular na versao compativel. O pad.js classico nao tem import map para `three`: carrega este pacote
  // (phone.js + three) por <script> e usa window.RWPhone3D.createPhoneView
  await build({ ...common, entryPoints: [path.join(ROOT, 'public/host/render/phone.js')], outfile: path.join(ROOT, 'public/pad/phone3d.js'), globalName: 'RWPhone3D' });
  // CSS: troca `inset`, aninhamento etc. por regras antigas (o `gap` do flex continua so nos navegadores novos)
  for (const d of ['host', 'pad']) {
    await build({ entryPoints: [path.join(ROOT, `public/${d}/${d}.css`)], outfile: path.join(ROOT, `public/${d}/legacy.css`), target: ['chrome58'], minify: true, logLevel: 'warning' });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildLegacy();
  console.log('Versao compativel gerada: public/host/legacy.js, public/pad/legacy.js e public/pad/phone3d.js');
}
