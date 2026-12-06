# FLASHÉ Photobooth — ระบบจองคิวถ่ายรูป

ระบบจองคิวสำหรับบูธ Photobooth งานรับปริญญา สาขาวิทยาศาสตร์ศึกษา มข.
แยกเป็นสองฝั่งชัดเจนโดยไม่มีระบบล็อกอิน:

- **ผู้ร่วมงาน** — สแกน QR, กรอกรหัสห้อง, กรอกชื่อ + ชั้นปี, ดูคิวและเวลารอ, รับแจ้งเตือน, กดยืนยันว่าจะไปที่บูธ
- **คนคุมคิว** — เปิดห้อง, ปริ้น QR, ดูลำดับ, เรียกคิว, ยืนยันรับคิว, ถ่ายเสร็จแล้วไปคิวถัดไป

ข้อมูลคิวอัปเดตเรียลไทม์ (SSE เมื่อรันบนเครื่อง/VPS, polling เมื่อรันบน Vercel)
และส่ง Web Push เมื่อถึงคิว (ต้องเปิดเว็บผ่าน HTTPS)

---

## Deploy บน Vercel + Supabase

โหมดนี้เหมาะกับงานที่ต้องการลิงก์ HTTPS ถาวรและไม่ต้องเปิดคอมไว้ที่บูธ
โดยใช้ **Vercel** เป็นหน้าเว็บ + API และ **Supabase** เก็บ state คิว

> Vercel ไม่มี persistent disk และไม่เหมาะกับ SSE connection ค้าง
> โหมดนี้จึงเก็บ state ใน Supabase และให้หน้าเว็บ polling ทุก 2.5–5 วินาที

### 1. สร้าง Supabase project

1. สมัคร/เข้า <https://supabase.com> แล้วสร้าง project ใหม่ (free tier พอสำหรับงานหนึ่งวัน)
2. ไปที่ **SQL Editor** → วางเนื้อหาจาก [`supabase/schema.sql`](supabase/schema.sql) → Run
   - ถ้าเคยรัน schema เวอร์ชันก่อนแล้ว ให้รันซ้ำเพื่อเพิ่มคอลัมน์ `lock_owner` / `lock_until` (ไม่ลบข้อมูลเดิม)
3. ไปที่ **Project Settings → API** เก็บค่า:
   - `Project URL`
   - `service_role` key (อยู่ใต้ Project API keys — **ห้ามใส่ฝั่ง browser**)

### 2. สร้าง VAPID keys สำหรับ push

```bash
npx web-push generate-vapid-keys
```

เก็บ `Public Key` และ `Private Key` ไว้

### 3. Import repo เข้า Vercel

1. เข้า <https://vercel.com/new> → Import `Krittheekachon/Q4Photobooth`
2. Framework Preset: **Other**
3. ใส่ Environment Variables:

| Key | Value |
|---|---|
| `SUPABASE_URL` | `https://xxxx.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key |
| `VAPID_PUBLIC_KEY` | public key จากขั้นตอนที่ 2 |
| `VAPID_PRIVATE_KEY` | private key จากขั้นตอนที่ 2 |
| `VAPID_SUBJECT` | `mailto:your-email@example.com` |
| `PUBLIC_URL` | `https://your-project.vercel.app` |

4. กด Deploy

หลัง deploy เปิด `https://your-project.vercel.app/host` → เปิดห้อง → เปิด QR → ทดสอบสแกนด้วยมือถือ

### หมายเหตุโหมด Vercel

- หน้าเว็บใช้ polling: คนคุมคิวทุก ~2.5 วินาที, ผู้ใช้ทุก ~5 วินาที
- ไม่มี SSE บน Vercel (ฟังก์ชันมีเวลาจำกัด)
- `SUPABASE_SERVICE_ROLE_KEY` ใช้เฉพาะฝั่ง server ไม่ถูกส่งไป browser
- ตาราง `app_state` ไม่มี policy สำหรับ anon — browser อ่านตรงไม่ได้
- ถ้าไม่ตั้ง `VAPID_*` ระบบจะปิดการแจ้งเตือนไว้ก่อน (ปุ่มแจ้งเตือนจะแสดงว่าไม่พร้อม) เพื่อไม่ให้ผู้ใช้เข้าใจผิด
- ถ้าไม่ตั้ง `PUBLIC_URL` QR จะใช้โดเมนจาก request ซึ่งอาจเป็น preview URL

---

## Capacity

