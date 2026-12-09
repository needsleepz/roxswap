# Contributing to RoxSwap

Thanks for helping. Two rules matter more than anything else:

1. **No backend.** Nothing may call a domain that is not Roblox.
2. **No dependencies.** No bundler, no framework, no npm package, no build step.

If a change needs either, discuss it in an issue first.

## Getting started

```bash
git clone https://github.com/needsleepz/roxswap.git
cd roxswap
```

Load the folder as an unpacked extension (`chrome://extensions` → Developer mode →
Load unpacked). There is no build step; reload the extension after editing.

## Code layout

| File | Role |
| --- | --- |
| `background.js` | Service worker: cookie snapshot/restore, identity check, accounts, groups, backup |
| `popup.html/css/js` | Account list UI |
| `dialog.js` / `dialog.css` | Promise-based modal dialogs (no `alert`/`confirm`/`prompt`) |
| `i18n.js` | Locale loader and `t()` helper |
| `settings.html/js` | Language and local-data settings |
| `privacy.html` | Transparency page |
| `_locales/<code>/messages.json` | Translations |

## Style

- UI strings go through `t('key')` — never hardcode user-visible text.
- Use `confirmDialog`, `promptDialog` or `choiceDialog` instead of native dialogs.
- Errors thrown in the service worker use `fail('errKey', ...subs)` so the popup can translate them.
- Thai is the author's language; English is the source of truth for keys.

## Adding a language

1. Copy `_locales/en/messages.json` to `_locales/<code>/messages.json`
   (use Chrome locale codes such as `de`, `ja`, `pt_PT`).
2. Translate every `message`. Keep `$1`, `$2` placeholders intact.
3. Add the code to `SUPPORTED` in `i18n.js` and to the `<select>` in `settings.html`.
4. Add the language to the README list.

Missing keys fall back to English, so a partial translation still works.

## Pull requests

- One topic per PR.
- Describe what you tested and in which browser.
- Screenshots help for UI changes.
- Do not reformat unrelated files.

## Reporting bugs

Include the browser version, the extension version, and the steps to reproduce.
Never paste a full `.ROBLOSECURITY` value in a public issue — it is a live credential.
