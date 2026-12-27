// The app's side of "เพิ่มรายการใหม่": the service, the demo account, and the Scan screen's one-at-a-time sending.
const test = require('node:test');
const assert = require('node:assert/strict');
const { transformFileSync } = require('@babel/core');

function load(file, stubs = {}, globals = {}) {
  const { code } = transformFileSync(`src/${file}.js`, {
    configFile: false,
    babelrc: false,
    plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
  });
  const exports = {};
  new Function('exports', 'require', ...Object.keys(globals), code)(
    exports, (id) => stubs[id] ?? (id.startsWith('../utils/') ? require(`../src/${id.slice(3)}`) : {}), ...Object.values(globals)
  );
  return exports;
}

const calculations = { todayKey: () => '2027-01-01' };

function service(fetch, { rows = async () => [], expired = () => {} } = {}) {
  const atlas = load('services/atlasService', { '../config': { API_BASE_URL: '/api' } }, { fetch });
  return {
    ...load('services/mealTextService', {
      '../config': { API_BASE_URL: '/api' },
      './atlasService': { ...atlas, notifyUnauthorized: expired },
      './foodService': { searchFoodRows: rows },
      '../utils/calculations': calculations,
    }),
    isOfflineError: atlas.isOfflineError,
  };
}
const answer = (status, data) => async () => ({ ok: status < 400, status, json: async () => data });
const group = { dateKey: '2026-12-31', dayStatus: 'said', meal: 'dinner', items: [{ name_th: 'ชาเย็น', amount: null, candidates: [] }] };

test("the phone's own day goes with the text", async () => {
  let sent;
  const { parseMealText } = service(async (url, options) => {
    sent = [url, JSON.parse(options.body)];
    return { ok: true, status: 200, json: async () => ({ groups: [group], aiUnavailable: true }) };
  });
  assert.deepEqual(await parseMealText('เมื่อวาน ชาเย็น'), { groups: [group], aiUnavailable: true });
  assert.deepEqual(sent, ['/api/ai/parse-meal', { text: 'เมื่อวาน ชาเย็น', today: '2027-01-01' }]);
});

test('offline, expired session, refusals and broken replies all become errors', async () => {
  const offline = service(async () => { throw new TypeError('Network request failed'); });
  await assert.rejects(offline.parseMealText('ชาเย็น'), (error) => offline.isOfflineError(error));

  let signedOut = 0;
  await assert.rejects(service(answer(401, {}), { expired: () => { signedOut += 1; } }).parseMealText('ชาเย็น'), /เซสชัน/);
  assert.equal(signedOut, 1);

  await assert.rejects(service(answer(422, { error: 'ไม่พบชื่ออาหาร' })).parseMealText('x'), /ไม่พบชื่ออาหาร/);
  for (const groups of [undefined, [], [null], [{ ...group, items: [] }], [{ ...group, dateKey: '2569-1-1' }]]) {
    await assert.rejects(service(answer(200, { groups })).parseMealText('x'), /ไม่สมบูรณ์/);
  }
});

test('the demo account splits on the device: no request to the AI endpoint', async () => {
  const names = [];
  const { parseMealTextDemo } = service(() => assert.fail('no request'), {
    rows: async (name) => {
      names.push(name);
      return name === 'ชาเย็น' ? [{ foodId: 1, nameTh: 'ชาเย็น' }] : [{ foodId: 2, nameTh: 'ซาลาเปา', matchType: 'fuzzy' }];
    },
  });
  const { groups: [first], aiUnavailable } = await parseMealTextDemo('เมื่อวาน ชาเย็น 1 แก้ว กับซาละเปา');
  assert.deepEqual(names, ['ชาเย็น', 'ซาละเปา']);
  assert.equal(aiUnavailable, false);
  assert.equal(first.dateKey, '2026-12-31'); // yesterday across the new year
  assert.deepEqual(first.items.map((item) => item.candidates[0].confident), [true, false]);
  await assert.rejects(service(null).parseMealTextDemo('วันนี้อากาศดี'), /ไม่พบชื่ออาหาร/);
});

