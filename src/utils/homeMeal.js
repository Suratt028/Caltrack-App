export function nextMidnightDelay(now) {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next - now;
}

export function calendarOffset(date, today) {
  const stamp = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.min(0, (stamp(date) - stamp(today)) / 86400000);
}

export function homeLogsState(loading, error) {
  return error ? 'error' : loading ? 'loading' : 'ready';
}

export function mealBatch(dateKey, meal, entries) {
  return {
    dateKey, meal, saved: [],
    items: entries.map((entry, index) => ({
      entry, retryKey: JSON.stringify(['home', dateKey, meal, entry.id, index]),
    })),
  };
}

// Only advance past confirmed writes. Keep the original source order on retry.
export async function copyBatch(batch, add) {
  const saved = [...batch.saved];
  try {
    for (const item of batch.items.slice(saved.length)) {
      const result = await add(item.entry, batch.dateKey, item.retryKey);
      if (!result?.id || saved.some((row) => row.id === result.id)) throw new Error('เซิร์ฟเวอร์ไม่ได้ยืนยันการบันทึกอาหาร');
      saved.push({ id: result.id, snapshot: JSON.stringify(result) });
    }
    return { ...batch, saved, tone: 'success', message: `เพิ่ม ${saved.length} รายการแล้ว` };
  } catch (error) {
    const reason = error?.message ? ` · ${error.message}` : '';
    return { ...batch, saved, tone: 'error', message: `ยืนยันการเพิ่มได้ ${saved.length} จาก ${batch.items.length} รายการ${reason}` };
  }
}

export async function undoBatch(batch, readDay, remove) {
  const saved = [...batch.saved];
  try {
    while (saved.length) {
      const { id, snapshot } = saved[saved.length - 1];
      const matches = readDay(batch.dateKey).filter((row) => row.id === id);
      if (matches.length !== 1 || JSON.stringify(matches[0]) !== snapshot) {
        return { ...batch, saved: [], items: [], tone: 'warning', message: 'ข้อมูลเปลี่ยนแล้ว หยุดเลิกทำ กรุณาตรวจรายการที่เหลือ' };
      }
      await remove(id, batch.dateKey);
      saved.pop();
    }
    return null;
  } catch (error) {
    return { ...batch, saved, items: [], tone: 'error', message: error?.message || 'เลิกทำไม่สำเร็จ กรุณาลองอีกครั้ง' };
  }
}
