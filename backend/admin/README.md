# backend/admin

- `routes.js`   — `/api/admin/messages` 系列：list / approve / unapprove / reject / delete / reply。
- `banRoutes.js` — `/api/admin/banned-ips` 系列 + `/api/admin/ips/:ip/(un)ban` 别名。

所有 admin 路由都强制 `requireAdmin`（Bearer 优先，X-Admin-Token 兼容）。
