# จุดที่ต้องแก้ในบทที่ 1–4

เทียบ `docs/CalTrack_Chapter1-4.md` (แก้ล่าสุด 17 ต.ค. 2569) กับโค้ดที่ `1e86085` (29 ธ.ค. 2569) จำนวนเทสต์ตรวจที่ `0591bca` (30 ธ.ค. 2569) คอลัมน์ "บรรทัด" คือบรรทัดในไฟล์บทเดิม

## ต้องแก้ก่อน

ห้าเรื่องนี้ผิดซ้ำหลายบท:

1. **ไม่มีข้อมูลสำรองหรือเมนูตัวอย่างแล้ว** ถ้าไม่มี Gemini key ระบบตอบ HTTP 503
2. **ไม่ได้ใช้ MongoDB Atlas Data API** แอปเรียก Express แล้ว Express ใช้ Mongoose
3. **มี token และซิงก์ข้ามอุปกรณ์แล้ว** บทเดิมบอกว่ายังไม่มี
4. **โมเดลไม่ใช่ Gemini 1.5 Flash** ค่าเริ่มต้นคือ `gemini-3.6-flash` และสำรองด้วย `gemini-3.5-flash-lite`
5. **สัดส่วน 25/45/30 ไม่ได้ใช้คำนวณเป้าหมายแล้ว** โปรตีนคิดจากอายุและน้ำหนักตัว

## บทที่ 1

| บรรทัด | ข้อความเดิม | ที่ถูกต้อง | หลักฐาน |
| --- | --- | --- | --- |
| 11 | สร้างแอปมือถือ | Android, iOS และเว็บจากโค้ด Expo ชุดเดียว | `index.js`, `index.web.js`, `App.js` |
| 15 | offline-first มี fallback dataset | เปิดดูข้อมูลที่ซิงก์ล่าสุดได้เมื่อออฟไลน์ แต่การค้นหา สแกน และบันทึกต้องต่อเซิร์ฟเวอร์ | `src/data/queryClient.js`, `src/data/userDataQueries.js`, `src/services/foodService.js` |
| 19–25 | รายการฟังก์ชันหลัก | ถูกแต่ไม่ครบ เพิ่มลืมรหัสผ่าน ทดลองสแกนก่อนสมัคร BMI การแจ้งเตือน แจ้งปัญหา พิมพ์หรือพูดรายการอาหาร แชตกับ AI ตรวจน้ำหนักและส่วนสูงทุก 7 วัน และระบบแอดมิน | `src/screens/`, `src/services/reminderService.js` |
| 26 | เก็บผู้ใช้ โปรไฟล์ และบันทึกอาหาร | มี 15 คอลเลกชัน รวมอาหาร น้ำหนัก ประวัติสแกน แชต ประกาศ และตั๋วแจ้งปัญหา | `server.js:231-444`, `server/scanQuota.js:15`, `server/chatHistory.js:21` |
| 27 | ไม่รวม auth token และ sync ข้ามอุปกรณ์ | มี token ลงลายมือชื่อ HMAC-SHA256 อายุ 30 วัน (แอดมิน 8 ชม.) ข้อมูลอยู่บนเซิร์ฟเวอร์จึงเปิดจากอุปกรณ์อื่นได้ ยังไม่มี refresh token | `server.js` (`signToken`, `USER_TOKEN_TTL_MS`) |

## บทที่ 2

| บรรทัด | ข้อความเดิม | ที่ถูกต้อง | หลักฐาน |
| --- | --- | --- | --- |
| 32–34 | รายชื่อแอปที่เกี่ยวข้อง | โค้ดยืนยันไม่ได้และไม่มีอ้างอิง ต้องตรวจชื่อ "NubCal / Kalguroo" จากเว็บทางการ | ไม่มี |
| 45–51 | TDEE = BMR × ปัจจัยกิจกรรม 5 ระดับ | วิธีนี้เหลือไว้สำหรับโปรไฟล์เก่า โปรไฟล์ปัจจุบันใช้ BMR × ปัจจัยจากงาน (1.2/1.3/1.45/1.6/1.75) + พลังงานออกกำลังกายจาก MET | `src/utils/calculations.js:106` |
| 56 | "เพดานขั้นต่ำ" 1200 kcal | ตัวเลขถูก แต่ควรใช้คำว่า "ค่าขั้นต่ำ" | `src/utils/calculations.js:133` |
| 57–62 | โปรตีน 25% คาร์บ 45% ไขมัน 30% | โปรตีน = น้ำหนัก × 0.8–1.05 ก./กก. ตามอายุ พลังงานที่เหลือแบ่งคาร์บ 60% ไขมัน 40% | `src/utils/calculations.js:148` |
| 70 | รองรับ Android, iOS | เพิ่มเว็บ เวอร์ชัน Expo 58, React Native 0.88.1, React 19.3 | `package.json` |
| 72 | AsyncStorage เก็บสถานะผู้ใช้ | เก็บ session และ cache ส่วน token บนมือถืออยู่ใน SecureStore บนเว็บยังใช้ AsyncStorage | `src/services/authStorage.js` |
| 69–76 | ไม่กล่าวถึง TanStack Query | ใช้โหลด cache และซิงก์ข้อมูลผู้ใช้ | `src/data/` |
| 78 | ใช้ Atlas Data API ค้นอาหาร | ใช้ `GET /api/foods/search` ผ่าน Express | `server.js:2070` |
| 79 | Gemini 1.5 Flash | ดูข้อ 4 ด้านบน ลำดับโมเดลตั้งได้ใน `GEMINI_SCAN_MODELS` | `server.js:142-150` |
| 80 | Fallback dataset | ไม่มีแล้ว | `src/services/foodService.js` |

