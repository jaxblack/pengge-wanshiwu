const { ban, unban } = require('../middleware/ipBan');

function ensureBannedIpsTable(db) {
  db.prepare(`
    CREATE TABLE IF NOT EXISTS banned_ips (
      ip TEXT PRIMARY KEY,
      reason TEXT,
      created_at TEXT NOT NULL
    )
  `).run();
}

function mountBanRoutes(app, { db, requireAdmin }) {
  const adminOnly = requireAdmin;

  app.get('/api/admin/banned-ips', adminOnly, (req, res) => {
    ensureBannedIpsTable(db);
    const rows = db.prepare('SELECT ip, reason, created_at FROM banned_ips ORDER BY created_at DESC').all();
    res.json(rows);
  });

  app.post('/api/admin/banned-ips', adminOnly, (req, res) => {
    const { ip, reason = '' } = req.body || {};
    if (!ip) {
      return res.status(400).json({ error: 'ip_required' });
    }

    ban(db, ip, reason);
    const row = db.prepare('SELECT ip, reason, created_at FROM banned_ips WHERE ip = ?').get(ip);
    return res.status(201).json(row);
  });

  app.delete('/api/admin/banned-ips/:ip', adminOnly, (req, res) => {
    unban(db, req.params.ip);
    res.status(204).end();
  });
}

module.exports = {
  mountBanRoutes,
};
