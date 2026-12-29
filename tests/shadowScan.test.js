// Shadow test: our classifier sees the same photo as Gemini, but only the scan log
// hears about it. Gemini and the classifier are both faked; nothing leaves this process.
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startApiServer } = require('./helpers/apiServer');
const { createShadowScanner, summarizeShadowScans } = require('../server/shadowScan');
const { formatReport, knownFoodIds, loadScans } = require('../scripts/shadow-scan-report');

const CLASSIFIER = 'http://127.0.0.1:9'; // never really called
const answer = (over = {}) => ({
  model: 'baseline-1234', trusted: true,
  predictions: [
    { label: 'PadThai', nameTh: 'ผัดไทย', foodId: 'pad', dbNameTh: 'ผัดไทย, กุ้ง', match: 'exact', confidence: 0.93 },
    { label: 'TomYumGoong', nameTh: 'ต้มยำกุ้ง', foodId: 'tom', dbNameTh: 'ต้มยำ, กุ้ง', match: 'exact', confidence: 0.02 },
  ],
  ...over,
});
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('createShadowScanner', () => {
  test('is off without a url', async () => {
    assert.equal(await createShadowScanner({ url: '' })('aGk=', 'image/jpeg'), null);
  });

  test('sends the photo itself and keeps only the fields we use', async () => {
    let sent;
    const classify = createShadowScanner({
      url: `${CLASSIFIER}/`,
      fetchImpl: async (url, options) => { sent = { url, options }; return json({ ...answer(), extra: 'x'.repeat(9999) }); },
    });
    const result = await classify(Buffer.from('photo').toString('base64'), 'image/png');
    assert.equal(sent.url, `${CLASSIFIER}/classify`);
    assert.equal(sent.options.headers['Content-Type'], 'image/png');
    assert.equal(sent.options.body.toString(), 'photo');
    assert.equal(result.status, 'ok');
    assert.equal(result.predictions[0].foodId, 'pad');
    assert.ok(!('extra' in result));
  });

  test('never rejects: failures, bad answers and slow answers are recorded', async () => {
    const run = (fetchImpl, timeoutMs) => createShadowScanner({ url: CLASSIFIER, fetchImpl, timeoutMs })('aGk=', 'image/jpeg');
    assert.equal((await run(async () => { throw new TypeError('fetch failed'); })).status, 'error');
    assert.match((await run(async () => json({}, 500))).error, /500/);
    assert.match((await run(async () => json({ predictions: [] }))).error, /no predictions/);
    const slow = (url, { signal }) => new Promise((resolve, reject) => {
      const keepAlive = setTimeout(resolve, 5000);
      signal.addEventListener('abort', () => { clearTimeout(keepAlive); reject(signal.reason); });
    });
    assert.equal((await run(slow, 20)).status, 'error');
  });

  test('skips photos when too many run at once, then recovers', async () => {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const classify = createShadowScanner({ url: CLASSIFIER, maxParallel: 1, fetchImpl: async () => { await gate; return json(answer()); } });
    const first = classify('aGk=', 'image/jpeg');
    assert.deepEqual(await classify('aGk=', 'image/jpeg'), { status: 'skipped' });
    release();
    assert.equal((await first).status, 'ok');
    assert.equal((await classify('aGk=', 'image/jpeg')).status, 'ok');
  });
});

describe('summarizeShadowScans', () => {
  const scan = (id, over = {}) => ({
    _id: id, userId: 'u1', items: [{ name_th: 'ผัดไทย', foodId: 'pad', dbNameTh: 'ผัดไทย, กุ้ง' }],
    shadow: { status: 'ok', latencyMs: 20, ...answer() }, ...over,
  });
  const log = (id, foods, userId = 'u1') => ({ userId, entry: { items: foods, aiPredictions: [{ scanLogId: id }] } });
  const pad = { foodId: 'pad', name: 'ผัดไทย, กุ้ง' };

  test('scores both AIs against the saved food and explains what was left out', () => {
    const scans = ['both', 'gemini', 'model', 'unknown', 'unsaved', 'stranger', 'two', 'estimate'].map((id) => scan(id));
    scans[2].items = [{ name_th: 'ราดหน้า', foodId: 'rad' }];
    scans.push(scan('down', { shadow: { status: 'error' } }), scan('busy', { shadow: { status: 'skipped' } }));
    const result = summarizeShadowScans(scans, [
      log('both', [pad]),
      log('gemini', [{ foodId: 'tom', name: 'ต้มยำ, กุ้ง' }]),
      log('model', [pad]),
      log('unknown', [{ foodId: 'pizza', name: 'พิซซ่า' }]),
      log('stranger', [pad], 'u2'),
      log('two', [pad, pad]),
      log('estimate', [{ foodId: '', name: 'ผัดไทย' }]),
    ], new Set(['pad', 'tom']));
    assert.deepEqual([result.scans, result.answered, result.errors, result.skipped], [10, 8, 1, 1]);
    assert.deepEqual(result.left, { notSaved: 2, severalDishes: 1, noDatabaseFood: 1 });
    assert.deepEqual(result.all, { photos: 4, model: 2, modelTop5: 3, gemini: 1, onlyModel: 1, onlyGemini: 0 });
    assert.deepEqual(result.unknownDishes, { photos: 1, trusted: 1 });
    assert.equal(result.disagreements.length, 3);
    const report = formatReport(result, 30);
    assert.match(report, /ยังสรุปไม่ได้/);
    assert.match(report, /พิซซ่า/);
  });

  test('no saved food at all still gives a report', () => {
    const report = formatReport(summarizeShadowScans([scan('x')], [], new Set()), 7);
    assert.match(report, /\| ทั้งหมด \| 0 \| - \| - \| - \|/);
  });

  test('the label map gives the foods our model knows', () => {
    assert.ok(knownFoodIds().size >= 20);
  });
});

