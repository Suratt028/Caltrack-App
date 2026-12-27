const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { transformFileSync } = require('@babel/core');

function loadModule(relativePath, stubs = {}) {
  const { code } = transformFileSync(path.resolve(__dirname, '..', relativePath), {
    plugins: ['@babel/plugin-transform-modules-commonjs'],
  });
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', code)(mod, mod.exports, (name) => stubs[name] || require(name));
  return mod.exports;
}

const { amountPatch, entryAmount, isTypedEntry } = loadModule('src/utils/entryEdit.js');
const { dayLabel, pastDayParam, previousDayKey } = loadModule('src/utils/logDate.js', {
  './calculations': loadModule('src/utils/calculations.js'),
  './thaiDate': loadModule('src/utils/thaiDate.js'),
});

const plate = { name: 'ข้าวผัด', foodId: 'F1', servings: 1, unit: 'จาน', grams: 250, kcal: 453, protein: 11.3, carbs: 60, fat: 18 };

test('a new number of servings scales the nutrients and the weight', () => {
  assert.deepEqual(amountPatch(plate, 1.5), { kcal: 680, protein: 17, carbs: 90, fat: 27, servings: 1.5, grams: 375 });
});

test('food weighed in grams is edited in grams, whatever servings says', () => {
  const weighed = { ...plate, unit: 'กรัม', servings: 1, grams: 150, kcal: 300 };
  assert.equal(entryAmount(weighed).amount, 150);
  const patch = amountPatch(weighed, 200);
  assert.equal(patch.kcal, 400);
  assert.equal(patch.grams, 200);
  assert.equal('servings' in patch, false);
});

test('an unchanged or impossible amount changes nothing', () => {
  assert.deepEqual(amountPatch(plate, 1), {});
  assert.deepEqual(amountPatch(plate, 0), {});
  assert.deepEqual(amountPatch(plate, NaN), {});
});

test('fields the entry never had are not invented', () => {
  assert.deepEqual(amountPatch({ name: 'กาแฟ', kcal: 5 }, 2), { kcal: 10, servings: 2 });
});

test('only foods typed in by hand get their name and kcal edited directly', () => {
  assert.equal(isTypedEntry({ name: 'ขนม', kcal: 200, protein: 0, carbs: 0, fat: 0, servings: 1 }), true);
  assert.equal(isTypedEntry(plate), false);
  // A repeated scan has no scanId, but it does have nutrients to scale.
  assert.equal(isTypedEntry({ name: 'ข้าวมันไก่', kcal: 600, protein: 25, carbs: 70, fat: 20, servings: 1 }), false);
});

test('the day before crosses months and years', () => {
  assert.equal(previousDayKey('2026-03-01'), '2026-02-28');
  assert.equal(previousDayKey('2027-01-01'), '2026-12-31');
});

test('only a real earlier date counts as a past day; everything else means today', () => {
  const today = '2026-12-23';
  assert.equal(pastDayParam('2026-12-22', today), '2026-12-22');
  for (const value of [today, '2026-12-24', '2026-02-30', 'yesterday', '', undefined, null]) {
    assert.equal(pastDayParam(value, today), null);
  }
});

test('days are named the way the Home screen names them', () => {
  const today = '2026-12-23';
  assert.equal(dayLabel(null, today), 'วันนี้');
  assert.equal(dayLabel(today, today), 'วันนี้');
  assert.equal(dayLabel('2026-12-22', today), 'เมื่อวาน');
  assert.equal(dayLabel('2026-12-20', today), 'อา. 20 ธ.ค.');
});
