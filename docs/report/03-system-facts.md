# ข้อเท็จจริงของระบบจากโค้ด

ตรวจที่ commit `1e86085` (29 ธ.ค. 2569) แผนภาพเป็น Mermaid ส่งออกเป็นภาพได้ก่อนใส่ในเล่ม

## 1. สถาปัตยกรรม

```mermaid
flowchart LR
  subgraph Client["แอป Expo (Android / iOS / เว็บ)"]
    UI["หน้าจอและ components"] --> Q["TanStack Query + AppContext"]
    Q --> S["services"]
    Q --- L[("AsyncStorage / SecureStore")]
  end
  S -->|"HTTP + Bearer token"| API["Node.js + Express"]
  API -->|"Mongoose + transaction"| DB[("MongoDB<br/>Atlas หรือ replica set")]
  API -->|"สแกน แยกข้อความ ถอดเสียง"| G["Gemini API"]
  API -->|"แชต ค้นจากคำบรรยาย"| CF["Cloudflare Workers AI"]
  API -.->|"แชต เมื่อผู้ใช้เลือกแทน Cloudflare"| GQ["Groq"]
  API -.->|"ไม่บังคับ"| R[("Redis: rate limit")]
  API -.-> M["SMTP: รหัสรีเซ็ต"]
  API -.->|"ค่าเริ่มต้นปิด"| K["โมเดลจำแนกอาหารของเรา<br/>(shadow test)"]
  API -.->|"ค่าเริ่มต้นปิด"| B["AI สำรองของการสแกน:<br/>Cloudflare / Groq / OpenRouter"]
```

| ชั้น | หน้าที่ | ไฟล์ |
| --- | --- | --- |
| หน้าจอ | แสดงผลและรับข้อมูล | `src/screens/`, `src/components/` |
| สถานะ | session และข้อมูลผู้ใช้ | `src/context/AppContext.js`, `src/data/` |
| บริการในแอป | เรียก API ย่อรูป และตั้งแจ้งเตือน | `src/services/` |
| เซิร์ฟเวอร์ | สิทธิ์ ตรวจข้อมูล จับคู่อาหาร และเรียก AI | `server.js`, `server/` |
| ฐานข้อมูล | เก็บข้อมูลถาวร | MongoDB |

- เวอร์ชันหลัก: Expo 58, React Native 0.88.1, React 19.3, Express 4.22, Mongoose 9.8 (`package.json`)
- แดชบอร์ด Vite เดิมใน `web/` ถูกรวมเข้า Expo และลบแล้ว จึงเหลือโค้ดหน้าจอชุดเดียว
- API key ของผู้ให้บริการ AI ทุกรายอยู่ฝั่งเซิร์ฟเวอร์เท่านั้น
- การบันทึกอาหาร ชั่งน้ำหนักพร้อมปรับโปรไฟล์ ล้างข้อมูล และลบบัญชีใช้ MongoDB transaction จึงต้องใช้ Atlas หรือ replica set MongoDB แบบ standalone บันทึกไม่ได้
- โมดูลใน `server/` มี 28 ไฟล์
- เซิร์ฟเวอร์เดียวให้บริการได้ทั้ง API และเว็บเมื่อตั้ง `SERVE_WEB=1` การตั้งค่าสำหรับ Render อยู่ใน `render.yaml` (`docs/deploy-render.md`)
- เซิร์ฟเวอร์ส่งรูปให้โมเดลจำแนกอาหารของเราเบื้องหลังได้ เมื่อตั้ง `SHADOW_SCAN_URL` ค่าเริ่มต้นคือปิด และผู้ใช้ไม่เห็นคำตอบของโมเดลนี้

**API ภายนอก**

| API | ใช้ทำอะไร | สถานะ | ไฟล์ |
| --- | --- | --- | --- |
| Google Gemini API (`generateContent`) | วิเคราะห์รูป แยกข้อความเป็นรายการอาหาร และถอดเสียง | ใช้อยู่ ต้องมี `GEMINI_API_KEY` เฉพาะผู้ใช้อายุ 18 ปีขึ้นไป | `server.js`, `server/geminiScanRequest.js`, `server/mealParser.js`, `server/speechText.js` |
| Cloudflare Workers AI | ตอบแชต และค้นอาหารจากคำบรรยาย | ใช้อยู่เมื่อตั้งค่า key | `server/chat.js`, `server/describeFoods.js` |
| Groq | ตอบแชตเมื่อ Cloudflare ไม่ตอบและผู้ใช้กดเลือก | ใช้ได้เมื่อตั้งค่า key ระบบไม่สลับให้เอง | `server/chat.js` |
| Cloudflare Workers AI, Groq, OpenRouter | สแกนแทนเมื่อ Gemini ทุกรุ่นล้มเหลว หรือทดสอบหลายโมเดล | **ปิดเป็นค่าเริ่มต้น** เปิดด้วย `SCAN_BACKUP` หรือ `SCAN_TEAM` รูปจะถูกส่งไปบริษัทเหล่านั้น | `server/backupScan.js`, `server/scanTeam.js` |
| SMTP | ส่งรหัสรีเซ็ตรหัสผ่าน | มีโค้ดแล้ว ใช้ได้เมื่อตั้งค่า SMTP | `server/passwordResetMail.js` |
| Google Sign-In | เข้าสู่ระบบ | มีเฉพาะ route ฝั่งเซิร์ฟเวอร์ ผู้ใช้ใช้ไม่ได้ | `server.js` |
| Sign in with Apple | เข้าสู่ระบบ | เหมือน Google Sign-In | `server.js` |

