import { parseLogKcal } from './logScreenActions';
import { nutritionForGrams } from './foodPortions';

export function portionNutrition(per100, grams) {
  const scaled = nutritionForGrams(per100, grams);
  const missing = ['kcal', 'protein', 'carbs', 'fat'].filter((key) => missingValue(per100[key]));
  for (const key of missing) delete scaled[key];
  for (const key of ['fiber', 'sugar', 'sodium', 'calcium', 'iron', 'vitaminC']) {
    if (!missingValue(per100[key])) scaled[key] = Number(per100[key]) * grams / 100;
  }
  return { scaled, missing };
}

export function parseAmount(raw, min, max) {
  const value = parseLogKcal(String(raw));
  return value >= min && value <= max ? value : null;
}

// The shortest amount that still weighs the same: 100 g of a 70 g bun is 1.43, not 1.42857.
export function convertAmount(grams, weight, min, max) {
  for (let digits = 0; digits <= 5; digits += 1) {
    const amount = Number((grams / weight).toFixed(digits));
    if (Math.round(amount * weight) === grams) return amount >= min && amount <= max ? amount : null;
  }
  return null;
}

export function missingValue(value) {
  return !['number', 'string'].includes(typeof value) || !String(value).trim()
    || !Number.isFinite(Number(value)) || Number(value) < 0;
}

export function invalidPortionDate(key, today, pastDay) {
  return key !== undefined && key !== today && !pastDay;
}

export function invalidPortionMeal(meal, options) {
  return !options.some(({ value }) => value === meal);
}
