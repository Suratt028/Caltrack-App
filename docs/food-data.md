# ข้อมูลอาหาร: `data/foods.json`

ไฟล์ข้อมูลอาหารหลักไฟล์เดียวของ CalTrack สร้างด้วยสคริปต์จากข้อมูลต้นทาง ห้ามแก้ไฟล์นี้ด้วยมือ

```powershell
node scripts/build-foods.js
```

ตรวจว่าไฟล์ตรงกับข้อมูลต้นทาง (มีอยู่ใน `npm test` ด้วย):

```powershell
node scripts/build-foods.js --check
```

นำเข้า MongoDB ตาม `MONGODB_URI` ใน `.env` แบบ upsert ตาม `foodId` ไม่ลบแถวที่แอดมินเพิ่มเอง:

```powershell
node seed-foods.js
```

## ข้อมูลต้นทาง

| ไฟล์ | ที่มา | เงื่อนไข |
| --- | --- | --- |
| `data/thai-table/thai-table.json` | ตารางคุณค่าทางโภชนาการอาหารไทย (เดิมคือ `thaiFoods_full.json`) | – |
| `data/inmu/inmu-all.json` | สถาบันโภชนาการ มหาวิทยาลัยมหิดล Online version 3 | ใช้ฟรีเฉพาะงานไม่เชิงพาณิชย์ ต้องอ้างอิง ใช้เชิงพาณิชย์ต้องขออนุญาต |
| `data/usda/usda-foods.json` | USDA FoodData Central | สาธารณสมบัติ (CC0) |
| `data/extra/*.json` | แหล่งใหม่จากส่วน api (ถ้ามี) | ระบุใน `license` ของแต่ละไฟล์ |
| `data/food-name-translations.json` | ชื่อที่ทีมแปลเอง | ควรตรวจก่อนอ้างอิง |

## Schema

ไฟล์เป็น JSON array หนึ่งแถวต่อหนึ่งบรรทัด ค่าสารอาหารทุกตัวเป็นต่อ **100 กรัมส่วนที่กินได้** ช่องที่ไม่มีค่าจะไม่มีใน object (ไม่ใช่ `null` และไม่ใช่ 0)

| field | ชนิด | มีเสมอ | ความหมาย |
| --- | --- | --- | --- |
| `foodId` | string | ใช่ | ไม่ซ้ำ ตัวเลขล้วน = ตารางไทย, `INMU-<code>`, `INMU-<code>-<inmuId>` (กรณี INMU ใช้รหัสซ้ำ), `USDA-<fdcId>` |
| `nameTh`, `nameEn` | string | ใช่ | |
| `scientificName` | string | | |
| `foodGroupTh`, `foodGroupEn` | string | ใช่ | |
| `kcal`, `protein_g`, `fat_g`, `carbAvailable_g` | number | ยกเว้นแถวที่มี flag `incomplete` | |
| `water_g`, `carbTotal_g`, `fiber_g`, `sugar_g`, `ash_g`, `saturatedFat_g` | number | | |
| `calcium_mg`, `phosphorus_mg`, `magnesium_mg`, `sodium_mg`, `potassium_mg`, `iron_mg`, `copper_mg`, `zinc_mg`, `cholesterol_mg` | number | | |
| `iodine_ug`, `betacarotene_ug`, `retinol_ug`, `vitaminA_RAE_ug`, `folate_ug` | number | | |
| `thiamin_mg`, `riboflavin_mg`, `niacin_mg`, `vitaminC_mg`, `vitaminE_mg` | number | | |
| `servingUnit` | object | ใช่ | หน่วยที่คนนับจริงและน้ำหนักโดยประมาณของ 1 หน่วย (ส่วนที่กินได้) เช่น `{"unit":"ผล","grams":118,"source":"usda"}` ไข่ไก่มี `eggSize` (เบอร์เริ่มต้น) และ `sizes` (กรัมของเบอร์ 0–6) เพิ่ม |
| `servingSize`, `servingGrams` | string, number | | ขนาดหน่วยบริโภคจากต้นทาง |
| `density_g_per_ml`, `ediblePortion_pct` | number | | จาก INMU |
| `source`, `sourceRef` | string, object | `source` | แหล่งหลักของแถว |
| `estimated` | string[] | | ช่องที่คำนวณ ไม่ใช่ค่าที่วัด |
| `valueSources` | object | | เฉพาะช่องที่มาจากแหล่งอื่น เช่น `{"sodium_mg":"INMU:A10"}` |
| `originalValues` | object | | ค่าเดิมของช่องที่ถูกแก้หรือนำออก, `basis` บอกหน่วยเดิม |
| `flags` | string[] | | จุดที่ควรให้คนตรวจ (ดูด้านล่าง) |
| `duplicateOf` | string | | แถวนี้ซ้ำกับ `foodId` นั้น เก็บไว้เพราะบันทึกเก่าอาจอ้างถึง |
| `mergedFrom` | string[] | | `INMU-…` ที่รวมเข้าแถวนี้ |

