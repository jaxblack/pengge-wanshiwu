'use strict';

/**
 * requireAdmin middleware
 *
 * 比对请求头 X-Admin-Token 与 process.env.ADMIN_TOKEN（默认 'change-me'）。
 * 不匹配则返回 401 { error: 'unauthorized', message: 'invalid admin token' }。
 */
function requireAdmin(req, res, next) {
  const expected = process.env.ADMIN_TOKEN || 'change-me';
  const provided = req.headers['x-admin-token'] || req.get?.('X-Admin-Token') || '';
  if (typeof provided !== 'string' || provided !== expected) {
    return res.status(401).json({
      error: 'unauthorized',
      message: 'invalid admin token',
    });
  }
  return next();
}

module.exports = { requireAdmin };
