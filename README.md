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

`frontend/` 是一个标准 Vite 静态站，构建产物 `frontend/dist/` 可以直接发到任何静态托管，包括 GitHub Pages。GitHub Pages 不能跑 `backend/`，所以走 Pages 时留言板会落到本地 mock，真实留言需要把前端指向一个独立部署的后端（见上文 API 地址配置）。

最小手动流程：

```bash
cd frontend
npm install
npm run build
# 把 frontend/dist/ 的内容发布到 GitHub Pages（例如通过 gh-pages 分支或 Pages Action）
```

如果仓库使用默认 Pages 路径（`https://<user>.github.io/<repo>/`），构建时建议加 `--base=/<repo>/` 让资源路径正确：

```bash
npm run build -- --base=/pengge-wanshiwu/
```

> 本仓库尚未提交 Pages 部署 workflow；上线时再单独 PR 一个 `.github/workflows/pages.yml` 即可。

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
