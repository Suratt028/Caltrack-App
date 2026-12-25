// Cooked rice: values calculated from raw rice, and what people type to find it.
const test = require('node:test');
const assert = require('node:assert/strict');
const foods = require('../data/foods.json');
const { cookedValues } = require('../scripts/foods/cooked-rice');
const { rankSearchResults, rankFoodCandidates, isConfidentMatch } = require('../server/foodMatching');

const byId = new Map(foods.map((f) => [f.foodId, f]));

test('the calculation lands close to rice measured both raw and cooked', () => {
  for (const [rawId, cookedId] of [['1012', '1017'], ['1014', '1017'], ['1036', '1039'], ['1037', 'INMU-A32'], ['1007', 'INMU-A117'], ['1011', 'INMU-A59']]) {
    const real = byId.get(cookedId);
    const calc = cookedValues(byId.get(rawId), real.water_g);
    assert.ok(Math.abs(calc.kcal - real.kcal) / real.kcal < 0.025, `${rawId} kcal ${calc.kcal} vs ${real.kcal}`);
    assert.ok(Math.abs(calc.protein_g - real.protein_g) < 0.8 + 1e-9, `${rawId} protein`);
    assert.ok(Math.abs(calc.fat_g - real.fat_g) < 0.8, `${rawId} fat`);
    assert.ok(Math.abs(calc.carbAvailable_g - real.carbAvailable_g) < 3, `${rawId} carbs`);
  }
});

test('calculated rice is marked as an estimate and counted in ทัพพี', () => {
  const rows = foods.filter((f) => f.foodId.startsWith('COOKED-'));
  assert.equal(rows.length, 4);
  for (const row of rows) {
    for (const key of ['kcal', 'protein_g', 'fat_g', 'carbAvailable_g']) assert.ok(row.estimated.includes(key), row.nameTh);
    assert.ok(row.kcal > 120 && row.kcal < 180, `${row.nameTh} ${row.kcal}`);
    assert.equal(row.servingUnit.unit, 'ทัพพี');
  }
});

test('everyday rice names find cooked rice first, in search and in a scan', () => {
  const expected = {
    'ข้าว': 'ข้าวเจ้า, นึ่ง', 'ข้าวสวย': 'ข้าวเจ้า, นึ่ง', 'ข้าวหอม': 'ข้าวหอมมะลิ, หุงสุก', 'ข้าวหอมมะลิ': 'ข้าวหอมมะลิ, หุงสุก',
    'ข้าวไรซ์เบอร์รี่': 'ข้าวไรซ์เบอร์รี่, หุงสุก', 'ข้าวไรซ์เบอรี่': 'ข้าวไรซ์เบอร์รี่, หุงสุก', 'ข้าวหอมนิล': 'ข้าวหอมนิล, หุงสุก',
    'ข้าวกล้อง': 'ข้าวกล้อง, สุก', 'ข้าวเหนียว': 'ข้าวเหนียว, นึ่ง',
  };
  for (const [query, name] of Object.entries(expected)) {
    assert.equal(rankSearchResults(foods, query, 5)[0].nameTh, name, `search ${query}`);
    const best = rankFoodCandidates(foods, query, '', 1)[0];
    assert.equal(best.nameTh, name, `scan ${query}`);
    assert.ok(isConfidentMatch(best), `scan ${query} is not confident`);
  }
  // "ข้าว" stays only a prefix in dish names.
  assert.match(rankSearchResults(foods, 'ข้าวผัด', 1)[0].nameTh, /^ข้าวผัด/);
});
