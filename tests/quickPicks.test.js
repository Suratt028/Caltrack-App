const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { transformFileSync } = require('@babel/core');

function loadEsModule(relativePath) {
  const source = transformFileSync(path.resolve(__dirname, '..', relativePath), {
    plugins: ['@babel/plugin-transform-modules-commonjs'],
  }).code;
  const mod = { exports: {} };
  new Function('module', 'exports', source)(mod, mod.exports);
  return mod.exports;
}

const { recentFoods, repeatEntry, POPULAR_FOODS } = loadEsModule('src/utils/quickPicks.js');
const { summarizeScanItems } = loadEsModule('src/utils/trialScan.js');

test('recent foods keep the latest entry of each name, newest first', () => {
  const logs = {
    '2026-11-12': [
      { name: 'ผัดไทย', time: '2026-11-12T05:00:00Z', kcal: 400 },
      { name: 'ข้าวมันไก่', time: '2026-11-12T12:00:00Z' },
    ],
    '2026-11-13': [
      { name: 'ผัดไทย', time: '2026-11-13T05:00:00Z', kcal: 600 },
      { name: '  ' },
    ],
  };
  assert.deepEqual(recentFoods(logs).map(({ name, kcal }) => [name, kcal]), [['ผัดไทย', 600], ['ข้าวมันไก่', undefined]]);
  assert.equal(recentFoods(logs, 1).length, 1);
});

test('repeating copies the food and amount, not the old id, day, time or scan details', () => {
  const old = {
    id: 'a'.repeat(24), date: '2026-11-12', time: '2026-11-12T05:00:00Z', meal: 'lunch', source: 'gemini_vision',
    name: 'ผัดไทย', kcal: 600, protein: 24, carbs: 80, fat: 0, servings: 1.5, unit: 'จาน', grams: 375, foodId: 'F1',
    scanId: 's1', items: [{ name: 'ผัดไทย' }], aiPredictions: [{}], macros: { protein: 24 },
  };
  assert.deepEqual(repeatEntry(old, 'dinner'), {
    name: 'ผัดไทย', kcal: 600, protein: 24, carbs: 80, fat: 0, servings: 1.5, unit: 'จาน', grams: 375, foodId: 'F1',
    meal: 'dinner', source: 'repeat',
  });
});

test('no logs means no recent foods, so the screen falls back to popular foods', () => {
  assert.deepEqual(recentFoods({}), []);
  assert.deepEqual(recentFoods(undefined), []);
  assert.ok(POPULAR_FOODS.length >= 6);
});

test('trial summary prefers the confident database match over the AI estimate', () => {
  const { rows, total } = summarizeScanItems([
    {
      name_th: 'ข้าวมันไก่',
      estimated_grams: { likely: 300 },
      estimated_nutrition: { kcal: 999, protein: 1, carbs: 1, fat: 1 },
      candidates: [{
        nameTh: 'ข้าวมันไก่ต้ม',
        confident: true,
        per100g: { kcal: 200, protein_g: 10, carbAvailable_g: 25, fat_g: 7 },
      }],
    },
    {
      name_th: 'น้ำซุป',
      estimated_grams: { likely: 150 },
      estimated_nutrition: { kcal: 30, protein: 2, carbs: 1, fat: 1 },
      candidates: [{ nameTh: 'ซุปอื่น', confident: false, per100g: { kcal: 500 } }],
    },
  ]);
  assert.deepEqual(rows.map((row) => [row.name, row.kcal, row.fromDatabase]), [
    ['ข้าวมันไก่ต้ม', 600, true],
    ['น้ำซุป', 30, false],
  ]);
  assert.deepEqual(total, { kcal: 630, protein: 32, carbs: 76, fat: 22 });
});
