const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { transformFileSync } = require('@babel/core');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// Runs an ES module from src/ as CommonJS; `modules` supplies its imports.
function loadModule(file, modules = {}) {
  const { code } = transformFileSync(path.join(root, file), {
    babelrc: false,
    configFile: false,
    plugins: ['@babel/plugin-transform-modules-commonjs'],
  });
  const mod = { exports: {} };
  new Function('exports', 'module', 'require', code)(mod.exports, mod, (name) => modules[path.basename(name)]);
  return mod.exports;
}

const native = { Platform: { OS: 'ios' } };
const theme = loadModule('src/theme/colors.js', { 'react-native': native });
const webTheme = loadModule('src/theme/colors.js', { 'react-native': { Platform: { OS: 'web' } } });
const darkBlock = read('src/global.css').match(/\[data-theme='dark'\] \{([^}]*)\}/)[1];
const dark = Object.fromEntries([...darkBlock.matchAll(/--ct-([\w-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]));
const { colors, fontSize, lineHeight, size } = theme;

const styleFiles = fs
  .readdirSync(path.join(root, 'src/style'), { recursive: true })
  .filter((file) => file.endsWith('.js'))
  .map((file) => path.join('src/style', file));

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test('text colours reach WCAG AA (4.5:1) on the backgrounds they sit on', () => {
  const pairs = [
    ...['ink', 'inkMuted', 'inkFaint', 'primary', 'danger', 'turmericDark'].flatMap((fg) =>
      ['bg', 'surface', 'surfaceMuted'].map((bg) => [fg, bg])
    ),
    ...['ink', 'inkMuted', 'primary', 'primaryDark', 'turmericDark'].map((fg) => [fg, 'mint']),
    ['turmericDark', 'turmericSoft'],
    ['skyDark', 'skySoft'],
    ['chiliDark', 'chiliSoft'],
    ['chiliDark', 'surface'],
    ['danger', 'dangerSoft'],
    ['white', 'primary'],
    ['white', 'primaryDark'],
    ['white', 'ink'],
    ['ink', 'thumb'],
    ['onDark', 'sidebar'],
  ];
  for (const [mode, palette] of [['light', colors], ['dark', dark]]) {
    for (const [fg, bg] of pairs) {
      const ratio = contrast(palette[fg], palette[bg]);
      assert.ok(ratio >= 4.5, `${mode}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
    }
  }
});

test('macro colours reach 3:1 on cards', () => {
  for (const name of ['protein', 'carbs', 'fat']) {
    assert.ok(contrast(colors[name], colors.surface) >= 3, name);
  }
});

test('every font size has a line height with room for Thai tone marks', () => {
  assert.deepEqual(Object.keys(lineHeight), Object.keys(fontSize));
  for (const [name, value] of Object.entries(fontSize)) {
    assert.ok(value >= 11, `${name} is too small`);
    assert.ok(lineHeight[name] / value >= 1.37, `${name} line height is too tight`);
  }
});

test('control sizes stay at 44px or more', () => {
  for (const [name, value] of Object.entries(size)) assert.ok(value >= 44, name);
});

test('style files take colours, font sizes, line heights and shadows from the theme', () => {
  const rawValue = /#[0-9a-f]{3,8}\b|rgba?\(|\b(?:fontSize|lineHeight|borderRadius): \d|\b(?:padding|margin)\w*: -?[1-9]|\bgap: \d|boxShadow: '\d|absoluteFillObject,/i;
  for (const file of styleFiles) {
    read(file)
      .split('\n')
      .forEach((line, i) => assert.doesNotMatch(line, rawValue, `${file}:${i + 1}`));
  }
});

test('every style file loads and every token it names exists', () => {
  const absoluteFill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 };
  const reactNative = { Platform: { OS: 'ios' }, StyleSheet: { create: (styles) => styles, absoluteFill, hairlineWidth: 1 } };
  for (const file of styleFiles) {
    const styles = loadModule(file, { 'react-native': reactNative, colors: theme }).default;
    for (const [name, style] of Object.entries(styles)) {
      for (const [prop, value] of Object.entries(style)) {
        assert.ok(value !== undefined && !Number.isNaN(value), `${file}: ${name}.${prop}`);
      }
    }
  }
});

test('web colours are CSS variables and every one has a dark value', () => {
  const variables = [...Object.values(webTheme.colors), ...Object.values(webTheme.bmiZones).flatMap((zone) => [zone.soft, zone.ink])];
  const names = variables.map((value) => value.match(/^var\(--ct-([\w-]+), .+\)$/)[1]);
  assert.deepEqual(names.sort(), Object.keys(dark).sort());
});

test('BMI zone text is readable on cards and on its own tint in both themes', () => {
  for (const [key, zone] of Object.entries(theme.bmiZones)) {
    for (const bg of [zone.soft, colors.surface]) assert.ok(contrast(zone.ink, bg) >= 4.5, `light ${key}`);
    for (const bg of [dark[`bmi-${key}-soft`], dark.surface]) assert.ok(contrast(dark[`bmi-${key}-ink`], bg) >= 4.5, `dark ${key}`);
  }
});
