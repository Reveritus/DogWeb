const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { Pool } = require('pg');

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
app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'jnode',
  user: process.env.DB_USER || 'jnode',
  password: process.env.DB_PASS || ''
});

const NODE_ADDR = process.env.FTN_ADDRESS || '2:50/701';
const INBOUND_DIR = process.env.JNODE_INBOUND || '/home/jnode/inbound';
const sessions = new Map();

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
  const toBuf = Buffer.concat([Buffer.from(String(opts.toName).slice(0, 35), 'utf8'), nul]);
  const fromBuf = Buffer.concat([Buffer.from(String(opts.fromName).slice(0, 35), 'utf8'), nul]);
  const subjBuf = Buffer.concat([Buffer.from(String(opts.subject).slice(0, 71), 'utf8'), nul]);

  const normalizedBody = String(opts.text).replace(/\r\n/g, '\r').replace(/\n/g, '\r');
  const bodyBuf = Buffer.concat([Buffer.from(normalizedBody, 'utf8'), nul]);
  const endBuf = Buffer.from([0, 0]);

  return Buffer.concat([hdr, msgHdr, dateBuf, toBuf, fromBuf, subjBuf, bodyBuf, endBuf]);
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
    'created_at BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW()) * 1000' +
    ');'
  );

  await pool.query(
    'CREATE TABLE IF NOT EXISTS goldweb_lastread (' +
    'user_id INTEGER NOT NULL REFERENCES goldweb_users(id) ON DELETE CASCADE,' +
    'echoarea_id BIGINT NOT NULL,' +
    'last_id BIGINT NOT NULL DEFAULT 0,' +
    'PRIMARY KEY (user_id, echoarea_id)' +
    ');'
  );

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

function authMiddleware(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const user = sessions.get(token);
  if (!user) return res.status(401).json({ error: 'Требуется авторизация' });
  req.user = user;
  next();
}

