const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { transformFileSync } = require('@babel/core');

function loadUtility(relativePath) {
  const filePath = path.resolve(__dirname, '..', relativePath);
  const source = transformFileSync(filePath, {
    plugins: ['@babel/plugin-transform-modules-commonjs'],
  }).code;
  const utilityModule = { exports: {} };
  new Function('module', 'exports', 'require', source)(
    utilityModule,
    utilityModule.exports,
    require
  );
  return utilityModule.exports;
}

const calculations = loadUtility('src/utils/calculations.js');
const foodPortions = loadUtility('src/utils/foodPortions.js');

test('calculates adult BMI and assigns Asian screening categories at cutoffs', () => {
  assert.equal(calculations.calculateBMI(70, 178).toFixed(1), '22.1');
  assert.equal(calculations.getBMICategory(22.9).key, 'normal');
  assert.equal(calculations.getBMICategory(23).key, 'at_risk');
  assert.equal(calculations.getBMICategory(25).key, 'obesity_1');
  assert.equal(calculations.getBMICategory(18.4).key, 'low');
  assert.equal(calculations.getBMICategory(29.9).key, 'obesity_1');
  assert.equal(calculations.getBMICategory(30).key, 'obesity_2');
});

test('recommends a weight goal from adult BMI and avoids adult BMI guidance for minors', () => {
  assert.equal(calculations.getBMIRecommendedGoal(30, 17.9), 'gain');
  assert.equal(calculations.getBMIRecommendedGoal(30, 22.9), 'maintain');
  assert.equal(calculations.getBMIRecommendedGoal(30, 23), 'lose');
  assert.equal(calculations.getBMIRecommendedGoal(30, 30), 'lose');
  assert.equal(calculations.getBMIRecommendedGoal(17, 30), 'maintain');
  assert.equal(calculations.getBMIRecommendedGoal(30, null), 'maintain');
});

test('adds weekly exercise energy to work activity without changing legacy profiles', () => {
  const bmr = 1517.5;
  const legacy = calculations.calculateTDEE({ bmr, activityKey: 'light' });
  assert.equal(legacy, bmr * 1.375);

  const combined = calculations.calculateTDEE({
    bmr,
    weightKg: 70,
    workActivityLevel: 'sedentary',
    exerciseDaysPerWeek: 3,
    exerciseMinutes: 45,
    exerciseIntensity: 'moderate',
  });
  const dailyExerciseKcal = (((4 - 1) * 3.5 * 70) / 200 * 45 * 3) / 7;
  assert.equal(combined, bmr * 1.2 + dailyExerciseKcal);
  assert.equal(calculations.calculateTDEE({ bmr, workActivityLevel: 'light' }), bmr * 1.3);
});

test('sets protein targets by age reference and allocates remaining calories', () => {
  assert.deepEqual(calculations.calculateAgeBasedMacroGoals(2087, { age: 60, weightKg: 70 }), {
    protein: 56,
    carbs: 279,
    fat: 83,
  });
  assert.equal(
    calculations.calculateAgeBasedMacroGoals(2000, { age: 16, weightKg: 60 }).protein,
    51
  );
});

test('infers standard single-item portions only for matching foods', () => {
  assert.deepEqual(foodPortions.inferServingUnit({ nameTh: 'ไข่ไก่, ทั้งฟอง' }), {
    unit: 'ฟอง',
    grams: 50,
    eggSize: '3',
  });
  assert.deepEqual(foodPortions.inferServingUnit({ nameTh: 'ไข่ไก่ เบอร์ 0' }), {
    unit: 'ฟอง',
    grams: 62,
    eggSize: '0',
  });
  assert.deepEqual(foodPortions.inferServingUnit({ nameTh: 'ไข่ไก่ เบอร์ 5' }), {
    unit: 'ฟอง',
    grams: 42,
    eggSize: '5',
  });
  assert.deepEqual(foodPortions.inferServingUnit({ nameTh: 'ไข่ไก่ เบอร์ 6' }), {
    unit: 'ฟอง',
    grams: 37,
    eggSize: '6',
  });
  assert.deepEqual(foodPortions.inferServingUnit({ nameEn: 'Chicken egg, whole, No. 2' }), {
    unit: 'ฟอง',
    grams: 55,
    eggSize: '2',
  });
  assert.deepEqual(foodPortions.inferServingUnit({ nameTh: 'ไข่เป็ด เบอร์ 1' }), {
    unit: 'ฟอง',
    grams: 70,
  });
  assert.deepEqual(foodPortions.inferServingUnit({ nameTh: 'ส้มเขียวหวาน' }), {
    unit: 'ลูก',
    grams: 130,
  });
  assert.equal(foodPortions.inferServingUnit({ nameTh: 'ส้มตำไทย' }), null);
  assert.equal(foodPortions.inferServingUnit({ nameTh: 'น้ำส้ม' }), null);
  assert.equal(foodPortions.inferServingUnit({ nameTh: 'กล้วยทอด' }), null);
});

