# 鹏哥万事屋

鹏哥万事屋是一个极简个人主页项目，按 `frontend/`、`backend/`、`admin/`、`docs/` 组织代码与文档。

愿景：打造一个日式（侘寂）风格个人主页 + 留言板 + 后台审核的轻量万事屋站点。

- 公开主页 `frontend/index.html`（`/`）—— 适合 GitHub Pages 静态托管
- 后台审核台 `frontend/admin.html`、`admin/`（已 `noindex, nofollow`，不应公开链接）
- 留言 / 审核 API 由 `backend/` 提供（需要后端运行环境，GitHub Pages 仅托管前端静态产物）

## 运行（本地开发）

前端（公开主页）：

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
npm run build    # 产物在 frontend/dist/
npm run preview  # 预览 build 产物
```

后端（留言 / 审核 API）：

```bash
cp .env.example .env       # 按需修改 ADMIN_TOKEN 等
cd backend
npm install
npm start                  # 默认监听 http://localhost:3000
```

后端未上线时前端会自动降级到内置 mock，方便单独走完一遍 UI。前端如何指向跨域后端见 [`frontend/README.md`](frontend/README.md) 与 [`.env.example`](.env.example)。

## 部署到 GitHub Pages（仅前端静态站点）

仓库已带一份 Pages 部署 workflow：[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)，推送到 `main` 时会自动构建 `frontend/`（站点根）+ `admin/`（`/admin/` 子路径），统一打包发布到 Pages。

GitHub Pages 只跑静态产物，不能跑 `backend/`，所以走 Pages 时留言板会落到本地 mock，真实留言需要把前端指向一个独立部署的后端（见上文 API 地址配置）。

### 当前部署状态

- Workflow 已提交到 `main`，最近一次跑的 **build job 通过**（产物正确组装为 `_site/`）。
- **deploy job 当前被阻塞**：仓库目前是 **private**，且仓库 Settings → Pages **尚未启用**，GitHub 因此拒绝接收部署产物。
- 这是仓库配置 / 计费层的问题，**不是 workflow 本身的问题**，workflow 不需要改。

### 启用 Pages（仓库 owner 操作，二选一）

**A. 改为 public（推荐，免费且最简单）**

1. Repo → Settings → General → Danger Zone → Change repository visibility → **Make public**
2. Settings → **Pages** → Source 选 **GitHub Actions**（不要选 "Deploy from a branch"）
3. Actions → "Deploy to GitHub Pages" → 打开最近一次 run → **Re-run all jobs**（或在 Actions 页面手动 `workflow_dispatch` 触发一次）

**B. 保持 private + 升级到支持私库 Pages 的方案**

GitHub Pages 在 private repo 上需要付费方案（GitHub Pro / Team / Enterprise，详见 [官方文档](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages#requirements-for-github-pages-sites)）。

1. 升级仓库所属账户 / 组织到上述任一方案
2. Settings → **Pages** → Source 选 **GitHub Actions**
3. 同样回 Actions 重跑 "Deploy to GitHub Pages" workflow

启用并 deploy job 跑通后，站点会发布在 `https://<owner>.github.io/pengge-wanshiwu/`（`<owner>` 取决于 fork / 账户名）。

### 纯手动构建（不依赖 workflow）

只想出一份本地产物丢到任何静态托管：

```bash
cd frontend
npm install
npm run build
# 把 frontend/dist/ 的内容发布到目标静态托管
```

如果走 GitHub Pages 项目站点路径（`https://<user>.github.io/<repo>/`），构建时建议加 `--base=/<repo>/` 让资源路径正确：

```bash
npm run build -- --base=/pengge-wanshiwu/
```

### 已带的 SEO / 分享元信息

`frontend/index.html` 已包含：

- `<title>` / `meta description` / `meta keywords` / `meta author`
- `viewport` / `theme-color` / `color-scheme` / `robots`
- `link rel="canonical"` 指向 `https://jaxblack.github.io/pengge-wanshiwu/`
- 内嵌 SVG favicon（朱印「印」字）+ apple-touch-icon
- Open Graph (`og:title` / `og:description` / `og:image` / `og:url` / `og:site_name`)
- Twitter card (`summary_large_image`)
- `application/ld+json` 的 `WebSite` 结构化数据

附带：

- `frontend/public/og-cover.svg` —— 1200×630 朱印封面，供 OG / Twitter card 使用
- `frontend/public/robots.txt` —— 允许首页、屏蔽 `/admin*`，并指向 sitemap
- `frontend/public/sitemap.xml` —— 单页 sitemap

部署后请按需把 `og:url` / `canonical` / `og:image` 中的域名替换成你真正的发布域名。

后台页面（`frontend/admin.html`、`admin/index.html`）已经显式声明 `robots: noindex, nofollow`，不会被搜索引擎收录。

## 文档

- [docs/API.md](docs/API.md) — 公开提交 / approved 列表 + 后台 approve/reject/delete/reply/ban/unban API 参考
- [docs/DEPLOY.md](docs/DEPLOY.md) — 本地运行、反向代理、备份、IP ban 注意事项
- [.env.example](.env.example) — 环境变量模板（`PORT`、`ADMIN_TOKEN`、`DATA_DIR`、`DB_PATH`、`CORS_ORIGIN`）
- [docs/SPEC.md](docs/SPEC.md) · [docs/SCHEMA.md](docs/SCHEMA.md) · [docs/REFERENCE.md](docs/REFERENCE.md)
