const test = require('node:test');
const assert = require('node:assert/strict');
const { transformFileSync } = require('@babel/core');
function load(name) {
  const out = {};
  const { code } = transformFileSync(require.resolve('../src/utils/' + name), {
    babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'],
  });
  new Function('exports', 'require', code)(out, load);
  return out;
}
const out = load('portionInput');
const { parseAmount, convertAmount, missingValue, invalidPortionDate, invalidPortionMeal } = out;

test('keep rounded grams across unit changes', () => {
  for (const weight of [15, 47, 240, 250, 341]) {
    for (let grams = Math.ceil(weight / 2); grams <= weight * 20; grams++) {
      assert.equal(Math.round(convertAmount(grams, weight, 0.5, 20) * weight), grams);
    }
  }
});
test('a converted amount has no more decimals than the weight needs', () => {
  assert.equal(convertAmount(100, 70, 0.5, 20), 1.43);
  assert.equal(convertAmount(140, 70, 0.5, 20), 2);
});
test('reject conversion outside target limits instead of clamping', () => {
  assert.equal(convertAmount(10, 250, 0.5, 20), null);
  assert.equal(convertAmount(2001, 1, 1, 2000), null);
  assert.equal(convertAmount(1500, 15, 0.5, 100), 100);
});
test('reject invalid drafts and accept decimal separators', () => {
  for (const raw of ['', ' ', '0', '-1', '21', '1e1', '1..2', 'Infinity', '0x10']) {
    assert.equal(parseAmount(raw, 0.5, 20), null);
  }
  assert.equal(parseAmount('1,2', 0.5, 20), 1.2);
  assert.equal(parseAmount('.5', 0.5, 20), 0.5);
});
test('distinguish missing nutrients from zero', () => {
  for (const value of [null, undefined, '', ' ', false, -1, Infinity, NaN]) assert.ok(missingValue(value));
  for (const value of [0, '0', 1.5]) assert.equal(missingValue(value), false);
});
test('validate selected meal and date using parsed past day', () => {
  const today = '2026-01-02';
  for (const value of ['', null, 'bad', '2026-01-03']) assert.ok(invalidPortionDate(value, today, null));
  assert.equal(invalidPortionDate(undefined, today, null), false);
  assert.equal(invalidPortionDate(today, today, null), false);
  assert.equal(invalidPortionDate('2026-01-01', today, '2026-01-01'), false);
  const meals = [{ value: 'lunch' }];
  assert.ok(invalidPortionMeal('bad', meals));
  assert.equal(invalidPortionMeal('lunch', meals), false);
});

test('parse grouped grams before decimal commas', () => {
  assert.equal(parseAmount('1,000', 1, 2000), 1000);
  assert.equal(parseAmount('1,000', 0.5, 20), null);
  assert.equal(parseAmount('2,001', 1, 2000), null);
});
test('flag each missing required nutrient without substituting zero', () => {
  const base = { kcal: 100, protein: 0, carbs: 25, fat: 0 };
  for (const key of Object.keys(base)) {
    const result = out.portionNutrition({ ...base, [key]: null }, 150);
    assert.deepEqual(result.missing, [key]);
    assert.ok(!(key in result.scaled));
  }
  assert.deepEqual(out.portionNutrition({ ...base, fiber: 2, sugar: 0, sodium: 100,
    calcium: 10, iron: 1, vitaminC: 3 }, 150), {
    missing: [], scaled: { kcal: 150, protein: 0, carbs: 37.5, fat: 0,
      fiber: 3, sugar: 0, sodium: 150, calcium: 15, iron: 1.5, vitaminC: 4.5 },
  });
  assert.ok(!('fiber' in out.portionNutrition(base, 150).scaled));
});
