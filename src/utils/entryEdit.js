// Changing an entry that is already logged. The log keeps totals, not per-100 g
// values, so a new amount scales what was saved.

// Everything that grows with the amount, and how many decimals it is kept to.
const SCALED_FIELDS = {
  kcal: 0,
  protein: 1,
  carbs: 1,
  fat: 1,
  fiber: 1,
  sugar: 1,
  sodium: 0,
  calcium: 1,
  iron: 2,
  vitaminC: 1,
};

const roundTo = (value, digits) => Math.round(value * 10 ** digits) / 10 ** digits;

/** The amount control for an entry: grams when it was weighed, servings otherwise. */
export function entryAmount(entry = {}) {
  const grams = Math.round(Number(entry.grams) || 0);
  if (entry.unit === 'กรัม' && grams > 0) {
    return { amount: grams, unit: 'กรัม', isGrams: true, step: 10, min: 1, max: 2000 };
  }
  return { amount: Number(entry.servings) || 1, unit: entry.unit || 'ที่', isGrams: false, step: 0.5, min: 0.5, max: 100 };
}

/** Typed in by hand (a name and kcal, no other nutrients), so those two can be corrected directly. */
export function isTypedEntry(entry = {}) {
  return !entry.foodId && !entry.unit && !['protein', 'carbs', 'fat'].some((field) => Number(entry[field]) > 0);
}

/** The fields that change when the entry becomes `amount` instead of its current amount. */
export function amountPatch(entry, amount) {
  const current = entryAmount(entry);
  if (!(amount > 0) || amount === current.amount) return {};
  const ratio = amount / current.amount;
  const patch = {};
  for (const [field, digits] of Object.entries(SCALED_FIELDS)) {
    const value = Number(entry[field]);
    if (entry[field] != null && Number.isFinite(value)) patch[field] = roundTo(value * ratio, digits);
  }
  if (current.isGrams) return { ...patch, grams: Math.round(amount) };
  const grams = Number(entry.grams);
  return { ...patch, servings: amount, ...(grams > 0 && { grams: Math.round(grams * ratio) }) };
}
