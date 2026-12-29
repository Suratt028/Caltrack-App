// The two boxes in the 4-week weight card: as tall as their text when stacked, equal widths side by side.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transformFileSync } = require('@babel/core');

const seen = [];
const box = ({ style, children }) => {
  seen.push(Object.assign({}, ...[style].flat(9).filter(Boolean)));
  return React.createElement('div', null, children);
};
function load(file, stubs = {}) {
  const { code } = transformFileSync(path.resolve(__dirname, '../src', file), {
    babelrc: false,
    configFile: false,
    plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
  });
  const exported = {};
  new Function('exports', 'require', code)(exported, (name) => stubs[name] ?? require(name));
  return exported;
}
const any = new Proxy({}, { get: (_, key) => (key === '__esModule' ? undefined : 1) });
const theme = { colors: any, radius: any, spacing: any, fontSize: any, lineHeight: any, typography: {} };
const styles = load('style/components/WeightOutlookCardStyles.js', {
  'react-native': { StyleSheet: { create: (sheet) => sheet } }, '../../theme/colors': theme,
});
const { default: WeightOutlookCard } = load('components/WeightOutlookCard.js', {
  'react-native': { View: box },
  '@expo/vector-icons': { Ionicons: () => null },
  './AppText': { Text: ({ children }) => React.createElement('span', null, children) },
  './Card': { __esModule: true, default: box },
  '../theme/colors': theme,
  '../utils/weightOutlook': load('utils/weightOutlook.js'),
  '../style/components/WeightOutlookCardStyles': styles,
});

const pad = (n) => String(n).padStart(2, '0');
const lastDays = (count) => Object.fromEntries(Array.from({ length: count }, (_, index) => {
  const date = new Date();
  date.setDate(date.getDate() - index - 1);
  return [`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`, [{ kcal: 2000 }]];
}));
// The boxes are the only views with the scenario style.
function boxes(props) {
  seen.length = 0;
  const html = renderToStaticMarkup(React.createElement(WeightOutlookCard, { tdee: 2370, goalKcal: 2370, weightKg: 73.1, ...props }));
  return { html, found: seen.filter((style) => 'padding' in style && 'borderWidth' in style) };
}

for (const days of [2, 5]) {
  test(`${days} logged days: stacked boxes grow with their text, side by side they share the width`, () => {
    const stacked = boxes({ logsByDay: lastDays(days), stacked: true });
    assert.equal(stacked.found.length, 2);
    for (const style of stacked.found) {
      for (const key of ['flex', 'flexGrow', 'flexBasis', 'height', 'maxHeight']) assert.equal(style[key], undefined, key);
    }
    assert.match(stacked.html, /ช่วงที่เป็นไปได้ 72\.8–73\.4 กก\./);
    assert.match(stacked.html, /เป้า 2,370 kcal\/วัน/);
    assert.deepEqual(boxes({ logsByDay: lastDays(days), stacked: false }).found.map((style) => style.flex), [1, 1]);
  });
}
