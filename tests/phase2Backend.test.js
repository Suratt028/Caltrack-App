// Phase 2 backend: food-log validation, safe retries and all-or-nothing scan results.
// In-memory MongoDB; Gemini is faked, nothing leaves this process.
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startApiServer } = require('./helpers/apiServer');

const PAST_DAY = '2026-01-15';
const DAY_MS = 24 * 60 * 60 * 1000;
const bangkokDay = (offsetDays = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' })
  .format(new Date(Date.now() + offsetDays * DAY_MS));

const realFetch = globalThis.fetch;
let api;
let user;
let scanAnswer;

before(async () => {
  api = await startApiServer({ env: { GEMINI_API_KEY: 'test-key', GEMINI_SCAN_MODELS: 'gemini-test', REPORT_TIMEZONE: 'Asia/Bangkok' } });
  globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith('https://generativelanguage.googleapis.com/')) return realFetch(url, options);
    return new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(scanAnswer) }] } }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };
  await Promise.all(['Log', 'UserFood'].map((name) => api.model(name).init()));
  const res = await api.request('POST', '/api/auth/register', { body: { email: 'phase2@caltrack.test', password: 'secret123' } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  user = res.body.user;
});
after(async () => {
  globalThis.fetch = realFetch;
  await api?.stop();
});

const post = (body) => api.request('POST', `/api/logs/${user.id}`, { token: user.token, body });
const patch = (logId, body) => api.request('PATCH', `/api/logs/${user.id}/${logId}`, { token: user.token, body });
const countLogs = () => api.model('Log').countDocuments({ userId: user.id });

