// The weekly weight and height check in the app: when it is due, what it does to the goal,
// and the hook that runs it on Home. The server side is in tests/bodyCheckApi.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { transformFileSync } = require('@babel/core');
const { QueryClient } = require('@tanstack/react-query');
const server = require('../server/bodyCheck');

const cache = new Map();
function load(file, stubs = {}, globals = {}) {
  const key = Object.keys(stubs).length || Object.keys(globals).length ? null : file;
  if (key && cache.has(key)) return cache.get(key);
  const filePath = path.resolve(__dirname, '../src', `${file}.js`);
  const { code } = transformFileSync(filePath, { plugins: ['@babel/plugin-transform-modules-commonjs'] });
  const result = {};
  const localRequire = (name) => stubs[name]
    ?? (name.startsWith('.') ? load(path.relative(path.resolve(__dirname, '../src'), path.resolve(path.dirname(filePath), name))) : require(name));
  new Function('exports', 'require', ...Object.keys(globals), code)(result, localRequire, ...Object.values(globals));
  if (key) cache.set(key, result);
  return result;
}

const { bodyCheckError, goalForBody, goalMoveReason, isBodyCheckDue } = load('utils/bodyCheck');
const { todayKey, withProfileGoals } = load('utils/calculations');
const { numberError } = load('utils/profileValidation');

const person = {
  gender: 'female', age: 30, heightCm: 160, weightKg: 55,
  activityLevel: 'light', goal: 'maintain', bodyCheckedOn: '2026-12-20',
};

test('due on day 7, not on day 6', () => {
  assert.equal(isBodyCheckDue(person, '2026-12-20'), false);
  assert.equal(isBodyCheckDue(person, '2026-12-26'), false);
  assert.equal(isBodyCheckDue(person, '2026-12-27'), true);
  assert.equal(isBodyCheckDue(person, '2027-03-01'), true);
});

test('counts across a month, a year and a leap day', () => {
  for (const [from, day6, day7] of [
    ['2026-12-28', '2027-01-03', '2027-01-04'],
    ['2028-02-25', '2028-03-02', '2028-03-03'],
  ]) {
    const profile = { ...person, bodyCheckedOn: from };
    assert.equal(isBodyCheckDue(profile, day6), false);
    assert.equal(isBodyCheckDue(profile, day7), true);
  }
});

test('an account without a date is asked; without a profile nothing is asked', () => {
  for (const bodyCheckedOn of [undefined, null, '', 'yesterday']) {
    assert.equal(isBodyCheckDue({ ...person, bodyCheckedOn }, '2026-12-27'), true);
  }
  assert.equal(isBodyCheckDue(null, '2026-12-27'), false);
});

test('uses the sign-up messages, and an old fractional age does not block the form', () => {
  assert.equal(bodyCheckError(person, { weightKg: '55', heightCm: '160.5' }), '');
  assert.equal(bodyCheckError({ ...person, age: 17.5 }, { weightKg: '55', heightCm: '160' }), '');
  for (const weightKg of ['', '19.9', '401', '55,5', 'abc']) {
    assert.equal(bodyCheckError(person, { weightKg, heightCm: '160' }), numberError(weightKg, 'weightKg'));
  }
  assert.match(bodyCheckError(person, { weightKg: '55', heightCm: '49' }), /ส่วนสูงต้องเป็นตัวเลขระหว่าง 50–250/);
  // Both numbers are in range, but no energy need can be worked out from them.
  assert.match(bodyCheckError({ ...person, age: 90 }, { weightKg: '20', heightCm: '50' }), /ไม่สามารถคำนวณพลังงานได้/);
});

test('the server has the same height limits as the form', () => {
  const [min, max] = server.HEIGHT_LIMITS;
  assert.equal(numberError(min, 'heightCm') + numberError(max, 'heightCm'), '');
  assert.ok(numberError(min - 1, 'heightCm') && numberError(max + 1, 'heightCm'));
});

