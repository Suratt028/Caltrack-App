// The web app as an iPhone home-screen app: page tags, manifest and icons, theme colour, and what changes inside it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { once } = require('events');
const express = require('express');
const { transformFileSync } = require('@babel/core');
const { createWebApp } = require('../server/webApp');

const PUBLIC = path.join(__dirname, '..', 'public');
const page = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
const tag = (name) => page.match(new RegExp(`<meta name="${name}" content="([^"]*)"`))?.[1];

/** Runs a file from src/ in a pretend browser. */
function load(file, { stubs = {}, os = 'web', window, navigator = window?.navigator, document } = {}) {
  const { code } = transformFileSync(path.join(__dirname, '..', 'src', `${file}.js`), {
    configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-modules-commonjs'],
  });
  const exports = {};
  new Function('exports', 'require', 'window', 'navigator', 'document', code)(
    exports, (id) => stubs[id] ?? (id === 'react-native' ? { Platform: { OS: os } } : {}), window, navigator, document
  );
  return exports;
}

test('the page can open as an iPhone app and still takes what Expo puts in', () => {
  assert.equal(tag('apple-mobile-web-app-capable'), 'yes');
  assert.equal(tag('apple-mobile-web-app-title'), 'CalTrack');
  assert.equal(tag('apple-mobile-web-app-status-bar-style'), 'default');
  assert.match(tag('viewport'), /viewport-fit=cover/);
  for (const part of ['%LANG_ISO_CODE%', '%WEB_TITLE%', '</head>', '</body>', 'id="root"']) assert.ok(page.includes(part), part);
  assert.doesNotMatch(page, /serviceWorker/);
});

test('the server sends the manifest and every icon with the right type and size', async (t) => {
  const app = express();
  app.use(createWebApp(PUBLIC));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const get = (url) => fetch(`http://127.0.0.1:${server.address().port}${url}`);

  const answer = await get(page.match(/rel="manifest" href="([^"]+)"/)[1]);
  assert.match(answer.headers.get('content-type'), /^application\/manifest\+json/);
  assert.equal(answer.headers.get('cache-control'), 'public, max-age=0');
  const manifest = await answer.json();
  assert.deepEqual([manifest.short_name, manifest.display, manifest.start_url, manifest.scope], ['CalTrack', 'standalone', '/', '/']);

  const touchIcon = { src: page.match(/rel="apple-touch-icon" href="([^"]+)"/)[1], sizes: '180x180' };
  for (const { src, sizes } of [touchIcon, ...manifest.icons]) {
    const res = await get(src);
    assert.equal(res.headers.get('content-type'), 'image/png', src);
    const png = Buffer.from(await res.arrayBuffer());
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src);
    assert.equal(png[25], 2, `${src} has no transparency: iPhones fill it with black`);
  }
});

test('the status bar colour is the page background and follows the light/dark switch', () => {
  const { colors } = load('theme/colors', { os: 'ios' });
  const dark = fs.readFileSync(path.join(__dirname, '..', 'src', 'global.css'), 'utf8').match(/--ct-bg: (#\w+)/)[1];
  assert.equal(tag('theme-color'), colors.bg);

  const meta = { setAttribute: (_, value) => { meta.content = value; } };
  const document = { documentElement: { dataset: {} }, querySelector: () => meta };
  const start = (saved) => load('utils/colorScheme', { document, window: { localStorage: { getItem: () => saved, setItem() {} } },
    stubs: { react: { useState: (first) => [first(), () => {}], useCallback: (run) => run } } });
  start('light').initColorScheme();
  assert.equal(meta.content, colors.bg);
  const app = start('dark');
  app.initColorScheme();
  assert.equal(meta.content, dark);
  app.useDarkMode()[1]();
  assert.equal(meta.content, colors.bg);
});

const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';

test('the hint is for iPhone Safari that is not installed, nobody else', () => {
  const { isIphoneSafari } = load('utils/installedApp');
  assert.equal(isIphoneSafari({ userAgent: SAFARI, standalone: false }), true);
  for (const [who, nav] of Object.entries({
    installed: { userAgent: SAFARI, standalone: true },
    'Chrome on iPhone': { userAgent: SAFARI.replace('Version/26.0', 'CriOS/140.0'), standalone: false },
    'Edge on iPhone': { userAgent: SAFARI.replace('Mobile', 'EdgiOS/140.0 Mobile'), standalone: false },
    LINE: { userAgent: `${SAFARI} Line/15.0`, standalone: false },
    Android: { userAgent: 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36' },
    'desktop Safari': { userAgent: SAFARI.replace('iPhone; CPU iPhone OS 18_7 like Mac OS X', 'Macintosh; Intel Mac OS X 10_15_7'), standalone: false },
  })) assert.equal(isIphoneSafari(nav), false, who);
  assert.equal(load('utils/installedApp', { os: 'ios', navigator: { standalone: true } }).isAppleHomeScreenApp, false);
});

test('speaking uses the browser in Safari and the recorder in the home-screen app', () => {
  const react = { useRef: () => ({}), useState: () => [], useEffect() {}, useCallback: (run) => run };
  const supported = (standalone) => {
    const window = { webkitSpeechRecognition: class {}, navigator: { userAgent: SAFARI, standalone } };
    const installedApp = load('utils/installedApp', { window });
    return load('utils/useSpeechInput', { window, stubs: { react, './installedApp': installedApp } }).default().supported;
  };
  assert.equal(supported(false), true);
  assert.equal(supported(undefined), true);
  assert.equal(supported(true), false);
});
