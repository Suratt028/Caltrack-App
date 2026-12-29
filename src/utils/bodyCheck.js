// The weekly weight and height check: when Home asks, and what the new numbers do to the goal.
// The server side and the API contract are in server/bodyCheck.js.
import { calculateBMI } from './calculations';
import { dayKeyDate } from './logDate';
import { bodyError, numberError } from './profileValidation';

export const BODY_CHECK_DAYS = 7;

// Calendar days, not hours: a check at 23:00 is one day old at 01:00.
function daysSince(key, today) {
  const from = dayKeyDate(key);
  return from ? Math.round((dayKeyDate(today) - from) / 86400000) : Infinity;
}

/** True 7 days after the last check, or when there never was one. `today` is a day key. */
export function isBodyCheckDue(profile, today) {
  return Boolean(profile) && daysSince(profile.bodyCheckedOn, today) >= BODY_CHECK_DAYS;
}

/** What is wrong with the typed numbers, in the words sign-up uses; '' when they can be saved. */
export function bodyCheckError(profile, { weightKg, heightCm }) {
  return numberError(weightKg, 'weightKg') || numberError(heightCm, 'heightCm') ||
    // The age isn't on this form, so an old fractional one must not block it.
    bodyError({ ...profile, age: Math.floor(profile.age), weightKg, heightCm });
}

/** The goal to keep with these numbers: "lose" becomes "maintain" under 18 or at a BMI below 18.5. */
export function goalForBody(profile, { weightKg, heightCm }) {
  const noLoss = Number(profile.age) < 18 || calculateBMI(weightKg, heightCm) < 18.5;
  return profile.goal === 'lose' && noLoss ? 'maintain' : profile.goal;
}

/** Why goalForBody moved the goal, in Thai; '' when it didn't. */
export function goalMoveReason(profile, body) {
  if (goalForBody(profile, body) === profile.goal) return '';
  return Number(profile.age) < 18 ? 'อายุต่ำกว่า 18 ปี' : 'BMI ต่ำกว่า 18.5';
}
