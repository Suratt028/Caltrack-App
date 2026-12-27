// Rules that split a typed sentence into foods, amounts, meals and days.
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  amountGrams, amountText, groupMealItems, isSingleFoodName, readMealText, resolveDay,
} = require('../src/utils/mealText');

const TODAY = '2026-12-27'; // a Sunday
const brief = (text) => readMealText(text).map(({ name, amount, day, meal }) => [name, amountText(amount), day, meal]);

test('a sentence with several foods gives each its own amount, one day and one meal', () => {
  assert.deepEqual(brief('เมื่อวานเย็น ข้าวกะเพราไก่ไข่ดาว 1 จาน กับชาเย็น'), [
    ['ข้าวกะเพราไก่', '1 จาน', 'เมื่อวาน', 'dinner'],
    ['ไข่ดาว', '1', 'เมื่อวาน', 'dinner'],
    ['ชาเย็น', '', 'เมื่อวาน', 'dinner'], // no amount was said, so none is made up
  ]);
  assert.deepEqual(brief('2 จาน ข้าวมันไก่, 3 แก้ว ชาเย็น'), [['ข้าวมันไก่', '2 จาน', '', null], ['ชาเย็น', '3 แก้ว', '', null]]);
  assert.deepEqual(brief('กะเพราหมูกรอบไข่ดาว').map(([name]) => name), ['กะเพราหมูกรอบ', 'ไข่ดาว']);
  assert.deepEqual(brief('ข้าวมันไก่ 1 จาน ชาเย็น 2 แก้ว').map(([name]) => name), ['ข้าวมันไก่', 'ชาเย็น']);
});

test('one sentence can cover several meals and days', () => {
  const items = readMealText('เมื่อวานเย็นกินผัดไทยสองจาน วันนี้ ตอนเช้า โจ๊กหมู ตอนเที่ยง ข้าวมันไก่');
  assert.deepEqual(items.map(({ name, meal }) => [name, meal]), [['ผัดไทย', 'dinner'], ['โจ๊กหมู', 'breakfast'], ['ข้าวมันไก่', 'lunch']]);
  const groups = groupMealItems(items, TODAY);
  assert.deepEqual(groups.map(({ dateKey, meal, items: foods }) => [dateKey, meal, foods.length]), [
    ['2026-12-26', 'dinner', 1], [TODAY, 'breakfast', 1], [TODAY, 'lunch', 1],
  ]);
  // Yesterday's dinner must not make today's food a dinner too.
  assert.equal(readMealText('เมื่อวานเย็น ผัดไทย วันนี้ โจ๊กหมู')[1].meal, null);
  assert.equal(readMealText('วันก่อนกินต้มยำกุ้ง วันนี้ ตอนเที่ยง ข้าวผัดกุ้ง')[0].meal, null);
  assert.equal(readMealText('ข้าวมันไก่ ตอนเที่ยง')[0].meal, 'lunch');
  // The day may come after the food.
  assert.equal(readMealText('ข้าวมันไก่ เมื่อวาน')[0].day, 'เมื่อวาน');
});

test('words inside dish names are not taken for meals, units or separators', () => {
  for (const name of ['ชาเย็น', 'ชา เย็น', 'เย็นตาโฟ', 'ข้าวไข่เจียว', 'ข้าวราดยำไข่ดาว', 'ก๋วยเตี๋ยวลูกชิ้น', 'หมูสามชั้น', 'ขนมถ้วย', 'กล้วย']) {
    assert.deepEqual(brief(name), [[name, '', '', null]], name);
    assert.ok(isSingleFoodName(name), name);
  }
  assert.deepEqual(brief('มาม่า 1 ซอง'), [['มาม่า', '1 ซอง', '', null]]);
  assert.deepEqual(brief('เมื่อวาน เย็นตาโฟ 1 ชาม'), [['เย็นตาโฟ', '1 ชาม', 'เมื่อวาน', null]]);
  for (const text of ['ข้าวมันไก่ 1 จาน', 'เมื่อวาน ข้าวมันไก่', 'ข้าวมันไก่กับชาเย็น']) assert.ok(!isSingleFoodName(text), text);
});

