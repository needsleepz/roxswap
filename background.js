/**
 * RoxSwap — service worker
 *
 * หลักการ:
 *  - ข้อมูลทุกอย่างอยู่ใน chrome.storage.local เท่านั้น
 *  - ไม่มี fetch ไปโดเมนอื่นนอกจาก *.roblox.com
 *  - สลับบัญชี = snapshot/restore คุกกี้ทั้งชุดของ roblox.com
 */

const ROOT_DOMAIN = 'roblox.com';
const AUTH_URL = 'https://users.roblox.com/v1/users/authenticated';
const THUMB_URL = 'https://thumbnails.roblox.com/v1/users/avatar-headshot';
const STORE_KEY = 'accounts';
const GROUP_KEY = 'groups';
const ACTIVE_KEY = 'activeAccountId';
const PROGRESS_KEY = 'checkProgress';
const REPAIR_KEY = 'repairingId';
const ALARM_NAME = 'health-check';
const CHECK_INTERVAL_MINUTES = 240;
const MAX_COOKIES_PER_ACCOUNT = 800;

const GROUP_COLORS = ['#4d84ff', '#3ddc97', '#ffc94a', '#ff7ac8', '#a78bfa', '#ff8a5c', '#5ce1e6'];

/* ---------------------------------- store --------------------------------- */

async function getAccounts() {
  const data = await chrome.storage.local.get(STORE_KEY);
  return Array.isArray(data[STORE_KEY]) ? data[STORE_KEY] : [];
}

async function saveAccounts(accounts) {
  await chrome.storage.local.set({ [STORE_KEY]: accounts });
}

async function getGroups() {
  const data = await chrome.storage.local.get(GROUP_KEY);
  return Array.isArray(data[GROUP_KEY]) ? data[GROUP_KEY] : [];
}

async function saveGroups(groups) {
  await chrome.storage.local.set({ [GROUP_KEY]: groups });
}

async function getActiveId() {
  const data = await chrome.storage.local.get(ACTIVE_KEY);
  return data[ACTIVE_KEY] ?? null;
}

async function setActiveId(id) {
  await chrome.storage.local.set({ [ACTIVE_KEY]: id });
}

function newId() {
  return crypto.randomUUID();
}

/** error ที่พกรหัสข้อความไว้ให้ popup แปลเอง */
function fail(code, ...subs) {
  const error = new Error(code);
  error.code = code;
  error.subs = subs;
  return error;
}

/** คิวเดียวสำหรับงานที่แตะคุกกี้ เพื่อไม่ให้ clear/restore ซ้อนกัน */
let cookieQueue = Promise.resolve();
function serialized(task) {
  const run = cookieQueue.then(task, task);
  cookieQueue = run.then(
    () => {},
    () => {},
  );
  return run;
}

/* --------------------------------- cookies -------------------------------- */

function cookieUrl(cookie) {
  const host = String(cookie.domain || '').replace(/^\./, '');
  const scheme = cookie.secure ? 'https' : 'http';
  const path = cookie.path || '/';
  return `${scheme}://${host}${path}`;
}

async function snapshotCookies() {
  const cookies = await chrome.cookies.getAll({ domain: ROOT_DOMAIN });
  return cookies.slice(0, MAX_COOKIES_PER_ACCOUNT).map((c) => ({
    name: c.name,
    value: c.value,
    domain: c.domain,
    path: c.path,
    secure: c.secure,
    httpOnly: c.httpOnly,
    sameSite: c.sameSite,
    expirationDate: c.expirationDate,
    storeId: c.storeId,
  }));
}

async function clearRobloxCookies() {
  const cookies = await chrome.cookies.getAll({ domain: ROOT_DOMAIN });
  const failures = [];
  for (const cookie of cookies) {
    try {
      await chrome.cookies.remove({
        url: cookieUrl(cookie),
        name: cookie.name,
        storeId: cookie.storeId,
      });
    } catch (error) {
      failures.push(`${cookie.name}: ${error.message}`);
    }
  }
  return failures;
}

