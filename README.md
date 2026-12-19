# 本地格式转换工具 · Local Convert

> 无服务器、零上传的浏览器端文件格式转换工具。图片、PDF、办公文档与音频全部在本地完成处理。

![界面预览](docs/preview.png)

[![Vue](https://img.shields.io/badge/Vue-3-42b883?logo=vue.js&logoColor=white)](https://vuejs.org)
[![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)](https://vite.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![License](https://img.shields.io/badge/License-MIT-0f8a6c)](#)

GitHub：[xhlwj/web-format-conver](https://github.com/xhlwj/web-format-conver)

---

## 功能总览

| 模块 | 能力 |
| --- | --- |
| **图片转换** | 10 种输入格式 `JPG / PNG / WebP / AVIF / HEIC / GIF / BMP / TIFF / SVG / ICO`，8 种输出格式互转；独立压缩功能，保留原格式，支持无损 / 有损与 0–100 质量调节 |
| **PDF 工具** | 图片转 PDF、PDF 转图片（PNG / JPG / WebP，1×–3×）、PDF 合并、PDF 拆分（每 N 页 / 逐页 / 自定义范围） |
| **办公文档** | 表格互转：`XLSX / XLS / CSV / JSON → XLSX / CSV / JSON`；Word 转文本：`DOCX / 旧版 DOC → HTML / TXT / Markdown` |
| **音频转换** | 10 种输入格式；输出 `MP3 / WAV / OGG / AAC (.m4a)`，标准 / 高品质 / 极高码率切换 |

**通用能力**：点击与全局拖拽批量导入 · 串行队列与实时进度 · 失败重试与单项移除 · 结果预览与体积对比 · 单文件下载与 ZIP 打包 · 浅色 / 深色主题 · 玻璃拟态视觉与移动端适配 · 大文件内存提示。

---

## 技术栈

`Vue 3` · `Vite` · `TypeScript` · `Pinia` · `Naive UI` · `UnoCSS` · `Iconify` · `JSZip` · `FileSaver` · `@jsquash/avif` · `gifenc` · `utif` · `heic-to` · `pdf-lib` · `pdfjs-dist` · `xlsx` · `mammoth` · `ffmpeg.wasm`

---

## 快速开始

环境要求：Node.js 20.19+，推荐最新版 Chrome / Edge / Firefox。

```bash
npm install
npm run dev        # 开发服务 http://localhost:5173
npm run build      # 类型检查 + 生产构建（输出 dist/）
npm test           # 单元测试
npm run preview    # 预览生产构建
```

`dist/` 为纯静态文件，可直接部署到 Vercel、GitHub Pages 或任意静态托管。

> **音频运行时**：`ffmpeg-core.wasm`（约 31 MB）不纳入版本管理。`dev` / `build` 前会自动通过 `scripts/prepare-ffmpeg-assets.mjs` 从 `node_modules` 同步到 `public/ffmpeg/`；也可手动执行 `npm run prepare:ffmpeg`。首次转码时才按需加载，不占用首屏体积。

### 部署到 Cloudflare Workers + R2

Cloudflare 静态资源单文件上限为 25 MiB，`ffmpeg-core.wasm`（约 30.7 MiB）无法随站点一起上传，因此核心运行时单独放在 R2：

1. 新建 R2 存储桶（如 `web-format-conver-assets`），上传 `ffmpeg-core.js` 与 `ffmpeg-core.wasm` 到前缀 `ffmpeg/` 下（来源：`node_modules/@ffmpeg/core/dist/esm/`）。
2. 在桶的 Settings 中开启 Public access（`pub-xxxx.r2.dev` 子域或自定义域名），并配置 CORS，允许站点域名 `GET` / `HEAD`（模板见 `docs/r2-cors.json`）。
3. 在 `.env.production` 中写入 `VITE_FFMPEG_CORE_BASE=https://<你的 R2 公共地址>/ffmpeg`（或在 Cloudflare 构建环境变量中配置同名变量）。
4. 推送代码后由 `wrangler.jsonc` 托管 `dist/`；构建时 `prepare-ffmpeg-assets.mjs` 检测到该变量后不再把 `ffmpeg-core.*` 打进 `dist/`，只保留同源的轻量 worker 文件。

未配置 `VITE_FFMPEG_CORE_BASE` 时，`dev` / `build` 行为与之前一致，全部从同源 `/ffmpeg/` 加载。

---

## 模块说明

### 图片

- **格式转换**：独立功能，不提供质量参数，统一高质量输出并保持原始尺寸，不放大图片。
- **图片压缩**：保留原图格式，压缩与转换分开。
  - 无损：PNG / BMP / TIFF 无损保存像素；JPG 直接清理 EXIF 等元数据；ICO 无损重封装（超过 256×256 时缩小并提示）；WebP / AVIF / 静态 GIF 为高质量重编码并给出提示；SVG / HEIC 不支持压缩。
  - 有损：通过质量参数控制 JPG / WebP / AVIF 等输出体积；PNG / BMP / TIFF / ICO 的质量滑块不改变输出。
- 透明图片转 JPG / GIF / BMP 时透明区域填充为白色；GIF 输出静态首帧（最多 256 色）。
- TIFF 输出未压缩 RGBA，体积较大，不提供页面内预览但可下载；ICO 最大 256×256；SVG 最大边 4096；AVIF / HEIC 编解码依赖按需加载的 WASM。

### PDF

- 全程本地处理：`pdf-lib` 负责生成、合并、拆分与页面读取，`pdfjs-dist` 负责渲染页面为 Canvas。
- **图片转 PDF**：按顺序每图一页，支持 A4 自动横竖版 / 原始尺寸与四档页边距；透明区域填白；支持图片模块全部 10 种输入格式。
- **PDF 转图片**：单页直接输出，多页自动打包 ZIP；单张 Canvas 超过约 3600 万像素或最长边超过 10000 像素时自动降低倍率保护内存。
- **PDF 合并**：保留原始页面尺寸、旋转与矢量内容，不做额外压缩。
- **PDF 拆分**：范围为空、格式错误、起止颠倒、越界或重叠均给出中文提示。
- 不支持扫描版 PDF 的 OCR 与 PDF 高质量转 Word；加密 PDF 会提示先解除密码保护。

### 办公文档

- **表格互转**：默认转换第一个工作表，多工作表会在任务备注提示；旧版 `.xls` 转 XLSX 输出到 `Sheet1`。
  - CSV 输出带 UTF-8 BOM，输入保留 `00123` 等前导 0 的原始文本。
  - JSON 支持对象数组、二维数组、单对象与原始值数组；嵌套结构序列化为字符串；表格转 JSON 自动以首行为表头并补全空 / 重复表头。
- **Word 转文本**：支持 `.docx` 与旧版 `.doc`。
  - HTML：输出带基础排版样式的独立网页；TXT：纯文本正文。
  - Markdown：DOCX 转换标题、段落、强调、链接、列表与 GFM 表格；旧版 DOC 按行转段落并转义 Markdown 语法。
  - 旧版 `.doc` 仅提取正文文本（含域结果与表格行分隔），不还原复杂排版；不支持 Word 95 更早版本与加密文档。
- 输入与目标格式相同、空文件、损坏内容、空文档均有中文提示；无法稳定实现 Word / PPT 互转与复杂排版还原。

### 音频

- 基于 `ffmpeg.wasm` 独立 Worker 转码，输出格式与编码：

| 输出 | 编码 | 码率 / 质量档位 |
| --- | --- | --- |
| `MP3` | `libmp3lame` | 128 / 192 / 320 kbps 固定码率 |
| `WAV` | `pcm_s16le` | 无损，无码率档位 |
| `OGG` | `libvorbis` VBR | 标准 q4 / 高品质 q6 / 极高 q8 |
| `AAC` → `.m4a` | 原生 `aac` + faststart | 128 / 192 / 320 kbps |

- 输入支持：`MP3 / WAV / OGG / AAC / M4A / FLAC / OPUS / WMA / AIFF / AMR`（扩展名优先于 MIME 判断）。
- 保留原始采样率与声道，移除源文件元数据，仅转码第一条音轨。
- 不支持视频、加密音频、DRM 音频及裁剪 / 混音 / 变速等编辑能力；空文件、损坏文件、无音轨、内存不足均有中文提示。

---

## 项目结构

```text
src/
├── components/        # 页面外壳、四个模块工作区 / 设置面板、 UploadZone / GlassSegmented / TaskList 等公共组件
├── composables/       # useTheme 等组合式逻辑
├── styles/            # 样式与业务解耦：全局 tokens / glass / transitions + components 独立 CSS
├── services/          # Worker 调用封装与 ffmpeg.wasm 音频转码服务
├── stores/            # Pinia：图片 / PDF / 办公文档 / 音频四条独立任务队列
├── types/             # 任务、选项、Worker 消息与工作区公共类型
├── utils/             # 格式元信息、文件校验、PDF / 表格 / DOC 解析、HTML 转 Markdown、下载
├── workers/           # image / pdf / officeTable / docx 四个 Web Worker
├── tests/             # 单元测试
├── App.vue
└── style.css          # 全局样式入口
scripts/
└── prepare-ffmpeg-assets.mjs
```

---

## 隐私与限制

- **无后端、无上传**：所有处理在当前页面内存中完成，刷新或关闭页面后任务与结果清空，请及时下载。
- 大文件内存占用高，浏览器卡顿时请减少批量数量；处理期间请勿刷新页面。
- 文件不上传，但首次音频转码会从当前站点加载本地 `ffmpeg-core.wasm`，不请求第三方 CDN。
- 各模块的格式限制与降级策略见上方「模块说明」。