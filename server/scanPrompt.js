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

// The backup models get this shorter task. On 60 photos it was as accurate as the full
// instructions and almost three times as fast (docs/backup-scan.md).
const SHORT_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name_th: { type: 'STRING' },
          name_en: { type: 'STRING' },
          confidence: { type: 'NUMBER' },
          estimated_grams: SCAN_RESPONSE_SCHEMA.properties.items.items.properties.estimated_grams,
          estimated_nutrition: {
            type: 'OBJECT',
            properties: { kcal: { type: 'NUMBER' }, protein: { type: 'NUMBER' }, carbs: { type: 'NUMBER' }, fat: { type: 'NUMBER' } },
          },
        },
        required: ['name_th', 'name_en', 'confidence', 'estimated_grams', 'estimated_nutrition'],
      },
    },
  },
  required: ['items'],
};

const SHORT_SCAN_PROMPT = `
ดูรูปแล้วบอกว่าเป็นอาหารอะไร ส่วนใหญ่เป็นอาหารไทย
- จานเดียวหรือชามเดียวคือ 1 รายการ เรียงจานหลักไว้ก่อน ไม่ต้องแยกผักแนม เครื่องโรย หรือน้ำจิ้ม
- name_th คือชื่อเมนูสั้นๆ ที่คนไทยใช้เรียก ไม่ใช่รายการส่วนผสม
- name_en คือชื่อภาษาอังกฤษสั้นๆ
- estimated_grams และ estimated_nutrition เป็นค่าประมาณของทั้งรายการ
- confidence 0-1 ถ้าไม่แน่ใจให้ใส่ค่าต่ำ
`.trim();

/** Gemini's schema ("OBJECT", "STRING") as standard JSON Schema. */
function toJsonSchema(schema) {
  const out = { ...schema, type: schema.type.toLowerCase() };
  if (schema.items) out.items = toJsonSchema(schema.items);
  if (schema.properties) {
    out.properties = Object.fromEntries(Object.entries(schema.properties).map(([key, value]) => [key, toJsonSchema(value)]));
    out.additionalProperties = false;
  }
  return out;
}

// Models that think longer than naming a dish needs. 3.6 Flash defaults to medium; low was
// as accurate on the same photos and about a third faster (docs/backup-scan.md). The rest
// keep their own default: 3.5 Flash-Lite already uses the lowest level.
const THINKING_LEVELS = { 'gemini-3.6-flash': 'low' };

/** The generateContent request for one photo. */
function geminiScanBody(model, prompt, base64, mimeType, thinkingLevel = THINKING_LEVELS[model]) {
  return {
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: SCAN_RESPONSE_SCHEMA,
      ...(thinkingLevel && { thinkingConfig: { thinkingLevel } }),
    },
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

module.exports = {
  DEFAULT_SCAN_PROMPT, SCAN_RESPONSE_SCHEMA, SHORT_RESPONSE_SCHEMA, SHORT_SCAN_PROMPT, geminiScanBody, parseScanJson, toJsonSchema,
};
