'use strict';

// 鹏哥万事屋 backend HTTP server.
//
// 公开端点：
//   GET  /api/health
//   GET  /api/messages?status=approved        -> 只返回 approved
//   POST /api/messages   body: { nickname, content }
//        - ban 的 IP 直接 403
//        - 提交后状态为 pending，等待 admin 审核
//
// 后台端点（Bearer ADMIN_TOKEN，或兼容 X-Admin-Token）：
//   /api/admin/messages*    (见 admin/routes.js)
//   /api/admin/banned-ips*  (见 admin/banRoutes.js)
//
// 存储：JSON 文件 backend/data/store.json（见 db.js）。

require('dotenv').config();
const express = require('express');
const cors = require('cors');

const db = require('./db');
const { ipBanGuard, clientIp } = require('./middleware/ipBan');
const { mountAdmin } = require('./admin/routes');
const { mountBanRoutes } = require('./admin/banRoutes');

const PORT = parseInt(process.env.PORT, 10) || 3001;
const RATE_WINDOW_SEC = 60;
const RATE_MAX = 3;
const MAX_NICKNAME = 32;
const MAX_CONTENT = 1000;

function buildApp() {
  const app = express();
  app.set('trust proxy', true);
  app.use(cors());
  app.use(express.json({ limit: '64kb' }));

  // ---- public ----

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, storage: 'json', db_path: db.DB_PATH });
  });

  app.get('/api/messages', (req, res) => {
    const status = String(req.query.status || 'approved');
    if (status !== 'approved') {
      return res
        .status(400)
        .json({ error: 'unsupported_status', message: 'only status=approved is public' });
    }
    const rows = db.listApproved(100);
    return res.json({ items: rows, count: rows.length, status: 'approved' });
  });

  // 公开提交：ban 检查放在第一步
  app.post('/api/messages', ipBanGuard, (req, res) => {
    const ip = req._clientIp || clientIp(req);

    const body = req.body || {};
    // 兼容 leader 文案里的 `nick` 与前端历史用的 `nickname`
    const nickname =
      typeof body.nickname === 'string' && body.nickname.trim()
        ? body.nickname.trim()
        : typeof body.nick === 'string'
          ? body.nick.trim()
          : '';
    const content = typeof body.content === 'string' ? body.content.trim() : '';

    if (!nickname || !content) {
      return res
        .status(400)
        .json({ error: 'invalid_payload', message: 'nickname and content are required' });
    }
    if (nickname.length > MAX_NICKNAME) {
      return res
        .status(400)
        .json({ error: 'nickname_too_long', message: `nickname max ${MAX_NICKNAME} chars` });
    }
    if (content.length > MAX_CONTENT) {
      return res
        .status(400)
        .json({ error: 'content_too_long', message: `content max ${MAX_CONTENT} chars` });
    }

    if (ip) {
      const sinceIso = new Date(Date.now() - RATE_WINDOW_SEC * 1000).toISOString();
      const recent = db.countRecentByIp(ip, sinceIso);
      if (recent >= RATE_MAX) {
        return res
          .status(429)
          .json({ error: 'rate_limited', message: `max ${RATE_MAX} messages per ${RATE_WINDOW_SEC}s` });
      }
    }

    const row = db.insertMessage({ nickname, content, ip, status: 'pending' });
    return res.status(201).json({
      id: row.id,
      nickname: row.nickname,
      content: row.content,
      status: row.status,
      created_at: row.created_at,
    });
  });

  // ---- admin ----
  mountAdmin(app);
  mountBanRoutes(app);

  // 404
  app.use((req, res) => {
    res.status(404).json({ error: 'not_found', message: `${req.method} ${req.path}` });
  });

  // error
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    // eslint-disable-next-line no-console
    console.error('[server] error:', err);
    res.status(500).json({ error: 'internal_error', message: err.message || 'unknown' });
  });

  return app;
}

const app = buildApp();

if (require.main === module) {
  app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`[server] listening on :${PORT} (store=${db.DB_PATH})`);
  });
}

module.exports = app;
module.exports.buildApp = buildApp;
