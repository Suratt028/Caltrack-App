// Chat history over HTTP: whose conversations are reached, what is kept, and when it goes.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { transformFileSync } = require('@babel/core');
const { startApiServer } = require('./helpers/apiServer');
const { MAX_CONVERSATIONS, MAX_TURNS } = require('../server/chatHistory');

const BASE = '/api/chat/conversations';
const TALK = 'talk_00000001';
let api;
let request;
let alice;
let bob;
let admin;

async function register(name) {
  const { body } = await request('POST', '/api/auth/register', {
    body: { email: `${name}@caltrack.test`, password: 'secret123', displayName: name },
  });
  return body.user;
}
const save = (user, talk, id, turn) => request('PUT', `${BASE}/${talk}/turns/${id}`, { token: user.token, body: { turn } });
const list = async (user) => (await request('GET', BASE, { token: user.token })).body.conversations;
const open = (user, talk = TALK) => request('GET', `${BASE}/${talk}`, { token: user.token });

before(async () => {
  api = await startApiServer();
  request = api.request;
  alice = await register('alice-history');
  bob = await register('bob-history');
  const login = await request('POST', '/api/admin/login', { body: { email: api.env.ADMIN_EMAIL, password: api.env.ADMIN_PASSWORD } });
  admin = { token: login.body.token };
});
after(() => api?.stop());

test('turns are added in order, and sending one again replaces it', async () => {
  assert.equal((await save(alice, TALK, 'turn_0001', { question: 'ข้าวมันไก่ต้มกี่แคล', reply: 'ราว 600', source: 'cloudflare' })).status, 200);
  await save(alice, TALK, 'turn_0002', { question: 'เพิ่ม', add: { name: 'ข้าวมันไก่ต้ม' } });
  await save(alice, TALK, 'turn_0002', { question: 'เพิ่ม', add: { name: 'ข้าวมันไก่ต้ม', saved: { logId: 'a'.repeat(24), name: 'ข้าวมัน, ไก่ต้ม', kcal: 580, day: '2026-12-29' } } });
  const { body: { conversation } } = await open(alice);
  assert.equal(conversation.title, 'ข้าวมันไก่ต้มกี่แคล');
  assert.deepEqual(conversation.turns.map(({ id }) => id), ['turn_0001', 'turn_0002']);
  assert.equal(conversation.turns[1].add.saved.kcal, 580);
  assert.equal('userId' in conversation, false);
  assert.deepEqual((await list(alice)).map(({ id }) => id), [TALK]);
});

test('the same turn arriving twice at once is kept once', async () => {
  await Promise.all(Array.from({ length: 4 }, () => save(bob, 'talk_race01', 'turn_race1', { question: 'x' })));
  assert.equal((await open(bob, 'talk_race01')).body.conversation.turns.length, 1);
  await request('DELETE', BASE, { token: bob.token });
});

test("another account cannot list, open, continue or delete someone's conversation", async () => {
  assert.deepEqual(await list(bob), []);
  assert.equal((await open(bob)).status, 404);
  assert.equal((await request('DELETE', `${BASE}/${TALK}`, { token: bob.token })).status, 404);
  // The same id is Bob's own new conversation, whatever owner the body names.
  await save(bob, TALK, 'turn_0009', { question: 'ของบ๊อบ', userId: alice.id });
  await request('DELETE', BASE, { token: bob.token });
  const { turns } = (await open(alice)).body.conversation;
  assert.equal(turns.length, 2);
  assert.doesNotMatch(JSON.stringify(turns), /บ๊อบ/);
  assert.equal((await request('GET', BASE)).status, 401);
  assert.equal((await request('GET', BASE, { token: admin.token })).status, 403);
});

test('only known fields within their limits are kept', async () => {
  await save(alice, 'talk_clean1', 'turn_0001', {
    question: 'q'.repeat(3000), reply: 'r'.repeat(9000), source: 'evil', day: '2026-02-30', usedDay: '2026-12-29', cards: ['summary', 'x'],
    options: Array.from({ length: 9 }, () => ({ kind: 'other', text: 'o'.repeat(200) })), email: 'private', $where: '1',
    add: { quantity: -1, meal: 'brunch', secret: 'private' },
  });
  const { turns: [turn] } = (await open(alice, 'talk_clean1')).body.conversation;
  assert.deepEqual(Object.keys(turn).sort(), ['add', 'cards', 'id', 'options', 'question', 'reply', 'usedDay']);
  assert.deepEqual([turn.question.length, turn.reply.length, turn.options.length, turn.options[0].text.length], [1000, 4000, 6, 80]);
  assert.deepEqual(turn.cards, ['summary']);
  assert.ok(!turn.add || !Object.keys(turn.add).length);
  for (const [talk, id, body] of [['short', 'turn_0001', { question: 'x' }], [TALK, 'a.b$c.defg', { question: 'x' }], [TALK, 'turn_0003', {}], [TALK, 'turn_0003', null]]) {
    assert.equal((await save(alice, talk, id, body)).status, 400);
  }
});

test('old conversations and old turns make room for new ones', async () => {
  for (let i = 0; i <= MAX_CONVERSATIONS; i += 1) await save(bob, `talk_many_${i}`, 'turn_0001', { question: `คำถาม ${i}` });
  const kept = await list(bob);
  assert.equal(kept.length, MAX_CONVERSATIONS);
  assert.equal(kept[0].id, `talk_many_${MAX_CONVERSATIONS}`);
  assert.equal((await open(bob, 'talk_many_0')).status, 404);
  for (let i = 0; i <= MAX_TURNS; i += 1) await save(bob, 'talk_many_9', `turn_long_${i}`, { question: 'x' });
  const { turns } = (await open(bob, 'talk_many_9')).body.conversation;
  assert.equal(turns.length, MAX_TURNS);
  assert.equal(turns.at(-1).id, `turn_long_${MAX_TURNS}`);
});

test('clearing the data or deleting the account removes the history, and only theirs', async () => {
  const count = (user) => api.model('ChatConversation').countDocuments({ userId: user.id });
  assert.equal((await request('DELETE', `/api/users/${bob.id}/data`, { token: bob.token })).status, 200);
  assert.equal(await count(bob), 0);
  assert.equal(await count(alice), 2);
  const users = await request('GET', '/api/admin/users', { token: admin.token });
  assert.doesNotMatch(JSON.stringify(users.body), /ข้าวมันไก่ต้ม/);
  assert.equal((await request('DELETE', `/api/admin/users/${alice.id}`, { token: admin.token })).status, 200);
  assert.equal(await count(alice), 0);
});

test('an unfinished or failed question is not kept', () => {
  const source = transformFileSync(require.resolve('../src/utils/useChatHistory'), { plugins: ['@babel/plugin-transform-modules-commonjs'] }).code;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', source)(mod, mod.exports, () => ({}));
  const { turnToKeep } = mod.exports;
  assert.equal(turnToKeep({ id: 'a', question: 'q', pending: true }), null);
  assert.equal(turnToKeep({ id: 'a', question: 'q', note: { request: {} } }), null);
  assert.deepEqual(turnToKeep({ id: 'a', question: 'q', pending: false, note: { request: {}, consent: true } }), { id: 'a', question: 'q' });
});
