// How well do the free backup models name Thai dishes? Sends labelled photos to one
// provider with the app's own scan prompt and counts how often the first answer is the
// right dish. Users see nothing, and the database isn't touched.
//
//   node scripts/measure-backup-scan.js --provider groq --photos <folder> [--count 30]
//        [--classifier http://127.0.0.1:8500]
//
// --provider is groq, cloudflare or openrouter; its keys must be in .env (docs/backup-scan.md).
// <folder> is ml/data (with prepared/manifest.csv and raw/, see ml/README.md); only its
// test split is used. --classifier also asks our own model (ml/serve.py) about the same
// photos. Answers are saved after each photo; run it again to continue.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { PROVIDERS, isSetUp, requestScan } = require('../server/backupScan');
const { DEFAULT_SCAN_PROMPT, parseScanJson } = require('../server/scanPrompt');
const { canonicalSpelling, rankFoodCandidates } = require('../server/foodMatching');
const { createShadowScanner } = require('../server/shadowScan');
const { sleep, writeJson } = require('./fetch-utils');

const ROOT = path.join(__dirname, '..');
const outFile = (provider) => path.join(ROOT, '.cache', `measure-scan-${provider}.json`);
// Free-plan pace: seconds to wait after a photo that used this many tokens.
const PAUSE_SECONDS = {
  groq: (tokens) => (tokens / 8000) * 60, // 8,000 tokens a minute
  cloudflare: () => 1,
  openrouter: () => 4, // 20 requests a minute
};
const TEST_TIMEOUT_MS = 60_000;
const MAX_WAIT_SECONDS = 180; // a longer wait means the daily limit is used up
const MAX_TRIES = 4;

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
  return { right: sameFood || names.some((name) => bare(name) === bare(label.nameTh)), food: first?.nameTh || null };
}

const percent = (n, of) => (of ? `${n}/${of} (${Math.round((n / of) * 100)}%)` : '-');

function report(rows, labels, model) {
  const both = rows.filter((row) => row.ours);
  const wrong = rows.filter((row) => !row.right);
  return [
    `# ${model} กับรูปอาหารไทย ${rows.length} รูป`,
    '',
    `ชื่อถูกตั้งแต่รายการแรก: ${percent(rows.filter((row) => row.right).length, rows.length)}`,
    ...(both.length ? [`โมเดลของเรา บนรูปเดียวกัน: ${percent(both.filter((row) => row.ours.right).length, both.length)}`] : []),
    `ใช้เฉลี่ย ${Math.round(rows.reduce((sum, row) => sum + (row.tokens || 0), 0) / (rows.length || 1))} token ต่อรูป`,
    ...(wrong.length ? [
      '', '## รูปที่นับว่าผิด (ควรตรวจด้วยตา บางรูปอาจแค่เรียกคนละชื่อ)', '',
      '| รูป | คำตอบที่ถูก | โมเดลตอบ |', '| --- | --- | --- |',
      ...wrong.map((row) => `| ${row.file} | ${labels[row.label].nameTh} | ${row.error || row.names.join(' + ') || 'ไม่พบอาหาร'} |`),
    ] : []),
  ].join('\n');
}

async function ask(provider, base64) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const answer = await requestScan(provider, {
        env: process.env, prompt: DEFAULT_SCAN_PROMPT, base64, mimeType: 'image/jpeg', timeoutMs: TEST_TIMEOUT_MS,
      });
      const parsed = parseScanJson(answer.candidates[0].content.parts[0].text);
      return { items: Array.isArray(parsed.items) ? parsed.items : [], tokens: answer.usageMetadata.totalTokenCount || 0 };
    } catch (error) {
      if ([401, 403].includes(error.status)) throw new Error(`${provider} ไม่รับ key นี้ ตรวจ ${PROVIDERS[provider].env.join(' และ ')} ใน .env`);
      const usedUp = error.status === 429 && (error.retryAfterSeconds > MAX_WAIT_SECONDS || /daily|per day/i.test(error.message));
      if (usedUp) throw new Error('โควตาวันนี้หมดแล้ว รันคำสั่งเดิมอีกครั้งพรุ่งนี้เพื่อทำต่อ');
      if (attempt >= MAX_TRIES) {
        // Answers that can't be used count as wrong; connection trouble and limits must not.
        if (error instanceof SyntaxError || /empty answer|cut off/.test(error.message) || (error.status === 400 && /json/i.test(error.message))) return { items: [], tokens: 0, error: 'คำตอบใช้ไม่ได้' };
        throw error;
      }
      await sleep((error.retryAfterSeconds || 10 * attempt) * 1000);
    }
  }
}

async function main(argv = process.argv.slice(2)) {
  const value = (flag, fallback) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : fallback);
  const folder = value('--photos');
  const count = Number(value('--count', 30));
  const provider = value('--provider');
  if (!Object.hasOwn(PROVIDERS, provider || '')) throw new Error(`--provider must be ${Object.keys(PROVIDERS).join(', ')}`);
  const { model, env: keys } = PROVIDERS[provider];
  if (!folder) throw new Error('--photos <folder> is required');
  if (!Number.isInteger(count) || count < 1) throw new Error('--count needs a whole number of 1 or more');
  if (!isSetUp(provider, process.env)) throw new Error(`ยังไม่มี ${keys.join(' และ ')} ใน .env`);

  const { labels } = JSON.parse(fs.readFileSync(path.join(ROOT, 'ml', 'label-map.json'), 'utf8'));
  const foods = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'foods.json'), 'utf8')).filter((food) => !food.duplicateOf);
  const photos = pickPhotos(fs.readFileSync(path.join(folder, 'prepared', 'manifest.csv'), 'utf8'), labels, count);
  const askOurs = createShadowScanner({ url: value('--classifier', ''), timeoutMs: TEST_TIMEOUT_MS });
  const out = outFile(provider);
  const saved = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
  const done = saved.model === model ? saved.rows : {};

  for (const [index, photo] of photos.entries()) {
    if (done[photo.file]) continue;
    // The original photo: the prepared copies are shrunk for our own model.
    const base64 = fs.readFileSync(path.join(folder, 'raw', photo.source)).toString('base64');
    const { items, tokens, error } = await ask(provider, base64);
    const verdict = judge(items[0], labels[photo.label], foods);
    const ours = await askOurs(base64, 'image/jpeg');
    done[photo.file] = {
      file: photo.file, label: photo.label, ...verdict, names: items.map((item) => item.name_th), tokens, error,
      ours: ours?.status === 'ok' ? { label: ours.predictions[0].label, right: ours.predictions[0].label === photo.label } : undefined,
    };
    writeJson(out, { model, rows: done });
    console.log(`${index + 1}/${photos.length} ${verdict.right ? '✓' : '✗'} ${labels[photo.label].nameTh} → ${items[0]?.name_th || error || '-'}`);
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
