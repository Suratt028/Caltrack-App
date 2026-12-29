// The app's side of "เพิ่มรายการใหม่": the service, the demo account, and the Log page that sends, checks and saves.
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
  assert.deepEqual(await parseMealText('เมื่อวาน ชาเย็น'), { groups: [group], unsure: false, aiUnavailable: true });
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

/** Renders the Scan screen without a DOM; `all(name)` are the props each such component got. */
function scanScreen({ profile = { age: 30 }, demo = false, trial } = {}) {
  const picked = [];
  const visited = [];
  const picker = {
    requestCameraPermissionsAsync: async () => { picked.push('camera'); return { granted: true }; },
    launchCameraAsync: async () => (demo ? { assets: [{ uri: 'photo' }] } : { canceled: true }),
  };
  const view = page('screens/ScanScreen', {
    '../context/AppContext': { useApp: () => ({ user: { id: 'u1' } }) },
    '../data/useUserData': { useFoodLogActions: () => ({}), useProfile: () => ({ profile }) },
    '../data/demoData': { isDemoUser: () => demo },
    '../services/atlasService': { isOfflineError: () => false },
    '../services/aiVisionService': { prepareScanImage: async () => ({ base64: 'AA', mimeType: 'image/jpeg' }), analyzeFoodImageTrial: trial },
    'expo-image-picker': picker,
  }, () => ({ navigation: { navigate: (name) => visited.push(name) } }));
  return { ...view, picked, visited };
}

/** The Log screen, with the review it opens for a sentence. `go(params)` arrives from another tab. */
function logScreen({ parse, save = async () => {}, profile = { age: 30 }, params = {} }) {
  let current = { requestedAt: 0, ...params };
  const searches = [];
  const view = page('screens/LogScreen', {
    '../context/AppContext': { useApp: () => ({ user: { id: 'u1' } }) },
    '../data/useUserData': { useFoodLogs: () => ({ logsByDay: LOGS, addFoodLog: save }), useProfile: () => ({ profile }) },
    '../data/demoData': { isDemoUser: () => false },
    '../services/atlasService': { isOfflineError: () => false },
    '../services/mealTextService': { parseMealText: parse },
    '../utils/useFoodSearch': { __esModule: true, default: (query) => { searches.push(query); return { results: [] }; } },
    '../utils/quickPicks': { POPULAR_FOODS: [], recentFoods: () => [] },
    '../utils/logScreenActions': {},
    '../components/FoodFocusPicker': { __esModule: true, default: 'FoodFocusPicker', focusByKey: () => null },
    '../components/TextEntryReview': load('components/TextEntryReview', componentStubs()),
  }, () => ({ navigation: { navigate() {}, addListener: () => () => {} }, route: { params: current } }));
  return {
    ...view,
    searches,
    go: (next) => { current = next; view.all('View'); },
    type: (text) => view.props('QuickAddCard').onChangeText(text),
    send: () => view.props('QuickAddCard').onSubmit(),
    confirm: () => view.props('FoodScanReview').onConfirm({ items: [{ name: 'ชาเย็น' }], totals: { kcal: 80 } }),
  };
}
const LOGS = {};

