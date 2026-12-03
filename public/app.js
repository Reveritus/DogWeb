const FONT_MAP = {
  gothic: "'Lucida Console', 'Consolas', 'DejaVu Sans Mono', monospace",
  ptmono: "'Courier New', 'Courier', 'Liberation Mono', monospace",
  ibm: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
  system: "'Georgia', 'Times New Roman', serif",
  consolas: "'Consolas', 'Menlo', 'Monaco', 'Ubuntu Mono', monospace",
  tahoma: "'Tahoma', 'Geneva', sans-serif",
  verdana: "'Verdana', 'DejaVu Sans', sans-serif",
  trebuchet: "'Trebuchet MS', 'Helvetica Neue', sans-serif",
  palatino: "'Palatino Linotype', 'Book Antiqua', 'Palatino', serif",
  impact: "'Arial Narrow', 'Roboto Condensed', 'Liberation Sans Narrow', sans-serif"
};


let globalOnlyUnread = localStorage.getItem('gw_only_unread') === '1';

function onGlobalOnlyUnreadChange(val) {
  globalOnlyUnread = Boolean(val);
  localStorage.setItem('gw_only_unread', globalOnlyUnread ? '1' : '0');
  renderAreas();
  if (currentArea) renderAreaMsgs();
  if (Array.isArray(netmailMsgs)) renderNetmail();
}

async function markCurrentSectionRead() {
  if (!document.getElementById('areaMsgsView').classList.contains('hidden') && currentArea) {
    await markAllAreaRead();
    showToast('Эха ' + currentArea.name + ' отмечена прочитанной');
  } else if (!document.getElementById('netmailView').classList.contains('hidden')) {
    markAllNetmailRead();
    showToast('Все письма Netmail отмечены прочитанными');
  } else if (!document.getElementById('areasView').classList.contains('hidden')) {
    for (const a of (areas || [])) {
      if (Number(a.unread_msgs || 0) > 0 && a.max_id) {
        a.last_read_id = a.max_id;
        a.unread_msgs = 0;
        saveEchoForcedUnreadSet(a.id, new Set());
        if (navigator.onLine) {
          api('/api/areas/' + a.id + '/read', { method: 'POST', body: JSON.stringify({ last_id: a.max_id }) }).catch(() => {});
        }
      }
    }
    renderAreas();
    showToast('Все эхоконференции отмечены прочитанными');
  } else if (!document.getElementById('readView').classList.contains('hidden')) {
    if (currentArea) {
      await markAllAreaRead();
      showToast('Эха ' + currentArea.name + ' отмечена прочитанной');
    } else {
      markAllNetmailRead();
      showToast('Все письма Netmail отмечены прочитанными');
    }
  }
}

function toggleSettingsMenu(e) {
  if (e) e.stopPropagation();
  const m = document.getElementById("settingsMenu");
  if (m) m.classList.toggle("hidden");
}
function closeSettingsMenu() {
  const m = document.getElementById("settingsMenu");
  if (m) m.classList.add("hidden");
}
document.addEventListener("click", e => {
  const w = document.getElementById("settingsWrap");
  if (w && !w.contains(e.target)) closeSettingsMenu();
});
function toggleFontPanel() { document.getElementById('fontPanel').classList.toggle('hidden'); }
function applyFontSettings() {
  const cfg = JSON.parse(localStorage.getItem('gw_font_cfg') || '{"family":"gothic","size":"18","tall":"1.15"}');
  const ff = FONT_MAP[cfg.family] || FONT_MAP.gothic; document.documentElement.style.setProperty('--gw-font', ff); document.body.style.fontFamily = ff;
  document.documentElement.style.setProperty('--gw-size', (cfg.size || '18') + 'px');
  document.documentElement.style.setProperty('--gw-tall', cfg.tall || '1.15');
  if (document.getElementById('cfgFontFamily')) document.getElementById('cfgFontFamily').value = cfg.family || 'gothic';
  if (document.getElementById('cfgFontSize')) document.getElementById('cfgFontSize').value = cfg.size || '18';
  if (document.getElementById('cfgFontTall')) document.getElementById('cfgFontTall').value = cfg.tall || '1.15';
}
function saveFontSettings() {
  localStorage.setItem('gw_font_cfg', JSON.stringify({
    family: document.getElementById('cfgFontFamily').value,
    size: document.getElementById('cfgFontSize').value,
    tall: document.getElementById('cfgFontTall').value
  }));
  applyFontSettings(); if(document.getElementById("globalOnlyUnread")) document.getElementById("globalOnlyUnread").checked = globalOnlyUnread; if(document.getElementById("globalSortSelect")) document.getElementById("globalSortSelect").value = echoSortMode;
}

const DB_NAME = 'goldweb_offline_db';
let idb = null;
function openIdb() {
  return new Promise(resolve => {
    if (!window.indexedDB) return resolve(null);
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('areas')) db.createObjectStore('areas', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('messages')) {
        const st = db.createObjectStore('messages', { keyPath: 'id' });
        st.createIndex('echoarea_id', 'echoarea_id', { unique: false });
      }
      if (!db.objectStoreNames.contains('netmail')) db.createObjectStore('netmail', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'qid', autoIncrement: true });
      if (!db.objectStoreNames.contains('pending')) db.createObjectStore('pending', { keyPath: 'local_id' });
    };
    req.onsuccess = () => { idb = req.result; resolve(idb); };
    req.onerror = () => resolve(null);
  });
}
function idbPutAll(store, items) {
  return new Promise(r => { if (!idb || !items || !items.length) return r(); const tx = idb.transaction(store, 'readwrite'); const st = tx.objectStore(store); items.forEach(i => { try { if (i && i.id != null) st.put(Object.assign({}, i, { id: Number(i.id) }, i.echoarea_id != null ? { echoarea_id: Number(i.echoarea_id) } : {})); } catch (e) {} }); tx.oncomplete = r; tx.onerror = r; });
}
function idbGetAll(store) {
  return new Promise(r => { if (!idb) return r([]); const tx = idb.transaction(store, 'readonly'); const req = tx.objectStore(store).getAll(); req.onsuccess = () => r(req.result || []); req.onerror = () => r([]); });
}
function idbGetByArea(areaId) {
  return new Promise(r => {
    if (!idb) return r([]);
    const tx = idb.transaction('messages', 'readonly');
    const idx = tx.objectStore('messages').index('echoarea_id');
    const rNum = idx.getAll(Number(areaId));
    rNum.onsuccess = () => {
      if (rNum.result && rNum.result.length) return r(rNum.result.sort((a, b) => Number(a.id) - Number(b.id)));
      const rStr = idx.getAll(String(areaId));
      rStr.onsuccess = () => r((rStr.result || []).sort((a, b) => Number(a.id) - Number(b.id)));
      rStr.onerror = () => r([]);
    };
    rNum.onerror = () => r([]);
  });
}
function idbAddOutbox(item) {
  return new Promise(r => { if (!idb) return r(); const tx = idb.transaction('outbox', 'readwrite'); tx.objectStore('outbox').add(item); tx.oncomplete = r; });
}
function idbDeleteOutbox(qid) {
  return new Promise(r => { if (!idb) return r(); const tx = idb.transaction('outbox', 'readwrite'); tx.objectStore('outbox').delete(qid); tx.oncomplete = r; });
}
function idbSavePending(m) {
  return new Promise(r => { if (!idb) return r(); const tx = idb.transaction('pending', 'readwrite'); tx.objectStore('pending').put(m); tx.oncomplete = r; });
}
async function mergePending(areaId, list) {
  const all = await idbGetAll('pending');
  const ids = new Set(list.map(m => String(m.msgid || '').trim()).filter(Boolean));
  const keep = [];
  for (const p of all.filter(x => Number(x.echoarea_id) === Number(areaId))) {
    if (p.msgid && ids.has(String(p.msgid).trim())) {
      const tx = idb.transaction('pending', 'readwrite'); tx.objectStore('pending').delete(p.local_id);
    } else keep.push(p);
  }
  return list.concat(keep);
}
let token = localStorage.getItem('gw_token') || '';
let currentUser = JSON.parse(localStorage.getItem('gw_user') || 'null');
let areas = [], currentArea = null, currentMsgs = [], currentMsgIdx = -1;
let netmailMsgs = [], showKludges = false, composeMode = 'echo', replyMsgObj = null, afLinks = [], afAreasList = [];

async function api(url, opts) {
  opts = opts || {};
  opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(url, opts);
  if (res.status === 401 && url !== '/api/login') { logout(true); throw new Error('Сессия истекла'); }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Ошибка запроса');
  return data;
}

