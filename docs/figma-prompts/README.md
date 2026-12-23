# Prompt สำหรับ Figma แยกรายหน้า

แต่ละไฟล์คือ prompt หนึ่งชุด ยาวประมาณ 2,000 คำ คัดลอกทั้งไฟล์ไปวางใน Figma ได้เลย ไม่ต้องใช้ไฟล์อื่นประกอบ

| หน้า | แอป (iOS/Android) | เว็บ |
| --- | --- | --- |
| 01. เข้าสู่ระบบและสมัครสมาชิก | [app/01-auth.md](app/01-auth.md) | [web/01-auth.md](web/01-auth.md) |
| 02. ตั้งค่าเริ่มต้น 4 ขั้น | [app/02-onboarding.md](app/02-onboarding.md) | [web/02-onboarding.md](web/02-onboarding.md) |
| 03. หน้าหลัก | [app/03-home.md](app/03-home.md) | [web/03-home.md](web/03-home.md) |
| 04. บันทึกอาหาร | [app/04-log.md](app/04-log.md) | [web/04-log.md](web/04-log.md) |
| 05. ปรับปริมาณอาหาร | [app/05-portion.md](app/05-portion.md) | [web/05-portion.md](web/05-portion.md) |
| 06. สแกนอาหารด้วย AI | [app/06-scan.md](app/06-scan.md) | [web/06-scan.md](web/06-scan.md) |
| 07. แนวโน้ม | [app/07-trends.md](app/07-trends.md) | [web/07-trends.md](web/07-trends.md) |
| 08. โปรไฟล์และเป้าหมาย | [app/08-profile.md](app/08-profile.md) | [web/08-profile.md](web/08-profile.md) |
| 09. รายงานปัญหาและข้อเสนอแนะ | [app/09-report.md](app/09-report.md) | [web/09-report.md](web/09-report.md) |
| 10. ทดลองสแกนก่อนสมัคร | [app/10-trial-scan.md](app/10-trial-scan.md) | [web/10-trial-scan.md](web/10-trial-scan.md) |
| 11. ผู้ดูแลระบบ | [app/11-admin.md](app/11-admin.md) | [web/11-admin.md](web/11-admin.md) |

## วิธีใช้

1. เริ่มที่หน้า 03 (หน้าหลัก) เพื่อให้ได้สี ตัวอักษร และชิ้นส่วนกลางครบก่อน
2. วาง prompt ทีละหน้าในไฟล์ Figma เดิม และสั่งให้ใช้ Variables กับ Components ที่มีอยู่แล้ว
3. ทำแอปให้ครบก่อน แล้วจึงทำเว็บ เพราะเว็บขนาดมือถือใช้เลย์เอาต์เดียวกับแอป

## ที่มาของข้อมูล

- ดีไซน์มาจาก `src/theme/colors.js`, `src/theme/motion.js` และ `src/global.css`
- ข้อความมาจากหน้าจริงใน `src/screens/` และ `src/components/`
- เป้าหมายพลังงานตัวอย่าง (1,728 kcal) คำนวณด้วยสูตรใน `src/utils/calculations.js` ชื่อคน จำนวนผู้ใช้ และรายการอาหารเป็นข้อมูลสมมติ
- โหมดมืดมีเฉพาะเว็บ ตรงกับแอปตอนนี้
