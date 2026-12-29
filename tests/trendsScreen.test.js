// What the Trends page shows with few logged days: daily bars from the first day, averages from the third.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transformFileSync } = require('@babel/core');

const root = path.resolve(__dirname, '..');
const cache = new Map();
function load(file, stubs) {
  if (cache.has(file)) return cache.get(file);
  const { code } = transformFileSync(file, {
    babelrc: false,
    configFile: false,
    plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
  });
  const mod = { exports: {} };
  cache.set(file, mod.exports);
  const localRequire = (name) => {
    if (name in stubs) return stubs[name];
    if (!name.startsWith('.')) return require(name);
    const target = path.resolve(path.dirname(file), name);
    // Other components appear as their name, with the data that matters here.
    if (target.includes(`${path.sep}components${path.sep}`)) return { __esModule: true, default: marker(path.basename(target)), Text: box, TextInput: () => null };
    return target.includes(`${path.sep}style${path.sep}`) ? { __esModule: true, default: {} } : load(`${target}.js`, stubs);
  };
  new Function('module', 'exports', 'require', code)(mod, mod.exports, localRequire);
  cache.set(file, mod.exports);
  return mod.exports;
}
const box = ({ children }) => React.createElement('div', null, children);
const charts = {};
const marker = (name) => (props) => {
  charts[name] = props;
  return React.createElement('div', null, `[${name}]`, props.title, props.message, props.children);
};

let width = 375;
let logsByDay = {};
const stubs = {
  'react-native': {
    View: box, Pressable: () => null, Platform: { OS: 'web', select: (options) => options.web ?? options.default },
    AppState: { addEventListener: () => ({ remove() {} }) }, useWindowDimensions: () => ({ width }),
  },
  'react-native-safe-area-context': { SafeAreaView: box },
  '@expo/vector-icons': { Ionicons: () => null },
  '../theme/colors': { colors: {}, spacing: {} },
  '../data/useUserData': {
    useProfile: () => ({ profile: { calorieGoal: 2370, age: 30, heightCm: 170, weightKg: 70 } }),
    useFoodLogs: () => ({ logsByDay, isLogsError: false, isLogsLoading: false, retryLogs() {} }),
    useWeights: () => ({ weightsByDay: {}, logWeight() {} }),
  },
};
const { default: TrendsScreen } = load(path.join(root, 'src/screens/TrendsScreen.js'), stubs);
const { lastNDays } = load(path.join(root, 'src/utils/calculations.js'), stubs);

const week = lastNDays(7); // today last
const eat = (kcal) => [{ name: 'ข้าว', meal: 'lunch', kcal, protein: 20, carbs: 50, fat: 10 }];
function show(days, atWidth) {
  width = atWidth;
  logsByDay = Object.fromEntries(days.map(([index, kcal]) => [week[index], eat(kcal)]));
  Object.keys(charts).forEach((name) => delete charts[name]);
  return renderToStaticMarkup(React.createElement(TrendsScreen, { navigation: { navigate() {} } }));
}
const AVERAGES = /พลังงานเฉลี่ยต่อวัน|อยู่ในเป้า \d|เฉลี่ย [\d,]+ kcal|แต่ละวันไม่จำเป็นต้องเหมือนกัน/;

for (const [device, atWidth] of [['phone', 375], ['desktop', 1280]]) {
  test(`${device}: one or two logged days show the daily bars but no averages`, () => {
    for (const days of [[[6, 500]], [[2, 1800]], [[5, 4581], [6, 960]]]) {
      const page = show(days, atWidth);
      assert.match(page, /พลังงานรายวัน/);
      assert.match(page, /สารอาหารรายวัน/);
      assert.match(page, new RegExp(`บันทึก ${days.length} วัน · ค่าเฉลี่ย.*ครบ 3 วัน`));
      assert.doesNotMatch(page, AVERAGES);
      assert.doesNotMatch(page, /ยังมีข้อมูลไม่พอ/);
      assert.equal(page.includes('[TrendDataTable]'), device === 'desktop');
      // Seven places; a day without a log has no value, not zero.
      assert.deepEqual(charts.TrendBarChart.data.map((day) => day.value),
        week.map((_, index) => days.find(([at]) => at === index)?.[1] ?? null));
      assert.deepEqual(charts.MacroGroupedChart.data.map((day) => day.date), days.map(([at]) => week[at]));
    }
  });

  test(`${device}: averages come with the third day`, () => {
    const page = show([[4, 2000], [5, 4581], [6, 960]], atWidth);
    assert.match(page, AVERAGES);
    assert.doesNotMatch(page, /ค่าเฉลี่ยและจำนวนวัน/);
    assert.ok(page.includes('[TrendBarChart]') && page.includes('[MacroGroupedChart]'));
  });

  test(`${device}: no logged day keeps the empty state and the button`, () => {
    const page = show([], atWidth);
    assert.match(page, /ยังมีข้อมูลไม่พอ/);
    assert.match(page, /บันทึกอาหารมื้อแรก/);
    assert.doesNotMatch(page, /\[TrendBarChart\]|\[MacroGroupedChart\]|\[TrendDataTable\]/);
  });
}
