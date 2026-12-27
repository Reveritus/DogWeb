// Copyright (c) 2023-2026 Oleg Nazaroff 2:50/700
// SPDX-License-Identifier: AGPL-3.0-or-later
// Изолированный серверный модуль управления ластридами

function safeParseIntArray(raw) {
  if (Array.isArray(raw)) return raw.map(Number).filter(n => Number.isFinite(n) && n !== 0);
  if (!raw || typeof raw !== 'string') return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(Number).filter(n => Number.isFinite(n) && n !== 0) : [];
  } catch (e) {
    return [];
  }
}

async function initLastReadDb(pool) {
  await pool.query(
    'CREATE TABLE IF NOT EXISTS goldweb_lastread (' +
    'user_id INTEGER NOT NULL REFERENCES goldweb_users(id) ON DELETE CASCADE,' +
    'echoarea_id BIGINT NOT NULL,' +
    'last_id BIGINT NOT NULL DEFAULT 0,' +
    'PRIMARY KEY (user_id, echoarea_id)' +
    ');'
  );
  await pool.query("ALTER TABLE goldweb_lastread ADD COLUMN IF NOT EXISTS unread_ids TEXT DEFAULT '[]';");
  await pool.query("ALTER TABLE goldweb_lastread ADD COLUMN IF NOT EXISTS pending_jnode_id BIGINT NOT NULL DEFAULT 0;");
  await pool.query("ALTER TABLE goldweb_lastread ADD COLUMN IF NOT EXISTS pending_jnode_at BIGINT NOT NULL DEFAULT 0;");
  await pool.query("ALTER TABLE goldweb_users ADD COLUMN IF NOT EXISTS nm_read_ids TEXT DEFAULT '[]';");
  await pool.query("INSERT INTO goldweb_config (key, value) VALUES ('jnode_sync_delay_sec', '7200') ON CONFLICT (key) DO NOTHING;");
  await pool.query("INSERT INTO goldweb_config (key, value) VALUES ('undo_timeout_sec', '120') ON CONFLICT (key) DO NOTHING;");
  try {
    await pool.query("CREATE INDEX IF NOT EXISTS idx_echomail_area_id ON echomail(echoarea_id, id);");
  } catch (e) {}
}

function getUserNmReadIds(u) {
  if (!u) return [];
  const fromCol = safeParseIntArray(u.nm_read_ids);
  if (fromCol.length) return fromCol;
  if (u.settings_json && Array.isArray(u.settings_json.nm_read)) {
    return safeParseIntArray(u.settings_json.nm_read);
  }
  return [];
}

