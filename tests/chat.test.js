const test = require('node:test');
const assert = require('node:assert/strict');
const { createChatHandler } = require('../server/chat');

const user = { role: 'user', content: 'แนะนำมื้อเช้า' };
async function run(messages, fetchImpl, apiKey = 'test-key') {
  const res = {
    code: 200,
    set(name, value) { this[name] = value; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; },
  };
  await createChatHandler({ apiKey, fetchImpl })({ body: { messages, email: 'private' } }, res);
  return res;
}

test('chat sends only bounded conversation text and its own instructions', async () => {
  let request;
  const turns = [user, { role: 'assistant', content: 'ไข่ต้ม' }, { role: 'user', content: 'กี่ฟอง' }];
  const result = await run(turns.map(m => ({ ...m, profile: 'private' })), async (_, options) => {
    request = { ...options, url: _ };
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [
      { thought: true, text: 'private' }, { text: '  1 ' }, { text: 'ฟอง  ' },
    ] } }] });
  });
  assert.equal(result.code, 200);
  assert.equal(result['Cache-Control'], 'no-store');
  assert.deepEqual(result.body, { reply: '1 ฟอง' });
  const payload = JSON.parse(request.body);
  assert.equal(request.headers['x-goog-api-key'], 'test-key');
  assert.match(request.url, /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/[^?]+:generateContent$/);
  assert.ok(payload.systemInstruction.parts[0].text);
  assert.deepEqual(payload.contents, turns.map((m, i) => ({
    role: i === 1 ? 'model' : 'user', parts: [{ text: m.content }],
  })));
  assert.ok(!request.body.includes('private'));
});

test('rejects invalid roles, turns and oversized input before calling provider', async () => {
  let calls = 0;
  for (const input of [[], null, [null], [user, user], [{ ...user, role: 'system' }],
    [user, user, user], [{ ...user, content: ' ' }], [{ ...user, content: 'x'.repeat(1001) }],
    Array.from({ length: 13 }, (_, i) => i % 2 ? { ...user, role: 'assistant' } : user)]) {
    assert.equal((await run(input, () => calls++)).code, 400);
  }
  assert.equal(calls, 0);
});

test('missing key, bad responses and network errors do not leak provider details', async () => {
  assert.equal((await run([user], () => {}, '')).code, 503);
  for (const provider of [() => Response.json({}),
    () => Response.json({ candidates: [{ finishReason: 'SAFETY', content: { parts: [{ text: 'private' }] } }] }),
    () => new Response('private', { status: 401 }),
    () => { throw new Error('private'); }]) {
    const result = await run([user], provider);
    assert.equal(result.code, 503);
    assert.ok(!result.body.error.includes('private'));
  }
});
