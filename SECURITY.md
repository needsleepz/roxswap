# Security & Privacy Policy

Box Swap ถูกออกแบบให้ตรวจสอบได้ด้วยตาตัวเอง

## สัญญาหลัก

1. **ไม่มี backend** — ไม่มีโดเมนของโปรเจ็ค ไม่มี API key ไม่มี analytics ไม่มี telemetry
2. **ไม่มี remote code** — ไม่มี CDN, ไม่มี `eval` ของโค้ดจากภายนอก, ไม่มี `import()` จาก URL
3. **ข้อมูลอยู่ในเครื่อง** — ใช้ `chrome.storage.local` เท่านั้น ไม่ใช้ `storage.sync`
4. **สิทธิ์แคบสุด** — `cookies`, `storage`, `tabs`, `unlimitedStorage` + host เฉพาะ `*.roblox.com`
5. **ไม่มี content script** — ไม่ฉีดโค้ดลงหน้าเว็บ Roblox

## ปลายทางเครือข่ายทั้งหมด

| โดเมน | วัตถุประสงค์ |
| --- | --- |
| `users.roblox.com` | ยืนยันตัวตนว่าเซสชันยังใช้ได้ |
| `thumbnails.roblox.com` | ขอ URL รูปโปรไฟล์ |
| `www.roblox.com` | โหลดแท็บที่เปิดอยู่ใหม่หลังสลับบัญชี |

รูปโปรไฟล์ที่ได้จะถูกโหลดจาก CDN ของ Roblox (`*.rbxcdn.com`) โดยตรงผ่าน `<img>` ซึ่งไม่ต้องใช้สิทธิ์เพิ่ม

## วิธีตรวจสอบ

- อ่าน `background.js` — มี `fetch` ทั้งหมด 2 จุด และชี้ไปที่ Roblox เท่านั้น
- เปิด `chrome://extensions` → Box Swap → *Service worker* เพื่อดูโค้ดที่รันจริง
- เปิด DevTools → Network แล้วดูว่าไม่มีคำขอออกนอกตารางด้านบน

## สิ่งที่ถือว่าเป็นความลับ

คุกกี้ `.ROBLOSECURITY` ล็อกอินได้เท่ารหัสผ่าน:

- ไฟล์สำรอง JSON มีคุกกี้อยู่ข้างใน → เก็บเหมือนไฟล์รหัสผ่าน
- ใครเข้าถึงโปรไฟล์ Chrome ของเครื่องได้ ก็เข้าบัญชี Roblox ทั้งหมดได้

## แจ้งช่องโหว่

เปิด issue ใน repository พร้อมระบุเวอร์ชันและขั้นตอนทำซ้ำ