INMU, USDA และ Open Food Facts ไม่ใช่ API ที่แอปเรียกตอนใช้งาน ข้อมูลถูกดึงมาเก็บเป็นไฟล์ล่วงหน้า ดู [08 ข้อ 1.2](08-gaps.md)

## 2. ฐานข้อมูล

มี 15 คอลเลกชัน MongoDB ไม่ได้บังคับ foreign key เส้นในแผนภาพคือความสัมพันธ์ที่โค้ดใช้ผ่าน `userId`, `logId` และ `scanId`

```mermaid
erDiagram
  users ||--o| profiles : "userId"
  users ||--o{ logs : "userId"
  users ||--o{ weightLogs : "userId"
  users ||--o{ scanLogs : "userId"
  users ||--o{ scanImages : "userId"
  users ||--o{ tickets : "userId"
  users ||--o| passwordResets : "userId"
  users ||--o{ oauthTickets : "userId"
  users ||--o{ scanQuotas : "_id = userId:วันที่"
  users ||--o{ chatConversations : "userId"
  logs ||--o| user_foods : "logId"
  scanImages |o--o| scanLogs : "scanId"
  foods }o..o{ logs : "foodId ใน entry"

  users {
    ObjectId _id PK
    String email UK
    String password "scrypt"
    String googleId UK
    String appleId UK
    String displayName
    String role "user / admin"
    Map chatConsent "ผู้ให้บริการ AI ที่อนุญาตให้อ่านบันทึก"
    Date createdAt
  }
  profiles {
    String userId UK
    String name
    String gender
    Number age
    Number heightCm
    Number weightKg
    String activityLevel
    String workActivityLevel
    Number exerciseDaysPerWeek
    Number exerciseMinutes
    String exerciseIntensity
    String goal
    Number targetWeightKg
    String bodyCheckedOn "วันที่ยืนยันน้ำหนักและส่วนสูงล่าสุด"
    Number kcalGoal
    Number proteinGoal
    Number carbsGoal
    Number fatGoal
    Date updatedAt
  }
  logs {
    ObjectId _id PK
    String userId
    String clientId "กันบันทึกซ้ำ"
    String clientHash "ใช้ภายใน ไม่ส่งออก"
    String dateKey "YYYY-MM-DD"
    Object entry
    Date createdAt
  }
  user_foods {
    String userId
    ObjectId logId
    String dateKey
    String foodName
    Number kcal
    Number protein
    Number carbs
    Number fat
    Number fiber
    Number sugar
    Number sodium
    String source
    Object entry
  }
  weightLogs {
    String userId
    String dateKey "ไม่ซ้ำต่อผู้ใช้ต่อวัน"
    Number weightKg
    Date updatedAt
  }
  foods {
    String foodId UK
    String nameTh
    String nameEn
    Number kcal "ต่อ 100 กรัม"
    Number protein_g
    Number fat_g
    Number carbAvailable_g
    Object servingUnit "หน่วยและกรัมต่อหน่วย"
  }
  scanLogs {
    String userId
    Boolean guest
    String scanId
    String model
    String status
    Array items
    Number topConfidence
    Number latencyMs
    Number tokens
    Object shadow "ผลโมเดลของเรา ถ้าเปิดทดสอบ"
    Object team "ผลหลายโมเดล ถ้าเปิดทดสอบ"
    Date createdAt
  }
  scanImages {
    ObjectId _id PK
    String userId
    String imageBase64
    String mimeType
    Date createdAt
  }
  tickets {
    String ticketId UK
    String userId
    String userEmail
    String topic
    String detail
    String status
  }
  passwordResets {
    String userId UK
    String codeHash
    Number attempts
    Date expiresAt "ลบอัตโนมัติ"
  }
  oauthTickets {
    String tokenHash UK
    String userId
    Date expiresAt "ลบอัตโนมัติ"
  }
  scanQuotas {
    String _id PK
    Number count
    Date expiresAt "ลบอัตโนมัติ"
  }
  chatConversations {
    String userId
    String id "ไม่ซ้ำต่อผู้ใช้"
    String title
    Array turns "ไม่เกิน 100 รอบ"
    Date updatedAt
  }
  appSettings {
    String key UK
    Object value
    String updatedBy
  }
  announcements {
    String kind
    String title
    String message
    Date startsAt
    Date endsAt
    Date notifyFrom
    Boolean active
  }
```

- ชื่อจริงของ `user_foods` คือ `user.foods` เป็นสำเนาของ `logs` สำหรับรายงานแอดมิน
- `foods` ใช้ schema แบบยืดหยุ่น แผนภาพแสดงเฉพาะฟิลด์หลัก รายการเต็มอยู่ที่ `server.js:447`
- `appSettings` และ `announcements` ไม่ผูกกับผู้ใช้
- นิยาม: `server.js:231-444`, `server/scanQuota.js:15` และ `server/chatHistory.js:21`

