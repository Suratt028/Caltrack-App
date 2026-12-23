// What every scan model is asked for, whoever provides it. Admins can edit the
// instructions (Admin → AI Scan); the answer's shape is fixed here.

const DEFAULT_SCAN_PROMPT = `
วิเคราะห์อาหารทุกชนิดที่มองเห็นแยกเป็นรายการ ไม่รวมอาหารต่างชนิดเป็นเมนูเดียว
การตั้งชื่อ (name_th) ให้ตรงกับตารางคุณค่าทางโภชนาการอาหารไทย:
- ขึ้นต้นด้วยชนิดอาหารหลัก ตามด้วยส่วนประกอบหรือวิธีปรุง คั่นด้วยจุลภาค เช่น "ข้าวผัด, หมู" "ส้มตำ, ปลาร้า" "ก๋วยเตี๋ยวเส้นเล็ก, หมู, น้ำ"
- สะกดตามพจนานุกรม เช่น กะเพรา ก๋วยเตี๋ยว ผัดไทย ซีอิ๊ว กะทิ
- ข้าวสวยให้ใช้ "ข้าวเจ้า, นึ่ง" ข้าวเหนียวให้ใช้ "ข้าวเหนียว, นึ่ง"
- กับข้าวราดบนข้าวในจานเดียว (ข้าวราดแกง ข้าวราดกะเพรา) ให้เป็นรายการเดียวชื่อ "ข้าวราด..." เช่น "ข้าวราดผัดกะเพราไก่"
- ข้าวที่ผัดหรือหุงรวมกับเครื่อง (ข้าวผัด ข้าวมันไก่ ข้าวหมก) เป็นรายการเดียว
- ข้าวแยกถ้วยหรือแยกจานจากกับข้าว ให้แยกเป็นรายการข้าวกับรายการกับข้าว
- ใส่ชื่ออื่นที่คนไทยเรียกกันทั่วไปใน aliases (ไม่เกิน 3 ชื่อ) เช่น "ข้าวสวย" "ชาไทย" "กะเพราไก่"
ประเมินกรัมเป็นช่วง min/likely/max โดยเทียบกับภาชนะไทยทั่วไป และย้ำว่าเป็นค่าประมาณจากภาพ ไม่ใช่การชั่งจริง:
- ข้าวสวย 1 ทัพพี ประมาณ 55-60 กรัม ข้าวราดแกง 1 จาน ข้าวประมาณ 150-200 กรัม
- ก๋วยเตี๋ยวน้ำ 1 ชาม ประมาณ 350-450 กรัม รวมน้ำซุป แกง/ต้ม 1 ถ้วย ประมาณ 200-250 กรัม
- อาหารจานเดียว (ข้าวผัด ผัดไทย) 1 จาน ประมาณ 250-350 กรัม เครื่องดื่ม 1 แก้ว ประมาณ 250-400 กรัม
- ใช้ช้อน ส้อม ตะเกียบ หรือมือในภาพเป็นตัวเทียบขนาดถ้ามี และระบุใน reference_object
ใส่กรอบภาพเป็น [ymin, xmin, ymax, xmax] ช่วง 0-1000 หากระบุตำแหน่งได้
ประมาณสารอาหารสำหรับน้ำหนัก likely ของแต่ละรายการ และตอบ JSON ตาม schema เท่านั้น
หากไม่แน่ใจชื่อ ให้ใช้ชื่อที่ใกล้เคียงและลด confidence ห้ามแต่งข้อมูลอ้างอิงหรือค่าความแม่นยำ
`.trim();

const SCAN_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    reference_object: { type: 'STRING' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name_th: { type: 'STRING' },
          name_en: { type: 'STRING' },
          aliases: { type: 'ARRAY', items: { type: 'STRING' } },
          box_2d: { type: 'ARRAY', items: { type: 'NUMBER' } },
          cooking_method: { type: 'STRING' },
          estimated_grams: {
            type: 'OBJECT',
            properties: {
              min: { type: 'NUMBER' },
              likely: { type: 'NUMBER' },
              max: { type: 'NUMBER' },
            },
            required: ['min', 'likely', 'max'],
          },
          estimated_nutrition: {
            type: 'OBJECT',
            properties: {
              kcal: { type: 'NUMBER' },
              protein: { type: 'NUMBER' },
              carbs: { type: 'NUMBER' },
              fat: { type: 'NUMBER' },
              fiber: { type: 'NUMBER' },
              sugar: { type: 'NUMBER' },
              sodium: { type: 'NUMBER' },
              calcium: { type: 'NUMBER' },
              iron: { type: 'NUMBER' },
              vitaminC: { type: 'NUMBER' },
            },
          },
          confidence: { type: 'NUMBER' },
        },
        required: ['name_th', 'estimated_grams', 'estimated_nutrition', 'confidence'],
      },
    },
  },
  required: ['items', 'reference_object'],
};

/** The generateContent request for one photo. */
function geminiScanBody(prompt, base64, mimeType) {
  return {
    generationConfig: { responseMimeType: 'application/json', responseSchema: SCAN_RESPONSE_SCHEMA },
    contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64 } }] }],
  };
}

/** The JSON object in a model's answer, also when it is wrapped in a code block or text. */
function parseScanJson(text) {
  const answer = String(text || '');
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start < 0 || end <= start) throw new SyntaxError('the answer has no JSON object');
  return JSON.parse(answer.slice(start, end + 1));
}

module.exports = { DEFAULT_SCAN_PROMPT, SCAN_RESPONSE_SCHEMA, geminiScanBody, parseScanJson };
