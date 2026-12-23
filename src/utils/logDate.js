// Which day a new food entry goes to. Screens pass "YYYY-MM-DD" keys around;
// today is the default and never needs spelling out.
import { todayKey } from './calculations';

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

function dateFromKey(key) {
  const match = DATE_KEY.exec(String(key || ''));
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return todayKey(date) === key ? date : null;
}

/** The key of the day before `key`. */
export function previousDayKey(key) {
  const date = dateFromKey(key) || new Date();
  date.setDate(date.getDate() - 1);
  return todayKey(date);
}

/**
 * The earlier day a route param asks for, or null for today. Route params can
 * come from an edited URL, so bad and future dates fall back to today.
 */
export function pastDayParam(value, today = todayKey()) {
  return dateFromKey(value) && value < today ? value : null;
}

/** "วันนี้", "เมื่อวาน", or a short date such as "อ. 22 ธ.ค.". */
export function dayLabel(key, today = todayKey()) {
  if (!key || key === today) return 'วันนี้';
  if (key === previousDayKey(today)) return 'เมื่อวาน';
  const date = dateFromKey(key);
  return date ? date.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
}
