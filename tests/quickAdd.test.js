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

/** Renders the Scan screen without a DOM; `props(name)` are the props a component got. */
function scanScreen({ parse, save = async () => {}, user = { id: 'u1' }, profile = { age: 30 }, demo = false, trial }) {
  const picked = [];
  const picker = {
    requestCameraPermissionsAsync: async () => { picked.push('camera'); return { granted: true }; },
    launchCameraAsync: async () => (demo ? { assets: [{ uri: 'photo' }] } : { canceled: true }),
  };
  const state = [];
  const refs = [];
  let cursor;
  let refCursor;
  let elements;
  const named = (name) => new Proxy({ default: name }, { get: (target, key) => (key === '__esModule' ? true : target[key]) });
  const components = Object.fromEntries([
    'PrimaryButton', 'FoodResultList', 'Card', 'FoodScanReview', 'Banner', 'OfflineState', 'ScreenHeader', 'ScreenScroll', 'EntryDayPicker', 'QuickAddCard', 'AdultConfirm',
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
    '../components/AppText': { Text: 'Text' },
    '../theme/colors': { colors: {}, spacing: {} },
    '../style/screens/ScanScreenStyles': { __esModule: true, default: {} },
    '../components/MealChips': { __esModule: true, default: 'MealChips', MEAL_LABEL: { dinner: 'มื้อเย็น', lunch: 'มื้อเที่ยง' }, defaultMealForNow: () => 'lunch' },
    '../context/AppContext': { useApp: () => ({ user }) },
    '../data/useUserData': { useFoodLogActions: () => ({ addFoodLog: save }), useProfile: () => ({ profile }) },
    '../data/demoData': { isDemoUser: () => demo },
    '../services/atlasService': { isOfflineError: () => false },
    '../services/mealTextService': { parseMealText: parse },
    '../services/aiVisionService': { prepareScanImage: async () => ({ base64: 'AA', mimeType: 'image/jpeg' }), analyzeFoodImageTrial: trial },
    'expo-image-picker': picker,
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
  const all = (name) => { render(); return elements.filter(([type]) => type === name).map(([, props]) => props); };
  return { render, all, picked, props: (name) => all(name)[0] };
}

const cameraButton = (screen) => screen.all('PrimaryButton').find(({ icon }) => icon === 'camera');

test('under 18: the scan buttons and voice give way to the reason, and typing still works', async () => {
  const groups = { groups: [group], unsure: true, aiUnavailable: false };
  for (const [age, allowed] of [[17, false], [18, true], [undefined, false]]) {
    const screen = scanScreen({ parse: async () => groups, profile: { age } });
    const card = screen.props('QuickAddCard');
    assert.equal(card.voiceAccountId, allowed ? 'u1' : null);
    assert.equal(/18/.test(card.aiProblem), !allowed);
    assert.equal(screen.all('Text').some(({ children }) => /18/.test(children.join(''))), !allowed);
    assert.equal(screen.all('PrimaryButton').length, allowed ? 2 : 0); // camera and photo library
    await cameraButton(screen)?.onPress();
    assert.deepEqual(screen.picked, allowed ? ['camera'] : []);
    if (allowed) continue;
    screen.props('QuickAddCard').onChangeText('ชาเย็น');
    await screen.props('QuickAddCard').onSubmit();
    assert.ok(screen.props('FoodScanReview'));
    assert.ok(!screen.all('Banner').some(({ message }) => message.includes('AI')), 'the AI is not said to be broken');
  }
});

test('the demo scans only after the tick, and passes it on', async () => {
  const sent = [];
  const screen = scanScreen({ demo: true, trial: async (...args) => { sent.push(args[2]); throw new Error('stop here'); } });
  const camera = () => cameraButton(screen);
  assert.equal(camera().disabled, true);
  await camera().onPress(); // refused even if the press gets through
  assert.deepEqual(screen.picked, []);
  screen.props('AdultConfirm').onChange(true);
  assert.equal(camera().disabled, false);
  const quiet = console.error;
  console.error = () => {};
  await camera().onPress();
  await new Promise((resolve) => setTimeout(resolve, 5));
  console.error = quiet;
  assert.deepEqual(sent, [{ adultConfirmed: true }]);
});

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
