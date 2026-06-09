'use strict';

// Admin review routes（替换原 SQLite 版本，全部走 db.js JSON 存储）。
//
// Endpoints（均要求 requireAdmin）：
//   GET    /api/admin/messages?status=pending|approved|rejected|deleted|all&limit=50
//   POST   /api/admin/messages/:id/approve
//   POST   /api/admin/messages/:id/unapprove   -> 状态回退到 pending
//   POST   /api/admin/messages/:id/reject
//   POST   /api/admin/messages/:id/delete
//   DELETE /api/admin/messages/:id             -> 同 delete (RESTful 别名)
//   POST   /api/admin/messages/:id/reply       body: { reply }

const { requireAdmin } = require('../middleware/auth');
const db = require('../db');

function mountAdmin(app) {
  // list
  app.get('/api/admin/messages', requireAdmin, (req, res) => {
    const status = String(req.query.status || 'pending');
    const limit = req.query.limit;
    let rows;
    if (status === 'all') {
      rows = db.listAll(limit);
    } else if (db.ALLOWED_STATUS.has(status)) {
      rows = db.listByStatus(status, limit);
    } else {
      return res.status(400).json({ error: 'bad_request', message: 'invalid status' });
    }
    return res.json({ items: rows, count: rows.length, status });
  });

  // single get (便于调试)
  app.get('/api/admin/messages/:id', requireAdmin, (req, res) => {
    const row = db.getById(req.params.id);
    if (!row) return res.status(404).json({ error: 'not_found' });
    return res.json(row);
  });

  function statusHandler(targetStatus) {
    return (req, res) => {
      const r = db.updateStatus(req.params.id, targetStatus, 'admin');
      if (!r.changes) {
        return res.status(404).json({ error: 'not_found', message: 'message not found' });
      }
      return res.json({ ok: true, id: r.row.id, status: r.row.status, reviewed_at: r.row.reviewed_at });
    };
  }

  app.post('/api/admin/messages/:id/approve', requireAdmin, statusHandler('approved'));
  app.post('/api/admin/messages/:id/unapprove', requireAdmin, statusHandler('pending'));
  app.post('/api/admin/messages/:id/reject', requireAdmin, statusHandler('rejected'));
  app.post('/api/admin/messages/:id/delete', requireAdmin, statusHandler('deleted'));
  app.delete('/api/admin/messages/:id', requireAdmin, statusHandler('deleted'));

  // reply
  app.post('/api/admin/messages/:id/reply', requireAdmin, (req, res) => {
    const reply = req.body && typeof req.body.reply === 'string' ? req.body.reply : '';
    if (!reply.trim()) {
      return res.status(400).json({ error: 'bad_request', message: 'reply required' });
    }
    const r = db.updateReply(req.params.id, reply);
    if (!r.changes) {
      return res.status(404).json({ error: 'not_found', message: 'message not found' });
    }
    return res.json({ ok: true, id: r.row.id, admin_reply: r.row.admin_reply });
  });
}

module.exports = { mountAdmin };
