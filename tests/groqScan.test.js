// Groq as an optional backup for Gemini. Both are faked; nothing leaves this process.
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startApiServer } = require('./helpers/apiServer');
const { canGroqHelp, requestGroqScan, GROQ_SCAN_MODEL } = require('../server/groqScan');
const { judge, pickPhotos, report } = require('../scripts/measure-groq-scan');

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
const dish = {
  name_th: 'ผัดไทย', name_en: 'Pad thai', confidence: 0.8,
  estimated_grams: { min: 200, likely: 300, max: 350 }, estimated_nutrition: { kcal: 500 },
};
const groqAnswer = (content = JSON.stringify({ reference_object: '', items: [dish] }), finish = 'stop') =>
  json({ choices: [{ finish_reason: finish, message: { content } }], usage: { total_tokens: 4321 } });

describe('requestGroqScan', () => {
  const ask = (fetchImpl, over = {}) => requestGroqScan({ apiKey: 'k', prompt: 'p', base64: 'aGk=', mimeType: 'image/png', fetchImpl, ...over });

  test('sends the photo, the prompt and a standard JSON schema', async () => {
    let sent;
    const answer = await ask(async (url, options) => { sent = { url, ...options, body: JSON.parse(options.body) }; return groqAnswer(); });
    assert.equal(sent.headers.Authorization, 'Bearer k');
    assert.ok(!sent.url.includes('k='), 'the key is not in the address');
    assert.equal(sent.body.model, GROQ_SCAN_MODEL);
    assert.equal(sent.body.messages[0].content[1].image_url.url, 'data:image/png;base64,aGk=');
    const { schema } = sent.body.response_format.json_schema;
    assert.equal(schema.properties.items.items.properties.estimated_grams.properties.likely.type, 'number');
    assert.deepEqual(schema.properties.items.items.required, ['name_th', 'estimated_grams', 'estimated_nutrition', 'confidence']);
    // Same shape as Gemini's answer.
    assert.equal(JSON.parse(answer.candidates[0].content.parts[0].text).items[0].name_th, 'ผัดไทย');
    assert.equal(answer.usageMetadata.totalTokenCount, 4321);
  });

  test('errors keep their status; empty and cut-off answers are errors', async () => {
    await assert.rejects(ask(async () => json({ error: { message: 'slow down' } }, 429, { 'retry-after': '7' })),
      (error) => error.status === 429 && error.retryAfterSeconds === 7 && error.message === 'slow down');
    await assert.rejects(ask(async () => groqAnswer('')), /empty/);
    await assert.rejects(ask(async () => groqAnswer('{"items":[', 'length')), /cut off/);
  });

  test('a photo Gemini refused is not sent on', () => {
    assert.equal(canGroqHelp({ status: 400 }), false);
    for (const error of [{ status: 429 }, { status: 503 }, { name: 'AbortError' }]) assert.equal(canGroqHelp(error), true);
  });
});

describe('POST /api/ai/scan with the Groq backup on', () => {
  let api;
  let token;
  let gemini;
  let groq;
  let groqCalls;
  const realFetch = globalThis.fetch;

  before(async () => {
    api = await startApiServer({ env: { GEMINI_API_KEY: 'g', GEMINI_SCAN_MODELS: 'gemini-test', GROQ_API_KEY: 'k', GROQ_SCAN_BACKUP: 'true' } });
    globalThis.fetch = async (url, options) => {
      const target = String(url);
      if (target.startsWith('https://generativelanguage.googleapis.com/')) return gemini();
      if (target.startsWith('https://api.groq.com/')) { groqCalls += 1; return groq(); }
      return realFetch(url, options);
    };
    const reg = await api.request('POST', '/api/auth/register', { body: { email: 'groq@caltrack.test', password: 'secret123' } });
    token = reg.body.user.token;
  });
  after(async () => {
    globalThis.fetch = realFetch;
    await api?.stop();
  });
  beforeEach(() => {
    groqCalls = 0;
    groq = async () => groqAnswer();
  });
  const scan = () => api.request('POST', '/api/ai/scan', { token, body: { imageBase64: 'aGVsbG8=', mimeType: 'image/jpeg' } });
  const lastLog = async (id) => {
    for (let i = 0; i < 100; i += 1) {
      const row = await api.model('ScanLog').findById(id).lean();
      if (row) return row;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('scan was not logged');
  };

  test('Gemini out of quota: Groq answers in the same shape and the log says who did', async () => {
    gemini = async () => json({ error: { message: 'quota', status: 'RESOURCE_EXHAUSTED' } }, 429);
    const res = await scan();
    assert.equal(res.status, 200);
    assert.equal(res.body.source, 'gemini_vision'); // the app's marker for "answered by AI"
    assert.equal(res.body.result.items[0].name_th, 'ผัดไทย');
    const log = await lastLog(res.body.scanLogId);
    assert.equal(log.model, `groq/${GROQ_SCAN_MODEL}`);
    assert.equal(log.tokens, 4321);
  });

  test('Gemini working, or refusing the photo: Groq is not asked', async () => {
    gemini = async () => json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ reference_object: '', items: [dish] }) }] } }] });
    assert.equal((await scan()).status, 200);
    gemini = async () => json({ error: { message: 'bad image' } }, 400);
    assert.equal((await scan()).body.code, 'INVALID_IMAGE_REQUEST');
    assert.equal(groqCalls, 0);
  });

  test("both down: the user gets Gemini's message", async () => {
    gemini = async () => json({ error: { message: 'down' } }, 503);
    groq = async () => json({ error: { message: 'also down' } }, 500);
    const res = await scan();
    assert.equal(res.status, 502);
    assert.equal(res.body.code, 'AI_TEMPORARILY_UNAVAILABLE');
    assert.equal(groqCalls, 1);
  });
});

describe('measure-groq-scan helpers', () => {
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
    ], labels);
    assert.match(text, /1\/2 \(50%\)/);
    assert.match(text, /2\/2 \(100%\)/);
    assert.match(text, /\| b \| ต้มยำกุ้ง \| แกงส้ม \|/);
  });
});
