// Turns "เมื่อวานเย็น ข้าวมันไก่ 1 จาน กับชาเย็น" into foods, amounts, a meal and a day,
// with rules only. The server uses it to check the AI's answer and to carry on without
// the AI; the app uses it for the demo account and to tell a dish name from a sentence.
//
// Anything the text doesn't say stays null, and the review asks for it. No Intl.Segmenter
// (missing in Hermes) and no regex lookbehind (older Safari can't load the file).

const MAX_TEXT_LENGTH = 300;
const MAX_ITEMS = 12;
const MAX_NAME_LENGTH = 80;
// A bare number above this is more likely a price ("กาแฟ 65") than a number of servings.
const MAX_BARE_QUANTITY = 10;
const MAX_QUANTITY = 50;
const MAX_GRAMS = 5000;

const MEAL_KEYS = ['breakfast', 'lunch', 'dinner', 'snack'];

// ---- Days ------------------------------------------------------------------

const MONTHS = [
  'มกราคม|ม\\.?ค\\.?', 'กุมภาพันธ์|ก\\.?พ\\.?', 'มีนาคม|มี\\.?ค\\.?', 'เมษายน|เม\\.?ย\\.?',
  'พฤษภาคม|พ\\.?ค\\.?', 'มิถุนายน|มิ\\.?ย\\.?', 'กรกฎาคม|ก\\.?ค\\.?', 'สิงหาคม|ส\\.?ค\\.?',
  'กันยายน|ก\\.?ย\\.?', 'ตุลาคม|ต\\.?ค\\.?', 'พฤศจิกายน|พ\\.?ย\\.?', 'ธันวาคม|ธ\\.?ค\\.?',
];
const WEEKDAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส(?:บดี)?', 'ศุกร์', 'เสาร์'];
const NUMBER_WORDS = {
  ครึ่ง: 0.5, หนึ่ง: 1, นึง: 1, สอง: 2, สาม: 3, สี่: 4, ห้า: 5, หก: 6, เจ็ด: 7, แปด: 8, เก้า: 9, สิบ: 10,
};
const WORDS = Object.keys(NUMBER_WORDS).join('|');
const AGO = '(?:ก่อน|ที่แล้ว|ที่ผ่านมา)';

const DAY_PATTERN = [
  'เมื่อวานซืน(?:นี้)?|วานซืน|เมื่อวาน(?:นี้)?|เมื่อคืน(?:นี้|วาน)?|วันนี้|พรุ่งนี้|มะรืน(?:นี้)?',
  `(?:\\d{1,3}|${WORDS}|หลาย)\\s*วัน\\s*${AGO}|วันก่อน`,
  `(?:อาทิตย์|สัปดาห์|เดือน|ปี)${AGO}`,
  `วัน(?:${WEEKDAYS.join('|')})(?:${AGO}|นี้|หน้า)?`,
  `(?:วันที่\\s*)?\\d{1,2}\\s*(?:${MONTHS.join('|')})(?:\\s*\\d{4}(?!\\d))?`,
  'วันที่\\s*\\d{1,2}(?:/\\d{1,2}(?:/\\d{4})?)?',
  '\\d{1,2}/\\d{1,2}/\\d{4}',
].join('|');

const MAX_AGE_WITHOUT_YEAR = 300; // days
const TIME_ONLY = /^(?:ตอน|มื้อ|ช่วง|เมื่อ)?(?:เช้า|สาย|เที่ยง|กลางวัน|บ่าย|เย็น|ค่ำ|ดึก)[ๆ ]*(?:นี้)?$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const keyTime = (key) => Date.parse(`${key}T00:00:00Z`);
const timeKey = (time) => new Date(time).toISOString().slice(0, 10);
const shiftKey = (key, days) => timeKey(keyTime(key) + days * DAY_MS);

function dateKeyOf(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null;
}

const toNumber = (text) => NUMBER_WORDS[text] ?? Number(text);
const westernDigits = (text) => String(text || '').replace(/[๐-๙]/g, (digit) => '๐๑๒๓๔๕๖๗๘๙'.indexOf(digit));

const hasNumber = (text) => new RegExp(`\\d|½|เดียว|${WORDS}`).test(westernDigits(text));

/**
 * The day a phrase means, counted from `today` (the phone's own "YYYY-MM-DD").
 * status: 'said' | 'unsaid' (no phrase: today) | 'future' | 'unclear'. The last two have
 * no dateKey, so the user picks one.
 */
