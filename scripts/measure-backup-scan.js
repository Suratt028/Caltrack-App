// How well do the free backup models name Thai dishes? Sends labelled photos to one
// provider with the app's own scan prompt and counts how often the first answer is the
// right dish. Users see nothing, and the database isn't touched.
//
//   node scripts/measure-backup-scan.js --provider groq --photos <folder> [--count 30]
//        [--model gemini-3.5-flash-lite] [--thinking low] (both for gemini only)
//        [--skip 30] [--prompt full|short] [--classifier http://127.0.0.1:8500]
//
// --prompt picks the full instructions Gemini gets or the short ones the backups get
// (the default follows the provider). --skip leaves out the first photos, for a second set.
// --provider is groq, cloudflare, openrouter, or gemini (the app's main model, to compare
// with; uses your Gemini quota). Its keys must be in .env (docs/backup-scan.md).
// <folder> is ml/data (with prepared/manifest.csv and raw/, see ml/README.md); only its
// test split is used. --classifier also asks our own model (ml/serve.py) about the same
// photos. Answers are saved after each photo; run it again to continue.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { PROVIDERS, requestScan } = require('../server/backupScan');
const { DEFAULT_SCAN_PROMPT, SHORT_RESPONSE_SCHEMA, SHORT_SCAN_PROMPT, geminiScanBody, parseScanJson } = require('../server/scanPrompt');
const { canonicalSpelling, rankFoodCandidates } = require('../server/foodMatching');
const { createShadowScanner } = require('../server/shadowScan');
const { sleep, writeJson } = require('./fetch-utils');

const ROOT = path.join(__dirname, '..');
const outFile = (provider, prompt) => path.join(ROOT, '.cache', `measure-scan-${provider}${prompt === 'full' ? '' : `-${prompt}`}.json`);
// Free-plan pace: seconds to wait after a photo that used this many tokens.
const PAUSE_SECONDS = {
  groq: () => 60, // 1,000 output tokens a minute: about one photo
  cloudflare: () => 1,
  openrouter: () => 4, // 20 requests a minute
  gemini: () => 7,
};
const flagValue = (flag) => (process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : '');
const GEMINI_THINKING = flagValue('--thinking'); // empty = what the app uses
const GEMINI_MODEL = flagValue('--model') || String(process.env.GEMINI_SCAN_MODELS || 'gemini-3.6-flash').split(',')[0].trim();
const SOURCES = { ...PROVIDERS, gemini: { env: ['GEMINI_API_KEY'], model: GEMINI_MODEL } };

/** The same request the scan route sends, once, without the fallback model. */
async function requestGemini({ env, prompt, base64, mimeType, timeoutMs }) {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify(geminiScanBody(GEMINI_MODEL, prompt, base64, mimeType, GEMINI_THINKING || undefined)),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const delay = data?.error?.details?.find((detail) => detail.retryDelay)?.retryDelay;
    throw Object.assign(new Error(data?.error?.message || `Gemini HTTP ${response.status}`), {
      status: response.status, retryAfterSeconds: parseFloat(delay) || null,
    });
  }
  if (!data?.candidates?.[0]?.content?.parts?.[0]?.text) throw new Error('gemini: empty answer');
  return data;
}
const TEST_TIMEOUT_MS = 60_000;
const MAX_WAIT_SECONDS = 180; // a longer wait means the daily limit is used up
const MAX_TRIES = 4; // connection trouble
const MAX_WAITS = 8; // per photo, for the per-minute limits

/** `count` test photos spread evenly over the dishes that have an exact match in the food file. */
function pickPhotos(manifest, labels, count) {
  const byLabel = new Map();
  for (const line of manifest.replace(/^\ufeff/, '').split(/\r?\n/).slice(1)) {
    const [file, label, split, , source] = line.split(',');
    if (split !== 'test' || !labels[label]?.foods.some((food) => food.match === 'exact')) continue;
    byLabel.set(label, [...(byLabel.get(label) || []), { file, label, source }]);
  }
  const lists = [...byLabel.values()];
  const picked = [];
  for (let round = 0; picked.length < count && lists.some((list) => list[round]); round += 1) {
    for (const list of lists) if (list[round] && picked.length < count) picked.push(list[round]);
  }
  return picked;
}

