// Editing the age on the Profile page: the server's checks, the page itself, and accounts without an age.
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { transformFileSync } = require('@babel/core');
const { AGE_LIMITS, profileProblem } = require('../server/profileRules');
const { startApiServer } = require('./helpers/apiServer');

function load(file, stubs = {}) {
  const { code } = transformFileSync(`src/${file}.js`, {
    configFile: false, babelrc: false,
    plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
  });
  const exports = {};
  new Function('exports', 'require', code)(exports, (id) => stubs[id] ?? {});
  return exports;
}
const math = load('utils/calculations');
const validation = load('utils/profileValidation', { './calculations': math });
const transforms = load('data/userDataTransforms', { '../utils/calculations': math });

const body = {
  gender: 'male', age: 30, heightCm: 175, weightKg: 70, goal: 'lose', activityLevel: 'light', workActivityLevel: 'light',
  exerciseDaysPerWeek: 0, exerciseMinutes: 30, exerciseIntensity: 'moderate',
};

test('the server and the app agree on the ages allowed', () => {
  assert.deepEqual(AGE_LIMITS, math.AGE_LIMITS);
});

test('the server refuses a bad new age and "lose" under 18, but not an unrelated edit of an old profile', () => {
  for (const age of [0, 121, 17.5, -1, NaN, '17', null, true, { $gt: 1 }]) assert.match(profileProblem(body, { age }), /จำนวนเต็ม/, String(age));
  for (const age of [1, 17, 18, 120]) assert.equal(profileProblem(body, { age, goal: 'maintain' }), '');
  assert.match(profileProblem(body, { age: 17 }), /ลดน้ำหนักไม่ได้/); // the saved goal counts too
  assert.match(profileProblem({ age: 17 }, { goal: 'lose' }), /ลดน้ำหนักไม่ได้/);
  assert.match(profileProblem(null, { age: 17, goal: 'lose' }), /ลดน้ำหนักไม่ได้/);
  assert.equal(profileProblem({ age: 18 }, { goal: 'lose' }), '');
  assert.equal(profileProblem({ age: 17.5, goal: 'maintain' }, { age: 17.5, goal: 'maintain', name: 'x' }), '');
  assert.equal(profileProblem({ age: 15, goal: 'lose' }, { name: 'x' }), '');
  assert.equal(profileProblem({}, { age: null, name: 'x' }), '');
  assert.notEqual(profileProblem(body, { $set: { age: 200 } }), '');
});

