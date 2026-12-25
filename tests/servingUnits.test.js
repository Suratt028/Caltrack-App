// What one unit of each food is (servingUnit in data/foods.json) and how the app shows it.
const test = require('node:test');
const assert = require('node:assert/strict');
const foods = require('../data/foods.json');
const { servingUnitFor, servingNote } = require('../src/utils/dishPortions.js');
const { formatServingUnit } = require('../src/utils/foodPortions.js');

const named = (nameTh) => foods.find((food) => food.nameTh === nameTh)?.servingUnit;
const SOURCES = new Set(['health-dept', 'delivery', 'food-table', 'dish-type', 'usda', 'egg-size', 'guide', 'estimate']);

test('every food has a unit, a plausible weight and a source', () => {
  for (const { foodId, nameTh, servingUnit: unit } of foods) {
    assert.ok(unit?.unit && unit.unit !== 'กรัม', `${foodId} ${nameTh} has no unit`);
    assert.ok(Number.isInteger(unit.grams) && unit.grams >= 1 && unit.grams <= 700, `${foodId} ${nameTh}: ${unit.grams} g`);
    assert.ok(SOURCES.has(unit.source), `${foodId}: ${unit.source}`);
    assert.ok(servingNote(unit));
  }
});

test('eggs are counted in ฟอง, and hen eggs weigh what their size says', () => {
  for (const name of ['ไข่ไก่, ทั้งฟอง', 'ไข่ไก่, ไข่ขาว', 'ไข่เป็ด, ทั้งฟอง', 'ไข่นกกระทา, ดิบ', 'ไข่เค็ม, ไข่เป็ด']) {
    assert.equal(named(name).unit, 'ฟอง', name);
  }
  const { eggSize, grams, sizes } = named('ไข่ไก่, ทั้งฟอง');
  assert.deepEqual(sizes.map((s) => s.size), ['0', '1', '2', '3', '4', '5', '6']);
  assert.ok(sizes.every((s, i) => i === 0 || s.grams < sizes[i - 1].grams), 'a bigger number is a smaller egg');
  assert.equal(sizes.find((s) => s.size === eggSize).grams, grams);
  assert.equal(named('ไข่ไก่, ไข่ขาว').sizes, undefined);
});

test('foods use the unit people count them in', () => {
  const expected = {
    'กล้วยหอม, สุก': 'ผล', 'แพร์': 'ผล', 'องุ่นแดง, ไร้เมล็ด': 'ผล', 'ขนมครก': 'คู่', 'ข้าวเจ้า, นึ่ง': 'ทัพพี',
    'ปลาทู, นึ่ง': 'ตัว', 'หมู, แฮม': 'แผ่น', 'น้ำผึ้ง': 'ช้อนโต๊ะ', 'น้ำส้มคั้นสด': 'แก้ว', 'สังขยาฟักทอง': 'ชิ้น',
    'นมข้น, หวาน': 'ช้อนโต๊ะ', 'นม, ยูเอชที, รสหวาน': 'กล่อง', 'กล้วยบวชชี': 'ถ้วย', 'ส้มเนื้อวัว': 'ชิ้น',
  };
  for (const [name, unit] of Object.entries(expected)) assert.equal(named(name)?.unit, unit, name);
});

test('the stored unit wins over the name; foods without one are still inferred', () => {
  assert.deepEqual(servingUnitFor({ nameTh: 'กล้วยหอม', servingUnit: { unit: 'หวี', grams: 900, source: 'estimate' } }), { unit: 'หวี', grams: 900, source: 'estimate' });
  assert.equal(servingUnitFor({ nameTh: 'กล้วยหอม' }).unit, 'ผล');
  assert.equal(servingUnitFor({ nameTh: 'กล้วยหอม', servingUnit: { unit: 'ผล' } }).grams, 118);
  assert.equal(formatServingUnit(named('ไข่ไก่, ทั้งฟอง')), '1 ฟอง (เบอร์ 3) ≈ 50 กรัม');
});
