import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

// 同一份代码同时部署到两个站点，资源路径前缀按构建环境区分：
// - Cloudflare Pages（https://web-format-conver.pages.dev/，根路径）：默认 '/'，构建环境变量里不需要设置 VITE_BASE_PATH；
// - GitHub Pages 项目站点（https://<user>.github.io/web-format-conver/）：在 .github/workflows/deploy.yml 的构建步骤设置 VITE_BASE_PATH=/web-format-conver/。
// 若后续给某个站点绑定了自定义域名并部署在根路径，该站点不设变量（或设为 '/'）即可。
// 本地 npm run preview 预览的是生产构建产物，同样使用该前缀；npm run dev 开发服务始终为 '/'。

export default defineConfig(({ command, mode, isPreview }) => {
  // loadEnv 会合并 .env 文件与当前进程环境变量，且真实环境变量优先级更高
  const env = loadEnv(mode, '.', 'VITE_');
  const pagesBase = env.VITE_BASE_PATH?.trim() || '/';

  return {
    base: command === 'build' || isPreview ? pagesBase : '/',
    plugins: [vue()],
    server: {
      host: '0.0.0.0',
    },
    worker: {
      format: 'es',
    },
    optimizeDeps: {
      // 提前预构建按需加载 / Worker 内使用的第三方依赖，避免首次点击转换或转码时才触发依赖优化与页面刷新：
      // - @ffmpeg/ffmpeg：音频首次转码时动态加载；本地开发时 core（约 31 MB）从 public/ffmpeg 按需加载，
      //   生产构建则由 .env.production 的 VITE_FFMPEG_CORE_BASE 指向远端 CDN（npmmirror），不随站点产物分发
      // - xlsx / mammoth / pdf-lib / utif / gifenc / heic-to / pdfjs-dist / jszip / file-saver：文档、PDF、图片转换时按需使用
      include: [
        '@ffmpeg/ffmpeg',
        'xlsx',
        'mammoth',
        'pdf-lib',
        'pdfjs-dist',
        'jszip',
        'gifenc',
        'utif',
        'heic-to',
        'file-saver',
      ],
      // @jsquash/avif 通过 new URL('./avif_enc.wasm', import.meta.url) 定位 WASM，
      // 必须保持原始目录结构，不能被依赖预构建合并到 .vite/deps。
      exclude: ['@jsquash/avif'],
    },
    build: {
      target: 'es2022',
    },
    test: {
      include: ['src/tests/**/*.spec.ts'],
    },
  };
});
