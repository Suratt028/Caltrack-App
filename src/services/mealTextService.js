// "เพิ่มรายการใหม่": a typed or spoken sentence → foods to check before saving.
import { API_BASE_URL } from '../config';
import { authHeaders, fetchWithTimeout, notifyUnauthorized } from './atlasService';
import { searchFoodRows } from './foodService';
import { todayKey } from '../utils/calculations';
import { validScan } from '../utils/scanReview';
import { MAX_ITEMS, foodCandidate, groupMealItems, readMealText } from '../utils/mealText';

// The server gives the AI 8 s, then looks every food up.
const PARSE_TIMEOUT_MS = 25000;
const DEMO_CANDIDATES = 5;
const NO_FOOD_MESSAGE = 'ไม่พบชื่ออาหารในข้อความ ลองพิมพ์ชื่อเมนู เช่น "ข้าวมันไก่ 1 จาน"';

const isGroup = (group) => validScan(group)
  && (group.dateKey === null || /^\d{4}-\d{2}-\d{2}$/.test(group.dateKey));

/**
 * One group per day and meal: { dateKey|null, dayStatus, meal|null, items }. A null is
 * something the text doesn't say, for the user to choose.
 * @returns {Promise<{ groups: object[], unsure: boolean, aiUnavailable: boolean }>} `unsure`: split by rules
 * that weren't certain; `aiUnavailable`: because the AI should have helped but couldn't.
 */
export async function parseMealText(text) {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/ai/parse-meal`,
    {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ text, today: todayKey() }),
    },
    { timeoutMs: PARSE_TIMEOUT_MS }
  );
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    notifyUnauthorized();
    throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
  }
  if (!response.ok) throw Object.assign(new Error(data.error || 'แยกรายการไม่สำเร็จ กรุณาลองใหม่'), { code: data.code });
  if (!Array.isArray(data.groups) || !data.groups.length || !data.groups.every(isGroup)) {
    throw new Error('ผลที่ได้ไม่สมบูรณ์ กรุณาลองใหม่');
  }
  return { groups: data.groups, unsure: Boolean(data.unsure), aiUnavailable: Boolean(data.aiUnavailable) };
}

/** The demo account has no sign-in, so its text is split by rules on the device and never reaches the AI. */
export async function parseMealTextDemo(text) {
  const read = readMealText(text).slice(0, MAX_ITEMS);
  const items = await Promise.all(read.map(async ({ name, ...item }) => {
    const rows = await searchFoodRows(name, DEMO_CANDIDATES);
    return {
      ...item,
      name_th: name,
      candidates: rows.map((row) => foodCandidate(row, row.nameTh === name && row.matchType !== 'fuzzy')),
    };
  }));
  if (!items.some((item) => item.candidates.length)) throw new Error(NO_FOOD_MESSAGE);
  const unsure = !items.every((item) => item.candidates[0]?.confident);
  return { groups: groupMealItems(items, todayKey()), unsure, aiUnavailable: false };
}