// What the screens and TextEntryReview share. A component without its own entry is only its name.
let hooks; // set by page() while it renders
function componentStubs() {
  const named = (name) => ({ __esModule: true, default: name });
  return {
    react: {
      __esModule: true,
      default: { createElement: (type = 'Unnamed', props, ...children) => ({ type, props: { ...props, children } }), Fragment: 'Fragment' },
      useState: (...args) => hooks.useState(...args),
      useRef: (current) => hooks.useState(() => ({ current }))[0],
      useEffect: (...args) => hooks.useEffect(...args),
      useCallback: (fn) => fn,
    },
    'react-native': { StyleSheet: { create: (value) => value }, View: 'View', Platform: { OS: 'android' }, ActivityIndicator: 'ActivityIndicator' },
    '@react-navigation/native': { useFocusEffect() {} },
    '../theme/colors': { colors: {}, spacing: {} },
    '../components/AppText': { Text: 'Text' },
    './AppText': { Text: 'Text' },
    ...Object.fromEntries(['ScanScreen', 'LogScreen'].map((name) => [`../style/screens/${name}Styles`, { __esModule: true, default: {} }])),
    '../style/components/TextEntryReviewStyles': { __esModule: true, default: {} },
    ...Object.fromEntries([
      'PrimaryButton', 'FoodResultList', 'Card', 'FoodScanReview', 'Banner', 'OfflineState', 'ScreenHeader', 'ScreenScroll', 'EntryDayPicker',
      'QuickAddCard', 'AdultConfirm', 'EmptyState', 'SegmentedControl', 'PressableScale', 'FoodSearchRow', 'RecentFoodRow',
    ].flatMap((name) => [[`../components/${name}`, named(name)], [`./${name}`, named(name)]])),
    ...Object.fromEntries(['../components/MealChips', './MealChips'].map((id) => [id, {
      __esModule: true, default: 'MealChips', MEAL_SEGMENTS: [], MEAL_LABEL: { dinner: 'มื้อเย็น', lunch: 'มื้อเที่ยง', breakfast: 'มื้อเช้า' }, defaultMealForNow: () => 'lunch',
    }])),
    '../utils/haptics': { hapticSuccess() {} },
    '../utils/calculations': calculations,
    '../utils/logDate': { dayLabel: (key) => key, pastDayParam: (key) => key || null },
  };
}

function page(file, stubs, getProps) {
  const { default: Screen } = load(file, { ...componentStubs(), ...stubs });
  const instances = new Map(); // one component's state lives until it leaves the page
  let elements;
  const walk = (node, path) => {
    if (Array.isArray(node)) return node.forEach((child, index) => walk(child, `${path}.${index}`));
    if (!node?.type) return undefined;
    if (typeof node.type !== 'function') {
      elements.push([node.type, node.props]);
      return walk(node.props.children, `${path}/${String(node.type)}`);
    }
    const id = `${path}:${node.props.key ?? ''}`;
    const cells = instances.get(id) || [];
    instances.set(id, cells);
    seen.add(id);
    let cursor = 0;
    hooks = {
      useState: (initial) => {
        const index = cursor++;
        if (!(index in cells)) cells[index] = typeof initial === 'function' ? initial() : initial;
        return [cells[index], (value) => { cells[index] = typeof value === 'function' ? value(cells[index]) : value; }];
      },
      useEffect: (run, deps) => {
        const index = cursor++;
        if (cells[index] && deps.every((dep, i) => dep === cells[index][i])) return;
        cells[index] = deps;
        run();
      },
    };
    return walk(node.type(node.props), id);
  };
  let seen;
  // Twice: what an effect sets shows on the next render.
  const render = () => {
    for (let pass = 0; pass < 2; pass += 1) {
      elements = [];
      seen = new Set();
      walk({ type: Screen, props: getProps() }, 'page');
      for (const id of instances.keys()) if (!seen.has(id)) instances.delete(id);
    }
  };
  render();
  const all = (name) => { render(); return elements.filter(([type]) => type === name).map(([, props]) => props); };
  return { all, props: (name) => all(name)[0] };
}

const cameraButton = (screen) => screen.all('PrimaryButton').find(({ icon }) => icon === 'camera');

test('under 18: the scan page gives the reason and a way to the Log page, where typing still works', async () => {
  for (const [age, allowed] of [[17, false], [18, true], [undefined, false]]) {
    const scan = scanScreen({ profile: { age } });
    assert.equal(scan.all('Text').some(({ children }) => /18/.test(children.join(''))), !allowed);
    await cameraButton(scan)?.onPress();
    assert.deepEqual(scan.picked, allowed ? ['camera'] : []);
    if (!allowed) scan.props('PrimaryButton').onPress();
    assert.deepEqual(scan.visited, allowed ? [] : ['Log']);

    const log = logScreen({ profile: { age }, parse: async () => ({ groups: [group], unsure: true, aiUnavailable: false }) });
    const card = log.props('QuickAddCard');
    assert.equal(card.voiceAccountId, allowed ? 'u1' : null);
    assert.equal(/18/.test(card.aiProblem), !allowed);
    log.type('ชาเย็น 1 แก้ว');
    await log.send();
    assert.ok(log.props('FoodScanReview'));
    assert.ok(!log.all('Banner').some(({ message }) => message?.includes('AI')), 'the AI is not said to be broken');
  }
});

