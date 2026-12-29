// Free backup providers for when Gemini fails. All are faked; nothing leaves this process.
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startApiServer } = require('./helpers/apiServer');
const { PROVIDERS, backupProviders, canBackupHelp, requestScan, scanWithBackups } = require('../server/backupScan');
const { SHORT_SCAN_PROMPT, parseScanJson } = require('../server/scanPrompt');
const { judge, pickPhotos, report } = require('../scripts/measure-backup-scan');

const KEYS = { GROQ_API_KEY: 'gk', CLOUDFLARE_API_TOKEN: 'ct', CLOUDFLARE_ACCOUNT_ID: 'acc', OPENROUTER_API_KEY: 'ok' };
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
const dish = {
  name_th: 'ผัดไทย', name_en: 'Pad thai', confidence: 0.8,
  estimated_grams: { min: 200, likely: 300, max: 350 }, estimated_nutrition: { kcal: 500 },
};
const good = (content = JSON.stringify({ reference_object: '', items: [dish] }), finish = 'stop') =>
  json({ choices: [{ finish_reason: finish, message: { content } }], usage: { total_tokens: 4321 } });

describe('backup providers', () => {
  const ask = (name, fetchImpl) => requestScan(name, { env: KEYS, prompt: 'คำสั่ง', base64: 'aGk=', mimeType: 'image/png', fetchImpl });

  test('each gets its own address, key and model, and the same photo', async () => {
    const expected = {
      groq: ['https://api.groq.com/openai/v1/chat/completions', 'gk'],
      cloudflare: ['https://api.cloudflare.com/client/v4/accounts/acc/ai/v1/chat/completions', 'ct'],
      openrouter: ['https://openrouter.ai/api/v1/chat/completions', 'ok'],
    };
    assert.deepEqual(Object.keys(PROVIDERS), Object.keys(expected));
    for (const [name, [url, key]] of Object.entries(expected)) {
      let sent;
      const answer = await ask(name, async (to, options) => { sent = { to, ...options, body: JSON.parse(options.body) }; return good(); });
      assert.equal(sent.to, url);
      assert.equal(sent.headers.Authorization, `Bearer ${key}`);
      assert.equal(sent.body.model, PROVIDERS[name].model);
      const [text, image] = sent.body.messages[0].content;
      assert.ok(text.text.startsWith('คำสั่ง'));
      assert.equal(image.image_url.url, 'data:image/png;base64,aGk=');
      // The answer's shape reaches every model, as a setting or in the prompt.
      assert.match(name === 'groq' ? JSON.stringify(sent.body.response_format) : text.text, /"estimated_grams":\{"type":"object"/);
      assert.equal(answer.usageMetadata.totalTokenCount, 4321);
      assert.equal(parseScanJson(answer.candidates[0].content.parts[0].text).items[0].name_th, 'ผัดไทย');
    }
  });

  test('errors keep their status, also when they come inside a 200', async () => {
    await assert.rejects(ask('groq', async () => json({ error: { message: 'slow down' } }, 429, { 'retry-after': '7' })),
      (error) => error.status === 429 && error.retryAfterSeconds === 7);
    await assert.rejects(ask('cloudflare', async () => json({ errors: [{ code: 3036, message: 'daily free allocation' }] }, 429)), /daily free/);
    await assert.rejects(ask('openrouter', async () => json({ error: { code: 503, message: 'provider down' } })), (error) => error.status === 503);
    await assert.rejects(ask('groq', async () => good('')), /empty answer/);
    await assert.rejects(ask('groq', async () => good('{"items":[', 'length')), /cut off/);
  });

  test('only named providers with all their keys are used, in the given order', () => {
    const warnings = [];
    const use = (SCAN_BACKUP, keys = KEYS) => backupProviders({ ...keys, SCAN_BACKUP }, { warn: (text) => warnings.push(text) });
    assert.deepEqual(use(''), []);
    assert.deepEqual(use(undefined), []);
    assert.deepEqual(use(' OpenRouter, groq,groq'), ['openrouter', 'groq']);
    assert.deepEqual(warnings, []);
    assert.deepEqual(use('cloudflare,groq', { GROQ_API_KEY: 'gk', CLOUDFLARE_API_TOKEN: 'ct' }), ['groq']);
    assert.deepEqual(use('toString,nope'), []);
    assert.equal(warnings.length, 3);
    assert.ok(!warnings.join().includes('ct"'));
  });

  test('stops trying when the app is about to give up', async () => {
    let calls = 0;
    const answer = await scanWithBackups(['groq'], { env: KEYS, deadline: Date.now() + 500, fetchImpl: async () => { calls += 1; return good(); } });
    assert.equal(answer, null);
    assert.equal(calls, 0);
  });

  test('a photo Gemini refused is not sent on', () => {
    assert.equal(canBackupHelp({ status: 400 }), false);
    for (const error of [{ status: 429 }, { status: 503 }, { name: 'AbortError' }]) assert.equal(canBackupHelp(error), true);
  });

  test('JSON is found inside code blocks and text, and its absence is an error', () => {
    assert.deepEqual(parseScanJson('```json\n{"items":[]}\n```'), { items: [] });
    assert.deepEqual(parseScanJson('ผลคือ {"items":[]} ครับ'), { items: [] });
    assert.throws(() => parseScanJson('ไม่ทราบ'), SyntaxError);
  });
});

describe('POST /api/ai/scan with backups on', () => {
  let api;
  let token;
  let gemini;
  let replies;
  let asked;
  let lastPrompt;
  const realFetch = globalThis.fetch;
  const hosts = { 'https://api.groq.com/': 'groq', 'https://openrouter.ai/': 'openrouter', 'https://api.cloudflare.com/': 'cloudflare' };

  before(async () => {
    api = await startApiServer({ env: { GEMINI_API_KEY: 'g', GEMINI_SCAN_MODELS: 'gemini-test', ...KEYS, SCAN_BACKUP: 'groq,openrouter' } });
    globalThis.fetch = async (url, options) => {
      const target = String(url);
      if (target.startsWith('https://generativelanguage.googleapis.com/')) return gemini();
      const host = Object.keys(hosts).find((start) => target.startsWith(start));
      if (host) { asked.push(hosts[host]); lastPrompt = JSON.parse(options.body).messages[0].content[0].text; return replies[hosts[host]](); }
      return realFetch(url, options);
    };
    const reg = await api.request('POST', '/api/auth/register', { body: { email: 'backup@caltrack.test', password: 'secret123' } });
    token = reg.body.user.token;
    await api.setAge(reg.body.user.id);
  });
  after(async () => {
    globalThis.fetch = realFetch;
    await api?.stop();
  });
  beforeEach(() => {
    asked = [];
    replies = { groq: async () => good(), openrouter: async () => good() };
    gemini = async () => json({ error: { message: 'quota', status: 'RESOURCE_EXHAUSTED' } }, 429);
  });
  const scan = () => api.request('POST', '/api/ai/scan', { token, body: { imageBase64: 'aGVsbG8=', mimeType: 'image/jpeg' } });
  const logged = async (id) => {
    for (let i = 0; i < 100; i += 1) {
      const row = await api.model('ScanLog').findById(id).lean();
      if (row) return row;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('scan was not logged');
  };

  test('Gemini out of quota: the first backup answers in the same shape and is logged', async () => {
    const res = await scan();
    assert.ok(lastPrompt.startsWith(SHORT_SCAN_PROMPT));
    assert.equal(res.status, 200);
    assert.equal(res.body.source, 'gemini_vision'); // the app's marker for "answered by AI"
    assert.equal(res.body.result.items[0].name_th, 'ผัดไทย');
    const row = await logged(res.body.scanLogId);
    assert.equal(row.model, `groq/${PROVIDERS.groq.model}`);
    assert.equal(row.tokens, 4321);
    assert.deepEqual(asked, ['groq']);
  });

  test('the next backup is tried when the first fails', async () => {
    replies.groq = async () => json({ error: { message: 'limit' } }, 429);
    const res = await scan();
    assert.equal(res.status, 200);
    assert.equal((await logged(res.body.scanLogId)).model, `openrouter/${PROVIDERS.openrouter.model}`);
    assert.deepEqual(asked, ['groq', 'openrouter']);
  });

  test('Gemini working, or refusing the photo: no backup is asked', async () => {
    gemini = async () => json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ reference_object: '', items: [dish] }) }] } }] });
    assert.equal((await scan()).status, 200);
    gemini = async () => json({ error: { message: 'bad image' } }, 400);
    assert.equal((await scan()).body.code, 'INVALID_IMAGE_REQUEST');
    assert.deepEqual(asked, []);
  });

  test("everything down: the user gets Gemini's message", async () => {
    gemini = async () => json({ error: { message: 'down' } }, 503);
    replies = { groq: async () => json({}, 500), openrouter: async () => { throw new TypeError('fetch failed'); } };
    const res = await scan();
    assert.equal(res.status, 502);
    assert.equal(res.body.code, 'AI_TEMPORARILY_UNAVAILABLE');
    assert.deepEqual(asked, ['groq', 'openrouter']);
  });
});

