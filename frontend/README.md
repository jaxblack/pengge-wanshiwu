# frontend — 鹏哥万事屋（前端）

日式（侘寂）风格的公开个人主页 + 委托留言板前端。零框架，使用 Vite 打包原生 HTML / CSS / JS。

## 页面结构
- `index.html` — 单页入口，按 hero / about / timeline / messages / footer 顺序展开
- `src/style.css` — 设计 token：暖白和纸 (#faf8f3)、墨黑 (#2b2b2b)、朱印红 (#b3261e)；明朝体优先
- `src/main.js` — 留言板逻辑：拉取 approved 列表 + 提交 pending；接口不通时降级为本地 mock 预览

## API 约定
默认与后端 `backend/server.js` 同源部署，调用 `/api` 下相对路径：

| Method | Path           | 说明                                           |
| ------ | -------------- | ---------------------------------------------- |
| GET    | `/api/messages`| 返回 approved 列表（含 `admin_reply` 字段）    |
| POST   | `/api/messages`| 提交委托 `{ nickname, content }`，pending 入库 |

## API 地址配置
按下面三种方式之一接入跨域后端，**不要**把地址硬编码进源码：

1. **构建时**（推荐）— 在 `frontend/.env.local` 写：
   ```
   VITE_API_BASE=https://api.example.com/api
   ```
   `npm run build` 时 Vite 会把它注入到 bundle。

2. **运行时**注入 — 在 `index.html` 的 `<head>` 早期写：
   ```html
   <script>window.__API_BASE__ = "https://api.example.com/api";</script>
   ```
   适合一份构建产物部署到多套环境的场景。

3. **同源**（默认）— 不设置任何变量，前端走相对路径 `/api`，由反向代理 / Nginx 把 `/api` 转发到后端。

详见 `.env.example`。

## 本地开发
```bash
cd frontend
npm install
npm run dev      # 起 dev server，默认 http://localhost:5173
npm run build    # 产物在 dist/
npm run preview  # 预览 build 产物
```

后端未上线时前端会自动降级到内置 mock，方便单独走完一遍 UI。