test('the demo scans only after the tick, and passes it on', async () => {
  const sent = [];
  const screen = scanScreen({ demo: true, trial: async (...args) => { sent.push(args[2]); throw new Error('stop here'); } });
  assert.equal(cameraButton(screen).disabled, true);
  await cameraButton(screen).onPress(); // refused even if the press gets through
  assert.deepEqual(screen.picked, []);
  screen.props('AdultConfirm').onChange(true);
  assert.equal(cameraButton(screen).disabled, false);
  const quiet = console.error;
  console.error = () => {};
  await cameraButton(screen).onPress();
  await new Promise((resolve) => setTimeout(resolve, 5));
  console.error = quiet;
  assert.deepEqual(sent, [{ adultConfirmed: true }]);
});

test('one box: a dish name is searched as it is typed, a sentence only when sent', () => {
  const screen = logScreen({ parse: () => assert.fail('not sent') });
  const searched = () => { screen.all('View'); return screen.searches.at(-1); };
  for (const name of ['ข้าวมันไก่', 'ข้าวกะเพราไก่ไข่ดาว', 'fried rice']) {
    screen.type(name);
    assert.equal(searched(), name);
  }
  for (const sentence of ['ข้าวมันไก่ 1 จาน', 'เมื่อวาน ชาเย็น', 'ข้าวมันไก่กับชาเย็น']) {
    screen.type(sentence);
    assert.equal(searched(), '');
    assert.ok(screen.all('Text').some(({ children }) => children.join('').includes('กดปุ่มส่ง')));
  }
});

test('sending twice before the answer asks once', async () => {
  let calls = 0;
  let finish;
  const screen = logScreen({ parse: () => { calls += 1; return new Promise((resolve) => { finish = resolve; }); } });
  screen.type('ชาเย็น');
  const card = screen.props('QuickAddCard');
  const sending = card.onSubmit();
  card.onSubmit();
  assert.equal(screen.props('QuickAddCard').submitting, true);
  screen.send();
  assert.equal(calls, 1);
  finish({ groups: [group], unsure: false, aiUnavailable: false });
  await sending;
  assert.equal(screen.props('FoodScanReview').analysis.source, 'text_entry');
});

test('each meal is saved to its own day and meal; what the text left out blocks saving', async () => {
  const saved = [];
  const unsure = { ...group, dateKey: null, dayStatus: 'unclear', meal: null };
  const now = { ...group, dateKey: '2027-01-01', dayStatus: 'unsaid', meal: null };
  const screen = logScreen({
    parse: async () => ({ groups: [group, unsure, now], unsure: false, aiUnavailable: false }),
    save: async (entry, day) => { saved.push([entry.name, entry.kcal, entry.meal, day]); },
  });
  screen.type('ชาเย็น 1 แก้ว');
  await screen.send();

  assert.equal(screen.props('FoodScanReview').saveBlocked, '');
  await screen.confirm();

  assert.match(screen.props('FoodScanReview').saveBlocked, /วันที่/);
  screen.props('EntryDayPicker').onChange('2026-12-30');
  assert.match(screen.props('FoodScanReview').saveBlocked, /มื้อ/);
  screen.props('MealChips').onChange('dinner');
  assert.equal(screen.props('FoodScanReview').saveBlocked, '');
  await screen.confirm();

  // Nothing said: today and the page's own meal, both shown on screen.
  assert.equal(screen.props('EntryDayPicker').value, '2027-01-01');
  await screen.confirm();
  assert.deepEqual(saved, [
    ['ชาเย็น', 80, 'dinner', '2026-12-31'], ['ชาเย็น', 80, 'dinner', '2026-12-30'], ['ชาเย็น', 80, 'lunch', undefined],
  ]);
  assert.equal(screen.props('FoodScanReview'), undefined);
  assert.equal(screen.props('QuickAddCard').text, '');
  assert.ok(screen.all('Banner').some(({ tone, message }) => tone === 'success' && message.includes('มื้อเที่ยง')));
});

