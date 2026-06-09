# 鹏哥万事屋 · 后台前端 (admin/)

> 本目录是后台管理前端，独立于 `frontend/`（公开站）和 `backend/`（API 服务）。
> 本子项目使用 Vite + 原生 HTML/CSS/JS，**0 框架依赖**（与 `frontend/` 保持一致）。

## 功能

- ADMIN_TOKEN 登录 / 退出（token 缓存在浏览器 `localStorage`）
- 按状态切 tab 查看全部留言：待审核 / 已通过 / 已驳回 / 已删除
- 操作按钮：通过 (`approve`) / 驳回 (`unapprove`，等价于后端 `reject`) / 删除 (`delete`) / 回复 (`reply`) / 从某条留言一键封禁来源 IP
- 显示每条留言的：ID、昵称、内容、IP、状态、提交时间、管理员回复
- 已封禁 IP 列表：手动封禁 (`ban`) / 解封 (`unban`)

> ⚠️ 后端 API 没有真正意义上的 `unapprove` 端点。本前端的「驳回 / Unapprove」按钮调用 `POST /api/admin/messages/:id/reject`，把状态置为 `rejected`，是最贴近"撤销通过"语义的实现。

## API base 配置

按以下优先级解析（高 → 低）：

1. **运行期注入** — 在 `index.html` 里加：
   ```html
   <script>window.__ADMIN_API_BASE__ = "https://api.example.com";</script>
   ```
2. **构建期环境变量** — 构建/开发时设置 `VITE_API_BASE`：
   ```bash
   VITE_API_BASE=https://api.example.com npm run build
   ```
3. **同源相对路径** — 不配置时为空字符串 `''`。请求会发到当前页面的同源 `/api/...`，**前提是你部署时用反向代理把 `/api/*` 转给 backend**（与 frontend/ 一致的部署假设）。

dev 服务（`npm run dev`）会把 `/api/*` 代理到 `VITE_DEV_API_TARGET`（默认 `http://localhost:3001`，即本地 backend）。

## ADMIN_TOKEN 配置

- token 在**后端**通过环境变量 `ADMIN_TOKEN` 设置（见 `backend/.env`，默认值 `change-me`）。
- 本前端只在登录页读取用户输入的 token，缓存到 `localStorage` 的 `pengge.admin.token`，每次请求都通过 HTTP header `X-Admin-Token` 发给后端。
- 切勿把 token 写进任何提交到 git 的文件。

## 本地开发

```bash
cd admin
npm install
npm run dev      # http://localhost:5174 —— /api/* 自动代理到 backend (localhost:3001)
```

如果后端不在 `localhost:3001`：

```bash
VITE_DEV_API_TARGET=http://192.168.1.10:3001 npm run dev
```

## 生产构建

```bash
cd admin
npm install
npm run build
# 构建产物 → admin/dist/
```

把 `admin/dist/` 部署到任意静态 Web 服务（Nginx、Cloudflare Pages、S3、GitHub Pages 等）。注意：

- 必须能访问后端 API。要么使用同源反向代理（推荐），要么构建时配 `VITE_API_BASE`，要么在 `index.html` 注入 `window.__ADMIN_API_BASE__`。
- 强烈建议把 admin 部署在**单独域名 / 子路径**上，配合 IP 白名单或 VPN 限流；token 暴露在浏览器即等同于完全访问后台。

## 后端依赖端点

| 端点 | 说明 |
| --- | --- |
| `GET  /api/admin/messages?status={pending,approved,rejected,deleted}&limit=200` | 列出留言 |
| `POST /api/admin/messages/:id/approve` | 通过 |
| `POST /api/admin/messages/:id/reject` | 驳回（前端「撤销通过」按钮即调此） |
| `POST /api/admin/messages/:id/delete` | 删除 |
| `POST /api/admin/messages/:id/reply` body `{ "reply": "..." }` | 管理员回复 |
| `GET  /api/admin/banned-ips` | 已封禁 IP 列表 |
| `POST /api/admin/banned-ips` body `{ "ip": "...", "reason": "..." }` | 封禁 IP |
| `DELETE /api/admin/banned-ips/:ip` | 解封 IP |

所有请求必须带 header：`X-Admin-Token: <ADMIN_TOKEN>`。

## 目录结构

```
admin/
├── index.html
├── package.json
├── vite.config.js
├── README.md
├── .gitignore
└── src/
    ├── api.js     # 薄 API 客户端（fetch + token + 错误归一化）
    └── main.js    # 入口：路由 / 渲染 / 事件绑定
    └── style.css  # 样式
```
