# Schema

数据库：SQLite（`backend/data/app.db`，better-sqlite3 直连）。
时间约定：所有时间列存储为 **ISO8601 UTC 字符串**（例如 `2026-06-09T13:45:12.000Z`），由后端 `new Date().toISOString()` 生成。

## messages

公开留言主表。普通用户写入时 `status` 默认 `pending`，需经 admin 审核后才会被 `GET /api/messages?status=approved` 返回。

| 字段          | 类型      | 约束 / 说明 |
| ------------- | --------- | ----------- |
| `id`          | INTEGER   | PRIMARY KEY AUTOINCREMENT |
| `nickname`    | TEXT      | NOT NULL，前端可见昵称（≤32 字符） |
| `content`     | TEXT      | NOT NULL，留言正文（≤1000 字符） |
| `ip`          | TEXT      | 写入时客户端 IP（`x-forwarded-for` 取首段，否则 `req.ip`），用于风控/封禁；不对外返回 |
| `status`      | TEXT      | NOT NULL，DEFAULT `'pending'`，CHECK ∈ {`pending`,`approved`,`rejected`,`deleted`} |
| `admin_reply` | TEXT      | 可空。admin 对该留言的回复正文，预留给后续合并使用 |
| `created_at`  | TEXT      | NOT NULL，ISO8601 UTC，提交时间 |
| `reviewed_at` | TEXT      | 可空，ISO8601 UTC，admin 处理时间 |
| `reviewed_by` | TEXT      | 可空，处理人 admin **用户名占位**（暂未接入鉴权，留待 admin 模块写入） |

索引：

- `idx_messages_status_created`：`(status, created_at DESC)`，加速公开列表查询。
- `idx_messages_ip_created`：`(ip, created_at DESC)`，加速 60s/3 条的 per-IP 频控。

### status 取值

| 值          | 含义 |
| ----------- | ---- |
| `pending`   | 用户刚提交，等待审核（默认值） |
| `approved`  | 审核通过，可公开展示 |
| `rejected`  | 审核驳回，对用户不可见 |
| `deleted`   | 软删除，对用户不可见且不可再审核 |

## banned_ips

IP 封禁名单。命中后，`POST /api/messages` 返回 `403 {error: "ip_banned"}`。表与中间件由 `backend/middleware/ipBan.js` / `backend/admin/banRoutes.js` 维护，本表结构与之兼容。

| 字段         | 类型 | 约束 / 说明 |
| ------------ | ---- | ----------- |
| `ip`         | TEXT | PRIMARY KEY |
| `reason`     | TEXT | 封禁理由，可空 |
| `created_at` | TEXT | NOT NULL，ISO8601 UTC，封禁时间 |

## 公开 API（本分支落地）

| Method | Path                              | 行为 |
| ------ | --------------------------------- | ---- |
| POST   | `/api/messages`                   | body `{nickname, content}`；成功 201 返回 `{id, nickname, content, status:"pending", created_at}`；命中封禁 403；超频 429；参数非法 400 |
| GET    | `/api/messages?status=approved`   | 200 返回 `approved` 留言数组，字段 `{id, nickname, content, created_at}`，按 `created_at` 倒序，limit 100 |
| GET    | `/api/health`                     | 200 `{ok:true}` |
| 其它   | —                                 | 404 `{error:"not_found", message}` |

错误体统一格式：`{ "error": "<code>", "message": "<human-readable>" }`。

## 备注

- `reviewed_by` 仅是 **admin 用户名占位**，等鉴权落地后由 admin 模块写入。
- admin / IP 封禁 API（`/api/admin/banned-ips*` 等）见 `backend/admin/banRoutes.js`，由其它分支负责挂载。
