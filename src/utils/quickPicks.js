// Suggestions shown on the Log screen before the user types anything.
// Thai eaters repeat meals a lot, so a food logged before can be logged again in one tap.

// Common Thai street/office meals, used until the user has logged anything.
export const POPULAR_FOODS = [
  'ข้าวมันไก่',
  'ข้าวกะเพราไก่',
  'ผัดไทย',
  'ข้าวผัด',
  'ส้มตำ',
  'ก๋วยเตี๋ยว',
  'ข้าวขาหมู',
  'ไข่เจียว',
];

// What a repeated entry copies. Its id, day and time are new, and scan details
// (scanId, the AI's guesses) stay with the scan they came from.
const REPEATED_FIELDS = [
  'name', 'servings', 'unit', 'grams', 'foodId',
  'kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium', 'calcium', 'iron', 'vitaminC',
];

/**
 * The latest entry of each food the user logged, newest first.
 * @param {Record<string, Array<{ name?: string, time?: string }>>} logsByDay
 * @param {number} limit
 */
export function recentFoods(logsByDay, limit = 8) {
  const entries = Object.entries(logsByDay || {})
    .flatMap(([dateKey, dayEntries]) =>
      (Array.isArray(dayEntries) ? dayEntries : []).map((entry, index) => ({
        entry,
        name: String(entry?.name || '').trim(),
        // Same-day entries without a time keep their logged order.
        sortKey: `${dateKey}|${entry?.time || ''}|${String(index).padStart(4, '0')}`,
      }))
    )
    .filter(({ name }) => name)
    .sort((a, b) => (a.sortKey < b.sortKey ? 1 : a.sortKey > b.sortKey ? -1 : 0));

  const latest = new Map();
  for (const { name, entry } of entries) {
    if (latest.size >= limit) break;
    if (!latest.has(name)) latest.set(name, { ...entry, name });
  }
  return [...latest.values()];
}

/** A new entry with the same food and amount as `entry`, for `meal`. */
export function repeatEntry(entry, meal) {
  const copy = Object.fromEntries(
    REPEATED_FIELDS.filter((field) => entry[field] != null).map((field) => [field, entry[field]])
  );
  return { ...copy, meal, source: 'repeat' };
}
