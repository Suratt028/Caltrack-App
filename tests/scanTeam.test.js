// Several models on one photo: which photos need more answers, how votes are counted,
// how the work is shared, and that only test accounts' photos leave the server.
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startApiServer } = require('./helpers/apiServer');
const { chooseCase, combine, createScanTeam, summarizeTeam, teamSettings } = require('../server/scanTeam');
const { formatTeam } = require('../scripts/shadow-scan-report');

const pad = { foodId: 'pad', dbNameTh: 'ผัดไทย, กุ้ง' };
const tom = { foodId: 'tom', dbNameTh: 'ต้มยำ, กุ้ง' };
const gemini = (food, confidence = 0.9) => [{ name_th: 'ชื่อ', confidence, ...food }];
const own = (food, over = {}) => ({
  status: 'ok', trusted: true, latencyMs: 20, model: 'm',
  predictions: [{ label: 'L', nameTh: 'ชื่อ', match: 'exact', confidence: 0.9, ...food }], ...over,
});

test('the test is off unless a mode and at least one account are given', () => {
  assert.equal(teamSettings({}).mode, 'off');
  assert.equal(teamSettings({ SCAN_TEAM: 'all' }).mode, 'off');
  assert.equal(teamSettings({ SCAN_TEAM: 'everything', SCAN_TEAM_USERS: 'a@b.c' }).mode, 'off');
  const on = teamSettings({ SCAN_TEAM: 'Auto', SCAN_TEAM_USERS: ' A@b.c , ' });
  assert.equal(on.mode, 'auto');
  assert.deepEqual([...on.users], ['a@b.c']);
});

test('each kind of photo asks for as many answers as it needs', () => {
  const kind = (items, shadow) => Object.values(chooseCase(items, shadow));
  assert.deepEqual(kind(gemini(pad), own(pad)), ['agree', 0]);
  assert.deepEqual(kind(gemini(pad), own(tom)), ['disagree', 1]);
  assert.deepEqual(kind(gemini(pad, 0.4), null), ['unsure', 2]);
  assert.deepEqual(kind(gemini({}), null), ['no-food-match', 2]);
  assert.deepEqual(kind(gemini(pad), null), ['gemini-only', 0]);
  assert.deepEqual(kind([...gemini(pad), ...gemini(tom)], own(pad)), ['several-dishes', 0]);
  // An unsure or only similar answer of ours is no vote.
  assert.deepEqual(kind(gemini(pad), own(tom, { trusted: false })), ['gemini-only', 0]);
  assert.deepEqual(kind(gemini(pad), own({ ...tom, match: 'close' })), ['gemini-only', 0]);
});

test('most votes win, and Gemini wins a tie', () => {
  assert.equal(combine([{ source: 'gemini', ...pad }, { source: 'own', ...tom }]).foodId, 'pad');
  assert.equal(combine([{ source: 'own', ...tom }, { source: 'gemini', ...pad }]).foodId, 'pad');
  const won = combine([{ source: 'gemini', ...pad }, { source: 'own', ...tom }, { source: 'cloudflare', ...tom }]);
  assert.deepEqual([won.foodId, won.votes, won.of], ['tom', 2, 3]);
  assert.equal(combine([{ source: 'gemini', nameTh: 'พิซซ่า' }, { source: 'groq', nameTh: 'พิซซ่า' }]).votes, 2);
  assert.equal(combine([{ source: 'gemini' }]), null);
});

describe('createScanTeam', () => {
  const providers = ['a', 'b', 'c'];
  test('"all" asks everyone; one failure does not stop the others', async () => {
    const run = createScanTeam({ mode: 'all', providers, ask: async (name) => { if (name === 'b') throw new Error('down'); return tom; } });
    const team = await run(gemini(pad), own(pad), {});
    assert.deepEqual(team.helpers.map((h) => [h.source, h.status]), [['a', 'ok'], ['b', 'error'], ['c', 'ok']]);
    assert.equal(team.case, 'agree');
    assert.deepEqual([team.combined.votes, team.combined.of], [2, 4]);
  });

  test('"auto" asks only when needed and shares the work evenly', async () => {
    const asked = [];
    const run = createScanTeam({ mode: 'auto', providers, ask: async (name) => { asked.push(name); return pad; } });
    await run(gemini(pad), own(pad), {});
    assert.deepEqual(asked, []);
    for (let i = 0; i < 3; i += 1) await run(gemini(pad, 0.2), null, {});
    assert.deepEqual(asked.sort(), ['a', 'a', 'b', 'b', 'c', 'c']);
  });

  test('a provider out of allowance rests, then comes back', async () => {
    let clock = Date.UTC(2026, 11, 23, 12);
    let message = 'slow down';
    const run = createScanTeam({
      mode: 'all', providers: ['a', 'b'], now: () => clock,
      ask: async (name) => { if (name === 'a' && message) throw Object.assign(new Error(message), { status: 429, retryAfterSeconds: null }); return pad; },
    });
    const sources = async () => (await run(gemini(pad), null, {})).helpers.map((h) => h.source);
    assert.deepEqual(await sources(), ['a', 'b']);
    assert.deepEqual(await sources(), ['b']);
    clock += 61_000;
    message = 'used up your daily free allocation';
    assert.deepEqual(await sources(), ['a', 'b']);
    message = '';
    clock += 11 * 3_600_000;
    assert.deepEqual(await sources(), ['b'], 'a daily limit lasts until 00:00 UTC');
    clock += 3_600_000;
    assert.deepEqual(await sources(), ['a', 'b']);
  });
});

