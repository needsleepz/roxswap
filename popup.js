const listEl = document.getElementById('list');
const emptyEl = document.getElementById('empty');
const countEl = document.getElementById('count');
const noticeEl = document.getElementById('notice');
const template = document.getElementById('cardTemplate');
const cookieInput = document.getElementById('cookieInput');
const addCurrentBtn = document.getElementById('addCurrent');
const addCookieBtn = document.getElementById('addCookie');
const refreshBtn = document.getElementById('refresh');
const privacyBtn = document.getElementById('privacy');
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
const exportBtn = document.getElementById('exportBtn');
const importBtn = document.getElementById('importBtn');
const importFile = document.getElementById('importFile');
const footEl = document.getElementById('foot');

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
};

let noticeTimer = 0;

/* --------------------------------- helpers -------------------------------- */

function send(type, payload = {}) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type, ...payload }, (response) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }
      resolve(response ?? { ok: false, error: 'ไม่มีการตอบกลับ' });
    });
  });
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

function groupById(id) {
  return state.groups.find((g) => g.id === id) ?? null;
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
    return an.localeCompare(bn, 'th');
  };
  copy.sort((a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    if (state.sort === 'name') return a.displayName.localeCompare(b.displayName, 'th');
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
    state.filter = value;
    render();
  });
  if (options.title) node.title = options.title;
  return node;
}

function renderChips() {
  chipsEl.replaceChildren();
  chipsEl.append(chip(`ทั้งหมด ${state.accounts.length}`, 'all'));
  const favCount = state.accounts.filter((a) => a.favorite).length;
  if (favCount) chipsEl.append(chip(`★ ${favCount}`, 'fav'));
  const expiredCount = state.accounts.filter((a) => a.status === 'expired').length;
  if (expiredCount) chipsEl.append(chip(`⚠ ${expiredCount}`, 'expired'));

  for (const group of state.groups) {
    const total = state.accounts.filter((a) => a.groupId === group.id).length;
    chipsEl.append(chip(`${group.name} ${total}`, `g:${group.id}`, { color: group.color }));
  }

  const add = document.createElement('button');
  add.className = 'chip add';
  add.textContent = '+ กลุ่ม';
  add.title = 'สร้างกลุ่มใหม่';
  add.addEventListener('click', async () => {
    const name = prompt('ชื่อกลุ่มใหม่');
    if (!name) return;
    const res = await send('createGroup', { name });
    if (!res.ok) return notice(res.error, true);
    state.filter = `g:${res.data.id}`;
    await render();
  });
  chipsEl.append(add);

  if (state.groups.length) {
    const manage = document.createElement('button');
    manage.className = 'chip';
    manage.textContent = '⚙';
    manage.title = 'จัดการกลุ่ม';
    manage.addEventListener('click', manageGroups);
    chipsEl.append(manage);
  }
}

async function manageGroups() {
  for (const group of [...state.groups]) {
    const action = prompt(
      `กลุ่ม "${group.name}"\nพิมพ์ชื่อใหม่เพื่อเปลี่ยนชื่อ\nพิมพ์ "ลบ" เพื่อลบกลุ่ม (บัญชีจะไม่ถูกลบ)\nเว้นว่างเพื่อข้าม`,
      group.name,
    );
    if (action === null) return;
    const trimmed = action.trim();
    if (!trimmed) continue;
    if (trimmed === 'ลบ' || trimmed.toLowerCase() === 'delete') {
      const res = await send('deleteGroup', { id: group.id });
      if (!res.ok) notice(res.error, true);
      if (state.filter === `g:${group.id}`) state.filter = 'all';
      continue;
    }
    if (trimmed !== group.name) {
      const res = await send('renameGroup', { id: group.id, name: trimmed });
      if (!res.ok) notice(res.error, true);
    }
  }
  await render();
}

/* ---------------------------------- cards --------------------------------- */