function updateOnlineIndicator() {
  const el = document.getElementById('netStatus');
  if (navigator.onLine) { el.textContent = '● Online'; el.className = 'status-pill online'; flushOutbox(); setTimeout(autoCacheUnreadAreas, 2000); }
  else { el.textContent = '● Offline'; el.className = 'status-pill offline'; }
}
window.addEventListener('online', updateOnlineIndicator);
window.addEventListener('offline', updateOnlineIndicator);

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function doLogin() {
  const errEl = document.getElementById("loginErr");
  const uVal = document.getElementById("loginUser").value.trim();
  const pVal = document.getElementById("loginPass").value;
  errEl.style.color = "var(--cyan)"; errEl.textContent = "Проверка...";
  try {
    const data = await api("/api/login", { method: "POST", body: JSON.stringify({ username: uVal, password: pVal }) });
    token = data.token; currentUser = data.user;
    localStorage.setItem("gw_token", token); localStorage.setItem("gw_user", JSON.stringify(currentUser));
    const h = await sha256Hex(uVal + ":" + pVal);
    localStorage.setItem("gw_offline_auth", JSON.stringify({ h, token, user: currentUser }));
    errEl.textContent = ""; enterApp();
  } catch (e) {
    try {
      const saved = JSON.parse(localStorage.getItem("gw_offline_auth") || "null");
      if (saved && saved.h === await sha256Hex(uVal + ":" + pVal)) {
        token = saved.token; currentUser = saved.user;
        localStorage.setItem("gw_token", token); localStorage.setItem("gw_user", JSON.stringify(currentUser));
        errEl.textContent = ""; return enterApp();
      }
    } catch (ignored) {}
    errEl.style.color = "var(--red)"; errEl.textContent = navigator.onLine ? e.message : "Нет сети и нет сохранённого офлайн-профиля";
  }
}

function logout(force) {
  if (!force && !navigator.onLine && !confirm("Вы офлайн. Выйти на экран входа?")) return;
  token = ""; currentUser = null; localStorage.removeItem("gw_token"); localStorage.removeItem("gw_user"); location.reload();
}

async function enterApp() {
  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('mainNav').style.display = 'flex';
  document.getElementById('btnSyncOffline').style.display = 'inline-block';
  const sw = document.getElementById('settingsWrap'); if (sw) sw.style.display = 'inline-block';
  const postInfo = (currentUser.post_ftn_address && currentUser.post_ftn_address !== currentUser.ftn_address) ? (' → пост: ' + currentUser.post_ftn_address) : '';
  document.getElementById('userAddr').textContent = '[' + currentUser.ftn_name + ' | ' + currentUser.ftn_address + postInfo + ']';
  if (currentUser.is_admin) document.getElementById('tabUsers').classList.remove('hidden');
  await updateOutboxBadge();
  await updateOfflineCacheBadge("all");
  if (navigator.onLine) api("/api/netmail").then(l => { netmailMsgs = l; updateNetmailBadge(l); }).catch(() => {});
  switchTab('areas');
}

function hideAllViews() {
  ['areasView', 'areaMsgsView', 'readView', 'composeView', 'netmailView', 'areafixView', 'outboxView', 'usersView', 'profileView'].forEach(id => document.getElementById(id).classList.add('hidden'));
  ['tabAreas', 'tabNetmail', 'tabAreafix', 'tabOutbox', 'tabUsers'].forEach(id => document.getElementById(id).classList.remove('active'));
}

async function switchTab(tab) {
  hideAllViews();
  if (tab === 'areas') { updateOfflineCacheBadge('all'); document.getElementById('tabAreas').classList.add('active'); document.getElementById('areasView').classList.remove('hidden'); await loadAreas(); }
  else if (tab === 'netmail') { updateOfflineCacheBadge('netmail'); document.getElementById('tabNetmail').classList.add('active'); document.getElementById('netmailView').classList.remove('hidden'); await loadNetmail(); setNmFilter('in'); }
  else if (tab === 'areafix') { updateOfflineCacheBadge('all'); document.getElementById('tabAreafix').classList.add('active'); document.getElementById('areafixView').classList.remove('hidden'); await loadAreafix(); }
  else if (tab === 'outbox') { updateOfflineCacheBadge('all'); document.getElementById('tabOutbox').classList.add('active'); document.getElementById('outboxView').classList.remove('hidden'); await renderOutbox(); }
  else if (tab === 'profile') { updateOfflineCacheBadge('all'); document.getElementById('profileView').classList.remove('hidden'); await openProfile(); }
  else if (tab === 'users') { updateOfflineCacheBadge('all'); document.getElementById('tabUsers').classList.add('active'); document.getElementById('usersView').classList.remove('hidden'); await loadUsers(); }
}

async function loadAreas() {
  const cached = await idbGetAll("areas");
  if (cached.length) { areas = cached; renderAreas(); }
  try {
    areas = await api("/api/areas");
    idbPutAll("areas", areas);
    renderAreas();
    setTimeout(autoCacheUnreadAreas, 1200);
  } catch (e) {
    if (!areas.length) document.getElementById("areasList").innerHTML = "<div style=\"padding:12px;color:var(--red);\">Ошибка загрузки эх: " + esc(e.message) + "</div>";
  }
}

function renderAreas() {
  const filter = document.getElementById('areaFilter').value.trim().toLowerCase();
  const onlyUnread = globalOnlyUnread;
  const list = document.getElementById('areasList');
  const filtered = areas.filter(a => (!filter || a.name.toLowerCase().includes(filter) || (a.description || '').toLowerCase().includes(filter)) && (!onlyUnread || (a.unread_msgs && a.unread_msgs > 0)));
  if (!filtered.length) { list.innerHTML = '<div style="padding:12px;color:var(--muted);">Нет эхоконференций по фильтру.</div>'; return; }
  list.innerHTML = filtered.map(a => '<div class="area-row" onclick="openArea(' + a.id + ')"><div><div class="area-name">' + esc(a.name) + (a.can_write !== false ? ' <span style="color:var(--green,#4caf50);font-size:0.8em;">[RW]</span>' : ' <span style="color:var(--muted);font-size:0.8em;">[RO]</span>') + '</div><div class="area-desc">' + esc(a.description || '') + '</div></div><span class="badge ' + (a.unread_msgs > 0 ? '' : 'zero') + '">' + (a.unread_msgs || 0) + ' / ' + (a.total_msgs || 0) + '</span></div>').join('');
}
async function openArea(areaId) {
  currentArea = areas.find(a => Number(a.id) === Number(areaId)); expandedEchoThreads.clear();
  if (!currentArea) return;
  hideAllViews(); document.getElementById("areaMsgsView").classList.remove("hidden");
  document.getElementById("currentAreaTitle").textContent = currentArea.name;
  currentMsgs = await mergePending(areaId, await idbGetByArea(areaId));
  renderAreaMsgs();
  updateOfflineCacheBadge('echo', areaId);
  if (navigator.onLine) {
    try {
      const fresh = await api("/api/areas/" + areaId + "/messages?limit=150");
      await idbPutAll("messages", fresh);
      updateOfflineCacheBadge("echo", areaId);
      if (currentArea && Number(currentArea.id) === Number(areaId)) {
        currentMsgs = await mergePending(areaId, fresh);
        renderAreaMsgs();
      }
    } catch (e) {}
  }
}


function getEchoForcedUnreadSet(areaId) {
  try { return new Set(JSON.parse(localStorage.getItem('gw_unread_echo_' + (currentUser ? currentUser.id : 0) + '_' + areaId) || '[]').map(Number)); }
  catch (e) { return new Set(); }
}
function saveEchoForcedUnreadSet(areaId, setObj) {
  localStorage.setItem('gw_unread_echo_' + (currentUser ? currentUser.id : 0) + '_' + areaId, JSON.stringify([...setObj].slice(-500)));
}
function isEchoMsgUnread(m, lr, forcedSet) {
  return !m.is_pending && (Number(m.id) > lr || forcedSet.has(Number(m.id)));
}

let echoSortMode = localStorage.getItem('gw_echo_sort') || 'newest';
let nmSortMode = localStorage.getItem('gw_nm_sort') || 'newest';


function changeGlobalSortMode(val) {
  echoSortMode = val;
  nmSortMode = val;
  localStorage.setItem('gw_echo_sort', val);
  localStorage.setItem('gw_nm_sort', val);
  if (currentArea) renderAreaMsgs();
  if (Array.isArray(netmailMsgs)) renderNetmail();
}

function changeSortMode(scope, val) {
  if (scope === 'echo') {
    echoSortMode = val;
    localStorage.setItem('gw_echo_sort', val);
    renderAreaMsgs();
  } else {
    nmSortMode = val;
    localStorage.setItem('gw_nm_sort', val);
    renderNetmail();
  }
}

