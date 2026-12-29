// Deleting a logged food from Home: the question, its three answers and every way to reach it.
// Runs the real HomeScreen, MealEntryCard, EntryEditSheet and RemoveEntryCard on a tiny renderer.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { transformFileSync } = require('@babel/core');

const SRC = path.resolve(__dirname, '../src');
const REAL = ['MealEntryCard', 'EntryEditSheet', 'RemoveEntryCard', 'MealChips'];

// ---- Just enough React: function components with hooks, and a tree of host elements ----

function createRenderer() {
  let instances = new Map();
  let current;
  const slot = (make) => {
    const i = current.index++;
    current.slots[i] ??= make();
    return current.slots[i];
  };
  const same = (a, b) => a && b && a.length === b.length && a.every((item, i) => Object.is(item, b[i]));
  const memo = (make, deps) => {
    const s = slot(() => ({}));
    if (!('value' in s) || !same(s.deps, deps)) Object.assign(s, { value: make(), deps });
    return s.value;
  };
  let effects = [];
  const useEffect = (run, deps) => {
    const s = slot(() => ({}));
    if (s.ran && same(s.deps, deps)) return;
    Object.assign(s, { ran: true, deps });
    effects.push(run);
  };
  const React = {
    Fragment: 'Fragment',
    createElement: (type, props, ...children) => ({ type, props: { ...props, ...(children.length && { children }) } }),
    useState(initial) {
      const s = slot(() => ({ value: typeof initial === 'function' ? initial() : initial }));
      s.set ??= (next) => { s.value = typeof next === 'function' ? next(s.value) : next; };
      return [s.value, s.set];
    },
    useRef: (value) => slot(() => ({ current: value })),
    useMemo: memo,
    useCallback: (fn, deps) => memo(() => fn, deps),
    useEffect,
    useLayoutEffect: useEffect,
  };
  function expand(node, key, seen, out) {
    if (Array.isArray(node)) return node.forEach((child, i) => expand(child, `${key}/${child?.props?.key ?? i}`, seen, out));
    if (node === null || typeof node !== 'object') {
      if (typeof node === 'string' || typeof node === 'number') out.push({ text: String(node) });
      return undefined;
    }
    if (typeof node.type === 'function') {
      const id = `${key}<${node.type.name}>`;
      const instance = instances.get(id) || { slots: [] };
      seen.set(id, instance);
      Object.assign(instance, { index: 0 });
      current = instance;
      return expand(node.type(node.props), id, seen, out);
    }
    out.push(node);
    return expand(node.props.children, key, seen, out);
  }
  return {
    React,
    render(element) {
      const seen = new Map();
      const out = [];
      effects = [];
      expand(element, '', seen, out);
      instances = seen; // anything not rendered this time loses its state
      effects.forEach((run) => run());
      return out;
    },
  };
}

// Home waits for midnight; that must not keep the test process running.
const quietTimeout = (run, ms) => setTimeout(run, ms).unref();

function createLoader(stubs) {
  const loaded = new Map();
  const blank = new Proxy({}, { get: (_, name) => (name === '__esModule' ? false : String(name)) });
  return function load(file) {
    if (loaded.has(file)) return loaded.get(file);
    const { code } = transformFileSync(file, {
      configFile: false, babelrc: false,
      plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
    });
    const exports = {};
    loaded.set(file, exports);
    new Function('setTimeout', 'exports', 'require', code)(quietTimeout, exports, (name) => {
      const base = path.basename(name);
      if (stubs[base]) return stubs[base];
      if (!name.startsWith('.')) return blank;
      const target = path.resolve(path.dirname(file), name);
      const folder = path.relative(SRC, target).split(path.sep)[0];
      if (folder === 'style' || folder === 'theme') return { __esModule: true, default: {}, colors: {} };
      if (folder === 'components' && !REAL.includes(base)) return { __esModule: true, default: base, Text: 'Text', TextInput: 'TextInput' };
      return load(`${target}.js`);
    });
    return exports;
  };
}

