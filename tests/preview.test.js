import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { preview } from '../tools/preview.mjs';

test('preview serves the app and worker and keeps repository files private', async t => {
  const server = preview().listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const get = (path, method = 'GET') => fetch('http://127.0.0.1:' + server.address().port + path, { method });
  assert.match(await (await get('/?debug')).text(), /<title>CORNER/);
  for (const path of ['/sw.js', '/js/app.js', '/js/core/version.js']) {
    const response = await get(path, 'HEAD');
    assert.equal(response.headers.get('Content-Type'), 'text/javascript');
    assert.equal(response.headers.get('Cache-Control'), 'no-cache');
  }
  for (const path of ['/.git/config', '/docs/development.md', '/tools/preview.mjs', '/package.json',
    '/js/%2e%2e%2fpackage.json', '/assets/.hidden.js', '/js/%ZZ', '/js/']) {
    assert.equal((await get(path)).status, 404, path);
  }
  assert.equal((await get('/sw.js', 'POST')).status, 405);
});