- จำกัดคิวที่ยัง active ต่อห้องไว้ที่ **200 คิว** (`MAX_QUEUE` ใน `server.js`)
- โหมด Vercel ใช้ **lease lock** ใน Supabase ทำให้การจองที่เกิดพร้อมกันถูกจัดคิวเป็นลำดับ
  ไม่เขียนทับกัน และไม่ทำให้คิวหาย
- ทดสอบจำลอง **50 concurrent bookings** ที่ชั้น store แล้ว ทั้ง 50 รายการถูกบันทึกครบ
- Burst 50 คนอาจใช้เวลาหลายวินาทีกว่าคิวจะถูกบันทึกครบ เพราะเขียนทีละรายการ
  แต่ไม่พังและไม่ตกหล่น; Vercel function ตั้ง max duration 30 วินาที
- ถ้าต้องการเกิน 200 คิวต่อห้อง ให้เพิ่ม `MAX_QUEUE` และทดสอบ Supabase plan/rate limit ก่อนงาน

---

## เริ่มใช้งานใน 3 นาที (โหมด local)

```bash
npm install
npm start
```

เปิด:

- หน้าแรก: <http://localhost:3000>
- หน้าคุมคิว: <http://localhost:3000/host>

กด **เปิดห้องคิวใหม่** ตั้งชื่อห้อง แล้วกด **เปิดห้องคิว** — ระบบจะเด้งหน้าตั้ง PIN 4 หลักแบบล็อกมือถือให้ตั้งและยืนยัน

PIN นี้ใช้เข้าหน้าคุมคิวในแท็บ/เครื่องใหม่ — ต้องจำไว้ (ระบบเก็บเป็น hash ไม่สามารถดูย้อนหลังได้)

> ต้องใช้ Node.js 20 ขึ้นไป

บน Windows สามารถดับเบิลคลิก `start.bat` เพื่อติดตั้งและเปิดหน้าคุมคิวให้อัตโนมัติ

---

## ขั้นตอนการทำงาน

1. คนคุมคิวเปิดห้อง (ชื่อห้อง + PIN 4 หลัก)
2. กด **เปิด QR รับคิว** → เปิดโปสเตอร์ A4 → กด **พิมพ์โปสเตอร์**
3. ผู้ร่วมงานสแกน QR → กรอกรหัสห้องจากโปสเตอร์ → มี modal แนะนำการเปิดแจ้งเตือน → กรอกชื่อ → เลือกชั้นปี → กดจอง
4. ผู้ใช้เห็นเลขคิว ตำแหน่ง และเวลารอโดยประมาณ
5. คนคุมกด **เรียกคิวถัดไป** → ระบบส่งแจ้งเตือน
6. ผู้ใช้กด **ยืนยัน · กำลังไปที่บูธ** แล้วแจ้งชื่อที่บูธ
7. คนคุมกด **ยืนยันรับคิว** → ผู้ใช้เข้าบูธถ่ายรูป
8. คนคุมกด **ถ่ายเสร็จ · เรียกคิวถัดไป** → ระบบปิดคิวเดิมและเรียกคิวถัดไปให้ทันที
9. หลังผู้ใช้กดยืนยันว่าจะมาที่บูธ หน้าคิวจะมี QR ให้สแกนเพื่อเปิดโฟลเดอร์ Google Drive รับรูป

สถานะคิว: `รอเรียกคิว → ถึงคิวแล้ว → กำลังไปที่บูธ → กำลังถ่ายรูป → ถ่ายเสร็จ`

---

## การแจ้งเตือน (Web Push)

ระบบใช้ Web Push มาตรฐาน ไม่ต้องสมัครสมาชิก ไม่ต้องเก็บเบอร์โทรหรืออีเมล

### ต้องมีอะไร

- เปิดเว็บผ่าน **HTTPS** (หรือ `localhost` บนเครื่องที่รันเซิร์ฟเวอร์)
- ผู้ใช้กด **อนุญาตการแจ้งเตือน** ตอนจอง หรือกดเปิดในหน้าคิว
- หน้า `/join` (หลังสแกน QR) จะมี modal แนะนำวิธีเปิดแจ้งเตือนบน Android/iPhone ตั้งแต่แรก (ปิดได้)
- หน้าจองจะมี modal แจ้งเตือนอีกครั้งเฉพาะกรณีที่ยังไม่เคยเห็นคำแนะนำจากหน้า `/join`
- PWA `start_url` เป็น `/join` — ถ้าเพิ่มเว็บไปที่หน้าจอโฮม ไอคอนจะเปิดหน้ากรอกรหัสห้อง ไม่ใช่หน้าแรก
- ถ้าเคยติดตั้ง PWA ก่อนอัปเดตนี้ ให้ลบไอคอนเดิมแล้วเพิ่มใหม่ เพื่อให้ได้ start_url ใหม่
- โหมด local: คีย์ VAPID ถูกสร้างอัตโนมัติครั้งแรก เก็บไว้ที่ `data/vapid.json`
- โหมด Vercel: ต้องตั้ง `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` ใน Environment Variables