สูตร BMR (บรรทัด 39–43), การปรับ −500/0/+300 (53–55) และ 4/4/9 kcal ต่อกรัม (63–66) ตรงกับโค้ด

## บทที่ 3

| บรรทัด | ข้อความเดิม | ที่ถูกต้อง | หลักฐาน |
| --- | --- | --- | --- |
| 85–88 | 3 ชั้นในแอป | ขาดชั้นเซิร์ฟเวอร์ ฐานข้อมูล และบริการภายนอก | [03](03-system-facts.md) |
| 87, 101–104 | `AppContext` เก็บโปรไฟล์ อาหาร น้ำหนัก และเรียก `fetchProfile`/`fetchLogs` | `AppContext` เก็บเฉพาะ session ข้อมูลผู้ใช้อยู่ใน TanStack Query และโหลดด้วย `prefetchUserData` | `src/context/AppContext.js`, `src/data/userDataQueries.js` |
| 91–95 | ขั้นตอนเข้าแอป | เพิ่มเส้นทางแอดมิน และการทดลองสแกนจากหน้าเข้าสู่ระบบ | `App.js`, `src/screens/AuthScreen.js` |
| 107–108 | `foodService` ใช้ Atlas และข้อมูลในเครื่อง | เรียก Express อย่างเดียว | `src/services/foodService.js` |
| 114 | `aiVisionService` มีเมนูตัวอย่างสำรอง | ไม่มี ลองซ้ำ 1 ครั้งแล้วแจ้งข้อผิดพลาด | `src/services/aiVisionService.js` |
| 117, 137 | เลือกปริมาณใน modal ของ `LogScreen` | เปิดหน้า `PortionScreen` แยก | `src/screens/LogScreen.js:245` |
| 119 | กราฟแคลอรี่ 7 วัน | เลือก 7, 14, 30 วัน หรือกำหนดเอง มีกราฟสารอาหาร BMI น้ำหนัก และคาดการณ์ 4 สัปดาห์ | `src/screens/TrendsScreen.js` |
| 124 | ฟิลด์ของ `users` | เพิ่ม `googleId`, `appleId`, `role`, `chatConsent` | `server.js:231` |
| 125 | hash ด้วย HMAC-SHA256 | scrypt พร้อม salt บัญชีเก่าที่เป็น HMAC จะอัปเกรดเมื่อเข้าสู่ระบบสำเร็จ | `server.js` (`hashPassword`) |
| 127 | ฟิลด์ของ `profiles` | เพิ่ม `name`, `workActivityLevel`, `exerciseDaysPerWeek`, `exerciseMinutes`, `exerciseIntensity`, `bodyCheckedOn` | `server.js:243` |
| 129 | ฟิลด์ของ `logs` | เพิ่ม `clientId` กันบันทึกซ้ำเมื่อส่งใหม่ และ `clientHash` กันใช้ `clientId` เดิมกับอาหารอื่น | `server.js:266` |
| 122–130 | มี 3 คอลเลกชัน | มี 15 คอลเลกชัน | [03 ข้อ 2](03-system-facts.md) |
| 138 | ป้าย Vision AI กับโหมด Demo | มีป้าย "วิเคราะห์โดย Vision AI" อย่างเดียว หน้าสแกนใช้กับรูปเท่านั้น | `src/screens/ScanScreen.js:381` |

## บทที่ 4

