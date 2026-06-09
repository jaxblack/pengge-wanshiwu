// 鹏哥万事屋 — admin 前端 Vite 配置
//
// API base 配置：
//   - 生产构建：默认相对路径 ''（部署时由反向代理把 /api 转给 backend）
//     如需绝对地址，构建前设置 VITE_API_BASE=https://api.example.com
//   - dev 服务：将 /api/* 代理到 VITE_DEV_API_TARGET（默认 http://localhost:3001）
//
// 与 frontend/ 保持同样的 Vite 风格，0 框架依赖。

import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const devApiTarget = env.VITE_DEV_API_TARGET || 'http://localhost:3001';

  return {
    root: '.',
    base: './',
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      sourcemap: false,
    },
    server: {
      port: 5174,
      proxy: {
        '/api': {
          target: devApiTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
