// Copyright (c) 2023-2026 Oleg Nazaroff 2:50/700
// SPDX-License-Identifier: AGPL-3.0-or-later

const DEFAULT_FWD_TPL = [
  'Forwarding message from %area%.',
  'Originally by: %FromName%, %FromAddr%',
  'Original date: %MessageData%',
  'Subject: %subj%',
  '***'
].join('\n');

function getFwdTemplateText() {
  const uid = currentUser ? currentUser.id : 0;
  return localStorage.getItem('gw_fwd_tpl_' + uid) || DEFAULT_FWD_TPL;
}

let forwardSourceArea = null;

function switchForwardTarget(targetMode) {
  composeMode = targetMode;
  const isNet = targetMode === 'netmail';
  document.getElementById('composeNetmailFields')?.classList.toggle('hidden', !isNet);
  const toInp = document.getElementById('compToName');
  if (toInp && !isNet && !toInp.value.trim()) toInp.value = 'All';
  currentArea = isNet ? null : forwardSourceArea;
  document.getElementById('composeTitle').textContent = isNet ? 'Пересылка в Netmail' : ('Пересылка в ' + currentArea.name);
  document.getElementById('btnFwdTargetEcho')?.classList.toggle('active', !isNet);
  document.getElementById('btnFwdTargetNm')?.classList.toggle('active', isNet);
}

function buildForwardQuoteBlocks(hdrText, rawBodyLines) {
  const blocks = [];
  if (hdrText) blocks.push({ type: 'quote', text: hdrText, reply: '' });

  const bodyLines = [], footerLines = [];
  let inFooter = false;
  for (const l of rawBodyLines) {
    const tr = l.trim();
    if (!inFooter && (tr === '--' || l.startsWith('-- ') || tr.startsWith('---') || tr.startsWith('* Origin:'))) inFooter = true;
    inFooter ? footerLines.push(l) : bodyLines.push(l);
  }

  // Группируем строки по префиксу автора и уровню вложенности квот (например: "AB>", "AB>>", обычные строки)
  const getQuoteSignature = line => {
    const m = String(line || '').match(/^\s*([A-Za-zА-Яа-я0-9]{0,5}>{1,})/);
    return m ? m[1].replace(/\s+/g, '') : '';
  };

  let curSig = null, curLines = [];
  const flushGroup = () => {
    while (curLines.length && !curLines[0].trim()) curLines.shift();
    while (curLines.length && !curLines[curLines.length - 1].trim()) curLines.pop();
    if (curLines.length) blocks.push({ type: 'quote', text: curLines.join('\n'), reply: '' });
    curLines = [];
  };

  for (const l of bodyLines) {
    if (!l.trim()) {
      if (curLines.length) curLines.push('');
      continue;
    }
    const sig = getQuoteSignature(l);
    if (curSig === null) {
      curSig = sig;
      curLines.push(l);
    } else if (sig === curSig) {
      curLines.push(l);
    } else {
      flushGroup();
      curSig = sig;
      curLines.push(l);
    }
  }
  flushGroup();

  const cleanFooter = footerLines.filter(l => l.trim()).map(l =>
    l.replace(/^(\s*)---(?=\s|$)/, '$1-+-').replace(/^(\s*)\*\s+Origin:/i, '$1+ Origin:')
  );
  if (cleanFooter.length) blocks.push({ type: 'origin', text: cleanFooter.join('\n'), reply: '' });
  return blocks;
}