const bare = (name) => canonicalSpelling(name).replace(/[\s,()./-]+/g, '');

/** Is this scan item the labelled dish? By the food the app would match, or by its name. */
function judge(item, label, foods) {
  const names = [item?.name_th, ...(Array.isArray(item?.aliases) ? item.aliases : [])].filter((name) => typeof name === 'string' && name.trim());
  if (!names.length) return { right: false, food: null };
  const right = new Set(label.foods.filter((food) => food.match === 'exact').map((food) => String(food.foodId)));
  const [first] = rankFoodCandidates(foods, names[0], item.name_en || '', 1, { aliases: names.slice(1) });
  const sameFood = Boolean(first) && right.has(String(first.foodId));
  return { right: sameFood || names.some((name) => bare(name) === bare(label.nameTh)), food: first?.nameTh || null, foodId: first ? String(first.foodId) : null };
}

/** The first name is the labelled dish plus details ("ผัดไทย, กุ้ง" for ผัดไทย): right dish, other variant. */
const isVariant = (row, labels) => bare(row.names[0]).startsWith(bare(labels[row.label].nameTh));

const percent = (n, of) => (of ? `${n}/${of} (${Math.round((n / of) * 100)}%)` : '-');

function report(rows, labels, model) {
  const times = rows.map((row) => row.ms).filter(Number.isFinite).sort((a, b) => a - b);
  const seconds = (ms) => (ms / 1000).toFixed(1);
  const both = rows.filter((row) => row.ours);
  const wrong = rows.filter((row) => !row.right && !isVariant(row, labels));
  const answers = (row) => row.names.map((name) => String(name).slice(0, 80)).join(' + ');
  return [
    `# ${model} กับรูปอาหารไทย ${rows.length} รูป`,
    '',
    `แอปจะเลือกอาหารถูกให้เลย: ${percent(rows.filter((row) => row.right).length, rows.length)}`,
    `เมนูถูก รวมที่ระบุคนละแบบ เช่น "ผัดไทย, กุ้ง": ${percent(rows.length - wrong.length, rows.length)}`,
    ...(both.length ? [`โมเดลของเรา บนรูปเดียวกัน: ${percent(both.filter((row) => row.ours.right).length, both.length)}`] : []),
    `ใช้เฉลี่ย ${Math.round(rows.reduce((sum, row) => sum + (row.tokens || 0), 0) / (rows.length || 1))} token ต่อรูป`,
    ...(times.length ? [`เวลาตอบ: ค่ากลาง ${seconds(times[Math.floor(times.length / 2)])} วินาที ช้าสุด ${seconds(times.at(-1))} วินาที`] : []),
    ...(wrong.length ? [
      '', '## รูปที่นับว่าผิด (ควรตรวจด้วยตา บางรูปอาจแค่เรียกคนละชื่อ)', '',
      '| รูป | คำตอบที่ถูก | โมเดลตอบ |', '| --- | --- | --- |',
      ...wrong.map((row) => `| ${row.file} | ${labels[row.label].nameTh} | ${row.error || answers(row) || 'ไม่พบอาหาร'} |`),
    ] : []),
  ].join('\n');
}

async function ask(provider, base64, { prompt, schema }) {
  let failures = 0;
  let waits = 0;
  for (;;) {
    try {
      const startedAt = Date.now();
      const photo = { env: process.env, prompt, schema, base64, mimeType: 'image/jpeg', timeoutMs: TEST_TIMEOUT_MS };
      const answer = provider === 'gemini' ? await requestGemini(photo) : await requestScan(provider, photo);
      const ms = Date.now() - startedAt;
      const parsed = parseScanJson(answer.candidates[0].content.parts[0].text);
      return { items: Array.isArray(parsed.items) ? parsed.items : [], tokens: answer.usageMetadata?.totalTokenCount || 0, ms };
    } catch (error) {
      // An answer the app couldn't use is a wrong answer. It isn't asked again: users
      // get the first one, so a second chance would flatter the model.
      const unusable = error instanceof SyntaxError || /empty answer|cut off/.test(error.message)
        || (error.status === 400 && /json/i.test(error.message));
      if (unusable) return { items: [], tokens: 0, error: `คำตอบใช้ไม่ได้ (${error.message.slice(0, 60)})` };
      if ([401, 403].includes(error.status)) throw new Error(`${provider} ไม่รับ key นี้ ตรวจ ${SOURCES[provider].env.join(' และ ')} ใน .env`);
      if (error.status === 429) {
        const usedUp = error.retryAfterSeconds > MAX_WAIT_SECONDS || /daily|per day/i.test(error.message);
        waits += 1;
        if (usedUp || waits > MAX_WAITS) throw new Error(`ติดขีดจำกัดของ ${provider} รันคำสั่งเดิมอีกครั้งภายหลังเพื่อทำต่อ (${error.message.slice(0, 160)})`);
        await sleep((error.retryAfterSeconds || 30) * 1000 + 1000);
        continue;
      }
      failures += 1;
      if (failures >= MAX_TRIES) throw error;
      await sleep(10_000 * failures);
    }
  }
}

