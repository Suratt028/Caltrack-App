const test = require('node:test');
const assert = require('node:assert/strict');
const { rankFoodCandidates, rankSearchResults, isConfidentMatch, searchTerms } = require('../server/foodMatching');

const complete = { kcal: 100, protein_g: 5, fat_g: 3, carbAvailable_g: 12 };
const food = (foodId, nameTh, nameEn, extra = {}) => ({ foodId, nameTh, nameEn, foodGroupTh: 'อาหารปรุงสำเร็จ', ...complete, ...extra });

const FOODS = [
  food('1', 'ข้าวมันไก่', 'Rice, chicken'),
  food('2', 'ส้มตำ, ปลาร้า', 'Papaya salad, fermented fish'),
  food('3', 'มันเทศ, เนื้อสีส้ม, ดิบ', 'Sweet potato, orange flesh, raw', { foodGroupTh: 'ราก หัวของพืช และผลิตภัณฑ์' }),
  food('4', 'ส้ม, โชกุน', 'Orange, Shogun', { foodGroupTh: 'ผลไม้และผลิตภัณฑ์' }),
  food('5', 'ก๋วยเตี๋ยวผัดไทย, ใส่ไข่', 'Rice noodles, fried, Thai style'),
  food('6', 'กระชาย', 'Fingerroot', { foodGroupTh: 'เครื่องเทศและเครื่องปรุงรส' }),
  food('7', 'ข้าวเหนียว, ดิบ', 'Rice, glutinous, raw', { foodGroupTh: 'ธัญพืชและผลิตภัณฑ์' }),
  food('8', 'ข้าวเหนียว, นึ่ง', 'Rice, glutinous, steamed', { foodGroupTh: 'ธัญพืชและผลิตภัณฑ์' }),
  food('9', 'ไข่ดาว', 'Egg, fried', { kcal: null }),
];

test('exact name ranks first and is confident', () => {
  const [top] = rankFoodCandidates(FOODS, 'ข้าวมันไก่', 'Chicken rice');
  assert.equal(top.foodId, '1');
  assert.equal(top.matchType, 'exact');
  assert.ok(isConfidentMatch(top));
});

test('a listed variant of the dish is confident', () => {
  const [top] = rankFoodCandidates(FOODS, 'ส้มตำ', 'Papaya salad');
  assert.equal(top.foodId, '2');
  assert.equal(top.matchType, 'variant');
  assert.ok(isConfidentMatch(top));
});

test('short names prefer the real food over incidental word uses', () => {
  // "ส้ม" is also the colour in "เนื้อสีส้ม"; it may appear, but below the fruit and never pre-selected.
  const ranked = rankFoodCandidates(FOODS, 'ส้ม', 'Orange');
  assert.equal(ranked[0].foodId, '4');
  assert.ok(isConfidentMatch(ranked[0]));
  const sweetPotato = ranked.find((f) => f.foodId === '3');
  assert.ok(!sweetPotato || !isConfidentMatch(sweetPotato));
});

test('compound dish words match across Thai word splits', () => {
  const [top] = rankFoodCandidates(FOODS, 'ผัดไทยกุ้งสด', 'Pad thai with shrimp');
  assert.equal(top.foodId, '5');
  assert.equal(top.matchType, 'partial');
  assert.ok(!isConfidentMatch(top), 'partial matches are suggestions only');
  assert.ok(searchTerms('ผัดไทยกุ้งสด').includes('ผัดไทย'));
});

test('whole words only: ชา does not match กระชาย', () => {
  assert.ok(!rankFoodCandidates(FOODS, 'ชาไทย', 'Thai tea').some((f) => f.foodId === '6'));
});

test('cooked staple beats raw, and raw staples are never confident', () => {
  const ranked = rankFoodCandidates(FOODS, 'ข้าวเหนียว', 'Sticky rice');
  assert.equal(ranked[0].foodId, '8');
  const raw = ranked.find((f) => f.foodId === '7');
  assert.ok(raw && !isConfidentMatch(raw));
});

test('rows with incomplete nutrition are never confident', () => {
  const [top] = rankFoodCandidates(FOODS, 'ไข่ดาว', 'Fried egg');
  assert.equal(top.foodId, '9');
  assert.ok(!isConfidentMatch(top));
});

test('no shared dish word means no candidate', () => {
  assert.deepEqual(rankFoodCandidates(FOODS, 'โจ๊กหมู', 'Pork congee'), []);
});

