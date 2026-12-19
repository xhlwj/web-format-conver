import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'

export default defineConfig({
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
})