function resolveDay(phrase, today) {
  const text = westernDigits(phrase).replace(/\s+/g, ' ').trim();
  // "เช้านี้" and "เที่ยงๆ" name a time today, not another day.
  if (!text || TIME_ONLY.test(text)) return { dateKey: today, status: 'unsaid' };
  const unclear = { dateKey: null, status: 'unclear' };
  const said = (key) => {
    if (!key) return unclear;
    return key > today ? { dateKey: null, status: 'future' } : { dateKey: key, status: 'said' };
  };
  const has = (pattern) => text.match(new RegExp(pattern));

  if (has('พรุ่งนี้|มะรืน|หน้า')) return { dateKey: null, status: 'future' };
  if (has('วานซืน')) return said(shiftKey(today, -2));
  if (has('เมื่อวาน|เมื่อคืน')) return said(shiftKey(today, -1));
  if (has('วันนี้')) return said(today);

  const ago = has(`(\\d{1,3}|${WORDS})\\s*วัน\\s*${AGO}`);
  if (ago) return Number.isInteger(toNumber(ago[1])) ? said(shiftKey(today, -toNumber(ago[1]))) : unclear;

  const weekday = WEEKDAYS.findIndex((name) => has(`วัน${name}`));
  if (weekday >= 0) {
    // Always the last one that has passed: "วันจันทร์" on a Monday is today, "วันจันทร์ที่แล้ว" isn't.
    const back = (new Date(keyTime(today)).getUTCDay() - weekday + 7) % 7;
    return said(shiftKey(today, -(back || (has(AGO) ? 7 : 0))));
  }

  const month = MONTHS.findIndex((name) => has(`\\d\\s*(?:${name})`)) + 1;
  const numbers = (text.match(/\d+/g) || []).map(Number);
  const [day] = numbers;
  const monthNumber = month || (text.includes('/') ? numbers[1] : 0);
  let year = numbers[month ? 1 : 2];
  if (!day) return unclear;
  if (year) {
    if (year > 2400) year -= 543;
    return said(dateKeyOf(year, monthNumber, day));
  }
  // No year (or no month): the latest such date that has passed. When that is long ago
  // ("28 ธ.ค." typed on the 27th) the user more likely meant something else.
  for (let back = 0; back <= (monthNumber ? MAX_AGE_WITHOUT_YEAR : 31); back += 1) {
    const key = shiftKey(today, -back);
    const [, keyMonth, keyDay] = key.split('-').map(Number);
    if (keyDay === day && (!monthNumber || keyMonth === monthNumber)) return said(key);
  }
  return unclear;
}

// ---- Meals -----------------------------------------------------------------

const MEAL_OF_WORD = {
  เช้า: 'breakfast', เที่ยง: 'lunch', กลางวัน: 'lunch', บ่าย: 'snack', เย็น: 'dinner', ค่ำ: 'dinner', ดึก: 'snack', ว่าง: 'snack',
};
const TIME = 'เช้า|เที่ยง|กลางวัน|บ่าย|เย็น(?!ตาโฟ)|ค่ำ|ดึก';
// "เย็น" alone is usually a cold drink (ชาเย็น), so it needs one of these beside it.
const MEAL_PATTERN = [
  `(?:มื้อ|ตอน|ช่วง|เมื่อ|อาหาร)(?:${TIME})(?:นี้)?`,
  '(?:ของ|มื้อ)ว่าง|(?:เช้า|เที่ยง|บ่าย|เย็น|ค่ำ)นี้|คืนนี้',
].join('|');

const MARKER = new RegExp(
  `(${DAY_PATTERN})\\s*(?:(?:ตอน|มื้อ|ช่วง)?(${TIME}))?(?:นี้)?`
  + `|(${MEAL_PATTERN})`
  // "เช้ากินโจ๊ก", or "เช้า โจ๊ก" at the start of a line or after a comma.
  + `|(${TIME})(?=\\s*(?:กิน|ทาน|ดื่ม))|(?:^|[\\n,;])\\s*(${TIME})(?=\\s)`,
  'g'
);

function mealOfPhrase(phrase) {
  if (!phrase) return null;
  if (/เมื่อคืน|คืนนี้/.test(phrase)) return 'dinner';
  const word = Object.keys(MEAL_OF_WORD).find((key) => phrase.includes(key));
  return word ? MEAL_OF_WORD[word] : null;
}

