// Prepares the raw INMU download (data/inmu/inmu-all.json) before it is merged:
//   - skips test records (codes that aren't a letter + number)
//   - converts foods INMU gives "per 100 mL" to per 100 g with INMU's own density
//   - resolves food codes INMU uses for more than one record
//   - joins records that are the same food (same name or same values)

const { NUTRIENTS, isNum, round2, massPer100g, identicalValues } = require('./common');
const { normEn, macroAgreement } = require('./merge-sources');

// INMU food codes look like "D133" / "T212"; anything else is a test record.
const VALID_INMU_CODE = /^[A-Z]\d+[A-Za-z]?$/;
const PER_100_ML_TH = /[\s,]*ต่อ\s*100\s*มล\.?\s*$/;
const PER_100_ML_EN = /[\s,]*per\s*100\s*ml\.?\s*$/i;
// The download cut these names at a "<" sign ("protein<10 กรัม), ต่อ 100 มล."). The sibling
// record N51 is "(protein>10 กรัม), ต่อ 100 มล."; density and mass balance confirm per 100 mL.
const NAME_FIXES = {
  N126: { thai: 'ซอสปรุงรส (protein<10 กรัม), ต่อ 100 มล.', english: 'Sauce, seasoning (protein<10 g), per 100 mL' },
};

const nameKey = (s) => String(s || '').replace(/พันธุ์/g, '').replace(/[\s,()./\-–]+/g, '').toLowerCase();
const filledCount = (food) => NUTRIENTS.filter((k) => isNum(food.values[k])).length;

function toPer100g(food) {
  if (!PER_100_ML_TH.test(food.thai) && !PER_100_ML_EN.test(food.english || '')) return food;
  const density = food.values.density_g_per_ml;
  if (!isNum(density) || density <= 0) return { ...food, basisIssue: 'per 100 mL, density unknown' };
  // 100 mL can't weigh less than what is in it (some oils: 92 g fat, density 0.90).
  const grams = Math.max(100 * density, massPer100g(food.values));
  const values = { ...food.values };
  for (const k of NUTRIENTS) if (isNum(values[k])) values[k] = round2((values[k] * 100) / grams);
  if (isNum(values.kcal)) values.kcal = Math.round(values.kcal);
  return {
    ...food,
    thai: food.thai.replace(PER_100_ML_TH, ''),
    english: (food.english || '').replace(PER_100_ML_EN, ''),
    values,
    per100mlValues: Object.fromEntries(NUTRIENTS.filter((k) => isNum(food.values[k])).map((k) => [k, food.values[k]])),
  };
}

function sameFood(a, b) {
  if (identicalValues(a.values, b.values)) return a.code === b.code || normEn(a.english) === normEn(b.english);
  if (nameKey(a.thai) !== nameKey(b.thai)) return false;
  const agreement = macroAgreement(a.values, b.values);
  return agreement.ok && agreement.compared >= 3;
}

/** Returns { foods, skipped, joined: [{ kept, removed }], converted, sharedCodes: [{ code, foods }] }. */
function prepareInmu(raw) {
  const all = Object.values(raw.foods).filter((f) => f && f.code);
  const skipped = all.filter((f) => !VALID_INMU_CODE.test(f.code));
  const valid = all
    .filter((f) => VALID_INMU_CODE.test(f.code))
    .map((f) => toPer100g({ ...f, ...NAME_FIXES[f.code] }));

  const groups = [];
  for (const food of valid) {
    const group = groups.find((g) => sameFood(g[0], food));
    if (group) group.push(food); else groups.push([food]);
  }
  const joined = [];
  const foods = groups.map((group) => {
    // The most complete record stays; on a tie, the newest one (highest INMU id).
    const [kept, ...others] = [...group].sort((a, b) => filledCount(b) - filledCount(a) || b.inmuId - a.inmuId);
    others.forEach((removed) => joined.push({ kept, removed }));
    return kept;
  }).sort((a, b) => a.inmuId - b.inmuId);

  // Different foods under one code: the first record keeps INMU-<code>, the rest get INMU-<code>-<inmuId>.
  const byCode = new Map();
  foods.forEach((f) => byCode.set(f.code, [...(byCode.get(f.code) || []), f]));
  const sharedCodes = [...byCode].filter(([, list]) => list.length > 1).map(([code, list]) => ({ code, foods: list }));
  sharedCodes.forEach(({ foods: list }) => list.slice(1).forEach((f) => { f.idCode = `${f.code}-${f.inmuId}`; }));

  return { foods, skipped, joined, converted: foods.filter((f) => f.per100mlValues), sharedCodes };
}

module.exports = { prepareInmu, nameKey };