describe('measure-backup-scan helpers', () => {
  const labels = {
    PadThai: { nameTh: 'ผัดไทย', foods: [{ foodId: 'pad', match: 'exact' }] },
    Soup: { nameTh: 'แกงจืด', foods: [] },
    TomYum: { nameTh: 'ต้มยำกุ้ง', foods: [{ foodId: 'tom', match: 'exact' }] },
  };
  const core = { kcal: 1, protein_g: 1, fat_g: 1, carbAvailable_g: 1 };
  const foods = [{ foodId: 'pad', nameTh: 'ก๋วยเตี๋ยวผัดไทย, ใส่ไข่', ...core }, { foodId: 'tom', nameTh: 'ต้มยำ, กุ้ง', ...core }];

  test('photos come from the test split, spread over dishes we can check', () => {
    const manifest = '\ufefffile,label,split,group,source\n' + [
      'a,PadThai,train,g,sa', 'b,PadThai,test,g,sb', 'c,PadThai,test,g,sc', 'd,Soup,test,g,sd', 'e,TomYum,test,g,se',
    ].join('\r\n');
    assert.deepEqual(pickPhotos(manifest, labels, 3).map((p) => p.file), ['b', 'e', 'c']);
    assert.equal(pickPhotos(manifest, labels, 99).length, 3);
  });

  test('an answer counts when its food or its name is the labelled dish', () => {
    assert.equal(judge({ name_th: 'ผัดไทย' }, labels.PadThai, foods).right, true);
    assert.equal(judge({ name_th: 'ต้มยำ, กุ้ง' }, labels.TomYum, foods).right, true);
    assert.equal(judge({ name_th: 'ซุปกุ้ง', aliases: ['ต้มยำกุ้ง'] }, labels.TomYum, foods).right, true);
    assert.equal(judge({ name_th: 'ผัดไทย' }, labels.TomYum, foods).right, false);
    assert.equal(judge(undefined, labels.TomYum, foods).right, false);
  });

  test('the report counts both models and lists the misses', () => {
    const text = report([
      { file: 'a', label: 'PadThai', right: true, names: ['ผัดไทย'], tokens: 4000, ours: { right: true } },
      { file: 'b', label: 'TomYum', right: false, names: ['แกงส้ม'], tokens: 5000, ours: { right: true } },
    ], labels, 'test-model');
    assert.match(text, /test-model/);
    assert.match(text, /1\/2 \(50%\)/);
    const variant = report([{ file: 'c', label: 'PadThai', right: false, names: ['ผัดไทย, กุ้ง'] }], labels, 'm');
    assert.match(variant, /เลือกอาหารถูกให้เลย: 0\/1/);
    assert.match(variant, /ระบุคนละแบบ.*: 1\/1/);
    assert.match(report([{ file: 'd', label: 'TomYum', right: false, names: [], error: 'x' }], labels, 'm'), /0\/1/);
    assert.match(text, /2\/2 \(100%\)/);
    assert.match(text, /\| b \| ต้มยำกุ้ง \| แกงส้ม \|/);
  });
});
