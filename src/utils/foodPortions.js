// Portion weights for foods eaten by the piece (ผล, ฟอง, ลูก, ชิ้น, ไม้, แผ่น ...).
//
// The food database only has values per 100 g edible portion (Thai Food
// Composition Table / USDA) and no unit field, so the unit is inferred from the
// food's name and every gram figure below is the EDIBLE part of one unit
// (no peel, seeds, shell or stick). Nutrition = per-100 g value × grams / 100.
//
// `source` says where each number comes from:
//   'usda'     – USDA FoodData Central portion weight (edible part), see `note`
//   'egg-size' – Thai egg size grades (เบอร์ 0–6), edible part, see EGG_SIZE_PORTIONS
//   'estimate' – estimate for the usual size sold in Thailand; correct here if needed
//
// Keep all weights in this file: screens read them through inferServingUnit()
// and HOUSEHOLD_UNIT_GRAMS instead of hard-coding numbers.

export const EGG_SIZE_PORTIONS = [
  { size: '0', grams: 62 },
  { size: '1', grams: 59 },
  { size: '2', grams: 55 },
  { size: '3', grams: 50 },
  { size: '4', grams: 46 },
  { size: '5', grams: 42 },
  { size: '6', grams: 37 },
];

// Units for any food (not counted by the piece). `กรัม` is the exact fallback.
export const HOUSEHOLD_UNIT_GRAMS = { จาน: 250, ถ้วย: 240, ช้อนโต๊ะ: 15, กรัม: 1 };

// Processed fruit products and leaves are weighed, not counted. ใบ and อบ must be
// whole words: ลิ้นจี่กะโหลกใบอ้อ is a fruit variety.
const PROCESSED_FRUIT = /น้ำ(?:คั้น|ผลไม้)|กวน|แห้ง|ตาก|อบแห้ง|เชื่อม|แช่อิ่ม|ดอง|ฉาบ|ทอด|กรอบ|บวช|เมล็ด|เปลือก|(?:^| )(?:ใบ|อบ)(?= |$)|juice|paste|yam\b|dried|syrup|pickle|chips|fried|seeds?\b|peel|outer layer|sauce|pie\b/i;

/**
 * One row per count-unit food. `th` is tested against the Thai name and `en`
 * against the English name (both normalised: commas, slashes and brackets
 * become spaces). The English pattern is only a fallback for foods without a
 * Thai name, because English names reuse fruit words (banana pepper, apple
 * snail, cherry tomato, papaya salad). Patterns are anchored at the start so a dish that merely
 * contains the item (แกงไข่, ปลารากกล้วย, ข้าวต้มมัดไส้กล้วย) is not counted.
 * The first matching row wins, so specific rows come before general ones.
 */
