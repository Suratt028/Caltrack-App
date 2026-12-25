// Builds data/foods.json, the one food dataset the app uses, from the raw sources.
// Same inputs give the same file. Never touches a database.
//
//   node scripts/build-foods.js           write data/foods.json and the reports
//   node scripts/build-foods.js --check   fail if data/foods.json is out of date
//
// Inputs
//   data/thai-table/thai-table.json      Thai Food Composition Table, as received (1167 rows)
//   data/inmu/inmu-all.json              INMU online database (scripts/fetch-inmu.js --all)
//   data/usda/usda-foods.json            international foods (scripts/fetch-usda.js)
//   data/extra/*.json                    any further source: { source, license, foods: [rows] },
//                                        rows in the schema of docs/food-data.md with their own
//                                        foodId prefix (e.g. "OFF-…") and all of kcal, protein_g,
//                                        fat_g, carbAvailable_g per 100 g
//   data/food-name-translations.json     names no source has
//
// Outputs
//   data/foods.json                      schema: docs/food-data.md
//   reports/foods-build-report.md        rows in and out, and why
//   reports/foods-build-rows.csv         every source row that did not become its own row
//   reports/foods-build-values.csv       every value changed or taken out
//
// Load it with:  node seed-foods.js

const fs = require('fs');
const path = require('path');
const { NUTRIENTS, CORE, isNum, isComplete, identicalValues } = require('./foods/common');
const { cleanThaiTable } = require('./foods/clean-thai-table');
const { applyReviewedUpdates, UNRESOLVED } = require('./foods/reviewed-updates');
const { mergeSources, macroAgreement } = require('./foods/merge-sources');
const { prepareInmu, nameKey } = require('./foods/prepare-inmu');
const { cookedRiceRows } = require('./foods/cooked-rice');
const { servingUnitOf } = require('./foods/serving-units');
const { cleanMicronutrients, checkRow } = require('./foods/quality-rules');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'foods.json');
const REPORT_DIR = path.join(ROOT, 'reports');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));

function loadExtras() {
  const dir = path.join(ROOT, 'data', 'extra');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  return [
    // Without a reported fibre value, USDA's available carbs are only total carbs: an estimate.
    { origin: 'usda', foods: readJson('data/usda/usda-foods.json').foods.map((r) => (isNum(r.fiber_g) ? r : { ...r, estimated: [...new Set([...(r.estimated || []), 'carbAvailable_g'])] })) },
    ...files.map((f) => ({ origin: path.basename(f, '.json'), foods: readJson(`data/extra/${f}`).foods })),
  ];
}

// Order: Thai table ids (numbers) first, then the prefixed ids, each in natural order.
const idParts = (id) => id.split(/(\d+)/).map((p) => (/^\d+$/.test(p) ? Number(p) : p));
function compareIds(a, b) {
  const x = idParts(a.foodId);
  const y = idParts(b.foodId);
  for (let i = 0; i < Math.min(x.length, y.length); i += 1) {
    if (x[i] === y[i]) continue;
    if (typeof x[i] === typeof y[i]) return x[i] < y[i] ? -1 : 1;
    return typeof x[i] === 'number' ? -1 : 1;
  }
  return x.length - y.length;
}

const isEmpty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length)
  || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);

/** One row in the published schema: fixed field order, empty fields left out. */
function publish(row) {
  // The source most of the row's values come from is in `source`; list only the exceptions.
  const main = { inmu: /^INMU:/, 'thai-table': /^(thai-table$|calc:clean-foods)/ }[row.origins[0]] || /^(?!INMU:|calc:)/;
  const mainIsInmu = String(row.foodId).startsWith('INMU-');
  const valueSources = Object.fromEntries(Object.entries(row.valueSources || {}).filter(([, s]) => !(mainIsInmu ? /^INMU:/ : main).test(s)));
  const ordered = {
    foodId: String(row.foodId),
    nameTh: String(row.nameTh).trim(),
    nameEn: row.nameEn && String(row.nameEn).trim(),
    scientificName: row.scientificName,
    foodGroupTh: row.foodGroupTh,
    foodGroupEn: row.foodGroupEn,
    ...Object.fromEntries(NUTRIENTS.map((k) => [k, row[k]])),
    servingUnit: servingUnitOf(row),
    servingSize: row.servingSize,
    servingGrams: row.servingGrams,
    density_g_per_ml: row.density_g_per_ml,
    ediblePortion_pct: row.ediblePortion_pct,
    source: row.source,
    sourceRef: row.sourceRef,
    estimated: row.estimated,
    valueSources,
    originalValues: row.originalValues,
    flags: row.flags,
    duplicateOf: row.duplicateOf,
    mergedFrom: row.mergedFrom,
  };
  return Object.fromEntries(Object.entries(ordered).filter(([, v]) => !isEmpty(v)));
}