| บรรทัด | ข้อความเดิม | ที่ถูกต้อง | หลักฐาน |
| --- | --- | --- | --- |
| 143–164 | รายการวิธีทดสอบ | มีชุดทดสอบอัตโนมัติ 509 รายการแล้ว ส่วนการทดสอบด้วยคนไม่มีบันทึกผล | [05](05-test-summary.md) |
| 151 | ทดสอบ `/api/ai/scan` | ต้องส่ง token ผู้ใช้ และอายุในโปรไฟล์ต้อง 18 ปีขึ้นไป ผู้ไม่มีบัญชีใช้ `/api/ai/scan/trial` ได้ 3 ครั้งต่อ IP ต่อวันตามค่าเริ่มต้น หลังยืนยันอายุ | `server.js:2454-2462` |
| 153, 177 | ไม่มี key ได้เมนูตัวอย่าง `fallback_no_key` | ได้ HTTP 503 ไม่มีค่า `fallback_no_key` ในโค้ด | `server.js` (`handleScan`) |
| 158 | ทดสอบการเรนเดอร์หน้าจอ | ไม่มีเทสต์อัตโนมัติของหน้าจอ | `tests/` |
| 161 | ทดสอบ fallback ของ Atlas Data API | ตัดออก | ไม่มีการใช้งาน |
| 176 | ค่าจาก AI ไม่อ้างอิงฐานข้อมูลอาหารไทย | ระบบจับคู่ชื่อกับฐานข้อมูล ถ้ามั่นใจจะใช้ค่าต่อ 100 กรัมจากฐานข้อมูล แต่น้ำหนักยังเป็นค่าที่ AI ประมาณ | `server/foodMatching.js`, `src/components/FoodScanReview.js` |
| 178 | พึ่งพา fallback dataset | ไม่มีแล้ว ฐานข้อมูลมี 2,501 รายการ | [08](08-gaps.md) |
| 179–180 | ไม่มี token และ sync ไม่สมบูรณ์ | ดูบทที่ 1 บรรทัด 27 | `server.js` |
| 183–187 | แผน: เชื่อมฐานข้อมูลอาหาร cross-check ผล AI | ทำแล้ว | `server/foodMatching.js` |
| 188 | แผน: เก็บ feedback เมื่อผู้ใช้แก้ผล | เก็บผล AI เดิม (`aiPredictions`) ไว้กับรายการแล้ว ยังไม่ได้นำไปปรับ prompt หรือโมเดล | `src/screens/ScanScreen.js:191` |
| 190 | แผน: token หรือ OAuth | token ทำแล้ว OAuth มีเฉพาะฝั่งเซิร์ฟเวอร์ | ดูหัวข้อถัดไป |
| 191 | แผน: refresh token และวันหมดอายุ | มีวันหมดอายุแล้ว ยังไม่มี refresh token | `server.js` |
| 193 | แผน: ซิงก์ผ่าน cloud | ทำแล้ว backup/restore ยังไม่มี | `src/data/` |
| 196–198 | แผน: dark mode, accessibility, หลายภาษา | dark mode มีบนเว็บแล้ว แอปมือถือยังเป็นธีมสว่าง หลายภาษายังไม่มี ป้ายสำหรับโปรแกรมอ่านหน้าจอมีแล้วบางส่วน | `src/utils/colorScheme.js`, `app.json`, `src/screens/` |

## จุดที่ต้องแก้ในผลตรวจเดิม

`docs/report-vs-code-review.md` ตรวจเมื่อ 23 ต.ค. 2569 บางข้อไม่ตรงกับโค้ดปัจจุบัน อย่าคัดลอกไปใช้โดยไม่ดูตารางนี้

| ข้อความเดิม | ปัจจุบัน | หลักฐาน |
| --- | --- | --- |
| เข้าสู่ระบบด้วย Google และ Apple ได้ | มีเฉพาะ API ฝั่งเซิร์ฟเวอร์ หน้าเข้าสู่ระบบไม่มีปุ่ม Google/Apple แล้ว ห้ามเขียนว่าใช้งานได้ | `src/screens/AuthScreen.js`, `server.js` |
| ใช้ปัจจัยกิจกรรม 5 ระดับและสัดส่วน 25/45/30 | เปลี่ยนสูตรแล้ว | `src/utils/calculations.js` |
| ไม่มีการแจ้งเตือน | มีบนมือถือ เวลา 20:00 เมื่อยังไม่บันทึกอาหาร และ 30 นาทีก่อนประกาศเริ่ม | `src/services/reminderService.js`, `src/utils/noticeReminders.js` |
| แอดมินมี 7 เมนู | มี 8 เมนู เพิ่ม Announcements | `src/screens/Admin/AdminScreen.js:29` |
| 11 คอลเลกชัน | 15 เพิ่ม `passwordResets`, `announcements`, `scanQuotas`, `chatConversations` | `server.js`, `server/scanQuota.js`, `server/chatHistory.js` |
| ประมาณ 39 test case ใน 6 ไฟล์ | 509 รายการใน 69 ไฟล์ | `tests/` |
| React Native 0.86, Expo 57 | React Native 0.88.1, Expo 58 | `package.json` |