function cardFor(account) {
  const node = template.content.firstElementChild.cloneNode(true);
  node.dataset.id = account.id;

  const avatar = node.querySelector('.avatar');
  const fallback = letterAvatar(account.displayName || account.username);
  avatar.alt = account.displayName;
  avatar.src = account.avatar || fallback;
  avatar.addEventListener('error', () => {
    avatar.src = fallback;
  });
  if (!account.avatar) {
    send('avatar', { id: account.id }).then((res) => {
      if (res.ok && res.data) avatar.src = res.data;
    });
  }

  node.querySelector('.display').textContent = account.displayName || account.username;
  node.querySelector('.username').textContent = `@${account.username}`;
  node.querySelector('.uid').textContent = `ID ${account.userId}`;

  const noteEl = node.querySelector('.note');
  if (account.note) {
    noteEl.textContent = account.note;
    noteEl.hidden = false;
  }

  const isActive = account.id === (state.liveId ?? state.activeId);
  node.classList.toggle('active', isActive);
  node.querySelector('.badge').hidden = !isActive;
  node.querySelector('.expired').hidden = account.status !== 'expired';
  node.classList.toggle('expired-card', account.status === 'expired');

  const pick = node.querySelector('.pick');
  pick.hidden = !state.selecting;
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
  const none = document.createElement('option');
  none.value = '';
  none.textContent = '— ไม่มีกลุ่ม —';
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
    if (!res.ok) return notice(res.error, true);
    await render();
  });

  const fav = node.querySelector('.fav');
  fav.classList.toggle('on', account.favorite);
  fav.textContent = account.favorite ? '★' : '☆';
  fav.addEventListener('click', async () => {
    const res = await send('favorite', { id: account.id });
    if (!res.ok) return notice(res.error, true);
    await render();
  });

  node.querySelector('.swap').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    setBusy(button, true, '…');
    const res = await send('switch', { id: account.id });
    setBusy(button, false, '⇄');
    if (!res.ok) return notice(res.error, true);
    notice(`สลับเป็น ${res.data.account.displayName} แล้ว · โหลด ${res.data.reloaded} แท็บ`);
    await render();
  });

  node.querySelector('.copy').addEventListener('click', async () => {
    const res = await send('copy', { id: account.id });
    if (!res.ok) return notice(res.error, true);
    try {
      await navigator.clipboard.writeText(res.data);
      notice('คัดลอกคุกกี้แล้ว');
    } catch {
      notice('คัดลอกไม่สำเร็จ (คลิกที่ป๊อปอัปก่อน)', true);
    }
  });

  node.querySelector('.profile').addEventListener('click', async () => {
    const res = await send('openProfile', { id: account.id });
    if (!res.ok) return notice(res.error, true);
  });

  node.querySelector('.del').addEventListener('click', async () => {
    if (!confirm(`ลบบัญชี ${account.displayName} ออกจาก Box Swap?`)) return;
    const res = await send('remove', { id: account.id });
    if (!res.ok) return notice(res.error, true);
    state.selected.delete(account.id);
    notice('ลบบัญชีแล้ว');
    await render();
  });

  node.querySelector('.display').addEventListener('dblclick', async () => {
    const next = prompt('ตั้งชื่อเล่นใหม่', account.displayName);
    if (next === null) return;
    const res = await send('rename', { id: account.id, displayName: next });
    if (!res.ok) return notice(res.error, true);
    await render();
  });

  node.querySelector('.uid').addEventListener('dblclick', async () => {
    const next = prompt('โน้ตสั้น ๆ เกี่ยวกับบัญชีนี้', account.note || '');
    if (next === null) return;
    const res = await send('note', { id: account.id, note: next });
    if (!res.ok) return notice(res.error, true);
    await render();
  });

  return node;
}

/* ---------------------------------- render -------------------------------- */

function updateBulk() {
  bulkBar.hidden = !state.selecting;
  footEl.hidden = state.selecting;
  bulkCount.textContent = `เลือก ${state.selected.size} บัญชี`;
  bulkDelete.disabled = state.selected.size === 0;
  bulkGroup.disabled = state.selected.size === 0;

  const current = bulkGroup.value;
  bulkGroup.replaceChildren();
  const none = document.createElement('option');
  none.value = '';
  none.textContent = 'ย้ายไปกลุ่ม…';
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
  if (!res.ok) return notice(res.error, true);

  state.accounts = res.data.accounts;
  state.groups = res.data.groups;
  state.activeId = res.data.activeId;

  if (withDetect) {
    const detect = await send('detect');
    state.liveId = detect.ok ? detect.data?.accountId ?? null : null;
  }

  const visible = sorted(state.accounts.filter(matches));

  listEl.replaceChildren();
  for (const account of visible) listEl.append(cardFor(account));

  countEl.textContent = `${state.accounts.length} บัญชี`;
  emptyEl.hidden = visible.length > 0;
  listEl.hidden = visible.length === 0;
  emptyEl.querySelector('.empty-title').textContent = state.accounts.length
    ? 'ไม่พบบัญชีที่ตรงเงื่อนไข'
    : 'ยังไม่มีบัญชี';
  emptyEl.querySelector('.empty-sub').textContent = state.accounts.length
    ? 'ลองล้างคำค้นหาหรือเปลี่ยนตัวกรอง'
    : 'ล็อกอิน Roblox ในแท็บนี้แล้วกดปุ่มด้านล่าง หรือวางคุกกี้เอง';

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
  progressText.textContent = progress.running
    ? `กำลังตรวจสอบ ${progress.done}/${progress.total} · ดี ${progress.ok} · เสีย ${progress.bad}`
    : `ตรวจสอบเสร็จ: ใช้ได้ ${progress.ok} · หมดอายุ ${progress.bad}`;
  if (!progress.running) {
    setTimeout(() => {
      if (!progressEl.dataset.busy) progressEl.hidden = true;
    }, 8000);
  }
}

