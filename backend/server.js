// 鹏哥万事屋 — public message board API.
// Endpoints in this file:
//   POST /api/messages            -> create a pending message
//   GET  /api/messages?status=... -> list approved messages
// Admin / ip-ban routes live in backend/admin/banRoutes.js and are NOT
// mounted here on purpose (they belong to another subtask's branch).

require('dotenv').config();
const express = require('express');
const cors = require('cors');

const {
  db,
  insertMessage,
  listApproved,
  countRecentByIp,
} = require('./db');
const { isBanned } = require('./middleware/ipBan');

const PORT = parseInt(process.env.PORT, 10) || 3001;
const RATE_WINDOW_SEC = 60;
const RATE_MAX = 3;
const MAX_NICKNAME = 32;
const MAX_CONTENT = 1000;

const app = express();
// Honor X-Forwarded-For so req.ip reflects the real client behind a proxy.
app.set('trust proxy', true);
app.use(cors());
app.use(express.json({ limit: '64kb' }));

function clientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) {
    return xff.split(',')[0].trim();
  }
  return req.ip || null;
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.get('/api/messages', (req, res) => {
  const status = (req.query.status || 'approved').toString();
  if (status !== 'approved') {
    return res
      .status(400)
      .json({ error: 'unsupported_status', message: 'only status=approved is public' });
  }
  const rows = listApproved(100);
  res.json(rows);
});

app.post('/api/messages', (req, res) => {
  const ip = clientIp(req);

  if (ip && isBanned(db, ip)) {
    return res.status(403).json({ error: 'ip_banned', message: 'your ip is banned' });
  }

  const body = req.body || {};
  const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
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

  // Per-IP rate limit: <= RATE_MAX writes per RATE_WINDOW_SEC seconds.
  if (ip) {
    const sinceIso = new Date(Date.now() - RATE_WINDOW_SEC * 1000).toISOString();
    const recent = countRecentByIp(ip, sinceIso);
    if (recent >= RATE_MAX) {
      return res
        .status(429)
        .json({ error: 'rate_limited', message: `max ${RATE_MAX} messages per ${RATE_WINDOW_SEC}s` });
    }
  }

  const row = insertMessage({ nickname, content, ip, status: 'pending' });
  res.status(201).json({
    id: row.id,
    nickname: row.nickname,
    content: row.content,
    status: row.status,
    created_at: row.created_at,
  });
});

// 404 fallthrough.
app.use((req, res) => {
  res.status(404).json({ error: 'not_found', message: `${req.method} ${req.path}` });
});

// Error fallthrough.
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  // eslint-disable-next-line no-console
  console.error('[server] error:', err);
  res.status(500).json({ error: 'internal_error', message: err.message || 'unknown' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`[server] listening on :${PORT}`);
  });
}

module.exports = app;
