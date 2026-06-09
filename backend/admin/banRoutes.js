'use strict';

// Admin IP-ban routes（JSON 存储版本）。
// 路由路径保留 /api/admin/banned-ips 系列；同时兼容
// /api/admin/ips/:ip/ban|unban 这种 leader 描述里的 verb 风格。

const { requireAdmin } = require('../middleware/auth');
const db = require('../db');

function mountBanRoutes(app) {
  // list bans
  app.get('/api/admin/banned-ips', requireAdmin, (req, res) => {
    return res.json({ items: db.listBans() });
  });

  // create / upsert ban
  app.post('/api/admin/banned-ips', requireAdmin, (req, res) => {
    const { ip, reason = '' } = req.body || {};
    if (!ip || typeof ip !== 'string') {
      return res.status(400).json({ error: 'ip_required' });
    }
    const row = db.banIp(ip, reason);
    return res.status(201).json(row);
  });

  // delete ban
  app.delete('/api/admin/banned-ips/:ip', requireAdmin, (req, res) => {
    db.unbanIp(req.params.ip);
    return res.status(204).end();
  });

  // verb-style aliases (符合 leader 文案 "ban/unban IP")
  app.post('/api/admin/ips/:ip/ban', requireAdmin, (req, res) => {
    const reason = (req.body && req.body.reason) || '';
    const row = db.banIp(req.params.ip, reason);
    return res.status(201).json(row);
  });
  app.post('/api/admin/ips/:ip/unban', requireAdmin, (req, res) => {
    db.unbanIp(req.params.ip);
    return res.status(204).end();
  });
}

module.exports = { mountBanRoutes };