function build() {
  const thaiTable = readJson('data/thai-table/thai-table.json');
  const extras = loadExtras();
  const rawInmu = readJson('data/inmu/inmu-all.json');
  const names = readJson('data/food-name-translations.json').names;

  const rowEvents = []; // { source, id, nameTh, outcome, into, reason }
  const valueLog = []; // { foodId, nameTh, field, before, after, rule }
  const logInmu = (food, outcome, into, reason) => rowEvents.push({ source: 'INMU', id: `${food.code} (id ${food.inmuId})`, nameTh: food.thai, outcome, into, reason });

  // INMU: one basis (per 100 g), one record per food, one id per record.
  const inmu = prepareInmu(rawInmu);
  inmu.skipped.forEach((f) => logInmu(f, 'dropped', '', 'test record, not a food'));

  // Thai table: clean, apply reviewed decisions, take out impossible vitamins/minerals.
  const cleaned = cleanThaiTable(thaiTable);
  valueLog.push(...cleaned.changes);
  const inmuById = new Map(inmu.foods.map((f) => [f.inmuId, f]));
  const reviewed = applyReviewedUpdates(cleaned.rows, inmuById);
  valueLog.push(...reviewed.changes.filter((c) => c.action !== 'add').map((c) => ({ ...c, rule: `reviewed ${c.action} (${c.source})` })));
  const thaiIds = new Set(thaiTable.map((r) => String(r.foodId)));
  const reference = [...inmu.foods.map((f) => f.values), ...extras[0].foods];
  cleanMicronutrients(reviewed.rows.filter((r) => thaiIds.has(String(r.foodId))), reference, valueLog);

  const merged = mergeSources({ proposed: reviewed.rows, extras, inmu: { ...rawInmu, foods: inmu.foods }, names });
  merged.conflicts.forEach((c) => valueLog.push({ foodId: c.row.foodId, nameTh: c.row.nameTh, field: c.field, before: c.before, after: c.after, rule: c.rule || `more than 2x off, replaced by ${c.source}` }));
  merged.skipped.forEach((s) => rowEvents.push({ source: s.row.source, id: s.row.foodId, nameTh: s.row.nameTh, outcome: 'merged', into: s.into, reason: s.reason }));
  merged.rejected.forEach((r) => r.foods.forEach((f) => logInmu(f, 'not added', r.row.foodId, r.reason)));

  // Which published row holds each INMU record.
  const rowByInmuId = new Map();
  merged.matched.forEach(({ row, food, how }) => {
    rowByInmuId.set(food.inmuId, row);
    if (row.foodId !== `INMU-${food.code}`) logInmu(food, 'merged', row.foodId, `same food (${how})`);
  });
  const perMl = new Map(inmu.converted.map((f) => [f.inmuId, f]));
  const isNewInmu = (row) => row.origins[0] === 'inmu';
  merged.rows.filter((r) => r.sourceRef?.inmuId && r.foodId.startsWith('INMU-')).forEach((row) => {
    rowByInmuId.set(row.sourceRef.inmuId, row);
    const converted = perMl.get(row.sourceRef.inmuId);
    if (converted) row.originalValues = { ...converted.per100mlValues, basis: 'per 100 mL', ...(row.originalValues || {}) };
  });

  // New INMU rows that are the same food as a row we already have under another name or spelling.
  const removed = new Set();
  const existing = merged.rows.filter((r) => !isNewInmu(r));
  const existingByName = new Map(existing.map((r) => [nameKey(r.nameTh), r]));
  for (const row of merged.rows.filter(isNewInmu)) {
    const byName = existingByName.get(nameKey(row.nameTh));
    const agreement = byName && macroAgreement(byName, row);
    const same = existing.find((r) => identicalValues(r, row)) || (agreement?.ok && agreement.compared >= 3 ? byName : null);
    if (!same && byName) {
      removed.add(row);
      logInmu(inmuById.get(row.sourceRef.inmuId), 'not added', byName.foodId, 'same name, macros differ (different sample/recipe)');
    }
    if (!same) continue;
    removed.add(row);
    rowByInmuId.set(row.sourceRef.inmuId, same);
    same.mergedFrom = [...(same.mergedFrom || []), row.foodId];
    logInmu(inmuById.get(row.sourceRef.inmuId), 'merged', same.foodId, same === byName ? 'same name, energy and macros agree' : 'same kcal, protein, fat and water');
  }
  inmu.joined.forEach(({ kept, removed: gone }) => logInmu(gone, 'merged', () => rowByInmuId.get(kept.inmuId)?.foodId || '', `same food as INMU ${kept.code} (id ${kept.inmuId})`));

  // Incomplete rows can't be logged. New ones are left out; existing ids stay because saved logs may use them.
  for (const row of merged.rows.filter((r) => !removed.has(r) && !isComplete(r) && !thaiIds.has(r.foodId))) {
    removed.add(row);
    const reason = `missing ${CORE.filter((k) => !isNum(row[k])).join(', ')}`;
    if (isNewInmu(row)) logInmu(inmuById.get(row.sourceRef.inmuId), 'dropped', '', reason);
    else rowEvents.push({ source: row.source, id: row.foodId, nameTh: row.nameTh, outcome: 'dropped', into: '', reason });
  }

  const kept = merged.rows.filter((r) => !removed.has(r));
  const calculated = cookedRiceRows(kept);
  kept.push(...calculated);
  for (const row of kept) {
    row.flags = checkRow(row, valueLog);
    if (inmuById.get(row.sourceRef?.inmuId)?.basisIssue && isNewInmu(row)) row.flags.push('per-100ml');
  }

  // Same Thai name twice. Same values → the later id points at the first; otherwise both are flagged.
  const byName = new Map();
  kept.sort(compareIds).forEach((r) => byName.set(nameKey(r.nameTh), [...(byName.get(nameKey(r.nameTh)) || []), r]));
  for (const group of [...byName.values()].filter((g) => g.length > 1)) {
    group.forEach((row, i) => {
      const twin = group.slice(0, i).find((r) => CORE.every((k) => r[k] === row[k]));
      if (twin) row.duplicateOf = twin.foodId;
    });
    const distinct = group.filter((r) => !r.duplicateOf);
    if (distinct.length > 1) distinct.forEach((r) => r.flags.push('same-name'));
  }

  const rows = kept.map(publish);
  // One line per source row: an INMU record can fill several rows ("ข้าวเจ้า 5%", "10%", …).
  const rowLog = [...rowEvents.reduce((map, event) => {
    const e = { ...event, into: typeof event.into === 'function' ? event.into() : event.into };
    const known = map.get(e.id);
    if (!known) map.set(e.id, e);
    else if (known.outcome === e.outcome) known.into = `${known.into} ${e.into}`;
    else if (e.outcome === 'merged') map.set(e.id, e); // used after all: not "not added"
    return map;
  }, new Map()).values()];
  return { rows, rowLog, valueLog, inputs: { thaiTable, extras, rawInmu }, inmu, merged, calculated };
}

