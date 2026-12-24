const test = require('node:test');
const assert = require('node:assert/strict');
const { createAdminSession, createLogInspector } = require('../src/screens/Admin/adminSession');
const unauthorized = () => Object.assign(new Error('expired'), { status: 401 });

for (const failed of [false, true]) {
  test('ignore previous log ' + (failed ? 'error' : 'result') + ' after switching users', async () => {
    const inspector = createLogInspector();
    const pending = Promise.withResolvers();
    const seen = [];
    const first = inspector.load(() => pending.promise, value => seen.push(value));
    await inspector.load(async () => ({ logs: ['B'] }), value => seen.push(value));
    if (failed) pending.reject(new Error('old'));
    else pending.resolve({ logs: ['A'] });
    await first;
    assert.deepEqual(seen, [{ logs: ['B'] }]);
  });
}

test('closing modal cancels pending update', async () => {
  const inspector = createLogInspector();
  const task = inspector.load(async () => ({ logs: [] }), assert.fail);
  inspector.cancel();
  await task;
});

test('parallel unauthorized requests expire only once', async () => {
  let count = 0;
  const session = createAdminSession('test', async () => { throw unauthorized(); }, () => count++);
  await Promise.all(['users', 'foods'].map(path => assert.rejects(session.request(path), { status: 401 })));
  assert.equal(count, 1);
});

test('logout discards late success and unauthorized response and blocks new requests', async () => {
  let calls = 0;
  const session = createAdminSession('test', async path => {
    calls++;
    if (path === 'users') throw unauthorized();
    return [];
  }, assert.fail);
  const a = session.request('foods');
  const b = session.request('users');
  session.close();
  await Promise.all([assert.rejects(a, /closed/), assert.rejects(b, { status: 401 }),
    assert.rejects(session.request('foods'), /closed/)]);
  assert.equal(calls, 2);
});

test('ordinary errors preserve session and request options', async () => {
  const session = createAdminSession('test', async (path, token, options) => {
    if (!options) throw new Error('offline');
    return [path, token, options.method];
  }, assert.fail);
  await assert.rejects(session.request('users'), /offline/);
  assert.deepEqual(await session.request('users', {method:'PATCH'}), ['users', 'test', 'PATCH']);
});