test('snacks, leaves, desserts and sour meat named after a fruit are not counted by the piece', () => {
  for (const nameTh of [
    'ส้มเนื้อวัว',
    'ส้มเนื้อหมู',
    'ส้มแป้น (ส้มเขียวหวาน), ใบ, ดิบ',
    'มันฝรั่ง, อบกรอบ, รสต่างๆ',
    'ข้าวโพดทอดกรอบ, ปรุงรส, กลิ่นต่างๆ',
    'กล้วยพันธุ์ต่างๆ, อบกรอบ, รสธรรมชาติ',
    'กล้วย, อบ',
    'กล้วยบวชชี',
    'ขนุน, อบกรอบ',
    'ทุเรียน, อบกรอบ',
    'พายกรอบ',
    'ไข่ไก่, ตุ๋น (เติมน้ำและน้ำปลา)',
  ]) {
    assert.equal(foodPortions.inferServingUnit({ nameTh }), null, nameTh);
  }
  assert.equal(foodPortions.inferServingUnit({ nameTh: 'ลิ้นจี่, กะโหลกใบอ้อ' }).unit, 'ผล');
  assert.equal(foodPortions.inferServingUnit({ nameTh: 'มันฝรั่ง, อบ' }).unit, 'หัว');
  assert.equal(foodPortions.inferServingUnit({ nameTh: 'พุทราแอบเปิ้ล' }).grams, 60);
});

test('count-unit weight table has one valid, sourced weight per row', () => {
  const rows = foodPortions.COUNT_UNIT_PORTIONS;
  const ids = rows.map((row) => row.id);
  assert.equal(new Set(ids).size, ids.length, 'row ids are unique');
  for (const row of rows) {
    assert.ok(row.th instanceof RegExp, `${row.id} has a Thai pattern`);
    assert.ok(typeof row.unit === 'string' && row.unit.length > 0, `${row.id} has a unit`);
    assert.ok(Number.isFinite(row.grams) && row.grams > 0 && row.grams <= 500, `${row.id} grams in range`);
    assert.ok(['usda', 'egg-size', 'estimate'].includes(row.source), `${row.id} says where the weight came from`);
    assert.ok(row.note, `${row.id} has a note`);
  }
});