async function restoreCookies(cookies) {
  const failures = [];
  for (const cookie of cookies) {
    const details = {
      url: cookieUrl(cookie),
      name: cookie.name,
      value: cookie.value,
      domain: cookie.domain,
      path: cookie.path || '/',
      secure: Boolean(cookie.secure),
      httpOnly: Boolean(cookie.httpOnly),
      storeId: cookie.storeId,
    };
    if (cookie.sameSite) details.sameSite = cookie.sameSite;
    if (cookie.expirationDate) details.expirationDate = cookie.expirationDate;
    try {
      const result = await chrome.cookies.set(details);
      if (!result) failures.push(cookie.name);
    } catch (error) {
      failures.push(`${cookie.name}: ${error.message}`);
    }
  }
  return failures;
}

/* -------------------------------- identity -------------------------------- */

async function fetchIdentity() {
  try {
    const response = await fetch(AUTH_URL, {
      credentials: 'include',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data || !data.id) return null;
    return {
      userId: String(data.id),
      username: String(data.name || ''),
      displayName: String(data.displayName || data.name || ''),
    };
  } catch {
    return null;
  }
}

function avatarEndpoint(userId) {
  const params = new URLSearchParams({
    userIds: String(userId),
    size: '150x150',
    format: 'Png',
    isCircular: 'true',
  });
  return `${THUMB_URL}?${params.toString()}`;
}

/** ดึง URL รูปจริงจาก thumbnails API (endpoint นี้คืน JSON ไม่ใช่ไฟล์ภาพ) */
async function fetchAvatar(userId) {
  try {
    const response = await fetch(avatarEndpoint(userId), {
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return '';
    const data = await response.json();
    const url = data?.data?.[0]?.imageUrl;
    return typeof url === 'string' ? url : '';
  } catch {
    return '';
  }
}

/* ---------------------------------- tabs ---------------------------------- */

async function robloxTabs() {
  const tabs = await chrome.tabs.query({
    url: ['https://*.roblox.com/*', 'https://roblox.com/*'],
  });
  return tabs.filter((tab) => tab.id !== undefined && !tab.discarded);
}

async function reloadRobloxTabs() {
  const tabs = await robloxTabs();
  for (const tab of tabs) {
    chrome.tabs.reload(tab.id, { bypassCache: true }).catch(() => {});
  }
  return tabs.length;
}

/* -------------------------------- operations ------------------------------ */

function buildAccount(identity, cookies, extra = {}) {
  return {
    id: newId(),
    userId: identity.userId,
    username: identity.username,
    displayName: identity.displayName,
    avatar: '',
    cookies,
    favorite: false,
    groupId: null,
    note: '',
    status: 'ok',
    createdAt: Date.now(),
    ...extra,
  };
}

async function upsertAccount(identity, cookies, groupId = null) {
  const accounts = await getAccounts();
  if (groupId && !(await getGroups()).some((group) => group.id === groupId)) groupId = null;
  const avatar = await fetchAvatar(identity.userId);
  const existing = accounts.find((a) => a.userId === identity.userId);
  if (existing) {
    existing.cookies = cookies;
    existing.username = identity.username;
    existing.displayName = identity.displayName;
    if (avatar) existing.avatar = avatar;
    existing.status = 'ok';
    existing.lastChecked = Date.now();
    existing.updatedAt = Date.now();
    if (groupId && !existing.groupId) existing.groupId = groupId;
    await saveAccounts(accounts);
    return { account: existing, created: false };
  }
  const account = buildAccount(identity, cookies, { avatar, groupId: groupId || null });
  accounts.push(account);
  await saveAccounts(accounts);
  return { account, created: true };
}

async function addCurrentAccount(groupId) {
  const identity = await fetchIdentity();
  if (!identity) {
    throw fail('errNotLoggedIn');
  }
  const cookies = await snapshotCookies();
  if (!cookies.some((c) => c.name === '.ROBLOSECURITY')) {
    throw fail('errNoSecurityCookie');
  }
  const { account, created } = await upsertAccount(identity, cookies);
  await setActiveId(account.id);
  return { account, created };
}

async function addAccountFromCookie(raw, groupId = null) {
  const tokens = extractSecurityTokens(raw);
  if (!String(raw || '').trim()) throw fail('errPasteFirst');
  if (!tokens.length) throw fail('errNoSecurity');
  if (tokens.length > 1) {
    const bulk = await addAccountsFromText(raw, groupId);
    return { bulk: true, ...bulk };
  }

  const previous = await snapshotCookies();
  const previousIdentity = await fetchIdentity();

  await clearRobloxCookies();
  const failures = await restoreCookies([securityCookie(tokens[0])]);

  const identity = await fetchIdentity();
  if (!identity) {
    await clearRobloxCookies();
    await restoreCookies(previous);
    if (previousIdentity) {
      const accounts = await getAccounts();
      const back = accounts.find((a) => a.userId === previousIdentity.userId);
      if (back) await setActiveId(back.id);
    }
    throw failures.length
      ? fail('errCookieRejected', failures.length)
      : fail('errCookieInvalid');
  }

  const cookies = await snapshotCookies();
  const { account, created } = await upsertAccount(identity, cookies, groupId);
  await setActiveId(account.id);
  return { account, created };
}

async function switchAccount(id) {
  const accounts = await getAccounts();
  const target = accounts.find((a) => a.id === id);
  if (!target) throw fail('errNoAccount');
  if (!target.cookies?.length) throw fail('errNoCookies');

  const previous = await snapshotCookies();
  const previousIdentity = await fetchIdentity();

  await clearRobloxCookies();
  const failures = await restoreCookies(target.cookies);
  const identity = await fetchIdentity();

  if (!identity) {
    target.status = 'expired';
    target.lastChecked = Date.now();
    await saveAccounts(accounts);
    await clearRobloxCookies();
    await restoreCookies(previous);
    if (previousIdentity) {
      const back = accounts.find((a) => a.userId === previousIdentity.userId);
      if (back) await setActiveId(back.id);
    }
    throw failures.length
      ? fail('errSwitchRejected', failures.length)
      : fail('errSwitchExpired');
  }

  target.username = identity.username;
  target.displayName = identity.displayName;
  target.userId = identity.userId;
  target.status = 'ok';
  target.lastChecked = Date.now();
  target.updatedAt = Date.now();
  if (!target.avatar) target.avatar = await fetchAvatar(identity.userId);
  await saveAccounts(accounts);
  await setActiveId(target.id);

  const reloaded = await reloadRobloxTabs();
  return { account: target, reloaded };
}

const WARNING_MARKER = /_?\|WARNING:[\s\S]*?\|_/g;
const COOKIE_NAME = /^\.?[A-Za-z0-9_]+$/;

/**
 * แยกข้อความที่วางมาเป็นรายการค่า .ROBLOSECURITY
 * รองรับ: ขึ้นบรรทัดใหม่, เว้นวรรค, คั่นด้วย "|", ต่อกันด้วย marker ของ Roblox,
 * และสตริงคุกกี้แบบ `name=value; ...`
 */
function extractSecurityTokens(raw) {
  const tokens = [];
  const push = (value) => {
    const token = String(value || '').trim();
    if (token.length >= 100 && !tokens.includes(token)) tokens.push(token);
  };

  // ตัด marker ทิ้งโดยใช้มันเป็นตัวคั่นไปในตัว
  for (const chunk of String(raw || '').split(WARNING_MARKER)) {
    for (const piece of chunk.split(/[\s|]+/)) {
      const line = piece.trim();
      if (!line) continue;

      const head = line.slice(0, line.indexOf('='));
      if (line.includes('=') && COOKIE_NAME.test(head.trim())) {
        for (const part of line.split(';')) {
          const pair = part.trim();
          const index = pair.indexOf('=');
          if (index < 1) continue;
          if (pair.slice(0, index).trim() !== '.ROBLOSECURITY') continue;
          push(pair.slice(index + 1));
        }
        continue;
      }

      push(line);
    }
  }

  return tokens;
}

function securityCookie(value) {
  return {
    name: '.ROBLOSECURITY',
    value,
    domain: '.roblox.com',
    path: '/',
    secure: true,
    httpOnly: true,
    sameSite: 'no_restriction',
    expirationDate: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365,
  };
}

async function addAccountsFromText(raw, groupId = null) {
  const tokens = extractSecurityTokens(raw);
  if (!tokens.length) throw fail('errNoSecurity');

  const previous = await snapshotCookies();
  const previousIdentity = await fetchIdentity();
  const result = { added: 0, updated: 0, failed: [] };

  for (let index = 0; index < tokens.length; index += 1) {
    await clearRobloxCookies();
    await restoreCookies([securityCookie(tokens[index])]);
    const identity = await fetchIdentity();
    if (!identity) {
      result.failed.push(index + 1);
      continue;
    }
    const cookies = await snapshotCookies();
    const { created } = await upsertAccount(identity, cookies, groupId);
    if (created) result.added += 1;
    else result.updated += 1;
  }

  await clearRobloxCookies();
  await restoreCookies(previous);
  if (previousIdentity) {
    const accounts = await getAccounts();
    const back = accounts.find((a) => a.userId === previousIdentity.userId);
    if (back) await setActiveId(back.id);
  }
  await reloadRobloxTabs();
  return result;
}

async function copyAllSecurity() {
  const accounts = await getAccounts();
  const lines = accounts
    .map((account) => account.cookies?.find((cookie) => cookie.name === '.ROBLOSECURITY')?.value)
    .filter(Boolean);
  if (!lines.length) throw fail('errNoAccounts');
  return lines.join('\n');
}

async function copySelected(ids) {
  const set = new Set(ids || []);
  const accounts = (await getAccounts()).filter((account) => set.has(account.id));
  const lines = accounts
    .map((account) => account.cookies?.find((cookie) => cookie.name === '.ROBLOSECURITY')?.value)
    .filter(Boolean);
  if (!lines.length) throw fail('errNoCookies');
  return lines.join('\n');
}

async function exportSelected(ids) {
  const set = new Set(ids || []);
  const accounts = (await getAccounts()).filter((account) => set.has(account.id));
  if (!accounts.length) throw fail('errNoAccount');
  const groups = (await getGroups()).filter((group) =>
    accounts.some((account) => account.groupId === group.id),
  );
  return { app: 'roxswap', version: 1, exportedAt: Date.now(), groups, accounts };
}

async function deleteAccount(id) {
  const accounts = await getAccounts();
  const next = accounts.filter((a) => a.id !== id);
  await saveAccounts(next);
  if ((await getActiveId()) === id) {
    await chrome.storage.local.remove(ACTIVE_KEY);
  }
  return next.length;
}

async function deleteMany(ids) {
  const set = new Set(ids || []);
  const accounts = await getAccounts();
  const next = accounts.filter((a) => !set.has(a.id));
  await saveAccounts(next);
  const activeId = await getActiveId();
  if (activeId && set.has(activeId)) {
    await chrome.storage.local.remove(ACTIVE_KEY);
  }
  return next.length;
}

async function toggleFavorite(id) {
  const accounts = await getAccounts();
  const account = accounts.find((a) => a.id === id);
  if (!account) throw fail('errNoAccount');
  account.favorite = !account.favorite;
  await saveAccounts(accounts);
  return account;
}

async function renameAccount(id, displayName) {
  const accounts = await getAccounts();
  const account = accounts.find((a) => a.id === id);
  if (!account) throw fail('errNoAccount');
  account.displayName = String(displayName || '').trim() || account.username;
  await saveAccounts(accounts);
  return account;
}

async function setNote(id, note) {
  const accounts = await getAccounts();
  const account = accounts.find((a) => a.id === id);
  if (!account) throw fail('errNoAccount');
  account.note = String(note || '').slice(0, 160);
  await saveAccounts(accounts);
  return account;
}

/* ---------------------------------- groups -------------------------------- */

async function createGroup(name, color) {
  const label = String(name || '').trim().slice(0, 32);
  if (!label) throw fail('errGroupName');
  const groups = await getGroups();
  if (groups.some((g) => g.name.toLowerCase() === label.toLowerCase())) {
    throw fail('errGroupExists');
  }
  const group = {
    id: newId(),
    name: label,
    color: color || GROUP_COLORS[groups.length % GROUP_COLORS.length],
    createdAt: Date.now(),
  };
  groups.push(group);
  await saveGroups(groups);
  return group;
}

async function renameGroup(id, name) {
  const label = String(name || '').trim().slice(0, 32);
  if (!label) throw fail('errGroupName');
  const groups = await getGroups();
  const group = groups.find((g) => g.id === id);
  if (!group) throw fail('errNoGroup');
  if (groups.some((g) => g.id !== id && g.name.toLowerCase() === label.toLowerCase())) {
    throw fail('errGroupExists');
  }
  group.name = label;
  await saveGroups(groups);
  return group;
}

async function deleteGroup(id) {
  const groups = await getGroups();
  const next = groups.filter((g) => g.id !== id);
  if (next.length === groups.length) throw fail('errNoGroup');
  await saveGroups(next);
  const accounts = await getAccounts();
  for (const account of accounts) {
    if (account.groupId === id) account.groupId = null;
  }
  await saveAccounts(accounts);
  return next.length;
}

async function assignGroup(ids, groupId) {
  const set = new Set(ids || []);
  const accounts = await getAccounts();
  let changed = 0;
  for (const account of accounts) {
    if (!set.has(account.id)) continue;
    account.groupId = groupId || null;
    changed += 1;
  }
  await saveAccounts(accounts);
  return changed;
}

/* ------------------------------- health check ----------------------------- */

async function checkAll() {
  const accounts = await getAccounts();
  if (!accounts.length) {
    await chrome.storage.local.remove(PROGRESS_KEY);
    return { ok: 0, bad: 0 };
  }

  const original = await snapshotCookies();
  const originalIdentity = await fetchIdentity();

  await chrome.storage.local.set({
    [PROGRESS_KEY]: { total: accounts.length, done: 0, running: true, ok: 0, bad: 0 },
  });

  let ok = 0;
  let bad = 0;
  try {
    for (let index = 0; index < accounts.length; index += 1) {
      const account = accounts[index];
      await clearRobloxCookies();
      await restoreCookies(account.cookies || []);
      const identity = await fetchIdentity();
      const valid = Boolean(identity && identity.userId === account.userId);
      account.status = valid ? 'ok' : 'expired';
      account.lastChecked = Date.now();
      if (valid) ok += 1;
      else bad += 1;
      await chrome.storage.local.set({
        [PROGRESS_KEY]: {
          total: accounts.length,
          done: index + 1,
          running: true,
          ok,
          bad,
        },
      });
    }
  } finally {
    await clearRobloxCookies();
    await restoreCookies(original);
    const back = originalIdentity
      ? accounts.find((a) => a.userId === originalIdentity.userId)
      : null;
    await saveAccounts(accounts);
    if (back) await setActiveId(back.id);
    await chrome.storage.local.set({
      [PROGRESS_KEY]: {
        total: accounts.length,
        done: accounts.length,
        running: false,
        ok,
        bad,
      },
    });
    await reloadRobloxTabs();
  }
  return { ok, bad };
}

/* ---------------------------------- repair -------------------------------- */

async function startRepair(id) {
  const accounts = await getAccounts();
  const account = accounts.find((a) => a.id === id);
  if (!account) throw fail('errNoAccount');
  await chrome.storage.local.set({ [REPAIR_KEY]: id });
  await chrome.tabs.create({ url: `https://www.roblox.com/users/${account.userId}/profile` });
  return account.displayName;
}

async function finishRepair() {
  const id = (await chrome.storage.local.get(REPAIR_KEY))[REPAIR_KEY];
  if (!id) throw fail('errNoRepair');
  const accounts = await getAccounts();
  const account = accounts.find((a) => a.id === id);
  if (!account) throw fail('errNoAccount');

  const identity = await fetchIdentity();
  if (!identity) throw fail('errNotLoggedIn');
  if (identity.userId !== account.userId) throw fail('errRepairMismatch', identity.username);

  account.cookies = await snapshotCookies();
  account.status = 'ok';
  account.lastChecked = Date.now();
  account.updatedAt = Date.now();
  await saveAccounts(accounts);
  await chrome.storage.local.remove(REPAIR_KEY);
  await setActiveId(account.id);
  await reloadRobloxTabs();
  return account;
}

async function cancelRepair() {
  await chrome.storage.local.remove(REPAIR_KEY);
  return true;
}

/* ------------------------------- auto check ------------------------------- */

async function autoCheckEnabled() {
  const stored = (await chrome.storage.local.get('autoCheck')).autoCheck;
  return stored !== false;
}

async function ensureAlarm() {
  if (!(await autoCheckEnabled())) {
    await chrome.alarms.clear(ALARM_NAME);
    return;
  }
  const existing = await chrome.alarms.get(ALARM_NAME);
  if (!existing) {
    chrome.alarms.create(ALARM_NAME, {
      delayInMinutes: 5,
      periodInMinutes: CHECK_INTERVAL_MINUTES,
    });
  }
}

async function runAutoCheck() {
  if (!(await autoCheckEnabled())) return;
  const accounts = await getAccounts();
  if (!accounts.length) return;
  if ((await chrome.storage.local.get(REPAIR_KEY))[REPAIR_KEY]) return;
  await checkAll();
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== ALARM_NAME) return;
  serialized(() => runAutoCheck()).catch(() => {});
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarm();
});

/* ------------------------------ import / export --------------------------- */

async function exportData() {
  const accounts = await getAccounts();
  const groups = await getGroups();
  return {
    app: 'roxswap',
    version: 1,
    exportedAt: Date.now(),
    groups,
    accounts,
  };
}

async function importData(payload, mode = 'merge') {
  const parsed = typeof payload === 'string' ? JSON.parse(payload) : payload;
  if (!parsed || parsed.app !== 'roxswap' || !Array.isArray(parsed.accounts)) {
    throw fail('errBadBackup');
  }

  const incomingGroups = Array.isArray(parsed.groups) ? parsed.groups : [];
  const groups = mode === 'replace' ? [] : await getGroups();
  const groupMap = new Map();

  for (const group of incomingGroups) {
    if (!group?.name) continue;
    const found = groups.find((g) => g.name === group.name);
    if (found) {
      groupMap.set(group.id, found.id);
      continue;
    }
    const created = {
      id: newId(),
      name: String(group.name).slice(0, 32),
      color: group.color || GROUP_COLORS[groups.length % GROUP_COLORS.length],
      createdAt: Date.now(),
    };
    groups.push(created);
    groupMap.set(group.id, created.id);
  }
  await saveGroups(groups);

  const accounts = mode === 'replace' ? [] : await getAccounts();
  let added = 0;
  let updated = 0;

  for (const raw of parsed.accounts) {
    if (!raw?.userId || !Array.isArray(raw.cookies) || !raw.cookies.length) continue;
    const existing = accounts.find((a) => a.userId === String(raw.userId));
    const mappedGroup = raw.groupId ? groupMap.get(raw.groupId) ?? null : null;
    if (existing) {
      existing.cookies = raw.cookies;
      existing.displayName = raw.displayName || existing.displayName;
      existing.username = raw.username || existing.username;
      existing.note = raw.note ?? existing.note;
      existing.favorite = Boolean(raw.favorite);
      existing.groupId = mappedGroup;
      existing.status = 'unknown';
      updated += 1;
      continue;
    }
    accounts.push({
      id: newId(),
      userId: String(raw.userId),
      username: String(raw.username || ''),
      displayName: String(raw.displayName || raw.username || ''),
      avatar: raw.avatar || '',
      cookies: raw.cookies,
      favorite: Boolean(raw.favorite),
      groupId: mappedGroup,
      note: String(raw.note || ''),
      status: 'unknown',
      createdAt: raw.createdAt || Date.now(),
    });
    added += 1;
  }

  await saveAccounts(accounts);
  if (mode === 'replace') {
    await chrome.storage.local.remove(ACTIVE_KEY);
  }
  return { added, updated, groups: groups.length };
}

function cookieHeader(cookies) {
  return cookies
    .filter((c) => {
      const domain = String(c.domain || '');
      return domain === ROOT_DOMAIN || domain.endsWith(`.${ROOT_DOMAIN}`);
    })
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');
}

async function copyCookie(id) {
  const accounts = await getAccounts();
  const account = accounts.find((a) => a.id === id);
  if (!account) throw fail('errNoAccount');
  const text = cookieHeader(account.cookies);
  if (!text) throw fail('errNoCookies');
  return text;
}

async function avatarFor(id) {
  const accounts = await getAccounts();
  const account = accounts.find((a) => a.id === id);
  if (!account) throw fail('errNoAccount');
  const url = await fetchAvatar(account.userId);
  if (url && url !== account.avatar) {
    account.avatar = url;
    await saveAccounts(accounts);
  }
  return url;
}

async function listAccounts() {
  const accounts = await getAccounts();
  const groups = await getGroups();
  const activeId = await getActiveId();
  const extra = await chrome.storage.local.get([PROGRESS_KEY, REPAIR_KEY]);
  const progress = extra[PROGRESS_KEY] ?? null;
  const repairingId = extra[REPAIR_KEY] ?? null;
  return {
    accounts: accounts.map((a) => ({
      id: a.id,
      userId: a.userId,
      username: a.username,
      displayName: a.displayName,
      avatar: a.avatar,
      favorite: Boolean(a.favorite),
      groupId: a.groupId ?? null,
      note: a.note || '',
      status: a.status || 'unknown',
      createdAt: a.createdAt,
      updatedAt: a.updatedAt || null,
    })),
    groups,
    activeId,
    progress,
    repairingId,
  };
}

async function detectCurrent() {
  const identity = await fetchIdentity();
  if (!identity) return null;
  const accounts = await getAccounts();
  const match = accounts.find((a) => a.userId === identity.userId);
  return { identity, accountId: match?.id ?? null };
}

async function openProfile(id) {
  const accounts = await getAccounts();
  const account = accounts.find((a) => a.id === id);
  if (!account) throw fail('errNoAccount');
  await chrome.tabs.create({ url: `https://www.roblox.com/users/${account.userId}/profile` });
  return account.userId;
}

async function clearAll() {
  await chrome.storage.local.remove([STORE_KEY, GROUP_KEY, ACTIVE_KEY, PROGRESS_KEY]);
  return true;
}

/* -------------------------------- messaging ------------------------------- */

const handlers = {
  list: () => listAccounts(),
  detect: () => detectCurrent(),
  addCurrent: (msg) => addCurrentAccount(msg.groupId),
  addCookie: (msg) => serialized(() => addAccountFromCookie(msg.cookie, msg.groupId)),
  addBulk: (msg) => serialized(() => addAccountsFromText(msg.text, msg.groupId)),
  copyAll: () => copyAllSecurity(),
  copySelected: (msg) => copySelected(msg.ids),
  exportSelected: (msg) => exportSelected(msg.ids),
  switch: (msg) => serialized(() => switchAccount(msg.id)),
  remove: (msg) => deleteAccount(msg.id),
  removeMany: (msg) => deleteMany(msg.ids),
  favorite: (msg) => toggleFavorite(msg.id),
  rename: (msg) => renameAccount(msg.id, msg.displayName),
  note: (msg) => setNote(msg.id, msg.note),
  copy: (msg) => copyCookie(msg.id),
  avatar: (msg) => avatarFor(msg.id),
  refresh: () => reloadRobloxTabs(),
  openProfile: (msg) => openProfile(msg.id),
  createGroup: (msg) => createGroup(msg.name, msg.color),
  renameGroup: (msg) => renameGroup(msg.id, msg.name),
  deleteGroup: (msg) => deleteGroup(msg.id),
  assignGroup: (msg) => assignGroup(msg.ids, msg.groupId),
  checkAll: () => serialized(() => checkAll()),
  export: () => exportData(),
  import: (msg) => importData(msg.payload, msg.mode),
  clearAll: () => clearAll(),
  repair: (msg) => serialized(() => startRepair(msg.id)),
  repairSave: () => serialized(() => finishRepair()),
  repairCancel: () => cancelRepair(),
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handler = handlers[message?.type];
  if (!handler) return false;
  Promise.resolve()
    .then(() => handler(message))
    .then((data) => sendResponse({ ok: true, data }))
    .catch((error) => {
      if (error?.code) sendResponse({ ok: false, error: { code: error.code, subs: error.subs ?? [] } });
      else sendResponse({ ok: false, error: { text: error?.message || String(error) } });
    });
  return true;
});

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    await chrome.storage.local.set({ installedAt: Date.now() });
  }
  await ensureAlarm();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.autoCheck) ensureAlarm();
});
