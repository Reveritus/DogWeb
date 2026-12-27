// Copyright (c) 2023-2026 2:50/700
// SPDX-License-Identifier: AGPL-3.0-or-later

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { Pool } = require('pg');
const { initLastReadDb, registerLastReadRoutes, getUserNmReadIds } = require('./lastread_server');

const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split('\n').forEach(line => {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) {
      const k = m.at(1);
      const v = m.at(2);
      if (!process.env[k]) {
        process.env[k] = v.replace(/^['"]|['"]$/g, '');
      }
    }
  });
}

const app = express();

// динамическое вычисление версии программы из даты файлов и порядкового номера обновления кеша за ту же дату
const BUILD_STATE_FILE = path.join(__dirname, '.build_state.json');

function getAppVersion() {
  const pubDir = path.join(__dirname, 'public');
  let maxMtime = 0;

  try {
    for (const file of fs.readdirSync(pubDir)) {
      if (!/\.(js|css|html|json)$/i.test(file) || file === 'sw.js') continue;
      const st = fs.statSync(path.join(pubDir, file));
      if (st.mtimeMs > maxMtime) maxMtime = Math.floor(st.mtimeMs);
    }
  } catch (e) {}

  const d = maxMtime ? new Date(maxMtime) : new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  const dateStr = `${dd}.${mm}.${yy}`;

  let state = { date: dateStr, count: 1, lastMtime: maxMtime };
  try {
    if (fs.existsSync(BUILD_STATE_FILE)) {
      const saved = JSON.parse(fs.readFileSync(BUILD_STATE_FILE, 'utf8'));
      if (saved.date === dateStr) {
        state.count = Number(saved.count || 1);
        if (maxMtime > Number(saved.lastMtime || 0)) {
          state.count += 1;
        }
      }
      state.lastMtime = maxMtime;
    }
    fs.writeFileSync(BUILD_STATE_FILE, JSON.stringify(state), 'utf8');
  } catch (e) {}
  return `${state.date}-${state.count}`;
}
// Динамическая отдача sw.js с актуальной версией кеша
app.get('/sw.js', (req, res) => {
  const ver = getAppVersion();
  const swPath = path.join(__dirname, 'public', 'sw.js');
  let code = fs.readFileSync(swPath, 'utf8');
  code = code.replace(/const CACHE_NAME\s*=\s*['"][^'"]+['"];/, `const CACHE_NAME = 'goldweb-${ver}';`);
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(code);
});
// Эндпоинт для получения версии клиентом
app.get('/api/version', (req, res) => {
  res.json({ version: getAppVersion() });
});

app.use(express.json({ limit: '256kb' })); // 25.12.26 - было 5mb
app.use(express.static(path.join(__dirname, 'public'), { etag: false, maxAge: 0, setHeaders: res => res.setHeader('Cache-Control', 'no-store') }));

const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'jnode',
  user: process.env.DB_USER || 'jnode',
  password: process.env.DB_PASS || ''
});

const NODE_ADDR = process.env.FTN_ADDRESS || '2:50/701';
const INBOUND_DIR = process.env.JNODE_INBOUND || '/home/jnode/inbound';
const SESSIONS_FILE = path.join(__dirname, "sessions.json");
const sessions = new Map();
try {
  if (fs.existsSync(SESSIONS_FILE)) {
    JSON.parse(fs.readFileSync(SESSIONS_FILE, "utf8")).forEach(([k, v]) => sessions.set(k, v));
  }
} catch (e) {}
function saveSessions() {
  try { fs.writeFileSync(SESSIONS_FILE, JSON.stringify([...sessions.entries()]), "utf8"); } catch (e) {}
}
const AUDIT_LOG = path.join(__dirname, 'goldweb.log');
function writeAudit(user, action, details) {
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const line = `[${ts}] user=${user.username} ftn=${user.ftn_address} action=${action} ${details}\n`;
  fs.appendFile(AUDIT_LOG, line, () => {});
}

const AUTH_LOG = path.join(__dirname, 'goldweb-auth.log'); // 25.12.26
function logAuthFailure(req, username) {
  const rawIp = req.headers['x-real-ip']
    || (req.headers['x-forwarded-for'] || '').split(',')[0].trim()
    || req.socket.remoteAddress
    || 'unknown';
  const ip = rawIp.replace(/^::ffff:/, '');
  const safeUser = String(username || 'empty').replace(/[\r\n\s]+/g, '_').slice(0, 64)
  const line = `${new Date().toISOString()} [AUTH_FAIL] ip=${ip} user=${safeUser}\n`;
  fs.appendFile(AUTH_LOG, line, () => {});
}

function hashPassword(pwd) {
  return crypto.createHash('sha256').update(String(pwd)).digest('hex');
}

function parseFtn(addr) {
  const m = String(addr || '').trim().match(/^(\d+):(\d+)\/(\d+)(?:\.(\d+))?$/);
  if (!m) return { zone: 2, net: 50, node: 701, point: 0 };
  return {
    zone: parseInt(m.at(1), 10),
    net: parseInt(m.at(2), 10),
    node: parseInt(m.at(3), 10),
    point: m.at(4) ? parseInt(m.at(4), 10) : 0
  };
}

function formatFtnDate(d) {
  const now = d || new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = String(now.getDate()).padStart(2, '0');
  const mon = months.at(now.getMonth());
  const yy = String(now.getFullYear()).slice(-2);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return dd + ' ' + mon + ' ' + yy + '  ' + hh + ':' + mm + ':' + ss;
}

function encodeCp866(str) {
  const s = String(str || "");
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c >= 0x0410 && c <= 0x043f) out.push(c - 0x0410 + 0x80); // А..п
    else if (c >= 0x0440 && c <= 0x044f) out.push(c - 0x0440 + 0xe0); // р..я
    else if (c === 0x0401) out.push(0xf0); // Ё
    else if (c === 0x0451) out.push(0xf1); // ё
    else if (c === 0x2116) out.push(0xfc); // №
    else out.push(0x3f); // ?
  }
  return Buffer.from(out);
}

function sanitizeFidoBody(text, maxLen = 65536) {
  return String(text || '')
    .slice(0, maxLen)
    .replace(/\x01/g, '')
    .replace(/^(\s*)\*\s+Origin:/gm, '$1+ Origin:')
    .replace(/[\r\n]+$/, '');
}

function buildPktBuffer(opts) {
  const orig = parseFtn(opts.fromAddr);
  const dest = parseFtn(opts.toAddr);
  const now = new Date();

  const hdr = Buffer.alloc(58, 0);
  hdr.writeUInt16LE(orig.node, 0);
  hdr.writeUInt16LE(dest.node, 2);
  hdr.writeUInt16LE(now.getFullYear(), 4);
  hdr.writeUInt16LE(now.getMonth(), 6);
  hdr.writeUInt16LE(now.getDate(), 8);
  hdr.writeUInt16LE(now.getHours(), 10);
  hdr.writeUInt16LE(now.getMinutes(), 12);
  hdr.writeUInt16LE(now.getSeconds(), 14);
  hdr.writeUInt16LE(0, 16);
  hdr.writeUInt16LE(2, 18);
  hdr.writeUInt16LE(orig.net, 20);
  hdr.writeUInt16LE(dest.net, 22);
  hdr.writeUInt8(0xfe, 24);
  hdr.writeUInt8(1, 25);
  if (opts.pktPassword) {
    Buffer.from(String(opts.pktPassword).slice(0, 8), 'ascii').copy(hdr, 26);
  }
  hdr.writeUInt16LE(orig.zone, 34);
  hdr.writeUInt16LE(dest.zone, 36);
  hdr.writeUInt16LE(orig.net, 38);
  hdr.writeUInt16BE(0x0100, 40);
  hdr.writeUInt8(0, 42);
  hdr.writeUInt8(0, 43);
  hdr.writeUInt16LE(0x0001, 44);
  hdr.writeUInt16LE(orig.zone, 46);
  hdr.writeUInt16LE(dest.zone, 48);
  hdr.writeUInt16LE(orig.point, 50);
  hdr.writeUInt16LE(dest.point, 52);

  const msgHdr = Buffer.alloc(14, 0);
  msgHdr.writeUInt16LE(2, 0);
  msgHdr.writeUInt16LE(orig.node, 2);
  msgHdr.writeUInt16LE(dest.node, 4);
  msgHdr.writeUInt16LE(orig.net, 6);
  msgHdr.writeUInt16LE(dest.net, 8);
  msgHdr.writeUInt16LE(opts.attr || 0, 10);
  msgHdr.writeUInt16LE(0, 12);

  const dateBuf = Buffer.alloc(20, 0);
  Buffer.from(formatFtnDate(now), 'ascii').copy(dateBuf, 0);

  const nul = Buffer.from([0]);
  const toBuf = Buffer.concat([encodeCp866(String(opts.toName).slice(0, 35)), nul]);
  const fromBuf = Buffer.concat([encodeCp866(String(opts.fromName).slice(0, 35)), nul]);
  const subjBuf = Buffer.concat([encodeCp866(String(opts.subject).slice(0, 71)), nul]);

  const normalizedBody = String(opts.text).replace(/\r\n/g, '\r').replace(/\n/g, '\r');
  const bodyBuf = Buffer.concat([encodeCp866(normalizedBody), nul]);
  const endBuf = Buffer.from([0, 0]);

  return Buffer.concat([hdr, msgHdr, dateBuf, toBuf, fromBuf, subjBuf, bodyBuf, endBuf]);
}