## 3. Use case

```mermaid
flowchart LR
  G(["ผู้เยี่ยมชม"])
  U(["ผู้ใช้"])
  A(["แอดมิน"])
  AI(["Gemini API"])
  CF(["Cloudflare / Groq"])
  G --> UC1("สมัคร / เข้าสู่ระบบ / ลืมรหัสผ่าน")
  G --> UC2("ทดลองสแกน")
  G --> UC14("ดูตัวอย่างด้วยข้อมูลจำลอง")
  U --> UC3("ตั้งข้อมูลร่างกายและเป้าหมาย")
  U --> UC4("ค้นหาและบันทึกอาหาร")
  U --> UC15("บันทึกซ้ำ แก้ไข ลบ และบันทึกย้อนหลัง")
  U --> UC5("สแกน ตรวจแก้ และบันทึก")
  U --> UC16("พิมพ์หรือพูดรายการอาหาร")
  U --> UC17("แชตกับ AI และบันทึกอาหารจากแชต")
  U --> UC6("ดูสรุปและแนวโน้ม")
  U --> UC7("บันทึกน้ำหนักและส่วนสูง / ดู BMI")
  U --> UC8("แจ้งปัญหา")
  U --> UC9("ล้างข้อมูลของตนเอง")
  A --> UC10("จัดการผู้ใช้และอาหาร")
  A --> UC11("ตั้งค่า AI โควตา และโหมดปิดปรับปรุง")
  A --> UC12("ดูรายงาน / ส่งออกข้อมูล")
  A --> UC13("จัดการประกาศและตั๋วปัญหา")
  UC2 --- AI
  UC5 --- AI
  UC16 --- AI
  UC17 --- CF
```

| ผู้ใช้งาน | เงื่อนไขสำคัญ |
| --- | --- |
| ผู้เยี่ยมชม | ต้องยืนยันว่าอายุ 18 ปีขึ้นไปก่อนทดลองสแกน (ผู้ใช้แจ้งเอง ระบบตรวจไม่ได้) ทดลองได้ 3 ครั้งต่อ IP ต่อวันตามค่าเริ่มต้น ไม่เก็บรูป ดูตัวอย่างแอปด้วยข้อมูลจำลองได้ โดยไม่บันทึกข้อมูลลงเซิร์ฟเวอร์ (`src/data/demoData.js`) |
| ผู้ใช้ | เข้าถึงได้เฉพาะข้อมูลของตน (`requireSelf`) รับอายุ 1–120 ปี ผู้อายุต่ำกว่า 18 ปีใช้ได้พร้อมคำเตือน เลือกเป้าหมายลดน้ำหนักไม่ได้ และใช้ฟีเจอร์ที่เรียก Gemini ไม่ได้ ดูข้อ 4.7 แก้อายุได้ในหน้าโปรไฟล์ |
| แอดมิน | ใช้ token แยก อายุ 8 ชั่วโมง ลบหรือลดสิทธิ์ตัวเองและแอดมินคนสุดท้ายไม่ได้ |

การเข้าสู่ระบบด้วย Google/Apple ไม่ใช่ use case ที่ใช้ได้ เซิร์ฟเวอร์มี route แต่หน้าเข้าสู่ระบบ (`src/screens/AuthScreen.js`) ไม่มีปุ่ม

## 4. ลำดับการทำงานหลัก

### 4.1 เปิดแอป

```mermaid
flowchart TD
  S["เปิดแอป"] --> T{"มี session?"}
  T -->|ไม่มี| A["หน้าเข้าสู่ระบบ"]
  T -->|มี| R{"เป็นแอดมิน?"}
  A --> R
  R -->|ใช่| AD["หน้าแอดมิน"]
  R -->|ไม่| P{"โปรไฟล์ครบ?"}
  P -->|ไม่| O["กรอกข้อมูล 4 ขั้น"] --> H["หน้าหลัก"]
  P -->|ครบ| B{"ครบ 7 วันหลังยืนยัน<br/>น้ำหนักและส่วนสูง?"}
  B -->|ใช่| W["กรอกน้ำหนักและส่วนสูง"] --> H
  B -->|ยัง| H
  P -->|โหลดไม่สำเร็จ| E["แจ้งให้ลองใหม่"]
```

### 4.2 สแกนอาหาร

```mermaid
sequenceDiagram
  actor U as ผู้ใช้
  participant App as แอป
  participant API as Express
  participant AI as Gemini
  participant BK as AI สำรอง
  participant ML as โมเดลของเรา
  participant DB as MongoDB
  U->>App: ถ่ายหรือเลือกรูป
  App->>App: ย่อเหลือด้านยาว 1024 px, JPEG 0.7
  App->>API: POST /api/ai/scan + token
  API->>DB: ตรวจบัญชีและอายุ 18 ปีขึ้นไป แล้วจองโควตารายวัน (ถ้าตั้งไว้)
  opt ผู้ใช้ยินยอม
    API->>DB: เก็บรูปใน scanImages
  end
  opt ตั้ง SHADOW_SCAN_URL
    API-)ML: ส่งรูปเดียวกันโดยไม่รอผล
  end
  API->>AI: โมเดลหลัก: รูป + prompt + JSON schema
  opt โมเดลหลักล้มเหลว
    API->>AI: ลองซ้ำเมื่อขัดข้องชั่วคราว แล้วใช้โมเดลสำรองของ Gemini
  end
  opt Gemini ล้มเหลวทุกรุ่น และเปิด SCAN_BACKUP
    API->>BK: ส่งรูปให้ผู้ให้บริการสำรองตามลำดับ
  end
  API->>API: ตรวจว่าทุกรายการมีชื่อและน้ำหนัก
  API->>DB: หาอาหารที่ตรงกัน สูงสุด 5 รายการต่อชนิด
  API->>DB: บันทึก scanLogs
  API-->>App: รายการอาหารพร้อมตัวเลือกจากฐานข้อมูล
  U->>App: ตรวจ แก้ไข และยืนยัน
  App->>API: POST /api/logs/:userId
  API->>DB: transaction: เพิ่ม logs และ user.foods
```