function sortMsgItems(items, mode) {
  const arr = items.slice();
  if (mode === 'oldest') {
    return arr.sort((a, b) => Number(a.m.id || 0) - Number(b.m.id || 0));
  }
  if (mode === 'date_desc') {
    return arr.sort((a, b) => Number(b.m.date || 0) - Number(a.m.date || 0));
  }
  if (mode === 'subj') {
    return arr.sort((a, b) => {
      const sa = String(a.m.subject || '').replace(/^(re(\[\d+\])?:\s*)+/i, '').trim();
      const sb = String(b.m.subject || '').replace(/^(re(\[\d+\])?:\s*)+/i, '').trim();
      return sa.localeCompare(sb, 'ru') || (Number(b.m.id || 0) - Number(a.m.id || 0));
    });
  }
  // newest (по умолчанию: сначала новые)
  return arr.sort((a, b) => Number(b.m.id || 0) - Number(a.m.id || 0));
}

function sortThreadGroups(entries, mode) {
  return entries.sort((a, b) => {
    const itemsA = a[1], itemsB = b[1];
    if (mode === 'subj') {
      return a[0].localeCompare(b[0], 'ru');
    }
    if (mode === 'oldest') {
      const minA = Math.min(...itemsA.map(x => Number(x.m.id || 0)));
      const minB = Math.min(...itemsB.map(x => Number(x.m.id || 0)));
      return minA - minB;
    }
    if (mode === 'date_desc') {
      const maxDateA = Math.max(...itemsA.map(x => Number(x.m.date || 0)));
      const maxDateB = Math.max(...itemsB.map(x => Number(x.m.date || 0)));
      return maxDateB - maxDateA;
    }
    // newest: по самому свежему сообщению в цепочке
    const maxA = Math.max(...itemsA.map(x => Number(x.m.id || 0)));
    const maxB = Math.max(...itemsB.map(x => Number(x.m.id || 0)));
    return maxB - maxA;
  });
}

let echoThreadMode = true, expandedEchoThreads = new Set(), echoSelectMode = false, selectedEchoIds = new Set();

