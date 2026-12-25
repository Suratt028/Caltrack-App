const core = ['kcal', 'protein', 'carbs', 'fat'];

function validNutrition(values) {
  return !!values && core.every((key) => Number.isFinite(values[key])) &&
    Object.values(values).every((value) => value == null || (Number.isFinite(value) && value >= 0));
}

function validGrams(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()))) return false;
  return Number(value) >= 1 && Number(value) <= 5000;
}

function checkedBreakdown(items, rows, normalize) {
  const invalid = new Error('ผลคำนวณไม่ครบหรือไม่ตรงกับรายการอาหาร กรุณาลองใหม่');
  if (!Array.isArray(rows) || rows.length !== items.length) throw invalid;
  return Object.fromEntries(items.map((item, index) => {
    const row = rows[index];
    if (row?.foodId !== item.foodId || row.grams !== Number(item.grams)) throw invalid;
    const values = normalize(row.nutrition);
    if (!validNutrition(values)) throw new Error('ข้อมูลสารอาหารไม่ครบ กรุณาเลือกอาหารอื่นที่ใกล้เคียง');
    return [item.id, values];
  }));
}

const hasText = (value) => typeof value === 'string' && !!value.trim();

function validScan(result) {
  return Array.isArray(result?.items) && result.items.length > 0 && result.items.every((item) =>
    hasText(item?.name_th || item?.nameTh || item?.name) &&
    (item.foodId == null || hasText(item.foodId)) &&
    (item.candidates == null || (Array.isArray(item.candidates) && item.candidates.every((candidate) =>
      hasText(candidate?.foodId) && hasText(candidate.nameTh || candidate.nameEn)
    )))
  );
}

function servingGrams(unit) {
  return validGrams(unit?.grams) ? Number(unit.grams) : 100;
}

function reviewName(items) {
  return items.map((item) => item.name).join(' + ').slice(0, 200).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
}

module.exports = { validNutrition, validGrams, checkedBreakdown, validScan, servingGrams, reviewName };
