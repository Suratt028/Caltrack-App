// Looks up dishes named in the chat in our food table. See server/chatFoods.js.
import { API_BASE_URL } from '../config';
import { fetchWithTimeout } from './atlasService';
import { normalizeNutritionFood } from './foodService';

const cache = new Map(); // name -> promise of { confident, foods }; a dish keeps one number on screen

async function load(names) {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/chat/foods?${names.map((name) => `name=${encodeURIComponent(name)}`).join('&')}`
  );
  const { matches, error } = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(matches)) throw new Error(error || 'ค้นหาฐานข้อมูลอาหารไม่สำเร็จ');
  return matches;
}

/** For each name, in order: { confident, foods }. confident means foods[0] is that dish. */
export function matchDishes(names) {
  const missing = [...new Set(names)].filter((name) => !cache.has(name));
  if (missing.length) {
    const loading = load(missing);
    missing.forEach((name, index) => {
      const match = loading.then((matches) => ({
        confident: Boolean(matches[index]?.confident),
        foods: (matches[index]?.foods || []).map(normalizeNutritionFood),
      }));
      cache.set(name, match);
      match.catch(() => cache.delete(name));
    });
  }
  return Promise.all(names.map((name) => cache.get(name)));
}
