# backend/middleware

- `auth.js` — `requireAdmin`：接受 `Authorization: Bearer <ADMIN_TOKEN>`，
  同时兼容旧的 `X-Admin-Token` header。
- `ipBan.js` — `ipBanGuard`：在公开提交路由前挂载，被 ban 的 IP 返回 403。
