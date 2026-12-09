import { init, t, apply } from './i18n.js';
import { confirmDialog, promptDialog, choiceDialog, customDialog } from './dialog.js';

const listEl = document.getElementById('list');
const emptyEl = document.getElementById('empty');
const countEl = document.getElementById('count');
const noticeEl = document.getElementById('notice');
const template = document.getElementById('cardTemplate');
const cookieInput = document.getElementById('cookieInput');
const addCurrentBtn = document.getElementById('addCurrent');
const addCookieBtn = document.getElementById('addCookie');
const refreshBtn = document.getElementById('refresh');
const settingsBtn = document.getElementById('settings');
const selectModeBtn = document.getElementById('selectMode');
const searchEl = document.getElementById('search');
const sortEl = document.getElementById('sort');
const chipsEl = document.getElementById('chips');
const progressEl = document.getElementById('progress');
const progressFill = progressEl.querySelector('.progress-fill');
const progressText = progressEl.querySelector('.progress-text');
const bulkBar = document.getElementById('bulkBar');
const bulkCount = document.getElementById('bulkCount');
const bulkGroup = document.getElementById('bulkGroup');
const bulkDelete = document.getElementById('bulkDelete');
const bulkClear = document.getElementById('bulkClear');
const checkAllBtn = document.getElementById('checkAll');
const copyAllBtn = document.getElementById('copyAll');
const exportBtn = document.getElementById('exportBtn');
const importBtn = document.getElementById('importBtn');
const importFile = document.getElementById('importFile');
const footEl = document.getElementById('foot');
const repairBar = document.getElementById('repairBar');
const repairName = document.getElementById('repairName');
const repairSave = document.getElementById('repairSave');
const repairCancel = document.getElementById('repairCancel');
const bulkAll = document.getElementById('bulkAll');
const bulkCopy = document.getElementById('bulkCopy');
const bulkExport = document.getElementById('bulkExport');

const state = {
  accounts: [],
  groups: [],
  activeId: null,
  liveId: null,
  filter: 'all',
  query: '',
  sort: 'recent',
  selecting: false,
  selected: new Set(),
  busy: false,
  detected: false,
  visible: [],
  repairingId: null,
};

let noticeTimer = 0;

/* --------------------------------- helpers -------------------------------- */

function send(type, payload = {}) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type, ...payload }, (response) => {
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
  if (typeof error === 'string') return error;
  if (error.code) return t(error.code, ...(error.subs ?? []));
  return error.text || t('errUnknown');
}

function notice(text, isError = false) {
  noticeEl.textContent = text;
  noticeEl.classList.toggle('error', isError);
  noticeEl.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    noticeEl.hidden = true;
  }, isError ? 6000 : 2500);
}

function setBusy(button, busy, label) {
  button.disabled = busy;
  if (label !== undefined) button.textContent = label;
}

