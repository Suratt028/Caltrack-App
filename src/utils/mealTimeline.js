function timeline(entries) {
  let total = 0;
  return entries.map((entry, index) => {
    const stamp = entry.time || entry.loggedAt;
    const date = stamp ? new Date(stamp) : null;
    // Older entries hold "HH:mm", as in logEntry.js.
    const clock = /^(\d{1,2}):(\d{2})$/.exec(String(stamp || ''));
    const minute = clock ? Number(clock[1]) * 60 + Number(clock[2])
      : date && Number.isFinite(date.getTime()) ? date.getHours() * 60 + date.getMinutes() : null;
    return { entry, minute, stamp: date?.getTime() || 0, id: String(entry.id ?? index), kcal: Number(entry.kcal) };
  }).filter(row => Number.isFinite(row.kcal) && row.kcal >= 0)
    .sort((a, b) => (a.minute ?? 1440) - (b.minute ?? 1440) || a.stamp - b.stamp)
    .map(row => {
      total += row.kcal;
      return { ...row, total };
    });
}

function windowStart(center, span) {
  return Math.min(1440 - span, Math.max(0, Math.round(center - span / 2)));
}

function inWindow(rows, start, end) {
  return rows.filter(row => row.minute != null && row.minute >= start && row.minute <= end);
}

const spans = [1440, 720, 360, 180, 60, 30];

function wheelWindow(start, span, ratio, delta) {
  const next = spans[spans.indexOf(span) + (delta < 0 ? 1 : -1)] || span;
  const position = Math.min(1, Math.max(0, ratio));
  return { span: next, start: windowStart(start + (span - next) * position + next / 2, next) };
}

function panStart(start, span, pixels, width) {
  return Math.max(0, Math.min(1440 - span, Math.round(start - pixels * span / width)));
}

module.exports = { timeline, windowStart, inWindow, spans, wheelWindow, panStart };
