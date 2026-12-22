// Stage 1: clean the raw Thai Food Composition Table (data/thai-table/thai-table.json).
// Clears shifted columns and fills carbs/kcal that follow from the row's own values.
// Every change is recorded on the row, so nothing is silently lost:
//   estimated:      fields whose value was calculated here, not measured
//   originalValues: the value each changed field had before cleaning
// Accuracy of the estimates was measured in reports/food-cleaning-report.md.

const { KCAL_PER_G, isNum, round1, atwaterKcal } = require('./common');

// Ash (mineral residue, mostly salt) is checked by mass balance: water + protein
// + fat + ash + fibre (+ carbs when known) can't exceed ~100 g per 100 g. When
// carbs are unknown that check is weak, so a cap also applies: salted/pickled
// foods reach ~20 g, seasonings (salt, fish sauce, shrimp paste) far more.
const MASS_BALANCE_MAX_G = 105;
const ASH_MAX_G = 25;
const ASH_MAX_G_SEASONING = 60;
const SEASONING_GROUP = 'เครื่องเทศและเครื่องปรุงรส';

function ashIsPlausible(f) {
  if (!isNum(f.ash_g) || f.ash_g < 0) return false;
  const known = ['water_g', 'protein_g', 'fat_g', 'fiber_g', 'carbAvailable_g'].reduce((sum, k) => sum + (isNum(f[k]) ? f[k] : 0), 0);
  if (known + f.ash_g > MASS_BALANCE_MAX_G) return false;
  if (isNum(f.carbAvailable_g)) return true; // full balance checked above
  const cap = f.foodGroupTh === SEASONING_GROUP ? ASH_MAX_G_SEASONING : ASH_MAX_G;
  return f.ash_g <= cap;
}

// Carbohydrate by difference: everything per 100 g that isn't water, protein,
// fat, ash or fibre. Returns null when inputs are missing or the result is
// outside 0–100 g (small negative rounding noise is clamped to 0).
// `ashOverride` lets the caller substitute a typical ash value when the row's own is unusable.
function carbByDifference(f, ashOverride = null) {
  if (!['water_g', 'protein_g', 'fat_g'].every((k) => isNum(f[k]))) return null;
  const ash = ashOverride ?? (ashIsPlausible(f) ? f.ash_g : null);
  if (ash == null) return null;
  const value = 100 - f.water_g - f.protein_g - f.fat_g - ash - (isNum(f.fiber_g) ? f.fiber_g : 0);
  if (value < -1.5 || value > 100) return null;
  return round1(Math.max(0, value));
}

// Carbohydrate from measured energy: (kcal − 4P − 9F − 2·fibre) / 4.
function carbFromEnergy(f) {
  if (!['kcal', 'protein_g', 'fat_g'].every((k) => isNum(f[k]))) return null;
  const fiberKcal = KCAL_PER_G.fiber * (isNum(f.fiber_g) ? f.fiber_g : 0);
  const value = (f.kcal - KCAL_PER_G.protein * f.protein_g - KCAL_PER_G.fat * f.fat_g - fiberKcal) / KCAL_PER_G.carb;
  if (value < -1.5 || value > 100) return null;
  return round1(Math.max(0, value));
}

function percentile(sorted, p) {
  if (!sorted.length) return null;
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

/** Returns { rows, changes: [{ foodId, nameTh, field, before, after, rule }] }. */
function cleanThaiTable(source) {
  const changes = []; // { foodId, nameTh, field, before, after, rule }

  // Typical ash per food group (median of plausible measured values), used only
  // when a row's own ash is missing or corrupt. Real ash is small for most foods,
  // so the substitution moves carbs by ~1–2 g at most.
  const groupAshMedian = {};
  for (const group of new Set(source.map((f) => f.foodGroupTh))) {
    const values = source.filter((f) => f.foodGroupTh === group && ashIsPlausible(f)).map((f) => f.ash_g).sort((a, b) => a - b);
    if (values.length >= 5) groupAshMedian[group] = percentile(values, 0.5);
  }

  const record = (row, field, before, after, rule) => {
    changes.push({ foodId: row.foodId, nameTh: row.nameTh, field, before, after, rule });
    if (!(field in row.originalValues)) row.originalValues[field] = before;
  };

  const cleaned = source.map((original) => {
    const row = { ...original, estimated: [], originalValues: {} };

    // 1. carbTotal_g smaller than carbAvailable_g is impossible (total ⊇ available);
    //    these rows hold a shifted column (often the fibre value). Clear them.
    if (isNum(row.carbTotal_g) && isNum(row.carbAvailable_g) && row.carbTotal_g + 0.5 < row.carbAvailable_g) {
      record(row, 'carbTotal_g', row.carbTotal_g, null, 'carbTotal < carbAvailable (shifted column)');
      row.carbTotal_g = null;
    }

    //    A total that ignores the row's own fibre is a copy of the available value.
    if (isNum(row.carbTotal_g) && isNum(row.fiber_g) && (row.fiber_g > row.carbTotal_g + 0.5 || (row.carbTotal_g === row.carbAvailable_g && row.fiber_g > 0.5))) {
      record(row, 'carbTotal_g', row.carbTotal_g, null, 'carbTotal leaves out the fibre (copy of carbAvailable)');
      row.carbTotal_g = null;
    }

    // 2. Implausible ash: clear it so it can't poison carb-by-difference.
    if (isNum(row.ash_g) && !ashIsPlausible(row)) {
      record(row, 'ash_g', row.ash_g, null, 'ash impossible (mass balance or cap)');
      row.ash_g = null;
    }

    // 3. Fill missing available carbohydrate, best method first:
    //    by difference with the row's own ash → from measured energy →
    //    by difference with the food group's typical ash.
    if (!isNum(row.carbAvailable_g)) {
      const candidates = [
        ['carb by difference', () => carbByDifference(row)],
        ['carb from measured energy', () => carbFromEnergy(row)],
        ['carb by difference (typical ash for food group)', () => (groupAshMedian[row.foodGroupTh] == null ? null : carbByDifference(row, groupAshMedian[row.foodGroupTh]))],
      ];
      for (const [rule, compute] of candidates) {
        const value = compute();
        if (value == null) continue;
        record(row, 'carbAvailable_g', null, value, rule);
        row.carbAvailable_g = value;
        row.estimated.push('carbAvailable_g');
        // Without a fibre value, "by difference" still includes the fibre; merge-sources corrects it if INMU has one.
        if (rule.startsWith('carb by difference') && !isNum(row.fiber_g)) row.carbIncludesFiber = true;
        break;
      }
    }

    // 4. Fill missing energy from macros (Atwater).
    if (!isNum(row.kcal) && ['protein_g', 'fat_g', 'carbAvailable_g'].every((k) => isNum(row[k]))) {
      const value = Math.round(atwaterKcal(row));
      record(row, 'kcal', null, value, 'kcal from Atwater factors');
      row.kcal = value;
      row.estimated.push('kcal');
    }

    if (!row.estimated.length) delete row.estimated;
    if (!Object.keys(row.originalValues).length) delete row.originalValues;
    return row;
  });

  return { rows: cleaned, changes };
}

module.exports = { cleanThaiTable };
