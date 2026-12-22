// Merges every food source into one dataset without dropping rows, filling
// gaps value by value from the most trustworthy source available, and records
// where each filled value came from. Never touches the database or the inputs.
//
// Stage 3. Layers, per value (a higher layer never overwrites a lower one, except that
// INMU replaces a Thai-table vitamin or mineral that is more than 2x off):
//   1. measured value already in the row
//   2. INMU, same food: matched by Thai name (raw/fresh suffix ignored), with
//      English or scientific name agreeing, and macros agreeing when both rows
//      have them — so a different sample or recipe never fills our gaps
//   3. calculated from the row's own values (carbTotal, kcal, carbs by
//      difference, vitamin A RAE); listed in `estimated`
//   4. left empty — never 0 — and listed in `missing`
// INMU foods with no match are added as new rows, so nothing INMU has is lost.
//
// Every row also gets valueSources {field: source}, and nameEn when any source has one.

const { NUTRIENTS, MICRONUTRIENTS, isNum, round1, round2, atwaterKcal, identicalValues } = require('./common');

const ML_PER_US_FL_OZ = 29.5735;
const BEVERAGE_GROUP = 'อื่นๆ ของทอด เครื่องดื่ม';
// INMU code letters that none of our matched rows tell us a group for.
const GROUP_BY_INMU_LETTER = {
  K: ['ไขมัน น้ำมัน และผลิตภัณฑ์', 'Fats, oils and their products'],
  M: ['น้ำตาลและลูกกวาด', 'Sugars and confectionery'],
};

// Some bottled drinks in the Thai table give values per bottle ("1 bottle (20 oz)")
// with no energy, water or carbs: e.g. 11 g fat — impossible per 100 g of iced
// coffee, normal per 590 mL bottle. Convert them to per 100 g (density ~1 g/mL),
// keeping the per-bottle values in originalValues.
function perServingToPer100g(row) {
  const oz = Number(String(row.servingSize || '').match(/(\d+(?:\.\d+)?)\s*oz/i)?.[1]);
  if (!oz || row.foodGroupTh !== BEVERAGE_GROUP || isNum(row.kcal) || isNum(row.water_g)) return false;
  const factor = 100 / (oz * ML_PER_US_FL_OZ);
  row.originalValues = { ...(row.originalValues || {}) };
  for (const field of NUTRIENTS) {
    if (!isNum(row[field])) continue;
    row.originalValues[field] = row[field];
    row[field] = round2(row[field] * factor);
    row.valueSources[field] = 'thai-table (per bottle → per 100 g)';
  }
  row.originalValues.basis = `per ${row.servingSize}`;
  row.servingGrams = Math.round(oz * ML_PER_US_FL_OZ);
  return true;
}

// --------------------------------------------------------------- matching ---

