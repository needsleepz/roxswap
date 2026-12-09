import { t } from './i18n.js';

let active = null;

function mount() {
  let host = document.getElementById('dialogHost');
  if (!host) {
    host = document.createElement('div');
    host.id = 'dialogHost';
    document.body.append(host);
  }
  return host;
}

/**
 * เปิดกล่องโต้ตอบแบบ promise
 * @returns {Promise<string|boolean|null>}
 */
function open({ title, message, body, value = '', placeholder = '', options, danger = false, input = false }) {
  return new Promise((resolve) => {
    if (active) active.cancel();

    const restoreFocus = document.activeElement;

    const overlay = document.createElement('div');
    overlay.className = 'dlg-overlay';

    const box = document.createElement('div');
    box.className = 'dlg';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');

    const headingId = `dlg-title-${Math.random().toString(36).slice(2, 8)}`;
    box.setAttribute('aria-labelledby', headingId);

    const heading = document.createElement('h2');
    heading.className = 'dlg-title';
    heading.id = headingId;
    heading.textContent = title;
    box.append(heading);

    if (message) {
      const text = document.createElement('p');
      text.className = 'dlg-msg';
      text.textContent = message;
      box.append(text);
    }

    if (body) box.append(body);

    let field = null;
    if (input) {
      field = document.createElement('input');
      field.className = 'dlg-input';
      field.value = value;
      field.placeholder = placeholder;
      field.autocomplete = 'off';
      field.spellcheck = false;
      box.append(field);
    }

    const actions = document.createElement('div');
    actions.className = 'dlg-actions';
    box.append(actions);

    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      active = null;
      document.removeEventListener('keydown', onKey, true);
      overlay.classList.add('dlg-out');
      setTimeout(() => overlay.remove(), 140);
      if (restoreFocus && document.contains(restoreFocus)) restoreFocus.focus();
      resolve(result);
    };

    const list = options ?? [
      { value: null, label: t('cancel'), variant: 'ghost' },
      { value: true, label: t('delete'), variant: danger ? 'danger' : 'primary' },
    ];

    for (const option of list) {
      const button = document.createElement('button');
      button.className = `dlg-btn ${option.variant ?? 'ghost'}`;
      button.textContent = option.label;
      button.addEventListener('click', () => {
        if (field && option.value === '__ok__') finish(field.value);
        else finish(option.value);
      });
      actions.append(button);
    }

    const primary = actions.querySelector('.dlg-btn.primary, .dlg-btn.danger') ?? actions.lastElementChild;

    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        finish(null);
        return;
      }

      if (event.key === 'Tab') {
        const focusables = [...box.querySelectorAll('.dlg-btn, .dlg-input')].filter(
          (node) => !node.disabled,
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
        return;
      }

      if (event.key === 'Enter') {
        const tag = document.activeElement?.tagName;
        if (tag === 'TEXTAREA') return;
        event.preventDefault();
        event.stopPropagation();
        if (document.activeElement?.classList.contains('dlg-btn')) document.activeElement.click();
        else if (field) finish(field.value);
        else primary?.click();
      }
    };

    overlay.addEventListener('mousedown', (event) => {
      if (event.target === overlay) finish(null);
    });

    document.addEventListener('keydown', onKey, true);
    overlay.append(box);
    mount().append(overlay);
    requestAnimationFrame(() => overlay.classList.add('dlg-in'));

    active = { cancel: () => finish(null) };
    (field ?? primary)?.focus();
    if (field) field.select();
  });
}

export function confirmDialog({ title, message, confirmLabel, danger = false }) {
  return open({
    title,
    message,
    danger,
    options: [
      { value: false, label: t('cancel'), variant: 'ghost' },
      { value: true, label: confirmLabel ?? t('delete'), variant: danger ? 'danger' : 'primary' },
    ],
  }).then((result) => result === true);
}

export function promptDialog({ title, message, value = '', placeholder = '', confirmLabel }) {
  return open({
    title,
    message,
    value,
    placeholder,
    input: true,
    options: [
      { value: null, label: t('cancel'), variant: 'ghost' },
      { value: '__ok__', label: confirmLabel ?? t('add'), variant: 'primary' },
    ],
  });
}

/** เลือกหนึ่งในหลายทางเลือก; คืนค่า value ของตัวเลือกที่กด หรือ null */
export function choiceDialog({ title, message, options }) {
  return open({ title, message, options });
}

/** กล่องที่มีเนื้อหากำหนดเองได้ (ใช้ทำหน้าจัดการ) */
export function customDialog({ title, message, body, closeLabel }) {
  return open({
    title,
    message,
    body,
    options: [{ value: null, label: closeLabel ?? t('cancel'), variant: 'ghost' }],
  });
}
