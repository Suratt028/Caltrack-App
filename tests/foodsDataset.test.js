// Guards data/foods.json, the one food dataset: unique ids, required fields, sane
// values, and that it is exactly what scripts/build-foods.js makes from the sources.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { build } = require('../scripts/build-foods');
const { NUTRIENTS, CORE } = require('../scripts/foods/common');
const { hasCompleteNutrition } = require('../server/foodMatching');

const root = path.join(__dirname, '..');
const text = fs.readFileSync(path.join(root, 'data', 'foods.json'), 'utf8');
const foods = JSON.parse(text);
const thaiTable = JSON.parse(fs.readFileSync(path.join(root, 'data', 'thai-table', 'thai-table.json'), 'utf8'));
const byId = new Map(foods.map((f) => [f.foodId, f]));
const built = build();

const FIELDS = new Set([
  'foodId', 'nameTh', 'nameEn', 'scientificName', 'foodGroupTh', 'foodGroupEn', ...NUTRIENTS,
  'servingUnit', 'servingSize', 'servingGrams', 'density_g_per_ml', 'ediblePortion_pct', 'source', 'sourceRef',
  'estimated', 'valueSources', 'originalValues', 'flags', 'duplicateOf', 'mergedFrom',
]);

test('every foodId is a unique, non-empty string', () => {
  const ids = foods.map((f) => f.foodId);
  assert.ok(ids.every((id) => typeof id === 'string' && id.trim() === id && id));
  assert.equal(new Set(ids).size, ids.length);
});

test('every row has names, a food group and a source, and only known fields', () => {
  for (const f of foods) {
    for (const key of ['nameTh', 'nameEn', 'foodGroupTh', 'foodGroupEn', 'source']) {
      assert.ok(typeof f[key] === 'string' && f[key].trim(), `${f.foodId} has no ${key}`);
    }
    for (const [key, value] of Object.entries(f)) {
      assert.ok(FIELDS.has(key), `${f.foodId}: unknown field ${key}`);
      assert.ok(value !== null && value !== '', `${f.foodId}: empty ${key} (leave the field out)`);
    }
  }
});

test('only rows flagged incomplete lack kcal, protein, fat or carbs, and all of them are original ids', () => {
  const thaiIds = new Set(thaiTable.map((r) => String(r.foodId)));
  for (const f of foods) {
    const incomplete = (f.flags || []).includes('incomplete');
    assert.equal(hasCompleteNutrition(f), !incomplete, f.foodId);
    if (incomplete) assert.ok(thaiIds.has(f.foodId), `${f.foodId} is new and incomplete`);
  }
});

test('nutrients are possible per 100 g', () => {
  for (const f of foods) {
    for (const key of NUTRIENTS) {
      if (!(key in f)) continue;
      assert.ok(Number.isFinite(f[key]) && f[key] >= 0, `${f.foodId} ${key} = ${f[key]}`);
      if (key.endsWith('_g')) assert.ok(f[key] <= 100, `${f.foodId} ${key} = ${f[key]}`);
    }
    if ('sugar_g' in f && 'carbAvailable_g' in f) assert.ok(f.sugar_g <= f.carbAvailable_g + 0.5, `${f.foodId} sugar > carbs`);
    for (const key of f.estimated || []) assert.ok(key in f, `${f.foodId}: estimated ${key} has no value`);
  }
});

test('every foodId of the original table is kept, so saved logs still resolve', () => {
  assert.deepEqual(thaiTable.map((r) => String(r.foodId)).filter((id) => !byId.has(id)), []);
});

test('duplicateOf and mergedFrom point at the right rows', () => {
  for (const f of foods) {
    if (f.duplicateOf) assert.ok(byId.has(f.duplicateOf) && !byId.get(f.duplicateOf).duplicateOf, f.foodId);
    for (const id of f.mergedFrom || []) assert.ok(!byId.has(id), `${id} is merged into ${f.foodId} but still has a row`);
  }
});

test('every source row is in the output or listed with a reason', () => {
  const { thaiTable: table, extras, rawInmu } = built.inputs;
  const input = table.length + Object.keys(rawInmu.foods).length + extras.reduce((n, e) => n + e.foods.length, 0);
  assert.equal(input - built.rowLog.length + built.calculated.length, foods.length);
  assert.ok(built.rowLog.every((r) => r.reason && (r.outcome === 'dropped' || r.into)));
});

test('records that only share kcal, protein and fat are not mixed (rice noodles vs longan)', () => {
  assert.ok(!Object.values(byId.get('1005').valueSources || {}).includes('INMU:E92'));
});

test('data/foods.json is up to date with its sources (run node scripts/build-foods.js)', () => {
  const expected = `[\n${built.rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`;
  assert.ok(text.replace(/\r\n/g, '\n') === expected, 'data/foods.json is out of date');
});
