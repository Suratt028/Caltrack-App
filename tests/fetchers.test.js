// The scripts/fetch-*.js downloaders: parsing, quality checks, resuming, and never
// replacing a good snapshot with a failed one. No test here uses the internet.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const { once } = require('events');

const off = require('../scripts/fetch-openfoodfacts');
const inmu = require('../scripts/fetch-inmu');
const usda = require('../scripts/fetch-usda');
const { assertNotShrinking, withRetry, writeJson } = require('../scripts/fetch-utils');

let dir;
before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fetchers-')); });
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const label = (values, extra = {}) => ({
  per: '100g',
  preparation: 'as_sold',
  nutrients: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { source: 'packaging', value }])),
  ...extra,
});
const noodles = (patch = {}, values = {}) => ({
  code: '8850000000017',
  product_name: 'บะหมี่กึ่งสำเร็จรูป รสต้มยำ',
  product_name_en: 'Instant noodles tom yum',
  categories_tags: ['en:noodles'],
  countries_tags: ['en:thailand'],
  last_modified_t: 100,
  nutrition: { aggregated_set: label({ 'energy-kcal': 450, proteins: 8, fat: 17, carbohydrates: 65, fiber: 2, sodium: 1.5, ...values }) },
  ...patch,
});

test('OFF: a Thai label becomes a row in our schema with its source', () => {
  const { row } = off.toRow(noodles(), '2026-12-23T00:00:00.000Z');
  assert.equal(row.foodId, 'OFF-8850000000017');
  assert.equal(row.nameTh, 'บะหมี่กึ่งสำเร็จรูป รสต้มยำ');
  assert.equal(row.nameEn, 'Instant noodles tom yum');
  assert.equal(row.foodGroupEn, 'Cereals and their products');
  assert.deepEqual([row.kcal, row.protein_g, row.fat_g, row.carbTotal_g, row.carbAvailable_g, row.sodium_mg], [450, 8, 17, 65, 63, 1500]);
  assert.equal(row.sourceRef.fetchedAt, '2026-12-23T00:00:00.000Z');
  assert.match(row.sourceRef.url, /8850000000017$/);
});

test('OFF: fibre is only subtracted on Thai labels, and a guess is marked', () => {
  const foreign = off.toRow(noodles({ code: '4000000000019' })).row;
  assert.equal(foreign.carbAvailable_g, 65);
  assert.ok(!('carbTotal_g' in foreign));
  assert.deepEqual(off.toRow(noodles({}, { fiber: undefined })).row.estimated, ['carbAvailable_g']);
});

test('OFF: values that are estimated or impossible are left out', () => {
  const product = noodles({}, { sodium: 111.3 }); // mg typed as g
  product.nutrition.aggregated_set.nutrients.iron = { source: 'estimate', value: 0.002 };
  const { row } = off.toRow(product);
  assert.ok(!('sodium_mg' in row));
  assert.ok(!('iron_mg' in row));
});

test('OFF: products with missing or contradictory energy are skipped', () => {
  assert.match(off.toRow(noodles({}, { fat: undefined })).skip, /missing fat/);
  assert.match(off.toRow(noodles({}, { 'energy-kcal': 1880 })).skip, /kcal per 100 g/);
  assert.match(off.toRow(noodles({}, { 'energy-kcal': 100 })).skip, /macros add up/);
  assert.match(off.toRow(noodles({ product_name: '', product_name_en: '' })).skip, /name/);
});

test('OFF: the CSV export maps to the same row; no Thai name is reported, not invented', () => {
  const header = ['code', 'product_name', 'countries_tags', 'last_modified_t', 'energy-kcal_100g', 'proteins_100g', 'fat_100g', 'carbohydrates_100g', 'fiber_100g'];
  const record = off.csvRecord(header, ['8850000000017', 'Rice crackers', 'en:thailand,en:france', '5', '400', '7', '4', '84', ''].join('\t'));
  assert.ok(off.isThaiProduct(record));
  const { row } = off.toRow(record);
  assert.equal(row.nameEn, 'Rice crackers');
  assert.ok(!('nameTh' in row));
  assert.ok(!('fiber_g' in row));
});

const writeExport = (name, products) => {
  const file = path.join(dir, name);
  fs.writeFileSync(file, zlib.gzipSync(products.map((p) => JSON.stringify(p)).join('\n')));
  return file;
};

test('OFF: newer edits replace or remove rows, older ones and other countries are ignored', async () => {
  const snapshot = { foods: [] };
  const abroad = noodles({ code: '3000000000018', countries_tags: ['en:france'] });
  const first = await off.addExport(snapshot, writeExport('a.json.gz', [noodles(), abroad]), 'now');
  assert.deepEqual([first.seen, first.saved], [1, 1]);
  await off.addExport(snapshot, writeExport('b.json.gz', [noodles({ last_modified_t: 50 }, { proteins: 9 })]), 'now');
  assert.equal(snapshot.foods[0].protein_g, 8);
  await off.addExport(snapshot, writeExport('c.json.gz', [noodles({ last_modified_t: 200 }, { proteins: 9 })]), 'now');
  assert.equal(snapshot.foods[0].protein_g, 9);
  await off.addExport(snapshot, writeExport('d.json.gz', [noodles({ last_modified_t: 300 }, { fat: undefined })]), 'now');
  assert.equal(snapshot.foods.length, 0);
});

