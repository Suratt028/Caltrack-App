// Collects packaged foods sold in or made in Thailand from Open Food Facts' bulk
// exports and maps them to our dataset shape. Nothing is written to our database.
//
//   node scripts/fetch-openfoodfacts.js                  the newest daily change file (~20-80 MB)
//   node scripts/fetch-openfoodfacts.js --deltas 14      up to 14 days of changes
//   node scripts/fetch-openfoodfacts.js --full --yes     the whole database as CSV (~1.6 GB)
//   node scripts/fetch-openfoodfacts.js --file <path>    a .json.gz / .csv.gz downloaded earlier
//
// Downloads over 100 MB in total need --yes. Files are fetched one at a time and
// kept in .cache/openfoodfacts; an interrupted download continues where it
// stopped, and files already read are skipped (--again reads them once more).
// Rows add up in data/openfoodfacts/off-foods.json; a newer edit replaces an older one.
//
// Why exports and not the API: robots.txt disallows /api, and Open Food Facts asks
// for the exports when reading more than a few hundred products.
//
// Licence: Open Database License (ODbL) 1.0. Credit "Open Food Facts" with a link,
// and share any adapted database under the ODbL. Keep these rows in their own file:
// mixing them into a table with INMU data (non-commercial) would put two conflicting
// licences on one database. See docs/data-sources.md.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const readline = require('readline');
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');
const { sleep, fetchWithTimeout, withRetry, writeJson } = require('./fetch-utils');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'openfoodfacts', 'off-foods.json');
const CACHE = path.join(ROOT, '.cache', 'openfoodfacts');
const BASE = 'https://static.openfoodfacts.org/data';
const CSV_NAME = 'en.openfoodfacts.org.products.csv.gz';
// Open Food Facts asks for "AppName/Version (contact email)"; set your own in .env.
const userAgent = () => process.env.OFF_USER_AGENT || 'ThaiFoodDataFetcher/1.0';
const DELAY_MS = 2000; // between requests
const CONFIRM_ABOVE_MB = 100;
const DOWNLOAD_TIMEOUT_MS = 6 * 60 * 60 * 1000;

const THAI_TEXT = /[\u0E00-\u0E7F]/;
const THAI_BARCODE = /^885\d{10}$/; // GS1 Thailand

// Open Food Facts category → our food group, first match wins.
const GROUPS = [
  [/noodle|rice|cereal|bread|pasta|flour|oat/, 'ธัญพืชและผลิตภัณฑ์', 'Cereals and their products'],
  [/chocolate|candies|confection|biscuit|cake|dessert|ice-cream|pastr/, 'ขนมหวานและขนมอบ', 'Desserts and Bakeries'],
  [/sauce|condiment|seasoning|spice|curry-paste|dressing|vinegar|fats|oils/, 'เครื่องเทศและเครื่องปรุงรส', 'Spices and condiments'],
  [/plant-based-milk|soy-milk/, 'อื่นๆ ของทอด เครื่องดื่ม', 'Miscellaneous (Fried foods, beverages)'],
  [/yogh?urt|cheese|dairies|milks/, 'นมและผลิตภัณฑ์', 'Milk and its products'],
  [/fish|seafood|tuna|shrimp|sardine/, 'ปลา กุ้ง สัตว์น้ำอื่นๆ และผลิตภัณฑ์', 'Finfish, shellfish, aquatic animals and their products'],
  [/meat|sausage|poultr|pork|chicken|beef/, 'เนื้อสัตว์ เป็ด ไก่ และผลิตภัณฑ์', 'Meat, poultry and their products'],
  [/nuts|legume|seeds|bean/, 'ถั่วเมล็ดแห้ง พืชเมล็ด ผลไม้เปลือกแข็ง', 'Pulses, seeds, nuts and their products'],
];
const OTHER_GROUP = ['อื่นๆ ของทอด เครื่องดื่ม', 'Miscellaneous (Fried foods, beverages)'];

// Our field → [their nutrient, factor from their gram value].
const NUTRIENTS = {
  protein_g: ['proteins', 1],
  fat_g: ['fat', 1],
  fiber_g: ['fiber', 1],
  sugar_g: ['sugars', 1],
  sodium_mg: ['sodium', 1000],
  calcium_mg: ['calcium', 1000],
  iron_mg: ['iron', 1000],
  potassium_mg: ['potassium', 1000],
  cholesterol_mg: ['cholesterol', 1000],
  vitaminC_mg: ['vitamin-c', 1000],
};
const CORE = ['energy-kcal', 'proteins', 'fat', 'carbohydrates'];
const MAX_SODIUM_G = 40; // pure salt is 39 g sodium per 100 g; more means mg typed as g
const MAX_KCAL = 900;
const MAX_MACROS_G = 105;

