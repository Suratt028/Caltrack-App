export async function runManualSave(pending, save) {
  if (pending.current) return;
  pending.current = true;
  try {
    await save();
  } finally {
    pending.current = false;
  }
}

// Thai grouping takes precedence over a decimal comma for values like 1,000.
export function parseLogKcal(input) {
  const text = input.trim();
  if (/^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/.test(text)) {
    return Number(text.replace(/,/g, ''));
  }
  return /^(?:\d+([.,]\d+)?|[.,]\d+)$/.test(text) ? Number(text.replace(',', '.')) : NaN;
}

export async function saveRepeatWithUndo(entry, dateKey, add, remove) {
  const saved = await add(entry, dateKey);
  return () => remove(saved.id, dateKey);
}
