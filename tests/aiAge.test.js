// AI features are for 18 and over: the saved profile decides, before anything is sent, counted or stored.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { aiAgeProblem, guestAgeProblem } = require('../src/utils/aiAge');
const { startApiServer } = require('./helpers/apiServer');

const code = (age) => aiAgeProblem(age)?.code || null;

test('18 is the first age allowed; anything that is not an age is refused', () => {
  assert.deepEqual([1, 17, 17.9].map(code), Array(3).fill('AI_AGE_RESTRICTED'));
  assert.deepEqual([18, 60, 120].map(code), [null, null, null]);
  for (const age of [undefined, null, '', '30', 0, -1, 121, NaN, Infinity, true, [30], { $gt: 18 }]) {
    assert.equal(code(age), 'AI_AGE_UNKNOWN', String(age));
  }
  assert.equal(guestAgeProblem('yes'), null);
  for (const value of [undefined, '', 'no', 'true']) assert.equal(guestAgeProblem(value).code, 'AI_AGE_UNCONFIRMED');
});

let api;
let user;
let geminiCalls;
const realFetch = global.fetch;
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
const gemini = (answer) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] }) });
const answers = {
  reference_object: '',
  text: 'ชาเย็น',
  items: [{ name_th: 'ชาเย็น', confidence: 0.9, estimated_grams: { min: 1, likely: 100, max: 200 }, estimated_nutrition: {}, quote: 'ชาเย็นเจ้าอร่อย', meal: 'unknown', day: '' }],
};
// Everything a caller could try to pass as an age.
const claims = { age: 30, profile: { age: 30 }, userId: 'someone-else', adultConfirmed: true };
const send = (path, body) => api.request('POST', path, {
  token: user.token, body: { ...claims, ...body }, headers: { 'X-Adult-Confirmed': 'yes' },
});
const scan = () => send('/api/ai/scan', { imageBase64: 'aGVsbG8=', mimeType: 'image/jpeg', storeImage: true });
const speak = () => send('/api/ai/transcribe', { audioBase64: 'AAAA', mimeType: 'audio/m4a' });
const type = () => send('/api/ai/parse-meal', { text: 'ชาเย็นเจ้าอร่อย', today: today() });

before(async () => {
  global.fetch = (url, options) => {
    if (!String(url).includes('generativelanguage.googleapis.com')) return realFetch(url, options);
    geminiCalls += 1;
    return Promise.resolve(gemini(answers));
  };
  api = await startApiServer({ env: { GEMINI_API_KEY: 'test-key' } });
  ({ body: { user } } = await api.request('POST', '/api/auth/register', { body: { email: 'age@caltrack.test', password: 'Test-Pass-1' } }));
  await api.model('Food').create({ foodId: '1', nameTh: 'ชาเย็น', kcal: 80, protein_g: 1, fat_g: 1, carbAvailable_g: 10 });
  await api.model('AppSetting').create({ key: 'system', value: { maxFreeScansPerDay: 5 } });
});
after(async () => {
  global.fetch = realFetch;
  await api?.stop();
});
beforeEach(() => { geminiCalls = 0; });

const traces = async () => Object.fromEntries(await Promise.all(['ScanLog', 'ScanImage'].map(async (name) => [name, await api.model(name).countDocuments()])));

async function assertRefused(expected) {
  for (const attempt of [scan, speak]) {
    const { status, body } = await attempt();
    assert.deepEqual([status, body.code], [403, expected]);
    assert.match(body.error, /18 ปี/);
  }
  assert.equal(geminiCalls, 0);
  assert.deepEqual(await traces(), { ScanLog: 0, ScanImage: 0 });
  const quota = await api.mongoose.connection.collection('scanQuotas').countDocuments();
  assert.equal(quota, 0, 'no scan was taken from the daily quota');
}

test('no profile, then a profile without an age: asked to complete it, whatever the request claims', async () => {
  await assertRefused('AI_AGE_UNKNOWN');
  await api.model('Profile').create({ userId: user.id, name: 'ไม่มีอายุ' });
  await assertRefused('AI_AGE_UNKNOWN');
});

test('at 17 scan and voice are refused, while typing is split by the rules alone', async () => {
  await api.setAge(user.id, 17);
  await assertRefused('AI_AGE_RESTRICTED');

  const { status, body } = await type();
  assert.equal(status, 200);
  assert.deepEqual([body.mode, body.unsure, body.aiUnavailable], ['rules', true, false]);
  assert.equal(body.groups[0].items[0].name_th, 'ชาเย็นเจ้าอร่อย');
  assert.equal(geminiCalls, 0);
});

test('at 18 everything works as before', async () => {
  await api.setAge(user.id, 18);
  assert.equal((await scan()).status, 200);
  assert.equal((await speak()).body.text, 'ชาเย็น');
  assert.equal((await type()).body.mode, 'ai');
  assert.equal(geminiCalls, 3);
});

test('an admin account has no profile, so no age', async () => {
  const { body } = await api.request('POST', '/api/admin/login', { body: { email: api.env.ADMIN_EMAIL, password: api.env.ADMIN_PASSWORD } });
  const res = await api.request('POST', '/api/ai/scan', { token: body.token, body: { imageBase64: 'aGVsbG8=' } });
  assert.deepEqual([res.status, res.body.code], [403, 'AI_AGE_UNKNOWN']);
});
