# Security & Privacy Policy

RoxSwap is designed so that you can verify it yourself instead of trusting a promise.

## Core contract

1. **No backend** — no project domain, no API key, no analytics, no telemetry.
2. **No remote code** — no CDN, no `eval` of foreign code, no `import()` from a URL.
3. **Data stays local** — `chrome.storage.local` only, never `storage.sync`.
4. **Minimal permissions** — `cookies`, `storage`, `tabs`, `unlimitedStorage`, host access to `*.roblox.com` only.
5. **No content script** — nothing is injected into Roblox pages.

## Every network destination

| Domain | Purpose |
| --- | --- |
| `users.roblox.com` | Check whether a session is still valid |
| `thumbnails.roblox.com` | Request the avatar image URL |
| `www.roblox.com` | Reload open tabs after a switch |

Avatar images themselves are loaded from Roblox's CDN (`*.rbxcdn.com`) through a plain
`<img>` tag, which needs no extra permission.

## How to verify

- Read `background.js` — there are exactly two `fetch` call sites and both target Roblox.
- Open `chrome://extensions` → RoxSwap → *Service worker* to read the code that is running.
- Open DevTools → Network and confirm nothing leaves the table above.

## What counts as a secret

A `.ROBLOSECURITY` cookie logs in as well as a password:

- A JSON backup contains live cookies — treat it like a password file.
- Anyone with access to your Chrome profile gets every saved account.

## Reporting a vulnerability

Open an issue in the repository with the version and reproduction steps. Please do not
paste a full `.ROBLOSECURITY` value into a public issue.

---

## ภาษาไทย

RoxSwap ออกแบบให้ตรวจสอบได้ด้วยตาตัวเอง ไม่ต้องเชื่อคำสัญญา

- ไม่มี backend ไม่มี API key ไม่มี analytics ไม่มี telemetry
- ไม่มี remote code ไม่มี CDN ไม่มี `eval` จากภายนอก
- ข้อมูลอยู่ใน `chrome.storage.local` เท่านั้น ไม่ใช้ `storage.sync`
- สิทธิ์แคบสุด: `cookies`, `storage`, `tabs`, `unlimitedStorage` + host เฉพาะ `*.roblox.com`
- ไม่มี content script ฉีดลงหน้าเว็บ

ปลายทางเครือข่ายมี 3 โดเมนเท่านั้น (`users.roblox.com`, `thumbnails.roblox.com`, `www.roblox.com`)
รูปโปรไฟล์โหลดจาก CDN ของ Roblox ผ่าน `<img>` ซึ่งไม่ต้องใช้สิทธิ์เพิ่ม

คุกกี้ `.ROBLOSECURITY` ล็อกอินได้เท่ารหัสผ่าน — ไฟล์สำรอง JSON มีคุกกี้อยู่ข้างใน และใครเข้าถึงโปรไฟล์ Chrome ได้ก็เข้าบัญชีได้ทั้งหมด

แจ้งช่องโหว่ผ่าน issue พร้อมระบุเวอร์ชันและขั้นตอนทำซ้ำ (อย่าวางค่า `.ROBLOSECURITY` เต็ม ๆ ใน issue สาธารณะ)