test('amounts: Thai digits, words, halves, fractions; a price is not an amount', () => {
  const amount = (text) => amountText(readMealText(text)[0].amount);
  assert.equal(amount('หมูปิ้ง ๓ ไม้'), '3 ไม้');
  assert.equal(amount('ผัดไทย สองจานครึ่ง'), '2.5 จาน');
  assert.equal(amount('ข้าวผัด 1/2 จาน'), '0.5 จาน');
  assert.equal(amount('ข้าวผัดครึ่งจาน'), '0.5 จาน');
  assert.equal(amount('ชาเย็นแก้วเดียว'), '1 แก้ว');
  assert.equal(amount('อกไก่ 1,000 กรัม'), '1000 กรัม');
  assert.equal(amount('ชาเย็น 2'), '2');
  assert.deepEqual(brief('เมื่อวาน ค่ากาแฟ 65'), [['กาแฟ', '', 'เมื่อวาน', null]]);
  assert.deepEqual(brief('ข้าวมันไก่ 50 บาท'), [['ข้าวมันไก่', '', '', null]]);
  assert.equal(amount('ข้าวมันไก่ 999 จาน'), '');
  assert.equal(amount('ข้าวมันไก่ 0 จาน'), '');
});

test('days are counted from the phone, across months and years', () => {
  const key = (phrase, today = TODAY) => resolveDay(phrase, today).dateKey;
  assert.equal(key('เมื่อวาน', '2027-01-01'), '2026-12-31');
  assert.equal(key('เมื่อวานซืน', '2027-01-01'), '2026-12-30');
  assert.equal(key('เมื่อวาน', '2028-03-01'), '2028-02-29');
  assert.equal(key('3 วันก่อน', '2027-01-02'), '2026-12-30');
  assert.equal(key('31 ธ.ค.', '2027-01-02'), '2026-12-31');
  assert.equal(key('25 ธันวาคม 2569'), '2026-12-25');
  assert.equal(key('25/12/2569'), '2026-12-25');
  assert.equal(key('25/12/2026'), '2026-12-25');
  assert.equal(key('วันจันทร์'), '2026-12-21');
  assert.equal(key('วันอาทิตย์'), TODAY);
  assert.equal(key('วันอาทิตย์ที่แล้ว'), '2026-12-20');
  // The AI sometimes gives the time as the day.
  for (const phrase of ['', 'เช้านี้', 'เที่ยงๆ', 'ตอนเย็น']) {
    assert.deepEqual(resolveDay(phrase, TODAY), { dateKey: TODAY, status: 'unsaid' }, phrase);
  }
});

test('future and unclear days have no date, so the user has to pick one', () => {
  for (const phrase of ['พรุ่งนี้', 'วันศุกร์หน้า', '1 ม.ค. 2570']) {
    assert.deepEqual(resolveDay(phrase, TODAY), { dateKey: null, status: 'future' }, phrase);
  }
  for (const phrase of ['วันก่อน', 'หลายวันก่อน', 'อาทิตย์ที่แล้ว', '30 ก.พ.', '28 ธ.ค.', 'วันที่ 31', '31/02/2569']) {
    assert.deepEqual(resolveDay(phrase, TODAY), { dateKey: null, status: 'unclear' }, phrase);
  }
});

test('grams are filled in only when the text and the food table agree on the unit', () => {
  const plate = { unit: 'จาน', grams: 270 };
  assert.equal(amountGrams({ quantity: 2, unit: 'จาน' }, plate), 540);
  assert.equal(amountGrams({ quantity: 1, unit: '' }, plate), 270);
  assert.equal(amountGrams({ quantity: 150, unit: 'กรัม' }, null), 150);
  assert.equal(amountGrams({ quantity: 2, unit: 'ใบ' }, { unit: 'ฟอง', grams: 46 }), 92);
  assert.equal(amountGrams({ quantity: 250, unit: 'มิลลิลิตร' }, { unit: 'แก้ว', grams: 591 }), 250);
  assert.equal(amountGrams({ quantity: 250, unit: 'มิลลิลิตร' }, { unit: 'ช้อนโต๊ะ', grams: 14 }), null);
  assert.equal(amountGrams({ quantity: 1, unit: 'กล่อง' }, plate), null);
  assert.equal(amountGrams({ quantity: 1, unit: 'จาน' }, null), null);
  assert.equal(amountGrams({ quantity: 50, unit: 'จาน' }, plate), null); // over the 5 kg cap
  assert.equal(amountGrams(null, plate), null);
});

test('odd input never throws', () => {
  for (const text of ['', '   ', '1 จาน', '65', 'กับ', '🍜🍜', '))((', 'a'.repeat(5000), '1/0 จาน ข้าว', null, undefined]) {
    assert.ok(Array.isArray(readMealText(text)));
  }
});