const csvCell = (v) => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (head, rows) => `﻿${[head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
const count = (list, key) => list.reduce((m, x) => { const k = key(x); m[k] = (m[k] || 0) + 1; return m; }, {});
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map((c) => String(c ?? '').replace(/\|/g, '/')).join(' | ')} |`)];
// Every dropped/merged row is in the CSV; a "4025: reason (n)" roll-up keeps the report readable.
const reasonGroup = (r) => r.reason.replace(/^missing .*/, 'missing kcal, protein, fat or carbs').replace(/^same food as INMU .*/, 'same food listed twice in INMU').replace(/^same food \(.*/, 'same food as an existing row; fills its gaps');

const sourceName = (r) => String(r.source).split(/[,(]/)[0].trim();

function report({ rows, rowLog, valueLog, inputs, inmu, calculated }) {
  const inmuIn = Object.keys(inputs.rawInmu.foods).length;
  const extraIn = inputs.extras.map((e) => [e.origin, e.foods.length]);
  const totalIn = inputs.thaiTable.length + inmuIn + extraIn.reduce((s, [, n]) => s + n, 0);
  const flagged = rows.filter((r) => r.flags);
  const coverage = NUTRIENTS.map((k) => [k, rows.filter((r) => isNum(r[k])).length]);
  const list = (outcome) => rowLog.filter((r) => r.outcome === outcome);
  return [
    '# Food dataset build report', '',
    'Generated by `node scripts/build-foods.js`. Output: `data/foods.json`. Schema: `docs/food-data.md`. No database was read or written.', '',
    '## Rows in and out', '',
    ...table(['', 'rows'], [
      ['Thai Food Composition Table (`data/thai-table/thai-table.json`)', inputs.thaiTable.length],
      ['INMU (`data/inmu/inmu-all.json`)', inmuIn],
      ...extraIn.map(([name, n]) => [name, n]),
      ['**in**', `**${totalIn}**`],
      ...Object.entries(count(rowLog, (r) => `${r.outcome}: ${reasonGroup(r)}`)).sort((a, b) => b[1] - a[1]).map(([k, n]) => [`− ${k}`, n]),
      ['+ cooked rice calculated from raw rice (`scripts/foods/cooked-rice.js`)', calculated.length],
      ['**out**', `**${rows.length}**`],
    ]), '',
    `Check: ${totalIn} − ${rowLog.length} + ${calculated.length} = ${totalIn - rowLog.length + calculated.length}. Every row that is not in the output is listed with its reason in \`foods-build-rows.csv\`.`, '',
    `All ${inputs.thaiTable.length} \`foodId\` values of the Thai table are kept.`, '',
    ...table(['rows out by source', 'rows', 'with an estimated kcal or carb value'], Object.entries(count(rows, sourceName)).map(([k, n]) => [k, n, rows.filter((r) => sourceName(r) === k && (r.estimated || []).some((f) => CORE.includes(f))).length])), '',
    '## Food codes INMU uses twice', '',
    'The old merged file had 12 repeated `foodId` values because INMU gives some codes to more than one record and `merge-foods.js` only checked new ids against the base rows. Records of the same food are joined; different foods get `INMU-<code>-<INMU id>`.', '',
    ...table(['code', 'rows now'], inmu.sharedCodes.map((s) => [s.code, s.foods.map((f) => `INMU-${f.idCode || f.code} ${f.thai} (${f.values.kcal} kcal)`).join('<br>')])), '',
    ...table(['joined INMU record', 'kept record'], inmu.joined.map(({ kept, removed }) => [`${removed.code} (id ${removed.inmuId}) ${removed.thai}`, `${kept.code} (id ${kept.inmuId}) ${kept.thai}`])), '',
    '## Dropped rows', '', ...table(['source', 'id', 'nameTh', 'reason'], list('dropped').map((r) => [r.source, r.id, r.nameTh, r.reason])), '',
    '## INMU samples not added', '',
    `${list('not added').length} INMU records have the same name as a row we keep but clearly different values (another sample or recipe). Adding them would put two rows with one name in search. The existing row stays; the INMU record is in \`foods-build-rows.csv\`.`, '',
    '## Values changed or taken out', '',
    'Nothing was guessed: a value is either calculated from the row itself (listed in `estimated`), replaced by a published INMU value (listed in `valueSources`), or taken out. The old value is in `originalValues`.', '',
    ...table(['rule', 'values'], Object.entries(count(valueLog, (v) => v.rule.replace(/INMU:?\s?\w+/, 'INMU'))).sort((a, b) => b[1] - a[1])), '',
    `${inmu.converted.length} INMU records given per 100 mL were converted to per 100 g with INMU's density.`, '',
    '## Rows to review by hand', '',
    ...table(['flag', 'rows'], Object.entries(count(flagged.flatMap((r) => r.flags), (f) => f))), '',
    ...table(['foodId', 'nameTh', 'flags', 'kcal / P / F / C'], flagged.map((r) => [r.foodId, r.nameTh, r.flags.join(', '), CORE.map((k) => r[k] ?? '—').join(' / ')])), '',
    ...table(['known open question', 'note'], UNRESOLVED.map((u) => [u.ref, u.note])), '',
    '## Coverage', '', ...table(['nutrient', 'rows with a value', '%'], coverage.map(([k, n]) => [k, n, ((n / rows.length) * 100).toFixed(1)])), '',
    '## Serving units', '',
    'What one unit of each food is counted in (`servingUnit`), and where its weight comes from. Rules: `scripts/foods/serving-units.js`.', '',
    ...table(['weight from', 'rows'], Object.entries(count(rows, (r) => r.servingUnit.source)).sort((a, b) => b[1] - a[1])), '',
    ...table(['unit', 'rows'], Object.entries(count(rows, (r) => r.servingUnit.unit)).sort((a, b) => b[1] - a[1])), '',
    '## Food groups', '', ...table(['group', 'rows'], Object.entries(count(rows, (r) => r.foodGroupTh)).sort((a, b) => b[1] - a[1])), '',
  ].join('\n');
}

function main() {
  const result = build();
  // One row per line: small file, readable diffs.
  const json = `[\n${result.rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`;
  if (process.argv.includes('--check')) {
    const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : '';
    if (current !== json) { console.error('data/foods.json is out of date: run node scripts/build-foods.js'); process.exit(1); }
    console.log('data/foods.json is up to date');
    return;
  }
  fs.writeFileSync(OUT, json);
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(path.join(REPORT_DIR, 'foods-build-report.md'), report(result));
  fs.writeFileSync(path.join(REPORT_DIR, 'foods-build-rows.csv'), csv(['source', 'id', 'nameTh', 'outcome', 'into', 'reason'], result.rowLog.map((r) => [r.source, r.id, r.nameTh, r.outcome, r.into, r.reason])));
  fs.writeFileSync(path.join(REPORT_DIR, 'foods-build-values.csv'), csv(['foodId', 'nameTh', 'field', 'before', 'after', 'rule'], result.valueLog.map((v) => [v.foodId, v.nameTh, v.field, v.before, v.after, v.rule])));
  console.log(`data/foods.json: ${result.rows.length} rows (${result.rowLog.length} source rows merged or dropped, ${result.valueLog.length} values changed)`);
}

if (require.main === module) main();

module.exports = { build };
