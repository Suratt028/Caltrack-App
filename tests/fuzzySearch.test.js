const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildFuzzyIndex, normalize } = require('../server/fuzzySearch');

const foods = [
  { foodId: 1, nameTh: 'ซาลาเปา, ไส้หมูสับ', nameEn: 'Steamed bun, minced pork' },
  { foodId: 2, nameTh: 'ซาลาเปา, ไส้ครีม', nameEn: null },
  { foodId: 3, nameTh: 'ขนมจีน, น้ำยา', nameEn: 'Rice noodles with fish curry' },
  { foodId: 4, nameTh: 'พิซซ่า', nameEn: 'Pizza' },
  { foodId: 5, nameTh: undefined, nameEn: 'Omelette' },
];
const ids = (hits) => hits.map((hit) => hit.foodId);

test('sara am typed as two keys or before the tone mark is the same word', () => {
  const right = normalize('น้ำยา');
  assert.equal(normalize('น\u0e49\u0e4d\u0e32ยา'), right);
  assert.equal(normalize('นำ้ยา'), right);
});

test('misspellings find both Thai and English names, best first', () => {
  const search = buildFuzzyIndex(foods);
  assert.deepEqual(ids(search('ซาละเปา')).sort(), ['1', '2']);
  assert.equal(ids(search('ขนมจีนนำ้ยา'))[0], '3');
  assert.equal(ids(search('piza'))[0], '4');
  assert.equal(ids(search('omlette'))[0], '5');
  const exact = search('พิซซ่า')[0];
  assert.equal(exact.foodId, '4');
  assert.ok(Math.abs(exact.score - 1) < 1e-9, 'the same name scores 1');
});

test('unrelated, empty and punctuation-only queries find nothing', () => {
  const search = buildFuzzyIndex(foods);
  for (const q of ['รถยนต์', 'laptop', '', ' , ', null]) assert.deepEqual(search(q), [], String(q));
  assert.deepEqual(buildFuzzyIndex([])('ซาลาเปา'), []);
});

test('limit and cut-off are respected', () => {
  assert.equal(buildFuzzyIndex(foods)('ซาลาเปา', 1).length, 1);
  assert.deepEqual(buildFuzzyIndex(foods, { minScore: 0.99 })('ซาละเปา'), []);
});

// Scores depend on how rare each piece is across all names, so the cut-off is checked
// against the shipped foods. Words from ml/search/queries.txt and not-food.txt.
test('the cut-off separates misspellings from non-food words in data/foods.json', () => {
  const real = require('../data/foods.json').filter((food) => !food.duplicateOf);
  const names = new Map(real.map((food) => [String(food.foodId), food.nameTh]));
  const search = buildFuzzyIndex(real);
  for (const [q, right] of [['ซาละเปา', /^ซาลาเปา/], ['โยเกิต', /โยเกิร์ต/], ['ผัดซิอิ๊ว', /ผัดซีอิ.ว/], ['โดนัด', /โดนัท/]]) {
    const top = search(q, 5).map((hit) => names.get(hit.foodId));
    assert.ok(top.some((name) => right.test(name)), `${q}: ${top.join(' | ')}`);
  }
  for (const q of ['รถยนต์', 'คอมพิวเตอร์', 'ธนาคาร', 'laptop', 'asdfgh']) assert.deepEqual(search(q), [], q);
});