/** Renders the Scan screen without a DOM; `props(name)` are the props a component got. */
function scanScreen({ parse, save = async () => {}, user = { id: 'u1' } }) {
  const state = [];
  const refs = [];
  let cursor;
  let refCursor;
  let elements;
  const named = (name) => new Proxy({ default: name }, { get: (target, key) => (key === '__esModule' ? true : target[key]) });
  const components = Object.fromEntries([
    'PrimaryButton', 'FoodResultList', 'Card', 'FoodScanReview', 'Banner', 'OfflineState', 'ScreenHeader', 'ScreenScroll', 'EntryDayPicker', 'QuickAddCard',
  ].map((name) => [`../components/${name}`, named(name)]));
  const { default: Screen } = load('screens/ScanScreen', {
    ...components,
    react: {
      __esModule: true,
      default: { createElement: (type, props, ...children) => { elements.push([type, { ...props, children }]); return null; } },
      useState: (initial) => {
        const index = cursor++;
        if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
        return [state[index], (value) => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
      },
      useRef: (current) => (refs[refCursor++] ??= { current }),
    },
    'react-native': { StyleSheet: { create: (value) => value } },
    '../theme/colors': { colors: {}, spacing: {} },
    '../style/screens/ScanScreenStyles': { __esModule: true, default: {} },
    '../components/MealChips': { __esModule: true, default: 'MealChips', MEAL_LABEL: { dinner: 'มื้อเย็น', lunch: 'มื้อเที่ยง' }, defaultMealForNow: () => 'lunch' },
    '../context/AppContext': { useApp: () => ({ user }) },
    '../data/useUserData': { useFoodLogActions: () => ({ addFoodLog: save }) },
    '../data/demoData': { isDemoUser: () => false },
    '../services/atlasService': { isOfflineError: () => false },
    '../services/mealTextService': { parseMealText: parse },
    '../utils/useFoodSearch': { __esModule: true, default: () => ({ results: [] }) },
    '../utils/haptics': { hapticSuccess() {} },
    '../utils/calculations': calculations,
    '../utils/logDate': { dayLabel: (key) => key },
  });
  const render = () => {
    cursor = 0;
    refCursor = 0;
    elements = [];
    Screen({ navigation: { navigate() {} } });
  };
  render();
  return { render, props: (name) => { render(); return elements.find(([type]) => type === name)?.[1]; } };
}

test('sending twice before the answer asks once', async () => {
  let calls = 0;
  let finish;
  const screen = scanScreen({ parse: () => { calls += 1; return new Promise((resolve) => { finish = resolve; }); } });
  screen.props('QuickAddCard').onChangeText('ชาเย็น');
  const card = screen.props('QuickAddCard');
  const sending = card.onSubmit();
  card.onSubmit();
  assert.equal(screen.props('QuickAddCard').submitting, true);
  screen.props('QuickAddCard').onSubmit();
  assert.equal(calls, 1);
  finish({ groups: [group], aiUnavailable: false });
  await sending;
  assert.equal(screen.props('FoodScanReview').analysis.source, 'text_entry');
});

test('each meal is saved to its own day and meal; what the text left out blocks saving', async () => {
  const saved = [];
  const unsure = { ...group, dateKey: null, dayStatus: 'unclear', meal: null };
  const now = { ...group, dateKey: '2027-01-01', dayStatus: 'unsaid', meal: null };
  const screen = scanScreen({
    parse: async () => ({ groups: [group, unsure, now], aiUnavailable: false }),
    save: async (entry, day) => { saved.push([entry.meal, day]); },
  });
  screen.props('QuickAddCard').onChangeText('…');
  await screen.props('QuickAddCard').onSubmit();
  const confirm = () => screen.props('FoodScanReview').onConfirm({ items: [{ name: 'ชาเย็น' }], totals: {} });

  assert.equal(screen.props('FoodScanReview').saveBlocked, '');
  await confirm();

  assert.match(screen.props('FoodScanReview').saveBlocked, /วันที่/);
  screen.props('EntryDayPicker').onChange('2026-12-30');
  assert.match(screen.props('FoodScanReview').saveBlocked, /มื้อ/);
  screen.props('MealChips').onChange('dinner');
  assert.equal(screen.props('FoodScanReview').saveBlocked, '');
  await confirm();

  // Nothing said: today, with the meal the clock suggests, both shown on screen.
  assert.equal(screen.props('EntryDayPicker').value, '2027-01-01');
  await confirm();
  assert.deepEqual(saved, [['dinner', '2026-12-31'], ['dinner', '2026-12-30'], ['lunch', undefined]]);
  assert.equal(screen.props('FoodScanReview'), undefined);
});

test('going back from the review keeps the sentence for editing', async () => {
  const screen = scanScreen({ parse: async () => ({ groups: [group], aiUnavailable: false }) });
  screen.props('QuickAddCard').onChangeText('เมื่อวานเย็น ชาเย็น');
  await screen.props('QuickAddCard').onSubmit();
  screen.props('FoodScanReview').onReset();
  assert.equal(screen.props('QuickAddCard').text, 'เมื่อวานเย็น ชาเย็น');
});
