const test = require('node:test');
const assert = require('node:assert/strict');
const { servingGrams, reviewName } = require('../src/utils/scanReview');
const { validNutrition, validGrams, validScan, checkedBreakdown } = require('../src/utils/scanReview');

const nutrition = { kcal: 80, protein: 0, carbs: 20, fat: 0, iron: null };
const items = [{ id: 'a', foodId: '1', grams: '100' }, { id: 'b', foodId: '1', grams: '50' }];
const rows = items.map(({ foodId, grams }) => ({ foodId, grams: Number(grams), nutrition }));
const check = (response) => checkedBreakdown(items, response, (value) => value);

test('search and review share one portion weight', () => {
  assert.equal(servingGrams({ grams: 55 }), 55);
  assert.equal(servingGrams({ grams: '250' }), 250);
  assert.equal(servingGrams(null), 100);
  assert.equal(servingGrams({ grams: -10 }), 100);
});

test('limit joined log name without splitting a surrogate pair or changing items', () => {
  assert.equal(reviewName([{ name: 'A' }, { name: 'B' }]), 'A + B');
  const long = { name: 'ก'.repeat(199) + '🍚' };
  assert.equal(reviewName([long]), 'ก'.repeat(199));
  assert.equal(long.name.length, 201);
  assert.equal(reviewName([{ name: 'a'.repeat(210) }]).length, 200);
});

test('incomplete nutrition suggests choosing another food', () => {
  assert.throws(() => check([rows[0], { ...rows[1], nutrition: {} }]), /เลือกอาหารอื่น/);
});

test('separate portions of one food remain distinct, zero and optional null are valid', () => {
  assert.deepEqual(check(rows), { a: nutrition, b: nutrition });
});

test('reject partial, extra, reordered, mismatched or malformed breakdowns', () => {
  for (const response of [null, {}, [], [rows[0]], [...rows, rows[0]], [...rows].reverse(),
    [null, rows[1]], [rows[0], { ...rows[1], foodId: '2' }],
    [rows[0], { ...rows[1], nutrition: {} }]]) {
    assert.throws(() => check(response));
  }
});

test('missing or coercible core values and invalid optional amounts cannot pass', () => {
  for (const kcal of [undefined, null, '', '80', false, [], {}, -1, NaN, Infinity]) {
    assert.equal(validNutrition({ ...nutrition, kcal }), false);
  }
  assert.equal(validNutrition({ ...nutrition, iron: -1 }), false);
});

test('grams require decimal input within the displayed range', () => {
  for (const grams of [true, [1], '', '1e3', '0x20', 0.5, 5001, Infinity]) assert.equal(validGrams(grams), false);
  for (const grams of ['1', '50.5', 5000]) assert.equal(validGrams(grams), true);
});

test('reject invalid scan items before rendering', () => {
  const food = { name_th: 'rice' };
  assert.ok(validScan({ items: [food] }));
  for (const items of [[], [null], [{}], [food, null], [{ ...food, candidates: [null] }]]) {
    assert.equal(validScan({ items }), false);
  }
});
