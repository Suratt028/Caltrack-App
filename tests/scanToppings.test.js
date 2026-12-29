// The egg on a rice dish becomes its own item in a photo scan. The AI's answers here are made up or copied from the logs.
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { splitEgg, readMealText } = require('../src/utils/mealText');
const { splitScanToppings } = require('../server/scanToppings');
const { startApiServer } = require('./helpers/apiServer');

const dataset = require('../data/foods.json');
const table = Array.isArray(dataset) ? dataset : dataset.foods;
const row = (nameTh) => table.find((food) => food.nameTh === nameTh);
const findEgg = async (name) => row(name);
const nutrition = { kcal: 560, protein: 30, carbs: 62, fat: 21, fiber: 2.5, sugar: 4, sodium: 1100, calcium: 60, iron: 3, vitaminC: 8 };
// As the live scan answered on 30 December 2026.
const answer = (fields = {}) => ({
  name_th: 'ข้าวราดผัดกะเพราไก่สับ, ไข่ดาว', name_en: 'Rice with Stir-fried Minced Chicken with Holy Basil and Fried Egg',
  aliases: ['ข้าวกะเพราไก่ไข่ดาว', 'กะเพราไก่ไข่ดาว'], box_2d: [1, 2, 3, 4], cooking_method: 'ผัด', confidence: 0.95,
  estimated_grams: { min: 320, likely: 380, max: 450 }, estimated_nutrition: nutrition, ...fields,
});
const names = (items) => items.map((item) => item.name_th);
const sum = (items, read) => Math.round(items.reduce((total, item) => total + read(item), 0) * 10) / 10;

test('the live answer becomes the dish and the egg, and together they are what the AI saw', async () => {
  const items = await splitScanToppings([answer()], findEgg);
  assert.deepEqual(names(items), ['ข้าวราดผัดกะเพราไก่สับ', 'ไข่ดาว']);
  const [dish, egg] = items;
  assert.deepEqual([egg.estimated_grams.likely, dish.estimated_grams.likely], [46, 334]);
  for (const key of ['min', 'likely', 'max']) assert.equal(sum(items, (item) => item.estimated_grams[key]), answer().estimated_grams[key]);
  for (const key of Object.keys(nutrition)) {
    assert.equal(sum(items, (item) => item.estimated_nutrition[key]), nutrition[key], key);
    assert.ok(items.every((item) => item.estimated_nutrition[key] >= 0), key);
  }
  assert.equal(egg.estimated_nutrition.kcal, 121.9); // 46 g at 265 kcal per 100 g
  assert.deepEqual([dish.name_en, dish.aliases, dish.box_2d], ['Rice with Stir-fried Minced Chicken with Holy Basil', ['ข้าวกะเพราไก่', 'กะเพราไก่'], [1, 2, 3, 4]]);
  assert.deepEqual([egg.box_2d, egg.confidence], [undefined, 0.95]);
});

test('an omelette, and more than one egg', async () => {
  const omelette = await splitScanToppings([answer({ name_th: 'ข้าวราดผัดกะเพราหมู, ไข่เจียว' })], findEgg);
  assert.deepEqual([names(omelette), omelette[1].estimated_grams.likely], [['ข้าวราดผัดกะเพราหมู', 'ไข่เจียว'], 61]);
  for (const name of ['ข้าวราดผัดกะเพราไก่, ไข่ดาว 2 ฟอง', 'ข้าวราดผัดกะเพราไก่ (ไข่ดาวสองฟอง)']) {
    const items = await splitScanToppings([answer({ name_th: name })], findEgg);
    assert.deepEqual([names(items), items.map((item) => item.estimated_grams.likely)], [['ข้าวราดผัดกะเพราไก่', 'ไข่ดาว'], [288, 92]], name);
  }
});

test('nothing is split when the egg is listed already, is the dish itself, or is not there', async () => {
  const listed = [answer(), answer({ name_th: 'ไข่ดาว', estimated_grams: { min: 40, likely: 50, max: 60 } })];
  assert.equal(await splitScanToppings(listed, findEgg), listed);
  for (const name of [
    'ข้าวไข่ดาว', 'ข้าว, ไข่ดาว', 'ข้าวราดไข่เจียว', 'ข้าวราดไข่เจียวหมูสับ', 'ข้าวราดยำไข่ดาว', 'ข้าวราดยำมะเขือยาวกับไข่ดาว', 'ข้าวหน้าไข่ข้น',
    'ข้าวราดผัดกะเพราไก่', 'ก๋วยเตี๋ยวผัดไทย, ใส่ไข่', 'Rice with basil chicken and fried egg', 'ต้มยำ, กุ้ง',
  ]) {
    const item = answer({ name_th: name });
    assert.deepEqual(await splitScanToppings([item], findEgg), [item], name);
    assert.equal(splitEgg(name), null, name);
  }
  for (const { nameTh } of table) assert.equal(splitEgg(nameTh), null, `${nameTh} is a food of its own`);
});

