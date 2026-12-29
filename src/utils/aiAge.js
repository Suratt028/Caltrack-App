// Google's Gemini API terms don't allow use by, or for, people under 18. One rule for every
// feature that calls it: the server refuses with it, and the app explains with it.
// The rest of the app stays open to under-18s.
const AI_MIN_AGE = 18;
const MAX_AGE = 120;

const PROBLEMS = {
  AI_AGE_RESTRICTED: `ฟีเจอร์ที่ใช้ AI ใช้ได้เมื่ออายุ ${AI_MIN_AGE} ปีขึ้นไป ตามข้อกำหนดของ Google Gemini พิมพ์หรือค้นหาเมนูเพื่อบันทึกแทนได้เลย`,
  AI_AGE_UNKNOWN: `กรอกอายุในโปรไฟล์ให้ครบก่อนใช้ฟีเจอร์ AI ซึ่งใช้ได้เมื่ออายุ ${AI_MIN_AGE} ปีขึ้นไป`,
  AI_AGE_UNCONFIRMED: `ยืนยันว่าอายุ ${AI_MIN_AGE} ปีขึ้นไปก่อนทดลองสแกน`,
};

const problem = (code) => ({ code, error: PROBLEMS[code] });

/** Why someone of this age may not use the AI features, as { code, error }; null when they may. */
function aiAgeProblem(age) {
  if (typeof age !== 'number' || !(age >= 1 && age <= MAX_AGE)) return problem('AI_AGE_UNKNOWN');
  return age < AI_MIN_AGE ? problem('AI_AGE_RESTRICTED') : null;
}

// Guests have no profile, so their scan carries this header once they say they are old enough.
const ADULT_HEADER = 'X-Adult-Confirmed';
const ADULT_CONFIRMED = 'yes';

/** The same for a guest, from the value of ADULT_HEADER. Nothing checks that it is true. */
const guestAgeProblem = (confirmation) => (confirmation === ADULT_CONFIRMED ? null : problem('AI_AGE_UNCONFIRMED'));

module.exports = { AI_MIN_AGE, ADULT_HEADER, ADULT_CONFIRMED, aiAgeProblem, guestAgeProblem };
