import { init, t, apply, setLanguage, SUPPORTED } from './i18n.js';
import { confirmDialog } from './dialog.js';

const langSelect = document.getElementById('lang');
const sizeSelect = document.getElementById('size');
const heightSelect = document.getElementById('height');
const autoCheckEl = document.getElementById('autoCheck');
const clearBtn = document.getElementById('clearAll');
const versionEl = document.getElementById('version');
const notice = document.createElement('p');

notice.className = 'hint';
notice.hidden = true;

function flash(text) {
  notice.textContent = text;
  notice.hidden = false;
  setTimeout(() => {
    notice.hidden = true;
  }, 2600);
}

function send(type) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type }, (response) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: { text: chrome.runtime.lastError.message } });
        return;
      }
      resolve(response ?? { ok: false, error: { code: 'errUnknown' } });
    });
  });
}

function errText(error) {
  if (!error) return t('errUnknown');
  if (error.code) return t(error.code, ...(error.subs ?? []));
  return error.text || t('errUnknown');
}

async function boot() {
  await init();
  apply();
  document.title = t('settingsTitle');
  versionEl.textContent = chrome.runtime.getManifest().version;

  const stored = (await chrome.storage.local.get('lang')).lang;
  langSelect.value = stored && SUPPORTED.includes(stored) ? stored : 'auto';

  const size = (await chrome.storage.local.get('popupWidth')).popupWidth;
  sizeSelect.value = ['372', '500', '680'].includes(String(size)) ? String(size) : '680';

  autoCheckEl.checked = (await chrome.storage.local.get('autoCheck')).autoCheck !== false;

  const height = (await chrome.storage.local.get('popupHeight')).popupHeight;
  heightSelect.value = ['380', '480', '600'].includes(String(height)) ? String(height) : '600';
  document.querySelector('.card').after(notice);
}

langSelect.addEventListener('change', async () => {
  await setLanguage(langSelect.value);
  apply();
  document.title = t('settingsTitle');
});

clearBtn.addEventListener('click', async () => {
  const ok = await confirmDialog({
    title: t('dataClear'),
    message: t('confirmClear'),
    confirmLabel: t('delete'),
    danger: true,
  });
  if (!ok) return;
  const res = await send('clearAll');
  if (!res.ok) return flash(errText(res.error));
  flash(t('noticeCleared'));
});

sizeSelect.addEventListener('change', async () => {
  await chrome.storage.local.set({ popupWidth: Number(sizeSelect.value) });
  flash(t('sizeHint'));
});

autoCheckEl.addEventListener('change', async () => {
  await chrome.storage.local.set({ autoCheck: autoCheckEl.checked });
  flash(t('autoCheckHint'));
});

heightSelect.addEventListener('change', async () => {
  await chrome.storage.local.set({ popupHeight: Number(heightSelect.value) });
  flash(t('sizeHint'));
});

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local' || !changes.lang) return;
  await init();
  apply();
  document.title = t('settingsTitle');
});

boot();
