# คู่มือติดตั้งและเชื่อมต่อระบบประกวดร้องเพลง

## 1. โครงสร้างไฟล์ในโปรเจกต์

- `apps-script/Code.gs` — โค้ด Google Apps Script สำหรับจัดการฐานข้อมูล Google Sheets และให้บริการ API
- `types.ts` — โครงสร้างข้อมูล TypeScript ร่วมกันระหว่างหน้าจอแสดงผลและหน้า Admin/กรรมการ
- `api.ts` — ตัวเชื่อมต่อ Apps Script Web App (`getDisplayData`, `login`, `saveScore`, `updateContestantStatus`, `updateSettings`, ฯลฯ)
- `AdminPanel.tsx` + `AdminPanel.css` — หน้าจัดการสำหรับ **Admin** และหน้าให้คะแนนสำหรับ **กรรมการ (Judge)**
- `SingingLiveDisplay.tsx` + `SingingLiveDisplay.css` — หน้าจอแสดงผลสด (`/singing-live`) ที่ดึงข้อมูลอัตโนมัติทุก 4 วินาที

## 2. ขั้นตอนตั้งค่า Google Sheets และ Apps Script

1. สร้าง Google Sheets ใหม่
2. เปิดเมนู **Extensions (ส่วนขยาย) → Apps Script**
3. คัดลอกโค้ดทั้งหมดจาก `apps-script/Code.gs` ไปวางแทนที่ `Code.gs` เดิม แล้วกดบันทึก (`Ctrl+S` / `Cmd+S`)
4. เลือกฟังก์ชัน **`setupSheets`** ที่แถบด้านบน แล้วกด **Run (เรียกใช้)** เพื่อสร้างแท็บทั้ง 6 แท็บอัตโนมัติ:
   - `Contestants` — รายชื่อผู้เข้าแข่งขัน (แยกรอบ `round`, ลำดับ `order`, สถานะ `waiting` / `live` / `done`)
   - `Judges` — รายชื่อกรรมการ พร้อม `pin` และสถานะ `active` (เพิ่ม/ลดจำนวนกรรมการได้ตลอดเวลา)
   - `Criteria` — เกณฑ์คะแนนย่อย (ค่าเริ่มต้น: น้ำเสียงและเทคนิค 40 / จังหวะและทำนอง 30 / อารมณ์และการสื่อสาร 30)
   - `Scores` — คะแนนรายเกณฑ์ย่อยและคะแนนรวม ต่อกรรมการต่อผู้เข้าแข่งขันต่อรอบ
   - `Settings` — ชื่องาน (`showName`), ชื่อรอง (`showSubtitle`), รุ่น/ปี (`edition`), รอบปัจจุบัน (`currentRound`), ข้อความแถบวิ่ง (`tickerText`), `adminPin`, และโหมดแสดงผล (`displayMode`)
   - `Results` — ผลคะแนนรวม, ค่าเฉลี่ย, จำนวนกรรมการที่ให้คะแนน, และอันดับที่คำนวณอัตโนมัติ
5. กด **Deploy (ทำให้ใช้งานได้) → New deployment**:
   - Type: **Web app**
   - Execute as: **Me (ฉัน)**
   - Who has access: **Anyone (ทุกคน)**
   - กด Deploy แล้วคัดลอก **Web app URL** (`https://script.google.com/macros/s/.../exec`) มาใช้งาน

> **หมายเหตุเมื่ออัปเดตโค้ดใน `Code.gs` ภายหลัง:** ให้กด **Deploy → Manage deployments → กดไอคอนรูปดินสอ (Edit) → เลือก Version: New version → กด Deploy** เพื่อให้ URL เดิมใช้งานโค้ดล่าสุด

## 3. การเชื่อมต่อหน้าเว็บ

### วิธีที่ 1: ระบุผ่าน URL Query Parameter หรือตั้งค่าในหน้า Admin
- เปิดหน้า `AdminPanel` แล้ววาง Web App URL ในช่อง **Apps Script Web App URL** กดบันทึก (ระบบจะจำไว้ใน `localStorage`)
- เปิดหน้าจอแสดงผล `SingingLiveDisplay` พร้อมแนบ `?api=https://script.google.com/macros/s/.../exec` หรือตั้งค่าผ่าน Environment Variable `VITE_APPS_SCRIPT_URL`

### วิธีที่ 2: ส่งผ่าน Props ใน React Router
```tsx
<SingingLiveDisplay apiUrl="https://script.google.com/macros/s/.../exec" pollIntervalMs={4000} />
<AdminPanel initialApiUrl="https://script.google.com/macros/s/.../exec" />
```

## 4. การตั้งค่าชื่องาน รอบการแข่งขัน และกติกา

1. **เปลี่ยนชื่องานและข้อความบนจอ**:
   - เข้าหน้า `AdminPanel` ด้วยสิทธิ์ Admin → ไปที่แท็บ **ควบคุมจอ & ตั้งค่า**
   - แก้ไข **ชื่องาน / ชื่อรายการ**, **ชื่อรอง / สโลแกน**, **ปี / ครั้งที่ / รุ่น**, **ชื่อรอบที่แสดงบนจอ**, และ **ข้อความแถบวิ่งด้านล่าง** แล้วกด **บันทึกชื่องานและข้อความ**
   - หน้าจอแสดงผล (`/singing-live`) จะอัปเดตชื่องานใหม่ให้อัตโนมัติภายใน 4 วินาที
2. **จัดการกรรมการและเกณฑ์คะแนน**:
   - เพิ่ม/ลด/ปิดใช้งานกรรมการได้ที่แท็บ **ผู้เข้าแข่งขัน & กรรมการ** ในหน้า Admin (หรือแก้ไขโดยตรงที่แท็บ `Judges` ใน Google Sheets)
   - ปรับเกณฑ์คะแนนย่อยและคะแนนเต็มได้ที่แท็บ `Criteria` ใน Google Sheets
3. **การแสดงผลคะแนนบนจอ**:
   - ค่าเริ่มต้นเป็นโหมด **อัตโนมัติ (`auto`)**: คะแนนจะถูกซ่อนระหว่างรอกรรมการ และจะเปิดเผยบนจอทันทีเมื่อกรรมการที่เปิดใช้งาน (`active = true`) ให้คะแนนครบทุกท่าน
   - Admin สามารถสลับเป็น **บังคับแสดงคะแนน** หรือ **ซ่อนคะแนนชั่วคราว** ได้ตลอดเวลาจากแท็บ **ควบคุมจอ & ตั้งค่า**

## 5. รหัส PIN เริ่มต้น (ควรเปลี่ยนก่อนวันงาน)

- **Admin PIN**: `9999` (แก้ไขได้ที่แท็บ `Settings` คีย์ `adminPin`)
- **กรรมการตัวอย่าง**:
  - `J001` (ครูปุ้ม) — PIN: `1111`
  - `J002` (พี่หนึ่ง) — PIN: `2222`
  - `J003` (คุณแอน) — PIN: `3333`
