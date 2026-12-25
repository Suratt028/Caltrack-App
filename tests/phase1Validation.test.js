const test = require('node:test');
const assert = require('node:assert/strict');
const { transformFileSync } = require('@babel/core');

function compile(file) {
  return transformFileSync(require.resolve('../src/' + file), {
    plugins: ['@babel/plugin-transform-modules-commonjs', '@babel/plugin-transform-react-jsx'],
  }).code;
}

function load(file, dependencies = {}) {
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', compile(file))(mod, mod.exports,
    name => dependencies[name] || require(name));
  return mod.exports;
}

const math = load('utils/calculations');
const { bodyError, validateProfile } = load('utils/profileValidation', { './calculations': math });
const data = load('data/userDataTransforms', { '../utils/calculations': math });
const base = { gender: 'female', age: 30, heightCm: 160, weightKg: 55, activityLevel: 'light', goal: 'maintain' };

test('ages 1 to 120 get goals, from the legacy activity formula too', () => {
  for (const age of ['1', '17', '120']) assert.equal(bodyError({ ...base, age }), '');
  assert.equal(bodyError({ ...base, age: '18' }), '');
  assert.equal(validateProfile(base), '');
  assert.equal(data.toCompleteProfile(base).calorieGoal, Math.round(1239 * 1.375));
});

test('invalid body data never produces targets', () => {
  for (const patch of [{ age: 0 }, { age: '2e1' }, { age: 121 },
    { weightKg: Infinity }, { heightCm: '0xa0' }, { age: 120, heightCm: 50, weightKg: 20 }]) {
    const profile = { ...base, ...patch };
    assert.ok(bodyError(profile));
    assert.equal(math.calculateBMR(profile), null);
    assert.throws(() => math.buildProfileGoals(profile), RangeError);
  }
});

test('activity, exercise and goals are validated before calculation', () => {
  const current = { ...base, workActivityLevel: 'light', exerciseDaysPerWeek: 2,
    exerciseMinutes: 30, exerciseIntensity: 'moderate' };
  assert.equal(validateProfile(current), '');
  for (const patch of [{ activityLevel: 'other' }, { workActivityLevel: 'other' },
    { exerciseDaysPerWeek: 8 }, { exerciseDaysPerWeek: true }, { exerciseMinutes: 0 },
    { exerciseIntensity: 'other' }, { goal: 'other' }, { goal: 'lose', weightKg: 40 }, { goal: 'lose', age: 17 }]) {
    const profile = { ...current, ...patch };
    assert.ok(validateProfile(profile));
    assert.equal(data.hasCompletedOnboarding(profile), false);
    assert.throws(() => math.buildProfileGoals(profile), RangeError);
  }
});

test('existing accounts stay accessible without stale targets', () => {
  for (const patch of [{ age: 15, goal: 'lose' }, { activityLevel: 'legacy' }, { goal: 'legacy' }]) {
    const original = { ...base, ...patch, calorieGoal: 1800, kcalGoal: 1800 };
    const profile = data.toCompleteProfile(original);
    assert.equal(profile.age, original.age);
    assert.equal(profile.calorieGoal, null);
    assert.equal(profile.kcalGoal, null);
    assert.equal(original.calorieGoal, 1800);
  }
  assert.equal(data.toCompleteProfile(null), null);
});

test('whole years are asked for at sign-up, but a stored part-year age keeps its goals', () => {
  assert.ok(bodyError({ ...base, age: '17.5' }));
  assert.ok(data.toCompleteProfile({ ...base, age: 17.5 }).calorieGoal > 0);
});

test('a 17-year-old gets goals as before, with "lose" refused and never recommended', () => {
  const profile = { ...base, age: 17, weightKg: 75 };
  assert.equal(validateProfile(profile), '');
  assert.equal(data.hasCompletedOnboarding(profile), true);
  // Mifflin-St Jeor: 10*75 + 6.25*160 - 5*17 - 161 = 1504; protein 0.85 g/kg under 19.
  const { bmr, calorieGoal, macroGoals } = data.toCompleteProfile(profile);
  assert.equal(bmr, 1504);
  assert.equal(calorieGoal, Math.round(1504 * 1.375));
  assert.equal(macroGoals.protein, 64);
  assert.equal(math.getBMIRecommendedGoal(17, math.calculateBMI(75, 160)), 'maintain');
  assert.ok(validateProfile({ ...profile, goal: 'lose' }));
});

test('onboarding JSX compiles', () => assert.ok(compile('screens/OnboardingScreen')));