- เซิร์ฟเวอร์รอ Gemini ไม่เกิน 45 วินาทีต่อครั้ง และรวมทั้งการสแกนไม่เกิน 85 วินาที แอปรอไม่เกิน 90 วินาที (`server.js:138-141`, `src/services/aiVisionService.js`)
- ไม่ถามโมเดลเดิมซ้ำเมื่อหมดเวลาหรือโควตาหมด แต่ข้ามไปโมเดลถัดไป (`server/geminiScanRequest.js`)
- `gemini-3.6-flash` ตั้งให้คิดน้อย (low thinking) เพื่อลดเวลา โดยผลบนรูปทดสอบไม่ลดลง ดู [10 ข้อ 2](10-models-and-search.md)
- ถ้า Gemini ปฏิเสธรูป ระบบไม่ส่งรูปต่อให้ผู้ให้บริการสำรอง
- ถ้ามีรายการใดขาดชื่อหรือน้ำหนัก การสแกนทั้งรูปถือว่าไม่สำเร็จ เพื่อไม่แสดงยอดรวมที่ขาดอาหาร
- ระบบเลือกค่าจากฐานข้อมูลให้อัตโนมัติเมื่อชื่อตรงหรือเป็นชนิดย่อย ข้อมูลครบ และไม่ใช่วัตถุดิบดิบ (`isConfidentMatch`) ชื่อที่มีคำเดียวกันแต่สลับลำดับนับว่าตรง และไม่เลือกอาหารเจให้เองถ้าชื่อไม่ได้ระบุ
- การสแกนที่ล้มเหลวจะคืนโควตา ส่วนผล "ไม่พบอาหาร" ยังนับโควตา
- ผลของโมเดลของเรา (`scanLogs.shadow`) และการทดสอบหลายโมเดล (`scanLogs.team`) เก็บไว้เทียบเท่านั้น ผู้ใช้ไม่เห็น

### 4.3 ค้นหาและบันทึก

1. ผู้ใช้พิมพ์ชื่อ แอปเรียก `GET /api/foods/search`
2. เซิร์ฟเวอร์รองรับคำสะกดต่างกัน ชื่อเรียกทั่วไป และการเว้นวรรคหรือจุลภาคต่างกัน ถ้าผลยังน้อยจะหาแถวที่มีครบทุกคำ แล้วจัดอันดับผล แถวที่ระบุว่าซ้ำจะไม่แสดง
3. ถ้ายังมีที่ว่าง เซิร์ฟเวอร์เติมชื่อที่สะกดใกล้เคียง (fuzzy search) แอปแสดงแยกใต้หัวข้อ "ใกล้เคียงกับคำค้น" (`server/fuzzySearch.js`, `src/components/FoodResultList.js`)
4. ถ้าไม่มีผลที่ตรงและคำค้นยาว 2–100 ตัวอักษร ผู้ใช้อายุ 18 ปีขึ้นไปกดค้นจากคำบรรยายได้ Cloudflare แปลงคำค้นเป็นชื่ออาหารไม่เกิน 5 ชื่อ แล้วเซิร์ฟเวอร์ค้นในฐานข้อมูล (`POST /api/foods/describe`, `server/describeFoods.js`)
5. ผู้ใช้เลือกหน่วยของอาหารนั้น เช่น จาน ชาม ฟอง หรือกรัมใน `PortionScreen` ระบบคำนวณ `ค่าต่อ 100 กรัม × กรัม ÷ 100`
6. แอปส่งรายการพร้อม `clientId` และปรับหน้าจอหลังเซิร์ฟเวอร์ยืนยันแล้วเท่านั้น

```mermaid
sequenceDiagram
  actor U as ผู้ใช้
  participant App as แอป
  participant API as Express
  participant DB as MongoDB
  U->>App: เลือกอาหาร มื้อ และปริมาณ
  App->>API: POST /api/logs/:userId (entry, dateKey, clientId)
  API->>DB: ตรวจว่าบัญชียังอยู่ และหา clientId เดิม
  alt ส่งซ้ำด้วยอาหารเดิม
    API-->>App: คืนรายการเดิม (duplicate)
  else clientId เดิมแต่อาหารต่างกัน
    API-->>App: 409 CLIENT_ID_REUSED
  else รายการใหม่
    API->>DB: transaction: เพิ่ม logs และ user.foods
    API-->>App: รายการที่บันทึก
  end
  App-->>U: ปรับยอดรวมของวัน
```

