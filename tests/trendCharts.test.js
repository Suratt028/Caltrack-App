const test = require('node:test');
const assert = require('node:assert/strict');
const { transformFileSync } = require('@babel/core');

const { code } = transformFileSync(require.resolve('../src/components/charts/chartKit'), {
  plugins: ['@babel/plugin-transform-modules-commonjs'],
});
const kit = {};
new Function('exports', 'require', code)(kit, () => ({}));

test('the kcal axis has 4 to 8 round steps and always fits the day', () => {
  for (let highest = 0; highest <= 20000; highest += 37) {
    const { max, step } = kit.kcalAxis(highest);
    assert.ok(max >= highest, `${highest} fits under ${max}`);
    assert.ok(Number.isInteger(max / step), `${max} is whole steps of ${step}`);
    assert.ok(step % 125 === 0 && max / step >= 4 && max / step <= 8, `${highest}: ${max} / ${step}`);
  }
  assert.deepEqual(kit.kcalAxis(4025), { max: 5000, step: 1000 }); // was 4,500 in steps of 562.5
});