const CP866_TBL = 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмноп░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀рстуфхцчшщъыьэюяЁёЄєЇїЎў°∙·√№¤■\u00a0';
const CP437_TBL = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0';
const CP866_MAP = new Map([...CP866_TBL].map((c, i) => [c, 0x80 + i]));
const CP437_MAP = new Map([...CP437_TBL].map((c, i) => [c, 0x80 + i]));

function strToBytesByMap(str, map) {
  const bytes = [];
  for (const ch of str) {
    const c = ch.charCodeAt(0);
    if (c < 0x80) bytes.push(c);
    else if (map.has(ch)) bytes.push(map.get(ch));
    else return null;
  }
  return new Uint8Array(bytes);
}

function decodeByTbl(bytes, tbl) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    out += b < 0x80 ? String.fromCharCode(b) : tbl[b - 0x80];
  }
  return out;
}

function fixSingleLineMojibake(line) {
  if (!line || typeof line !== 'string') return line;

  // Шаг А: если строка содержит UTF-8, прочитанный как CP866 ("╨Я╨╛..." или "├Е╬▒...")
  if (/[╨╤├╬┬╧┼╞╟╚╔╩╦╠═╥╙╘╒╓╫╪┘┌]/.test(line)) {
    const b866 = strToBytesByMap(line, CP866_MAP);
    if (b866) {
      try {
        const step1 = new TextDecoder('utf-8', { fatal: true }).decode(b866);
        if (/[А-Яа-яЁё]{2,}/.test(step1)) return step1;
        // Шаг Б: внутри step1 оказался CP866, прочитанный как IBMPC (CP437)
        const b437 = strToBytesByMap(step1, CP437_MAP);
        if (b437) {
          const step2 = decodeByTbl(b437, CP866_TBL);
          if (/[А-Яа-яЁё]{2,}/.test(step2)) return step2;
        }
      } catch (e) {}
    }
  }

  // Прямой случай: CP866, прочитанный как CP437 без двойного UTF-8
  if (/[├╬┬╧┼┤╡╢╖╕╣║╗╝╜╛┐└┴├─╞╟╚╔╩╦╠═╨╤╥╙╘╒╓╫╪┘┌]/.test(line)) {
    const b437 = strToBytesByMap(line, CP437_MAP);
    if (b437) {
      const fixed = decodeByTbl(b437, CP866_TBL);
      if (/[А-Яа-яЁё]{2,}/.test(fixed)) return fixed;
    }
  }
  return line;
}

function fixFidoMojibake(str) {
  if (!str || typeof str !== 'string') return str;
  return str.split(/\r?\n/).map(fixSingleLineMojibake).join('\n');
}

function writePktToInbound(pktBuffer) {
  const name = 'sinb' + Date.now() + Math.floor(Math.random() * 1000);
  const tmpFile = path.join(INBOUND_DIR, name + '.tmp');
  const pktFile = path.join(INBOUND_DIR, name + '.pkt');
  fs.writeFileSync(tmpFile, pktBuffer);
  fs.renameSync(tmpFile, pktFile);
  fs.chmodSync(pktFile, 0o666);
  return name + '.pkt';
}

async function initDb() {
  await pool.query(
    'CREATE TABLE IF NOT EXISTS goldweb_users (' +
    'id SERIAL PRIMARY KEY,' +
    'username VARCHAR(64) UNIQUE NOT NULL,' +
    'password_hash VARCHAR(128) NOT NULL,' +
    'ftn_address VARCHAR(64) NOT NULL,' +
    'ftn_name VARCHAR(128) NOT NULL,' +
    'origin VARCHAR(255) NOT NULL,' +
    'is_admin BOOLEAN NOT NULL DEFAULT FALSE,' +
    'post_ftn_address VARCHAR(64),' +
    'created_at BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW()) * 1000' +
    ');'
  );

  await pool.query(
    'CREATE TABLE IF NOT EXISTS goldweb_config (' +
    'key VARCHAR(64) PRIMARY KEY,' +
    'value TEXT NOT NULL' +
    ');'
  );
  await pool.query("INSERT INTO goldweb_config (key, value) VALUES ('brand_name', 'FidoCat') ON CONFLICT (key) DO NOTHING;");

  await pool.query("ALTER TABLE goldweb_users ADD COLUMN IF NOT EXISTS mod_areas TEXT DEFAULT '[]';");
  await pool.query("ALTER TABLE goldweb_users ADD COLUMN IF NOT EXISTS post_ftn_address VARCHAR(64);");
  await pool.query("ALTER TABLE goldweb_users ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;");
  await pool.query(`ALTER TABLE goldweb_users ADD COLUMN IF NOT EXISTS ro_areas TEXT DEFAULT '["701.LOCAL"]';`);
  await pool.query("ALTER TABLE goldweb_users ADD COLUMN IF NOT EXISTS settings_json JSONB DEFAULT '{}'::jsonb;");

  await initLastReadDb(pool);

  await pool.query(
    'CREATE TABLE IF NOT EXISTS goldweb_todo (' +
    'id SERIAL PRIMARY KEY,' +
    'broken TEXT DEFAULT \'\',' +
    'feature TEXT DEFAULT \'\',' +
    'notes TEXT DEFAULT \'\',' +
    'is_fixed BOOLEAN NOT NULL DEFAULT FALSE,' +
    'created_by VARCHAR(64),' +
    'created_at BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW()) * 1000' +
    ');'
  );

  await pool.query("ALTER TABLE goldweb_todo ADD COLUMN IF NOT EXISTS solution TEXT DEFAULT '';");
  await pool.query("ALTER TABLE goldweb_todo ADD COLUMN IF NOT EXISTS priority VARCHAR(16) DEFAULT 'yellow';");
  await pool.query("UPDATE goldweb_todo SET priority = 'green' WHERE priority = 'yellow' OR priority IS NULL OR priority = '';");
  await pool.query("UPDATE goldweb_todo SET priority = 'yellow' WHERE priority = 'orange';");
  await pool.query("ALTER TABLE goldweb_todo ALTER COLUMN priority SET DEFAULT 'green';");

// админка блока помощи
  await pool.query(
    'CREATE TABLE IF NOT EXISTS goldweb_pages (' +
    'id SERIAL PRIMARY KEY,' +
    'slug VARCHAR(64) UNIQUE NOT NULL,' +
    'title VARCHAR(128) NOT NULL,' +
    'page_type VARCHAR(16) NOT NULL DEFAULT \'custom\',' +
    'menu_place VARCHAR(16) NOT NULL DEFAULT \'about\',' +
    'sort_order INTEGER NOT NULL DEFAULT 100,' +
    'content_json JSONB NOT NULL DEFAULT \'[]\'::jsonb,' +
    'updated_at BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW()) * 1000' +
    ');'
  );

  const faqExists = await pool.query("SELECT id FROM goldweb_pages WHERE slug = 'faq'");
  if (faqExists.rows.length === 0) {
    const defaultFaq = [
      { q: 'Куда делся мой нетмейл? Исчезли все сообщения!', a: 'Посмотрите, не включена ли в настройках кнопка «Только новые»?' },
      { q: 'Сеть есть - индикатор "онлайн" горит, но письма не уходят, висят со значком песочных часов и надписью "Тоссинг".', a: 'Проверьте работоспособность серверной части jNode. База сообщений доступна даже если jNode "лежит" или потеряла связь с базой.' }
    ];
    await pool.query(
      "INSERT INTO goldweb_pages (slug, title, page_type, menu_place, sort_order, content_json) VALUES ('faq', 'FAQ', 'faq', 'about', 20, $1::jsonb)",
      [JSON.stringify(defaultFaq)]
    );
  }

  const helpExists = await pool.query("SELECT id FROM goldweb_pages WHERE slug = 'help'");
  if (helpExists.rows.length === 0) {
    const defaultHelp = [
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
      },
      {
        title: 'Памятка для веб-пойнтов',
        items: [
          ['Подписка (+ИМЯ.ЭХИ)', 'Читать все эхи на узле через GoldWeb можно сразу, но подписка нужна, чтобы тоссер jNode разрешал вам писать в эту эху.'],
          ['Web-режим (nooutbound=true)', 'Пока вы работаете только через браузер, держите включённым Web-режим в разделе Подписка, чтобы узел не копил невостребованные пакеты в echomailawait.']
        ]
      }
    ];
    await pool.query(
      "INSERT INTO goldweb_pages (slug, title, page_type, menu_place, sort_order, content_json) VALUES ('help', 'Помощь', 'help', 'about', 10, $1::jsonb)",
      [JSON.stringify(defaultHelp)]
    );
  }