- เซิร์ฟเวอร์ไม่รับวันล่วงหน้า แต่ผ่อนให้ 1 วันสำหรับเครื่องที่อยู่คนละเขตเวลา และรับมื้อเฉพาะ `breakfast`, `lunch`, `dinner`, `snack`
- อาหาร 16 รายการที่ข้อมูลหลักไม่ครบบันทึกจากหน้าปริมาณไม่ได้ เพื่อไม่ให้นับค่าที่ขาดเป็น 0

| การจัดการบันทึก | วิธีทำงาน | ไฟล์ |
| --- | --- | --- |
| บันทึกซ้ำ | เลือกอาหารที่เคยบันทึกจากหน้าบันทึกได้ในครั้งเดียว และเลิกทำได้ | `src/utils/quickPicks.js`, `src/screens/LogScreen.js` |
| แก้ไข | เปลี่ยนมื้อและปริมาณ ระบบปรับสารอาหารตามสัดส่วน รายการที่พิมพ์เองแก้ชื่อและพลังงานได้ | `src/components/EntryEditSheet.js`, `src/utils/entryEdit.js` |
| คัดลอกมื้อของวันก่อน | เพิ่มอาหารมื้อเดียวกันจากวันก่อนหน้าในหน้าหลัก เลิกทำได้ และลองเฉพาะรายการที่เหลือได้เมื่อบันทึกไม่ครบ | `src/utils/homeMeal.js`, `src/screens/HomeScreen.js` |
| บันทึกย้อนหลัง | เพิ่มอาหารในวันก่อนหน้าด้วยการค้นหา พิมพ์ หรือพูด ยังสแกนลงวันย้อนหลังไม่ได้ | `src/utils/logDate.js` |
| ลบ | ลบจากหน้าหลัก โดยปัดรายการหรือกดปุ่ม | `src/components/SwipeRow.js` |

**พิมพ์หรือพูดรายการอาหาร** (หน้าบันทึก)

```mermaid
sequenceDiagram
  actor U as ผู้ใช้
  participant App as แอป
  participant API as Express
  participant AI as Gemini
  participant DB as MongoDB
  opt พูดแทนพิมพ์ เมื่ออัดเสียงในแอป
    App->>API: POST /api/ai/transcribe (เสียงไม่เกิน 30 วินาที)
    API->>AI: ถอดเสียงเป็นข้อความ
    API-->>App: ข้อความให้ผู้ใช้ตรวจ
  end
  U->>App: ส่งข้อความ เช่น "เช้ากินข้าวมันไก่ 1 จาน"
  App->>API: POST /api/ai/parse-meal (text, today)
  API->>DB: แยกด้วยกฎ แล้วเทียบชื่อกับ foods
  opt กฎไม่มั่นใจ และอายุ 18 ปีขึ้นไป
    API->>AI: แยกชื่อ จำนวน มื้อ และวัน
    API->>DB: เทียบชื่อกับ foods
  end
  API-->>App: รายการอาหารและตัวเลือกจากฐานข้อมูล
  U->>App: ตรวจวัน มื้อ รายการ และปริมาณ แล้วยืนยัน
  App->>API: POST /api/logs/:userId
```

- แคลอรีมาจากฐานข้อมูลเสมอ AI ไม่ได้ให้ค่าแคลอรี (`server/mealParser.js`)
- ถ้า Gemini ล้มเหลว ระบบใช้คำตอบจากกฎแทน
- เบราว์เซอร์ที่มีระบบแปลงเสียงของตัวเองใช้ระบบนั้น นอกนั้นแอปอัดเสียงส่ง Gemini หลังผู้ใช้ยินยอม เซิร์ฟเวอร์ไม่เก็บเสียง (`src/utils/useSpeechInput.js`, `src/utils/useVoiceRecorder.js`)
- จำกัดการแยกข้อความ 10 ครั้งต่อนาทีและ 100 ครั้งต่อวัน และการถอดเสียง 6 ครั้งต่อนาทีและ 40 ครั้งต่อวันต่อผู้ใช้

### 4.4 น้ำหนักและส่วนสูง

หน้าหลักให้กรอกน้ำหนักและส่วนสูงทุก 7 วันตามปฏิทิน นับจาก `bodyCheckedOn` และให้กรอกทันทีถ้ายังไม่เคยมีวันที่นี้ ถ้าออฟไลน์หรือบันทึกไม่สำเร็จ ผู้ใช้ยังเข้าหน้าหลักได้ (`src/utils/bodyCheck.js`, `server/bodyCheck.js`)

```mermaid
sequenceDiagram
  actor U as ผู้ใช้
  participant App as แอป
  participant API as Express
  participant DB as MongoDB
  U->>App: กรอกน้ำหนัก (20–400 กก.) และส่วนสูง (50–250 ซม.)
  App->>App: คำนวณเป้าหมายใหม่
  App->>API: PUT /api/weights/:userId/:dateKey (weightKg, heightCm, profilePatch)
  API->>DB: อ่านอายุและเป้าหมายเดิม แล้วตรวจข้อมูล
  API->>DB: transaction: แก้ weightLogs และ profiles (รวม bodyCheckedOn)
  API-->>App: weight และ profile
  App-->>U: แสดงน้ำหนักและเป้าหมายใหม่
```

