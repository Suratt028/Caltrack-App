// Tappable choices in a chat answer. The model ends its answer with tagged lines:
//
//   [เมนู] ข้าวต้มปลา | ย่อยง่าย   a dish the user could eat   -> { kind: 'dish', text, note }
//   [ตอบ] เน้นโปรตีนสูง           a reply the user could give -> { kind: 'ask', text }
//
// Plain lines instead of JSON: they read as text when they are cut off or badly written, and
// every provider can write them. Whatever can't be read stays in the answer without its tag.
const MAX_OPTIONS = 5;
const MAX_LENGTH = 80;
const TAGS = { เมนู: 'dish', ตอบ: 'ask' };

const OPTION_RULES = [
  'ปิดท้ายคำตอบด้วยตัวเลือกให้ผู้ใช้กด บรรทัดละหนึ่งข้อ รวมไม่เกิน 5 ข้อ แอปจะเปลี่ยนบรรทัดเหล่านี้เป็นปุ่ม',
  'บรรทัดที่ขึ้นต้นด้วย [เมนู] ตามด้วยชื่อเมนูที่คนไทยเรียกทั่วไป แล้วต่อด้วย | และเหตุผลหรือส่วนประกอบสั้น ๆ ใช้ทุกครั้งที่แนะนำเมนูหรืออธิบายเมนูที่ผู้ใช้ถาม เช่น "[เมนู] ข้าวต้มปลา | ย่อยง่าย มีโปรตีนจากปลา"',
  'หน้า | ให้เป็นอาหารอย่างเดียวที่มีชื่อในตารางอาหารทั่วไป ถ้ากินคู่กันหลายอย่าง ให้ใส่จำนวนและของที่กินคู่ไว้หลัง | เช่น "[เมนู] ไข่ต้ม | 2 ฟอง กินกับขนมปังโฮลวีต 1 แผ่น"',
  'บรรทัดที่ขึ้นต้นด้วย [ตอบ] ตามด้วยข้อความสั้น ๆ ที่ผู้ใช้จะพูดกับคุณ ไม่ใช่คำถามจากคุณ ใช้ทุกครั้งที่ถามผู้ใช้กลับ เช่น "[ตอบ] เน้นโปรตีนสูง"',
  'เมนูที่แนะนำให้เขียนไว้ในบรรทัด [เมนู] เท่านั้น เนื้อคำตอบเหลือแค่ 1-2 ประโยคนำ ห้ามเขียนรายชื่อเมนูซ้ำ และห้ามเดาแคลอรีของเมนู เว้นแต่ผู้ใช้ถามพลังงานของเมนูนั้น เพราะแอปแสดงแคลอรีจากฐานข้อมูลให้',
  'ถ้าไม่ได้พูดถึงเมนูและไม่ได้ถามกลับ ไม่ต้องใส่ตัวเลือก',
  'การบันทึกอาหารทำโดยแอปเมื่อผู้ใช้กดเพิ่มที่เมนูหรือพิมพ์ว่า "เพิ่ม" ห้ามบอกว่าบันทึกหรือเพิ่มให้แล้ว',
];

const OPTION = /^[ \t]*(?:[-•]|\d+[.)])?[ \t]*\[(เมนู|ตอบ)\][ \t]*:?[ \t]*(.*)$/;
const LIST_ITEM = /^[ \t]*(?:[-•]|\d+[.)])[ \t]*/;
// Weight loss is only talked about once the age is known, so it and eating less are never
// offered as a button.
const NOT_OFFERED = /ลดน้ำหนัก|ลดความอ้วน|ผอม|อดอาหาร|งดมื้อ|งดข้าว|แคล(?:อรี่?)?(?:ต่ำ|น้อย)|พลังงาน(?:ต่ำ|น้อย)|lose weight|fasting|low.?cal/i;
// The model's guess at a dish's calories; ours are shown instead.
const CALORIES = /[,\s]*(?:ให้)?(?:พลังงาน)?\s*(?:ประมาณ|ราว|≈|~)?\s*\d[\d,.\s–-]*(?:กิโล)?(?:แคล(?:อรี่?)?|kcal)/gi;

/** text: an answer without Markdown marks. */
function splitOptions(text) {
  const options = [];
  const lines = [];
  for (const line of text.split('\n')) {
    const [, tag, rest] = OPTION.exec(line) || [];
    if (!tag) {
      lines.push(line);
      continue;
    }
    const [name, ...why] = rest.replace(CALORIES, '').replace(/\(\s*\)/g, '').split('|').map((part) => part.replace(/[\s.:|]+$/, '').trim());
    const note = tag === 'เมนู' && why.join(' ').slice(0, MAX_LENGTH);
    if (!name || name.length > MAX_LENGTH || NOT_OFFERED.test(name)) continue;
    if (options.length < MAX_OPTIONS && !options.some(({ text: other }) => other === name)) {
      options.push({ kind: TAGS[tag], text: name, ...(note && !NOT_OFFERED.test(note) && { note }) });
    }
  }
  // "- ข้าวต้มปลา ประมาณ 300 kcal" says again what the row says, with another number.
  const repeated = (line) => LIST_ITEM.test(line) && options.some(({ kind, text: name }) => kind === 'dish' && line.replace(LIST_ITEM, '').startsWith(name));
  const reply = lines
    .filter((line) => !repeated(line))
    .join('\n')
    .replace(/\n[ \t]*\[[^\]\n]*$/, '') // a tag that was cut off
    .replace(/\[(?:เมนู|ตอบ)\][ \t]*/g, '')
    .replace(/\n[ \t]*ตัวเลือก[^\n]{0,20}:?[ \t]*$/, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { reply: reply || (options.length ? 'เลือกจากรายการนี้ได้เลย' : ''), options };
}

module.exports = { OPTION_RULES, splitOptions };