async function savedLog(entry = {}) {
  const res = await post({ dateKey: PAST_DAY, entry: { name: 'ข้าวผัด', meal: 'lunch', kcal: 500, ...entry } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.log;
}

describe('POST /api/logs validation', () => {
  test('refuses future and impossible days and stores nothing', async () => {
    const count = await countLogs();
    // Two days ahead, so midnight passing mid-test can't make it valid.
    for (const dateKey of [bangkokDay(2), '9999-12-31', '2026-02-30', '2026-13-01', '']) {
      assert.equal((await post({ dateKey, entry: { name: 'x', kcal: 1 } })).status, 400, dateKey);
    }
    assert.equal((await post({ entry: { name: 'x', kcal: 1, date: bangkokDay(2) } })).status, 400);
    assert.equal(await countLogs(), count);
  });

  test('accepts today and earlier days', async () => {
    for (const dateKey of [bangkokDay(), PAST_DAY]) {
      const res = await post({ dateKey, entry: { name: 'x', kcal: 1 } });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      assert.equal(res.body.log.dateKey, dateKey);
    }
  });

  test('accepts tomorrow, which is already today on a phone east of Bangkok', async () => {
    const res = await post({ dateKey: bangkokDay(1), entry: { name: 'x', kcal: 1 } });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.log.dateKey, bangkokDay(1));
  });

  test("accepts only the app's meals, by either field name; a missing meal is a snack", async () => {
    for (const meal of ['breakfast', 'lunch', 'dinner', 'snack']) {
      assert.equal((await savedLog({ meal })).entry.meal, meal);
      assert.equal((await savedLog({ meal: undefined, mealType: meal })).entry.meal, meal);
    }
    assert.equal((await savedLog({ meal: undefined })).entry.meal, 'snack');
    for (const meal of ['brunch', 'Lunch', '', 3, ['lunch']]) {
      assert.equal((await post({ entry: { name: 'x', kcal: 1, meal } })).status, 400, JSON.stringify(meal));
    }
    assert.equal((await post({ entry: { name: 'x', kcal: 1, mealType: 'brunch' } })).status, 400);
  });

  test('refuses numbers that are not finite and nonnegative', async () => {
    const bad = [
      { kcal: NaN }, { kcal: null }, { kcal: '' }, { kcal: '  ' }, { kcal: 'Infinity' }, { kcal: true }, { calories: null },
      { kcal: 1, protein: -1 }, { kcal: 1, sodium: ' ' }, { kcal: 1, iron: [] }, { kcal: 1, macros: { fat: -2 } },
    ];
    for (const fields of bad) {
      assert.equal((await post({ entry: { name: 'x', ...fields } })).status, 400, JSON.stringify(fields));
    }
  });

  test('a manual kcal-only log is still allowed, and unknown minerals may be null', async () => {
    const manual = await savedLog({ name: 'ขนม', kcal: 120, source: 'manual' });
    assert.deepEqual(manual.entry.macros, { protein: 0, carb: 0, fat: 0 });
    assert.equal(manual.entry.kcal, 120);
    assert.equal((await savedLog({ kcal: 0 })).entry.kcal, 0);
    assert.equal((await savedLog({ calcium: null })).entry.calcium, null);
  });
});

describe('PATCH /api/logs validation', () => {
  test('refuses bad meals and numbers and leaves the log and its mirror alone', async () => {
    const log = await savedLog();
    for (const body of [
      { meal: 'brunch' }, { meal: '' }, { kcal: 900, meal: 'Dinner' },
      { kcal: NaN }, { kcal: ' ' }, { protein: -1 }, { name: 'ใหม่', kcal: null },
    ]) {
      assert.equal((await patch(log._id, body)).status, 400, JSON.stringify(body));
    }
    const stored = await api.model('Log').findById(log._id).lean();
    assert.deepEqual([stored.entry.name, stored.entry.meal, stored.entry.kcal], ['ข้าวผัด', 'lunch', 500]);
    assert.equal((await api.model('UserFood').findOne({ logId: log._id }).lean()).kcal, 500);
  });

  test('an old log with an unknown meal can still have its amount changed', async () => {
    const log = await savedLog();
    await api.model('Log').updateOne({ _id: log._id }, { $set: { 'entry.meal': 'brunch' } });
    const res = await patch(log._id, { kcal: 250 });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual([res.body.log.entry.kcal, res.body.log.entry.meal], [250, 'brunch']);
  });
});

describe('clientId retries', () => {
  test('saving a scan again after a lost reply replays it: the app stamps feedbackCapturedAt anew', async () => {
    const scanLog = (feedbackCapturedAt) => body('phase2-scan-retry', { source: 'gemini_vision', feedbackCapturedAt });
    const first = await post(scanLog('2026-01-15T01:00:00.000Z'));
    assert.equal(first.status, 200, JSON.stringify(first.body));
    const again = await post(scanLog('2026-01-15T01:00:09.000Z'));
    assert.equal(again.status, 200, JSON.stringify(again.body));
    assert.equal(again.body.log._id, first.body.log._id);
  });

  const body = (clientId, entry = {}) => ({ dateKey: PAST_DAY, clientId, entry: { name: 'โจ๊ก', meal: 'breakfast', kcal: 250, ...entry } });

  test('a retry with a new time replays the log, even after it was edited', async () => {
    const first = await post(body('phase2-retry-1', { time: '2026-01-15T01:00:00.000Z' }));
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal((await patch(first.body.log._id, { kcal: 300 })).status, 200);
    const again = await post(body('phase2-retry-1', { time: '2026-01-15T01:00:09.000Z' }));
    assert.equal(again.status, 200, JSON.stringify(again.body));
    assert.equal(again.body.duplicate, true);
    assert.equal(again.body.log._id, first.body.log._id);
    assert.equal(again.body.log.entry.kcal, 300);
    for (const res of [first, again]) assert.equal('clientHash' in res.body.log, false);
    assert.equal(await api.model('UserFood').countDocuments({ logId: first.body.log._id }), 1);
  });

  test('the same clientId for other food or another day is refused, not silently dropped', async () => {
    assert.equal((await post(body('phase2-reuse-1'))).status, 200);
    for (const other of [body('phase2-reuse-1', { kcal: 999 }), { ...body('phase2-reuse-1'), dateKey: '2026-01-16' }]) {
      const res = await post(other);
      assert.equal(res.status, 409);
      assert.equal(res.body.code, 'CLIENT_ID_REUSED');
    }
    assert.equal(await api.model('Log').countDocuments({ clientId: 'phase2-reuse-1' }), 1);
  });

  test('parallel requests with one clientId but different food save only one', async () => {
    const results = await Promise.all([100, 200, 300].map((kcal) => post(body('phase2-race-1', { kcal }))));
    assert.deepEqual(results.map((res) => res.status).sort(), [200, 409, 409]);
    assert.equal(await api.model('Log').countDocuments({ clientId: 'phase2-race-1' }), 1);
  });

  test('a log saved before fingerprints existed is still replayed', async () => {
    const first = await post(body('phase2-legacy-1'));
    await api.model('Log').updateOne({ _id: first.body.log._id }, { $unset: { clientHash: 1 } });
    const again = await post(body('phase2-legacy-1'));
    assert.equal(again.status, 200);
    assert.equal(again.body.log._id, first.body.log._id);
  });
});

describe('POST /api/ai/scan results', () => {
  const dish = (fields = {}) => ({
    name_th: 'ผัดไทย', name_en: 'Pad thai', confidence: 0.9,
    estimated_grams: { min: 200, likely: 300, max: 350 }, estimated_nutrition: { kcal: 500 }, ...fields,
  });
  const scan = () => api.request('POST', '/api/ai/scan', { token: user.token, body: { imageBase64: 'aGVsbG8=', mimeType: 'image/jpeg' } });
  before(() => api.setAge(user.id));
  beforeEach(() => { scanAnswer = { reference_object: '', items: [dish()] }; });

  test('one unusable dish fails the whole scan', async () => {
    const unusable = [
      null, 'ข้าว', dish({ name_th: ' ' }), dish({ name_th: { a: 1 } }), dish({ estimated_grams: undefined }),
      ...[0, -5, null, '', 'มาก', [300], true].map((likely) => dish({ estimated_grams: { min: 1, likely, max: 2 } })),
    ];
    for (const item of unusable) {
      scanAnswer.items = [dish(), item];
      const res = await scan();
      assert.equal(res.status, 502, JSON.stringify(item));
      assert.equal(res.body.code, 'INCOMPLETE_SCAN_RESULT');
      assert.equal(res.body.result, undefined);
    }
  });

  test('a malformed list is a failure; an empty one still means no food', async () => {
    for (const items of [undefined, null, {}, 'ผัดไทย']) {
      scanAnswer = { reference_object: '', items };
      assert.equal((await scan()).body.code, 'INCOMPLETE_SCAN_RESULT', JSON.stringify(items));
    }
    scanAnswer = { reference_object: '', items: [] };
    assert.equal((await scan()).status, 422);
  });

  test('a complete scan keeps every dish, and unusable nutrients are null rather than 0', async () => {
    scanAnswer.items = [
      dish({ estimated_nutrition: { kcal: '500', protein: -3, carbs: '', fat: 'น้อย' } }),
      dish({ name_th: 'ชาเย็น', estimated_grams: { likely: '250' }, estimated_nutrition: undefined }),
    ];
    const res = await scan();
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const [first, second] = res.body.result.items;
    assert.equal(res.body.result.items.length, 2);
    const { kcal, protein, carbs, fat } = first.estimated_nutrition;
    assert.deepEqual({ kcal, protein, carbs, fat }, { kcal: 500, protein: null, carbs: null, fat: null });
    assert.deepEqual(second.estimated_grams, { min: 0, likely: 250, max: 250 });
    assert.equal(second.estimated_nutrition.kcal, null);
  });
});