`flags`: `incomplete` ขาดค่าหลัก, `kcal-macros-disagree` พลังงานไม่ตรงกับโปรตีน/ไขมัน/คาร์บ, `kcal-too-high` เกิน 902 kcal, `mass-over-100g` ส่วนประกอบรวมเกิน 105 กรัม, `fiber-over-carbs`, `same-name` ชื่อเดียวกันแต่ค่าต่างกัน, `per-100ml` ยังเป็นค่าต่อ 100 มล. เพราะไม่รู้ความหนาแน่น

`servingUnit.source`: `health-dept` และ `delivery` ชั่งจริง, `food-table` ขนาดแก้วจากตารางอาหาร, `dish-type` น้ำหนักทั่วไปของอาหารประเภทนั้น, `usda` น้ำหนักต่อหน่วยของ USDA, `egg-size` ตามเบอร์ไข่, `guide` หน่วยครัวเรือนของธงโภชนาการ, `estimate` **ค่าประมาณที่ทีมตั้งเอง ยังไม่ได้ชั่ง**

แก้หน่วยหรือกรัมได้ที่ `scripts/foods/serving-units.js` (หรือตารางใน `src/utils/foodPortions.js`, `src/utils/dishPortions.js`) แล้วรัน build ใหม่ ถ้าต้องการปรับเฉพาะหน่วยในฐานข้อมูลโดยไม่แตะค่าอื่น ใช้ `node seed-foods.js --units-only`

## เพิ่มแหล่งข้อมูลใหม่

วางไฟล์ `data/extra/<ชื่อ>.json` รูปแบบ `{ "source", "license", "fetchedAt", "foods": [...] }` แต่ละแถวใช้ schema ข้างบน ต้องมี `foodId` ที่ขึ้นต้นด้วยรหัสแหล่งของตัวเอง, `nameTh`, `nameEn`, `foodGroupTh`, `foodGroupEn`, `source` และค่าหลักครบ 4 ตัวต่อ 100 กรัม แล้วรันสคริปต์ build ใหม่ แถวที่ชื่อไทยซ้ำกับแถวเดิมจะไม่ถูกเพิ่ม และจะอยู่ใน `reports/foods-build-rows.csv`

ใส่ได้เฉพาะแหล่งที่สัญญาอนุญาตใช้ร่วมกับ INMU (ไม่เชิงพาณิชย์) ได้ **ห้ามใส่ Open Food Facts** เพราะเป็น ODbL ซึ่งบังคับให้เผยแพร่ฐานข้อมูลที่ดัดแปลงด้วยสัญญาเดียวกัน ให้แยกเป็นไฟล์และ collection ของตัวเอง

## น้ำหนักต่อจาน ชาม แก้ว และชิ้น

ไม่ได้อยู่ใน `data/foods.json` แต่อยู่ในโค้ดแอป จึงแก้ได้โดยไม่ต้องนำเข้าฐานข้อมูลใหม่

