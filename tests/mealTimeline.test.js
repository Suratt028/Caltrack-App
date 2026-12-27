const { test } = require('node:test');
const assert = require('node:assert/strict');
const { panStart } = require('../src/utils/mealTimeline');

test('drag follows pointer, scales with zoom and stops at day edges', () => {
  assert.equal(panStart(600, 120, 150, 600), 570);
  assert.equal(panStart(600, 60, -150, 600), 615);
  assert.equal(panStart(10, 60, 600, 600), 0);
  assert.equal(panStart(1380, 60, -600, 600), 1380);
  assert.equal(panStart(0, 1440, -200, 600), 0);
});
const { wheelWindow } = require('../src/utils/mealTimeline');

test('wheel keeps the time under the cursor fixed and clamps at limits', () => {
  assert.deepEqual(wheelWindow(0, 1440, 0.75, -120), { start: 540, span: 720 });
  assert.deepEqual(wheelWindow(540, 720, 0.75, 120), { start: 0, span: 1440 });
  assert.deepEqual(wheelWindow(1410, 30, 1, -120), { start: 1410, span: 30 });
});
const { timeline, inWindow, windowStart } = require('../src/utils/mealTimeline');

const meal = (id, clock, kcal) => ({ id, time: '2026-12-27T' + clock, kcal });

test('each log stays at its own local time, including two in one minute', () => {
  const rows = timeline([meal('c', '14:52:37', 60), meal('a', '07:31:00', 200), meal('b', '14:52:03', 260)]);
  assert.deepEqual(rows.map(r => [r.id, r.minute, r.total]), [
    ['a', 451, 200], ['b', 892, 460], ['c', 892, 520],
  ]);
  assert.deepEqual(inWindow(rows, 892, 922).map(r => r.total), [460, 520]);
});

test('untimed logs count toward daily totals without inventing a time', () => {
  const rows = timeline([{ kcal: 40 }, { kcal: 30, time: 'invalid' }, meal('a', '00:00:00', 50)]);
  assert.equal(rows.at(-1).total, 120);
  assert.deepEqual(inWindow(rows, 0, 1440).map(r => r.minute), [0]);
});

test('zoom respects day boundaries and full day reset', () => {
  assert.equal(windowStart(2, 30), 0);
  assert.equal(windowStart(1439, 30), 1410);
  assert.equal(windowStart(892, 60), 862);
  assert.equal(windowStart(892, 1440), 0);
});

test('zoom keeps the full entry for detail lookup', () => {
  const entry = { ...meal('a', '23:59:00', 80), scanId: 'test', items: [{ grams: 55 }] };
  assert.equal(inWindow(timeline([entry]), 1410, 1440)[0].entry, entry);
  assert.deepEqual(inWindow(timeline([entry]), 0, 30), []);
});

test('an older entry with only "HH:mm" keeps its place on the graph', () => {
  const rows = timeline([meal('b', '18:00:00', 100), { id: 'a', time: '16:05', kcal: 50 }, { id: 'c', kcal: 5 }]);
  assert.deepEqual(rows.map(r => [r.id, r.minute, r.total]), [['a', 965, 50], ['b', 1080, 150], ['c', null, 155]]);
});