test("a page opened for an earlier day gives its day and meal to a sentence that names none", async () => {
  const saved = [];
  const unsaid = { ...group, dateKey: '2027-01-01', dayStatus: 'unsaid', meal: null };
  const otherDay = { ...group, dateKey: '2026-12-31', dayStatus: 'said', meal: null };
  const screen = logScreen({
    params: { dateKey: '2026-12-25', meal: 'breakfast' },
    parse: async () => ({ groups: [unsaid, otherDay], unsure: false, aiUnavailable: false }),
    save: async (entry, day) => { saved.push([entry.meal, day]); },
  });
  screen.type('ชาเย็น 1 แก้ว');
  await screen.send();
  await screen.confirm();
  assert.deepEqual(saved, [['breakfast', '2026-12-25']]);
  // "เมื่อวาน" is another day than the page's, so the page's meal says nothing about it.
  assert.equal(screen.props('EntryDayPicker').value, '2026-12-31');
  assert.match(screen.props('FoodScanReview').saveBlocked, /มื้อ/);
});

test('leaving the review keeps the sentence, unless part of it is saved', async () => {
  const screen = logScreen({ parse: async () => ({ groups: [group, group], unsure: false, aiUnavailable: false }) });
  screen.type('เมื่อวานเย็น ชาเย็น');
  await screen.send();
  screen.props('FoodScanReview').onReset();
  assert.equal(screen.props('QuickAddCard').text, 'เมื่อวานเย็น ชาเย็น');

  // The same when Home's "+" opens the page for another meal.
  await screen.send();
  screen.go({ meal: 'dinner', requestedAt: 5 });
  assert.equal(screen.props('QuickAddCard').text, 'เมื่อวานเย็น ชาเย็น');

  await screen.send();
  await screen.confirm();
  screen.props('FoodScanReview').onReset();
  assert.equal(screen.props('QuickAddCard').text, '');
});

// ---- Speaking on phones (useVoiceRecorder, speechService) ----------------------

