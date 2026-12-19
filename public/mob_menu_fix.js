// Copyright (c) 2023-2026 Oleg Nazaroff 2:50/700
// SPDX-License-Identifier: AGPL-3.0-or-later

// Цепочки (треды) по-умолчанию отключены (0 - включены)
if (typeof echoThreadMode !== 'undefined') echoThreadMode = localStorage.getItem('gw_thread_mode') === '1';

const gwIsMob = () => window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
const gwIsMobTpl = () => gwIsMob() && !document.body.classList.contains('mob-tpl-default');
const gwIsMobSplit = () => gwIsMobTpl() && (document.body.classList.contains('split-h') || document.body.classList.contains('split-v'));
const gwIsVis = id => { const el = document.getElementById(id); return Boolean(el && !el.classList.contains('hidden')); };
const GW_SERVICE_IDS = ['aboutView', 'helpView', 'faqView', 'profileView', 'areafixView', 'outboxView', 'usersView', 'searchView', 'scoringView'];

window.syncGoldWebUiState = function() {
  const wasCompose = document.body.classList.contains('gw-compose-full');
  const inCompose = gwIsMobTpl() && gwIsVis('composeView');
  document.body.classList.toggle('gw-compose-full', inCompose);
  document.getElementById('btnMobCompose')?.classList.toggle('gw-hide-in-compose', inCompose);
  document.getElementById('btnMobSaveSend')?.classList.toggle('hidden', !inCompose);
  const dscBtn = document.getElementById('btnMobDiscard');
  if (dscBtn) {
    dscBtn.classList.toggle('hidden', !inCompose);
    if (inCompose && !wasCompose) {
      dscBtn.style.pointerEvents = 'none';
      setTimeout(() => { dscBtn.style.pointerEvents = ''; }, 350);
    }
  }

  const main = document.querySelector('main'), rightPane = document.getElementById('splitRightPane');
  let activeServiceId = null;
  for (const id of GW_SERVICE_IDS) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (!el.classList.contains('hidden')) {
      activeServiceId = id;
      if (main && el.parentElement !== main) main.insertBefore(el, main.firstChild);
      el.style.setProperty('display', 'block', 'important');
      el.style.setProperty('width', '100%', 'important');
      el.style.setProperty('flex', '1 1 auto', 'important');
      el.style.setProperty('overflow-y', 'auto', 'important');
      el.style.setProperty('z-index', '85', 'important');
    } else if (rightPane && el.parentElement === main) {
      el.style.removeProperty('display');
      rightPane.appendChild(el);
    }
  }
  const hideSplits = Boolean(activeServiceId);
  document.getElementById('splitLeftPane')?.classList.toggle('gw-temp-hide', hideSplits);
  document.getElementById('splitResizer')?.classList.toggle('gw-temp-hide', hideSplits);
  document.getElementById('splitRightPane')?.classList.toggle('gw-temp-hide', hideSplits);

  const inAreasRoot = gwIsMobTpl() && !hideSplits && !inCompose && gwIsVis('areasView') && !gwIsVis('areaMsgsView') && !gwIsVis('netmailView');
  document.body.classList.toggle('gw-mob-areas-full', inAreasRoot);
  if (inAreasRoot && typeof updateOfflineCacheBadge === 'function') updateOfflineCacheBadge('all');

  const areaEl = document.getElementById('gwMobBrandArea'), arrowEl = document.getElementById('gwMobBrandArrowSvg');
  let lbl = '';
  let statusBadgeHtml = '';
  const fmtAreaBadge = aObj => {
    if (!aObj || aObj.is_virtual || aObj.is_drafts) return '';
    return aObj.can_write === false
      ? ' <span style="color:var(--red, #ff6b6b);font-weight:normal;">[RO]</span>'
      : ' <span style="color:var(--green, #4caf50);font-weight:normal;">[RW]</span>';
  };
  if (gwIsMobTpl()) {
    const map = { aboutView: 'О программе', helpView: 'Помощь', faqView: 'FAQ', profileView: 'Профиль', areafixView: 'Подписка', searchView: 'Поиск' };
    const openMsg = (gwIsVis('readView') && typeof currentMsgs !== 'undefined' && Array.isArray(currentMsgs) && typeof currentMsgIdx === 'number')
      ? currentMsgs[currentMsgIdx]
      : null;
    if (activeServiceId && map[activeServiceId]) lbl = map[activeServiceId];
    else if (inAreasRoot) lbl = 'Все эхи';
    else if (gwIsVis('netmailView') || (inCompose && typeof composeMode !== 'undefined' && composeMode === 'netmail')) lbl = 'NETMAIL';
    else if (openMsg && (openMsg.area_name || (typeof currentArea !== 'undefined' && currentArea?.is_virtual))) {
      let rObj = null;
      if (typeof areas !== 'undefined' && Array.isArray(areas)) {
        if (openMsg.echoarea_id && Number(openMsg.echoarea_id) > 0) {
          rObj = areas.find(a => Number(a.id) === Number(openMsg.echoarea_id)) || null;
        }
        if (!rObj && openMsg.area_name && !String(openMsg.area_name).startsWith('#')) {
          rObj = areas.find(a => String(a.name).toUpperCase() === String(openMsg.area_name).toUpperCase()) || null;
        }
      }
      let rName = rObj ? rObj.name : (openMsg.area_name || '');
      if (!rName || String(rName).startsWith('#')) {
        if (openMsg.mode === 'netmail' || openMsg._src === 'netmail') rName = 'NETMAIL';
        else {
          const am = String(openMsg.message || openMsg.text || '').match(/^AREA:\s*([^\r\n]+)/im);
          if (am) rName = am[1].trim();
        }
      }
      if (!rObj && rName && typeof areas !== 'undefined' && Array.isArray(areas)) {
        rObj = areas.find(a => String(a.name).toUpperCase() === String(rName).toUpperCase()) || null;
      }
      lbl = rName || currentArea?.name || '';
      statusBadgeHtml = fmtAreaBadge(rObj);
    } else if (typeof currentArea !== 'undefined' && currentArea?.name) {
      lbl = currentArea.name;
      const aObj = (!currentArea.is_virtual && !currentArea.is_drafts && typeof areas !== 'undefined' && Array.isArray(areas))
        ? (areas.find(a => Number(a.id) === Number(currentArea.id)) || currentArea)
        : null;
      statusBadgeHtml = fmtAreaBadge(aObj);
    } else if (gwIsVis('readView')) lbl = 'NETMAIL';
  }
  if (areaEl) {
    areaEl.innerHTML = lbl ? (esc(lbl) + statusBadgeHtml) : '';
    areaEl.classList.toggle('hidden', !lbl);
  }
  if (arrowEl) arrowEl.classList.toggle('gw-hide-root-arrow', inAreasRoot || !lbl);
};

