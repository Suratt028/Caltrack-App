const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { transformFileSync } = require('@babel/core');

function loadModule(relativePath, stubs = {}) {
  const filePath = path.resolve(__dirname, '..', relativePath);
  const source = transformFileSync(filePath, { plugins: ['@babel/plugin-transform-modules-commonjs'] }).code;
  const mod = { exports: {} };
  const localRequire = (specifier) => (specifier in stubs ? stubs[specifier] : require(specifier));
  new Function('module', 'exports', 'require', source)(mod, mod.exports, localRequire);
  return mod.exports;
}

const calculations = loadModule('src/utils/calculations.js');
const transforms = loadModule('src/data/userDataTransforms.js', { '../utils/calculations': calculations });
const { summarizeDays, finishedDays, averageKcal, weightChange } = loadModule('src/utils/trendStats.js', {
  './calculations': calculations,
  '../data/userDataTransforms': transforms,
});
const { DEMO_USER, buildDemoData, isDemoUser } = loadModule('src/data/demoData.js', {
  '../utils/calculations': calculations,
});

test('averages skip empty days and today, which keep their slot in the range', () => {
  const logs = {
    '2026-12-20': [{ kcal: 1500 }],
    '2026-12-22': [{ kcal: 1200 }, { kcal: 900 }],
    '2026-12-23': [{ kcal: 300 }],
  };
  const days = summarizeDays(logs, ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'], 2000, '2026-12-23');
  assert.deepEqual(days.map((d) => d.logged), [true, false, true, true]);
  assert.deepEqual(days.map((d) => d.overGoal), [false, false, true, false]);
  assert.deepEqual(finishedDays(days).map((d) => d.date), ['2026-12-20', '2026-12-22']);
  assert.equal(averageKcal(finishedDays(days)), 1800);
  assert.equal(averageKcal([]), null);
});

test('no goal means no day is over goal', () => {
  const [day] = summarizeDays({ '2026-12-20': [{ kcal: 9000 }] }, ['2026-12-20'], 0, '2026-12-23');
  assert.equal(day.overGoal, false);
});

test('weight change compares the oldest and newest weigh-ins within 30 days', () => {
  const now = new Date(2026, 11, 23);
  assert.equal(weightChange({ '2026-01-01': 80, '2026-12-01': 63.6, '2026-12-23': 62.4 }, 30, now), -1.2);
  assert.equal(weightChange({ '2026-01-01': 80, '2026-12-23': 62.4 }, 30, now), null);
  assert.equal(weightChange({}, 30, now), null);
});

test('demo data is local-only, repeatable and accepted as a complete profile', () => {
  const today = new Date(2026, 11, 23, 9);
  const demo = buildDemoData(today);
  assert.deepEqual(demo, buildDemoData(today));
  assert.equal(transforms.isRemoteUser(DEMO_USER), false);
  assert.equal(isDemoUser(DEMO_USER), true);
  assert.ok(transforms.hasCompletedOnboarding(demo.profile));
  assert.ok(demo.profile.calorieGoal > 0);
  assert.equal(demo.logsByDay['2026-12-23'].length, 2);
  assert.ok(Object.keys(demo.logsByDay).length >= 20);
  assert.equal(demo.weightsByDay['2026-12-23'], demo.profile.weightKg);
});