export const COUNT_UNIT_PORTIONS = [
  // --- Eggs (ฟอง) -----------------------------------------------------------
  { id: 'hen-egg-white', th: /^ไข่(?:ไก่|เปรี้ยว ไข่ไก่) ไข่ขาว/, en: /^egg hen white/i, unit: 'ฟอง', grams: 33, source: 'usda', note: 'egg white from 1 large egg, 33 g' },
  { id: 'hen-egg-yolk', th: /^ไข่(?:ไก่|เปรี้ยว ไข่ไก่) ไข่แดง/, en: /^egg hen yolk/i, unit: 'ฟอง', grams: 17, source: 'usda', note: 'yolk from 1 large egg, 17 g' },
  { id: 'duck-egg-white', th: /^ไข่เป็ด ไข่ขาว/, en: /^egg duck white/i, unit: 'ฟอง', grams: 42, source: 'estimate', note: 'about 60% of a 70 g duck egg' },
  { id: 'duck-egg-yolk', th: /^ไข่เป็ด ไข่แดง/, en: /^egg duck yolk/i, unit: 'ฟอง', grams: 28, source: 'estimate', note: 'about 40% of a 70 g duck egg' },
  { id: 'quail-egg', th: /^ไข่นก(?:กะ|กระ)ทา/, en: /^(?:egg quail|quail egg)/i, unit: 'ฟอง', grams: 9, source: 'usda', note: 'quail egg, 1 egg 9 g' },
  { id: 'fried-egg', th: /^ไข่ดาว/, en: /^(?:fried egg|egg fried)/i, unit: 'ฟอง', grams: 46, source: 'usda', note: 'fried egg, 1 large 46 g' },
  { id: 'hen-egg', th: /^ไข่(?:ไก่|เปรี้ยว|ต้ม|ลวก|ยางมะตูม)/, en: /^(?:chicken egg|egg (?:hen|whole|chicken))/i, exclude: /ไข่ขาว|ไข่แดง|ตุ๋น|\bwhite\b|\byolk\b/i, unit: 'ฟอง', grams: 50, source: 'egg-size', note: 'size 3 by default; the portion screen offers sizes 0–6', eggSizes: true },
  { id: 'duck-egg', th: /^ไข่เป็ด/, en: /^(?:duck egg|egg duck)/i, unit: 'ฟอง', grams: 70, source: 'usda', note: 'duck egg, 1 egg 70 g' },

  // --- Bananas (ผล); the fried-banana snack is a dessert piece, so it goes first
  { id: 'kluay-khaek', th: /^กล้วยแขก/, en: /^banana deep fried/i, unit: 'ชิ้น', grams: 25, source: 'estimate', note: 'one fried banana slice' },
  { id: 'banana-hom', th: /^กล้วยหอม/, en: /hom(?:-\w+)? (?:\w+ )?variety|cavendish/i, unit: 'ผล', grams: 118, source: 'usda', note: 'banana, 1 medium 7–8 in, 118 g without peel' },
  { id: 'banana-namwa', th: /^กล้วยน้ำว้า/, unit: 'ผล', grams: 60, source: 'estimate', note: 'medium กล้วยน้ำว้า without peel' },
  { id: 'banana-khai', th: /^กล้วยไข่/, unit: 'ผล', grams: 40, source: 'estimate', note: 'กล้วยไข่ without peel' },
  { id: 'banana-lebmuenang', th: /^กล้วยเล็บมือนาง/, unit: 'ผล', grams: 20, source: 'estimate', note: 'finger-sized banana without peel' },
  { id: 'banana-hakmook', th: /^กล้วยหักมุก/, unit: 'ผล', grams: 100, source: 'estimate', note: 'cooking banana without peel' },
  { id: 'banana', th: /^กล้วย/, en: /^bananas?\b/i, unit: 'ผล', grams: 70, source: 'estimate', note: 'other Thai bananas, without peel' },

  // --- Fruit counted whole (ผล / ลูก) ----------------------------------------
  { id: 'pomelo', th: /^ส้มโอ/, en: /^(?:pummelo|pomelo)/i, unit: 'กลีบ', grams: 40, source: 'estimate', note: 'one peeled segment' },
  { id: 'orange', th: /^ส้ม(?! ?(?:ตำ|แขก|โอ|ฉุน|ซ่า|ป่อย|จี๊ด|ลิ้ม|หมู|ปลา|ผัก|ฟัก|มะขาม|เกรียบ|เนื้อ))/, en: /^(?:orange|tangerine|mandarin)s?\b/i, unit: 'ลูก', grams: 130, source: 'estimate', note: 'peeled; between USDA tangerine (88 g) and navel orange (140 g)' },
  { id: 'apple', th: /^แอปเปิ้?ล/, en: /^apples?\b/i, unit: 'ผล', grams: 165, source: 'usda', note: 'apple, 1 medium 182 g less the core' },
  { id: 'mango', th: /^มะม่วง(?!หิมพานต์|หาว)/, en: /^mangos?\b/i, unit: 'ผล', grams: 200, source: 'usda', note: 'mango, 1 fruit without peel and seed, 207 g' },
  { id: 'guava', th: /^ฝรั่ง/, en: /^guavas?\b/i, unit: 'ผล', grams: 250, source: 'estimate', note: 'medium Thai guava (กิมจู/แป้นสีทอง)' },
  { id: 'dragon-fruit', th: /^แก้วมังกร/, en: /^dragon ?fruit/i, unit: 'ผล', grams: 300, source: 'estimate', note: 'without skin' },
  { id: 'rambutan', th: /^เงาะ/, en: /^rambutan/i, unit: 'ผล', grams: 15, source: 'estimate', note: 'flesh of one fruit' },
  { id: 'rose-apple', th: /^ชมพู่/, en: /rose apple|java apple|wax jambu|malay apple/i, unit: 'ผล', grams: 70, source: 'estimate', note: 'medium ชมพู่' },
  { id: 'custard-apple', th: /^น้อยหน่า/, en: /^custard apple/i, unit: 'ผล', grams: 100, source: 'estimate', note: 'flesh without skin and seeds' },
  { id: 'cherry', th: /^เชอร์รี่/, en: /^cherr(?:y|ies)\b/i, unit: 'ผล', grams: 8, source: 'usda', note: 'sweet cherry, 1 cherry 8 g' },
  { id: 'persimmon', th: /^พลับ(?!พลึง)/, en: /^persimmon/i, unit: 'ผล', grams: 168, source: 'usda', note: 'Japanese persimmon, 1 fruit 168 g' },
  { id: 'jujube-apple', th: /^พุทรา ?แอ[ปบ]เปิ้?ล/, en: /^jujube apple/i, unit: 'ผล', grams: 60, source: 'estimate', note: 'large apple jujube' },
  { id: 'jujube', th: /^พุทรา/, en: /^jujube/i, unit: 'ผล', grams: 30, source: 'estimate', note: 'Thai jujube' },
  { id: 'hog-plum', th: /^มะกอกฝรั่ง/, en: /^hog plum/i, unit: 'ผล', grams: 40, source: 'estimate', note: 'without seed' },
  { id: 'sweet-tamarind', th: /^มะขามหวาน/, en: /^tamarind sweet/i, unit: 'ฝัก', grams: 15, source: 'estimate', note: 'flesh of one pod' },
  { id: 'madras-thorn', th: /^มะขามเทศ/, en: /^madras? tamarind/i, unit: 'ฝัก', grams: 10, source: 'estimate', note: 'flesh of one pod' },
  { id: 'indian-gooseberry', th: /^มะขามป้อม/, en: /^indian gooseberry/i, unit: 'ผล', grams: 8, source: 'estimate', note: 'without seed' },
  { id: 'marian-plum', th: /^(?:มะปราง|มะยงชิด)/, en: /^(?:gandaria|marian plum)/i, unit: 'ผล', grams: 25, source: 'estimate', note: 'without seed' },
  { id: 'carambola', th: /^มะเฟือง/, en: /^(?:carambola|star ?fruit)/i, unit: 'ผล', grams: 91, source: 'usda', note: 'carambola, 1 medium 91 g' },
  { id: 'rambai', th: /^มะไฟ/, en: /^rambai/i, unit: 'ผล', grams: 8, source: 'estimate', note: 'flesh of one fruit' },
  { id: 'mangosteen', th: /^มังคุด/, en: /^mangosteen/i, unit: 'ผล', grams: 25, source: 'estimate', note: 'white flesh of one fruit' },
  { id: 'salak', th: /^(?:ระกำ|สละ)/, en: /^salak/i, unit: 'ผล', grams: 25, source: 'estimate', note: 'without skin and seed' },
  { id: 'longkong', th: /^(?:ลองกอง|ลางสาด|ดูกู)/, en: /^(?:longkong|langsat)/i, unit: 'ผล', grams: 10, source: 'estimate', note: 'flesh of one fruit' },
  { id: 'sapodilla', th: /^ละมุด/, en: /^sapodilla/i, unit: 'ผล', grams: 70, source: 'estimate', note: 'without skin and seeds' },
  { id: 'longan', th: /^ลำ[ใไ]ย/, en: /^longan/i, unit: 'ผล', grams: 7, source: 'estimate', note: 'flesh of one Thai longan' },
  { id: 'litchi', th: /^ลิ้นจี่/, en: /^(?:litchi|lychee)/i, unit: 'ผล', grams: 10, source: 'usda', note: 'litchi, 1 fruit 9.6 g' },
  { id: 'sugar-palm', th: /^ลูกตาล/, en: /^sugar-?palm/i, unit: 'ลูก', grams: 35, source: 'estimate', note: 'one young kernel (ลูกตาลอ่อน)' },
  { id: 'thai-peach', th: /^(?:ลูกท้อ|พีช)/, en: /^peach/i, unit: 'ผล', grams: 60, source: 'estimate', note: 'small Thai peach without stone' },
  { id: 'plum', th: /^(?:ลูกไหน|ลูกพลัม|พลัม)/, en: /^(?:plum|wild cherry)/i, unit: 'ผล', grams: 66, source: 'usda', note: 'plum, 1 fruit 66 g' },
  { id: 'strawberry', th: /^สตรอ(?:ว์)?เบอร์รี่/, en: /^strawberr/i, unit: 'ผล', grams: 12, source: 'usda', note: 'strawberry, 1 medium 12 g' },
  { id: 'chinese-pear', th: /^สาลี่/, en: /^(?:chinese|asian) pear/i, unit: 'ผล', grams: 200, source: 'estimate', note: 'without core' },
  { id: 'grape-large', th: /^องุ่น.*ลูกใหญ่/, en: /^grapes?.*big/i, unit: 'ผล', grams: 8, source: 'estimate', note: 'large grape' },
  { id: 'grape', th: /^องุ่น/, en: /^grapes?\b/i, unit: 'ผล', grams: 5, source: 'usda', note: 'grape, 1 grape 4.9 g' },
  { id: 'avocado', th: /^อะโวคาโด/, en: /^avocados?\b/i, unit: 'ผล', grams: 201, source: 'usda', note: 'avocado, 1 fruit without skin and seed 201 g' },
  { id: 'kiwi', th: /^กีวี/, en: /^kiwi/i, unit: 'ผล', grams: 69, source: 'usda', note: 'kiwifruit, 1 fruit 69 g' },

  // --- Large fruit eaten in pieces (ชิ้น / เม็ด / ยวง) ------------------------
  { id: 'watermelon', th: /^แตงโม(?! ?อ่อน)/, en: /^watermelon/i, unit: 'ชิ้น', grams: 100, source: 'estimate', note: 'one fruit-cart stick' },
  { id: 'melon', th: /^(?:แคนตาลูป|แตงไทย|เมล่อน)(?! ?อ่อน)/, en: /^(?:cantaloupe|musk ?melon|melon)/i, unit: 'ชิ้น', grams: 60, source: 'estimate', note: 'one fruit-cart stick' },
  { id: 'papaya', th: /^มะละกอ(?!.*(?:ดิบ|อ่อน))/, en: /^papaya(?!.*(?:unripe|green))/i, unit: 'ชิ้น', grams: 80, source: 'estimate', note: 'one fruit-cart stick of ripe papaya' },
  { id: 'pineapple', th: /^(?:สับปะรด|สัปปะรด)/, en: /^pineapple/i, unit: 'ชิ้น', grams: 60, source: 'estimate', note: 'one fruit-cart stick' },
  { id: 'durian', th: /^ทุเรียน(?!เทศ|น้ำ)/, en: /^durian/i, unit: 'เม็ด', grams: 40, source: 'estimate', note: 'flesh around one seed' },
  { id: 'jackfruit', th: /^ขนุน(?! ?อ่อน)/, en: /^jackfruit/i, unit: 'ยวง', grams: 20, source: 'estimate', note: 'one bulb without seed' },

  // --- Starchy foods --------------------------------------------------------
  { id: 'corn-cob', th: /^ข้าวโพด(?!.*(?:อ่อน|คั่ว|กรอบ|กระป๋อง))/, en: /^corn (?:sweet|yellow)/i, unit: 'ฝัก', grams: 100, source: 'estimate', note: 'kernels from one medium cob (USDA medium ear ≈ 100 g)' },
  { id: 'baked-potato', th: /^มันฝรั่ง อบ(?!กรอบ)/, en: /^potato(?:es)? baked/i, unit: 'หัว', grams: 173, source: 'usda', note: 'baked potato, 1 medium 173 g' },
  { id: 'bread-slice', th: /^ขนมปัง ?(?:ปอนด์|แผ่น|ขาว|โฮลวี[ตท]|โฮลเกรน)/, en: /^bread (?:white|whole)/i, unit: 'แผ่น', grams: 30, source: 'estimate', note: 'one sandwich-loaf slice (USDA slice 25–32 g)' },
  { id: 'bagel', th: /^เบเกิล/, en: /^bagel/i, unit: 'ชิ้น', grams: 105, source: 'usda', note: 'bagel, 1 medium 105 g' },
  { id: 'steamed-bun', th: /^ซาลาเปา/, en: /^(?:steamed bun|salapao)/i, unit: 'ลูก', grams: 70, source: 'estimate', note: 'medium bun with filling' },
  { id: 'shumai', th: /^ขนมจีบ/, en: /^(?:shumai|siu mai)/i, unit: 'ลูก', grams: 15, source: 'estimate', note: 'one dumpling' },
  { id: 'patongko-large', th: /^ปาท่องโก๋ ?ลูกใหญ่/, unit: 'ตัว', grams: 30, source: 'estimate', note: 'one large pair' },
  { id: 'patongko', th: /^ปาท่องโก๋/, en: /^(?:patongko|chinese doughnut)/i, unit: 'ตัว', grams: 15, source: 'estimate', note: 'one small pair' },
  { id: 'roti', th: /^โรตี/, en: /^roti/i, unit: 'แผ่น', grams: 80, source: 'estimate', note: 'one roti with condensed milk and sugar' },
  { id: 'kuichai', th: /^กุยฉ่าย/, en: /^(?:kuichai|chive dumpling)/i, unit: 'ชิ้น', grams: 40, source: 'estimate', note: 'one piece' },
  { id: 'sticky-rice-egg', th: /^ข้าวเหนียว ?ชุบไข่/, unit: 'ไม้', grams: 50, source: 'estimate', note: 'one skewer without the stick' },

  // --- Bakery (ชิ้น) --------------------------------------------------------
  { id: 'croissant', th: /^ครัวซอง/, en: /^croissant/i, unit: 'ชิ้น', grams: 57, source: 'usda', note: 'croissant, 1 medium 57 g' },
  { id: 'butter-bread', th: /^ขนมปัง ?หน้า/, en: /^butter bread/i, unit: 'ชิ้น', grams: 40, source: 'estimate', note: 'one topped bun' },
  { id: 'pizza-bread', th: /^(?:ขนมปัง ?)?พิซซ่า/, en: /^pizza/i, unit: 'ชิ้น', grams: 80, source: 'estimate', note: 'one slice / pizza bun' },
  { id: 'sandwich', th: /^แซนด์?วิช/, en: /sandwich$/i, unit: 'ชิ้น', grams: 60, source: 'estimate', note: 'one triangle' },
  { id: 'hamburger', th: /^(?:แฮม)?เบอร์เกอร์/, en: /^hamburger/i, unit: 'ชิ้น', grams: 110, source: 'estimate', note: 'one regular burger' },
  { id: 'butter-cookie', th: /^คุกกี้/, en: /cookies?$/i, unit: 'ชิ้น', grams: 8, source: 'estimate', note: 'one butter cookie' },
  { id: 'toffee-cake', th: /^ทอฟฟี่เค้ก/, en: /^toffee cake/i, unit: 'ชิ้น', grams: 40, source: 'estimate', note: 'one individual cake' },
  { id: 'cake', th: /^เค้ก/, en: /^cake\b/i, unit: 'ชิ้น', grams: 70, source: 'estimate', note: 'one slice' },
  { id: 'brownie', th: /^บราวนี่/, en: /^brownies?\b/i, unit: 'ชิ้น', grams: 56, source: 'usda', note: 'brownie, 1 square 56 g' },
  { id: 'donut', th: /^(?:ขนม)?โดนัท/, en: /(?:donut|doughnut)$/i, unit: 'ชิ้น', grams: 60, source: 'estimate', note: 'one medium doughnut' },
  { id: 'eclair', th: /^เอแคลร์/, en: /^eclair/i, unit: 'ชิ้น', grams: 40, source: 'estimate', note: 'one éclair' },
  { id: 'jam-roll', th: /^แยมโรล/, en: /jam roll/i, unit: 'ชิ้น', grams: 30, source: 'estimate', note: 'one slice' },
  { id: 'puff-pie', th: /^(?:พัฟ|พาย(?!กรอบ))/, en: /^tuna (?:puff|pie)/i, unit: 'ชิ้น', grams: 60, source: 'estimate', note: 'one puff or pie' },

  // --- Thai desserts --------------------------------------------------------
  { id: 'khanom-kluay', th: /^ขนมกล้วย/, unit: 'ชิ้น', grams: 40, source: 'estimate', note: 'one banana-leaf parcel' },
  { id: 'khanom-koh', th: /^ขนมโก๋/, unit: 'ชิ้น', grams: 20, source: 'estimate', note: 'one piece' },
  { id: 'khanom-co', th: /^ขนมโค/, unit: 'ลูก', grams: 10, source: 'estimate', note: 'one ball' },
  { id: 'khanom-chan', th: /^ขนมชั้น/, unit: 'ชิ้น', grams: 40, source: 'estimate', note: 'one piece' },
  { id: 'khanom-thuai', th: /^ขนมถ้วย/, unit: 'ถ้วย', grams: 20, source: 'estimate', note: 'one small cup with topping' },
  { id: 'khao-tom-mad', th: /^ข้าวต้ม(?:มัด|ผัด|ถั่วดิน)/, unit: 'ชิ้น', grams: 70, source: 'estimate', note: 'one leaf-wrapped piece' },
  { id: 'thong-yod', th: /^ทองหยอด/, unit: 'ลูก', grams: 7, source: 'estimate', note: 'one drop' },
  { id: 'thong-yip', th: /^ทองหยิบ/, unit: 'ดอก', grams: 10, source: 'estimate', note: 'one flower' },
  { id: 'foi-thong', th: /^ฝอยทอง/, unit: 'แพ', grams: 15, source: 'estimate', note: 'one folded bundle' },
  { id: 'med-khanun', th: /^เม็ดขนุน/, unit: 'ลูก', grams: 7, source: 'estimate', note: 'one piece' },
  { id: 'look-choup', th: /^ลูกชุบ/, unit: 'ลูก', grams: 8, source: 'estimate', note: 'one mock fruit' },
  { id: 'tako', th: /^ตะโก้/, unit: 'กระทง', grams: 40, source: 'estimate', note: 'one leaf cup' },
  { id: 'piak-poon', th: /^เปียกปูน/, unit: 'ชิ้น', grams: 40, source: 'estimate', note: 'one piece' },
  { id: 'coconut-jelly', th: /^วุ้นกะทิ/, unit: 'ชิ้น', grams: 40, source: 'estimate', note: 'one piece' },
  { id: 'mor-kaeng', th: /^หม้อแกง/, unit: 'ชิ้น', grams: 60, source: 'estimate', note: 'one square' },

  // --- Meat, fish and fried items -------------------------------------------
  { id: 'chicken-drumstick-fried', th: /^(?:ไก่ ?น่อง ?ทอด|น่องไก่ทอด)/, unit: 'ชิ้น', grams: 70, source: 'estimate', note: 'meat and skin of one fried drumstick' },
  { id: 'chicken-wing-fried', th: /^(?:ไก่ ?ปีก ?ทอด|ปีกไก่ทอด)/, unit: 'ชิ้น', grams: 45, source: 'estimate', note: 'meat and skin of one fried wing' },
  { id: 'chicken-breast-fried', th: /^(?:ไก่ ?อก ?ทอด|อกไก่ทอด)/, unit: 'ชิ้น', grams: 120, source: 'estimate', note: 'one fried breast piece without bone' },
  { id: 'fried-chicken', th: /^ไก่ทอด(?!กระเทียม)/, en: /^fried chicken/i, unit: 'ชิ้น', grams: 90, source: 'estimate', note: 'one mixed fried-chicken piece without bone' },
  { id: 'meatball', th: /^(?:ลูกชิ้น|(?:หมู|วัว|ไก่|ปลา|กุ้ง) ลูกชิ้น)/, en: /^meat ?balls?/i, unit: 'ลูก', grams: 12, source: 'estimate', note: 'one Thai meatball' },
  { id: 'vienna-sausage', th: /^ไส้กรอก ?เวียนนา/, en: /^vienna sausage/i, unit: 'ชิ้น', grams: 16, source: 'usda', note: 'Vienna sausage, 1 sausage 16 g' },
  { id: 'cocktail-sausage', th: /^ไส้กรอก ?ค็?อกเทล/, en: /^cocktail sausage/i, unit: 'ชิ้น', grams: 8, source: 'estimate', note: 'one cocktail sausage' },
  { id: 'isan-sausage', th: /^ไส้กรอก ?อีสาน/, en: /^isan sausage/i, unit: 'ลูก', grams: 20, source: 'estimate', note: 'one link' },
  { id: 'sausage', th: /^ไส้กรอก/, en: /^sausages?\b/i, unit: 'ชิ้น', grams: 30, source: 'estimate', note: 'one regular sausage' },
  { id: 'satay', th: /^(?:หมู|ไก่)?สะเต๊ะ/, en: /satay/i, unit: 'ไม้', grams: 15, source: 'estimate', note: 'meat on one stick' },
  { id: 'moo-ping', th: /^หมูปิ้ง/, en: /^grilled pork skewer/i, unit: 'ไม้', grams: 30, source: 'estimate', note: 'meat on one stick' },
  { id: 'sushi-roll', th: /^ซูชิ ?โรล/, en: /^sushi roll/i, unit: 'ชิ้น', grams: 30, source: 'usda', note: 'sushi roll, 1 piece 30 g' },
  { id: 'sushi-egg', th: /^ซูชิ ?หน้าไข่/, en: /^sushi topped with egg/i, unit: 'ชิ้น', grams: 50, source: 'usda', note: 'sushi topped with egg, 1 piece 50 g' },
  { id: 'sushi-topped', th: /^ซูชิ ?หน้า/, en: /^sushi topped/i, unit: 'ชิ้น', grams: 35, source: 'usda', note: 'sushi topped with tuna, 1 piece 35 g' },
  { id: 'ramen', th: /^ราเมง/, en: /^ramen bowl/i, unit: 'ถ้วย', grams: 245, source: 'usda', note: 'ramen bowl, 1 cup 245 g; a restaurant bowl holds more' },
  { id: 'soft-drink', th: /^น้ำอัดลม/, en: /^soft drink/i, unit: 'กระป๋อง', grams: 341, source: 'estimate', note: 'Thai 325 mL can; USDA: 1 fl oz (29.6 mL) weighs 31 g' },
  { id: 'beer', th: /^เบียร์/, en: /^beer\b/i, unit: 'กระป๋อง', grams: 335, source: 'estimate', note: '330 mL can; USDA: 1 fl oz (29.6 mL) weighs 30 g' },
  { id: 'fried-mackerel', th: /^ปลาทู (?:สด )?ทอด|^ปลาทูทอด/, en: /^(?:fried mackerel|short mackerel fried)/i, unit: 'ตัว', grams: 60, source: 'estimate', note: 'flesh of one ปลาทู without head and bones' },
  { id: 'fried-shrimp', th: /^กุ้ง (?:ชุบแป้ง ?)?ทอด|^กุ้งทอด|^กุ้งชุบแป้งทอด/, en: /^(?:fried|battered) shrimp/i, unit: 'ตัว', grams: 20, source: 'estimate', note: 'one battered shrimp' },
];