/* --------------------------------- actions -------------------------------- */

addCurrentBtn.addEventListener('click', async () => {
  setBusy(addCurrentBtn, true, 'กำลังเพิ่ม…');
  const res = await send('addCurrent');
  setBusy(addCurrentBtn, false, '+ เพิ่มบัญชีที่ใช้อยู่');
  if (!res.ok) return notice(res.error, true);
  notice(res.data.created ? 'เพิ่มบัญชีแล้ว' : 'อัปเดตคุกกี้ของบัญชีนี้แล้ว');
  await render();
});

addCookieBtn.addEventListener('click', async () => {
  const raw = cookieInput.value.trim();
  if (!raw) return notice('วางค่า .ROBLOSECURITY ก่อน', true);
  setBusy(addCookieBtn, true, '…');
  const res = await send('addCookie', { cookie: raw });
  setBusy(addCookieBtn, false, '+ เพิ่ม');
  if (!res.ok) return notice(res.error, true);
  cookieInput.value = '';
  notice(res.data.created ? 'เพิ่มบัญชีแล้ว' : 'อัปเดตคุกกี้ของบัญชีนี้แล้ว');
  await render();
});

cookieInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') addCookieBtn.click();
});

refreshBtn.addEventListener('click', async () => {
  const res = await send('refresh');
  if (!res.ok) return notice(res.error, true);
  notice(`โหลด ${res.data} แท็บใหม่แล้ว`);
});

privacyBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('privacy.html') });
});

selectModeBtn.addEventListener('click', () => {
  state.selecting = !state.selecting;
  if (!state.selecting) state.selected.clear();
  selectModeBtn.classList.toggle('on', state.selecting);
  render();
});

bulkClear.addEventListener('click', () => {
  state.selected.clear();
  state.selecting = false;
  selectModeBtn.classList.remove('on');
  render();
});

bulkDelete.addEventListener('click', async () => {
  const ids = [...state.selected];
  if (!ids.length) return;
  if (!confirm(`ลบ ${ids.length} บัญชีที่เลือก?`)) return;
  const res = await send('removeMany', { ids });
  if (!res.ok) return notice(res.error, true);
  state.selected.clear();
  notice(`ลบแล้ว ${ids.length} บัญชี`);
  await render();
});

bulkGroup.addEventListener('change', async () => {
  const ids = [...state.selected];
  if (!ids.length) return;
  const res = await send('assignGroup', { ids, groupId: bulkGroup.value || null });
  if (!res.ok) return notice(res.error, true);
  notice(`ย้าย ${ids.length} บัญชีแล้ว`);
  await render();
});

checkAllBtn.addEventListener('click', async () => {
  if (state.busy) return;
  state.busy = true;
  progressEl.dataset.busy = '1';
  progressEl.hidden = false;
  progressFill.style.width = '0%';
  progressText.textContent = 'กำลังเริ่มตรวจสอบ…';
  const res = await send('checkAll');
  state.busy = false;
  delete progressEl.dataset.busy;
  if (!res.ok) {
    progressEl.hidden = true;
    return notice(res.error, true);
  }
  notice(`ตรวจสอบเสร็จ: ใช้ได้ ${res.data.ok} · หมดอายุ ${res.data.bad}`);
  await render();
});

exportBtn.addEventListener('click', async () => {
  const res = await send('export');
  if (!res.ok) return notice(res.error, true);
  const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 10);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `box-swap-${stamp}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  notice('สำรองข้อมูลแล้ว — เก็บไฟล์ไว้ให้ดี');
});

importBtn.addEventListener('click', () => importFile.click());

importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0];
  if (!file) return;
  const text = await file.text();
  importFile.value = '';
  const replace = confirm(
    'กด OK = แทนที่รายการทั้งหมด\nกด Cancel = รวมเข้ากับรายการเดิม',
  );
  const res = await send('import', { payload: text, mode: replace ? 'replace' : 'merge' });
  if (!res.ok) return notice(res.error, true);
  notice(`กู้คืนแล้ว: เพิ่ม ${res.data.added} · อัปเดต ${res.data.updated}`);
  await render();
});

/* -------------------------------- keyboard -------------------------------- */

document.addEventListener('keydown', (event) => {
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
      render();
    } else if (state.query) {
      state.query = '';
      searchEl.value = '';
      render();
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

searchEl.addEventListener('input', () => {
  state.query = searchEl.value;
  render(false);
});

sortEl.addEventListener('change', () => {
  state.sort = sortEl.value;
  render(false);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.checkProgress) return;
  applyProgress(changes.checkProgress.newValue);
});

render();
