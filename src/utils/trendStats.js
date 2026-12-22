// Range summaries shared by Home (7-day overview) and Trends.
// Rule everywhere: averages and "within goal" count finished days with food
// logged; empty days and today (still in progress) are left out.
import { todayKey } from './calculations';
import { sumDayTotals } from '../data/userDataTransforms';

/**
 * One row per date key, oldest first; days with nothing logged keep their slot.
 * @param {Record<string, object[]>} logsByDay
 * @param {string[]} dateKeys
 * @param {number|null} goalKcal
 */
export function summarizeDays(logsByDay, dateKeys, goalKcal = 0, today = todayKey()) {
  return dateKeys.map((date) => {
    const totals = sumDayTotals(logsByDay?.[date]);
    const logged = totals.kcal > 0 || totals.protein + totals.carbs + totals.fat > 0;
    return {
      date,
      ...totals,
      logged,
      isToday: date === today,
      overGoal: logged && goalKcal > 0 && totals.kcal > goalKcal,
    };
  });
}

export const finishedDays = (days) => days.filter((day) => day.logged && !day.isToday);

/** Rounded mean kcal of the given days, or null when there are none. */
export function averageKcal(days) {
  if (!days.length) return null;
  return Math.round(days.reduce((sum, day) => sum + day.kcal, 0) / days.length);
}

/** Weight change (kg) from the oldest weigh-in in the last `days` days to the newest, or null. */
export function weightChange(weightsByDay, days = 30, now = new Date()) {
  const from = new Date(now);
  from.setDate(from.getDate() - days);
  const fromKey = todayKey(from);
  const recent = Object.keys(weightsByDay || {}).filter((key) => key >= fromKey).sort();
  if (recent.length < 2) return null;
  const change = Number(weightsByDay[recent[recent.length - 1]]) - Number(weightsByDay[recent[0]]);
  return Number.isFinite(change) ? Math.round(change * 10) / 10 : null;
}