test('OFF: a cut-off export is an error, not a short result', async () => {
  const file = writeExport('cut.json.gz', Array.from({ length: 500 }, (_, i) => noodles({ code: String(8850000000000 + i), note: Math.random() })));
  fs.truncateSync(file, Math.floor(fs.statSync(file).size / 2));
  await assert.rejects(off.addExport({ foods: [] }, file, 'now'), /could not be read to the end/);
});

test('OFF: an interrupted download continues, and restarts when the file changed', async () => {
  const content = Buffer.from('0123456789'.repeat(100));
  const ranges = [];
  const server = http.createServer((req, res) => {
    ranges.push(req.headers.range || null);
    const from = Number(/bytes=(\d+)-/.exec(req.headers.range || '')?.[1] || 0);
    res.writeHead(from ? 206 : 200);
    res.end(content.subarray(from));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const cache = path.join(dir, 'cache');
    const file = { name: 'x.gz', url: `http://127.0.0.1:${server.address().port}/x`, size: content.length, etag: 'v1' };
    fs.mkdirSync(cache);
    fs.writeFileSync(path.join(cache, 'x.gz.etag'), 'v1');
    fs.writeFileSync(path.join(cache, 'x.gz.part'), content.subarray(0, 400));
    assert.deepEqual(fs.readFileSync(await off.download(file, cache)), content);
    await off.download(file, cache); // cached: no request
    fs.writeFileSync(path.join(cache, 'x.gz.part'), 'old version');
    assert.deepEqual(fs.readFileSync(await off.download({ ...file, etag: 'v2' }, cache)), content);
    assert.deepEqual(ranges, ['bytes=400-', null]);
  } finally {
    server.close();
  }
});

test('a failed fetch never replaces a good snapshot', () => {
  const file = path.join(dir, 'snapshot.json');
  const foods = (n) => ({ foods: Object.fromEntries(Array.from({ length: n }, (_, i) => [i, {}])) });
  assertNotShrinking(file, foods(1)); // nothing saved yet
  writeJson(file, foods(100));
  assertNotShrinking(file, foods(95));
  assert.throws(() => assertNotShrinking(file, foods(50)), /only 50 foods/);
  assertNotShrinking(file, foods(50), { force: true });
  assert.throws(() => assertNotShrinking(file, foods(0), { force: true }), /nothing fetched/);
});

test('INMU: a food page is parsed; a page without a food code has none', () => {
  const page = `<p>Food Code: A6 Thai name: ข้าวกล้อง English name: Rice, brown Scientific name: Oryza sativa Save as PDF</p>
    <table><tr><td>Energy, by calculation</td><td>kcal</td><td>1,365</td></tr>
    <tr><td>Calcium</td><td>mg</td><td>-</td></tr></table>`;
  const food = inmu.parseDetail(page);
  assert.deepEqual([food.code, food.thai, food.scientific], ['A6', 'ข้าวกล้อง', 'Oryza sativa']);
  assert.deepEqual(food.values, { kcal: 1365, calcium_mg: null });
  const lessThan = inmu.parseDetail('<p>Food Code: N126 Thai name: ก English name: Creamer, protein<10 g<br>Scientific name: - Save as PDF</p>');
  assert.equal(lessThan.english, 'Creamer, protein<10 g');
  assert.equal(inmu.parseDetail('<h1>Service unavailable</h1>').code, null);
});

test('INMU: progress files from before empty ids were saved still load', () => {
  assert.deepEqual(inmu.readPartial({ 129: { inmuId: 129 } }), { foods: { 129: { inmuId: 129 } }, misses: [] });
  assert.deepEqual(inmu.readPartial({ foods: {}, misses: [1] }), { foods: {}, misses: [1] });
});

test('USDA: available carbohydrate is marked estimated when fibre is not reported', () => {
  const food = (nutrients) => ({
    fdcId: 1, description: 'Food', dataType: 'Foundation',
    foodNutrients: Object.entries(nutrients).map(([number, amount]) => ({ nutrient: { number }, amount })),
  });
  const pick = { nameTh: 'อาหาร', group: 'fruit' };
  const measured = usda.toRow(food({ 205: 20, 291: 3 }), pick);
  assert.equal(measured.carbAvailable_g, 17);
  assert.ok(!('estimated' in measured));
  assert.deepEqual(usda.toRow(food({ 205: 20 }), pick).estimated, ['carbAvailable_g']);
});

test('retries cover dropped connections and server errors, not refusals', async () => {
  let calls = 0;
  const failing = (times, status) => async () => {
    calls += 1;
    if (calls <= times) throw Object.assign(new Error('no'), { status });
    return 'ok';
  };
  assert.equal(await withRetry(failing(2, 503), { delayMs: 1 }), 'ok');
  assert.equal(calls, 3);
  calls = 0;
  await assert.rejects(withRetry(failing(9, 429), { delayMs: 1 }));
  assert.equal(calls, 1);
});
