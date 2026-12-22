// Stage 2: hand-reviewed fixes and additions from INMU on top of the cleaned Thai table.
// Each decision names the INMU record it relies on and why.

const { NUTRIENTS, CORE, isNum, atwaterKcal } = require('./common');

const INMU_SOURCE = 'INMU Thai Food Composition Database, online v3 (2025)';
const GROUP_BY_INMU_PREFIX = {
  T: ['อาหารปรุงสำเร็จ อาหารจานเดียว', 'One plate dishes, main dishes, local foods'],
  F: ['เนื้อสัตว์ เป็ด ไก่ และผลิตภัณฑ์', 'Meat, poultry and their products'],
  Q: ['อื่นๆ ของทอด เครื่องดื่ม', 'Miscellaneous (Fried foods, beverages)'],
};

// Common dishes the AI scan returns that had no database row. All have complete
// kcal/protein/fat/carbs in INMU. nameTh keeps INMU's wording unless noted.
const ADDITIONS = [
  { inmuId: 1491, why: 'ต้มยำกุ้ง was missing (only noodle versions existed)' },
  { inmuId: 1492, why: 'ต้มยำไก่ was missing' },
  { inmuId: 1489, why: 'ต้มข่าไก่ was missing (only ต้มข่า ทูน่า existed)' },
  { inmuId: 1446, nameTh: 'ผัดกะเพราไก่', why: 'ผัดกะเพราไก่ without rice was missing. INMU names it "กระเพราไก่"; renamed to the usual dish name with the standard spelling so scans match' },
  { inmuId: 1456, why: 'แกงเขียวหวานไก่ on its own was missing (only with rice / ขนมจีน)' },
  { inmuId: 1551, why: 'ข้าวต้มหมู was missing' },
  { inmuId: 1569, why: 'โจ๊กหมู was missing' },
  { inmuId: 900, why: 'ไก่ย่าง was missing' },
  { inmuId: 1513, why: 'ส้มตำไทย was missing (only ปู-กุ้ง / ปลาร้า / อีสาน)' },
  { inmuId: 1519, why: 'หมูสะเต๊ะ was missing (closest INMU record to grilled pork; หมูปิ้ง itself is not in INMU)' },
  { inmuId: 1527, why: 'ก๋วยเตี๋ยวเส้นปลา was missing' },
  { inmuId: 1555, why: 'ข้าวมันไก่ต้ม was missing (only generic ข้าวมันไก่)' },
  { inmuId: 1556, why: 'ข้าวมันไก่ทอด was missing' },
  { inmuId: 1404, nameTh: 'ชานม', why: 'No tea drink with complete values existed' },
];

// Changes to existing rows.
//  - 'replace': use INMU's full nutrient set (our row is empty, inconsistent, or a different sample)
//  - 'set': change only the listed fields
//  - 'rename': change nameTh only
const UPDATES = [
  { foodId: '5137', action: 'replace', inmuId: 809, why: 'Row had no nutrient values at all; INMU E117 is the same food (ส้มเช้ง, Citrus sinensis)' },
  { foodId: '14023', action: 'replace', inmuId: 1003, why: 'Row lacked kcal and carbs. INMU F154 is a different sample (P 14.7 vs 16.9 g), so its full set is used instead of mixing samples' },
  { foodId: '4187', action: 'set', inmuId: 588, fields: ['kcal'], why: 'Protein/fat/carbs equal INMU D133 exactly, but kcal was 11 instead of 35' },
  { foodId: '6027', action: 'replace', inmuId: 932, why: 'Stated 16 kcal contradicts its own macros (≈50); INMU F50 gives a consistent set (24 kcal)' },
  { foodId: '7016', action: 'atwater', inmuId: 1071, why: 'Stated 29 kcal contradicts its own macros. Recomputed from them (≈88); INMU G37 (another grouper species) is 82 kcal, which corroborates' },
  { foodId: '11139', action: 'rename', nameTh: 'แกงหอยขม, ภาคกลาง', inmuId: 1473, why: 'Duplicate name. Its macros (P 5.5, F 10) match INMU T292 central style' },
  { foodId: '11191', action: 'rename', nameTh: 'แกงหอยขม, ภาคอีสาน', inmuId: 1474, why: 'Duplicate name. Its macros (P 5.4, F 0.3) match INMU T293 northeastern style' },
  { foodId: '4025', action: 'rename', nameTh: 'ขมิ้นมะม่วง (ขมิ้นขาว)', why: 'Duplicate of 10004 ขมิ้นขาว. This row is mango ginger (Curcuma amada), which is also called ขมิ้นมะม่วง' },
];

