const test = require('node:test');
const assert = require('node:assert/strict');
const { transformFileSync } = require('@babel/core');
const { QueryClient } = require('@tanstack/react-query');

function load(file, stubs = {}, globals = {}) {
  const { code } = transformFileSync('src/' + file + '.js', {
    plugins: ['@babel/plugin-transform-modules-commonjs'],
  });
  const result = {};
  new Function('exports', 'require', ...Object.keys(globals), code)(
    result, key => stubs[key] ?? require(key), ...Object.values(globals),
  );
  return result;
}

test('web destructive actions require an explicit yes', async () => {
  for (const [window, expected] of [
    [undefined, false], [{}, false], [{ confirm() { throw Error(); } }, false],
    [{ confirm: () => false }, false], [{ confirm: () => true }, true],
  ]) {
    const { confirmAsync } = load('utils/confirm', {
      'react-native': { Platform: { OS: 'web' } }, './haptics': {},
    }, { window });
    assert.equal(await confirmAsync({ title: 'Clear' }), expected);
  }
});

const calculations = load('utils/calculations');
const today = calculations.todayKey();
const profile = { age: 30, gender: 'male', heightCm: 175, weightKg: 70,
  activityLevel: 'moderate', goal: 'maintain', kcalGoal: 1 };

function setup(reply, id = 'remote', start = profile) {
  const requests = [];
  const api = load('services/atlasService', { '../config': { API_BASE_URL: '/api' } }, {
    fetch: async (url, options) => {
      const body = JSON.parse(options.body);
      requests.push({ url, body });
      return { ok: true, json: async () => reply(body) };
    },
  });
  const ops = load('data/userDataQueries', {
    '@react-native-async-storage/async-storage': {},
    '../utils/calculations': calculations, '../services/atlasService': api,
    './userDataTransforms': { isRemoteUser: user => user.id === 'remote' },
  });
  const cache = new QueryClient();
  const keys = ops.userDataKeys;
  cache.setQueryData(keys.profile(id), start);
  return {
    requests, save: (...args) => ops.logWeight(cache, { id }, ...args),
    update: patch => ops.updateProfile(cache, { id }, patch),
    profile: () => cache.getQueryData(keys.profile(id)),
    weights: () => cache.getQueryData(keys.weights(id)),
  };
}

test('one request saves name, recalculated targets and weigh-in together', async () => {
  const app = setup(({ weightKg, profilePatch }) => ({
    weight: { weightKg, dateKey: today }, profile: { ...profile, ...profilePatch },
  }));
  await app.save(72, today, { profilePatch: { displayName: 'New', goal: 'gain' } });
  assert.equal(app.requests.length, 1);
  const { url, body } = app.requests[0];
  assert.equal(url, '/api/weights/remote/' + today);
  assert.equal(body.profilePatch.name, 'New');
  assert.equal(body.profilePatch.goal, 'gain');
  assert.ok(body.profilePatch.kcalGoal > 1);
  assert.equal(app.profile().displayName, 'New');
  assert.equal(app.profile().weightKg, app.weights()[today]);
});

test('missing combined response leaves both caches unchanged', async () => {
  const app = setup(() => ({ weight: { weightKg: 72, dateKey: today } }));
  await assert.rejects(app.save(72, today));
  assert.deepEqual(app.profile(), profile);
  assert.equal(app.weights(), undefined);
});

test('historical weight does not overwrite current profile', async () => {
  const app = setup(() => ({ weight: { weightKg: 65 } }));
  await app.save(65, '2020-01-01');
  assert.deepEqual(app.requests[0].body, { weightKg: 65 });
  assert.deepEqual(app.profile(), profile);
});

test('local users update both caches without a request', async () => {
  const app = setup(null, 'local_1');
  await app.save(71, today);
  assert.equal(app.requests.length, 0);
  assert.equal(app.weights()[today], 71);
  assert.equal(app.profile().weightKg, 71);
});

test('a weigh-in is saved even when goals cannot be worked out from it', async () => {
  for (const [start, weight] of [
    [{ ...profile, goal: 'lose', weightKg: 57 }, 56], // BMI drops below 18.5 while losing
    [{ ...profile, age: 17, goal: 'lose' }, 71], // saved before "lose" was refused under 18
  ]) {
    const app = setup(({ weightKg, profilePatch }) => ({
      weight: { weightKg, dateKey: today }, profile: { ...start, ...profilePatch },
    }), 'remote', start);
    await app.save(weight, today);
    const { profilePatch } = app.requests[0].body;
    assert.deepEqual(profilePatch, { weightKg: weight }); // the API rejects null goals
    assert.equal(app.weights()[today], weight);
    assert.equal(app.profile().weightKg, weight);
    assert.equal(app.profile().calorieGoal, null);
  }
});

test('a profile without goals can still be renamed', async () => {
  const app = setup(null, 'local_1', { ...profile, goal: 'lose', weightKg: 50 });
  await app.update({ displayName: 'New' });
  assert.equal(app.profile().displayName, 'New');
  assert.equal(app.profile().calorieGoal, null);
});

test('a 17-year-old can weigh in, get new goals and be renamed', async () => {
  const start = { ...profile, age: 17 };
  const app = setup(body => (body.profilePatch
    ? { weight: { weightKg: body.weightKg, dateKey: today }, profile: { ...start, ...body.profilePatch } }
    : { profile: body }), 'remote', start);
  await app.save(72, today);
  assert.ok(app.requests[0].body.profilePatch.kcalGoal > 1);
  assert.equal(app.weights()[today], 72);
  assert.ok(app.profile().calorieGoal > 1);
  await app.update({ displayName: 'New' });
  assert.equal(app.profile().displayName, 'New');
  assert.equal(app.profile().weightKg, 72);
  assert.ok(app.profile().calorieGoal > 1);
});