- ในฟอร์มทุก 7 วัน ถ้าตั้งเป้าลดน้ำหนักแต่ BMI ต่ำกว่า 18.5 หรืออายุต่ำกว่า 18 ปี แอปเปลี่ยนเป้าหมายเป็นรักษาน้ำหนักและแจ้งเหตุผล
- การชั่งน้ำหนักอย่างเดียวไม่ส่ง `heightCm` และไม่เริ่มนับ 7 วันใหม่
- เก็บน้ำหนักวันละหนึ่งค่า การบันทึกย้อนหลังไม่เปลี่ยนโปรไฟล์

### 4.5 ล้างข้อมูลทั้งหมด

```mermaid
sequenceDiagram
  actor U as ผู้ใช้
  participant App as แอป
  participant API as Express
  participant DB as MongoDB
  U->>App: ยืนยันล้างข้อมูลทั้งหมด
  App->>API: DELETE /api/users/:userId/data
  API->>DB: transaction: ลบ profiles, logs, weightLogs, user.foods, chatConversations
  API-->>App: สำเร็จ
  App->>App: ยกเลิกแจ้งเตือน ลบ cache และออกจากระบบ
```

ไม่ลบบัญชี `users`, รูปที่ยินยอมให้เก็บใน `scanImages`, ประวัติ `scanLogs` และเรื่องใน `tickets` (`clearDiary`, `server.js:1651`) ส่วนการลบบัญชีโดยแอดมินลบ `scanImages` ด้วย

### 4.6 ลืมรหัสผ่าน

รหัส 6 หลักส่งทางอีเมล ใช้ได้ 15 นาที กรอกผิดครบ 5 ครั้งรหัสถูกยกเลิก ระบบตอบเหมือนกันไม่ว่าอีเมลนั้นมีบัญชีหรือไม่

หลังตั้งรหัสใหม่ แอปเข้าสู่ระบบให้ทันที

### 4.7 อายุกับฟีเจอร์ AI

ข้อกำหนดของ Gemini API ไม่ให้ผู้อายุต่ำกว่า 18 ปีใช้ เซิร์ฟเวอร์ใช้อายุจากโปรไฟล์ที่บันทึกไว้ (`src/utils/aiAge.js`, `requireAiAge` ใน `server.js`)

| ฟีเจอร์ | ผู้ใช้อายุต่ำกว่า 18 ปี |
| --- | --- |
| สแกนอาหาร และถอดเสียง | ใช้ไม่ได้ (HTTP 403) ก่อนใช้โควตาหรือเก็บรูป |
| ค้นจากคำบรรยาย | ใช้ไม่ได้ (HTTP 403) |
| พิมพ์รายการอาหาร | ใช้ได้ แต่แยกข้อความด้วยกฎอย่างเดียว |
| แชต | ใช้ได้ คำสั่งถึง AI ห้ามแนะนำการลดน้ำหนักเมื่อถามพร้อมบันทึก และให้ถามอายุก่อนเมื่อถามแบบทั่วไป (ผู้ใช้ตอบเอง) |
| ค้นหา บันทึก และแนวโน้ม | ใช้ได้ |

บัญชีที่ไม่มีอายุในโปรไฟล์ถูกปฏิเสธเช่นกัน

### 4.8 แชตกับ AI

```mermaid
sequenceDiagram
  actor U as ผู้ใช้
  participant App as แอป
  participant API as Express
  participant DB as MongoDB
  participant AI as Cloudflare
  U->>App: ถามเรื่องอาหารของวันที่เลือก
  opt ยังไม่เคยอนุญาตผู้ให้บริการรายนี้
    U->>App: อนุญาตให้ AI อ่านบันทึก
    App->>API: PUT /api/chat/consent
    API->>DB: แก้ users.chatConsent
  end
  App->>API: POST /api/chat (messages, provider, day)
  API->>DB: ตรวจการยินยอม แล้วอ่าน profiles และ logs ของวันนั้น
  API->>AI: คำถามและสรุปอาหารของวัน
  API-->>App: คำตอบและตัวเลือกให้กด
  App->>API: PUT /api/chat/conversations/:id/turns/:turnId
  API->>DB: บันทึก chatConversations
```

- ข้อมูลที่ส่งให้ AI คือวันที่ อาหาร สารอาหาร และเป้าหมาย ไม่ส่งชื่อ อีเมล อายุ น้ำหนัก หรือรูป (`buildChatDay` ใน `server/chatDay.js`) แต่ข้อความที่ผู้ใช้พิมพ์เองถูกส่งไปตามนั้น
- การยินยอมแยกตามบัญชีและผู้ให้บริการ ถ้าไม่อนุญาต ยังดูสรุปและกราฟในแชตได้
- เซิร์ฟเวอร์รอ Cloudflare 15 วินาทีแล้วลองอีกครั้ง ถ้ายังไม่ตอบ แอปเสนอปุ่มให้ถาม Groq แทน (`docs/chat-providers.md`)
- ผู้ใช้เพิ่มอาหารจากแชตได้หลังยืนยัน น้ำหนักและแคลอรีมาจากฐานข้อมูล และเลิกทำได้ (`src/components/ChatAddFood.js`)
- เก็บไม่เกิน 50 บทสนทนา บทละ 100 รอบ ผู้ใช้ลบเองได้ และถูกลบเมื่อล้างข้อมูลหรือลบบัญชี
- จำกัด 30 ข้อความต่อชั่วโมงต่อผู้ใช้