### ข้อจำกัดที่ต้องรู้ก่อนใช้จริง

| อุปกรณ์ | การแจ้งเตือน |
|---|---|
| Android + Chrome | ทำงานได้หลังอนุญาต |
| iPhone / iPad | ต้องใช้ iOS 16.4+ และ **เพิ่มเว็บไปที่หน้าจอโฮม** ก่อน เปิดแจ้งเตือนจากในแท็บ Safari ไม่ได้ |
| คอมพิวเตอร์ | ทำงานได้หลังอนุญาต |
| เปิดเว็บผ่าน HTTP บน LAN | แจ้งเตือนไม่ได้ (เบราว์เซอร์ไม่ถือว่าเป็น secure context) แต่ยังจองคิวและดูสถานะสดได้ |

ถ้าผู้ใช้ไม่เปิดแจ้งเตือน ระบบยังใช้งานได้ปกติ แต่จะไม่มีการเด้งเตือนเมื่อปิดหน้าเว็บ
แนะนำให้คนคุมคิวประกาศเลขคิวที่บูธเป็นหลัก

### เปิด HTTPS ฟรีด้วย Cloudflare Quick Tunnel (แนะนำสำหรับงานหนึ่งวัน)

รันเซิร์ฟเวอร์ในเครื่องที่บูธ:

```bash
npm start
```

เปิด terminal อีกหน้าต่าง แล้วรัน:

```bash
cloudflared tunnel --url http://localhost:3000
```

จะได้ URL `https://xxxx.trycloudflare.com` — เปิดหน้าคุมคิวผ่าน URL นี้
จากนั้น QR จะชี้ไปที่ HTTPS โดยอัตโนมัติ (ถ้าเปิดหน้าคุมคิวผ่าน `localhost` QR จะชี้ไปที่ localhost และมือถือจะสแกนไม่ได้)

> Quick Tunnel เป็น URL ชั่วคราว เปลี่ยนทุกครั้งที่เปิดใหม่ ให้เปิด tunnel ก่อนปริ้น QR
> ถ้าต้องการ URL คงที่ ใช้ Cloudflare Named Tunnel หรือโดเมนของตัวเอง

### ตั้งค่า PUBLIC_URL (ไม่บังคับ)

ถ้าเปิดเซิร์ฟเวอร์หลัง reverse proxy แล้ว QR ยังชี้ผิดที่ ให้ตั้งค่า:

```bash
PUBLIC_URL=https://your-domain.com
```

---

## Deploy ทางเลือกอื่น

1. **Vercel + Supabase** — ดูขั้นตอนด้านบน (แนะนำถ้าต้องมีลิงก์ถาวร)
2. **เครื่องที่บูธ + Cloudflare Tunnel** — ถูกที่สุด ข้อมูลอยู่ในเครื่อง ควบคุมได้
3. **VPS ขนาดเล็ก** — รัน `npm install --omit=dev` แล้ว `npm start` หลัง reverse proxy ที่มี HTTPS
4. **PaaS ที่มี persistent disk** — ใช้โหมด local และ mount volume

ข้อควรระวังของโหมด local: state อยู่ในไฟล์ `data/state.json` จึงควรรัน **1 instance เท่านั้น**
และควร mount volume ถ้าใช้ container/PaaS — ถ้าใช้ Vercel ให้ใช้โหมด Supabase ด้านบน

---

## โครงสร้างไฟล์

```text
server.js                  Express API + SSE/polling + Web Push + QR
api/index.js               Vercel serverless entry point
lib/local-store.js         JSON-file store สำหรับ local/VPS
lib/supabase-store.js      Supabase single-row store + compare-and-swap
supabase/schema.sql        SQL สำหรับสร้างตาราง app_state
vercel.json                Rewrites + function duration
start.bat                  เปิดแอปบน Windows แบบคลิกเดียว
public/
  index.html               SPA shell
  client.js                หน้าจอทั้งสองฝั่ง (vanilla JS)
  styles.css               ระบบดีไซน์ทั้งหมด
  sw.js                    Service Worker สำหรับ push
  manifest.webmanifest     PWA manifest
  icons/                   ไอคอน + OG image
test/flow.test.js          ทดสอบ API flow แบบ end-to-end (local)
test/serverless.test.js    ทดสอบ polling mode + Supabase CAS
tools/                     สคริปต์สร้างไอคอน/เดโม/ตรวจหน้าจอ
data/                      ข้อมูล runtime ของโหมด local (ไม่ควร commit)
```

