import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import UnoCSS from 'unocss/vite';

// GitHub Pages 项目站点地址为 https://<user>.github.io/<repo>/，生产构建需要带上仓库名前缀；
// 若后续绑定自定义域名并部署在根路径，把下方 BASE 改为 '/' 即可。

// const PAGES_BASE = '/';  //使用自定义域名开启此项
const PAGES_BASE = '/web-format-conver/'; //使用自定义域名需要删除此项

export default defineConfig(({ command, isPreview }) => ({
  // 本地 npm run preview 预览的是生产构建产物，同样需要带上 PAGES_BASE
  base: command === 'build' || isPreview ? PAGES_BASE : '/',
  plugins: [vue(), UnoCSS()],
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    // 提前预构建 ffmpeg 的轻量 API 封装，避免首次点击转码时才触发依赖优化与页面刷新；
    // 真正的 core.wasm（约 31 MB）仍由 public/ffmpeg 运行时按需加载。
    include: ['@ffmpeg/ffmpeg'],
    // @jsquash/avif 通过 new URL('./avif_enc.wasm', import.meta.url) 定位 WASM，
    // 必须保持原始目录结构，不能被依赖预构建合并到 .vite/deps。
    exclude: ['@jsquash/avif'],
  },
  build: {
    target: 'es2022',
  },
  test: {
    environment: 'node',
    include: ['src/tests/**/*.spec.ts'],
  },
}));
