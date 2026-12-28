const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { once } = require('events');
const express = require('express');
const { createWebApp } = require('../server/webApp');
const { productionProblems } = require('../server/productionCheck');

test('serves the web app without hiding the API', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'caltrack-web-'));
  fs.mkdirSync(path.join(dir, '_expo', 'static'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), '<title>CalTrack</title>');
  fs.writeFileSync(path.join(dir, '_expo', 'static', 'app-abc.js'), 'app');
  const app = express();
  app.use(createWebApp(dir));
  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  app.get('/tickets', (req, res) => res.status(401).json({ error: 'sign in' }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const get = (url) => fetch(`http://127.0.0.1:${server.address().port}${url}`);

  for (const url of ['/', '/log', '/log/portion/INMU-T212', '/admin', '/login']) {
    const res = await get(url);
    assert.equal(res.status, 200, url);
    assert.match(await res.text(), /CalTrack/, url);
    assert.equal(res.headers.get('cache-control'), 'public, max-age=0', url);
  }
  assert.match((await get('/_expo/static/app-abc.js')).headers.get('cache-control'), /immutable/);
  assert.equal((await get('/health')).status, 200);
  assert.deepEqual(await (await get('/health')).json(), { status: 'ok' });
  assert.equal((await get('/tickets')).status, 401);
  assert.equal((await get('/api/unknown')).status, 404);
  assert.equal((await get('/_expo/static/old.js')).status, 404);
  assert.equal((await get('/missing.png')).status, 404);
});

test('a missing export stops the server with the command to run', () => {
  assert.throws(() => createWebApp(path.join(os.tmpdir(), 'caltrack-no-such-dir')), /expo export/);
});

test('a public server refuses weak secrets; a developer machine does not', () => {
  const strong = { AUTH_SECRET: 'x'.repeat(32), ADMIN_PASSWORD: 'private-value' };
  assert.deepEqual(productionProblems({}), []);
  assert.deepEqual(productionProblems({ NODE_ENV: 'production', ...strong }), []);
  assert.equal(productionProblems({ NODE_ENV: 'production' }).length, 2);
  assert.equal(productionProblems({ NODE_ENV: 'production', ...strong, ADMIN_PASSWORD: 'Admin@1234' }).length, 1);
});