### ข้อมูลที่เก็บ

- **โหมด local:** `data/state.json` เก็บชื่อห้อง, รายชื่อผู้จอง, ชั้นปี, สถานะคิว, เวลา, และ subscription สำหรับ push
- **โหมด Vercel:** เก็บใน Supabase table `app_state` (JSONB row เดียว, service role เท่านั้นที่เข้าถึงได้)

ไม่มีการเก็บรหัสผ่าน ไม่มี analytics ไม่มี third-party tracking

**สำรองข้อมูลก่อนเริ่มงาน (โหมด local):**

```bash
cp data/state.json data/state.backup.json
```

**โหมด Supabase:** ใช้ Database → Backups ของ Supabase หรือ export table `app_state` ก่อนงาน

---

## Environment variables

| ตัวแปร | ค่าเริ่มต้น | ใช้ทำอะไร |
|---|---|---|
| `PORT` | `3000` | พอร์ตเซิร์ฟเวอร์ (โหมด local) |
| `DATA_DIR` | `./data` | ที่เก็บ state + VAPID keys (โหมด local) |
| `PUBLIC_URL` | ใช้ origin จาก request | บังคับ URL ที่ใช้สร้าง QR |
| `SUPABASE_URL` | — | Project URL (โหมด Vercel) |
| `SUPABASE_SERVICE_ROLE_KEY` | — | service role key (โหมด Vercel, ห้ามเปิดเผย) |
| `VAPID_PUBLIC_KEY` | สร้างอัตโนมัติในโหมด local | คีย์ push |
| `VAPID_PRIVATE_KEY` | สร้างอัตโนมัติในโหมด local | คีย์ push |
| `VAPID_SUBJECT` | `mailto:photobooth@example.com` | subject ของ VAPID |
| `PHOTO_DRIVE_URL` | Google Drive ของงาน | ลิงก์โฟลเดอร์รูปที่แสดงเป็น QR หลังผู้ใช้กดยืนยันว่าจะมาที่บูธ |

ตัวอย่างโหมด local:

```bash
PORT=3000
PUBLIC_URL=https://your-domain.com
VAPID_SUBJECT=mailto:you@example.com
```

ตัวอย่างโหมด Vercel อยู่ใน `.env.example` และหัวข้อ Deploy ด้านบน

ถ้าเปลี่ยนหรือลบ VAPID keys/subscription เดิมจะใช้ไม่ได้ ต้องให้ผู้ใช้กดเปิดแจ้งเตือนใหม่

---

## ความปลอดภัยและการเข้าถึงห้องคุมคิว

- ไม่มี login สำหรับผู้ร่วมงาน
- การเข้าหน้าคุมคิวใช้ **PIN 4 หลัก** ที่ตั้งตอนเปิดห้อง + host key สุ่มที่เก็บใน `localStorage`
- PIN ถูกเก็บเป็น hash (scrypt) ไม่ได้เก็บเป็นข้อความธรรมดา
- ต้องใส่ PIN เมื่อเปิดแผงคุมคิวในแท็บ/เครื่องใหม่ แม้จะมี host key อยู่แล้ว
- ถ้าเครื่องที่บูธค้าง/เปลี่ยนเครื่อง ให้เปิด `/host` → **เข้าห้องคุมคิวที่มีอยู่** → กรอกรหัสห้อง + PIN
- ลิงก์ผู้ใช้ (`/r/CODE`) ใช้ได้โดยไม่ต้องมี PIN และไม่เห็นชื่อคนอื่น
- ผู้ใช้เห็นเฉพาะคิวของตัวเองผ่าน token ในลิงก์
- ถ้าเครื่อง/เบราว์เซอร์เดิมกรอกรหัสห้องเดิม ระบบจะเปิดคิวที่บันทึกไว้ในเครื่องนั้นให้ทันที (เก็บใน localStorage — ไม่ได้ซิงก์ข้ามเครื่อง)
- ถ้าล้างข้อมูลเว็บของเบราว์เซอร์คนคุมคิว จะเข้าห้องเดิมไม่ได้ (สร้างห้องใหม่ได้ แต่คิวเดิมจะอยู่บนเซิร์ฟเวอร์)
- อย่าแชร์หน้าจอหรือ URL ที่มี `?key=` ให้ผู้ร่วมงาน
- PIN 4 หลักเดาได้ง่าย ควรใช้เฉพาะในงานและไม่โพสต์ PIN ลงที่สาธารณะ
- โหมด Vercel: `SUPABASE_SERVICE_ROLE_KEY` อยู่เฉพาะ environment ของ Vercel function
  และ table `app_state` ไม่มี policy สำหรับ anon — browser ไม่สามารถอ่านข้อมูลคิวทั้งหมดโดยตรง

