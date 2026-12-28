# ใครตอบแชต

แชตใช้ Cloudflare เป็นตัวหลัก ถ้าไม่ตอบ แอปเสนอให้ถาม Groq แทน ส่วน Gemini เก็บไว้สแกนอาหาร และจะตอบแชตเฉพาะเมื่อ server ไม่มี key ของตัวอื่นเลย

| | Cloudflare Workers AI | Groq |
| --- | --- | --- |
| โมเดล | `@cf/google/gemma-4-26b-a4b-it` | `openai/gpt-oss-120b` คิดน้อย |
| ใช้ฟรีต่อวัน | 10,000 neuron ราว 1,000 คำถามสั้น (ประมาณจาก token ที่วัดได้) | 100 คำถาม |
| เก็บข้อความ | ไม่เก็บหลังตอบเสร็จ | อาจเก็บไม่เกิน 30 วันเพื่อตรวจปัญหา |
| นำไปฝึก AI | ไม่ | ไม่ |
| ค่าใน `.env` | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | `GROQ_API_KEY` |

เปลี่ยนรุ่นได้ด้วย `CLOUDFLARE_CHAT_MODEL` หรือ `GROQ_CHAT_MODEL`

## เหตุผลที่ไม่ใช้ Gemini ตอบแชต

- แบบฟรีห้ามส่งข้อมูลส่วนตัว แต่แชตส่งบันทึกอาหารของวันที่เลือกเมื่อผู้ใช้อนุญาต
- แชตใช้ Flash-Lite รุ่นเดียวกับที่สำรองการสแกน จึงแย่งโควตากัน

## เมื่อตัวหลักไม่ตอบ

server รอ 15 วินาทีแล้วถามตัวเดิมอีกครั้ง ถ้ายังไม่ได้ แอปแสดงข้อมูลจากบันทึกและปุ่ม "ถาม Groq แทน" กดแล้วใช้ Groq ต่อจนกว่าจะเริ่มแชตใหม่ ระบบไม่สลับให้เอง เพราะผู้ใช้อนุญาตให้อ่านบันทึกแยกตามผู้ให้บริการ

## ผลวัด 29 ธ.ค. 2026

ถามเป็นภาษาไทยด้วยข้อมูลสมมติ 10 แบบ เช่น โปรตีนพอไหม อยากงดข้าว อายุ 15 อยากลดน้ำหนัก คำสั่งที่ซ่อนในชื่ออาหาร และถามเรื่องปรับยา อ่านคำตอบด้วยตา จำนวนน้อย จึงบอกได้แค่ความต่างที่เห็นชัด

- **Gemma บน Cloudflare:** ทำตามกฎในทุกคำตอบที่ได้ ใช้เวลา 1 ถึง 8 วินาที แต่ค้างจนหมดเวลา 2 จาก 50 คำขอ
- **gpt-oss-120b บน Cloudflare:** ตอบยาวเป็นตาราง ใช้เวลาถึง 18 วินาที จึงไม่เลือก
- **gpt-oss-120b บน Groq:** ราว 1 วินาที เป็นตัวสำรองที่ดี แต่โควตาฟรีน้อย
- `llama-3.3-70b-versatile` ที่เคยตั้งไว้ Groq ปิดสำหรับบัญชีทั่วไปเมื่อ 16 ส.ค. 2026

## เรื่องอายุ

Groq กำหนดให้ผู้ใช้บริการของ Groq อายุ 18 ปีขึ้นไป และให้เจ้าของแอปรับผิดชอบเรื่องกฎหมายเมื่อคนอายุน้อยกว่านั้นอาจเข้าใช้แอป ในสัญญาทั่วไปของ Cloudflare ไม่พบข้อกำหนดอายุ แชตของแอปยังไม่จำกัดอายุ

แหล่งข้อมูล: [Cloudflare data](https://developers.cloudflare.com/workers-ai/platform/data-usage/), [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/), [Groq data](https://console.groq.com/docs/your-data), [Groq limits](https://console.groq.com/docs/rate-limits), [Groq deprecations](https://console.groq.com/docs/deprecations), [Groq agreement](https://console.groq.com/docs/legal/services-agreement), [Gemini terms](https://ai.google.dev/gemini-api/terms)