async function main(argv = process.argv.slice(2)) {
  const value = (flag, fallback) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : fallback);
  const folder = value('--photos');
  const count = Number(value('--count', 30));
  const skip = Number(value('--skip', 0));
  const provider = value('--provider');
  if (!Object.hasOwn(SOURCES, provider || '')) throw new Error(`--provider must be ${Object.keys(SOURCES).join(', ')}`);
  const style = value('--prompt', provider === 'gemini' ? 'full' : 'short');
  if (!['full', 'short'].includes(style)) throw new Error('--prompt must be full or short');
  const { model, env: keys } = SOURCES[provider];
  if (!folder) throw new Error('--photos <folder> is required');
  if (!Number.isInteger(count) || count < 1) throw new Error('--count needs a whole number of 1 or more');
  if (!keys.every((key) => process.env[key])) throw new Error(`ยังไม่มี ${keys.join(' และ ')} ใน .env`);

  const { labels } = JSON.parse(fs.readFileSync(path.join(ROOT, 'ml', 'label-map.json'), 'utf8'));
  const foods = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'foods.json'), 'utf8')).filter((food) => !food.duplicateOf);
  const photos = pickPhotos(fs.readFileSync(path.join(folder, 'prepared', 'manifest.csv'), 'utf8'), labels, skip + count).slice(skip);
  const task = style === 'full' ? { prompt: DEFAULT_SCAN_PROMPT } : { prompt: SHORT_SCAN_PROMPT, schema: SHORT_RESPONSE_SCHEMA };
  const askOurs = createShadowScanner({ url: value('--classifier', ''), timeoutMs: TEST_TIMEOUT_MS });
  // Each Gemini setting keeps its own answers, so they can be compared and continued.
  const setting = [flagValue('--model'), GEMINI_THINKING].filter(Boolean).join('-');
  const out = outFile(setting && provider === 'gemini' ? `gemini-${setting}` : provider, style);
  const saved = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
  const done = saved.model === model ? saved.rows : {};

  for (const [index, photo] of photos.entries()) {
    if (done[photo.file]) continue;
    // The original photo: the prepared copies are shrunk for our own model.
    const base64 = fs.readFileSync(path.join(folder, 'raw', photo.source)).toString('base64');
    const { items, tokens, ms, error } = await ask(provider, base64, task);
    const verdict = judge(items[0], labels[photo.label], foods);
    const ours = await askOurs(base64, 'image/jpeg');
    done[photo.file] = {
      file: photo.file, label: photo.label, ...verdict, names: items.map((item) => item.name_th), tokens, ms, error,
      ours: ours?.status === 'ok' ? { label: ours.predictions[0].label, right: ours.predictions[0].label === photo.label } : undefined,
    };
    writeJson(out, { model, rows: done });
    console.log(`${index + 1}/${photos.length} ${verdict.right ? '✓' : '✗'} ${labels[photo.label].nameTh} → ${(items[0]?.name_th || error || '-').slice(0, 80)}`);
    await sleep(Math.max(1, PAUSE_SECONDS[provider](tokens)) * 1000);
  }
  console.log(`\n${report(photos.map((photo) => done[photo.file]), labels, model)}`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Measurement stopped:', error.message);
    process.exit(1);
  });
}

module.exports = { judge, pickPhotos, report };
