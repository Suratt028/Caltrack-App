// Adding a food from the chat: what counts as asking for it, which dish is meant, and the lookup.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { transformFileSync } = require('@babel/core');
const { createChatFoods, MAX_NAMES } = require('../server/chatFoods');

function loadModule(relativePath, stubs = {}) {
  const source = transformFileSync(path.resolve(__dirname, '..', relativePath), { plugins: ['@babel/plugin-transform-modules-commonjs'] }).code;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', source)(mod, mod.exports, (name) => stubs[name] ?? require(name));
  return mod.exports;
}
const portions = loadModule('src/utils/foodPortions.js');
const { amountOfDish, readAddRequest, dishesInTalk, usualServing } = loadModule('src/utils/chatFood.js', { './foodPortions': portions });

test('the add screen files parse', () => {
  for (const file of ['ChatAddFood', 'ChatChoices']) {
    transformFileSync(require.resolve(`../src/components/${file}`), { parserOpts: { plugins: ['jsx'] } });
  }
});

test('asking for a food to be logged is understood, with its amount and meal', () => {
  const bare = { name: '', amount: null, meal: null };
  for (const [text, expected] of [
    ['เพิ่ม', bare], ['เพิ่มเลยครับ', bare], ['บันทึกให้หน่อย', bare], ['เพิ่มอันนี้', bare], ['เพิ่มเมนูนี้ให้หน่อย', bare], ['เพิ่มเมนูนี้ให้หน่อยได้ไหม', bare], ['กินไปแล้ว', bare],
    ['กินไปแล้ว 1 จาน', { ...bare, amount: { quantity: 1, unit: 'จาน' } }],
    ['เพิ่มครึ่งจาน', { ...bare, amount: { quantity: 0.5, unit: 'จาน' } }],
    ['เพิ่มข้าวมันไก่ 2 จาน', { ...bare, name: 'ข้าวมันไก่', amount: { quantity: 2, unit: 'จาน' } }],
    ['ช่วยบันทึก ส้มตำไทย หน่อยค่ะ', { ...bare, name: 'ส้มตำไทย' }],
    ['เมื่อเช้ากินโจ๊กหมูไป 1 ชาม', { name: 'โจ๊กหมู', amount: { quantity: 1, unit: 'ชาม' }, meal: 'breakfast' }],
    ['เพิ่มชาเย็นแก้วเดียวเป็นของว่าง', { name: 'ชาเย็น', amount: { quantity: 1, unit: 'แก้ว' }, meal: 'snack' }],
    ['เพิ่มข้าวผัดหมู 200 ก. มื้อเย็นเมื่อวาน', { name: 'ข้าวผัดหมู', amount: { quantity: 200, unit: 'กรัม' }, meal: 'dinner' }],
    ['เพิ่มเย็นตาโฟ', { ...bare, name: 'เย็นตาโฟ' }],
  ]) assert.deepEqual(readAddRequest(text), expected, text);
});

test('questions and advice are left for the AI', () => {
  for (const text of [
    'กินอะไรดี', 'ข้าวมันไก่ต้ม', 'เพิ่มโปรตีนยังไงดี', 'เพิ่มน้ำหนัก', 'เพิ่มโปรตีนให้หน่อย', 'กินไปแล้ว 1 จาน อ้วนไหม', 'บันทึกวันนี้',
    'วันนี้กินอะไรไป', 'อยากกินส้มตำ', 'กินข้าวมันไก่ได้ไหม', 'โปรตีนวันนี้พอไหม', 'สรุปบันทึก', 'มื้อเย็นกินไก่ย่าง',
  ]) assert.equal(readAddRequest(text), null, text);
});

test('a bare request means the dishes of the last answer', () => {
  const dish = (text) => ({ kind: 'dish', text });
  const answer = { question: 'กินอะไรดี', reply: 'x', options: [{ kind: 'ask', text: 'เน้นโปรตีน' }, dish('ต้มยำกุ้ง'), dish('ส้มตำ')] };
  assert.deepEqual(dishesInTalk([answer, { question: 'สรุป', cards: ['summary'] }]), { dishes: [dish('ต้มยำกุ้ง'), dish('ส้มตำ')], sure: true });
  assert.deepEqual(dishesInTalk([answer, { question: 'ข้าวมันไก่ต้มกี่แคล', reply: 'y' }]), { dishes: [{ text: 'ข้าวมันไก่ต้ม' }], sure: false });
  assert.deepEqual(dishesInTalk([]), { dishes: [], sure: false });
});

test('a dish row that starts with an amount fills it in', () => {
  assert.deepEqual(amountOfDish('2 ฟอง กินกับขนมปัง 1 แผ่น'), { quantity: 2, unit: 'ฟอง' });
  assert.equal(amountOfDish('กินกับขนมปัง 1 แผ่น'), null);
  assert.equal(amountOfDish(undefined), null);
});

test('one serving is worked out from the table row', () => {
  assert.deepEqual(usualServing({ servingUnit: { unit: 'จาน', grams: 291 }, per100g: { kcal: 198 } }), { unit: 'จาน', grams: 291, kcal: 576 });
  assert.deepEqual(usualServing({ per100g: { kcal: 50 } }), { unit: 'กรัม', grams: 100, kcal: 50 });
  assert.equal(usualServing({ per100g: { kcal: null } }).kcal, null);
});

test('the lookup caps the names, drops far matches and marks only sure ones', async () => {
  const asked = [];
  const handler = createChatFoods({
    findFoodCandidates: async (name) => {
      asked.push(name);
      return name === 'ข้าวมันไก่' ? [{ foodId: '1', matchScore: 100 }, { foodId: '2', matchScore: 12 }] : [{ foodId: '3', matchScore: 40 }];
    },
    isConfidentMatch: (food) => food?.matchScore === 100,
  });
  const run = async (name) => {
    const res = { json(body) { this.body = body; } };
    await handler({ query: { name } }, res);
    return res.body.matches;
  };
  assert.deepEqual(await run('ข้าวมันไก่'), [{ name: 'ข้าวมันไก่', confident: true, foods: [{ foodId: '1', matchScore: 100 }] }]);
  assert.equal((await run('อย่างอื่น'))[0].confident, false);
  asked.length = 0;
  await run([...Array.from({ length: 20 }, (_, i) => `x${i}`), { $gt: '' }, ' ']);
  assert.equal(asked.length, MAX_NAMES);
  assert.deepEqual(await run(undefined), []);
});
