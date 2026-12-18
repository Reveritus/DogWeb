// Copyright (c) 2023-2026 Oleg Nazaroff 2:50/700
// SPDX-License-Identifier: AGPL-3.0-or-later
// Изолированный клиентский модуль управления ластридами (FidoCat 2.0)

(function initFidoCatLastReadCore() {
  const CORE_VER = '2.4.0';
  let lastWriteTs = 0;
  let undoTimeoutMs = 120000;

  function uid() {
    return (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : 0;
  }

  function markWrite() {
    lastWriteTs = Date.now();
    window.lastReadWriteTs = lastWriteTs;
  }

  function isNetmailItem(m) {
    if (!m) return false;
    return !currentArea || m.mode === 'netmail' || m._src === 'netmail' || String(m.area_name || '').toUpperCase() === 'NETMAIL';
  }

  function findRealAreaForMsg(m) {
    if (!m || !Array.isArray(areas)) return null;
    if (m.echoarea_id && Number(m.echoarea_id) > 0) {
      const byId = areas.find(a => Number(a.id) === Number(m.echoarea_id));
      if (byId) return byId;
    }
    let aName = String(m.area_name || '').trim().toUpperCase();
    if (!aName) {
      const am = String(m.message || m.text || '').match(/^AREA:\s*([^\r\n]+)/im);
      if (am) aName = am[1].trim().toUpperCase();
    }
    if (aName) {
      return areas.find(a => String(a.name).toUpperCase() === aName) || null;
    }
    return null;
  }

  function getCpMsgKey(m) {
    return String(m.msgid || (String(m.echoarea_id || 0) + '_' + String(m.id || 0)));
  }

  // --- 1. ХРАНИЛИЩЕ ИСКЛЮЧЕНИЙ И ТОЧЕЧНЫХ ПРОЧТЕНИЙ ---
  function getAreaEarlyReadSet(areaId) {
    try {
      const raw = JSON.parse(localStorage.getItem('gw_early_read_' + uid() + '_' + areaId) || '[]');
      return new Set((Array.isArray(raw) ? raw : []).map(Number).filter(n => n > 0));
    } catch (e) { return new Set(); }
  }

  function saveAreaEarlyReadSet(areaId, setObj) {
    const arr = [...setObj].map(Number).filter(n => n > 0).slice(-500);
    localStorage.setItem('gw_early_read_' + uid() + '_' + areaId, JSON.stringify(arr));
  }

  function saveEchoForcedLocal(areaId, setObj) {
    const arr = [...setObj].map(Number).filter(n => n > 0).slice(-500);
    localStorage.setItem('gw_unread_echo_' + uid() + '_' + areaId, JSON.stringify(arr));
  }

  window.getEchoForcedUnreadSet = function(areaId) {
    try {
      const raw = JSON.parse(localStorage.getItem('gw_unread_echo_' + uid() + '_' + areaId) || '[]');
      return new Set((Array.isArray(raw) ? raw : []).map(Number).filter(n => n > 0));
    } catch (e) { return new Set(); }
  };

  window.saveEchoForcedUnreadSet = function(areaId, setObj, skipSync) {
    const pos = new Set();
    const neg = new Set();
    for (const rawId of (setObj || [])) {
      const n = Number(rawId);
      if (n > 0) pos.add(n);
      else if (n < 0) neg.add(Math.abs(n));
    }
    saveEchoForcedLocal(areaId, pos);
    if (skipSync) saveAreaEarlyReadSet(areaId, neg);

    const aObj = (typeof areas !== 'undefined' ? areas : []).find(a => Number(a.id) === Number(areaId));
    const lr = aObj
      ? Number(aObj.last_read_id || 0)
      : (currentArea && Number(currentArea.id) === Number(areaId) ? Number(currentArea.last_read_id || 0) : 0);

    if (!skipSync && typeof appIsOnline !== 'undefined' && appIsOnline && typeof token !== 'undefined' && token && Number(areaId) > 0) {
      const syncArr = [...[...pos], ...[...getAreaEarlyReadSet(areaId)].map(id => -id)].slice(-5000);
      markWrite();
      api('/api/areas/' + areaId + '/read', {
        method: 'POST',
        body: JSON.stringify({ last_id: lr, unread_ids: syncArr })
      }).catch(() => {});
    }
  };

  // --- 2. ЕДИНАЯ ПРОВЕРКА НЕПРОЧИТАННОСТИ И НЕТМЕЙЛ ---
  window.isEchoMsgUnread = function(m, lastReadId, forcedSet, areaIdOverride) {
    if (!m || m.is_pending) return false;
    if (typeof getOwnMessageKind === 'function' && getOwnMessageKind(m) === 'self') return false;
    const id = Number(m.id || 0);
    const lr = Number(lastReadId || 0);
    const aId = Number(areaIdOverride || m.echoarea_id || (currentArea && !currentArea.is_virtual ? currentArea.id : 0));

    if (id <= lr) {
      return forcedSet ? forcedSet.has(id) : (aId ? window.getEchoForcedUnreadSet(aId).has(id) : false);
    }
    if (aId && getAreaEarlyReadSet(aId).has(id)) return false;
    return true;
  };

//  function getNetmailForcedUnreadSet() {
//    try {
//      const raw = JSON.parse(localStorage.getItem('gw_unread_nm_' + uid()) || '[]');
//      return new Set((Array.isArray(raw) ? raw : []).map(Number).filter(n => n > 0));
//    } catch (e) { return new Set(); }
//  }

//  function saveNetmailForcedUnreadSet(setObj) {
//    const arr = [...setObj].map(Number).filter(n => n > 0).slice(-500);
//    localStorage.setItem('gw_unread_nm_' + uid(), JSON.stringify(arr));
//  }

//  function getReadNetmailSet() {
//    try {
//      const raw = JSON.parse(localStorage.getItem('gw_read_nm_' + uid()) || '[]');
//      return new Set((Array.isArray(raw) ? raw : []).map(Number));
//    } catch (e) { return new Set(); }
//  }

//  function syncNetmailReadToServer(idsArray, isReadFlag) {
//    if (!appIsOnline || !token || !idsArray || !idsArray.length) return;
//    markWrite();
//    api('/api/netmail/read', {
//      method: 'POST',
//      body: JSON.stringify({ ids: idsArray, is_read: isReadFlag ? 1 : 0 })
//    }).catch(() => {});
//  }

//  function markNetmailRead(id, skipSync) {
//    const numId = Number(id);
//    if (!numId) return;
//    const rSet = getReadNetmailSet();
//    rSet.add(numId);
//    localStorage.setItem('gw_read_nm_' + uid(), JSON.stringify([...rSet].slice(-3000))//);
//    const fSet = getNetmailForcedUnreadSet();
//    if (fSet.has(numId)) {
//      fSet.delete(numId);
//      saveNetmailForcedUnreadSet(fSet);
//    }
//    if (!skipSync) syncNetmailReadToServer([numId], true);
//  }

  // --- 3. ЧТЕНИЕ СООБЩЕНИЯ И РАСЧЁТ СДВИГА LAST_ID ---
  async function advanceAreaReadState(areaId, msgId, areaMsgsList) {
    const aId = Number(areaId);
    const numId = Number(msgId);
    if (!aId || !numId) return;

    const aObj = (areas || []).find(a => Number(a.id) === aId);
    const prevLr = Number(aObj ? aObj.last_read_id : (currentArea && Number(currentArea.id) === aId ? currentArea.last_read_id : 0));

    const fSet = window.getEchoForcedUnreadSet(aId);
    const earlySet = getAreaEarlyReadSet(aId);

    const wasForced = fSet.has(numId);
    if (wasForced) fSet.delete(numId);

    let newLr = prevLr;
    let changed = wasForced;

    if (numId > prevLr) {
      if (!earlySet.has(numId)) {
        earlySet.add(numId);
        changed = true;
      }

      const known = [...(Array.isArray(areaMsgsList) ? areaMsgsList : [])];
      if (typeof idbGetByArea === 'function') {
        try {
          const cached = await idbGetByArea(aId);
          cached.forEach(c => {
            if (!known.some(x => Number(x.id) === Number(c.id))) known.push(c);
          });
        } catch (e) {}
      }

      const olderUnread = known.filter(x => {
        const oid = Number(x.id || 0);
        if (x.is_pending || oid <= prevLr || oid >= numId) return false;
        if (typeof getOwnMessageKind === 'function' && getOwnMessageKind(x) === 'self') return false;
        return !earlySet.has(oid);
      });

      if (olderUnread.length === 0) {
        newLr = numId;
        const sortedIds = known.map(x => Number(x.id || 0)).filter(id => id > newLr).sort((a, b) => a - b);
        for (const nextId of sortedIds) {
          if (earlySet.has(nextId)) newLr = nextId;
          else break;
        }
        for (const id of [...earlySet]) {
          if (id <= newLr) earlySet.delete(id);
        }
        changed = true;
      }
    }

    saveAreaEarlyReadSet(aId, earlySet);
    saveEchoForcedLocal(aId, fSet);

    if (aObj) {
      aObj.last_read_id = newLr;
      if (Array.isArray(areaMsgsList) && areaMsgsList.length) {
        aObj.unread_msgs = areaMsgsList.filter(x => window.isEchoMsgUnread(x, newLr, fSet, aId)).length;
      } else if (changed) {
        aObj.unread_msgs = Math.max(0, Number(aObj.unread_msgs || 0) - 1);
      }
    }
    if (currentArea && !currentArea.is_virtual && Number(currentArea.id) === aId) {
      currentArea.last_read_id = newLr;
    }

    try { localStorage.setItem('gw_areas_cache_' + uid(), JSON.stringify(areas)); } catch (e) {}

    const syncArr = [...[...fSet], ...[...earlySet].map(id => -id)].slice(-5000);
    if (appIsOnline && changed) {
      markWrite();
      api('/api/areas/' + aId + '/read', {
        method: 'POST',
        body: JSON.stringify({ last_id: newLr, unread_ids: syncArr })
      }).catch(() => {});
    }
  }

  // --- 5. РУЧНАЯ ПОМЕТКА СООБЩЕНИЯ НЕПРОЧИТАННЫМ (КОНТЕКСТНОЕ МЕНЮ И КНОПКИ) ---
  window.toggleMsgUnreadState = function(m, forceUnread) {
    if (!m || m.is_pending) return;

    if (isNetmailItem(m)) {
      const numId = Number(m.id);
      if (!numId) return;
      const rSet = getReadNetmailSet();
      const fSet = getNetmailForcedUnreadSet();
      const currentlyUnread = !rSet.has(numId) || fSet.has(numId);
      const nextUnread = (typeof forceUnread === 'boolean') ? forceUnread : !currentlyUnread;

      if (nextUnread) {
        rSet.delete(numId);
        fSet.add(numId);
        m.is_read = 0;
        syncNetmailReadToServer([numId], false);
      } else {
        rSet.add(numId);
        fSet.delete(numId);
        m.is_read = 1;
        syncNetmailReadToServer([numId], true);
      }
      localStorage.setItem('gw_read_nm_' + uid(), JSON.stringify([...rSet].slice(-3000)));
      saveNetmailForcedUnreadSet(fSet);

      if (typeof renderAreaMsgs === 'function') renderAreaMsgs();
      if (typeof renderAreas === 'function') renderAreas();
      return;
    }

    const isVirt = currentArea && currentArea.is_virtual;
    const targetArea = isVirt ? findRealAreaForMsg(m) : currentArea;
    if (!targetArea || !targetArea.id) return;

    const aId = Number(targetArea.id);
    const numId = Number(m.id);
    const lr = Number(targetArea.last_read_id || 0);
    const fSet = window.getEchoForcedUnreadSet(aId);
    const earlySet = getAreaEarlyReadSet(aId);

    const currentlyUnread = window.isEchoMsgUnread(m, lr, fSet, aId);
    const nextUnread = (typeof forceUnread === 'boolean') ? forceUnread : !currentlyUnread;

    if (nextUnread) {
      if (numId <= lr) fSet.add(numId);
      else earlySet.delete(numId);
    } else {
      if (numId <= lr) fSet.delete(numId);
      else earlySet.add(numId);
    }

    saveAreaEarlyReadSet(aId, earlySet);
    window.saveEchoForcedUnreadSet(aId, fSet, false);

    const aObj = (areas || []).find(a => Number(a.id) === aId);
    if (aObj) {
      if (!isVirt && Array.isArray(currentMsgs)) {
        aObj.unread_msgs = currentMsgs.filter(x => window.isEchoMsgUnread(x, lr, fSet, aId)).length;
      } else {
        const delta = nextUnread ? 1 : -1;
        aObj.unread_msgs = Math.max(0, Number(aObj.unread_msgs || 0) + delta);
      }
    }

    try { localStorage.setItem('gw_areas_cache_' + uid(), JSON.stringify(areas)); } catch (e) {}
    if (typeof renderAreaMsgs === 'function') renderAreaMsgs();
    if (typeof renderAreas === 'function') renderAreas();
    if (typeof updateMobileBottomNav === 'function') updateMobileBottomNav();
  };


  // --- 6. ПОМЕТКА ПРОЧИТАННЫМИ ДО СООБЩЕНИЯ / ВСЕЙ ЭХИ / ВСЕХ КОНФЕРЕНЦИЙ ---
  window.markEchoReadUpTo = async function(targetMsg, areaIdOverride) {
    const isVirt = currentArea && currentArea.is_virtual;
    const targetArea = areaIdOverride
      ? (areas || []).find(a => Number(a.id) === Number(areaIdOverride))
      : (isVirt ? findRealAreaForMsg(targetMsg) : currentArea);

    if (!targetArea || !targetArea.id) return;
    const aId = Number(targetArea.id);
    const numId = Number(targetMsg && targetMsg.id ? targetMsg.id : 0);
    if (!numId) return;

    const prevLr = Number(targetArea.last_read_id || 0);
    const newLr = Math.max(prevLr, numId);

    const fSet = window.getEchoForcedUnreadSet(aId);
    for (const id of [...fSet]) {
      if (id <= newLr) fSet.delete(id);
    }

    const earlySet = getAreaEarlyReadSet(aId);
    for (const id of [...earlySet]) {
      if (id <= newLr) earlySet.delete(id);
    }

    saveAreaEarlyReadSet(aId, earlySet);
    saveEchoForcedLocal(aId, fSet);

    const aObj = (areas || []).find(a => Number(a.id) === aId);
    if (aObj) {
      aObj.last_read_id = newLr;
      if (!isVirt && Array.isArray(currentMsgs)) {
        aObj.unread_msgs = currentMsgs.filter(x => window.isEchoMsgUnread(x, newLr, fSet, aId)).length;
      } else if (typeof idbGetByArea === 'function') {
        try {
          const cached = await idbGetByArea(aId);
          aObj.unread_msgs = cached.filter(x => window.isEchoMsgUnread(x, newLr, fSet, aId)).length;
        } catch (e) {}
      }
    }

    if (currentArea && !currentArea.is_virtual && Number(currentArea.id) === aId) {
      currentArea.last_read_id = newLr;
    }

    try { localStorage.setItem('gw_areas_cache_' + uid(), JSON.stringify(areas)); } catch (e) {}

    const syncArr = [...[...fSet], ...[...earlySet].map(id => -id)].slice(-500);
    if (appIsOnline && token) {
      markWrite();
      api('/api/areas/' + aId + '/read', {
        method: 'POST',
        body: JSON.stringify({ last_id: newLr, unread_ids: syncArr })
      }).catch(() => {});
    }

    if (typeof renderAreaMsgs === 'function') renderAreaMsgs();
    if (typeof renderAreas === 'function') renderAreas();
    if (typeof updateMobileBottomNav === 'function') updateMobileBottomNav();
  };

  window.markAreaAllRead = async function(areaIdOverride) {
    const aId = Number(areaIdOverride || (currentArea && !currentArea.is_virtual ? currentArea.id : 0));
    if (!aId) return;

    const aObj = (areas || []).find(a => Number(a.id) === aId);
    let maxId = Number(aObj ? (aObj.last_msg_id || aObj.max_id || aObj.last_read_id || 0) : 0);

    if (currentArea && !currentArea.is_virtual && Number(currentArea.id) === aId && Array.isArray(currentMsgs)) {
      for (const m of currentMsgs) {
        if (!m.is_pending && Number(m.id) > maxId) maxId = Number(m.id);
      }
    }
    if (typeof idbGetByArea === 'function') {
      try {
        const cached = await idbGetByArea(aId);
        for (const c of cached) {
          if (!c.is_pending && Number(c.id) > maxId) maxId = Number(c.id);
        }
      } catch (e) {}
    }

    saveAreaEarlyReadSet(aId, new Set());
    saveEchoForcedLocal(aId, new Set());

    if (aObj) {
      aObj.last_read_id = maxId;
      aObj.unread_msgs = 0;
    }
    if (currentArea && !currentArea.is_virtual && Number(currentArea.id) === aId) {
      currentArea.last_read_id = maxId;
    }

    try { localStorage.setItem('gw_areas_cache_' + uid(), JSON.stringify(areas)); } catch (e) {}

    if (appIsOnline && token) {
      markWrite();
      api('/api/areas/' + aId + '/read', {
        method: 'POST',
        body: JSON.stringify({ last_id: maxId, unread_ids: [], mark_all: true })
      }).catch(() => {});
    }

    if (typeof renderAreaMsgs === 'function') renderAreaMsgs();
    if (typeof renderAreas === 'function') renderAreas();
    if (typeof updateMobileBottomNav === 'function') updateMobileBottomNav();
  };


  // --- 7. СИНХРОНИЗАЦИЯ СЕРВЕРНОГО СОСТОЯНИЯ И ЗАЩИТА ОТ ОТКАТА ---
  window.applyServerLastReadSnapshot = function(serverAreas) {
    if (!Array.isArray(serverAreas) || !Array.isArray(areas)) return;
    if (Date.now() - lastWriteTs < 2500) return;

    for (const sa of serverAreas) {
      const aId = Number(sa.id);
      if (!aId) continue;

      const localA = areas.find(a => Number(a.id) === aId);
      const srvLr = Number(sa.last_read_id || 0);
//      const locLr = localA ? Number(localA.last_read_id || 0) : 0; // до 18.12
      const finalLr = srvLr; // const finalLr = Math.max(srvLr, locLr); // до 18.12

      if (Array.isArray(sa.unread_ids)) {
        const pos = new Set();
        const neg = new Set();
        for (const rawId of sa.unread_ids) {
          const n = Number(rawId);
          if (n > 0 && n <= finalLr) pos.add(n);
          else if (n < 0 && Math.abs(n) > finalLr) neg.add(Math.abs(n));
        }
        saveEchoForcedLocal(aId, pos);
        saveAreaEarlyReadSet(aId, neg);
      } else {
        const fSet = window.getEchoForcedUnreadSet(aId);
        for (const id of [...fSet]) { if (id > finalLr) fSet.delete(id); }
        saveEchoForcedLocal(aId, fSet);

        const earlySet = getAreaEarlyReadSet(aId);
        for (const id of [...earlySet]) { if (id <= finalLr) earlySet.delete(id); }
        saveAreaEarlyReadSet(aId, earlySet);
      }

      if (localA) {
        localA.last_read_id = finalLr;
        if (currentArea && !currentArea.is_virtual && Number(currentArea.id) === aId && Array.isArray(currentMsgs)) {
          const fSet = window.getEchoForcedUnreadSet(aId);
          localA.unread_msgs = currentMsgs.filter(x => window.isEchoMsgUnread(x, finalLr, fSet, aId)).length;
        } else if (typeof sa.unread_msgs === 'number') {
          localA.unread_msgs = sa.unread_msgs;
        }
      }

       if (currentArea && !currentArea.is_virtual && Number(currentArea.id) === aId) {
      currentArea.last_read_id = finalLr; // currentArea.last_read_id = Math.max(Number(currentArea.last_read_id || 0), finalLr); // до 18.12
      }
    }

    try { localStorage.setItem('gw_areas_cache_' + uid(), JSON.stringify(areas)); } catch (e) {}
  };

  window.FidoCatLastRead = {
    version: CORE_VER,
    getEarlyReadSet: getAreaEarlyReadSet,
    advanceAreaReadState: advanceAreaReadState,
//    markNetmailRead: markNetmailRead,
    isNetmailItem: isNetmailItem,
    getCpMsgKey: getCpMsgKey,
    markWrite: markWrite
  };
})();
