// Reads "เพิ่ม", "บันทึกข้าวมันไก่ 2 จาน" or "กินไปแล้ว 1 จาน" in the chat, by rules only, and
// works out which dish is meant. Splitting a whole meal into foods is not done here: that is
// src/utils/mealText.js on the quick-add branch, whose items have the same { name, amount, meal }.
import { nutritionForGrams } from './foodPortions';

const NUMBERS = { ครึ่ง: 0.5, หนึ่ง: 1, นึง: 1, เดียว: 1, สอง: 2, สาม: 3, สี่: 4, ห้า: 5 };
const UNIT = 'จาน|ชาม|ถ้วย|แก้ว|ขวด|กระป๋อง|กล่อง|ห่อ|ฟอง|ผล|ลูก|ใบ|ชิ้น|ไม้|ตัว|แผ่น|ช้อนโต๊ะ|ทัพพี|ที่|กรัม|ก\\.|g\\b';
const AMOUNT = new RegExp(`(\\d+(?:[.,]\\d+)?|ครึ่ง|หนึ่ง|สอง|สาม|สี่|ห้า)\\s*(${UNIT})|(${UNIT})\\s*(เดียว|นึง|หนึ่ง)`, 'i');
// Never the bare word: "เย็น" is part of ชาเย็น.
const mealWords = (words) => new RegExp(`(?:เมื่อ|ตอน|มื้อ)(?:${words})(?:นี้)?|(?:${words})นี้`);
const MEALS = [
  ['breakfast', mealWords('เช้า')], ['lunch', mealWords('เที่ยง|กลางวัน')], ['dinner', mealWords('เย็น|ค่ำ')],
  ['snack', /(?:เป็น)?ของว่าง|มื้อว่าง/],
];
const DAY = /วันนี้|เมื่อวานซืน|เมื่อวาน(?:นี้)?/g;
const POLITE = /\s*(?:ครับผม|ครับ|คับ|ค่ะ|คะ|จ้า|จ้ะ|นะ|หน่อย|ให้ที|ด้วย|เลย|ได้ไหม|ได้มั้ย|ให้|\sที)$/;
const QUESTION = /ไหม|มั้ย|หรือเปล่า|หรือยัง|อะไร|ยังไง|อย่างไร|เท่าไ|กี่|ทำไม|ไหน|\?/;
const ADD = /^(?:ช่วย|ขอ|รบกวน|อยากจะ|อยาก|งั้น|โอเค|ok)?\s*(?:เพิ่ม|ลงบันทึก|บันทึก|จด|แอด|add|log)\s*/i;
const ATE = /^(?:ฉัน|ผม|หนู|เรา)?\s*(?:เพิ่ง)?\s*(?:กิน|ทาน(?!ตะวัน)|ดื่ม)\s*/;
const ATE_ALREADY = /แล้ว|เพิ่ง|ไป(?=\s*(?:$|\d|ครึ่ง|หนึ่ง|สอง|สาม))|มา$/;
const FILLER = /^(?:ไปแล้ว|แล้ว|ไป|มา|อีก|เมนู|รายการ|อาหาร(?!เ)|ลงใน|ลง|ใน|เป็น|บันทึก)\s*|\s*(?:ไปแล้ว|แล้ว|ไป|มา|ลงใน|ลง|ใน|เป็น|บันทึก|อีก)$/;
const THIS_ONE = /^(?:อัน|เมนู|จาน|ตัว|อย่าง)?(?:นี้|นี่|นั้น)$/;
// "เพิ่มโปรตีนยังไงดี" and "เพิ่มน้ำหนัก" ask for advice.
const NOT_A_DISH = /^(?:โปรตีน|คาร์บ|ไขมัน|ไฟเบอร์|ใยอาหาร|ผัก$|พลังงาน|แคล|น้ำหนัก|กล้าม|มวล|ปริมาณ|ตัวเลือก|ข้อมูล|ความ|การ|ของ|เป้า|เมนูอื่น)/;

const strip = (text, pattern) => {
  let rest = text.trim();
  while (rest && pattern.test(rest)) rest = rest.replace(pattern, '').trim();
  return rest;
};

/** The first amount in a text as { quantity, unit }, with the text it was read from; or null. */
function findAmount(text) {
  const found = AMOUNT.exec(text);
  if (!found) return null;
  const raw = found[1] ?? found[4];
  const unit = found[2] ?? found[3];
  const quantity = NUMBERS[raw] ?? Number(raw.replace(',', '.'));
  if (!(quantity > 0)) return null;
  return { amount: { quantity, unit: /^(?:ก\.|g)$/i.test(unit) ? 'กรัม' : unit }, found: found[0], at: found.index };
}

/** The amount an answer's dish row starts with: "2 ฟอง กินกับขนมปัง". */
export function amountOfDish(note = '') {
  const read = findAmount(note);
  return read?.at === 0 ? read.amount : null;
}

/**
 * What the user wants logged, or null when the text asks for something else.
 * name: '' means the dish just talked about. amount: { quantity, unit } or null.
 */
export function readAddRequest(text) {
  let rest = strip(text, POLITE);
  if (QUESTION.test(rest)) return null;
  const namesDay = rest.search(DAY) >= 0;
  rest = rest.replace(DAY, ' ').trim();
  const meal = MEALS.find(([, words]) => words.test(rest));
  if (meal) rest = rest.replace(meal[1], ' ').trim();
  const adds = ADD.test(rest);
  if (!adds && !(ATE.test(rest) && ATE_ALREADY.test(rest))) return null;
  rest = rest.replace(adds ? ADD : ATE, '');

  const read = findAmount(rest);
  const amount = read?.amount ?? null;
  if (read) rest = rest.replace(read.found, ' ');
  const name = strip(strip(rest.replace(/\s+/g, ' '), POLITE), FILLER);
  if (NOT_A_DISH.test(name)) return null;
  // "บันทึกวันนี้" asks to see the day, not to add to it.
  if (!name && namesDay && !amount && /^บันทึก/.test(text.trim())) return null;
  return { name: THIS_ONE.test(name) ? '' : name, amount, meal: meal?.[0] ?? null };
}

const AROUND_A_DISH = /^(?:อยากรู้|บอก|เล่า)?(?:เรื่อง|เกี่ยวกับ)?\s*|\s*(?:กี่|ให้พลังงาน|มีพลังงาน|มีโปรตีน|มีสารอาหาร|เท่าไ|คืออะไร|ทำยังไง|ทำอย่างไร|ดีไหม|อ้วนไหม|ประมาณ).*$/g;

/**
 * The dishes the last answer was about, as { text, note }. `sure` is false when the only clue is the question
 * itself, which has to be a dish in our table to count.
 */
export function dishesInTalk(items) {
  const last = items.filter((item) => item.reply).pop();
  const dishes = (last?.options || []).filter(({ kind }) => kind === 'dish');
  if (dishes.length) return { dishes, sure: true };
  const asked = last?.question.replace(AROUND_A_DISH, '').trim();
  return { dishes: asked && asked.length <= 40 ? [{ text: asked }] : [], sure: false };
}

/** One usual serving of a food from our table: { unit, grams, kcal }; kcal is null when unknown. */
export function usualServing(food) {
  const { unit = 'กรัม', grams = 100 } = food.servingUnit || {};
  return { unit, grams, kcal: food.per100g.kcal == null ? null : nutritionForGrams(food.per100g, grams).kcal };
}