test('"lose" becomes "maintain" under 18 or below BMI 18.5, other goals stay', () => {
  const lose = { ...person, goal: 'lose' };
  const normal = { weightKg: 55, heightCm: 160 };
  const low = { weightKg: 47, heightCm: 160 }; // BMI 18.4
  assert.equal(goalForBody(lose, normal), 'lose');
  assert.equal(goalMoveReason(lose, normal), '');
  assert.equal(goalForBody(lose, low), 'maintain');
  assert.match(goalMoveReason(lose, low), /BMI/);
  assert.equal(goalForBody({ ...lose, age: 17 }, normal), 'maintain');
  assert.match(goalMoveReason({ ...lose, age: 17 }, normal), /18 ปี/);
  assert.equal(goalForBody({ ...person, goal: 'gain' }, low), 'gain');
});

// ---- The hook, with just enough of React to run it --------------------------

function runHook(render) {
  const slots = [];
  let index;
  const same = (a, b) => a && a.length === b.length && a.every((item, i) => Object.is(item, b[i]));
  const React = {
    useState(initial) {
      const i = index++;
      slots[i] ??= { value: initial };
      return [slots[i].value, (next) => { slots[i].value = typeof next === 'function' ? next(slots[i].value) : next; }];
    },
    useCallback(fn, deps) {
      const i = index++;
      if (!same(slots[i]?.deps, deps)) slots[i] = { value: fn, deps };
      return slots[i].value;
    },
    useEffect(fn, deps) {
      const i = index++;
      if (same(slots[i]?.deps, deps)) return;
      slots[i]?.cleanup?.();
      slots[i] = { deps, cleanup: fn() };
    },
  };
  return { React, render: (...args) => { index = 0; return render(...args); } };
}

const TODAY = todayKey();
const complete = (profile) => withProfileGoals(profile);