describe('POST /api/ai/scan with the shadow test on', () => {
  let api;
  let user;
  let shadowReply;
  const realFetch = globalThis.fetch;
  const geminiItem = {
    name_th: 'ผัดไทย, กุ้ง', name_en: 'Pad thai', confidence: 0.9,
    estimated_grams: { min: 200, likely: 300, max: 350 }, estimated_nutrition: { kcal: 500 },
  };

  before(async () => {
    api = await startApiServer({ env: { GEMINI_API_KEY: 'test-key', SHADOW_SCAN_URL: CLASSIFIER } });
    globalThis.fetch = async (url, options) => {
      const target = String(url);
      if (target.startsWith('https://generativelanguage.googleapis.com/')) {
        return json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ reference_object: '', items: [geminiItem] }) }] } }] });
      }
      if (target.startsWith(CLASSIFIER)) return shadowReply();
      return realFetch(url, options);
    };
    await api.model('Food').create({ foodId: 'pad', nameTh: 'ผัดไทย, กุ้ง', kcal: 170, protein_g: 7, fat_g: 6, carbAvailable_g: 22 });
    const reg = await api.request('POST', '/api/auth/register', { body: { email: 'shadow@caltrack.test', password: 'secret123' } });
    user = { id: reg.body.user.id, token: reg.body.user.token };
    assert.ok(user.id && user.token);
    await api.setAge(user.id);
  });
  after(async () => {
    globalThis.fetch = realFetch;
    await api?.stop();
  });
  beforeEach(() => { shadowReply = async () => json(answer()); });

  const scan = () => api.request('POST', '/api/ai/scan', { token: user.token, body: { imageBase64: 'aGVsbG8=', mimeType: 'image/jpeg' } });
  const logOf = async (id) => {
    for (let i = 0; i < 100; i += 1) {
      const row = await api.model('ScanLog').findById(id).lean();
      if (row?.shadow) return row;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('the shadow answer was not logged');
  };

  test("the user gets Gemini's answer only; the log gets both", async () => {
    const res = await scan();
    assert.equal(res.status, 200);
    assert.equal(res.body.result.items[0].name_th, 'ผัดไทย, กุ้ง');
    assert.ok(!JSON.stringify(res.body).includes('baseline-1234'));
    const row = await logOf(res.body.scanLogId);
    assert.equal(row.status, 'success');
    assert.equal(row.items[0].foodId, 'pad');
    assert.equal(row.shadow.status, 'ok');
    assert.equal(row.shadow.predictions[0].label, 'PadThai');
  });

  test('a broken classifier changes nothing for the user', async () => {
    shadowReply = async () => { throw new TypeError('fetch failed'); };
    const res = await scan();
    assert.equal(res.status, 200);
    assert.equal((await logOf(res.body.scanLogId)).shadow.status, 'error');
  });

  test('a slow classifier does not delay the answer', async () => {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    shadowReply = async () => { await gate; return json(answer()); };
    const res = await scan(); // would hang here if the response waited
    assert.equal(res.status, 200);
    release();
    assert.equal((await logOf(res.body.scanLogId)).shadow.status, 'ok');
  });

  test('a saved food is matched to its scan in the report', async () => {
    const res = await scan();
    await logOf(res.body.scanLogId);
    // As src/services/aiVisionService.js and ScanScreen save it.
    const saved = await api.request('POST', `/api/logs/${user.id}`, {
      token: user.token,
      body: { entry: {
        name: 'ผัดไทย, กุ้ง', kcal: 510, items: [{ foodId: 'pad', name: 'ผัดไทย, กุ้ง', grams: 300 }],
        aiPredictions: res.body.result.items.map(({ candidates, ...item }) => ({ ...item, scanLogId: res.body.scanLogId })),
      } },
    });
    assert.equal(saved.status, 200);
    const { scans, logs } = await loadScans(api.mongoose.connection.db, new Date(0));
    const result = summarizeShadowScans(scans, logs, new Set(['pad']));
    assert.deepEqual([result.all.photos, result.all.model, result.all.gemini], [1, 1, 1]);
  });
});
