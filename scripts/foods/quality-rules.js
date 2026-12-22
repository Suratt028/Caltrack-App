// Checks for values that can't be right. An impossible value is taken out of the
// row, kept in the row's originalValues and listed in the build report; it is never
// replaced by a guess. Anything merely doubtful stays and is named in the row's `flags`.

const { NUTRIENTS, MICRONUTRIENTS, CORE, isNum, atwaterKcal, massPer100g, isComplete } = require('./common');

const SUGAR_TOLERANCE_G = 0.5;
const MASS_MAX_G = 105; // water + macros + ash per 100 g, allowing rounding
const MAX_KCAL = 902; // pure fat
const KCAL_REVIEW_REL = 0.25;
const KCAL_REVIEW_ABS = 20;

const DESSERT_GROUP = 'ขนมหวานและขนมอบ';
const ANIMAL_GROUPS = ['ไข่', 'เนื้อสัตว์ เป็ด ไก่ และผลิตภัณฑ์', 'ปลา กุ้ง สัตว์น้ำอื่นๆ และผลิตภัณฑ์'];
const PLANT_GROUPS = [
  'ผักและผลิตภัณฑ์', 'ผลไม้และผลิตภัณฑ์', 'ธัญพืชและผลิตภัณฑ์', 'ราก หัวของพืช และผลิตภัณฑ์',
  'ถั่วเมล็ดแห้ง พืชเมล็ด ผลไม้เปลือกแข็ง',
];

// Upper limits for the Thai table: 1.5x the highest value INMU or USDA measured in
// any food (computed from the data), except where those sources can't tell us.
const CEILING_FACTOR = 1.5;
const FIXED_CEILINGS = {
  vitaminE_mg: 150, // wheat germ oil, the richest food, has ~149
  iodine_ug: 1000, // only seaweed goes higher
  thiamin_mg: 15, // yeast extract; INMU itself has one 72.5 (T287), which is an error
};
const ANIMAL_VITAMIN_C_MAX = 60;

function takeOut(row, field, rule, log) {
  if (!isNum(row[field])) return;
  log.push({ foodId: row.foodId, nameTh: row.nameTh, field, before: row[field], after: null, rule });
  row.originalValues = { ...(row.originalValues || {}) };
  if (!(field in row.originalValues)) row.originalValues[field] = row[field];
  row[field] = null;
  if (row.valueSources) delete row.valueSources[field];
  if (row.estimated) {
    row.estimated = row.estimated.filter((f) => f !== field);
    if (!row.estimated.length) delete row.estimated;
  }
}

function ceilingsFrom(foods) {
  const out = { ...FIXED_CEILINGS };
  for (const field of MICRONUTRIENTS) {
    if (field in out) continue;
    const max = foods.reduce((m, v) => (isNum(v[field]) ? Math.max(m, v[field]) : m), 0);
    if (max > 0) out[field] = max * CEILING_FACTOR;
  }
  return out;
}

// The same number in two vitamin/mineral columns is a column-shift error: above 20 it
// happens in hundreds of Thai-table rows and almost never in INMU (retinol = vitamin A
// RAE is normal and not counted). Only the column that agrees with INMU most often is kept.
const TRUSTED_WHEN_REPEATED = ['phosphorus_mg', 'betacarotene_ug', 'vitaminC_mg'];
const MINERALS = ['calcium_mg', 'phosphorus_mg', 'magnesium_mg', 'sodium_mg', 'potassium_mg', 'iron_mg', 'copper_mg', 'zinc_mg'];
const REPEAT_MIN = 20;
function repeatedColumns(row) {
  const groups = new Map();
  for (const field of MICRONUTRIENTS) {
    if (!isNum(row[field]) || row[field] <= 0) continue;
    groups.set(row[field], [...(groups.get(row[field]) || []), field]);
  }
  const wrong = [];
  for (const [value, fields] of groups) {
    const distinct = fields.filter((f) => !(f === 'vitaminA_RAE_ug' && fields.includes('retinol_ug')));
    const threeMinerals = fields.filter((f) => MINERALS.includes(f)).length >= 3;
    if (distinct.length < 2 || (value <= REPEAT_MIN && !threeMinerals)) continue;
    const keep = TRUSTED_WHEN_REPEATED.find((f) => fields.includes(f));
    wrong.push(...fields.filter((f) => f !== keep));
  }
  return wrong;
}

/**
 * Thai-table rows only, before INMU fills gaps: takes out vitamin/mineral/sugar
 * values that can't be right. `reference`: value sets from INMU and USDA.
 */
function cleanMicronutrients(rows, reference, log) {
  const ceilings = ceilingsFrom(reference);
  for (const row of rows) {
    if (row.foodGroupTh === DESSERT_GROUP) {
      // In this table "sugar" and "vitamin E" hold kcal per serving (e.g. 452 kcal/100 g,
      // 55 g serving: "sugar" 248), so the neighbouring columns can't be trusted either.
      for (const field of ['sugar_g', 'sodium_mg', 'vitaminC_mg', 'vitaminE_mg']) {
        takeOut(row, field, 'dessert table: column holds another quantity', log);
      }
    }
    for (const field of repeatedColumns(row)) takeOut(row, field, 'same number repeated in several columns', log);
    if (PLANT_GROUPS.includes(row.foodGroupTh) && row.retinol_ug > 0) {
      if (row.vitaminA_RAE_ug === row.retinol_ug) takeOut(row, 'vitaminA_RAE_ug', 'copy of the impossible retinol value', log);
      takeOut(row, 'retinol_ug', 'retinol in a plant food', log);
    }
    if (ANIMAL_GROUPS.includes(row.foodGroupTh) && row.vitaminC_mg > ANIMAL_VITAMIN_C_MAX) {
      takeOut(row, 'vitaminC_mg', `vitamin C above ${ANIMAL_VITAMIN_C_MAX} mg in meat, fish or egg`, log);
    }
    for (const [field, max] of Object.entries(ceilings)) {
      if (row[field] > max) takeOut(row, field, 'far above any measured food', log);
    }
  }
}

/** Every row, after merging: takes out impossible values and returns the row's flags. */
function checkRow(row, log) {
  for (const [field, max] of Object.entries(FIXED_CEILINGS)) {
    if (row[field] > max) takeOut(row, field, 'far above any measured food', log);
  }
  for (const field of NUTRIENTS) {
    if (row[field] < 0) takeOut(row, field, 'negative', log);
  }
  if (isNum(row.sugar_g) && isNum(row.carbAvailable_g) && row.sugar_g > row.carbAvailable_g + SUGAR_TOLERANCE_G) {
    takeOut(row, 'sugar_g', 'sugar above available carbohydrate', log);
  }
  const flags = [];
  if (row.kcal > MAX_KCAL) flags.push('kcal-too-high');
  if (massPer100g(row) > MASS_MAX_G) flags.push('mass-over-100g');
  if (isNum(row.fiber_g) && isNum(row.carbTotal_g) && row.fiber_g > row.carbTotal_g + 0.5) flags.push('fiber-over-carbs');
  if (isComplete(row) && !(row.estimated || []).includes('kcal')) {
    const diff = Math.abs(row.kcal - atwaterKcal(row));
    if (diff > KCAL_REVIEW_ABS && diff / Math.max(row.kcal, 1) > KCAL_REVIEW_REL) flags.push('kcal-macros-disagree');
  }
  if (CORE.some((k) => !isNum(row[k]))) flags.push('incomplete');
  return flags;
}

module.exports = { cleanMicronutrients, checkRow, repeatedColumns, ceilingsFrom };