const _origSwitchTab = window.switchTab;
window.switchTab = async function(tab) {
  const res = _origSwitchTab ? await _origSwitchTab.apply(this, arguments) : undefined;
  if (tab === 'about' && typeof openAbout === 'function') openAbout();
  window.syncGoldWebUiState();
  return res;
};
const _origHideAll = window.hideAllViews;
window.hideAllViews = function() { const r = _origHideAll ? _origHideAll.apply(this, arguments) : undefined; window.syncGoldWebUiState(); return r; };
const _origOpenSearch = window.openSearchView;
window.openSearchView = function() { const r = _origOpenSearch ? _origOpenSearch.apply(this, arguments) : undefined; window.syncGoldWebUiState(); return r; };

function gwPlaceSubmenu(sub, btn) {
  const sm = document.getElementById('settingsMenu');
  if (!sub || !sm || sub.classList.contains('hidden')) return;
  if (sub.parentElement !== document.body) document.body.appendChild(sub);
  sub.classList.add('gw-portal-sub');
  const mr = sm.getBoundingClientRect();
  const br = (btn || sm).getBoundingClientRect();
  const subW = Math.max(sub.offsetWidth, 165);
  const subH = Math.max(sub.offsetHeight, 130);

  // Если слева от меню хватает места — ставим слева, иначе прижимаем к левому краю с отступом 8px
  const leftPos = (mr.left - subW - 4 >= 8) ? (mr.left - subW - 4) : 8;
  sub.style.setProperty('left', Math.round(leftPos) + 'px', 'important');
  sub.style.setProperty('right', 'auto', 'important');

  const topPos = Math.min(window.innerHeight - subH - 8, Math.max(48, Math.round(br.top || mr.top)));
  sub.style.setProperty('top', topPos + 'px', 'important');
  sub.style.setProperty('bottom', 'auto', 'important');
}
//  } else {
//    sub.style.setProperty('bottom', Math.max(8, Math.round(window.innerHeight - br.bottom)) + 'px', 'important');
//    sub.style.setProperty('top', 'auto', 'important');
//  }
//}

const _origToggleMenu = window.toggleSettingsMenu;
window.toggleSettingsMenu = function() {
  const r = _origToggleMenu ? _origToggleMenu.apply(this, arguments) : undefined;
  const sm = document.getElementById('settingsMenu');
  if (!sm || sm.classList.contains('hidden')) {
    document.getElementById('layoutSubmenu')?.classList.add('hidden');
    document.getElementById('aboutSubmenu')?.classList.add('hidden');
  } else requestAnimationFrame(() => {
    if (sm.parentElement !== document.body) document.body.appendChild(sm);
    sm.classList.add('gw-portal-menu');
    const topPx = Math.max(44, Math.round((document.getElementById('btnSettings')?.getBoundingClientRect().bottom || 46) + 4));
    sm.style.setProperty('top', topPx + 'px', 'important');
    sm.style.setProperty('right', '0px', 'important');
    sm.style.setProperty('max-height', (window.innerHeight - topPx - 8) + 'px', 'important');
    const tb = document.querySelector('#readView .toolbar');
    let rWrap = document.getElementById('mobReadMenuActions');
    if (!rWrap && tb) { rWrap = Object.assign(document.createElement('div'), { id: 'mobReadMenuActions' }); rWrap.style.cssText = 'display:flex;flex-direction:column;gap:3px;border-bottom:1px solid var(--border);padding-bottom:4px;margin-bottom:4px;'; sm.insertBefore(rWrap, sm.firstChild); }
    if (rWrap && tb) {
      const act = gwIsMob() && document.body.classList.contains('split-h') && gwIsVis('readView');
      rWrap.classList.toggle('hidden', !act); rWrap.innerHTML = '';
      if (act) [/ответить/i, /переслать/i, /новое/i, /повторить/i, /новым|непрочитан/i, /список/i, /пред/i, /след/i].forEach(rx => {
        const b = [...tb.querySelectorAll('button')].find(x => rx.test(x.textContent) && !x.classList.contains('hidden'));
        if (b) { const c = Object.assign(document.createElement('button'), { type: 'button', textContent: b.textContent.replace(/^[←→\s]+|[←→\s]+$/g, '').trim(), onclick: e => { e.stopPropagation(); closeSettingsMenu(); b.click(); } }); c.style.cssText = 'text-align:left;width:100%;margin:0;color:var(--cyan);'; rWrap.appendChild(c); }
      });
    }
  });
  return r;
};

window.toggleAboutSubmenu = function(e) {
  if (e) e.stopPropagation();
  document.getElementById('layoutSubmenu')?.classList.add('hidden');
  const sub = document.getElementById('aboutSubmenu'), btn = document.getElementById('btnAboutSubmenu');
  if (!sub) return;
  const open = sub.classList.contains('hidden');
  sub.classList.toggle('hidden', !open); btn?.classList.toggle('active', open);
  if (open) requestAnimationFrame(() => gwPlaceSubmenu(sub, btn));
};

const _origSyncMenu = window.syncSettingsMenuState;
window.syncSettingsMenuState = function() {
  if (_origSyncMenu) _origSyncMenu.apply(this, arguments);
  const vb = document.getElementById('btnMenuViewMode'); if (vb) vb.style.setProperty('color', '#ffffff', 'important');
  const tb = document.getElementById('btnMenuThreadMode'); if (tb && typeof echoThreadMode !== 'undefined') { tb.textContent = 'Цепочки: ' + (echoThreadMode ? 'Вкл' : 'Выкл'); tb.classList.toggle('active', Boolean(echoThreadMode)); }
  const lBtn = document.getElementById('btnLayoutSubmenu'), lSub = document.getElementById('layoutSubmenu');
  if (lBtn && lSub && !lBtn._b) { lBtn._b = true; lBtn.onclick = e => { e.stopPropagation(); document.getElementById('aboutSubmenu')?.classList.add('hidden'); const o = lSub.classList.contains('hidden'); lSub.classList.toggle('hidden', !o); if (o) requestAnimationFrame(() => gwPlaceSubmenu(lSub, lBtn)); }; }
};
const _origCloseMenu = window.closeSettingsMenu;
window.closeSettingsMenu = function() { document.getElementById('layoutSubmenu')?.classList.add('hidden'); document.getElementById('aboutSubmenu')?.classList.add('hidden'); if (_origCloseMenu) _origCloseMenu.apply(this, arguments); };

