// Cooked rice nobody has published values for (jasmine, Riceberry …), calculated
// from the same rice raw: cooking only adds water, so each value per 100 g shrinks by
//   (100 − water cooked) / (100 − water raw)
// Tried on six rices the tables have both raw and cooked: kcal within 2.1%, protein within
// 0.8 g, fat within 0.7 g, carbs within 3 g per 100 g (tests/cookedRice.test.js).
// Vitamins and minerals are left out: they are lost in rinsing and cooking.
// Every value is listed in `estimated`.

const { isNum, round1 } = require('./common');

// Water of cooked white rice: 1017 ข้าวเจ้า, นึ่ง. Of whole-grain rice: INMU-A117 ข้าวกล้อง, งอก, นึ่ง
// (62.3 g), midway between INMU's cooked brown rice (55.1 g) and USDA's (70.3 g).
const WHITE = '1017';
const WHOLE_GRAIN = 'INMU-A117';
const COOKED_RICE = [
  { raw: '1026', waterFrom: WHITE, nameTh: 'ข้าวหอมมะลิ, หุงสุก', nameEn: 'Rice, jasmine (Hom Mali), white, cooked' },
  { raw: '1011', waterFrom: WHOLE_GRAIN, nameTh: 'ข้าวกล้องหอมมะลิ, หุงสุก', nameEn: 'Rice, jasmine (Hom Mali), brown, cooked' },
  { raw: '1022', waterFrom: WHOLE_GRAIN, nameTh: 'ข้าวไรซ์เบอร์รี่, หุงสุก', nameEn: 'Rice, Riceberry, cooked' },
  { raw: '1010', waterFrom: WHOLE_GRAIN, nameTh: 'ข้าวหอมนิล, หุงสุก', nameEn: 'Rice, brown, Hom Nil, cooked' },
];
const FIELDS = ['kcal', 'protein_g', 'fat_g', 'carbAvailable_g', 'carbTotal_g', 'fiber_g'];

/** Values per 100 g of `raw` once its water rises to `water_g`. */
function cookedValues(raw, water_g) {
  const factor = (100 - water_g) / (100 - raw.water_g);
  const values = Object.fromEntries(FIELDS.filter((k) => isNum(raw[k])).map((k) => [k, round1(raw[k] * factor)]));
  return { ...values, kcal: Math.round(values.kcal), water_g };
}

function cookedRiceRows(rows) {
  const byId = new Map(rows.map((r) => [r.foodId, r]));
  return COOKED_RICE.map(({ raw: rawId, waterFrom, nameTh, nameEn }) => {
    const raw = byId.get(rawId);
    const values = cookedValues(raw, byId.get(waterFrom).water_g);
    return {
      foodId: `COOKED-${rawId}`,
      nameTh,
      nameEn,
      scientificName: raw.scientificName,
      foodGroupTh: raw.foodGroupTh,
      foodGroupEn: raw.foodGroupEn,
      ...values,
      source: 'CalTrack calculation from the raw rice',
      sourceRef: { rawFoodId: rawId, waterFromFoodId: waterFrom },
      estimated: Object.keys(values),
      origins: ['calculated'],
      valueSources: {},
    };
  });
}

module.exports = { cookedRiceRows, cookedValues };