function downloadJson(data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 10);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `roxswap-${stamp}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function activeGroupId() {
  return state.filter.startsWith('g:') ? state.filter.slice(2) : null;
}

function groupById(id) {
  return state.groups.find((g) => g.id === id) ?? null;
}

function timeAgo(timestamp) {
  const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60000));
  if (minutes < 2) return t('timeJustNow');
  if (minutes < 90) return t('timeHoursAgo', Math.round(minutes / 60) || 1);
  return t('timeHoursAgo', Math.round(minutes / 60));
}

/** นับจำนวนคุกกี้ที่วางมา (ตัวคั่นแบบเดียวกับฝั่ง service worker) */
function countTokens(text) {
  const seen = new Set();
  for (const chunk of text.split(/_?\|WARNING:[\s\S]*?\|_/g)) {
    for (const piece of chunk.split(/[\s|]+/)) {
      const line = piece.trim();
      if (!line) continue;
      const head = line.slice(0, line.indexOf('='));
      if (line.includes('=') && /^\.?[A-Za-z0-9_]+$/.test(head.trim())) {
        for (const part of line.split(';')) {
          const index = part.indexOf('=');
          if (index > 0 && part.slice(0, index).trim() === '.ROBLOSECURITY') {
            seen.add(part.slice(index + 1).trim());
          }
        }
        continue;
      }
      if (line.length >= 100) seen.add(line);
    }
  }
  return seen.size;
}

/** รูปสำรองเมื่อยังไม่มี/โหลดรูปจริงไม่ได้ */
function letterAvatar(name) {
  const letter = (name || '?').trim().charAt(0).toUpperCase() || '?';
  const hue = [...(name || '?')].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 360;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="150">` +
    `<rect width="150" height="150" rx="34" fill="hsl(${hue} 42% 30%)"/>` +
    `<text x="75" y="78" fill="#ffffff" font-family="Segoe UI,sans-serif" font-size="74" font-weight="700" text-anchor="middle">${letter}</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function matches(account) {
  if (state.filter === 'fav' && !account.favorite) return false;
  if (state.filter === 'expired' && account.status !== 'expired') return false;
  if (state.filter === 'nogroup' && account.groupId) return false;
  if (state.filter.startsWith('g:') && account.groupId !== state.filter.slice(2)) return false;

  const query = state.query.trim().toLowerCase();
  if (!query) return true;
  return (
    account.displayName.toLowerCase().includes(query) ||
    account.username.toLowerCase().includes(query) ||
    account.userId.includes(query) ||
    (account.note || '').toLowerCase().includes(query)
  );
}

function sorted(list) {
  const copy = [...list];
  const byGroup = (a, b) => {
    const an = groupById(a.groupId)?.name ?? '~';
    const bn = groupById(b.groupId)?.name ?? '~';
    return an.localeCompare(bn);
  };
  copy.sort((a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    if (state.sort === 'name') return a.displayName.localeCompare(b.displayName);
    if (state.sort === 'group') return byGroup(a, b);
    if (state.sort === 'status') {
      const rank = (x) => (x.status === 'expired' ? 0 : x.status === 'ok' ? 1 : 2);
      return rank(a) - rank(b);
    }
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
  return copy;
}

/* ---------------------------------- chips --------------------------------- */

function chip(label, value, options = {}) {
  const node = document.createElement('button');
  node.className = 'chip';
  node.classList.toggle('on', state.filter === value);
  if (options.color) {
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.color = options.color;
    node.append(dot);
  }
  node.append(document.createTextNode(label));
  node.addEventListener('click', () => {
    if (state.filter === value) return;
    state.filter = value;
    state.selected.clear();
    chrome.storage.local.set({ filter: value });
    render(false);
  });
  if (options.title) node.title = options.title;
  return node;
}

function renderChips() {
  chipsEl.replaceChildren();
  chipsEl.append(chip(t('chipAll', state.accounts.length), 'all'));
  const ungrouped = state.accounts.filter((a) => !a.groupId).length;
  if (ungrouped) chipsEl.append(chip(t('chipNoGroup', ungrouped), 'nogroup'));
  const favCount = state.accounts.filter((a) => a.favorite).length;
  if (favCount) chipsEl.append(chip(t('chipFav', favCount), 'fav'));
  const expiredCount = state.accounts.filter((a) => a.status === 'expired').length;
  if (expiredCount) chipsEl.append(chip(t('chipExpired', expiredCount), 'expired'));

  for (const group of state.groups) {
    const total = state.accounts.filter((a) => a.groupId === group.id).length;
    chipsEl.append(chip(`${group.name} ${total}`, `g:${group.id}`, { color: group.color }));
  }

  const add = document.createElement('button');
  add.className = 'chip add';
  add.textContent = t('chipAddGroup');
  add.title = t('chipAddGroup');
  add.addEventListener('click', async () => {
    const name = await promptDialog({ title: t('promptGroup'), confirmLabel: t('add') });
    if (name === null || !name.trim()) return;
    const res = await send('createGroup', { name });
    if (!res.ok) return notice(errText(res.error), true);
    state.filter = `g:${res.data.id}`;
    await render();
  });
  chipsEl.append(add);

  if (state.groups.length) {
    const manage = document.createElement('button');
    manage.className = 'chip';
    manage.textContent = '⚙';
    manage.title = t('chipManageGroups');
    manage.addEventListener('click', manageGroups);
    chipsEl.append(manage);
  }
}

async function manageGroups() {
  const body = document.createElement('div');
  body.className = 'gm';
  const list = document.createElement('div');
  list.className = 'gm-list';
  body.append(list);

  const addBtn = document.createElement('button');
  addBtn.className = 'dlg-btn ghost gm-add';
  addBtn.textContent = t('chipAddGroup');
  body.append(addBtn);

  const draw = () => {
    list.replaceChildren();
    if (!state.groups.length) {
      const empty = document.createElement('p');
      empty.className = 'gm-empty';
      empty.textContent = t('groupEmpty');
      list.append(empty);
      return;
    }
    for (const group of state.groups) {
      const row = document.createElement('div');
      row.className = 'gm-row';
      row.classList.toggle('on', state.filter === `g:${group.id}`);

      const dot = document.createElement('span');
      dot.className = 'gm-dot';
      dot.style.background = group.color;

      const name = document.createElement('span');
      name.className = 'gm-name';
      name.textContent = group.name;

      const rename = document.createElement('button');
      rename.className = 'gm-btn';
      rename.textContent = t('groupRename');
      rename.addEventListener('click', () => {
        const input = document.createElement('input');
        input.className = 'gm-input';
        input.value = group.name;
        row.replaceChildren(dot, input);
        const save = document.createElement('button');
        save.className = 'gm-btn';
        save.textContent = t('save');
        const commit = async () => {
          const value = input.value.trim();
          if (!value || value === group.name) return draw();
          const res = await send('renameGroup', { id: group.id, name: value });
          if (!res.ok) return notice(errText(res.error), true);
          await render(false);
          draw();
        };
        save.addEventListener('click', commit);
        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            commit();
          }
        });
        row.append(save);
        input.focus();
        input.select();
      });

      const del = document.createElement('button');
      del.className = 'gm-btn danger';
      del.textContent = t('groupDelete');
      let armed = false;
      del.addEventListener('click', async () => {
        if (!armed) {
          armed = true;
          del.textContent = t('groupSure');
          setTimeout(() => {
            armed = false;
            del.textContent = t('groupDelete');
          }, 3000);
          return;
        }
        const res = await send('deleteGroup', { id: group.id });
        if (!res.ok) return notice(errText(res.error), true);
        if (state.filter === `g:${group.id}`) {
          state.filter = 'all';
          chrome.storage.local.set({ filter: 'all' });
        }
        await render(false);
        draw();
      });

      row.append(dot, name, rename, del);
      list.append(row);
    }
  };
  draw();

  addBtn.addEventListener('click', async () => {
    const name = await promptDialog({ title: t('promptGroup'), confirmLabel: t('add') });
    if (name === null || !name.trim()) return draw();
    const res = await send('createGroup', { name });
    if (!res.ok) return notice(errText(res.error), true);
    await render(false);
    draw();
  });

  await customDialog({ title: t('chipManageGroups'), body, closeLabel: t('close') });
  await render(false);
}

/* ---------------------------------- cards --------------------------------- */

function cardFor(account) {
  const node = template.content.firstElementChild.cloneNode(true);
  node.dataset.id = account.id;
  node.tabIndex = 0;

  const avatar = node.querySelector('.avatar');
  const fallback = letterAvatar(account.displayName || account.username);
  avatar.alt = account.displayName || account.username;
  avatar.src = account.avatar || fallback;
  avatar.addEventListener('error', () => {
    avatar.src = fallback;
  });
  if (!account.avatar) {
    send('avatar', { id: account.id }).then((res) => {
      if (!res.ok || !res.data) return;
      const probe = new Image();
      probe.onload = () => {
        avatar.src = res.data;
      };
      probe.src = res.data;
    });
  }

  node.querySelector('.display').textContent = account.displayName || account.username;
  node.querySelector('.username').textContent = t('userAt', account.username);
  node.querySelector('.uid').textContent = t('userLabel', account.userId);

  const noteEl = node.querySelector('.note');
  if (account.note) {
    noteEl.textContent = account.note;
    noteEl.hidden = false;
  }

  const isActive = state.detected && account.id === state.liveId;
  node.classList.toggle('active', isActive);

  const badge = node.querySelector('.badge');
  badge.textContent = t('badgeActive');
  badge.hidden = !isActive;

  const expired = node.querySelector('.expired');
  expired.textContent = t('badgeExpired');
  expired.hidden = account.status !== 'expired';
  expired.title = account.lastChecked
    ? t('statusChecked', timeAgo(account.lastChecked))
    : t('statusNever');
  node.classList.toggle('expired-card', account.status === 'expired');

  const repairBtn = node.querySelector('.repair');
  repairBtn.hidden = account.status !== 'expired';
  repairBtn.title = t('repair');
  repairBtn.addEventListener('click', async () => {
    const res = await send('repair', { id: account.id });
    if (!res.ok) return notice(errText(res.error), true);
    notice(t('repairing'));
    await render(false);
  });

  const pick = node.querySelector('.pick');
  pick.hidden = !state.selecting;
  pick.setAttribute('aria-label', t('selectMode'));
  node.classList.toggle('selecting', state.selecting);
  pick.checked = state.selected.has(account.id);
  node.classList.toggle('picked', pick.checked);
  pick.addEventListener('change', () => {
    if (pick.checked) state.selected.add(account.id);
    else state.selected.delete(account.id);
    node.classList.toggle('picked', pick.checked);
    updateBulk();
  });

  const groupSelect = node.querySelector('.group');
  groupSelect.title = t('titleGroup');
  const none = document.createElement('option');
  none.value = '';
  none.textContent = t('groupNone');
  groupSelect.append(none);
  for (const group of state.groups) {
    const option = document.createElement('option');
    option.value = group.id;
    option.textContent = group.name;
    groupSelect.append(option);
  }
  groupSelect.value = account.groupId ?? '';
  groupSelect.addEventListener('change', async () => {
    const res = await send('assignGroup', { ids: [account.id], groupId: groupSelect.value || null });
    if (!res.ok) return notice(errText(res.error), true);
    await render();
  });

  const fav = node.querySelector('.fav');
  fav.title = t('titleFav');
  fav.classList.toggle('on', account.favorite);
  fav.textContent = account.favorite ? '★' : '☆';
  fav.addEventListener('click', async () => {
    const res = await send('favorite', { id: account.id });
    if (!res.ok) return notice(errText(res.error), true);
    await render();
  });

  const swap = node.querySelector('.swap');
  swap.title = t('titleSwap');
  swap.addEventListener('click', async () => {
    setBusy(swap, true, '…');
    const res = await send('switch', { id: account.id });
    setBusy(swap, false, '⇄');
    if (!res.ok) return notice(errText(res.error), true);
    notice(t('noticeSwitched', res.data.account.displayName, res.data.reloaded));
    await render();
  });

  const copy = node.querySelector('.copy');
  copy.title = t('titleCopy');
  copy.addEventListener('click', async () => {
    const res = await send('copy', { id: account.id });
    if (!res.ok) return notice(errText(res.error), true);
    try {
      await navigator.clipboard.writeText(res.data);
      notice(t('noticeCopied'));
    } catch {
      notice(t('noticeCopyFailed'), true);
    }
  });

  const profile = node.querySelector('.profile');
  profile.title = t('titleProfile');
  profile.addEventListener('click', async () => {
    const res = await send('openProfile', { id: account.id });
    if (!res.ok) return notice(errText(res.error), true);
  });

  const del = node.querySelector('.del');
  del.title = t('titleDelete');
  del.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: t('titleDelete'),
      message: t('confirmDelete', account.displayName),
      confirmLabel: t('delete'),
      danger: true,
    });
    if (!ok) return;
    const res = await send('remove', { id: account.id });
    if (!res.ok) return notice(errText(res.error), true);
    state.selected.delete(account.id);
    notice(t('noticeDeleted'));
    await render();
  });

  node.querySelector('.display').addEventListener('dblclick', async () => {
    const next = await promptDialog({
      title: t('promptRename'),
      value: account.displayName,
      confirmLabel: t('save'),
    });
    if (next === null) return;
    const res = await send('rename', { id: account.id, displayName: next });
    if (!res.ok) return notice(errText(res.error), true);
    await render();
  });

  noteEl.addEventListener('dblclick', async () => {
    const next = await promptDialog({
      title: t('promptNote'),
      value: account.note || '',
      confirmLabel: t('save'),
    });
    if (next === null) return;
    const res = await send('note', { id: account.id, note: next });
    if (!res.ok) return notice(errText(res.error), true);
    await render();
  });

  return node;
}

/* ---------------------------------- render -------------------------------- */

function updateBulk() {
  bulkBar.hidden = !state.selecting;
  footEl.hidden = state.selecting;
  bulkCount.textContent = t('bulkSelected', state.selected.size);
  const empty = state.selected.size === 0;
  bulkDelete.disabled = empty;
  bulkGroup.disabled = empty;
  bulkCopy.disabled = empty;
  bulkExport.disabled = empty;

  const total = state.visible.length;
  const picked = state.visible.filter((a) => state.selected.has(a.id)).length;
  bulkAll.checked = total > 0 && picked === total;
  bulkAll.indeterminate = picked > 0 && picked < total;

  const current = bulkGroup.value;
  bulkGroup.replaceChildren();
  const none = document.createElement('option');
  none.value = '';
  none.textContent = t('bulkMove');
  bulkGroup.append(none);
  for (const group of state.groups) {
    const option = document.createElement('option');
    option.value = group.id;
    option.textContent = group.name;
    bulkGroup.append(option);
  }
  bulkGroup.value = current;
}

async function render(withDetect = true) {
  const res = await send('list');
  if (!res.ok) return notice(errText(res.error), true);

  state.accounts = res.data.accounts;
  state.groups = res.data.groups;
  state.activeId = res.data.activeId;
  state.repairingId = res.data.repairingId ?? null;

  if (state.filter.startsWith('g:') && !state.groups.some((g) => g.id === state.filter.slice(2))) {
    state.filter = 'all';
  }

  if (withDetect) {
    const detect = await send('detect');
    state.detected = Boolean(detect.ok && detect.data);
    state.liveId = detect.data?.accountId ?? null;
  }

  const visible = sorted(state.accounts.filter(matches));
  state.visible = visible;

  const repairing = state.accounts.find((a) => a.id === state.repairingId);
  repairBar.hidden = !repairing;
  if (repairing) repairName.textContent = repairing.displayName || repairing.username;

  listEl.replaceChildren();
  for (const account of visible) listEl.append(cardFor(account));

  countEl.textContent = t('count', state.accounts.length);
  emptyEl.hidden = visible.length > 0;
  listEl.hidden = visible.length === 0;
  emptyEl.querySelector('.empty-title').textContent = t(
    state.accounts.length ? 'emptyFilterTitle' : 'emptyTitle',
  );
  emptyEl.querySelector('.empty-sub').textContent = t(
    state.accounts.length ? 'emptyFilterSub' : 'emptySub',
  );

  renderChips();
  updateBulk();
  applyProgress(res.data.progress);
}

function applyProgress(progress) {
  if (!progress) {
    progressEl.hidden = true;
    return;
  }
  progressEl.hidden = false;
  const percent = progress.total ? (progress.done / progress.total) * 100 : 0;
  progressFill.style.width = `${percent}%`;
  progressEl.setAttribute('aria-valuenow', String(Math.round(percent)));
  progressText.textContent = progress.running
    ? t('progressChecking', progress.done, progress.total, progress.ok, progress.bad)
    : t('progressDone', progress.ok, progress.bad);
  if (!progress.running) {
    setTimeout(() => {
      if (!progressEl.dataset.busy) progressEl.hidden = true;
    }, 8000);
  }
}

/* --------------------------------- actions -------------------------------- */

addCurrentBtn.addEventListener('click', async () => {
  setBusy(addCurrentBtn, true, t('addCurrentBusy'));
  const res = await send('addCurrent', { groupId: activeGroupId() });
  setBusy(addCurrentBtn, false, t('addCurrent'));
  if (!res.ok) return notice(errText(res.error), true);
  notice(t(res.data.created ? 'noticeAdded' : 'noticeUpdated'));
  await render();
});

addCookieBtn.addEventListener('click', async () => {
  const raw = cookieInput.value.trim();
  if (!raw) return notice(t('errPasteFirst'), true);

  const count = countTokens(raw);
  if (count > 1) {
    const ok = await confirmDialog({
      title: t('bulkImportTitle'),
      message: t('bulkImportConfirm', count),
      confirmLabel: t('add'),
    });
    if (!ok) return;
    setBusy(addCookieBtn, true, '…');
    const bulk = await send('addBulk', { text: raw, groupId: activeGroupId() });
    setBusy(addCookieBtn, false, t('add'));
    if (!bulk.ok) return notice(errText(bulk.error), true);
    cookieInput.value = '';
    notice(t('bulkImportDone', bulk.data.added, bulk.data.updated, bulk.data.failed.length));
    await render();
    return;
  }

  setBusy(addCookieBtn, true, '…');
  const res = await send('addCookie', { cookie: raw, groupId: activeGroupId() });
  setBusy(addCookieBtn, false, t('add'));
  if (!res.ok) return notice(errText(res.error), true);
  cookieInput.value = '';
  notice(t(res.data.created ? 'noticeAdded' : 'noticeUpdated'));
  await render();
});

cookieInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') addCookieBtn.click();
});

refreshBtn.addEventListener('click', async () => {
  const res = await send('refresh');
  if (!res.ok) return notice(errText(res.error), true);
  notice(t('noticeReloaded', res.data));
});

settingsBtn.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

selectModeBtn.addEventListener('click', () => {
  state.selecting = !state.selecting;
  if (!state.selecting) state.selected.clear();
  selectModeBtn.classList.toggle('on', state.selecting);
  render(false);
});

bulkClear.addEventListener('click', () => {
  state.selected.clear();
  state.selecting = false;
  selectModeBtn.classList.remove('on');
  render(false);
});

bulkAll.addEventListener('change', () => {
  if (bulkAll.checked) {
    for (const account of state.visible) state.selected.add(account.id);
  } else {
    state.selected.clear();
  }
  render(false);
});

bulkCopy.addEventListener('click', async () => {
  const ids = [...state.selected];
  if (!ids.length) return;
  const res = await send('copySelected', { ids });
  if (!res.ok) return notice(errText(res.error), true);
  try {
    await navigator.clipboard.writeText(res.data);
    notice(t('noticeCopiedAll', res.data.split('\n').length));
  } catch {
    notice(t('noticeCopyFailed'), true);
  }
});

bulkExport.addEventListener('click', async () => {
  const ids = [...state.selected];
  if (!ids.length) return;
  const res = await send('exportSelected', { ids });
  if (!res.ok) return notice(errText(res.error), true);
  downloadJson(res.data);
  notice(t('noticeExported'));
});

bulkDelete.addEventListener('click', async () => {
  const ids = [...state.selected];
  if (!ids.length) return;
  const ok = await confirmDialog({
    title: t('delete'),
    message: t('confirmDeleteMany', ids.length),
    confirmLabel: t('delete'),
    danger: true,
  });
  if (!ok) return;
  const res = await send('removeMany', { ids });
  if (!res.ok) return notice(errText(res.error), true);
  state.selected.clear();
  notice(t('noticeDeletedMany', ids.length));
  await render();
});

bulkGroup.addEventListener('change', async () => {
  const ids = [...state.selected];
  if (!ids.length) return;
  const res = await send('assignGroup', { ids, groupId: bulkGroup.value || null });
  if (!res.ok) return notice(errText(res.error), true);
  notice(t('noticeMoved', ids.length));
  await render();
});

checkAllBtn.addEventListener('click', async () => {
  if (state.busy) return;
  state.busy = true;
  progressEl.dataset.busy = '1';
  progressEl.hidden = false;
  progressFill.style.width = '0%';
  progressText.textContent = t('progressStart');
  const res = await send('checkAll');
  state.busy = false;
  delete progressEl.dataset.busy;
  if (!res.ok) {
    progressEl.hidden = true;
    return notice(errText(res.error), true);
  }
  notice(t('noticeChecked', res.data.ok, res.data.bad));
  await render();
});

copyAllBtn.addEventListener('click', async () => {
  const res = await send('copyAll');
  if (!res.ok) return notice(errText(res.error), true);
  try {
    await navigator.clipboard.writeText(res.data);
    notice(t('noticeCopiedAll', res.data.split('\n').length));
  } catch {
    notice(t('noticeCopyFailed'), true);
  }
});

repairSave.addEventListener('click', async () => {
  setBusy(repairSave, true, '…');
  const res = await send('repairSave');
  setBusy(repairSave, false, t('repairSave'));
  if (!res.ok) return notice(errText(res.error), true);
  notice(t('noticeRepaired'));
  await render();
});

repairCancel.addEventListener('click', async () => {
  await send('repairCancel');
  await render(false);
});

exportBtn.addEventListener('click', async () => {
  const res = await send('export');
  if (!res.ok) return notice(errText(res.error), true);
  downloadJson(res.data);
  notice(t('noticeExported'));
});

importBtn.addEventListener('click', () => importFile.click());

importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0];
  if (!file) return;
  const text = await file.text();
  importFile.value = '';

  const mode = await choiceDialog({
    title: t('import'),
    message: t('confirmImportReplace'),
    options: [
      { value: null, label: t('cancel'), variant: 'ghost' },
      { value: 'merge', label: t('merge'), variant: 'ghost' },
      { value: 'replace', label: t('replace'), variant: 'primary' },
    ],
  });
  if (!mode) return;

  const res = await send('import', { payload: text, mode });
  if (!res.ok) return notice(errText(res.error), true);
  notice(t('noticeImported', res.data.added, res.data.updated));
  await render();
});

/* -------------------------------- keyboard -------------------------------- */

document.addEventListener('keydown', (event) => {
  if (document.getElementById('dialogHost')?.childElementCount) return;

  const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);

  if (event.key === '/' && !typing) {
    event.preventDefault();
    searchEl.focus();
    return;
  }

  if (event.key === 'Escape') {
    if (state.selecting) {
      state.selecting = false;
      state.selected.clear();
      selectModeBtn.classList.remove('on');
      render(false);
    } else if (state.query) {
      state.query = '';
      searchEl.value = '';
      render(false);
    }
    return;
  }

  if (typing) return;

  const cards = [...listEl.querySelectorAll('.card')];
  if (!cards.length) return;
  const index = cards.indexOf(document.activeElement);

  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const next = event.key === 'ArrowDown'
      ? Math.min(cards.length - 1, index + 1)
      : Math.max(0, index - 1);
    cards[next].tabIndex = -1;
    cards[next].focus();
    return;
  }

  if (event.key === 'Enter' && index >= 0) {
    event.preventDefault();
    cards[index].querySelector('.swap').click();
    return;
  }

  if (/^[1-9]$/.test(event.key)) {
    const target = cards[Number(event.key) - 1];
    if (target) {
      event.preventDefault();
      target.querySelector('.swap').click();
    }
  }
});

let searchTimer = 0;
searchEl.addEventListener('input', () => {
  state.query = searchEl.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => render(false), 140);
});

sortEl.addEventListener('change', () => {
  state.sort = sortEl.value;
  chrome.storage.local.set({ sort: state.sort });
  render(false);
});

/** ขนาดป็อปอัปที่ผู้ใช้เลือก (ค่าเริ่มต้น 680 × 600) */
async function applySize() {
  const stored = await chrome.storage.local.get(['popupWidth', 'popupHeight']);
  const width = [372, 500, 680].includes(Number(stored.popupWidth)) ? Number(stored.popupWidth) : 680;
  const height = [380, 480, 600].includes(Number(stored.popupHeight)) ? Number(stored.popupHeight) : 600;
  document.body.style.width = `${width}px`;
  document.querySelector('.app').style.maxHeight = `${height}px`;
}

/** หมวดที่เปิดล่าสุด — โหลดก่อน render แรก ไม่งั้นกดเพิ่มบัญชีทันทีแล้วจะหลุดกลุ่ม */
async function applyFilter() {
  const stored = (await chrome.storage.local.get('filter')).filter;
  if (!stored) return;
  if (stored === 'nogroup' || stored === 'fav' || stored === 'expired') state.filter = stored;
  else if (stored.startsWith('g:')) state.filter = stored;
}

/** ตัวเลือกการจัดเรียงที่บันทึกไว้ */
async function applySort() {
  const stored = (await chrome.storage.local.get('sort')).sort;
  const value = ['recent', 'name', 'group', 'status'].includes(stored) ? stored : 'recent';
  state.sort = value;
  sortEl.value = value;
}

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local') return;
  if (changes.checkProgress) applyProgress(changes.checkProgress.newValue);
  if (changes.popupWidth || changes.popupHeight) await applySize();
  if (changes.lang) {
    await init();
    apply();
    await render(false);
  }
});

await init();
apply();
await applySize();
await applyFilter();
await applySort();
await render();
