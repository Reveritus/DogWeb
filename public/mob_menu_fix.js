(function applyAllUiFixes() {
  // 1. Восстанавливаем сохранённое состояние кнопки "Цепочки" при загрузке
  if (typeof echoThreadMode !== 'undefined') {
    echoThreadMode = localStorage.getItem('gw_thread_mode') !== '0';
  }

  // 2. Позиционирование меню и подменю (вверх от родителя, без щели)
  function placeMainMenu() {
    const sm = document.getElementById('settingsMenu');
    const btnSet = document.getElementById('btnSettings');
    if (!sm || sm.classList.contains('hidden')) return;
    if (sm.parentElement !== document.body) document.body.appendChild(sm);
    sm.classList.add('gw-portal-menu');
    const r = btnSet ? btnSet.getBoundingClientRect() : { bottom: 46 };
    const topPx = Math.max(44, Math.round(r.bottom + 4));
    sm.style.setProperty('top', topPx + 'px', 'important');
    sm.style.setProperty('right', '0px', 'important');
    sm.style.setProperty('max-height', (window.innerHeight - topPx - 8) + 'px', 'important');
    document.getElementById('btnMenuHardReloadTop')?.remove();
  }

  function placeSubmenu(sub, anchorBtn) {
    const sm = document.getElementById('settingsMenu');
    if (!sub || !sm || sub.classList.contains('hidden')) return;
    if (sub.parentElement !== document.body) document.body.appendChild(sub);
    sub.classList.add('gw-portal-sub');
    const mr = sm.getBoundingClientRect();
    const br = (anchorBtn || sm).getBoundingClientRect();
    const subW = sub.offsetWidth || 165;
    const subH = sub.offsetHeight || 130;
    const rightPx = Math.min(window.innerWidth - subW - 6, Math.max(6, Math.round(window.innerWidth - mr.left - 1)));
    sub.style.setProperty('right', rightPx + 'px', 'important');
    sub.style.setProperty('height', 'auto', 'important');
    sub.style.setProperty('overflow', 'visible', 'important');

    const minTop = Math.max(8, Math.round(mr.top));
    const openDown = (br.top < window.innerHeight * 0.45) || ((br.bottom - subH) < minTop);
    if (openDown) {
      const topPx = Math.min(window.innerHeight - subH - 8, Math.max(minTop, Math.round(br.top)));
      sub.style.setProperty('top', topPx + 'px', 'important');
      sub.style.setProperty('bottom', 'auto', 'important');
    } else {
      const bottomPx = Math.max(8, Math.round(window.innerHeight - br.bottom));
      sub.style.setProperty('bottom', bottomPx + 'px', 'important');
      sub.style.setProperty('top', 'auto', 'important');
    }
  }

  function hideAllSubmenus() {
    document.getElementById('layoutSubmenu')?.classList.add('hidden');
    document.getElementById('aboutSubmenu')?.classList.add('hidden');
  }

  const origToggle = window.toggleSettingsMenu;
  window.toggleSettingsMenu = function(e) {
    const res = origToggle ? origToggle.apply(this, arguments) : undefined;
    const sm = document.getElementById('settingsMenu');
    if (!sm || sm.classList.contains('hidden')) hideAllSubmenus();
    else requestAnimationFrame(placeMainMenu);
    return res;
  };

  document.addEventListener('DOMContentLoaded', function() {
    const sm = document.getElementById('settingsMenu');
    if (sm) {
      new MutationObserver(() => {
        if (sm.classList.contains('hidden')) hideAllSubmenus();
      }).observe(sm, { attributes: true, attributeFilter: ['class'] });
    }
  });

  window.toggleAboutSubmenu = function(e) {
    if (e) e.stopPropagation();
    document.getElementById('layoutSubmenu')?.classList.add('hidden');
    const sub = document.getElementById('aboutSubmenu');
    const btn = document.getElementById('btnAboutSubmenu');
    if (!sub) return;
    const open = sub.classList.contains('hidden');
    sub.classList.toggle('hidden', !open);
    if (btn) btn.classList.toggle('active', open);
    if (open) requestAnimationFrame(() => placeSubmenu(sub, btn));
  };

  const origSync = window.syncSettingsMenuState;
  window.syncSettingsMenuState = function() {
    if (origSync) origSync.apply(this, arguments);
    placeMainMenu();

    // Белый цвет символов для кнопки "Вид: ..." вместо cyan
    const viewBtn = document.getElementById('btnMenuViewMode');
    if (viewBtn) viewBtn.style.setProperty('color', '#ffffff', 'important');

    // Синхронизация кнопки "Цепочки"
    const thBtn = document.getElementById('btnMenuThreadMode');
    if (thBtn && typeof echoThreadMode !== 'undefined') {
      thBtn.textContent = 'Цепочки: ' + (echoThreadMode ? 'Вкл' : 'Выкл');
      thBtn.classList.toggle('active', Boolean(echoThreadMode));
    }

    const lBtn = document.getElementById('btnLayoutSubmenu');
    const lSub = document.getElementById('layoutSubmenu');
    if (lBtn && lSub) {
      lBtn.onclick = function(e) {
        if (e) e.stopPropagation();
        document.getElementById('aboutSubmenu')?.classList.add('hidden');
        const open = lSub.classList.contains('hidden');
        lSub.classList.toggle('hidden', !open);
        if (open) requestAnimationFrame(() => placeSubmenu(lSub, lBtn));
      };
    }
  };

  const origClose = window.closeSettingsMenu;
  window.closeSettingsMenu = function() {
    document.getElementById('layoutSubmenu')?.classList.add('hidden');
    document.getElementById('aboutSubmenu')?.classList.add('hidden');
    if (origClose) origClose.apply(this, arguments);
  };

  document.addEventListener('click', function(e) {
    const sm = document.getElementById('settingsMenu');
    const sw = document.getElementById('settingsWrap');
    const ls = document.getElementById('layoutSubmenu');
    const ab = document.getElementById('aboutSubmenu');
    if (sm && !sm.classList.contains('hidden')) {
      if (!sm.contains(e.target) && (!sw || !sw.contains(e.target)) && (!ls || !ls.contains(e.target)) && (!ab || !ab.contains(e.target))) {
        closeSettingsMenu();
      }
    }
  }, true);
})();