test('the same words in another order are the same dish', () => {
  const core = { kcal: 1, protein_g: 1, fat_g: 1, carbAvailable_g: 1 };
  const foods = [
    { foodId: 'mock', nameTh: 'หมูย่าง, อาหารเจ', ...core },
    { foodId: 'neck', nameTh: 'หมู, คอ, ย่าง', ...core },
    { foodId: 'fried', nameTh: 'หมู, คอ, ทอด', ...core },
  ];
  const [first] = rankFoodCandidates(foods, 'คอหมู, ย่าง', '');
  assert.equal(first.foodId, 'neck');
  assert.equal(first.matchType, 'variant');
});

test('a vegetarian imitation is only pre-selected when asked for', () => {
  const core = { kcal: 1, protein_g: 1, fat_g: 1, carbAvailable_g: 1 };
  const mock = (nameTh) => [{ foodId: 'mock', nameTh, ...core }];
  assert.equal(isConfidentMatch(rankFoodCandidates(mock('หมูย่าง, อาหารเจ'), 'หมูย่าง', '')[0]), false);
  assert.equal(isConfidentMatch(rankFoodCandidates(mock('ไข่เจียว, อาหารเจ'), 'ไข่เจียว', '')[0]), false);
  assert.equal(isConfidentMatch(rankFoodCandidates(mock('หมูย่าง, อาหารเจ'), 'หมูย่าง, อาหารเจ', '')[0]), true);
});

test('a listed dish with an extra detail comes first, but is left for the user to choose', () => {
  const core = { kcal: 1, protein_g: 1, fat_g: 1, carbAvailable_g: 1 };
  const foods = ['แกงเขียวหวาน, หมู', 'แกงเขียวหวาน, ไก่', 'แกงเลียง'].map((nameTh) => ({ foodId: nameTh, nameTh, ...core }));
  const [first] = rankFoodCandidates(foods, 'แกงเขียวหวาน, ไก่, ฟักเขียว', '');
  assert.equal(first.nameTh, 'แกงเขียวหวาน, ไก่');
  assert.equal(isConfidentMatch(first), false);
});

// Rows from data/foods.json: the shorter "อบแห้ง"/"กวน" names used to win over the fresh fruit.
const fruit = (nameTh, kcal, foodGroupTh = 'ผลไม้และผลิตภัณฑ์') => food(nameTh, nameTh, '', { kcal, foodGroupTh });
const FRUIT = [
  fruit('แคนตาลูป, เนื้อเหลือง', 27), fruit('แคนตาลูป, อบแห้ง', 325),
  fruit('สับปะรด, ภูแล', 60), fruit('สับปะรด, กวน', 348), fruit('สับปะรด, ในน้ำเชื่อม, บรรจุกระป๋อง', 67),
  fruit('สตรอว์เบอร์รี่', 30), fruit('สตรอเบอร์รี่, อบแห้ง', 349),
  fruit('มะขาม, ดอง', 53), fruit('เห็ดหอม, แห้ง', 329, 'ผักและผลิตภัณฑ์'),
];
const bestFruit = (name, aliases = []) => rankFoodCandidates(FRUIT, name, '', 5, { aliases })[0];

test('fresh fruit is matched to the fresh row, not a dried or candied one', () => {
  for (const [name, alias, expected] of [
    ['แคนตาลูป, สด', 'แคนตาลูป', 'แคนตาลูป, เนื้อเหลือง'],
    ['สับปะรด, สด', 'สับปะรด', 'สับปะรด, ภูแล'],
    ['สตรอว์เบอร์รี, สด', 'สตรอเบอร์รี่', 'สตรอว์เบอร์รี่'],
  ]) {
    const best = bestFruit(name, [alias]);
    assert.equal(best.nameTh, expected);
    assert.ok(isConfidentMatch(best), name);
  }
});

test('a preserved row is only suggested when the name does not say it is preserved', () => {
  assert.equal(isConfidentMatch(bestFruit('มะขาม')), false);
  assert.equal(isConfidentMatch(bestFruit('เห็ดหอม')), false);
});

test('preserved fruit is still matched when the name asks for it', () => {
  for (const name of ['แคนตาลูปอบแห้ง', 'สับปะรดกวน', 'มะขามดอง', 'สตรอเบอร์รี่อบแห้ง', 'เห็ดหอมแห้ง']) {
    const best = bestFruit(name, [name.replace(/อบแห้ง|กวน|ดอง|แห้ง/, '')]);
    assert.equal(best.nameTh.replace(', ', ''), name);
    assert.ok(isConfidentMatch(best), name);
  }
});

test('typed search lists fresh fruit before preserved fruit', () => {
  assert.equal(rankSearchResults(FRUIT, 'สับปะรด')[0].nameTh, 'สับปะรด, ภูแล');
  assert.equal(rankSearchResults(FRUIT, 'สับปะรดกวน')[0].nameTh, 'สับปะรด, กวน');
});
