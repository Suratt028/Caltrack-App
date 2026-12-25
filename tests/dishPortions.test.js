// Weights of one plate, bowl or cup (src/utils/dishPortions.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { transformFileSync } = require('@babel/core');
const foods = require('../data/foods.json');

function loadUtility(relativePath, requireModule = require) {
  const source = transformFileSync(path.resolve(__dirname, '..', relativePath), {
    plugins: ['@babel/plugin-transform-modules-commonjs'],
  }).code;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', source)(mod, mod.exports, requireModule);
  return mod.exports;
}

const foodPortions = loadUtility('src/utils/foodPortions.js');
const dishes = loadUtility('src/utils/dishPortions.js', () => foodPortions);
const byId = new Map(foods.map((food) => [food.foodId, food]));
const byName = (nameTh) => foods.find((food) => food.nameTh === nameTh);
const DISH_GROUP = byId.get('11063').foodGroupTh;

test('every weighed dish is a food we have, with a plausible weight and a source', () => {
  for (const [foodId, portion] of Object.entries(dishes.DISH_PORTIONS)) {
    const food = byId.get(foodId);
    assert.ok(food && !food.duplicateOf, `${foodId} is in data/foods.json`);
    assert.ok(['จาน', 'ชาม', 'แก้ว', 'ชุด'].includes(portion.unit), `${food.nameTh}: ${portion.unit}`);
    assert.ok(Number.isInteger(portion.grams) && portion.grams >= 100 && portion.grams <= 700, `${food.nameTh}: ${portion.grams} g`);
    assert.ok(['health-dept', 'delivery', 'food-table'].includes(portion.source), food.nameTh);
    const kcal = (food.kcal * portion.grams) / 100;
    assert.ok(kcal <= 1000, `${food.nameTh}: ${kcal} kcal per ${portion.unit}`);
  }
});

test('a plate gives the energy the Health Department measured for that plate', () => {
  // Name in our table, kcal per plate in the report's table 1.
  for (const [nameTh, reported] of [
    ['ข้าวราดผัดกะเพราไก่', 469],
    ['ข้าวราดไข่เจียวหมูสับ', 808],
    ['ข้าวราดแกงมัสมั่นไก่', 487],
    ['ก๋วยเตี๋ยวเส้นเล็ก, หมู, น้ำตก', 463],
    ['ก๋วยเตี๋ยวเส้นใหญ่, ผัดซีอิ้ว', 633],
    ['เกี๊ยวน้ำ', 141],
  ]) {
    const food = byName(nameTh);
    const { grams } = dishes.servingUnitFor(food);
    const kcal = foodPortions.nutritionForGrams({ kcal: food.kcal }, grams).kcal;
    assert.ok(Math.abs(kcal - reported) <= 5, `${nameTh}: ${kcal} kcal, report ${reported}`);
  }
});

test('drinks use the cup their values were given for', () => {
  for (const food of foods.filter((f) => f.servingGrams)) {
    assert.deepEqual(dishes.findDishPortion(food), { unit: 'แก้ว', grams: food.servingGrams, source: 'food-table' }, food.nameTh);
  }
});

test('dishes nobody weighed by name use the typical weight of their kind', () => {
  const portion = (nameTh) => dishes.servingUnitFor(byName(nameTh));
  assert.deepEqual(portion('ข้าวราดไข่พะโล้'), { unit: 'จาน', grams: 313, source: 'dish-type' });
  assert.deepEqual(portion('เส้นเล็ก, หมู, แห้ง'), { unit: 'ชาม', grams: 280, source: 'dish-type' });
  assert.deepEqual(portion('เส้นใหญ่, หมู, น้ำ'), { unit: 'ชาม', grams: 496, source: 'dish-type' });
  assert.deepEqual(portion('แกงเขียวหวาน, ไก่'), { unit: 'ถ้วย', grams: 250, source: 'dish-type' });
  assert.deepEqual(portion('ผัดกะเพราไก่'), { unit: 'จาน', grams: 140, source: 'dish-type' });
});

test('packaged food, pastes, ingredients and unknown dishes are not passed off as weighed', () => {
  for (const nameTh of ['แกงเขียวหวาน, ไก่/เนื้อ, บรรจุกระป๋อง', 'ก๋วยเตี๋ยว, ผัดไทย, กึ่งสำเร็จรูป', 'น้ำพริกแกงเขียวหวาน', 'ข้าวมัน (เฉพาะข้าว)', 'ข้าวต้มหมู']) {
    // The dish tables know nothing about them; the dataset gives a unit marked as an estimate.
    const { servingUnit, ...food } = byName(nameTh);
    assert.equal(dishes.servingUnitFor(food), null, nameTh);
    assert.equal(servingUnit.source, 'estimate', nameTh);
  }
  // Without the food group (an AI name, an ingredient) a dish-like name is not enough.
  assert.equal(dishes.servingUnitFor({ nameTh: 'แกงเลียง' }), null);
  assert.equal(dishes.servingUnitFor({ nameTh: 'ผัดผัก', foodGroupTh: 'ผักและผลิตภัณฑ์' }), null);
  assert.equal(dishes.servingUnitFor(null), null);
});

test('foods eaten by the piece keep their unit', () => {
  assert.deepEqual(dishes.servingUnitFor({ foodId: 'x', nameTh: 'หมูสะเต๊ะ', foodGroupTh: DISH_GROUP }), { unit: 'ไม้', grams: 15 });
  assert.equal(dishes.servingUnitFor({ foodId: 'x', nameTh: 'ไข่ไก่ เบอร์ 0' }).eggSize, '0');
});

test('the note says how the weight is known', () => {
  assert.equal(dishes.servingNote({ unit: 'จาน', grams: 270, source: 'health-dept' }), 'น้ำหนักเฉลี่ยจากที่ชั่งจริง');
  assert.equal(dishes.servingNote({ unit: 'จาน', grams: 313, source: 'dish-type' }), 'น้ำหนักทั่วไปของอาหารประเภทนี้');
  assert.equal(dishes.servingNote({ unit: 'ฟอง', grams: 50 }), 'ส่วนที่กินได้');
});
