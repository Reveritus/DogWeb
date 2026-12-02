const DB_NAME = 'goldweb_offline_db';
let idb = null;

function openIdb() {
  return new Promise(function(resolve) {
    if (!window.indexedDB) return resolve(null);
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = function(e) {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('areas')) db.createObjectStore('areas', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('messages')) {
        const st = db.createObjectStore('messages', { keyPath: 'id' });
        st.createIndex('echoarea_id', 'echoarea_id', { unique: false });
      }
      if (!db.objectStoreNames.contains('netmail')) db.createObjectStore('netmail', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'qid', autoIncrement: true });
    };
    req.onsuccess = function() { idb = req.result; resolve(idb); };
    req.onerror = function() { resolve(null); };
  });
}

function idbPutAll(store, items) {
  return new Promise(function(resolve) {
    if (!idb || !items || !items.length) return resolve();
    const tx = idb.transaction(store, 'readwrite');
    const st = tx.objectStore(store);
    items.forEach(function(item) { st.put(item); });
    tx.oncomplete = function() { resolve(); };
    tx.onerror = function() { resolve(); };
  });
}

function idbGetAll(store) {
  return new Promise(function(resolve) {
    if (!idb) return resolve([]);
    const tx = idb.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = function() { resolve(req.result || []); };
    req.onerror = function() { resolve([]); };
  });
}

function idbGetByArea(areaId) {
  return new Promise(function(resolve) {
    if (!idb) return resolve([]);
    const tx = idb.transaction('messages', 'readonly');
    const idx = tx.objectStore('messages').index('echoarea_id');
    const req = idx.getAll(areaId);
    req.onsuccess = function() { resolve((req.result || []).sort(function(a, b) { return a.id - b.id; })); };
    req.onerror = function() { resolve([]); };
  });
}

function idbAddOutbox(item) {
  return new Promise(function(resolve) {
    if (!idb) return resolve();
    const tx = idb.transaction('outbox', 'readwrite');
    tx.objectStore('outbox').add(item);
    tx.oncomplete = function() { resolve(); };
  });
}

function idbDeleteOutbox(qid) {
  return new Promise(function(resolve) {
    if (!idb) return resolve();
    const tx = idb.transaction('outbox', 'readwrite');
    tx.objectStore('outbox').delete(qid);
    tx.oncomplete = function() { resolve(); };
  });
}

let token = localStorage.getItem('gw_token') || '';
let currentUser = JSON.parse(localStorage.getItem('gw_user') || 'null');
let areas = [], currentArea = null, currentMsgs = [], currentMsgIdx = -1;
let netmailMsgs = [], showKludges = false, composeMode = 'echo', replyMsgObj = null, afLinks = [];