app.post('/api/login', async (req, res) => {
  try {
    const body = req.body || {};
    const q = await pool.query('SELECT * FROM goldweb_users WHERE username = $1', [String(body.username || '').trim()]);
    const u = q.rows.at(0);
    if (!u || u.password_hash !== hashPassword(body.password || '')) {
      return res.status(401).json({ error: 'Неверный логин или пароль' });
    }
    const token = crypto.randomBytes(24).toString('hex');
    const userPayload = {
      id: u.id,
      username: u.username,
      ftn_address: u.ftn_address,
      ftn_name: u.ftn_name,
      origin: u.origin,
      is_admin: u.is_admin
    };
    sessions.set(token, userPayload);
    res.json({ token: token, user: userPayload });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/me', authMiddleware, (req, res) => {
  res.json({ user: req.user });
});

app.get('/api/areas', authMiddleware, async (req, res) => {
  try {
    const q = await pool.query(
      'SELECT a.id, a.name, a.description, a.grp, COALESCE(lr.last_id, 0) AS last_read_id, ' +
      'COUNT(m.id)::int AS total_msgs, ' +
      'COUNT(m.id) FILTER (WHERE m.id > COALESCE(lr.last_id, 0))::int AS unread_msgs, ' +
      'MAX(m.id) AS max_id ' +
      'FROM echoarea a ' +
      'LEFT JOIN echomail m ON m.echoarea_id = a.id ' +
      'LEFT JOIN goldweb_lastread lr ON lr.echoarea_id = a.id AND lr.user_id = $1 ' +
      'GROUP BY a.id, lr.last_id ORDER BY a.name ASC',
      [req.user.id]
    );
    res.json(q.rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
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
    res.json(q.rows.reverse());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/areas/:id/read', authMiddleware, async (req, res) => {
  try {
    const areaId = parseInt(req.params.id, 10);
    const lastId = parseInt(req.body.last_id || '0', 10);
    await pool.query(
      'INSERT INTO goldweb_lastread (user_id, echoarea_id, last_id) VALUES ($1, $2, $3) ' +
      'ON CONFLICT (user_id, echoarea_id) DO UPDATE SET last_id = GREATEST(goldweb_lastread.last_id, EXCLUDED.last_id)',
      [req.user.id, areaId, lastId]
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/areas/:id/messages', authMiddleware, async (req, res) => {
  try {
    const areaId = parseInt(req.params.id, 10);
    const areaQ = await pool.query('SELECT name FROM echoarea WHERE id = $1', [areaId]);
    const areaRow = areaQ.rows.at(0);
    if (!areaRow) return res.status(404).json({ error: 'Эхоконференция не найдена' });

    const areaName = areaRow.name.toUpperCase();
    const toName = String(req.body.to_name || 'All').trim();
    const subject = String(req.body.subject || '(no subject)').trim();
    const bodyText = String(req.body.text || '').trim();
    const replyToMsgid = String(req.body.reply_msgid || '').trim();

    if (!bodyText) return res.status(400).json({ error: 'Пустой текст сообщения' });

const linkQ = await pool.query('SELECT pkt_password FROM links WHERE ftn_address = $1', [req.user.ftn_address]);
const pktPassword = (linkQ.rows.at(0) && linkQ.rows.at(0).pkt_password) || '';
const msgSerial = crypto.randomBytes(4).toString('hex');
const msgid = req.user.ftn_address + ' ' + msgSerial;
const kludges = [
'AREA:' + areaName,
'\x01MSGID: ' + msgid,
replyToMsgid ? ('\x01REPLY: ' + replyToMsgid) : null,
'\x01CHRS: UTF-8 4',
'\x01PID: GoldWeb 1.0'
].filter(Boolean).join('\r');
const fullText = kludges + '\r' + bodyText + '\r--- GoldWeb/jNode\r * Origin: ' + req.user.origin + ' (' + req.user.ftn_address + ')\r';
const pktBuf = buildPktBuffer({
fromAddr: req.user.ftn_address,
toAddr: NODE_ADDR,
fromName: req.user.ftn_name,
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
app.get('/api/netmail', authMiddleware, async (req, res) => {
try {
const addr = req.user.ftn_address;
const q = await pool.query(
'SELECT id, from_name, to_name, from_address, to_address, subject, text, date, send, attr ' +
'FROM netmail WHERE from_address = $1 OR to_address = $1 ORDER BY id DESC LIMIT 200',
[addr]
);
res.json(q.rows);
} catch (e) {
res.status(500).json({ error: e.message });
}
});
app.post('/api/netmail', authMiddleware, async (req, res) => {
try {
const toName = String(req.body.to_name || '').trim();
const toAddr = String(req.body.to_address || '').trim();
const subject = String(req.body.subject || '(no subject)').trim();
const bodyText = String(req.body.text || '').trim();
if (!toName || !toAddr || !bodyText) {
return res.status(400).json({ error: 'Заполните получателя, FTN-адрес и текст' });
}
const orig = parseFtn(req.user.ftn_address);
const dest = parseFtn(toAddr);
const linkQ = await pool.query('SELECT pkt_password FROM links WHERE ftn_address = $1', [req.user.ftn_address]);
const pktPassword = (linkQ.rows.at(0) && linkQ.rows.at(0).pkt_password) || '';
const msgSerial = crypto.randomBytes(4).toString('hex');
const kludges = [
'\x01INTL ' + dest.zone + ':' + dest.net + '/' + dest.node + ' ' + orig.zone + ':' + orig.net + '/' + orig.node,
orig.point ? ('\x01FMPT ' + orig.point) : null,
dest.point ? ('\x01TOPT ' + dest.point) : null,
'\x01MSGID: ' + req.user.ftn_address + ' ' + msgSerial,
'\x01CHRS: UTF-8 4',
'\x01PID: GoldWeb 1.0'
].filter(Boolean).join('\r');
const fullText = kludges + '\r' + bodyText + '\r--- GoldWeb/jNode\r';
const pktBuf = buildPktBuffer({
fromAddr: req.user.ftn_address,
toAddr: NODE_ADDR,
fromName: req.user.ftn_name,
toName: toName,
subject: subject,
text: fullText,
pktPassword: pktPassword,
attr: 0x0001
});
const pktFile = writePktToInbound(pktBuf);
res.json({ ok: true, pkt: pktFile });
} catch (e) {
res.status(500).json({ error: e.message });
}
});
app.get('/api/areafix/links', authMiddleware, async (req, res) => {
try {
if (req.user.is_admin) {
const q = await pool.query('SELECT id, station_name, ftn_address, password FROM links ORDER BY ftn_address');
return res.json(q.rows);
}
const q = await pool.query('SELECT id, station_name, ftn_address, password FROM links WHERE ftn_address = $1', [req.user.ftn_address]);
const row = q.rows.at(0);
res.json([{
id: 0,
station_name: process.env.FTN_ORIGIN || 'Uplink Node',
ftn_address: NODE_ADDR,
password: (row && row.password) || ''
}]);
} catch (e) {
res.status(500).json({ error: e.message });
}
});
app.post('/api/areafix/send', authMiddleware, async (req, res) => {
try {
const toAddr = String(req.body.to_address || NODE_ADDR).trim();
const password = String(req.body.password || '').trim();
const commands = String(req.body.commands || '').trim();
const robotName = String(req.body.robot || 'AreaFix').trim();
if (!password || !commands) {
return res.status(400).json({ error: 'Укажите пароль AreaFix и список команд' });
}
const orig = parseFtn(req.user.ftn_address);
const dest = parseFtn(toAddr);
const linkQ = await pool.query('SELECT pkt_password FROM links WHERE ftn_address = $1', [req.user.ftn_address]);
const pktPassword = (linkQ.rows.at(0) && linkQ.rows.at(0).pkt_password) || '';
const msgSerial = crypto.randomBytes(4).toString('hex');
const kludges = [
'\x01INTL ' + dest.zone + ':' + dest.net + '/' + dest.node + ' ' + orig.zone + ':' + orig.net + '/' + orig.node,
orig.point ? ('\x01FMPT ' + orig.point) : null,
dest.point ? ('\x01TOPT ' + dest.point) : null,
'\x01MSGID: ' + req.user.ftn_address + ' ' + msgSerial,
'\x01CHRS: UTF-8 4',
'\x01PID: GoldWeb 1.0'
].filter(Boolean).join('\r');
const fullText = kludges + '\r' + commands + '\r--- GoldWeb/jNode\r';
const pktBuf = buildPktBuffer({
fromAddr: req.user.ftn_address,
toAddr: NODE_ADDR,
fromName: req.user.ftn_name,
toName: robotName,
subject: password,
text: fullText,
pktPassword: pktPassword,
attr: 0x0001
});
const pktFile = writePktToInbound(pktBuf);
res.json({ ok: true, pkt: pktFile });
} catch (e) {
res.status(500).json({ error: e.message });
}
});
app.get('/api/users', authMiddleware, async (req, res) => {
if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
const q = await pool.query('SELECT id, username, ftn_address, ftn_name, origin, is_admin FROM goldweb_users ORDER BY id');
res.json(q.rows);
});
app.post('/api/users', authMiddleware, async (req, res) => {
try {
if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
const b = req.body || {};
if (!b.username || !b.password || !b.ftn_address || !b.ftn_name) {
return res.status(400).json({ error: 'Заполните все обязательные поля' });
}
await pool.query(
'INSERT INTO goldweb_users (username, password_hash, ftn_address, ftn_name, origin, is_admin) VALUES ($1, $2, $3, $4, $5, $6)',
[
String(b.username).trim(),
hashPassword(b.password),
String(b.ftn_address).trim(),
String(b.ftn_name).trim(),
String(b.origin || (b.ftn_name + ' (' + b.ftn_address + ')')).trim(),
Boolean(b.is_admin)
]
);
res.json({ ok: true });
} catch (e) {
res.status(500).json({ error: e.message });
}
});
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