test('a plate too small, or an estimate too low, to hold the egg stays whole', async () => {
  const whole = async (fields, find = findEgg) => assert.equal((await splitScanToppings([answer(fields)], find)).length, 1);
  await whole({ estimated_grams: { min: 100, likely: 145, max: 180 } });
  assert.equal((await splitScanToppings([answer({ estimated_grams: { min: 30, likely: 146, max: 180 } })], findEgg)).length, 2);
  await whole({ estimated_nutrition: { ...nutrition, kcal: 100 } });
  // No row, or a row without a weight: the egg's share is not known.
  await whole({}, async () => undefined);
  await whole({}, async () => ({ nameTh: 'ไข่ดาว', kcal: 265 }));
});

test('gaps in the estimate stay gaps, and nothing goes below zero', async () => {
  const [dish, egg] = await splitScanToppings([answer({
    estimated_grams: { min: 20, likely: '380' }, estimated_nutrition: { kcal: 560, protein: 3, carbs: null, fiber: 5, sodium: '' },
  })], findEgg);
  assert.deepEqual([dish.estimated_grams.min, egg.estimated_grams.min], [0, 20]);
  assert.deepEqual([dish.estimated_nutrition.protein, egg.estimated_nutrition.protein], [0, 3]);
  assert.ok(!('carbs' in egg.estimated_nutrition) && dish.estimated_nutrition.carbs === null);
  assert.ok(!('sodium' in egg.estimated_nutrition));
  // The table has no fibre for a fried egg: divided by weight.
  assert.equal(egg.estimated_nutrition.fiber, 0.6);
});

test('typed text still splits the same way', () => {
  const typed = (text) => readMealText(text).map(({ name }) => name);
  assert.deepEqual(typed('ข้าวกะเพราไก่ไข่ดาว 1 จาน'), ['ข้าวกะเพราไก่', 'ไข่ดาว']);
  assert.deepEqual(typed('ข้าวราดยำไข่ดาว'), ['ข้าวราดยำไข่ดาว']);
});

describe('POST /api/ai/scan', () => {
  let api;
  let token;
  let items;
  const realFetch = globalThis.fetch;
  before(async () => {
    api = await startApiServer({ env: { GEMINI_API_KEY: 'test-key' } });
    globalThis.fetch = async (url, options) => (String(url).startsWith('https://generativelanguage.googleapis.com/')
      ? new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ reference_object: '', items }) }] } }] }))
      : realFetch(url, options));
    const { body } = await api.request('POST', '/api/auth/register', { body: { email: 'egg@caltrack.test', password: 'secret123' } });
    token = body.user.token;
    await api.setAge(body.user.id);
    await api.model('Food').insertMany(['ข้าวราดผัดกะเพราไก่', 'ไข่ดาว', 'ไข่เจียว'].map(row));
  });
  after(async () => {
    globalThis.fetch = realFetch;
    await api?.stop();
  });
  const scan = () => api.request('POST', '/api/ai/scan', { token, body: { imageBase64: 'aGVsbG8=', mimeType: 'image/jpeg' } });

  test('both parts are matched and shown, and the scan log keeps both', async () => {
    items = [answer()];
    const { status, body } = await scan();
    assert.equal(status, 200);
    const [dish, egg] = body.result.items;
    assert.deepEqual([dish.name_th, dish.candidates[0].nameTh], ['ข้าวราดผัดกะเพราไก่สับ', 'ข้าวราดผัดกะเพราไก่']);
    assert.deepEqual([egg.name_th, egg.candidates[0].nameTh, egg.candidates[0].confident], ['ไข่ดาว', 'ไข่ดาว', true]);
    assert.deepEqual([egg.box_2d, egg.estimated_grams], [null, { min: 46, likely: 46, max: 46 }]);
    let log;
    for (let i = 0; !log && i < 100; i += 1) {
      log = await api.model('ScanLog').findById(body.scanLogId).lean();
      if (!log) await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.deepEqual(log.items.map((item) => [item.name_th, item.dbNameTh]), [['ข้าวราดผัดกะเพราไก่สับ', 'ข้าวราดผัดกะเพราไก่'], ['ไข่ดาว', 'ไข่ดาว']]);
  });

  test('a dish without an egg comes back as before', async () => {
    items = [answer({ name_th: 'ข้าวราดผัดกะเพราไก่' })];
    const { body } = await scan();
    assert.equal(body.result.items.length, 1);
    assert.deepEqual(body.result.items[0].estimated_nutrition, nutrition);
    assert.equal(body.result.items[0].estimated_grams.likely, 380);
  });
});