// конец админки блока помощи

  const adminUser = process.env.WEB_USER || 'user';
  const adminPass = process.env.WEB_PASS || 'admin123';
  const exists = await pool.query('SELECT id FROM goldweb_users WHERE username = $1', [adminUser]);
  if (exists.rows.length === 0) {
    await pool.query(
      'INSERT INTO goldweb_users (username, password_hash, ftn_address, ftn_name, origin, is_admin) VALUES ($1, $2, $3, $4, $5, TRUE)',
      [
        adminUser,
        hashPassword(adminPass),
        NODE_ADDR,
        process.env.FTN_NAME || 'SysOp',
        process.env.FTN_ORIGIN || ('jNode Station (' + NODE_ADDR + ')')
      ]
    );
    console.log('[GoldWeb] Создан администратор: ' + adminUser + ' (' + NODE_ADDR + ')');
  }
}

function getPostAddr(user) {
  return (user && user.post_ftn_address && user.post_ftn_address.trim()) ? user.post_ftn_address.trim() : user.ftn_address;
}

function authMiddleware(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const user = sessions.get(token);
  if (!user) return res.status(401).json({ error: 'Требуется авторизация' });
  req.user = user;
  next();
}

// Анти-флуд // 25.12.26
const userRateLimits = new Map();

function checkRateLimit(userId, action, cooldownMs) {
  const key = `${userId}:${action}`;
  const now = Date.now();
  const lastTime = userRateLimits.get(key) || 0;

  if (now - lastTime < cooldownMs) {
    return Math.ceil((cooldownMs - (now - lastTime)) / 1000); // сколько секунд осталось ждать
  }

  userRateLimits.set(key, now);
  return 0;
}
//

