'use strict';

const { requireAdmin } = require('../middleware/auth');

// ipBan 模块兜底：若 ipBan 模块缺失或加载失败，使用 no-op 占位，避免启动时崩溃。
let banMod = { ban: () => {}, unban: () => {}, isBanned: () => false };
try {
  banMod = require('../middleware/ipBan');
} catch (e) {
  // 静默降级；ipBan 由独立 subtask 提供，本任务不强依赖。
}

/**
 * 在启动 / 挂载时执行，确保 messages 表存在 admin_reply 列。
 * 兼容 better-sqlite3 (.prepare/.run) 与 sqlite3 (.run)。
 */
function ensureSchema(db) {
  if (!db) return;
  const sql = 'ALTER TABLE messages ADD COLUMN admin_reply TEXT';
  try {
    if (typeof db.prepare === 'function') {
      // better-sqlite3
      try {
        db.prepare(sql).run();
      } catch (e) {
        // 列已存在 -> 忽略
      }
    } else if (typeof db.run === 'function') {
      // node-sqlite3
      db.run(sql, (err) => {
        // 列已存在 -> 忽略
        void err;
      });
    }
  } catch (e) {
    // 忽略：通常是“duplicate column name”
  }
}

const ALLOWED_STATUS = new Set(['pending', 'approved', 'rejected', 'deleted']);
const FULL_COLUMNS =
  'id, nickname, content, ip, status, created_at, reviewed_at, reviewed_by, admin_reply';

function listMessages(db, status, limit) {
  const lim = Math.max(1, Math.min(parseInt(limit, 10) || 50, 500));
  const sql =
    'SELECT ' + FULL_COLUMNS +
    ' FROM messages WHERE status = ? ORDER BY created_at DESC LIMIT ?';
  if (typeof db.prepare === 'function') {
    return db.prepare(sql).all(status, lim);
  }
  // node-sqlite3：返回 Promise
  return new Promise((resolve, reject) => {
    db.all(sql, [status, lim], (err, rows) => (err ? reject(err) : resolve(rows || [])));
  });
}

function updateStatus(db, id, status, reviewedAt, reviewedBy) {
  const sql =
    'UPDATE messages SET status = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ?';
  if (typeof db.prepare === 'function') {
    const info = db.prepare(sql).run(status, reviewedAt, reviewedBy, id);
    return { changes: info.changes };
  }
  return new Promise((resolve, reject) => {
    db.run(sql, [status, reviewedAt, reviewedBy, id], function (err) {
      if (err) return reject(err);
      resolve({ changes: this && this.changes });
    });
  });
}

function updateReply(db, id, reply) {
  const sql = 'UPDATE messages SET admin_reply = ? WHERE id = ?';
  if (typeof db.prepare === 'function') {
    const info = db.prepare(sql).run(reply, id);
    return { changes: info.changes };
  }
  return new Promise((resolve, reject) => {
    db.run(sql, [reply, id], function (err) {
      if (err) return reject(err);
      resolve({ changes: this && this.changes });
    });
  });
}

/**
 * mountAdmin(app, { db })
 * 将 admin review 路由挂到 Express app；所有路由强制 requireAdmin。
 */
function mountAdmin(app, opts) {
  const db = opts && opts.db;
  ensureSchema(db);

  // 列表：GET /api/admin/messages?status=pending|approved|rejected|deleted&limit=50
  app.get('/api/admin/messages', requireAdmin, async (req, res) => {
    const status = String(req.query.status || 'pending');
    if (!ALLOWED_STATUS.has(status)) {
      return res.status(400).json({ error: 'bad_request', message: 'invalid status' });
    }
    const limit = req.query.limit;
    try {
      const rows = await listMessages(db, status, limit);
      return res.json({ items: rows, count: rows.length, status });
    } catch (e) {
      return res
        .status(500)
        .json({ error: 'internal', message: (e && e.message) || 'list failed' });
    }
  });

  // 通过 / 拒绝 / 删除
  function reviewHandler(targetStatus) {
    return async (req, res) => {
      const id = String(req.params.id);
      const now = new Date().toISOString();
      try {
        const r = await updateStatus(db, id, targetStatus, now, 'admin');
        if (!r || !r.changes) {
          return res.status(404).json({ error: 'not_found', message: 'message not found' });
        }
        return res.json({ ok: true, id, status: targetStatus, reviewed_at: now });
      } catch (e) {
        return res
          .status(500)
          .json({ error: 'internal', message: (e && e.message) || 'update failed' });
      }
    };
  }

  app.post('/api/admin/messages/:id/approve', requireAdmin, reviewHandler('approved'));
  app.post('/api/admin/messages/:id/reject', requireAdmin, reviewHandler('rejected'));
  app.post('/api/admin/messages/:id/delete', requireAdmin, reviewHandler('deleted'));

  // 回复：POST /api/admin/messages/:id/reply { reply }
  app.post('/api/admin/messages/:id/reply', requireAdmin, async (req, res) => {
    const id = String(req.params.id);
    const reply = req.body && typeof req.body.reply === 'string' ? req.body.reply : '';
    if (!reply.trim()) {
      return res
        .status(400)
        .json({ error: 'bad_request', message: 'reply required' });
    }
    try {
      const r = await updateReply(db, id, reply);
      if (!r || !r.changes) {
        return res.status(404).json({ error: 'not_found', message: 'message not found' });
      }
      return res.json({ ok: true, id, admin_reply: reply });
    } catch (e) {
      return res
        .status(500)
        .json({ error: 'internal', message: (e && e.message) || 'reply failed' });
    }
  });
}

module.exports = { mountAdmin, ensureSchema, _banMod: banMod };
