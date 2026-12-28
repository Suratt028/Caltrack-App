const test = require('node:test');
const assert = require('node:assert/strict');
const { createChatHandler, configuredProviders, plainText } = require('../server/chat');

test('provider list returns names only and requires both Cloudflare settings', () => {
  const env = { GEMINI_API_KEY: 'fake', OPENAI_API_KEY: ' ', CLOUDFLARE_API_TOKEN: 'fake' };
  assert.deepEqual(configuredProviders(env), ['gemini']);
  assert.deepEqual(configuredProviders({ ...env, CLOUDFLARE_ACCOUNT_ID: 'fake' }), ['cloudflare']);
  assert.deepEqual(configuredProviders({}), []);
});

test('Cloudflare answers first, Groq is next, and Gemini is kept for scans', async () => {
  const env = { GEMINI_API_KEY: 'fake', GROQ_API_KEY: 'fake', CLOUDFLARE_API_TOKEN: 'fake', CLOUDFLARE_ACCOUNT_ID: 'fake' };
  assert.deepEqual(configuredProviders(env), ['cloudflare', 'groq']);
  const calls = [];
  const mock = async (url, options) => {
    calls.push([new URL(url).hostname, JSON.parse(options.body)]);
    return Response.json({ choices: [{ message: { content: 'ok' } }] });
  };
  assert.equal((await run([user], mock, 'fake', undefined, env)).code, 200);
  assert.equal(calls[0][0], 'api.cloudflare.com');
  assert.equal((await run([user], mock, 'fake', 'gemini', env)).code, 503);
  assert.equal(calls.length, 1);
  await run([user], mock, 'fake', 'groq', env);
  // Groq shut llama-3.3-70b-versatile down on 16 Aug 2026.
  assert.equal(calls[1][1].model, 'openai/gpt-oss-120b');
});

test('a question that hangs is asked once more, other failures are not', async () => {
  const env = { GROQ_API_KEY: 'fake' };
  const failing = (name, times) => {
    const mock = async () => {
      mock.calls += 1;
      if (mock.calls <= times) throw new DOMException('private', name);
      return Response.json({ choices: [{ message: { content: 'ok' } }] });
    };
    mock.calls = 0;
    return mock;
  };
  for (const [name, times, code, calls] of [['TimeoutError', 1, 200, 2], ['TimeoutError', 9, 503, 2], ['NetworkError', 9, 503, 1]]) {
    const mock = failing(name, times);
    assert.equal((await run([user], mock, '', 'groq', env)).code, code);
    assert.equal(mock.calls, calls);
  }
  assert.equal((await run([user], async () => Response.json(null), '', 'groq', env)).code, 503);
});

const user = { role: 'user', content: 'แนะนำมื้อเช้า' };
async function run(messages, fetchImpl, apiKey = 'test-key', provider, env = {}) {
  const res = {
    code: 200,
    set(name, value) { this[name] = value; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; },
  };
  await createChatHandler({ env, apiKey, fetchImpl })({ body: { messages, provider, email: 'private' } }, res);
  return res;
}

for (const [provider, host, key] of [
  ['groq', 'api.groq.com', 'GROQ_API_KEY'],
  ['openai', 'api.openai.com', 'OPENAI_API_KEY'],
  ['openrouter', 'openrouter.ai', 'OPENROUTER_API_KEY'],
  ['cloudflare', 'api.cloudflare.com', 'CLOUDFLARE_API_TOKEN'],
]) {
  test(provider + ' sends only chat text to the selected host', async () => {
    const calls = [];
    const mock = async (url, options) => {
      calls.push([url, options]);
      return Response.json({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] });
    };
    const env = { [key]: 'dummy', CLOUDFLARE_ACCOUNT_ID: 'account' };
    const result = await run([{ ...user, profile: 'private' }], mock, '', provider, env);
    assert.deepEqual(result.body, { reply: 'ok' });
    assert.equal(calls.length, 1);
    const [[url, options]] = calls;
    assert.equal(new URL(url).hostname, host);
    assert.equal(options.headers.Authorization, 'Bearer dummy');
    assert.deepEqual(JSON.parse(options.body).messages[1], user);
    assert.ok(!options.body.includes('private'));
    assert.equal((await run([user], mock, 'gemini-key', provider)).code, 503);
    assert.equal(calls.length, 1);
  });
}

test('reject arbitrary provider names without contacting an endpoint', async () => {
  for (const provider of ['__proto__', 'constructor', 'https://example.org', ['openai']]) {
    assert.equal((await run([user], null, '', provider)).code, 400);
  }
});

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

test('Markdown marks are taken out and the words stay', () => {
  for (const [markdown, plain] of [
    ['- **แกงจืดเต้าหู้:** ประมาณ 300 kcal', '- แกงจืดเต้าหู้: ประมาณ 300 kcal'],
    ['กินไป 48 **50 กรัม** แล้ว', 'กินไป 48 50 กรัม แล้ว'],
    ['โปรตีน**พอ**แล้ว', 'โปรตีนพอแล้ว'],
    ['## มื้อเย็น\n* ปลานึ่ง\n  * ผักลวก\n* **ไข่ต้ม**', 'มื้อเย็น\n- ปลานึ่ง\n  - ผักลวก\n- ไข่ต้ม'],
    ['ลอง *ปลาย่าง* หรือ __ไข่ต้ม__ หรือ ***เต้าหู้***', 'ลอง ปลาย่าง หรือ ไข่ต้ม หรือ เต้าหู้'],
    ['```text\nกดปุ่ม `สรุปวันนี้`\n```', 'กดปุ่ม สรุปวันนี้'],
    ['คำตอบที่ถูกตัด **แกงจืด', 'คำตอบที่ถูกตัด แกงจืด'],
  ]) assert.equal(plainText(markdown), plain);
});

test('text that only looks like Markdown is kept', () => {
  for (const text of [
    '2*3*4 = 24 และ 2 * 3 * 4', '2**3 และ 4 ** 5', '150 × 2 = 300', '1. ข้าวต้ม\n2. ไข่ต้ม', '- ปลา\n- ผัก',
    '> 500 kcal', 'เมนู #1', 'ราคา 50*', 'food_name_th', 'ข้าว (1 จาน) ~300 kcal\n\nกินคู่กับผัก',
  ]) assert.equal(plainText(text), text);
});

test('every provider gives plain text, and an answer of marks alone counts as no answer', async () => {
  const env = { GROQ_API_KEY: 'x', OPENAI_API_KEY: 'x', OPENROUTER_API_KEY: 'x', CLOUDFLARE_API_TOKEN: 'x', CLOUDFLARE_ACCOUNT_ID: 'x' };
  const says = (text) => async () => Response.json({
    candidates: [{ content: { parts: [{ text: text.slice(0, 3) }, { text: text.slice(3) }] } }], choices: [{ message: { content: text } }],
  });
  for (const provider of ['gemini', 'groq', 'openai', 'openrouter', 'cloudflare']) {
    assert.deepEqual((await run([user], says('**ไข่ต้ม** 2 ฟอง'), 'key', provider, provider === 'gemini' ? {} : env)).body, { reply: 'ไข่ต้ม 2 ฟอง' }, provider);
    assert.equal((await run([user], says('****'), 'key', provider, provider === 'gemini' ? {} : env)).code, 503, provider);
  }
});