async function forwardCurrent() {
  const m = currentMsgs.at(currentMsgIdx);
  if (!m) return;
  let targetArea = currentArea;
  if (targetArea && targetArea.is_virtual) {
    if (m._src === 'netmail' || m.mode === 'netmail') targetArea = null;
    else {
      const hint = m.area_name || '';
      targetArea = (areas || []).find(a => (m.echoarea_id && Number(a.id) === Number(m.echoarea_id)) || (hint && String(a.name).toUpperCase() === hint.toUpperCase())) || null;
    }
  }
  const srcArea = m.area_name || (targetArea ? targetArea.name : 'NETMAIL');
  const dtStr = m.date ? new Date(Number(m.date)).toLocaleString('ru-RU') : '';
  const hdr = getFwdTemplateText()
    .replace(/%area%/gi, srcArea)
    .replace(/%FromName%/gi, m.from_name || '')
    .replace(/%FromAddr%/gi, m.from_ftn_addr || m.from_address || '')
    .replace(/%MessageData%/gi, dtStr)
    .replace(/%subj%/gi, m.subject || '')
    .trim();

  const incKludges = (typeof showKludges !== 'undefined' && Boolean(showKludges)) || localStorage.getItem('gw_show_kludges') === '1';
  const lines = String(m.message || m.text || '').split(/\r?\n/).map(l => {
    if (l.charCodeAt(0) === 1) return incKludges ? ('@' + l.slice(1)) : null;
    const tr = l.trim();
    const isK = tr.startsWith('AREA:') || tr.startsWith('SEEN-BY:') || /^@(INTL|FMPT|TOPT|MSGID|REPLY|CHRS|PID|TID|TZUTC|RealName|FLAGS|PATH|Via|Forwarded):?/i.test(tr);
    return (isK && !incKludges) ? null : l;
  }).filter(l => l !== null);
  if (incKludges) {
    if (m.seen_by) lines.push('SEEN-BY: ' + m.seen_by);
    if (m.path) lines.push('@PATH: ' + m.path);
  }

  const canEcho = Boolean(targetArea && targetArea.can_write !== false && Number(targetArea.id) > 0);
  forwardSourceArea = canEcho ? targetArea : null;
  currentArea = forwardSourceArea;

  openComposer(canEcho ? 'echo' : 'netmail', null);
  document.getElementById('composeTitle').textContent = canEcho ? ('Пересылка в ' + targetArea.name) : 'Пересылка в Netmail';
  document.getElementById('compToName').value = canEcho ? 'All' : '';
  document.getElementById('compToAddr').value = '';
  document.getElementById('compSubj').value = /^Fwd:/i.test(m.subject || '') ? m.subject : ('Fwd: ' + (m.subject || ''));
  if (document.getElementById('compGreetInput')) document.getElementById('compGreetInput').value = '';
  document.getElementById('compGreetWrap')?.classList.add('hidden');

  const metaBox = document.querySelector('#composeView .compose-meta');
  if (metaBox) {
    let bar = document.getElementById('fwdTargetSwitchBar');
    if (!bar) {
      bar = Object.assign(document.createElement('div'), { id: 'fwdTargetSwitchBar' });
      bar.style.cssText = 'display:flex;gap:6px;margin-bottom:6px;align-items:center;';
      metaBox.insertBefore(bar, metaBox.firstChild);
    }
    bar.classList.toggle('hidden', !canEcho);
    if (canEcho) {
      bar.innerHTML = '<span style="color:var(--muted);font-size:0.85em;">Куда:</span>' +
        '<button type="button" id="btnFwdTargetEcho" class="active" onclick="switchForwardTarget(\'echo\')" style="padding:2px 8px;margin:0;font-size:0.85em !important;">В эху (' + esc(targetArea.name) + ')</button>' +
        '<button type="button" id="btnFwdTargetNm" onclick="switchForwardTarget(\'netmail\')" style="padding:2px 8px;margin:0;font-size:0.85em !important;">В Netmail</button>';
    }
  }

  const ta = document.getElementById('compText');
  if (ta) { ta.classList.add('hidden'); ta.value = ''; }

  replyQuoteBlocks = buildForwardQuoteBlocks(hdr, lines);
  replyQuoteHistory = [];
  activeReplyBlockIdx = -1;
  activeEditQuoteIdx = -1;
  if (typeof updateUndoQuoteBtn === 'function') updateUndoQuoteBtn();
  if (typeof renderQuoteBlocks === 'function') renderQuoteBlocks();
}

(function hookForwardUi() {
  const origOpenMsg = window.openMessage;
  window.openMessage = async function() {
    const res = await origOpenMsg.apply(this, arguments);
    const tb = document.querySelector('#readView .toolbar');
    if (tb) {
      if (!document.getElementById('btnReadForward')) {
        const btn = Object.assign(document.createElement('button'), {
          id: 'btnReadForward', type: 'button', textContent: 'Переслать', onclick: forwardCurrent
        });
        const rep = [...tb.querySelectorAll('button')].find(b => /ответить/i.test(b.textContent));
        rep && rep.nextSibling ? tb.insertBefore(btn, rep.nextSibling) : tb.appendChild(btn);
      }
      if (!document.getElementById('btnReadNewMsg')) {
        const newBtn = Object.assign(document.createElement('button'), {
          id: 'btnReadNewMsg',
          type: 'button',
          textContent: 'Новое',
          onclick: () => {
            if (typeof currentArea !== 'undefined' && currentArea && !currentArea.is_virtual && !currentArea.is_drafts) {
              if (currentArea.can_write === false) {
                if (typeof showToast === 'function') showToast('Эха ' + currentArea.name + ' только для чтения [RO]', true);
                return;
              }
              openComposer('echo', null);
              const toInp = document.getElementById('compToName');
              if (toInp) toInp.value = 'All';
            } else {
              openComposer('netmail', null);
            }
          }
        });
        const fwd = document.getElementById('btnReadForward');
        fwd && fwd.nextSibling ? tb.insertBefore(newBtn, fwd.nextSibling) : tb.appendChild(newBtn);
      }
    }
    return res;
  };

  const origOpenComp = window.openComposer;
  window.openComposer = function() {
    document.getElementById('fwdTargetSwitchBar')?.classList.add('hidden');
    document.getElementById('compGreetWrap')?.classList.remove('hidden');
    return origOpenComp.apply(this, arguments);
  };
  const origOpenProf = window.openProfile;
  window.openProfile = async function() {
    const res = await origOpenProf.apply(this, arguments);
    const signEl = document.getElementById('tplSign');
    if (signEl && !document.getElementById('tplForwardWrap')) {
      const wrap = Object.assign(document.createElement('div'), { id: 'tplForwardWrap' });
      wrap.style.marginTop = '8px';
      wrap.innerHTML = '<div style="color:var(--cyan);font-size:0.85em;margin-bottom:4px;">Шаблон пересылки (%area%, %FromName%, %FromAddr%, %MessageData%, %subj%):</div><textarea id="tplForward" rows="5"></textarea>';
      signEl.parentNode.insertBefore(wrap, signEl.nextSibling);
    }
    const ta = document.getElementById('tplForward');
    if (ta) ta.value = getFwdTemplateText();
    return res;
  };
  const origSaveProf = window.saveProfile;
  window.saveProfile = async function() {
    const ta = document.getElementById('tplForward');
    if (ta && currentUser) localStorage.setItem('gw_fwd_tpl_' + currentUser.id, ta.value);
    return origSaveProf.apply(this, arguments);
  };
})();
