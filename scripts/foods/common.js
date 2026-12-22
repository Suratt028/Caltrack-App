// Shared by the food dataset build (scripts/build-foods.js) and its stages.

const NUTRIENTS = [
  'kcal', 'water_g', 'protein_g', 'fat_g', 'carbAvailable_g', 'carbTotal_g', 'fiber_g', 'sugar_g', 'ash_g',
  'calcium_mg', 'phosphorus_mg', 'magnesium_mg', 'sodium_mg', 'potassium_mg', 'iron_mg', 'copper_mg', 'zinc_mg',
  'iodine_ug', 'betacarotene_ug', 'retinol_ug', 'vitaminA_RAE_ug', 'thiamin_mg', 'riboflavin_mg', 'niacin_mg',
  'vitaminC_mg', 'vitaminE_mg', 'folate_ug', 'cholesterol_mg', 'saturatedFat_g',
];
// Vitamins, minerals and other values outside the energy/macro balance.
const MICRONUTRIENTS = NUTRIENTS.slice(NUTRIENTS.indexOf('calcium_mg'));
// Without these four a food can't be logged.
const CORE = ['kcal', 'protein_g', 'fat_g', 'carbAvailable_g'];
const MASS_FIELDS = ['water_g', 'protein_g', 'fat_g', 'carbAvailable_g', 'fiber_g', 'ash_g'];
// Atwater general factors (kcal per gram); fibre counted at 2 kcal/g.
const KCAL_PER_G = { protein: 4, carb: 4, fat: 9, fiber: 2 };

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;
const atwaterKcal = (f) => KCAL_PER_G.protein * f.protein_g + KCAL_PER_G.carb * f.carbAvailable_g
  + KCAL_PER_G.fat * f.fat_g + KCAL_PER_G.fiber * (isNum(f.fiber_g) ? f.fiber_g : 0);
const massPer100g = (f) => MASS_FIELDS.reduce((sum, k) => sum + (isNum(f[k]) ? f[k] : 0), 0);
const isComplete = (f) => CORE.every((k) => isNum(f[k]));

// Same kcal, protein, fat and water: the two records describe one sample, whatever
// they are called. Water matters: rice noodles and longan share the other three.
// Oils and sugar are excluded: "0 water, 0 protein, 100 fat" is true of every oil.
function identicalValues(a, b) {
  const keys = ['kcal', 'protein_g', 'fat_g', 'water_g'];
  return keys.every((k) => isNum(a[k]) && a[k] === b[k]) && a.water_g > 0 && a.protein_g + a.fat_g > 0;
}

module.exports = { NUTRIENTS, MICRONUTRIENTS, CORE, KCAL_PER_G, isNum, round1, round2, atwaterKcal, massPer100g, isComplete, identicalValues };