// `server` answers like the API: { profile } is what it has, `down` makes every call fail.
function openHome({ user = { id: 'remote', role: 'user' }, cached, remote = cached, down = false }) {
  const state = { remote: remote && complete(remote), down, saves: [], refetches: 0 };
  const queryClient = new QueryClient();
  const key = ['user', user.id, 'profile'];
  queryClient.setQueryData(key, cached && complete(cached));
  const offline = () => Object.assign(new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้'), { code: 'OFFLINE' });
  const api = load('services/atlasService', { '../config': { API_BASE_URL: '/api' } }, {
    fetch: async (url, options) => {
      if (state.down) throw new TypeError('Network request failed');
      const { weightKg, heightCm, profilePatch } = JSON.parse(options.body);
      const dateKey = url.split('/').pop();
      state.saves.push({ weightKg, heightCm, profilePatch, dateKey });
      state.remote = { ...state.remote, ...profilePatch, weightKg, ...(heightCm && { heightCm, bodyCheckedOn: dateKey }) };
      return { ok: true, json: async () => ({ weight: { weightKg, dateKey }, profile: state.remote }) };
    },
  });
  const ops = load('data/userDataQueries', {
    '@react-native-async-storage/async-storage': {}, '../services/atlasService': api,
  });
  const retryProfile = async () => {
    state.refetches += 1;
    if (state.down) return { isSuccess: false, data: queryClient.getQueryData(key), error: offline() };
    queryClient.setQueryData(key, state.remote);
    return { isSuccess: true, data: state.remote };
  };
  const logWeight = (weight, day, options) => ops.logWeight(queryClient, user, weight, day, options);
  const runner = runHook((...args) => hook.default(...args));
  const hook = load('data/useBodyCheck', {
    react: runner.React,
    '@tanstack/react-query': { useQueryClient: () => queryClient },
    '../context/AppContext': { useApp: () => ({ user }) },
    './userDataQueries': ops,
    './useUserData': {
      useProfile: () => ({ profile: queryClient.getQueryData(key) ?? null, retryProfile }),
      useWeights: () => ({ logWeight }),
    },
  });
  let now = new Date();
  return {
    state,
    profile: () => queryClient.getQueryData(key),
    weights: () => queryClient.getQueryData(['user', user.id, 'weights']),
    /** Renders, waits for the server's answer and renders again. */
    async settle() {
      runner.render(now);
      await new Promise((resolve) => setImmediate(resolve));
      return runner.render(now);
    },
    /** Leaving Home and coming back. */
    async visitAgain() { now = new Date(); return this.settle(); },
  };
}

const never = { ...person, bodyCheckedOn: undefined };

test('opens when the server agrees the check is due, and not when it was just done elsewhere', async () => {
  assert.equal((await openHome({ cached: never }).settle()).step, 'form');
  const doneOnPhone = openHome({ cached: never, remote: { ...person, bodyCheckedOn: TODAY } });
  assert.equal((await doneOnPhone.settle()).step, 'closed');
  const recent = openHome({ cached: { ...person, bodyCheckedOn: TODAY } });
  assert.equal((await recent.settle()).step, 'closed');
  assert.equal(recent.state.refetches, 0);
});

test('stays closed while the profile loads and while the server cannot be reached', async () => {
  assert.equal((await openHome({ cached: null }).settle()).step, 'closed');
  const home = openHome({ cached: never, down: true });
  assert.equal((await home.settle()).step, 'closed');
  home.state.down = false;
  assert.equal((await home.visitAgain()).step, 'form');
});

test('the sample account and admins are never asked', async () => {
  for (const user of [{ id: 'local_demo', role: 'user' }, { id: 'boss', role: 'admin' }]) {
    const home = openHome({ user, cached: never });
    assert.equal((await home.settle()).step, 'closed');
    assert.equal(home.state.refetches, 0);
  }
});

test('confirming the same numbers closes the form and starts 7 new days', async () => {
  const home = openHome({ cached: never });
  await (await home.settle()).save({ weightKg: 55, heightCm: 160 });
  assert.equal((await home.settle()).step, 'closed');
  assert.equal(home.profile().bodyCheckedOn, TODAY);
  assert.equal(home.weights()[TODAY], 55);
  assert.equal((await home.visitAgain()).step, 'closed');
});

test('new numbers save weight, height and goals in one request and show the new goal', async () => {
  const home = openHome({ cached: never });
  const before = home.profile().calorieGoal;
  await (await home.settle()).save({ weightKg: 60, heightCm: 162 });
  assert.equal(home.state.saves.length, 1);
  const [sent] = home.state.saves;
  assert.deepEqual([sent.weightKg, sent.heightCm, sent.dateKey], [60, 162, TODAY]);
  assert.equal('heightCm' in sent.profilePatch, false);
  const check = await home.settle();
  assert.equal(check.step, 'done');
  assert.equal(check.result.before.calorieGoal, before);
  assert.equal(check.result.after.calorieGoal, sent.profilePatch.kcalGoal);
  assert.notEqual(sent.profilePatch.kcalGoal, before);
  assert.equal(check.result.moveReason, '');
  check.close();
  assert.equal((await home.settle()).step, 'closed');
});

test('a goal that no longer fits is moved, and the result says so', async () => {
  const home = openHome({ cached: { ...never, goal: 'lose' } });
  await (await home.settle()).save({ weightKg: 47, heightCm: 160 });
  const check = await home.settle();
  assert.equal(home.state.saves[0].profilePatch.goal, 'maintain');
  assert.equal(home.profile().goal, 'maintain');
  assert.ok(home.profile().calorieGoal > 0);
  assert.equal(check.step, 'done');
  assert.match(check.result.moveReason, /BMI/);
});

test('a failed save changes nothing, can be retried or left, and is asked again next time', async () => {
  const home = openHome({ cached: never });
  let check = await home.settle();
  home.state.down = true;
  await check.save({ weightKg: 60, heightCm: 160 });
  check = await home.settle();
  assert.equal(check.step, 'form');
  assert.match(check.error, /เชื่อมต่อเซิร์ฟเวอร์ไม่ได้/);
  assert.equal(home.profile().weightKg, 55);
  assert.equal(home.weights(), undefined);

  check.close();
  assert.equal((await home.settle()).step, 'closed');
  home.state.down = false;
  check = await home.visitAgain();
  assert.equal(check.step, 'form');
  assert.equal(check.error, '');
  await check.save({ weightKg: 55, heightCm: 160 });
  assert.equal((await home.settle()).step, 'closed');
});

test('the form has no way out except saving, unless saving failed', () => {
  const source = require('node:fs').readFileSync(path.resolve(__dirname, '../src/components/BodyCheckForm.js'), 'utf8');
  assert.doesNotMatch(source, /Modal|BottomSheet|BackHandler/);
  assert.match(source, /\{error && !saving \? \(\s*<PrimaryButton title="เข้าหน้าหลักก่อน"/);
});