// Looked up in INMU but not changed automatically.
const UNRESOLVED = [
  { ref: '4208 ส้มป่อย', note: 'Our row lists Raphanus sativus (radish) as the species and its values differ from INMU D329 ผักส้มป่อย (Acacia concinna, 57 kcal). Which food the row means needs a person to decide.' },
  { ref: '4181 มะเดื่อ, ผลอ่อน', note: 'INMU D345 is incomplete too (no kcal, fat or carbs).' },
  { ref: '4183 มะยม, ยอดอ่อน', note: 'kcal contradicts its macros; INMU D251 has no kcal to compare.' },
  { ref: '5048 เชอร์รี่นอก', note: 'Not in INMU (only wild cherry / cherry tomato).' },
  { ref: '7058 ปลาส้ม, ตัวใหญ่, ปลาหมัก', note: 'INMU only has fried or small/ground variants, not this one.' },
  { ref: '11 café drinks (14046–14058)', note: 'Coffee/tea café drinks are not in INMU. Values would need another source (e.g. the café or a recipe calculation).' },
  { ref: 'Fried garnishes (14039–14045, 14014, 14016)', note: 'Fried garlic, shallot, lemongrass, basil, etc. are not in INMU (only raw versions).' },
  { ref: 'Other incomplete rows (4049, 4077, 4078, 4126, 5047)', note: 'Not found in INMU.' },
  { ref: 'Duplicate names: ลูกชิ้นปลา ทอด (7086 = 14022, identical values)', note: 'True duplicate. Removing one is safe for new logs, but not done automatically.' },
  { ref: 'Duplicate names: ลูกชิ้นกุ้ง ทอด, สมันปลา, ขนมจีนน้ำพริก, ขนมจีนน้ำยาป่า', note: 'Different values from different sources; INMU has no matching variants to tell them apart. Keep, or rename after checking the original tables.' },
  { ref: 'Dishes still missing: ข้าวสวย, ไก่ทอด, หมูปิ้ง, ลาบหมู, ชาไทย, ก๋วยเตี๋ยวเรือ', note: 'Not in INMU online v3, or INMU has no kcal/carbs (ข้าวเจ้า สุก A11). Existing rows cover some: ข้าวเจ้า, นึ่ง; ลาบคั่ว, หมู.' },
  { ref: 'INMU dishes skipped as incomplete', note: 'แกงเขียวหวานหมู (T285), ผัดซีอิ๊ว (T11), ราดหน้า (T13), ผัดขี้เมา (T8): INMU has no kcal or carbs.' },
  { ref: 'Already in our data', note: 'เย็นตาโฟ (11028) and ข้าวราดแกงเขียวหวานไก่ (11047) exist, so INMU T10/T46 were not added.' },
];

const inmuUrl = 'https://inmu.mahidol.ac.th/thaifcd/home';

function sourceRef(inmu, extra = {}) {
  return { database: INMU_SOURCE, code: inmu.code, inmuId: inmu.inmuId, inmuNameTh: inmu.thai, url: inmuUrl, ...extra };
}

