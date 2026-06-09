// SQLite layer for 鹏哥万事屋 backend.
// Owns schema for `messages` and `banned_ips`. Exports the live db handle
// plus tiny helpers used by server.js. Admin / IP-ban CRUD lives in
// backend/admin/banRoutes.js + backend/middleware/ipBan.js.

const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'app.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function init() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nickname TEXT NOT NULL,
      content TEXT NOT NULL,
      ip TEXT,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK(status IN ('pending','approved','rejected','deleted')),
      admin_reply TEXT,
      created_at TEXT NOT NULL,
      reviewed_at TEXT,
      reviewed_by TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_messages_status_created
      ON messages(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_messages_ip_created
      ON messages(ip, created_at DESC);

    CREATE TABLE IF NOT EXISTS banned_ips (
      ip TEXT PRIMARY KEY,
      reason TEXT,
      created_at TEXT NOT NULL
    );
  `);
}

init();

const insertMessageStmt = db.prepare(`
  INSERT INTO messages (nickname, content, ip, status, created_at)
  VALUES (@nickname, @content, @ip, @status, @created_at)
`);

const listApprovedStmt = db.prepare(`
  SELECT id, nickname, content, created_at
  FROM messages
  WHERE status = 'approved'
  ORDER BY datetime(created_at) DESC
  LIMIT @limit
`);

const getByIdStmt = db.prepare(`
  SELECT id, nickname, content, ip, status, admin_reply, created_at,
         reviewed_at, reviewed_by
  FROM messages
  WHERE id = ?
`);

const countRecentByIpStmt = db.prepare(`
  SELECT COUNT(*) AS n
  FROM messages
  WHERE ip = ? AND datetime(created_at) >= datetime(?)
`);

function insertMessage({ nickname, content, ip, status = 'pending' }) {
  const created_at = new Date().toISOString();
  const info = insertMessageStmt.run({
    nickname,
    content,
    ip: ip || null,
    status,
    created_at,
  });
  return getByIdStmt.get(info.lastInsertRowid);
}

function listApproved(limit = 100) {
  return listApprovedStmt.all({ limit });
}

function getById(id) {
  return getByIdStmt.get(id);
}

function countRecentByIp(ip, sinceIso) {
  if (!ip) return 0;
  const row = countRecentByIpStmt.get(ip, sinceIso);
  return row ? row.n : 0;
}

module.exports = {
  db,
  DB_PATH,
  insertMessage,
  listApproved,
  getById,
  countRecentByIp,
};