test('the report scores each model, the vote, and what "auto" would have saved', () => {
  const team = (kind, helper, combined) => ({ mode: 'all', case: kind, helpers: [{ source: 'cloudflare', status: 'ok', latencyMs: 9000, ...helper }], combined });
  const scans = [
    { _id: '1', userId: 'u', items: gemini(pad), shadow: own(pad), team: team('agree', tom, { foodId: 'pad' }) },
    { _id: '2', userId: 'u', items: gemini(pad), shadow: own(tom), team: team('disagree', tom, { foodId: 'tom' }) },
  ];
  const logs = [['1', pad], ['2', tom]].map(([id, food]) => ({
    userId: 'u', entry: { items: [{ foodId: food.foodId, name: food.dbNameTh }], aiPredictions: [{ scanLogId: id }] },
  }));
  const result = summarizeTeam(scans, logs);
  assert.deepEqual([result.sources.gemini.right, result.sources.own.right, result.sources.vote.right, result.sources.cloudflare.right], [1, 2, 2, 1]);
  assert.deepEqual(result.auto, { photos: 2, right: 2, calls: 1, allCalls: 2 });
  const text = formatTeam(result);
  assert.match(text, /ผลโหวตรวม\*\* \| 2\/2/);
  assert.match(text, /1 ครั้ง แทน 2 ครั้ง/);
  assert.equal(formatTeam(summarizeTeam([], [])), '');
});

describe('POST /api/ai/scan with the team test on', () => {
  let api;
  let asked;
  const realFetch = globalThis.fetch;
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const answer = (name) => JSON.stringify({ reference_object: '', items: [{
    name_th: name, name_en: '', confidence: 0.9, estimated_grams: { min: 1, likely: 100, max: 200 }, estimated_nutrition: {},
  }] });

  before(async () => {
    api = await startApiServer({ env: {
      GEMINI_API_KEY: 'g', GROQ_API_KEY: 'k', SCAN_TEAM: 'all', SCAN_TEAM_PROVIDERS: 'groq', SCAN_TEAM_USERS: 'tester@caltrack.test',
    } });
    globalThis.fetch = async (url, options) => {
      const target = String(url);
      if (target.startsWith('https://generativelanguage.googleapis.com/')) return json({ candidates: [{ content: { parts: [{ text: answer('ผัดไทย, กุ้ง') }] } }] });
      if (target.startsWith('https://api.groq.com/')) { asked += 1; return json({ choices: [{ message: { content: answer('ต้มยำกุ้ง') } }] }); }
      return realFetch(url, options);
    };
    const core = { kcal: 1, protein_g: 1, fat_g: 1, carbAvailable_g: 1 };
    await api.model('Food').insertMany([{ foodId: 'pad', nameTh: 'ผัดไทย, กุ้ง', ...core }, { foodId: 'tom', nameTh: 'ต้มยำ, กุ้ง', ...core }]);
  });
  after(async () => {
    globalThis.fetch = realFetch;
    await api?.stop();
  });
  beforeEach(() => { asked = 0; });

  async function scanAs(email) {
    const { token, id } = (await api.request('POST', '/api/auth/register', { body: { email, password: 'secret123' } })).body.user;
    await api.setAge(id);
    const res = await api.request('POST', '/api/ai/scan', { token, body: { imageBase64: 'aGVsbG8=', mimeType: 'image/jpeg' } });
    assert.equal(res.status, 200);
    return res.body;
  }
  const row = (id) => api.model('ScanLog').findById(id).lean();

  test("a test account's scan is answered by Gemini and logged with every opinion", async () => {
    const body = await scanAs('tester@caltrack.test');
    assert.equal(body.result.items[0].name_th, 'ผัดไทย, กุ้ง');
    assert.ok(!JSON.stringify(body).includes('groq'));
    let log;
    for (let i = 0; i < 100 && !log?.team; i += 1) { await new Promise((resolve) => setTimeout(resolve, 20)); log = await row(body.scanLogId); }
    assert.equal(log.team.helpers[0].foodId, 'tom');
    assert.equal(log.team.combined.foodId, 'pad');
  });

  test("other people's photos are never sent", async () => {
    const body = await scanAs('someone@caltrack.test');
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.equal(asked, 0);
    assert.equal((await row(body.scanLogId)).team, undefined);
  });
});