/** `inmuById`: Map of inmuId → INMU food. Returns { rows, changes }. */
function applyReviewedUpdates(clean, inmuById) {
  const inmu = (id) => {
    const food = inmuById.get(id);
    if (!food) throw new Error(`INMU id ${id} missing from data/inmu/inmu-all.json; run scripts/fetch-inmu.js --all`);
    return food;
  };

  const rows = clean.map((row) => ({ ...row }));
  const byId = new Map(rows.map((row) => [String(row.foodId), row]));
  const changes = []; // { foodId, nameTh, action, field, before, after, source }

  // --- updates ---
  for (const u of UPDATES) {
    const row = byId.get(u.foodId);
    if (!row) throw new Error(`foodId ${u.foodId} not found`);
    const src = u.inmuId ? inmu(u.inmuId) : null;
    const note = (field, before, after) => changes.push({ foodId: row.foodId, nameTh: row.nameTh, action: u.action, field, before, after, source: src ? `INMU ${src.code}` : 'rename' });
    const keepOriginal = (field) => {
      row.originalValues = row.originalValues || {};
      if (!(field in row.originalValues)) row.originalValues[field] = row[field] ?? null;
    };

    if (u.action === 'rename') {
      keepOriginal('nameTh');
      note('nameTh', row.nameTh, u.nameTh);
      row.nameTh = u.nameTh;
      if (src) row.sourceRef = sourceRef(src, { usedFor: 'name only (macros match)' });
    } else if (u.action === 'replace' || u.action === 'set') {
      const fields = u.action === 'replace' ? NUTRIENTS.filter((k) => k in src.values) : u.fields;
      for (const field of fields) {
        const after = src.values[field] ?? null;
        if (JSON.stringify(row[field] ?? null) === JSON.stringify(after)) continue;
        keepOriginal(field);
        note(field, row[field] ?? null, after);
        row[field] = after;
      }
      // INMU values are measured/published, not our estimates.
      if (Array.isArray(row.estimated)) {
        row.estimated = row.estimated.filter((field) => !fields.includes(field));
        if (!row.estimated.length) delete row.estimated;
      }
      row.sourceRef = sourceRef(src, { usedFor: u.action === 'replace' ? 'all listed nutrients' : fields.join(', ') });
    } else if (u.action === 'atwater') {
      const value = Math.round(atwaterKcal(row));
      keepOriginal('kcal');
      note('kcal', row.kcal, value);
      row.kcal = value;
      row.estimated = [...new Set([...(row.estimated || []), 'kcal'])];
      row.sourceRef = sourceRef(src, { usedFor: `corroboration only (INMU ${src.values.kcal} kcal)` });
    }
  }

  // --- additions ---
  for (const a of ADDITIONS) {
    const src = inmu(a.inmuId);
    const missing = CORE.filter((k) => !isNum(src.values[k]));
    if (missing.length) throw new Error(`INMU ${src.code} is missing ${missing.join(', ')}; don't add it`);
    const [groupTh, groupEn] = GROUP_BY_INMU_PREFIX[src.code[0]] || GROUP_BY_INMU_PREFIX.T;
    const foodId = `INMU-${src.code}`;
    if (byId.has(foodId)) throw new Error(`${foodId} already exists`);
    const row = {
      foodId,
      nameTh: a.nameTh || src.thai,
      nameEn: src.english,
      scientificName: src.scientific,
      ...Object.fromEntries(NUTRIENTS.map((field) => [field, src.values[field] ?? null])),
      foodGroupTh: groupTh,
      foodGroupEn: groupEn,
      source: INMU_SOURCE,
      sourceRef: sourceRef(src),
    };
    rows.push(row);
    byId.set(foodId, row);
    changes.push({ foodId, nameTh: row.nameTh, action: 'add', field: '(new row)', before: null, after: `${row.kcal} kcal, P ${row.protein_g}, F ${row.fat_g}, C ${row.carbAvailable_g}`, source: `INMU ${src.code}` });
  }

  return { rows, changes };
}

module.exports = { applyReviewedUpdates, UNRESOLVED };