(function enhanceSplitSections() {
  const origApplyViewMode = window.applyViewMode;
  if (typeof origApplyViewMode === 'function') {
    window.applyViewMode = function(mode) {
      const cur = mode || localStorage.getItem('gw_view_mode') || 'full';
      const sType = localStorage.getItem('gw_split_type') === '1' ? '1' : '2';

      // Размечаем кнопки для управления их видимостью в Разделе 1 и Разделе 2
      document.querySelectorAll('#readView .toolbar button').forEach(b => {
        if (/список/i.test(b.textContent)) b.classList.add('gw-btn-back-list');
      });
      document.querySelectorAll('#areaMsgsView button').forEach(b => {
        if (/обновить/i.test(b.textContent)) b.classList.add('gw-btn-area-refresh');
        if (/назад\s+к\s+эхам/i.test(b.textContent)) b.classList.add('gw-btn-back-areas');
      });

      const res = origApplyViewMode.apply(this, arguments);

      document.body.classList.remove('split-mode-1', 'split-mode-2');
      if (cur !== 'full') {
        document.body.classList.add('split-mode-' + sType);
        const leftPane = document.getElementById('splitLeftPane');
        const rightPane = document.getElementById('splitRightPane');
        const nmView = document.getElementById('netmailView');

        // В Разделе 1 Нетмейл переносим в левую панель
        if (sType === '1' && leftPane && nmView && nmView.parentElement !== leftPane) {
          leftPane.appendChild(nmView);
        } else if (sType === '2' && leftPane && nmView && nmView.parentElement !== leftPane) {
          leftPane.appendChild(nmView);
        }

        // Если выбран Раздел 1 и в кэше нет открытой эхи/письма — открываем Нетмейл слева и последнее письмо справа
        if (sType === '1') {
          let savedNav = null;
          try {
            if (typeof getNavStateKey === 'function') {
              savedNav = JSON.parse(localStorage.getItem(getNavStateKey()) || 'null');
            }
          } catch (e) {}
          const hasCachedTarget = Boolean(savedNav && savedNav.view && savedNav.view !== 'areas');
          const readEl = document.getElementById('readView');
          const isReadingNow = readEl && !readEl.classList.contains('hidden');

          if (!hasCachedTarget && !isReadingNow && typeof loadNetmail === 'function') {
            document.getElementById('areasView')?.classList.add('hidden');
            if (nmView) nmView.classList.remove('hidden');
            loadNetmail().then(() => {
              if (Array.isArray(netmailMsgs) && netmailMsgs.length && typeof openMessage === 'function') {
                let latestIdx = 0, latestTs = -1;
                netmailMsgs.forEach((m, i) => {
                  const ts = typeof normMsgTs === 'function' ? normMsgTs(m) : Number(m.date || 0);
                  if (ts > latestTs) { latestTs = ts; latestIdx = i; }
                });
                openMessage(latestIdx, 'netmail');
                document.getElementById('areasView')?.classList.add('hidden');
                if (nmView) nmView.classList.remove('hidden');
              }
            }).catch(() => {});
          }
        }
      }
      return res;
    };
  }
})();

(function moveFontPanelTopOnMobile() {
  const origToggleFont = window.toggleFontPanel;
  window.toggleFontPanel = function() {
    const res = origToggleFont ? origToggleFont.apply(this, arguments) : undefined;
    const fp = document.getElementById('fontPanel');
    const main = document.querySelector('main');
    if (fp && !fp.classList.contains('hidden')) {
      const isMob = window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
      if (isMob && main && fp.parentElement !== main) {
        main.insertBefore(fp, main.firstChild);
      }
      fp.style.setProperty('flex-shrink', '0', 'important');
      fp.style.setProperty('z-index', '80', 'important');
      fp.scrollIntoView({ block: 'start', behavior: 'instant' });
      if (main) main.scrollTop = 0;
    }
    return res;
  };
})();

(function moveServiceViewsTopOnMobile() {
  const SERVICE_VIEWS = [
    'profileView', 'areafixView', 'outboxView', 'usersView',
    'searchView', 'scoringView', 'aboutView', 'helpView', 'faqView'
  ];

  function hoistActiveServiceView() {
    const isMob = window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
    if (!isMob) return;
    const main = document.querySelector('main');
    const rightPane = document.getElementById('splitRightPane');
    if (!main) return;

    for (const id of SERVICE_VIEWS) {
      const el = document.getElementById(id);
      if (!el) continue;
      if (!el.classList.contains('hidden')) {
        if (el.parentElement !== main) main.insertBefore(el, main.firstChild);
        el.style.setProperty('width', '100%', 'important');
        el.style.setProperty('flex', '1 1 auto', 'important');
        el.style.setProperty('overflow-y', 'auto', 'important');
        el.style.setProperty('z-index', '75', 'important');
        // В split-режиме временно скрываем нижнюю/левую панель, чтобы окно было на весь экран сверху
        document.getElementById('splitLeftPane')?.classList.add('gw-temp-hide');
        document.getElementById('splitResizer')?.classList.add('gw-temp-hide');
        document.getElementById('splitRightPane')?.classList.add('gw-temp-hide');
        main.scrollTop = 0;
        return;
      } else if (rightPane && el.parentElement === main) {
        rightPane.appendChild(el);
      }
    }
    document.getElementById('splitLeftPane')?.classList.remove('gw-temp-hide');
    document.getElementById('splitResizer')?.classList.remove('gw-temp-hide');
    document.getElementById('splitRightPane')?.classList.remove('gw-temp-hide');
  }

  const origSwitch = window.switchTab;
  if (typeof origSwitch === 'function') {
    window.switchTab = async function() {
      const res = await origSwitch.apply(this, arguments);
      requestAnimationFrame(hoistActiveServiceView);
      return res;
    };
  }
  const origOpenSearch = window.openSearchView;
  if (typeof origOpenSearch === 'function') {
    window.openSearchView = function() {
      const res = origOpenSearch.apply(this, arguments);
      requestAnimationFrame(hoistActiveServiceView);
      return res;
    };
  }
  const origHideAll = window.hideAllViews;
  if (typeof origHideAll === 'function') {
    window.hideAllViews = function() {
      const res = origHideAll.apply(this, arguments);
      requestAnimationFrame(hoistActiveServiceView);
      return res;
    };
  }
})();