// ---- Foods and amounts -----------------------------------------------------

const UNIT_ALIASES = {
  g: 'กรัม', กก: 'กิโลกรัม', กิโล: 'กิโลกรัม', kg: 'กิโลกรัม', ml: 'มิลลิลิตร', มล: 'มิลลิลิตร', ซีซี: 'มิลลิลิตร', cc: 'มิลลิลิตร',
};
const UNITS = [
  'กิโลกรัม', 'กิโล', 'กก', 'kg', 'กรัม', 'มิลลิลิตร', 'มล', 'ml', 'ซีซี', 'cc', 'g(?![a-z])',
  'จาน', 'ชาม', 'แก้ว', 'ถ้วย', 'ขวด', 'กระป๋อง', 'กล่อง', 'ซอง', 'ห่อ(?!หมก)', 'ถุง', 'ชุด', 'ที่',
  'ชิ้น', 'แผ่น', 'ก้อน', 'เม็ด', 'ไม้', 'ฟอง', 'ลูก(?!ชิ้น)', 'ผล', 'ใบ(?!กะเพรา|เหลียง|ชะพลู)', 'ตัว', 'ฝัก', 'หัว(?!ไช)',
  'กลีบ', 'ดอก(?!กะหล่ำ|แค)', 'ปีก', 'น่อง', 'หลอด', 'กำมือ', 'กำ', 'จับ', 'ทัพพี', 'ช้อนโต๊ะ', 'ช้อนชา', 'ช้อน', 'คู่', 'กระทง', 'แพ', 'ยวง', 'ช็อต',
];
const UNIT = UNITS.join('|');
const AMOUNT = new RegExp(
  `(\\d+(?:\\.\\d+)?(?:\\s*/\\s*\\d+)?|½|${WORDS})\\s*(${UNIT})\\.?\\s*(ครึ่ง)?`
  // "จานนึง", "แก้วเดียว", "จานครึ่ง"
  + `|(${UNIT})\\s*(หนึ่ง|นึง|เดียว|ครึ่ง)`,
  'gi'
);
const SEPARATOR = /[,;+\n]|\s*(?:แล้วตามด้วย|ตามด้วย|แล้วก็|พร้อม(?:กับ)?|กับ|และ)\s*/;
const LEADING = /^(?:ผม|ฉัน|หนู(?!นา)|เรา|ได้|ไป|สั่ง|ซื้อ|กิน|ทาน(?!ตะวัน)|ดื่ม|ค่า|อีก|เพิ่ม|บันทึก|แล้ว|ก็)\s*/;
const TRAILING = /\s*(?:ครับผม|ครับ|ค่ะ|คะ|นะ|จ้า|ด้วย|แล้ว|ไป)$/;

function parseQuantity(raw) {
  const text = raw.replace(/\s/g, '');
  if (text === '½') return 0.5;
  if (text.includes('/')) {
    const [top, bottom] = text.split('/').map(Number);
    return bottom ? top / bottom : NaN;
  }
  return toNumber(text);
}

function cleanAmount(quantity, unit) {
  const name = String(unit || '').toLowerCase().replace(/\.$/, '');
  const known = UNIT_ALIASES[name] || name;
  const weighed = known === 'กรัม' || known === 'มิลลิลิตร';
  if (!(quantity > 0) || quantity > (weighed ? MAX_GRAMS : MAX_QUANTITY)) return null;
  return { quantity, unit: known };
}

function cleanName(raw) {
  let name = raw.replace(/\d+(?:\.\d+)?\s*(?:บาท|฿|แคลอรี่|แคลอรี|แคล|kcal)/gi, ' ').replace(/\s+/g, ' ').trim();
  for (let before = ''; before !== name;) {
    before = name;
    name = name.replace(LEADING, '').replace(TRAILING, '').trim();
  }
  return name.slice(0, MAX_NAME_LENGTH);
}

// "ชาเย็น 2" is two servings; "กาแฟ 65" looks like a price, so its amount is left open.
function readBareNumber(raw) {
  const match = raw.match(/^(.*\D)\s*(\d+(?:\.\d+)?)$/);
  if (!match || !/\s$/.test(raw.slice(0, raw.length - match[2].length))) return { name: cleanName(raw), amount: null };
  const quantity = Number(match[2]);
  return { name: cleanName(match[1]), amount: quantity <= MAX_BARE_QUANTITY ? cleanAmount(quantity, '') : null };
}

