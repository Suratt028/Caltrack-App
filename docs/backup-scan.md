# ตัวสำรองฟรีเมื่อ Gemini ใช้ไม่ได้

ถ้า Gemini ทุกรุ่นล้มเหลว (โควตาหมด ล่ม หรือตอบช้า) backend จะส่งรูปให้ผู้ให้บริการสำรองทีละตัวตามลำดับที่ตั้งไว้ ผู้ใช้ได้ผลในรูปแบบเดิม ส่วน `scanLogs.model` บันทึกว่าใครตอบ ถ้า Gemini ปฏิเสธรูป จะไม่ส่งต่อ

**ปิดอยู่เป็นค่าเริ่มต้น ยังไม่เคยเรียกของจริง และยังไม่มีผลวัดความแม่นยำ** ให้วัดตามด้านล่างก่อนเปิด

## เทียบสามตัว (ตรวจจากหน้าทางการ 23 ธ.ค. 2026)

| | Groq | Cloudflare Workers AI | OpenRouter |
| --- | --- | --- | --- |
| โมเดลที่ตั้งไว้ | `qwen/qwen3.8-27b` | `@cf/google/gemma-4-26b-a4b-it` | `google/gemma-4-31b-it:free` |
| ขีดจำกัดฟรี | 100 ครั้ง และ 200,000 token/วัน | 10,000 neuron/วัน | 50 ครั้ง/วัน (1,000 ถ้าเคยเติมเงินครบ 10 เครดิต) |
| สแกนได้ราว (ประมาณเอง) | 40 รูป/วัน | 170 รูป/วัน | 50 รูป/วัน |
| รูปของผู้ใช้ | ปกติไม่เก็บ | ไม่เก็บและไม่ใช้ฝึก | ขึ้นกับผู้ให้บริการปลายทาง บางรายอาจนำไปฝึก |
| ข้อควรระวัง | รุ่น Preview ทาง Groq ให้ใช้ประเมินผลเท่านั้น | ต้องใช้ 2 ค่า | โมเดลฟรีเปลี่ยนหรือหายได้ |

จำนวนรูปคำนวณจากราว 3,500 token ขาเข้าและ 1,000 token ขาออกต่อรูป ค่าจริงจะรู้หลังวัด Cloudflare มี Qwen 3.8 ด้วย แต่จะได้แค่ราว 20 รูป/วัน จึงเลือก Gemma 4

แหล่งข้อมูล: [Groq limits](https://console.groq.com/docs/rate-limits), [Groq models](https://console.groq.com/docs/models), [Groq data](https://console.groq.com/docs/your-data), [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/), [Cloudflare data](https://developers.cloudflare.com/workers-ai/platform/data-usage/), [OpenRouter limits](https://openrouter.ai/docs/api-reference/limits), [OpenRouter data](https://openrouter.ai/docs/guides/privacy/provider-logging)

## วิธีหา key

ใส่ค่าใน `.env` เท่านั้น อย่าส่งในแชต อย่าใส่ใน `.env.example` และอย่าตั้งชื่อขึ้นต้นด้วย `EXPO_PUBLIC_`

**Groq**

1. เข้าสู่ระบบที่ <https://console.groq.com/keys> แล้วกด Create API Key
2. ใส่เป็น `GROQ_API_KEY`

**Cloudflare**

1. เข้าสู่ระบบที่ <https://dash.cloudflare.com> แล้วไปที่หน้า Workers AI
2. เลือก **Use REST API** แล้วกด **Create a Workers AI API Token** ตรวจค่าที่เติมไว้ให้ แล้วกด **Create API Token**
3. คัดลอก token ใส่เป็น `CLOUDFLARE_API_TOKEN`
4. คัดลอก Account ID จากหน้าเดียวกัน ใส่เป็น `CLOUDFLARE_ACCOUNT_ID`

**OpenRouter**

1. เข้าสู่ระบบแล้วสร้าง key ที่ <https://openrouter.ai/settings/keys> ใส่เป็น `OPENROUTER_API_KEY`
2. ดูการตั้งค่าที่ <https://openrouter.ai/settings/privacy> ถ้าไม่อนุญาตผู้ให้บริการที่อาจนำข้อมูลไปฝึก โมเดลฟรีบางตัวจะเรียกไม่ได้ ถ้าอนุญาต ให้ใช้กับรูปทดสอบเท่านั้นจนกว่าจะแจ้งผู้ใช้

## วัดความแม่นยำ

ใช้รูปชุดทดสอบ THFOOD-50 (เฉพาะงานวิจัยหรือการศึกษาที่ไม่ใช่เชิงพาณิชย์) หยุดแล้วรันใหม่เพื่อทำต่อได้

```powershell
node scripts/measure-backup-scan.js --provider groq --photos ml\data
```

เปลี่ยน `groq` เป็น `cloudflare` หรือ `openrouter` ได้ Groq ใช้เวลาราว 20 นาทีต่อ 30 รูปเพราะจำกัด token ต่อนาที

นับว่าถูกเมื่อรายการแรกจับคู่ได้อาหารที่ถูก หรือชื่อตรงกับเมนูนั้น รายงานแสดงรูปที่ผิดทุกรูปให้ตรวจด้วยตา 30 รูปบอกได้แค่คร่าว ๆ โมเดลของเราตอบถูก 28 จาก 30 รูปในชุดเดียวกัน แต่ได้เปรียบ เพราะเรียน 50 เมนูนี้มาโดยตรงและเลือกตอบได้แค่ 50 ชื่อ

## เปิดและปิด

ตั้งลำดับใน `.env` แล้วเปิด backend ใหม่ ปิดโดยเว้นว่าง ก่อนเปิดควรแจ้งผู้ใช้ว่ารูปอาจถูกส่งให้ผู้ให้บริการเหล่านี้

```text
SCAN_BACKUP="cloudflare,groq"
```