(function enhanceMobSplitH() {
  const isMobDevice = () => window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
  const isMobSplitH = () => isMobDevice() && document.body.classList.contains('split-h');

  // 1. Синхронизация кнопок из #readView .toolbar в #settingsMenu в горизонтальной раскладке
  function syncReadActionsInMenu() {
    const sm = document.getElementById('settingsMenu');
    const tb = document.querySelector('#readView .toolbar');
    const readView = document.getElementById('readView');
    if (!sm || !tb) return;

    let wrap = document.getElementById('mobReadMenuActions');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'mobReadMenuActions';
      wrap.style.cssText = 'display:flex;flex-direction:column;gap:3px;border-bottom:1px solid var(--border);padding-bottom:4px;margin-bottom:4px;';
      sm.insertBefore(wrap, sm.firstChild);
    }

    const active = isMobSplitH() && readView && !readView.classList.contains('hidden');
    wrap.classList.toggle('hidden', !active);
    if (!active) {
      wrap.innerHTML = '';
      return;
    }

    const order = [/ответить/i, /переслать/i, /повторить/i, /новым|непрочитан/i, /список/i, /пред/i, /след/i];
    const srcBtns = [...tb.querySelectorAll('button')].filter(b => !b.classList.contains('hidden') && b.id !== 'btnReadForward' || b.id === 'btnReadForward');
    const sorted = [];
    order.forEach(rx => {
      const found = srcBtns.find(b => rx.test(b.textContent) && !b.classList.contains('hidden'));
      if (found && !sorted.includes(found)) sorted.push(found);
    });

    wrap.innerHTML = '';
    sorted.forEach(src => {
      const clone = document.createElement('button');
      clone.type = 'button';
      clone.textContent = src.textContent.replace(/^[←→\s]+|[←→\s]+$/g, '').trim();
      clone.style.cssText = 'text-align:left;width:100%;margin:0;color:var(--cyan);';
      clone.onclick = function(e) {
        e.stopPropagation();
        closeSettingsMenu();
        src.click();
      };
      wrap.appendChild(clone);
    });
  }

  const origSync = window.syncSettingsMenuState;
  window.syncSettingsMenuState = function() {
    if (origSync) origSync.apply(this, arguments);
    syncReadActionsInMenu();
  };

  const origOpenMsg = window.openMessage;
  if (typeof origOpenMsg === 'function') {
    window.openMessage = async function() {
      const res = await origOpenMsg.apply(this, arguments);
      syncReadActionsInMenu();
      return res;
    };
  }

  // 2. Свайпы по нижнему окну (#readView): справа налево -> Пред, слева направо -> След
  document.addEventListener('DOMContentLoaded', () => {
    const rv = document.getElementById('readView');
    if (!rv || rv._mobSwipeBound) return;
    rv._mobSwipeBound = true;
    let sx = 0, sy = 0;
    rv.addEventListener('touchstart', e => {
      if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }
    }, { passive: true, capture: true });
    rv.addEventListener('touchend', e => {
      if (!sx || e.changedTouches.length !== 1 || !isMobSplitH()) return;
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      sx = 0; sy = 0;
      if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      e.stopImmediatePropagation();
      if (dx < 0 && typeof navMsg === 'function') navMsg(-1);
      else if (dx > 0 && typeof navMsg === 'function') navMsg(1);
    }, { passive: true, capture: true });
  });

  // 3. Формат списка сообщений в верхнем окне (split-h, Раздел 2): строго 2 строки (Subj + Дата; FromName -> ToName)
  function formatSplitH2MsgRows() {
    const isMob = window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
    const isSplitH = document.body.classList.contains('split-h');
    const isSec2 = (localStorage.getItem('gw_split_type') || '2') === '2';
    if (!isMob || !isSplitH || !isSec2) return;

    document.querySelectorAll('#msgsList .msg-row, #netmailList .msg-row').forEach(row => {
      if (row.dataset.gwSplith2 === '1') return;
      const subjEl = row.querySelector('.msg-subj');
      const descEls = row.querySelectorAll('.area-desc');
      if (!subjEl || descEls.length < 2) return;

      const authorRaw = descEls[0].textContent || '';
      let dateStr = descEls[descEls.length - 1].textContent.trim();
      const fmtFullDate = tsVal => {
        const ts = Number(tsVal);
        if (!ts) return '';
        const dObj = new Date(ts > 0 && ts < 1e12 ? ts * 1000 : ts);
        if (isNaN(dObj.getTime())) return '';
        return dObj.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      };
      const oc = row.getAttribute('onclick') || '';
      const om = oc.match(/openMessage\(\s*(\d+)\s*,\s*['"](echo|netmail)['"]/);
      if (om) {
        const list = om[2] === 'netmail'
          ? (typeof netmailMsgs !== 'undefined' ? netmailMsgs : [])
          : (typeof currentMsgs !== 'undefined' ? currentMsgs : []);
        const msgObj = list[Number(om[1])];
        if (msgObj && msgObj.date) {
          const full = fmtFullDate(msgObj.date);
          if (full) dateStr = full;
        }
      } else if (/^\d{2}\.\d{2},\s*\d{2}:\d{2}$/.test(dateStr)) {
        const curYear = new Date().getFullYear();
        dateStr = dateStr.replace(/^(\d{2}\.\d{2}),/, '$1.' + curYear + ',');
      }

      // Убираем все FTN-адреса (2:50/701, 2:50/701.1@fidonet и т.п.) из имени отправителя и получателя
      const stripAddr = s => String(s || '')
        .replace(/\(\s*\d+:\d+\/\d+(?:\.\d+)?(?:@[^)]+)?\s*\)/g, '')
        .replace(/\b\d+:\d+\/\d+(?:\.\d+)?(?:@\S+)?/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();

      const parts = authorRaw.split(/→|->/);
      const fName = stripAddr(parts[0]);
      const tName = stripAddr(parts.slice(1).join('→'));
      const authorClean = tName ? (fName + ' -> ' + tName) : fName;

      row.dataset.gwSplith2 = '1';
      row.style.setProperty('display', 'flex', 'important');
      row.style.setProperty('flex-direction', 'column', 'important');
      row.style.setProperty('align-items', 'stretch', 'important');
      row.style.setProperty('gap', '2px', 'important');

      const topLine = document.createElement('div');
      topLine.style.cssText = 'display:flex;align-items:baseline;justify-content:space-between;gap:8px;width:100%;min-width:0;';
      subjEl.style.cssText = 'flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:0;';

      const dtSpan = document.createElement('span');
      dtSpan.className = 'area-desc';
      dtSpan.style.cssText = 'flex:0 0 auto;white-space:nowrap;margin-left:auto;text-align:right;font-variant-numeric:tabular-nums;min-width:16.5ch;';
      dtSpan.textContent = dateStr;
      topLine.append(subjEl, dtSpan);

      const botLine = document.createElement('div');
      botLine.className = 'area-desc';
      botLine.style.cssText = 'width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:0;';
      botLine.textContent = authorClean;

      row.innerHTML = '';
      row.append(topLine, botLine);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    ['msgsList', 'netmailList'].forEach(id => {
      const box = document.getElementById(id);
      if (box) {
        new MutationObserver(() => formatSplitH2MsgRows()).observe(box, { childList: true, subtree: true });
      }
    });
    setTimeout(formatSplitH2MsgRows, 150);
  });

  const origApply = window.applyViewMode;
  if (typeof origApply === 'function') {
    window.applyViewMode = function() {
      const res = origApply.apply(this, arguments);
      setTimeout(formatSplitH2MsgRows, 30);
      return res;
    };
  }
})();

(function enhanceMobileHeaderAndNetmail() {
  // 1. Обработчик нажатия на левую тачабельную зону шапки ("GoldWeb" + стрелка влево)
  window.gwBrandBackAction = function(e) {
    if (e) e.stopPropagation();
    const isVisible = id => {
      const el = document.getElementById(id);
      return el && !el.classList.contains('hidden');
    };
    const isSplit = document.body.classList.contains('split-v') || document.body.classList.contains('split-h');

    if (isVisible('composeView') && typeof cancelCompose === 'function') {
      cancelCompose();
      return;
    }
    if (!isSplit && isVisible('readView') && typeof backFromRead === 'function') {
      backFromRead();
      return;
    }
    if ((isVisible('areaMsgsView') || isVisible('netmailView')) && typeof switchTab === 'function') {
      switchTab('areas');
      return;
    }
    if (typeof switchTab === 'function') switchTab('areas');
  };

  // 2. Действие кнопки-конверта: при открытом сообщении — ответ с блоками цитирования, иначе — новое письмо
  window.gwHeaderComposeAction = function(e) {
    if (e) e.stopPropagation();
    const readViewEl = document.getElementById('readView');
    const isReadingMsg = readViewEl && !readViewEl.classList.contains('hidden') &&
      typeof currentMsgs !== 'undefined' && Array.isArray(currentMsgs) &&
      typeof currentMsgIdx === 'number' && currentMsgIdx >= 0 && currentMsgs[currentMsgIdx];

    if (isReadingMsg && typeof replyCurrent === 'function') {
      replyCurrent();
      return;
    }

    if (typeof openComposer !== 'function') return;
    const areaMsgsEl = document.getElementById('areaMsgsView');
    const inEcho = areaMsgsEl && !areaMsgsEl.classList.contains('hidden') && currentArea && !currentArea.is_virtual && !currentArea.is_drafts && currentArea.can_write !== false;
    openComposer(inEcho ? 'echo' : 'netmail', null);
  };

  function setupHeaderButtons() {
    const hdr = document.querySelector('header');
    const brand = hdr && hdr.querySelector('.brand');
    const searchBtn = document.getElementById('btnMobSearch');

    // Делаем .brand двухстрочным (GoldWeb сверху, ← снизу) и тачабельным на всю высоту шапки
    if (brand && !brand.dataset.gwBackReady) {
      brand.dataset.gwBackReady = '1';
      brand.classList.add('gw-brand-back-zone');
      const arrowRow = document.createElement('div');
      arrowRow.id = 'gwBrandBackArrow';
      arrowRow.textContent = '←';
      brand.appendChild(arrowRow);
      brand.addEventListener('click', window.gwBrandBackAction);
    }

    // Добавляем пиктограмму конверта слева от лупы
    if (hdr && searchBtn && !document.getElementById('btnMobCompose')) {
      const envBtn = Object.assign(document.createElement('button'), {
        id: 'btnMobCompose',
        type: 'button',
        title: 'Новое письмо',
        innerHTML: '<svg viewBox="0 0 24 24" width="34" height="34" fill="none"><rect x="1.5" y="4" width="21" height="16" rx="2.5" fill="#ffffff" stroke="#000000" stroke-width="2.2" stroke-linejoin="round"/><path d="M2.2 19.2 L9.5 12.2 M21.8 19.2 L14.5 12.2" stroke="#000000" stroke-width="2.2" stroke-linecap="round"/><path d="M2.2 4.8 L10.7 12.8 Q12 14 13.3 12.8 L21.8 4.8" fill="#ffffff" stroke="#000000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        onclick: window.gwHeaderComposeAction
      });
      searchBtn.parentNode.insertBefore(envBtn, searchBtn);
    }
  }

  // 3. Принудительно отображаем весь Нетмейл ([ВХ] и [ИСХ]) без фильтрации по вкладкам
  const origSetNmFilter = window.setNmFilter;
  window.setNmFilter = function() {
    if (typeof origSetNmFilter === 'function') return origSetNmFilter.call(this, 'all');
  };
  const origRenderNetmail = window.renderNetmail;
  window.renderNetmail = function() {
    if (typeof nmFilterMode !== 'undefined') nmFilterMode = 'all';
    if (typeof origRenderNetmail === 'function') return origRenderNetmail.apply(this, arguments);
  };

  const origEnsure = window.ensureHeaderAndMenuControls;
  window.ensureHeaderAndMenuControls = function() {
    if (typeof origEnsure === 'function') origEnsure.apply(this, arguments);
    setupHeaderButtons();
  };

  document.addEventListener('DOMContentLoaded', () => {
    setupHeaderButtons();
    setTimeout(setupHeaderButtons, 150);
  });
})();

(function forceFullLayoutInComposeOnMobile() {
  const isMobTpl = () => {
    const isMob = window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
    return isMob && !document.body.classList.contains('mob-tpl-default');
  };

  function syncComposeFullState() {
    const cv = document.getElementById('composeView');
    const isComposing = isMobTpl() && cv && !cv.classList.contains('hidden');
    document.body.classList.toggle('gw-compose-full', Boolean(isComposing));
  }

  document.addEventListener('DOMContentLoaded', () => {
    const cv = document.getElementById('composeView');
    if (cv) {
      new MutationObserver(syncComposeFullState).observe(cv, { attributes: true, attributeFilter: ['class'] });
    }
    syncComposeFullState();
  });
})();

(function enhanceMobileComposeHeader() {
  const isMobTpl = () => {
    const isMob = window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
    return isMob && !document.body.classList.contains('mob-tpl-default');
  };

  function updateMobileComposeHeader() {
    if (!isMobTpl()) return;
    const cv = document.getElementById('composeView');
    if (!cv || cv.classList.contains('hidden')) return;

    const meta = cv.querySelector('.compose-meta');
    if (!meta) return;

    // 1. Строка From: FromName FromAddr
    let fromRow = document.getElementById('mobCompFromRow');
    if (!fromRow) {
      fromRow = document.createElement('div');
      fromRow.id = 'mobCompFromRow';
      fromRow.style.cssText = 'display:flex;align-items:center;gap:6px;margin-bottom:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      meta.insertBefore(fromRow, meta.firstChild);
    }
    const postAddr = (typeof currentUser !== 'undefined' && currentUser)
      ? (currentUser.post_ftn_address || currentUser.ftn_address || '')
      : '';
    const fromInp = document.getElementById('compFromName');
    const fromWrap = document.getElementById('composeFromWrap');
    const hasAltFrom = fromWrap && !fromWrap.classList.contains('hidden');

    fromRow.innerHTML = '';
    const lblFrom = Object.assign(document.createElement('span'), { className: 'lbl', textContent: 'From:' });
    lblFrom.style.cssText = 'width:52px;flex-shrink:0;';
    fromRow.appendChild(lblFrom);

    if (hasAltFrom) {
      fromRow.appendChild(fromWrap);
    } else {
      const fNameSpan = document.createElement('span');
      fNameSpan.style.cssText = 'color:var(--text);font-weight:bold;';
      fNameSpan.textContent = (fromInp && fromInp.value) || (typeof currentUser !== 'undefined' && currentUser ? currentUser.ftn_name : '');
      fromRow.appendChild(fNameSpan);
    }
    const fAddrSpan = document.createElement('span');
    fAddrSpan.style.cssText = 'color:var(--cyan);font-size:0.9em;';
    fAddrSpan.textContent = postAddr;
    fromRow.appendChild(fAddrSpan);

    // 2. Переносим поле ToAddr (для Netmail) в одну строку с ToName
    const toInp = document.getElementById('compToName');
    const toAddrInp = document.getElementById('compToAddr');
    const nmFields = document.getElementById('composeNetmailFields');
    if (toInp && toAddrInp && nmFields) {
      const isNet = typeof composeMode !== 'undefined' && composeMode === 'netmail';
      if (isNet) {
        toAddrInp.style.cssText = 'width:130px;flex-shrink:0;background:transparent !important;border:none !important;border-bottom:1px dashed var(--border) !important;padding:1px 2px !important;margin:0 !important;color:var(--cyan) !important;';
        if (toAddrInp.parentElement !== toInp.parentElement) {
          toInp.parentElement.appendChild(toAddrInp);
        }
        toAddrInp.classList.remove('hidden');
      } else {
        toAddrInp.classList.add('hidden');
      }
      nmFields.classList.add('hidden');
    }

    // 3. Добавляем строку Area: <имя эхи или NETMAIL> в конец шапки
    let areaRow = document.getElementById('mobCompAreaRow');
    if (!areaRow) {
      areaRow = document.createElement('div');
      areaRow.id = 'mobCompAreaRow';
      areaRow.style.cssText = 'display:flex;align-items:center;gap:6px;margin-top:2px;';
      meta.appendChild(areaRow);
    }
    const areaTitle = (typeof composeMode !== 'undefined' && composeMode === 'netmail')
      ? 'NETMAIL'
      : ((typeof currentArea !== 'undefined' && currentArea && currentArea.name) ? currentArea.name : '');
    areaRow.innerHTML = '<span class="lbl" style="width:52px;flex-shrink:0;">Area:</span><span style="color:var(--gold);font-weight:bold;">' + (typeof esc === 'function' ? esc(areaTitle) : areaTitle) + '</span>';
  }

  // Добавляем кнопки "Отправить" и "Отмена" в меню настроек при открытом редакторе
  function syncComposeActionsInMenu() {
    const sm = document.getElementById('settingsMenu');
    const cv = document.getElementById('composeView');
    if (!sm) return;

    let wrap = document.getElementById('mobComposeMenuActions');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'mobComposeMenuActions';
      wrap.style.cssText = 'display:flex;flex-direction:column;gap:3px;border-bottom:1px solid var(--border);padding-bottom:4px;margin-bottom:4px;';
      sm.insertBefore(wrap, sm.firstChild);
    }

    const active = isMobTpl() && cv && !cv.classList.contains('hidden');
    wrap.classList.toggle('hidden', !active);
    if (!active) {
      wrap.innerHTML = '';
      return;
    }

    wrap.innerHTML = '';
    const sendBtn = Object.assign(document.createElement('button'), {
      type: 'button',
      textContent: 'Отправить',
      onclick: function(e) {
        e.stopPropagation();
        closeSettingsMenu();
        if (typeof submitMessage === 'function') submitMessage();
      }
    });
    sendBtn.style.cssText = 'text-align:left;width:100%;margin:0;color:var(--green,#6ede8a);font-weight:bold;';

    const cancelBtn = Object.assign(document.createElement('button'), {
      type: 'button',
      textContent: 'Отмена',
      onclick: function(e) {
        e.stopPropagation();
        closeSettingsMenu();
        if (typeof cancelCompose === 'function') cancelCompose();
      }
    });
    cancelBtn.style.cssText = 'text-align:left;width:100%;margin:0;color:var(--red,#ff6b6b);';

    wrap.append(sendBtn, cancelBtn);
  }

  const origSync = window.syncSettingsMenuState;
  window.syncSettingsMenuState = function() {
    if (origSync) origSync.apply(this, arguments);
    syncComposeActionsInMenu();
  };

  const origOpenComp = window.openComposer;
  if (typeof origOpenComp === 'function') {
    window.openComposer = function() {
      const res = origOpenComp.apply(this, arguments);
      setTimeout(updateMobileComposeHeader, 10);
      return res;
    };
  }

  const origSwitchFwd = window.switchForwardTarget;
  if (typeof origSwitchFwd === 'function') {
    window.switchForwardTarget = function() {
      const res = origSwitchFwd.apply(this, arguments);
      setTimeout(updateMobileComposeHeader, 10);
      return res;
    };
  }
})();

(function enhanceMobileComposeHeaderButtons() {
  const isMobTpl = () => {
    const isMob = window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
    return isMob && !document.body.classList.contains('mob-tpl-default');
  };

  function showDiscardConfirmDialog() {
    return new Promise(resolve => {
      document.getElementById('gwDiscardModal')?.remove();
      const overlay = document.createElement('div');
      overlay.id = 'gwDiscardModal';
      overlay.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,0.75);display:flex;align-items:center;justify-content:center;padding:16px;';

      const box = document.createElement('div');
      box.style.cssText = 'background:#242836;border:1px solid #4c5675;border-radius:8px;padding:18px 16px;max-width:320px;width:100%;box-shadow:0 10px 30px rgba(0,0,0,0.9);text-align:center;';

      const msg = document.createElement('div');
      msg.textContent = 'Точно удалить навсегда?';
      msg.style.cssText = 'color:#ffffff;font-weight:bold;margin-bottom:16px;font-size:1.05em;';

      const btnRow = document.createElement('div');
      btnRow.style.cssText = 'display:flex;gap:12px;justify-content:center;';

      const btnYes = Object.assign(document.createElement('button'), {
        type: 'button',
        textContent: 'Да',
        onclick: () => { overlay.remove(); resolve(true); }
      });
      btnYes.style.cssText = 'flex:1;padding:10px 0;margin:0;background:#8f2424 !important;border-color:#ff6b6b !important;color:#ffffff !important;font-weight:bold;';

      const btnNo = Object.assign(document.createElement('button'), {
        type: 'button',
        textContent: 'Нет',
        onclick: () => { overlay.remove(); resolve(false); }
      });
      btnNo.style.cssText = 'flex:1;padding:10px 0;margin:0;background:#2f3547 !important;border-color:#596487 !important;color:#ffffff !important;';

      btnRow.append(btnYes, btnNo);
      box.append(msg, btnRow);
      overlay.appendChild(box);
      overlay.addEventListener('click', ev => { if (ev.target === overlay) { overlay.remove(); resolve(false); } });
      document.body.appendChild(overlay);
    });
  }

  // Удаление сообщения ответа БЕЗ сохранения в черновики (с подтверждением)
  window.gwDiscardComposeWithoutDraft = async function(e) {
    if (e) e.stopPropagation();
    const ok = await showDiscardConfirmDialog();
    if (!ok) return;
    if (typeof replyQuoteBlocks !== 'undefined') replyQuoteBlocks = [];
    if (typeof replyQuoteHistory !== 'undefined') replyQuoteHistory = [];
    if (typeof activeReplyBlockIdx !== 'undefined') activeReplyBlockIdx = -1;
    if (typeof activeEditQuoteIdx !== 'undefined') activeEditQuoteIdx = -1;
    const ta = document.getElementById('compText');
    if (ta) ta.value = '';
    if (typeof activeDraftId !== 'undefined' && activeDraftId && typeof idbDeleteDraft === 'function') {
      await idbDeleteDraft(activeDraftId);
      activeDraftId = null;
    }
    const cv = document.getElementById('composeView');
    if (cv) cv.classList.add('hidden');

    if (typeof currentArea !== 'undefined' && currentArea && currentArea.is_drafts && typeof openDraftsArea === 'function') {
      await openDraftsArea();
    } else if (typeof currentMsgIdx === 'number' && currentMsgIdx >= 0 && typeof currentMsgs !== 'undefined' && currentMsgs[currentMsgIdx] && typeof openMessage === 'function') {
      await openMessage(currentMsgIdx, currentArea ? 'echo' : 'netmail');
    } else if (typeof currentArea !== 'undefined' && currentArea && currentArea.id && typeof openArea === 'function') {
      await openArea(currentArea.id);
    } else if (typeof composeMode !== 'undefined' && composeMode === 'netmail' && typeof switchTab === 'function') {
      await switchTab('netmail');
    } else if (typeof switchTab === 'function') {
      await switchTab('areas');
    }
  };

  function syncHeaderComposeIcons() {
    const hdr = document.querySelector('header');
    const envBtn = document.getElementById('btnMobCompose');
    const searchBtn = document.getElementById('btnMobSearch');
    const cv = document.getElementById('composeView');
    if (!hdr || !searchBtn) return;

    let saveBtn = document.getElementById('btnMobSaveSend');
    if (!saveBtn) {
      saveBtn = Object.assign(document.createElement('button'), {
        id: 'btnMobSaveSend',
        type: 'button',
        title: 'Сохранить и отправить',
        innerHTML: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
        onclick: function(e) {
          e.stopPropagation();
          if (typeof submitMessage === 'function') submitMessage();
        }
      });
      searchBtn.parentNode.insertBefore(saveBtn, searchBtn);
    }

    let discardBtn = document.getElementById('btnMobDiscard');
    if (!discardBtn) {
      discardBtn = Object.assign(document.createElement('button'), {
        id: 'btnMobDiscard',
        type: 'button',
        title: 'Удалить ответ без сохранения',
        innerHTML: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        onclick: window.gwDiscardComposeWithoutDraft
      });
      searchBtn.parentNode.insertBefore(discardBtn, searchBtn);
    }

    const inCompose = isMobTpl() && cv && !cv.classList.contains('hidden');
    if (envBtn) envBtn.classList.toggle('gw-hide-in-compose', inCompose);
    saveBtn.classList.toggle('hidden', !inCompose);
    discardBtn.classList.toggle('hidden', !inCompose);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const cv = document.getElementById('composeView');
    if (cv) {
      new MutationObserver(syncHeaderComposeIcons).observe(cv, { attributes: true, attributeFilter: ['class'] });
    }
    setTimeout(syncHeaderComposeIcons, 120);
  });
})();

