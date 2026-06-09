function ensureBannedIpsTable(db) {
  db.prepare(`
    CREATE TABLE IF NOT EXISTS banned_ips (
      ip TEXT PRIMARY KEY,
      reason TEXT,
      created_at TEXT NOT NULL
    )
  `).run();
}

function getBan(db, ip) {
  ensureBannedIpsTable(db);
  if (!ip) return null;
  return db.prepare('SELECT ip, reason, created_at FROM banned_ips WHERE ip = ?').get(ip) || null;
}

function isBanned(db, ip) {
  return Boolean(getBan(db, ip));
}

function ban(db, ip, reason = '') {
  ensureBannedIpsTable(db);
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO banned_ips (ip, reason, created_at)
    VALUES (?, ?, ?)
    ON CONFLICT(ip) DO UPDATE SET
      reason = excluded.reason,
      created_at = excluded.created_at
  `).run(ip, reason, createdAt);
}

function unban(db, ip) {
  ensureBannedIpsTable(db);
  db.prepare('DELETE FROM banned_ips WHERE ip = ?').run(ip);
}

function ipBan(db) {
  ensureBannedIpsTable(db);

  return function ipBanMiddleware(req, res, next) {
    const record = getBan(db, req.ip);
    if (record) {
      return res.status(403).json({ error: 'ip_banned', reason: record.reason });
    }
    return next();
  };
}

module.exports = {
  ipBan,
  isBanned,
  ban,
  unban,
};