const { todayKey } = createLoader({})(path.join(SRC, 'utils/calculations.js'));
const { previousDayKey } = createLoader({})(path.join(SRC, 'utils/logDate.js'));
const TODAY = todayKey();
const YESTERDAY = previousDayKey(TODAY);
const RICE = { id: 'rice', name: 'ข้าวมันไก่', meal: 'lunch', kcal: 590, protein: 28, carbs: 68, fat: 22, servings: 2, unit: 'จาน' };
const COFFEE = { id: 'coffee', name: 'กาแฟเย็น', meal: 'snack', kcal: 120, source: 'manual' };

function openHome({ remove = async () => {}, desktop = false } = {}) {
  const logsByDay = { [TODAY]: [RICE, COFFEE], [YESTERDAY]: [{ ...RICE, id: 'old' }] };
  const removed = [];
  const edits = [];
  const { React, render } = createRenderer();
  const load = createLoader({
    react: { __esModule: true, default: React, ...React },
    'react-native': {
      ...Object.fromEntries(['View', 'ScrollView', 'Pressable', 'ActivityIndicator'].map((name) => [name, name])),
      Platform: { OS: 'web' },
      AppState: { addEventListener: () => ({ remove() {} }) },
      useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }),
      AccessibilityInfo: {},
    },
    AppContext: { useApp: () => ({ user: { id: 'remote' }, logout() {} }) },
    demoData: { isDemoUser: () => false },
    useBodyCheck: { __esModule: true, default: () => ({ step: 'closed' }) },
    useDeviceLayout: { __esModule: true, default: () => ({ isDesktop: desktop }) },
    haptics: { hapticWarning() {}, hapticSelect() {} },
    useUserData: {
      useProfile: () => ({ profile: null }),
      useWeights: () => ({ weightsByDay: {} }),
      useFoodLogs: () => ({
        logsByDay, isLogsLoading: false, isLogsError: false, isLogsStale: false,
        retryLogs() {}, addFoodLog() {}, getDayTotals: () => ({}),
        updateFoodLog: async (id, day, patch) => { edits.push([id, day, patch]); },
        removeFoodLog: async (id, day) => { removed.push([id, day]); await remove(); },
      }),
    },
    // Closed means gone here; the real one keeps its content while it slides away.
    BottomSheet: {
      __esModule: true,
      default: function BottomSheet({ visible, onClose, children }) {
        return visible ? React.createElement('Sheet', { onClose }, children) : null;
      },
    },
  });
  const HomeScreen = load(path.join(SRC, 'screens/HomeScreen.js')).default;
  const navigation = { addListener: () => () => {}, navigate() {} };
  let out;
  const home = {
    removed, edits,
    draw() {
      // Twice: effects may set state that the next render shows.
      out = render(React.createElement(HomeScreen, { navigation }));
      out = render(React.createElement(HomeScreen, { navigation }));
      return home;
    },
    find: (match) => out.filter((node) => node.props && match(node.props, node.type)),
    texts: () => out.filter((node) => node.text !== undefined).map((node) => node.text),
    sheet: () => out.find((node) => node.type === 'Sheet'),
    notice: () => out.find((node) => node.type === 'Banner')?.props,
    asked: () => home.texts().includes('ลบรายการนี้ไหม?'),
    /** The button with this title, or this text inside it. */
    button(title) {
      const [node] = home.find((props) => props.onPress &&
        (props.title === title || JSON.stringify(props.children ?? '').includes(`"${title}"`)));
      assert.ok(node, `no button "${title}"`);
      return node.props.onPress;
    },
    async press(title) { await home.button(title)(); return home.draw(); },
    async act(run) { await run(); return home.draw(); },
  };
  return home.draw();
}

// The three ways to delete. Each leaves the question on screen for `name`.
const WAYS = {
  swipe: (home, name) => home.act(home.find((p, type) => type === 'SwipeRow' && p.accessibilityLabel === `ลบ ${name}`)[0].props.onAction),
  button: (home, name) => home.act(home.find((p, type) => type === 'Pressable' && p.accessibilityLabel === `ลบ ${name}`)[0].props.onPress),
  'edit sheet': async (home, name) => {
    await home.act(home.find((p) => p.accessibilityHint === 'แก้ไขมื้อหรือปริมาณ' && p.accessibilityLabel.includes(name))[0].props.onPress);
    assert.equal(home.asked(), false);
    return home.press('ลบรายการ');
  },
};