(function handleMobileAreasFullAndBack() {
  const isMobTpl = () => {
    const isMob = window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
    return isMob && !document.body.classList.contains('mob-tpl-default');
  };

  function syncAreasFullMode() {
    const areasEl = document.getElementById('areasView');
    const areaMsgsEl = document.getElementById('areaMsgsView');
    const nmEl = document.getElementById('netmailView');
    const inAreasOnly = isMobTpl() && areasEl && !areasEl.classList.contains('hidden') &&
      (!areaMsgsEl || areaMsgsEl.classList.contains('hidden')) &&
      (!nmEl || nmEl.classList.contains('hidden'));
    document.body.classList.toggle('gw-mob-areas-full', Boolean(inAreasOnly));
  }

  const origBrandBack = window.gwBrandBackAction;
  window.gwBrandBackAction = function(e) {
    if (e) e.stopPropagation();
    const isVis = id => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); };
    if (isVis('composeView') && typeof cancelCompose === 'function') {
      cancelCompose();
      return;
    }
    if (isMobTpl() && (isVis('areaMsgsView') || isVis('netmailView'))) {
      document.getElementById('areaMsgsView')?.classList.add('hidden');
      document.getElementById('netmailView')?.classList.add('hidden');
      document.getElementById('areasView')?.classList.remove('hidden');
      syncAreasFullMode();
      return;
    }
    if (typeof origBrandBack === 'function') origBrandBack(e);
    syncAreasFullMode();
  };

  ['openArea', 'openSentArea', 'openCrosspostArea', 'openDraftsArea', 'openStarredArea', 'switchTab'].forEach(fnName => {
    const orig = window[fnName];
    if (typeof orig === 'function') {
      window[fnName] = async function() {
        const res = await orig.apply(this, arguments);
        syncAreasFullMode();
        return res;
      };
    }
  });

  document.addEventListener('DOMContentLoaded', () => setTimeout(syncAreasFullMode, 100));
})();

