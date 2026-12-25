// Weight of one plate, bowl or cup of a dish, so "1 จาน" of กะเพรา is 270 g and
// not the general 250 g. Foods eaten by the piece are in foodPortions.js.
//
// Every weight is measured, never guessed. `source` says by whom:
//   'health-dept' – นันทยา จงใจเทศ และคณะ, ปริมาณสารอาหารในอาหารจานเดียวที่จำหน่ายใน
//                   กระทรวงสาธารณสุข, กองโภชนาการ กรมอนามัย, 2551, ตารางที่ 1 (น้ำหนักต่อจาน).
//                   Rows 11001–11129 of our food table hold this report's own values
//                   per 100 g, so these are the plates those numbers came from. A few
//                   rows of the same dish from another sample use the same weight.
//   'delivery'    – mean of 15 orders each from Bangkok delivery apps: Int. J. Environ.
//                   Res. Public Health 2023, 20(5), 3992, Table 2 (CC BY 4.0),
//                   https://doi.org/10.3390/ijerph20053992
//   'food-table'  – the cup size the drink's own values were given for (servingGrams)
//   'dish-type'   – typical weight of that kind of dish, see DISH_TYPES
import { inferServingUnit } from './foodPortions.js';

export const DISH_PORTIONS = {
  // --- Weighed by the Department of Health ------------------------------------
  11002: { unit: 'ชาม', grams: 412, source: 'health-dept' }, // กระเพาะปลา, เส้นหมี่
  11005: { unit: 'จาน', grams: 250, source: 'health-dept' }, // ก๋วยเตี๋ยวคั่วไก่
  11007: { unit: 'จาน', grams: 281, source: 'health-dept' }, // ก๋วยเตี๋ยวผัดไทย, ใส่ไข่
  11008: { unit: 'ชาม', grams: 498, source: 'health-dept' }, // ก๋วยเตี๋ยววุ้นเส้น, เย็นตาโฟ, น้ำ
  11009: { unit: 'ชาม', grams: 447, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นเซี่ยงไฮ้, น้ำ
  11010: { unit: 'ชาม', grams: 485, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นบะหมี่, เกี๊ยว, หมูแดง, น้ำ
  11011: { unit: 'ชาม', grams: 244, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นบะหมี่, หมู, แห้ง
  11012: { unit: 'ชาม', grams: 467, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นเล็ก, แคระ, น้ำ
  11013: { unit: 'ชาม', grams: 377, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นเล็ก, ลูกชิ้น, เนื้อสด, น้ำ
  11014: { unit: 'ชาม', grams: 438, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นเล็ก, หมู, ต้มยำ
  11016: { unit: 'ชาม', grams: 572, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นเล็ก, หมู, น้ำตก
  11017: { unit: 'ชาม', grams: 265, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นเล็ก, หมู, แห้ง
  11018: { unit: 'ชาม', grams: 507, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นเล็ก, หมูเลียง, น้ำ
  11019: { unit: 'ชาม', grams: 550, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นหมี่, ต้มยำ
  11020: { unit: 'ชาม', grams: 365, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นหมี่, เนื้อ, น้ำตก
  11021: { unit: 'ชาม', grams: 571, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นหมี่, ลูกชิ้น, น้ำ
  11023: { unit: 'ชาม', grams: 253, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นหมี่, หมูตุ๋น, แห้ง
  11024: { unit: 'ชาม', grams: 535, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นใหญ่, ไก่ตุ๋นยาจีน
  11025: { unit: 'ชาม', grams: 493, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นใหญ่, ปลา, น้ำ
  11026: { unit: 'จาน', grams: 320, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นใหญ่, ผัดซีอิ้ว
  11027: { unit: 'จาน', grams: 320, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นใหญ่, ผัดซีอิ้ว, ใส่ไข่
  11028: { unit: 'ชาม', grams: 518, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นใหญ่, เย็นตาโฟ, น้ำ
  11029: { unit: 'จาน', grams: 450, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นใหญ่, ราดหน้า, กุ้ง
  11030: { unit: 'จาน', grams: 450, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นใหญ่, ราดหน้า, ไก่
  11031: { unit: 'จาน', grams: 450, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นใหญ่, ราดหน้า, หมู
  11032: { unit: 'จาน', grams: 450, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นใหญ่, ราดหน้า, หมูสับ
  11033: { unit: 'ชาม', grams: 597, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นใหญ่, ลูกชิ้น, หมูตุ๋น, น้ำ
  11034: { unit: 'จาน', grams: 388, source: 'health-dept' }, // ก๋วยเตี๋ยวหลอด
  11035: { unit: 'ชาม', grams: 310, source: 'health-dept' }, // เกาเหลาเนื้อตุ๋น
  11036: { unit: 'ชาม', grams: 506, source: 'health-dept' }, // เกาเหลาหมู
  11037: { unit: 'ชาม', grams: 523, source: 'health-dept' }, // เกี๊ยวน้ำ
  11038: { unit: 'จาน', grams: 370, source: 'health-dept' }, // ขนมจีน, แกงเขียวหวานไก่
  11040: { unit: 'จาน', grams: 321, source: 'health-dept' }, // ข้าวกล้องราดแกงคั่วสับปะรด
  11041: { unit: 'จาน', grams: 355, source: 'health-dept' }, // ข้าวกล้องราดต้มจับฉ่าย
  11046: { unit: 'จาน', grams: 306, source: 'health-dept' }, // ข้าวราดแกงขี้เหล็ก
  11047: { unit: 'จาน', grams: 278, source: 'health-dept' }, // ข้าวราดแกงเขียวหวานไก่
  11048: { unit: 'จาน', grams: 238, source: 'health-dept' }, // ข้าวราดแกงคั่วกลิ้งหมู
  11049: { unit: 'จาน', grams: 252, source: 'health-dept' }, // ข้าวราดแกงฉู่ฉี่ปลาทู
  11050: { unit: 'จาน', grams: 295, source: 'health-dept' }, // ข้าวราดแกงไตปลา
  11051: { unit: 'จาน', grams: 350, source: 'health-dept' }, // ข้าวราดแกงเทโพหมูสามชั้น
  11052: { unit: 'จาน', grams: 288, source: 'health-dept' }, // ข้าวราดแกงพะแนงหมู
  11053: { unit: 'จาน', grams: 353, source: 'health-dept' }, // ข้าวราดแกงมัสมั่นไก่
  11054: { unit: 'จาน', grams: 370, source: 'health-dept' }, // ข้าวราดแกงส้มชะอมทอด
  11055: { unit: 'จาน', grams: 371, source: 'health-dept' }, // ข้าวราดแกงส้มผักรวม
  11056: { unit: 'จาน', grams: 325, source: 'health-dept' }, // ข้าวราดแกงเหลือง
  11057: { unit: 'จาน', grams: 276, source: 'health-dept' }, // ข้าวราดไข่เจียวสมุนไพร
  11058: { unit: 'จาน', grams: 342, source: 'health-dept' }, // ข้าวราดไข่เจียวหมูสับ
  11059: { unit: 'จาน', grams: 358, source: 'health-dept' }, // ข้าวราดต้มกะทิสายบัว
  11060: { unit: 'จาน', grams: 473, source: 'health-dept' }, // ข้าวราดต้มจืดเต้าหู้ หมูสับราดข้าว
  11061: { unit: 'จาน', grams: 338, source: 'health-dept' }, // ข้าวราดต้มพะโล้
  11062: { unit: 'จาน', grams: 334, source: 'health-dept' }, // ข้าวราดทอดมันปลากราย
  11063: { unit: 'จาน', grams: 270, source: 'health-dept' }, // ข้าวราดผัดกะเพราไก่
  11064: { unit: 'จาน', grams: 262, source: 'health-dept' }, // ข้าวราดผัดกะเพราตับ
  11065: { unit: 'จาน', grams: 331, source: 'health-dept' }, // ข้าวราดผัดคะน้าหมูกรอบ
  11066: { unit: 'จาน', grams: 315, source: 'health-dept' }, // ข้าวราดผัดฉ่าปลากระเบน
  11067: { unit: 'จาน', grams: 247, source: 'health-dept' }, // ข้าวราดผัดฉ่าปลากะพง
  11068: { unit: 'จาน', grams: 395, source: 'health-dept' }, // ข้าวราดผัดฉ่าปลาดุก
  11069: { unit: 'จาน', grams: 355, source: 'health-dept' }, // ข้าวราดผัดเต้าหู้ไข่ทรงเครื่อง
  11070: { unit: 'จาน', grams: 311, source: 'health-dept' }, // ข้าวราดผัดถั่วงอกกับเต้าหู้
  11071: { unit: 'จาน', grams: 282, source: 'health-dept' }, // ข้าวราดผัดผักรวม
  11072: { unit: 'จาน', grams: 268, source: 'health-dept' }, // ข้าวราดผัดเผ็ดไก่กับหน่อไม้ดอง
  11073: { unit: 'จาน', grams: 345, source: 'health-dept' }, // ข้าวราดผัดเผ็ดปลาดุกสด
  11074: { unit: 'จาน', grams: 295, source: 'health-dept' }, // ข้าวราดผัดเผ็ดหอยแมลงภู่
  11075: { unit: 'จาน', grams: 217, source: 'health-dept' }, // ข้าวราดผัดเผ็ดหอยลาย
  11076: { unit: 'จาน', grams: 283, source: 'health-dept' }, // ข้าวราดผัดพริกขิง ใส่ถั่วฝักยาว
  11077: { unit: 'จาน', grams: 362, source: 'health-dept' }, // ข้าวราดผัดฟักทองกับไข่
  11078: { unit: 'จาน', grams: 304, source: 'health-dept' }, // ข้าวราดผัดมะเขือยาวกับหมูสับ
  11079: { unit: 'จาน', grams: 328, source: 'health-dept' }, // ข้าวราดผัดมะระกับไข่
  11080: { unit: 'จาน', grams: 366, source: 'health-dept' }, // ข้าวราดยำไข่ดาว
  11081: { unit: 'จาน', grams: 316, source: 'health-dept' }, // ข้าวราดยำมะเขือยาวกับไข่ดาว
  11082: { unit: 'จาน', grams: 316, source: 'health-dept' }, // ข้าวราดยำหมูยอ
  11083: { unit: 'จาน', grams: 270, source: 'health-dept' }, // ข้าวราดหน้าไก่ผัดใบกะเพรา
  11084: { unit: 'จาน', grams: 228, source: 'health-dept' }, // ข้าวราดหมูทอดกระเทียมพริกไทย
  11085: { unit: 'จาน', grams: 247, source: 'health-dept' }, // ข้าวราดหมูสับผัดแม็กกี้
  11086: { unit: 'จาน', grams: 348, source: 'health-dept' }, // ข้าวหมกไก่ + อาจาด
  11088: { unit: 'จาน', grams: 248, source: 'health-dept' }, // ข้าวหมูอบ
  11091: { unit: 'ชาม', grams: 540, source: 'health-dept' }, // สุกี้, ไก่, น้ำ
  11093: { unit: 'จาน', grams: 384, source: 'health-dept' }, // สุกี้, รวมมิตร, แห้ง
  11095: { unit: 'จาน', grams: 399, source: 'health-dept' }, // หมี่กรอบ, ราดหน้า, ทะเล
  11097: { unit: 'จาน', grams: 261, source: 'health-dept' }, // หอยทอด
  11101: { unit: 'ชาม', grams: 392, source: 'health-dept' }, // แกงเลียง
  11104: { unit: 'ชาม', grams: 600, source: 'health-dept' }, // ต้มเลือดหมู
  11105: { unit: 'ชุด', grams: 331, source: 'health-dept' }, // น้ำพริกกะปิ + ปลาทู + ผัก
  11106: { unit: 'ชุด', grams: 329, source: 'health-dept' }, // น้ำพริกปลาทู + ผัก
  11113: { unit: 'จาน', grams: 136, source: 'health-dept' }, // ปลาทู, 3 รส
  11129: { unit: 'จาน', grams: 109, source: 'health-dept' }, // ลาบปลาดุก
  11143: { unit: 'จาน', grams: 342, source: 'health-dept' }, // ขนมจีนน้ำยา
  11144: { unit: 'จาน', grams: 342, source: 'health-dept' }, // ขนมจีนน้ำยา, รวมผัก
  11161: { unit: 'จาน', grams: 342, source: 'health-dept' }, // ขนมจีนน้ำยากะทิ
  11167: { unit: 'จาน', grams: 348, source: 'health-dept' }, // ข้าวหมกไก่
  11181: { unit: 'จาน', grams: 480, source: 'health-dept' }, // ขนมจีน, น้ำเงี้ยว
  11212: { unit: 'จาน', grams: 279, source: 'health-dept' }, // ข้าวกล้องราดลาบเห็ด, อาหารเจ
  'INMU-T9': { unit: 'จาน', grams: 281, source: 'health-dept' }, // ก๋วยเตี๋ยว, ผัดไทย
  'INMU-T10': { unit: 'ชาม', grams: 518, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นใหญ่, น้ำ, เย็นตาโฟ
  'INMU-T11': { unit: 'จาน', grams: 320, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นใหญ่, ผัดซี่อิ้ว, หมู
  'INMU-T13': { unit: 'จาน', grams: 450, source: 'health-dept' }, // ก๋วยเตี๋ยวเส้นใหญ่, ราดหน้า, ไก่/หมู
  'INMU-T37': { unit: 'จาน', grams: 480, source: 'health-dept' }, // ขนมจีน, น้ำเงี้ยว, ภาคเหนือ
  'INMU-T43': { unit: 'จาน', grams: 353, source: 'health-dept' }, // ข้าวราดแกงมัสหมั่นเนื้อ
  'INMU-T54': { unit: 'จาน', grams: 270, source: 'health-dept' }, // ข้าวราดไก่ผัดใบกะเพรา
  'INMU-T133': { unit: 'จาน', grams: 261, source: 'health-dept' }, // หอยแมลงภู่ทอดใส่ไข่
  'INMU-T199': { unit: 'จาน', grams: 270, source: 'health-dept' }, // ข้าวกล้องแดง- กระเพราไก่
  'INMU-T200': { unit: 'จาน', grams: 278, source: 'health-dept' }, // ข้าวกล้องแดง - แกงเขียวหวานไก่
  // --- Delivery portions, Bangkok (preferred over the older canteen weight) ----
  11003: { unit: 'ชาม', grams: 635, source: 'delivery' }, // ก๋วยจั๊บน้ำข้น
  11042: { unit: 'จาน', grams: 453, source: 'delivery' }, // ข้าวขาหมู
  11043: { unit: 'จาน', grams: 248, source: 'delivery' }, // ข้าวคลุกกะปิ
  11044: { unit: 'จาน', grams: 344, source: 'delivery' }, // ข้าวผัดหมู
  11045: { unit: 'จาน', grams: 291, source: 'delivery' }, // ข้าวมันไก่
  11087: { unit: 'จาน', grams: 355, source: 'delivery' }, // ข้าวหมูแดง
  11090: { unit: 'จาน', grams: 302, source: 'delivery' }, // ส้มตำ, ปู - กุ้ง
  11092: { unit: 'ชาม', grams: 657, source: 'delivery' }, // สุกี้, รวมมิตร, น้ำ
  11203: { unit: 'จาน', grams: 313, source: 'delivery' }, // ส้มตำ, ปลาร้า
  11204: { unit: 'จาน', grams: 313, source: 'delivery' }, // ส้มตำ, อีสาน
  'INMU-F97': { unit: 'จาน', grams: 158, source: 'delivery' }, // หมู, คอ, ย่าง
  'INMU-F162': { unit: 'จาน', grams: 185, source: 'delivery' }, // หมูกรอบ (หมูสามชั้นทอดกรอบ)
  'INMU-T3': { unit: 'ชาม', grams: 635, source: 'delivery' }, // ก๋วยจั๊บ
  'INMU-T59': { unit: 'จาน', grams: 291, source: 'delivery' }, // ข้าวมัน, ไก่ต้ม
  'INMU-T68': { unit: 'ชาม', grams: 578, source: 'delivery' }, // โจ๊ก, หมู
  'INMU-T231': { unit: 'จาน', grams: 302, source: 'delivery' }, // ส้มตำ, ไทย
  // --- Drinks whose food-table values were given per cup -----------------------
  14046: { unit: 'แก้ว', grams: 591, source: 'food-table' }, // กาแฟเย็นคาปูชิโน
  14047: { unit: 'แก้ว', grams: 591, source: 'food-table' }, // กาแฟเย็นมอคค่า
  14048: { unit: 'แก้ว', grams: 473, source: 'food-table' }, // กาแฟเย็นมัจฉะลาเต้
  14049: { unit: 'แก้ว', grams: 473, source: 'food-table' }, // กาแฟเย็นมัจฉะเอสเพรสโซ่
  14050: { unit: 'แก้ว', grams: 591, source: 'food-table' }, // กาแฟเย็นลาเต้
  14051: { unit: 'แก้ว', grams: 591, source: 'food-table' }, // กาแฟเย็นสูตรโบราณ
  14052: { unit: 'แก้ว', grams: 591, source: 'food-table' }, // กาแฟเย็นสูตรอื่นๆ
  14053: { unit: 'แก้ว', grams: 473, source: 'food-table' }, // กาแฟเย็นอเมริกาโน
  14054: { unit: 'แก้ว', grams: 177, source: 'food-table' }, // กาแฟร้อนคาปูชิโน
  14055: { unit: 'แก้ว', grams: 177, source: 'food-table' }, // กาแฟร้อนอเมริกาโน
  14056: { unit: 'แก้ว', grams: 591, source: 'food-table' }, // ชาเขียวนมสด
  14057: { unit: 'แก้ว', grams: 591, source: 'food-table' }, // ชาเย็น
  14058: { unit: 'แก้ว', grams: 591, source: 'food-table' }, // ชาเย็นนมสด
};

const DISH_GROUP = 'อาหารปรุงสำเร็จ อาหารจานเดียว';

/**
 * Typical weights for dishes nobody weighed by name; the first match wins.
 * 313, 496 and 280 g are means over the Health Department report (42 rice plates,
 * 16 noodle soups, 5 dry noodles). 250 g soups and 140 g side dishes are the common
 * servings in J. Nutr. Assoc. Thailand 2025, 60(1), p. 24, Table 1 (INMU).
 */
export const DISH_TYPES = [
  { id: 'rice-plate', th: /^ข้าว(?:กล้อง)?(?:แดง)?(?:ราด|หน้า|ผัด|หมูทอด|มัน ไก่| ?- ?(?:แกง|ขี้เมา|หมู|กระเพรา))/, unit: 'จาน', grams: 313 },
  { id: 'noodle-soup', th: /^(?:ก๋วยเตี๋ยว|เส้นหมี่|เส้นเล็ก|เส้นใหญ่|บะหมี่|เกี๊ยว).*(?:น้ำ|ต้ม)/, unit: 'ชาม', grams: 496 },
  { id: 'noodle-dry', th: /^(?:ก๋วยเตี๋ยว|เส้นหมี่|เส้นเล็ก|เส้นใหญ่|บะหมี่).*แห้ง/, unit: 'ชาม', grams: 280 },
  { id: 'soup', th: /^(?:แกง(?!ไข่)|ต้ม|พะแนง)/, unit: 'ถ้วย', grams: 250 },
  { id: 'side-dish', th: /^(?:ผัด(?!หมี่|วุ้นเส้น|ยากิโซบะ)|ยำ(?!ก๋วยเตี๋ยว)|ลาบ)/, unit: 'จาน', grams: 140 },
];
// Packaged food, pastes and parts of a dish aren't one serving.
const NOT_A_SERVING = /กึ่งสำเร็จรูป|กระป๋อง|น้ำพริกแกง|เฉพาะ/;

/** `{ unit, grams, source }` for one serving of a dish, or null when it isn't one we know. */
export function findDishPortion(food) {
  const known = DISH_PORTIONS[food?.foodId];
  if (known) return known;
  // The group keeps raw ingredients with a dish-like name out.
  if (food?.foodGroupTh !== DISH_GROUP) return null;
  const name = String(food.nameTh || '').replace(/[,()/]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (NOT_A_SERVING.test(name)) return null;
  const type = DISH_TYPES.find((row) => row.th.test(name));
  return type ? { unit: type.unit, grams: type.grams, source: 'dish-type' } : null;
}

/** One serving of any food: a weighed dish, else a piece (ฟอง, ผล, ชิ้น …), else null. */
export function servingUnitFor(food) {
  // The database says what one unit is (built by scripts/foods/serving-units.js); the
  // tables here cover foods without it: AI guesses and foods added by an admin.
  const stored = food?.servingUnit;
  if (stored?.unit && Number(stored.grams) > 0) return { ...stored };
  const dish = findDishPortion(food);
  return dish ? { ...dish } : inferServingUnit(food);
}

/** Where a serving's weight comes from, in the user's words. */
export function servingNote(servingUnit) {
  if (servingUnit?.source === 'dish-type') return 'น้ำหนักทั่วไปของอาหารประเภทนี้';
  if (servingUnit?.source === 'food-table') return 'ตามขนาดแก้วในตารางอาหาร';
  if (servingUnit?.source === 'health-dept' || servingUnit?.source === 'delivery') return 'น้ำหนักเฉลี่ยจากที่ชั่งจริง';
  if (servingUnit?.source === 'guide') return 'ตามหน่วยธงโภชนาการ';
  if (servingUnit?.source === 'estimate') return 'ส่วนที่กินได้ ประมาณจากขนาดทั่วไป';
  return 'ส่วนที่กินได้';
}
