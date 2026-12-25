const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApiServer } = require('./helpers/apiServer');

let api;
before(async () => {
  api = await startApiServer();
  await Promise.all(api.mongoose.modelNames().map(name => api.model(name).init()));
});
after(async () => api?.stop());

async function account(label) {
  const res = await api.request('POST', '/api/auth/register', {
    body: { email: label + '@caltrack.test', password: 'example123', displayName: label },
  });
  assert.equal(res.status, 200);
  const { id, token } = res.body.user;
  return { id, call: (method, path, body) => api.request(method, path, { token, body }) };
}

// Fail a later operation, then read the database outside the aborted session.
async function failWrite(t, model, method, call) {
  const stub = t.mock.method(api.model(model).collection, method, async () => {
    throw new Error('Injected write failure');
  });
  try {
    assert.equal((await call()).status, 500);
    assert.equal(stub.mock.callCount(), 1);
  } finally {
    stub.mock.restore();
  }
}

test('diary and food mirror commit or roll back together', async t => {
  const { id, call } = await account('diary');
  const path = '/api/logs/' + id;
  const create = () => call('POST', path, { entry: { name: 'rice', kcal: 100 }, clientId: 'phase1_test' });
  await failWrite(t, 'UserFood', 'insertOne', create);
  assert.equal(await api.model('Log').countDocuments({ userId: id }), 0);
  const res = await create();
  assert.equal(res.status, 200);
  const logId = res.body.log._id;
  const url = path + '/' + logId;
  await failWrite(t, 'UserFood', 'updateMany', () => call('PATCH', url, { kcal: 200 }));
  assert.equal((await api.model('Log').findById(logId)).entry.kcal, 100);
  await failWrite(t, 'UserFood', 'deleteMany', () => call('DELETE', url));
  assert.ok(await api.model('Log').exists({ _id: logId }));
  assert.ok(await api.model('UserFood').exists({ logId }));
  assert.equal((await call('DELETE', url)).status, 200);
  assert.equal(await api.model('UserFood').countDocuments({ logId }), 0);
});

test('weight validates dates and commits the full profile patch atomically', async t => {
  const { id, call } = await account('weight');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
  const put = (date, body) => call('PUT', '/api/weights/' + id + '/' + date, body);
  const profilePatch = {
    name: 'Test', activityLevel: 'light', workActivityLevel: 'low', exerciseDaysPerWeek: 3,
    exerciseMinutes: 45, exerciseIntensity: 'medium', goal: 'maintain',
    kcalGoal: 2000, proteinGoal: 100, carbsGoal: 250, fatGoal: 60, weightKg: 65,
  };
  const body = { weightKg: 65, profilePatch };
  assert.equal((await put('2026-02-30', { weightKg: 65 })).status, 400);
  assert.equal((await put('2000-01-01', body)).status, 400);
  assert.equal((await put(today, { weightKg: 65, profilePatch: { userId: 'x' } })).status, 400);
  assert.equal((await put(today, { weightKg: 64 })).status, 200);
  await failWrite(t, 'Profile', 'findOneAndUpdate', () => put(today, body));
  assert.equal((await api.model('WeightLog').findOne({ userId: id })).weightKg, 64);
  const result = await put(today, body);
  assert.equal(result.status, 200);
  assert.equal(result.body.weight.weightKg, 65);
  const stored = await api.model('Profile').findOne({ userId: id }).lean();
  for (const [key, value] of Object.entries(profilePatch)) {
    assert.equal(result.body.profile[key], value);
    assert.equal(stored[key], value);
  }
});

test('failed clear and account deletion preserve earlier records', async t => {
  const { id, call } = await account('deletion');
  await api.model('Profile').create({ userId: id, weightKg: 65 });
  await api.model('Log').create({ userId: id });
  await failWrite(t, 'UserFood', 'deleteMany', () => call('DELETE', '/api/users/' + id + '/data'));
  assert.ok(await api.model('Profile').exists({ userId: id }));
  const admin = await api.request('POST', '/api/admin/login', {
    body: { email: api.env.ADMIN_EMAIL, password: api.env.ADMIN_PASSWORD },
  });
  const remove = () => api.request('DELETE', '/api/admin/users/' + id, { token: admin.body.token });
  await failWrite(t, 'User', 'deleteOne', remove);
  assert.ok(await api.model('User').exists({ _id: id }));
  assert.ok(await api.model('Profile').exists({ userId: id }));
  assert.ok(await api.model('Log').exists({ userId: id }));
  assert.equal((await remove()).status, 200);
  assert.equal(await api.model('User').exists({ _id: id }), null);
  assert.equal(await api.model('Log').exists({ userId: id }), null);
});

// Sign-up is limited to 5 per IP, so the tests below share one account.
let extra;
const sharedAccount = () => (extra ??= account('extra'));

test('logs from before user.foods existed can be edited, replayed and deleted', async () => {
  const { id, call } = await sharedAccount();
  const Log = api.model('Log');
  const old = await Log.create({ userId: id, clientId: 'legacy_log_1', entry: { name: 'rice', kcal: 100 } });
  const url = '/api/logs/' + id + '/' + old._id;
  assert.equal((await call('PATCH', url, { kcal: 200 })).status, 200);
  assert.equal((await Log.findById(old._id)).entry.kcal, 200);
  const replay = await call('POST', '/api/logs/' + id, { entry: { name: 'rice', kcal: 100 }, clientId: 'legacy_log_1' });
  assert.equal(replay.status, 200);
  assert.equal(replay.body.duplicate, true);
  assert.equal(await Log.countDocuments({ clientId: 'legacy_log_1' }), 1);
  assert.equal((await call('DELETE', url)).status, 200);
});

test('concurrent copies of one food log save it once', async () => {
  const { id, call } = await sharedAccount();
  const copies = await Promise.all(Array.from({ length: 8 }, () =>
    call('POST', '/api/logs/' + id, { entry: { name: 'rice', kcal: 100 }, clientId: 'same_request' })));
  assert.deepEqual(copies.map(res => res.status), Array(8).fill(200));
  assert.equal(await api.model('Log').countDocuments({ userId: id }), 1);
  assert.equal(await api.model('UserFood').countDocuments({ userId: id }), 1);
});

test('a phone one day off Bangkok can still save weight with the profile', async () => {
  const { id, call } = await sharedAccount();
  for (const [days, status] of [[-2, 400], [-1, 200], [1, 200], [2, 400]]) {
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(Date.now() + days * 864e5);
    const res = await call('PUT', '/api/weights/' + id + '/' + date, { weightKg: 65, profilePatch: { weightKg: 65 } });
    assert.equal(res.status, status, days + ' days');
  }
});
