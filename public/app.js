// Copyright (c) 2023-2026 Oleg Nazaroff 2:50/700
// SPDX-License-Identifier: AGPL-3.0-or-later

const CP866_TBL = 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмноп░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀рстуфхцчшщъыьэюяЁёЄєЇїЎў°∙·√№¤■\u00a0';
const CP866_MAP = new Map([...CP866_TBL].map((c, i) => [c, 0x80 + i]));

function fixFidoMojibake(str) {
  if (!str || typeof str !== 'string') return str;
  if (/[╨╤][А-Яа-яЁё░-■]/.test(str)) {
    try {
      const bytes = [];
      for (const ch of str) {
        const c = ch.charCodeAt(0);
        if (c < 0x80) bytes.push(c);
        else if (CP866_MAP.has(ch)) bytes.push(CP866_MAP.get(ch));
        else return str;
      }
      const dec = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
      return dec;
    } catch (e) {}
  }
  if (/[├╬┬╧┼]/.test(str) && !/[А-Яа-яЁё]/.test(str)) {
    try {
      let out = '';
      for (let i = 0; i < str.length; i++) {
        const b = str.charCodeAt(i) & 0xff;
        out += b < 0x80 ? String.fromCharCode(b) : CP866_TBL[b - 0x80];
      }
      if (/[А-Яа-яЁё]{3,}/.test(out)) return out;
    } catch (e) {}
  }
  return str;
}

function showToast(msg, isError) {
  let el = document.getElementById('gwToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'gwToast';
    el.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:9999;padding:10px 16px;border-radius:6px;font-weight:bold;box-shadow:0 4px 14px rgba(0,0,0,0.5);transition:opacity 0.3s;pointer-events:none;max-width:90vw;';
    document.body.appendChild(el);
  }
  el.style.background = isError ? 'var(--red, #d9534f)' : 'var(--header, #1c2b54)';
  el.style.color = isError ? '#0a1124' : 'var(--cyan, #5ce1e6)';
  el.style.border = '1px solid ' + (isError ? '#ff8a8a' : 'var(--cyan, #5ce1e6)');
  const cleanMsg = String(msg || '').split(location.origin).join('').split(location.hostname).join('').trim();
  el.textContent = cleanMsg;
  el.style.opacity = '1';
  clearTimeout(el._t);
  const ttl = window.innerWidth > window.innerHeight ? 1200 : 1800;
  el._t = setTimeout(() => { el.style.opacity = '0'; }, ttl);
}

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


let globalRwFirst = localStorage.getItem('gw_rw_first') === '1';
let globalOnlyUnread = localStorage.getItem('gw_only_unread') === '1';

function toggleMobAreaSearch() {
  const inp = document.getElementById('areaFilter');
  if (!inp) return;
  if (document.getElementById('areasView').classList.contains('hidden')) switchTab('areas');
  const open = inp.classList.toggle('mob-search-open');
  if (open) { inp.focus(); } else { inp.value = ''; renderAreas(); }
}
function toggleShowOutboxFolder() { localStorage.setItem('gw_show_outbox_folder', localStorage.getItem('gw_show_outbox_folder') === '1' ? '0' : '1'); syncSettingsMenuState(); renderAreas(); }
function toggleShowFiltersFolder() { localStorage.setItem('gw_show_filters', localStorage.getItem('gw_show_filters') === '1' ? '0' : '1'); syncSettingsMenuState(); renderAreas(); }
function ensureHeaderAndMenuControls() {
  const sw = document.getElementById('settingsWrap');
  if (sw && !document.getElementById('btnMobSearch')) {
    const sb = Object.assign(document.createElement('button'), { id: 'btnMobSearch', type: 'button', title: 'Поиск по эхам', textContent: '🔍', onclick: toggleMobAreaSearch });
    sw.parentNode.insertBefore(sb, sw);
  }
  const sm = document.getElementById('settingsMenu'), ref = document.getElementById('btnMenuRwFirst') || (sm && sm.firstChild);
  if (sm && !document.getElementById('btnMenuOutboxFolder')) {
    const ob = Object.assign(document.createElement('button'), { id: 'btnMenuOutboxFolder', type: 'button', textContent: 'Очередь', onclick: toggleShowOutboxFolder });
    ref && ref.nextSibling ? sm.insertBefore(ob, ref.nextSibling) : sm.appendChild(ob);
  }
  if (sm && !document.getElementById('btnMenuFilters')) {
    const fb = Object.assign(document.createElement('button'), { id: 'btnMenuFilters', type: 'button', textContent: 'Фильтры', onclick: toggleShowFiltersFolder });
    const obEl = document.getElementById('btnMenuOutboxFolder') || ref;
    obEl && obEl.nextSibling ? sm.insertBefore(fb, obEl.nextSibling) : sm.appendChild(fb);
  }
  const afInp = document.getElementById('areaFilter');
  if (afInp && !document.getElementById('btnDesktopMsgSearch')) {
const w = document.createElement('div'); w.className = 'area-filter-bar';
    afInp.parentNode.insertBefore(w, afInp); w.appendChild(afInp); afInp.style.marginBottom = '0';
const b = Object.assign(document.createElement('button'), { id: 'btnDesktopMsgSearch', type: 'button', textContent: '🔍 Поиск', onclick: () => openSearchView() });
    b.style.cssText = 'margin:0;white-space:nowrap;flex-shrink:0;'; w.appendChild(b);
  }
  if (sm && !document.getElementById('btnMenuScoring')) { const scb = Object.assign(document.createElement('button'), { id: 'btnMenuScoring', type: 'button', textContent: 'Скоринг / Твит', onclick: () => { closeSettingsMenu(); switchTab('scoring'); } }); sm.insertBefore(scb, document.getElementById('btnMenuFilters') || sm.firstChild); }
  if (sm && !document.getElementById('btnMenuStarredFolder')) {
    const stb = Object.assign(document.createElement('button'), {
      id: 'btnMenuStarredFolder', type: 'button', textContent: 'Избранное',
      onclick: () => {
        localStorage.setItem('gw_show_starred_folder', localStorage.getItem('gw_show_starred_folder') === '1' ? '0' : '1');
        syncSettingsMenuState(); renderAreas();
      }
    });
    const refF = document.getElementById('btnMenuFilters') || sm.firstChild;
    refF && refF.nextSibling ? sm.insertBefore(stb, refF.nextSibling) : sm.appendChild(stb);
  }
  const bst = document.getElementById('btnMenuStarredFolder');
  if (bst) bst.classList.toggle('active', localStorage.getItem('gw_show_starred_folder') === '1');
  const bo = document.getElementById('btnMenuOutboxFolder'); if (bo) { bo.textContent = 'Очередь'; bo.classList.toggle('active', localStorage.getItem('gw_show_outbox_folder') === '1'); }
  const bf = document.getElementById('btnMenuFilters'); if (bf) bf.classList.toggle('active', localStorage.getItem('gw_show_filters') === '1');
}

function syncSettingsMenuState() {
  ensureHeaderAndMenuControls();
  const bUnread = document.getElementById('btnMenuOnlyUnread');
  const bRw = document.getElementById('btnMenuRwFirst');
  const bKl = document.getElementById('btnMenuKludges');
  const sSort = document.getElementById('globalSortSelect');
  if (bUnread) bUnread.classList.toggle('active', globalOnlyUnread);
  if (bRw) bRw.classList.toggle('active', globalRwFirst);
  if (bKl) bKl.classList.toggle('active', showKludges);
  if (sSort) sSort.value = echoSortMode;
  if (typeof syncSortDirBtn === "function") syncSortDirBtn();
  if (typeof updateUndoQuoteBtn === "function") updateUndoQuoteBtn();
}

function toggleCollapseBox(bodyId, arrowId) {
  const box = document.getElementById(bodyId);
  const arr = document.getElementById(arrowId);
  if (!box) return;
  const willShow = box.classList.contains('hidden') || box.style.display === 'none';
  box.classList.toggle('hidden', !willShow);
  box.style.display = willShow ? 'block' : 'none';
  if (arr) arr.textContent = willShow ? '▼' : '▶';
}

function toggleGlobalRwFirst() {
  globalRwFirst = !globalRwFirst;
  localStorage.setItem('gw_rw_first', globalRwFirst ? '1' : '0');
  syncSettingsMenuState();
  renderAreas();
}

function toggleGlobalOnlyUnread() {
  globalOnlyUnread = !globalOnlyUnread;
  localStorage.setItem('gw_only_unread', globalOnlyUnread ? '1' : '0');
  syncSettingsMenuState();
  renderAreas();
  if (currentArea && currentArea.id === 'starred') openStarredArea(); else if (currentArea) renderAreaMsgs();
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
        if (appIsOnline) {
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

let prevBeforeSettings = null;
function returnFromSettingsView() {
  closeSettingsMenu();
  const prev = prevBeforeSettings;
  prevBeforeSettings = null;
  if (prev && prev.view === "read" && Array.isArray(currentMsgs) && currentMsgs.length > 0) {
    openMessage(Math.min(Math.max(0, Number(prev.msgIdx || 0)), currentMsgs.length - 1), prev.source || "echo");
    return;
  }
  if (prev && prev.view === "areaMsgs" && prev.areaId) {
    openArea(prev.areaId);
    return;
  }
  if (prev && prev.view === "netmail") {
    switchTab("netmail");
    return;
  }
  switchTab("areas");
}
function toggleSettingsMenu(e) {
  if (e) e.stopPropagation();
  const subViews = ["aboutView", "helpView", "faqView", "searchView", "scoringView", "profileView", "areafixView", "outboxView", "usersView"];
  const activeSub = subViews.find(id => { const el = document.getElementById(id); return el && !el.classList.contains("hidden"); });
  if (activeSub) {
    returnFromSettingsView();
    return;
  }
  const m = document.getElementById("settingsMenu");
  if (m) {
    const opening = m.classList.contains("hidden");
    if (opening) {
      if (!document.getElementById("readView").classList.contains("hidden")) {
        prevBeforeSettings = { view: "read", source: currentArea ? "echo" : "netmail", areaId: currentArea ? currentArea.id : null, msgIdx: currentMsgIdx };
      } else if (!document.getElementById("areaMsgsView").classList.contains("hidden") && currentArea) {
        prevBeforeSettings = { view: "areaMsgs", areaId: currentArea.id };
      } else if (!document.getElementById("netmailView").classList.contains("hidden")) {
        prevBeforeSettings = { view: "netmail" };
      } else {
        prevBeforeSettings = { view: "areas" };
      }
    }
    m.classList.toggle("hidden");
    if (!m.classList.contains("hidden")) syncSettingsMenuState();
  }
}

function toggleAboutSubmenu() {
  const sub = document.getElementById('aboutSubmenu');
  const btn = document.getElementById('btnAboutSubmenu');
  if (!sub) return;
  const willOpen = sub.classList.contains('hidden');
  sub.classList.toggle('hidden', !willOpen);
  if (btn) btn.classList.toggle('active', willOpen);
}

function closeSettingsMenu() {
  const sub = document.getElementById("aboutSubmenu"); if (sub) sub.classList.add("hidden");
  const sBtn = document.getElementById("btnAboutSubmenu"); if (sBtn) sBtn.classList.remove("active");
  const m = document.getElementById("settingsMenu");
  if (m) m.classList.add("hidden");
}
document.addEventListener("click", e => {
  const w = document.getElementById("settingsWrap");
  if (w && !w.contains(e.target)) closeSettingsMenu();
});
function scrollToAppTop() {
  const m = document.querySelector('main');
  if (m) m.scrollTop = 0;
  window.scrollTo(0, 0);
}
function ensureMobTplSelector() {
  const fp = document.getElementById('fontPanel');
  if (!fp || document.getElementById('cfgMobTpl')) return;
  const wrap = document.createElement('div');
  wrap.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px solid var(--border);';
  wrap.innerHTML = '<div style="color:var(--cyan);font-size:0.85em;margin-bottom:4px;">Мобильный / планшетный шаблон (&le;900px):</div><select id="cfgMobTpl" onchange="saveMobTplSetting()" style="margin:0;"><option value="default">Десктоп</option><option value="edge">HotdogEd Blue</option><option value="oled">HotdogEd OLED Deep Black</option><option value="compact">HotdogEd OLED Компакт</option></select>';
  fp.appendChild(wrap);
  const sel = document.getElementById('cfgMobTpl');
  if (sel) sel.value = localStorage.getItem('gw_mob_tpl') || 'edge';
}
function applyMobTplSetting() {
  const v = localStorage.getItem('gw_mob_tpl') || 'edge';
  document.body.classList.remove('mob-tpl-default', 'mob-tpl-edge', 'mob-tpl-oled', 'mob-tpl-compact');
  document.body.classList.add('mob-tpl-' + v);
  const sel = document.getElementById('cfgMobTpl');
  if (sel) sel.value = v;
}
function saveMobTplSetting() {
  const sel = document.getElementById('cfgMobTpl');
  if (!sel) return;
  localStorage.setItem('gw_mob_tpl', sel.value);
  applyMobTplSetting();
  if (token && currentUser && appIsOnline) {
    api('/api/me/profile', { method: 'POST', body: JSON.stringify({ settings_json: { mob_tpl: sel.value } }) }).then(r => {
      if (r && r.user) { currentUser = r.user; localStorage.setItem('gw_user', JSON.stringify(currentUser)); }
    }).catch(() => {});
  }
}
function toggleFontPanel() {
  ensureMobTplSelector();
  applyMobTplSetting();
  const fp = document.getElementById('fontPanel');
  fp.classList.toggle('hidden');
  if (!fp.classList.contains('hidden')) scrollToAppTop();
}
function applyFontSettings() {
  const cfg = JSON.parse(localStorage.getItem('gw_font_cfg') || '{"family":"gothic","size":"18","tall":"1.15"}');
  const ff = FONT_MAP[cfg.family] || FONT_MAP.gothic; document.documentElement.style.setProperty('--gw-font', ff); document.body.style.fontFamily = ff;
  document.documentElement.style.setProperty('--gw-size', (cfg.size || '18') + 'px');
  document.documentElement.style.setProperty('--gw-tall', cfg.tall || '1.15');
  if (document.getElementById('cfgFontFamily')) document.getElementById('cfgFontFamily').value = cfg.family || 'gothic';
  if (document.getElementById('cfgFontSize')) document.getElementById('cfgFontSize').value = cfg.size || '18';
  if (document.getElementById('cfgFontTall')) document.getElementById('cfgFontTall').value = cfg.tall || '1.15';
  if (typeof applyMobTplSetting === 'function') applyMobTplSetting();
}
function saveFontSettings() {
  localStorage.setItem('gw_font_cfg', JSON.stringify({
    family: document.getElementById('cfgFontFamily').value,
    size: document.getElementById('cfgFontSize').value,
    tall: document.getElementById('cfgFontTall').value
  }));
  applyFontSettings(); ensureHeaderAndMenuControls(); syncSettingsMenuState();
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
      if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts', { keyPath: 'draft_id' });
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
  return new Promise(r => { if (!idb) return r(); const tx = idb.transaction('pending', 'readwrite'); tx.objectStore('pending').put(m); tx.oncomplete = r; tx.onerror = r; });
}
function idbDeletePending(localId) {
  return new Promise(r => { if (!idb) return r(); const tx = idb.transaction('pending', 'readwrite'); tx.objectStore('pending').delete(localId); tx.oncomplete = r; tx.onerror = r; });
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
// Цепочки (треды) по-умолчанию включены - 0, выключены - 1
let echoThreadMode = localStorage.getItem('gw_thread_mode') === '1', expandedEchoThreads = new Set(), echoSelectMode = false, selectedEchoIds = new Set();

let echoSortMode = localStorage.getItem('gw_echo_sort') || 'date';
let nmSortMode = localStorage.getItem('gw_nm_sort') || 'date';
let globalSortDir = localStorage.getItem('gw_sort_dir') || 'desc';

if (echoSortMode === 'newest' || echoSortMode === 'date_desc') echoSortMode = 'date';
if (echoSortMode === 'oldest') { echoSortMode = 'id'; globalSortDir = 'asc'; }
if (nmSortMode === 'newest' || nmSortMode === 'date_desc') nmSortMode = 'date';
if (nmSortMode === 'oldest') { nmSortMode = 'id'; globalSortDir = 'asc'; }

function syncSortDirBtn() {
  const btn = document.getElementById('btnSortDir');
  if (!btn) return;
  const isDesc = (globalSortDir === 'desc');
  btn.textContent = isDesc ? 'Спад' : 'Рост';
  btn.classList.toggle('active', isDesc);
}

function toggleGlobalSortDir() {
  globalSortDir = (globalSortDir === 'desc') ? 'asc' : 'desc';
  localStorage.setItem('gw_sort_dir', globalSortDir);
  syncSortDirBtn();
  if (currentArea) renderAreaMsgs();
  if (Array.isArray(netmailMsgs) && !document.getElementById('netmailView').classList.contains('hidden')) renderNetmail();
}

function changeGlobalSortMode(val) {
  echoSortMode = val;
  nmSortMode = val;
  localStorage.setItem('gw_echo_sort', val);
  localStorage.setItem('gw_nm_sort', val);
  if (currentArea) renderAreaMsgs();
  if (Array.isArray(netmailMsgs) && !document.getElementById('netmailView').classList.contains('hidden')) renderNetmail();
}

function normMsgTs(m) {
  let d = Number(m && m.date ? m.date : 0);
  if (d > 0 && d < 1e12) d *= 1000;
  return d;
}

function getOwnMessageKind(m) {
  if (!m || !currentUser) return '';
  const norm = typeof normalizeFtnAddr === 'function'
    ? normalizeFtnAddr
    : a => String(a || '').trim().toLowerCase().replace(/@.*$/, '').replace(/\.0$/, '');
  const fromAddr = norm(m.from_ftn_addr || m.from_address || '');
  const ownNodeAddrs = [currentUser.ftn_address, currentUser.post_ftn_address].map(norm).filter(Boolean);
  const isFromMyNode = Boolean(fromAddr && ownNodeAddrs.includes(fromAddr));
  if (!isFromMyNode) return '';

  const rawPath = String(m.path || '').trim();
  if (rawPath) {
    const localNetNodes = new Set(ownNodeAddrs.map(a => a.replace(/^\d+:/, '').replace(/\.\d+$/, '')));
    const pathTokens = rawPath.split(/\s+/).map(t => t.replace(/^\d+:/, '').replace(/\.\d+$/, '')).filter(Boolean);
    if (pathTokens.some(tok => !localNetNodes.has(tok))) return '';
  }

  const fromName = String(m.from_name || '').trim().toLowerCase();
  const myName = String(currentUser.ftn_name || '').trim().toLowerCase();
  let nameMatch = Boolean(fromName && myName && fromName === myName);
  if (!nameMatch && fromName) {
    const cMap = getEchoCustomNamesMap();
    const customVals = Object.values(cMap).map(v => String(v || '').trim().toLowerCase()).filter(Boolean);
    if (customVals.includes(fromName)) nameMatch = true;
  }
  if (!nameMatch && fromName && /^(co)?moderator\s+/i.test(fromName)) {
    const modList = (currentUser.mod_areas || []).map(x => String(x).toUpperCase());
    const aName = String(m.area_name || (currentArea && currentArea.name) || '').toUpperCase();
    if (aName && modList.includes(aName)) nameMatch = true;
  }

  if (nameMatch) return 'self';
  return 'robot';
}

function getThreadOwnMeta(items) {
  const kinds = items.map(it => getOwnMessageKind(it.m));
  const kind = kinds.includes('self') ? 'self' : (kinds.includes('robot') ? 'robot' : '');
  const rowStyle = getOwnRowCss(kind) || 'background:rgba(255,255,255,0.03);';
  const fmtAuthor = m => {
    const k = getOwnMessageKind(m);
    if (k === 'self') return '<span style="color:var(--green, #4caf50);">' + esc(m.from_name) + '</span>';
    if (k === 'robot') return '<span style="color:#388e5a;">' + esc(m.from_name) + '</span>';
    return esc(m.from_name);
  };
  return { kind, rowStyle, fmtAuthor };
}

function isOwnFtnMessage(m) {
  return Boolean(getOwnMessageKind(m));
}


function getCpReadSet() {
  try { return new Set(JSON.parse(localStorage.getItem('gw_cp_read_' + (currentUser ? currentUser.id : 0)) || '[]').map(String)); } catch (e) { return new Set(); }
}
function markCpMsgRead(m) {
  if (!m) return;
  const s = getCpReadSet();
  s.add(String(m.msgid || (String(m.echoarea_id || 0) + '_' + String(m.id || 0))));
  try { localStorage.setItem('gw_cp_read_' + (currentUser ? currentUser.id : 0), JSON.stringify([...s].slice(-1000))); } catch (e) {}
}
function isVirtualMsgUnread(m) {
  if (!m || m.is_pending) return false;
  if (m.mode === 'netmail' || String(m.area_name || '').toUpperCase() === 'NETMAIL') {
    if (!m.id || !Number.isFinite(Number(m.id))) return false;
    return isIncomingNetmail(m) && !getReadNetmailSet().has(Number(m.id));
  }
  const key = String(m.msgid || (String(m.echoarea_id || 0) + '_' + String(m.id || 0)));
  if (getCpReadSet().has(key)) return false;
  const rA = areas.find(a => Number(a.id) === Number(m.echoarea_id) || String(a.name).toUpperCase() === String(m.area_name || '').toUpperCase());
  const rLr = rA ? Number(rA.last_read_id || 0) : 0;
  const rFSet = rA ? getEchoForcedUnreadSet(rA.id) : new Set();
  return isEchoMsgUnread(m, rLr, rFSet);
}

function sortMsgItems(items, mode) {
  const arr = items.slice();
  const dir = (globalSortDir === 'asc') ? 1 : -1;
  const isVirt = Boolean(currentArea && currentArea.is_virtual);
  if (mode === 'stars') return arr.sort((a, b) => ((getMsgStars(b.m) - getMsgStars(a.m)) * (-dir)) || ((normMsgTs(a.m) - normMsgTs(b.m)) * dir));
  if (mode === 'subj') {
    return arr.sort((a, b) => {
      const sa = String(a.m.subject || '').replace(/^(re(\[\d+\])?:\s*)+/i, '').trim();
      const sb = String(b.m.subject || '').replace(/^(re(\[\d+\])?:\s*)+/i, '').trim();
      return (sa.localeCompare(sb, 'ru') * dir) || ((normMsgTs(a.m) - normMsgTs(b.m)) * dir);
    });
  }
  if (mode === 'id' && !isVirt) {
    return arr.sort((a, b) => (Number(a.m.id || 0) - Number(b.m.id || 0)) * dir);
  }
  return arr.sort((a, b) => ((normMsgTs(a.m) - normMsgTs(b.m)) * dir) || ((Number(a.m.id || 0) - Number(b.m.id || 0)) * dir));
}

function sortThreadGroups(entries, mode) {
  const dir = (globalSortDir === 'asc') ? 1 : -1;
  const isVirt = Boolean(currentArea && currentArea.is_virtual);
  return entries.sort((a, b) => {
    const itemsA = a[1], itemsB = b[1];
    if (mode === 'stars') { const sA = Math.max(...itemsA.map(x => getMsgStars(x.m))), sB = Math.max(...itemsB.map(x => getMsgStars(x.m))); return ((sB - sA) * (-dir)) || ((normMsgTs(itemsA[0].m) - normMsgTs(itemsB[0].m)) * dir); }
    if (mode === 'subj') return a[0].localeCompare(b[0], 'ru') * dir;
    if (mode === 'id' && !isVirt) {
      const vA = dir === 1 ? Math.min(...itemsA.map(x => Number(x.m.id || 0))) : Math.max(...itemsA.map(x => Number(x.m.id || 0)));
      const vB = dir === 1 ? Math.min(...itemsB.map(x => Number(x.m.id || 0))) : Math.max(...itemsB.map(x => Number(x.m.id || 0)));
      return (vA - vB) * dir;
    }
    const tA = dir === 1 ? Math.min(...itemsA.map(x => normMsgTs(x.m))) : Math.max(...itemsA.map(x => normMsgTs(x.m)));
    const tB = dir === 1 ? Math.min(...itemsB.map(x => normMsgTs(x.m))) : Math.max(...itemsB.map(x => normMsgTs(x.m)));
    return (tA - tB) * dir;
  });
}

function toggleEchoSelectMode() {
  echoSelectMode = !echoSelectMode; selectedEchoIds.clear();
  const btn = document.getElementById('btnEchoSelectMode');
  if (btn) { btn.classList.toggle('active', echoSelectMode); btn.textContent = echoSelectMode ? 'Отмена' : 'Выбрать...'; }
  updateEchoActionBtn(); renderAreaMsgs();
}
function updateEchoActionBtn() {
  const b = document.getElementById('btnEchoMarkUnread'); if (!b) return;
  b.classList.toggle('hidden', !echoSelectMode); b.textContent = 'Пометить непрочитанным (' + selectedEchoIds.size + ')';
}
function toggleEchoItemSelect(id, checked, e) { if (e) e.stopPropagation(); id = Number(id); checked ? selectedEchoIds.add(id) : selectedEchoIds.delete(id); updateEchoActionBtn(); }
function toggleEchoGroupSelect(ids, checked, e) { if (e) e.stopPropagation(); ids.forEach(id => checked ? selectedEchoIds.add(Number(id)) : selectedEchoIds.delete(Number(id))); updateEchoActionBtn(); renderAreaMsgs(); }
function markSelectedEchoUnread() {
  if (!currentArea || !selectedEchoIds.size) return;
  if (currentArea.is_virtual) {
    const cpRead = getCpReadSet();
    const nmRead = getReadNetmailSet();
    let nmChanged = false;
    for (const m of (currentMsgs || [])) {
      if (!m || !selectedEchoIds.has(Number(m.id))) continue;
      if (m.mode === 'netmail' || String(m.area_name || '').toUpperCase() === 'NETMAIL') {
        nmRead.delete(Number(m.id));
        nmChanged = true;
      } else {
        const key = String(m.msgid || (String(m.echoarea_id || 0) + '_' + String(m.id || 0)));
        cpRead.delete(key);
        const rA = areas.find(a => Number(a.id) === Number(m.echoarea_id) || String(a.name).toUpperCase() === String(m.area_name || '').toUpperCase());
        if (rA) {
          const rf = getEchoForcedUnreadSet(rA.id);
          rf.add(Number(m.id));
          saveEchoForcedUnreadSet(rA.id, rf);
        }
      }
    }
    try { localStorage.setItem('gw_cp_read_' + (currentUser ? currentUser.id : 0), JSON.stringify([...cpRead].slice(-1000))); } catch (e) {}
    if (nmChanged) {
      try { localStorage.setItem('gw_read_nm_' + (currentUser ? currentUser.id : 0), JSON.stringify([...nmRead].slice(-500))); } catch (e) {}
      updateNetmailBadge();
    }
  } else {
    const fSet = getEchoForcedUnreadSet(currentArea.id);
    selectedEchoIds.forEach(id => fSet.add(Number(id)));
    saveEchoForcedUnreadSet(currentArea.id, fSet);
  }
  selectedEchoIds.clear();
  echoSelectMode = false;
  const btn = document.getElementById('btnEchoSelectMode');
  if (btn) { btn.classList.remove('active'); btn.textContent = 'Выбрать...'; }
  updateEchoActionBtn();
  renderAreaMsgs();
}

//function toggleEchoThreadMode() {
//  setTimeout(() => { localStorage.setItem('gw_thread_mode', echoThreadMode ? '1' : '0'); if (typeof syncSettingsMenuState === 'function') syncSettingsMenuState(); }, 0); echoThreadMode = !echoThreadMode; const btn = document.getElementById('btnEchoThreads'); if (btn) btn.classList.toggle('active', echoThreadMode); renderAreaMsgs(); }

function toggleEchoThreadMode() {
  echoThreadMode = !echoThreadMode;
  localStorage.setItem('gw_thread_mode', echoThreadMode ? '1' : '0');
  const btn = document.getElementById('btnEchoThreads');
  if (btn) btn.classList.toggle('active', echoThreadMode);
  if (typeof syncSettingsMenuState === 'function') syncSettingsMenuState();
  renderAreaMsgs();
}

function toggleEchoThread(key) { expandedEchoThreads.has(key) ? expandedEchoThreads.delete(key) : expandedEchoThreads.add(key); renderAreaMsgs(); }

let nmSelectMode = false, selectedNmIds = new Set(), expandedNmThreads = new Set();
function toggleNmThread(key) { expandedNmThreads.has(key) ? expandedNmThreads.delete(key) : expandedNmThreads.add(key); renderNetmail(); }
function toggleNmSelectMode() {
  nmSelectMode = !nmSelectMode; selectedNmIds.clear();
  const btn = document.getElementById('btnNmSelectMode');
  if (btn) { btn.classList.toggle('active', nmSelectMode); btn.textContent = nmSelectMode ? 'Отмена' : 'Выбрать...'; }
  updateNmActionBtn(); renderNetmail();
}
function updateNmActionBtn() {
  const b = document.getElementById('btnNmMarkUnread'); if (!b) return;
  b.classList.toggle('hidden', !nmSelectMode); b.textContent = 'Пометить непрочитанным (' + selectedNmIds.size + ')';
}
function toggleNmItemSelect(id, checked, e) { if (e) e.stopPropagation(); id = Number(id); checked ? selectedNmIds.add(id) : selectedNmIds.delete(id); updateNmActionBtn(); }
function toggleNmGroupSelect(ids, checked, e) { if (e) e.stopPropagation(); ids.forEach(id => checked ? selectedNmIds.add(Number(id)) : selectedNmIds.delete(Number(id))); updateNmActionBtn(); renderNetmail(); }
function markSelectedNmUnread() {
  if (!selectedNmIds.size) return;
  const s = getReadNetmailSet();
  selectedNmIds.forEach(id => s.delete(Number(id)));
  localStorage.setItem('gw_read_nm_' + (currentUser ? currentUser.id : 0), JSON.stringify([...s].slice(-500)));
  selectedNmIds.clear(); nmSelectMode = false;
  const btn = document.getElementById('btnNmSelectMode'); if (btn) { btn.classList.remove('active'); btn.textContent = 'Выбрать...'; }
  updateNmActionBtn(); updateNetmailBadge(); renderNetmail();
}

let token = localStorage.getItem('gw_token') || '';
let currentUser = JSON.parse(localStorage.getItem('gw_user') || 'null');
let areas = [], currentArea = null, currentMsgs = [], currentMsgIdx = -1;
const areaBaseUnread = new Map();
let areaBaseLoadedUid = null;
function loadBaseUnreadFromStorage() {
  const uid = currentUser ? currentUser.id : null;
  if (!uid || areaBaseLoadedUid === uid) return;
  areaBaseLoadedUid = uid;
  areaBaseUnread.clear();
  try {
    const saved = JSON.parse(localStorage.getItem("gw_base_unread_" + uid) || "{}");
    Object.entries(saved).forEach(([k, v]) => areaBaseUnread.set(Number(k), Math.max(0, Number(v) || 0)));
  } catch (e) {}
}
function saveBaseUnreadToStorage() {
  const uid = currentUser ? currentUser.id : null;
  if (!uid) return;
  try {
    const obj = {};
    areaBaseUnread.forEach((v, k) => { obj[k] = v; });
    localStorage.setItem("gw_base_unread_" + uid, JSON.stringify(obj));
  } catch (e) {}
}

function syncBaseUnread(list) {
  loadBaseUnreadFromStorage();
  let changed = false;
  (list || []).forEach(a => {
    const id = Number(a.id);
    const forcedSz = typeof getEchoForcedUnreadSet === 'function' ? getEchoForcedUnreadSet(id).size : 0;
    const u = Math.max(0, Number(a.unread_msgs || 0), forcedSz);
    if (!areaBaseUnread.has(id) || u <= areaBaseUnread.get(id)) {
      if (areaBaseUnread.get(id) !== u) {
        areaBaseUnread.set(id, u);
        changed = true;
      }
    }
  });
  if (changed) saveBaseUnreadToStorage();
}
function getDeltaTag(a) {
  if (!a) return '';
  loadBaseUnreadFromStorage();
  const id = Number(a.id);
  const forcedSz = typeof getEchoForcedUnreadSet === 'function' ? getEchoForcedUnreadSet(id).size : 0;
  const u = Math.max(0, Number(a.unread_msgs || 0), forcedSz);
  if (u === 0) {
    if (areaBaseUnread.get(id) !== 0) {
      areaBaseUnread.set(id, 0);
      saveBaseUnreadToStorage();
    }
    return '';
  }
  const base = areaBaseUnread.has(id) ? areaBaseUnread.get(id) : u;
  const d = Math.max(0, u - base);
  return d > 0 ? ' <span style="color:#ff0000;font-weight:normal;">(+' + d + ')</span>' : '';
}

let netmailMsgs = [], showKludges = false, composeMode = 'echo', replyMsgObj = null, afLinks = [], afAreasList = [];

let appIsOnline = navigator.onLine;

// Зеленая/красная "точка" индикатора офлайн/онлайн
function setAppOnlineState(online) {
  const next = Boolean(online);
  const el = document.getElementById('netStatus');
  if (el) {
    el.textContent = next ? '● Online' : '● Offline';
    el.className = 'status-pill ' + (next ? 'online' : 'offline');
  }
  if (!appIsOnline && next) {
    appIsOnline = true;
    flushOutbox();
    setTimeout(autoCacheUnreadAreas, 1500);
  } else {
    appIsOnline = next;
  }
}

async function api(url, opts) {
  if (typeof url === 'string' && url.includes('/read')) lastReadWriteTs = Date.now();

  opts = opts || {};
  opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  opts.signal = ctrl.signal;
  try {
    const res = await fetch(url, opts);
    clearTimeout(timer);
    setAppOnlineState(true);
    if (res.status === 401 && url !== '/api/login') { logout(true); throw new Error('Сессия истекла'); }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Ошибка запроса');
    return data;
  } catch (err) {
    clearTimeout(timer);
    if (err.name === 'AbortError' || err instanceof TypeError || !navigator.onLine) {
      setAppOnlineState(false);
    }
    throw err;
  }
}

async function probeNetworkStatus() {
  if (document.visibilityState === 'hidden') return;
  if (!navigator.onLine) {
    setAppOnlineState(false);
    return;
  }
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 2000);
  try {
    const res = await fetch('/api/me?ping=' + Date.now(), {
      method: 'GET',
      headers: token ? { 'Authorization': 'Bearer ' + token } : {},
      cache: 'no-store',
      signal: ctrl.signal
    });
    clearTimeout(t);
    setAppOnlineState(Boolean(res && res.status > 0));
  } catch (e) {
    clearTimeout(t);
    setAppOnlineState(false);
  }
}

function updateOnlineIndicator() {
  if (!navigator.onLine) setAppOnlineState(false);
  else probeNetworkStatus();
}
window.addEventListener('online', updateOnlineIndicator);
window.addEventListener('offline', updateOnlineIndicator);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') probeNetworkStatus();
});
setInterval(probeNetworkStatus, 5000);

