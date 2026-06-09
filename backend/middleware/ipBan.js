'use strict';

// IP-ban middleware. 复用 db.js 的 JSON 存储；
// 在公开提交路由前挂载即可。

const db = require('../db');

function normalizeIp(ip) {
  if (!ip) return null;
  const s = String(ip).trim();
  // IPv4-mapped IPv6 -> 纯 IPv4，避免 ban 127.0.0.1 匹配不到 ::ffff:127.0.0.1
  if (s.startsWith('::ffff:')) return s.slice('::ffff:'.length);
  // localhost IPv6 视为 127.0.0.1
  if (s === '::1') return '127.0.0.1';
  return s;
}

function clientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) {
    return normalizeIp(xff.split(',')[0]);
  }
  return normalizeIp(req.ip || req.connection?.remoteAddress || null);
}

function ipBanGuard(req, res, next) {
  const ip = clientIp(req);
  if (ip && db.isBanned(ip)) {
    return res.status(403).json({ error: 'ip_banned', message: 'your ip is banned' });
  }
  // attach for downstream handlers
  req._clientIp = ip;
  return next();
}

module.exports = {
  ipBanGuard,
  clientIp,
  normalizeIp,
  // re-export 一些查询方法，方便老路由保持兼容
  isBanned: (ip) => db.isBanned(normalizeIp(ip)),
  ban: (_unused, ip, reason) => db.banIp(normalizeIp(ip), reason),
  unban: (_unused, ip) => db.unbanIp(normalizeIp(ip)),
};
