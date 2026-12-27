// Copyright (c) 2023-2026 Oleg Nazaroff 2:50/700
// SPDX-License-Identifier: AGPL-3.0-or-later

(function initGoldWebPagesAdmin() {
  let pagesCache = [];
  let activeCustomSlug = null;
  let adminEditingSlug = null;

  const LS_KEY = 'gw_pages_cache_v1';

  function loadLocalPages() {
    try {
      const arr = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
      if (Array.isArray(arr) && arr.length) pagesCache = arr;
    } catch (e) {}
  }

  function saveLocalPages() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(pagesCache)); } catch (e) {}
  }

  async function syncPagesFromServer() {
    if (typeof token === 'undefined' || !token) return;
    try {
      const fresh = await api('/api/pages');
      if (Array.isArray(fresh)) {
        pagesCache = fresh;
        saveLocalPages();
        renderCustomMenuButtons();
      }
    } catch (e) {}
  }

  function ensurePagesDom() {
    // 1. Кнопка "Разделы / FAQ" в подменю "Основные" (только для админа)
    const mainSub = document.getElementById('SetMainSubmenu');
    const isAdmin = Boolean(typeof currentUser !== 'undefined' && currentUser && currentUser.is_admin);
    if (mainSub) {
      let admBtn = document.getElementById('btnMenuPagesAdmin');
      if (!admBtn) {
        admBtn = Object.assign(document.createElement('button'), {
          id: 'btnMenuPagesAdmin',
          type: 'button',
          textContent: 'Разделы / FAQ',
          onclick: e => {
            if (e) e.stopPropagation();
            if (typeof closeSettingsMenu === 'function') closeSettingsMenu();
            switchTab('pagesAdmin');
          }
        });
        admBtn.style.cssText = 'text-align:left;width:100%;margin:0;color:var(--gold);';
        mainSub.appendChild(admBtn);
      }
      admBtn.classList.toggle('hidden', !isAdmin);
    }

    // 2. Экран просмотра кастомного раздела (#customPageView)
    const faqView = document.getElementById('faqView');
    if (faqView && !document.getElementById('customPageView')) {
      const cView = document.createElement('div');
      cView.id = 'customPageView';
      cView.className = 'hidden';
      cView.innerHTML =
        '<div class="toolbar">' +
          '<button type="button" onclick="switchTab(\'areas\')">← Назад</button>' +
          '<b id="customPageTitle" style="color:var(--gold);margin-left:4px;">Раздел</b>' +
        '</div>' +
        '<div id="customPageContent" class="card" style="padding:0;overflow:hidden;"></div>';
      faqView.parentNode.insertBefore(cView, faqView.nextSibling);
    }

    // 3. Экран админки разделов (#pagesAdminView)
    if (faqView && !document.getElementById('pagesAdminView')) {
      const aView = document.createElement('div');
      aView.id = 'pagesAdminView';
      aView.className = 'hidden';
      aView.innerHTML =
        '<div class="toolbar">' +
          '<button type="button" onclick="switchTab(\'areas\')">← Назад</button>' +
          '<b style="color:var(--gold);margin-left:4px;">Управление разделами, FAQ и Помощью</b>' +
        '</div>' +
        '<div class="card" style="margin-bottom:10px;">' +
          '<div style="color:var(--cyan);font-weight:bold;margin-bottom:6px;">Создать новый кастомный раздел с кнопкой в меню</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">' +
            '<input type="text" id="newPageTitle" placeholder="Название кнопки и раздела (например: Правила узла)" style="flex:1;min-width:200px;margin:0;padding:6px 8px;" />' +
            '<select id="newPageMenuPlace" style="width:auto;margin:0;padding:6px 8px;">' +
              '<option value="about">В подменю «О программе»</option>' +
              '<option value="main">В главное меню «Настройки»</option>' +
            '</select>' +
            '<button type="button" class="primary" onclick="createCustomPage()">+ Создать раздел</button>' +
          '</div>' +
        '</div>' +
        '<div class="card" style="margin-bottom:10px;">' +
          '<div style="color:var(--cyan);font-weight:bold;margin-bottom:6px;">Выберите раздел для редактирования:</div>' +
          '<div id="pagesSelectorBar" style="display:flex;flex-wrap:wrap;gap:6px;"></div>' +
        '</div>' +
        '<div id="pageEditorCard" class="card hidden"></div>';
      faqView.parentNode.insertBefore(aView, faqView.nextSibling);
    }
  }

  function renderCustomMenuButtons() {
    ensurePagesDom();
    document.querySelectorAll('.gw-custom-menu-btn').forEach(el => el.remove());

    const customPages = pagesCache.filter(p => p.page_type === 'custom');
    for (const p of customPages) {
      const btn = Object.assign(document.createElement('button'), {
        type: 'button',
        className: 'gw-custom-menu-btn',
        textContent: p.title,
        onclick: e => {
          if (e) e.stopPropagation();
          if (typeof closeSettingsMenu === 'function') closeSettingsMenu();
          openCustomPage(p.slug);
        }
      });
      btn.style.cssText = 'text-align:left;width:100%;margin:0;';

      if (p.menu_place === 'main') {
        const sm = document.getElementById('settingsMenu');
        const aboutWrap = document.getElementById('btnAboutSubmenu')?.parentElement;
        if (sm) {
          if (aboutWrap) sm.insertBefore(btn, aboutWrap);
          else sm.appendChild(btn);
        }
      } else {
        const sub = document.getElementById('aboutSubmenu');
        const aboutBtn = document.getElementById('tabAbout');
        if (sub) {
          if (aboutBtn) sub.insertBefore(btn, aboutBtn);
          else sub.appendChild(btn);
        }
      }
    }
  }

  function renderRichCustomHtml(raw) {
    const str = String(raw || '');
    if (!str) return '';

    const ALLOWED_TAGS = new Set([
      'A', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'CODE', 'PRE',
      'BR', 'P', 'UL', 'OL', 'LI', 'H3', 'H4', 'HR', 'SPAN', 'DIV'
    ]);

    const linkifyTextNode = (txt) => {
      const urlRe = /((?:https?|ftps?|gopher|telnet):\/\/[^\s<>"'\]\)]+|\bwww\.[^\s<>"'\]\)]+)/gi;
      const frag = document.createDocumentFragment();
      let lastIdx = 0, m;
      while ((m = urlRe.exec(txt)) !== null) {
        if (m.index > lastIdx) {
          frag.appendChild(document.createTextNode(txt.slice(lastIdx, m.index)));
        }
        let rawUrl = m[0], trail = '';
        while (/[.,;:!?)]$/.test(rawUrl)) {
          trail = rawUrl.slice(-1) + trail;
          rawUrl = rawUrl.slice(0, -1);
        }
        const href = /^www\./i.test(rawUrl) ? ('https://' + rawUrl) : rawUrl;
        const a = document.createElement('a');
        a.className = 'msg-link';
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = rawUrl;
        frag.appendChild(a);
        if (trail) frag.appendChild(document.createTextNode(trail));
        lastIdx = m.index + m[0].length;
      }
      if (lastIdx < txt.length) {
        frag.appendChild(document.createTextNode(txt.slice(lastIdx)));
      }
      return frag;
    };

    // Парсим через изолированный <template> (скрипты внутри template не выполняются)
    const tpl = document.createElement('template');
    tpl.innerHTML = str;

    const cleanNode = (node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === Node.TEXT_NODE) {
          // Голые URL превращаем в ссылки только если мы не внутри уже существующего тега <a>
          if (!child.parentElement || child.parentElement.tagName !== 'A') {
            const linked = linkifyTextNode(child.textContent);
            child.replaceWith(linked);
          }
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          const tag = child.tagName.toUpperCase();
          if (!ALLOWED_TAGS.has(tag)) {
            // Неразрешённый тег (например <script> или <style>) полностью удаляем
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT') {
              child.remove();
            } else {
              // Остальные неизвестные теги разворачиваем в безопасный текст
              cleanNode(child);
              child.replaceWith(...child.childNodes);
            }
            continue;
          }

          // Очищаем все атрибуты, оставляя только безопасный href у <a>
          const attrs = [...child.attributes];
          let safeHref = '';
          for (const attr of attrs) {
            if (tag === 'A' && attr.name.toLowerCase() === 'href') {
              const val = attr.value.trim();
              if (/^(https?:|mailto:|tel:|ftps?:|\/|#)/i.test(val)) {
                safeHref = val;
              }
            }
            child.removeAttribute(attr.name);
          }

          if (tag === 'A') {
            if (safeHref) {
              child.setAttribute('href', safeHref);
              child.setAttribute('target', '_blank');
              child.setAttribute('rel', 'noopener noreferrer');
              child.className = 'msg-link';
            } else {
              cleanNode(child);
              child.replaceWith(...child.childNodes);
              continue;
            }
          }

          cleanNode(child);
        } else {
          child.remove();
        }
      }
    };

    cleanNode(tpl.content);
    const wrap = document.createElement('div');
    wrap.appendChild(tpl.content);
    return wrap.innerHTML;
  }

  window.openCustomPage = async function(slug) {
    activeCustomSlug = slug;
    if (typeof hideAllViews === 'function') hideAllViews();
    const view = document.getElementById('customPageView');
    if (view) view.classList.remove('hidden');

    if (!pagesCache.length) await syncPagesFromServer();
    const page = pagesCache.find(p => p.slug === slug);
    const titleEl = document.getElementById('customPageTitle');
    const box = document.getElementById('customPageContent');

    if (!page) {
      if (titleEl) titleEl.textContent = 'Раздел не найден';
      if (box) box.innerHTML = '<div style="padding:12px;color:var(--muted);">Раздел удалён или недоступен.</div>';
      return;
    }

    if (titleEl) titleEl.textContent = page.title;
    if (typeof saveNavState === 'function') saveNavState({ view: 'customPage', slug });
    if (typeof window.syncGoldWebUiState === 'function') window.syncGoldWebUiState();

    const blocks = Array.isArray(page.content_json) ? page.content_json : [];
    if (!blocks.length) {
      box.innerHTML = '<div style="padding:12px;color:var(--muted);">Этот раздел пока пуст.</div>';
      return;
    }

    box.innerHTML = blocks.map(b =>
      '<div class="faq-zebra-item">' +
//        (b.heading ? '<div style="color:var(--gold);font-weight:bold;margin-bottom:4px;">' + esc(b.heading) + '</div>' : '') +
//        '<div style="color:var(--text);white-space:pre-wrap;word-break:break-word;">' + esc(b.body || '') + '</div>' +
          (b.heading ? '<div style="color:var(--gold);font-weight:bold;margin-bottom:4px;">' + renderRichCustomHtml(b.heading) + '</div>' : '') +
          '<div style="color:var(--text);white-space:pre-wrap;word-break:break-word;">' + renderRichCustomHtml(b.body || '') + '</div>' +
      '</div>'
    ).join('');
  };

  window.openFaq = function() {
    const box = document.getElementById('faqContent');
    if (!box) return;
    const page = pagesCache.find(p => p.slug === 'faq');
    const items = (page && Array.isArray(page.content_json) && page.content_json.length)
      ? page.content_json
      : [{ q: 'Куда делся мой нетмейл? Исчезли все сообщения!', a: 'Посмотрите, не включена ли в настройках кнопка «Только новые»?' }];

    box.innerHTML = items.map(it =>
      '<div class="faq-zebra-item">' +
//        '<div style="color:var(--gold);font-weight:bold;margin-bottom:4px;">В: ' + esc(it.q || '') + '</div>' +
//        '<div style="color:var(--text);white-space:pre-wrap;">О: ' + esc(it.a || '') + '</div>' +
      '<div style="color:var(--gold);font-weight:bold;margin-bottom:4px;">В: ' + renderRichCustomHtml(it.q || '') + '</div>' +
      '<div style="color:var(--text);white-space:pre-wrap;">О: ' + renderRichCustomHtml(it.a || '') + '</div>' +
      '</div>'
    ).join('');
  };

  window.openHelp = function() {
    const box = document.getElementById('helpContent');
    if (!box) return;
    const page = pagesCache.find(p => p.slug === 'help');
    const sections = (page && Array.isArray(page.content_json)) ? page.content_json : [];

    box.innerHTML = sections.map(sec =>
      '<div style="margin-bottom:14px;">' +
        '<div style="color:var(--cyan);font-weight:bold;border-bottom:1px solid var(--border);padding-bottom:3px;margin-bottom:6px;">' + esc(sec.title || '') + '</div>' +
        (Array.isArray(sec.items) ? sec.items : []).map(([key, desc]) =>
          '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:4px 0;border-bottom:1px dashed rgba(255,255,255,0.06);">' +
            '<span style="color:var(--gold);flex:1;">' + esc(key || '') + '</span>' +
            '<span style="color:var(--text);text-align:right;flex:1;">' + esc(desc || '') + '</span>' +
          '</div>'
        ).join('') +
      '</div>'
    ).join('');
  };

  window.openPagesAdmin = async function() {
    ensurePagesDom();
    await syncPagesFromServer();
    const bar = document.getElementById('pagesSelectorBar');
    if (!bar) return;

    bar.innerHTML = pagesCache.map(p => {
      const act = adminEditingSlug === p.slug ? 'active' : '';
      return '<button type="button" class="' + act + '" onclick="selectPageToEdit(\'' + esc(p.slug) + '\')" style="margin:0;">' + esc(p.title) + '</button>';
    }).join('');

    if (!adminEditingSlug && pagesCache.length) {
      selectPageToEdit(pagesCache[0].slug);
    } else if (adminEditingSlug) {
      selectPageToEdit(adminEditingSlug);
    }
  };
  window.selectPageToEdit = function(slug) {
    adminEditingSlug = slug;
    document.querySelectorAll('#pagesSelectorBar button').forEach(b => {
      b.classList.toggle('active', b.getAttribute('onclick')?.includes("'" + slug + "'"));
    });

    const page = pagesCache.find(p => p.slug === slug);
    const card = document.getElementById('pageEditorCard');
    if (!page || !card) return;
    card.classList.remove('hidden');

    const isCustom = page.page_type === 'custom';
    const metaHtml = isCustom
      ? '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border);">' +
          '<input type="text" id="editPageTitle" value="' + esc(page.title) + '" placeholder="Название раздела" style="flex:1;min-width:180px;margin:0;padding:5px 8px;font-weight:bold;color:var(--gold);" />' +
          '<select id="editPageMenuPlace" style="width:auto;margin:0;padding:5px 8px;">' +
            '<option value="about"' + (page.menu_place === 'about' ? ' selected' : '') + '>Подменю «О программе»</option>' +
            '<option value="main"' + (page.menu_place === 'main' ? ' selected' : '') + '>Главное меню «Настройки»</option>' +
          '</select>' +
          '<button type="button" onclick="deleteCustomPage(\'' + esc(page.slug) + '\')" style="color:var(--red);margin:0;">Удалить раздел</button>' +
        '</div>'
      : '<div style="color:var(--gold);font-weight:bold;margin-bottom:8px;">Системный раздел: ' + esc(page.title) + '</div>';

    let itemsHtml = '';
    const data = Array.isArray(page.content_json) ? page.content_json : [];

    if (page.page_type === 'faq') {
      itemsHtml = '<div id="pageItemsBox">' + data.map(it =>
        '<div class="page-edit-row card" style="padding:8px;margin-bottom:6px;background:rgba(0,0,0,0.2);">' +
          '<input class="pe-q" value="' + esc(it.q || '') + '" placeholder="Вопрос (В:)" style="margin-bottom:4px;color:var(--gold);" />' +
          '<textarea class="pe-a" rows="2" placeholder="Ответ (О:)" style="margin-bottom:4px;">' + esc(it.a || '') + '</textarea>' +
          '<button type="button" onclick="this.parentElement.remove()" style="padding:2px 8px;color:var(--red);">✕ Удалить вопрос</button>' +
        '</div>'
      ).join('') + '</div>' +
      '<button type="button" onclick="addFaqEditRow()" style="margin-top:4px;">+ Добавить вопрос / ответ</button>';
    } else if (page.page_type === 'help') {
      itemsHtml = '<div id="pageItemsBox">' + data.map(sec =>
        '<div class="page-edit-sec card" style="padding:8px;margin-bottom:8px;background:rgba(0,0,0,0.2);">' +
          '<div style="display:flex;gap:6px;margin-bottom:6px;">' +
            '<input class="pe-sec-title" value="' + esc(sec.title || '') + '" placeholder="Заголовок блока" style="flex:1;margin:0;color:var(--cyan);font-weight:bold;" />' +
            '<button type="button" onclick="this.closest(\'.page-edit-sec\').remove()" style="color:var(--red);margin:0;">✕ Блок</button>' +
          '</div>' +
          '<div class="pe-sub-list">' +
            (Array.isArray(sec.items) ? sec.items : []).map(([k, v]) =>
              '<div class="pe-sub-row" style="display:flex;gap:4px;margin-bottom:4px;">' +
                '<input class="pe-k" value="' + esc(k || '') + '" placeholder="Кнопка / клавиша" style="flex:1;margin:0;padding:4px 6px;color:var(--gold);" />' +
                '<input class="pe-v" value="' + esc(v || '') + '" placeholder="Описание действия" style="flex:1.4;margin:0;padding:4px 6px;" />' +
                '<button type="button" onclick="this.parentElement.remove()" style="padding:2px 7px;margin:0;">✕</button>' +
              '</div>'
            ).join('') +
          '</div>' +
          '<button type="button" onclick="addHelpSubRow(this.previousElementSibling)" style="padding:2px 8px;font-size:0.85em;margin-top:4px;">+ Строка</button>' +
        '</div>'
      ).join('') + '</div>' +
      '<button type="button" onclick="addHelpSecRow()" style="margin-top:4px;">+ Добавить блок помощи</button>';
    } else {
      itemsHtml = '<div id="pageItemsBox">' + data.map(b =>
        '<div class="page-edit-row card" style="padding:8px;margin-bottom:6px;background:rgba(0,0,0,0.2);">' +
          '<input class="pe-h" value="' + esc(b.heading || '') + '" placeholder="Подзаголовок абзаца (необязательно)" style="margin-bottom:4px;color:var(--gold);font-weight:bold;" />' +
          '<textarea class="pe-b" rows="3" placeholder="Текст абзаца..." style="margin-bottom:4px;">' + esc(b.body || '') + '</textarea>' +
          '<button type="button" onclick="this.parentElement.remove()" style="padding:2px 8px;color:var(--red);">✕ Удалить абзац</button>' +
        '</div>'
      ).join('') + '</div>' +
      '<button type="button" onclick="addCustomBlockRow()" style="margin-top:4px;">+ Добавить абзац (строку зебры)</button>';
    }

    card.innerHTML = metaHtml + itemsHtml +
      '<div style="display:flex;justify-content:flex-end;margin-top:12px;padding-top:8px;border-top:1px solid var(--border);">' +
        '<button type="button" class="primary" onclick="saveEditedPage(\'' + esc(page.slug) + '\')">Сохранить раздел</button>' +
      '</div>';
  };

  window.addFaqEditRow = function() {
    const box = document.getElementById('pageItemsBox');
    if (!box) return;
    const d = document.createElement('div');
    d.className = 'page-edit-row card';
    d.style.cssText = 'padding:8px;margin-bottom:6px;background:rgba(0,0,0,0.2);';
    d.innerHTML = '<input class="pe-q" placeholder="Вопрос (В:)" style="margin-bottom:4px;color:var(--gold);" /><textarea class="pe-a" rows="2" placeholder="Ответ (О:)" style="margin-bottom:4px;"></textarea><button type="button" onclick="this.parentElement.remove()" style="padding:2px 8px;color:var(--red);">✕ Удалить вопрос</button>';
    box.appendChild(d);
  };

  window.addHelpSubRow = function(list) {
    if (!list) return;
    const r = document.createElement('div');
    r.className = 'pe-sub-row';
    r.style.cssText = 'display:flex;gap:4px;margin-bottom:4px;';
    r.innerHTML = '<input class="pe-k" placeholder="Кнопка / клавиша" style="flex:1;margin:0;padding:4px 6px;color:var(--gold);" /><input class="pe-v" placeholder="Описание действия" style="flex:1.4;margin:0;padding:4px 6px;" /><button type="button" onclick="this.parentElement.remove()" style="padding:2px 7px;margin:0;">✕</button>';
    list.appendChild(r);
  };

  window.addHelpSecRow = function() {
    const box = document.getElementById('pageItemsBox');
    if (!box) return;
    const d = document.createElement('div');
    d.className = 'page-edit-sec card';
    d.style.cssText = 'padding:8px;margin-bottom:8px;background:rgba(0,0,0,0.2);';
    d.innerHTML = '<div style="display:flex;gap:6px;margin-bottom:6px;"><input class="pe-sec-title" placeholder="Заголовок блока" style="flex:1;margin:0;color:var(--cyan);font-weight:bold;" /><button type="button" onclick="this.closest(\'.page-edit-sec\').remove()" style="color:var(--red);margin:0;">✕ Блок</button></div><div class="pe-sub-list"></div><button type="button" onclick="addHelpSubRow(this.previousElementSibling)" style="padding:2px 8px;font-size:0.85em;margin-top:4px;">+ Строка</button>';
    box.appendChild(d);
    addHelpSubRow(d.querySelector('.pe-sub-list'));
  };

  window.addCustomBlockRow = function() {
    const box = document.getElementById('pageItemsBox');
    if (!box) return;
    const d = document.createElement('div');
    d.className = 'page-edit-row card';
    d.style.cssText = 'padding:8px;margin-bottom:6px;background:rgba(0,0,0,0.2);';
    d.innerHTML = '<input class="pe-h" placeholder="Подзаголовок абзаца (необязательно)" style="margin-bottom:4px;color:var(--gold);font-weight:bold;" /><textarea class="pe-b" rows="3" placeholder="Текст абзаца..." style="margin-bottom:4px;"></textarea><button type="button" onclick="this.parentElement.remove()" style="padding:2px 8px;color:var(--red);">✕ Удалить абзац</button>';
    box.appendChild(d);
  };
  window.createCustomPage = async function() {
    const title = document.getElementById('newPageTitle')?.value.trim();
    const menu_place = document.getElementById('newPageMenuPlace')?.value || 'about';
    if (!title) return showToast('Введите название раздела', true);
    try {
      const r = await api('/api/pages', {
        method: 'POST',
        body: JSON.stringify({ title, menu_place, content_json: [{ heading: title, body: 'Текст нового раздела...' }] })
      });
      document.getElementById('newPageTitle').value = '';
      showToast('Раздел создан');
      adminEditingSlug = r.page ? r.page.slug : null;
      await openPagesAdmin();
    } catch (e) { showToast(e.message, true); }
  };

  window.saveEditedPage = async function(slug) {
    const page = pagesCache.find(p => p.slug === slug);
    if (!page) return;
    let content_json = [];
    if (page.page_type === 'faq') {
      content_json = [...document.querySelectorAll('#pageItemsBox .page-edit-row')].map(r => ({
        q: r.querySelector('.pe-q')?.value.trim() || '',
        a: r.querySelector('.pe-a')?.value.trim() || ''
      })).filter(x => x.q || x.a);
    } else if (page.page_type === 'help') {
      content_json = [...document.querySelectorAll('#pageItemsBox .page-edit-sec')].map(s => ({
        title: s.querySelector('.pe-sec-title')?.value.trim() || '',
        items: [...s.querySelectorAll('.pe-sub-row')].map(r => [
          r.querySelector('.pe-k')?.value.trim() || '',
          r.querySelector('.pe-v')?.value.trim() || ''
        ]).filter(([k, v]) => k || v)
      })).filter(s => s.title || s.items.length);
    } else {
      content_json = [...document.querySelectorAll('#pageItemsBox .page-edit-row')].map(r => ({
        heading: r.querySelector('.pe-h')?.value.trim() || '',
        body: r.querySelector('.pe-b')?.value.trim() || ''
      })).filter(x => x.heading || x.body);
    }

    const title = page.page_type === 'custom' ? (document.getElementById('editPageTitle')?.value.trim() || page.title) : page.title;
    const menu_place = page.page_type === 'custom' ? (document.getElementById('editPageMenuPlace')?.value || 'about') : page.menu_place;

    try {
      await api('/api/pages/' + slug, {
        method: 'PUT',
        body: JSON.stringify({ title, menu_place, sort_order: page.sort_order, content_json })
      });
      showToast('Раздел сохранён в базе');
      await openPagesAdmin();
    } catch (e) { showToast(e.message, true); }
  };

  window.deleteCustomPage = async function(slug) {
    if (!confirm('Удалить этот раздел и кнопку из меню?')) return;
    try {
      await api('/api/pages/' + slug, { method: 'DELETE' });
      adminEditingSlug = null;
      document.getElementById('pageEditorCard')?.classList.add('hidden');
      showToast('Раздел удалён');
      await openPagesAdmin();
    } catch (e) { showToast(e.message, true); }
  };

  if (typeof GW_SERVICE_IDS !== 'undefined') {
    ['customPageView', 'pagesAdminView'].forEach(id => { if (!GW_SERVICE_IDS.includes(id)) GW_SERVICE_IDS.push(id); });
  }

  const origHideAll = window.hideAllViews;
  window.hideAllViews = function() {
    if (typeof origHideAll === 'function') origHideAll.apply(this, arguments);
    document.getElementById('customPageView')?.classList.add('hidden');
    document.getElementById('pagesAdminView')?.classList.add('hidden');
  };

  const origSwitchTab = window.switchTab;
  window.switchTab = async function(tab) {
    ensurePagesDom();
    if (tab === 'pagesAdmin' && !(typeof currentUser !== 'undefined' && currentUser && currentUser.is_admin)) {
      tab = 'areas';
    }
    const res = typeof origSwitchTab === 'function' ? await origSwitchTab.apply(this, arguments) : undefined;
    if (tab === 'pagesAdmin') {
      document.getElementById('pagesAdminView')?.classList.remove('hidden');
      if (typeof window.syncGoldWebUiState === 'function') window.syncGoldWebUiState();
      await window.openPagesAdmin();
    } else if (tab === 'faq') {
      await syncPagesFromServer();
      window.openFaq();
    } else if (tab === 'help') {
      await syncPagesFromServer();
      window.openHelp();
    }
    return res;
  };

  const origSyncUi = window.syncGoldWebUiState;
  window.syncGoldWebUiState = function() {
    if (typeof origSyncUi === 'function') origSyncUi.apply(this, arguments);
    const areaEl = document.getElementById('gwMobBrandArea');
    if (!areaEl) return;
    const cv = document.getElementById('customPageView');
    const av = document.getElementById('pagesAdminView');
    if (cv && !cv.classList.contains('hidden')) {
      const p = pagesCache.find(x => x.slug === activeCustomSlug);
      areaEl.textContent = p ? p.title : 'Раздел';
      areaEl.classList.remove('hidden');
    } else if (av && !av.classList.contains('hidden')) {
      areaEl.textContent = 'Разделы';
      areaEl.classList.remove('hidden');
    }
  };

  const origEnterApp = window.enterApp;
  if (typeof origEnterApp === 'function') {
    window.enterApp = async function() {
      const r = await origEnterApp.apply(this, arguments);
      ensurePagesDom();
      await syncPagesFromServer();
      return r;
    };
  }

  loadLocalPages();
  document.addEventListener('DOMContentLoaded', () => { ensurePagesDom(); renderCustomMenuButtons(); });
  if (document.readyState !== 'loading') { ensurePagesDom(); renderCustomMenuButtons(); }
})();