## 5. รายการ API

มี 74 route ใน `server.js` สิทธิ์: **เปิด** = ไม่ต้องเข้าสู่ระบบ, **ผู้ใช้** = มี token, **ผู้ใช้ 18+** = มี token และอายุในโปรไฟล์ 18 ปีขึ้นไป, **เจ้าของ** = เจ้าของข้อมูลหรือแอดมิน, **แอดมิน** = token แอดมิน

| Method | Path | สิทธิ์ | หน้าที่ |
| --- | --- | --- | --- |
| GET | `/health` | เปิด | สถานะเซิร์ฟเวอร์ |
| GET | `/api/health` | เปิด | สถานะเซิร์ฟเวอร์ |
| GET | `/api/diagnostics` | เปิด | สถานะการเชื่อมต่อ |
| GET | `/api/seed-demo` | แอดมิน | สร้างข้อมูลตัวอย่าง |
| POST | `/api/seed-demo` | แอดมิน | สร้างข้อมูลตัวอย่าง |
| POST | `/api/auth/register` | เปิด | สมัคร |
| POST | `/api/auth/login` | เปิด | เข้าสู่ระบบ |
| POST | `/api/auth/forgot-password` | เปิด | ขอรหัสรีเซ็ต |
| POST | `/api/auth/reset-password` | เปิด | ตั้งรหัสผ่านใหม่ |
| POST | `/api/auth/oauth/:provider` | เปิด | ตรวจ token จาก Google/Apple |
| GET | `/api/auth/apple/start` | เปิด | เริ่มเข้าสู่ระบบ Apple |
| POST | `/api/auth/apple/callback` | เปิด | รับผลจาก Apple |
| POST | `/api/auth/apple/exchange` | เปิด | แลกตั๋วเป็น token |
| GET | `/api/profiles/:userId` | เจ้าของ | อ่านโปรไฟล์ |
| PUT | `/api/profiles/:userId` | เจ้าของ | บันทึกโปรไฟล์ |
| DELETE | `/api/profiles/:userId` | เจ้าของ | ลบโปรไฟล์ |
| GET | `/api/weights/:userId` | เจ้าของ | อ่านน้ำหนัก |
| PUT | `/api/weights/:userId/:dateKey` | เจ้าของ | บันทึกน้ำหนักรายวัน |
| DELETE | `/api/users/:userId/data` | เจ้าของ | ล้างข้อมูล |
| GET | `/api/logs/:userId` | เจ้าของ | อ่านบันทึกอาหาร |
| POST | `/api/logs/:userId` | เจ้าของ | เพิ่มรายการ |
| PATCH | `/api/logs/:userId/:logId` | เจ้าของ | แก้รายการ |
| DELETE | `/api/logs/:userId/:logId` | เจ้าของ | ลบรายการ |
| GET | `/api/foods/search` | เปิด | ค้นหาอาหาร รวมชื่อที่สะกดใกล้เคียง |
| GET | `/api/foods/focus` | เปิด | อาหารตามสารอาหารเด่น |
| POST | `/api/foods/describe` | ผู้ใช้ 18+ | ค้นอาหารจากคำบรรยาย |
| GET | `/api/foods/:foodId` | เปิด | รายละเอียดอาหาร |
| POST | `/api/nutrition/calculate` | เปิด | คำนวณโภชนาการ ไม่เกิน 50 รายการ |
| POST | `/api/ai/scan` | ผู้ใช้ 18+ | สแกนอาหาร (ประกาศผ่าน `SCAN_PATH`) |
| POST | `/api/ai/parse-meal` | ผู้ใช้ | แยกข้อความเป็นรายการอาหาร |
| POST | `/api/ai/transcribe` | ผู้ใช้ 18+ | ถอดเสียงเป็นข้อความ |
| POST | `/api/ai/scan/trial` | เปิด | ทดลองสแกน (ประกาศผ่าน `TRIAL_SCAN_PATH`) |
| GET | `/api/scan-images/:scanId` | ผู้ใช้ | ดูรูปของตนเอง |
| GET | `/api/announcements` | เปิด | ประกาศที่แสดงอยู่ |
| GET | `/api/chat/providers` | ผู้ใช้ | ผู้ให้บริการแชตและการยินยอม |
| PUT | `/api/chat/consent` | ผู้ใช้ | อนุญาตหรือยกเลิกให้ AI อ่านบันทึก |
| POST | `/api/chat` | ผู้ใช้ | ถาม AI |
| GET | `/api/chat/foods` | เปิด | จับคู่เมนูในแชตกับฐานข้อมูล |
| GET | `/api/chat/conversations` | ผู้ใช้ | รายการบทสนทนา |
| DELETE | `/api/chat/conversations` | ผู้ใช้ | ลบทุกบทสนทนา |
| GET | `/api/chat/conversations/:id` | ผู้ใช้ | เปิดบทสนทนา |
| DELETE | `/api/chat/conversations/:id` | ผู้ใช้ | ลบบทสนทนา |
| PUT | `/api/chat/conversations/:id/turns/:turnId` | ผู้ใช้ | บันทึกหนึ่งคำถามและคำตอบ |
| POST | `/api/tickets` และ `/tickets` | ผู้ใช้ | แจ้งปัญหา |
| GET | `/api/tickets` และ `/tickets` | ผู้ใช้ | ดูตั๋ว แอดมินเห็นทั้งหมด |
| PATCH | `/api/tickets/:id` และ `/tickets/:id` | แอดมิน | เปลี่ยนสถานะ |
| DELETE | `/api/tickets/:id` และ `/tickets/:id` | แอดมิน | ลบตั๋ว |
| POST | `/api/admin/login` | เปิด | เข้าสู่ระบบแอดมิน |
| GET | `/api/admin/overview` | แอดมิน | ภาพรวม |
| GET | `/api/admin/reports` | แอดมิน | รายงาน |
| GET | `/api/admin/export/user-foods.csv` | แอดมิน | ส่งออกบันทึกอาหาร |
| GET | `/api/admin/export/foods.json` | แอดมิน | ส่งออกฐานข้อมูลอาหาร |
| GET | `/api/admin/scan-logs` | แอดมิน | ประวัติสแกน |
| GET | `/api/admin/users` | แอดมิน | รายชื่อผู้ใช้ |
| POST | `/api/admin/users` | แอดมิน | เพิ่มผู้ใช้ |
| PATCH | `/api/admin/users/:userId` | แอดมิน | แก้ผู้ใช้ |
| DELETE | `/api/admin/users/:userId` | แอดมิน | ลบผู้ใช้ |
| GET | `/api/admin/users/:userId/logs` | แอดมิน | บันทึกอาหารของผู้ใช้ |
| GET | `/api/admin/foods` | แอดมิน | รายการอาหาร |
| POST | `/api/admin/foods` | แอดมิน | เพิ่มอาหาร |
| PATCH | `/api/admin/foods/:foodId` | แอดมิน | แก้ชื่อและสารอาหารของอาหาร ฟิลด์อื่นตอบ 400 |
| DELETE | `/api/admin/foods/:foodId` | แอดมิน | ลบอาหาร |
| GET | `/api/admin/announcements` | แอดมิน | ประกาศทั้งหมด |
| POST | `/api/admin/announcements` | แอดมิน | เพิ่มประกาศ |
| PUT | `/api/admin/announcements/:id` | แอดมิน | แก้ประกาศ |
| DELETE | `/api/admin/announcements/:id` | แอดมิน | ลบประกาศ |
| GET | `/api/admin/system-settings` | แอดมิน | อ่านโควตาและโหมดปิดปรับปรุง |
| PUT | `/api/admin/system-settings` | แอดมิน | แก้ค่าข้างต้น |
| GET | `/api/admin/ai-scan-config` | แอดมิน | อ่านโมเดลและ prompt |
| PUT | `/api/admin/ai-scan-config` | แอดมิน | แก้โมเดลและ prompt |