let lastReadWriteTs = 0;
let isBgPolling = false;
async function backgroundPoll() {
  if (isBgPolling || !token || !currentUser || !appIsOnline || document.visibilityState === "hidden") return;
  isBgPolling = true;
  try {
    const freshAreas = await api("/api/areas");
          if (Array.isArray(freshAreas)) {
        if (window.lastReadWriteTs && (Date.now() - window.lastReadWriteTs < 3000)) {
          isBgPolling = false;
          return;
        }
        const prevMap = new Map((areas || []).map(a => [Number(a.id), a]));
        let areasChanged = freshAreas.length !== (areas || []).length;
        areas = freshAreas.map(a => {
          const prev = prevMap.get(Number(a.id));
          const lr = Number(a.last_read_id || 0);
          const unread = Math.max(0, Number(a.unread_msgs || 0));
          if (!prev || Number(prev.unread_msgs || 0) !== unread || Number(prev.last_read_id || 0) !== lr || Number(prev.total_msgs || 0) !== Number(a.total_msgs || 0) || Number(prev.max_id || 0) !== Number(a.max_id || 0)) {
            areasChanged = true;
          }
          return Object.assign({}, a, { last_read_id: lr, unread_msgs: unread, can_write: a.can_write !== false });
        });
        if (typeof window.applyServerLastReadSnapshot === 'function') {
          window.applyServerLastReadSnapshot(freshAreas);
        }
      syncBaseUnread(areas);
      if (areasChanged) {
        try { localStorage.setItem("gw_areas_cache_" + (currentUser ? currentUser.id : 0), JSON.stringify(areas)); } catch (e) {}
        await idbPutAll("areas", areas);
        await autoCacheUnreadAreas();
      }
      if (currentArea && !currentArea.is_virtual && !currentArea.is_drafts) {
        const upCur = areas.find(a => Number(a.id) === Number(currentArea.id));
        if (upCur) {
          currentArea.last_read_id = Number(upCur.last_read_id || 0); // <- новая
          currentArea.unread_msgs = upCur.unread_msgs;
          currentArea.total_msgs = upCur.total_msgs;
          if (!document.getElementById("areaMsgsView").classList.contains("hidden")) document.getElementById("currentAreaTitle").innerHTML = esc(currentArea.name) + getDeltaTag(currentArea);
        }
      }
      if (areasChanged) {
        if (!document.getElementById("areasView").classList.contains("hidden")) renderAreas();
        if (!document.getElementById("areaMsgsView").classList.contains("hidden") && currentArea && !echoSelectMode) renderAreaMsgs();
      }
    }

// защита старых подгруженных сообщений от backgroundPoll
    if (currentArea && !currentArea.is_virtual && !currentArea.is_drafts && Number.isFinite(Number(currentArea.id))) {
      const aid = Number(currentArea.id);
      const freshMsgs = await api("/api/areas/" + aid + "/messages?limit=150");
      if (Array.isArray(freshMsgs)) {
        await idbPutAll("messages", freshMsgs);
        if (currentArea && Number(currentArea.id) === aid) {
          const freshIds = new Set(freshMsgs.map(m => Number(m.id)));
          const olderLoaded = (currentMsgs || []).filter(m => !m.is_pending && Number(m.id) > 0 && !freshIds.has(Number(m.id)));
          const combinedBase = [...olderLoaded, ...freshMsgs].sort((a, b) => Number(a.id) - Number(b.id));

          const merged = await mergePending(aid, combinedBase);
          const prevSig = (currentMsgs || []).map(m => String(m.id) + ":" + (m.is_pending ? 1 : 0)).join(",");
          const nextSig = merged.map(m => String(m.id) + ":" + (m.is_pending ? 1 : 0)).join(",");
          if (prevSig !== nextSig) {
            const scroller = (document.body.classList.contains("split-v") || document.body.classList.contains("split-h"))
              ? document.getElementById("splitLeftPane")
              : document.querySelector("main");
            const prevScrollTop = scroller ? scroller.scrollTop : 0;

            window._gwSkipScrollIntoView = true;
            currentMsgs = merged;
            updateOfflineCacheBadge("echo", aid);
            if (!document.getElementById("areaMsgsView").classList.contains("hidden") && !echoSelectMode) {
              renderAreaMsgs();
              if (scroller && prevScrollTop > 0) scroller.scrollTop = prevScrollTop;
            }
            window._gwSkipScrollIntoView = false;
          }
        }
      }

// при обновлении currentMsgs внутри backgroundPoll() (и при повторном рендере виртуальной папки) находим текущее открытое письмо по его уник.ID (msgid или id + area_name) и синхронизируем currentMsgIdx - чтобы синхрить находясь внутри виртуальной эхи "МНЕ"
    } else if (currentArea && currentArea.id === "crosspost" && !document.getElementById("areaMsgsView").classList.contains("hidden") && !echoSelectMode) {
      const folders = getCrosspostFolders();
      const cfg = folders.find(f => f.id === currentArea.cp_id) || folders[0];
      if (cfg) {
        const nextCp = await getCrosspostMatchesForFolder(cfg);
        const prevCur = (Array.isArray(currentMsgs) && currentMsgIdx >= 0) ? currentMsgs[currentMsgIdx] : null;
        const prevSig = (currentMsgs || []).map(m => String(m.area_name || '') + ':' + String(m.id)).join(',');
        const nextSig = nextCp.map(m => String(m.area_name || '') + ':' + String(m.id)).join(',');
        if (prevSig !== nextSig) {
          currentMsgs = nextCp;
          if (prevCur) {
            const newIdx = currentMsgs.findIndex(x =>
              (prevCur.msgid && String(x.msgid || '') === String(prevCur.msgid)) ||
              (Number(x.id) === Number(prevCur.id) && String(x.area_name || '') === String(prevCur.area_name || ''))
            );
            if (newIdx >= 0) currentMsgIdx = newIdx;
          }
          renderAreaMsgs();
        }
      }
    }
//

    const freshNm = await api("/api/netmail");
    if (Array.isArray(freshNm)) {
      const prevNmSig = (netmailMsgs || []).map(m => String(m.id)).join(",");
      const nextNmSig = freshNm.map(m => String(m.id)).join(",");
      if (prevNmSig !== nextNmSig) {
        netmailMsgs = freshNm;
        try { await idbPutAll("netmail", netmailMsgs); } catch (e) {}
        updateNetmailBadge(netmailMsgs);
        if (!document.getElementById("areasView").classList.contains("hidden")) renderAreas();
        if (!document.getElementById("netmailView").classList.contains("hidden") && !nmSelectMode) renderNetmail();
      }
    }

// проверка nm_read через /API/me
  const nmSyncAgo = Date.now() - Math.max(Number(window._gwLastNmSyncTs || 0), Number(window.lastReadWriteTs || 0));
  if (nmSyncAgo > 10000) {
    const meFresh = await api("/api/me");
    if (meFresh && meFresh.user && Array.isArray(meFresh.user.nm_read_ids)) {
      const uid = currentUser ? currentUser.id : 0;
      const lsKey = "gw_read_nm_" + uid;
      const holdSet = new Set(
        [...(window.gwForcedUnreadHold || [])]
          .filter(k => k.startsWith("nm:"))
          .map(k => Number(k.slice(3)))
      );
      const localSet = getReadNetmailSet();
      const srvIds = meFresh.user.nm_read_ids.map(Number).filter(id => Number.isFinite(id) && id > 0 && !holdSet.has(id));
      const srvSet = new Set(srvIds);

      const isDiff = srvSet.size !== localSet.size || [...srvSet].some(id => !localSet.has(id));
      if (isDiff) {
        localStorage.setItem(lsKey, JSON.stringify([...srvSet].slice(-500)));
        updateNetmailBadge(netmailMsgs);
        if (!document.getElementById("areasView").classList.contains("hidden")) renderAreas();
        if (!document.getElementById("netmailView").classList.contains("hidden") && !nmSelectMode) renderNetmail();
      }
    }
  }
// конец проверки nm_read

  } catch (e) {
  } finally {
    isBgPolling = false;
  }
}
setInterval(backgroundPoll, 5000);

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

// Новая функция входа
async function enterApp() {
  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('mainNav').style.display = 'none';
  document.getElementById('btnSyncOffline').style.display = 'inline-block';
  const sw = document.getElementById('settingsWrap');
  if (sw) sw.style.display = 'inline-block';

  const postInfo = (currentUser.post_ftn_address && currentUser.post_ftn_address !== currentUser.ftn_address)
    ? (' → ' + currentUser.post_ftn_address)
    : '';
  document.getElementById('userAddr').textContent = currentUser.ftn_address + postInfo;
  const tabUsersEl = document.getElementById('tabUsers');
  if (tabUsersEl) tabUsersEl.classList.toggle('hidden', !Boolean(currentUser && currentUser.is_admin));

  applyServerProfileSettings(currentUser);

  // 1. Сразу открываем интерфейс из локального кэша (не ждём сеть)
  if (!(await restoreNavState())) {
    await switchTab('areas');
  }

  // 2. Сразу убираем окно прогресса "Обновление..." — интерфейс уже на экране
  if (typeof window.finishReloadProgress === 'function') {
    window.finishReloadProgress();
  }

  // 3. Все тяжёлые сетевые запросы и обновление кэшей запускаем параллельно в фоне
  updateOutboxBadge().then(() => {
    if (!document.getElementById('areasView').classList.contains('hidden')) renderAreas();
  }).catch(() => {});

  updateOfflineCacheBadge('all').catch(() => {});

  if (appIsOnline) {
    api('/api/me').then(meFresh => {
      if (meFresh && meFresh.user) {
        const uid = meFresh.user.id || 0;
        const holdSet = new Set(
          [...(window.gwForcedUnreadHold || [])]
            .filter(k => k.startsWith('nm:'))
            .map(k => Number(k.slice(3)))
        );
        const locIds = [...getReadNetmailSet()].map(Number).filter(id => Number.isFinite(id) && id > 0 && !holdSet.has(id));
        const srvIds = (Array.isArray(meFresh.user.nm_read_ids) ? meFresh.user.nm_read_ids : [])
          .map(Number)
          .filter(id => Number.isFinite(id) && id > 0 && !holdSet.has(id));
        const mergedNmRead = [...new Set([...srvIds, ...locIds])].slice(-500);
        localStorage.setItem('gw_read_nm_' + uid, JSON.stringify(mergedNmRead));

        const srvSet = new Set(srvIds);
        if (mergedNmRead.length !== srvSet.size || mergedNmRead.some(id => !srvSet.has(id))) {
          syncNetmailReadToServer(mergedNmRead);
        }

        currentUser = meFresh.user;
        localStorage.setItem('gw_user', JSON.stringify(currentUser));
        applyServerProfileSettings(currentUser);
        updateNetmailBadge(netmailMsgs);
        if (!document.getElementById('areasView').classList.contains('hidden')) renderAreas();
        if (!document.getElementById('netmailView').classList.contains('hidden') && !nmSelectMode) renderNetmail();
      }
    }).catch(() => {});

    fetchAndCacheSent().then(() => {
      if (!document.getElementById('areasView').classList.contains('hidden')) renderAreas();
    }).catch(() => {});

    api('/api/netmail').then(l => {
      netmailMsgs = l;
      updateNetmailBadge(l);
      if (!document.getElementById('areasView').classList.contains('hidden')) renderAreas();
    }).catch(() => {});
  }
}
//

function hideAllViews() {
  try { scrollToAppTop(); } catch (e) {}
  ['areasView', 'areaMsgsView', 'readView', 'composeView', 'netmailView', 'areafixView', 'outboxView', 'usersView', 'profileView', 'aboutView', 'helpView', 'faqView', 'searchView', 'scoringView'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });
  ['tabAreas', 'tabNetmail', 'tabAreafix', 'tabOutbox', 'tabUsers', 'tabAbout', 'tabHelp', 'tabFaq'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
  });
}


function b64DecodeUtf8(str) {
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes);
}


function openHelp() {
  const sections = [
    {
      title: 'Чтение сообщений',
      items: [
        ['Кнопка «След» / клавиша N или →', 'Перейти к следующему сообщению'],
        ['Кнопка «Пред» / клавиша P или ←', 'Перейти к предыдущему сообщению'],
        ['Кнопка «Ответить» / клавиша R', 'Ответить на текущее сообщение (работает в любой раскладке)'],
        ['Настройки → «Кладжи» / клавиша K', 'Показать или скрыть технические строки (кладжи и SEEN-BY)'],
        ['Кнопка «Пометить новым»', 'Оставить текущее письмо непрочитанным и вернуться в список'],
        ['Кнопка «← Список» / клавиша Esc', 'Вернуться к списку сообщений']
      ]
    },
    {
      title: 'Список сообщений в эхе и Netmail',
      items: [
        ['Кнопка «+ Написать» / клавиши Ins или W', 'Создать новое сообщение в текущей эхе'],
        ['Кнопка «Цепочки»', 'Сгруппировать сообщения по темам или показать сплошным списком'],
        ['Кнопка «Выбрать...»', 'Массово отметить несколько сообщений или веток непрочитанными'],
        ['Клик по цепочке (▶ / ▼)', 'Развернуть или свернуть ветку обсуждения'],
        ['Кнопка «← Назад к эхам» / клавиша Esc', 'Вернуться к общему списку эхоконференций']
      ]
    },
    {
      title: 'Меню «Настройки» (фильтры, сортировка, управление)',
      items: [
        ['Настройки → «Только новые»', 'Показывать только непрочитанные эхи и письма'],
        ['Настройки → «Сначала RW»', 'Поднять эхи с правом записи [RW] в верх списка'],
        ['Настройки → Сортировка', 'Выбрать критерий сортировки: По дате, По номеру или По теме'],
        ['Кнопка «Спад» (нажата, подсвечена)', 'Сортировка по убыванию: от новых к старым, от больших номеров к меньшим, от Я к А'],
        ['Кнопка «Рост» (не нажата)', 'Сортировка по возрастанию: от старых к новым, от меньших номеров к большим, от А к Я'],
        ['Настройки → «Прочитать все»', 'Отметить все сообщения в текущем открытом разделе прочитанными'],
        ['Настройки → «Подписка»', 'Подписаться на эхи (+ЭХА), отписаться и настроить Web-режим'],
        ['Настройки → «Профиль»', 'Настроить имя, Origin, права модератора, шаблон письма и кнопку «Выход»'],
        ['Настройки → «Шрифт»', 'Выбрать гарнитуру, размер шрифта и межстрочный интервал']
      ]
    },
    {
      title: 'Редактор ответа и цитирование',
      items: [
        ['Одиночный клик / тап по цитате', 'Открыть поле ввода ответа под выбранным блоком цитаты'],
        ['Двойной клик / тап по цитате', 'Открыть саму цитату для правки или копирования (розоватый блок)'],
        ['Кнопка «Кому: ▾»', 'Быстро выбрать «All», автора письма или недавнего собеседника'],
        ['Свайп влево по цитате (смартфон)', 'Удалить блок цитаты из ответа'],
        ['Кнопка ✕ на цитате (ПК)', 'Удалить блок цитаты из ответа'],
        ['Настройки → «Откат (N)»', 'Вернуть случайно удалённый блок цитаты на место'],
        ['Свайп влево по редактору / кнопка «←» / Ctrl+Enter / Esc', 'Завершить ввод абзаца и вернуться к списку блоков']
      ]
    },
    {
      title: 'Черновики, очередь и офлайн-режим',
      items: [
        ['Уход из редактора / кнопка «Отмена»', 'Неотправленное письмо автоматически сохраняется в папку «[ Черновики ]»'],
        ['Кнопка «Очередь» в шапке', 'Просмотреть и отправить сообщения, созданные без интернета'],
        ['Кнопка «Офлайн» в шапке', 'Принудительно скачать свежие сообщения всех эх и Netmail на устройство']
      ]
    }
  ];

  const box = document.getElementById('helpContent');
  if (!box) return;
  box.innerHTML = sections.map(sec =>
    '<div style="margin-bottom:14px;">' +
      '<div style="color:var(--cyan);font-weight:bold;border-bottom:1px solid var(--border);padding-bottom:3px;margin-bottom:6px;">' + esc(sec.title) + '</div>' +
      sec.items.map(([key, desc]) =>
        '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:4px 0;border-bottom:1px dashed rgba(255,255,255,0.06);">' +
          '<span style="color:var(--gold);flex:1;">' + esc(key) + '</span>' +
          '<span style="color:var(--text);text-align:right;flex:1;">' + esc(desc) + '</span>' +
        '</div>'
      ).join('') +
    '</div>'
  ).join('');
}

// Новый процессор кеша
function showReloadProgressOverlay(titleText, pct, subText) {
  let ov = document.getElementById('gwReloadOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'gwReloadOverlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:200000;background:rgba(8,14,31,0.94);display:flex;align-items:center;justify-content:center;padding:16px;';
    ov.innerHTML =
      '<div style="background:#121c38;border:1px solid var(--cyan,#5ce1e6);border-radius:8px;padding:20px 18px;max-width:340px;width:100%;box-shadow:0 10px 30px rgba(0,0,0,0.85);text-align:center;">' +
        '<div id="gwRelTitle" style="color:var(--gold,#f5cb5c);font-weight:bold;font-size:16px;margin-bottom:12px;"></div>' +
        '<div style="width:100%;height:12px;background:#060b19;border:1px solid var(--border,#2c3e75);border-radius:6px;overflow:hidden;margin-bottom:8px;">' +
          '<div id="gwRelBar" style="height:100%;width:0%;background:linear-gradient(90deg, #2364aa, #5ce1e6);transition:width 0.25s ease;"></div>' +
        '</div>' +
        '<div id="gwRelSub" style="color:var(--muted,#7f94cc);font-size:12px;"></div>' +
      '</div>';
    document.body.appendChild(ov);
  }
  const tEl = document.getElementById('gwRelTitle');
  const bEl = document.getElementById('gwRelBar');
  const sEl = document.getElementById('gwRelSub');
  if (tEl) tEl.textContent = titleText || 'Обновление...';
  if (bEl) bEl.style.width = Math.min(100, Math.max(0, Number(pct) || 0)) + '%';
  if (sEl) sEl.textContent = subText || '';
}

async function reloadAppPage(hardReset) {
  if (hardReset) {
    if (!navigator.onLine || !appIsOnline) {
      showToast("Нет сети — полное обновление в офлайне отменено", true);
      return;
    }
    showReloadProgressOverlay('Обновление...', 10, 'Проверка связи с сервером...');
    try {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 2500);
      const probe = await fetch("/api/me?ping=" + Date.now(), { cache: "no-store", signal: ctrl.signal });
      clearTimeout(tm);
      if (!probe || probe.status <= 0) throw new Error("offline");
    } catch (e) {
      document.getElementById('gwReloadOverlay')?.remove();
      showToast("Сервер недоступен — полное обновление отменено", true);
      return;
    }

    try {
      showReloadProgressOverlay('Обновление...', 30, 'Очистка старого кеша...');
      if ('caches' in window) {
        const keys = await caches.keys();
        for (let i = 0; i < keys.length; i++) {
          await caches.delete(keys[i]);
          const stepPct = 30 + Math.round(((i + 1) / Math.max(1, keys.length)) * 30);
          showReloadProgressOverlay('Обновление...', stepPct, 'Удаление кеша: ' + keys[i]);
        }
      }
      showReloadProgressOverlay('Обновление...', 70, 'Обновление Service Worker...');
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.update()));
      }
    } catch (e) {}

    showReloadProgressOverlay('Обновление...', 85, 'Загрузка свежих модулей...');
    try { sessionStorage.setItem('gw_reloading_progress', '1'); } catch (e) {}
    window.location.replace(window.location.origin + window.location.pathname);
    return;
  }

  showReloadProgressOverlay('Обновление...', 60, 'Перезагрузка страницы...');
  try { sessionStorage.setItem('gw_reloading_progress', '1'); } catch (e) {}
  window.location.reload();
}
//

// Убираем одноразовый параметр ?_cb=... из адресной строки, если он остался от старой закладки
(function cleanCacheBusterParam() {
  try {
    const u = new URL(window.location.href);
    if (u.searchParams.has('_cb') || u.searchParams.has('cb')) {
      u.searchParams.delete('_cb');
      u.searchParams.delete('cb');
      window.history.replaceState({}, document.title, u.pathname + u.search + u.hash);
    }
  } catch (e) {}
})();


function openAbout() {}

async function openLicenseModal() {
  const modal = document.getElementById('licenseModal'), box = document.getElementById('licenseTextBox');
  if (!modal || !box) return;
  modal.classList.remove('hidden'); modal.style.display = 'flex';
  const cached = localStorage.getItem('gw_agpl_text');
  if (cached) box.textContent = cached;
  try {
    const res = await fetch('/LICENSE.txt');
    if (res && res.ok) {
      const txt = await res.text();
      box.textContent = txt;
      try { localStorage.setItem('gw_agpl_text', txt); } catch (e) {}
    }
  } catch (e) { if (!cached) box.textContent = 'Не удалось загрузить файл лицензии в офлайне.'; }
}

function closeLicenseModal() {
  const modal = document.getElementById('licenseModal');
  if (modal) { modal.classList.add('hidden'); modal.style.display = 'none'; }
}

async function switchTab(tab) {
if (tab === 'users' && !(currentUser && currentUser.is_admin)) {
  tab = 'areas';
}
  if (!document.getElementById('composeView').classList.contains('hidden')) {
    await saveCurrentDraft(true);
    document.getElementById('composeView').classList.add('hidden');
    activeDraftId = null;
  }
  hideAllViews();
// add new
if (tab !== 'areas') document.body.classList.remove('gw-desk-areas-full');
  saveNavState({ view: tab });
  if (tab === 'areas') { updateOfflineCacheBadge('all'); if (document.getElementById('tabAreas')) document.getElementById('tabAreas').classList.add('active'); document.getElementById('areasView').classList.remove('hidden'); await loadAreas(); }

//
else if (tab === 'netmail') {
  updateOfflineCacheBadge('netmail');
  if (document.getElementById('tabNetmail')) document.getElementById('tabNetmail').classList.add('active');
  document.getElementById('netmailView').classList.remove('hidden');
  loadNetmail();
}
//
  else if (tab === 'areafix') { updateOfflineCacheBadge('all'); document.getElementById('tabAreafix').classList.add('active'); document.getElementById('areafixView').classList.remove('hidden'); await loadAreafix(); }
  else if (tab === 'outbox') { updateOfflineCacheBadge('all'); document.getElementById('tabOutbox').classList.add('active'); document.getElementById('outboxView').classList.remove('hidden'); await renderOutbox(); }
  else if (tab === 'profile') { updateOfflineCacheBadge('all'); document.getElementById('profileView').classList.remove('hidden'); await openProfile(); }
  else if (tab === 'scoring') { document.getElementById('scoringView').classList.remove('hidden'); openScoringView(); }
  else if (tab === 'faq') { updateOfflineCacheBadge('all'); if (document.getElementById('tabFaq')) document.getElementById('tabFaq').classList.add('active'); document.getElementById('faqView').classList.remove('hidden'); openFaq(); }
  else if (tab === 'search') { document.getElementById('searchView').classList.remove('hidden'); }
  else if (tab === 'help') { updateOfflineCacheBadge('all'); if (document.getElementById('tabHelp')) document.getElementById('tabHelp').classList.add('active'); document.getElementById('helpView').classList.remove('hidden'); openHelp(); }
  else if (tab === 'about') { updateOfflineCacheBadge('all'); if (document.getElementById('tabAbout')) document.getElementById('tabAbout').classList.add('active'); document.getElementById('aboutView').classList.remove('hidden'); openAbout(); }
  else if (tab === 'users') { updateOfflineCacheBadge('all'); document.getElementById('tabUsers').classList.add('active'); document.getElementById('usersView').classList.remove('hidden'); await loadUsers(); }
}

// Новая функция загрузки эх
async function loadAreas() {
  const lsKey = 'gw_areas_cache_' + (currentUser ? currentUser.id : 0);
  let hasCached = false;

  // 1. Мгновенная отрисовка из localStorage
  try {
    const lsCached = JSON.parse(localStorage.getItem(lsKey) || '[]');
    if (Array.isArray(lsCached) && lsCached.length) {
      areas = lsCached;
      hasCached = true;
      renderAreas();
    }
  } catch (e) {}

  // 2. Если в localStorage пусто — берём из IndexedDB
  if (!hasCached) {
    try {
      const cached = await idbGetAll('areas');
      if (cached.length) {
        areas = cached;
        hasCached = true;
        renderAreas();
      }
    } catch (e) {}
  }

  // 3. Запрос свежих данных с сервера: если кэш уже показан — не блокируем интерфейс
  const fetchFresh = async () => {
    try {
      const freshAreas = await api('/api/areas');
      areas = freshAreas.map(a => {
        if (Array.isArray(a.unread_ids)) saveEchoForcedUnreadSet(a.id, new Set(a.unread_ids), true);
        return Object.assign({}, a, { can_write: a.can_write !== false });
      });
      syncBaseUnread(areas);
      try { localStorage.setItem(lsKey, JSON.stringify(areas)); } catch (e) {}
      await idbPutAll('areas', areas);
      if (!document.getElementById('areasView').classList.contains('hidden')) renderAreas();
      setTimeout(autoCacheUnreadAreas, 4000);
    } catch (e) {
      if (!areas.length) {
        document.getElementById('areasList').innerHTML = '<div style="padding:12px;color:var(--red);">Ошибка загрузки эх: ' + esc(e.message) + '</div>';
      }
    }
  };

  if (hasCached) {
    fetchFresh(); // Запускаем в фоне без await
  } else {
    await fetchFresh(); // Ждём только при самом первом входе на пустом устройстве
  }
}
//

