# backend — 鹏哥万事屋 API

极简 Node + Express 服务。**JSON 文件存储**（无数据库依赖），适合个人留言板体量。

## 启动

```bash
cd backend
npm install
ADMIN_TOKEN=your-secret PORT=3001 npm start
```

数据落地在 `backend/data/store.json`（已在 .gitignore 屏蔽相关持久化文件）。

环境变量：

| 变量          | 默认值              | 说明                              |
| ------------- | ------------------- | --------------------------------- |
| `PORT`        | `3001`              | HTTP 端口                         |
| `ADMIN_TOKEN` | `change-me`         | 后台 Bearer token / X-Admin-Token |
| `DB_PATH`     | `data/store.json`   | JSON 存储文件路径                 |

## 公开端点

| Method | Path                        | 说明                                  |
| ------ | --------------------------- | ------------------------------------- |
| GET    | `/api/health`               | 健康检查 + 存储信息                   |
| GET    | `/api/messages?status=approved` | 列出已审核通过的需求（公开可见）  |
| POST   | `/api/messages`             | 提交需求；ban 的 IP 返回 **403**       |

`POST /api/messages` body：

```json
{ "nickname": "name", "content": "..." }
```

返回 201 + 新行（`status: "pending"`）。同 IP 60 秒内 >3 次返回 429。

## 后台端点（全部需要 admin）

鉴权（任选其一）：

```
Authorization: Bearer <ADMIN_TOKEN>
# 或（兼容旧前端）
X-Admin-Token: <ADMIN_TOKEN>
```

| Method | Path                                       | 说明                              |
| ------ | ------------------------------------------ | --------------------------------- |
| GET    | `/api/admin/messages?status=pending\|approved\|rejected\|deleted\|all` | 列表 |
| GET    | `/api/admin/messages/:id`                  | 单条详情                          |
| POST   | `/api/admin/messages/:id/approve`          | 审核通过                          |
| POST   | `/api/admin/messages/:id/unapprove`        | 回退到 pending                    |
| POST   | `/api/admin/messages/:id/reject`           | 拒绝                              |
| POST   | `/api/admin/messages/:id/delete`           | 软删除（status=deleted）          |
| DELETE | `/api/admin/messages/:id`                  | 同 delete                         |
| POST   | `/api/admin/messages/:id/reply`            | 回复，body `{ "reply": "..." }`   |
| GET    | `/api/admin/banned-ips`                    | 列出 ban 列表                     |
| POST   | `/api/admin/banned-ips`                    | 加 ban，body `{ "ip", "reason" }` |
| DELETE | `/api/admin/banned-ips/:ip`                | 解 ban                            |
| POST   | `/api/admin/ips/:ip/ban`                   | 加 ban（verb 别名）               |
| POST   | `/api/admin/ips/:ip/unban`                 | 解 ban（verb 别名）               |

## 冒烟自检

```bash
cd backend
npm run smoke   # 启服务 → submit / approve / list / ban 全套
```

`scripts/smoke.js` 会自动启停一个临时 server 并把 store.json 隔离到 `/tmp`。