const RAW_SUFFIX = /,\s*(ดิบ|สด)$/;
const normTh = (s) => String(s || '').replace(RAW_SUFFIX, '').replace(/[\s,()./\-–]+/g, '').toLowerCase();
const normEn = (s) => String(s || '').toLowerCase().replace(/\b(raw|fresh)\b/g, '').replace(/[^a-z]+/g, '');
const normSci = (s) => String(s || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim().split(' ').slice(0, 2).join(' ');

// Both rows describe the same sample when the macros both of them have agree.
function macroAgreement(a, b) {
  const checks = [
    ['kcal', 15, 0.2],
    ['protein_g', 1.5, 0.25],
    ['fat_g', 1.5, 0.3],
    ['carbAvailable_g', 2, 0.25],
  ];
  let compared = 0;
  for (const [field, absTol, relTol] of checks) {
    if (!isNum(a[field]) || !isNum(b[field])) continue;
    compared += 1;
    const diff = Math.abs(a[field] - b[field]);
    if (diff > Math.max(absTol, relTol * Math.max(Math.abs(a[field]), Math.abs(b[field])))) return { ok: false, compared };
  }
  return { ok: true, compared };
}

// Values identical to INMU's (kcal, protein, fat and water all equal) mean the Thai
// table copied that INMU record, whatever either one calls the food.
const valueKey = (v) => (['kcal', 'protein_g', 'fat_g'].every((k) => isNum(v?.[k])) ? `${v.kcal}|${v.protein_g}|${v.fat_g}` : null);

// Same English name and similar macros, but checked by hand: not the same food.
const NOT_SAME_FOOD = new Set([
  '4169|D124', // มะเขือไข่เต่า (round) vs มะเขือยาว (long): both just "Eggplant, green"
]);

// Second chance for rows whose Thai name differs from INMU's spelling or
// wording: identical values, or the same English name with agreeing macros.
function matchInmuOther(row, inmuByValues, inmuByEnglish) {
  const key = valueKey(row);
  const identical = (key ? (inmuByValues.get(key) || []) : []).filter((food) => identicalValues(row, food.values));
  if (identical.length === 1) return { food: identical[0], how: 'identical-values' };
  const en = normEn(row.nameEn);
  const byEnglish = en ? (inmuByEnglish.get(en) || []) : [];
  const agreeing = byEnglish
    .filter((food) => !NOT_SAME_FOOD.has(`${row.foodId}|${food.code}`))
    .map((food) => ({ food, agreement: macroAgreement(row, food.values || {}) }))
    .filter((s) => s.agreement.ok && s.agreement.compared >= 2)
    .sort((a, b) => Math.abs((a.food.values.kcal ?? 0) - (row.kcal ?? 0)) - Math.abs((b.food.values.kcal ?? 0) - (row.kcal ?? 0)));
  if (agreeing.length) return { food: agreeing[0].food, how: `english+macros(${agreeing[0].agreement.compared})` };
  return null;
}

// Returns { food, how } for the INMU food that is the same as `row`, or a reason it isn't used.
function matchInmu(row, inmuByName, inmuById) {
  const explicit = row.sourceRef?.inmuId ?? (String(row.foodId).startsWith('INMU-') ? null : undefined);
  if (explicit != null && inmuById.has(explicit)) return { food: inmuById.get(explicit), how: 'sourceRef' };
  if (String(row.foodId).startsWith('INMU-')) {
    const code = String(row.foodId).slice(5);
    const byCode = [...inmuById.values()].find((f) => f.code === code);
    if (byCode) return { food: byCode, how: 'code' };
  }
  const candidates = inmuByName.get(normTh(row.nameTh)) || [];
  if (!candidates.length) return null;
  const scored = candidates.map((food) => {
    const values = food.values || {};
    const agreement = macroAgreement(row, values);
    const enSame = Boolean(row.nameEn && food.english && normEn(row.nameEn) === normEn(food.english));
    const sciSame = Boolean(row.scientificName && food.scientific && normSci(row.scientificName) === normSci(food.scientific));
    const exactTh = String(row.nameTh).replace(/\s+/g, '') === String(food.thai || '').replace(/\s+/g, '');
    const kcalDiff = isNum(row.kcal) && isNum(values.kcal) ? Math.abs(row.kcal - values.kcal) : Infinity;
    return { food, agreement, enSame, sciSame, exactTh, kcalDiff };
  });
  // Accept when macros agree, and the identity is backed by something besides a similar name.
  const accepted = scored
    .filter((s) => s.agreement.ok && (s.agreement.compared >= 2 || s.enSame || s.sciSame || s.exactTh))
    .sort((a, b) => a.kcalDiff - b.kcalDiff);
  if (accepted.length) {
    const best = accepted[0];
    const how = [best.exactTh ? 'thai-exact' : 'thai-name', best.enSame && 'english', best.sciSame && 'scientific', best.agreement.compared && `macros(${best.agreement.compared})`]
      .filter(Boolean).join('+');
    return { food: best.food, how };
  }
  return { rejected: scored.map((s) => s.food), reason: scored.some((s) => !s.agreement.ok) ? 'same name, macros differ (different sample/recipe)' : 'same name, nothing else agrees' };
}

// ---------------------------------------------------------------- filling ---

function setValue(row, field, value, source) {
  row[field] = value;
  row.valueSources[field] = source;
}

// Vitamins and minerals in the Thai table often sit in the wrong column (scan
// errors), while the macros of matched rows agree with INMU. So when a matched
// row's vitamin/mineral is off by more than 2x, INMU's published value is used
// and the old one kept in originalValues.
const CONFLICT_RATIO = 2;
const CONFLICT_MIN_DIFF = { mg: 0.1, ug: 5, g: 1 };
function clashes(field, ours, theirs) {
  if (Math.abs(ours - theirs) <= CONFLICT_MIN_DIFF[field.split('_').pop()]) return false;
  return Math.max(ours, theirs) > CONFLICT_RATIO * Math.min(ours, theirs);
}

function fillFromInmu(row, inmu, conflicts) {
  const filled = [];
  for (const field of NUTRIENTS) {
    const value = inmu.values?.[field];
    if (MICRONUTRIENTS.includes(field) && isNum(row[field]) && isNum(value) && row.valueSources[field] === 'thai-table' && clashes(field, row[field], value)) {
      conflicts.push({ row, field, before: row[field], after: value, source: `INMU:${inmu.code}` });
      row.originalValues = { ...(row.originalValues || {}) };
      if (!(field in row.originalValues)) row.originalValues[field] = row[field];
      setValue(row, field, value, `INMU:${inmu.code}`);
      continue;
    }
    if (!isNum(row[field]) && isNum(value)) {
      setValue(row, field, value, `INMU:${inmu.code}`);
      filled.push(field);
    }
  }
  // Estimated carbs worked out before the fibre was known still contain it.
  if (row.carbIncludesFiber && filled.includes('fiber_g') && row.fiber_g > 0) {
    const before = row.carbAvailable_g;
    row.carbAvailable_g = round1(Math.max(0, before - row.fiber_g));
    conflicts.push({ row, field: 'carbAvailable_g', before, after: row.carbAvailable_g, rule: 'estimated carbs: fibre now known, subtracted' });
    if ((row.estimated || []).includes('kcal')) {
      const kcal = Math.round(atwaterKcal(row));
      conflicts.push({ row, field: 'kcal', before: row.kcal, after: kcal, rule: 'estimated kcal: recalculated without the fibre' });
      row.kcal = kcal;
    }
  }
  if (!row.nameEn && inmu.english) { row.nameEn = inmu.english; row.valueSources.nameEn = `INMU:${inmu.code}`; }
  if (!row.scientificName && inmu.scientific) { row.scientificName = inmu.scientific; row.valueSources.scientificName = `INMU:${inmu.code}`; }
  return filled;
}

function markEstimated(row, field, value, rule) {
  setValue(row, field, round1(value), `calc:${rule}`);
  row.estimated = [...new Set([...(row.estimated || []), field])];
}

function fillByCalculation(row) {
  const filled = [];
  const fiber = isNum(row.fiber_g) ? row.fiber_g : 0;
  // Available carbs by difference: 100 − water − protein − fat − ash − fibre.
  if (!isNum(row.carbAvailable_g) && ['water_g', 'protein_g', 'fat_g', 'ash_g'].every((k) => isNum(row[k]))) {
    const value = 100 - row.water_g - row.protein_g - row.fat_g - row.ash_g - fiber;
    if (value >= -1.5 && value <= 100) { markEstimated(row, 'carbAvailable_g', Math.max(0, value), 'carb-by-difference'); filled.push('carbAvailable_g'); }
  }
  // Coffee/tea/milk drinks: practically all their carbohydrate is sugar.
  if (!isNum(row.carbAvailable_g) && isNum(row.sugar_g) && row.foodGroupTh === BEVERAGE_GROUP) {
    markEstimated(row, 'carbAvailable_g', row.sugar_g, 'drink carbs ≈ sugar');
    filled.push('carbAvailable_g');
  }
  if (!isNum(row.kcal) && ['protein_g', 'fat_g', 'carbAvailable_g'].every((k) => isNum(row[k]))) {
    markEstimated(row, 'kcal', Math.round(atwaterKcal(row)), 'atwater');
    filled.push('kcal');
  }
  if (!isNum(row.carbTotal_g) && isNum(row.carbAvailable_g) && isNum(row.fiber_g)) {
    markEstimated(row, 'carbTotal_g', row.carbAvailable_g + row.fiber_g, 'carbAvailable+fiber');
    filled.push('carbTotal_g');
  }
  // RAE = retinol + β-carotene / 12 (Institute of Medicine 2001).
  if (!isNum(row.vitaminA_RAE_ug) && isNum(row.retinol_ug) && isNum(row.betacarotene_ug)) {
    markEstimated(row, 'vitaminA_RAE_ug', row.retinol_ug + row.betacarotene_ug / 12, 'retinol+betacarotene/12');
    filled.push('vitaminA_RAE_ug');
  }
  return filled;
}

function sourceTag(row) {
  const s = String(row.source || '');
  if (s.startsWith('USDA')) return `USDA:${row.sourceRef?.fdcId ?? ''}`;
  if (s.startsWith('INMU')) return `INMU:${row.sourceRef?.code ?? ''}`;
  return 'thai-table';
}

/**
 * proposed: cleaned Thai table rows + reviewed updates. extras: [{ origin, foods }] with
 * complete rows in our schema (USDA, data/extra). inmu: { foods, source, url }.
 * names: reviewed translations by foodId.
 * Returns { rows, matched, rejected, skipped, conflicts }.
 */
function mergeSources({ proposed, extras, inmu, names }) {
  // --- Base: every row from every source, keyed by foodId, nothing dropped.
  const base = new Map();
  const addBase = (row, origin) => {
    const id = String(row.foodId);
    if (base.has(id)) return false;
    const { _id, __v, ...clean } = row;
    base.set(id, { ...clean, foodId: id, origins: [origin] });
    return true;
  };
  proposed.forEach((r) => addBase(r, 'thai-table'));
  // Extra sources only fill gaps: a row we already have with the same name wins.
  const takenNames = new Map([...base.values()].map((r) => [normTh(r.nameTh), r]));
  const skipped = []; // { row, reason, into }
  for (const { origin, foods } of extras) {
    for (const row of foods) {
      const same = takenNames.get(normTh(row.nameTh));
      if (same) { skipped.push({ row, reason: 'same name as an existing row', into: same.foodId }); continue; }
      if (!addBase(row, origin)) throw new Error(`${origin}: foodId ${row.foodId} is already used`);
      takenNames.set(normTh(row.nameTh), row);
    }
  }

  const rows = [...base.values()].map((r) => ({
    ...r,
    valueSources: Object.fromEntries(NUTRIENTS.filter((f) => isNum(r[f])).map((f) => [f, r.estimated?.includes(f) ? (r.origins[0] === 'thai-table' ? 'calc:clean-foods' : `calc:${r.origins[0]}`) : sourceTag(r)])),
  }));
  rows.forEach(perServingToPer100g);

  // --- Layer 2: INMU, same food only.
  const inmuByName = new Map();
  const inmuById = new Map();
  const inmuByValues = new Map();
  const inmuByEnglish = new Map();
  const index = (map, key, food) => { if (key) (map.get(key) || map.set(key, []).get(key)).push(food); };
  for (const food of inmu.foods) {
    inmuById.set(food.inmuId, food);
    index(inmuByName, normTh(food.thai), food);
    index(inmuByValues, valueKey(food.values), food);
    index(inmuByEnglish, normEn(food.english), food);
  }
  const matched = []; // { row, food, how, filled }
  const rejected = []; // { row, foods, reason }
  const conflicts = []; // { row, field, before, after, source | rule }
  const usedInmu = new Set();
  for (const row of rows) {
    let m = matchInmu(row, inmuByName, inmuById);
    if (!m?.food) m = matchInmuOther(row, inmuByValues, inmuByEnglish) || m;
    if (!m) continue;
    if (m.food) {
      usedInmu.add(m.food.inmuId);
      const filled = fillFromInmu(row, m.food, conflicts);
      row.inmuCode = m.food.code;
      matched.push({ row, food: m.food, how: m.how, filled });
    } else {
      rejected.push({ row, foods: m.rejected, reason: m.reason });
      // Same name, different sample or recipe: not mixed into the row and not added
      // as a second row of the same name; the build report lists each one.
      m.rejected.forEach((f) => usedInmu.add(f.inmuId));
    }
  }

  // INMU foods nobody matched become new rows; their food group follows the
  // group most matched rows with the same code letter belong to.
  const groupByLetter = {};
  for (const { row, food } of matched) {
    const letter = food.code[0];
    groupByLetter[letter] ||= {};
    const key = `${row.foodGroupTh}|${row.foodGroupEn}`;
    groupByLetter[letter][key] = (groupByLetter[letter][key] || 0) + 1;
  }
  const groupFor = (code) => {
    const counts = groupByLetter[code[0]];
    if (!counts) return GROUP_BY_INMU_LETTER[code[0]] || [null, null];
    return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0].split('|');
  };
  for (const food of inmu.foods) {
    if (usedInmu.has(food.inmuId)) continue;
    const [groupTh, groupEn] = groupFor(food.code);
    const row = {
      foodId: `INMU-${food.idCode || food.code}`,
      nameTh: food.thai,
      nameEn: food.english || undefined,
      scientificName: food.scientific || undefined,
      foodGroupTh: groupTh || undefined,
      foodGroupEn: groupEn || undefined,
      source: `INMU Thai Food Composition Database, ${inmu.source?.match(/Online version \d+, \w+ \d{4}/)?.[0] || 'online'}`,
      sourceRef: { database: 'INMU', code: food.code, inmuId: food.inmuId, url: inmu.url },
      inmuCode: food.code,
      origins: ['inmu'],
      valueSources: {},
    };
    if (base.has(row.foodId)) throw new Error(`INMU row ${row.foodId} is already used`);
    for (const field of NUTRIENTS) {
      if (isNum(food.values?.[field])) setValue(row, field, food.values[field], `INMU:${food.code}`);
    }
    if (isNum(food.values?.density_g_per_ml)) row.density_g_per_ml = food.values.density_g_per_ml;
    if (isNum(food.values?.ediblePortion_pct)) row.ediblePortion_pct = food.values.ediblePortion_pct;
    rows.push(row);
  }

  // --- Names no source has: reviewed translations from data/food-name-translations.json.
  for (const row of rows) {
    const t = names[row.foodId];
    if (!t) continue;
    for (const field of ['nameTh', 'nameEn']) {
      if (!row[field] && t[field]) { row[field] = t[field]; row.valueSources[field] = 'translated'; }
    }
  }

  // --- Layer 3: calculations.
  rows.forEach(fillByCalculation);
  return { rows, matched, rejected, skipped, conflicts };
}

module.exports = { mergeSources, normTh, normEn, macroAgreement };
