// Recebe os quadros da gravacao do teaser (so desenvolvimento, nao entra no build nem no Docker).
// POST /frame?shot=<nome>&i=<n> com o PNG no corpo -> local-assets/teaser/<nome>/<n>.png
// GET /rig.js e /shots.js servem o roteiro de camera e as tomadas para a pagina importar.
// Uso: node tools/capture/server.js   (porta 8791)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('local-assets/teaser');
const PORT = Number(process.env.CAPTURE_PORT) || 8791;
const safe = (s) => String(s || '').replace(/[^a-z0-9_-]/gi, '');

http.createServer((req, res) => {
  res.setHeader('access-control-allow-origin', '*');
  if (req.method === 'OPTIONS') { res.setHeader('access-control-allow-methods', 'POST'); res.setHeader('access-control-allow-headers', '*'); res.setHeader('access-control-allow-private-network', 'true'); res.end(); return; }
  const u = new URL(req.url, 'http://x');
  if (req.method === 'GET' && ['/rig.js', '/shots.js'].includes(u.pathname)) {
    res.setHeader('content-type', 'text/javascript; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    fs.createReadStream(new URL('.' + u.pathname, import.meta.url)).pipe(res);
    return;
  }
  const shot = safe(u.searchParams.get('shot'));
  if (req.method !== 'POST' || u.pathname !== '/frame' || !shot) { res.statusCode = 404; res.end(); return; }
  const i = String(Number(u.searchParams.get('i')) | 0).padStart(5, '0');
  const dir = path.join(ROOT, shot);
  fs.mkdirSync(dir, { recursive: true });
  const out = fs.createWriteStream(path.join(dir, `${i}.png`));
  req.pipe(out);
  out.on('finish', () => res.end('ok'));
  out.on('error', (e) => { res.statusCode = 500; res.end(String(e)); });
}).listen(PORT, '127.0.0.1', () => console.log(`captura em http://127.0.0.1:${PORT} -> ${ROOT}`));
