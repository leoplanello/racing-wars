// Servidor: video com HTTP Range (o Safari do iOS so toca <video> com 206) e MIME de .mp4.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { start, resolveFile } from '../server/app.js';

test('arquivos estaticos respondem Range com 206/416 e 200 completo', async () => {
  const name = `/_range-test-${process.pid}.mp4`;
  const file = resolveFile(name);
  const body = Buffer.from('0123456789abcdefghij'); // 20 bytes
  fs.writeFileSync(file, body);
  const app = await start(0);
  try {
    const url = `http://127.0.0.1:${app.port}${name}`;

    const full = await fetch(url);
    assert.equal(full.status, 200);
    assert.equal(full.headers.get('content-type'), 'video/mp4');
    assert.equal(full.headers.get('accept-ranges'), 'bytes');
    assert.equal(full.headers.get('content-length'), '20');
    assert.equal(await full.text(), body.toString());

    const part = await fetch(url, { headers: { range: 'bytes=2-5' } });
    assert.equal(part.status, 206);
    assert.equal(part.headers.get('content-range'), 'bytes 2-5/20');
    assert.equal(part.headers.get('content-length'), '4');
    assert.equal(await part.text(), '2345');

    const open = await fetch(url, { headers: { range: 'bytes=15-' } });
    assert.equal(open.status, 206);
    assert.equal(open.headers.get('content-range'), 'bytes 15-19/20');
    assert.equal(await open.text(), 'fghij');

    const suffix = await fetch(url, { headers: { range: 'bytes=-3' } });
    assert.equal(suffix.status, 206);
    assert.equal(await suffix.text(), 'hij');

    const bad = await fetch(url, { headers: { range: 'bytes=20-30' } });
    assert.equal(bad.status, 416);
    assert.equal(bad.headers.get('content-range'), 'bytes */20');
    await bad.arrayBuffer();

    const versioned = await fetch(`http://127.0.0.1:${app.port}/_v/x${name}`, { headers: { range: 'bytes=0-0' } });
    assert.equal(versioned.status, 206);
    assert.match(versioned.headers.get('cache-control'), /immutable/);
    assert.equal(await versioned.text(), '0');

    const dir = await fetch(`http://127.0.0.1:${app.port}/host/`);
    assert.equal(dir.status, 404);
    await dir.arrayBuffer();
  } finally {
    await app.close();
    fs.rmSync(file, { force: true });
  }
});
