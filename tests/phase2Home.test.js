const test = require('node:test');
const assert = require('node:assert/strict');
const { transformFileSync } = require('@babel/core');

const home = {};
const { code } = transformFileSync(require.resolve('../src/utils/homeMeal'), {
  plugins: ['@babel/plugin-transform-modules-commonjs'],
});
new Function('exports', code)(home);

test('Home JSX parses', () => {
  transformFileSync(require.resolve('../src/screens/HomeScreen'), { parserOpts: { plugins: ['jsx'] } });
});

test('midnight follows local calendar and pinned day survives year change', () => {
  const before = new Date(2026, 11, 31, 23, 59, 59, 900);
  assert.equal(home.nextMidnightDelay(before), 100);
  assert.equal(home.calendarOffset(before, new Date(2027, 0, 2)), -2);
});

test('pending and failed queries do not render as ready', () => {
  assert.equal(home.homeLogsState(true, false), 'loading');
  assert.equal(home.homeLogsState(false, true), 'error');
  assert.equal(home.homeLogsState(false, false), 'ready');
});

const day = '2026-12-31';
const rows = [{ id: 'a', kcal: 10 }, { id: 'b', kcal: 10 }];
const batch = () => home.mealBatch(day, 'lunch', rows);
const complete = () => home.copyBatch(batch(), async (entry) => entry);

test('partial copy retries only the remaining item with its original key', async () => {
  const calls = [];
  const add = async (entry, date, key) => {
    calls.push([entry.id, date, key]);
    if (calls.length === 2) throw new Error();
    return entry;
  };
  const partial = await home.copyBatch(batch(), add);
  assert.equal(partial.saved.length, 1);
  assert.equal((await home.copyBatch(partial, add)).saved.length, 2);
  assert.notEqual(calls[0][2], calls[1][2]);
  assert.deepEqual(calls[1], calls[2]);
  assert.equal(calls[2][1], day);
});

test('a failed copy or undo says why', async () => {
  const offline = async () => { throw new Error('ไม่มีอินเทอร์เน็ต'); };
  assert.match((await home.copyBatch(batch(), offline)).message, /0 จาก 2 รายการ · ไม่มีอินเทอร์เน็ต/);
  assert.match((await home.undoBatch(await complete(), () => rows, offline)).message, /ไม่มีอินเทอร์เน็ต/);
});

test('undo never deletes edited, missing or ambiguous records', async () => {
  const original = await complete();
  const calls = [];
  for (const current of [[], [...rows, rows[1]], [rows[0], { ...rows[1], kcal: 15 }]]) {
    const result = await home.undoBatch(original, () => current, (id) => calls.push(id));
    assert.equal(result.tone, 'warning');
  }
  assert.deepEqual(calls, []);
});

test('undo stays on original day and retries only failed deletes', async () => {
  const calls = [];
  const remove = async (id, date) => {
    calls.push([id, date]);
    if (calls.length === 2) throw new Error();
  };
  const partial = await home.undoBatch(await complete(), () => rows, remove);
  assert.equal(partial.saved.length, 1);
  assert.equal(await home.undoBatch(partial, () => rows, remove), null);
  assert.deepEqual(calls, [['b', day], ['a', day], ['a', day]]);
});
