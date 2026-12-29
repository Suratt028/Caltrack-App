// Shows the egg on a rice dish as its own item in a photo scan.
//
// The AI is told to give rice with a topping as one item, so it answers "ข้าวราดผัดกะเพราไก่สับ,
// ไข่ดาว". Our food table has no such row: it matched the dish without the egg, and the
// egg's energy was lost. The name is split by the same rule as typed text (splitEgg).
//
// What the AI estimated is divided, never added to:
//   egg  = the table's usual weight for one egg × the number of eggs, and that weight's
//          nutrition from the table, but never more than the AI gave the whole plate;
//   dish = the AI's figure for the plate − the egg.
// A nutrient the AI left out stays unknown for both. One the table lacks is divided by weight.
const { splitEgg } = require('../src/utils/mealText');

// Less rice and topping than this isn't a plate: the AI meant a small portion, or saw mostly egg.
const MIN_DISH_GRAMS = 100;

// The scan's names for a nutrient → the food table's.
const NUTRIENTS = {
  kcal: 'kcal', protein: 'protein_g', carbs: 'carbAvailable_g', fat: 'fat_g', fiber: 'fiber_g',
  sugar: 'sugar_g', sodium: 'sodium_mg', calcium: 'calcium_mg', iron: 'iron_mg', vitaminC: 'vitaminC_mg',
};
const EGG_IN_ENGLISH = /[\s,]*(?:(?:topped with|with|and|plus|\+|&)\s*)?(?:(?:an?|two|three|\d+)\s+)?(?:(?:crispy|thai|fried|boiled|sunny[- ]side[- ]up)\s+)*(?:eggs?|omelet(?:te)?s?)\s*$/i;

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const number = (value) => (value === null || value === undefined || String(value).trim() === '' ? NaN : Number(value));

function divide(item, { dish, egg, count }, food) {
  const total = item.estimated_grams;
  const likely = number(total.likely);
  const eggGrams = number(food?.servingUnit?.grams) * count;
  if (!(eggGrams > 0) || !(likely - eggGrams >= MIN_DISH_GRAMS)) return [item];

  const dishGrams = { ...total };
  const ownGrams = {};
  for (const key of ['min', 'likely', 'max']) {
    const whole = number(total[key]);
    if (!(whole >= 0)) continue; // left out by the AI: handled as before, from `likely`
    dishGrams[key] = Math.max(0, whole - eggGrams);
    ownGrams[key] = whole - dishGrams[key];
  }

  const dishNutrition = { ...item.estimated_nutrition };
  const eggNutrition = {};
  for (const [key, field] of Object.entries(NUTRIENTS)) {
    const whole = number(item.estimated_nutrition?.[key]);
    if (!(whole >= 0)) continue;
    const fromTable = isNumber(food[field]) ? (food[field] * eggGrams) / 100 : (whole * eggGrams) / likely;
    eggNutrition[key] = Math.round(Math.min(whole, fromTable) * 10) / 10;
    dishNutrition[key] = Math.max(0, Math.round((whole - eggNutrition[key]) * 10) / 10);
  }
  // The egg would take all the energy: the estimate doesn't fit this split.
  if (eggNutrition.kcal > 0 && dishNutrition.kcal === 0) return [item];

  return [
    {
      ...item,
      name_th: dish,
      name_en: String(item.name_en || '').replace(EGG_IN_ENGLISH, ''),
      aliases: (Array.isArray(item.aliases) ? item.aliases : []).map((alias) => splitEgg(alias)?.dish || alias),
      estimated_grams: dishGrams,
      estimated_nutrition: dishNutrition,
    },
    {
      name_th: egg,
      name_en: food.nameEn || '',
      estimated_grams: ownGrams,
      estimated_nutrition: eggNutrition,
      confidence: item.confidence,
    },
  ];
}

/**
 * @param {object[]} items  the AI's items, already checked by isUsableScanItem
 * @param {(name: string) => Promise<object|undefined>} findEgg  the food-table row for an egg's name
 * @returns {Promise<object[]>} the items, with the egg after its dish; unchanged where nothing fits
 */
async function splitScanToppings(items, findEgg) {
  // The AI already listed an egg by itself: it may be the same one.
  if (items.some((item) => item.name_th.trim().startsWith('ไข่'))) return items;
  const result = [];
  for (const item of items) {
    const parts = splitEgg(item.name_th);
    result.push(...(parts ? divide(item, parts, await findEgg(parts.egg)) : [item]));
  }
  return result;
}

module.exports = { MIN_DISH_GRAMS, splitScanToppings };
