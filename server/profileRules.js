// What the server checks before saving a profile. The app checks more (validateProfile in
// src/utils/calculations.js), but the age also decides who may use the AI features, and
// under-18s must not be given a weight-loss target, so these two can't rest on the app alone.
const AGE_LIMITS = [1, 120]; // same as in src/utils/calculations.js; tests/profileAge.test.js compares them
const ADULT_AGE = 18;

/** Why `patch` can't be saved over the stored profile, in Thai for the user; '' when it can. */
function profileProblem(stored, patch) {
  // An operator such as $set would write past the checks below.
  if (Object.keys(patch).some((key) => key.startsWith('$'))) return 'ข้อมูลโปรไฟล์ไม่ถูกต้อง';
  const age = patch.age ?? null;
  const storedAge = stored?.age ?? null;
  // An older account may hold a fractional age; saving other fields sends it back unchanged.
  if (patch.age !== undefined && age !== storedAge &&
      !(Number.isInteger(age) && age >= AGE_LIMITS[0] && age <= AGE_LIMITS[1])) {
    return `กรอกอายุเป็นจำนวนเต็ม ${AGE_LIMITS[0]}–${AGE_LIMITS[1]} ปี`;
  }
  // Only when this request sets one of the two: an old mismatch must not block a new name.
  if (patch.age === undefined && patch.goal === undefined) return '';
  const nextAge = age ?? storedAge;
  if ((patch.goal ?? stored?.goal) === 'lose' && nextAge !== null && nextAge < ADULT_AGE) {
    return `อายุต่ำกว่า ${ADULT_AGE} ปีใช้เป้าหมายลดน้ำหนักไม่ได้ กรุณาเลือกเป้าหมายอื่น`;
  }
  return '';
}

module.exports = { AGE_LIMITS, profileProblem };
