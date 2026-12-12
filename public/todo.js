// Copyright (c) 2023-2026 Oleg Nazaroff 2:50/700
// SPDX-License-Identifier: AGPL-3.0-or-later

(function initGoldWebTodo() {
  let todoItemsCache = [];

  function ensureTodoDom() {
    const sub = document.getElementById('aboutSubmenu');
    if (sub && !document.getElementById('btnMenuTodo')) {
      const btn = Object.assign(document.createElement('button'), {
        id: 'btnMenuTodo',
        type: 'button',
        textContent: 'ToDo',
        onclick: e => {
          if (e) e.stopPropagation();
          if (typeof closeSettingsMenu === 'function') closeSettingsMenu();
          switchTab('todo');
        }
      });
      btn.style.cssText = 'text-align:left;width:100%;margin:0;';
      const faqBtn = [...sub.querySelectorAll('button')].find(b => /faq/i.test(b.textContent));
      if (faqBtn && faqBtn.nextSibling) sub.insertBefore(btn, faqBtn.nextSibling);
      else sub.appendChild(btn);
    }

    const faqView = document.getElementById('faqView');
    if (faqView && !document.getElementById('todoView')) {
      const view = document.createElement('div');
      view.id = 'todoView';
      view.className = 'hidden';
      view.innerHTML =
        '<div class="toolbar">' +
          '<button type="button" onclick="switchTab(\'areas\')">← Назад</button>' +
          '<b style="color:var(--gold);margin-left:4px;">ToDo — Задачи и пожелания</b>' +
        '</div>' +
        '<div id="todoAddCard" class="card" style="margin-bottom:10px;">' +
          '<div class="todo-form-grid">' +
            '<textarea id="todoInBroken" rows="2" placeholder="Не работает (описание ошибки)..."></textarea>' +
            '<textarea id="todoInFeature" rows="2" placeholder="Новая функция / хотелки..."></textarea>' +
            '<textarea id="todoInNotes" rows="2" placeholder="Примечания..."></textarea>' +
          '</div>' +
          '<div style="display:flex;justify-content:flex-end;margin-top:6px;">' +
            '<button type="button" class="primary" onclick="addTodoItem()">+ Добавить в ToDo</button>' +
          '</div>' +
        '</div>' +
        '<div class="card" style="padding:0;overflow:hidden;">' +
          '<div class="todo-grid-row todo-grid-head">' +
            '<div>Не работает</div>' +
            '<div>Новая функция / хотелки</div>' +
            '<div>Примечания</div>' +
            '<div style="text-align:center;">Испр.</div>' +
          '</div>' +
          '<div id="todoListBody"><div style="padding:12px;color:var(--muted);">Загрузка...</div></div>' +
        '</div>';
      faqView.parentNode.insertBefore(view, faqView.nextSibling);
    }
  }

  function renderTodoList() {
    const body = document.getElementById('todoListBody');
    if (!body) return;
    const isAdmin = Boolean(typeof currentUser !== 'undefined' && currentUser && currentUser.is_admin);
    const addCard = document.getElementById('todoAddCard');
    if (addCard) addCard.classList.toggle('hidden', Boolean(currentUser && currentUser.is_demo));

    if (!todoItemsCache.length) {
      body.innerHTML = '<div style="padding:12px;color:var(--muted);">Список ToDo пока пуст.</div>';
      return;
    }

    body.innerHTML = todoItemsCache.map(it => {
      const fixed = Boolean(it.is_fixed);
      const delBtn = isAdmin
        ? '<button type="button" onclick="deleteTodoItem(' + Number(it.id) + ')" style="padding:1px 5px;margin-top:4px;font-size:11px !important;color:var(--red);border-color:rgba(255,107,107,0.35);" title="Удалить">✕</button>'
        : '';
      return '<div class="faq-zebra-item todo-grid-row ' + (fixed ? 'todo-fixed' : '') + '">' +
        '<div class="todo-cell" data-lbl="Не работает:">' + esc(it.broken || '—') + '</div>' +
        '<div class="todo-cell" data-lbl="Новая функция / хотелки:">' + esc(it.feature || '—') + '</div>' +
        '<div class="todo-cell" data-lbl="Примечания:">' + esc(it.notes || '—') +
          (it.created_by ? '<div style="font-size:0.78em;color:var(--muted);margin-top:3px;">от: ' + esc(it.created_by) + '</div>' : '') +
        '</div>' +
        '<div class="todo-cell todo-check-cell">' +
          '<input type="checkbox" ' + (fixed ? 'checked' : '') + (isAdmin ? '' : ' disabled') +
          ' onchange="toggleTodoFixed(' + Number(it.id) + ', this)" style="width:18px;height:18px;margin:0;cursor:' + (isAdmin ? 'pointer' : 'not-allowed') + ';" />' +
          delBtn +
        '</div>' +
      '</div>';
    }).join('');
  }

  window.openTodo = async function() {
    ensureTodoDom();
    const uid = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : 0;
    const lsKey = 'gw_todo_cache_' + uid;
    try {
      const cached = JSON.parse(localStorage.getItem(lsKey) || '[]');
      if (Array.isArray(cached) && cached.length) {
        todoItemsCache = cached;
        renderTodoList();
      }
    } catch (e) {}

    try {
      const fresh = await api('/api/todo');
      todoItemsCache = Array.isArray(fresh) ? fresh : [];
      try { localStorage.setItem(lsKey, JSON.stringify(todoItemsCache)); } catch (e) {}
      renderTodoList();
    } catch (e) {
      if (!todoItemsCache.length) {
        const body = document.getElementById('todoListBody');
        const msg = /Unexpected token/i.test(e.message)
          ? 'API /api/todo недоступен (перезапустите server.js)'
          : e.message;
        if (body) body.innerHTML = '<div style="padding:12px;color:var(--red);">Ошибка загрузки: ' + esc(msg) + '</div>';
      }
    }
  };

  window.addTodoItem = async function() {
    const bEl = document.getElementById('todoInBroken');
    const fEl = document.getElementById('todoInFeature');
    const nEl = document.getElementById('todoInNotes');
    const broken = bEl ? bEl.value.trim() : '';
    const feature = fEl ? fEl.value.trim() : '';
    const notes = nEl ? nEl.value.trim() : '';
    if (!broken && !feature && !notes) return showToast('Заполните хотя бы одно поле', true);
    try {
      await api('/api/todo', { method: 'POST', body: JSON.stringify({ broken, feature, notes }) });
      if (bEl) bEl.value = '';
      if (fEl) fEl.value = '';
      if (nEl) nEl.value = '';
      showToast('Добавлено в ToDo');
      await window.openTodo();
    } catch (e) {
      showToast(e.message, true);
    }
  };

  window.toggleTodoFixed = async function(id, cb) {
    const want = cb.checked;
    cb.disabled = true;
    try {
      await api('/api/todo/' + id + '/toggle', { method: 'POST', body: JSON.stringify({ is_fixed: want }) });
      const it = todoItemsCache.find(x => Number(x.id) === Number(id));
      if (it) it.is_fixed = want;
      const uid = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : 0;
      try { localStorage.setItem('gw_todo_cache_' + uid, JSON.stringify(todoItemsCache)); } catch (e) {}
      renderTodoList();
    } catch (e) {
      cb.checked = !want;
      showToast(e.message, true);
    } finally {
      cb.disabled = false;
    }
  };

  window.deleteTodoItem = async function(id) {
    if (!confirm('Удалить запись из ToDo?')) return;
    try {
      await api('/api/todo/' + id, { method: 'DELETE' });
      todoItemsCache = todoItemsCache.filter(x => Number(x.id) !== Number(id));
      renderTodoList();
      showToast('Запись удалена');
    } catch (e) {
      showToast(e.message, true);
    }
  };

  if (typeof GW_SERVICE_IDS !== 'undefined' && !GW_SERVICE_IDS.includes('todoView')) {
    GW_SERVICE_IDS.push('todoView');
  }

  const origHideAll = window.hideAllViews;
  window.hideAllViews = function() {
    if (typeof origHideAll === 'function') origHideAll.apply(this, arguments);
    document.getElementById('todoView')?.classList.add('hidden');
  };

  const origSwitchTab = window.switchTab;
  window.switchTab = async function(tab) {
    ensureTodoDom();
    const res = typeof origSwitchTab === 'function' ? await origSwitchTab.apply(this, arguments) : undefined;
    if (tab === 'todo') {
      document.getElementById('todoView')?.classList.remove('hidden');
      if (typeof saveNavState === 'function') saveNavState({ view: 'todo' });
      if (typeof window.syncGoldWebUiState === 'function') window.syncGoldWebUiState();
      await window.openTodo();
    }
    return res;
  };

  const origSyncUi = window.syncGoldWebUiState;
  window.syncGoldWebUiState = function() {
    if (typeof origSyncUi === 'function') origSyncUi.apply(this, arguments);
    const areaEl = document.getElementById('gwMobBrandArea');
    const tv = document.getElementById('todoView');
    if (areaEl && tv && !tv.classList.contains('hidden')) {
      areaEl.textContent = 'ToDo';
      areaEl.classList.remove('hidden');
    }
  };

  document.addEventListener('DOMContentLoaded', ensureTodoDom);
  if (document.readyState !== 'loading') ensureTodoDom();
})();