function toggleEchoSelectMode() {
  echoSelectMode = !echoSelectMode;
  selectedEchoIds.clear();
  const btn = document.getElementById('btnEchoSelectMode');
  if (btn) { btn.classList.toggle('active', echoSelectMode); btn.textContent = echoSelectMode ? 'Отмена' : 'Выбрать...'; }
  updateEchoActionBtn();
  renderAreaMsgs();
}
function updateEchoActionBtn() {
  const b = document.getElementById('btnEchoMarkUnread');
  if (!b) return;
  b.classList.toggle('hidden', !echoSelectMode);
  b.textContent = 'Пометить непрочитанным (' + selectedEchoIds.size + ')';
}
function toggleEchoItemSelect(id, checked, e) {
  if (e) e.stopPropagation();
  id = Number(id);
  checked ? selectedEchoIds.add(id) : selectedEchoIds.delete(id);
  updateEchoActionBtn();
}
function toggleEchoGroupSelect(ids, checked, e) {
  if (e) e.stopPropagation();
  ids.forEach(id => checked ? selectedEchoIds.add(Number(id)) : selectedEchoIds.delete(Number(id)));
  updateEchoActionBtn();
  renderAreaMsgs();
}
function markSelectedEchoUnread() {
  if (!currentArea || !selectedEchoIds.size) return;
  const fSet = getEchoForcedUnreadSet(currentArea.id);
  selectedEchoIds.forEach(id => fSet.add(Number(id)));
  saveEchoForcedUnreadSet(currentArea.id, fSet);
  selectedEchoIds.clear();
  echoSelectMode = false;
  const btn = document.getElementById('btnEchoSelectMode');
  if (btn) { btn.classList.remove('active'); btn.textContent = 'Выбрать...'; }
  updateEchoActionBtn();
  renderAreaMsgs();
}
function toggleEchoThreadMode() {
  echoThreadMode = !echoThreadMode;
  const btn = document.getElementById('btnEchoThreads');
  if (btn) btn.classList.toggle('active', echoThreadMode);
  renderAreaMsgs();
}
function toggleEchoThread(key) {
  expandedEchoThreads.has(key) ? expandedEchoThreads.delete(key) : expandedEchoThreads.add(key);
  renderAreaMsgs();
}
function renderAreaMsgs() {
  const list = document.getElementById('msgsList');
  if (!currentMsgs.length) { list.innerHTML = '<div style="padding:12px;color:var(--muted);">В этой эхе пока нет сообщений.</div>'; return; }
  const lr = Number(currentArea.last_read_id || 0);
  const fSet = getEchoForcedUnreadSet(currentArea.id);
  const onlyUnread = globalOnlyUnread;

  const fmtMsg = (m, idx, indent) => {
    const unread = isEchoMsgUnread(m, lr, fSet);
    const dt = m.date ? new Date(Number(m.date)).toLocaleString('ru-RU', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '';
    const tag = m.is_pending ? '[⏳ Ожидает тоссинга] ' : '';
    const canSel = echoSelectMode && !m.is_pending;
    const cb = canSel ? '<input type="checkbox" ' + (selectedEchoIds.has(Number(m.id)) ? 'checked' : '') + ' onclick="toggleEchoItemSelect(' + Number(m.id) + ', this.checked, event)" style="width:18px;height:18px;margin:0 8px 0 0;flex-shrink:0;" />' : '';
    const click = canSel ? 'toggleEchoItemSelect(' + Number(m.id) + ', !selectedEchoIds.has(' + Number(m.id) + ')); renderAreaMsgs();' : 'openMessage(' + idx + ', \'echo\')';
    return '<div class="msg-row ' + (unread ? 'msg-unread' : '') + '" style="' + (indent ? 'padding-left:24px;border-left:2px solid var(--border);background:rgba(255,255,255,0.015);' : '') + '" onclick="' + click + '">' +
      '<div style="display:flex;align-items:center;overflow:hidden;text-overflow:ellipsis;flex:1;">' + cb +
        '<div style="overflow:hidden;text-overflow:ellipsis;"><div class="msg-subj">' + tag + (unread ? '● ' : '') + esc(m.subject || '(без темы)') + '</div><div class="area-desc">' + esc(m.from_name) + ' (' + esc(m.from_ftn_addr) + ') → ' + esc(m.to_name) + '</div></div>' +
      '</div><div class="area-desc" style="white-space:nowrap;">' + dt + '</div></div>';
  };

  if (!echoThreadMode) {
    const rows = sortMsgItems(currentMsgs.map((m, idx) => ({ m, idx })).filter(({ m }) => !onlyUnread || isEchoMsgUnread(m, lr, fSet)), echoSortMode);
    list.innerHTML = rows.length ? rows.map(({ m, idx }) => fmtMsg(m, idx, false)).join('') : '<div style="padding:12px;color:var(--muted);">Нет непрочитанных сообщений.</div>';
    return;
  }

  const groups = new Map();
  currentMsgs.forEach((m, idx) => {
    const k = String(m.subject || '(без темы)').replace(/^(re(\[\d+\])?:\s*)+/i, '').trim().toLowerCase() || '(без темы)';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push({ m, idx });
  });

  const rendered = sortThreadGroups([...groups.entries()], echoSortMode).map(([key, rawItems]) => {
    const items = sortMsgItems(rawItems, echoSortMode);
    const unreadCnt = items.filter(it => isEchoMsgUnread(it.m, lr, fSet)).length;
    if (onlyUnread && unreadCnt === 0) return '';
    if (items.length === 1) return fmtMsg(items[0].m, items[0].idx, false);
    const isOpen = expandedEchoThreads.has(key);
    const firstMsg = items[0].m, lastMsg = items[items.length - 1].m;
    const dt = lastMsg.date ? new Date(Number(lastMsg.date)).toLocaleString('ru-RU', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '';
    const safeKey = key.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const validIds = items.filter(it => !it.m.is_pending).map(it => Number(it.m.id));
    const allChecked = validIds.length > 0 && validIds.every(id => selectedEchoIds.has(id));
    const grpCb = (echoSelectMode && validIds.length > 0) ? '<input type="checkbox" ' + (allChecked ? 'checked' : '') + ' onclick="toggleEchoGroupSelect([' + validIds.join(',') + '], this.checked, event)" style="width:18px;height:18px;margin:0 8px 0 0;flex-shrink:0;" />' : '';
    const inner = onlyUnread ? items.filter(it => isEchoMsgUnread(it.m, lr, fSet)) : items;
    return '<div style="border-bottom:1px solid var(--border);"><div class="msg-row ' + (unreadCnt ? 'msg-unread' : '') + '" onclick="toggleEchoThread(\'' + safeKey + '\')" style="background:rgba(255,255,255,0.03);">' +
      '<div style="display:flex;align-items:center;overflow:hidden;text-overflow:ellipsis;flex:1;">' + grpCb +
        '<div style="overflow:hidden;text-overflow:ellipsis;"><div class="msg-subj"><span style="color:var(--cyan);font-family:monospace;margin-right:6px;">' + (isOpen ? '▼' : '▶') + '</span>' + (unreadCnt ? '● ' : '') + esc(firstMsg.subject || '(без темы)') + ' <span class="badge ' + (unreadCnt ? '' : 'zero') + '">' + (unreadCnt ? (unreadCnt + ' / ') : '') + items.length + '</span></div>' +
        '<div class="area-desc">' + esc(firstMsg.from_name) + ' ... ' + esc(lastMsg.from_name) + '</div></div>' +
      '</div><div class="area-desc" style="white-space:nowrap;">' + dt + '</div></div>' +
      (isOpen ? inner.map(it => fmtMsg(it.m, it.idx, true)).join('') : '') + '</div>';
  }).filter(Boolean);

  list.innerHTML = rendered.length ? rendered.join('') : '<div style="padding:12px;color:var(--muted);">Нет непрочитанных сообщений.</div>';
}

async function openMessage(idx, source) {
  if (source === 'netmail') { currentMsgs = netmailMsgs; currentArea = null; }
  if (idx < 0 || idx >= currentMsgs.length) return;
  currentMsgIdx = idx; const m = currentMsgs.at(idx);
  hideAllViews(); document.getElementById('readView').classList.remove('hidden');
  const dt = m.date ? new Date(Number(m.date)).toLocaleString('ru-RU') : '';
  const fromAddr = m.from_ftn_addr || m.from_address || '';
  const toAddr = m.to_address ? (' (' + m.to_address + ')') : '';
  const formattedLines = (m.message || m.text || '').split(/\r\n|\r|\n/).map(line => {
    const isKludge = line.charCodeAt(0) === 1 || line.startsWith('SEEN-BY:') || line.startsWith('AREA:');
    if (isKludge) return '<div class="line-kludge ' + (showKludges ? '' : 'hidden') + '">' + esc(line.replace(/^\x01/, '@')) + '</div>';
    if (line.trim().startsWith('---') || line.trim().startsWith('* Origin:')) return '<div class="line-origin">' + esc(line) + '</div>';
    if (/^\s*[A-Za-zА-Яа-я0-9]{0,5}>/.test(line)) return '<div class="line-quote">' + esc(line) + '</div>';
    return '<div>' + (esc(line) || '&nbsp;') + '</div>';
  }).join('');
  document.getElementById('readContainer').innerHTML =
    '<div class="msg-header"><div><span class="lbl">Area:</span> <b style="color:var(--gold);">' + esc(currentArea ? currentArea.name : 'NETMAIL') + '</b></div>' +
    '<div><span class="lbl">From:</span> ' + esc(m.from_name) + ' &lt;' + esc(fromAddr) + '&gt;</div>' +
    '<div><span class="lbl">To:</span> ' + esc(m.to_name) + esc(toAddr) + '</div>' +
    '<div><span class="lbl">Subj:</span> <b>' + esc(m.subject || '') + '</b></div><div><span class="lbl">Date:</span> ' + dt + '</div></div>' +
    '<div class="msg-body">' + formattedLines +
    (m.seen_by ? '<div class="line-kludge ' + (showKludges ? '' : 'hidden') + '">SEEN-BY: ' + esc(m.seen_by) + '</div>' : '') +
    (m.path ? '<div class="line-kludge ' + (showKludges ? '' : 'hidden') + '">@PATH: ' + esc(m.path) + '</div>' : '') +
    '</div>';
  if (!currentArea && m.id) markNetmailRead(m.id);
  if (currentArea && !m.is_pending) {
    const fSet = getEchoForcedUnreadSet(currentArea.id);
    if (fSet.has(Number(m.id))) {
      fSet.delete(Number(m.id));
      saveEchoForcedUnreadSet(currentArea.id, fSet);
    }
  }
  if (currentArea && !m.is_pending && Number(m.id) > Number(currentArea.last_read_id || 0)) {
    currentArea.last_read_id = m.id;
    if (navigator.onLine) api('/api/areas/' + currentArea.id + '/read', { method: 'POST', body: JSON.stringify({ last_id: m.id }) }).catch(() => {});
  }
}

function navMsg(d) { const n = currentMsgIdx + d; if (n >= 0 && n < currentMsgs.length) openMessage(n, currentArea ? 'echo' : 'netmail'); }
function backFromRead() { if (currentArea) openArea(currentArea.id); else switchTab('netmail'); }

function markCurrentUnread() {
  const m = currentMsgs.at(currentMsgIdx);
  if (!m) return;
  if (currentArea && m.id && !m.is_pending) {
    const fSet = getEchoForcedUnreadSet(currentArea.id);
    fSet.add(Number(m.id));
    saveEchoForcedUnreadSet(currentArea.id, fSet);
  } else if (!currentArea && m.id) {
    const s = getReadNetmailSet();
    s.delete(Number(m.id));
    localStorage.setItem("gw_read_nm_" + (currentUser ? currentUser.id : 0), JSON.stringify([...s].slice(-500)));
    updateNetmailBadge();
  }
  backFromRead();
}

function toggleKludges() {
  showKludges = !showKludges;
  document.querySelectorAll('.line-kludge').forEach(el => el.classList.toggle('hidden', !showKludges));
  const btn = document.getElementById('btnMenuKludges');
  if (btn) btn.classList.toggle('active', showKludges);
}
async function markAllAreaRead() {
  if (!currentArea || !currentMsgs.length) return;
  const maxId = currentMsgs.at(-1).id;
  currentArea.last_read_id = maxId;
  saveEchoForcedUnreadSet(currentArea.id, new Set());
  renderAreaMsgs();
  if (navigator.onLine) await api('/api/areas/' + currentArea.id + '/read', { method: 'POST', body: JSON.stringify({ last_id: maxId }) });
}


function openComposer(mode, replyObj) {
  composeMode = mode; replyMsgObj = replyObj || null; hideAllViews();
  document.getElementById('composeView').classList.remove('hidden');
  const isNet = mode === 'netmail';
  document.getElementById('composeNetmailFields').classList.toggle('hidden', !isNet);
  const fWrap = document.getElementById('composeFromWrap'), fSel = document.getElementById('compFromName');
  const modList = (currentUser && currentUser.mod_areas) || [];
  const isModHere = !isNet && !(currentUser && currentUser.is_demo) && currentArea && modList.includes(String(currentArea.name).toUpperCase());
  if (fWrap && fSel) {
    fWrap.classList.toggle('hidden', !isModHere);
    if (isModHere) {
      const aName = String(currentArea.name).toUpperCase();
      fSel.innerHTML = [currentUser.ftn_name, "Moderator " + aName, "CoModerator " + aName].map(n => '<option value="' + esc(n) + '">' + esc(n) + '</option>').join("");
    }
  }
  document.getElementById('composeTitle').textContent = isNet ? 'Новое письмо (Netmail)' : ('Новое сообщение в ' + currentArea.name);
  if (replyObj) {
    document.getElementById('compToName').value = replyObj.from_name || 'All';
    if (isNet) document.getElementById('compToAddr').value = replyObj.from_address || replyObj.from_ftn_addr || '';
    const subj = replyObj.subject || '';
    document.getElementById('compSubj').value = /^Re:/i.test(subj) ? subj : ('Re: ' + subj);
    const initials = (replyObj.from_name || 'XX').split(/\s+/).map(w => w.charAt(0)).join('').slice(0, 2);
    const raw = (replyObj.message || replyObj.text || '').split(/\r\n|\r|\n/).filter(l => l.charCodeAt(0) !== 1 && !l.startsWith('AREA:') && !l.startsWith('SEEN-BY:') && !l.startsWith('---') && !l.startsWith('* Origin:')).map(l => ' ' + initials + '> ' + l).join('\n');
    document.getElementById('compText').value = 'Привет, ' + replyObj.from_name + '!\n\n' + raw + '\n\n';
  } else {
    document.getElementById('compToName').value = isNet ? '' : 'All'; document.getElementById('compToAddr').value = ''; document.getElementById('compSubj').value = ''; document.getElementById('compText').value = '';
  }
  setTimeout(() => { const t = document.getElementById('compText'); if (t) t.focus(); }, 30);
}

function replyCurrent() { const m = currentMsgs.at(currentMsgIdx); if (m) openComposer(currentArea ? 'echo' : 'netmail', m); }
function cancelCompose() { if (currentMsgIdx >= 0) openMessage(currentMsgIdx, currentArea ? 'echo' : 'netmail'); else if (currentArea) openArea(currentArea.id); else switchTab('netmail'); }
async function submitMessage() {
  const payload = {
    mode: composeMode,
    area_id: currentArea ? currentArea.id : null,
    area_name: currentArea ? currentArea.name : 'NETMAIL',
    from_name: (!document.getElementById('composeFromWrap').classList.contains('hidden') ? document.getElementById('compFromName').value : currentUser.ftn_name),
    to_name: document.getElementById('compToName').value.trim() || 'All',
    to_address: document.getElementById('compToAddr').value.trim(),
    subject: document.getElementById('compSubj').value.trim() || '(no subject)',
    text: document.getElementById('compText').value.trim(),
    reply_msgid: replyMsgObj ? (replyMsgObj.msgid || '') : ''
  };
  if (!payload.text) return alert('Введите текст сообщения');
  const postAddr = currentUser.post_ftn_address || currentUser.ftn_address;
  const mkLoc = msgid => ({
    local_id: 'loc_' + Date.now(), id: Date.now(), echoarea_id: payload.area_id,
    from_name: payload.from_name || currentUser.ftn_name, to_name: payload.to_name, from_ftn_addr: postAddr,
    date: Date.now(), subject: payload.subject, message: payload.text,
    msgid: msgid || '', is_pending: true
  });
  if (!navigator.onLine) {
    await idbAddOutbox(payload);
    if (payload.mode === 'echo') await idbSavePending(mkLoc(''));
    await updateOutboxBadge();
    return payload.mode === 'echo' ? openArea(payload.area_id) : cancelCompose();
  }
  try {
    if (payload.mode === 'echo') {
      const r = await api('/api/areas/' + payload.area_id + '/messages', { method: 'POST', body: JSON.stringify(payload) });
      await idbSavePending(mkLoc(r.msgid));
      openArea(payload.area_id);
      setTimeout(() => { if (currentArea && Number(currentArea.id) === Number(payload.area_id)) openArea(payload.area_id); }, 4000);
    } else {
      await api('/api/netmail', { method: 'POST', body: JSON.stringify(payload) });
      switchTab('netmail');
    }
  } catch (e) {
    if (navigator.onLine) return alert(e.message);
    await idbAddOutbox(payload);
    if (payload.mode === 'echo') await idbSavePending(mkLoc(''));
    await updateOutboxBadge();
    if (payload.mode === 'echo') openArea(payload.area_id);
  }
}

async function updateOutboxBadge() {
  const q = await idbGetAll('outbox');
  const el = document.getElementById('outboxCount');
  if (!el) return;
  if (q.length > 0) {
    el.textContent = q.length;
    el.classList.remove('hidden');
  } else {
    el.textContent = '';
    el.classList.add('hidden');
  }
}
async function renderOutbox() {
  const q = await idbGetAll('outbox');
  document.getElementById('outboxList').innerHTML = q.length
    ? q.map(i => '<div style="padding:6px 0;border-bottom:1px solid var(--border);"><b>[' + esc(i.area_name) + ']</b> ' + esc(i.to_name) + ' — ' + esc(i.subject) + '</div>').join('')
    : 'Очередь пуста.';
}
async function flushOutbox() {
  if (!navigator.onLine || !token) return;
  const q = await idbGetAll('outbox');
  for (const item of q) {
    try {
      await api(item.mode === 'echo' ? ('/api/areas/' + item.area_id + '/messages') : '/api/netmail', { method: 'POST', body: JSON.stringify(item) });
      await idbDeleteOutbox(item.qid);
    } catch (e) { break; }
  }
  await updateOutboxBadge();
}

let activeOfflineScope = 'all';
async function updateOfflineCacheBadge(scope, areaId) {
  if (scope) activeOfflineScope = scope;
  const btn = document.getElementById('btnSyncOffline');
  if (!btn || !idb) return;
  try {
    if (activeOfflineScope === 'echo' && areaId) {
      const areaMsgs = await idbGetByArea(Number(areaId));
      const areaObj = (currentArea && Number(currentArea.id) === Number(areaId))
        ? currentArea
        : areas.find(a => Number(a.id) === Number(areaId));
      const total = areaObj && areaObj.total_msgs != null ? Number(areaObj.total_msgs) : areaMsgs.length;
      btn.innerHTML = 'Офлайн <span style="color:var(--cyan);font-weight:bold;">' + areaMsgs.length + '/' + total + '</span>';
    } else if (activeOfflineScope === 'netmail') {
      const nmMsgs = await idbGetAll('netmail');
      btn.innerHTML = 'Офлайн <span style="color:var(--cyan);font-weight:bold;">' + nmMsgs.length + '</span>';
    } else {
      const allEcho = await idbGetAll('messages');
      const allNm = await idbGetAll('netmail');
      btn.innerHTML = 'Офлайн <span style="color:var(--cyan);font-weight:bold;">' + (allEcho.length + allNm.length) + '</span>';
    }
  } catch (e) {}
}


let isAutoCaching = false;
async function autoCacheUnreadAreas() {
  if (!navigator.onLine || !idb || isAutoCaching || !Array.isArray(areas) || !areas.length) return;
  isAutoCaching = true;
  try {
    const unreadAreas = areas.filter(a => Number(a.unread_msgs || 0) > 0);
    for (const a of unreadAreas) {
      if (!navigator.onLine) break;
      const cached = await idbGetByArea(Number(a.id));
      const maxCachedId = cached.length ? Number(cached[cached.length - 1].id || 0) : 0;
      const serverMaxId = Number(a.max_id || 0);
      if (serverMaxId > 0 && maxCachedId >= serverMaxId) continue;

      const limit = Math.min(Math.max(Number(a.unread_msgs || 0), 100), 200);
      const msgs = await api('/api/areas/' + a.id + '/messages?limit=' + limit);
      await idbPutAll('messages', msgs);
      await updateOfflineCacheBadge(activeOfflineScope, currentArea ? currentArea.id : null);
      await new Promise(r => setTimeout(r, 250));
    }
  } catch (e) {
  } finally {
    isAutoCaching = false;
  }
}

async function syncAllOffline() {
  if (!navigator.onLine) return showToast('Нет подключения к сети', true);
  const btn = document.getElementById('btnSyncOffline');
  const prevHtml = btn ? btn.innerHTML : 'Офлайн';
  if (btn) btn.innerHTML = 'Кэш <span style="color:var(--cyan);font-weight:bold;">...</span>';
  try {
    areas = await api('/api/areas');
    await idbPutAll('areas', areas);
    for (let i = 0; i < areas.length; i++) {
      if (btn) btn.innerHTML = 'Кэш <span style="color:var(--cyan);font-weight:bold;">' + (i + 1) + '/' + areas.length + '</span>';
      await idbPutAll('messages', await api('/api/areas/' + areas[i].id + '/messages?limit=100'));
    }
    await idbPutAll('netmail', await api('/api/netmail'));
    await updateOfflineCacheBadge(activeOfflineScope, currentArea ? currentArea.id : null);
    showToast('Офлайн-кэш обновлён');
  } catch (e) {
    if (btn) btn.innerHTML = prevHtml;
    showToast('Ошибка синхронизации: ' + e.message, true);
  }
}

function getReadNetmailSet() {
  try { return new Set(JSON.parse(localStorage.getItem("gw_read_nm_" + (currentUser ? currentUser.id : 0)) || "[]")); } catch (e) { return new Set(); }
}
function updateNetmailBadge(list) {
  const el = document.getElementById("nmUnreadCount");
  if (!el || !currentUser) return;
  updateNetmailBadge(netmailMsgs);
  const readSet = getReadNetmailSet();
  const myAddrs = [currentUser.ftn_address, currentUser.post_ftn_address, currentUser.is_admin ? "2:50/701" : "", currentUser.is_admin ? "2:50/701.0" : ""].filter(Boolean);
  const cnt = (list || netmailMsgs || []).filter(m => myAddrs.includes(m.to_address) && !myAddrs.includes(m.from_address) && !readSet.has(Number(m.id))).length;
  el.textContent = cnt;
}
function markNetmailRead(id) {
  const s = getReadNetmailSet(); s.add(Number(id));
  localStorage.setItem("gw_read_nm_" + (currentUser ? currentUser.id : 0), JSON.stringify([...s].slice(-500)));
  updateNetmailBadge();
}
let nmFilterMode = "all";
function setNmFilter(mode) {
  nmFilterMode = mode;
  ["All", "In", "Out", "Threads"].forEach(k => {
    const el = document.getElementById("nmTab" + k);
    if (el) el.classList.toggle("active", k.toLowerCase() === mode);
  });
  renderNetmail();
}
function markAllNetmailRead() {
  const s = getReadNetmailSet();
  (netmailMsgs || []).forEach(m => { if (m.id) s.add(Number(m.id)); });
  localStorage.setItem("gw_read_nm_" + (currentUser ? currentUser.id : 0), JSON.stringify([...s].slice(-500)));
  updateNetmailBadge(); renderNetmail();
}
function isIncomingNetmail(m) {
  if (!currentUser) return false;
  const myAddrs = [currentUser.ftn_address, currentUser.post_ftn_address, currentUser.is_admin ? "2:50/701" : "", currentUser.is_admin ? "2:50/701.0" : ""].map(x => String(x || "").trim()).filter(Boolean);
  const toA = String(m.to_address || "").trim(), fromA = String(m.from_address || "").trim();
  if (!myAddrs.includes(toA)) return false;
  if (myAddrs.includes(fromA) && String(m.from_name || "").trim() === String(currentUser.ftn_name || "").trim()) return false;
  return true;
}

let expandedNmThreads = new Set(), nmSelectMode = false, selectedNmIds = new Set();

function toggleNmSelectMode() {
  nmSelectMode = !nmSelectMode;
  selectedNmIds.clear();
  const btn = document.getElementById('btnNmSelectMode');
  if (btn) { btn.classList.toggle('active', nmSelectMode); btn.textContent = nmSelectMode ? 'Отмена' : 'Выбрать...'; }
  updateNmActionBtn();
  renderNetmail();
}
function updateNmActionBtn() {
  const b = document.getElementById('btnNmMarkUnread');
  if (!b) return;
  b.classList.toggle('hidden', !nmSelectMode);
  b.textContent = 'Пометить непрочитанным (' + selectedNmIds.size + ')';
}
function toggleNmItemSelect(id, checked, e) {
  if (e) e.stopPropagation();
  id = Number(id);
  checked ? selectedNmIds.add(id) : selectedNmIds.delete(id);
  updateNmActionBtn();
}
function toggleNmGroupSelect(ids, checked, e) {
  if (e) e.stopPropagation();
  ids.forEach(id => checked ? selectedNmIds.add(Number(id)) : selectedNmIds.delete(Number(id)));
  updateNmActionBtn();
  renderNetmail();
}
function markSelectedNmUnread() {
  if (!selectedNmIds.size) return;
  const s = getReadNetmailSet();
  selectedNmIds.forEach(id => s.delete(Number(id)));
  localStorage.setItem("gw_read_nm_" + (currentUser ? currentUser.id : 0), JSON.stringify([...s].slice(-500)));
  selectedNmIds.clear();
  nmSelectMode = false;
  const btn = document.getElementById('btnNmSelectMode');
  if (btn) { btn.classList.remove('active'); btn.textContent = 'Выбрать...'; }
  updateNmActionBtn();
  updateNetmailBadge();
  renderNetmail();
}
function toggleNmThread(key) {
  expandedNmThreads.has(key) ? expandedNmThreads.delete(key) : expandedNmThreads.add(key);
  renderNetmail();
}
function renderNetmail() {
  const readSet = getReadNetmailSet();
  const onlyUnread = globalOnlyUnread;
  const box = document.getElementById("netmailList");
  if (!netmailMsgs.length) { box.innerHTML = '<div style="padding:12px;color:var(--muted);">Нет писем Netmail.</div>'; return; }

  const fmtRow = (m, idx, indent) => {
    const inc = isIncomingNetmail(m);
    const unread = inc && !readSet.has(Number(m.id));
    const dt = m.date ? new Date(Number(m.date)).toLocaleString("ru-RU", { day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit" }) : "";
    const dirTag = inc ? '<span style="color:var(--cyan);">[ВХ]</span> ' : '<span style="color:var(--gold);">[ИСХ]</span> ';
    const cb = nmSelectMode ? '<input type="checkbox" ' + (selectedNmIds.has(Number(m.id)) ? 'checked' : '') + ' onclick="toggleNmItemSelect(' + Number(m.id) + ', this.checked, event)" style="width:18px;height:18px;margin:0 8px 0 0;flex-shrink:0;" />' : '';
    const click = nmSelectMode ? 'toggleNmItemSelect(' + Number(m.id) + ', !selectedNmIds.has(' + Number(m.id) + ')); renderNetmail();' : "openMessage(" + idx + ", 'netmail')";
    return '<div class="msg-row ' + (unread ? 'msg-unread' : '') + '" style="' + (indent ? 'padding-left:24px;border-left:2px solid var(--border);background:rgba(255,255,255,0.015);' : '') + '" onclick="' + click + '">' +
      '<div style="display:flex;align-items:center;overflow:hidden;text-overflow:ellipsis;flex:1;">' + cb +
        '<div style="overflow:hidden;text-overflow:ellipsis;"><div class="msg-subj">' + (unread ? '● ' : '') + dirTag + esc(m.subject || '(без темы)') + '</div><div class="area-desc">' + esc(m.from_name) + ' (' + esc(m.from_address) + ') → ' + esc(m.to_name) + ' (' + esc(m.to_address || '') + ')</div></div>' +
      '</div><div class="area-desc" style="white-space:nowrap;">' + dt + '</div></div>';
  };

  if (nmFilterMode === "threads") {
    const groups = new Map();
    netmailMsgs.forEach((m, idx) => {
      const baseSubj = String(m.subject || "(без темы)").replace(/^(re(\[\d+\])?:\s*)+/i, "").trim().toLowerCase();
      const key = baseSubj + "|" + (isIncomingNetmail(m) ? m.from_address : m.to_address);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ m, idx });
    });
    const rendered = sortThreadGroups([...groups.entries()], nmSortMode).map(([key, rawItems]) => {
      const items = sortMsgItems(rawItems, nmSortMode);
      const sorted = items;
      const unreadCnt = sorted.filter(it => isIncomingNetmail(it.m) && !readSet.has(Number(it.m.id))).length;
      if (onlyUnread && unreadCnt === 0) return "";
      const isOpen = expandedNmThreads.has(key);
      const lastMsg = sorted[sorted.length - 1].m;
      const dt = lastMsg.date ? new Date(Number(lastMsg.date)).toLocaleString("ru-RU", { day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit" }) : "";
      const safeKey = key.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      const grpIds = sorted.map(it => Number(it.m.id));
      const allChecked = grpIds.every(id => selectedNmIds.has(id));
      const grpCb = nmSelectMode ? '<input type="checkbox" ' + (allChecked ? 'checked' : '') + ' onclick="toggleNmGroupSelect([' + grpIds.join(',') + '], this.checked, event)" style="width:18px;height:18px;margin:0 8px 0 0;flex-shrink:0;" />' : '';
      const inner = onlyUnread ? sorted.filter(it => isIncomingNetmail(it.m) && !readSet.has(Number(it.m.id))) : sorted;
      return '<div style="border-bottom:1px solid var(--border);"><div class="msg-row ' + (unreadCnt ? 'msg-unread' : '') + '" onclick="toggleNmThread(\'' + safeKey + '\')" style="background:rgba(255,255,255,0.03);">' +
        '<div style="display:flex;align-items:center;overflow:hidden;text-overflow:ellipsis;flex:1;">' + grpCb +
          '<div style="overflow:hidden;text-overflow:ellipsis;"><div class="msg-subj"><span style="color:var(--cyan);font-family:monospace;margin-right:6px;">' + (isOpen ? '▼' : '▶') + '</span>' + (unreadCnt ? '● ' : '') + esc(sorted[0].m.subject || '(без темы)') + ' <span class="badge ' + (unreadCnt ? '' : 'zero') + '">' + (unreadCnt ? (unreadCnt + ' / ') : '') + sorted.length + '</span></div>' +
          '<div class="area-desc">' + esc(lastMsg.from_name) + ' ↔ ' + esc(lastMsg.to_name) + '</div></div>' +
        '</div><div class="area-desc" style="white-space:nowrap;">' + dt + '</div></div>' +
        (isOpen ? inner.map(it => fmtRow(it.m, it.idx, true)).join('') : '') + '</div>';
    }).filter(Boolean);
    box.innerHTML = rendered.length ? rendered.join("") : '<div style="padding:12px;color:var(--muted);">Нет писем по фильтру.</div>';
    return;
  }

  const filtered = sortMsgItems(netmailMsgs.map((m, idx) => ({ m, idx })).filter(({ m }) => {
    if (nmFilterMode === "in" && !isIncomingNetmail(m)) return false;
    if (nmFilterMode === "out" && isIncomingNetmail(m)) return false;
    if (onlyUnread && !(isIncomingNetmail(m) && !readSet.has(Number(m.id)))) return false;
    return true;
  }), nmSortMode);
  box.innerHTML = filtered.length ? filtered.map(({ m, idx }) => fmtRow(m, idx, false)).join("") : '<div style="padding:12px;color:var(--muted);">Нет писем по фильтру.</div>';
}

async function loadNetmail() {
  if (Array.isArray(netmailMsgs) && netmailMsgs.length) {
    try { updateNetmailBadge(netmailMsgs); setNmFilter("in"); } catch (e) {}
  }
  try {
    const fresh = await api("/api/netmail");
    netmailMsgs = Array.isArray(fresh) ? fresh : [];
    try { idbPutAll("netmail", netmailMsgs); } catch (e) {}
    updateNetmailBadge(netmailMsgs);
    setNmFilter("in");
  } catch (e) {
    if (!netmailMsgs.length) {
      netmailMsgs = await idbGetAll("netmail");
      updateNetmailBadge(netmailMsgs);
      setNmFilter("in");
    }
  }
}

async function loadAreafix() {
  afLinks = await api('/api/areafix/links');
  document.getElementById('afLinkSelect').innerHTML = afLinks.map((l, i) => '<option value="' + i + '">' + esc(l.ftn_address) + ' — ' + esc(l.station_name || '') + '</option>').join('');
  onAfLinkChange();
  try {
    const wm = await api('/api/webmode');
    const cb = document.getElementById('webModeToggle');
    cb.disabled = !wm.found || Boolean(currentUser && currentUser.is_demo);
    cb.checked = Boolean(wm.nooutbound);
  } catch (e) {}
}

function onAfLinkChange() {
  const link = afLinks.at(parseInt(document.getElementById('afLinkSelect').value || '0', 10));
  if (link) document.getElementById('afPassword').value = link.password || '';
  loadAfAreas();
}

async function toggleMyWebMode() {
  const cb = document.getElementById('webModeToggle');
  try {
    const r = await api('/api/webmode', { method: 'POST', body: JSON.stringify({ nooutbound: cb.checked }) });
    alert(r.nooutbound ? 'Web-режим включён (nooutbound=true).' : 'Web-режим выключен (nooutbound=false).');
  } catch (e) { cb.checked = !cb.checked; alert(e.message); }
}
async function loadAfAreas() {
  const box = document.getElementById('afAreasList');
  if (!box) return;
  box.innerHTML = '<div style="padding:10px;color:var(--muted);">Загрузка...</div>';
  try {
    const data = await api('/api/areafix/areas');
    afAreasList = data.areas || [];
    renderAfAreas();
  } catch (e) { box.innerHTML = '<div style="padding:10px;color:var(--red);">' + esc(e.message) + '</div>'; }
}

function renderAfAreas() {
  const box = document.getElementById('afAreasList');
  if (!box) return;
  const f = (document.getElementById('afAreaFilter').value || '').trim().toLowerCase();
  const onlySub = document.getElementById('afOnlySub').checked;
  const subAddr = (currentUser && currentUser.post_ftn_address) ? currentUser.post_ftn_address : (currentUser ? currentUser.ftn_address : '');
  document.getElementById('afSubStats').textContent = '[' + subAddr + '] (подписано: ' + afAreasList.filter(a => a.subscribed).length + ' из ' + afAreasList.length + ')';
  const filtered = afAreasList.filter(a => (!onlySub || a.subscribed) && (!f || a.name.toLowerCase().includes(f) || (a.description || '').toLowerCase().includes(f)));
  box.innerHTML = filtered.length ? filtered.map(a =>
    '<label style="display:flex;align-items:flex-start;gap:10px;padding:8px 10px;border-bottom:1px solid var(--border);cursor:pointer;margin:0;">' +
      '<input type="checkbox" ' + (a.subscribed ? 'checked' : '') + (currentUser && currentUser.is_demo ? ' disabled' : '') + ' onchange="toggleAreaSub(\'' + esc(a.name) + '\', this)" style="width:18px;height:18px;margin-top:2px;cursor:pointer;" />' +
      '<div style="flex:1;min-width:0;"><div style="color:' + (a.subscribed ? 'var(--gold)' : 'var(--fg)') + ';font-weight:bold;">' + esc(a.name) + (a.grp ? ' <span style="color:var(--muted);">[' + esc(a.grp) + ']</span>' : '') + '</div>' +
      '<div class="area-desc">' + esc(a.description || '') + '</div></div>' +
    '</label>'
  ).join('') : '<div style="padding:10px;color:var(--muted);">Нет эх по фильтру.</div>';
}

async function toggleAreaSub(areaName, cbEl) {
  const wantSub = cbEl.checked;
  cbEl.disabled = true;
  try {
    await api('/api/areafix/toggle', { method: 'POST', body: JSON.stringify({ area_name: areaName, subscribe: wantSub }) });
    const it = afAreasList.find(x => x.name === areaName);
    if (it) it.subscribed = wantSub;
    renderAfAreas();
  } catch (e) { cbEl.checked = !wantSub; alert(e.message); }
  finally { cbEl.disabled = false; }
}

async function sendAreafix() {
  const link = afLinks.at(parseInt(document.getElementById('afLinkSelect').value || '0', 10));
  if (!link) return;
  try {
    await api('/api/areafix/send', { method: 'POST', body: JSON.stringify({ to_address: link.ftn_address, robot: document.getElementById('afRobot').value, password: document.getElementById('afPassword').value, commands: document.getElementById('afCommands').value }) });
    alert('Запрос AreaFix отправлен!');
  } catch (e) { alert(e.message); }
}

let adminAllAreas = [];
async function loadUsers() {
  try {
    const users = await api('/api/users');
    if (!adminAllAreas.length) { try { adminAllAreas = await api('/api/areas'); } catch (e) { adminAllAreas = areas || []; } }
    document.getElementById('usersList').innerHTML = users.map(u => {
      const roSet = new Set((u.ro_areas || ['701.LOCAL']).map(x => String(x).toUpperCase()));
      const boxes = adminAllAreas.map(ar => {
        const up = String(ar.name).toUpperCase();
        return '<label style="display:inline-flex;align-items:center;gap:4px;margin:2px 8px 2px 0;font-size:0.85em;cursor:pointer;">' +
          '<input type="checkbox" class="ro_cb_' + u.id + '" value="' + esc(up) + '" ' + (roSet.has(up) ? 'checked' : '') + ' style="width:auto;margin:0;" />' + esc(up) + '</label>';
      }).join('');
      return '<div style="padding:10px 0;border-bottom:1px solid var(--border);">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">' +
          '<div><b>' + esc(u.username) + '</b> — ' + esc(u.ftn_name) + ' ' + (u.is_admin ? '<span style="color:var(--red);font-weight:bold;">[ADMIN]</span>' : '<span style="color:var(--muted);">[Point]</span>') + (u.is_demo ? ' <span style="background:var(--red);color:#fff;padding:1px 5px;font-size:0.8em;">[DEMO / БАН]</span>' : '') + '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;"><button onclick="toggleUserWebMode(\'' + esc(u.post_ftn_address || u.ftn_address) + '\', ' + (!u.nooutbound) + ')">Web/FTN</button><button onclick="toggleUserAdmin(' + u.id + ', ' + (!u.is_admin) + ')">' + (u.is_admin ? 'Снять Admin' : 'Admin') + '</button></div>' +
        '</div>' +
        '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:6px;">' +
          '<span style="color:var(--muted);">FTN:</span><input id="faddr_' + u.id + '" value="' + esc(u.ftn_address || '') + '" style="width:120px;margin:0;padding:4px 6px;" />' +
          '<span style="color:var(--muted);">Пост:</span><input id="paddr_' + u.id + '" value="' + esc(u.post_ftn_address || '') + '" placeholder="2:50/701.2" style="width:120px;margin:0;padding:4px 6px;" />' +
          '<button onclick="saveUserPostAddr(' + u.id + ')">Сохр. пост</button>' +
          '<span style="color:var(--muted);">Lvl:</span><input id="lvl_' + u.id + '" type="number" value="' + esc(u.level) + '" style="width:60px;margin:0;padding:4px 6px;" />' +
          '<span style="color:var(--muted);">Grp:</span><input id="grp_' + u.id + '" value="' + esc(u.groups) + '" style="width:90px;margin:0;padding:4px 6px;" />' +
          '<button onclick="saveUserLinkOpts(' + u.id + ')">Сохр. опции</button>' +
        '</div>' +
        '<div style="background:rgba(255,255,255,0.03);padding:6px 8px;border:1px solid var(--border);">' +
          '<label style="display:inline-flex;align-items:center;gap:6px;color:var(--gold);font-weight:bold;cursor:pointer;margin:0 12px 4px 0;">' +
            '<input type="checkbox" id="demo_cb_' + u.id + '" ' + (u.is_demo ? 'checked' : '') + ' style="width:16px;height:16px;margin:0;" /> Демо-режим (бан: только отмеченные RO-эхи)' +
          '</label>' +
          '<button onclick="saveUserDemo(' + u.id + ')">Сохранить демо / адрес / RO</button>' +
          '<div style="margin-top:4px;max-height:90px;overflow-y:auto;">' + boxes + '</div>' +
        '</div>' +
      '</div>';
    }).join('');
  } catch (e) { document.getElementById('usersList').innerHTML = '<div style="color:var(--red);">Ошибка загрузки юзеров: ' + esc(e.message) + '</div>'; }
  loadAudit();
}
async function saveUserDemo(id) {
  try {
    const is_demo = document.getElementById('demo_cb_' + id).checked;
    const ftn_address = document.getElementById('faddr_' + id).value.trim();
    const ro_areas = [...document.querySelectorAll('.ro_cb_' + id + ':checked')].map(el => el.value);
    await api('/api/users/' + id + '/demo', { method: 'POST', body: JSON.stringify({ is_demo, ftn_address, ro_areas }) });
    alert('Настройки демо-режима и RO-эх сохранены!'); loadUsers();
  } catch (e) { alert(e.message); }
}

async function saveUserPostAddr(id) { try { await api('/api/users/' + id + '/postaddr', { method: 'POST', body: JSON.stringify({ post_ftn_address: document.getElementById('paddr_' + id).value.trim() }) }); alert('Пост-адрес сохранён! Перезайдите в аккаунт.'); loadUsers(); } catch (e) { alert(e.message); } }
async function toggleUserAdmin(id, a) { try { await api('/api/users/' + id + '/admin', { method: 'POST', body: JSON.stringify({ is_admin: a }) }); loadUsers(); } catch (e) { alert(e.message); } }
async function saveUserLinkOpts(id) { try { await api('/api/users/' + id + '/linkopts', { method: 'POST', body: JSON.stringify({ level: document.getElementById('lvl_' + id).value, groups: document.getElementById('grp_' + id).value }) }); alert('Сохранено!'); loadUsers(); } catch (e) { alert(e.message); } }
async function toggleUserWebMode(addr, st) { try { await api('/api/webmode', { method: 'POST', body: JSON.stringify({ ftn_address: addr, nooutbound: st }) }); loadUsers(); } catch (e) { alert(e.message); } }
async function loadAudit() { try { const d = await api('/api/audit'); document.getElementById('auditLogBox').textContent = (d.lines && d.lines.length) ? d.lines.join('\n') : 'Журнал пуст.'; } catch (e) {} }
async function createUser() { try { await api('/api/users', { method: 'POST', body: JSON.stringify({ username: document.getElementById('uLogin').value, password: document.getElementById('uPass').value, ftn_address: document.getElementById('uAddr').value, ftn_name: document.getElementById('uName').value, origin: document.getElementById('uOrigin').value, level: document.getElementById('uLevel').value, groups: document.getElementById('uGroups').value, nooutbound: document.getElementById('uNoOutbound').checked, is_admin: document.getElementById('uIsAdmin').checked }) }); alert('Аккаунт создан!'); loadUsers(); } catch (e) { alert(e.message); } }
function esc(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = document.activeElement ? document.activeElement.tagName : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (!document.getElementById('readView').classList.contains('hidden')) {
    if (e.code === 'KeyN' || e.key === 'ArrowRight') { e.preventDefault(); navMsg(1); }
    else if (e.code === 'KeyP' || e.key === 'ArrowLeft') { e.preventDefault(); navMsg(-1); }
    else if (e.code === 'KeyR') { e.preventDefault(); replyCurrent(); }
    else if (e.code === 'KeyK') { e.preventDefault(); toggleKludges(); }
    else if (e.key === 'Escape') { e.preventDefault(); backFromRead(); }
  } else if (!document.getElementById('areaMsgsView').classList.contains('hidden')) {
    if (e.key === 'Insert' || e.code === 'KeyW') { e.preventDefault(); openComposer('echo'); }
    else if (e.key === 'Escape') { e.preventDefault(); switchTab('areas'); }
  }
});

(async function() { applyFontSettings(); await openIdb(); if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js?v=2').then(r => r.update()).catch(() => {}); updateOnlineIndicator(); if (token && currentUser) enterApp(); })();

(function(){
  const bg = getComputedStyle(document.body).backgroundColor;
  if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
    const st = document.createElement("style");
    st.textContent = "#readView > div:first-child, #areaMsgsView > div:first-child { background-color: " + bg + " !important; box-shadow: 0 -12px 0 " + bg + "; }";
    document.head.appendChild(st);
  }
})(); // gwStickyBg

(function() {
  let sx = 0, sy = 0;
  document.addEventListener("touchstart", e => {
    if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }
  }, { passive: true });
  document.addEventListener("touchend", e => {
    if (!sx || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    sx = 0; sy = 0;
    if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (!document.getElementById("readView").classList.contains("hidden")) {
      if (dx > 0) navMsg(1);
      else if (currentMsgIdx > 0) navMsg(-1);
      else backFromRead();
    } else if (!document.getElementById("areaMsgsView").classList.contains("hidden") && dx < 0) {
      switchTab("areas");
    } else if (!document.getElementById("composeView").classList.contains("hidden") && dx < 0) {
      cancelCompose();
    }
  }, { passive: true });
})();

let profSelectedMods = new Set();
async function openProfile() {
  try { const me = await api("/api/me"); if (me.user) { currentUser = me.user; localStorage.setItem("gw_user", JSON.stringify(currentUser)); } } catch (e) {}
  document.getElementById("profName").value = currentUser.ftn_name || "";
  document.getElementById("profOrigin").value = currentUser.origin || "";
  profSelectedMods = new Set((currentUser.mod_areas || []).map(x => String(x).toUpperCase()));
  document.getElementById("profIsMod").checked = profSelectedMods.size > 0;
  toggleProfModBox();
  if (!areas.length) { try { areas = await api("/api/areas"); } catch (e) {} }
  renderProfModAreas();
}
function toggleProfModBox() {
  const isDemo = Boolean(currentUser && currentUser.is_demo);
  const modCb = document.getElementById("profIsMod");
  if (modCb && modCb.parentElement) modCb.parentElement.classList.toggle("hidden", isDemo);
  if (isDemo && modCb) modCb.checked = false;
  const on = !isDemo && modCb.checked;
  document.getElementById("profModBox").classList.toggle("hidden", !on);
  if (!on) profSelectedMods.clear();
}
function renderProfModAreas() {
  const box = document.getElementById("profModList");
  const f = (document.getElementById("profModFilter").value || "").trim().toLowerCase();
  const list = (areas || []).filter(a => !f || a.name.toLowerCase().includes(f) || (a.description || "").toLowerCase().includes(f));
  box.innerHTML = list.map(a => {
    const up = String(a.name).toUpperCase();
    return "<label style=\"display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid var(--border);cursor:pointer;margin:0;\">" +
      "<input type=\"checkbox\" " + (profSelectedMods.has(up) ? "checked" : "") + " onchange=\"if(this.checked)profSelectedMods.add('" + esc(up) + "');else profSelectedMods.delete('" + esc(up) + "')\" style=\"width:16px;height:16px;margin:0;\" />" +
      "<span><b>" + esc(up) + "</b> <span style=\"color:var(--muted);font-size:0.85em;\">" + esc(a.description || "") + "</span></span></label>";
  }).join("") || "<div style=\"padding:8px;color:var(--muted);\">Список эх пуст</div>";
}
async function saveProfile() {
  try {
    const mod_areas = document.getElementById("profIsMod").checked ? [...profSelectedMods] : [];
    const r = await api("/api/me/profile", { method: "POST", body: JSON.stringify({ ftn_name: document.getElementById("profName").value, origin: document.getElementById("profOrigin").value, mod_areas }) });
    if (r.user) { currentUser = r.user; localStorage.setItem("gw_user", JSON.stringify(currentUser)); }
    const postInfo = (currentUser.post_ftn_address && currentUser.post_ftn_address !== currentUser.ftn_address) ? (" → пост: " + currentUser.post_ftn_address) : "";
    document.getElementById("userAddr").textContent = "[" + currentUser.ftn_name + " | " + currentUser.ftn_address + postInfo + "]";
    alert("Профиль сохранён!");
  } catch (e) { alert(e.message); }
}
