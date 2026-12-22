# สถานะงานรวม CalTrack

อัปเดตล่าสุด: 23 ธ.ค. 2026 เวลา 00:14 น. (ครั้งแรก หลังทุก session เพิ่งเริ่ม)

แผนและขอบเขตไฟล์อยู่ที่ [PIPELINE.md](PIPELINE.md) ทุก branch แยกจาก `docs/readme-unify-pipeline` ที่ commit `7fa4b56`

## สถานะแต่ละ session

| Session | Branch | สถานะ | ขั้นล่าสุดที่เสร็จ | รออะไร | สิ่งที่คุณต้องตัดสินใจ |
| --- | --- | --- | --- | --- | --- |
| pages | `claude/unify-pages-259a28` | เริ่มแล้ว กำลังทำงาน | ยังไม่มี commit | ไม่รอใคร | ยังไม่มี |
| style | `claude/unify-style-5f19b2` | เริ่มแล้ว กำลังทำงาน | ยังไม่มี commit | รอ pages ก่อนตกแต่งหน้าที่ย้ายมา ส่วน design token เริ่มได้เลย | ยังไม่มี |
| dataset | `claude/unify-dataset-968b05` | เริ่มแล้ว กำลังทำงาน | ยังไม่มี commit | ไม่รอใคร | ยังไม่มี |
| scan-model | `claude/unify-scan-model-296794` | เริ่มแล้ว กำลังทำงาน | ยังไม่มี commit | รอ dataset ก่อนรวม branch | ยังไม่มี |
| api-sources | `claude/unify-api-sources-fa0d8b` | เริ่มแล้ว กำลังทำงาน | ยังไม่มี commit | รอ dataset ก่อนรวม branch | ยังไม่มี |
| report | `claude/unify-report-178c7c` | เริ่มแล้ว กำลังทำงาน | ยังไม่มี commit | ผลจากทุกส่วน | ยังไม่มี |

หลักฐาน: `git log` และ `git diff` ของแต่ละ branch เทียบกับ branch ตั้งต้น และรายการ session ในแอป ขณะตรวจยังไม่มีไฟล์ `unify-progress-*.md` ใน memory ช่อง "รออะไร" มาจากแผน ไม่ใช่จากรายงานของ session

## ลำดับการรวม

| ลำดับ | Branch | ติดอะไร |
| --- | --- | --- |
| 0 | `docs/readme-unify-pipeline` (branch ตั้งต้น) | นำหน้า `origin/main` 4 commit และยังไม่ได้ push รอคุณอนุมัติ |
| 1 | dataset | ยังไม่มีงานให้รวม |
| 2 | api-sources | รอ dataset |
| 3 | pages | ยังไม่มีงานให้รวม (ไม่ขึ้นกับ dataset จึงสลับลำดับได้ถ้าเสร็จก่อน) |
| 4 | style | รอ pages |
| 5 | scan-model | รอ dataset |
| 6 | report และ status | รวมท้ายสุด หลังข้อมูลนิ่ง |

**การรวมครั้งถัดไป:** ลำดับ 0 ต้องได้รับอนุมัติจากคุณ ส่วน branch ของ session ยังไม่มีอันไหนพร้อม

ก่อนรวมแต่ละ branch ต้องผ่านเงื่อนไขใน [PIPELINE.md](PIPELINE.md#เงื่อนไขก่อนรวม)

## จุดที่อาจชนกัน

ตอนนี้ยังไม่มีไฟล์ที่ชนกัน เพราะยังไม่มี branch ไหนมี commit และ `package.json` ยังไม่ถูกแก้

| เรื่อง | Session ที่เกี่ยวข้อง | สถานะ |
| --- | --- | --- |
| `tests/thaiFoodAliases.test.js` อ่าน `thaiFoods_clean.json` และ `data/inmu/inmu-foods.json` ถ้า dataset ย้ายหรือลบไฟล์นี้ `npm test` จะไม่ผ่าน | dataset, api-sources | เฝ้าดู |
| `scripts/fetch-*.js` เป็นของ api-sources แต่เขียนผลลง `data/` ซึ่งเป็นของ dataset | dataset, api-sources | เฝ้าดู |

## ยังไม่ได้ตรวจ

- `npm test` บน branch ตั้งต้น เพราะ worktree นี้ยังไม่ได้ติดตั้ง dependencies

## เรื่องที่จะต้องขออนุมัติจากคุณในภายหลัง

- รวมหรือ push เข้า `main` ทุกครั้ง
- เขียนข้อมูลอาหารลงฐานข้อมูลจริง
- ลบไฟล์ข้อมูลต้นทาง
