# แผนรวม CalTrack เป็นโค้ดชุดเดียว

เป้าหมาย: แอป Android/iOS และเว็บใช้โค้ด Expo ชุดเดียว (`App.js` + `src/`) และมีไฟล์ข้อมูลอาหารหลักไฟล์เดียว

ความคืบหน้าล่าสุดของแต่ละส่วนดูที่ [STATUS.md](STATUS.md)

## สถานะตอนเริ่ม (23 ธ.ค. 2026)

| ส่วน | สถานะ |
| --- | --- |
| แอปและ Expo Web | ใช้โค้ดชุดเดียวกันแล้ว ผ่าน `index.js` และ `index.web.js` |
| `web/` | แดชบอร์ด Vite + React แยกอีกชุด หน้าที่ซ้อนกับ Home และ Trends |
| ข้อมูลอาหาร | มี `thaiFoods_*.json` 5 ไฟล์ และข้อมูล INMU/USDA ใน `data/` ส่วน `seed-foods.js` ยังใช้ `thaiFoods_full.json` |
| สแกนอาหาร | ใช้ Gemini ผ่าน backend ยังไม่มีโมเดลของตัวเอง |

## ลำดับงาน

```text
dataset ──┬─> scan-model ─┐
          └─> api ────────┤
pages ─────> style ───────┼─> ตรวจรวม ─> main
report (เก็บข้อมูลตลอดทาง) ┘
status (ติดตามทุกส่วน)
```

ทุกส่วนเริ่มพร้อมกันได้ ลูกศรคือลำดับการรวม branch

1. **dataset**: clean, รวม และตัดข้อมูลซ้ำ ให้เหลือไฟล์หลัก `data/foods.json`
2. **api**: แก้และหาแหล่งข้อมูลอาหาร แล้วส่งข้อมูลใหม่เข้าขั้นตอนของ dataset
3. **pages**: ย้ายสิ่งที่มีเฉพาะใน `web/` เข้า Expo แล้วเลิกใช้ `web/` จากนั้นทำทีละหน้า
4. **style**: รวม design token และตกแต่งหน้าที่ pages ทำเสร็จแล้ว
5. **scan-model**: โมเดลเริ่มต้น เทียบผลกับ Gemini
6. **report**: รวบรวมข้อมูลสำหรับเล่มรายงาน

## ขอบเขตไฟล์

แต่ละส่วนแก้เฉพาะไฟล์ของตัวเอง ถ้าต้องแก้ไฟล์ของส่วนอื่น ให้ส่งข้อความถึง session นั้น

| ส่วน | ไฟล์ |
| --- | --- |
| pages | `App.js`, `index*.js`, `src/screens/`, `src/components/`, `src/navigation/`, `src/context/`, `src/data/`, `src/utils/` |
| style | `src/style/`, `src/theme/`, `src/global.css` |
| dataset | `data/` (ยกเว้น `data/openfoodfacts/`), `seed-foods.js`, `reports/food*`, `scripts/build-foods.js`, `scripts/foods/`, `scripts/compare-foods-db.js`, `docs/food-data.md` |
| scan-model | `ml/` (ใหม่), `scan-test/`, `scripts/scan-accuracy.js`, `docs/scan-model.md` |
| api | `server.js`, `server/`, `src/services/`, `scripts/fetch-*.js`, `data/openfoodfacts/`, `docs/data-sources.md` |
| report | `docs/report/` (ใหม่) |
| status | `docs/STATUS.md`, `docs/PIPELINE.md`, `README.md` |

เทสต์ใน `tests/` เป็นของส่วนที่เป็นเจ้าของโค้ดซึ่งเทสต์นั้นตรวจ ส่วน `package.json` แก้ได้เมื่อจำเป็น และต้องแจ้ง status

## เงื่อนไขก่อนรวม

- `npm test` ผ่านครบ
- งานที่เห็นบนหน้าจอ เปิดตรวจบนเว็บทั้งขนาดมือถือและ desktop
- commit อยู่บน branch ของส่วนนั้น และรวมทีละ branch ตามลำดับข้างบน
- เจ้าของโปรเจกต์อนุมัติก่อนรวมเข้า `main`, ก่อนเขียนฐานข้อมูลจริง และก่อนลบข้อมูลต้นทาง

## รันเว็บเพื่อทดสอบ

ใช้ฐานข้อมูลชั่วคราวในหน่วยความจำ ไม่แตะข้อมูลจริง:

```powershell
node scripts/dev-memory-api.js
```

```powershell
$env:EXPO_PUBLIC_API_BASE_URL = "http://localhost:3099/api"; npx expo start --web --port 8082
```