describe('the API', () => {
  let api;
  let user;
  const realFetch = global.fetch;
  before(async () => {
    global.fetch = (url, options) => (String(url).includes('generativelanguage.googleapis.com')
      ? Promise.resolve({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"text":"ชาเย็น"}' }] } }] }) })
      : realFetch(url, options));
    api = await startApiServer({ env: { GEMINI_API_KEY: 'test-key' } });
    ({ body: { user } } = await api.request('POST', '/api/auth/register', { body: { email: 'profile-age@caltrack.test', password: 'Test-Pass-1' } }));
  });
  after(async () => {
    global.fetch = realFetch;
    await api?.stop();
  });
  const save = (patch) => api.request('PUT', `/api/profiles/${user.id}`, { token: user.token, body: patch });
  const weigh = (weightKg, profilePatch) => api.request('PUT', `/api/weights/${user.id}/${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date())}`,
    { token: user.token, body: { weightKg, profilePatch: { ...profilePatch, weightKg } } });
  const speak = () => api.request('POST', '/api/ai/transcribe', { token: user.token, body: { audioBase64: 'AAAA', mimeType: 'audio/m4a' } });
  const stored = () => api.model('Profile').findOne({ userId: user.id }).lean();

  test('17 to 18 opens the AI features with the same sign-in, and back to 17 closes them', async () => {
    assert.equal((await save({ ...body, age: 17, goal: 'maintain' })).status, 200);
    assert.equal((await speak()).status, 403);
    assert.equal((await save({ age: 18 })).status, 200);
    assert.equal((await speak()).status, 200);
    assert.equal((await save({ age: 17 })).status, 200);
    assert.equal((await speak()).status, 403);
  });

  test('refused saves change nothing, with or without a new weight', async () => {
    assert.equal((await save(body)).status, 200);
    for (const attempt of [
      () => save({ age: 17 }), () => save({ age: 17.5 }), () => save({ age: 130 }), () => save({ $set: { age: 17 } }),
      () => weigh(80, { age: 17 }), () => weigh(80, { age: 0 }), () => weigh(80, { age: 17, goal: 'lose' }),
    ]) {
      const res = await attempt();
      assert.deepEqual([res.status, res.body.code], [400, 'INVALID_PROFILE']);
    }
    const profile = await stored();
    assert.deepEqual([profile.age, profile.goal, profile.weightKg], [30, 'lose', 70]);
    assert.equal(await api.model('WeightLog').countDocuments({ userId: user.id }), 0);
  });

  test('age and weight can be saved together', async () => {
    const res = await weigh(72, { age: 17, goal: 'maintain' });
    assert.equal(res.status, 200);
    assert.deepEqual([res.body.profile.age, res.body.profile.goal, res.body.weight.weightKg], [17, 'maintain', 72]);
  });
});

test('an account without a usable age is asked for it by the sign-up questions, which keep the rest', () => {
  for (const age of [undefined, null, 0, 130]) assert.equal(transforms.toCompleteProfile({ ...body, age }), null);
  assert.equal(profileProblem({ ...body, age: undefined }, body), '');
  assert.equal(profileProblem({ ...body, age: 130 }, body), '');
});

// ---- The page ----------------------------------------------------------------

/** Renders the Profile page without a DOM and keeps the saved profile like the query cache does. */
function profilePage(start) {
  let profile = transforms.toCompleteProfile(start);
  const saves = [];
  const store = (patch) => { saves.push(patch); profile = math.withProfileGoals({ ...profile, ...patch }); };
  const cells = [];
  let cursor;
  let elements;
  const named = (name) => ({ __esModule: true, default: name });
  const { default: Page } = load('screens/ProfileScreen', {
    react: {
      __esModule: true,
      default: { createElement: (type, props, ...children) => { elements.push([type, { ...props, children: children.flat() }]); return null; }, Fragment: 'Fragment' },
      useState: (initial) => {
        const i = cursor++;
        if (!(i in cells)) cells[i] = typeof initial === 'function' ? initial() : initial;
        return [cells[i], (value) => { cells[i] = value; }];
      },
      useEffect: (run, deps) => { const i = cursor++; if (!cells[i] || deps.some((d, n) => d !== cells[i][n])) { cells[i] = deps; run(); } },
      useMemo: (make) => make(),
    },
    'react-native': { View: 'View', Pressable: 'Pressable', Modal: 'Modal', Switch: 'Switch', Platform: { OS: 'android' } },
    '../components/AppText': { Text: 'Text' },
    '../components/AppTextInput': { TextInput: 'TextInput' },
    '../theme/colors': { colors: {}, spacing: {} },
    '../context/AppContext': { useApp: () => ({ user: { id: 'u1' } }) },
    '../data/useUserData': { useProfile: () => ({ profile, updateProfile: async (patch) => store(patch) }), useWeights: () => ({ logWeight: async (weightKg, _day, { profilePatch }) => store({ ...profilePatch, weightKg }) }) },
    '../utils/calculations': math,
    '../utils/profileValidation': validation,
    '../utils/colorScheme': { useDarkMode: () => [false] },
    '../utils/useDeviceLayout': { __esModule: true, default: () => ({}) },
    '../style/screens/ProfileScreenStyles': { __esModule: true, default: {} },
    ...Object.fromEntries(['Card', 'PrimaryButton', 'Banner', 'ScreenHeader', 'ScreenScroll', 'GoalPresetButton', 'BmiReferenceCard', 'ReminderSettingsCard']
      .map((name) => [`../components/${name}`, named(name)])),
    './ReportScreen': named('ReportScreen'),
  });
  // Twice: state set by an effect shows on the next render.
  const render = () => { for (let i = 0; i < 2; i += 1) { cursor = 0; elements = []; Page(); } return elements; };
  const all = (type) => render().filter(([name]) => name === type).map(([, props]) => props);
  const ageInput = () => all('TextInput').find((props) => props.accessibilityLabel?.startsWith('อายุ'));
  return {
    saves,
    profile: () => profile,
    ageInput,
    type: (text) => ageInput().onChangeText(text),
    texts: () => all('Text').map(({ children }) => children.join('')).join(' | '),
    warnings: () => all('Banner').filter(({ tone, message }) => tone === 'warning' && message).map(({ message }) => message),
    goals: () => all('Pressable').filter((props) => math.GOALS.some(({ label }) => label === props.accessibilityLabel))
      .map((props) => [props.accessibilityLabel, props.accessibilityState.selected]),
    pickGoal: (key) => all('Pressable').find((props) => props.accessibilityLabel === math.GOALS.find((goal) => goal.key === key).label).onPress(),
    button: () => all('PrimaryButton').find(({ title }) => title === 'บันทึกเป้าหมาย'),
  };
}

test('a new age shows its calorie goal first, then saves with the goals worked out again', async () => {
  const page = profilePage({ ...body, goal: 'maintain' });
  const before = page.profile().calorieGoal;
  page.type('50');
  const expected = math.buildProfileGoals({ ...body, goal: 'maintain', age: 50 }).calorieGoal;
  assert.notEqual(expected, before);
  assert.ok(page.texts().includes(`เป้าหมายใหม่ ${expected.toLocaleString('th-TH')} kcal/วัน`));
  assert.equal(page.saves.length, 0);
  await page.button().onPress();
  assert.equal(page.saves[0].age, 50);
  assert.equal(page.profile().calorieGoal, expected);
  assert.equal(page.ageInput().value, '50');
});

test('ages that are not whole years from 1 to 120 are explained and cannot be saved', async () => {
  const page = profilePage(body);
  for (const text of ['', '0', '121', '17.5', '1e1', 'สิบแปด', '-5']) {
    page.type(text);
    assert.ok(page.texts().includes(math.AGE_ERROR), text);
    assert.equal(page.button().disabled, true, text);
    await page.button().onPress();
  }
  assert.equal(page.saves.length, 0);
});

test('18 to 17 with "lose": told which goal replaced it, free to pick another, and it stays replaced', async () => {
  const page = profilePage({ ...body, age: 18 });
  assert.deepEqual(page.warnings(), []);
  page.type('17');
  const label = (key) => math.GOALS.find((goal) => goal.key === key).label;
  assert.deepEqual(page.goals().filter(([, selected]) => selected), [[label('maintain'), true]]);
  assert.ok(!page.goals().some(([name]) => name === label('lose')));
  assert.equal(page.warnings().length, 2); // beside the age, and beside the goals
  assert.ok(page.warnings().every((message) => message.includes(label('maintain')) && message.includes('18')));

  // Back to 18 without saving: nothing was lost.
  page.type('18');
  assert.deepEqual(page.warnings(), []);
  assert.deepEqual(page.goals().find(([, selected]) => selected), [label('lose'), true]);

  page.type('17');
  await page.button().onPress();
  assert.deepEqual([page.saves[0].age, page.saves[0].goal], [17, 'maintain']);
  assert.equal(math.validateProfile(page.profile()), '');
  assert.ok(page.profile().calorieGoal > 0);
  assert.deepEqual(page.warnings(), []);

  // Turning 18 later brings "lose" back as a choice, not as the selection.
  page.type('18');
  assert.ok(page.goals().some(([name]) => name === label('lose')));
  assert.deepEqual(page.goals().find(([, selected]) => selected), [label('maintain'), true]);
});

test('an old fractional age does not stop other edits', async () => {
  const page = profilePage({ ...body, age: 17.5, goal: 'maintain' });
  assert.equal(page.button().disabled, false);
  page.pickGoal('gain');
  await page.button().onPress();
  assert.deepEqual([page.saves[0].age, page.saves[0].goal], [17.5, 'gain']);
});
