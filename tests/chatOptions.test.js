// Choices in a chat answer: read from tagged lines, and never seen raw.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { splitOptions } = require('../server/chatOptions');
const { createChatHandler } = require('../server/chat');

test('tagged lines become choices and leave the answer', () => {
  assert.deepEqual(splitOptions([
    'อยากได้แบบไหน', '', '[เมนู] ข้าวต้มปลา | ย่อยง่าย ให้พลังงานประมาณ 300 kcal', '- [เมนู] ส้มตำไทย (ราว 1,200 แคลอรี่)', '2. [ตอบ]: เน้นโปรตีนสูง.', '[ตอบ] เน้นโปรตีนสูง',
  ].join('\n')), {
    reply: 'อยากได้แบบไหน',
    options: [{ kind: 'dish', text: 'ข้าวต้มปลา', note: 'ย่อยง่าย' }, { kind: 'dish', text: 'ส้มตำไทย' }, { kind: 'ask', text: 'เน้นโปรตีนสูง' }],
  });
});

test('a list that repeats the dishes is dropped, other text stays', () => {
  const { reply } = splitOptions('ลองเมนูนี้\n- ข้าวต้มปลา ประมาณ 300 แคลอรี\n- กินน้ำให้พอ\nข้าวต้มปลาย่อยง่าย\n[เมนู] ข้าวต้มปลา');
  assert.equal(reply, 'ลองเมนูนี้\n- กินน้ำให้พอ\nข้าวต้มปลาย่อยง่าย');
});

test('answers without choices, or with broken ones, stay readable text', () => {
  for (const [text, reply] of [
    ['โปรตีนพอแล้ว\n- 48 กรัม', 'โปรตีนพอแล้ว\n- 48 กรัม'],
    ['ลองดู [เมนู] ข้าวต้มปลา ก็ได้', 'ลองดู ข้าวต้มปลา ก็ได้'],
    ['คำตอบ\n[เม', 'คำตอบ'], ['คำตอบ\n[เมนู]', 'คำตอบ'], ['คำตอบ\nตัวเลือก:\n[ตอบ] ' + 'x'.repeat(200), 'คำตอบ'],
    ['ราคา [โดยประมาณ] 50 บาท', 'ราคา [โดยประมาณ] 50 บาท'], ['', ''],
  ]) assert.deepEqual(splitOptions(text), { reply, options: [] }, text);
  assert.equal(splitOptions('[ตอบ] ได้').reply, 'เลือกจากรายการนี้ได้เลย');
});

test('at most five choices, and none about losing weight or eating less', () => {
  const lines = ['[ตอบ] อยากลดน้ำหนัก', '[ตอบ] เมนูแคลอรีต่ำ', '[ตอบ] เน้นพลังงานน้อย', '[เมนู] แกงจืด | อิ่มแบบแคลอรีต่ำ', ...Array.from({ length: 8 }, (_, i) => `[ตอบ] ข้อ ก${'ข'.repeat(i)}`)];
  const { options } = splitOptions(`เลือก\n${lines.join('\n')}`);
  assert.equal(options.length, 5);
  assert.deepEqual(options.shift(), { kind: 'dish', text: 'แกงจืด' });
  assert.ok(options.every(({ text }) => text.startsWith('ข้อ')));
});

test('the chat answers with the choices beside the text', async () => {
  const handler = createChatHandler({
    env: { GROQ_API_KEY: 'x' },
    fetchImpl: async () => Response.json({ choices: [{ message: { content: 'ลอง **แบบนี้**\n* [เมนู] **ส้มตำ** | เปรี้ยว' } }] }),
  });
  const res = { set() {}, status() { return this; }, json(body) { this.body = body; } };
  await handler({ body: { provider: 'groq', messages: [{ role: 'user', content: 'กินอะไรดี' }] } }, res);
  assert.deepEqual(res.body, { reply: 'ลอง แบบนี้', options: [{ kind: 'dish', text: 'ส้มตำ', note: 'เปรี้ยว' }] });
});
