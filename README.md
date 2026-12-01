# Klaipat Clinic Website V2.0

เว็บไซต์คลินิกเวชกรรมใกล้แพทย์ — HTML + CSS + JavaScript ล้วน ไม่มี backend ไม่มีค่าใช้จ่ายรายเดือน (นอกจากโดเมน)

## โครงสร้างไฟล์

```
klaipat-v2/
├── index.html        ← โครงหน้าเว็บ (แก้น้อยมาก)
├── css/style.css     ← หน้าตา สี ฟอนต์
├── js/data.js        ← ★ ข้อมูลทั้งหมด: ตารางแพทย์ แพทย์ สาขา บริการ FAQ โซเชียล
├── js/app.js         ← ระบบแสดงผล (ไม่ต้องแก้)
├── logo.png          ← ★ ต้องคัดลอกจากเว็บเดิมมาวาง
├── team.jpg          ← ★ ต้องคัดลอกจากเว็บเดิมมาวาง
├── images/           ← (สร้างเอง) ภาพแพทย์รายบุคคล ภาพหน้าคลินิก
├── robots.txt, sitemap.xml
└── docs/             ← Change log, checklist, ไฟล์ต้นฉบับ V1
```

## งานประจำ: แก้ข้อมูลที่ไฟล์เดียว `js/data.js`

| อยากทำอะไร | แก้ตรงไหนใน data.js |
|---|---|
| เปลี่ยนแพทย์ประจำวัน | `schedule` → สาขา → วัน → `doctor` |
| ปิดวันหยุดพิเศษ / เปลี่ยนแพทย์เฉพาะวัน | เพิ่มบรรทัดใน `overrides` (มีตัวอย่างในไฟล์) |
| เพิ่มภาพแพทย์ | วางภาพใน `images/` แล้วใส่ชื่อไฟล์ที่ `photo` |
| ยืนยันข้อมูลแล้ว | เปลี่ยน `verified: false` → `true` |
| เปิดเว็บจริง | `site.mode: "draft"` → `"production"` |

แก้ครั้งเดียว ทุกส่วนอัปเดตพร้อมกัน: ตาราง "วันนี้พบหมอท่านไหน", การ์ดแพทย์, ตารางสาขา, FAQ เวลาเปิด และ Structured Data สำหรับ Google

**ข้อควรระวัง:** แก้เฉพาะข้อความในเครื่องหมาย `"..."` อย่าลบ `,` `{` `}` — ถ้าเว็บว่างเปล่าหลังแก้ มักเกิดจากลืมจุลภาค
ทดสอบ: เปิด `index.html` ในเบราว์เซอร์คอมพิวเตอร์ก่อนอัปโหลด (โหมด draft จะเตือนถ้าตารางแพทย์ซ้อนเวลา)

## Deploy บน Vercel (ฟรี) — ทีละขั้นตอน

1. วาง `logo.png` และ `team.jpg` จากเว็บเดิมไว้ในโฟลเดอร์ `klaipat-v2/`
2. สมัคร/เข้าสู่ระบบ https://vercel.com (ใช้บัญชี GitHub หรือ Google ได้)
3. **วิธีง่ายสุด (ไม่ต้องใช้ GitHub):** ติดตั้ง Node.js แล้วเปิด Terminal ในโฟลเดอร์ `klaipat-v2` พิมพ์
   ```
   npx vercel
   ```
   ตอบคำถาม (ชื่อโปรเจกต์ใหม่ เช่น `klaipat-v2`) → ได้ลิงก์ Preview `https://klaipat-v2-xxxx.vercel.app`
4. **วิธีแนะนำระยะยาว:** อัปโหลดโฟลเดอร์ขึ้น GitHub repository ใหม่ → ใน Vercel กด *Add New → Project* → เลือก repo → Framework: **Other** → Deploy
   ทุกครั้งที่แก้ `data.js` บน GitHub (แก้ผ่านเว็บ github.com ได้) Vercel จะอัปเดตเว็บเองใน ~1 นาที
5. ตรวจลิงก์ Preview ให้ครบตาม `docs/HANDOVER.md` → Pre-launch Checklist
6. **ห้าม Deploy ทับเว็บ Production เดิม** จนกว่าจะได้รับอนุมัติ — สร้างเป็นโปรเจกต์ใหม่แยกเสมอ
7. วันเปิดใช้จริง: เปลี่ยน `mode: "production"`, ใส่ `site.url`, แก้โดเมนใน `sitemap.xml` / `robots.txt` / `og:image` → ใน Vercel: *Settings → Domains* เพิ่มโดเมนคลินิก แล้วตั้ง DNS ตามที่ Vercel แจ้ง
8. ส่ง `sitemap.xml` ใน Google Search Console และอัปเดตลิงก์เว็บใน Google Business Profile ทั้ง 2 สาขา

## ระบบวัดผล (GA4 / GTM)

ปุ่มทุกปุ่มส่ง event ไว้แล้ว: `line_click`, `phone_click`, `map_click`, `appointment_cta_click`, `doctor_profile_view`, `service_detail_view`, `schedule_interaction`, `social_click`
เมื่อพร้อม ใส่ GTM ID ที่ `analytics.gtmId` — เว็บจะแสดงแถบขอความยินยอมคุกกี้ก่อนเริ่มเก็บข้อมูล (PDPA)
ระบบส่งได้เฉพาะ: ตำแหน่งปุ่ม, สาขา, แพทย์, รหัสบริการ — **ไม่ส่งอาการ โรค หรือข้อมูลระบุตัวบุคคล** และบริการสุขภาพเพศส่งเป็น `restricted`
