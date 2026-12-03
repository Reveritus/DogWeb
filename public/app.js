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
  applyFontSettings();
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
  return new Promise(r => { if (!idb || !items || !items.length) return r(); const tx = idb.transaction(store, 'readwrite'); const st = tx.objectStore(store); items.forEach(i => { try { if (i && i.id != null) st.put(Object.assign({}, i, { id: Number(i.id) })); } catch (e) {} }); tx.oncomplete = r; tx.onerror = r; });
}
function idbGetAll(store) {
  return new Promise(r => { if (!idb) return r([]); const tx = idb.transaction(store, 'readonly'); const req = tx.objectStore(store).getAll(); req.onsuccess = () => r(req.result || []); req.onerror = () => r([]); });
}
function idbGetByArea(areaId) {
  return new Promise(r => { if (!idb) return r([]); const tx = idb.transaction('messages', 'readonly'); const req = tx.objectStore('messages').index('echoarea_id').getAll(areaId); req.onsuccess = () => r((req.result || []).sort((a, b) => a.id - b.id)); req.onerror = () => r([]); });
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
  if (navigator.onLine) { el.textContent = '● Online'; el.className = 'status-pill online'; flushOutbox(); }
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
  if (navigator.onLine) api("/api/netmail").then(l => { netmailMsgs = l; updateNetmailBadge(l); }).catch(() => {});
  switchTab('areas');
}

function hideAllViews() {
  ['areasView', 'areaMsgsView', 'readView', 'composeView', 'netmailView', 'areafixView', 'outboxView', 'usersView', 'profileView'].forEach(id => document.getElementById(id).classList.add('hidden'));
  ['tabAreas', 'tabNetmail', 'tabAreafix', 'tabOutbox', 'tabUsers'].forEach(id => document.getElementById(id).classList.remove('active'));
}

async function switchTab(tab) {
  hideAllViews();
  if (tab === 'areas') { document.getElementById('tabAreas').classList.add('active'); document.getElementById('areasView').classList.remove('hidden'); await loadAreas(); }
  else if (tab === 'netmail') { document.getElementById('tabNetmail').classList.add('active'); document.getElementById('netmailView').classList.remove('hidden'); await loadNetmail(); setNmFilter('in'); }
  else if (tab === 'areafix') { document.getElementById('tabAreafix').classList.add('active'); document.getElementById('areafixView').classList.remove('hidden'); await loadAreafix(); }
  else if (tab === 'outbox') { document.getElementById('tabOutbox').classList.add('active'); document.getElementById('outboxView').classList.remove('hidden'); await renderOutbox(); }
  else if (tab === 'profile') { document.getElementById('profileView').classList.remove('hidden'); await openProfile(); }
  else if (tab === 'users') { document.getElementById('tabUsers').classList.add('active'); document.getElementById('usersView').classList.remove('hidden'); await loadUsers(); }
}

async function loadAreas() {
  const cached = await idbGetAll("areas");
  if (cached.length) { areas = cached; renderAreas(); }
  try {
    areas = await api("/api/areas");
    idbPutAll("areas", areas);
    renderAreas();
  } catch (e) {
    if (!areas.length) document.getElementById("areasList").innerHTML = "<div style=\"padding:12px;color:var(--red);\">Ошибка загрузки эх: " + esc(e.message) + "</div>";
  }
}