async function api(url, opts) {
  opts = opts || {};
  opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(url, opts);
  if (res.status === 401 && url !== '/api/login') {
    logout();
    throw new Error('Сессия истекла');
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Ошибка запроса');
  return data;
}

function updateOnlineIndicator() {
  const el = document.getElementById('netStatus');
  if (navigator.onLine) {
    el.textContent = '● Online'; el.className = 'status-pill online'; flushOutbox();
  } else {
    el.textContent = '● Offline'; el.className = 'status-pill offline';
  }
}
window.addEventListener('online', updateOnlineIndicator);
window.addEventListener('offline', updateOnlineIndicator);

async function doLogin() {
  const errEl = document.getElementById('loginErr');
  errEl.style.color = 'var(--cyan)';
  errEl.textContent = 'Проверка...';
  try {
    const username = document.getElementById('loginUser').value;
    const password = document.getElementById('loginPass').value;
    const data = await api('/api/login', { method: 'POST', body: JSON.stringify({ username: username, password: password }) });
    token = data.token; currentUser = data.user;
    localStorage.setItem('gw_token', token);
    localStorage.setItem('gw_user', JSON.stringify(currentUser));
    errEl.textContent = '';
    enterApp();
  } catch (e) {
    errEl.style.color = 'var(--red)';
    errEl.textContent = e.message;
  }
}

function logout() {
  token = ''; currentUser = null;
  localStorage.removeItem('gw_token'); localStorage.removeItem('gw_user');
  location.reload();
}

async function enterApp() {
  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('mainNav').style.display = 'flex';
  document.getElementById('btnSyncOffline').style.display = 'inline-block';
  document.getElementById('btnLogout').style.display = 'inline-block';
  document.getElementById('userAddr').textContent = '[' + currentUser.ftn_name + ' | ' + currentUser.ftn_address + ']';
  if (currentUser.is_admin) document.getElementById('tabUsers').classList.remove('hidden');
  await updateOutboxBadge();
  switchTab('areas');
}

function hideAllViews() {
  ['areasView', 'areaMsgsView', 'readView', 'composeView', 'netmailView', 'areafixView', 'outboxView', 'usersView']
    .forEach(function(id) { document.getElementById(id).classList.add('hidden'); });
  ['tabAreas', 'tabNetmail', 'tabAreafix', 'tabOutbox', 'tabUsers']
    .forEach(function(id) { document.getElementById(id).classList.remove('active'); });
}


async function switchTab(tab) {
  hideAllViews();
  if (tab === "areas") { document.getElementById("tabAreas").classList.add("active"); document.getElementById("areasView").classList.remove("hidden"); await loadAreas(); }
  else if (tab === "netmail") { document.getElementById("tabNetmail").classList.add("active"); document.getElementById("netmailView").classList.remove("hidden"); await loadNetmail(); }
  else if (tab === "areafix") { document.getElementById("tabAreafix").classList.add("active"); document.getElementById("areafixView").classList.remove("hidden"); await loadAreafix(); }
  else if (tab === "outbox") { document.getElementById("tabOutbox").classList.add("active"); document.getElementById("outboxView").classList.remove("hidden"); await renderOutbox(); }
  else if (tab === "users") { document.getElementById("tabUsers").classList.add("active"); document.getElementById("usersView").classList.remove("hidden"); await loadUsers(); }
}

async function loadAreas() {
  try {
    if (navigator.onLine) { areas = await api('/api/areas'); await idbPutAll('areas', areas); }
    else { areas = await idbGetAll('areas'); }
  } catch (e) { areas = await idbGetAll('areas'); }
  renderAreas();
}

function renderAreas() {
  const filter = document.getElementById('areaFilter').value.trim().toLowerCase();
  const onlyUnread = document.getElementById('onlyUnread').checked;
  const list = document.getElementById('areasList');
  const filtered = areas.filter(function(a) {
    if (filter && a.name.toLowerCase().indexOf(filter) === -1 && (a.description || '').toLowerCase().indexOf(filter) === -1) return false;
    if (onlyUnread && (!a.unread_msgs || a.unread_msgs <= 0)) return false;
    return true;
  });
  if (!filtered.length) { list.innerHTML = '<div style="padding:12px;color:var(--muted);">Нет эхоконференций по фильтру.</div>'; return; }
  list.innerHTML = filtered.map(function(a) {
    const cls = a.unread_msgs > 0 ? '' : 'zero';
    return '<div class="area-row" onclick="openArea(' + a.id + ')"><div><div class="area-name">' + esc(a.name) + '</div><div class="area-desc">' + esc(a.description || '') + '</div></div><span class="badge ' + cls + '">' + (a.unread_msgs || 0) + ' / ' + (a.total_msgs || 0) + '</span></div>';
  }).join('');
}

async function openArea(areaId) {
  currentArea = areas.find(function(a) { return Number(a.id) === Number(areaId); });
  if (!currentArea) return;
  hideAllViews();
  document.getElementById('areaMsgsView').classList.remove('hidden');
  document.getElementById('currentAreaTitle').textContent = currentArea.name;
  try {
    if (navigator.onLine) { currentMsgs = await api('/api/areas/' + areaId + '/messages?limit=150'); await idbPutAll('messages', currentMsgs); }
    else { currentMsgs = await idbGetByArea(areaId); }
  } catch (e) { currentMsgs = await idbGetByArea(areaId); }
  renderAreaMsgs();
}

function renderAreaMsgs() {
  const list = document.getElementById('msgsList');
  if (!currentMsgs.length) { list.innerHTML = '<div style="padding:12px;color:var(--muted);">В этой эхе пока нет сообщений.</div>'; return; }
  const lr = Number(currentArea.last_read_id || 0);
  list.innerHTML = currentMsgs.map(function(m, idx) {
    const unread = Number(m.id) > lr;
    const dt = m.date ? new Date(Number(m.date)).toLocaleString('ru-RU', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '';
    return '<div class="msg-row ' + (unread ? 'msg-unread' : '') + '" onclick="openMessage(' + idx + ', \'echo\')"><div style="overflow:hidden;text-overflow:ellipsis;"><div class="msg-subj">' + (unread ? '● ' : '') + esc(m.subject || '(без темы)') + '</div><div class="area-desc">' + esc(m.from_name) + ' (' + esc(m.from_ftn_addr) + ') → ' + esc(m.to_name) + '</div></div><div class="area-desc" style="white-space:nowrap;">' + dt + '</div></div>';
  }).join('');
}

async function openMessage(idx, source) {
  if (source === 'netmail') { currentMsgs = netmailMsgs; currentArea = null; }
  if (idx < 0 || idx >= currentMsgs.length) return;
  currentMsgIdx = idx;
  const m = currentMsgs.at(idx);
  hideAllViews();
  document.getElementById('readView').classList.remove('hidden');

  const dt = m.date ? new Date(Number(m.date)).toLocaleString('ru-RU') : '';
  const fromAddr = m.from_ftn_addr || m.from_address || '';
  const toAddr = m.to_address ? (' (' + m.to_address + ')') : '';
  const rawBody = m.message || m.text || '';

  const formattedLines = rawBody.split(/\r\n|\r|\n/).map(function(line) {
    const isKludge = line.charCodeAt(0) === 1 || line.indexOf('SEEN-BY:') === 0 || line.indexOf('AREA:') === 0;
    if (isKludge) return '<div class="line-kludge ' + (showKludges ? '' : 'hidden') + '">' + esc(line.replace(/^\x01/, '@')) + '</div>';
    if (line.trim().indexOf('---') === 0 || line.trim().indexOf('* Origin:') === 0) return '<div class="line-origin">' + esc(line) + '</div>';
    if (/^\s*[A-Za-zА-Яа-я0-9]{0,5}>/.test(line)) return '<div class="line-quote">' + esc(line) + '</div>';
    return '<div>' + (esc(line) || '&nbsp;') + '</div>';
  }).join('');

  document.getElementById('readContainer').innerHTML =
    '<div class="msg-header"><div><span class="lbl">Area:</span> <b style="color:var(--gold);">' + esc(currentArea ? currentArea.name : 'NETMAIL') + '</b></div>' +
    '<div><span class="lbl">From:</span> ' + esc(m.from_name) + ' &lt;' + esc(fromAddr) + '&gt;</div>' +
    '<div><span class="lbl">To:</span> ' + esc(m.to_name) + esc(toAddr) + '</div>' +
    '<div><span class="lbl">Subj:</span> <b>' + esc(m.subject || '') + '</b></div><div><span class="lbl">Date:</span> ' + dt + '</div></div>' +
    '<div class="msg-body">' + formattedLines + '</div>';

  if (currentArea && Number(m.id) > Number(currentArea.last_read_id || 0)) {
    currentArea.last_read_id = m.id;
    if (navigator.onLine) api('/api/areas/' + currentArea.id + '/read', { method: 'POST', body: JSON.stringify({ last_id: m.id }) }).catch(function() {});
  }
}

function navMsg(delta) { const next = currentMsgIdx + delta; if (next >= 0 && next < currentMsgs.length) openMessage(next, currentArea ? 'echo' : 'netmail'); }
function backFromRead() { if (currentArea) openArea(currentArea.id); else switchTab('netmail'); }
function toggleKludges() { showKludges = !showKludges; document.querySelectorAll('.line-kludge').forEach(function(el) { el.classList.toggle('hidden', !showKludges); }); }
async function markAllAreaRead() { if (!currentArea || !currentMsgs.length) return; const maxId = currentMsgs.at(-1).id; currentArea.last_read_id = maxId; renderAreaMsgs(); if (navigator.onLine) await api('/api/areas/' + currentArea.id + '/read', { method: 'POST', body: JSON.stringify({ last_id: maxId }) }); }

function openComposer(mode, replyObj) {
  composeMode = mode; replyMsgObj = replyObj || null; hideAllViews();
  document.getElementById('composeView').classList.remove('hidden');
  const isNet = mode === 'netmail';
  document.getElementById('composeNetmailFields').classList.toggle('hidden', !isNet);
  document.getElementById('composeTitle').textContent = isNet ? 'Новое письмо (Netmail)' : ('Новое сообщение в ' + currentArea.name);
  if (replyObj) {
    document.getElementById('compToName').value = replyObj.from_name || 'All';
    if (isNet) document.getElementById('compToAddr').value = replyObj.from_address || replyObj.from_ftn_addr || '';
    const subj = replyObj.subject || '';
    document.getElementById('compSubj').value = /^Re:/i.test(subj) ? subj : ('Re: ' + subj);
    const initials = (replyObj.from_name || 'XX').split(/\s+/).map(function(w) { return w.charAt(0); }).join('').slice(0, 2);
    const raw = (replyObj.message || replyObj.text || '').split(/\r\n|\r|\n/).filter(function(l) { return l.charCodeAt(0) !== 1 && l.indexOf('AREA:') !== 0 && l.indexOf('SEEN-BY:') !== 0 && l.indexOf('---') !== 0 && l.indexOf('* Origin:') !== 0; }).map(function(l) { return ' ' + initials + '> ' + l; }).join('\n');
    document.getElementById('compText').value = 'Привет, ' + replyObj.from_name + '!\n\n' + raw + '\n\n';
  } else {
    document.getElementById('compToName').value = isNet ? '' : 'All'; document.getElementById('compToAddr').value = ''; document.getElementById('compSubj').value = ''; document.getElementById('compText').value = '';
  }
}

function replyCurrent() { const m = currentMsgs.at(currentMsgIdx); if (m) openComposer(currentArea ? 'echo' : 'netmail', m); }
function cancelCompose() { if (currentMsgIdx >= 0) openMessage(currentMsgIdx, currentArea ? 'echo' : 'netmail'); else if (currentArea) openArea(currentArea.id); else switchTab('netmail'); }

async function submitMessage() {
  const payload = { mode: composeMode, area_id: currentArea ? currentArea.id : null, area_name: currentArea ? currentArea.name : 'NETMAIL', to_name: document.getElementById('compToName').value.trim() || 'All', to_address: document.getElementById('compToAddr').value.trim(), subject: document.getElementById('compSubj').value.trim() || '(no subject)', text: document.getElementById('compText').value.trim(), reply_msgid: replyMsgObj ? (replyMsgObj.msgid || '') : '' };
  if (!payload.text) return alert('Введите текст сообщения');
  if (!navigator.onLine) { await idbAddOutbox(payload); await updateOutboxBadge(); alert('Сохранено в офлайн-очередь.'); return cancelCompose(); }
  try {
    if (payload.mode === 'echo') { await api('/api/areas/' + payload.area_id + '/messages', { method: 'POST', body: JSON.stringify(payload) }); alert('Пакет .pkt создан!'); openArea(payload.area_id); }
    else { await api('/api/netmail', { method: 'POST', body: JSON.stringify(payload) }); alert('Netmail .pkt создан!'); switchTab('netmail'); }
  } catch (e) { await idbAddOutbox(payload); await updateOutboxBadge(); alert('Помещено в очередь: ' + e.message); }
}

async function updateOutboxBadge() { const q = await idbGetAll('outbox'); document.getElementById('outboxCount').textContent = q.length; }
async function renderOutbox() { const q = await idbGetAll('outbox'); document.getElementById('outboxList').innerHTML = q.length ? q.map(function(i) { return '<div style="padding:6px 0;border-bottom:1px solid var(--border);"><b>[' + esc(i.area_name) + ']</b> ' + esc(i.to_name) + ' — ' + esc(i.subject) + '</div>'; }).join('') : 'Очередь пуста.'; }
async function flushOutbox() { if (!navigator.onLine || !token) return; const q = await idbGetAll('outbox'); for (let i = 0; i < q.length; i++) { const item = q.at(i); try { await api(item.mode === 'echo' ? ('/api/areas/' + item.area_id + '/messages') : '/api/netmail', { method: 'POST', body: JSON.stringify(item) }); await idbDeleteOutbox(item.qid); } catch (e) { break; } } await updateOutboxBadge(); }
async function syncAllOffline() { if (!navigator.onLine) return alert('Вы офлайн'); const st = document.getElementById('syncStatus'); st.textContent = 'Синхронизация...'; try { areas = await api('/api/areas'); await idbPutAll('areas', areas); for (let i = 0; i < areas.length; i++) { const a = areas.at(i); st.textContent = 'Кэш ' + (i + 1) + '/' + areas.length; const msgs = await api('/api/areas/' + a.id + '/messages?limit=100'); await idbPutAll('messages', msgs); } await idbPutAll('netmail', await api('/api/netmail')); st.textContent = 'Офлайн-кэш готов!'; alert('Сохранено для офлайна!'); } catch (e) { st.textContent = 'Ошибка'; } }
async function loadNetmail() { try { netmailMsgs = navigator.onLine ? await api('/api/netmail') : await idbGetAll('netmail'); if (navigator.onLine) await idbPutAll('netmail', netmailMsgs); } catch (e) { netmailMsgs = await idbGetAll('netmail'); } document.getElementById('netmailList').innerHTML = netmailMsgs.length ? netmailMsgs.map(function(m, idx) { return '<div class="msg-row" onclick="openMessage(' + idx + ', \'netmail\')"><div><div class="msg-subj">' + esc(m.subject || '(без темы)') + '</div><div class="area-desc">' + esc(m.from_name) + ' (' + esc(m.from_address) + ') → ' + esc(m.to_name) + '</div></div></div>'; }).join('') : '<div style="padding:12px;color:var(--muted);">Нет писем Netmail.</div>'; }
async function loadAreafix() { afLinks = await api('/api/areafix/links'); document.getElementById('afLinkSelect').innerHTML = afLinks.map(function(l, i) { return '<option value="' + i + '">' + esc(l.ftn_address) + ' — ' + esc(l.station_name || '') + '</option>'; }).join(''); onAfLinkChange(); }
function onAfLinkChange() { const link = afLinks.at(parseInt(document.getElementById('afLinkSelect').value || '0', 10)); if (link) document.getElementById('afPassword').value = link.password || ''; }
async function sendAreafix() { const link = afLinks.at(parseInt(document.getElementById('afLinkSelect').value || '0', 10)); if (!link) return; try { await api('/api/areafix/send', { method: 'POST', body: JSON.stringify({ to_address: link.ftn_address, robot: document.getElementById('afRobot').value, password: document.getElementById('afPassword').value, commands: document.getElementById('afCommands').value }) }); alert('Запрос AreaFix отправлен!'); } catch (e) { alert(e.message); } }
async function loadUsers() { const users = await api('/api/users'); document.getElementById('usersList').innerHTML = users.map(function(u) { return '<div style="padding:6px 0;border-bottom:1px solid var(--border);"><b>' + esc(u.username) + '</b> — ' + esc(u.ftn_name) + ' (' + esc(u.ftn_address) + ')</div>'; }).join(''); }
async function createUser() { try { await api('/api/users', { method: 'POST', body: JSON.stringify({ username: document.getElementById('uLogin').value, password: document.getElementById('uPass').value, ftn_address: document.getElementById('uAddr').value, ftn_name: document.getElementById('uName').value, origin: document.getElementById('uOrigin').value, is_admin: false }) }); alert('Аккаунт создан!'); loadUsers(); } catch (e) { alert(e.message); } }
function esc(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

document.addEventListener('keydown', function(e) {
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

(async function() {
  await openIdb();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function() {});
  updateOnlineIndicator();
  if (token && currentUser) enterApp();
})();