function gwFormatListAndActive() {
  const isH2 = gwIsMob() && document.body.classList.contains('split-h') && (localStorage.getItem('gw_split_type') || '2') === '2';
  const stripA = s => String(s || '').replace(/\(\s*\d+:\d+\/\d+(?:\.\d+)?(?:@[^)]+)?\s*\)/g, '').replace(/\b\d+:\d+\/\d+(?:\.\d+)?(?:@\S+)?/g, '').replace(/\s{2,}/g, ' ').trim();
  if (isH2) {
    document.querySelectorAll('#msgsList .msg-row, #netmailList .msg-row').forEach(row => {
      if (row.dataset.gwSplith2 === '1') return;
      const subjEl = row.querySelector('.msg-subj'), descEls = row.querySelectorAll('.area-desc');
      if (!subjEl || descEls.length < 2) return;
      let dt = descEls[descEls.length - 1].textContent.trim();
      const om = (row.getAttribute('onclick') || '').match(/openMessage\(\s*(\d+)\s*,\s*['"](echo|netmail)['"]/);
      if (om) {
        const list = om[2] === 'netmail' ? (typeof netmailMsgs !== 'undefined' ? netmailMsgs : []) : (typeof currentMsgs !== 'undefined' ? currentMsgs : []);
        const ts = Number(list[Number(om[1])]?.date || 0);
        if (ts) { const d = new Date(ts < 1e12 ? ts * 1000 : ts); if (!isNaN(d.getTime())) dt = d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
      }
      const pts = (descEls[0].textContent || '').split(/→|->/), fn = stripA(pts[0]), tn = stripA(pts.slice(1).join('→'));
      row.dataset.gwSplith2 = '1';
      row.style.cssText += ';display:flex !important;flex-direction:column !important;align-items:stretch !important;gap:2px !important;';
      const tL = Object.assign(document.createElement('div'), { style: 'display:flex;align-items:baseline;justify-content:space-between;gap:8px;width:100%;min-width:0;' });
      subjEl.style.cssText = 'flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:0;';
      const dS = Object.assign(document.createElement('span'), { className: 'area-desc', textContent: dt, style: 'flex:0 0 auto;white-space:nowrap;margin-left:auto;text-align:right;font-variant-numeric:tabular-nums;min-width:16.5ch;' });
      tL.append(subjEl, dS);
      const bL = Object.assign(document.createElement('div'), { className: 'area-desc', textContent: tn ? (fn + ' -> ' + tn) : fn, style: 'width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:0;' });
      row.innerHTML = ''; row.append(tL, bL);
    });
  }
  document.querySelectorAll('#msgsList .msg-row.gw-active-msg, #netmailList .msg-row.gw-active-msg').forEach(el => { el.classList.remove('gw-active-msg'); el.style.removeProperty('background'); el.style.removeProperty('background-color'); el.style.removeProperty('color'); el.querySelectorAll('*').forEach(c => c.style.removeProperty('color')); });
  const idx = typeof currentMsgIdx === 'number' ? currentMsgIdx : -1;
  if (idx >= 0 && (document.body.classList.contains('split-h') || document.body.classList.contains('split-v'))) {
    const ar = document.querySelector(((typeof currentArea !== 'undefined' && currentArea) ? '#msgsList' : '#netmailList') + ' .msg-row[onclick*="openMessage(' + idx + ',"]');
    if (ar) {
      ar.classList.add('gw-active-msg');
      ar.style.setProperty('background', '#888888', 'important');
      ar.style.setProperty('color', '#000000', 'important');
      ar.querySelectorAll('*').forEach(c => c.style.setProperty('color', '#000000', 'important'));
      if (!window._gwSkipScrollIntoView) {
//        ar.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // до 18.12
      }
    }
  }
}

let _needTop = false;
['openArea', 'openSentArea', 'openCrosspostArea', 'openDraftsArea', 'openStarredArea'].forEach(fn => { const o = window[fn]; if (typeof o === 'function') window[fn] = async function() { _needTop = true; const r = await o.apply(this, arguments); window.syncGoldWebUiState(); return r; }; });
const _oRA = window.renderAreaMsgs;
window.renderAreaMsgs = function() { const r = _oRA ? _oRA.apply(this, arguments) : undefined; gwFormatListAndActive(); _needTop = false; return r; };
window.setNmFilter = function() {};
const _oRN = window.renderNetmail;
window.renderNetmail = function() { if (typeof nmFilterMode !== 'undefined') nmFilterMode = 'all'; const r = _oRN ? _oRN.apply(this, arguments) : undefined; gwFormatListAndActive(); return r; };
const _oOM = window.openMessage;
window.openMessage = async function() { const r = _oOM ? await _oOM.apply(this, arguments) : undefined; gwFormatListAndActive(); window.syncGoldWebUiState(); return r; };
const _oAV = window.applyViewMode;
window.applyViewMode = function(mode) {
  const cur = mode || localStorage.getItem('gw_view_mode') || 'full', sType = localStorage.getItem('gw_split_type') === '1' ? '1' : '2';
  document.querySelectorAll('#readView .toolbar button').forEach(b => { if (/список/i.test(b.textContent)) b.classList.add('gw-btn-back-list'); });
  document.querySelectorAll('#areaMsgsView button').forEach(b => { if (/обновить/i.test(b.textContent)) b.classList.add('gw-btn-area-refresh'); if (/назад\s+к\s+эхам/i.test(b.textContent)) b.classList.add('gw-btn-back-areas'); });
  const r = _oAV ? _oAV.apply(this, arguments) : undefined;
  document.body.classList.remove('split-mode-1', 'split-mode-2');
  if (cur !== 'full') document.body.classList.add('split-mode-' + sType);
  gwFormatListAndActive(); window.syncGoldWebUiState(); return r;
};
// блок выбора шрифта новый
const _oTF = window.toggleFontPanel;
window.toggleFontPanel = function() {
  const r = _oTF ? _oTF.apply(this, arguments) : undefined;
  const fp = document.getElementById('fontPanel');
  if (fp && !fp.classList.contains('hidden')) {
    if (fp.parentElement !== document.body) document.body.appendChild(fp);
    fp.style.cssText =
      'position:fixed !important;' +
      'top:54px !important;' +
      'left:50% !important;' +
      'transform:translateX(-50%) !important;' +
      'z-index:99980 !important;' +
      'width:min(440px, calc(100vw - 16px)) !important;' +
      'max-height:calc(100dvh - 64px) !important;' +
      'overflow-y:auto !important;' +
      'margin:0 !important;' +
      'box-shadow:0 12px 36px rgba(0, 0, 0, 0.88) !important;';
  }
  return r;
};
// конец блока выбора шрифта
const _oOC = window.openComposer;
window.openComposer = function() {
  const r = _oOC ? _oOC.apply(this, arguments) : undefined; window.syncGoldWebUiState();
  const cv = document.getElementById('composeView'), meta = cv?.querySelector('.compose-meta');
  if (cv && gwIsMobTpl()) {
    cv.classList.remove('gw-slide-in'); void cv.offsetWidth; cv.classList.add('gw-slide-in');
    if (meta) {
      let fR = document.getElementById('mobCompFromRow') || Object.assign(document.createElement('div'), { id: 'mobCompFromRow', style: 'display:flex;align-items:center;gap:6px;margin-bottom:2px;' });
      if (!fR.parentNode) meta.insertBefore(fR, meta.firstChild);
      const pa = (typeof currentUser !== 'undefined' && currentUser) ? (currentUser.post_ftn_address || currentUser.ftn_address || '') : '';
      const fn = document.getElementById('compFromName')?.value || (typeof currentUser !== 'undefined' && currentUser ? currentUser.ftn_name : '');
      fR.innerHTML = '<span class="lbl" style="width:52px;flex-shrink:0;">From:</span><span style="color:var(--text);font-weight:bold;">' + esc(fn) + '</span><span style="color:var(--cyan);font-size:0.9em;">' + esc(pa) + '</span>';
      let aR = document.getElementById('mobCompAreaRow') || Object.assign(document.createElement('div'), { id: 'mobCompAreaRow', style: 'display:flex;align-items:center;gap:6px;margin-top:2px;' });
      if (!aR.parentNode) meta.appendChild(aR);
      aR.innerHTML = '<span class="lbl" style="width:52px;flex-shrink:0;">Area:</span><span style="color:var(--gold);font-weight:bold;">' + esc((typeof composeMode !== 'undefined' && composeMode === 'netmail') ? 'NETMAIL' : (currentArea?.name || '')) + '</span>';
    }
  }
  return r;
};
const _oCC = window.cancelCompose; window.cancelCompose = async function() { const r = _oCC ? await _oCC.apply(this, arguments) : undefined; window.syncGoldWebUiState(); return r; };
const _oSM = window.submitMessage; window.submitMessage = async function() { const r = _oSM ? await _oSM.apply(this, arguments) : undefined; window.syncGoldWebUiState(); return r; };

window.gwDiscardComposeWithoutDraft = async function(e) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  if (!gwIsVis('composeView') || document.getElementById('gwDiscardModal')) return;
  const ok = await new Promise(res => {
    document.getElementById('gwDiscardModal')?.remove();
    const ov = Object.assign(document.createElement('div'), { id: 'gwDiscardModal', style: 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,0.75);display:flex;align-items:center;justify-content:center;padding:16px;' });
    ov.innerHTML = '<div style="background:#242836;border:1px solid #4c5675;border-radius:8px;padding:18px 16px;max-width:320px;width:100%;text-align:center;"><div style="color:#fff;font-weight:bold;margin-bottom:16px;">Точно удалить навсегда?</div><div style="display:flex;gap:12px;"><button type="button" id="gwDY" style="flex:1;padding:10px 0;background:#8f2424 !important;border-color:#ff6b6b !important;color:#fff !important;font-weight:bold;">Да</button><button type="button" id="gwDN" style="flex:1;padding:10px 0;background:#2f3547 !important;border-color:#596487 !important;color:#fff !important;">Нет</button></div></div>';
    document.body.appendChild(ov);
    ov.querySelector('#gwDY').onclick = () => { ov.remove(); res(true); };
    ov.querySelector('#gwDN').onclick = () => { ov.remove(); res(false); };
  });
  if (!ok) return;
  if (typeof replyQuoteBlocks !== 'undefined') replyQuoteBlocks = [];
  if (document.getElementById('compText')) document.getElementById('compText').value = '';
  if (typeof activeDraftId !== 'undefined' && activeDraftId && typeof idbDeleteDraft === 'function') { await idbDeleteDraft(activeDraftId); activeDraftId = null; }
  document.getElementById('composeView')?.classList.add('hidden');
  window.syncGoldWebUiState();
};

document.addEventListener('DOMContentLoaded', () => {
  const hdr = document.querySelector('header'), brand = hdr?.querySelector('.brand'), sb = document.getElementById('btnMobSearch');
  const np = document.getElementById('netStatus'), sy = document.getElementById('btnSyncOffline');
  if (hdr && np && sy && !document.getElementById('gwStatusCacheCol')) {
    const col = Object.assign(document.createElement('div'), { id: 'gwStatusCacheCol' });
    np.parentNode.insertBefore(col, np); col.append(np, sy); sy.addEventListener('click', e => e.stopPropagation());
  }

      if (brand && !brand.dataset.gwReady) {
    brand.dataset.gwReady = '1';
    brand.classList.add('gw-brand-back-zone');
    const _t = localStorage.getItem('gw_active_brand') || 'FidoCat';

    brand.querySelectorAll('.fc-brand-title, #gwDeskBrandText, #gwMobBrandCol, #gwMobBrandArrowSvg').forEach(el => {
      if (el.classList.contains('fc-brand-title')) el.style.display = 'none';
      else el.remove();
    });
    [...brand.childNodes].forEach(n => { if (n.nodeType === 3 && n.textContent.trim()) n.textContent = ''; });

    const ar = Object.assign(document.createElement('div'), { id: 'gwMobBrandArrowSvg', innerHTML: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="square"><line x1="20" y1="12" x2="5" y2="12"/><polyline points="12 5 5 12 12 19"/></svg>' });
    const tc = Object.assign(document.createElement('div'), { id: 'gwMobBrandCol' });
    const tt = Object.assign(document.createElement('div'), { id: 'gwMobBrandTitle', textContent: _t });
    const ta = Object.assign(document.createElement('div'), { id: 'gwMobBrandArea' });
    tc.append(tt, ta);
    brand.insertBefore(tc, brand.firstChild);
    brand.insertBefore(ar, brand.firstChild);
  }

// поведение "конверта" в шапке
  if (hdr && sb) {
    const env = Object.assign(document.createElement('button'), {
      id: 'btnMobCompose',
      type: 'button',
      innerHTML: '<svg viewBox="0 0 24 24" width="34" height="34" fill="none"><rect x="1.5" y="4" width="21" height="16" rx="2.5" fill="#ffffff" stroke="#000000" stroke-width="2.2"/><path d="M2.2 19.2 L9.5 12.2 M21.8 19.2 L14.5 12.2" stroke="#000000" stroke-width="2.2" stroke-linecap="round"/><path d="M2.2 4.8 L10.7 12.8 Q12 14 13.3 12.8 L21.8 4.8" fill="#ffffff" stroke="#000000" stroke-width="2.2" stroke-linecap="round"/></svg>'
    });
    env.style.webkitUserSelect = 'none';
    env.style.userSelect = 'none';
    env.style.webkitTouchCallout = 'none';

    const openNewInCurrentArea = () => {
      const inRealEcho = typeof currentArea !== 'undefined' && currentArea && !currentArea.is_virtual && !currentArea.is_drafts;
      if (inRealEcho) {
        if (currentArea.can_write === false) {
          if (typeof showToast === 'function') showToast('Эха ' + currentArea.name + ' только для чтения [RO]', true);
          return;
        }
        if (typeof openComposer === 'function') {
          openComposer('echo', null);
          const toInp = document.getElementById('compToName');
          if (toInp) toInp.value = 'All';
        }
      } else if (typeof openComposer === 'function') {
        openComposer('netmail', null);
      }
    };

// short tap
    const handleShortComposeTap = () => {
      // Если открыто конкретное сообщение на чтение — короткий тап отвечает на него
      if (gwIsVis('readView') && typeof replyCurrent === 'function') {
        replyCurrent();
        return;
      }
      // Если мы в списке сообщений эхи (или в списке эх) — короткий тап создаёт новое сообщение
      openNewInCurrentArea();
    };
// END short tap

// long tap
    const handleLongComposeTap = () => {
      const inRealEcho = typeof currentArea !== 'undefined' && currentArea && !currentArea.is_virtual && !currentArea.is_drafts && (gwIsVis('readView') || gwIsVis('areaMsgsView'));
      if (inRealEcho) {
        if (navigator.vibrate) navigator.vibrate(30);
        openNewInCurrentArea();
      } else {
        handleShortComposeTap();
      }
    };

    let lpTimer = null;
    let lpFired = false;

    env.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      lpFired = false;
      lpTimer = setTimeout(() => {
        lpFired = true;
        handleLongComposeTap();
      }, 480);
    });

    env.addEventListener('pointerup', e => {
      e.preventDefault();
      e.stopPropagation();
      if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; }
      if (!lpFired) handleShortComposeTap();
    });

    env.addEventListener('pointercancel', () => {
      if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; }
    });

    env.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
    });

    env.addEventListener('contextmenu', e => e.preventDefault());
// END long tap
// END поведение "конверта" в шапке

// создание кнопки Discard
    const sav = Object.assign(document.createElement('button'), { id: 'btnMobSaveSend', type: 'button', className: 'hidden', innerHTML: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>', onclick: e => { e.stopPropagation(); if (typeof submitMessage === 'function') submitMessage(); } });
    const dsc = Object.assign(document.createElement('button'), {
      id: 'btnMobDiscard',
      type: 'button',
      className: 'hidden',
      innerHTML: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
      onclick: e => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        if (gwIsVis('composeView')) window.gwDiscardComposeWithoutDraft(e);
      }
    });

    sb.parentNode.insertBefore(env, sb); sb.parentNode.insertBefore(sav, sb); sb.parentNode.insertBefore(dsc, sb);
    sb.onclick = e => { e.stopPropagation(); if (typeof openSearchView === 'function') openSearchView(); };
  }
  document.addEventListener('click', e => {
    if (!e.target?.closest?.('header .brand') || !gwIsMobTpl()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (gwIsVis('composeView') && typeof cancelCompose === 'function') { cancelCompose(); return; }
    if (gwIsVis('areaMsgsView') || gwIsVis('netmailView')) { document.getElementById('areaMsgsView')?.classList.add('hidden'); document.getElementById('netmailView')?.classList.add('hidden'); document.getElementById('areasView')?.classList.remove('hidden'); window.syncGoldWebUiState(); return; }
    if (typeof switchTab === 'function') switchTab('areas');
  }, true);
  
  let gwSwipeX = 0, gwSwipeY = 0, gwSwiping = false, gwSwipeInHeader = false;
  document.addEventListener('touchstart', e => {
    if (gwIsMobSplit() && e.touches.length === 1 && e.target?.closest?.('#readView')) {
      const x = e.touches[0].clientX;
      if (x <= 26 || x >= window.innerWidth - 26) { gwSwiping = false; return; }
      gwSwiping = true;
      gwSwipeX = x;
      gwSwipeY = e.touches[0].clientY;
      gwSwipeInHeader = Boolean(e.target?.closest?.('.msg-header'));
    } else {
      gwSwiping = false;
      gwSwipeInHeader = false;
    }
  }, { passive: true, capture: true });

  document.addEventListener('touchend', e => {
    if (!gwSwiping || !gwSwipeX || e.changedTouches.length !== 1 || !gwIsMobSplit()) return;
    const dx = e.changedTouches[0].clientX - gwSwipeX;
    const dy = e.changedTouches[0].clientY - gwSwipeY;
    const inHdr = gwSwipeInHeader;
    gwSwipeX = 0; gwSwipeY = 0; gwSwiping = false; gwSwipeInHeader = false;

    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    e.stopImmediatePropagation();

    if (inHdr) {
      // В шапке письма — листание вперёд/назад
      const isEcho = typeof currentArea !== 'undefined' && currentArea;
      const vis = [...document.querySelectorAll((isEcho ? '#msgsList' : '#netmailList') + ' .msg-row[onclick*="openMessage"]')].map(r => Number((r.getAttribute('onclick') || '').match(/openMessage\(\s*(\d+)/)?.[1] ?? -1)).filter(i => i >= 0);
      if (vis.length && typeof openMessage === 'function') {
        const p = vis.indexOf(currentMsgIdx);
        openMessage(vis[Math.min(vis.length - 1, Math.max(0, (p < 0 ? 0 : p) + (dx > 0 ? 1 : -1)))], isEcho ? 'echo' : 'netmail');
      }
    } else if (dx < 0) {
      // В теле письма — возврат к списку эх
      document.getElementById('areaMsgsView')?.classList.add('hidden');
      document.getElementById('netmailView')?.classList.add('hidden');
      document.getElementById('areasView')?.classList.remove('hidden');
      if (typeof window.syncGoldWebUiState === 'function') window.syncGoldWebUiState();
    }
  }, { passive: true, capture: true });
  window.syncGoldWebUiState();
});

// 1. Добавление пункта про зависание тоссинга в FAQ
function ensureFaqTossingItem() {
  const faqCard = document.querySelector('#faqView .card') || document.getElementById('faqView');
  if (faqCard && !document.getElementById('gwFaqJnodeTossing')) {
    const item = Object.assign(document.createElement('div'), { id: 'gwFaqJnodeTossing' });
    item.style.cssText = 'margin-top:10px;padding-top:8px;border-top:1px dashed var(--border);';
    item.innerHTML = '<div style="color:var(--gold);font-weight:bold;">В: Сеть есть - индикатор "онлайн" горит, но письма не уходят, висят со значком песочных часов и надписью "Тоссинг".</div><div style="margin-top:4px;">О: Проверьте работоспособность серверной части jNode. База сообщений доступна даже если jNode "лежит" или потеряла связь с базой.</div>';
    faqCard.appendChild(item);
  }
}

// 2. Нетмейл по умолчанию: всегда показываем весь список ([ВХ] и [ИСХ]), не скрывая прочитанные
const _origLoadNm = window.loadNetmail;
if (typeof _origLoadNm === 'function') {
  window.loadNetmail = async function() {
    if (typeof nmFilterMode !== 'undefined') nmFilterMode = 'all';
    if (typeof nmOnlyUnread !== 'undefined') nmOnlyUnread = false;
    const res = await _origLoadNm.apply(this, arguments);
    if (typeof renderNetmail === 'function') renderNetmail();
    return res;
  };
}
const _origRenderNmFull = window.renderNetmail;
window.renderNetmail = function() {
  if (typeof nmFilterMode !== 'undefined') nmFilterMode = 'all';
  if (typeof nmOnlyUnread !== 'undefined') nmOnlyUnread = false;
  return _origRenderNmFull ? _origRenderNmFull.apply(this, arguments) : undefined;
};

// 3. Запоминание эх модератора в localStorage
const _origOpenProf = window.openProfile;
if (typeof _origOpenProf === 'function') {
  window.openProfile = async function() {
    const r = await _origOpenProf.apply(this, arguments);
    const uid = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : 0;
    const modSel = document.getElementById('modAreaSelect');
    if (modSel) {
      const saved = localStorage.getItem('gw_mod_area_' + uid);
      if (saved && [...modSel.options].some(o => o.value === saved)) {
        modSel.value = saved;
        modSel.dispatchEvent(new Event('change'));
      }
      if (!modSel.dataset.gwSavedHook) {
        modSel.dataset.gwSavedHook = '1';
        modSel.addEventListener('change', () => localStorage.setItem('gw_mod_area_' + uid, modSel.value));
      }
    }
    return r;
  };
}

// 4. Обратный порядок логов (последние события сверху)
function reverseLogContainer(el) {
  if (!el) return;
  const raw = (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') ? el.value : el.textContent;
  const lines = String(raw || '').split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return;
  // Если первая строка старше последней по дате в начале строки — переворачиваем
  if (lines[0] < lines[lines.length - 1]) {
    const rev = lines.reverse().join('\n');
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') el.value = rev;
    else el.textContent = rev;
  }
}

['loadLogs', 'openLogs', 'refreshLogs', 'showLogs'].forEach(fn => {
  const orig = window[fn];
  if (typeof orig === 'function') {
    window[fn] = async function() {
      const r = await orig.apply(this, arguments);
      ['logsOutput', 'logOutput', 'serverLogs', 'watchdogLogs'].forEach(id => reverseLogContainer(document.getElementById(id)));
      return r;
    };
  }
});

const _origSwitchTab2 = window.switchTab;
window.switchTab = async function(tab) {
  const r = _origSwitchTab2 ? await _origSwitchTab2.apply(this, arguments) : undefined;
  if (tab === 'faq') ensureFaqTossingItem();
  if (tab === 'netmail' && typeof loadNetmail === 'function') await loadNetmail();
  return r;
};

document.addEventListener('DOMContentLoaded', () => {
  ensureFaqTossingItem();
  ['logsOutput', 'logOutput', 'serverLogs', 'watchdogLogs'].forEach(id => reverseLogContainer(document.getElementById(id)));
});

// 2. Автосохранение списка эх в "Я модератор" сразу при переключении чекбокса (без риска забыть нажать Сохранить)
const _origToggleMod = window.onToggleModAreaCb;
window.onToggleModAreaCb = function(up, cb) {
  if (typeof _origToggleMod === 'function') _origToggleMod.apply(this, arguments);
  if (typeof saveProfile === 'function') saveProfile();
};

// 1. Вставка "Памятки для веб-пойнтов" в конец раздела Помощь (после динамической отрисовки #helpView)
function injectWebpointMemoIntoHelp() {
  document.getElementById('afMemoBody')?.closest('.card')?.remove();
  const hv = document.getElementById('helpView');
  if (!hv || document.getElementById('gwHelpWebpointMemo')) return;
  const memo = Object.assign(document.createElement('div'), { id: 'gwHelpWebpointMemo', className: 'card' });
  memo.style.cssText = 'border-left:3px solid var(--cyan);line-height:1.45;margin-top:10px;';
  memo.innerHTML = '<div style="font-weight:bold;color:var(--gold);margin-bottom:6px;">Памятка для веб-пойнтов</div>' +
    '• Читать все эхи на узле через FidoCat можно сразу, но <b>подписка (<code>+ИМЯ.ЭХИ</code>) нужна, чтобы тоссер jNode разрешал вам писать в эту эху</b>.<br/>' +
    '• Пока вы работаете только через браузер, держите включённым <b>Web-режим</b> в разделе Подписка (<code>nooutbound=true</code> в <code>linkoptions</code> PostgreSQL), чтобы узел не копил невостребованные пакеты в <code>echomailawait</code>.';
  hv.appendChild(memo);
}

const _origSwitchTabHelp = window.switchTab;
window.switchTab = async function(tab) {
  const r = _origSwitchTabHelp ? await _origSwitchTabHelp.apply(this, arguments) : undefined;
  if (tab === 'help') requestAnimationFrame(injectWebpointMemoIntoHelp);
  return r;
};

// 2. Перенос текста "Поиск по сообщениям..." в placeholder формы поиска и выход свайпом справа налево
const _origOpenSearchMob = window.openSearchView;
window.openSearchView = function() {
  const r = _origOpenSearchMob ? _origOpenSearchMob.apply(this, arguments) : undefined;
  const sv = document.getElementById('searchView');
  if (sv && gwIsMobTpl()) {
    const titleTxt = sv.querySelector('.toolbar span, .toolbar h3, .toolbar div')?.textContent?.trim() || 'Поиск по сообщениям...';
    const inp = sv.querySelector('input[type="text"], input[type="search"], input:not([type])');
    if (inp && titleTxt) inp.placeholder = titleTxt;
  }
  return r;
};

let _srchSwipeX = 0, _srchSwipeY = 0, _srchSwiping = false;
document.addEventListener('touchstart', e => {
  if (gwIsMobTpl() && gwIsVis('searchView') && e.touches.length === 1) {
    _srchSwiping = true; _srchSwipeX = e.touches[0].clientX; _srchSwipeY = e.touches[0].clientY;
  } else _srchSwiping = false;
}, { passive: true, capture: true });

document.addEventListener('touchend', e => {
  if (!_srchSwiping || !_srchSwipeX || e.changedTouches.length !== 1) return;
  const dx = e.changedTouches[0].clientX - _srchSwipeX, dy = e.changedTouches[0].clientY - _srchSwipeY;
  _srchSwipeX = 0; _srchSwipeY = 0; _srchSwiping = false;
  if (dx < -55 && Math.abs(dx) > Math.abs(dy) * 1.3 && typeof switchTab === 'function') {
    e.stopImmediatePropagation();
    switchTab('areas');
  }
}, { passive: true, capture: true });

// Гарантированная очистка кнопок Раздел 1/2 и скрытие Вертикальной раскладки на портретном телефоне
function enforceMobileLayoutSubmenu() {
  localStorage.setItem('gw_split_type', '2');
  const sub = document.getElementById('layoutSubmenu');
  const isPortraitPhone = (Math.min(window.innerWidth, screen.width || 999) <= 900) && (window.innerHeight > window.innerWidth) && window.matchMedia('(pointer: coarse)').matches;
  if (sub) {
    [...sub.querySelectorAll('button')].forEach(btn => {
      const t = (btn.textContent || '').trim();
      const oc = btn.getAttribute('onclick') || '';
      if (/раздел/i.test(t) || /split/i.test(oc) && /type/i.test(oc)) {
        btn.remove();
      } else if (/вертикальн/i.test(t) || oc.includes('split-v')) {
        btn.style.setProperty('display', isPortraitPhone ? 'none' : '', 'important');
      }
    });
  }
}

const _origToggleSettings2 = window.toggleSettingsMenu;
window.toggleSettingsMenu = function() {
  const r = _origToggleSettings2 ? _origToggleSettings2.apply(this, arguments) : undefined;
  enforceMobileLayoutSubmenu();
  requestAnimationFrame(enforceMobileLayoutSubmenu);
  return r;
};
document.addEventListener('DOMContentLoaded', enforceMobileLayoutSubmenu);
window.addEventListener('resize', enforceMobileLayoutSubmenu);

// Привязываем скрытие "Вертикально" на портретном телефоне к открытию самого подменю раскладки
document.addEventListener('click', e => {
  if (e.target?.closest?.('#btnLayoutSubmenu, #btnSettings')) {
    enforceMobileLayoutSubmenu();
    setTimeout(enforceMobileLayoutSubmenu, 0);
  }
}, true);

// В портретном режиме на телефоне цикл смены вида пропускает вертикальную раскладку (только Полный <-> Горизонтально)
const _origCycleViewMode = window.cycleViewMode;
window.cycleViewMode = function() {
  const isPortraitPhone = (Math.min(window.innerWidth, screen.width || 999) <= 900) && (window.innerHeight > window.innerWidth) && window.matchMedia('(pointer: coarse)').matches;
  if (isPortraitPhone && typeof applyViewMode === 'function') {
    const cur = localStorage.getItem('gw_view_mode') || 'full';
    applyViewMode(cur === 'full' ? 'split-h' : 'full');
    return;
  }
  if (typeof _origCycleViewMode === 'function') return _origCycleViewMode.apply(this, arguments);
};

// 1. Запоминаем ID открытого из списка черновика и гарантированно удаляем его по крестику (✕)
const _origResumeDraft = window.resumeDraft;
if (typeof _origResumeDraft === 'function') {
  window.resumeDraft = async function(draftId) {
    const res = await _origResumeDraft.apply(this, arguments);
    window.gwResumedDraftId = draftId || activeDraftId || null;
    if (window.syncGoldWebUiState) window.syncGoldWebUiState();
    return res;
  };
}

const _origDiscard = window.gwDiscardComposeWithoutDraft;
window.gwDiscardComposeWithoutDraft = async function(e) {
  if (!gwIsVis('composeView') || document.getElementById('gwDiscardModal')) return;
  const targetDraftId = window.gwResumedDraftId || (typeof activeDraftId !== 'undefined' ? activeDraftId : null);
  const wasInDrafts = typeof currentArea !== 'undefined' && currentArea && currentArea.is_drafts;
  if (typeof _origDiscard === 'function') await _origDiscard.apply(this, arguments);
  if (targetDraftId && typeof idbDeleteDraft === 'function') {
    await idbDeleteDraft(targetDraftId);
  }
  window.gwResumedDraftId = null;
  if (wasInDrafts && typeof openDraftsArea === 'function') {
    await openDraftsArea();
  }
};

// 2. При выходе в полноэкранный список эх ("Все эхи") сбрасываем текущую эху и сохраняем состояние навигации
const _origSyncStateNav = window.syncGoldWebUiState;
window.syncGoldWebUiState = function() {
  if (typeof _origSyncStateNav === 'function') _origSyncStateNav.apply(this, arguments);
  if (document.body.classList.contains('gw-mob-areas-full')) {
    if (typeof currentArea !== 'undefined') currentArea = null;
    if (typeof saveNavState === 'function') saveNavState({ view: 'areas' });
  }
};

// 2. Удаление черновика из IndexedDB и localStorage, даже если стоим на этом же сообщении
window.deleteDraftItem = async function(draftId) {
  if (typeof idbDeleteDraft === 'function') await idbDeleteDraft(draftId);
  const uid = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : 0;
  try {
    const key = 'gw_drafts_' + uid;
    const arr = JSON.parse(localStorage.getItem(key) || '[]').filter(x => x.draft_id !== draftId);
    localStorage.setItem(key, JSON.stringify(arr));
  } catch (e) {}
  if ((typeof activeDraftId !== 'undefined' && activeDraftId === draftId) || window.gwResumedDraftId === draftId) {
    if (typeof activeDraftId !== 'undefined') activeDraftId = null;
    window.gwResumedDraftId = null;
    document.getElementById('composeView')?.classList.add('hidden');
    if (window.syncGoldWebUiState) window.syncGoldWebUiState();
  }
  if (typeof openDraftsArea === 'function') await openDraftsArea();
  if (typeof renderAreas === 'function') renderAreas();
};

// Пересчёт непрочитанных в общем списке эх сразу после открытия любого сообщения
//const _origOpenMsgSyncAreas = window.openMessage;
//window.openMessage = async function(idx, source) {
//  const res = _origOpenMsgSyncAreas ? await _origOpenMsgSyncAreas.apply(this, arguments) : undefined;
//  if (typeof currentArea !== 'undefined' && currentArea && !currentArea.is_virtual && typeof areas !== 'undefined') {
//    const aObj = areas.find(a => Number(a.id) === Number(currentArea.id));
//    const fSet = typeof getEchoForcedUnreadSet === 'function' ? getEchoForcedUnreadSet(currentArea.id) : new Set();
//    if (aObj && typeof isEchoMsgUnread === 'function' && Array.isArray(currentMsgs)) {
//      aObj.unread_msgs = currentMsgs.filter(x => isEchoMsgUnread(x, aObj.last_read_id, fSet)).length;
//    }
//    if (typeof renderAreas === 'function') renderAreas();
//  }
//  return res;
//};

// Прямая кнопка "Пометить новым" для текущего открытого письма (эхи и Нетмейл)
//window.markCurrentUnread = async function(e) {
//  if (e && e.stopPropagation) e.stopPropagation();
//  const m = (typeof currentMsgs !== 'undefined' && Array.isArray(currentMsgs) && typeof currentMsgIdx === 'number') ? currentMsgs[currentMsgIdx] : null;
//  if (!m) return;
//  const uid = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : 0;
//  const isNm = !currentArea || m.mode === 'netmail' || String(m.area_name || '').toUpperCase() === 'NETMAIL';

//  if (isNm) {
//    if (typeof getReadNetmailSet === 'function') {
//      const s = getReadNetmailSet();
//      s.delete(Number(m.id));
//      localStorage.setItem('gw_read_nm_' + uid, JSON.stringify([...s].slice(-500)));
//    }
////
//    if (typeof syncNetmailReadToServer === 'function') syncNetmailReadToServer([...s].slice(-500));
////
//    if (typeof updateNetmailBadge === 'function') updateNetmailBadge();
//    if (typeof renderNetmail === 'function') renderNetmail();
//    if (typeof renderAreas === 'function') renderAreas();
//  } else {
//    const aId = Number(m.echoarea_id || currentArea.id);
//    const aObj = (typeof areas !== 'undefined' ? areas : []).find(x => Number(x.id) === aId);
//    const fSet = typeof getEchoForcedUnreadSet === 'function' ? getEchoForcedUnreadSet//(aId) : new Set();
//    fSet.add(Number(m.id));
//    if (typeof saveEchoForcedUnreadSet === 'function') saveEchoForcedUnreadSet(aId, fSet);
//
//    const curLr = Number(aObj?.last_read_id || currentArea?.last_read_id || 0);
//    const newLr = (curLr >= Number(m.id)) ? Math.max(0, Number(m.id) - 1) : curLr;
//    if (aObj) {
//      aObj.last_read_id = newLr;
//      aObj.unread_msgs = (typeof isEchoMsgUnread === 'function' && Array.isArray(currentMsgs))
//        ? currentMsgs.filter(x => isEchoMsgUnread(x, newLr, fSet)).length
//        : Math.max(1, Number(aObj.unread_msgs || 0) + 1);
//    }
//    if (currentArea && Number(currentArea.id) === aId) currentArea.last_read_id = newLr;
//    try { localStorage.setItem('gw_areas_cache_' + uid, JSON.stringify(areas)); } catch (err) {}
//
//    if (typeof api === 'function' && (typeof appIsOnline === 'undefined' || appIsOnline)) {
//      await api('/api/areas/' + aId + '/read', {
//        method: 'POST',
//        body: JSON.stringify({ last_id: newLr, unread_ids: [...fSet], force_reset: true //})
//      }).catch(() => {});
//    }
//    if (typeof renderAreaMsgs === 'function') renderAreaMsgs();
//    if (typeof renderAreas === 'function') renderAreas();
//  }
//
//  if (typeof showToast === 'function') showToast('Сообщение отмечено как новое');

  // В полноэкранном режиме возвращаемся в список сообщений, чтобы не переоткрывать письмо заново
//  const isSplit = document.body.classList.contains('split-v') || document.body.classList.contains('split-h');
//  if (!isSplit && typeof backFromRead === 'function') {
//    backFromRead();
//  }
//};

// Поиск кнопки "Пометить новым" по id в index.html
document.addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('btnReadMarkUnread');
  if (btn) btn.onclick = window.markCurrentUnread;
});

// Поиск кнопки "Пометить новым" по тексту кнопки
//document.addEventListener('DOMContentLoaded', () => {
//  const btn = document.getElementById('btnReadMarkUnread') || [...document.querySelectorAll('#readView .toolbar button')].find(b => /новым|непрочитан/i.test(b.textContent));
//  if (btn) btn.onclick = window.markCurrentUnread;
//});

// Поддержка подменю "Основные" (#SetMainSubmenu) по аналогии с "О программе" (#aboutSubmenu)
window.toggleSetMainSubmenu = function(e) {
  if (e) e.stopPropagation();
  document.getElementById('layoutSubmenu')?.classList.add('hidden');
  document.getElementById('aboutSubmenu')?.classList.add('hidden');
  document.getElementById('btnAboutSubmenu')?.classList.remove('active');
  const sub = document.getElementById('SetMainSubmenu'), btn = document.getElementById('btnSetMainSubmenu');
  if (!sub) return;
  const open = sub.classList.contains('hidden');
  sub.classList.toggle('hidden', !open);
  btn?.classList.toggle('active', open);
  if (open) requestAnimationFrame(() => gwPlaceSubmenu(sub, btn));
};

// Закрываем #SetMainSubmenu при открытии других подменю и при закрытии настроек
const _origToggleAboutForMain = window.toggleAboutSubmenu;
window.toggleAboutSubmenu = function(e) {
  document.getElementById('SetMainSubmenu')?.classList.add('hidden');
  document.getElementById('btnSetMainSubmenu')?.classList.remove('active');
  if (typeof _origToggleAboutForMain === 'function') return _origToggleAboutForMain.apply(this, arguments);
};

const _origToggleMenuForMain = window.toggleSettingsMenu;
window.toggleSettingsMenu = function() {
  const r = typeof _origToggleMenuForMain === 'function' ? _origToggleMenuForMain.apply(this, arguments) : undefined;
  const sm = document.getElementById('settingsMenu');
  if (!sm || sm.classList.contains('hidden')) {
    document.getElementById('SetMainSubmenu')?.classList.add('hidden');
    document.getElementById('btnSetMainSubmenu')?.classList.remove('active');
  }
  return r;
};

const _origCloseMenuForMain = window.closeSettingsMenu;
window.closeSettingsMenu = function() {
  document.getElementById('SetMainSubmenu')?.classList.add('hidden');
  document.getElementById('btnSetMainSubmenu')?.classList.remove('active');
  if (typeof _origCloseMenuForMain === 'function') return _origCloseMenuForMain.apply(this, arguments);
};

// Также закрываем #SetMainSubmenu при клике на кнопку выбора раскладки
document.addEventListener('click', e => {
  if (e.target?.closest?.('#btnLayoutSubmenu')) {
    document.getElementById('SetMainSubmenu')?.classList.add('hidden');
    document.getElementById('btnSetMainSubmenu')?.classList.remove('active');
  }
}, true);
