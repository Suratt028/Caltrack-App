const { test } = require('node:test');
const assert = require('node:assert/strict');
const { describeFoods } = require('../server/describeFoods');
const { startApiServer } = require('./helpers/apiServer');

const env = { CLOUDFLARE_ACCOUNT_ID: 'test', CLOUDFLARE_API_TOKEN: 'test' };
const reply = names => async () => ({
  ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ names }) } }] }),
});

test('suggestions use only stored foods, deduplicate and interleave matches', async () => {
  const rows = [{ foodId: '1', kcal: 80 }, { foodId: '2' }, { foodId: '3' }];
  const calls = [];
  const result = await describeFoods('ยำมะละกอ', async name => {
    calls.push(name);
    return name === 'ส้มตำ' ? rows.slice(0, 2) : [rows[2], rows[0]];
  }, env, reply([' ส้มตำ ', 'ส้มตำ', '', null, { kcal: 1 }, 'ตำไทย']));
  assert.deepEqual(calls, ['ส้มตำ', 'ตำไทย']);
  assert.deepEqual(result, [rows[0], rows[2], rows[1]]);
});

test('empty suggestions, invalid replies and missing configuration never query MongoDB', async () => {
  assert.deepEqual(await describeFoods('xyz', assert.fail, env, reply([])), []);
  await assert.rejects(describeFoods('xyz', assert.fail, env, reply(null)), /Invalid/);
  await assert.rejects(describeFoods('xyz', assert.fail, {}, assert.fail), /unavailable/);
});

test('description search requires login and stored adult age, normal search works without AI', async t => {
  const api = await startApiServer({ env: { CLOUDFLARE_API_TOKEN: '' } });
  t.after(() => api.stop());
  const path = '/api/foods/describe';
  const body = { q: 'ยำมะละกอ', age: 30 };
  assert.equal((await api.request('POST', path, { body })).status, 401);
  const { body: { user } } = await api.request('POST', '/api/auth/register', {
    body: { email: 'describe@caltrack.test', password: 'Test-Pass-1' },
  });
  const send = data => api.request('POST', path, { token: user.token, body: data });
  await api.setAge(user.id, 17);
  assert.equal((await send(body)).status, 403);
  await api.setAge(user.id, 25);
  assert.equal((await send({ q: [] })).status, 400);
  assert.equal((await send(body)).status, 503);
  assert.equal((await api.request('GET', '/api/foods/search?q=rice')).status, 200);
});