const round2 = (v) => Math.round(v * 100) / 100;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const text = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const list = (v) => (Array.isArray(v) ? v : String(v || '').split(',').filter(Boolean));

/** Per-100 values printed on the pack, in grams (kcal for energy), whatever the export format. */
function labelNutrients(product) {
  const set = product.nutrition?.aggregated_set;
  if (set?.nutrients) {
    const values = {};
    for (const [name, entry] of Object.entries(set.nutrients)) {
      // "estimate" values are computed from the ingredient list, not read from the label.
      if (entry && entry.source !== 'estimate' && isNum(entry.value)) values[name] = entry.value;
    }
    return { values, per: set.per || '100g', preparation: set.preparation || 'as_sold' };
  }
  const values = {};
  for (const name of [...CORE, ...Object.values(NUTRIENTS).map(([key]) => key)]) {
    const raw = product.nutriments?.[`${name}_100g`];
    if (raw !== '' && raw != null && Number.isFinite(Number(raw))) values[name] = Number(raw);
  }
  return { values, per: null, preparation: null };
}

/** Why a product's numbers can't be trusted, or null. */
function nutritionProblem(values) {
  const missing = CORE.filter((name) => !isNum(values[name]));
  if (missing.length) return `missing ${missing.join(', ')}`;
  const [kcal, protein, fat, carbs] = CORE.map((name) => values[name]);
  if ([kcal, protein, fat, carbs].some((v) => v < 0)) return 'negative value';
  if (kcal > MAX_KCAL) return `${round2(kcal)} kcal per 100 g`;
  if (protein + fat + carbs > MAX_MACROS_G) return `${round2(protein + fat + carbs)} g of macros per 100 g`;
  const expected = protein * 4 + carbs * 4 + fat * 9;
  if (Math.abs(kcal - expected) > Math.max(25, expected * 0.2)) {
    return `${round2(kcal)} kcal but the macros add up to ${round2(expected)}`;
  }
  return null;
}

function isThaiProduct(product) {
  return THAI_BARCODE.test(String(product.code || '')) || list(product.countries_tags).includes('en:thailand');
}

/**
 * One export record → { row } or { skip: reason }. Rows without a Thai name come
 * back with `nameTh` missing; they need one before they can enter the dataset.
 */
function toRow(product, fetchedAt) {
  const { values, per, preparation } = labelNutrients(product);
  const problem = nutritionProblem(values);
  if (problem) return { skip: problem };

  const names = [product.product_name_th, product.product_name, product.product_name_en].map(text).filter(Boolean);
  if (!names.length) return { skip: 'no product name' };
  const nameTh = names.find((name) => THAI_TEXT.test(name));
  const nameEn = [product.product_name_en, product.product_name].map(text).find((name) => name && !THAI_TEXT.test(name));

  const code = String(product.code);
  // Many products have no category yet; the English name is the next best hint.
  const categories = list(product.categories_tags).join(' ') || String(nameEn || '').toLowerCase();
  const group = GROUPS.find(([pattern]) => pattern.test(categories))?.slice(1) || OTHER_GROUP;
  const row = { foodId: `OFF-${code}`, barcode: code };
  if (nameTh) row.nameTh = nameTh;
  if (nameEn) row.nameEn = nameEn;
  if (text(product.brands)) row.brand = text(list(product.brands)[0]);
  Object.assign(row, { foodGroupTh: group[0], foodGroupEn: group[1], kcal: round2(values['energy-kcal']) });

  for (const [field, [name, factor]] of Object.entries(NUTRIENTS)) {
    const value = values[name];
    if (!isNum(value) || value < 0 || value > 100) continue;
    if (field === 'sodium_mg' && value > MAX_SODIUM_G) continue;
    row[field] = round2(value * factor);
  }
  // Thai labels print total carbohydrate, fibre included; most others leave fibre out.
  const carbs = round2(values.carbohydrates);
  if (THAI_BARCODE.test(code)) {
    row.carbTotal_g = carbs;
    row.carbAvailable_g = round2(Math.max(0, carbs - (row.fiber_g || 0)));
    if (!('fiber_g' in row)) row.estimated = ['carbAvailable_g'];
  } else {
    row.carbAvailable_g = carbs;
  }

  if (text(product.serving_size)) row.labelServing = text(product.serving_size);
  if (per === '100ml') row.basis = 'per 100 ml';
  if (preparation === 'prepared') row.preparation = 'prepared';
  row.source = 'Open Food Facts (ODbL 1.0)';
  row.sourceRef = {
    database: 'Open Food Facts',
    code,
    url: `https://world.openfoodfacts.org/product/${code}`,
    lastModified: Number(product.last_modified_t) || 0,
    fetchedAt,
  };
  return { row };
}

