// The admin food form: what an edit sends, and what it refuses before sending.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EMPTY_FOOD, foodToForm, foodFormError, newFoodBody, changedFoodFields } = require('../src/screens/Admin/foodForm');

// fat_g is not in the table for this food.
const food = { _id: 'x', foodId: '1', nameTh: 'ข้าวผัด', nameEn: 'Fried rice', kcal: 180, protein_g: 0, carbAvailable_g: 25.5, sodium_mg: 300 };

test('the form shows the food as it is, with a missing value left blank', () => {
  assert.deepEqual(foodToForm(food), {
    foodId: '1', nameTh: 'ข้าวผัด', nameEn: 'Fried rice', kcal: '180', protein_g: '0', carbAvailable_g: '25.5', fat_g: '',
  });
});

test('an edit sends only what changed, never a missing value as 0', () => {
  const form = foodToForm(food);
  assert.deepEqual(changedFoodFields(food, form), {});
  assert.deepEqual(changedFoodFields(food, { ...form, kcal: '195.5' }), { kcal: 195.5 });
  // The same number written another way, and spaces around text, are not changes.
  assert.deepEqual(changedFoodFields(food, { ...form, kcal: '180.0', nameTh: ' ข้าวผัด ' }), {});
  assert.deepEqual(changedFoodFields(food, { ...form, fat_g: '0', nameEn: '' }), { fat_g: 0, nameEn: '' });
  assert.deepEqual(changedFoodFields(food, { ...form, foodId: '2' }), {});
});

test('a cleared number is sent as null (not measured), and a real 0 can be cleared too', () => {
  assert.deepEqual(changedFoodFields(food, { ...foodToForm(food), kcal: ' ', protein_g: '' }), { kcal: null, protein_g: null });
});

test('adding and editing refuse the same wrong values', () => {
  const form = foodToForm(food);
  assert.equal(foodFormError(form), '');
  assert.equal(foodFormError({ ...form, kcal: '0' }), '');
  for (const kcal of ['-1', '12 g', '1,5', '1e999', 'NaN']) {
    assert.match(foodFormError({ ...form, kcal }), /ตั้งแต่ 0 ขึ้นไป/, kcal);
  }
  assert.match(foodFormError({ ...form, nameTh: ' ' }), /ชื่อภาษาไทย/);
  assert.match(foodFormError(EMPTY_FOOD), /Food ID/);
});

test('a new food leaves blank numbers out of the request', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(newFoodBody({ ...EMPTY_FOOD, foodId: ' 9 ', nameTh: 'ชา', kcal: '0' }))),
    { foodId: '9', nameTh: 'ชา', nameEn: '', kcal: 0 });
});
