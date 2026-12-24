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

test('adult boundary and legacy activity formula', () => {
  assert.equal(bodyError({ ...base, age: '18' }), '');
  assert.equal(validateProfile(base), '');
  assert.equal(data.toCompleteProfile(base).calorieGoal, Math.round(1239 * 1.375));
});

test('invalid body data never produces adult targets', () => {
  for (const patch of [{ age: 17 }, { age: '2e1' }, { age: 18.5 }, { age: 121 },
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
    { exerciseIntensity: 'other' }, { goal: 'other' }, { goal: 'lose', weightKg: 40 }]) {
    const profile = { ...current, ...patch };
    assert.ok(validateProfile(profile));
    assert.equal(data.hasCompletedOnboarding(profile), false);
    assert.throws(() => math.buildProfileGoals(profile), RangeError);
  }
});

test('existing accounts stay accessible without stale targets', () => {
  for (const patch of [{ age: 15 }, { activityLevel: 'legacy' }, { goal: 'legacy' }]) {
    const original = { ...base, ...patch, calorieGoal: 1800, kcalGoal: 1800 };
    const profile = data.toCompleteProfile(original);
    assert.equal(profile.age, original.age);
    assert.equal(profile.calorieGoal, null);
    assert.equal(profile.kcalGoal, null);
    assert.equal(original.calorieGoal, 1800);
  }
  assert.equal(data.toCompleteProfile(null), null);
});

test('onboarding JSX compiles', () => assert.ok(compile('screens/OnboardingScreen')));
