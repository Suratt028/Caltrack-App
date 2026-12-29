// API tests for the weekly weight and height check (contract: server/bodyCheck.js).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApiServer } = require('./helpers/apiServer');

let api;
let alice;
let bob;

const dayKey = (offset = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' })
  .format(new Date(Date.now() + offset * 86400000));
const TODAY = dayKey();
const BODY = {
  gender: 'female', age: 30, heightCm: 160, weightKg: 55, activityLevel: 'light',
  goal: 'maintain', kcalGoal: 1700,
};
const goals = { goal: 'maintain', weightKg: 56, kcalGoal: 1720, proteinGoal: 45, carbsGoal: 230, fatGoal: 68 };

async function register(name) {
  const res = await api.request('POST', '/api/auth/register', {
    body: { email: `${name}-body@caltrack.test`, password: 'secret123', displayName: name },
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return { id: res.body.user.id, token: res.body.user.token };
}
const putProfile = (user, body) => api.request('PUT', `/api/profiles/${user.id}`, { token: user.token, body });
const putWeight = (user, body, day = TODAY, token = user.token) =>
  api.request('PUT', `/api/weights/${user.id}/${day}`, { token, body });
const stored = (user) => api.model('Profile').findOne({ userId: user.id }).lean();
// An account from before this feature, or one whose last check was `day`.
const reset = (user, fields = {}) => api.model('Profile').replaceOne(
  { userId: user.id }, { userId: user.id, ...BODY, ...fields }, { upsert: true });

before(async () => {
  api = await startApiServer();
  alice = await register('alice');
  bob = await register('bob');
});
after(async () => { await api?.stop(); });

test('finishing sign-up starts the 7 days', async () => {
  const res = await putProfile(alice, { ...BODY, bodyCheckedOn: TODAY });
  assert.equal(res.status, 200);
  assert.equal(res.body.profile.bodyCheckedOn, TODAY);
  const read = await api.request('GET', `/api/profiles/${alice.id}`, { token: alice.token });
  assert.equal(read.body.profile.bodyCheckedOn, TODAY);
});

test('saving other profile fields never moves the date', async () => {
  await reset(alice, { bodyCheckedOn: dayKey(-10) });
  for (const bodyCheckedOn of [undefined, dayKey(-20), dayKey(30), { $gt: '' }, 5]) {
    const res = await putProfile(alice, { ...BODY, name: 'Alice', bodyCheckedOn });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal((await stored(alice)).bodyCheckedOn, dayKey(-10));
  }
});

test('weight alone does not confirm the height', async () => {
  await reset(alice, { bodyCheckedOn: dayKey(-10) });
  assert.equal((await putWeight(alice, { weightKg: 56 })).status, 200);
  assert.equal((await putWeight(alice, { weightKg: 56, profilePatch: goals })).status, 200);
  const profile = await stored(alice);
  assert.equal(profile.weightKg, 56);
  assert.equal(profile.bodyCheckedOn, dayKey(-10));
  // The date can't be set from outside either.
  const forged = await putWeight(alice, { weightKg: 56, profilePatch: { ...goals, bodyCheckedOn: TODAY } });
  assert.equal(forged.status, 400);
});

test('weight and height together save the log, the profile, the goals and the date', async () => {
  await reset(alice);
  const res = await putWeight(alice, { weightKg: 56, heightCm: 161.5, profilePatch: goals });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.profile.bodyCheckedOn, TODAY);
  const profile = await stored(alice);
  assert.deepEqual(
    [profile.weightKg, profile.heightCm, profile.kcalGoal, profile.proteinGoal, profile.bodyCheckedOn],
    [56, 161.5, 1720, 45, TODAY]);
  const log = await api.model('WeightLog').findOne({ userId: alice.id, dateKey: TODAY }).lean();
  assert.equal(log.weightKg, 56);
});

test('refuses a bad height, a missing goal or another day, and saves nothing', async () => {
  await reset(bob);
  for (const heightCm of [49.9, 250.1, -1, 0, '160', null, 'abc', { $gt: 0 }]) {
    const res = await putWeight(bob, { weightKg: 56, heightCm, profilePatch: goals });
    assert.equal(res.status, 400, JSON.stringify(heightCm));
    assert.equal(res.body.code, 'INVALID_BODY_CHECK');
    assert.match(res.body.error, /ส่วนสูง/);
  }
  assert.equal((await putWeight(bob, { weightKg: 500, heightCm: 160, profilePatch: goals })).status, 400);
  assert.equal((await putWeight(bob, { weightKg: 56, heightCm: 160 })).status, 400);
  assert.match((await putWeight(bob, { weightKg: 56, heightCm: 160, profilePatch: goals }, dayKey(-3))).body.error, /วันที่ในเครื่อง/);
  const profile = await stored(bob);
  assert.deepEqual([profile.weightKg, profile.heightCm, profile.bodyCheckedOn], [55, 160, undefined]);
  assert.equal(await api.model('WeightLog').countDocuments({ userId: bob.id }), 0);
});

test('refuses "lose" under 18 or below BMI 18.5', async () => {
  const lose = { ...goals, goal: 'lose' };
  await reset(bob);
  assert.equal((await putWeight(bob, { weightKg: 47, heightCm: 160, profilePatch: { ...lose, weightKg: 47 } })).status, 400);
  await reset(bob, { goal: 'lose' }); // the stored goal counts when none is sent
  const { goal, ...withoutGoal } = goals;
  assert.equal((await putWeight(bob, { weightKg: 47, heightCm: 160, profilePatch: { ...withoutGoal, weightKg: 47 } })).status, 400);
  await reset(bob, { age: 17 });
  assert.equal((await putWeight(bob, { weightKg: 56, heightCm: 160, profilePatch: lose })).status, 400);
  await reset(bob);
  assert.equal((await putWeight(bob, { weightKg: 56, heightCm: 160, profilePatch: lose })).status, 200);
});

test('one user cannot confirm for another', async () => {
  await reset(bob);
  const body = { weightKg: 90, heightCm: 200, profilePatch: { ...goals, weightKg: 90 } };
  assert.equal((await putWeight(bob, body, TODAY, alice.token)).status, 403);
  assert.equal((await putWeight(bob, body, TODAY, null)).status, 401);
  const profile = await stored(bob);
  assert.deepEqual([profile.weightKg, profile.heightCm, profile.bodyCheckedOn], [55, 160, undefined]);
});