for (const [way, ask] of Object.entries(WAYS)) {
  test(`${way}: asks first, showing name, amount, meal, day and kcal`, async () => {
    const home = await ask(openHome({ desktop: true }), RICE.name);
    assert.ok(home.asked());
    const [food] = home.find((p) => /^ข้าวมันไก่ 2 จาน · .+ · วันนี้ 590 kcal$/.test(p.accessibilityLabel || ''));
    assert.ok(food);
    assert.deepEqual(home.removed, []);
  });

  test(`${way}: "eaten" and tapping outside or Android back keep the food`, async () => {
    const home = await ask(openHome({ desktop: true }), RICE.name);
    await home.press('กินไปแล้ว เก็บไว้');
    assert.equal(home.sheet(), undefined);
    await ask(home, RICE.name);
    await home.act(home.sheet().props.onClose); // BottomSheet calls this for the backdrop, the drag and back
    assert.equal(home.sheet(), undefined);
    assert.deepEqual([home.removed, home.edits], [[], []]);
  });

  test(`${way}: "logged wrongly" opens the edit form for that food`, async () => {
    const home = await ask(openHome({ desktop: true }), RICE.name);
    await home.press('บันทึกผิด แก้ไข');
    assert.equal(home.asked(), false);
    assert.ok(home.sheet());
    await home.act(() => home.find((p, type) => type === 'SegmentedControl')[0].props.onChange('dinner'));
    await home.press('บันทึกการแก้ไข');
    assert.deepEqual(home.edits, [['rice', TODAY, { meal: 'dinner' }]]);
    assert.deepEqual(home.removed, []);
  });

  test(`${way}: "not eaten" deletes once, even with two quick taps`, async () => {
    let finish;
    const home = await ask(openHome({ desktop: true, remove: () => new Promise((resolve) => { finish = resolve; }) }), RICE.name);
    const tap = home.button('ไม่ได้กิน ลบออก');
    const first = tap();
    tap(); // before the next render
    home.draw();
    assert.equal(home.sheet(), undefined);
    await ask(home, COFFEE.name).catch(() => {}); // nothing else starts while it is deleting
    assert.equal(home.asked(), false);
    finish();
    await first;
    home.draw();
    assert.deepEqual(home.removed, [['rice', TODAY]]);
    assert.equal(home.notice().message, 'ลบ "ข้าวมันไก่" แล้ว');
  });

  test(`${way}: a failed delete shows the server's message and can be tried again`, async () => {
    const home = await ask(openHome({ desktop: true, remove: async () => { throw new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้'); } }), RICE.name);
    await home.press('ไม่ได้กิน ลบออก');
    assert.deepEqual([home.notice().tone, home.notice().message], ['error', 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้']);
    await ask(home, RICE.name);
    assert.ok(home.asked());
  });
}

test('what was typed in the edit form is still there after the question', async () => {
  const home = openHome();
  await home.act(home.find((p) => p.accessibilityHint && p.accessibilityLabel?.includes(COFFEE.name))[0].props.onPress);
  const kcal = () => home.find((p) => p.accessibilityLabel === 'พลังงาน (kcal)')[0].props;
  await home.act(() => kcal().onChangeText('95'));
  await home.press('ลบรายการ');
  assert.ok(home.asked());
  await home.press('บันทึกผิด แก้ไข');
  assert.equal(kcal().value, '95');
  await home.press('บันทึกการแก้ไข');
  assert.deepEqual(home.edits, [['coffee', TODAY, { kcal: 95 }]]);
});

test('an earlier day is named and deleted on that day', async () => {
  const home = openHome();
  await home.act(home.find((p) => p.accessibilityLabel === 'ดูวันก่อนหน้า')[0].props.onPress);
  await WAYS.swipe(home, RICE.name);
  assert.ok(home.find((p) => /เมื่อวาน 590 kcal$/.test(p.accessibilityLabel || '')).length);
  await home.press('ไม่ได้กิน ลบออก');
  assert.deepEqual(home.removed, [['old', YESTERDAY]]);
});