(function ensureBrandBackAndAreasFull() {
  const isMobTpl = () => {
    const isMob = window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
    return isMob && !document.body.classList.contains('mob-tpl-default');
  };

  function updateAreasFullClass() {
    const areasEl = document.getElementById('areasView');
    const areaMsgsEl = document.getElementById('areaMsgsView');
    const nmEl = document.getElementById('netmailView');
    const isAreasShown = isMobTpl() && areasEl && !areasEl.classList.contains('hidden') &&
      (!areaMsgsEl || areaMsgsEl.classList.contains('hidden')) &&
      (!nmEl || nmEl.classList.contains('hidden'));
    document.body.classList.toggle('gw-mob-areas-full', Boolean(isAreasShown));
  }

  document.addEventListener('click', function(e) {
    const brand = e.target && e.target.closest ? e.target.closest('header .brand') : null;
    if (!brand || !isMobTpl()) return;
    e.preventDefault();
    e.stopImmediatePropagation();

    const isVis = id => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); };
    if (isVis('composeView') && typeof cancelCompose === 'function') {
      cancelCompose();
      return;
    }
    if (isVis('areaMsgsView') || isVis('netmailView')) {
      document.getElementById('areaMsgsView')?.classList.add('hidden');
      document.getElementById('netmailView')?.classList.add('hidden');
      document.getElementById('areasView')?.classList.remove('hidden');
      updateAreasFullClass();
      if (typeof renderAreas === 'function') renderAreas();
      return;
    }
    if (typeof switchTab === 'function') switchTab('areas');
    updateAreasFullClass();
  }, true);

  document.addEventListener('DOMContentLoaded', () => {
    const areasEl = document.getElementById('areasView');
    if (areasEl) {
      new MutationObserver(updateAreasFullClass).observe(areasEl, { attributes: true, attributeFilter: ['class'] });
    }
    setTimeout(updateAreasFullClass, 150);
  });
})();

