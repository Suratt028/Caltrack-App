const test = require('node:test');
const assert = require('node:assert/strict');
const { transformFileSync } = require('@babel/core');
const { QueryClient } = require('@tanstack/react-query');

function load(file, mocks = {}) {
  const { code } = transformFileSync('src/data/' + file + '.js', {
    plugins: ['@babel/plugin-transform-modules-commonjs'],
  });
  const result = {};
  new Function('exports', 'require', code)(result, key => mocks[key] ?? require(key));
  return result;
}
const { createFoodLogWriter } = load('foodLogWrites');
const today = () => '2026-01-01';
const food = { name: 'Rice', meal: 'lunch', kcal: 130 };

test('double tap shares a write, confirmed next serving gets a different ID', async () => {
  const add = createFoodLogWriter((entry, day, id) => id, today);
  const first = add(food);
  assert.equal(first, add({ ...food }));
  assert.notEqual(await first, await add(food));
});

test('lost response and refetch before retry do not duplicate the server row', async () => {
  const cache = new QueryClient();
  const writes = [];
  const ops = load('userDataQueries', {
    '@react-native-async-storage/async-storage': {},
    '../utils/calculations': { todayKey: today },
    './userDataTransforms': { isRemoteUser: () => true },
    '../services/atlasService': { saveLog: async (_, log) => {
      writes.push(log);
      if (writes.length === 1) throw new Error('offline');
      return { _id: 'row', entry: writes[0].entry };
    } },
  });
  const add = createFoodLogWriter((...args) => ops.addFoodLog(cache, { id: 'user' }, ...args), today);
  await assert.rejects(add(food), /offline/);
  const key = ops.userDataKeys.logs('user');
  cache.setQueryData(key, { [today()]: [{ ...food, id: 'row' }] });
  await add({ ...food, time: 'different' });
  assert.equal(writes[0].clientId, writes[1].clientId);
  assert.equal(cache.getQueryData(key)[today()].length, 1);
});

test('same food on different days, batches and quantities stays distinct', async () => {
  const add = createFoodLogWriter((entry, day, id) => id, today);
  const ids = await Promise.all([add(food), add(food, '2025-12-31'),
    add(food, today(), 'copy'), add({ ...food, kcal: 140 })]);
  assert.equal(new Set(ids).size, 4);
});
