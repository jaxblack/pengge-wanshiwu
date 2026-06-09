# 鹏哥万事屋 — 部署指南

> 适用版本：本仓库 `main` 分支当前实现。
>
> 三个可独立部署的子项目：
> - `backend/`  — Express + JSON 存储的 HTTP API（默认 `:3001`）
> - `frontend/` — 公开留言板（Vite 静态站）
> - `admin/`   — 后台审核站（Vite 静态站，访问需要 ADMIN_TOKEN）

---

## 1. 环境变量

后端读取的环境变量（详见根目录 `.env.example`）：

| 变量          | 默认值        | 说明                                                           |
| ------------- | ------------- | -------------------------------------------------------------- |
| `PORT`        | `3001`        | backend 监听端口                                               |
| `ADMIN_TOKEN` | `change-me`   | 后台 API 鉴权 token，**生产环境必须覆盖**                      |
| `DATA_DIR`    | `backend/data`| 数据目录约定路径，存储文件 `store.json` 即位于此目录下         |
| `DB_PATH`     | `$DATA_DIR/store.json` | JSON 存储文件实际路径；当前 backend 直接读 `DB_PATH` |
| `CORS_ORIGIN` | `*`           | 允许的跨域来源；当前实现默认全开（同源反代场景无需配置）       |

> 说明：`DATA_DIR` / `CORS_ORIGIN` 为部署侧约定与未来扩展位；当前 backend
> 只显式读取 `PORT` / `ADMIN_TOKEN` / `DB_PATH`，并以 `cors()` 默认全开。
> 生产改造 CORS 白名单时，请在 `backend/server.js` 用 `process.env.CORS_ORIGIN`
> 替换 `app.use(cors())`。

复制模板：

```bash
cp .env.example backend/.env
# 然后编辑 backend/.env，至少修改 ADMIN_TOKEN
```

---

## 2. 本地运行

需要 Node.js ≥ 18。

```bash
# 1) 后端
cd backend
npm install
ADMIN_TOKEN='你的强随机串' npm start      # 监听 :3001

# 2) 公开前端（另开一个终端）
cd frontend
npm install
npm run dev                                # Vite dev server，自动代理 /api/* -> :3001

# 3) 后台站（再开一个终端）
cd admin
npm install
npm run dev                                # 另一个端口，同样代理 /api/* -> :3001
```

冒烟：

```bash
# 后端自检
node backend/scripts/smoke.js

# 手动 ping
curl -s http://localhost:3001/api/health
curl -s -H "Authorization: Bearer $ADMIN_TOKEN" \
     http://localhost:3001/api/admin/messages?status=pending
```

构建产物：

```bash
cd frontend && npm run build   # 输出 dist/
cd ../admin && npm run build   # 输出 dist/
```

---

## 3. 反向代理（生产推荐：同源部署）

推荐把 backend、frontend、admin 放在同一域名下，避免 CORS 与 CSRF 麻烦：

- `/`         → `frontend/dist`
- `/admin/`   → `admin/dist`
- `/api/*`    → `http://127.0.0.1:3001`

### Nginx 示例

```nginx
server {
  listen 80;
  server_name your.domain;

  root /var/www/wanshiwu/frontend/dist;
  index index.html;

  location /admin/ {
    alias /var/www/wanshiwu/admin/dist/;
    try_files $uri $uri/ /admin/index.html;
  }

  location /api/ {
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    # ⚠️ 务必透传真实客户端 IP，否则 IP ban 会作用在代理机本身
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  location / { try_files $uri $uri/ /index.html; }
}
```

backend 已 `app.set('trust proxy', true)`，会信任 `X-Forwarded-For` 的
**第一个**值作为客户端 IP。**不要**让反代覆盖或丢弃 `X-Forwarded-For`。

### Caddy 等价示例

```
your.domain {
  root * /var/www/wanshiwu/frontend/dist
  handle /api/* {
    reverse_proxy 127.0.0.1:3001
  }
  handle /admin/* {
    root * /var/www/wanshiwu/admin/dist
    file_server
    try_files {path} /admin/index.html
  }
  file_server
  try_files {path} /index.html
}
```

---

## 4. 数据持久化与备份

存储是单文件 JSON：默认 `backend/data/store.json`（路径由 `DB_PATH` 控制；
约定目录 `DATA_DIR=backend/data`）。包含全部留言 + ban 列表。

### 备份

```bash
# 最简单：cron 每天打包到外部目录
0 3 * * * tar -czf /backups/wanshiwu-$(date +\%F).tgz /var/www/wanshiwu/backend/data
```

### 恢复

```bash
systemctl stop wanshiwu-backend
tar -xzf /backups/wanshiwu-YYYY-MM-DD.tgz -C /
systemctl start wanshiwu-backend
```

### 升级注意

- 升级 backend 前先备份 `store.json`。
- JSON 结构变更（如新增字段）建议在 `backend/db.js` 做向后兼容读取。
- 不要在 backend 运行时手工编辑 `store.json`；会被下次写入覆盖。
  必须改时：先停服 → 编辑 → 启服。

---

## 5. IP ban 注意事项

后台可对 IP 做 ban / unban（见 `docs/API.md`）。生效要点：

1. **必须有正确的客户端 IP**：未正确配置反代时，所有请求 IP 都会变成代理
   机本身（常见为 `127.0.0.1`），ban 会一刀切误伤所有人；解除时也会一并
   放开。务必按上面 Nginx/Caddy 示例透传 `X-Forwarded-For`。
2. **IP 归一化**：`::ffff:x.x.x.x` 会被规整为 `x.x.x.x`，`::1` 视为
   `127.0.0.1`；可直接 ban 纯 IPv4 字符串。
3. **滑窗限流独立于 ban**：未 ban 的 IP 仍受 60 秒 3 条的限流约束。
4. **CDN / Cloudflare 等场景**：请确认透传到 backend 的 `X-Forwarded-For`
   首值为真实终端 IP，必要时在反代层先用 `CF-Connecting-IP` 等覆写。
5. **ban 是软封禁**：仅在公开 `POST /api/messages` 前置中间件中检查；
   不影响后台 API 与读 approved 列表（按需自行扩展中间件）。

---

## 6. 进程托管

简单方案：systemd unit。

```ini
# /etc/systemd/system/wanshiwu-backend.service
[Unit]
Description=Wanshiwu Backend
After=network.target

[Service]
WorkingDirectory=/var/www/wanshiwu/backend
EnvironmentFile=/var/www/wanshiwu/backend/.env
ExecStart=/usr/bin/node server.js
Restart=on-failure
User=www-data

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now wanshiwu-backend
sudo journalctl -fu wanshiwu-backend
```