(function updateMobileBrandAndDotStatus() {
  const isMobTpl = () => {
    const isMob = window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
    return isMob && !document.body.classList.contains('mob-tpl-default');
  };

  function getActiveAreaLabel() {
    const isVis = id => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); };
    if (document.body.classList.contains('gw-mob-areas-full') || (isVis('areasView') && !isVis('areaMsgsView') && !isVis('netmailView') && !isVis('composeView'))) {
      return 'Все эхи';
    }
    if (isVis('netmailView')) return 'NETMAIL';
    if (isVis('composeView')) {
      if (typeof composeMode !== 'undefined' && composeMode === 'netmail') return 'NETMAIL';
      return (typeof currentArea !== 'undefined' && currentArea && currentArea.name) ? currentArea.name : '';
    }
    if (isVis('readView')) {
      const m = (typeof currentMsgs !== 'undefined' && Array.isArray(currentMsgs) && typeof currentMsgIdx === 'number') ? currentMsgs[currentMsgIdx] : null;
      if (m && m.area_name) return m.area_name;
      if (typeof currentArea !== 'undefined' && currentArea && currentArea.name) return currentArea.name;
      return 'NETMAIL';
    }
    if (isVis('areaMsgsView')) {
      return (typeof currentArea !== 'undefined' && currentArea && currentArea.name) ? currentArea.name : '';
    }
    return '';
  }

  function buildMobBrandLayout() {
    const brand = document.querySelector('header .brand');
    if (!brand) return;

    if (!brand.dataset.gwNewLayout) {
      brand.dataset.gwNewLayout = '1';
      document.getElementById('gwBrandBackArrow')?.remove();

      // Сохраняем исходный узел текста "GoldWeb"
      const titleNode = document.createElement('div');
      titleNode.id = 'gwMobBrandTitle';
      titleNode.textContent = 'GoldWeb';

      const areaNode = document.createElement('div');
      areaNode.id = 'gwMobBrandArea';

      const textCol = document.createElement('div');
      textCol.id = 'gwMobBrandCol';
      textCol.append(titleNode, areaNode);

      const arrowBox = document.createElement('div');
      arrowBox.id = 'gwMobBrandArrowSvg';
      arrowBox.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="miter"><line x1="20" y1="12" x2="5" y2="12"/><polyline points="12 5 5 12 12 19"/></svg>';

      // Скрываем старый голый текст "GoldWeb" внутри .brand, не удаляя скрытые спаны
      [...brand.childNodes].forEach(n => {
        if (n.nodeType === 3 && n.textContent.trim()) n.textContent = '';
      });
      brand.insertBefore(textCol, brand.firstChild);
      brand.insertBefore(arrowBox, brand.firstChild);
    }

    const areaEl = document.getElementById('gwMobBrandArea');
    const arrowEl = document.getElementById('gwMobBrandArrowSvg');
    if (areaEl) {
      const lbl = isMobTpl() ? getActiveAreaLabel() : '';
      areaEl.textContent = lbl;
      areaEl.classList.toggle('hidden', !lbl);
      const isAtRoot = lbl === 'Все эхи' || !lbl;
      if (arrowEl) arrowEl.classList.toggle('gw-hide-root-arrow', isAtRoot);
    }

    // Привязываем клик по точке статуса сети к синхронизации офлайн-кэша
    const netPill = document.getElementById('netStatus');
    if (netPill && !netPill.dataset.gwSyncClick) {
      netPill.dataset.gwSyncClick = '1';
      netPill.title = 'Синхронизировать офлайн-кэш';
      netPill.style.cursor = 'pointer';
      netPill.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof syncAllOffline === 'function') syncAllOffline();
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    buildMobBrandLayout();
    const mainEl = document.querySelector('main');
    if (mainEl) {
      new MutationObserver(buildMobBrandLayout).observe(mainEl, { attributes: true, subtree: true, attributeFilter: ['class'] });
    }
    setTimeout(buildMobBrandLayout, 150);
  });
})();