/** Foods with their amounts in a stretch of text that has no day or meal words. */
function readFoods(text) {
  const foods = [];
  for (const part of text.split(SEPARATOR)) {
    let rest = 0;
    let waiting = null; // an amount written before its food ("2 จาน ข้าวมันไก่")
    const add = (raw, amount) => {
      const food = amount ? { name: cleanName(raw), amount } : readBareNumber(raw.trim());
      if (food.name && /[ก-๙a-z]/i.test(food.name)) foods.push(food);
      return Boolean(food.name);
    };
    for (const match of part.matchAll(AMOUNT)) {
      const quantity = match[1]
        ? parseQuantity(match[1]) + (match[3] ? 0.5 : 0)
        : { ครึ่ง: 1.5 }[match[5]] || 1;
      const amount = cleanAmount(quantity, match[2] || match[4]);
      const before = part.slice(rest, match.index);
      if (waiting) {
        add(before, waiting);
        waiting = amount;
      } else if (!cleanName(before)) {
        waiting = amount;
      } else {
        add(before, amount);
      }
      rest = match.index + match[0].length;
    }
    if (part.slice(rest).trim()) add(part.slice(rest), waiting);
  }
  return foods;
}

// The table has no "ข้าวกะเพราไก่ไข่ดาว", so the egg on top is a food of its own, one per plate.
// "ข้าวไข่ดาว", "ข้าวหน้าไข่ข้น" and "ข้าวราดยำไข่ดาว" are left whole: there the egg is the dish.
// The photo scan writes "ข้าวราดผัดกะเพราไก่, ไข่ดาว" and may count the eggs.
const EGG_ON_TOP = new RegExp('^((?:ข้าว.{4,}?|(?:ผัด)?กร?ะเพรา.{2,}?))[\\s,+(]*(?:ใส่|โปะ|เพิ่ม|และ|กับ|พร้อม)?\\s*'
  + `(ไข่ดาว|ไข่เจียว|ไข่ต้ม|ไข่ข้น)(?:\\s*([1-9]|${WORDS})\\s*(?:ฟอง|ใบ|ลูก))?\\s*\\)?$`);
const EGG_IS_THE_DISH = /^ข้าวราดยำ|(?:ราด|หน้า)$/;