| ไฟล์ | ใช้กับ | ที่มา |
| --- | --- | --- |
| `src/utils/dishPortions.js` | อาหารจานเดียว ก๋วยเตี๋ยว กับข้าว และเครื่องดื่ม อิง `foodId` | รายงานกองโภชนาการ กรมอนามัย 2551, [IJERPH 2023, 20(5), 3992](https://doi.org/10.3390/ijerph20053992) (CC BY 4.0) และ [วารสารโภชนาการ 60(1) 2568](https://he01.tci-thaijo.org/index.php/JNAT/article/download/276675/186254/1254774) |
| `src/utils/foodPortions.js` | ของที่นับเป็นชิ้น เช่น ไข่ ผลไม้ ซูชิ | USDA หรือค่าประมาณ ระบุในแต่ละแถว |

- [รายงานกรมอนามัย](https://nutrition2.anamai.moph.go.th/web-upload/6x22caac0452648c8dd1f534819ba2f16c/m_document/32006/14552/file_download/b1e88d991fb8a07533dfcbe1467774a6.pdf) มีค่าเดียวกับแถว 11001–11129 ของตารางไทย น้ำหนักจึงเป็นของจานชุดเดียวกับที่วิเคราะห์
- เมนูที่ไม่มีใครชั่งไว้ใช้น้ำหนักทั่วไปของประเภทนั้น (`DISH_TYPES`) ถ้าไม่เข้าประเภทใด แอปใช้ จาน = 250 กรัมตามเดิม
- ร้านแต่ละร้านต่างกันมาก เช่น ข้าวมันไก่เดลิเวอรี 230–370 กรัม

**เมนูที่ยังไม่มี:** ชานมไข่มุก โกโก้เย็น และหมูปิ้ง มีแหล่งที่วัดเฉพาะพลังงาน ไขมัน และน้ำตาล จึงขาดค่าหลักตามกฎข้อ 3 ส่วนชาบู หมูกระทะ และหม่าล่า เป็นการกินรวมหลายอย่าง ยังไม่พบแหล่งที่ใช้ได้

ข้าวหุงสุกที่ไม่มีใครเผยแพร่ค่าไว้ (`COOKED-…`: หอมมะลิ, กล้องหอมมะลิ, ไรซ์เบอร์รี่, หอมนิล) คำนวณจากข้าวดิบชนิดเดียวกันตามน้ำที่เพิ่มขึ้น ทุกค่าอยู่ใน `estimated` ไม่ใช่ผลวิเคราะห์ในห้องแล็บ วิธีและความคลาดเคลื่อนอยู่ใน `scripts/foods/cooked-rice.js`

## กฎที่ใช้

1. เก็บ `foodId` ของตารางไทยครบทุกแถว
2. อาหารเดียวกันจากหลายแหล่งรวมเป็นแถวเดียว โดยดูชื่อและค่า kcal/โปรตีน/ไขมัน/คาร์บ/น้ำ ชื่อเดียวกันแต่ค่าต่างกันชัดเจนถือเป็นคนละตัวอย่าง จะไม่ผสมค่ากัน
3. แถวใหม่ที่ขาดค่าหลักจะไม่ถูกเพิ่ม
4. ค่าที่เป็นไปไม่ได้จะถูกนำออกและเก็บไว้ใน `originalValues` ไม่มีการเดาค่าแทน
5. วิตามินและแร่ธาตุของตารางไทยที่ต่างจาก INMU เกิน 2 เท่าในอาหารเดียวกัน ใช้ค่าของ INMU

## ข้อจำกัด

วิตามินและแร่ธาตุของตารางไทยมีการเลื่อนคอลัมน์หลายจุด กฎข้างบนจับได้เฉพาะค่าที่เห็นชัดหรือเทียบกับ INMU ได้ ค่าผิดที่ยังดูสมเหตุสมผลอาจเหลืออยู่ (เช่น โซเดียมที่ต่ำเกินจริง) จึงไม่ควรใช้อ้างอิงทางการแพทย์

รายละเอียดทุกแถวและทุกค่าที่เปลี่ยน: `reports/foods-build-report.md`, `reports/foods-build-rows.csv`, `reports/foods-build-values.csv`