const normaliseName = (value) =>
  String(value || '')
    .replace(/[,()/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Rows from the bananas up to (not including) the starchy foods are fresh fruit.
const rowIndex = (id) => COUNT_UNIT_PORTIONS.findIndex((row) => row.id === id);
const FRUIT_ROWS = new Set(COUNT_UNIT_PORTIONS.slice(rowIndex('banana-hom'), rowIndex('corn-cob')));

/** The table row for a food, or null when it isn't eaten by the piece. */
export function findCountUnitPortion(food) {
  const th = normaliseName(food?.nameTh);
  const en = normaliseName(food?.nameEn);
  const both = `${th} ${en}`;
  return (
    COUNT_UNIT_PORTIONS.find((row) => {
      const matches = th ? row.th?.test(th) : row.en?.test(en);
      if (!matches) return false;
      if (row.exclude?.test(both)) return false;
      if (FRUIT_ROWS.has(row) && PROCESSED_FRUIT.test(both)) return false;
      return true;
    }) || null
  );
}

/**
 * `{ unit, grams }` for one piece of the food (plus `eggSize` for hen eggs),
 * or null when the food is weighed by plate/cup/grams instead.
 */
export function inferServingUnit(food) {
  const row = findCountUnitPortion(food);
  if (!row) return null;

  if (row.eggSizes) {
    const name = `${food?.nameTh || ''} ${food?.nameEn || ''}`;
    const sizeMatch = name.match(/(?:เบอร์|no\.?|#)\s*([0-6])\b/i);
    const eggSize = sizeMatch?.[1] || '3';
    const sizePortion = EGG_SIZE_PORTIONS.find((item) => item.size === eggSize);
    return { unit: row.unit, grams: sizePortion.grams, eggSize };
  }

  return { unit: row.unit, grams: row.grams };
}

/** "≈ 130 กรัม" */
export function formatApproxGrams(grams) {
  return `≈ ${Math.round(Number(grams) || 0).toLocaleString('en-US')} กรัม`;
}

/** "1 ลูก ≈ 130 กรัม", hen eggs "1 ฟอง (เบอร์ 3) ≈ 50 กรัม"; '' when there is no unit. */
export function formatServingUnit(servingUnit, amount = 1) {
  if (!servingUnit?.unit || !servingUnit?.grams) return '';
  const size = servingUnit.eggSize ? ` (เบอร์ ${servingUnit.eggSize})` : '';
  return `${amount} ${servingUnit.unit}${size} ${formatApproxGrams(servingUnit.grams * amount)}`;
}

const round1 = (value) => Math.round(value * 10) / 10;

/**
 * Nutrition for `grams` of a food from its per-100 g values:
 * value × grams / 100 (kcal rounded to whole numbers, macros to 0.1 g).
 */
export function nutritionForGrams(per100g = {}, grams = 0) {
  const factor = (Number(grams) || 0) / 100;
  const value = (key) => Number(per100g?.[key]) || 0;
  return {
    kcal: Math.round(value('kcal') * factor),
    protein: round1(value('protein') * factor),
    carbs: round1(value('carbs') * factor),
    fat: round1(value('fat') * factor),
  };
}
