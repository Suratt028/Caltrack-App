const test = require('node:test');
const assert = require('node:assert/strict');
const { transformFileSync } = require('@babel/core');
const { code } = transformFileSync(require.resolve('../src/utils/logScreenActions'), {
  configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-modules-commonjs'],
});
const actions = {};
new Function('exports', code)(actions);

test('EntryEditSheet saves only the changed meal and accepts grouped kcal', async () => {
  const sheet = transformFileSync(require.resolve('../src/components/EntryEditSheet'), {
    configFile: false, babelrc: false,
    plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
  });
  const state = [];
  let cursor;
  let controls;
  const react = {
    useEffect() {},
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [state[index], value => { state[index] = value; }];
    },
    createElement(type, props, ...children) {
      if (typeof type === 'function') return type(props);
      if (props) controls.push(props);
      return children;
    },
  };
  const mocks = {
    react,
    '../theme/colors': { colors: {} },
    '../utils/logScreenActions': actions,
    '../utils/entryEdit': { entryAmount: () => ({ amount: 1 }), isTypedEntry: () => true },
  };
  const exports = {};
  new Function('exports', 'require', sheet.code)(exports, id => mocks[id] || {});
  const patches = [];
  function render() {
    cursor = 0;
    controls = [];
    exports.default({
      editing: { entry: { name: 'test', meal: 'lunch', kcal: 12.5 }, dateKey: '2026-12-30' },
      onSave: patch => patches.push(patch),
    });
  }
  render();
  assert.equal(controls.find(p => p.keyboardType).value, '12.5');
  controls.find(p => p.onChange).onChange('dinner');
  render();
  await controls.find(p => p.loading === false).onPress();
  assert.deepEqual(patches, [{ meal: 'dinner' }]);
  state.length = 0;
  render();
  controls.find(p => p.keyboardType).onChangeText('1,000');
  render();
  await controls.find(p => p.loading === false).onPress();
  assert.deepEqual(patches[1], { kcal: 1000 });
});

test('calories accept grouped thousands and decimal separators', () => {
  for (const [raw, expected] of [['1,000', 1000], ['10,000', 10000], ['1,234.5', 1234.5],
    [' 12,5 ', 12.5], ['0,125', 0.125], ['.5', 0.5], ['0', 0]]) {
    assert.equal(actions.parseLogKcal(raw), expected);
  }
  for (const raw of ['', '1,2,3', '2e3', '0xff', '-1', '12.3.4']) {
    assert.ok(Number.isNaN(actions.parseLogKcal(raw)));
  }
});

test('undo keeps the original date after midnight', async () => {
  let day = '2026-12-24';
  const calls = [];
  const undo = await actions.saveRepeatWithUndo({}, day, async (_, key) => {
    calls.push(key);
    return { id: 'item' };
  }, (id, key = day) => calls.push(id, key));
  day = '2026-12-25';
  await undo();
  assert.deepEqual(calls, ['2026-12-24', 'item', '2026-12-24']);
});

test('manual submission blocks concurrent taps and releases after failure', async () => {
  const pending = { current: false };
  let count = 0;
  let reject;
  const first = actions.runManualSave(pending, () => new Promise((_, fail) => {
    count++;
    reject = fail;
  }));
  await actions.runManualSave(pending, () => count++);
  assert.equal(count, 1);
  reject(new Error('offline'));
  await assert.rejects(first, /offline/);
  await actions.runManualSave(pending, () => count++);
  assert.equal(count, 2);
  assert.equal(pending.current, false);
});
