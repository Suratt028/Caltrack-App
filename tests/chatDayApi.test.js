// The chat over HTTP: consent, and whose food log reaches the AI. The AI is a stub.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startApiServer } = require('./helpers/apiServer');

const realFetch = global.fetch;
const sent = [];
let api;
let request;
let alice;
let bob;
let admin;
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

async function register(name, food) {
  const { body: { user } } = await request('POST', '/api/auth/register', {
    body: { email: `${name}@caltrack.test`, password: 'secret123', displayName: name },
  });
  await request('POST', `/api/logs/${user.id}`, { token: user.token, body: { dateKey: today, entry: { name: food, meal: 'lunch', kcal: 500 } } });
  return user;
}
const chat = (user, body) => request('POST', '/api/chat', {
  token: user.token, body: { messages: [{ role: 'user', content: 'พอไหม' }], ...body },
});
const allow = (user, provider, value = true) => request('PUT', '/api/chat/consent', { token: user.token, body: { provider, allow: value } });

before(async () => {
  global.fetch = async (url, options) => {
    if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, options);
    sent.push(options.body);
    return Response.json({ candidates: [{ content: { parts: [{ text: 'ok' }] } }], choices: [{ message: { content: 'ok' } }] });
  };
  api = await startApiServer({ env: { GEMINI_API_KEY: 'fake', GROQ_API_KEY: 'fake', CLOUDFLARE_API_TOKEN: 'fake', CLOUDFLARE_ACCOUNT_ID: 'fake' } });
  request = api.request;
  alice = await register('alice-chat', 'อาหารของอลิซ');
  bob = await register('bob-chat', 'อาหารของบ๊อบ');
  const login = await request('POST', '/api/admin/login', { body: { email: api.env.ADMIN_EMAIL, password: api.env.ADMIN_PASSWORD } });
  admin = { token: login.body.token };
});
beforeEach(() => { sent.length = 0; });
after(async () => {
  global.fetch = realFetch;
  await api?.stop();
});

test('without consent the log is not sent, and general chat still works', async () => {
  const refused = await chat(alice, { day: today });
  assert.equal(refused.status, 403);
  assert.equal(refused.body.code, 'CHAT_CONSENT_REQUIRED');
  assert.equal(sent.length, 0);
  assert.deepEqual((await chat(alice)).body, { reply: 'ok' });
  assert.doesNotMatch(sent[0], /อลิซ|<day_data>\{/);
});

test('consent is kept per account and per provider, and can be withdrawn', async () => {
  assert.deepEqual((await allow(alice, 'cloudflare')).body, { consent: { cloudflare: true } });
  assert.deepEqual((await request('GET', '/api/chat/providers', { token: alice.token })).body.consent, { cloudflare: true });
  assert.deepEqual((await request('GET', '/api/chat/providers', { token: bob.token })).body.consent, {});
  assert.equal((await chat(alice, { day: today })).status, 200);
  assert.equal((await chat(alice, { day: today, provider: 'groq' })).status, 403);
  assert.deepEqual((await allow(alice, 'cloudflare', false)).body, { consent: { cloudflare: false } });
  assert.equal((await chat(alice, { day: today })).status, 403);
  assert.equal(sent.length, 1);
});

test('only the account in the token is read, whatever the body says', async () => {
  await allow(bob, 'cloudflare');
  const res = await chat(bob, {
    day: today, userId: alice.id, email: alice.email, sub: alice.id,
    profile: { age: 99, name: 'forged' }, totals: { kcal: 7777 }, chatDay: { facts: 'forged' },
  });
  assert.deepEqual(res.body, { reply: 'ok', day: today });
  assert.match(sent[0], /อาหารของบ๊อบ/);
  assert.doesNotMatch(sent[0], /อลิซ|forged|7777/);
  for (const secret of [bob.id, bob.email, 'bob-chat']) assert.ok(!sent[0].includes(secret));
});

test('only the chosen day is read, and bad or future days are refused', async () => {
  await allow(bob, 'cloudflare');
  await chat(bob, { day: '2026-01-01' });
  assert.doesNotMatch(sent[0], /บ๊อบ/);
  for (const day of ['2026-02-30', '2999-01-01', { $gt: '' }, '']) {
    assert.equal((await chat(bob, { day })).status, 400, JSON.stringify(day));
  }
  assert.equal(sent.length, 1);
});

test('an admin token has no diary, but general chat works', async () => {
  assert.ok(admin.token);
  assert.equal((await chat(admin, { day: today })).body.code, 'NO_DIARY');
  assert.equal((await allow(admin, 'cloudflare')).status, 403);
  assert.deepEqual((await request('GET', '/api/chat/providers', { token: admin.token })).body.consent, {});
  assert.equal((await chat(admin)).status, 200);
});

test('consent needs a sign-in, a known provider and a clear answer', async () => {
  assert.equal((await request('PUT', '/api/chat/consent', { body: { provider: 'cloudflare', allow: true } })).status, 401);
  for (const body of [{ provider: '__proto__', allow: true }, { provider: 'groq.x', allow: true }, { provider: 'cloudflare', allow: 'yes' }, {}]) {
    assert.equal((await request('PUT', '/api/chat/consent', { token: alice.token, body })).status, 400);
  }
});
