// Copyright (c) 2023-2026 Oleg Nazaroff 2:50/700
// SPDX-License-Identifier: AGPL-3.0-or-later

(function initGoldWebTodo() {
  let todoItemsCache = [];
  let editingTodoId = null;
  let todoFilterMode = 'all';
  let todoSearchQuery = '';

  const PRIO_META = {
    red:    { color: '#ff4d4f', label: 'Срочно' },
    yellow: { color: '#f5cb5c', label: 'Средней срочности' },
    green:  { color: '#6ede8a', label: 'По мере возможности' }
  };

  function toDatetimeLocalVal(ts) {
    const d = ts ? new Date(Number(ts)) : new Date();
    if (isNaN(d.getTime())) return '';
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatShortDate(ts) {
    const d = ts ? new Date(Number(ts)) : null;
    if (!d || isNaN(d.getTime())) return '—';
    return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  }

  function renderPrioDot(prio) {
    const meta = PRIO_META[prio] || PRIO_META.green;
    return `<span class="todo-prio-dot" style="background:${meta.color};box-shadow:0 0 6px ${meta.color};" title="${meta.label}"></span>`;
  }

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
          '<div id="todoEditorBanner" class="hidden" style="color:var(--gold);font-weight:bold;margin-bottom:6px;">Редактирование записи #<span id="todoEditNum"></span></div>' +
          '<div class="todo-form-grid">' +
            '<textarea id="todoInBroken" rows="2" placeholder="Не работает (описание ошибки)..."></textarea>' +
            '<textarea id="todoInFeature" rows="2" placeholder="Новая функция / хотелки..."></textarea>' +
            '<textarea id="todoInNotes" rows="2" placeholder="Примечания..."></textarea>' +
          '</div>' +
          '<div id="todoDevFields" class="hidden" style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--border);">' +
            '<textarea id="todoInSolution" rows="2" placeholder="Решение (видно только администратору)..." style="border-color:var(--green,#6ede8a);"></textarea>' +
            '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">' +
              '<label style="display:flex;align-items:center;gap:6px;margin:0;color:var(--cyan);font-size:0.9em;">Очередь:' +
                '<select id="todoInPriority" style="width:auto;margin:0;padding:4px 8px;">' +
                  '<option value="red">🔴 Срочно</option>' +
                  '<option value="yellow">🟡 Средней срочности</option>' +
                  '<option value="green" selected>🟢 По мере возможности</option>' +
                '</select>' +
              '</label>' +
              '<label style="display:flex;align-items:center;gap:6px;margin:0;color:var(--cyan);font-size:0.9em;">Дата:' +
                '<input type="datetime-local" id="todoInDate" style="width:auto;margin:0;padding:4px 8px;" />' +
              '</label>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">' +
            '<button type="button" id="btnTodoCancelEdit" class="hidden" onclick="resetTodoForm()">Отмена</button>' +
            '<button type="button" id="btnTodoSubmit" class="primary" onclick="saveTodoForm()">+ Добавить в ToDo</button>' +
          '</div>' +
        '</div>' +
        '<div class="card" style="padding:8px;margin-bottom:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;">' +
          '<input type="text" id="todoSearchInput" placeholder="Поиск по ToDo..." oninput="onTodoSearchInput(this.value)" style="flex:1;min-width:170px;margin:0;padding:5px 8px;" />' +
          '<div id="todoFilterBtns" style="display:flex;flex-wrap:wrap;gap:4px;">' +
            '<button type="button" data-tf="all" class="active" onclick="setTodoFilter(\'all\')" style="padding:4px 8px;margin:0;">Все</button>' +
            '<button type="button" data-tf="active" onclick="setTodoFilter(\'active\')" style="padding:4px 8px;margin:0;">Активные</button>' +
            '<button type="button" data-tf="fixed" onclick="setTodoFilter(\'fixed\')" style="padding:4px 8px;margin:0;">Исправленные</button>' +
            '<button type="button" data-tf="red" onclick="setTodoFilter(\'red\')" style="padding:4px 8px;margin:0;" title="Срочно">🔴</button>' +
            '<button type="button" data-tf="yellow" onclick="setTodoFilter(\'yellow\')" style="padding:4px 8px;margin:0;" title="Средней срочности">🟡</button>' +
            '<button type="button" data-tf="green" onclick="setTodoFilter(\'green\')" style="padding:4px 8px;margin:0;" title="По мере возможности">🟢</button>' +
          '</div>' +
        '</div>' +
        '<div class="card" style="padding:0;overflow:hidden;">' +
          '<div id="todoGridHeader" class="todo-grid-row todo-grid-head"></div>' +
          '<div id="todoListBody"><div style="padding:12px;color:var(--muted);">Загрузка...</div></div>' +
        '</div>';
      faqView.parentNode.insertBefore(view, faqView.nextSibling);
    }
  }
  window.setTodoFilter = function(mode) {
    todoFilterMode = mode || 'all';
    document.querySelectorAll('#todoFilterBtns button').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-tf') === todoFilterMode);
    });
    renderTodoList();
  };

  window.onTodoSearchInput = function(val) {
    todoSearchQuery = String(val || '').trim().toLowerCase();
    renderTodoList();
  };

  window.resetTodoForm = function() {
    editingTodoId = null;
    const isAdmin = Boolean(typeof currentUser !== 'undefined' && currentUser && currentUser.is_admin);
    document.getElementById('todoEditorBanner')?.classList.add('hidden');
    document.getElementById('btnTodoCancelEdit')?.classList.add('hidden');
    const subBtn = document.getElementById('btnTodoSubmit');
    if (subBtn) subBtn.textContent = '+ Добавить в ToDo';

    ['todoInBroken', 'todoInFeature', 'todoInNotes', 'todoInSolution'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const prioEl = document.getElementById('todoInPriority');
    if (prioEl) prioEl.value = 'green';
    const dateEl = document.getElementById('todoInDate');
    if (dateEl) dateEl.value = toDatetimeLocalVal(Date.now());
    document.getElementById('todoDevFields')?.classList.toggle('hidden', !isAdmin);
  };

  window.editTodoItem = function(id) {
    const isAdmin = Boolean(typeof currentUser !== 'undefined' && currentUser && currentUser.is_admin);
    if (!isAdmin) return;
    const it = todoItemsCache.find(x => Number(x.id) === Number(id));
    if (!it) return;

    editingTodoId = Number(it.id);
    document.getElementById('todoEditorBanner')?.classList.remove('hidden');
    const numEl = document.getElementById('todoEditNum');
    if (numEl) numEl.textContent = String(it.id);
    document.getElementById('btnTodoCancelEdit')?.classList.remove('hidden');
    const subBtn = document.getElementById('btnTodoSubmit');
    if (subBtn) subBtn.textContent = 'Сохранить изменения';

    document.getElementById('todoInBroken').value = it.broken || '';
    document.getElementById('todoInFeature').value = it.feature || '';
    document.getElementById('todoInNotes').value = it.notes || '';
    document.getElementById('todoInSolution').value = it.solution || '';
    document.getElementById('todoInPriority').value = it.priority || 'green';
    document.getElementById('todoInDate').value = toDatetimeLocalVal(it.created_at || Date.now());
    document.getElementById('todoDevFields')?.classList.remove('hidden');

    document.getElementById('todoAddCard')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  function renderTodoList() {
    const body = document.getElementById('todoListBody');
    const head = document.getElementById('todoGridHeader');
    if (!body) return;
    const isAdmin = Boolean(typeof currentUser !== 'undefined' && currentUser && currentUser.is_admin);
    const addCard = document.getElementById('todoAddCard');
//    if (addCard) addCard.classList.toggle('hidden', Boolean(currentUser && currentUser.is_demo));
if (addCard) addCard.classList.remove('hidden');
//
    document.getElementById('todoDevFields')?.classList.toggle('hidden', !isAdmin);

    if (head) {
      head.classList.toggle('todo-admin-cols', isAdmin);
      head.innerHTML =
        '<div style="text-align:center;" title="Очередь">Оч.</div>' +
        '<div>Не работает</div>' +
        '<div>Новая функция / хотелки</div>' +
        '<div>Примечания</div>' +
        (isAdmin ? '<div style="color:var(--green,#6ede8a);">Решение</div>' : '') +
        '<div>Дата</div>' +
        '<div style="text-align:center;">Испр.</div>';
    }

    const filtered = todoItemsCache.filter(it => {
      const fixed = Boolean(it.is_fixed);
      const prio = it.priority || 'green';
      if (todoFilterMode === 'active' && fixed) return false;
      if (todoFilterMode === 'fixed' && !fixed) return false;
      if ((todoFilterMode === 'red' || todoFilterMode === 'yellow' || todoFilterMode === 'green') && prio !== todoFilterMode) return false;

      if (todoSearchQuery) {
        const hay = [it.broken, it.feature, it.notes, isAdmin ? it.solution : '', it.created_by]
          .filter(Boolean)
          .join('\n')
          .toLowerCase();
        if (!hay.includes(todoSearchQuery)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      body.innerHTML = '<div style="padding:12px;color:var(--muted);">' + (todoItemsCache.length ? 'Ничего не найдено по фильтру.' : 'Список ToDo пока пуст.') + '</div>';
      return;
    }

    body.innerHTML = filtered.map(it => {
      const fixed = Boolean(it.is_fixed);
      const prio = it.priority || 'green';
      const prioMeta = PRIO_META[prio] || PRIO_META.green;
      const adminActions = isAdmin
        ? '<div style="display:flex;gap:4px;margin-top:5px;">' +
            '<button type="button" onclick="editTodoItem(' + Number(it.id) + ')" style="padding:1px 5px;font-size:11px !important;color:var(--cyan);border-color:rgba(92,225,230,0.4);" title="Редактировать">✎</button>' +
            '<button type="button" onclick="deleteTodoItem(' + Number(it.id) + ')" style="padding:1px 5px;font-size:11px !important;color:var(--red);border-color:rgba(255,107,107,0.35);" title="Удалить">✕</button>' +
          '</div>'
        : '';

      const solCell = isAdmin
        ? '<div class="todo-cell todo-sol-cell" data-lbl="Решение:">' + esc(it.solution || '—') + '</div>'
        : '';

      return '<div class="faq-zebra-item todo-grid-row ' + (isAdmin ? 'todo-admin-cols ' : '') + (fixed ? 'todo-fixed' : '') + '">' +
        '<div class="todo-cell todo-prio-cell" data-lbl="Очередь:" title="' + esc(prioMeta.label) + '">' + renderPrioDot(prio) + '</div>' +
        '<div class="todo-cell" data-lbl="Не работает:">' + esc(it.broken || '—') + '</div>' +
        '<div class="todo-cell" data-lbl="Новая функция / хотелки:">' + esc(it.feature || '—') + '</div>' +
        '<div class="todo-cell" data-lbl="Примечания:">' + esc(it.notes || '—') +
          (it.created_by ? '<div style="font-size:0.78em;color:var(--muted);margin-top:3px;">от: ' + esc(it.created_by) + '</div>' : '') +
        '</div>' +
        solCell +
        '<div class="todo-cell todo-date-cell" data-lbl="Дата:">' + esc(formatShortDate(it.created_at)) + '</div>' +
        '<div class="todo-cell todo-check-cell">' +
          '<input type="checkbox" ' + (fixed ? 'checked' : '') + (isAdmin ? '' : ' disabled') +
          ' onchange="toggleTodoFixed(' + Number(it.id) + ', this)" style="width:18px;height:18px;margin:0;cursor:' + (isAdmin ? 'pointer' : 'not-allowed') + ';" />' +
          adminActions +
        '</div>' +
      '</div>';
    }).join('');
  }
  window.openTodo = async function() {
    ensureTodoDom();
    if (!editingTodoId) resetTodoForm();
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

  window.saveTodoForm = async function() {
    const isAdmin = Boolean(typeof currentUser !== 'undefined' && currentUser && currentUser.is_admin);
    const broken = document.getElementById('todoInBroken')?.value.trim() || '';
    const feature = document.getElementById('todoInFeature')?.value.trim() || '';
    const notes = document.getElementById('todoInNotes')?.value.trim() || '';
    const solution = isAdmin ? (document.getElementById('todoInSolution')?.value.trim() || '') : '';
    const priority = isAdmin ? (document.getElementById('todoInPriority')?.value || 'green') : 'green';

    let created_at = Date.now();
    const dateVal = document.getElementById('todoInDate')?.value;
    if (isAdmin && dateVal) {
      const ts = new Date(dateVal).getTime();
      if (Number.isFinite(ts) && ts > 0) created_at = ts;
    }

    if (!broken && !feature && !notes && !solution) {
      return showToast('Заполните хотя бы одно поле', true);
    }

    try {
      if (editingTodoId && isAdmin) {
        const existing = todoItemsCache.find(x => Number(x.id) === Number(editingTodoId));
        await api('/api/todo/' + editingTodoId, {
          method: 'PUT',
          body: JSON.stringify({
            broken,
            feature,
            notes,
            solution,
            priority,
            created_at,
            is_fixed: existing ? Boolean(existing.is_fixed) : false
          })
        });
        showToast('Запись обновлена');
      } else {
        await api('/api/todo', {
          method: 'POST',
          body: JSON.stringify({ broken, feature, notes, solution, priority, created_at })
        });
        showToast('Добавлено в ToDo');
      }
      resetTodoForm();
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
      if (editingTodoId === Number(id)) resetTodoForm();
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