/** "ข้าวกะเพราไก่ไข่ดาว 2 ฟอง" → { dish: "ข้าวกะเพราไก่", egg: "ไข่ดาว", count: 2 }; null when there is no egg on top. */
function splitEgg(name) {
  const match = westernDigits(name).trim().match(EGG_ON_TOP);
  const dish = match?.[1].replace(/[\s,+(]+$/, '');
  if (!match || EGG_IS_THE_DISH.test(dish)) return null;
  return { dish, egg: match[2], count: Math.max(1, toNumber(match[3] || 1)) };
}

function splitToppings(items) {
  return items.flatMap((item) => {
    const parts = splitEgg(item.name);
    if (!parts) return [item];
    const plates = item.amount && !['กรัม', 'กิโลกรัม'].includes(item.amount.unit) ? item.amount.quantity : null;
    return [
      { ...item, name: parts.dish },
      { ...item, name: parts.egg, amount: plates && Number.isInteger(plates) ? { quantity: plates, unit: '' } : null },
    ];
  });
}

/**
 * Reads a sentence with rules: [{ name, amount: { quantity, unit } | null, day, meal }].
 * `day` is the phrase as typed ('' if none; see resolveDay) and `meal` a meal key or null.
 */
function readMealText(input) {
  return splitToppings(readItems(input));
}

function readItems(input) {
  const text = westernDigits(input).slice(0, MAX_TEXT_LENGTH).replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  const items = [];
  let day = '';
  let meal = null;
  let rest = 0;
  let foodsSinceDay = 0;
  const take = (until) => {
    const foods = readFoods(text.slice(rest, until)).map((food) => ({ ...food, day, meal }));
    items.push(...foods);
    foodsSinceDay += foods.length;
  };
  for (const match of text.matchAll(MARKER)) {
    take(match.index);
    rest = match.index + match[0].length;
    const [, dayPhrase, dayTime, mealPhrase, timeBeforeEating, timeAtStart] = match;
    const newMeal = mealOfPhrase(dayTime || mealPhrase || timeBeforeEating || timeAtStart)
      || (dayPhrase && mealOfPhrase(dayPhrase));
    if (dayPhrase) {
      // "ข้าวมันไก่ เมื่อวาน": the day came after the food.
      if (!day) items.forEach((item) => { item.day = dayPhrase; });
      day = dayPhrase;
      if (foodsSinceDay) meal = null;
      foodsSinceDay = 0;
    }
    if (newMeal) {
      // "ข้าวมันไก่ ตอนเที่ยง": the same, but never for food of another day.
      const sameDay = items.filter((item) => item.day === day);
      if (!meal && !sameDay.some((item) => item.meal)) sameDay.forEach((item) => { item.meal = newMeal; });
      meal = newMeal;
    }
  }
  take(text.length);
  return items;
}

/** True for a plain dish name, which the live search can look up as it is typed. */
function isSingleFoodName(text) {
  // Before toppings are split off: "ข้าวกะเพราไก่ไข่ดาว" is still one name to search for.
  const items = readItems(text);
  return items.length <= 1 && !items[0]?.amount && !items[0]?.day && !items[0]?.meal;
}

/** Items that go to the same day and meal, in the order typed. One group is one saved entry. */
function groupMealItems(items, today) {
  const groups = new Map();
  for (const { day, meal, ...item } of items) {
    const { dateKey, status } = resolveDay(day, today);
    const key = `${dateKey || status}|${meal || ''}`;
    if (!groups.has(key)) {
      groups.set(key, { dateKey, dayStatus: status, dayPhrase: day || '', meal: meal || null, items: [] });
    }
    groups.get(key).items.push(item);
  }
  return [...groups.values()];
}

// Different words for "one of them".
const COUNTERS = ['ผล', 'ลูก', 'ใบ', 'ฟอง'];
const DRINK_UNITS = ['แก้ว', 'ขวด', 'กระป๋อง', 'กล่อง', 'ถ้วย'];

/**
 * Grams for an amount as typed, or null when that would be a guess: nothing was said, or
 * the food table has no weight for that unit ("ชาเย็น 1 ถัง").
 */
function amountGrams(amount, servingUnit) {
  if (!amount) return null;
  const { quantity, unit } = amount;
  const within = (grams) => (grams >= 1 && grams <= MAX_GRAMS ? Math.round(grams) : null);
  if (unit === 'กรัม') return within(quantity);
  if (unit === 'กิโลกรัม') return within(quantity * 1000);
  // Drinks are close to water: 1 ml is about 1 g. Not true for oil or cream.
  if (unit === 'มิลลิลิตร') return DRINK_UNITS.includes(servingUnit?.unit) ? within(quantity) : null;
  const same = !unit || unit === 'ที่' || unit === servingUnit?.unit
    || (COUNTERS.includes(unit) && COUNTERS.includes(servingUnit?.unit));
  return same && Number(servingUnit?.grams) > 0 ? within(quantity * servingUnit.grams) : null;
}

/** "1 จาน", "200 กรัม"; '' when nothing was said. */
function amountText(amount) {
  if (!amount) return '';
  return `${Math.round(amount.quantity * 100) / 100}${amount.unit ? ` ${amount.unit}` : ''}`;
}

const NUTRIENTS = [
  'kcal', 'protein_g', 'fat_g', 'carbAvailable_g', 'fiber_g', 'sugar_g', 'sodium_mg', 'calcium_mg', 'iron_mg', 'vitaminC_mg',
];

/** A food-table row as FoodScanReview expects it. `confident` pre-selects it. */
function foodCandidate(food, confident) {
  return {
    foodId: String(food.foodId),
    nameTh: food.nameTh,
    nameEn: food.nameEn,
    confident: Boolean(confident),
    estimated: Array.isArray(food.estimated) ? food.estimated : [],
    servingUnit: food.servingUnit || null,
    per100g: Object.fromEntries(NUTRIENTS.map((key) => [key, food[key]])),
  };
}

module.exports = {
  MAX_TEXT_LENGTH, MAX_ITEMS, MAX_NAME_LENGTH, MEAL_KEYS,
  resolveDay, readMealText, splitEgg, splitToppings, cleanAmount, westernDigits, hasNumber, isSingleFoodName, groupMealItems, amountGrams, amountText, foodCandidate,
};
