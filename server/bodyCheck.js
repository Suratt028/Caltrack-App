// The weekly weight and height check: what the server accepts and when the 7 days start.
//
// PUT /api/weights/:userId/:dateKey { weightKg, heightCm, profilePatch }
//   heightCm next to weightKg means "both were checked on this day": the height, the weight,
//   the goals in profilePatch and bodyCheckedOn = dateKey are saved in one transaction.
//   Without heightCm it is a plain weigh-in and bodyCheckedOn stays as it was.
// PUT /api/profiles/:userId { ..., bodyCheckedOn }
//   Sign-up sends today's day key, which starts the first 7 days.
//
// The app decides when to ask (src/utils/bodyCheck.js).
const HEIGHT_LIMITS = [50, 250]; // same as in src/utils/profileValidation.js; tests/bodyCheck.test.js compares them
const ADULT_AGE = 18;
const LOW_BMI = 18.5;

/** Why this check can't be saved over the stored profile, in Thai for the user; '' when it can. */
function bodyCheckProblem(stored, { weightKg, heightCm, profilePatch }, isToday) {
  if (!isToday) return 'วันที่ในเครื่องไม่ถูกต้อง กรุณาตรวจสอบการตั้งวันที่';
  if (typeof heightCm !== 'number' || !(heightCm >= HEIGHT_LIMITS[0] && heightCm <= HEIGHT_LIMITS[1])) {
    return `ส่วนสูงต้องเป็นตัวเลขระหว่าง ${HEIGHT_LIMITS.join('–')}`;
  }
  // The goals depend on both numbers, so they have to arrive together.
  if (!profilePatch) return 'ข้อมูลเป้าหมายไม่ครบ กรุณาลองใหม่';
  const age = profilePatch.age ?? stored?.age;
  const bmi = Number(weightKg) / (heightCm / 100) ** 2;
  if ((profilePatch.goal ?? stored?.goal) === 'lose' && (age < ADULT_AGE || bmi < LOW_BMI)) {
    return 'ข้อมูลใหม่ใช้กับเป้าหมายลดน้ำหนักไม่ได้ กรุณาเลือกเป้าหมายอื่น';
  }
  return '';
}

module.exports = { HEIGHT_LIMITS, bodyCheckProblem };