---

## การปริ้น QR

1. ในหน้าคุมคิวกด **เปิด QR รับคิว**
2. กด **พิมพ์โปสเตอร์**
3. ตั้งค่า printer เป็น A4, แนวตั้ง, เปิด **Background graphics**
4. สแกน QR ที่ปริ้นแล้วด้วยมือถือ 1 ครั้งก่อนติดตั้งที่บูธ

QR เป็นแบบ generic (เหมือน Kahoot) — เมื่อสแกนจะเข้าหน้าให้กรอกรหัสห้อง 5 ตัว
โดยรหัสห้องถูกพิมพ์ตัวใหญ่ไว้ข้าง QR บนโปสเตอร์

ถ้าต้องการลิงก์ตรงไปหน้าจองของห้องนั้น ใช้ `/r/CODE` ได้ (เช่น `/r/8DLWL`)

ถ้า QR ชี้ไปที่ `localhost` จะมีคำเตือนในหน้าคุมคิว — ให้เปิดเว็บผ่าน IP เครือข่ายหรือ HTTPS ก่อนพิมพ์

---

## ทดสอบ

```bash
npm test
```

ทดสอบ API flow: เปิดห้อง → จอง 3 คิว → เรียกคิว → ผู้ใช้กด coming → คนคุมรับคิว → ถ่ายเสร็จและเรียกคิวถัดไป → ยกเลิก → ปิดรับคิว → QR → persistence หลังรีสตาร์ท
พร้อมทดสอบ serverless polling mode และ Supabase compare-and-swap

ตรวจหน้าจอด้วย Chrome (ต้องมี Chrome ในเครื่อง):

```bash
npm run check
```

สคริปต์นี้จะจองคิวผ่านหน้าเว็บจริง ทดสอบ host flow และบันทึกภาพที่ `shots/`
ถ้าต้องการตรวจโหมด Vercel/polling ให้รัน preview แล้วชี้ `BASE_URL`:

```bash
node tools/serverless-preview.js
BASE_URL=http://localhost:3100 npm run check
```

---

## ปรับแต่งแบรนด์และข้อความ

- ชื่อ **FLASHÉ** เป็นชื่อตั้งต้น แก้ได้ใน `public/index.html`, `public/client.js`, `public/sw.js`
- ข้อความ event “งานรับปริญญา · สาขาวิทยาศาสตร์ศึกษา มข.” อยู่ใน `public/client.js` (โปสเตอร์) และ `public/index.html`
- สีและฟอนต์ทั้งหมดอยู่ใน `:root` ของ `public/styles.css`
- ฟอนต์โหลดจาก Google Fonts (Trirong, IBM Plex Sans Thai, Cormorant Garamond, Mali)
  ถ้างานไม่มีอินเทอร์เน็ต ควร self-host ฟอนต์หรือเปลี่ยนเป็น system font

---

## ข้อจำกัดที่ตั้งใจให้เรียบง่าย

- 1 ห้อง = 1 คิว (ไม่มีหลายบูธในห้องเดียว)
- ไม่มีระบบ login / ประวัติผู้ใช้ / export CSV
- ไม่มีอัปโหลดหรือแสดงรูปถ่าย
- เวลารอเป็นค่าประมาณจากค่าเฉลี่ยการถ่ายจริง (เริ่มต้น 4 นาที)
- Push ใช้ได้เฉพาะเบราว์เซอร์ที่รองรับและอนุญาตแล้ว
- ไม่มีระบบกันคนจองซ้ำด้วยชื่อเดียวกัน (ชื่อซ้ำได้ตามจริง)

---

## License

โค้ดนี้สร้างขึ้นสำหรับงานนี้โดยเฉพาะ ใช้และแก้ไขได้ตามต้องการ
