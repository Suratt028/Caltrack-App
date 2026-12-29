// Admin food edits: validation, duplicate ids, and the focus picker's cache.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApiServer } = require('./helpers/apiServer');

let api;
let token;
const chicken = { foodId: 'c1', nameTh: 'อกไก่ย่าง', nameEn: 'Grilled chicken', kcal: 165, protein_g: 31, carbAvailable_g: 0, fat_g: 3.6 };

before(async () => {
  api = await startApiServer();
  const login = await api.request('POST', '/api/admin/login', {
    body: { email: api.env.ADMIN_EMAIL, password: api.env.ADMIN_PASSWORD },
  });
  token = login.body.token;
  assert.ok(token);
});
after(async () => { await api?.stop(); });

const send = (method, path, body) => api.request(method, path, { token, body });
const focusIds = async () => (await api.request('GET', '/api/foods/focus?macro=protein')).body.results.map((f) => f.foodId);

test('creating, editing and deleting a food shows in the focus picker at once', async () => {
  assert.deepEqual(await focusIds(), []); // fills the cache
  assert.equal((await send('POST', '/api/admin/foods', chicken)).status, 201);
  assert.deepEqual(await focusIds(), ['c1']);
  const edited = await send('PATCH', '/api/admin/foods/c1', { nameTh: 'อกไก่ต้ม', sodium_mg: null });
  assert.equal(edited.body.food.nameTh, 'อกไก่ต้ม');
  assert.equal(edited.body.food.kcal, 165);
  assert.equal((await api.request('GET', '/api/foods/focus?macro=protein')).body.results[0].nameTh, 'อกไก่ต้ม');
  assert.equal((await send('DELETE', '/api/admin/foods/c1')).status, 200);
  assert.deepEqual(await focusIds(), []);
});

test('a duplicate foodId is a conflict, not a server error', async () => {
  await send('POST', '/api/admin/foods', { ...chicken, foodId: 'dup' });
  const res = await send('POST', '/api/admin/foods', { ...chicken, foodId: 'dup' });
  assert.equal(res.status, 409);
  assert.equal(res.body.error, 'foodId already exists');
});

test('values that would break nutrition totals are rejected', async () => {
  await send('POST', '/api/admin/foods', { ...chicken, foodId: 'v1' });
  for (const bad of [{ kcal: '12 g' }, { protein_g: -1 }, { nameTh: ' ' }, { nameTh: null }, { $unset: { kcal: 1 } }, { 'a.b': 1 }]) {
    assert.equal((await send('PATCH', '/api/admin/foods/v1', bad)).status, 400, JSON.stringify(bad));
  }
  assert.equal((await send('POST', '/api/admin/foods', { ...chicken, foodId: 'v2', kcal: 'abc' })).status, 400);
  assert.equal((await send('GET', '/api/foods/v1')).body.food.kcal, 165);
});

test('the admin list never returns more than its limit', async () => {
  assert.equal((await send('GET', '/api/admin/foods?limit=-5')).body.foods.length, 1);
});

test('an edit changes only the fields it names; a cleared number becomes unknown, not 0', async () => {
  const { fat_g: _missing, ...noFat } = chicken;
  await send('POST', '/api/admin/foods', { ...noFat, foodId: 'e1', nameTh: 'ข้าวทดลอง' });
  const edited = await send('PATCH', '/api/admin/foods/e1', { kcal: 200, protein_g: null, foodId: 'other' });
  assert.equal(edited.status, 200);
  const stored = await api.model('Food').findOne({ foodId: 'e1' }).lean();
  assert.equal(stored.kcal, 200);
  assert.equal(stored.protein_g, null);
  assert.equal(stored.carbAvailable_g, 0); // a real 0 stays
  assert.equal('fat_g' in stored, false); // still missing
  // What a user finds in the app.
  const found = (await api.request('GET', `/api/foods/search?q=${encodeURIComponent('ข้าวทดลอง')}`)).body.results[0];
  assert.equal(found.kcal, 200);
  const portion = await api.request('POST', '/api/nutrition/calculate', { body: { items: [{ foodId: 'e1', grams: 50 }] } });
  assert.equal(portion.body.breakdown[0].nutrition.kcal, 100);
  assert.equal(portion.body.breakdown[0].nutrition.protein_g, null);
});

test('fields the admin form does not own are refused', async () => {
  await send('POST', '/api/admin/foods', { ...chicken, foodId: 'a1' });
  for (const body of [{ duplicateOf: '1' }, { servingUnit: { unit: 'จาน', grams: 1 } }, { role: 'x' }, { kcal: 1, source: 'x' }]) {
    assert.equal((await send('PATCH', '/api/admin/foods/a1', body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await api.model('Food').findOne({ foodId: 'a1' }).lean()).kcal, 165);
});

test('only an admin can edit, and an unknown food is a 404', async () => {
  await send('POST', '/api/admin/foods', { ...chicken, foodId: 'p1' });
  const user = (await api.request('POST', '/api/auth/register', {
    body: { email: 'food-user@caltrack.test', password: 'secret123', displayName: 'user' },
  })).body.user;
  const as = async (caller) => (await api.request('PATCH', '/api/admin/foods/p1', { token: caller, body: { kcal: 1 } })).status;
  assert.ok([401, 403].includes(await as(user.token)));
  assert.equal(await as(undefined), 401);
  assert.equal((await api.model('Food').findOne({ foodId: 'p1' }).lean()).kcal, 165);
  const unknown = await send('PATCH', '/api/admin/foods/nope', { kcal: 1 });
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.error, 'food not found');
});

test('diary entries saved before an edit keep their own numbers', async () => {
  await send('POST', '/api/admin/foods', { ...chicken, foodId: 'd1' });
  const user = (await api.request('POST', '/api/auth/register', {
    body: { email: 'food-diary@caltrack.test', password: 'secret123', displayName: 'diary' },
  })).body.user;
  const saved = await api.request('POST', `/api/logs/${user.id}`, {
    token: user.token,
    body: { dateKey: '2026-10-20', entry: { name: chicken.nameTh, foodId: 'd1', meal: 'lunch', grams: 100, kcal: 165, protein: 31, carbs: 0, fat: 3.6 } },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const diary = async () => ({
    logs: (await api.request('GET', `/api/logs/${user.id}`, { token: user.token })).body.logs,
    copies: await api.model('UserFood').find({ userId: user.id }).lean(),
  });
  const before = JSON.stringify(await diary());
  assert.equal((await send('PATCH', '/api/admin/foods/d1', { nameTh: 'ชื่อใหม่', kcal: 999, protein_g: null })).status, 200);
  assert.equal(JSON.stringify(await diary()), before);
  assert.equal(JSON.parse(before).logs[0].entry.kcal, 165);
});
