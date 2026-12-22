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
