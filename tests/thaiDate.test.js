const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { transformFileSync } = require('@babel/core');

function loadModule(relativePath) {
  const { code } = transformFileSync(path.resolve(__dirname, '..', relativePath), {
    plugins: ['@babel/plugin-transform-modules-commonjs'],
  });
  const exports = {};
  new Function('exports', 'require', code)(exports, require);
  return exports;
}

const { thaiDate, thaiDay, thaiDateLong, thaiDateTime, thaiDateNumeric } = loadModule('src/utils/thaiDate.js');
const { todayKey } = loadModule('src/utils/calculations.js');

test('each format shows the Buddhist year', () => {
  const date = new Date(2026, 11, 27, 9, 5);
  assert.equal(thaiDate(date), 'อา. 27 ธ.ค. 2569');
  assert.equal(thaiDay(date), 'อา. 27 ธ.ค.');
  assert.equal(thaiDateLong(date), 'วันอาทิตย์ที่ 27 ธันวาคม 2569');
  assert.equal(thaiDateTime(date), '27 ธ.ค. 2569 09:05');
  assert.equal(thaiDateNumeric(date), '27/12/2569');
});

test('the year changes at local midnight on 1 January', () => {
  const last = new Date(2026, 11, 31, 23, 59, 59, 999);
  const first = new Date(2027, 0, 1);
  assert.equal(thaiDate(last), 'พฤ. 31 ธ.ค. 2569');
  assert.equal(thaiDate(first), 'ศ. 1 ม.ค. 2570');
  assert.equal(thaiDateTime(last), '31 ธ.ค. 2569 23:59');
  assert.equal(thaiDateTime(first), '1 ม.ค. 2570 00:00');
  assert.equal(thaiDateNumeric(first), '01/01/2570');
});

test('short weekdays are abbreviated the same on every device', () => {
  const week = Array.from({ length: 7 }, (_, i) => thaiDay(new Date(2026, 11, 20 + i)).split(' ')[0]);
  assert.deepEqual(week, ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']);
});

// Node has the full Thai locale, so it checks the hand-written names for us.
// Short weekdays are left out: ICU versions disagree on them.
test('months, long weekdays and years match the Thai locale', () => {
  const short = { day: 'numeric', month: 'short', year: 'numeric' };
  const long = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
  for (let day = 1; day <= 366; day += 1) {
    const date = new Date(2028, 0, day);
    assert.equal(thaiDate(date).replace(/^\S+ /, ''), date.toLocaleDateString('th-TH', short));
    assert.equal(thaiDateLong(date), date.toLocaleDateString('th-TH', long));
  }
});

test('ISO text works, a bad date is a dash, and the input is not changed', () => {
  const date = new Date(2026, 11, 31, 22, 30);
  assert.equal(thaiDateTime(date.toISOString()), '31 ธ.ค. 2569 22:30');
  assert.equal(thaiDate(undefined), '-');
  assert.equal(thaiDateNumeric('nope'), '-');
  thaiDate(date);
  assert.equal(todayKey(date), '2026-12-31');
});

test('no screen takes a year from the device locale', () => {
  const root = path.resolve(__dirname, '../src');
  const offenders = fs.readdirSync(root, { recursive: true })
    .filter((file) => file.endsWith('.js'))
    .filter((file) => /toLocale(Date|Time)?String\([^)]*year:/.test(fs.readFileSync(path.join(root, file), 'utf8')));
  assert.deepEqual(offenders, []);
});
