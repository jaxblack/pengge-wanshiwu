# Admin Review 后台

挂载方式（在 `backend/server.js` 顶部初始化 `app` 与 `db` 之后）：

```js
require('./admin/routes').mountAdmin(app, { db });
```

鉴权：所有 `/api/admin/*` 路由读取请求头 `X-Admin-Token`，与环境变量 `ADMIN_TOKEN`（默认 `change-me`）比对，不通过返回 401。生产请务必设置 `ADMIN_TOKEN`。

静态前端：`frontend/admin.html`，单文件无构建，顶部输入 token 即可使用 4 个 tab（pending / approved / rejected / deleted）。
