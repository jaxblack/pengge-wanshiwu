// 鹏哥万事屋 — frontend 前端 Vite 配置
//
// base（部署子路径）配置：
//   - 默认 '/pengge-wanshiwu/' —— 适配 GitHub Pages 项目站点
//     (https://<user>.github.io/pengge-wanshiwu/)。
//   - 构建到自定义域名 / 根路径时，设置 VITE_BASE=/ 覆盖。
//     例：VITE_BASE=/ npm run build
//
// API base 配置（与 src/main.js 约定一致）：
//   - 生产构建：默认相对路径 '/api'（部署时由反向代理把 /api 转给 backend）；
//     纯静态（GitHub Pages，无后端）场景下前端会自动降级到内置 mock 预览。
//     如需绝对地址，构建前设置 VITE_API_BASE=https://api.example.com/api。
//   - dev 服务：将 /api/* 代理到 VITE_DEV_API_TARGET（默认 http://localhost:3001）。
//
// 与 admin/ 保持同样的 Vite 风格，0 框架依赖。

import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const devApiTarget = env.VITE_DEV_API_TARGET || 'http://localhost:3001';
  // 允许通过 VITE_BASE 覆盖；默认走 GitHub Pages 项目站点子路径。
  const base = env.VITE_BASE || '/pengge-wanshiwu/';

  return {
    root: '.',
    base,
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      sourcemap: false,
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: devApiTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
