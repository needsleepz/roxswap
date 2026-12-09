/**
 * i18n — โหลดข้อความจาก _locales/<lang>/messages.json
 *
 * ใช้ fetch เองแทน chrome.i18n.getMessage เพื่อให้ผู้ใช้สลับภาษาเองได้
 * (chrome.i18n ตรึงตามภาษาของเบราว์เซอร์เท่านั้น)
 */

export const SUPPORTED = ['en', 'th', 'zh_CN', 'es', 'pt_BR'];
const FALLBACK = 'en';
const LANG_KEY = 'lang';

let active = FALLBACK;
let table = {};
let fallbackTable = {};

function normalize(code) {
  if (!code) return '';
  const raw = String(code).replace('-', '_');
  if (SUPPORTED.includes(raw)) return raw;
  const base = raw.split('_')[0];
  const match = SUPPORTED.find((item) => item === base || item.startsWith(`${base}_`));
  return match || '';
}

async function loadTable(code) {
  try {
    const response = await fetch(chrome.runtime.getURL(`_locales/${code}/messages.json`));
    if (!response.ok) return {};
    const json = await response.json();
    const out = {};
    for (const [key, value] of Object.entries(json)) {
      if (value && typeof value.message === 'string') out[key] = value.message;
    }
    return out;
  } catch {
    return {};
  }
}

/** ภาษาที่จะใช้จริง: ค่าที่ผู้ใช้เลือก > ภาษาของเบราว์เซอร์ > en */
export async function resolveLanguage() {
  const stored = (await chrome.storage.local.get(LANG_KEY))[LANG_KEY];
  if (stored && stored !== 'auto') {
    const forced = normalize(stored);
    if (forced) return forced;
  }
  return normalize(chrome.i18n?.getUILanguage?.()) || FALLBACK;
}

export async function init() {
  active = await resolveLanguage();
  fallbackTable = active === FALLBACK ? {} : await loadTable(FALLBACK);
  table = await loadTable(active);
  return active;
}

export function getLanguage() {
  return active;
}

/** แปลข้อความ; $1, $2, ... ถูกแทนด้วย subs ตามลำดับ (แทนรอบเดียว) */
export function t(key, ...subs) {
  const raw = table[key] ?? fallbackTable[key] ?? key;
  if (!subs.length) return raw;
  return raw.replace(/\$(\d)/g, (match, index) => {
    const value = subs[Number(index) - 1];
    return value === undefined ? match : String(value);
  });
}

/** เติมข้อความลง element ที่มี data-i18n / data-i18n-title / data-i18n-placeholder */
export function apply(root = document) {
  for (const node of root.querySelectorAll('[data-i18n]')) {
    node.textContent = t(node.dataset.i18n);
  }
  for (const node of root.querySelectorAll('[data-i18n-title]')) {
    node.title = t(node.dataset.i18nTitle);
  }
  for (const node of root.querySelectorAll('[data-i18n-placeholder]')) {
    node.placeholder = t(node.dataset.i18nPlaceholder);
  }
  for (const node of root.querySelectorAll('[data-i18n-aria]')) {
    node.setAttribute('aria-label', t(node.dataset.i18nAria));
  }
  if (root === document) {
    document.documentElement.lang = active.replace('_', '-');
  }
}

export async function setLanguage(code) {
  if (code === 'auto') {
    await chrome.storage.local.remove(LANG_KEY);
  } else {
    await chrome.storage.local.set({ [LANG_KEY]: code });
  }
  await init();
}