/** CSV export (tab-separated, no quoting) → records shaped like the JSON export. */
function csvRecord(header, line) {
  const cells = line.split('\t');
  const record = { nutriments: {} };
  header.forEach((name, i) => {
    if (name.endsWith('_100g')) record.nutriments[name] = cells[i];
    else record[name] = cells[i];
  });
  return record;
}

async function* readExport(file) {
  const isCsv = /\.csv(\.gz)?$/.test(file);
  const input = fs.createReadStream(file);
  const source = file.endsWith('.gz') ? input.pipe(zlib.createGunzip()) : input;
  if (source !== input) input.on('error', (error) => source.destroy(error));
  // Older Node versions end the loop quietly on a stream error, so keep it here too:
  // a cut-off file must never look like a finished one.
  let failure = null;
  source.on('error', (error) => { failure = error; });
  let header = null;
  try {
    for await (const line of readline.createInterface({ input: source, crlfDelay: Infinity })) {
      if (isCsv && !header) { header = line.split('\t'); continue; }
      // Cheap text check first: parsing every product in the world is slow.
      if (!line.includes('en:thailand') && !(isCsv ? line.startsWith('885') : /"code":\s*"885/.test(line))) continue;
      const product = isCsv ? csvRecord(header, line) : JSON.parse(line);
      if (isThaiProduct(product)) yield product;
    }
  } catch (error) {
    failure = failure || error;
  }
  if (failure) throw new Error(`${path.basename(file)} could not be read to the end: ${failure.message}`);
}

/** Adds every Thai product in `file` to `snapshot`; a newer edit replaces (or removes) the older row. */
async function addExport(snapshot, file, fetchedAt) {
  const stats = { seen: 0, saved: 0, skipped: {} };
  const byId = new Map(snapshot.foods.map((row) => [row.foodId, row]));
  for await (const product of readExport(file)) {
    stats.seen += 1;
    const id = `OFF-${product.code}`;
    const old = byId.get(id);
    if (old && old.sourceRef.lastModified > (Number(product.last_modified_t) || 0)) continue;
    const { row, skip } = toRow(product, fetchedAt);
    if (skip) {
      const reason = skip.replace(/[\d.]+/g, 'N').replace(/^missing .*/, 'missing calories or macros');
      stats.skipped[reason] = (stats.skipped[reason] || 0) + 1;
      byId.delete(id);
    } else {
      byId.set(id, row);
      stats.saved += 1;
    }
  }
  snapshot.foods = [...byId.values()].sort((a, b) => a.foodId.localeCompare(b.foodId));
  return stats;
}

async function request(url, options = {}, timeoutMs) {
  const res = await fetchWithTimeout(url, { ...options, headers: { 'User-Agent': userAgent(), ...options.headers } }, timeoutMs);
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} for ${url}`), { status: res.status });
  return res;
}

async function remoteFile(name, url) {
  const res = await withRetry(() => request(url, { method: 'HEAD' }));
  return { name, url, size: Number(res.headers.get('content-length')) || 0, etag: res.headers.get('etag') || '' };
}

/** Downloads into the cache, continuing a partial file when the server still has the same version. */
async function download({ name, url, size, etag }, cacheDir = CACHE) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const target = path.join(cacheDir, name);
  const tagFile = `${target}.etag`;
  const part = `${target}.part`;
  const sameVersion = fs.existsSync(tagFile) && fs.readFileSync(tagFile, 'utf8') === etag;
  if (sameVersion && fs.existsSync(target) && fs.statSync(target).size === size) return target;
  if (!sameVersion) fs.rmSync(part, { force: true });
  fs.writeFileSync(tagFile, etag);

  const done = fs.existsSync(part) ? fs.statSync(part).size : 0;
  if (done !== size || size === 0) {
    const headers = done ? { Range: `bytes=${done}-` } : {};
    const res = await request(url, { headers }, DOWNLOAD_TIMEOUT_MS);
    const resumed = res.status === 206;
    if (resumed) console.log(`continuing ${name} at ${Math.round(done / 1e6)} MB`);
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(part, { flags: resumed ? 'a' : 'w' }));
  }
  const got = fs.statSync(part).size;
  if (size && got !== size) throw new Error(`${name}: got ${got} of ${size} bytes; run again to continue`);
  fs.renameSync(part, target);
  return target;
}

function loadSnapshot(file) {
  const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  return {
    source: 'Open Food Facts contributors. https://world.openfoodfacts.org',
    license: 'Open Database License (ODbL) 1.0: credit Open Food Facts; share adapted databases under the ODbL.',
    basis: 'per 100 g as printed on the label (rows with "basis" say otherwise). Crowd-sourced, not lab data.',
    fetchedAt: saved.fetchedAt || null,
    filesRead: saved.filesRead || [],
    foods: saved.foods || [],
  };
}

async function main(argv = process.argv.slice(2)) {
  const value = (flag) => {
    const i = argv.indexOf(flag);
    if (i === -1) return null;
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error(`${flag} needs a value`);
    return argv[i + 1];
  };
  const out = value('--out') ? path.resolve(value('--out')) : OUT;
  const snapshot = loadSnapshot(out);
  const isNew = (file) => argv.includes('--again') || !snapshot.filesRead.includes(file.key || file.name);

  let files;
  if (value('--file')) {
    const local = path.resolve(value('--file'));
    files = [{ name: path.basename(local), local }];
  } else if (argv.includes('--full')) {
    const file = await remoteFile(CSV_NAME, `${BASE}/${CSV_NAME}`);
    files = [{ ...file, key: `${CSV_NAME} ${file.etag}` }]; // same name every night, so tell versions apart
  } else {
    const count = Number(value('--deltas') || 1);
    if (!Number.isInteger(count) || count < 1) throw new Error('--deltas needs a whole number of 1 or more');
    const index = await withRetry(async () => (await request(`${BASE}/delta/index.txt`)).text());
    // Newest first in the index; read oldest first so later edits win.
    const names = index.split(/\s+/).filter((name) => /^[\w.-]+\.json\.gz$/.test(name)).sort().slice(-count);
    files = [];
    for (const name of names.filter((n) => isNew({ name: n }))) {
      await sleep(DELAY_MS);
      files.push(await remoteFile(name, `${BASE}/delta/${name}`));
    }
  }
  files = files.filter(isNew);
  if (!files.length) return console.log('nothing new to read (--again reads the same files once more)');

  const totalMb = Math.round(files.reduce((sum, file) => sum + (file.size || 0), 0) / 1e6);
  if (totalMb > CONFIRM_ABOVE_MB && !argv.includes('--yes')) {
    throw new Error(`this downloads ${totalMb} MB; add --yes to go ahead`);
  }

  for (const file of files) {
    if (!file.local) {
      console.log(`downloading ${file.name} (${Math.round(file.size / 1e6)} MB)`);
      await sleep(DELAY_MS);
    }
    const local = file.local || await withRetry(() => download(file)); // each try continues the partial file
    const fetchedAt = new Date().toISOString();
    const stats = await addExport(snapshot, local, fetchedAt);
    snapshot.fetchedAt = fetchedAt;
    snapshot.filesRead = [...new Set([...snapshot.filesRead, file.key || file.name])];
    writeJson(out, snapshot); // after every file, so a stop loses nothing
    console.log(`${file.name}: ${stats.seen} Thai products, ${stats.saved} saved; skipped ${JSON.stringify(stats.skipped)}`);
  }
  const named = snapshot.foods.filter((row) => row.nameTh).length;
  console.log(`${snapshot.foods.length} foods in ${path.relative(process.cwd(), out)}; ${named} have a Thai name`);
}

if (require.main === module) {
  require('dotenv').config({ path: path.join(ROOT, '.env') });
  main().catch((error) => {
    console.error('Open Food Facts fetch failed:', error.message, error.cause?.code || '');
    process.exit(1);
  });
}

module.exports = { toRow, nutritionProblem, labelNutrients, csvRecord, isThaiProduct, addExport, download, main };