// начало endpoints
app.post('/api/login', async (req, res) => {
  try {
    const body = req.body || {};
    const username = String(body.username || '').trim();
    const q = await pool.query('SELECT * FROM goldweb_users WHERE username = $1', [username]);
    const u = q.rows.at(0);

    if (!u || u.password_hash !== hashPassword(body.password || '')) {
      logAuthFailure(req, username);
      await new Promise((r) => setTimeout(r, 700));
      return res.status(401).json({ error: 'Неверный логин или пароль' });
    }

// Ограничиваем до 5 активных сессий на одного пользователя
    const userTokens = [...sessions.entries()].filter(([, v]) => v.id === u.id).map(([k]) => k);
    while (userTokens.length >= 5) {
      sessions.delete(userTokens.shift());
    }
    const token = crypto.randomBytes(24).toString('hex');
//    const userPayload = {
//      id: u.id,
//      username: u.username,
//      ftn_address: u.ftn_address,
//      ftn_name: u.ftn_name,
//      origin: u.origin,
//      post_ftn_address: u.post_ftn_address || '',
//      nm_read_ids: getUserNmReadIds(u),
//      is_admin: u.is_admin,
//      is_demo: Boolean(u.is_demo),
//      mod_areas: JSON.parse(u.mod_areas || '[]'),
//      ro_areas: JSON.parse(u.ro_areas || '["701.LOCAL"]')
//    };
//    sessions.set(token, userPayload); 
//    saveSessions();
//    res.json({ token: token, user: userPayload });
    const lightSession = {
      id: u.id,
      username: u.username,
      ftn_address: u.ftn_address,
      ftn_name: u.ftn_name,
      origin: u.origin,
      post_ftn_address: u.post_ftn_address || '',
      is_admin: u.is_admin,
      is_demo: Boolean(u.is_demo),
      mod_areas: JSON.parse(u.mod_areas || '[]'),
      ro_areas: JSON.parse(u.ro_areas || '["701.LOCAL"]')
    };
    sessions.set(token, lightSession);
    saveSessions();
    res.json({ token: token, user: Object.assign({}, lightSession, { nm_read_ids: getUserNmReadIds(u) }) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/me', authMiddleware, async (req, res) => {
  try {
    const q = await pool.query('SELECT * FROM goldweb_users WHERE id = $1', [req.user.id]);
    const u = q.rows.at(0);
    if (u) {
      Object.assign(req.user, {
        ftn_address: u.ftn_address,
        ftn_name: u.ftn_name,
        origin: u.origin,
        post_ftn_address: u.post_ftn_address || '',
        is_admin: u.is_admin,
        is_demo: Boolean(u.is_demo),
	nm_read_ids: getUserNmReadIds(u),
        mod_areas: JSON.parse(u.mod_areas || '[]'),
        ro_areas: JSON.parse(u.ro_areas || '["701.LOCAL"]'),
        settings_json: u.settings_json || {}
      });
//      for (const [k, v] of sessions.entries()) {
//        if (v.id === req.user.id) sessions.set(k, req.user);
//      }
//      if (typeof saveSessions === 'function') saveSessions();
      const lightSession = { // 25.12
        id: req.user.id,
        username: req.user.username,
        ftn_address: u.ftn_address,
        ftn_name: u.ftn_name,
        origin: u.origin,
        post_ftn_address: u.post_ftn_address || '',
        is_admin: u.is_admin,
        is_demo: Boolean(u.is_demo),
        mod_areas: JSON.parse(u.mod_areas || '[]'),
        ro_areas: JSON.parse(u.ro_areas || '["701.LOCAL"]')
      };
      for (const [k, v] of sessions.entries()) {
        if (v.id === req.user.id) sessions.set(k, lightSession);
      }
      if (typeof saveSessions === 'function') saveSessions();
//
    }
    res.json({ user: req.user });
  } catch (e) {
    res.json({ user: req.user });
  }
});

registerLastReadRoutes(app, {
  pool,
  authMiddleware,
  getPostAddr,
  NODE_ADDR,
  writeAudit: typeof writeAudit === 'function' ? writeAudit : null
});

app.get('/api/areas/:id/messages', authMiddleware, async (req, res) => {
  try {
    const areaId = parseInt(req.params.id, 10);
    const limit = Math.min(parseInt(req.query.limit || '100', 10), 500);
    const beforeId = req.query.before ? parseInt(req.query.before, 10) : null;

    const params = [areaId, limit];
    let whereExtra = '';
    if (beforeId) {
      params.push(beforeId);
      whereExtra = 'AND id < $3';
    }

    const q = await pool.query(
      'SELECT id, echoarea_id, from_name, to_name, from_ftn_addr, date, subject, message, seen_by, path, msgid ' +
      'FROM echomail WHERE echoarea_id = $1 ' + whereExtra + ' ORDER BY id DESC LIMIT $2',
      params
    );
    res.json(q.rows.reverse().map(r => Object.assign({}, r, {
      from_name: fixFidoMojibake(r.from_name),
      to_name: fixFidoMojibake(r.to_name),
      subject: fixFidoMojibake(r.subject),
      message: fixFidoMojibake(r.message)
    })));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/areas/:id/messages', authMiddleware, async (req, res) => {
  try {
// вызов функции Анти-флуд (не чаще 1 письма в 3 секунды)
    const waitSec = checkRateLimit(req.user.id, 'post_echo', 3000);
    if (waitSec > 0) {
      return res.status(429).json({ error: `Слишком частая отправка. Подождите ${waitSec} сек.` });
    }

    const areaId = parseInt(req.params.id, 10);
    if (!Number.isFinite(areaId) || areaId <= 0) return res.status(400).json({ error: 'Некорректный ID эхоконференции' });
    const areaQ = await pool.query('SELECT name FROM echoarea WHERE id = $1', [areaId]);
    const areaRow = areaQ.rows.at(0);
    if (!areaRow) return res.status(404).json({ error: 'Эхоконференция не найдена' });

    const areaName = areaRow.name.toUpperCase();
    const toName = String(req.body.to_name || 'All').trim();
    const subject = String(req.body.subject || '(no subject)').trim();
    const bodyText = String(req.body.text || '').trim();
    const replyToMsgid = String(req.body.reply_msgid || '').trim();

    if (req.user.is_demo) return res.status(403).json({ error: 'Демо-режим: отправка сообщений запрещена' });
    if (!bodyText) return res.status(400).json({ error: 'Пустой текст сообщения' });

const postAddr = getPostAddr(req.user);
    if (postAddr !== NODE_ADDR) {
      const subQ = await pool.query("SELECT a.wlevel, s.link_id, COALESCE((SELECT value::int FROM linkoptions WHERE link_id = l.id AND name = 'level'), 0) AS link_level FROM echoarea a LEFT JOIN links l ON l.ftn_address = $1 LEFT JOIN subscription s ON s.echoarea_id = a.id AND s.link_id = l.id WHERE a.id = $2", [postAddr, areaId]);
      const st = subQ.rows.at(0);
      if (!st || !st.link_id) return res.status(403).json({ error: "Линк " + postAddr + " не подписан на " + areaName + ". Включите подписку во вкладке AreaFix." });
      if (st.link_level < st.wlevel) return res.status(403).json({ error: "Недостаточный level (нужен wlevel " + st.wlevel + ") для записи в " + areaName });
    }
const linkQ = await pool.query('SELECT pkt_password FROM links WHERE ftn_address = $1', [postAddr]);
const pktPassword = (linkQ.rows.at(0) && linkQ.rows.at(0).pkt_password) || '';
const msgSerial = crypto.randomBytes(4).toString('hex');
const msgid = postAddr + ' ' + msgSerial;
const kludges = [
'AREA:' + areaName,
'\x01MSGID: ' + msgid,
replyToMsgid ? ('\x01REPLY: ' + replyToMsgid) : null,
'\x01CHRS: CP866 2',
'\x01PID: FidoCat 2.0'
].filter(Boolean).join('\r');
const tearline = String(req.body.tearline || 'FidoCat 2.0/jNode').trim();
const userOrigin = String(req.body.origin || req.user.origin || req.user.ftn_name).replace(/\s*\(\d+:\d+\/\d+(?:\.\d+)?\)\s*$/, '').trim();
// const cleanBody = String(bodyText || '').replace(/[\r\n]+$/, '');
if (bodyText.length > 65536) return res.status(400).json({ error: 'Текст сообщения слишком длинный' });
const cleanBody = sanitizeFidoBody(bodyText);
const fullText = kludges + '\r' + cleanBody + '\r\r--- ' + tearline + '\r * Origin: ' + userOrigin + ' (' + postAddr + ')\r';
const pktBuf = buildPktBuffer({
fromAddr: postAddr,
toAddr: NODE_ADDR,
fromName: (!req.user.is_demo && req.body.from_name && (req.user.mod_areas || []).includes(areaName)) ? String(req.body.from_name).trim().slice(0, 35) : req.user.ftn_name,
toName: toName,
subject: subject,
text: fullText,
pktPassword: pktPassword,
attr: 0
});
const pktFile = writePktToInbound(pktBuf);
res.json({ ok: true, pkt: pktFile, msgid: msgid });
} catch (e) {
res.status(500).json({ error: e.message });
}
});

// app.get('/api/sent', authMiddleware, async (req, res) => {
//  try {
//    const rawAddrs = [req.user.ftn_address, getPostAddr(req.user)];
//    if (req.user.is_admin) rawAddrs.push(NODE_ADDR, NODE_ADDR + '.0');
//    const addrs = [...new Set(rawAddrs.filter(Boolean).map(a => String(a).trim()))];
//    const ftnName = String(req.user.ftn_name || '').trim();
//
//    const qEcho = await pool.query(
//      "SELECT m.id, 'echo' AS mode, m.echoarea_id, a.name AS area_name, m.from_name, m.to_name, TRIM(m.from_ftn_addr) AS from_ftn_addr, '' AS to_address, m.date, m.subject, m.message, m.msgid " +
//      "FROM echomail m JOIN echoarea a ON a.id = m.echoarea_id " +
//      "WHERE TRIM(m.from_ftn_addr) = ANY($1) OR LOWER(TRIM(m.from_name)) = LOWER($2) " +
//      "ORDER BY m.date DESC LIMIT 250",
//      [addrs, ftnName]
//    );
//
//    const qNm = await pool.query(
//      "SELECT id, 'netmail' AS mode, 0 AS echoarea_id, 'NETMAIL' AS area_name, from_name, to_name, TRIM(from_address) AS from_ftn_addr, TRIM(to_address) AS to_address, date, subject, text AS message, '' AS msgid " +
//      "FROM netmail " +
//      "WHERE TRIM(from_address) = ANY($1) OR LOWER(TRIM(from_name)) = LOWER($2) " +
//      "ORDER BY date DESC LIMIT 150",
//      [addrs, ftnName]
//    );
//
//    const combined = [...qEcho.rows, ...qNm.rows]
//      .map(r => { let d = Number(r.date || 0); if (d > 0 && d < 1e12) d *= 1000; return Object.assign({}, r, { date: d }); }).sort((a, b) => Number(b.date || 0) - Number(a.date || 0))
//      .slice(0, 300)
//      .map(r => Object.assign({}, r, {
//        from_name: fixFidoMojibake(r.from_name),
//        to_name: fixFidoMojibake(r.to_name),
//        subject: fixFidoMojibake(r.subject),
//        message: fixFidoMojibake(r.message)
//      }));
//
//    res.json(combined);
//  } catch (e) { res.status(500).json({ error: e.message }); }
//});

app.get('/api/sent', authMiddleware, async (req, res) => {
  try {
    const rawAddrs = [req.user.ftn_address, getPostAddr(req.user)];
    if (req.user.is_admin) rawAddrs.push(NODE_ADDR, NODE_ADDR + '.0');
    const addrs = [...new Set(rawAddrs.filter(Boolean).map(a => String(a).trim()))];

    const qEcho = await pool.query(
      "SELECT m.id, 'echo' AS mode, m.echoarea_id, a.name AS area_name, m.from_name, m.to_name, TRIM(m.from_ftn_addr) AS from_ftn_addr, '' AS to_address, m.date, m.subject, m.message, m.msgid " +
      "FROM echomail m JOIN echoarea a ON a.id = m.echoarea_id " +
      "WHERE TRIM(m.from_ftn_addr) = ANY($1) " +
      "ORDER BY m.date DESC LIMIT 250",
      [addrs]
    );

    const combined = qEcho.rows
      .map(r => { let d = Number(r.date || 0); if (d > 0 && d < 1e12) d *= 1000; return Object.assign({}, r, { date: d }); })
      .sort((a, b) => Number(b.date || 0) - Number(a.date || 0))
      .slice(0, 300)
      .map(r => Object.assign({}, r, {
        from_name: fixFidoMojibake(r.from_name),
        to_name: fixFidoMojibake(r.to_name),
        subject: fixFidoMojibake(r.subject),
        message: fixFidoMojibake(r.message)
      }));

    res.json(combined);
  } catch (e) { res.status(500).json({ error: 'Ошибка сервера' }); }
});

app.get("/api/netmail", authMiddleware, async (req, res) => {
  try {
    const addrs = [req.user.ftn_address, getPostAddr(req.user)];
    if (req.user.is_admin) addrs.push(NODE_ADDR, NODE_ADDR + ".0");
    const list = [...new Set(addrs.map(a => String(a || "").trim()).filter(Boolean))];
    const q = await pool.query(
      "SELECT id, from_name, to_name, TRIM(from_address) AS from_address, TRIM(to_address) AS to_address, subject, text, date, send, attr " +
      "FROM netmail WHERE TRIM(from_address) = ANY($1) OR TRIM(to_address) = ANY($1) ORDER BY id DESC LIMIT 300",
      [list]
    );
    res.json(q.rows.map(r => Object.assign({}, r, {
      from_name: fixFidoMojibake(r.from_name),
      to_name: fixFidoMojibake(r.to_name),
      subject: fixFidoMojibake(r.subject),
      text: fixFidoMojibake(r.text)
    })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/netmail', authMiddleware, async (req, res) => {
try {
// вызов Анти-флуд (не чаще 1 нетмейла в 3 секунды)
    const waitSec = checkRateLimit(req.user.id, 'post_netmail', 3000);
    if (waitSec > 0) {
      return res.status(429).json({ error: `Слишком частая отправка. Подождите ${waitSec} сек.` });
    }

const toName = String(req.body.to_name || '').trim();
const toAddr = String(req.body.to_address || '').trim();
const subject = String(req.body.subject || '(no subject)').trim();
const bodyText = String(req.body.text || '').trim();
if (req.user.is_demo) return res.status(403).json({ error: 'Демо-режим: отправка Netmail запрещена' });
if (!toName || !toAddr || !bodyText) {
return res.status(400).json({ error: 'Заполните получателя, FTN-адрес и текст' });
}
const postAddr = getPostAddr(req.user);
const orig = parseFtn(postAddr);
const dest = parseFtn(toAddr);
const linkQ = await pool.query('SELECT pkt_password FROM links WHERE ftn_address = $1', [postAddr]);
const pktPassword = (linkQ.rows.at(0) && linkQ.rows.at(0).pkt_password) || '';
const msgSerial = crypto.randomBytes(4).toString('hex');
const msgid = postAddr + ' ' + msgSerial;
const kludges = [
'\x01INTL ' + dest.zone + ':' + dest.net + '/' + dest.node + ' ' + orig.zone + ':' + orig.net + '/' + orig.node,
orig.point ? ('\x01FMPT ' + orig.point) : null,
dest.point ? ('\x01TOPT ' + dest.point) : null,
'\x01MSGID: ' + msgid,
'\x01CHRS: CP866 2',
'\x01PID: FidoCat 2.0'
].filter(Boolean).join('\r');
const tearline = String(req.body.tearline || 'FidoCat 2.0/jNode').trim();
// const cleanNmBody = String(bodyText || '').replace(/[\r\n]+$/, '');
if (bodyText.length > 65536) return res.status(400).json({ error: 'Текст сообщения слишком длинный' });
const cleanNmBody = sanitizeFidoBody(bodyText);
const fullText = kludges + '\r' + cleanNmBody + '\r\r--- ' + tearline + '\r';
const pktBuf = buildPktBuffer({
fromAddr: postAddr,
toAddr: NODE_ADDR,
fromName: req.user.ftn_name,
toName: toName,
subject: subject,
text: fullText,
pktPassword: pktPassword,
attr: 0x0001
});
const pktFile = writePktToInbound(pktBuf);
res.json({ ok: true, pkt: pktFile, msgid: msgid });
} catch (e) {
res.status(500).json({ error: e.message });
}
});

app.get("/api/areafix/links", authMiddleware, async (req, res) => {
  try {
    const postAddr = getPostAddr(req.user);
    const orig = parseFtn(postAddr);
    const bossAddr = orig.zone + ":" + orig.net + "/" + orig.node;
    const bossQ = await pool.query("SELECT id, station_name, ftn_address FROM links WHERE ftn_address = $1", [bossAddr]);
    const selfQ = await pool.query("SELECT l.password, (SELECT value FROM linkoptions WHERE link_id = l.id AND name = 'areafixpwd') AS areafixpwd FROM links l WHERE l.ftn_address = $1", [postAddr]);
    const b = bossQ.rows.at(0), sf = selfQ.rows.at(0);
    res.json([{ id: b ? b.id : 0, station_name: (b && b.station_name) || "Boss Node", ftn_address: bossAddr, password: (sf && (sf.areafixpwd || sf.password)) || "" }]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get("/api/areafix/areas", authMiddleware, async (req, res) => {
  try {
    const targetAddr = getPostAddr(req.user);
    const lq = await pool.query("SELECT id FROM links WHERE ftn_address = $1", [targetAddr]);
    const linkRow = lq.rows.at(0);
    if (!linkRow) return res.status(404).json({ error: "Линк " + targetAddr + " не найден в links" });
    const optsQ = await pool.query("SELECT name, value FROM linkoptions WHERE link_id = $1", [linkRow.id]);
    const opts = {};
    optsQ.rows.forEach(r => { opts[r.name] = r.value; });
    const linkLevel = parseInt(opts.level || "0", 10) || 0;
    const allowedGroups = String(opts.groups || "").trim().split(/\s+/).filter(Boolean);
    const areasQ = await pool.query(
      "SELECT a.id, a.name, a.description, a.rlevel, a.wlevel, a.grp, (s.link_id IS NOT NULL) AS subscribed " +
      "FROM echoarea a LEFT JOIN subscription s ON s.echoarea_id = a.id AND s.link_id = $1 " +
      "WHERE a.rlevel <= $2 ORDER BY a.name ASC", [linkRow.id, linkLevel]
    );
    const rows = areasQ.rows.filter(a => !allowedGroups.length || !a.grp || allowedGroups.includes(String(a.grp).trim()));
    res.json({ link_addr: targetAddr, areas: rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post("/api/areafix/toggle", authMiddleware, async (req, res) => {
  try {
    const targetAddr = getPostAddr(req.user);
    const areaName = String(req.body.area_name || "").trim().toUpperCase();
    if (req.user.is_demo) return res.status(403).json({ error: 'Демо-режим: изменение подписок запрещено' });
    const subscribe = Boolean(req.body.subscribe);
    const lq = await pool.query("SELECT id FROM links WHERE ftn_address = $1", [targetAddr]);
    const linkRow = lq.rows.at(0);
    if (!linkRow) return res.status(404).json({ error: "Линк " + targetAddr + " не найден в links" });
    const aq = await pool.query("SELECT id, rlevel, grp FROM echoarea WHERE UPPER(name) = $1", [areaName]);
    const areaRow = aq.rows.at(0);
    if (!areaRow) return res.status(404).json({ error: "Эхоконференция " + areaName + " не найдена" });
    if (subscribe) {
      await pool.query("INSERT INTO subscription (echoarea_id, link_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [areaRow.id, linkRow.id]);
    } else {
      await pool.query("DELETE FROM subscription WHERE echoarea_id = $1 AND link_id = $2", [areaRow.id, linkRow.id]);
      await pool.query("DELETE FROM echomailawait WHERE link_id = $2 AND echomail_id IN (SELECT id FROM echomail WHERE echoarea_id = $1)", [areaRow.id, linkRow.id]);
    }
    writeAudit(req.user, subscribe ? "SUB_ADD" : "SUB_DEL", "target=" + targetAddr + " area=" + areaName);
    res.json({ ok: true, subscribed: subscribe });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post("/api/areafix/send", authMiddleware, async (req, res) => {
  try {
    const password = String(req.body.password || "").trim(), commands = String(req.body.commands || "").trim(), robotName = String(req.body.robot || "AreaFix").trim();
    if (req.user.is_demo) return res.status(403).json({ error: 'Демо-режим: AreaFix недоступен' });
    if (!password || !commands) return res.status(400).json({ error: "Укажите пароль AreaFix и команды" });
    const postAddr = getPostAddr(req.user), orig = parseFtn(postAddr);
    const bossAddr = orig.zone + ":" + orig.net + "/" + orig.node, dest = parseFtn(bossAddr);
    const linkQ = await pool.query("SELECT pkt_password FROM links WHERE ftn_address = $1", [postAddr]);
    const pktPassword = (linkQ.rows.at(0) && linkQ.rows.at(0).pkt_password) || "";
    const kludges = ["\x01INTL " + dest.zone + ":" + dest.net + "/" + dest.node + " " + orig.zone + ":" + orig.net + "/" + orig.node, orig.point ? ("\x01FMPT " + orig.point) : null, "\x01MSGID: " + postAddr + " " + crypto.randomBytes(4).toString("hex"), "\x01CHRS: CP866 2", "\x01PID: FidoCat 2.0"].filter(Boolean).join("\r");
    const pktBuf = buildPktBuffer({ fromAddr: postAddr, toAddr: bossAddr, fromName: req.user.ftn_name, toName: robotName, subject: password, text: kludges + "\r" + commands + "\r--- FidoCat 2.0/jNode\r", pktPassword, attr: 0x0001 });
    const pktFile = writePktToInbound(pktBuf);
    writeAudit(req.user, "AREAFIX_SEND", "from=" + postAddr + " to=" + bossAddr);
    res.json({ ok: true, pkt: pktFile });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get("/api/webmode", authMiddleware, async (req, res) => {
  try {
    const lq = await pool.query("SELECT id FROM links WHERE ftn_address = $1", [getPostAddr(req.user)]);
    if (!lq.rows.at(0)) return res.json({ found: false, nooutbound: false });
    const oq = await pool.query("SELECT value FROM linkoptions WHERE link_id = $1 AND name = 'nooutbound'", [lq.rows.at(0).id]);
    res.json({ found: true, nooutbound: oq.rows.at(0) ? String(oq.rows.at(0).value).toLowerCase() === "true" : false });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post("/api/webmode", authMiddleware, async (req, res) => {
  try {
    const reqAddr = String(req.body.ftn_address || "").trim();
    const targetAddr = (req.user.is_admin && reqAddr) ? reqAddr : getPostAddr(req.user);
    const noOutbound = Boolean(req.body.nooutbound);
    const lq = await pool.query("SELECT id FROM links WHERE ftn_address = $1", [targetAddr]);
    if (!lq.rows.at(0)) return res.status(404).json({ error: "Линк " + targetAddr + " не найден" });
    await pool.query("INSERT INTO linkoptions (link_id, name, value) VALUES ($1, 'nooutbound', $2) ON CONFLICT (link_id, name) DO UPDATE SET value = EXCLUDED.value", [lq.rows.at(0).id, noOutbound ? "true" : "false"]);
    writeAudit(req.user, "SET_WEBMODE", "target=" + targetAddr + " nooutbound=" + noOutbound);
    res.json({ ok: true, nooutbound: noOutbound });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get("/api/audit", authMiddleware, (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: "Только для сисопа" });
  res.json({ lines: fs.existsSync(AUDIT_LOG) ? fs.readFileSync(AUDIT_LOG, "utf8").trim().split("\n").slice(-100) : [] });
});

app.post('/api/me/profile', authMiddleware, async (req, res) => {
  try {
    const isDemo = Boolean(req.user.is_demo);
    const ftnName = isDemo ? req.user.ftn_name : String(req.body.ftn_name || req.user.ftn_name).trim().slice(0, 35);
    const origin = isDemo ? req.user.origin : String(req.body.origin || req.user.origin).trim().slice(0, 120);
//    const ftnName = String(req.body.ftn_name || req.user.ftn_name).trim().slice(0, 35);
//    const origin = String(req.body.origin || req.user.origin).trim().slice(0, 120);
    let modAreas = Array.isArray(req.user.mod_areas) ? req.user.mod_areas : [];
    if (!req.user.is_demo && Array.isArray(req.body.mod_areas)) {
      modAreas = [...new Set(req.body.mod_areas.map(x => String(x).trim().toUpperCase()).filter(Boolean))];
      if (modAreas.length) {
        const postAddr = getPostAddr(req.user);
        const rwQ = await pool.query(
          "SELECT UPPER(a.name) AS name FROM echoarea a " +
          "WHERE $1 = $2 OR EXISTS(" +
            "SELECT 1 FROM subscription s JOIN links l ON l.id = s.link_id " +
            "WHERE s.echoarea_id = a.id AND l.ftn_address = $1" +
          ")",
          [postAddr, NODE_ADDR]
        );
        const rwSet = new Set(rwQ.rows.map(r => r.name));
        modAreas = modAreas.filter(x => rwSet.has(x));
      }
    }

//    const prevSettings = (req.user.settings_json && typeof req.user.settings_json === 'object') ? req.user.settings_json : {};
const curDbQ = await pool.query('SELECT settings_json FROM goldweb_users WHERE id = $1', [req.user.id]);
    const dbSettings = curDbQ.rows[0]?.settings_json;
    const prevSettings = (dbSettings && typeof dbSettings === 'object') ? dbSettings : {};
    const incomingSettings = (req.body.settings_json && typeof req.body.settings_json === 'object') ? Object.assign({}, req.body.settings_json) : {};
    if (isDemo) delete incomingSettings.echo_names;
    const nextSettings = Object.assign({}, prevSettings, incomingSettings);

//    await pool.query(
//      'UPDATE goldweb_users SET ftn_name = $1, origin = $2, mod_areas = $3, settings_json = $4::jsonb WHERE id = $5',
//      [ftnName, origin, JSON.stringify(modAreas), JSON.stringify(nextSettings), req.user.id]
//    );
//    Object.assign(req.user, { ftn_name: ftnName, origin, mod_areas: modAreas, settings_json: nextSettings });
//    for (const [k, v] of sessions.entries()) { if (v.id === req.user.id) sessions.set(k, req.user); }
    if (JSON.stringify(nextSettings).length > 16384) {
      return res.status(400).json({ error: 'Превышен допустимый размер настроек профиля' });
    }

    await pool.query(
      'UPDATE goldweb_users SET ftn_name = $1, origin = $2, mod_areas = $3, settings_json = $4::jsonb WHERE id = $5',
      [ftnName, origin, JSON.stringify(modAreas), JSON.stringify(nextSettings), req.user.id]
    );
    Object.assign(req.user, { ftn_name: ftnName, origin, mod_areas: modAreas });
    for (const [k, v] of sessions.entries()) { if (v.id === req.user.id) sessions.set(k, req.user); }
    req.user.settings_json = nextSettings;

    if (typeof saveSessions === 'function') saveSessions();
    writeAudit(req.user, 'UPDATE_PROFILE', 'name=' + ftnName + ' mod_areas=' + modAreas.length);
    res.json({ ok: true, user: req.user });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/users', authMiddleware, async (req, res) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
    const q = await pool.query(
      "SELECT u.id, u.username, u.ftn_address, u.post_ftn_address, u.ftn_name, u.origin, u.is_admin, COALESCE(u.is_demo, FALSE) AS is_demo, COALESCE(u.ro_areas, '[\"701.LOCAL\"]') AS ro_areas, " +
      "COALESCE((SELECT LOWER(lo.value) = 'true' FROM links l JOIN linkoptions lo ON lo.link_id = l.id WHERE l.ftn_address = COALESCE(NULLIF(u.post_ftn_address, ''), u.ftn_address) AND lo.name = 'nooutbound' LIMIT 1), FALSE) AS nooutbound, " +
      "COALESCE((SELECT lo.value FROM links l JOIN linkoptions lo ON lo.link_id = l.id WHERE l.ftn_address = COALESCE(NULLIF(u.post_ftn_address, ''), u.ftn_address) AND lo.name = 'level' LIMIT 1), $1) AS level, " +
      "COALESCE((SELECT lo.value FROM links l JOIN linkoptions lo ON lo.link_id = l.id WHERE l.ftn_address = COALESCE(NULLIF(u.post_ftn_address, ''), u.ftn_address) AND lo.name = 'groups' LIMIT 1), $2) AS groups " +
      "FROM goldweb_users u ORDER BY u.id",
      [process.env.DEFAULT_LINK_LEVEL || '0', process.env.DEFAULT_LINK_GROUPS || '']
    );
    res.json(q.rows.map(r => Object.assign(r, { ro_areas: JSON.parse(r.ro_areas || '["701.LOCAL"]') })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/users/:id/demo', authMiddleware, async (req, res) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
    const targetId = parseInt(req.params.id, 10);
    const isDemo = Boolean(req.body.is_demo);
    const roAreas = Array.isArray(req.body.ro_areas) ? req.body.ro_areas.map(x => String(x).trim().toUpperCase()).filter(Boolean) : ['701.LOCAL'];
    const ftnAddr = req.body.ftn_address ? String(req.body.ftn_address).trim() : null;
    if (ftnAddr) {
      await pool.query('UPDATE goldweb_users SET is_demo = $1, ro_areas = $2, ftn_address = $3 WHERE id = $4', [isDemo, JSON.stringify(roAreas), ftnAddr, targetId]);
    } else {
      await pool.query('UPDATE goldweb_users SET is_demo = $1, ro_areas = $2 WHERE id = $3', [isDemo, JSON.stringify(roAreas), targetId]);
    }
    for (const [k, v] of sessions.entries()) { if (v.id === targetId) Object.assign(v, { is_demo: isDemo, ro_areas: roAreas }, ftnAddr ? { ftn_address: ftnAddr } : {}); }
    if (typeof saveSessions === 'function') saveSessions();
    writeAudit(req.user, 'SET_DEMO', 'target_id=' + targetId + ' is_demo=' + isDemo);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/users/:id/postaddr', authMiddleware, async (req, res) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
    const targetId = parseInt(req.params.id, 10);
    const postAddr = String(req.body.post_ftn_address || '').trim();
    await pool.query('UPDATE goldweb_users SET post_ftn_address = $1 WHERE id = $2', [postAddr || null, targetId]);
    writeAudit(req.user, 'SET_POST_ADDR', `target_user_id=${targetId} post_ftn_address="${postAddr}"`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/users/:id/admin', authMiddleware, async (req, res) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
    const targetId = parseInt(req.params.id, 10);
    if (targetId === req.user.id) return res.status(400).json({ error: 'Нельзя снять права администратора с самого себя' });
    if (!req.body.is_admin) {
      const cntQ = await pool.query('SELECT COUNT(*)::int AS cnt FROM goldweb_users WHERE is_admin = TRUE');
      if ((cntQ.rows[0]?.cnt || 0) <= 1) {
        return res.status(400).json({ error: 'Нельзя снять права с единственного администратора' });
      }
    }
    const isAdmin = Boolean(req.body.is_admin);
//    await pool.query('UPDATE goldweb_users SET is_admin = $1 WHERE id = $2', [isAdmin, targetId]);
//    writeAudit(req.user, 'SET_ADMIN', `target_user_id=${targetId} is_admin=${isAdmin}`);
    await pool.query('UPDATE goldweb_users SET is_admin = $1 WHERE id = $2', [isAdmin, targetId]);
    for (const [k, v] of sessions.entries()) {
      if (v.id === targetId) v.is_admin = isAdmin;
    }
    if (typeof saveSessions === 'function') saveSessions();
    writeAudit(req.user, 'SET_ADMIN', `target_user_id=${targetId} is_admin=${isAdmin}`);

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/users/:id/linkopts', authMiddleware, async (req, res) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
    const targetId = parseInt(req.params.id, 10);
    const uq = await pool.query("SELECT COALESCE(NULLIF(post_ftn_address, ''), ftn_address) AS ftn_address FROM goldweb_users WHERE id = $1", [targetId]);
    const uRow = uq.rows.at(0);
    if (!uRow) return res.status(404).json({ error: 'Пользователь не найден' });
    const lq = await pool.query('SELECT id FROM links WHERE ftn_address = $1', [uRow.ftn_address]);
    const lRow = lq.rows.at(0);
    if (!lRow) return res.status(404).json({ error: 'Линк ' + uRow.ftn_address + ' не найден в links' });

    const levelVal = String(parseInt(req.body.level || '0', 10) || 0);
    const groupsVal = String(req.body.groups || '').trim();

    await pool.query(
      "INSERT INTO linkoptions (link_id, name, value) VALUES ($1, 'level', $2) ON CONFLICT (link_id, name) DO UPDATE SET value = EXCLUDED.value",
      [lRow.id, levelVal]
    );
    await pool.query(
      "INSERT INTO linkoptions (link_id, name, value) VALUES ($1, 'groups', $2) ON CONFLICT (link_id, name) DO UPDATE SET value = EXCLUDED.value",
      [lRow.id, groupsVal]
    );
    writeAudit(req.user, 'SET_LINKOPTS', `ftn=${uRow.ftn_address} level=${levelVal} groups="${groupsVal}"`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/users', authMiddleware, async (req, res) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
    const b = req.body || {};
    if (!b.username || !b.password || !b.ftn_address || !b.ftn_name) {
      return res.status(400).json({ error: 'Заполните все обязательные поля' });
    }
    const ftnAddr = String(b.ftn_address).trim();
    const ftnName = String(b.ftn_name).trim();
    const pktPass = String(b.pkt_password || b.password).trim();
    const noOutbound = b.nooutbound !== false;
    const isAdmin = Boolean(b.is_admin);
    const levelVal = String(parseInt(b.level !== undefined && b.level !== '' ? b.level : (process.env.DEFAULT_LINK_LEVEL || '0'), 10) || 0);
    const groupsVal = String(b.groups !== undefined ? b.groups : (process.env.DEFAULT_LINK_GROUPS || '')).trim();

    await pool.query(
      'INSERT INTO goldweb_users (username, password_hash, ftn_address, ftn_name, origin, is_admin) VALUES ($1, $2, $3, $4, $5, $6)',
      [
        String(b.username).trim(),
        hashPassword(b.password),
        ftnAddr,
        ftnName,
        String(b.origin || (ftnName + ' (' + ftnAddr + ')')).trim(),
        isAdmin
      ]
    );

    const existingLink = await pool.query('SELECT id FROM links WHERE ftn_address = $1', [ftnAddr]);
    if (existingLink.rows.length === 0) {
      const insLink = await pool.query(
        "INSERT INTO links (station_name, ftn_address, pkt_password, password, address) VALUES ($1, $2, $3, $4, '-') RETURNING id",
        [ftnName, ftnAddr, pktPass, pktPass]
      );
      const linkId = insLink.rows[0].id;
      const defaultOpts = [
        ['level', levelVal],
        ['groups', groupsVal],
        ['ignorepktpwd', 'true'],
        ['packechomail', 'true'],
        ['crashechomail', 'false'],
        ['packnetmail', 'false'],
        ['crashnetmail', 'false'],
        ['areafix', 'true'],
        ['areafixpwd', pktPass],
        ['nooutbound', noOutbound ? 'true' : 'false']
      ];
      for (const [optName, optVal] of defaultOpts) {
        await pool.query('INSERT INTO linkoptions (link_id, name, value) VALUES ($1, $2, $3)', [linkId, optName, optVal]);
      }
    }
    writeAudit(req.user, 'CREATE_USER', `new_user=${b.username} ftn=${ftnAddr} admin=${isAdmin} level=${levelVal} groups="${groupsVal}" nooutbound=${noOutbound}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/todo', authMiddleware, async (req, res) => {
  try {
    const isAdmin = Boolean(req.user.is_admin);
    const solSelect = isAdmin ? 't.solution,' : '\'\' AS solution,';
    const q = await pool.query(
      'SELECT t.id, t.broken, t.feature, t.notes, ' + solSelect + ' COALESCE(NULLIF(t.priority, \'\'), \'green\') AS priority, ' +
      't.is_fixed, t.created_at, ' +
      'CASE WHEN COALESCE(u.is_admin, FALSE) OR t.created_by = \'Админ\' THEN \'Админ\' ELSE t.created_by END AS created_by ' +
      'FROM goldweb_todo t ' +
      'LEFT JOIN goldweb_users u ON LOWER(u.username) = LOWER(t.created_by) ' +
      'ORDER BY t.is_fixed ASC, CASE COALESCE(t.priority, \'green\') WHEN \'red\' THEN 1 WHEN \'yellow\' THEN 2 ELSE 3 END ASC, t.id DESC'
    );
    res.json(q.rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/todo', authMiddleware, async (req, res) => {
  try {
// вызов Анти-флуд (60 сек для демо, 5 сек для остальных)
    const cooldown = req.user.is_demo ? 60000 : 5000;
    const waitSec = checkRateLimit(req.user.id, 'post_todo', cooldown);
    if (waitSec > 0) {
      return res.status(429).json({ error: `Подождите ${waitSec} сек. перед следующей записью` });
    }

// разрешаем писать в ToDo демо-юзеру
//    if (req.user.is_demo) return res.status(403).json({ error: 'Демо-режим: добавление записей запрещено' });
    const isAdmin = Boolean(req.user.is_admin);
    const broken = String(req.body.broken || '').trim();
    const feature = String(req.body.feature || '').trim();
    const notes = String(req.body.notes || '').trim();
    const solution = isAdmin ? String(req.body.solution || '').trim() : '';
    const allowedPrio = ['red', 'yellow', 'green'];
    const priority = (isAdmin && allowedPrio.includes(req.body.priority)) ? req.body.priority : 'green';

    let createdAt = Date.now();
    if (isAdmin && req.body.created_at) {
      const parsed = Number(req.body.created_at);
      if (Number.isFinite(parsed) && parsed > 0) createdAt = parsed;
    }

    if (!broken && !feature && !notes && !solution) {
      return res.status(400).json({ error: 'Заполните хотя бы одно поле' });
    }
    const authorLabel = isAdmin ? 'Админ' : req.user.username;
    const q = await pool.query(
      'INSERT INTO goldweb_todo (broken, feature, notes, solution, priority, created_by, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
      [broken, feature, notes, solution, priority, authorLabel, createdAt]
    );
    writeAudit(req.user, 'TODO_ADD', 'id=' + q.rows[0].id);
    res.json({ ok: true, item: q.rows[0] });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/todo/:id', authMiddleware, async (req, res) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
    const id = parseInt(req.params.id, 10);
    const broken = String(req.body.broken || '').trim();
    const feature = String(req.body.feature || '').trim();
    const notes = String(req.body.notes || '').trim();
    const solution = String(req.body.solution || '').trim();
    const allowedPrio = ['red', 'yellow', 'green'];
    const priority = allowedPrio.includes(req.body.priority) ? req.body.priority : 'green';
    const isFixed = Boolean(req.body.is_fixed);

    let createdAt = Number(req.body.created_at);
    if (!Number.isFinite(createdAt) || createdAt <= 0) createdAt = Date.now();

    await pool.query(
      'UPDATE goldweb_todo SET broken = $1, feature = $2, notes = $3, solution = $4, priority = $5, created_at = $6, is_fixed = $7 WHERE id = $8',
      [broken, feature, notes, solution, priority, createdAt, isFixed, id]
    );
    writeAudit(req.user, 'TODO_EDIT', `id=${id} prio=${priority} fixed=${isFixed}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/todo/:id/toggle', authMiddleware, async (req, res) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
    const id = parseInt(req.params.id, 10);
    const isFixed = Boolean(req.body.is_fixed);
    await pool.query('UPDATE goldweb_todo SET is_fixed = $1 WHERE id = $2', [isFixed, id]);
    writeAudit(req.user, 'TODO_TOGGLE', `id=${id} is_fixed=${isFixed}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/todo/:id', authMiddleware, async (req, res) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
    const id = parseInt(req.params.id, 10);
    await pool.query('DELETE FROM goldweb_todo WHERE id = $1', [id]);
    writeAudit(req.user, 'TODO_DEL', `id=${id}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/pages', authMiddleware, async (req, res) => {
  try {
    const q = await pool.query('SELECT id, slug, title, page_type, menu_place, sort_order, content_json, updated_at FROM goldweb_pages ORDER BY sort_order ASC, id ASC');
    res.json(q.rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/pages', authMiddleware, async (req, res) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
    const title = String(req.body.title || '').trim().slice(0, 120);
    if (!title) return res.status(400).json({ error: 'Укажите название раздела' });
    const slug = 'custom_' + Date.now();
    const menuPlace = req.body.menu_place === 'main' ? 'main' : 'about';
    const sortOrder = parseInt(req.body.sort_order || '100', 10) || 100;
    const contentJson = Array.isArray(req.body.content_json) ? req.body.content_json : [];

    const q = await pool.query(
      'INSERT INTO goldweb_pages (slug, title, page_type, menu_place, sort_order, content_json) VALUES ($1, $2, \'custom\', $3, $4, $5::jsonb) RETURNING *',
      [slug, title, menuPlace, sortOrder, JSON.stringify(contentJson)]
    );
    writeAudit(req.user, 'PAGE_CREATE', `slug=${slug} title="${title}"`);
    res.json({ ok: true, page: q.rows[0] });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/pages/:slug', authMiddleware, async (req, res) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
    const slug = String(req.params.slug || '').trim();
    const title = String(req.body.title || '').trim().slice(0, 120);
    const menuPlace = req.body.menu_place === 'main' ? 'main' : 'about';
    const sortOrder = parseInt(req.body.sort_order || '100', 10) || 100;
    const contentJson = Array.isArray(req.body.content_json) ? req.body.content_json : [];

    await pool.query(
      'UPDATE goldweb_pages SET title = COALESCE(NULLIF($1, \'\'), title), menu_place = $2, sort_order = $3, content_json = $4::jsonb, updated_at = $5 WHERE slug = $6',
      [title, menuPlace, sortOrder, JSON.stringify(contentJson), Date.now(), slug]
    );
    writeAudit(req.user, 'PAGE_UPDATE', `slug=${slug}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/pages/:slug', authMiddleware, async (req, res) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
    const slug = String(req.params.slug || '').trim();
    if (slug === 'faq' || slug === 'help') return res.status(400).json({ error: 'Системный раздел нельзя удалить' });
    await pool.query('DELETE FROM goldweb_pages WHERE slug = $1', [slug]);
    writeAudit(req.user, 'PAGE_DELETE', `slug=${slug}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/brand', async (req, res) => {
  try {
    const q = await pool.query("SELECT value FROM goldweb_config WHERE key = 'brand_name'");
    res.json({ brand_name: q.rows[0]?.value || 'FidoCat' });
  } catch (e) {
    res.json({ brand_name: 'FidoCat' });
  }
});

app.post('/api/brand', authMiddleware, async (req, res) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
    const brandName = req.body.brand_name === 'GoldWeb' ? 'GoldWeb' : 'FidoCat';
    await pool.query(
      "INSERT INTO goldweb_config (key, value) VALUES ('brand_name', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
      [brandName]
    );
    writeAudit(req.user, 'SET_BRAND', 'brand_name=' + brandName);
    res.json({ ok: true, brand_name: brandName });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
// конец endpoints

const PORT = parseInt(process.env.PORT || '3085', 10);
const HOST = process.env.HOST || '127.0.0.1';
initDb()
.then(() => {
app.listen(PORT, HOST, () => {
console.log('[GoldWeb] Сервер запущен на http://' + HOST + ':' + PORT);
});
})
.catch(err => {
console.error('[GoldWeb] Ошибка инициализации БД:', err);
process.exit(1);
});
