// How a logged food entry's time and amount are shown (Home and MealEntryCard).

/** Minutes since midnight, or -1. Times are ISO timestamps; older entries may hold "HH:mm". */
export function entryMinutes(time) {
  if (!time) return -1;
  const clock = /^(\d{1,2}):(\d{2})$/.exec(String(time));
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const date = new Date(time);
  return Number.isNaN(date.getTime()) ? -1 : date.getHours() * 60 + date.getMinutes();
}

/** Local "HH:mm", or '' when there is no usable time. */
export function entryClock(time) {
  const minutes = entryMinutes(time);
  if (minutes < 0) return '';
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** "2 จาน (≈500 ก.)", "150 กรัม", "2 ที่"; '' for a plain single serving. */
export function entryServing({ servings, unit, grams } = {}) {
  const count = Number(servings) || 0;
  const gramCount = Math.round(Number(grams) || 0);
  if (unit === 'กรัม' && gramCount > 0) return `${gramCount.toLocaleString('th-TH')} กรัม`;
  if (unit && count > 0) return `${count} ${unit}${gramCount > 0 ? ` (≈${gramCount} ก.)` : ''}`;
  return count > 0 && count !== 1 ? `${count} ที่` : '';
}
