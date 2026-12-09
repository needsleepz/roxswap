# RoxSwap — Roblox Account Switcher for Chrome

**Switch between unlimited Roblox accounts in one click. No server, no sign-up, no telemetry — every cookie stays on your own device.**

[![License: MIT](https://img.shields.io/badge/license-MIT-7c3aed.svg)](LICENSE)
[![Platform: Chrome MV3](https://img.shields.io/badge/platform-Chrome%20MV3-2f6bff.svg)](#requirements)
[![Privacy: 100% local](https://img.shields.io/badge/privacy-100%25%20local-3ddc97.svg)](#privacy)
[![Languages: 5](https://img.shields.io/badge/languages-5-ff7ac8.svg)](#languages)
[![Free forever](https://img.shields.io/badge/price-free%20forever-ffc94a.svg)](#free-and-non-commercial)
[![Latest release](https://img.shields.io/github/v/release/needsleepz/roxswap?color=7c3aed)](https://github.com/needsleepz/roxswap/releases/latest)

![RoxSwap popup](docs/preview.png)

RoxSwap is an open-source alternative to hosted Roblox account switchers. It keeps a
local snapshot of each account's cookies, swaps them in and out of your browser, and
verifies who you actually are before saving anything. There is no backend to trust,
because there is no backend at all.

---

## Features

| | |
| --- | --- |
| **Unlimited accounts** | No cap, no "pro" tier, no account limit to unlock |
| **One-click switching** | Replaces the whole Roblox cookie set, then reloads your open Roblox tabs |
| **Real identity check** | Confirms the session against `users.roblox.com` instead of trusting a typed name |
| **Groups** | Organise accounts into named, colour-coded groups and filter by them |
| **Search & sort** | Search by name, `@username`, user ID or note; sort by recency, name, group or status |
| **Pins & notes** | Pin favourites to the top, keep a private note per account |
| **Bulk actions** | Select all in the current view, then move, copy, export or delete in one go |
| **Session health check** | Verifies saved cookies, marks dead ones as expired, restores your session afterwards. Runs automatically every 4 hours (can be turned off) |
| **Repair** | Re-login an expired account and save it back **without losing its group, note or pin** |
| **Remembers the view** | The group you had open is restored next time, and new accounts land in it |
| **Group manager** | The gear chip opens one list with rename/delete per group, highlighting the open one |
| **Backup & restore** | Export/import a JSON file you own |
| **Cookie paste** | Add one account from a `.ROBLOSECURITY` value, or paste many at once separated by newlines, spaces, `\|` or Roblox's own marker |
| **Copy all** | Copy every stored `.ROBLOSECURITY` in one go |
| **Keyboard first** | `/` to search, `1`–`9` to switch, arrow keys + `Enter` |
| **5 languages** | English, ไทย, 简体中文, Español, Português (Brasil) |
| **Popup size** | Compact, medium or large — pick it in settings |

## Privacy

RoxSwap is built so you can audit it in a few minutes.

- **No backend.** No project domain, no API key, no analytics, no ads.
- **No remote code.** Plain JS/CSS/HTML, nothing compiled or obfuscated, no CDN.
- **Local storage only.** `chrome.storage.local` (+ `unlimitedStorage`), never `storage.sync`.
- **Narrow permissions.** `cookies`, `storage`, `tabs` and host access to `*.roblox.com` only.
- **No content script.** Nothing is injected into Roblox pages.

The only network destinations are `users.roblox.com`, `thumbnails.roblox.com` and
`www.roblox.com` — all Roblox's own. Full details and a self-audit guide live in the
in-extension privacy page (`privacy.html`) and in [SECURITY.md](SECURITY.md).

## Requirements

- Chrome, Edge or Brave **116+** (Manifest V3)
- A normal browser profile — no developer account needed

## Install

**Fastest way:** grab the latest [release](https://github.com/needsleepz/roxswap/releases/latest) — download the `.zip`, extract it, then load it as unpacked below. A signed `.crx` is attached too.

### From source (unpacked)

1. Open `chrome://extensions`
2. Turn on **Developer mode**
3. Click **Load unpacked** and pick this folder
4. Pin the RoxSwap icon to the toolbar

## Usage

1. Log in to the Roblox account you want to store, then open the popup and press
   **+ Add current account** (or paste a `.ROBLOSECURITY` value).
2. Press **⇄** on any card to switch. RoxSwap clears the old cookies, writes the saved
   ones, verifies the session and reloads your Roblox tabs.
3. Double-click a name to rename it, double-click the `ID …` line to add a note.
4. Press **⚙** for language and local-data settings.

### Why the whole cookie set, not just `.ROBLOSECURITY`

Roblox ties a CSRF token and other session cookies to each login round. Swapping only
`.ROBLOSECURITY` leaves the page holding a stale token and drops you into an error
state. RoxSwap therefore snapshots and restores every `roblox.com` cookie.

## Languages

The UI ships in English, Thai, Simplified Chinese, Spanish and Brazilian Portuguese.
The language follows your browser by default and can be overridden in settings.
Adding a locale is one folder under `_locales/` — see [CONTRIBUTING.md](CONTRIBUTING.md).

![Settings](docs/settings.png)

## FAQ

**Is RoxSwap safe?**
The code is small, unminified and fully local. Read `background.js` — there are exactly
two `fetch` call sites and both point at Roblox. You can also watch the service worker's
Network tab while using it.

**Does it upload my cookies anywhere?**
No. Only if you press *Copy cookie* or *Back up* does data leave the browser, and only
to where you send it.

**Can I use it on several accounts at once?**
Cookies are per browser profile, so one profile shows one Roblox session at a time.
Use separate Chrome profiles if you need two sessions side by side.

**What happens if a cookie expires?**
The account is marked *expired* after a failed switch or health check. Log in again and
press *Add current account* to refresh it.

**Does it work in Firefox?**
Not yet — the code targets Manifest V3 `chrome.*` APIs. A WebExtension port is welcome.

**Does it touch Robux, trades or purchases?**
No. It only moves cookies; Roblox itself handles everything else.

## Limitations

- A saved cookie is as powerful as a password — treat your browser profile accordingly.
- Backup JSON files contain live cookies.
- Roblox can change cookies or endpoints at any time; compatibility is not guaranteed.
- The health check briefly switches accounts and restores your session at the end.

## Free and non-commercial

RoxSwap is free forever: no ads, no paid tier, no sponsored build, no account resale.
It is an unofficial fan project — **not affiliated with, endorsed by or sponsored by
Roblox Corporation**. Roblox and the Roblox logo are trademarks of Roblox Corporation.
See [NOTICE.md](NOTICE.md) for the full disclaimer.

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md)
and keep the no-backend, no-dependency rule intact.

## License

[MIT](LICENSE) © 2026 NeedSleep.Inc

---

## ภาษาไทย

**สลับบัญชี Roblox ได้ไม่จำกัด ในคลิกเดียว ไม่มีเซิร์ฟเวอร์ ไม่ต้องสมัคร ไม่มี telemetry — คุกกี้ทุกใบอยู่บนเครื่องคุณ**

RoxSwap เป็นทางเลือกโอเพนซอร์สสำหรับคนที่ไม่อยากฝากคุกกี้ไว้กับเว็บคนอื่น
เก็บ snapshot คุกกี้ของแต่ละบัญชีไว้ในเครื่อง สลับเข้าออกให้เอง และยืนยันตัวตนกับ Roblox จริงก่อนบันทึกทุกครั้ง

### ดาวน์โหลด

โหลดจาก [Releases](https://github.com/needsleepz/roxswap/releases/latest) — แตกไฟล์ `.zip` แล้วโหลดแบบ unpacked หรือลากไฟล์ `.crx` ลงใน `chrome://extensions`

### ติดตั้งจากซอร์ส

1. เปิด `chrome://extensions` → เปิด **Developer mode**
2. กด **Load unpacked** แล้วเลือกโฟลเดอร์นี้
3. ปักหมุดไอคอน RoxSwap

### ใช้งาน

- ล็อกอินบัญชีที่ต้องการ → เปิดป๊อปอัป → **+ เพิ่มบัญชีที่ใช้อยู่** (หรือวาง `.ROBLOSECURITY`)
- วางหลายบัญชีพร้อมกันได้โดยคั่นด้วยการขึ้นบรรทัดใหม่, ช่องว่าง, `|` หรือ marker ของ Roblox
- บัญชีที่หมดอายุจะมีปุ่ม **ซ่อม** — ล็อกอินใหม่แล้วกดบันทึก กลุ่ม/โน้ต/ปักหมุดยังอยู่
- ตรวจสุขภาพคุกกี้อัตโนมัติทุก 4 ชั่วโมง (ปิดได้ในหน้าตั้งค่า)
- ปุ่ม **คัดลอกทั้งหมด** คัดลอกทุกค่าในครั้งเดียว
- กด **⇄** เพื่อสลับ — ระบบล้างคุกกี้เดิม ใส่ชุดใหม่ ยืนยันตัวตน แล้วโหลดแท็บใหม่ให้
- ดับเบิลคลิกชื่อเพื่อเปลี่ยนชื่อ, ดับเบิลคลิกบรรทัด `ID …` เพื่อใส่โน้ต
- กด **⚙** เพื่อเปลี่ยนภาษา ปรับขนาดป็อปอัป และจัดการข้อมูลในเครื่อง

### ความเป็นส่วนตัว

เก็บเฉพาะคุกกี้ Roblox + ข้อมูลโปรไฟล์สาธารณะ ลง `chrome.storage.local`
ต่อเน็ตแค่ `users.roblox.com`, `thumbnails.roblox.com`, `www.roblox.com`
ไม่มี `<all_urls>` ไม่มี content script ไม่มีสิทธิ์ `scripting` — รายละเอียดเต็มอยู่ในหน้า `privacy.html` ในตัวส่วนขยาย

### ข้อจำกัด

คุกกี้ที่บันทึกไว้ใช้ล็อกอินได้เท่ารหัสผ่าน, ไฟล์สำรอง JSON มีคุกกี้อยู่ข้างใน,
และ Roblox เปลี่ยนคุกกี้/endpoint ได้ทุกเมื่อ

### สัญญาอนุญาต

[MIT](LICENSE) © 2026 NeedSleep.Inc — โปรเจ็คแฟนเมด ไม่เกี่ยวข้องกับ Roblox Corporation