function renderAreas() {
  const filter = document.getElementById('areaFilter').value.trim().toLowerCase();
  const onlyUnread = globalOnlyUnread;
  const list = document.getElementById('areasList');
  if (!list) return;

  let filtered = areas.filter(a =>
    (!filter || a.name.toLowerCase().includes(filter) || (a.description || '').toLowerCase().includes(filter)) &&
    (!onlyUnread || (a.unread_msgs && a.unread_msgs > 0))
  );
  if (globalRwFirst) {
    filtered = filtered.slice().sort((a, b) =>
      ((b.can_write !== false ? 1 : 0) - (a.can_write !== false ? 1 : 0)) || String(a.name).localeCompare(String(b.name))
    );
  }

  const modSet = new Set(((currentUser && currentUser.mod_areas) || []).map(x => String(x).toUpperCase()));
  const uid = currentUser ? currentUser.id : 0;
  const isVirtItemUnread = m => isVirtualMsgUnread(m);

  let vHtml = '';
  const showF = localStorage.getItem('gw_show_filters') === '1';
  const cpFoldersToRender = [];

  try {
    // 1. Нетмейл
    const rs = getReadNetmailSet();
    const nmT = (netmailMsgs || []).length;
    const nmU = (netmailMsgs || []).filter(m => isIncomingNetmail(m) && !rs.has(Number(m.id))).length;
    vHtml += '<div class="area-row" onclick="switchTab(\'netmail\')" style="background:rgba(92,225,230,0.09);border-bottom:1px solid var(--border);"><div class="area-name" style="color:var(--gold);' + (nmU ? 'font-weight:bold;' : 'font-weight:normal;') + '">Нетмейл</div><span class="badge ' + (nmU ? '' : 'zero') + '">' + nmU + ' / ' + nmT + '</span></div>';

    // 2. Кросс-постные папки ([ МНЕ ] и пользовательские фильтры) — мгновенно из кэша счётчиков
    for (const c of getCrosspostFolders()) {
      const isMe = c.id === 'cp_default' || String(c.name || '').trim().toUpperCase() === 'МНЕ';
      if (!isMe && !showF) continue;
      cpFoldersToRender.push(c);

      let u = 0, total = 0;
      try {
        const cachedStat = JSON.parse(localStorage.getItem('gw_cp_stat_' + uid + '_' + c.id) || 'null');
        if (cachedStat) { u = Number(cachedStat.u || 0); total = Number(cachedStat.t || 0); }
      } catch (e) {}

// отрисовка виртуальных эх
      const safeId = String(c.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      const cpAttr = !isMe ? (' data-cpid="' + esc(c.id) + '"') : ''; // 25.12
      vHtml += '<div class="area-row" onclick="openCrosspostArea(\'' + String(c.id).replace(/'/g, "\\'") + '\')" style="background:rgba(92,225,230,0.06);border-bottom:1px solid var(--border);">' +
        '<div id="cpName_' + safeId + '" class="area-name" style="color:var(--cyan);' + (u ? 'font-weight:bold;' : 'font-weight:normal;') + '">[ ' + esc(c.name || 'ПАПКА') + ' ]</div>' +
        '<span id="cpBadge_' + safeId + '" class="badge ' + (u ? '' : 'zero') + '">' + (u ? (u + ' / ') : '') + total + '</span>' +
      '</div>';
    }

    // 3. Избранное
    if (localStorage.getItem('gw_show_starred_folder') === '1') {
      const favList = getStarredSnapshots();
      vHtml += '<div class="area-row" onclick="openStarredArea()" style="background:rgba(245,203,92,0.08);border-bottom:1px solid var(--border);"><div class="area-name" style="color:var(--gold);' + (favList.length ? 'font-weight:bold;' : 'font-weight:normal;') + '">[ Избранное ★ ]</div><span class="badge ' + (favList.length ? '' : 'zero') + '">' + favList.length + '</span></div>';
    }

    // 4. Отправленные
    const snt = getAllSentSafe();
    const sU = snt.filter(isVirtItemUnread).length;
    vHtml += '<div class="area-row" onclick="openSentArea()" style="background:rgba(110,222,138,0.05);border-bottom:1px solid var(--border);"><div class="area-name" style="color:var(--green,#6ede8a);' + (sU ? 'font-weight:bold;' : 'font-weight:normal;') + '">[ Отправленные ]</div><span class="badge ' + (sU ? '' : 'zero') + '">' + snt.length + '</span></div>';

    // 5. Черновики
    const drfs = getAllDraftsSafe();
    vHtml += '<div class="area-row" onclick="openDraftsArea()" style="background:rgba(245,203,92,0.06);border-bottom:1px solid var(--border);"><div class="area-name" style="color:var(--gold);' + (drfs.length ? 'font-weight:bold;' : 'font-weight:normal;') + '">[ Черновики ]</div><span class="badge ' + (drfs.length ? '' : 'zero') + '">' + drfs.length + '</span></div>';

    // 6. Очередь (счётчик берём из бейджа в шапке, чтобы не ждать IndexedDB)
    const obxCnt = Number(document.getElementById('outboxCount')?.textContent || '0') || 0;
    if (localStorage.getItem('gw_show_outbox_folder') === '1' || obxCnt > 0) {
      vHtml += '<div class="area-row" onclick="switchTab(\'outbox\')" style="background:rgba(255,107,107,0.08);border-bottom:1px solid var(--border);"><div class="area-name" style="color:var(--red,#ff6b6b);' + (obxCnt ? 'font-weight:bold;' : 'font-weight:normal;') + '">[ Очередь ]</div><span class="badge ' + (obxCnt ? '' : 'zero') + '">' + obxCnt + '</span></div>';
    }
  } catch (e) {}

  if (!filtered.length && !vHtml) {
    list.innerHTML = '<div style="padding:12px;color:var(--muted);">Нет эхоконференций по фильтру.</div>';
    return;
  }

  // Сразу вставляем готовую таблицу в DOM без ожидания IndexedDB
  list.innerHTML = vHtml + filtered.map(a => {
    const rwTag = a.can_write !== false
      ? ' <span style="color:var(--green,#4caf50);font-size:0.8em;font-weight:normal;">[RW]</span>'
      : ' <span style="color:var(--muted);font-size:0.8em;font-weight:normal;">[RO]</span>';
    const modTag = (a.can_write !== false && modSet.has(String(a.name).toUpperCase()))
      ? ' <span style="color:var(--red,#ff6b6b);font-size:0.8em;font-weight:bold;">M</span>'
      : '';
    const effUnread = Math.max(Number(a.unread_msgs || 0), getEchoForcedUnreadSet(a.id).size);
    const rawDt = a.last_msg_date;
    const numDt = Number(rawDt);
    const dObj = !rawDt ? null : (Number.isFinite(numDt) && numDt > 0 ? new Date(numDt < 1e12 ? numDt * 1000 : numDt) : new Date(rawDt));
    const ldt = (dObj && !isNaN(dObj.getTime())) ? dObj.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '') : '—';
    return '<div class="area-row" onclick="openArea(' + a.id + ')"><div style="flex:1;min-width:0;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;"><div class="area-name" style="' + (effUnread > 0 ? 'font-weight:bold;' : 'font-weight:normal;') + '">' + esc(a.name) + rwTag + modTag + getDeltaTag(a) + '</div><span class="badge ' + (effUnread > 0 ? '' : 'zero') + '">' + effUnread + ' / ' + (a.total_msgs || 0) + '</span></div><div class="area-desc">' + esc(a.description || '') + '</div><div class="area-desc" style="text-align:right;margin-top:2px;">' + ldt + '</div></div></div>';
  }).join('');

  // Фоновый пересчёт счётчиков для [ МНЕ ] и пользовательских папок через 100 мс после отрисовки
  if (cpFoldersToRender.length) {
    setTimeout(async () => {
      for (const c of cpFoldersToRender) {
        try {
          const l = await getCrosspostMatchesForFolder(c);
          const u = l.filter(isVirtItemUnread).length;
          try { localStorage.setItem('gw_cp_stat_' + uid + '_' + c.id, JSON.stringify({ u, t: l.length })); } catch (e) {}

          const safeId = String(c.id).replace(/[^a-zA-Z0-9_-]/g, '_');
          const badgeEl = document.getElementById('cpBadge_' + safeId);
          const nameEl = document.getElementById('cpName_' + safeId);
          if (badgeEl) {
            badgeEl.textContent = (u ? (u + ' / ') : '') + l.length;
            badgeEl.className = 'badge ' + (u ? '' : 'zero');
          }
          if (nameEl) {
            nameEl.style.fontWeight = u ? 'bold' : 'normal';
          }
        } catch (e) {}
      }
    }, 100);
  }
//}
// Курсор к последней эхе // 20.12
  let lastAreaId = window._gwLastOpenedAreaId || 0;
  if (!lastAreaId) {
    try {
      const uid = currentUser ? currentUser.id : 0;
      lastAreaId = Number(localStorage.getItem('gw_last_area_' + uid) || 0);
    } catch (e) {}
  }
  if (lastAreaId > 0 && !document.getElementById('areasView')?.classList.contains('hidden')) {
    requestAnimationFrame(() => {
      const row = list.querySelector('.area-row[onclick*="openArea(' + lastAreaId + ')"]');
      if (row) {
        row.style.setProperty('background', 'rgba(92, 225, 230, 0.14)', 'important');
//        row.scrollIntoView({ block: 'center', behavior: 'auto' }); // 25.12 не возвращаем курсор автоматом на последнюю эху
      }
    });
  }
}

let pendingTossTimer = null;

async function checkPendingTossingStatus() {
  if (!token || !currentUser || !appIsOnline) return;
  let pendList = [];
  try { pendList = await idbGetAll('pending'); } catch (e) { return; }
  if (!Array.isArray(pendList) || !pendList.length) return;

  const areaIds = [...new Set(pendList.map(p => Number(p.echoarea_id)).filter(id => id > 0))];
  let changed = false;

  for (const aid of areaIds) {
    try {
      const serverMsgs = await api('/api/areas/' + aid + '/messages?limit=150');
      if (!Array.isArray(serverMsgs) || !serverMsgs.length) continue;
      const serverMsgids = new Set(serverMsgs.map(m => String(m.msgid || '').trim()).filter(Boolean));
      const areaPend = pendList.filter(p => Number(p.echoarea_id) === aid);
      let areaChanged = false;

      for (const p of areaPend) {
        const pMid = String(p.msgid || '').trim();
        const matched = (pMid && serverMsgids.has(pMid)) || serverMsgs.some(sm =>
          String(sm.subject || '').trim() === String(p.subject || '').trim() &&
          String(sm.from_name || '').trim().toLowerCase() === String(p.from_name || '').trim().toLowerCase() &&
          Math.abs(Number(sm.date || 0) - Number(p.date || 0)) < 300000
        );
        if (matched) {
          await idbDeletePending(p.local_id);
          areaChanged = true;
          changed = true;
        }
      }

      if (areaChanged) {
        try { await idbPutAll('messages', serverMsgs); } catch (e) {}
        if (currentArea && Number(currentArea.id) === aid && !document.getElementById('areaMsgsView').classList.contains('hidden')) {
          currentMsgs = await mergePending(aid, serverMsgs);
          renderAreaMsgs();
        }
      }
    } catch (e) {}
  }

  if (changed && !document.getElementById('areasView').classList.contains('hidden')) {
    try { areas = await api('/api/areas'); renderAreas(); } catch (e) {}
  }
}

function startPendingTossWatcher() {
  if (pendingTossTimer) return;
  pendingTossTimer = setInterval(checkPendingTossingStatus, 5000);
}
// автоматическое открытие сообщений в эхах
async function openArea(areaId) {
  if (areaId === 'sent') return openSentArea();
  if (areaId === 'crosspost') return openCrosspostArea(currentArea && currentArea.cp_id);
  if (areaId === 'drafts') return openDraftsArea();
  if (areaId === 'starred') return openStarredArea();
  const numId = Number(areaId);
//  noMoreOlderMsgsForArea = null; // старый сброс флага
if (numId > 0) {
    window._gwLastOpenedAreaId = numId;
    try {
      const uid = currentUser ? currentUser.id : 0;
      localStorage.setItem('gw_last_area_' + uid, String(numId));
    } catch (e) {}
  }
  noMoreOlderMsgsForArea = null; // сброс флага 20.12
//
  currentArea = areas.find(a => Number(a.id) === numId) || { id: numId, name: 'Эха #' + numId, last_read_id: 0 };
  expandedEchoThreads.clear();
  echoSelectMode = false;
  selectedEchoIds.clear();
  try { updateEchoActionBtn(); } catch (e) {}
  if (document.getElementById("btnEchoSelectMode")) document.getElementById("btnEchoSelectMode").classList.remove("active");

  hideAllViews();
  saveNavState({ view: 'areaMsgs', areaId: numId, areaName: currentArea.name });
  document.getElementById("areaMsgsView").classList.remove("hidden");
  document.querySelectorAll("#areaMsgsView button").forEach(b => { if (b.textContent.includes("Обновить")) b.classList.toggle("hidden", Boolean(currentArea && (currentArea.is_virtual || currentArea.is_drafts))); });
  document.getElementById("currentAreaTitle").innerHTML = esc(currentArea.name) + getDeltaTag(currentArea);
  currentMsgs = [];
  currentArea._loading = true;
  renderAreaMsgs();

  try {
    if (!idb) await openIdb();
    if (!areas.length) {
      areas = await idbGetAll("areas");
      const found = areas.find(a => Number(a.id) === numId);
      if (found) {
        currentArea = found;
        document.getElementById("currentAreaTitle").innerHTML = esc(currentArea.name) + getDeltaTag(currentArea);
      }
    }
    const cachedMsgs = await idbGetByArea(numId);
    currentMsgs = await mergePending(numId, cachedMsgs);
    if (currentMsgs.length) currentArea._loading = false;
    renderAreaMsgs();
// вставка функции автооткрытия
    autoOpenLastReadInSplit();
    updateOfflineCacheBadge('echo', numId);
  } catch (e) {}

// Защищаем позицию курсора и не сбрасываем прокрутку списка, если пользователь уже начал скроллить // 20.12
  let userScrolledArea = false;
  const areaScroller = (document.body.classList.contains('split-v') || document.body.classList.contains('split-h'))
    ? document.getElementById('splitLeftPane')
    : document.querySelector('main');
  const onUserScrollDuringLoad = () => { userScrolledArea = true; };
  if (areaScroller) {
    areaScroller.addEventListener('scroll', onUserScrollDuringLoad, { passive: true, once: true });
  }

  try {
    const rawQ = typeof getRawQueryParam === 'function' ? getRawQueryParam() : '';
    const lim = typeof getActiveEchoLimit === 'function' ? getActiveEchoLimit() : 150;
    const fresh = await api("/api/areas/" + numId + "/messages?limit=" + lim + (rawQ ? "&" + rawQ : ""));
    await idbPutAll("messages", fresh);

    if (currentArea && Number(currentArea.id) === numId) {
      currentArea._loading = false;
      const hadMsgsBefore = currentMsgs.length > 0;
      const prevOpenMsgId = (hadMsgsBefore && currentMsgIdx >= 0 && currentMsgs[currentMsgIdx])
        ? Number(currentMsgs[currentMsgIdx].id)
        : 0;
      const prevScrollTop = areaScroller ? areaScroller.scrollTop : 0;

      const freshIds = new Set(fresh.map(m => Number(m.id)));
      const olderFromCache = (currentMsgs || []).filter(m => !m.is_pending && Number(m.id) > 0 && !freshIds.has(Number(m.id)));
      const combined = [...olderFromCache, ...fresh].sort((a, b) => Number(a.id) - Number(b.id));

      currentMsgs = await mergePending(numId, combined);

// После догрузки свежих сообщений с сервера не сбрасываем список сообщений наверх, а повторно ставим курсор на активном письме // 20.12
      if (prevOpenMsgId > 0) {
        const keptIdx = currentMsgs.findIndex(m => Number(m.id) === prevOpenMsgId);
        if (keptIdx >= 0) currentMsgIdx = keptIdx;
        window._gwSkipScrollIntoView = true;
        window._gwForceScrollToActive = false;
        renderAreaMsgs();
        if (areaScroller && userScrolledArea && prevScrollTop > 0) {
          areaScroller.scrollTop = prevScrollTop;
        } else if (!userScrolledArea && currentMsgIdx >= 0) {
          requestAnimationFrame(() => {
            const ar = document.querySelector('#msgsList .msg-row[onclick*="openMessage(' + currentMsgIdx + ',"]');
            if (ar) ar.scrollIntoView({ block: 'center', behavior: 'auto' });
          });
        }
        window._gwSkipScrollIntoView = false;
      } else {
//
        window._gwSkipScrollIntoView = userScrolledArea;
        renderAreaMsgs();
        if (!userScrolledArea) {
          autoOpenLastReadInSplit();
        } else if (areaScroller && prevScrollTop > 0) {
          areaScroller.scrollTop = prevScrollTop;
        }
        window._gwSkipScrollIntoView = false;
      }
      updateOfflineCacheBadge('echo', numId);
    }
  } catch (e) {
    if (currentArea && Number(currentArea.id) === numId) currentArea._loading = false;
    if (!currentMsgs.length) {
      document.getElementById('msgsList').innerHTML = '<div style="padding:12px;color:var(--red);">Ошибка: ' + esc(e.message || String(e)) + '</div>';
    }
  } finally {
    if (areaScroller) {
      areaScroller.removeEventListener('scroll', onUserScrollDuringLoad);
    }
  }
// конец функции openArea
}

// Автооткрытие последнего прочитанного (или первого) сообщения в режимах split-v / split-h (версия 2, работает и с нетмейлом и с виртуальными эхами)
function autoOpenLastReadInSplit(forceSource) {
//  if (window.innerWidth <= 900) return;
  const isSplit = document.body.classList.contains('split-v') || document.body.classList.contains('split-h');
  const isNm = forceSource === 'netmail' || (!currentArea && !document.getElementById('netmailView').classList.contains('hidden'));
  const list = isNm ? netmailMsgs : currentMsgs;
  if (!Array.isArray(list) || !list.length) return;
  if (!isNm && currentArea && currentArea.is_drafts) return;

  let targetIdx = -1;

  if (isNm) {
    // Для Нетмейла ищем последнее прочитанное письмо из getReadNetmailSet()
    const readSet = typeof getReadNetmailSet === 'function' ? getReadNetmailSet() : new Set();
    let maxReadId = 0;
    list.forEach((m, idx) => {
      const id = Number(m.id || 0);
      if (readSet.has(id) && id > maxReadId) { maxReadId = id; targetIdx = idx; }
    });
// В обычных эхах
  } else if (currentArea && !currentArea.is_virtual) {
// сначала проверяем сохраненный gw_last_cursor_ // 20.12
    let savedCursorId = 0;
    try {
      const uid = currentUser ? currentUser.id : 0;
      const map = JSON.parse(localStorage.getItem('gw_last_cursor_' + uid) || '{}');
      savedCursorId = Number(map[String(currentArea.id)] || 0);
    } catch (e) {}
// после курсора ищем по last_read_id // 20.12
    const targetId = savedCursorId > 0 ? savedCursorId : Number(currentArea.last_read_id || 0);
    if (targetId > 0) {
      targetIdx = list.findIndex(m => Number(m.id) === targetId);
      if (targetIdx < 0) {
        for (let i = list.length - 1; i >= 0; i--) {
          if (Number(list[i].id || 0) <= targetId) { targetIdx = i; break; }
        }
      }
    }
  } else {
    // Для виртуальных папок ([ МНЕ ], [ Отправленные ], [ Избранное ]) ищем последнее прочитанное сообщение
    for (let i = 0; i < list.length; i++) {
      if (typeof isVirtualMsgUnread === 'function' && !isVirtualMsgUnread(list[i])) {
        targetIdx = i;
        break;
      }
    }
  }

  // Если прочитанных ещё нет — берём первую строку из отрисованного списка
  if (targetIdx < 0) {
    const sel = isNm ? '#netmailList .msg-row[onclick*="openMessage"]' : '#msgsList .msg-row[onclick*="openMessage"]';
    const firstRow = document.querySelector(sel);
    const match = (firstRow?.getAttribute('onclick') || '').match(/openMessage\(\s*(\d+)/);
    targetIdx = match ? Number(match[1]) : 0;
  }

    if (targetIdx >= 0 && targetIdx < list.length) {

    if (!isSplit) { // для автокурсора и в полной раскладке тоже 20.12
      if (!isNm && typeof echoThreadMode !== 'undefined' && echoThreadMode && currentArea && !currentArea.is_drafts) {
        const m = list[targetIdx];
        const thKey = String(m.subject || '(без темы)').replace(/^(re(\[\d+\])?:\s*)+/i, '').trim().toLowerCase() || '(без темы)';
        if (typeof expandedEchoThreads !== 'undefined' && !expandedEchoThreads.has(thKey)) {
          expandedEchoThreads.add(thKey);
          if (typeof renderAreaMsgs === 'function') renderAreaMsgs();
        }
      }
      const listId = isNm ? '#netmailList' : '#msgsList';
      requestAnimationFrame(() => {
        const row = document.querySelector(listId + ' .msg-row[onclick*="openMessage(' + targetIdx + ',"]');
        if (row) {
          row.style.setProperty('background', 'rgba(92, 225, 230, 0.16)', 'important');
          row.scrollIntoView({ block: 'center', behavior: 'auto' });
        }
      });
      return;
    }
    window._gwForceScrollToActive = true;
    openMessage(targetIdx, isNm ? 'netmail' : 'echo');
  }
}
//

function renderAreaMsgs() {
  const scroller = (document.body.classList.contains('split-v') || document.body.classList.contains('split-h'))
    ? document.getElementById('splitLeftPane')
    : document.querySelector('main');
  const savedScrollTop = scroller ? scroller.scrollTop : 0;

  document.querySelectorAll("#areaMsgsView button").forEach(b => { if (/цепочк/i.test(b.textContent)) b.style.display = "none"; });
  const list = document.getElementById('msgsList');

if (!currentMsgs.length) {
  list.innerHTML = currentArea && currentArea._loading
    ? '<div style="padding:12px;color:var(--muted);">Загрузка сообщений...</div>'
    : '<div style="padding:12px;color:var(--muted);">В этой эхе пока нет сообщений.</div>';
  return;
}
  const lr = Number(currentArea.last_read_id || 0);
  const fSet = getEchoForcedUnreadSet(currentArea.id);
  const onlyUnread = globalOnlyUnread;
// universal check for fix only new in virtual echos
  const isVirt = Boolean(currentArea && currentArea.is_virtual);
  const checkUnread = m => isVirt ? isVirtualMsgUnread(m) : isEchoMsgUnread(m, lr, fSet);
// end universal check
  const fmtMsg = (m, idx, indent) => {
    const unread = (currentArea && currentArea.is_virtual) ? isVirtualMsgUnread(m) : isEchoMsgUnread(m, lr, fSet);
    const dt = m.date ? new Date(Number(m.date)).toLocaleString('ru-RU', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '';
    const tag = m.is_pending ? '<span style="color:var(--gold,#f5cb5c);font-weight:normal;">⏳ Тоссинг </span>' : '';
    const realAreaName = m.area_name || (m.echoarea_id ? (areas.find(a => Number(a.id) === Number(m.echoarea_id))?.name || '') : '');
    const isSentNm = Boolean(currentArea && currentArea.id === 'sent' && (m.mode === 'netmail' || String(realAreaName).toUpperCase() === 'NETMAIL'));
    const subjColorStyle = isSentNm ? ' style="color:#ff8fab;"' : '';
    const areaSuffix = (currentArea && currentArea.is_virtual && realAreaName) ? (' <span style="color:' + (isSentNm ? '#ff8fab' : 'var(--cyan)') + ';font-size:0.85em;">[' + esc(realAreaName) + ']</span>') : '';
    const canSel = echoSelectMode && !m.is_pending;
    const cb = canSel ? '<input type="checkbox" ' + (selectedEchoIds.has(Number(m.id)) ? 'checked' : '') + ' onclick="toggleEchoItemSelect(' + Number(m.id) + ', this.checked, event)" style="width:18px;height:18px;margin:0 8px 0 0;flex-shrink:0;" />' : '';
    const ownKind = getOwnMessageKind(m);
    const rowBgStyle = (indent ? 'padding-left:24px;border-left:2px solid var(--border);' : '') + getOwnRowCss(ownKind);
    const authorHtml = ownKind === 'self'
      ? '<span style="color:var(--green, #4caf50);">' + esc(m.from_name) + '</span>'
      : ownKind === 'robot'
        ? '<span style="color:#388e5a;">' + esc(m.from_name) + '</span>'
        : esc(m.from_name);
    const click = canSel ? 'toggleEchoItemSelect(' + Number(m.id) + ', !selectedEchoIds.has(' + Number(m.id) + ')); renderAreaMsgs();' : 'openMessage(' + idx + ', \'echo\')';
    return '<div class="msg-row ' + (unread ? 'msg-unread' : '') + '" style="' + rowBgStyle + '" onclick="' + click + '">' +
      '<div style="display:flex;align-items:center;overflow:hidden;text-overflow:ellipsis;flex:1;">' + cb +
        '<div style="overflow:hidden;text-overflow:ellipsis;"><div class="msg-subj"' + subjColorStyle + '>' + tag + (unread ? '● ' : '') + esc(m.subject || '(без темы)') + getMsgStarsBadge(m) + areaSuffix + '</div><div class="area-desc">' + authorHtml + ' (' + esc(m.from_ftn_addr) + ') → ' + esc(m.to_name) + '</div></div>' +
      '</div><div class="area-desc" style="white-space:nowrap;">' + dt + '</div></div>';
  };

  if (!echoThreadMode) {
//  fix only new in virtual echos
    const rows = sortMsgItems(currentMsgs.map((m, idx) => ({ m, idx })).filter(({ m }) => !onlyUnread || checkUnread(m)), echoSortMode);
// end fix only new in virtual echos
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
    const unreadCnt = items.filter(it => (currentArea && currentArea.is_virtual) ? isVirtualMsgUnread(it.m) : isEchoMsgUnread(it.m, lr, fSet)).length;
    if (onlyUnread && unreadCnt === 0) return '';
    if (items.length === 1) return fmtMsg(items[0].m, items[0].idx, false);
    const isOpen = expandedEchoThreads.has(key);
    const firstMsg = items[0].m, lastMsg = items[items.length - 1].m;
    const dt = lastMsg.date ? new Date(Number(lastMsg.date)).toLocaleString('ru-RU', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '';
    const safeKey = key.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const validIds = items.filter(it => !it.m.is_pending).map(it => Number(it.m.id));
    const allChecked = validIds.length > 0 && validIds.every(id => selectedEchoIds.has(id));
    const grpCb = (echoSelectMode && validIds.length > 0) ? '<input type="checkbox" ' + (allChecked ? 'checked' : '') + ' onclick="toggleEchoGroupSelect([' + validIds.join(',') + '], this.checked, event)" style="width:18px;height:18px;margin:0 8px 0 0;flex-shrink:0;" />' : '';
// fix only new in virtual echos
    const inner = onlyUnread ? items.filter(it => checkUnread(it.m)) : items;
// end fix only new in virtual echos
    const isSentVirt = Boolean(currentArea && currentArea.id === 'sent');
    const nmInGrp = isSentVirt ? items.filter(it => it.m.mode === 'netmail' || String(it.m.area_name || '').toUpperCase() === 'NETMAIL' || Number(it.m.echoarea_id || 0) === 0 || Boolean(it.m.to_address)).length : 0;
    const grpSubjStyle = nmInGrp > 0 ? ' style="color:#ff8fab;"' : '';
    const grpMixTag = (nmInGrp > 0 && nmInGrp < items.length) ? ' <span style="color:var(--cyan);font-size:0.8em;">[E+N]</span>' : '';
    const tMeta = getThreadOwnMeta(items);
    return '<div style="border-bottom:1px solid var(--border);"><div class="msg-row ' + (unreadCnt ? 'msg-unread' : '') + '" onclick="toggleEchoThread(\'' + safeKey + '\')" style="' + tMeta.rowStyle + '">' +
      '<div style="display:flex;align-items:center;overflow:hidden;text-overflow:ellipsis;flex:1;">' + grpCb +
        '<div style="overflow:hidden;text-overflow:ellipsis;"><div class="msg-subj"' + grpSubjStyle + '><span style="color:var(--cyan);font-family:monospace;margin-right:6px;">' + (isOpen ? '▼' : '▶') + '</span>' + (unreadCnt ? '● ' : '') + esc(firstMsg.subject || '(без темы)') + grpMixTag + ' <span class="badge ' + (unreadCnt ? '' : 'zero') + '">' + (unreadCnt ? (unreadCnt + ' / ') : '') + items.length + '</span></div>' +
        '<div class="area-desc">' + tMeta.fmtAuthor(firstMsg) + ' ... ' + tMeta.fmtAuthor(lastMsg) + '</div></div>' +
      '</div><div class="area-desc" style="white-space:nowrap;">' + dt + '</div></div>' +
      (isOpen ? inner.map(it => fmtMsg(it.m, it.idx, true)).join('') : '') + '</div>';
  }).filter(Boolean);

    list.innerHTML = rendered.length ? rendered.join('') : '<div style="padding:12px;color:var(--muted);">Нет непрочитанных сообщений.</div>';

  if (typeof currentMsgIdx === 'number' && currentMsgIdx >= 0 && (document.body.classList.contains('split-v') || document.body.classList.contains('split-h'))) {
    const ar = list.querySelector('.msg-row[onclick*="openMessage(' + currentMsgIdx + ',"]');
    if (ar) {
      ar.classList.add('gw-active-msg');
      ar.style.setProperty('background', '#888888', 'important');
      ar.style.setProperty('color', '#000000', 'important');
      ar.querySelectorAll('*').forEach(c => c.style.setProperty('color', '#000000', 'important'));
    }
  }
  if (scroller && savedScrollTop > 0 && !window._gwForceScrollToActive) {
    scroller.scrollTop = savedScrollTop;
  }
}

function linkifyAndEmbedLine(rawLine, baseClass) {

  const line = String(rawLine || "");
  if (!line) return "<div" + (baseClass ? " class=\"" + baseClass + "\"" : "") + ">&nbsp;</div>";
  const urlRe = /((?:https?|ftps?|gopher|telnet):\/\/[^\s<>"'\]\)]+|\bwww\.[^\s<>"'\]\)]+)/gi;
  let out = "", lastIdx = 0, imgs = [], m;
  while ((m = urlRe.exec(line)) !== null) {
    out += esc(line.slice(lastIdx, m.index));
    let rawUrl = m[0], trail = "";
    while (/[.,;:!?)]$/.test(rawUrl)) { trail = rawUrl.slice(-1) + trail; rawUrl = rawUrl.slice(0, -1); }
    const href = /^www\./i.test(rawUrl) ? ("https://" + rawUrl) : rawUrl;
    const safeHref = href.replace(/"/g, "&quot;");
    out += "<a class=\"msg-link\" href=\"" + safeHref + "\" target=\"_blank\" rel=\"noopener noreferrer\">" + esc(rawUrl) + "</a>" + esc(trail);
    if (/\.(jpe?g|png|gif|webp|bmp|svg)(?:[?#][^\s]*)?$/i.test(rawUrl) && /^https?:\/\//i.test(href)) imgs.push(safeHref);
    lastIdx = m.index + m[0].length;
  }
  out += esc(line.slice(lastIdx));
  const imgHtml = imgs.map(u => "<div class=\"msg-inline-img-wrap\"><a href=\"" + u + "\" target=\"_blank\" rel=\"noopener noreferrer\"><img class=\"msg-inline-img\" src=\"" + u + "\" loading=\"lazy\" onerror=\"this.parentElement.parentElement.style.display='none'\" /></a></div>").join("");
  return "<div" + (baseClass ? " class=\"" + baseClass + "\"" : "") + ">" + (out || "&nbsp;") + "</div>" + imgHtml;
}

async function openMessage(idx, source) {
  if (source === 'netmail') { currentMsgs = netmailMsgs; currentArea = null; }
  if (idx < 0 || idx >= currentMsgs.length) return;
  currentMsgIdx = idx; const m = currentMsgs.at(idx);

// запоминаем последнее открытое сообщение для каждой эхи // 20.12
  if (m && !m.is_pending && currentArea && !currentArea.is_virtual && !currentArea.is_drafts && Number(currentArea.id) > 0) {
    try {
      const uid = currentUser ? currentUser.id : 0;
      const key = 'gw_last_cursor_' + uid;
      const map = JSON.parse(localStorage.getItem(key) || '{}');
      map[String(currentArea.id)] = Number(m.id);
      localStorage.setItem(key, JSON.stringify(map));
    } catch (e) {}
  }
//
  saveNavState({ view: 'read', source: currentArea ? 'echo' : 'netmail', areaId: currentArea ? currentArea.id : null, areaName: currentArea ? currentArea.name : 'NETMAIL', msgId: m.id, msgid: m.msgid || '', idx });
  hideAllViews(); document.getElementById('readView').classList.remove('hidden');
  const repBtn = document.getElementById('btnReadRepeatNm');
  if (repBtn) repBtn.classList.toggle('hidden', Boolean(currentArea));
  const dt = m.date ? new Date(Number(m.date)).toLocaleString('ru-RU') : '';
  const fromAddr = m.from_ftn_addr || m.from_address || '';
  const toAddr = m.to_address ? (' (' + m.to_address + ')') : '';
  const formattedLines = (m.message || m.text || '').split(/\r\n|\r|\n/).map(line => {
    const isKludge = line.charCodeAt(0) === 1 || line.startsWith('SEEN-BY:') || line.startsWith('AREA:');
    if (isKludge) return '<div class="line-kludge ' + (showKludges ? '' : 'hidden') + '">' + esc(line.replace(/^\x01/, '@')) + '</div>';
    if (line.trim().startsWith('---') || line.trim().startsWith('* Origin:')) return linkifyAndEmbedLine(line, 'line-origin');
    const qMatch = line.match(/^\s*[A-Za-zА-Яа-я0-9]{0,5}(>{1,})/);
    if (qMatch) {
      const lvl = qMatch[1].length;
      const qCls = lvl === 1 ? 'line-quote-1' : (lvl === 2 ? 'line-quote-2' : 'line-quote-3');
      return linkifyAndEmbedLine(line, qCls);
    }
    return linkifyAndEmbedLine(line, '');
  }).join('');
  document.getElementById('readContainer').innerHTML =
    '<div class="msg-header">' +
    ((() => {
      const tb = document.querySelector("#readView .toolbar");
      if (tb) {
        let badgeEl = document.getElementById("readTopAreaName");
        if (!badgeEl) {
          badgeEl = document.createElement("span");
          badgeEl.id = "readTopAreaName";
          badgeEl.style.cssText = "color:var(--gold,#f5cb5c);font-weight:bold;padding:0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:45%;";
          const newBtn = [...tb.querySelectorAll("button")].find(b => /новым|непрочитан/i.test(b.textContent));
          if (newBtn) tb.insertBefore(badgeEl, newBtn); else tb.appendChild(badgeEl);
        }
                let rObj = null;
        if (Array.isArray(areas)) {
          if (m.echoarea_id && Number(m.echoarea_id) > 0) {
            rObj = areas.find(a => Number(a.id) === Number(m.echoarea_id)) || null;
          }
          if (!rObj && m.area_name && !String(m.area_name).startsWith('#')) {
            rObj = areas.find(a => String(a.name).toUpperCase() === String(m.area_name).toUpperCase()) || null;
          }
          if (!rObj && currentArea && !currentArea.is_virtual && !currentArea.is_drafts) {
            rObj = areas.find(a => Number(a.id) === Number(currentArea.id)) || currentArea;
          }
        }
        let rName = rObj ? rObj.name : (m.area_name || (currentArea ? currentArea.name : "NETMAIL"));
        if (!rName || String(rName).startsWith('#')) {
          if (m.mode === 'netmail' || m._src === 'netmail') rName = 'NETMAIL';
          else {
            const am = String(m.message || m.text || '').match(/^AREA:\s*([^\r\n]+)/im);
            if (am) rName = am[1].trim();
          }
        }
        if (!rObj && rName && Array.isArray(areas)) {
          rObj = areas.find(a => String(a.name).toUpperCase() === String(rName).toUpperCase()) || null;
        }
        const statusBadge = rObj
          ? (rObj.can_write === false
              ? ' <span style="color:var(--red, #ff6b6b);font-size:0.85em;font-weight:normal;">[RO]</span>'
              : ' <span style="color:var(--green, #4caf50);font-size:0.85em;font-weight:normal;">[RW]</span>')
          : '';
        badgeEl.innerHTML = esc(rName) + statusBadge;
      }
      return '';
    })()) +
    '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;"><div><span class="lbl">Date:</span> ' + dt + '</div>' + renderMobTopStar(m) + '</div>' +
    '<div><span class="lbl">From:</span> ' + esc(m.from_name) + ' &lt;' + esc(fromAddr) + '&gt;</div>' +
    '<div><span class="lbl">To:</span> ' + esc(m.to_name) + esc(toAddr) + '</div>' +
    '<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:8px;"><div><span class="lbl">Subj:</span> <b>' + esc(m.subject || '') + '</b></div>' + renderDeskBottomStars(m) + '</div></div>' +
    '<div class="msg-body">' + formattedLines +
    (m.seen_by ? '<div class="line-kludge ' + (showKludges ? '' : 'hidden') + '">SEEN-BY: ' + esc(m.seen_by) + '</div>' : '') +
    (m.path ? '<div class="line-kludge ' + (showKludges ? '' : 'hidden') + '">@PATH: ' + esc(m.path) + '</div>' : '') +
    '</div>';

  if (m && !m.is_pending && window.FidoCatLastRead) {
    if (window.FidoCatLastRead.isNetmailItem(m)) {
      if (m.id) {
        markNetmailRead(m.id);
        if (typeof renderNetmail === 'function') renderNetmail();
        if (typeof renderAreas === 'function') renderAreas();
        if (typeof updateMobileBottomNav === 'function') updateMobileBottomNav();
      }
    } else {

      const isVirt = currentArea && currentArea.is_virtual;
      let targetArea = currentArea;
      if (isVirt && Array.isArray(areas)) {
        const aName = String(m.area_name || '').toUpperCase();
        targetArea = areas.find(a => (m.echoarea_id && Number(a.id) === Number(m.echoarea_id)) || String(a.name).toUpperCase() === aName) || null;
      }
      
      if (targetArea && targetArea.id && m.id) {
        await window.FidoCatLastRead.advanceAreaReadState(targetArea.id, m.id, !isVirt ? currentMsgs : null);
        if (typeof renderAreaMsgs === 'function') renderAreaMsgs();
        if (typeof renderAreas === 'function') renderAreas();
        if (typeof updateMobileBottomNav === 'function') updateMobileBottomNav();
      }
    }
  }

// Открываем ветку цепочки при открытии письма (и при автоматическом входе в эху) с автоматической прокруткой (behavior: 'auto') и ставим курсор на письмо по центру видимой области (block: 'center') // 20.12 
  if (document.body.classList.contains('split-v') || document.body.classList.contains('split-h')) {
    if (typeof echoThreadMode !== 'undefined' && echoThreadMode && currentArea && !currentArea.is_drafts) {
      const thKey = String(m.subject || '(без темы)').replace(/^(re(\[\d+\])?:\s*)+/i, '').trim().toLowerCase() || '(без темы)';
      if (typeof expandedEchoThreads !== 'undefined' && !expandedEchoThreads.has(thKey)) {
        expandedEchoThreads.add(thKey);
        if (typeof renderAreaMsgs === 'function') renderAreaMsgs();
      }
    }

    const listEl = document.getElementById(currentArea ? 'msgsList' : 'netmailList');
    if (listEl) {
      listEl.querySelectorAll('.msg-row.gw-active-msg').forEach(el => {
        el.classList.remove('gw-active-msg');
        el.style.removeProperty('background');
        el.style.removeProperty('color');
        el.querySelectorAll('*').forEach(c => c.style.removeProperty('color'));
      });
      const ar = listEl.querySelector('.msg-row[onclick*="openMessage(' + idx + ',"]');
      if (ar) {
        ar.classList.add('gw-active-msg');
        ar.style.setProperty('background', '#888888', 'important');
        ar.style.setProperty('color', '#000000', 'important');
        ar.querySelectorAll('*').forEach(c => c.style.setProperty('color', '#000000', 'important'));
        if (window._gwForceScrollToActive) {
          window._gwForceScrollToActive = false;
          requestAnimationFrame(() => {
            ar.scrollIntoView({ block: 'center', behavior: 'auto' });
          });
        }
      }
    }
  }
//
}

function navMsg(d) {
  const n = currentMsgIdx + d;
  if (n >= 0 && n < currentMsgs.length) {
    window._gwForceScrollToActive = true;
    openMessage(n, currentArea ? 'echo' : 'netmail');
  }
}

function backFromRead() {

// Автокурсор на активном письме после возврата из чтения // 20.12
  const savedIdx = currentMsgIdx;
  if (currentArea) {
    hideAllViews();
    document.getElementById('areaMsgsView').classList.remove('hidden');
    document.getElementById('currentAreaTitle').innerHTML = esc(currentArea.name) + getDeltaTag(currentArea);
    renderAreaMsgs();
    if (savedIdx >= 0) {
      requestAnimationFrame(() => {
        const row = document.querySelector('#msgsList .msg-row[onclick*="openMessage(' + savedIdx + ',"]');
        if (row) {
          row.style.setProperty('background', 'rgba(92, 225, 230, 0.16)', 'important');
          row.scrollIntoView({ block: 'center', behavior: 'auto' });
        }
      });
    }
  } else {
    hideAllViews();
    if (document.getElementById('tabNetmail')) document.getElementById('tabNetmail').classList.add('active');
    document.getElementById('netmailView').classList.remove('hidden');
    renderNetmail();
    if (savedIdx >= 0) {
      requestAnimationFrame(() => {
        const row = document.querySelector('#netmailList .msg-row[onclick*="openMessage(' + savedIdx + ',"]');
        if (row) {
          row.style.setProperty('background', 'rgba(92, 225, 230, 0.16)', 'important');
          row.scrollIntoView({ block: 'center', behavior: 'auto' });
        }
      });
    }
  }
}
//

function toggleKludges() {
  setTimeout(() => { if (typeof syncSettingsMenuState === "function") syncSettingsMenuState(); }, 0);
  showKludges = !showKludges;
  document.querySelectorAll('.line-kludge').forEach(el => el.classList.toggle('hidden', !showKludges));
  const btn = document.getElementById('btnMenuKludges');
  if (btn) btn.classList.toggle('active', showKludges);
}
async function markAllAreaRead() {
  if (!currentArea) return;
  const hasOpenThreads = echoThreadMode && expandedEchoThreads && expandedEchoThreads.size > 0;
  const getThreadKey = m => String(m.subject || '(без темы)').replace(/^(re(\[\d+\])?:\s*)+/i, '').trim().toLowerCase() || '(без темы)';
  const targetMsgs = hasOpenThreads
    ? (currentMsgs || []).filter(m => expandedEchoThreads.has(getThreadKey(m)))
    : (currentMsgs || []);

  if (currentArea.is_virtual || hasOpenThreads) {
    const fSetCur = !currentArea.is_virtual ? getEchoForcedUnreadSet(currentArea.id) : null;
    for (const m of targetMsgs) {
      if (!m || m.is_pending) continue;
      if (m.mode === 'netmail' || String(m.area_name || '').toUpperCase() === 'NETMAIL') {
        markNetmailRead(m.id);
      } else if (currentArea.is_virtual) {
        markCpMsgRead(m);
        const rA = areas.find(a => Number(a.id) === Number(m.echoarea_id) || String(a.name).toUpperCase() === String(m.area_name || '').toUpperCase());
        if (rA) {
          const rf = getEchoForcedUnreadSet(rA.id);
          if (rf.has(Number(m.id))) { rf.delete(Number(m.id)); saveEchoForcedUnreadSet(rA.id, rf); }
        }
      } else {
        if (fSetCur && fSetCur.has(Number(m.id))) fSetCur.delete(Number(m.id));
        if (Number(m.id) > Number(currentArea.last_read_id || 0)) {
          // Остальные непрочитанные сообщения в других (закрытых) цепочках сохраняем непрочитанными
          for (const other of (currentMsgs || [])) {
            if (!other.is_pending && !expandedEchoThreads.has(getThreadKey(other)) && Number(other.id) > Number(currentArea.last_read_id || 0) && Number(other.id) < Number(m.id)) {
              fSetCur.add(Number(other.id));
            }
          }
          currentArea.last_read_id = Number(m.id);
        }
      }
    }
    if (!currentArea.is_virtual && fSetCur) {
      saveEchoForcedUnreadSet(currentArea.id, fSetCur);
      const aInList = areas.find(a => Number(a.id) === Number(currentArea.id));
      if (aInList) aInList.last_read_id = currentArea.last_read_id;
      try { localStorage.setItem('gw_areas_cache_' + (currentUser ? currentUser.id : 0), JSON.stringify(areas)); } catch (e) {}
      if (appIsOnline && Number(currentArea.last_read_id) > 0) {
        api('/api/areas/' + currentArea.id + '/read', { method: 'POST', body: JSON.stringify({ last_id: currentArea.last_read_id }) }).catch(() => {});
      }
    }
    updateNetmailBadge();
    renderAreaMsgs();
    showToast(hasOpenThreads ? 'Открытая цепочка отмечена прочитанной' : 'Все сообщения в папке отмечены прочитанными');
    return;
  }

  saveEchoForcedUnreadSet(currentArea.id, new Set());
  const validIds = targetMsgs.filter(m => !m.is_pending && Number(m.id) > 0).map(m => Number(m.id));
  const maxId = validIds.length ? Math.max(...validIds, Number(currentArea.last_read_id || 0)) : Number(currentArea.last_read_id || 0);
  currentArea.last_read_id = maxId;
  currentArea.unread_msgs = 0;
  const aInList = areas.find(a => Number(a.id) === Number(currentArea.id));
  if (aInList) { aInList.last_read_id = maxId; aInList.unread_msgs = 0; } areaBaseUnread.set(Number(currentArea.id), 0); saveBaseUnreadToStorage();
  try { localStorage.setItem('gw_areas_cache_' + (currentUser ? currentUser.id : 0), JSON.stringify(areas)); } catch (e) {}
  renderAreaMsgs();
  if (appIsOnline && maxId > 0) {
    api('/api/areas/' + currentArea.id + '/read', { method: 'POST', body: JSON.stringify({ last_id: maxId, unread_ids: [] }) }).catch(() => {});
  }
  showToast('Все сообщения в эхе отмечены прочитанными');
}

function getMsgTemplate() {
  const def = {
    replyGreet: 'Привет, <fwho>!\n<fdata> в <fecho> вы писали:',
    newGreet: 'Привет, All!',
    sign: '',
    tearline: 'FidoCat 2.0/jNode'
  };
  try {
    const saved = JSON.parse(localStorage.getItem('gw_msg_tpl_' + (currentUser ? currentUser.id : 0)) || 'null');
    return Object.assign(def, saved || {});
  } catch (e) { return def; }
}

function formatRuDateLong(ts) {
  const d = ts ? new Date(Number(ts)) : new Date();
  if (isNaN(d.getTime())) return '';
  const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  return d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear() + ' года';
}

function renderTemplateStr(tplStr, vars) {
  return String(tplStr || '')
    .replace(/<data>/gi, vars.data || '')
    .replace(/<fdata>/gi, vars.fdata || '')
    .replace(/<fecho>/gi, vars.fecho || '')
    .replace(/<fwho>/gi, vars.fwho || '');
}


let activeDraftId = null;

function getDraftsLsKey() {
  return 'gw_drafts_' + (currentUser ? currentUser.id : 0);
}

function getDraftUniqueKey(d) {
  const replyId = d.replyMsgObj && d.replyMsgObj.msgid ? String(d.replyMsgObj.msgid) : '';
  return [d.mode || '', d.area_id || '', replyId, (d.subject || '').trim()].join('|');
}

function getAllDraftsSafe() {
  try {
    const raw = JSON.parse(localStorage.getItem(getDraftsLsKey()) || '[]');
    const seen = new Set();
    const clean = [];
    for (const d of raw) {
      const k = getDraftUniqueKey(d);
      if (seen.has(k)) continue;
      seen.add(k);
      clean.push(d);
    }
    if (clean.length !== raw.length) {
      localStorage.setItem(getDraftsLsKey(), JSON.stringify(clean));
    }
    return clean;
  } catch (e) { return []; }
}

function idbSaveDraft(d) {
  try {
    const uKey = getDraftUniqueKey(d);
    const list = getAllDraftsSafe().filter(x => x.draft_id !== d.draft_id && getDraftUniqueKey(x) !== uKey);
    list.unshift(d);
    localStorage.setItem(getDraftsLsKey(), JSON.stringify(list.slice(0, 50)));
  } catch (e) {}
  return new Promise(r => {
    try {
      if (!idb || !idb.objectStoreNames.contains('drafts')) return r();
      const tx = idb.transaction('drafts', 'readwrite');
      tx.objectStore('drafts').put(d);
      tx.oncomplete = () => r();
      tx.onerror = () => r();
    } catch (e) { r(); }
  });
}

function idbDeleteDraft(draftId) {
  if (!draftId) return Promise.resolve();
  try {
    const allD = getAllDraftsSafe(); const delItem = allD.find(x => x.draft_id === draftId); if (delItem) { try { const tr = JSON.parse(localStorage.getItem('gw_trash_' + (currentUser ? currentUser.id : 0)) || '[]'); tr.unshift(Object.assign({ deleted_at: Date.now() }, delItem)); localStorage.setItem('gw_trash_' + (currentUser ? currentUser.id : 0), JSON.stringify(tr.slice(0, 100))); } catch (e) {} } const list = allD.filter(x => x.draft_id !== draftId);
    localStorage.setItem(getDraftsLsKey(), JSON.stringify(list));
  } catch (e) {}
  return new Promise(r => {
    try {
      if (!idb || !idb.objectStoreNames.contains('drafts')) return r();
      const tx = idb.transaction('drafts', 'readwrite');
      tx.objectStore('drafts').delete(draftId);
      tx.oncomplete = () => r();
      tx.onerror = () => r();
    } catch (e) { r(); }
  });
}

function hasComposeContent() {
  if (document.getElementById('composeView').classList.contains('hidden')) return false;
  const rawMain = document.getElementById('compText') ? document.getElementById('compText').value.replace(/^\.\.\.$/, '').trim() : '';
  const hasBlockReplies = replyQuoteBlocks.some(b => (b.reply && b.reply.trim()) || b.edited);
  return Boolean(rawMain || hasBlockReplies);
}

async function saveCurrentDraft(silent) {
  if (document.getElementById('composeView').classList.contains('hidden')) return;
  commitActiveBlockReply(false);
  if (!hasComposeContent()) return;
  if (!activeDraftId) activeDraftId = 'drf_' + Date.now();
  const draft = {
    draft_id: activeDraftId,
    mode: composeMode,
    area_id: currentArea ? currentArea.id : null,
    area_name: currentArea ? currentArea.name : 'NETMAIL',
    to_name: document.getElementById('compToName') ? document.getElementById('compToName').value.trim() : 'All',
    to_address: document.getElementById('compToAddr') ? document.getElementById('compToAddr').value.trim() : '',
    from_name: document.getElementById('compFromName') ? document.getElementById('compFromName').value : '',
    subject: document.getElementById('compSubj') ? document.getElementById('compSubj').value.trim() : '',
    greet: document.getElementById('compGreetInput') ? document.getElementById('compGreetInput').value : '',
    text: document.getElementById('compText') ? document.getElementById('compText').value : '',
    quoteBlocks: JSON.parse(JSON.stringify(replyQuoteBlocks)),
    replyMsgObj: replyMsgObj || null,
    updated_at: Date.now()
  };
  await idbSaveDraft(draft);
  if (!silent) showToast('Сохранено в черновики');
}


function getSentLsKey() { return 'gw_sent_' + (currentUser ? currentUser.id : 0); }
function getAllSentSafe() {
  try { return JSON.parse(localStorage.getItem(getSentLsKey()) || '[]'); } catch (e) { return []; }
}
function saveSentMessageLocal(item) {
  try {
    const list = getAllSentSafe();
    list.unshift(Object.assign({ sent_id: 'snt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), date: Date.now() }, item));
    localStorage.setItem(getSentLsKey(), JSON.stringify(list.slice(0, 300)));
  } catch (e) {}
}
async function fetchAndCacheSent() {
  if (!appIsOnline) return getAllSentSafe();
  try {
    const fresh = await api('/api/sent');
    const localPending = getAllSentSafe().filter(x => !x.id);
    const seenMsgids = new Set(fresh.map(x => String(x.msgid || '').trim()).filter(Boolean));
    const isMatchedInFresh = loc => {
      const locMid = String(loc.msgid || '').trim();
      if (locMid && seenMsgids.has(locMid)) return true;
      if (locMid && fresh.some(f => String(f.message || '').includes(locMid))) return true;
      return fresh.some(f =>
        String(f.mode || '') === String(loc.mode || '') &&
        String(f.subject || '').trim() === String(loc.subject || '').trim() &&
        String(f.to_name || '').trim().toLowerCase() === String(loc.to_name || '').trim().toLowerCase() &&
        Math.abs(Number(f.date || 0) - Number(loc.date || 0)) < 180000
      );
    };
    const merged = [...localPending.filter(x => !isMatchedInFresh(x)), ...fresh];
    localStorage.setItem(getSentLsKey(), JSON.stringify(merged.slice(0, 300)));
    return merged;
  } catch (e) { return getAllSentSafe(); }
}


function normalizeFtnAddr(a) {
  return String(a || '').trim().toLowerCase().replace(/@.*$/, '').replace(/\.0$/, '');
}

function getEchoCustomNamesMap() {
  try {
    return JSON.parse(localStorage.getItem('gw_echo_names_' + (currentUser ? currentUser.id : 0)) || '{}') || {};
  } catch (e) { return {}; }
}
function saveEchoCustomNamesMap(mapObj) {
  localStorage.setItem('gw_echo_names_' + (currentUser ? currentUser.id : 0), JSON.stringify(mapObj || {}));
}


function applyServerProfileSettings(u) {
  if (!u || !u.settings_json || typeof u.settings_json !== 'object') return;
  const s = u.settings_json;
  const uid = u.id || 0;
  if (typeof s.aliases === 'string') localStorage.setItem('gw_aliases_' + uid, s.aliases);
  if (s.msg_tpl && typeof s.msg_tpl === 'object') localStorage.setItem('gw_msg_tpl_' + uid, JSON.stringify(s.msg_tpl));
  if (Array.isArray(s.cp_folders) && s.cp_folders.length) localStorage.setItem('gw_cp_folders_' + uid, JSON.stringify(s.cp_folders));
  if (s.echo_names && typeof s.echo_names === 'object') localStorage.setItem('gw_echo_names_' + uid, JSON.stringify(s.echo_names));
  if (s.scoring && typeof s.scoring === 'object') localStorage.setItem('gw_scoring_' + uid, JSON.stringify(s.scoring));
  if (s.stars_map && typeof s.stars_map === 'object') localStorage.setItem('gw_stars_' + uid, JSON.stringify(s.stars_map));
  if (typeof s.mob_tpl === 'string' && s.mob_tpl) { localStorage.setItem('gw_mob_tpl', s.mob_tpl); if (typeof applyMobTplSetting === 'function') applyMobTplSetting();
  if (Array.isArray(s.echo_masks)) localStorage.setItem('gw_echo_masks_' + uid, s.echo_masks.join(', '));
 }
}

function renderCpFoldersIntoDom(folders) {
  const box = document.getElementById('cpFoldersContainer');
  if (!box) return;
  const arr = Array.isArray(folders) ? folders : [];
  if (!arr.length) { box.innerHTML = ''; return; }
  box.innerHTML = arr.map((f, idx) => {
    const fid = esc(f.id || ('cp_' + idx));
    const fname = esc(f.name || 'ПАПКА');
    const flogic = f.logic === 'AND' ? 'AND' : 'OR';
    const rulesHtml = (Array.isArray(f.rules) ? f.rules : []).map(r =>
      '<div class="cp-rule-row" style="display:flex;gap:4px;margin-bottom:4px;align-items:center;">' +
        '<select class="cp-f" style="width:auto;margin:0;padding:4px;">' +
          ['TO', 'FROM', 'SUBJ', 'BODY', 'AREA'].map(opt => '<option value="' + opt + '"' + (r.field === opt ? ' selected' : '') + '>' + opt + '</option>').join('') +
        '</select>' +
        '<select class="cp-o" style="width:auto;margin:0;padding:4px;">' +
          [['equal_ci','='],['contains_ci','содержит'],['starts_ci','начинается'],['not_contains_ci','не содержит']].map(([ov, ol]) => '<option value="' + ov + '"' + (r.op === ov ? ' selected' : '') + '>' + ol + '</option>').join('') +
        '</select>' +
        '<input class="cp-v" value="' + esc(r.val || '') + '" style="flex:1;margin:0;padding:4px 6px;" />' +
        '<button type="button" onclick="this.parentElement.remove()" style="padding:3px 8px;margin:0;">✕</button>' +
      '</div>'
    ).join('');
    return '<div class="cp-folder-card card" data-id="' + fid + '" style="margin-bottom:8px;padding:8px;border:1px solid var(--border);background:rgba(0,0,0,0.2);">' +
      '<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;">' +
        '<input class="cp-name" value="' + fname + '" placeholder="Название папки" style="flex:1;margin:0;padding:4px 8px;font-weight:bold;color:var(--cyan);" />' +
        '<select class="cp-logic" style="width:auto;margin:0;padding:4px;">' +
          '<option value="OR"' + (flogic === 'OR' ? ' selected' : '') + '>ИЛИ (OR)</option>' +
          '<option value="AND"' + (flogic === 'AND' ? ' selected' : '') + '>И (AND)</option>' +
        '</select>' +
        '<button type="button" onclick="this.closest(\'.cp-folder-card\').remove()" style="padding:4px 8px;margin:0;color:var(--red,#ff6b6b);">Удалить</button>' +
      '</div>' +
      '<div class="cp-rules-box">' + rulesHtml + '</div>' +
      '<button type="button" onclick="addCpRuleRow(this.previousElementSibling)" style="margin-top:4px;padding:3px 8px;font-size:0.85em;">+ Условие</button>' +
    '</div>';
  }).join('');
}

function addCpFolder() {
  const box = document.getElementById('cpFoldersContainer');
  if (!box) return;

  // Берём текущие карточки из DOM, чтобы не потерять несохранённые правки в других папках
  const currentList = collectCpFoldersFromDomSafe();
  const newId = 'cp_' + Date.now();
  currentList.push({
    id: newId,
    name: 'НОВАЯ ПАПКА',
    srcEcho: true,
    srcNetmail: false,
    srcSent: false,
    srcDrafts: false,
    logic: 'OR',
    rules: [{ field: 'TO', op: 'contains_ci', val: '' }]
  });

  renderCpFoldersIntoDom(currentList);

  const card = box.querySelector('.cp-folder-card[data-id="' + newId + '"]');
  if (card) {
    card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const inp = card.querySelector('.cp-name');
   if (inp) {
      inp.focus();
      inp.select();
    }
  }
}

function addCpRuleRow(box) {
  if (!box) return;
  const row = document.createElement('div');
  row.className = 'cp-rule-row';
  row.style.cssText = 'display:flex;gap:4px;margin-bottom:4px;align-items:center;';
  row.innerHTML = '<select class="cp-f" style="width:auto;margin:0;padding:4px;"><option value="TO">TO</option><option value="FROM">FROM</option><option value="SUBJ">SUBJ</option><option value="BODY">BODY</option><option value="AREA">AREA</option></select>' +
    '<select class="cp-o" style="width:auto;margin:0;padding:4px;"><option value="equal_ci">=</option><option value="contains_ci">содержит</option><option value="starts_ci">начинается</option><option value="not_contains_ci">не содержит</option></select>' +
    '<input class="cp-v" placeholder="Значение (%ME%, %ADDR%...)" style="flex:1;margin:0;padding:4px 6px;" />' +
    '<button type="button" onclick="this.parentElement.remove()" style="padding:3px 8px;margin:0;">✕</button>';
  box.appendChild(row);
}

function collectCpFoldersFromDomSafe() {
  const box = document.getElementById('cpFoldersContainer');
  if (!box) return getCrosspostFolders();
  const cards = [...box.querySelectorAll('.cp-folder-card')];
  if (!cards.length) return getCrosspostFolders();
  return cards.map((card, i) => {
    const idAttr = card.getAttribute('data-id');
    const nameEl = card.querySelector('.cp-name');
    const logicEl = card.querySelector('.cp-logic');
    const rules = [...card.querySelectorAll('.cp-rule-row')].map(r => {
      const f = r.querySelector('.cp-f');
      const o = r.querySelector('.cp-o');
      const v = r.querySelector('.cp-v');
      return { field: f ? f.value : 'TO', op: o ? o.value : 'equal_ci', val: v ? v.value.trim() : '' };
//    }) .filter(r => r.val);
    }); // 27.12
    return {
      id: idAttr || ('cp_' + Date.now() + '_' + i),
      name: nameEl ? (nameEl.value.trim() || 'ПАПКА') : 'ПАПКА',
      logic: logicEl ? (logicEl.value || 'OR') : 'OR',
      rules
    };
  });
}

function addNewCrosspostFolder() {
  const box = document.getElementById('cpFoldersContainer');
  if (!box) return;

  const currentList = collectCpFoldersFromDomSafe();
  const newId = 'cp_' + Date.now();
  currentList.push({
    id: newId,
    name: 'НОВАЯ ПАПКА',
    srcEcho: true,
    srcNetmail: false,
    srcSent: false,
    srcDrafts: false,
    logic: 'OR',
    rules: [{ field: 'TO', op: 'contains_ci', val: '' }]
  });

  renderCpFoldersIntoDom(currentList);

  const card = box.querySelector('.cp-folder-card[data-id="' + newId + '"]');
  if (card) {
    card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const inp = card.querySelector('.cp-name');
    if (inp) {
      inp.focus();
      inp.select();
    }
  }
}

function getUserAliases() {
  try {
    const raw = localStorage.getItem('gw_aliases_' + (currentUser ? currentUser.id : 0)) || '';
    return raw.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean);
  } catch (e) { return []; }
}
function getAllMyFtnAddrs() {
  const base = currentUser ? [currentUser.ftn_address, currentUser.post_ftn_address] : [];
  return [...new Set([...base, ...getUserAliases()].map(normalizeFtnAddr).filter(Boolean))];
}
function extractMsgReplyAddr(item) {
  const txt = String(item.message || item.text || '');
  const m = txt.match(/(?:[\x01@]|^|\s)REPLY:\s*(\d+:\d+\/\d+(?:\.\d+)?)/i);
  return m ? normalizeFtnAddr(m[1]) : '';
}
function extractMsgToAddr(item) {
  if (item.to_address) return normalizeFtnAddr(item.to_address);
  const txt = String(item.message || item.text || '');
  const mIntl = txt.match(/(?:\x01|@)INTL\s+(\d+:\d+\/\d+)/i);
  const mTopt = txt.match(/(?:\x01|@)TOPT\s+(\d+)/i);
  if (mIntl) return normalizeFtnAddr(mIntl[1] + (mTopt ? ('.' + mTopt[1]) : ''));
  return '';
}

function getCrosspostFolders() {
  const uid = currentUser ? currentUser.id : 0;
  const listKey = 'gw_cp_folders_' + uid;
  try {
    const raw = JSON.parse(localStorage.getItem(listKey) || 'null');
    if (Array.isArray(raw) && raw.length) return raw.map(f => Object.assign({}, f, {
      srcNetmail: f.id === "cp_default" ? true : f.srcNetmail,
      rules: (f.rules || []).map(r => Object.assign({}, r, { field: r.field === "TO NAME" ? "TO" : (r.field === "FROM NAME" ? "FROM" : (r.field === "SUBJECT" ? "SUBJ" : r.field)) }))
    }));
  } catch (e) {}
  // Миграция из одиночной настройки или создание папки [ МНЕ ] по умолчанию
  let single = null;
  try { single = JSON.parse(localStorage.getItem('gw_cp_cfg_' + uid) || 'null'); } catch (e) {}
  const initial = [Object.assign({
    id: 'cp_default',
    name: 'МНЕ',
    srcEcho: true,
    srcNetmail: true,
    srcSent: false,
    srcDrafts: false,
    logic: 'OR',
    rules: [{ field: 'TO', op: 'equal_ci', val: '%ME%' }]
  }, single || {})];
  try { localStorage.setItem(listKey, JSON.stringify(initial)); } catch (e) {}
  return initial;
}

function saveCrosspostFolders(list) {
  const uid = currentUser ? currentUser.id : 0;
  localStorage.setItem('gw_cp_folders_' + uid, JSON.stringify(list));
}

function expandCpMacros(val) {
  return String(val || '')
    .replace(/%ME%/gi, (currentUser && currentUser.ftn_name) || '')
    .replace(/%ADDR%/gi, (currentUser && currentUser.ftn_address) || '');
}

function matchCpRule(item, rule) {
  const rawVal = String(rule.val || '').trim();
  if (rawVal.toUpperCase() === '%ALIAS%') {
    const myAddrs = getAllMyFtnAddrs();
    if (!myAddrs.length) return false;
    const isExact = (rule.op === 'equal_ci' || rule.op === 'equal_cs');
    if (rule.field === 'TO ADDR') {
      const a = extractMsgToAddr(item);
      return Boolean(a && myAddrs.some(ma => isExact ? a === ma : a.includes(ma)));
    }
    if (rule.field === 'REPLY ADDR') {
      const a = extractMsgReplyAddr(item);
      return Boolean(a && myAddrs.some(ma => isExact ? a === ma : a.includes(ma)));
    }
    const blob = [extractMsgToAddr(item), extractMsgReplyAddr(item), normalizeFtnAddr(item.from_ftn_addr), String(item.message || item.text || '').toLowerCase()].join(' ');
    return myAddrs.some(ma => ma && blob.includes(ma));
  }
  const needle = expandCpMacros(rawVal);
  if (!needle) return false;
  const f = rule.field;
  let hay = (f === 'TO' || f === 'TO NAME') ? String(item.to_name || '')
    : f === 'TO ADDR' ? extractMsgToAddr(item)
    : f === 'REPLY ADDR' ? extractMsgReplyAddr(item)
    : (f === 'FROM' || f === 'FROM NAME') ? String(item.from_name || '')
    : (f === 'SUBJ' || f === 'SUBJECT') ? String(item.subject || '')
    : f === 'BODY' ? String(item.message || item.text || '')
    : f === 'AREA' ? String(item.area_name || '')
    : [item.area_name, item.from_name, item.to_name, item.subject, item.message || item.text].filter(Boolean).join('\n');
  if (rule.op === 'equal_cs') return hay.trim() === needle.trim();
  if (rule.op === 'equal_ci') return hay.trim().toLowerCase() === needle.trim().toLowerCase();
  if (rule.op === 'starts_ci') return hay.trim().toLowerCase().startsWith(needle.trim().toLowerCase());
  if (rule.op === 'not_contains_ci') return !hay.toLowerCase().includes(needle.toLowerCase());
  if (rule.op === 'contains_cs') return hay.includes(needle);
  return hay.toLowerCase().includes(needle.toLowerCase());
}

async function getCrosspostMatchesForFolder(cfg) {
  if (!cfg || !cfg.rules || !cfg.rules.length) return [];
  const poolItems = [];
  let srcAreas = (areas && areas.length) ? areas : [];
  if (!srcAreas.length) {
    try { srcAreas = JSON.parse(localStorage.getItem('gw_areas_cache_' + (currentUser ? currentUser.id : 0)) || '[]'); } catch (e) {}
  }
  const areaMap = new Map(srcAreas.map(a => [Number(a.id), a.name]));

  if (cfg.srcEcho !== false) {
    try {
      for (const m of await idbGetAll('messages')) {
        poolItems.push(Object.assign({}, m, { _src: 'echo', area_name: areaMap.get(Number(m.echoarea_id)) || ('#' + m.echoarea_id) }));
      }
    } catch (e) {}
  }
  if (cfg.srcNetmail) {
    try {
      const nms = (netmailMsgs && netmailMsgs.length) ? netmailMsgs : (await idbGetAll('netmail'));
      for (const m of nms) poolItems.push(Object.assign({}, m, { _src: 'netmail', area_name: 'NETMAIL' }));
    } catch (e) {}
  }
  if (cfg.srcSent) {
    for (const m of getAllSentSafe()) poolItems.push(Object.assign({}, m, { _src: 'sent' }));
  }
  if (cfg.srcDrafts) {
    for (const d of getAllDraftsSafe()) {
      poolItems.push({
        id: d.draft_id, area_name: d.area_name || 'ЧЕРНОВИК', from_name: currentUser ? currentUser.ftn_name : '',
        to_name: d.to_name, subject: d.subject, message: d.greet || '', date: d.updated_at, _src: 'draft', draft_id: d.draft_id
      });
    }
  }
  return poolItems.filter(it => cfg.logic === 'AND' ? cfg.rules.every(r => matchCpRule(it, r)) : cfg.rules.some(r => matchCpRule(it, r)))
    .sort((a, b) => Number(b.date || 0) - Number(a.date || 0));
}

async function openSentArea() {
  currentArea = { id: 'sent', name: '[ Отправленные ]', last_read_id: 0, is_virtual: true };
  expandedEchoThreads.clear(); echoSelectMode = false; selectedEchoIds.clear();
  try { updateEchoActionBtn(); } catch (e) {}
  hideAllViews(); document.getElementById('areaMsgsView').classList.remove('hidden');
  document.getElementById('currentAreaTitle').textContent = '[ Отправленные ]';
  currentMsgs = getAllSentSafe(); renderAreaMsgs(); autoOpenLastReadInSplit('echo');
  currentMsgs = await fetchAndCacheSent(); renderAreaMsgs(); autoOpenLastReadInSplit('echo');
}

async function openCrosspostArea(folderId) {
  const folders = getCrosspostFolders();
  const cfg = folders.find(f => f.id === folderId) || folders[0];
  if (!cfg) return;

  const uid = currentUser ? currentUser.id : 0;
  const cacheKey = 'gw_cp_items_' + uid + '_' + cfg.id;
  const title = '[ ' + (cfg.name || 'МНЕ') + ' ]';

  currentArea = { id: 'crosspost', cp_id: cfg.id, name: title, last_read_id: 0, is_virtual: true };
  expandedEchoThreads.clear();
  echoSelectMode = false;
  selectedEchoIds.clear();
  try { updateEchoActionBtn(); } catch (e) {}

  hideAllViews();
  document.getElementById('areaMsgsView').classList.remove('hidden');
  document.getElementById('currentAreaTitle').textContent = title;

  // 1. Мгновенно достаём и рисуем сохранённый список из localStorage
  let hasCached = false;
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey) || '[]');
    if (Array.isArray(cached) && cached.length) {
      currentMsgs = cached;
      hasCached = true;
      renderAreaMsgs();
      autoOpenLastReadInSplit('echo');
    }
  } catch (e) {}

  if (!hasCached) {
    document.getElementById('msgsList').innerHTML = '<div style="padding:12px;color:var(--muted);">Поиск сообщений...</div>';
  }

  // 2. Через 40 мс (после отрисовки UI) пересчитываем свежие совпадения по IndexedDB в фоне
  setTimeout(async () => {
    try {
      const freshMatches = await getCrosspostMatchesForFolder(cfg);
      try { localStorage.setItem(cacheKey, JSON.stringify(freshMatches.slice(0, 250))); } catch (e) {}

           // Если пользователь всё ещё в этой же папке — обновляем список и счётчик, не сбивая открытое письмо
      if (currentArea && currentArea.id === 'crosspost' && currentArea.cp_id === cfg.id) {
        const prevCur = (Array.isArray(currentMsgs) && currentMsgIdx >= 0) ? currentMsgs[currentMsgIdx] : null;
        const prevSig = (currentMsgs || []).map(m => String(m.area_name || '') + ':' + String(m.id)).join(',');
        const nextSig = freshMatches.map(m => String(m.area_name || '') + ':' + String(m.id)).join(',');
        if (!hasCached || prevSig !== nextSig) {
          currentMsgs = freshMatches;
          if (prevCur) {
            const keptIdx = currentMsgs.findIndex(x =>
              (prevCur.msgid && String(x.msgid || '') === String(prevCur.msgid)) ||
              (Number(x.id) === Number(prevCur.id) && String(x.area_name || '') === String(prevCur.area_name || ''))
            );
            if (keptIdx >= 0) currentMsgIdx = keptIdx;
          }
          window._gwSkipScrollIntoView = true;
          renderAreaMsgs();
          window._gwSkipScrollIntoView = false;
          if (!hasCached && !prevCur) autoOpenLastReadInSplit('echo');
          if (typeof window.syncGoldWebUiState === 'function') window.syncGoldWebUiState();
        }
      }
    } catch (e) {}
  }, 40);
}

async function openDraftsArea() {
  await saveCurrentDraft(true);
  currentArea = { id: 'drafts', name: '[ Черновики ]', last_read_id: 0, is_drafts: true };
  expandedEchoThreads.clear();
  echoSelectMode = false;
  selectedEchoIds.clear();
  try { updateEchoActionBtn(); } catch (e) {}
  hideAllViews();
  document.getElementById('areaMsgsView').classList.remove('hidden');
  document.getElementById('currentAreaTitle').textContent = '[ Черновики ]';
  const list = document.getElementById('msgsList');
  const drafts = (getAllDraftsSafe()).sort((a, b) => Number(b.updated_at || 0) - Number(a.updated_at || 0));
  if (!drafts.length) {
    list.innerHTML = '<div style="padding:12px;color:var(--muted);">Черновиков пока нет.</div>';
    return;
  }
  list.innerHTML = drafts.map(d => {
    const dt = d.updated_at ? new Date(Number(d.updated_at)).toLocaleString('ru-RU', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '';
    const target = d.mode === 'netmail' ? ('Netmail → ' + esc(d.to_address || '')) : esc(d.area_name || '');
    const preview = d.quoteBlocks && d.quoteBlocks.length
      ? (d.quoteBlocks.find(b => b.reply && b.reply.trim())?.reply || d.greet || '')
      : (d.text || '').replace(/^\.\.\.$/, '');
    return '<div class="msg-row msg-unread" onclick="resumeDraft(\'' + esc(d.draft_id) + '\')">' +
      '<div style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;">' +
        '<div class="msg-subj">' + esc(d.subject || '(без темы)') + ' <span style="color:var(--cyan);font-size:0.85em;">[' + target + ']</span></div>' +
        '<div class="area-desc">Кому: ' + esc(d.to_name || 'All') + (preview ? (' — ' + esc(preview.slice(0, 60))) : '') + '</div>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">' +
        '<span class="area-desc">' + dt + '</span>' +
        '<button type="button" onclick="event.stopPropagation();deleteDraftItem(\'' + esc(d.draft_id) + '\')" style="padding:2px 7px;color:var(--red);" title="Удалить черновик">✕</button>' +
      '</div>' +
    '</div>';
  }).join('');
}

async function deleteDraftItem(draftId) {
  await idbDeleteDraft(draftId);
  openDraftsArea();
}

async function resumeDraft(draftId) {
  const drafts = getAllDraftsSafe();
  const d = drafts.find(x => x.draft_id === draftId);
  if (!d) return;
  if (d.mode === 'echo' && d.area_id) {
    currentArea = areas.find(a => Number(a.id) === Number(d.area_id)) || { id: d.area_id, name: d.area_name || 'Эха' };
  } else {
    currentArea = null;
  }
  openComposer(d.mode || 'echo', d.replyMsgObj || null);
  activeDraftId = d.draft_id;
  if (document.getElementById('compToName')) document.getElementById('compToName').value = d.to_name || 'All';
  if (document.getElementById('compToAddr')) document.getElementById('compToAddr').value = d.to_address || '';
  if (document.getElementById('compSubj')) document.getElementById('compSubj').value = d.subject || '';
  if (document.getElementById('compGreetInput')) document.getElementById('compGreetInput').value = d.greet || '';
  if (Array.isArray(d.quoteBlocks) && d.quoteBlocks.length) {
    replyQuoteBlocks = d.quoteBlocks;
    renderQuoteBlocks();
  } else if (document.getElementById('compText')) {
    document.getElementById('compText').value = d.text || '...';
  }
}

let replyQuoteBlocks = [];

let replyQuoteHistory = [];

function updateUndoQuoteBtn() {
  const btn = document.getElementById('btnMenuUndoQuote');
  if (!btn) return;
  const inCompose = !document.getElementById('composeView').classList.contains('hidden');
  if (inCompose && replyQuoteHistory.length > 0) {
    btn.classList.remove('hidden');
    btn.textContent = 'Откат (' + replyQuoteHistory.length + ')';
  } else {
    btn.classList.add('hidden');
  }
}

function pushQuoteHistory() {
  replyQuoteHistory.push(JSON.parse(JSON.stringify(replyQuoteBlocks)));
  if (replyQuoteHistory.length > 20) replyQuoteHistory.shift();
  updateUndoQuoteBtn();
}

function undoQuoteBlock() {
  if (!replyQuoteHistory.length) return;
  activeReplyBlockIdx = -1;
  replyQuoteBlocks = replyQuoteHistory.pop();
  updateUndoQuoteBtn();
  renderQuoteBlocks();
  showToast('Блок цитаты восстановлен');
}

let activeReplyBlockIdx = -1;
let activeEditQuoteIdx = -1;

function addQuoteLevel(line, initials) {
  const m = line.match(/^(\s*[A-Za-zА-Яа-я0-9]{0,5})(>{1,})(.*)$/);
  if (m) return ' ' + m[1].trim() + m[2] + '>' + m[3];
  return ' ' + initials + '> ' + line;
}

function getQuoteDepthClass(text) {
  const firstLine = String(text || '').split('\n')[0];
  const m = firstLine.match(/^\s*[A-Za-zА-Яа-я0-9]{0,5}(>{1,})/);
  if (!m) return 'line-quote-1';
  const lvl = m[1].length;
  return lvl === 1 ? 'line-quote-1' : (lvl === 2 ? 'line-quote-2' : 'line-quote-3');
}

function setupDotsPlaceholder(ta) {
  if (!ta || ta._hasDotHandler) return;
  ta._hasDotHandler = true;
  ta.addEventListener('keydown', e => {
    if ((e.key.length === 1 || e.key === 'Enter' || e.key === 'Backspace') && ta.value === '...') ta.value = '';
  });
  ta.addEventListener('input', () => {
    if (ta.value.startsWith('...') && ta.value.length > 3) ta.value = ta.value.slice(3);
  });
}


//function commitActiveBlockReply(rerender) {
function commitActiveBlockReply(rerender) {
  if (activeReplyBlockIdx >= 0 && activeReplyBlockIdx < replyQuoteBlocks.length) {
    const ta = document.getElementById('qReplyTa_' + activeReplyBlockIdx);
    if (ta) replyQuoteBlocks[activeReplyBlockIdx].reply = ta.value.replace(/^\.\.\.$/, '').trim();
  }
  if (activeEditQuoteIdx >= 0 && activeEditQuoteIdx < replyQuoteBlocks.length) {
    const qta = document.getElementById('qQuoteTa_' + activeEditQuoteIdx);
    if (qta && qta.value.trim()) {
      replyQuoteBlocks[activeEditQuoteIdx].text = qta.value.trim();
      replyQuoteBlocks[activeEditQuoteIdx].edited = true;
    }
  }
  activeReplyBlockIdx = -1;
  activeEditQuoteIdx = -1;
  if (rerender) renderQuoteBlocks();
}

function openBlockReply(idx, e) {
  if (e) e.stopPropagation();
  if (activeReplyBlockIdx === idx) return;
  commitActiveBlockReply(false);
  activeReplyBlockIdx = idx;
  renderQuoteBlocks();
  setTimeout(() => {
    const ta = document.getElementById('qReplyTa_' + idx);
    if (!ta) return;
    ta.focus();
    ta.value === '...' ? ta.setSelectionRange(0, 3) : ta.setSelectionRange(ta.value.length, ta.value.length);
  }, 20);
}

function openEditQuote(idx, e) {
  if (e) e.stopPropagation();
  if (activeEditQuoteIdx === idx) return;
  commitActiveBlockReply(false);
  activeEditQuoteIdx = idx;
  renderQuoteBlocks();
  setTimeout(() => { const qta = document.getElementById('qQuoteTa_' + idx); if (qta) qta.focus(); }, 20);
}

// Новая функция удаления квот
function removeQuoteBlock(idx) {
  commitActiveBlockReply(false);
  pushQuoteHistory();
  const blk = replyQuoteBlocks[idx];
  if (blk && blk.reply && blk.reply.trim() && blk.type !== 'text') {
    // Сохраняем написанный пользователем ответ как самостоятельный блок текста
    replyQuoteBlocks[idx] = { type: 'text', text: '', reply: blk.reply.trim() };
  } else {
    replyQuoteBlocks.splice(idx, 1);
  }
  renderQuoteBlocks();
}

// Новая функция удаления квот блоками
function trimQuoteBlocks(idx, dir) {
  commitActiveBlockReply(false);
  pushQuoteHistory();
  // Оставляем текущий блок (i === idx) и все блоки с противоположной стороны
  const keepRange = (i) => (dir === 'up' ? i >= idx : i <= idx);
  const next = [];
  for (let i = 0; i < replyQuoteBlocks.length; i++) {
    const b = replyQuoteBlocks[i];
    if (keepRange(i)) {
      next.push(b);
    } else if (b.reply && b.reply.trim()) {
      // Написанные ответы пользователя не удаляем, превращаем в текстовые блоки
      next.push({ type: 'text', text: '', reply: b.reply.trim() });
    }
  }
  replyQuoteBlocks = next;
  renderQuoteBlocks();
  if (typeof showToast === 'function') {
    showToast(dir === 'up' ? 'Цитаты выше текущего блока удалены' : 'Цитаты ниже текущего блока удалены');
  }
}

function clearAllQuotesKeepReplies() {
  commitActiveBlockReply(false);
  pushQuoteHistory();
  replyQuoteBlocks = replyQuoteBlocks
    .filter(b => b.reply && b.reply.trim())
    .map(b => ({ type: 'text', text: '', reply: b.reply.trim() }));
  if (!replyQuoteBlocks.length) {
    const ta = document.getElementById('compText');
    if (ta) { ta.classList.remove('hidden'); ta.value = '...'; ta.focus(); ta.setSelectionRange(0, 3); }
  }
  renderQuoteBlocks();
}

// Функция меню удаления квот блоками
function showQuoteTrimMenu(idx) {
  document.getElementById('gwQuoteTrimModal')?.remove();
  const ov = Object.assign(document.createElement('div'), {
    id: 'gwQuoteTrimModal',
    style: 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,0.7);display:flex;align-items:center;justify-content:center;padding:16px;'
  });
  ov.innerHTML = `
    <div style="background:#1c253b;border:1px solid var(--border);border-radius:8px;padding:14px;max-width:300px;width:100%;display:flex;flex-direction:column;gap:8px;">
      <div style="color:var(--gold);font-weight:bold;text-align:center;margin-bottom:4px;">Удаление цитат</div>
      <button type="button" id="gwQtUp" style="padding:10px;text-align:left;">▲ Удалить до начала</button>
      <button type="button" id="gwQtDown" style="padding:10px;text-align:left;">▼ Удалить до конца</button>
      <button type="button" id="gwQtAll" style="padding:10px;text-align:left;color:var(--red);">✕ Удалить все цитаты</button>
      <button type="button" id="gwQtCancel" style="padding:8px;margin-top:4px;opacity:0.8;">Отмена</button>
    </div>`;

ov.onclick = e => { if (e.target === ov) ov.remove(); };
  document.body.appendChild(ov);
  ov.querySelector('#gwQtUp').onclick = () => { ov.remove(); trimQuoteBlocks(idx, 'up'); };
  ov.querySelector('#gwQtDown').onclick = () => { ov.remove(); trimQuoteBlocks(idx, 'down'); };
  ov.querySelector('#gwQtAll').onclick = () => { ov.remove(); clearAllQuotesKeepReplies(); };
  ov.querySelector('#gwQtCancel').onclick = () => ov.remove();
}

function renderQuoteBlocks() {
  const box = document.getElementById('quoteBlocksBox');
  if (!box) return;
  if (!replyQuoteBlocks.length) { box.classList.add('hidden'); box.innerHTML = ''; return; }
  box.classList.remove('hidden');
  box.innerHTML = replyQuoteBlocks.map((b, i) => {
    const isTextOnly = b.type === 'text';
    const cls = b.type === 'origin' ? 'q-block q-block-origin' : ('q-block ' + getQuoteDepthClass(b.text));
    const isEdR = (activeReplyBlockIdx === i), isEdQ = (activeEditQuoteIdx === i), saved = b.reply || '';

    let mainHtml = '';
    if (!isTextOnly) {
      mainHtml = isEdQ
        ? '<div class="q-quote-editor" id="qQuoteEd_' + i + '" onclick="event.stopPropagation()"><div class="q-reply-bar"><button type="button" onclick="commitActiveBlockReply(true)" style="padding:2px 8px;font-size:12px !important;">←<span class="hide-mob"> Готово</span></button><span style="color:#ff9aa8;">Правка цитаты</span></div><textarea id="qQuoteTa_' + i + '" class="q-quote-ta" rows="3">' + esc(b.text) + '</textarea></div>'
        : '<div class="' + cls + '" data-qidx="' + i + '" onclick="openBlockReply(' + i + ', event)" ondblclick="openEditQuote(' + i + ', event)" oncontextmenu="event.preventDefault();event.stopPropagation();showQuoteTrimMenu(' + i + ')">' +
            '<div style="flex:1;min-width:0;">' + esc(b.text) + '</div>' +
            '<div class="q-block-actions">' +
              '<button type="button" class="q-block-edit" onclick="event.stopPropagation();trimQuoteBlocks(' + i + ', \'up\')" title="Удалить отсюда до начала">▲</button>' +
              '<button type="button" class="q-block-edit" onclick="event.stopPropagation();trimQuoteBlocks(' + i + ', \'down\')" title="Удалить отсюда до конца">▼</button>' +
              '<button type="button" class="q-block-del" onclick="event.stopPropagation();removeQuoteBlock(' + i + ')" title="Удалить этот блок">✕</button>' +
            '</div>' +
          '</div>';
    }

    let sub = '';
    if (isEdR) {
      sub = '<div class="q-reply-editor" id="qReplyEd_' + i + '" onclick="event.stopPropagation()"><div class="q-reply-bar"><button type="button" onclick="commitActiveBlockReply(true)" style="padding:2px 8px;font-size:12px !important;">←<span class="hide-mob"> Готово</span></button><span class="hide-mob">Ctrl+Enter или Esc</span></div><textarea id="qReplyTa_' + i + '" class="q-reply-ta" rows="3">' + (saved ? esc(saved) : '...') + '</textarea></div>';
    } else if (saved || isTextOnly) {
      sub = '<div class="q-reply-saved" onclick="openBlockReply(' + i + ', event)" style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
        '<div style="flex:1;min-width:0;">' + esc(saved || '...') + '</div>' +
        (isTextOnly ? '<button type="button" class="q-block-del" onclick="event.stopPropagation();removeQuoteBlock(' + i + ')" title="Удалить ответ">✕</button>' : '') +
      '</div>';
    }
    return '<div class="q-item-wrap">' + mainHtml + sub + '</div>';
  }).join('');

  box.querySelectorAll('.q-block').forEach(el => {
    let sx = 0, sy = 0, lpTimer = null, longTriggered = false;
    el.addEventListener('touchstart', e => {
      if (e.touches.length !== 1) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; longTriggered = false;
      const idx = parseInt(el.getAttribute('data-qidx'), 10);
      lpTimer = setTimeout(() => {
        longTriggered = true;
        if (navigator.vibrate) navigator.vibrate(30);
        showQuoteTrimMenu(idx);
      }, 500);
    }, { passive: true });
    el.addEventListener('touchmove', e => {
      if (!sx || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
      if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
        if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; }
      }
      if (dx < -15 && Math.abs(dx) > Math.abs(dy)) {
        el.style.transform = 'translateX(' + Math.max(dx, -140) + 'px)';
        el.style.opacity = String(Math.max(0.25, 1 + dx / 180));
      }
    }, { passive: true });
    el.addEventListener('touchend', e => {
      if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; }
      if (longTriggered) { e.preventDefault(); e.stopImmediatePropagation(); longTriggered = false; return; }
      if (!sx || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = 0; sy = 0;
      if (dx < -60 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        const idx = parseInt(el.getAttribute('data-qidx'), 10);
        el.style.transform = 'translateX(-100%)'; el.style.opacity = '0';
        setTimeout(() => removeQuoteBlock(idx), 160);
      } else { el.style.transform = ''; el.style.opacity = '1'; }
    }, { passive: false });
  });

  const bindEditor = (taId, edId) => {
    const ta = document.getElementById(taId), ed = document.getElementById(edId);
    if (ta) { setupDotsPlaceholder(ta); ta.addEventListener('keydown', e => { if (e.key === 'Escape' || (e.ctrlKey && e.key === 'Enter')) { e.preventDefault(); commitActiveBlockReply(true); } }); }
    if (ed) {
      let esx = 0, esy = 0;
      ed.addEventListener('touchstart', e => { if (e.touches.length === 1) { esx = e.touches[0].clientX; esy = e.touches[0].clientY; } }, { passive: true });
      ed.addEventListener('touchend', e => {
        if (!esx || e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - esx, dy = e.changedTouches[0].clientY - esy; esx = 0; esy = 0;
        if (dx < -55 && Math.abs(dx) > Math.abs(dy) * 1.2) commitActiveBlockReply(true);
      }, { passive: true });
    }
  };
  if (activeReplyBlockIdx >= 0) bindEditor('qReplyTa_' + activeReplyBlockIdx, 'qReplyEd_' + activeReplyBlockIdx);
  if (activeEditQuoteIdx >= 0) bindEditor('qQuoteTa_' + activeEditQuoteIdx, 'qQuoteEd_' + activeEditQuoteIdx);
}
// конец Новой функции удаления квот

function toggleFromMenu(e) {
  if (e) e.stopPropagation();
  const menu = document.getElementById('compFromMenu');
  const toMenu = document.getElementById('compToMenu');
  if (toMenu) toMenu.classList.add('hidden');
  if (menu) menu.classList.toggle('hidden');
}

function toggleToMenu(e) {
  if (e) e.stopPropagation();
  const menu = document.getElementById('compToMenu');
  const fromMenu = document.getElementById('compFromMenu');
  if (fromMenu) fromMenu.classList.add('hidden');
  if (!menu) return;
  if (!menu.classList.contains('hidden')) {
    menu.classList.add('hidden');
    return;
  }
  const candidates = [];
  const addCand = (name, addr) => {
    const n = String(name || '').trim();
    if (!n) return;
    if (!candidates.some(x => x.name.toLowerCase() === n.toLowerCase() && x.addr === (addr || ''))) {
      candidates.push({ name: n, addr: addr || '' });
    }
  };
  if (composeMode !== 'netmail') addCand('All', '');
  if (replyMsgObj) {
    addCand(replyMsgObj.from_name, replyMsgObj.from_ftn_addr || replyMsgObj.from_address || '');
    if (replyMsgObj.to_name && replyMsgObj.to_name.toLowerCase() !== 'all') {
      addCand(replyMsgObj.to_name, replyMsgObj.to_address || '');
    }
  }
  const pool = composeMode === 'netmail' ? (netmailMsgs || []) : (currentMsgs || []);
  for (let i = pool.length - 1; i >= 0 && candidates.length < 15; i--) {
    const it = pool[i];
    if (!it) continue;
    addCand(it.from_name, it.from_ftn_addr || it.from_address || '');
    if (it.to_name && String(it.to_name).toLowerCase() !== 'all') {
      addCand(it.to_name, it.to_address || '');
    }
  }
  menu.innerHTML = candidates.map(c => {
    const safeN = c.name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const safeA = c.addr.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const label = c.addr ? (esc(c.name) + ' <span style="color:var(--muted);font-size:0.85em;">(' + esc(c.addr) + ')</span>') : esc(c.name);
    return '<button type="button" class="compose-from-item" onclick="selectToRecipient(\'' + safeN + '\', \'' + safeA + '\')">' + label + '</button>';
  }).join('') || '<div style="padding:6px 10px;color:var(--muted);">Список пуст</div>';
  menu.classList.remove('hidden');
}

function selectToRecipient(name, addr) {
  const toInp = document.getElementById('compToName');
  const addrInp = document.getElementById('compToAddr');
  const menu = document.getElementById('compToMenu');
  if (toInp) toInp.value = name;
  if (addr && addrInp && composeMode === 'netmail') addrInp.value = addr;
  if (menu) menu.classList.add('hidden');
}

document.addEventListener('click', () => {
  const fm = document.getElementById('compFromMenu');
  const tm = document.getElementById('compToMenu');
  if (fm) fm.classList.add('hidden');
  if (tm) tm.classList.add('hidden');
});

function selectFromName(val) {
  const inp = document.getElementById('compFromName');
  const btn = document.getElementById('compFromBtn');
  const menu = document.getElementById('compFromMenu');
  if (inp) inp.value = val;
  if (btn) btn.textContent = val + ' ▾';
  if (menu) {
    menu.querySelectorAll('.compose-from-item').forEach(el => {
      el.classList.toggle('active', el.getAttribute('data-val') === val);
    });
    menu.classList.add('hidden');
  }
}

function openComposer(mode, replyObj) {
// сбрасываем возврат если пишется новое письмо (не ответ)
if (!replyObj) window._gwReturnVirtArea = null;
//
  if (mode === 'echo' && !replyObj && (!currentArea || currentArea.is_virtual || currentArea.is_drafts || !Number.isFinite(Number(currentArea.id)))) {
    currentArea = null;
    mode = 'netmail';
  }
  composeMode = mode; replyMsgObj = replyObj || null; replyQuoteBlocks = []; replyQuoteHistory = []; activeReplyBlockIdx = -1; activeEditQuoteIdx = -1; activeDraftId = null; updateUndoQuoteBtn();
  hideAllViews(); document.getElementById('composeView').classList.remove('hidden');
  const isNet = mode === 'netmail';
  document.getElementById('composeNetmailFields').classList.toggle('hidden', !isNet);
  const fWrap = document.getElementById('composeFromWrap'), fMenu = document.getElementById('compFromMenu');
  const modList = (currentUser && currentUser.mod_areas) || [];
  const aName = (!isNet && currentArea) ? String(currentArea.name).toUpperCase() : '';
  const customMap = getEchoCustomNamesMap();
  const customNameHere = aName && customMap[aName] ? String(customMap[aName]).trim() : '';
  const isModHere = Boolean(aName && !(currentUser && currentUser.is_demo) && modList.includes(aName));
  const hasAltFrom = Boolean(isModHere || customNameHere);
  if (fWrap && fMenu) {
    fWrap.classList.toggle('hidden', !hasAltFrom);
    if (hasAltFrom) {
      const names = [];
      if (customNameHere) names.push(customNameHere);
      if (currentUser && currentUser.ftn_name && !names.includes(currentUser.ftn_name)) names.push(currentUser.ftn_name);
      if (isModHere) {
        names.push("Moderator " + aName, "CoModerator " + aName);
      }
      fMenu.innerHTML = names.map((n, idx) => '<button type="button" class="compose-from-item' + (idx === 0 ? ' active' : '') + '" data-val="' + esc(n) + '" onclick="selectFromName(\'' + esc(n).replace(/'/g, "\\'") + '\')">' + esc(n) + '</button>').join('');
      selectFromName(names[0]);
    } else {
      const inp = document.getElementById('compFromName');
      if (inp) inp.value = currentUser ? currentUser.ftn_name : '';
    }
  }
  document.getElementById('composeTitle').textContent = isNet ? 'Новое письмо (Netmail)' : ('Новое сообщение в ' + currentArea.name);
  const tpl = getMsgTemplate(), greetEl = document.getElementById('compGreetInput'), compTextEl = document.getElementById('compText');
  setupDotsPlaceholder(compTextEl);

  if (replyObj) {
    document.getElementById('compToName').value = replyObj.from_name || 'All';
    if (isNet) document.getElementById('compToAddr').value = replyObj.from_address || replyObj.from_ftn_addr || '';
    const subj = replyObj.subject || '';
    document.getElementById('compSubj').value = /^Re:/i.test(subj) ? subj : ('Re: ' + subj);
    if (greetEl) greetEl.value = renderTemplateStr(tpl.replyGreet, { data: formatRuDateLong(Date.now()), fdata: formatRuDateLong(replyObj.date), fecho: isNet ? 'Netmail' : (currentArea ? currentArea.name : ''), fwho: replyObj.from_name || 'All' }).trim();
    compTextEl.classList.add('hidden'); compTextEl.value = '';

    const initials = (replyObj.from_name || 'XX').split(/\s+/).map(w => w.charAt(0)).join('').slice(0, 2);
    const allLines = (replyObj.message || replyObj.text || '').split(/\r\n|\r|\n/).filter(l => l.charCodeAt(0) !== 1 && !l.startsWith('AREA:') && !l.startsWith('SEEN-BY:'));
    const bodyLines = [], footerLines = [];
    let inFooter = false;
    for (const l of allLines) {
      const tr = l.trim();
      if (!inFooter && (tr === '--' || tr.startsWith('-- ') || tr.startsWith('---') || tr.startsWith('* Origin:'))) inFooter = true;
      inFooter ? footerLines.push(l) : bodyLines.push(l);
    }
    const getPfx = s => { const m = String(s || '').match(/^\s*([A-Za-zА-Яа-я0-9]{0,5}>{1,})/); return m ? m[1].trim() : ''; };
    const stripPfx = s => String(s || '').replace(/^\s*[A-Za-zА-Яа-я0-9]{0,5}>{1,}\s*/, '').trim();
    let idx = 0;
    while (idx < bodyLines.length && !stripPfx(bodyLines[idx])) idx++;
    const firstGrp = [];
    if (idx < bodyLines.length) {
      const basePfx = getPfx(bodyLines[idx]);
      while (idx < bodyLines.length && getPfx(bodyLines[idx]) === basePfx) {
        const clean = stripPfx(bodyLines[idx]);
        if (!clean) {
          idx++;
          if (firstGrp.length > 0) {
            if (idx < bodyLines.length && getPfx(bodyLines[idx]) === basePfx && /(\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4}|\d{1,2}\s+[A-Za-zА-Яа-я]{3,10}\s+\d{2,4}|\d{1,2}:\d{2}|писал\(?а?\)?:|wrote:)/i.test(stripPfx(bodyLines[idx]))) {
              firstGrp.push(addQuoteLevel(bodyLines[idx], initials)); idx++;
              while (idx < bodyLines.length && getPfx(bodyLines[idx]) === basePfx && !stripPfx(bodyLines[idx])) idx++;
            }
            break;
          }
          continue;
        }
        const hasDt = /(\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4}|\d{1,2}\s+[A-Za-zА-Яа-я]{3,10}\s+\d{2,4}|\d{1,2}:\d{2}|писал\(?а?\)?:|wrote:)/i.test(clean);
        const isGr = /^(привет|здравствуй|добр(ый|ого|ое|ой)|hello|hi[,!\s]|all[,!\s])/i.test(clean);
        if (firstGrp.length < 3 && (hasDt || isGr)) { firstGrp.push(addQuoteLevel(bodyLines[idx], initials)); idx++; }
        else break;
      }
    }

// Группировка по абзацам и уровням вложенности квот:
    if (firstGrp.length) replyQuoteBlocks.push({ type: 'quote', text: firstGrp.join('\n'), reply: '' });

    let curSig = null, curPara = [];
    const flushPara = () => {
      if (curPara.length) {
        replyQuoteBlocks.push({ type: 'quote', text: curPara.join('\n'), reply: '' });
        curPara = [];
      }
      curSig = null;
    };

    for (; idx < bodyLines.length; idx++) {
      const rawLine = bodyLines[idx];
      const clean = stripPfx(rawLine);
      if (!clean) {
        flushPara();
        continue;
      }
      const sig = getPfx(rawLine); // Учитываем и автора, и глубину вложенности (>, >>, >>>)
      if (curSig !== null && sig !== curSig) {
        flushPara();
      }
      curSig = sig;
      curPara.push(addQuoteLevel(rawLine, initials));
    }
    flushPara();

    const cleanFooter = footerLines.filter(l => l.trim());


    if (cleanFooter.length) replyQuoteBlocks.push({ type: 'origin', text: cleanFooter.map(l => addQuoteLevel(l, initials)).join('\n'), reply: '' });
    renderQuoteBlocks();
  } else {
    renderQuoteBlocks();
    document.getElementById('compToName').value = isNet ? '' : 'All';
    document.getElementById('compToAddr').value = ''; document.getElementById('compSubj').value = '';
    if (greetEl) greetEl.value = renderTemplateStr(tpl.newGreet, { data: formatRuDateLong(Date.now()), fdata: '', fecho: isNet ? 'Netmail' : (currentArea ? currentArea.name : ''), fwho: 'All' }).trim();
    compTextEl.classList.remove('hidden'); compTextEl.value = '...';
    setTimeout(() => { compTextEl.focus(); compTextEl.setSelectionRange(0, 3); }, 30);
  }
}


function repeatNetmailCurrent() {
  const m = currentMsgs.at(currentMsgIdx);
  if (!m) return;
  const rawLines = String(m.message || m.text || '').split(/\r\n|\r|\n/);
  const cleanLines = [];
  for (const line of rawLines) {
    const tr = line.trim();
    if (line.charCodeAt(0) === 1) continue;
    if (/^@(INTL|FMPT|TOPT|MSGID|REPLY|CHRS|PID|TID|TZUTC|RealName|FLAGS|PATH|Via|Forwarded):?/i.test(tr)) continue;
    if (tr.startsWith('SEEN-BY:') || tr.startsWith('AREA:')) continue;
    // Останавливаемся на блоке подписи, таглайне, тирлайне или ориджине
    if (tr === '--' || line.startsWith('-- ')) break;
    if (tr === '---' || tr.startsWith('--- ')) break;
    if (tr.startsWith('... ')) break;
    if (tr.startsWith('* Origin:')) break;
    cleanLines.push(line);
  }
  while (cleanLines.length && !cleanLines[0].trim()) cleanLines.shift();
  while (cleanLines.length && !cleanLines[cleanLines.length - 1].trim()) cleanLines.pop();

  openComposer('netmail', null);
  document.getElementById('compToName').value = m.to_name || '';
  document.getElementById('compToAddr').value = m.to_address || extractMsgToAddr(m) || '';
  document.getElementById('compSubj').value = m.subject || '';
  const greetEl = document.getElementById('compGreetInput');
  if (greetEl) greetEl.value = '';
  const compTextEl = document.getElementById('compText');
  if (compTextEl) {
    compTextEl.classList.remove('hidden');
    compTextEl.value = cleanLines.join('\n');
    setTimeout(() => compTextEl.focus(), 30);
  }
}

async function replyCurrent() {
  const m = currentMsgs.at(currentMsgIdx);
  if (!m) return;
// запоминаем виртуальную папку до перехода в редактор
window._gwReturnVirtArea = (currentArea && currentArea.is_virtual) ? Object.assign({}, currentArea) : null;
//
  let targetArea = currentArea;
  if (targetArea && targetArea.is_virtual) {
    if (m._src === 'netmail' || m.mode === 'netmail') {
      openComposer('netmail', m);
      return;
    }
    if (!areas.length) {
      try { areas = JSON.parse(localStorage.getItem('gw_areas_cache_' + (currentUser ? currentUser.id : 0)) || '[]'); } catch (e) {}
      if (!areas.length) { try { areas = await idbGetAll('areas'); } catch (e) {} }
    }
    let areaNameHint = m.area_name || '';
    if (!areaNameHint) {
      const am = String(m.message || m.text || '').match(/^AREA:\s*([^\r\n]+)/im);
      if (am) areaNameHint = am[1].trim();
    }
    const found = areas.find(a =>
      (m.echoarea_id && Number(a.id) === Number(m.echoarea_id)) ||
      (areaNameHint && String(a.name).toUpperCase() === String(areaNameHint).toUpperCase())
    );
    targetArea = found || {
      id: Number(m.echoarea_id || 0),
      name: areaNameHint || 'ECHO',
      can_write: true
    };
  }
  if (targetArea && targetArea.can_write === false) {
    showToast('Эха ' + targetArea.name + ' только для чтения [RO] — ответ переключён в Netmail');
    openComposer('netmail', m);
    return;
  }
  if (targetArea) currentArea = targetArea;
  openComposer(targetArea ? 'echo' : 'netmail', m);
}

async function cancelCompose() {
  commitActiveBlockReply(false);
  const hadContent = hasComposeContent();
  await saveCurrentDraft(true);
  document.getElementById('composeView').classList.add('hidden');
  activeDraftId = null;
  if (hadContent) showToast('Сохранено в черновики');

// возвращаемся в виртуальную папку "МНЕ" после закрытия редактора / нажатия "отмена"
  const retVirt = window._gwReturnVirtArea;
  window._gwReturnVirtArea = null;
  if (retVirt && retVirt.id === 'crosspost') {
    await openCrosspostArea(retVirt.cp_id);
  } else if (retVirt && retVirt.id === 'sent') {
    await openSentArea();
  } else if (retVirt && retVirt.id === 'starred') {
    await openStarredArea();
  } else if (currentArea && currentArea.is_drafts) {
    await openDraftsArea();
  } else if (currentMsgIdx >= 0 && currentMsgs && currentMsgs[currentMsgIdx]) {
    await openMessage(currentMsgIdx, currentArea ? 'echo' : 'netmail');
  } else if (currentArea && currentArea.id) {
    await openArea(currentArea.id);
  } else if (composeMode === 'netmail') {
    await switchTab('netmail');
  } else {
    await switchTab('areas');
  }
}
//

async function submitMessage() {
  const payload = {
    mode: composeMode,
    area_id: currentArea ? currentArea.id : null,
    area_name: currentArea ? currentArea.name : 'NETMAIL',
    from_name: (!document.getElementById('composeFromWrap').classList.contains('hidden') ? document.getElementById('compFromName').value : currentUser.ftn_name),
    to_name: document.getElementById('compToName').value.trim() || 'All',
    to_address: document.getElementById('compToAddr').value.trim(),
    subject: document.getElementById('compSubj').value.trim() || '(no subject)',
    text: (() => {
      commitActiveBlockReply(false);
      const tpl = getMsgTemplate();
      const greetVal = (document.getElementById('compGreetInput') ? document.getElementById('compGreetInput').value : '').trim();
      const parts = [];
      if (greetVal) parts.push(greetVal);
      if (replyQuoteBlocks.length) {
        const chunks = [];

// Новый цикл сборки текста при отправке
        for (const b of replyQuoteBlocks) {
          if (b.text && b.text.trim()) chunks.push(b.text);
          if (b.reply && b.reply.trim()) { chunks.push(''); chunks.push(b.reply.trim()); chunks.push(''); }
        }

        while (chunks.length && chunks[0] === '') chunks.shift();
        while (chunks.length && chunks[chunks.length - 1] === '') chunks.pop();
        if (chunks.length) parts.push(chunks.join('\n'));
      } else {
        const rawUser = document.getElementById('compText').value.replace(/^\.\.\.$/, '').trim();
        if (rawUser) parts.push(rawUser);
      }
      const signText = renderTemplateStr(tpl.sign, { data: formatRuDateLong(Date.now()), fdata: replyMsgObj ? formatRuDateLong(replyMsgObj.date) : '', fecho: currentArea ? currentArea.name : 'Netmail', fwho: replyMsgObj ? (replyMsgObj.from_name || '') : '' }).trim();
      if (signText) parts.push('--\n' + signText);
      return parts.join('\n\n');
    })(),
    tearline: 'FidoCat 2.0/jNode',
    origin: (currentUser && currentUser.origin) || '',
    reply_msgid: replyMsgObj ? (replyMsgObj.msgid || '') : ''
  };
  if (!payload.text) return showToast('Введите текст сообщения', true);

  const postAddr = currentUser.post_ftn_address || currentUser.ftn_address;
  const mkLoc = msgid => ({
    local_id: 'loc_' + Date.now(), id: Date.now(), echoarea_id: payload.area_id,
    from_name: payload.from_name || currentUser.ftn_name, to_name: payload.to_name, from_ftn_addr: postAddr,
    date: Date.now(), subject: payload.subject, message: payload.text,
    msgid: msgid || '', is_pending: true
  });
  if (!appIsOnline) {
    await idbAddOutbox(payload); await idbDeleteDraft(activeDraftId); activeDraftId = null;
    if (payload.mode === 'echo') await idbSavePending(mkLoc(''));
    await updateOutboxBadge();
    return payload.mode === 'echo' ? openArea(payload.area_id) : cancelCompose();
  }
  try {
    if (payload.mode === 'echo') {
      const r = await api('/api/areas/' + payload.area_id + '/messages', { method: 'POST', body: JSON.stringify(payload) });
      await idbSavePending(mkLoc(r.msgid));
      startPendingTossWatcher();
      setTimeout(checkPendingTossingStatus, 1500);
      setTimeout(checkPendingTossingStatus, 3500);
      setTimeout(checkPendingTossingStatus, 7000);
      saveSentMessageLocal({ mode: 'echo', area_id: payload.area_id, area_name: payload.area_name, from_name: payload.from_name || (currentUser ? currentUser.ftn_name : ''), to_name: payload.to_name, to_address: '', from_ftn_addr: currentUser ? (currentUser.post_ftn_address || currentUser.ftn_address) : '', subject: payload.subject, message: payload.text, msgid: r.msgid || '' });

// возвращаемся в вирт.эху "МНЕ" после отправки ответа
      await idbDeleteDraft(activeDraftId); activeDraftId = null;
      const retVirt = window._gwReturnVirtArea;
      window._gwReturnVirtArea = null;
      if (retVirt && retVirt.id === 'crosspost') openCrosspostArea(retVirt.cp_id);
      else if (retVirt && retVirt.id === 'sent') openSentArea();
      else if (retVirt && retVirt.id === 'starred') openStarredArea();
      else openArea(payload.area_id);
    } else {
      const nmRes = await api('/api/netmail', { method: 'POST', body: JSON.stringify(payload) });
      saveSentMessageLocal({
        mode: 'netmail', area_id: 0, area_name: 'NETMAIL',
        from_name: payload.from_name || (currentUser ? currentUser.ftn_name : ''),
        to_name: payload.to_name, to_address: payload.to_address,
        from_ftn_addr: currentUser ? (currentUser.post_ftn_address || currentUser.ftn_address) : '',
        subject: payload.subject, message: payload.text,
        msgid: (nmRes && nmRes.msgid) || ''
      });
      setTimeout(() => { if (typeof loadNetmail === 'function' && appIsOnline) loadNetmail().then(() => renderAreas()).catch(() => {}); }, 1500);
      setTimeout(() => { if (typeof loadNetmail === 'function' && appIsOnline) loadNetmail().then(() => renderAreas()).catch(() => {}); }, 3500);
      await idbDeleteDraft(activeDraftId); activeDraftId = null;
      const retVirtNm = window._gwReturnVirtArea;
      window._gwReturnVirtArea = null;
      if (retVirtNm && retVirtNm.id === 'crosspost') openCrosspostArea(retVirtNm.cp_id);
      else if (retVirtNm && retVirtNm.id === 'starred') openStarredArea();
      else switchTab('netmail');
    }
//

  } catch (e) {
    if (appIsOnline) return showToast(e.message, true);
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

// Индикатор онлайн/офлайн в шапке и число сообщений офлайн/всего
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
//      btn.innerHTML = 'Офлайн <span style="color:var(--cyan);font-weight:bold;">' + areaMsgs.length + '/' + total + '</span>';
btn.innerHTML = 'Офлайн <span class="gw-cache-cur" style="color:var(--cyan);font-weight:bold;">' + areaMsgs.length + '</span><span class="gw-cache-sep" style="color:var(--cyan);font-weight:bold;">/</span><span class="gw-cache-tot" style="color:var(--cyan);font-weight:bold;">' + total + '</span>'; //25.12 делим числа офлайн/онлайн на два блока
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
     if (!appIsOnline) break;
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
  if (!appIsOnline) return showToast('Нет подключения к сети', true);
  const btn = document.getElementById('btnSyncOffline');
  const prevHtml = btn ? btn.innerHTML : 'Офлайн';
  if (btn) btn.innerHTML = 'Кэш <span style="color:var(--cyan);font-weight:bold;">...</span>';
  try {
    const freshSyncAreas = await api('/api/areas');
    areas = freshSyncAreas.map(a => Object.assign({}, a, { can_write: a.can_write !== false }));
    try { localStorage.setItem('gw_areas_cache_' + (currentUser ? currentUser.id : 0), JSON.stringify(areas)); } catch (e) {}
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
  const readSet = getReadNetmailSet();
  const myAddrs = [currentUser.ftn_address, currentUser.post_ftn_address, currentUser.is_admin ? "2:50/701" : "", currentUser.is_admin ? "2:50/701.0" : ""].filter(Boolean);
  const cnt = (list || netmailMsgs || []).filter(m => myAddrs.includes(m.to_address) && !myAddrs.includes(m.from_address) && !readSet.has(Number(m.id))).length;
  el.textContent = cnt;
}

//
function syncNetmailReadToServer(arr) {
  window._gwLastNmSyncTs = Date.now();
  if (token && currentUser && appIsOnline) {
    api('/api/netmail/read', {
      method: 'POST',
      body: JSON.stringify({ read_ids: arr })
    }).catch(() => {});
  }
}
//
function markNetmailRead(id) {
  if (window._gwSkipAutoReadNmId === Number(id)) {
    window._gwSkipAutoReadNmId = null;
    return;
  }
if (window.gwForcedUnreadHold) window.gwForcedUnreadHold.delete("nm:" + Number(id));
  const s = getReadNetmailSet(); s.add(Number(id));
  const arr = [...s].slice(-500);
  localStorage.setItem("gw_read_nm_" + (currentUser ? currentUser.id : 0), JSON.stringify(arr));
  updateNetmailBadge();
  syncNetmailReadToServer(arr);
}
//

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
  const arr = [...s].slice(-500);
  localStorage.setItem("gw_read_nm_" + (currentUser ? currentUser.id : 0), JSON.stringify(arr));
  updateNetmailBadge(); renderNetmail();
  syncNetmailReadToServer(arr);
}
//
async function markCurrentUnread(e) {
  if (e && e.stopPropagation) e.stopPropagation();
  const m = (Array.isArray(currentMsgs) && typeof currentMsgIdx === 'number') ? currentMsgs[currentMsgIdx] : null;
  if (!m) return;
  const uid = currentUser ? currentUser.id : 0;
  const isNm = !currentArea || m.mode === 'netmail' || String(m.area_name || '').toUpperCase() === 'NETMAIL';

  if (isNm) {

    const numId = Number(m.id);
      if (!window.gwForcedUnreadHold) window.gwForcedUnreadHold = new Set();
      window.gwForcedUnreadHold.add("nm:" + numId);
      setTimeout(() => { window.gwForcedUnreadHold.delete("nm:" + numId); }, 10000);

    const s = getReadNetmailSet();
    s.delete(Number(m.id));
    const arr = [...s].slice(-500);
    localStorage.setItem("gw_read_nm_" + uid, JSON.stringify(arr));
    updateNetmailBadge();
    renderNetmail();
    renderAreas();
    syncNetmailReadToServer(arr);

  } else {
    window.toggleMsgUnreadState(m, true);
  }

  showToast('Сообщение отмечено как новое');

  const isSplit = document.body.classList.contains('split-v') || document.body.classList.contains('split-h');
  if (!isSplit) backFromRead();
}
//

function isIncomingNetmail(m) {
  if (!m || !currentUser) return false;
  const norm = a => String(a || '').trim().toLowerCase().replace(/@.*$/, '').replace(/\.0$/, '');
  const toAddr = norm(m.to_address || '');
  const allMine = typeof getAllMyFtnAddrs === 'function' ? getAllMyFtnAddrs() : [currentUser.ftn_address, currentUser.post_ftn_address].map(norm).filter(Boolean);
  const rawPrimary = [...allMine];
  if (currentUser.is_admin) {
    rawPrimary.forEach(a => { const base = String(a).replace(/\.\d+$/, ''); if (base && !rawPrimary.includes(base)) rawPrimary.push(base); });
  }
  return Boolean(toAddr && rawPrimary.includes(toAddr));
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
    const nmKind = getOwnMessageKind(m);
    const nmRowStyle = nmKind === 'self'
      ? (indent ? 'padding-left:24px;border-left:3px solid #3cb371;background:rgba(46,139,87,0.18);' : 'border-left:3px solid #3cb371;background:rgba(46,139,87,0.16);')
      : nmKind === 'robot'
        ? (indent ? 'padding-left:24px;border-left:3px solid #236b43;background:rgba(22,74,48,0.26);' : 'border-left:3px solid #236b43;background:rgba(22,74,48,0.24);')
        : (indent ? 'padding-left:24px;border-left:2px solid var(--border);background:rgba(255,255,255,0.015);' : '');
    const nmAuthorHtml = nmKind === 'self'
      ? '<span style="color:var(--green, #4caf50);">' + esc(m.from_name) + '</span>'
      : nmKind === 'robot'
        ? '<span style="color:#388e5a;">' + esc(m.from_name) + '</span>'
        : esc(m.from_name);
    return '<div class="msg-row ' + (unread ? 'msg-unread' : '') + '" style="' + nmRowStyle + '" onclick="' + click + '">' +
      '<div style="display:flex;align-items:center;overflow:hidden;text-overflow:ellipsis;flex:1;">' + cb +
        '<div style="overflow:hidden;text-overflow:ellipsis;"><div class="msg-subj">' + (unread ? '● ' : '') + dirTag + esc(m.subject || '(без темы)') + getMsgStarsBadge(m) + getMsgStarsBadge(m) + '</div><div class="area-desc">' + nmAuthorHtml + ' (' + esc(m.from_address) + ') → ' + esc(m.to_name) + ' (' + esc(m.to_address || '') + ')</div></div>' +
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
      const nmMeta = getThreadOwnMeta(sorted);
      return '<div style="border-bottom:1px solid var(--border);"><div class="msg-row ' + (unreadCnt ? 'msg-unread' : '') + '" onclick="toggleNmThread(\'' + safeKey + '\')" style="' + nmMeta.rowStyle + '">' +
        '<div style="display:flex;align-items:center;overflow:hidden;text-overflow:ellipsis;flex:1;">' + grpCb +
          '<div style="overflow:hidden;text-overflow:ellipsis;"><div class="msg-subj"><span style="color:var(--cyan);font-family:monospace;margin-right:6px;">' + (isOpen ? '▼' : '▶') + '</span>' + (unreadCnt ? '● ' : '') + esc(sorted[0].m.subject || '(без темы)') + ' <span class="badge ' + (unreadCnt ? '' : 'zero') + '">' + (unreadCnt ? (unreadCnt + ' / ') : '') + sorted.length + '</span></div>' +
          '<div class="area-desc">' + nmMeta.fmtAuthor(lastMsg) + ' ↔ ' + esc(lastMsg.to_name) + '</div></div>' +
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

// Новая функция загрузки нетмейла
async function loadNetmail() {
  const lsKey = 'gw_nm_cache_' + (currentUser ? currentUser.id : 0);
  let hasCached = Array.isArray(netmailMsgs) && netmailMsgs.length > 0;

  // 1. Если в памяти пусто — мгновенно читаем из localStorage
  if (!hasCached) {
    try {
      const lsCached = JSON.parse(localStorage.getItem(lsKey) || '[]');
      if (Array.isArray(lsCached) && lsCached.length) {
        netmailMsgs = lsCached;
        hasCached = true;
      }
    } catch (e) {}
  }

  // Сразу отрисовываем кэш из памяти / localStorage, если он есть
  if (hasCached) {
    updateNetmailBadge(netmailMsgs);
    if (typeof renderNetmail === 'function') renderNetmail();
    autoOpenLastReadInSplit('netmail');
  } else {
    const box = document.getElementById('netmailList');
    if (box) box.innerHTML = '<div style="padding:12px;color:var(--muted);">Загрузка писем...</div>';
  }

  // 2. Фоновое чтение из IndexedDB (если кэша ещё не было) и догрузка с сервера
  setTimeout(async () => {
    if (!hasCached) {
      try {
        const idbCached = await idbGetAll('netmail');
        if (Array.isArray(idbCached) && idbCached.length) {
          netmailMsgs = idbCached;
          hasCached = true;
          updateNetmailBadge(netmailMsgs);
          if (!document.getElementById('netmailView').classList.contains('hidden')) {
            if (typeof renderNetmail === 'function') renderNetmail();
            autoOpenLastReadInSplit('netmail');
          }
        }
      } catch (e) {}
    }

    try {
      const fresh = await api('/api/netmail');
      if (!Array.isArray(fresh)) return;
      const prevSig = (netmailMsgs || []).map(m => String(m.id)).join(',');
      const nextSig = fresh.map(m => String(m.id)).join(',');

      netmailMsgs = fresh;
      try { localStorage.setItem(lsKey, JSON.stringify(netmailMsgs.slice(0, 300))); } catch (e) {}
      try { await idbPutAll('netmail', netmailMsgs); } catch (e) {}

      updateNetmailBadge(netmailMsgs);
      if (!hasCached || prevSig !== nextSig) {
        if (!document.getElementById('netmailView').classList.contains('hidden')) {
          if (typeof renderNetmail === 'function') renderNetmail();
          autoOpenLastReadInSplit('netmail');
        }
        if (!document.getElementById('areasView').classList.contains('hidden')) {
          renderAreas();
        }
      }
    } catch (e) {
      if (!hasCached && !document.getElementById('netmailView').classList.contains('hidden')) {
        const box = document.getElementById('netmailList');
        if (box) box.innerHTML = '<div style="padding:12px;color:var(--red);">Ошибка загрузки Netmail: ' + esc(e.message) + '</div>';
      }
    }
  }, 20);
}
//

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
  } catch (e) { cb.checked = !cb.checked; showToast(e.message, true); }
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
  } catch (e) { cbEl.checked = !wantSub; showToast(e.message, true); }
  finally { cbEl.disabled = false; }
}

async function sendAreafix() {
  const link = afLinks.at(parseInt(document.getElementById('afLinkSelect').value || '0', 10));
  if (!link) return;
  try {
    await api('/api/areafix/send', { method: 'POST', body: JSON.stringify({ to_address: link.ftn_address, robot: document.getElementById('afRobot').value, password: document.getElementById('afPassword').value, commands: document.getElementById('afCommands').value }) });
    showToast('Запрос AreaFix отправлен');
  } catch (e) { showToast(e.message, true); }
}

let adminAllAreas = [];
let expandedUserIds = new Set();

function toggleUserCard(id) {
  id = Number(id);
  expandedUserIds.has(id) ? expandedUserIds.delete(id) : expandedUserIds.add(id);
  const body = document.getElementById('userBody_' + id);
  const arrow = document.getElementById('userArrow_' + id);
  if (body) body.classList.toggle('hidden', !expandedUserIds.has(id));
  if (arrow) arrow.textContent = expandedUserIds.has(id) ? '▼' : '▶';
}

async function loadUsers() {
  try {
    const curBrand = localStorage.getItem('gw_active_brand') || 'FidoCat';
    const brandBarHtml =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px;margin-bottom:8px;background:rgba(255,255,255,0.03);border:1px solid var(--border);border-radius:4px;">' +
        '<span style="color:var(--cyan);">Бренд в шапке сайта:</span>' +
        '<div style="display:flex;gap:6px;">' +
          '<button type="button" class="' + (curBrand === 'FidoCat' ? 'active' : '') + '" onclick="switchSystemBrand(\'FidoCat\')" style="margin:0;padding:4px 10px;">FidoCat</button>' +
          '<button type="button" class="' + (curBrand === 'GoldWeb' ? 'active' : '') + '" onclick="switchSystemBrand(\'GoldWeb\')" style="margin:0;padding:4px 10px;">GoldWeb</button>' +
        '</div>' +
      '</div>';

    const users = await api('/api/users');
    if (!adminAllAreas.length) { try { adminAllAreas = await api('/api/areas'); } catch (e) { adminAllAreas = areas || []; } }
    const adminCount = users.filter(x => x.is_admin).length;

    document.getElementById('usersList').innerHTML = brandBarHtml + users.map(u => {
      const isOpen = expandedUserIds.has(Number(u.id));
      const canDemoteAdmin = !u.is_admin || (adminCount > 1 && currentUser && Number(u.id) !== Number(currentUser.id));
      const roSet = new Set((u.ro_areas || ['701.LOCAL']).map(x => String(x).toUpperCase()));
      const boxes = adminAllAreas.map(ar => {
        const up = String(ar.name).toUpperCase();
        return '<label style="display:inline-flex;align-items:center;gap:4px;margin:2px 8px 2px 0;font-size:0.85em;cursor:pointer;">' +
          '<input type="checkbox" class="ro_cb_' + u.id + '" value="' + esc(up) + '" ' + (roSet.has(up) ? 'checked' : '') + ' style="width:auto;margin:0;" />' + esc(up) + '</label>';
      }).join('');

      const adminBtnHtml = canDemoteAdmin
        ? '<button onclick="toggleUserAdmin(' + u.id + ', ' + (!u.is_admin) + ')">' + (u.is_admin ? 'Снять Admin' : 'Admin') + '</button>'
        : '';

      return '<div style="border-bottom:1px solid var(--border);">' +
        '<div onclick="toggleUserCard(' + u.id + ')" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 8px;cursor:pointer;background:rgba(255,255,255,0.02);">' +
          '<div style="overflow:hidden;text-overflow:ellipsis;">' +
            '<span id="userArrow_' + u.id + '" style="color:var(--cyan);font-family:monospace;margin-right:6px;">' + (isOpen ? '▼' : '▶') + '</span>' +
            '<b>' + esc(u.username) + '</b> — ' + esc(u.ftn_name) + ' <span style="color:var(--cyan);">(' + esc(u.ftn_address) + ')</span> ' +
            (u.is_admin ? '<span style="color:var(--red);font-weight:bold;">[ADMIN]</span>' : '') +
            (u.is_demo ? ' <span style="background:var(--red);color:#fff;padding:1px 5px;font-size:0.8em;">[DEMO]</span>' : '') +
          '</div>' +
        '</div>' +
        '<div id="userBody_' + u.id + '" class="' + (isOpen ? '' : 'hidden') + '" style="padding:8px 10px 12px 10px;background:rgba(0,0,0,0.18);">' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">' +
            '<button onclick="toggleUserWebMode(\'' + esc(u.post_ftn_address || u.ftn_address) + '\', ' + (!u.nooutbound) + ')">' + (u.nooutbound ? 'Режим: Web (nooutbound)' : 'Режим: FTN-пакеты') + '</button>' +
            adminBtnHtml +
          '</div>' +
          '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px;">' +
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
  } catch (e) { showToast(e.message, true); }
}

async function saveUserPostAddr(id) { try { await api('/api/users/' + id + '/postaddr', { method: 'POST', body: JSON.stringify({ post_ftn_address: document.getElementById('paddr_' + id).value.trim() }) }); alert('Пост-адрес сохранён! Перезайдите в аккаунт.'); loadUsers(); } catch (e) { showToast(e.message, true); } }
async function toggleUserAdmin(id, a) { try { await api('/api/users/' + id + '/admin', { method: 'POST', body: JSON.stringify({ is_admin: a }) }); loadUsers(); } catch (e) { showToast(e.message, true); } }
async function saveUserLinkOpts(id) { try { await api('/api/users/' + id + '/linkopts', { method: 'POST', body: JSON.stringify({ level: document.getElementById('lvl_' + id).value, groups: document.getElementById('grp_' + id).value }) }); alert('Сохранено!'); loadUsers(); } catch (e) { showToast(e.message, true); } }
async function toggleUserWebMode(addr, st) { try { await api('/api/webmode', { method: 'POST', body: JSON.stringify({ ftn_address: addr, nooutbound: st }) }); loadUsers(); } catch (e) { showToast(e.message, true); } }
async function loadAudit() { try { const d = await api('/api/audit'); document.getElementById('auditLogBox').textContent = (d.lines && d.lines.length) ? d.lines.join('\n') : 'Журнал пуст.'; } catch (e) {} }
async function createUser() { try { await api('/api/users', { method: 'POST', body: JSON.stringify({ username: document.getElementById('uLogin').value, password: document.getElementById('uPass').value, ftn_address: document.getElementById('uAddr').value, ftn_name: document.getElementById('uName').value, origin: document.getElementById('uOrigin').value, level: document.getElementById('uLevel').value, groups: document.getElementById('uGroups').value, nooutbound: document.getElementById('uNoOutbound').checked, is_admin: document.getElementById('uIsAdmin').checked }) }); alert('Аккаунт создан!'); loadUsers(); } catch (e) { showToast(e.message, true); } }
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
  } else if (["netmailView", "aboutView", "helpView", "profileView", "areafixView", "outboxView", "usersView"].some(id => { const el = document.getElementById(id); return el && !el.classList.contains("hidden"); })) { if (e.key === 'Escape') { e.preventDefault(); switchTab('areas'); } }
  else if (!document.getElementById('areaMsgsView').classList.contains('hidden')) {
    if (e.key === 'Insert' || e.code === 'KeyW') { e.preventDefault(); openComposer('echo'); }
    else if (e.key === 'Escape') { e.preventDefault(); switchTab('areas'); }
  }
});

(async function() { applyFontSettings(); syncSettingsMenuState(); await openIdb(); if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').then(r => r.update()).catch(() => {}); await probeNetworkStatus(); if (token && currentUser) { enterApp(); startPendingTossWatcher(); setTimeout(checkPendingTossingStatus, 3000); } })();

(function(){
  const bg = getComputedStyle(document.body).backgroundColor;
  if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
    const st = document.createElement("style");
    st.textContent = "#readView > div:first-child, #areaMsgsView > div:first-child { background-color: " + bg + " !important; box-shadow: 0 -12px 0 " + bg + "; }";
    document.head.appendChild(st);
  }
})(); // gwStickyBg

(function initZonedSwipesAndBackNav() {
  if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
    return;
  }

  let sx = 0, sy = 0, startTarget = null;
  const EDGE_PX = 16;


  let allowExitOnce = false;

  const ensureBackGuard = () => {
    try {
      if (document.getElementById("gwExitConfirmModal")) return;
      if (navigator.userActivation && !navigator.userActivation.isActive) return;
      allowExitOnce = false;
      if (!history.state || !history.state.gwNav) {
        history.pushState({ gwNav: true }, "");
      }
    } catch (e) {}
  };

  const showExitConfirmModal = () => {
    if (document.getElementById("gwExitConfirmModal")) return;
    const ov = Object.assign(document.createElement("div"), {
      id: "gwExitConfirmModal",
      style: "position:fixed;inset:0;z-index:200000;background:rgba(0,0,0,0.78);display:flex;align-items:center;justify-content:center;padding:16px;"
    });
    ov.innerHTML =
      '<div style="background:#242836;border:1px solid #4c5675;border-radius:8px;padding:18px 16px;max-width:310px;width:100%;text-align:center;">' +
        '<div style="color:#fff;font-weight:bold;margin-bottom:16px;">Выйти из программы?</div>' +
        '<div style="display:flex;gap:12px;">' +
          '<button type="button" id="gwExitYes" style="flex:1;padding:10px 0;background:#8f2424 !important;border-color:#ff6b6b !important;color:#fff !important;font-weight:bold;">Да</button>' +
          '<button type="button" id="gwExitNo" style="flex:1;padding:10px 0;background:#2f3547 !important;border-color:#596487 !important;color:#fff !important;">Нет</button>' +
        '</div>' +
      '</div>';

    const onStay = () => {
      ov.remove();
      allowExitOnce = false;
      ensureBackGuard();
    };

    ov.onclick = e => { if (e.target === ov) onStay(); };
    document.body.appendChild(ov);
    ov.querySelector("#gwExitNo").onclick = onStay;
    ov.querySelector("#gwExitYes").onclick = () => {
      ov.remove();
      allowExitOnce = true;
      history.back();
      try { window.close(); } catch (e) {}
    };
  };

  document.addEventListener("pointerdown", ensureBackGuard, { passive: true, capture: true });
  document.addEventListener("click", ensureBackGuard, { passive: true, capture: true });


  window.addEventListener("popstate", () => {
    hasGuardEntry = false;
    if (allowExitOnce) return;

    const isVis = id => { const el = document.getElementById(id); return Boolean(el && !el.classList.contains("hidden")); };
    const isSplit = document.body.classList.contains("split-v") || document.body.classList.contains("split-h");

    // 1. Из редактора -> назад в письмо / список
    if (isVis("composeView") && typeof cancelCompose === "function") {
      cancelCompose();
      return;
    }
    // 2. Из чтения письма (в полной раскладке) -> назад в список сообщений эхи
    if (isVis("readView") && !isSplit && typeof backFromRead === "function") {
      backFromRead();
      return;
    }
    // 3. Из списка сообщений эхи / Нетмейла / сплит-режима / служебных разделов -> назад в "Все эхи"
    if (isVis("areaMsgsView") || isVis("netmailView") || ["aboutView", "helpView", "faqView", "profileView", "areafixView", "outboxView", "usersView", "searchView", "scoringView", "todoView", "customPageView", "pagesAdminView"].some(isVis)) {
      if (typeof switchTab === "function") switchTab("areas");
      return;
    }

    // 4. Уже на главном экране "Все эхи" -> окно подтверждения выхода
    showExitConfirmModal();
  });

  document.addEventListener("touchstart", e => {
    if (e.target?.closest?.("#quoteBlocksBox, header, #settingsMenu, #layoutSubmenu, #aboutSubmenu, #SetMainSubmenu")) {
      sx = 0;
      return;
    }
    if (e.touches.length === 1) {
      const x = e.touches[0].clientX;
      if (x <= EDGE_PX || x >= (window.innerWidth - EDGE_PX)) {
        sx = 0;
        return;
      }
      sx = x;
      sy = e.touches[0].clientY;
      startTarget = e.target;
    }
  }, { passive: true });

  document.addEventListener("touchend", e => {
    if (!sx || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    const target = startTarget;
    sx = 0; sy = 0; startTarget = null;

    if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.4) return;

    const readEl = document.getElementById("readView");
    if (readEl && !readEl.classList.contains("hidden")) {
      if (target?.closest?.(".msg-header")) {
        if (dx > 0) navMsg(1);
        else navMsg(-1);
      } else if (target?.closest?.(".msg-body") && dx < 0) {
        backFromRead();
      }
      return;
    }

    if (!document.getElementById("areaMsgsView")?.classList.contains("hidden") && dx < 0) {
      switchTab("areas");
    } else if (!document.getElementById("composeView")?.classList.contains("hidden") && dx < 0) {
      cancelCompose();
    } else if (dx < 0 && ["aboutView", "helpView", "faqView", "profileView", "netmailView", "areafixView", "outboxView", "usersView", "searchView", "scoringView", "todoView", "customPageView", "pagesAdminView"].some(id => { const el = document.getElementById(id); return el && !el.classList.contains("hidden"); })) {
      switchTab("areas");
    }
  }, { passive: true });
})();


let profSelectedMods = new Set();
let profCustomNames = {};


async function openProfile() {
  ['profMainBody', 'profTplBody', 'profCrossBody', 'profModBox', 'profCustomNamesBox'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.classList.add('hidden'); el.style.display = 'none'; }
  });
  ['profMainArrow', 'profTplArrow', 'profCrossArrow', 'profModArrow', 'profCustomNamesArrow'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '▶';
  });
  if (appIsOnline) {
    try {
      const me = await api("/api/me");
      if (me && me.user) {
        currentUser = me.user;
        localStorage.setItem("gw_user", JSON.stringify(currentUser));
        applyServerProfileSettings(currentUser);
      }
    } catch (e) {}
  }
  if (!areas.length && appIsOnline) { try { areas = await api("/api/areas"); } catch (e) {} }
  if (!areas.length) {
    try { areas = JSON.parse(localStorage.getItem('gw_areas_cache_' + (currentUser ? currentUser.id : 0)) || '[]'); } catch (e) {}
  }

  const isDemo = Boolean(currentUser && currentUser.is_demo);

  const nameInp = document.getElementById("profName");
  const origInp = document.getElementById("profOrigin");
  if (nameInp) {
    nameInp.value = currentUser.ftn_name || "";
    nameInp.disabled = isDemo;
  }
  if (origInp) {
    origInp.value = currentUser.origin || "";
    origInp.disabled = isDemo;
  }

  if (document.getElementById("profAliases")) document.getElementById("profAliases").value = getUserAliases().join(", ");
  const tpl = getMsgTemplate();
  if (document.getElementById("tplReplyGreet")) document.getElementById("tplReplyGreet").value = tpl.replyGreet;
  if (document.getElementById("tplNewGreet")) document.getElementById("tplNewGreet").value = tpl.newGreet;
  if (document.getElementById("tplSign")) document.getElementById("tplSign").value = tpl.sign;
  renderCpFoldersIntoDom(getCrosspostFolders());

  // Скрываем кнопки-заголовки спойлеров "Я модератор" и "Кастомные имена" для демо-пользователя
  const modBox = document.getElementById("profModBox");
  const customBox = document.getElementById("profCustomNamesBox");
  if (modBox && modBox.previousElementSibling) {
    modBox.previousElementSibling.classList.toggle("hidden", isDemo);
  }
  if (customBox && customBox.previousElementSibling) {
    customBox.previousElementSibling.classList.toggle("hidden", isDemo);
  }

  // Синхронизируем список модераторских эх строго с [RW] (can_write !== false) и локальным кэшем
  const rwSet = new Set((areas || []).filter(a => a.can_write !== false).map(a => String(a.name).toUpperCase()));
  const uid = currentUser ? currentUser.id : 0;
  let localMods = null;
  try { localMods = JSON.parse(localStorage.getItem('gw_mod_areas_' + uid) || 'null'); } catch (e) {}
  const baseMods = Array.isArray(localMods) ? localMods : (currentUser.mod_areas || []);
  profSelectedMods = new Set(baseMods.map(x => String(x).toUpperCase()).filter(x => !rwSet.size || rwSet.has(x)));

  profCustomNames = isDemo ? {} : Object.assign({}, getEchoCustomNamesMap());
  renderProfModAreas();
  renderProfCustomNames();
}

function onToggleModAreaCb(up, cb) {
  const actionTxt = cb.checked ? ('Назначить себя модератором в эхе ' + up + '?') : ('Снять права модератора в эхе ' + up + '?');
  if (!confirm(actionTxt)) {
    cb.checked = !cb.checked;
    return;
  }
  if (cb.checked) profSelectedMods.add(up);
  else profSelectedMods.delete(up);
}

function renderProfModAreas() {
  const box = document.getElementById("profModList");
  if (!box) return;
  const fEl = document.getElementById("profModFilter"); const f = fEl ? (fEl.value || "").trim().toLowerCase() : "";
  const list = (areas || []).filter(a => a.can_write !== false && (!f || a.name.toLowerCase().includes(f) || (a.description || "").toLowerCase().includes(f)));
  box.innerHTML = list.map(a => {
    const up = String(a.name).toUpperCase();
    const safeUp = up.replace(/'/g, "\\'");
    return "<label style=\"display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid var(--border);cursor:pointer;margin:0;\">" +
      "<input type=\"checkbox\" " + (profSelectedMods.has(up) ? "checked" : "") + " onchange=\"onToggleModAreaCb('" + safeUp + "', this)\" style=\"width:16px;height:16px;margin:0;flex-shrink:0;\" />" +
      "<span><b>" + esc(up) + "</b> <span style=\"color:var(--muted);font-size:0.85em;\">" + esc(a.description || "") + "</span></span></label>";
  }).join("") || "<div style=\"padding:8px;color:var(--muted);\">Список эх пуст</div>";
}

function onToggleCustomNameCb(up, cb) {
  const actionTxt = cb.checked ? ('Включить кастомное имя для эхи ' + up + '?') : ('Удалить кастомное имя для эхи ' + up + '?');
  if (!confirm(actionTxt)) {
    cb.checked = !cb.checked;
    return;
  }
  if (cb.checked) {
    profCustomNames[up] = profCustomNames[up] || (currentUser ? currentUser.ftn_name : '');
  } else {
    delete profCustomNames[up];
  }
  renderProfCustomNames();
}

function renderProfCustomNames() {
  const box = document.getElementById("profCustomNamesList");
  if (!box) return;
  const fEl = document.getElementById("profCustomNameFilter"); const f = fEl ? (fEl.value || "").trim().toLowerCase() : "";
  const list = (areas || []).filter(a => !f || a.name.toLowerCase().includes(f) || (a.description || "").toLowerCase().includes(f));
  box.innerHTML = list.map(a => {
    const up = String(a.name).toUpperCase();
    const safeUp = up.replace(/'/g, "\\'");
    const active = Object.prototype.hasOwnProperty.call(profCustomNames, up);
    const val = active ? profCustomNames[up] : '';
    const inputHtml = active
      ? "<div style=\"margin-top:5px;padding-left:24px;\"><input type=\"text\" value=\"" + esc(val) + "\" oninput=\"profCustomNames['" + safeUp + "']=this.value\" placeholder=\"Имя для эхи " + esc(up) + "\" style=\"width:100%;margin:0;padding:4px 8px;\" /></div>"
      : "";
    return "<div style=\"padding:6px 8px;border-bottom:1px solid var(--border);\">" +
      "<label style=\"display:flex;align-items:center;gap:8px;cursor:pointer;margin:0;\">" +
        "<input type=\"checkbox\" " + (active ? "checked" : "") + " onchange=\"onToggleCustomNameCb('" + safeUp + "', this)\" style=\"width:16px;height:16px;margin:0;flex-shrink:0;\" />" +
        "<span><b>" + esc(up) + "</b> <span style=\"color:var(--muted);font-size:0.85em;\">" + esc(a.description || "") + "</span></span>" +
      "</label>" + inputHtml + "</div>";
  }).join("") || "<div style=\"padding:8px;color:var(--muted);\">Список эх пуст</div>";
}

async function saveProfile() {
  const uid = currentUser ? currentUser.id : 0;
  const isDemo = Boolean(currentUser && currentUser.is_demo);

  const aliasesStr = document.getElementById("profAliases") ? document.getElementById("profAliases").value.trim() : getUserAliases().join(', ');
  const msgTplObj = {
    replyGreet: document.getElementById("tplReplyGreet") ? document.getElementById("tplReplyGreet").value : '',
    newGreet: document.getElementById("tplNewGreet") ? document.getElementById("tplNewGreet").value : '',
    sign: document.getElementById("tplSign") ? document.getElementById("tplSign").value : '',
    tearline: document.getElementById("tplTearline") ? document.getElementById("tplTearline").value.trim() : 'FidoCat 2.0/jNode'
  };
//  const cpFoldersArr = collectCpFoldersFromDomSafe();
const cpFoldersArr = collectCpFoldersFromDomSafe().map(f => Object.assign({}, f, {
  rules: (f.rules || []).filter(r => r.val && r.val.trim())
})); // 27.12

  const rwSetSave = new Set((areas || []).filter(a => a.can_write !== false).map(a => String(a.name).toUpperCase()));

  const mod_areas = isDemo ? [] : [...profSelectedMods].filter(x => !rwSetSave.size || rwSetSave.has(x));
  const safeCustomNames = isDemo ? {} : profCustomNames;
  const safeFtnName = isDemo ? currentUser.ftn_name : document.getElementById("profName").value;
  const safeOrigin = isDemo ? currentUser.origin : document.getElementById("profOrigin").value;

  localStorage.setItem("gw_aliases_" + uid, aliasesStr);
  localStorage.setItem("gw_mod_areas_" + uid, JSON.stringify(mod_areas));
  localStorage.setItem('gw_msg_tpl_' + uid, JSON.stringify(msgTplObj));
  saveCrosspostFolders(cpFoldersArr);
  saveEchoCustomNamesMap(safeCustomNames);

  try {
    const settings_json = {
      aliases: aliasesStr,
      msg_tpl: msgTplObj,
      cp_folders: cpFoldersArr,
      echo_names: safeCustomNames,
      mob_tpl: localStorage.getItem('gw_mob_tpl') || 'edge'
    };
    const r = await api("/api/me/profile", {
      method: "POST",
      body: JSON.stringify({
        ftn_name: safeFtnName,
        origin: safeOrigin,
        mod_areas,
        settings_json
      })
    });
    if (r.user) {
      currentUser = Object.assign({}, r.user, { mod_areas });
      localStorage.setItem("gw_user", JSON.stringify(currentUser));
      localStorage.setItem("gw_mod_areas_" + uid, JSON.stringify(mod_areas));
      applyServerProfileSettings(currentUser);
    }
    const postInfo = (currentUser.post_ftn_address && currentUser.post_ftn_address !== currentUser.ftn_address) ? (" → " + currentUser.post_ftn_address) : "";
    document.getElementById("userAddr").textContent = currentUser.ftn_address + postInfo;
    renderAreas();
    showToast("Профиль, папки и настройки сохранены в базе");
  } catch (e) { showToast(e.message, true); }
}

(function gwAutoLandscapeFullscreen() {
  const isMobLandscape = () => Math.min(window.innerWidth, window.innerHeight) <= 520 && window.innerWidth > window.innerHeight && window.matchMedia("(pointer: coarse)").matches;
  const syncFsBtn = () => {
    const sm = document.getElementById("settingsMenu");
    if (!sm) return;
    let btn = document.getElementById("btnMenuExitFs");
    if (!btn) {
      btn = Object.assign(document.createElement("button"), {
        id: "btnMenuExitFs", type: "button", textContent: "Обычный экран",
        onclick: () => { closeSettingsMenu(); if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); }
      });
      btn.style.cssText = "text-align:left;width:100%;margin:0;color:var(--cyan);";
      sm.insertBefore(btn, sm.firstChild);
    }
    btn.classList.toggle("hidden", !document.fullscreenElement);
  };
  const tryFs = () => {
    if (document.body.classList.contains("mob-tpl-default")) return;
    if (isMobLandscape() && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
    }
  };
  const checkExit = () => {
    syncFsBtn();
    if (window.innerHeight > window.innerWidth && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  };
  document.addEventListener("pointerdown", tryFs, { passive: true });
  document.addEventListener("fullscreenchange", syncFsBtn);
  window.addEventListener("orientationchange", () => setTimeout(checkExit, 150));
  window.addEventListener("resize", checkExit);
})();

function openFaq() {
  const items = [{ q: "Куда делся мой нетмейл? Исчезли все сообщения!", a: "Посмотрите, не включена ли в настройках кнопка «Только новые»?" }];
  const box = document.getElementById("faqContent");
  if (box) box.innerHTML = items.map(it => '<div class="faq-zebra-item"><div style="color:var(--gold);font-weight:bold;margin-bottom:4px;">В: ' + esc(it.q) + '</div><div style="color:var(--text);">О: ' + esc(it.a) + '</div></div>').join("");
}
let srchPrevArea = null, srchResultsCache = [];

// new openSearchView
function openSearchView() {
  srchPrevArea = currentArea;
  hideAllViews();
  document.body.classList.remove("gw-desk-areas-full");
  document.getElementById("searchView").classList.remove("hidden");
  const i = document.getElementById("srchQuery");
  if (i) setTimeout(() => i.focus(), 30);
}
// old closeSearchView - OK
function closeSearchView() { srchPrevArea && srchPrevArea.id ? openArea(srchPrevArea.id) : switchTab("areas"); }
function toggleSearchAdvRules(on) {
  const box = document.getElementById("srchAdvBox"), list = document.getElementById("srchAdvRulesList");
  if (box) box.classList.toggle("hidden", !on);
  if (on && list && !list.children.length) addCpRuleRow(list);
}
function buildSearchRulesFromUi() {
  const q = (document.getElementById("srchQuery")?.value || "").trim(), useAdv = document.getElementById("srchAdvCond")?.checked, rules = [];
  if (useAdv) document.querySelectorAll("#srchAdvRulesList .cp-rule-row").forEach(r => { const val = r.querySelector(".cp-v")?.value.trim(); if (val) rules.push({ field: r.querySelector(".cp-f")?.value || "BODY", op: r.querySelector(".cp-o")?.value || "contains_ci", val }); });
  if (q) {
    [["srchF_from","FROM"],["srchF_to","TO"],["srchF_subj","SUBJ"],["srchF_body","BODY"]].forEach(([id, field]) => { if (document.getElementById(id)?.checked) rules.push({ field, op: "contains_ci", val: q }); });
  }
  return { rules, logic: useAdv ? (document.getElementById("srchAdvLogic")?.value || "AND") : "OR" };
}
async function saveSearchAsVirtualArea() {
  const name = ((document.getElementById("srchVirtName")?.value || "").trim() || (document.getElementById("srchQuery")?.value || "").trim() || "ПОИСК").toUpperCase();
  const { rules, logic } = buildSearchRulesFromUi();
  if (!rules.length) return showToast("Введите текст или условие", true);

  const folders = getCrosspostFolders();
  folders.push({
    id: "cp_" + Date.now(),
    name,
    srcEcho: true,
    srcNetmail: Boolean(document.getElementById("srchS_nm")?.checked),
    srcSent: Boolean(document.getElementById("srchS_sent")?.checked),
    srcDrafts: Boolean(document.getElementById("srchS_draft")?.checked),
    logic,
    rules
  });

  saveCrosspostFolders(folders);
  localStorage.setItem("gw_show_filters", "1");
  if (typeof syncSettingsMenuState === "function") syncSettingsMenuState();

  if (token && currentUser && appIsOnline) {
    try {
      const r = await api("/api/me/profile", {
        method: "POST",
        body: JSON.stringify({ settings_json: { cp_folders: folders } })
      });
      if (r && r.user) {
        currentUser = r.user;
        localStorage.setItem("gw_user", JSON.stringify(currentUser));
        applyServerProfileSettings(currentUser);
      }
    } catch (e) {
      showToast("Ошибка сохранения на сервер: " + e.message, true);
      return;
    }
  }

  if (typeof renderAreas === "function") renderAreas();
  showToast("Папка [" + name + "] сохранена");
}
function getSearchableBody(txt, incFooter) {
  const lines = String(txt || "").split(/\r\n|\r|\n/);
  const out = [];
  for (const l of lines) {
    const tr = l.trim();
    if (l.charCodeAt(0) === 1 || tr.startsWith("SEEN-BY:") || tr.startsWith("AREA:")) continue;
    if (!incFooter && (tr === "--" || l.startsWith("-- ") || tr === "---" || tr.startsWith("--- ") || tr.startsWith("... ") || tr.startsWith("* Origin:"))) break;
    out.push(l);
  }
  return out.join("\n");
}
async function runGlobalSearch() {
  const resBox = document.getElementById("srchResultsList"); if (!resBox) return;
  const q = (document.getElementById("srchQuery")?.value || "").trim().toLowerCase(), useAdv = document.getElementById("srchAdvCond")?.checked, advRules = [];
  if (useAdv) document.querySelectorAll("#srchAdvRulesList .cp-rule-row").forEach(r => { const val = r.querySelector(".cp-v")?.value.trim(); if (val) advRules.push({ field: r.querySelector(".cp-f")?.value || "BODY", op: r.querySelector(".cp-o")?.value || "contains_ci", val }); });
  if (!q && !advRules.length) return showToast("Введите текст или условие поиска", true);
  const areaMap = new Map((areas || []).map(a => [Number(a.id), a.name])), pool = [];
  for (const m of await idbGetAll("messages")) pool.push(Object.assign({}, m, { _src: "echo", area_name: areaMap.get(Number(m.echoarea_id)) || ("#" + m.echoarea_id) }));
  if (document.getElementById("srchS_nm")?.checked) ((netmailMsgs && netmailMsgs.length) ? netmailMsgs : await idbGetAll("netmail")).forEach(m => pool.push(Object.assign({}, m, { _src: "netmail", area_name: "NETMAIL" })));
  if (document.getElementById("srchS_sent")?.checked) getAllSentSafe().forEach(m => pool.push(Object.assign({}, m, { _src: "sent" })));
  if (document.getElementById("srchS_out")?.checked) { (await idbGetAll("outbox")).forEach(m => pool.push(Object.assign({}, m, { _src: "outbox", area_name: "ОЧЕРЕДЬ", from_name: currentUser?.ftn_name || "" }))); (await idbGetAll("pending")).forEach(m => pool.push(Object.assign({}, m, { _src: "pending", area_name: areaMap.get(Number(m.echoarea_id)) || "ОЖИДАНИЕ" }))); }
  if (document.getElementById("srchS_draft")?.checked) getAllDraftsSafe().forEach(d => pool.push({ id: d.draft_id, area_name: "ЧЕРНОВИК", from_name: currentUser?.ftn_name || "", to_name: d.to_name, subject: d.subject, message: (d.greet || "") + "\n" + (d.text || ""), date: d.updated_at, _src: "draft" }));
  if (document.getElementById("srchS_del")?.checked) { try { JSON.parse(localStorage.getItem("gw_trash_" + (currentUser ? currentUser.id : 0)) || "[]").forEach(d => pool.push({ id: d.draft_id, area_name: "УДАЛЁННОЕ", from_name: currentUser?.ftn_name || "", to_name: d.to_name, subject: d.subject, message: (d.greet || "") + "\n" + (d.text || ""), date: d.deleted_at || d.updated_at, _src: "trash" })); } catch (e) {} }
  const logic = document.getElementById("srchAdvLogic")?.value || "AND", fF = document.getElementById("srchF_from")?.checked, fT = document.getElementById("srchF_to")?.checked, fS = document.getElementById("srchF_subj")?.checked, fB = document.getElementById("srchF_body")?.checked;
  const onlySt = Boolean(document.getElementById('srchOnlyStarred')?.checked), minSt = Number(document.getElementById('srchMaxStars')?.value || 5);
  srchResultsCache = pool.filter(it => (!onlySt || (getMsgStars(it) > 0 && getMsgStars(it) <= minSt)) && (!advRules.length || (logic === "AND" ? advRules.every(r => matchCpRule(it, r)) : advRules.some(r => matchCpRule(it, r)))) && (!q || [fF ? it.from_name : "", fT ? it.to_name : "", fS ? it.subject : "", fB ? getSearchableBody(it.message || it.text, document.getElementById("srchS_footer")?.checked) : ""].filter(Boolean).join("\n").toLowerCase().includes(q))).sort((a, b) => Number(b.date || 0) - Number(a.date || 0));
  resBox.innerHTML = srchResultsCache.length ? srchResultsCache.map((m, i) => '<div class="msg-row" onclick="openSearchResult(' + i + ')"><div style="overflow:hidden;text-overflow:ellipsis;flex:1;"><div class="msg-subj">' + esc(m.subject || "(без темы)") + ' <span style="color:var(--cyan);font-size:0.85em;">[' + esc(m.area_name || "") + ']</span></div><div class="area-desc">' + esc(m.from_name || "") + ' → ' + esc(m.to_name || "") + '</div></div><div class="area-desc">' + (m.date ? new Date(Number(m.date)).toLocaleString("ru-RU", { day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit" }) : "") + '</div></div>').join("") : '<div style="padding:12px;color:var(--muted);">Ничего не найдено.</div>';
}
function openSearchResult(idx) { currentArea = { id: "search", name: "[ Поиск ]", last_read_id: 0, is_virtual: true }; currentMsgs = srchResultsCache; openMessage(idx, "echo"); }

function getScoringCfg() {
  const uid = currentUser ? currentUser.id : 0;
  try { return Object.assign({ ownBgOn: false, ownColor: "#2e8b57", ownDimOn: false }, JSON.parse(localStorage.getItem("gw_scoring_" + uid) || "{}")); } catch (e) { return { ownBgOn: false, ownColor: "#2e8b57", ownDimOn: false }; }
}
function getOwnRowCss(kind) {
  if (!kind) return "";
  const cfg = getScoringCfg();
  let css = "";
  if (cfg.ownBgOn && cfg.ownColor) {
    const h = cfg.ownColor.replace("#", "");
    const r = parseInt(h.slice(0, 2), 16) || 46, g = parseInt(h.slice(2, 4), 16) || 139, b = parseInt(h.slice(4, 6), 16) || 87;
    css += "background:rgba(" + r + "," + g + "," + b + "," + (kind === "self" ? "0.18" : "0.10") + ");border-left:3px solid " + cfg.ownColor + ";";
  }
  if (cfg.ownDimOn) css += "opacity:0.62;";
  return css;
}
function openScoringView() {
  const cfg = getScoringCfg();
  if (document.getElementById("scOwnBgOn")) document.getElementById("scOwnBgOn").checked = Boolean(cfg.ownBgOn);
  if (document.getElementById("scOwnColor")) document.getElementById("scOwnColor").value = cfg.ownColor || "#2e8b57";
  if (document.getElementById("scOwnDimOn")) document.getElementById("scOwnDimOn").checked = Boolean(cfg.ownDimOn);
}
function saveScoringCfg() {
  const uid = currentUser ? currentUser.id : 0;
  const cfg = {
    ownBgOn: Boolean(document.getElementById("scOwnBgOn")?.checked),
    ownColor: document.getElementById("scOwnColor")?.value || "#2e8b57",
    ownDimOn: Boolean(document.getElementById("scOwnDimOn")?.checked)
  };
  localStorage.setItem("gw_scoring_" + uid, JSON.stringify(cfg));
  if (token && currentUser && appIsOnline) {
    api("/api/me/profile", { method: "POST", body: JSON.stringify({ settings_json: { scoring: cfg } }) }).catch(() => {});
  }
}
function getMsgStarKey(m) {
  if (!m) return "";
  if (m.star_key) return String(m.star_key);
  const mid = String(m.msgid || "").trim();
  if (mid) return "mid:" + mid;
  const area = String(m.area_name || (currentArea && currentArea.name) || (m.mode === "netmail" ? "NETMAIL" : (m.echoarea_id || "0"))).toUpperCase();
  return "loc:" + area + ":" + String(m.id || 0);
}
function getStarsStore() {
  const uid = currentUser ? currentUser.id : 0;
  try { return JSON.parse(localStorage.getItem("gw_stars_" + uid) || "{}"); } catch (e) { return {}; }
}
function getMsgStars(m) {
  const st = getStarsStore()[getMsgStarKey(m)];
  return st ? Number(st.stars || 0) : 0;
}
function getMsgStarsBadge(m) {
  const n = getMsgStars(m);
  return n > 0 ? ' <span style="color:var(--gold);font-size:0.9em;">' + "★".repeat(n) + "</span>" : "";
}
function getStarredSnapshots() {
  return Object.values(getStarsStore()).filter(x => x && x.stars > 0 && x.msg).map(x => Object.assign({}, x.msg, { star_key: x.key }));
}
function setCurrentMsgStars(stars) {
  const m = currentMsgs.at(currentMsgIdx);
  if (!m) return;
  const uid = currentUser ? currentUser.id : 0;
  const store = getStarsStore();
  const key = getMsgStarKey(m);
  if (stars <= 0) {
    delete store[key];
  } else {
    const areaName = m.area_name || (currentArea ? currentArea.name : "NETMAIL");
    store[key] = { key, stars, saved_at: Date.now(), msg: Object.assign({}, m, { area_name: areaName, star_key: key }) };
  }
  localStorage.setItem("gw_stars_" + uid, JSON.stringify(store));
  const mb = document.getElementById("mobStarBtn"); if (mb) mb.outerHTML = renderMobTopStar(m);
  const db = document.getElementById("deskStarsBar"); if (db) db.outerHTML = renderDeskBottomStars(m);
  if (token && currentUser && appIsOnline) {
    api("/api/me/profile", { method: "POST", body: JSON.stringify({ settings_json: { stars_map: store } }) }).catch(() => {});
  }
}
function renderMobTopStar(m) {
  const cur = getMsgStars(m);
  return '<button type="button" id="mobStarBtn" class="mob-star-top" onclick="setCurrentMsgStars(' + (cur > 0 ? 0 : 1) + ')" style="color:' + (cur > 0 ? "var(--gold,#f5cb5c)" : "var(--muted)") + ';" title="Отметить звездой">' + (cur > 0 ? "★" : "☆") + '</button>';
}
function renderDeskBottomStars(m) {
  const cur = getMsgStars(m);
  let btns = "";
  for (let i = 1; i <= 5; i++) btns += '<button type="button" onclick="setCurrentMsgStars(' + (cur === i ? 0 : i) + ')" style="background:transparent;border:none;padding:0 2px;margin:0;font-size:16px !important;line-height:1 !important;color:' + (i <= cur ? "var(--gold,#f5cb5c)" : "var(--muted)") + ';cursor:pointer;">' + (i <= cur ? "★" : "☆") + "</button>";
  return '<span id="deskStarsBar" class="desk-star-bottom">' + btns + (cur > 0 ? '<button type="button" onclick="setCurrentMsgStars(0)" style="background:transparent;border:none;color:var(--muted);padding:0 4px;margin:0;font-size:12px !important;" title="Снять звезду">✕</button>' : "") + '</span>';
}

function getNavStateKey() { return "gw_nav_state_" + (currentUser ? currentUser.id : 0); }
function saveNavState(patch) {
  if (!currentUser) return;
  try {
    const prev = JSON.parse(localStorage.getItem(getNavStateKey()) || "{}");
    const m = document.querySelector("main");
    const next = Object.assign({}, prev, patch, {
      expandedThreads: [...(expandedEchoThreads || [])],
      scrollTop: m ? m.scrollTop : 0,
      savedAt: Date.now()
    });
    localStorage.setItem(getNavStateKey(), JSON.stringify(next));
  } catch (e) {}
}
window.addEventListener("pagehide", () => saveNavState({}));
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveNavState({}); });
async function restoreNavState() {
  if (!currentUser) return false;
  let st = null;
  try { st = JSON.parse(localStorage.getItem(getNavStateKey()) || "null"); } catch (e) {}
  if (!st || !st.view || st.view === "areas") return false;
  try {
    if (st.view === "read") {
      if (st.source === "netmail" || !st.areaId) {
        await loadNetmail();
        const i = (netmailMsgs || []).findIndex(x => (st.msgId && Number(x.id) === Number(st.msgId)) || (st.msgid && String(x.msgid) === String(st.msgid)));
        const targetIdx = i >= 0 ? i : Math.min(Math.max(0, Number(st.idx || 0)), Math.max(0, (netmailMsgs || []).length - 1));
        if (netmailMsgs && netmailMsgs[targetIdx]) { await openMessage(targetIdx, "netmail"); return true; }
      } else if (st.areaId === "sent") {
        await openSentArea();
      } else if (st.areaId === "crosspost") {
        await openCrosspostArea();
      } else {
        await openArea(st.areaId);
      }
      if (Array.isArray(st.expandedThreads)) expandedEchoThreads = new Set(st.expandedThreads);
      const i = (currentMsgs || []).findIndex(x => (st.msgId && Number(x.id) === Number(st.msgId)) || (st.msgid && String(x.msgid) === String(st.msgid)));
      const targetIdx = i >= 0 ? i : Math.min(Math.max(0, Number(st.idx || 0)), Math.max(0, (currentMsgs || []).length - 1));
      if (currentMsgs && currentMsgs[targetIdx]) { await openMessage(targetIdx, "echo"); return true; }
    } else if (st.view === "areaMsgs" && st.areaId) {
      if (st.areaId === "sent") await openSentArea();
      else if (st.areaId === "crosspost") await openCrosspostArea();
      else if (st.areaId === "drafts") await openDraftsArea();
      else await openArea(st.areaId);
      if (Array.isArray(st.expandedThreads)) { expandedEchoThreads = new Set(st.expandedThreads); renderAreaMsgs(); }
      if (st.scrollTop) setTimeout(() => { const m = document.querySelector("main"); if (m) m.scrollTop = Number(st.scrollTop); }, 60);
      return true;
    } else if (["netmail", "areafix", "outbox", "profile", "scoring", "faq", "help", "about", "users"].includes(st.view)) {
      await switchTab(st.view);
      return true;
    }
  } catch (e) {}
  return false;
}

let starredExactFilter = 0, starredSortBy = "stars", starredSortDir = "desc";
function setStarredControls(exact, sortBy, dir) {
  if (exact !== undefined) starredExactFilter = Number(exact);
  if (sortBy !== undefined) { starredSortBy = sortBy; echoSortMode = sortBy; }
  if (dir !== undefined) { starredSortDir = dir; globalSortDir = dir; }
  openStarredArea();
}
function openStarredArea() {
  currentArea = { id: "starred", name: "[ Избранное ★ ]", last_read_id: 0, is_virtual: true };
  echoSortMode = starredSortBy;
  globalSortDir = starredSortDir;
  expandedEchoThreads.clear(); echoSelectMode = false; selectedEchoIds.clear();
  try { updateEchoActionBtn(); } catch (e) {}
  hideAllViews();
  document.getElementById("areaMsgsView").classList.remove("hidden");
  document.querySelectorAll("#areaMsgsView button").forEach(b => { if (b.textContent.includes("Обновить")) b.classList.add("hidden"); });

  const filterBtns = [0, 1, 2, 3, 4, 5].map(n => {
    const lbl = n === 0 ? "Все ★" : ("Только " + n + "★");
    const act = starredExactFilter === n ? "active" : "";
    return '<button type="button" onclick="setStarredControls(' + n + ', undefined, undefined)" class="' + act + '" style="padding:2px 6px;margin:0;font-size:12px !important;">' + lbl + '</button>';
  }).join(" ");

  const nextDir = starredSortDir === "desc" ? "asc" : "desc";
  const sortBtns =
    '<button type="button" onclick="setStarredControls(undefined, \'stars\', undefined)" class="' + (starredSortBy === "stars" ? "active" : "") + '" style="padding:2px 6px;margin:0;font-size:12px !important;">По звёздам</button> ' +
    '<button type="button" onclick="setStarredControls(undefined, \'date\', undefined)" class="' + (starredSortBy === "date" ? "active" : "") + '" style="padding:2px 6px;margin:0;font-size:12px !important;">По дате</button> ' +
    '<button type="button" onclick="setStarredControls(undefined, undefined, \'' + nextDir + '\')" class="' + (starredSortDir === "desc" ? "active" : "") + '" style="padding:2px 6px;margin:0;font-size:12px !important;">' + (starredSortDir === "desc" ? "Спад" : "Рост") + '</button>';

  document.getElementById("currentAreaTitle").innerHTML =
    '<div>[ Избранное ★ ]</div>' +
    '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;align-items:center;">' + filterBtns + '<span style="color:var(--border);">|</span>' + sortBtns + '</div>';

  const mult = starredSortDir === "asc" ? 1 : -1;
  currentMsgs = getStarredSnapshots()
    .filter(m => {
      const s = getMsgStars(m);
      if (s <= 0) return false;
      return starredExactFilter === 0 ? true : (s === starredExactFilter);
    })
    .sort((a, b) => {
      if (starredSortBy === "stars") {
        const diff = (getMsgStars(a) - getMsgStars(b)) * mult;
        if (diff !== 0) return diff;
      }
      return (normMsgTs(a) - normMsgTs(b)) * mult;
    });

  const prevThreadMode = echoThreadMode;
  echoThreadMode = false;
  renderAreaMsgs();
  echoThreadMode = prevThreadMode;
  autoOpenLastReadInSplit('echo');
}

(function initSplitViewFeature() {
  const MODES = ["full", "split-v", "split-h"];
  const LABELS = { "full": "Вид: Полный", "split-v": "Вид: Вертикально", "split-h": "Вид: Горизонтально" };
  let curMode = localStorage.getItem("gw_view_mode") || "full";
  if (!MODES.includes(curMode)) curMode = "full";
  let splitType = localStorage.getItem("gw_split_type") === "1" ? "1" : "2";
  let lastLeftId = "areasView";

  const getLeftIds = () => splitType === "1" ? ["areasView"] : ["areasView", "areaMsgsView", "netmailView"];

  function distributeSplitPanes() {
    const leftPane = document.getElementById("splitLeftPane"), rightPane = document.getElementById("splitRightPane");
    if (!leftPane || !rightPane) return;
    const lIds = getLeftIds();
    [...leftPane.children, ...rightPane.children].forEach(el => {
      if (!el.id) return;
      (lIds.includes(el.id) ? leftPane : rightPane).appendChild(el);
    });
  }

  function ensureSplitDom() {
    const main = document.querySelector("main"), areas = document.getElementById("areasView");
    if (!main || !areas) return;
    if (!document.getElementById("splitLeftPane")) {
      const leftPane = Object.assign(document.createElement("div"), { id: "splitLeftPane" });
      const resizer = Object.assign(document.createElement("div"), { id: "splitResizer", title: "Потяните для изменения размера" });
      const rightPane = Object.assign(document.createElement("div"), { id: "splitRightPane" });
      const allKids = [...main.children];
      main.append(leftPane, resizer, rightPane);
      allKids.forEach(el => rightPane.appendChild(el));

      let dragging = false;
      resizer.addEventListener("pointerdown", e => { dragging = true; resizer.classList.add("dragging"); resizer.setPointerCapture(e.pointerId); e.preventDefault(); });
      resizer.addEventListener("pointermove", e => {
        if (!dragging) return;
        const rect = main.getBoundingClientRect();
        const pct = curMode === "split-v" ? ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100 : ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
        const clamped = Math.min(82, Math.max(18, Math.round(pct * 10) / 10));
        document.documentElement.style.setProperty("--split-size", clamped + "%");
        const bScale = (curMode === "split-v" && clamped <= 25) ? Math.max(0.65, Math.round((0.65 + ((clamped - 18) / 7) * 0.35) * 100) / 100) : 1;
        document.documentElement.style.setProperty("--badge-scale", String(bScale));
        localStorage.setItem("gw_split_pct_" + curMode, String(clamped));
      });
      const stopDrag = () => { if (dragging) { dragging = false; resizer.classList.remove("dragging"); } };
      resizer.addEventListener("pointerup", stopDrag);
      resizer.addEventListener("pointercancel", stopDrag);
    }
    distributeSplitPanes();
  }

// replace keepLeftPanelVisible
  function keepLeftPaneVisible(forceId) {
    if (curMode === "full") {
      document.body.classList.remove("gw-desk-areas-full");
      return;
    }
    const lIds = getLeftIds();
    if (forceId && lIds.includes(forceId)) lastLeftId = forceId;
    if (!lIds.includes(lastLeftId)) lastLeftId = "areasView";
    lIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("hidden", id !== lastLeftId);
    });
    const rightPane = document.getElementById("splitRightPane");
    const hasRight = rightPane && [...rightPane.children].some(el => !el.classList.contains("hidden") && !el.classList.contains("gw-temp-hide"));
    document.body.classList.toggle("gw-desk-areas-full", lastLeftId === "areasView" && !hasRight);
  }
// replace end keepLeftPanelVisible

  window.applyViewMode = function(mode) {
    if (mode && MODES.includes(mode)) { curMode = mode; localStorage.setItem("gw_view_mode", curMode); }
    ensureSplitDom();
    document.body.classList.remove("split-v", "split-h");
    if (curMode !== "full") {
      document.body.classList.add(curMode);
      const savedPct = localStorage.getItem("gw_split_pct_" + curMode) || (curMode === "split-v" ? "38" : "40");
      document.documentElement.style.setProperty("--split-size", savedPct + "%");
      const numPct = Number(savedPct);
      const bScale = (curMode === "split-v" && numPct <= 25) ? Math.max(0.65, Math.round((0.65 + ((numPct - 18) / 7) * 0.35) * 100) / 100) : 1;
      document.documentElement.style.setProperty("--badge-scale", String(bScale));
      keepLeftPaneVisible();
      if (splitType === "1") {
        const rightPane = document.getElementById("splitRightPane");
        const anyRight = rightPane && [...rightPane.children].some(el => !el.classList.contains("hidden"));
        if (!anyRight && Array.isArray(areas) && areas.length && typeof openArea === "function") {
          const firstReal = areas.find(a => Number(a.unread_msgs || 0) > 0) || areas[0];
          if (firstReal) openArea(firstReal.id);
        }
      }
    }
    const btn = document.getElementById("btnMenuViewMode");
    if (btn) btn.textContent = LABELS[curMode];
    const tBtn = document.getElementById("btnMenuSplitType");
    if (tBtn) { tBtn.textContent = "Раздел " + splitType; tBtn.classList.toggle("hidden", curMode === "full"); }
  };

  window.cycleViewMode = function() {
    applyViewMode(MODES[(MODES.indexOf(curMode) + 1) % MODES.length]);
  };

  window.toggleSplitType = function() {
    splitType = splitType === "1" ? "2" : "1";
    localStorage.setItem("gw_split_type", splitType);
    applyViewMode(curMode);
  };

  const origHideAll = window.hideAllViews;
  if (typeof origHideAll === "function") {
    window.hideAllViews = function() {
      origHideAll.apply(this, arguments);
      keepLeftPaneVisible();
    };
  }
  const origSwitchTab = window.switchTab;
  if (typeof origSwitchTab === "function") {
    window.switchTab = function(tab) {
      const map = { areas: "areasView", netmail: "netmailView" };
      if (map[tab]) keepLeftPaneVisible(map[tab]);
      return origSwitchTab.apply(this, arguments);
    };
  }
  const origOpenArea = window.openArea;
  if (typeof origOpenArea === "function") {
    window.openArea = function() {
      keepLeftPaneVisible("areaMsgsView");
      return origOpenArea.apply(this, arguments);
    };
  }
  ["openSentArea", "openCrosspostArea", "openDraftsArea", "openStarredArea"].forEach(fnName => {
    if (typeof window[fnName] === "function") {
      const origFn = window[fnName];
      window[fnName] = function() {
        keepLeftPaneVisible("areaMsgsView");
        return origFn.apply(this, arguments);
      };
    }
  });

  const origSync = window.syncSettingsMenuState;
  window.syncSettingsMenuState = function() {
    if (typeof origSync === "function") origSync.apply(this, arguments);
    const sm = document.getElementById("settingsMenu");
    if (sm && !document.getElementById("btnLayoutSubmenu")) {
      const lWrap = document.createElement("div");
      lWrap.style.cssText = "position:relative;width:100%;";
      const lBtn = Object.assign(document.createElement("button"), {
        id: "btnLayoutSubmenu", type: "button",
        onclick: e => {
          if (e) e.stopPropagation();
          const sub = document.getElementById("layoutSubmenu");
          const ab = document.getElementById("aboutSubmenu");
          if (ab) ab.classList.add("hidden");
          if (!sub) return;
          const opening = sub.classList.contains("hidden");
          sub.classList.toggle("hidden");
          if (opening) {
            const posLayout = () => {
              const smEl = document.getElementById("settingsMenu");
              const mr = (smEl || lBtn).getBoundingClientRect();
              const br = lBtn.getBoundingClientRect();
              sub.style.position = "fixed";
              sub.style.right = Math.max(8, window.innerWidth - mr.left + 4) + "px";
              sub.style.top = Math.min(window.innerHeight - sub.offsetHeight - 8, Math.max(8, br.top)) + "px";
              sub.style.bottom = "auto";
              sub.style.zIndex = "300";
            };
            posLayout();
            requestAnimationFrame(posLayout);
          }
        }
      });
      lBtn.style.cssText = "text-align:left;width:100%;margin:0;display:flex;justify-content:space-between;align-items:center;";
      lBtn.innerHTML = "<span>◀ Раскладка</span>";

      const lSub = document.createElement("div");
      lSub.id = "layoutSubmenu";
      lSub.className = "hidden";
      lSub.style.cssText = "min-width:175px;background:#101726;border:1px solid var(--border);border-radius:6px;padding:6px;display:flex;flex-direction:column;gap:4px;box-shadow:0 6px 20px rgba(0,0,0,0.65);";

      const btn = Object.assign(document.createElement("button"), {
        id: "btnMenuViewMode", type: "button", textContent: LABELS[curMode],
        onclick: e => { if (e) e.stopPropagation(); cycleViewMode(); }
      });
      btn.style.cssText = "text-align:left;width:100%;margin:0;color:var(--cyan);";

      const tBtn = Object.assign(document.createElement("button"), {
        id: "btnMenuSplitType", type: "button", textContent: "Раздел " + splitType,
        onclick: e => { if (e) e.stopPropagation(); toggleSplitType(); }
      });
      tBtn.style.cssText = "text-align:left;width:100%;margin:0;";

      const thBtn = Object.assign(document.createElement("button"), {
        id: "btnMenuThreadMode", type: "button",
        textContent: "Цепочки: " + (echoThreadMode ? "Вкл" : "Выкл"),
        onclick: e => {
          if (e) e.stopPropagation();
          echoThreadMode = !echoThreadMode;
          localStorage.setItem("gw_thread_mode", echoThreadMode ? "1" : "0");
          syncSettingsMenuState();
          if (currentArea && !document.getElementById("areaMsgsView").classList.contains("hidden")) renderAreaMsgs();
        }
      });
      thBtn.style.cssText = "text-align:left;width:100%;margin:0;";
      lSub.append(btn, tBtn, thBtn);
      lWrap.append(lBtn, lSub);
      sm.insertBefore(lWrap, sm.firstChild);
    }
    const b = document.getElementById("btnMenuViewMode");
    if (b) b.textContent = LABELS[curMode];
    const thb = document.getElementById("btnMenuThreadMode");
    if (thb) { thb.textContent = "Цепочки: " + (echoThreadMode ? "Вкл" : "Выкл"); thb.classList.toggle("active", Boolean(echoThreadMode)); }
    const tb = document.getElementById("btnMenuSplitType");
    if (tb) { tb.textContent = "Раздел " + splitType; tb.classList.toggle("hidden", curMode === "full"); }
  };

  document.addEventListener("DOMContentLoaded", () => setTimeout(() => applyViewMode(curMode), 80));
  if (document.readyState !== "loading") setTimeout(() => applyViewMode(curMode), 80);
})();

function fitSettingsMenuViewport() {
  const m = document.getElementById("settingsMenu");
  if (!m || m.classList.contains("hidden")) return;
  m.style.maxHeight = "";
  m.style.overflowY = "";
  const rect = m.getBoundingClientRect();
  const avail = window.innerHeight - rect.top - 10;
  if (avail > 120 && rect.height > avail) {
    m.style.maxHeight = avail + "px";
    m.style.overflowY = "auto";
    m.style.overscrollBehavior = "contain";
  } else {
    m.style.overflowY = "visible";
  }
}
window.addEventListener("resize", fitSettingsMenuViewport);
(function hookMenuFit() {
  const orig = window.syncSettingsMenuState;
  window.syncSettingsMenuState = function() {
    if (typeof orig === "function") orig.apply(this, arguments);
    requestAnimationFrame(fitSettingsMenuViewport);
  };
})();

(function fixAboutSubmenuFixed() {
  const origToggleAbout = window.toggleAboutSubmenu;
  window.toggleAboutSubmenu = function() {
    const lSub = document.getElementById("layoutSubmenu");
    if (lSub) lSub.classList.add("hidden");
    if (typeof origToggleAbout === "function") origToggleAbout.apply(this, arguments);
    const ab = document.getElementById("aboutSubmenu");
    const btn = document.getElementById("btnAboutSubmenu");
    if (ab && btn && !ab.classList.contains("hidden")) {
      const r = btn.getBoundingClientRect();
      ab.style.position = "fixed";
      ab.style.right = Math.max(8, window.innerWidth - r.left + 4) + "px";
      ab.style.bottom = Math.max(8, window.innerHeight - r.bottom) + "px";
      ab.style.top = "auto";
      ab.style.zIndex = "300";
    }
  };
})();

// Перенос кнопок "Очередь", "Фильтры", "Избранное" в подменю "Раскладка" при открытии меню
document.addEventListener("click", e => {
  if (!e.target || !e.target.closest || !e.target.closest("#btnSettings")) return;
  setTimeout(() => {
    const lSub = document.getElementById("layoutSubmenu");
    if (!lSub) return;
    ["btnMenuOutboxFolder", "btnMenuFilters", "btnMenuStarredFolder"].forEach((id, idx) => {
      const b = document.getElementById(id);
      if (b && b.parentElement !== lSub) {
        b.style.cssText = "text-align:left;width:100%;margin:0;" + (idx === 0 ? "border-top:1px solid var(--border);padding-top:5px;" : "");
        const prevClick = b.onclick;
        b.onclick = ev => {
          if (ev) ev.stopPropagation();
          if (typeof prevClick === "function") prevClick.call(b, ev);
        };
        lSub.appendChild(b);
      }
    });
  }, 0);
}, true);

// Подтверждение при нажатии "Прочитать все" в любом разделе приложения
(function hookConfirmMarkAllReadEverywhere() {
  const origMarkSection = window.markCurrentSectionRead;
  if (typeof origMarkSection !== "function") return;

  window.markCurrentSectionRead = async function() {
    const ok = await new Promise(res => {
      document.getElementById("gwMarkAllModal")?.remove();
      const ov = Object.assign(document.createElement("div"), {
        id: "gwMarkAllModal",
        style: "position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,0.75);display:flex;align-items:center;justify-content:center;padding:16px;"
      });
      ov.innerHTML =
        '<div style="background:#242836;border:1px solid #4c5675;border-radius:8px;padding:18px 16px;max-width:320px;width:100%;text-align:center;">' +
          '<div style="color:#fff;font-weight:bold;margin-bottom:16px;">Все сообщения будут помечены прочитанными</div>' +
          '<div style="display:flex;gap:12px;">' +
            '<button type="button" id="gwMaYes" style="flex:1;padding:10px 0;background:#2364aa !important;border-color:#5ce1e6 !important;color:#fff !important;font-weight:bold;">Да</button>' +
            '<button type="button" id="gwMaNo" style="flex:1;padding:10px 0;background:#2f3547 !important;border-color:#596487 !important;color:#fff !important;">Нет</button>' +
          '</div>' +
        '</div>';
      ov.onclick = e => { if (e.target === ov) { ov.remove(); res(false); } };
      document.body.appendChild(ov);
      ov.querySelector("#gwMaYes").onclick = () => { ov.remove(); res(true); };
      ov.querySelector("#gwMaNo").onclick = () => { ov.remove(); res(false); };
    });

    if (!ok) return;
    return origMarkSection.apply(this, arguments);
  };
})();

function applyActiveBrandName(name) {
  const brand = name === 'GoldWeb' ? 'GoldWeb' : 'FidoCat';
  localStorage.setItem('gw_active_brand', brand);
  const mobTitle = document.getElementById('gwMobBrandTitle');
  if (mobTitle) mobTitle.textContent = brand;
  const deskTitle = document.querySelector('header .brand .fc-brand-title');
  if (deskTitle) deskTitle.textContent = brand;
}

async function syncActiveBrandFromServer() {
  applyActiveBrandName(localStorage.getItem('gw_active_brand') || 'FidoCat');
  try {
    const res = await fetch('/api/brand', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && data.brand_name) applyActiveBrandName(data.brand_name);
    }
  } catch (e) {}
}

async function switchSystemBrand(nextBrand) {
  try {
    const r = await api('/api/brand', { method: 'POST', body: JSON.stringify({ brand_name: nextBrand }) });
    if (r && r.brand_name) {
      applyActiveBrandName(r.brand_name);
      if (typeof loadUsers === 'function') loadUsers();
      showToast('Название бренда в шапке изменено на: ' + r.brand_name);
    }
  } catch (e) { showToast(e.message, true); }
}

document.addEventListener('DOMContentLoaded', () => {
  ['gw_preview_brand_name', 'gw_preview_brand_font', 'gw_preview_brand_gold', 'gw_preview_brand_size'].forEach(k => localStorage.removeItem(k));
  syncActiveBrandFromServer();
});


// обработчик бесконечной прокрутки вниз для загрузки старых сообщений
let isLoadingOlderMsgs = false;
let noMoreOlderMsgsForArea = null;

async function loadOlderEchoMessages() {
  if (isLoadingOlderMsgs || !currentArea || currentArea.is_virtual || currentArea.is_drafts) return;
  const aid = Number(currentArea.id);
  if (!aid || noMoreOlderMsgsForArea === aid) return;

  const realMsgs = (currentMsgs || []).filter(m => !m.is_pending && Number(m.id) > 0);
  if (!realMsgs.length) return;
  const minId = Math.min(...realMsgs.map(m => Number(m.id)));
  if (minId <= 1) { noMoreOlderMsgsForArea = aid; return; }

  isLoadingOlderMsgs = true;
  try {
    let older = [];
    if (typeof idbGetByArea === 'function') {
      const cached = await idbGetByArea(aid);
      older = cached.filter(m => Number(m.id) < minId).slice(-150);
    }
    if (older.length < 50 && appIsOnline) {
      const fetched = await api('/api/areas/' + aid + '/messages?limit=150&before=' + minId);
      if (Array.isArray(fetched) && fetched.length) {
        await idbPutAll('messages', fetched);
        older = fetched;
      }
    }

    if (!older.length) {
      noMoreOlderMsgsForArea = aid;
      return;
    }

    const existingIds = new Set((currentMsgs || []).map(m => Number(m.id)));
    const uniqueOlder = older.filter(m => !existingIds.has(Number(m.id)));
    if (!uniqueOlder.length) {
      noMoreOlderMsgsForArea = aid;
      return;
    }

    const scroller = (document.body.classList.contains('split-v') || document.body.classList.contains('split-h'))
      ? document.getElementById('splitLeftPane')
      : document.querySelector('main');
    const prevTop = scroller ? scroller.scrollTop : 0;
    const prevHeight = scroller ? scroller.scrollHeight : 0;

    window._gwSkipScrollIntoView = true;
    currentMsgs = [...uniqueOlder, ...currentMsgs].sort((a, b) => Number(a.id) - Number(b.id));
    renderAreaMsgs();
    if (scroller) {
      if (typeof globalSortDir !== 'undefined' && globalSortDir === 'asc') {
        scroller.scrollTop = prevTop + (scroller.scrollHeight - prevHeight);
      } else {
        scroller.scrollTop = prevTop;
      }
    }
    window._gwSkipScrollIntoView = false;

  } catch (e) {
  } finally {
    isLoadingOlderMsgs = false;
  }
}

(function bindInfiniteEchoScroll() {
  const onAnyScroll = e => {
    const el = e.target;
    if (!el || el === document || !el.scrollHeight) return;
    if (document.getElementById('areaMsgsView')?.classList.contains('hidden')) return;
    // Если сортировка по убыванию (Спад) — старые сообщения внизу; если по возрастанию (Рост) — старые наверху
    const isAsc = (typeof globalSortDir !== 'undefined' && globalSortDir === 'asc');
    const nearEdge = isAsc
      ? (el.scrollTop < 350)
      : (el.scrollHeight - el.scrollTop - el.clientHeight < 450);
    if (nearEdge) {
      loadOlderEchoMessages();
    }
  };
  document.addEventListener('scroll', onAnyScroll, { passive: true, capture: true });
})();
// END обработчик бесконечной прокрутки вниз для загрузки старых сообщений

// Меню управления пользовательской виртуальной эхой по длинному тапу / правому клику
async function deleteCrosspostFolderById(folderId) {
  const folders = getCrosspostFolders();
  const target = folders.find(f => String(f.id) === String(folderId));
  if (!target) return;
  if (!confirm('Удалить кросс-постную папку [' + (target.name || 'ПАПКА') + ']?')) return;

  const next = folders.filter(f => String(f.id) !== String(folderId));
  saveCrosspostFolders(next);

  const uid = currentUser ? currentUser.id : 0;
  try {
    localStorage.removeItem('gw_cp_stat_' + uid + '_' + folderId);
    localStorage.removeItem('gw_cp_items_' + uid + '_' + folderId);
  } catch (e) {}

  if (token && currentUser && appIsOnline) {
    try {
      const r = await api('/api/me/profile', {
        method: 'POST',
        body: JSON.stringify({ settings_json: { cp_folders: next } })
      });
      if (r && r.user) {
        currentUser = r.user;
        localStorage.setItem('gw_user', JSON.stringify(currentUser));
      }
    } catch (e) {}
  }

  if (typeof renderAreas === 'function') renderAreas();
  showToast('Папка [' + (target.name || 'ПАПКА') + '] удалена');
}
async function editCrosspostFolderById(folderId) {
  if (typeof switchTab === 'function') await switchTab('profile');
  setTimeout(() => {
    const container = document.getElementById('cpFoldersContainer');
    if (container) {
      // Раскрываем все родительские спойлеры вверх до #profileView
      let p = container.parentElement;
      while (p && p.id !== 'profileView') {
        if (p.classList.contains('hidden') || p.style.display === 'none') {
          p.classList.remove('hidden');
          p.style.display = 'block';
        }
        p = p.parentElement;
      }
    }

    const card = document.querySelector('#cpFoldersContainer .cp-folder-card[data-id="' + CSS.escape(String(folderId)) + '"]');
    if (card) {
      card.style.borderColor = 'var(--gold, #f5cb5c)';
      card.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const nameInp = card.querySelector('.cp-name');
      if (nameInp) nameInp.focus();
    }
  }, 150);
}
function showCpFolderActionMenu(folderId) {
  const folders = getCrosspostFolders();
  const target = folders.find(f => String(f.id) === String(folderId));
  if (!target) return;

  document.getElementById('gwCpActionModal')?.remove();
  const ov = Object.assign(document.createElement('div'), {
    id: 'gwCpActionModal',
    style: 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;padding:16px;'
  });
  ov.innerHTML =
    '<div style="background:#242836;border:1px solid #4c5675;border-radius:8px;padding:14px;max-width:300px;width:100%;display:flex;flex-direction:column;gap:8px;">' +
      '<div style="color:var(--cyan);font-weight:bold;text-align:center;margin-bottom:4px;">Папка [' + esc(target.name || 'ПАПКА') + ']</div>' +
      '<button type="button" id="gwCpEditBtn" style="padding:10px;text-align:left;">✎ Изменить фильтр</button>' +
      '<button type="button" id="gwCpDelBtn" style="padding:10px;text-align:left;color:var(--red,#ff6b6b);">✕ Удалить папку</button>' +
      '<button type="button" id="gwCpCancelBtn" style="padding:8px;margin-top:4px;opacity:0.8;">Отмена</button>' +
    '</div>';

  ov.onclick = e => { if (e.target === ov) ov.remove(); };
  document.body.appendChild(ov);
  ov.querySelector('#gwCpEditBtn').onclick = () => { ov.remove(); editCrosspostFolderById(folderId); };
  ov.querySelector('#gwCpDelBtn').onclick = () => { ov.remove(); deleteCrosspostFolderById(folderId); };
  ov.querySelector('#gwCpCancelBtn').onclick = () => ov.remove();
}

(function bindCpFolderLongPress() {
  let lpTimer = null;
  let lpTriggered = false;
  let startX = 0, startY = 0;

  document.addEventListener('touchstart', e => {
    const row = e.target?.closest?.('.area-row[data-cpid]');
    if (!row || e.touches.length !== 1) return;
    const cpId = row.getAttribute('data-cpid');
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    lpTriggered = false;

    lpTimer = setTimeout(() => {
      lpTriggered = true;
      if (navigator.vibrate) navigator.vibrate(30);
      showCpFolderActionMenu(cpId);
    }, 500);
  }, { passive: true, capture: true });

  document.addEventListener('touchmove', e => {
    if (!lpTimer || e.touches.length !== 1) return;
    if (Math.abs(e.touches[0].clientX - startX) > 10 || Math.abs(e.touches[0].clientY - startY) > 10) {
      clearTimeout(lpTimer);
      lpTimer = null;
    }
  }, { passive: true, capture: true });

  document.addEventListener('touchend', e => {
    if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; }
    if (lpTriggered) {
      e.preventDefault();
      e.stopImmediatePropagation();
      lpTriggered = false;
    }
  }, { passive: false, capture: true });

  // На десктопе то же меню открывается по правому клику мыши по папке
  document.addEventListener('contextmenu', e => {
    const row = e.target?.closest?.('.area-row[data-cpid]');
    if (!row) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    showCpFolderActionMenu(row.getAttribute('data-cpid'));
  }, true);
})();
