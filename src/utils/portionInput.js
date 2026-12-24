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

export function convertAmount(grams, weight, min, max) {
  const amount = Number((grams / weight).toFixed(5));
  return amount >= min && amount <= max && Math.round(amount * weight) === grams
    ? amount : null;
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
