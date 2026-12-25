// How a logged food entry's time and amount are shown (Home and MealEntryCard).

// Milliseconds since midnight, or -1. Times are ISO timestamps; older entries may hold "HH:mm".
function entryMilliseconds(time) {
  if (!time) return -1;
  const clock = /^(\d{1,2}):(\d{2})$/.exec(String(time));
  if (clock) return (Number(clock[1]) * 60 + Number(clock[2])) * 60000;
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) return -1;
  return (date.getHours() * 60 + date.getMinutes()) * 60000 + date.getSeconds() * 1000 + date.getMilliseconds();
}

/** Minutes since midnight, or -1 when there is no usable time. */
export function entryMinutes(time) {
  const milliseconds = entryMilliseconds(time);
  return milliseconds < 0 ? -1 : Math.floor(milliseconds / 60000);
}

/** Sorts earlier times first, telling apart entries logged within the same minute. */
export function compareEntryTimes(a, b) {
  return entryMilliseconds(a) - entryMilliseconds(b);
}

/** Local "HH:mm", or '' when there is no usable time. */
export function entryClock(time) {
  const minutes = entryMinutes(time);
  if (minutes < 0) return '';
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** "2 จาน ≈ 500 กรัม", "150 กรัม", "2 ที่"; '' for a plain single serving. */
export function entryServing({ servings, unit, grams } = {}) {
  const count = Number(servings) || 0;
  const gramCount = Math.round(Number(grams) || 0);
  if (unit === 'กรัม' && gramCount > 0) return `${gramCount.toLocaleString('th-TH')} กรัม`;
  if (unit && count > 0) return `${count} ${unit}${gramCount > 0 ? ` ≈ ${gramCount.toLocaleString('th-TH')} กรัม` : ''}`;
  return count > 0 && count !== 1 ? `${count} ที่` : '';
}