function voiceRecorder({ permission = async () => ({ granted: true }), transcribe = async () => 'ข้าวมันไก่ 1 จาน' } = {}) {
  const log = [];
  const cells = [];
  let cursor;
  let unmount;
  const cell = (initial) => {
    const index = cursor++;
    if (!(index in cells)) cells[index] = initial();
    return index;
  };
  const native = {
    uri: null,
    prepareToRecordAsync: async () => { native.uri = 'file:///voice.m4a'; },
    record: () => log.push('record'),
    stop: async () => { log.push('stop'); },
  };
  const { default: useVoiceRecorder } = load('utils/useVoiceRecorder', {
    react: {
      useState: (initial) => { const i = cell(() => initial); return [cells[i], (value) => { cells[i] = value; }]; },
      useRef: (current) => cells[cell(() => ({ current }))],
      useCallback: (fn) => cells[cell(() => fn)],
      useEffect: (run) => { cell(() => { unmount = run(); return true; }); },
    },
    'react-native': { AppState: { addEventListener: () => ({ remove() {} }) } },
    'expo-audio': {
      AudioQuality: {}, IOSOutputFormat: {}, useAudioRecorder: () => native, setAudioModeAsync: async () => {},
      requestRecordingPermissionsAsync: () => { log.push('permission'); return permission(); },
    },
    '../services/speechService': {
      deleteRecording: (uri) => uri && log.push(`delete ${uri}`),
      transcribeRecording: (uri) => { log.push(`send ${uri}`); return transcribe(uri); },
    },
  });
  const heard = [];
  const hook = () => { cursor = 0; return useVoiceRecorder((text) => heard.push(text)); };
  hook();
  return { hook, log, heard, unmount: () => unmount() };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

test('the microphone is asked for on the first tap only, and two taps record once', async () => {
  const voice = voiceRecorder();
  assert.deepEqual(voice.log, []);
  await Promise.all([voice.hook().start(), voice.hook().start()]);
  assert.deepEqual(voice.log, ['permission', 'record']);
  assert.equal(voice.hook().listening, true);
  await Promise.all([voice.hook().stop(), voice.hook().stop()]);
  assert.deepEqual(voice.log.slice(2), ['stop', 'send file:///voice.m4a']);
  assert.deepEqual(voice.heard, ['ข้าวมันไก่ 1 จาน']);
  assert.deepEqual([voice.hook().listening, voice.hook().working], [false, false]);
});

test('a refused microphone and a failed answer explain themselves and allow another try', async () => {
  const refused = voiceRecorder({ permission: async () => ({ granted: false, canAskAgain: false }) });
  await refused.hook().start();
  assert.match(refused.hook().error, /การตั้งค่า/);
  assert.deepEqual(refused.log, ['permission']);

  const failed = voiceRecorder({ transcribe: async () => { throw new Error('ถอดเสียงไม่ได้'); } });
  await failed.hook().start();
  await failed.hook().stop();
  assert.equal(failed.hook().error, 'ถอดเสียงไม่ได้');
  assert.deepEqual(failed.heard, []);
  await failed.hook().start();
  assert.equal(failed.hook().listening, true);
  failed.unmount();
  await settle();
});

test('leaving stops the microphone, deletes the recording and sends nothing', async () => {
  const voice = voiceRecorder();
  await voice.hook().start();
  voice.hook().cancel();
  await settle();
  assert.deepEqual(voice.log, ['permission', 'record', 'stop', 'delete file:///voice.m4a']);
  assert.equal(voice.hook().listening, false);

  // Leaving while the permission question is still open.
  let answer;
  const asking = voiceRecorder({ permission: () => new Promise((resolve) => { answer = resolve; }) });
  const starting = asking.hook().start();
  asking.unmount();
  answer({ granted: true });
  await starting;
  assert.deepEqual(asking.log, ['permission']);

  // Leaving while the words are on their way: they must not land in the box later.
  let words;
  const late = voiceRecorder({ transcribe: () => new Promise((resolve) => { words = resolve; }) });
  await late.hook().start();
  const stopping = late.hook().stop();
  await settle();
  late.hook().cancel();
  words('ข้าวผัด');
  await stopping;
  assert.deepEqual(late.heard, []);
});

test('the recording is deleted from the phone whether or not it could be sent', async () => {
  for (const [status, data] of [[200, { text: 'ชาเย็น' }], [502, { error: 'ถอดเสียงไม่ได้' }], [0, null]]) {
    const deleted = [];
    const sent = [];
    const speech = load('services/speechService', {
      'react-native': { Platform: { OS: 'android' } },
      'expo-file-system': { File: class {
        constructor(uri) { this.uri = uri; this.exists = true; }
        async base64() { return 'AAAA'; }
        delete() { deleted.push(this.uri); }
      } },
      '../config': { API_BASE_URL: '/api' },
      './atlasService': {
        authHeaders: (headers) => headers,
        notifyUnauthorized() {},
        fetchWithTimeout: async (url, options) => {
          sent.push([url, JSON.parse(options.body)]);
          if (!status) throw new Error('offline');
          return { ok: status < 400, status, json: async () => data };
        },
      },
    });
    const result = speech.transcribeRecording('file:///voice.m4a');
    if (status === 200) assert.equal(await result, 'ชาเย็น');
    else await assert.rejects(result, status ? /ถอดเสียงไม่ได้/ : /offline/);
    assert.deepEqual(sent, [['/api/ai/transcribe', { audioBase64: 'AAAA', mimeType: 'audio/m4a' }]]);
    assert.deepEqual(deleted, ['file:///voice.m4a']);
  }
});
