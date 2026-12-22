// Sample account for "ดูตัวอย่างด้วยข้อมูลจำลอง" on the sign-in screen.
// It uses a local-only id ("local_…"), so nothing is ever sent to the server.
import { buildProfileGoals, todayKey } from '../utils/calculations';

export const DEMO_USER = {
  id: 'local_demo',
  email: 'demo@caltrack.app',
  displayName: 'มิ้น',
  role: 'user',
};

export const isDemoUser = (user) => user?.id === DEMO_USER.id;

const DEMO_BODY = {
  displayName: DEMO_USER.displayName,
  gender: 'female',
  age: 29,
  heightCm: 162,
  weightKg: 62.4,
  activityLevel: 'light',
  workActivityLevel: 'light',
  exerciseDaysPerWeek: 3,
  exerciseMinutes: 40,
  exerciseIntensity: 'moderate',
  goal: 'maintain',
};

// Rough per-serving figures for common Thai dishes: [name, kcal, protein, carbs, fat].
const MENU = {
  breakfast: [
    ['ข้าวต้มหมู', 320, 16, 45, 8],
    ['โจ๊กหมูใส่ไข่', 350, 18, 44, 11],
    ['ปาท่องโก๋ + น้ำเต้าหู้', 410, 12, 52, 17],
    ['ข้าวเหนียวหมูปิ้ง', 480, 20, 62, 16],
  ],
  lunch: [
    ['ข้าวกะเพราไก่ไข่ดาว', 640, 32, 70, 25],
    ['ข้าวมันไก่', 590, 28, 68, 22],
    ['ผัดไทยกุ้งสด', 620, 24, 80, 22],
    ['ก๋วยเตี๋ยวเรือ', 380, 20, 48, 11],
  ],
  dinner: [
    ['ส้มตำไทย + ไก่ย่าง', 520, 38, 40, 22],
    ['ข้าวผัดหมู', 560, 22, 74, 19],
    ['ต้มยำกุ้ง + ข้าวสวย', 470, 28, 60, 12],
    ['ข้าวขาหมู', 690, 30, 72, 31],
  ],
  snack: [
    ['ชาไทยเย็น', 260, 3, 42, 9],
    ['กล้วยหอม 1 ลูก', 105, 1, 27, 0],
    ['โยเกิร์ตรสธรรมชาติ', 130, 9, 12, 5],
  ],
};
const MEAL_HOURS = { breakfast: 8, lunch: 12, dinner: 18, snack: 15 };

// Small seeded generator (mulberry32) so the demo looks the same on every visit.
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function daysBefore(today, back) {
  const date = new Date(today);
  date.setDate(date.getDate() - back);
  return date;
}

/** Profile, logs and weights in the shapes the query cache holds. */
export function buildDemoData(today = new Date(), days = 30) {
  const random = seededRandom(20261113);
  const pick = (list) => list[Math.floor(random() * list.length)];

  const logsByDay = {};
  for (let back = days - 1; back >= 0; back -= 1) {
    // A couple of days with nothing logged, like real use.
    if (back > 0 && random() < 0.08) continue;
    // Today is still in progress: breakfast and lunch only.
    const meals = ['breakfast', 'lunch'];
    if (back > 0) {
      meals.push('dinner');
      if (random() < 0.55) meals.push('snack');
    }
    const date = daysBefore(today, back);
    const dateKey = todayKey(date);
    logsByDay[dateKey] = meals.map((meal, index) => {
      const [name, kcal, protein, carbs, fat] = pick(MENU[meal]);
      const time = new Date(date);
      time.setHours(MEAL_HOURS[meal], 0, 0, 0);
      return {
        id: `demo_${dateKey}_${index}`,
        date: dateKey,
        meal,
        name,
        kcal,
        protein,
        carbs,
        fat,
        macros: { protein, carb: carbs, fat },
        servings: 1,
        time: time.toISOString(),
        source: 'demo',
      };
    });
  }

  const weightsByDay = Object.fromEntries(
    [[28, 63.6], [21, 63.3], [14, 62.9], [7, 62.7], [0, DEMO_BODY.weightKg]]
      .map(([back, kg]) => [todayKey(daysBefore(today, back)), kg])
  );
  return { profile: { ...DEMO_BODY, ...buildProfileGoals(DEMO_BODY) }, logsByDay, weightsByDay };
}