## 6. ความปลอดภัย

| เรื่อง | สิ่งที่โค้ดทำ |
| --- | --- |
| รหัสผ่าน | scrypt, salt 16 ไบต์, ผลลัพธ์ 64 ไบต์ |
| token | payload + ลายมือชื่อ HMAC-SHA256 ไม่ใช่ JWT มาตรฐาน |
| บัญชีที่ถูกลบหรือลดสิทธิ์ | ทุกคำขอที่ใช้ token ตรวจว่าบัญชียังอยู่ token ของบัญชีที่ถูกลบและแอดมินที่ถูกลดสิทธิ์จึงใช้ไม่ได้ทันที (`server.js:952`) |
| จำกัดความถี่ | เข้าสู่ระบบ 30 ครั้ง/15 นาทีต่อ IP และ 10 ครั้งต่อ IP+อีเมล สมัคร 5 ครั้ง/ชม. แอดมิน 5 ครั้ง/15 นาที แชต 30 ข้อความ/ชม. ค้นจากคำบรรยาย 20 ครั้ง/ชม. |
| CORS | เปิดทุกโดเมนเป็นค่าเริ่มต้น จำกัดได้ด้วย `CORS_ORIGINS` |
| การเปิดเซิร์ฟเวอร์จริง | เมื่อ `NODE_ENV=production` เซิร์ฟเวอร์ไม่เปิดถ้า `AUTH_SECRET` อ่อนหรือรหัสแอดมินเป็นค่าเริ่มต้น (`server/productionCheck.js`) |
| แชต | ส่งบันทึกอาหารให้ AI เฉพาะเมื่อผู้ใช้อนุญาต ประวัติแชตเก็บในฐานข้อมูลจนกว่าจะลบ |
| ขนาดคำขอ | ทั่วไป 1 MB, สแกน 10 MB, ทดลองสแกน 2 MB |
| รูปภาพ | ไม่เก็บ เว้นแต่ผู้ใช้เปิดสวิตช์ยินยอม รูปถูกส่งให้ Gemini และส่งให้ผู้ให้บริการรายอื่นเฉพาะเมื่อผู้ดูแลเซิร์ฟเวอร์เปิดใช้ |
