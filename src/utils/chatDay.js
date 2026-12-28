// How the chat works on one chosen day: which day a question means, which cards it
// calls for, and which earlier turns may go to the AI. No numbers come from here.
import { dayKeyDate, dayLabel, previousDayKey } from './logDate';
import { thaiDate } from './thaiDate';

/** The `count` day keys ending on `day`, oldest first. */
export function daysEndingOn(day, count = 7) {
  const keys = [day];
  while (keys.length < count) keys.unshift(previousDayKey(keys[0]));
  return keys;
}

/** Whether the day reads "วันนี้" or "เมื่อวาน" rather than a date. */
export const isNamedDay = (day, today) => day === today || day === previousDayKey(today);

/** `text` followed by the day: "สรุปวันนี้", "สรุปเมื่อวาน", "สรุป อ. 22 ธ.ค." */
export const withDay = (text, day, today) => `${text}${isNamedDay(day, today) ? '' : ' '}${dayLabel(day, today)}`;

/** The day as a heading: "วันนี้" with the date beside it, or the date alone. */
export function dayHeading(day, today) {
  const date = thaiDate(dayKeyDate(day));
  return isNamedDay(day, today) ? { title: dayLabel(day, today), date } : { title: date, date: '' };
}

const RECENT_DAYS = 30;

/** Days to choose from, newest first: the last 30, then every older day with food logged. */
export function daysToChoose(logsByDay, today) {
  const recent = daysEndingOn(today, RECENT_DAYS).reverse();
  const oldest = recent[recent.length - 1];
  return [...recent, ...Object.keys(logsByDay).filter((key) => key < oldest && logsByDay[key].length).sort().reverse()];
}

/** "วันนี้" and "เมื่อวาน" in a typed question win over the day chosen on screen. */
export function dayInText(text, chosen, today) {
  const rest = text.replace(/เมื่อวานซืน/g, '');
  const named = [
    ...(rest.length < text.length ? [previousDayKey(previousDayKey(today))] : []),
    ...(rest.includes('เมื่อวาน') ? [previousDayKey(today)] : []),
    ...(rest.includes('วันนี้') ? [today] : []),
  ];
  return named.length === 1 ? named[0] : chosen;
}

const ABOUT_THE_DAY = new RegExp([
  'วันนี้|เมื่อวาน|วันนั้น|(เช้า|เที่ยง|เย็น)นี้|สรุป|บันทึก|เป้า|เหลือ|today|yesterday',
  '(ยัง|พอ|เกิน)(ไหม|มั้ย|ยัง|หรือ|รึ|แล้ว)|ยังขาด|ขาดอะไร',
  'กินไป|กินอะไรไป|มื้อ(ถัด|ต่อ)ไป|(ฉัน|ผม|หนู|เรา)กิน|ของ(ฉัน|ผม|หนู|เรา)',
].join('|'), 'i');
const FOLLOW_UP = /^(แล้ว|และ|งั้น|ทำไม|what about|why)|(ล่ะ|ละ)(ครับ|คะ|ค่ะ)?\s*\??$/i;

/**
 * Whether a typed question needs the user's own log. Only then is the log sent. "แล้วไขมันล่ะ"
 * counts when the answer before it was about the same day.
 */
export function asksAboutDay(text, items = [], day) {
  const last = items.filter((item) => item.reply).pop();
  return ABOUT_THE_DAY.test(text) || (FOLLOW_UP.test(text.trim()) && !!last?.usedDay && last.usedDay === day);
}

/** Cards the app draws itself for a typed question. */
export function cardsInText(text) {
  return [
    ...(/สรุป|กินอะไรไป|summary/i.test(text) ? ['summary'] : []),
    ...(/กราฟ|chart|graph/i.test(text) ? ['charts'] : []),
  ];
}

const MAX_TURNS = 5;
const MAX_ANSWER = 4000; // the server's limit for one earlier answer

// The choices go back the way the model wrote them (server/chatOptions.js), so it knows what
// "อันที่สอง" means and keeps the form.
const withOptions = ({ reply, options = [] }) => [
  reply, ...options.map(({ kind, text }) => `[${kind === 'dish' ? 'เมนู' : 'ตอบ'}] ${text}`),
].join('\n').slice(0, MAX_ANSWER);

/**
 * The messages for the AI: earlier answered questions, then the new one. An answer that was
 * based on the log repeats the user's data, so it goes along only when this question may use
 * the log too (`shared`), and only while the same day is chosen.
 */
export function messagesToSend(items, question, { day, shared }) {
  return [
    ...items
      .filter((item) => item.reply && (!item.usedDay || (shared && item.usedDay === day)))
      .slice(-MAX_TURNS)
      .flatMap((item) => [
        { role: 'user', content: item.question },
        { role: 'assistant', content: withOptions(item) },
      ]),
    { role: 'user', content: question },
  ];
}