function renderAreas() {
  const filter = document.getElementById('areaFilter').value.trim().toLowerCase();
  const onlyUnread = document.getElementById('onlyUnread').checked;
  const list = document.getElementById('areasList');
  const filtered = areas.filter(a => (!filter || a.name.toLowerCase().includes(filter) || (a.description || '').toLowerCase().includes(filter)) && (!onlyUnread || (a.unread_msgs && a.unread_msgs > 0)));
  if (!filtered.length) { list.innerHTML = '<div style="padding:12px;color:var(--muted);">Нет эхоконференций по фильтру.</div>'; return; }
  list.innerHTML = filtered.map(a => '<div class="area-row" onclick="openArea(' + a.id + ')"><div><div class="area-name">' + esc(a.name) + (a.can_write !== false ? ' <span style="color:var(--green,#4caf50);font-size:0.8em;">[RW]</span>' : ' <span style="color:var(--muted);font-size:0.8em;">[RO]</span>') + '</div><div class="area-desc">' + esc(a.description || '') + '</div></div><span class="badge ' + (a.unread_msgs > 0 ? '' : 'zero') + '">' + (a.unread_msgs || 0) + ' / ' + (a.total_msgs || 0) + '</span></div>').join('');
}
async function openArea(areaId) {
  currentArea = areas.find(a => Number(a.id) === Number(areaId));
  if (!currentArea) return;
  hideAllViews(); document.getElementById("areaMsgsView").classList.remove("hidden");
  document.getElementById("currentAreaTitle").textContent = currentArea.name;
  currentMsgs = await mergePending(areaId, await idbGetByArea(areaId));
  renderAreaMsgs();
  if (navigator.onLine) {
    try {
      const fresh = await api("/api/areas/" + areaId + "/messages?limit=150");
      await idbPutAll("messages", fresh);
      if (currentArea && Number(currentArea.id) === Number(areaId)) {
        currentMsgs = await mergePending(areaId, fresh);
        renderAreaMsgs();
      }
    } catch (e) {}
  }
}

