'use strict';

// Admin 鉴权中间件。
//
// 优先 Bearer token（leader 规范），同时兼容旧的 X-Admin-Token header，
// 这样不会破坏现存的 frontend/admin.html。
//
// 比对 process.env.ADMIN_TOKEN（默认 'change-me'，仅用于本地调试）。

function extractToken(req) {
  // 1) Authorization: Bearer <token>
  const authHeader = req.headers['authorization'] || req.headers['Authorization'];
  if (typeof authHeader === 'string') {
    const m = authHeader.match(/^Bearer\s+(.+)$/i);
    if (m) return m[1].trim();
  }
  // 2) X-Admin-Token: <token>  (legacy / frontend compatibility)
  const legacy = req.headers['x-admin-token'];
  if (typeof legacy === 'string' && legacy.length > 0) return legacy.trim();
  return '';
}

function requireAdmin(req, res, next) {
  const expected = process.env.ADMIN_TOKEN || 'change-me';
  const provided = extractToken(req);
  if (!provided || provided !== expected) {
    return res.status(401).json({
      error: 'unauthorized',
      message: 'invalid admin token (expect Bearer <ADMIN_TOKEN> or X-Admin-Token header)',
    });
  }
  return next();
}

module.exports = { requireAdmin, extractToken };