test('every count-unit food gets its per-piece weight and dishes stay weighed', () => {
  const portion = (nameTh, nameEn) => foodPortions.inferServingUnit({ nameTh, nameEn });
  const expected = [
    ['ส้ม, เขียวหวาน', 'ลูก', 130],
    ['ส้มโอ, ทองดี', 'กลีบ', 40],
    ['กล้วยหอม, สุก', 'ผล', 118],
    ['กล้วยน้ำว้า, สุก', 'ผล', 60],
    ['กล้วยไข่, สุก', 'ผล', 40],
    ['กล้วยแขก', 'ชิ้น', 25],
    ['แอปเปิ้ลแดง, ฟูจิ', 'ผล', 165],
    ['มะม่วง, น้ำดอกไม้, สุก', 'ผล', 200],
    ['ฝรั่ง, กิมจู', 'ผล', 250],
    ['ชมพู่, ทับทิมจันทร์', 'ผล', 70],
    ['มังคุด', 'ผล', 25],
    ['ลำใย', 'ผล', 7],
    ['ลิ้นจี่', 'ผล', 10],
    ['องุ่นเขียว', 'ผล', 5],
    ['แตงโม, กินรี', 'ชิ้น', 100],
    ['ทุเรียน, หมอนทอง', 'เม็ด', 40],
    ['ขนุน, หนัง', 'ยวง', 20],
    ['ไข่ไก่, ไข่ขาว', 'ฟอง', 33],
    ['ไข่ไก่, ไข่แดง', 'ฟอง', 17],
    ['ไข่นกกะทา', 'ฟอง', 9],
    ['ไข่ดาว', 'ฟอง', 46],
    ['ข้าวโพด, เหลือง, ต้ม', 'ฝัก', 100],
    ['ขนมปังปอนด์', 'แผ่น', 30],
    ['ครัวซอง', 'ชิ้น', 57],
    ['ปาท่องโก๋ (ลูกใหญ่)', 'ตัว', 30],
    ['ปาท่องโก๋ (ลูกเล็ก)', 'ตัว', 15],
    ['ทองหยอด', 'ลูก', 7],
    ['หมู, ลูกชิ้น, ทอด', 'ลูก', 12],
    ['ไส้กรอกเวียนนา, หมู', 'ชิ้น', 16],
    ['หมูสะเต๊ะ', 'ไม้', 15],
    ['หมูปิ้ง', 'ไม้', 30],
    ['ไก่, น่อง, ทอด', 'ชิ้น', 70],
    ['ปลาทู, สด, ทอด', 'ตัว', 60],
  ];
  for (const [nameTh, unit, grams] of expected) {
    assert.deepEqual(portion(nameTh), { unit, grams }, nameTh);
  }
  // English name is the fallback when there is no Thai name.
  assert.deepEqual(portion('', 'Avocados, raw'), { unit: 'ผล', grams: 201 });

  // Dishes, processed products and vegetables that only share a word.
  for (const [nameTh, nameEn] of [
    ['ส้มตำ, อีสาน', 'Papaya, salad'],
    ['แกงไข่ (ไข่เป็ด)', 'Egg curry'],
    ['เต้าหู้ไข่ไก่', 'Egg, steamed, soft, packed in a pouch'],
    ['ไข่เจียว', 'Egg, hen, omelet'],
    ['ปลารากกล้วย, ชุบแป้งทอด', 'Fish, battered'],
    ['พริกหยวก', 'Banana pepper'],
    ['หอยโข่ง, สด', 'Apple snail, raw'],
    ['มะเขือเทศ, ราชินี', 'Cherry tomato'],
    ['ทุเรียนกวน', 'Durian paste'],
    ['กล้วยไข่, เชื่อม', 'Banana, boiled in syrup'],
    ['มะม่วงหิมพานต์, ผล, สุก', 'Cashew nut, fruit, ripe'],
    ['แตงโมอ่อน', 'Watermelon, young'],
    ['ข้าวโพด, อ่อน', 'Corn, whole kernel, baby'],
    ['ข้าวต้มหมู', 'Rice soup with pork'],
  ]) {
    assert.equal(portion(nameTh, nameEn), null, nameTh);
  }
});

test('nutrition is the per-100 g value times the per-piece grams', () => {
  const orange = { kcal: 43, protein: 0.8, carbs: 9.4, fat: 0.2 };
  const grams = foodPortions.inferServingUnit({ nameTh: 'ส้ม, เขียวหวาน' }).grams * 2;
  assert.equal(grams, 260);
  assert.deepEqual(foodPortions.nutritionForGrams(orange, grams), {
    kcal: 112,
    protein: 2.1,
    carbs: 24.4,
    fat: 0.5,
  });

  const egg = { kcal: 155, protein: 12.6, carbs: 1.1, fat: 10.6 };
  const size0 = foodPortions.inferServingUnit({ nameTh: 'ไข่ไก่ เบอร์ 0' });
  assert.deepEqual(foodPortions.nutritionForGrams(egg, size0.grams), {
    kcal: 96,
    protein: 7.8,
    carbs: 0.7,
    fat: 6.6,
  });

  assert.deepEqual(foodPortions.nutritionForGrams({ kcal: null }, 100), {
    kcal: 0, protein: 0, carbs: 0, fat: 0,
  });
  assert.equal(foodPortions.formatServingUnit({ unit: 'ลูก', grams: 130 }), '1 ลูก ≈ 130 กรัม');
  assert.equal(foodPortions.formatServingUnit({ unit: 'ฟอง', grams: 50 }, 2), '2 ฟอง ≈ 100 กรัม');
  assert.equal(foodPortions.formatServingUnit({ unit: 'ฟอง', grams: 50, eggSize: '3' }), '1 ฟอง (เบอร์ 3) ≈ 50 กรัม');
  assert.equal(foodPortions.formatServingUnit(null), '');
});