function renderAreaMsgs() {
  const list = document.getElementById('msgsList');
  if (!currentMsgs.length) { list.innerHTML = '<div style="padding:12px;color:var(--muted);">В этой эхе пока нет сообщений.</div>'; return; }
  const lr = Number(currentArea.last_read_id || 0);
  list.innerHTML = currentMsgs.map((m, idx) => {
    const unread = !m.is_pending && Number(m.id) > lr;
    const dt = m.date ? new Date(Number(m.date)).toLocaleString('ru-RU', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '';
    const tag = m.is_pending ? '[⏳ Ожидает тоссинга] ' : '';
    return '<div class="msg-row ' + (unread ? 'msg-unread' : '') + '" onclick="openMessage(' + idx + ', \'echo\')"><div style="overflow:hidden;text-overflow:ellipsis;"><div class="msg-subj">' + tag + (unread ? '● ' : '') + esc(m.subject || '(без темы)') + '</div><div class="area-desc">' + esc(m.from_name) + ' (' + esc(m.from_ftn_addr) + ') → ' + esc(m.to_name) + '</div></div><div class="area-desc" style="white-space:nowrap;">' + dt + '</div></div>';
  }).join('');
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
    '<div class="msg-body">' + formattedLines + '</div>';
  if (!currentArea && m.id) markNetmailRead(m.id);
  if (currentArea && !m.is_pending && Number(m.id) > Number(currentArea.last_read_id || 0)) {
    currentArea.last_read_id = m.id;
    if (navigator.onLine) api('/api/areas/' + currentArea.id + '/read', { method: 'POST', body: JSON.stringify({ last_id: m.id }) }).catch(() => {});
  }
}

function navMsg(d) { const n = currentMsgIdx + d; if (n >= 0 && n < currentMsgs.length) openMessage(n, currentArea ? 'echo' : 'netmail'); }
function backFromRead() { if (currentArea) openArea(currentArea.id); else switchTab('netmail'); }
function toggleKludges() { showKludges = !showKludges; document.querySelectorAll('.line-kludge').forEach(el => el.classList.toggle('hidden', !showKludges)); }
async function markAllAreaRead() { if (!currentArea || !currentMsgs.length) return; const maxId = currentMsgs.at(-1).id; currentArea.last_read_id = maxId; renderAreaMsgs(); if (navigator.onLine) await api('/api/areas/' + currentArea.id + '/read', { method: 'POST', body: JSON.stringify({ last_id: maxId }) }); }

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
      fSel.innerHTML = [currentUser.ftn_name, "Moderator " + aName, "CoModerator " + aName].map(n => "<option value=\"" + esc(n) + "\">" + esc(n) + "</option>").join("");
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
  document.getElementById('outboxCount').textContent = q.length;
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
async function syncAllOffline() {
  if (!navigator.onLine) return alert('Вы офлайн');
  const st = document.getElementById('syncStatus');
  st.textContent = 'Синхронизация...';
  try {
    areas = await api('/api/areas');
    await idbPutAll('areas', areas);
    for (let i = 0; i < areas.length; i++) {
      st.textContent = 'Кэш ' + (i + 1) + '/' + areas.length;
      await idbPutAll('messages', await api('/api/areas/' + areas[i].id + '/messages?limit=100'));
    }
    await idbPutAll('netmail', await api('/api/netmail'));
    st.textContent = 'Офлайн-кэш готов!';
    alert('Сохранено для офлайна!');
  } catch (e) { st.textContent = 'Ошибка'; }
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
function renderNetmail() {
  const readSet = getReadNetmailSet();
  const box = document.getElementById("netmailList");
  if (!netmailMsgs.length) { box.innerHTML = "<div style=\"padding:12px;color:var(--muted);\">Нет писем Netmail.</div>"; return; }
  const fmtRow = (m, idx, indent) => {
    const inc = isIncomingNetmail(m);
    const unread = inc && !readSet.has(Number(m.id));
    const dt = m.date ? new Date(Number(m.date)).toLocaleString("ru-RU", { day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit" }) : "";
    const dirTag = inc ? "<span style=\"color:var(--cyan);\">[ВХ]</span> " : "<span style=\"color:var(--gold);\">[ИСХ]</span> ";
    return "<div class=\"msg-row " + (unread ? "msg-unread" : "") + "\" style=\"" + (indent ? "padding-left:22px;border-left:2px solid var(--border);" : "") + "\" onclick=\"openMessage(" + idx + ", 'netmail')\"><div style=\"overflow:hidden;text-overflow:ellipsis;\"><div class=\"msg-subj\">" + (unread ? "● " : "") + dirTag + esc(m.subject || "(без темы)") + "</div><div class=\"area-desc\">" + esc(m.from_name) + " (" + esc(m.from_address) + ") → " + esc(m.to_name) + " (" + esc(m.to_address || "") + ")</div></div><div class=\"area-desc\" style=\"white-space:nowrap;\">" + dt + "</div></div>";
  };
  if (nmFilterMode === "threads") {
    const groups = new Map();
    netmailMsgs.forEach((m, idx) => {
      const baseSubj = String(m.subject || "(без темы)").replace(/^(re(\[\d+\])?:\s*)+/i, "").trim().toLowerCase();
      const peer = isIncomingNetmail(m) ? m.from_address : m.to_address;
      const key = baseSubj + "|" + peer;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ m, idx });
    });
    box.innerHTML = [...groups.values()].map(items => {
      const sorted = items.slice().reverse();
      return "<div style=\"margin-bottom:8px;border-bottom:1px solid var(--border);\">" +
        "<div style=\"padding:4px 8px;font-size:0.85em;color:var(--muted);background:rgba(255,255,255,0.03);\">Ветка (" + sorted.length + " сообщ.): <b>" + esc(sorted[0].m.subject || "(без темы)") + "</b></div>" +
        sorted.map((it, i) => fmtRow(it.m, it.idx, i > 0)).join("") + "</div>";
    }).join("");
    return;
  }
  const filtered = netmailMsgs.map((m, idx) => ({ m, idx })).filter(({ m }) => nmFilterMode === "in" ? isIncomingNetmail(m) : (nmFilterMode === "out" ? !isIncomingNetmail(m) : true));
  box.innerHTML = filtered.length ? filtered.map(({ m, idx }) => fmtRow(m, idx, false)).join("") : "<div style=\"padding:12px;color:var(--muted);\">Нет писем в этой папке.</div>";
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
  const tag = document.activeElement.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (!document.getElementById('readView').classList.contains('hidden')) {
    if (e.key === 'n' || e.key === 'N' || e.key === 'ArrowRight') navMsg(1);
    if (e.key === 'p' || e.key === 'P' || e.key === 'ArrowLeft') navMsg(-1);
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); replyCurrent(); }
    if (e.key === 'k' || e.key === 'K') toggleKludges();
    if (e.key === 'Escape') backFromRead();
  } else if (!document.getElementById('areaMsgsView').classList.contains('hidden')) {
    if (e.key === 'Insert' || e.key === 'w' || e.key === 'W') { e.preventDefault(); openComposer('echo'); }
    if (e.key === 'Escape') switchTab('areas');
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