(function groupStatusDotAndCacheCount() {
  document.addEventListener('DOMContentLoaded', () => {
    const hdr = document.querySelector('header');
    const netPill = document.getElementById('netStatus');
    const syncBtn = document.getElementById('btnSyncOffline');
    if (hdr && netPill && syncBtn && !document.getElementById('gwStatusCacheCol')) {
      const col = document.createElement('div');
      col.id = 'gwStatusCacheCol';
      netPill.parentNode.insertBefore(col, netPill);
      col.append(netPill, syncBtn);
    }
  });
})();

(function autoOpenTopMessageInSplitOnMobile() {
  const isMobSplit = () => {
    const isMob = window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
    const isSplit = document.body.classList.contains('split-h') || document.body.classList.contains('split-v');
    return isMob && !document.body.classList.contains('mob-tpl-default') && isSplit;
  };

  let needAutoOpenTop = false;

  function openFirstVisibleMsgFromTopList() {
    if (!needAutoOpenTop || !isMobSplit()) return;
    if (typeof currentMsgs === 'undefined' || !Array.isArray(currentMsgs) || !currentMsgs.length) return;

    // Ищем самый первый кликабельный элемент сообщения в верхнем окне (с учётом сортировки)
    const firstRow = document.querySelector('#msgsList .msg-row[onclick*="openMessage"]');
    let targetIdx = 0;
    if (firstRow) {
      const m = (firstRow.getAttribute('onclick') || '').match(/openMessage\(\s*(\d+)/);
      if (m) targetIdx = Number(m[1]);
    } else if (typeof sortMsgItems === 'function') {
      const sorted = sortMsgItems(currentMsgs.map((m, idx) => ({ m, idx })), typeof echoSortMode !== 'undefined' ? echoSortMode : 'date');
      if (sorted.length) targetIdx = sorted[0].idx;
    }

    if (targetIdx >= 0 && targetIdx < currentMsgs.length && typeof openMessage === 'function') {
      needAutoOpenTop = false;
      openMessage(targetIdx, 'echo');
      // Возвращаем видимость списка сообщений в верхнем окне, если openMessage переключил фокус
      document.getElementById('areasView')?.classList.add('hidden');
      document.getElementById('areaMsgsView')?.classList.remove('hidden');
      document.body.classList.remove('gw-mob-areas-full');
    }
  }

  ['openArea', 'openSentArea', 'openCrosspostArea', 'openDraftsArea', 'openStarredArea'].forEach(fnName => {
    const orig = window[fnName];
    if (typeof orig === 'function') {
      window[fnName] = async function() {
        needAutoOpenTop = true;
        const res = await orig.apply(this, arguments);
        openFirstVisibleMsgFromTopList();
        return res;
      };
    }
  });

  const origRenderAreaMsgs = window.renderAreaMsgs;
  if (typeof origRenderAreaMsgs === 'function') {
    window.renderAreaMsgs = function() {
      const res = origRenderAreaMsgs.apply(this, arguments);
      if (needAutoOpenTop && typeof currentMsgs !== 'undefined' && currentMsgs.length > 0) {
        requestAnimationFrame(openFirstVisibleMsgFromTopList);
      }
      return res;
    };
  }
})();

(function highlightActiveMessageRowInSplit() {
  function syncActiveRowHighlight() {
    const isSplit = document.body.classList.contains('split-h') || document.body.classList.contains('split-v');
    document.querySelectorAll('#msgsList .msg-row.gw-active-msg, #netmailList .msg-row.gw-active-msg').forEach(el => {
      el.classList.remove('gw-active-msg');
      el.style.removeProperty('background');
      el.style.removeProperty('background-color');
      el.style.removeProperty('color');
      el.querySelectorAll('*').forEach(ch => ch.style.removeProperty('color'));
    });
    if (!isSplit) return;

    const idx = typeof currentMsgIdx === 'number' ? currentMsgIdx : -1;
    if (idx < 0) return;

    const selector = (typeof currentArea !== 'undefined' && currentArea)
      ? '#msgsList .msg-row[onclick*="openMessage(' + idx + ',"]'
      : '#netmailList .msg-row[onclick*="openMessage(' + idx + ',"]';

    const activeRow = document.querySelector(selector);
    if (activeRow) {
      activeRow.classList.add('gw-active-msg');
      activeRow.style.setProperty('background', '#888888', 'important');
      activeRow.style.setProperty('background-color', '#888888', 'important');
      activeRow.style.setProperty('color', '#000000', 'important');
      activeRow.querySelectorAll('*').forEach(ch => ch.style.setProperty('color', '#000000', 'important'));
      activeRow.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  const origOpenMsg = window.openMessage;
  if (typeof origOpenMsg === 'function') {
    window.openMessage = async function() {
      const res = await origOpenMsg.apply(this, arguments);
      requestAnimationFrame(syncActiveRowHighlight);
      return res;
    };
  }

  const origRenderArea = window.renderAreaMsgs;
  if (typeof origRenderArea === 'function') {
    window.renderAreaMsgs = function() {
      const res = origRenderArea.apply(this, arguments);
      requestAnimationFrame(syncActiveRowHighlight);
      return res;
    };
  }

  const origRenderNm = window.renderNetmail;
  if (typeof origRenderNm === 'function') {
    window.renderNetmail = function() {
      const res = origRenderNm.apply(this, arguments);
      requestAnimationFrame(syncActiveRowHighlight);
      return res;
    };
  }
})();

(function fixVisualSwipeNavigation() {
  const isMobSplit = () => {
    const isMob = window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
    const isSplit = document.body.classList.contains('split-h') || document.body.classList.contains('split-v');
    return isMob && !document.body.classList.contains('mob-tpl-default') && isSplit;
  };

  function navigateVisualList(step) {
    const isEcho = typeof currentArea !== 'undefined' && currentArea;
    const containerSel = isEcho ? '#msgsList' : '#netmailList';
    const rows = [...document.querySelectorAll(containerSel + ' .msg-row[onclick*="openMessage"]')];
    if (!rows.length) {
      if (typeof navMsg === 'function') navMsg(step);
      return;
    }

    const curIdx = typeof currentMsgIdx === 'number' ? currentMsgIdx : -1;
    const visualIndices = rows.map(r => {
      const m = (r.getAttribute('onclick') || '').match(/openMessage\(\s*(\d+)/);
      return m ? Number(m[1]) : -1;
    }).filter(i => i >= 0);

    if (!visualIndices.length) return;
    let pos = visualIndices.indexOf(curIdx);
    if (pos < 0) pos = 0;
    else pos = Math.min(visualIndices.length - 1, Math.max(0, pos + step));

    const nextMsgIdx = visualIndices[pos];
    if (typeof openMessage === 'function') {
      openMessage(nextMsgIdx, isEcho ? 'echo' : 'netmail');
    }
  }

  // Перехватываем свайпы на фазе capture до глобального обработчика app.js
  let sx = 0, sy = 0, swipingInRead = false;
  document.addEventListener('touchstart', e => {
    if (!isMobSplit() || e.touches.length !== 1) return;
    const inRead = e.target && e.target.closest && e.target.closest('#readView');
    if (inRead) {
      swipingInRead = true;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
    } else {
      swipingInRead = false;
    }
  }, { passive: true, capture: true });

  document.addEventListener('touchend', e => {
    if (!swipingInRead || !sx || e.changedTouches.length !== 1 || !isMobSplit()) return;
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    sx = 0; sy = 0; swipingInRead = false;

    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    // Останавливаем всплытие, чтобы глобальный обработчик app.js не сработал второй раз
    e.stopImmediatePropagation();

    // Слева направо (dx > 0, "След") -> на одну строку вниз по списку (+1)
    // Справа налево (dx < 0, "Пред") -> на одну строку вверх по списку (-1)
    navigateVisualList(dx > 0 ? 1 : -1);
  }, { passive: true, capture: true });
})();

(function fixMobileSearchTrigger() {
  document.addEventListener('DOMContentLoaded', () => {
    const sb = document.getElementById('btnMobSearch');
    if (sb) {
      sb.onclick = function(e) {
        if (e) e.stopPropagation();
        if (typeof openSearchView === 'function') openSearchView();
      };
    }
  });
})();

(function animateComposeSlideFromRight() {
  const isMobTpl = () => {
    const isMob = window.innerWidth <= 900 || window.matchMedia('(pointer: coarse)').matches;
    return isMob && !document.body.classList.contains('mob-tpl-default');
  };

  const origOpenComp = window.openComposer;
  if (typeof origOpenComp === 'function') {
    window.openComposer = function() {
      const res = origOpenComp.apply(this, arguments);
      const cv = document.getElementById('composeView');
      if (cv && isMobTpl()) {
        cv.classList.remove('gw-slide-in');
        void cv.offsetWidth; // принудительный reflow для перезапуска анимации
        cv.classList.add('gw-slide-in');
      }
      return res;
    };
  }
})();

(function syncRootArrowAndCacheBadge() {
  function refreshRootHeaderState() {
    const areaEl = document.getElementById('gwMobBrandArea');
    const arrowEl = document.getElementById('gwMobBrandArrowSvg');
    const isRoot = document.body.classList.contains('gw-mob-areas-full') ||
      (areaEl && (areaEl.textContent.trim() === 'Все эхи' || !areaEl.textContent.trim()));

    if (arrowEl) {
      arrowEl.classList.toggle('gw-hide-root-arrow', Boolean(isRoot));
    }
    if (isRoot && typeof updateOfflineCacheBadge === 'function') {
      updateOfflineCacheBadge('all');
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const sb = document.getElementById('btnSyncOffline');
    if (sb && !sb.dataset.gwStopProp) {
      sb.dataset.gwStopProp = '1';
      sb.addEventListener('click', e => e.stopPropagation());
    }

    const areaEl = document.getElementById('gwMobBrandArea');
    if (areaEl) {
      new MutationObserver(refreshRootHeaderState).observe(areaEl, { childList: true, characterData: true, subtree: true, attributes: true });
    }
    new MutationObserver(refreshRootHeaderState).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    setTimeout(refreshRootHeaderState, 150);
  });
})();