function registerLastReadRoutes(app, deps) {
  const { pool, authMiddleware, getPostAddr, NODE_ADDR, writeAudit } = deps;

  let isFlushing = false; // 25.12 флаг

  async function flushPendingLastreadsToJnode(forceAll = false) {
    if (isFlushing && !forceAll) return 0; // <--- ПРОПУСКАЕМ, ЕСЛИ УЖЕ ИДЁТ СБРОС
    isFlushing = true;
    let flushedCount = 0;
    try {
      const now = Date.now();
      const q = forceAll
        ? await pool.query(
            "SELECT lr.user_id, lr.echoarea_id, lr.last_id, lr.unread_ids, lr.pending_jnode_id, " +
            "COALESCE(NULLIF(u.post_ftn_address, ''), u.ftn_address) AS post_addr " +
            "FROM goldweb_lastread lr JOIN goldweb_users u ON u.id = lr.user_id " +
            "WHERE lr.pending_jnode_id > 0"
          )
        : await pool.query(
            "SELECT lr.user_id, lr.echoarea_id, lr.last_id, lr.unread_ids, lr.pending_jnode_id, " +
            "COALESCE(NULLIF(u.post_ftn_address, ''), u.ftn_address) AS post_addr " +
            "FROM goldweb_lastread lr JOIN goldweb_users u ON u.id = lr.user_id " +
            "WHERE lr.pending_jnode_id > 0 AND lr.pending_jnode_at > 0 AND lr.pending_jnode_at <= $1",
            [now]
          );

      for (const row of q.rows) {
        if (row.post_addr && row.post_addr !== NODE_ADDR) {
          const forcedUnread = safeParseIntArray(row.unread_ids);
          await pool.query(
            "DELETE FROM echomailawait " +
            "WHERE link_id IN (SELECT id FROM links WHERE ftn_address = $1) " +
            "AND echomail_id IN (" +
            "  SELECT id FROM echomail " +
            "  WHERE echoarea_id = $2 AND id <= $3 AND NOT (id = ANY($4::bigint[]))" +
            ")",
            [row.post_addr, row.echoarea_id, row.pending_jnode_id, forcedUnread]
          );
        }
        await pool.query(
          "UPDATE goldweb_lastread SET pending_jnode_id = 0, pending_jnode_at = 0 WHERE user_id = $1 AND echoarea_id = $2",
          [row.user_id, row.echoarea_id]
        );
        flushedCount++;
      }
    } catch (e) {
    console.error('[LastRead Flush Error]:', e.message); // 25.12 ЛОГИРУЕМ В КОНСОЛЬ СЕРВЕРА
    } finally {
      isFlushing = false; // 25.12 СБРАСЫВАЕМ ФЛАГ В ЛЮБОМ СЛУЧАЕ
    }
    return flushedCount;
  }

  // 1. Получение списка эх с точным подсчётом непрочитанных (last_id + unread_ids)
  app.get('/api/areas', authMiddleware, async (req, res) => {
    try {
      const postAddr = getPostAddr(req.user);
      const q = await pool.query(
        "WITH area_stats AS (" +
        "  SELECT echoarea_id, COUNT(*)::int AS total_msgs, MAX(id) AS max_id, MAX(date) AS last_msg_date " +
        "  FROM echomail GROUP BY echoarea_id" +
        ") " +
        "SELECT a.id, a.name, a.description, a.grp, a.wlevel, " +
        "COALESCE(lr.last_id, 0) AS last_read_id, " +
        "COALESCE(lr.unread_ids, '[]') AS unread_ids, " +
        "COALESCE(st.total_msgs, 0) AS total_msgs, " +
        "st.max_id, st.last_msg_date, " +
        "CASE WHEN $2 = $3 THEN TRUE ELSE EXISTS(SELECT 1 FROM subscription s JOIN links l ON l.id = s.link_id WHERE s.echoarea_id = a.id AND l.ftn_address = $2) END AS can_write, " +
        "(SELECT COUNT(*)::int FROM echomail m WHERE m.echoarea_id = a.id AND m.id > COALESCE(lr.last_id, 0)) AS new_after_lr " +
        "FROM echoarea a " +
        "LEFT JOIN area_stats st ON st.echoarea_id = a.id " +
        "LEFT JOIN goldweb_lastread lr ON lr.echoarea_id = a.id AND lr.user_id = $1 " +
        "ORDER BY a.name ASC",
        [req.user.id, postAddr, NODE_ADDR]
      );

      const roList = Array.isArray(req.user.ro_areas)
        ? req.user.ro_areas.map(x => String(x).toUpperCase())
        : ['701.LOCAL'];
      const rows = req.user.is_demo
        ? q.rows.filter(a => roList.includes(String(a.name).toUpperCase()))
        : q.rows;

      res.json(rows.map(r => {
        const u = safeParseIntArray(r.unread_ids);
        const lr = Number(r.last_read_id || 0);
        const forcedOlder = u.filter(id => id > 0 && id <= lr).length;
        const earlyNewer = u.filter(id => id < 0 && Math.abs(id) > lr).length;
        return Object.assign({}, r, {
          unread_ids: u,
          unread_msgs: Math.max(0, Number(r.new_after_lr || 0) - earlyNewer) + forcedOlder
        });
      }));

    } catch (e) {
//      res.status(500).json({ error: e.message });
      console.error('[LastRead API Error]:', e.message);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });

  // 2. Обновление ластрида эхоконференции (в goldweb_lastread + сдвиг таймера сброса в jNode)
  app.post('/api/areas/:id/read', authMiddleware, async (req, res) => {
    try {
      if (req.user.is_demo) return res.json({ ok: true }); // 25.12 защита ластридов от действий демо-пойнта
      const areaId = parseInt(req.params.id, 10);
      if (!Number.isFinite(areaId) || areaId <= 0) {
        return res.status(400).json({ error: 'Некорректный ID эхоконференции' });
      }
      const lastId = Math.max(0, parseInt(req.body.last_id || '0', 10) || 0);
      const forceReset = Boolean(req.body.force_reset);
      const hasUnreadArr = Array.isArray(req.body.unread_ids);

      let cleanUnread = [];
      if (hasUnreadArr) {
        cleanUnread = [...new Set(safeParseIntArray(req.body.unread_ids))].slice(-5000);
      }

      const cfgQ = await pool.query("SELECT value FROM goldweb_config WHERE key = 'jnode_sync_delay_sec'");
      const delaySec = Math.max(0, parseInt(cfgQ.rows[0]?.value || '7200', 10) || 0);
      const flushAt = Date.now() + delaySec * 1000;

      if (hasUnreadArr) {
        await pool.query(
          'INSERT INTO goldweb_lastread (user_id, echoarea_id, last_id, unread_ids, pending_jnode_id, pending_jnode_at) ' +
          'VALUES ($1, $2, $3, $4, $3, $5) ' +
          'ON CONFLICT (user_id, echoarea_id) DO UPDATE SET ' +
          'last_id = EXCLUDED.last_id, ' +
          'unread_ids = EXCLUDED.unread_ids, ' +
          'pending_jnode_id = EXCLUDED.last_id, ' +
          'pending_jnode_at = $5',
          [req.user.id, areaId, lastId, JSON.stringify(cleanUnread), flushAt]
        );
      } else {
        await pool.query(
          'INSERT INTO goldweb_lastread (user_id, echoarea_id, last_id, unread_ids, pending_jnode_id, pending_jnode_at) ' +
          'VALUES ($1, $2, $3, \'[]\', $3, $4) ' +
          'ON CONFLICT (user_id, echoarea_id) DO UPDATE SET ' +
          'last_id = CASE WHEN $5 THEN EXCLUDED.last_id ELSE GREATEST(goldweb_lastread.last_id, EXCLUDED.last_id) END, ' +
          'unread_ids = \'[]\', ' +
          'pending_jnode_id = CASE WHEN $5 THEN EXCLUDED.last_id ELSE GREATEST(goldweb_lastread.pending_jnode_id, EXCLUDED.last_id) END, ' +
          'pending_jnode_at = $4',
          [req.user.id, areaId, lastId, flushAt, forceReset]
        );
      }

      res.json({ ok: true });
    } catch (e) {
      console.error('[LastRead API Error]:', e.message);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });

  // 3. Сохранение прочитанных писем Netmail
    app.post('/api/netmail/read', authMiddleware, async (req, res) => {
      try {
        if (req.user.is_demo) return res.json({ ok: true, read_ids: [] }); // 25.12 защита ластридов нетмейла от действий демо-пойнта
        const ids = [...new Set(safeParseIntArray(req.body.read_ids))].slice(-500);
        const jsonStr = JSON.stringify(ids);
        await pool.query('UPDATE goldweb_users SET nm_read_ids = $1 WHERE id = $2', [jsonStr, req.user.id]);
        req.user.nm_read_ids = ids;
        res.json({ ok: true, read_ids: ids });
      } catch (e) {
        console.error('[LastRead API Error]:', e.message);
        res.status(500).json({ error: 'Ошибка сервера' });
      }
    });

  // 4. Настройки таймеров ластридов для сисопа
  app.get('/api/lastread/config', authMiddleware, async (req, res) => {
    try {
      const q = await pool.query("SELECT key, value FROM goldweb_config WHERE key IN ('jnode_sync_delay_sec', 'undo_timeout_sec')");
      const pendingQ = await pool.query("SELECT COUNT(*)::int AS cnt FROM goldweb_lastread WHERE pending_jnode_id > 0");
      const map = { jnode_sync_delay_sec: 7200, undo_timeout_sec: 120, pending_count: pendingQ.rows[0]?.cnt || 0 };
      q.rows.forEach(r => { map[r.key] = parseInt(r.value, 10) || 0; });
      res.json(map);
    } catch (e) {
      console.error('[LastRead API Error]:', e.message);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });

  app.post('/api/lastread/config', authMiddleware, async (req, res) => {
    try {
      if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
      const delaySec = Math.max(0, parseInt(req.body.jnode_sync_delay_sec ?? '7200', 10) || 0);
      const undoSec = Math.max(10, parseInt(req.body.undo_timeout_sec ?? '120', 10) || 120);
      await pool.query("INSERT INTO goldweb_config (key, value) VALUES ('jnode_sync_delay_sec', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [String(delaySec)]);
      await pool.query("INSERT INTO goldweb_config (key, value) VALUES ('undo_timeout_sec', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [String(undoSec)]);
      if (typeof writeAudit === 'function') {
        writeAudit(req.user, 'SET_LASTREAD_CFG', `delay=${delaySec}s undo=${undoSec}s`);
      }
      res.json({ ok: true });
    } catch (e) {
      console.error('[LastRead API Error]:', e.message);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });

  // 5. Принудительный немедленный сброс всех отложенных ластридов в jNode (кнопка сисопа)
  app.post('/api/lastread/flush', authMiddleware, async (req, res) => {
    try {
      if (!req.user.is_admin) return res.status(403).json({ error: 'Только для сисопа' });
      const flushed = await flushPendingLastreadsToJnode(true);
      if (typeof writeAudit === 'function') {
        writeAudit(req.user, 'FLUSH_LASTREAD_JNODE', `flushed_areas=${flushed}`);
      }
      res.json({ ok: true, flushed });
    } catch (e) {
      console.error('[LastRead API Error]:', e.message);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });

  setInterval(() => flushPendingLastreadsToJnode(false), 30000);
}

module.exports = {
  initLastReadDb,
  registerLastReadRoutes,
  getUserNmReadIds,
  safeParseIntArray
};
