# 鹏哥万事屋 — API 参考

> 适用版本：本仓库 `main` 分支当前实现（Express + JSON 文件存储）。

后端默认监听 `:3001`（可由 `PORT` 覆盖），所有路径前缀均为 `/api`。

公开端点暴露给前端 `frontend/`，后台端点暴露给 `admin/` 后台站。所有响应均为
`application/json; charset=utf-8`。

---

## 鉴权

后台端点（`/api/admin/**`）需要管理员鉴权。两种等价请求头任选其一：

```
Authorization: Bearer <ADMIN_TOKEN>
X-Admin-Token:  <ADMIN_TOKEN>
```

`ADMIN_TOKEN` 通过环境变量配置（见 `.env.example` 与 `docs/DEPLOY.md`）。
未配置时回退到内置默认值 `change-me`，**生产环境务必覆盖**。

鉴权失败返回 `401 { "error": "unauthorized" }`。

---

## 公开端点（前端）

### `GET /api/health`

健康检查，返回当前 JSON 存储路径。

```
200 { "ok": true, "storage": "json", "db_path": "..." }
```

### `GET /api/messages?status=approved`

列出已审核通过（`approved`）的留言，最多 100 条，按时间倒序。
`status` 目前只允许 `approved`，其他值返回 `400 unsupported_status`。

```
200 { "items": [ ... ], "count": N, "status": "approved" }
```

每条 item 字段：
`id, nickname, content, status, created_at, reviewed_at, admin_reply`

### `POST /api/messages`

公开提交留言。

请求体（JSON）：

```json
{ "nickname": "string ≤32", "content": "string ≤1000" }
```

> 兼容字段：`nick` 与 `nickname` 等价（取非空者）。

服务端行为：

- ban 列表中的客户端 IP 直接 `403 ip_banned`（见 IP ban 部分）。
- 同 IP 在 60 秒滑动窗口内最多 3 条；超出 `429 rate_limited`。
- 字段缺失 / 超长返回 `400`。
- 落库时 `status = pending`，等待后台审核（approved 后才会被公开端点返回）。

```
201 { "id", "nickname", "content", "status": "pending", "created_at" }
```

---

## 后台端点（admin 站）

均挂载于 `/api/admin/**`，均需 `ADMIN_TOKEN` 鉴权。

### 留言审核

| 方法 | 路径 | 说明 |
| ---- | ---- | ---- |
| `GET`    | `/api/admin/messages?status=pending\|approved\|rejected\|deleted\|all&limit=50` | 列表，按状态过滤 |
| `GET`    | `/api/admin/messages/:id`           | 单条详情（调试用）           |
| `POST`   | `/api/admin/messages/:id/approve`   | **approve**：置为 `approved` |
| `POST`   | `/api/admin/messages/:id/unapprove` | 回退到 `pending`             |
| `POST`   | `/api/admin/messages/:id/reject`    | **reject**：置为 `rejected`  |
| `POST`   | `/api/admin/messages/:id/delete`    | **delete**：软删，状态置 `deleted` |
| `DELETE` | `/api/admin/messages/:id`           | 同上，RESTful 别名           |
| `POST`   | `/api/admin/messages/:id/reply`     | **reply**：管理员回复，body `{ "reply": "..." }` |

状态变更返回：

```
200 { "ok": true, "id", "status", "reviewed_at" }
```

不存在的 id 返回 `404 not_found`；`reply` 为空返回 `400`。

### IP ban / unban

| 方法 | 路径 | 说明 |
| ---- | ---- | ---- |
| `GET`    | `/api/admin/banned-ips`            | 列出全部 ban 记录            |
| `POST`   | `/api/admin/banned-ips`            | 新增/更新 ban，body `{ "ip", "reason"? }` |
| `DELETE` | `/api/admin/banned-ips/:ip`        | 解除 ban                     |
| `POST`   | `/api/admin/ips/:ip/ban`           | **ban** 动词别名             |
| `POST`   | `/api/admin/ips/:ip/unban`         | **unban** 动词别名           |

IP 归一化规则：`::ffff:x.x.x.x` → `x.x.x.x`；`::1` → `127.0.0.1`；信任
`X-Forwarded-For` 第一个值（`app.set('trust proxy', true)`）。**反向代理务必
覆写 `X-Forwarded-For` 为真实客户端 IP**，否则 ban 会作用在代理本机 IP 上
（见 `docs/DEPLOY.md` 的反代/IP ban 注意）。

---

## 错误约定

所有非 2xx 响应形如：

```json
{ "error": "machine_code", "message": "human readable" }
```

常见 `error` 取值：
`unauthorized` · `bad_request` · `invalid_payload` · `nickname_too_long`
· `content_too_long` · `rate_limited` · `ip_banned` · `not_found`
· `unsupported_status`.
