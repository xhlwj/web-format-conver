# 本地格式转换工具 · Local Convert

> 无服务器、零上传的浏览器端文件格式转换工具。图片、PDF、办公文档与音频全部在本地完成处理。

![界面预览](docs/preview.png)

[![Vue](https://img.shields.io/badge/Vue-3-42b883?logo=vue.js&logoColor=white)](https://vuejs.org)
[![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)](https://vite.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![License](https://img.shields.io/badge/License-MIT-0f8a6c)](#)

在线体验：[https://xhlwj.github.io/web-format-conver/](https://xhlwj.github.io/web-format-conver/)

---

## 功能总览

| 模块         | 能力                                                                                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **图片转换** | 10 种输入格式 `JPG / PNG / WebP / AVIF / HEIC / GIF / BMP / TIFF / SVG / ICO`，8 种输出格式互转；独立压缩功能，保留原格式，支持无损 / 有损与 0–100 质量调节 |
| **PDF 工具** | 图片转 PDF、PDF 转图片（PNG / JPG / WebP，1×–3×）、PDF 合并、PDF 拆分（每 N 页 / 逐页 / 自定义范围）                                                        |
| **办公文档** | 表格互转：`XLSX / XLS / CSV / JSON → XLSX / CSV / JSON`；Word 转文本：`DOCX / 旧版 DOC → HTML / TXT / Markdown`                                             |
| **音频转换** | 10 种输入格式；输出 `MP3 / WAV / OGG / AAC (.m4a)`，标准 / 高品质 / 极高码率切换                                                                            |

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

`dist/` 为纯静态文件，可直接部署到 Vercel、GitHub Pages、Cloudflare Pages 或任意静态托管；下文给出 GitHub Pages 与 Cloudflare Pages 同时部署的完整说明（同一份代码、同一个 `main` 分支，可同时启用）。

> **音频运行时**：`ffmpeg-core.wasm`（约 31 MB）不纳入版本管理。`dev` / `build` 前会自动通过 `scripts/prepare-ffmpeg-assets.mjs` 从 `node_modules` 同步到 `public/ffmpeg/`；也可手动执行 `npm run prepare:ffmpeg`。首次转码时才按需加载，不占用首屏体积。

---

## 部署

推送到 `main` 分支后会同时触发 GitHub Actions（发布到 GitHub Pages）和 Cloudflare Pages 的 Git 集成构建。两个站点的访问路径前缀不同，通过构建环境变量 `VITE_BASE_PATH` 区分：

| 站点 | 访问地址 | `VITE_BASE_PATH` | 在哪里设置 |
| --- | --- | --- | --- |
| Cloudflare Pages | `https://web-format-conver.pages.dev/`（根路径） | 不设置（默认 `/`） | 无需设置；也可在 Cloudflare 项目环境变量里显式写 `/` |
| GitHub Pages | `https://<用户名>.github.io/web-format-conver/`（子路径） | `/web-format-conver/` | `.github/workflows/deploy.yml` 的 `Build` 步骤 `env` |
| 任一站点绑定了自定义域名根路径 | `https://你的域名/` | 不设置或 `/` | 若该站点是 GitHub Pages，把工作流里的 `VITE_BASE_PATH` 改为 `/` 或删掉该 env |

本地 `npm run dev` 始终挂在 `/`；`npm run preview` 使用当前 `VITE_BASE_PATH`（默认 `http://localhost:4173/`，设置为 `/web-format-conver/` 后为 `http://localhost:4173/web-format-conver/`）。

> **关于 ffmpeg 核心运行时（约 31 MB）**：仓库的 `.env.production` 已将 `VITE_FFMPEG_CORE_BASE` 指向 npmmirror CDN（版本与 `@ffmpeg/core@0.12.10` 一致），构建时只把 `worker.js / const.js / errors.js / utils.js` 四个轻量文件放进 `dist/ffmpeg`，不再把 `ffmpeg-core.js` / `ffmpeg-core.wasm` 打进 `dist`，两个站点共用同一个 CDN 地址。原因：GitHub Pages 在大陆网络下下载大文件极慢（实测约 20 KB/s，32 MB 需要约 25–30 分钟），音频转码会长时间卡在“正在转码音频…”；npmmirror CDN 实测约 2 MB/s，首次加载约 6–15 秒；同时 30.7 MiB 的 wasm 也超过 Cloudflare Pages 单文件 25 MiB 的上限。如需更换 CDN 地址，修改 `.env.production` 中的 `VITE_FFMPEG_CORE_BASE` 即可；**不要在部署平台的环境变量里把它设为空值**，空字符串会覆盖 `.env.production`，导致大文件被重新打包进 `dist`。

### GitHub Actions + GitHub Pages

仓库已内置工作流 `.github/workflows/deploy.yml`：推送到 `main` 或手动触发后，执行 `npm ci` → `npm run build`（含 `vue-tsc` 类型检查与 ffmpeg 运行时同步）→ 上传 `dist/` 为 Pages artifact → `actions/deploy-pages` 发布。

#### 1. 开启 Pages

仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**（不是 `Deploy from a branch`）。私有仓库需 GitHub Pro / Team 及以上套餐，或把仓库改为 Public，否则看不到该选项。

#### 2. 确认 base 路径

`vite.config.ts` 通过 `VITE_BASE_PATH` 环境变量决定生产构建前缀，未设置时默认为 `/`：

```ts
const env = loadEnv(mode, '.', 'VITE_');
const pagesBase = env.VITE_BASE_PATH?.trim() || '/';
```

GitHub Pages 默认项目站点 `https://<用户名>.github.io/web-format-conver/` 必须在构建时设置 `VITE_BASE_PATH=/web-format-conver/`，工作流 `.github/workflows/deploy.yml` 的 `Build` 步骤已配置：

```yaml
      - name: Build
        env:
          # GitHub Pages 为项目子路径站点（https://<user>.github.io/web-format-conver/）
          VITE_BASE_PATH: /web-format-conver/
        run: npm run build
```

若 GitHub Pages 改为自定义域名根路径，把该值改为 `/` 或删除该 `env` 即可。

#### 3. （可选）绑定自定义域名

自定义域名通过 `CNAME` 文件声明。使用 Actions 部署时，**`CNAME` 必须随构建产物一起上传**，因此需要放在 `public/CNAME`（构建时会自动复制到 `dist/CNAME`）；只放在仓库根目录的 `CNAME` 仅对旧版 branch 部署生效。随后在 **Settings → Pages → Custom domain** 填写域名，在域名 DNS 处添加指向 GitHub Pages 的记录，并开启 **Enforce HTTPS**。

#### 4. 触发部署

推送任意提交到 `main`，或在 **Actions → Deploy to GitHub Pages → Run workflow** 手动触发：

```bash
git push origin main
```

#### 5. 验证

工作流中 `build` 与 `deploy` 两个 job 均变绿后，在部署记录或 Actions 运行页可以看到站点地址。打开站点，开发者工具 Network 确认 `/web-format-conver/assets/*`、`/web-format-conver/ffmpeg/worker.js` 返回 200；首次音频转码时 `ffmpeg-core.js` / `ffmpeg-core.wasm` 从 `.env.production` 配置的 CDN（默认 npmmirror）返回 200，转码正常。

#### 常见问题

- **`Get Pages site failed` / `HttpError: Not Found`**：Pages 未开启，或 Source 不是 `GitHub Actions`。按第 1 步开启后，在 Actions 页点 **Re-run all jobs**。给 `configure-pages` 传 `enablement: true` 无法解决：自动的 `GITHUB_TOKEN` 没有仓库管理权限，不能代你创建 Pages 站点。
- **`Node.js 20 is deprecated` 警告**：工作流已升级到支持 Node 24 的版本：`actions/checkout@v7`、`actions/setup-node@v6`（Node 24）、`actions/configure-pages@v6`、`actions/upload-pages-artifact@v5`、`actions/deploy-pages@v5`。
- **页面白屏、资源 404**：构建前缀与实际访问地址不匹配。项目站点访问 `https://<用户名>.github.io/web-format-conver/` 时必须设置 `VITE_BASE_PATH=/web-format-conver/`；自定义域名根路径或 Cloudflare Pages 的 `*.pages.dev` 地址应为 `/`（不设置或设为 `/`）。
- **音频转换一直卡在“正在转码音频…”（进度 4% 左右）**：引擎 `ffmpeg-core.wasm`（30.7 MB）来自同源静态托管时，大陆网络下载极慢导致长时间处于加载引擎阶段。确认 `.env.production` 中已配置 `VITE_FFMPEG_CORE_BASE`（仓库默认已指向 npmmirror CDN），且部署平台没有用空值覆盖它；重新推送触发构建后再试。
- **本地 `npm run preview` 打不开页面 / 资源 404**：访问地址需带当前 `VITE_BASE_PATH` 前缀，默认是 `http://localhost:4173/`，设置为 `/web-format-conver/` 时是 `http://localhost:4173/web-format-conver/`。

### Cloudflare Pages（与 GitHub Pages 同时部署）

Cloudflare Pages 的 Git 集成与上述 GitHub Actions 互不影响，推送到 `main` 时两边各自构建、各自发布。Cloudflare Pages 的默认域名 `https://web-format-conver.pages.dev/` 是根路径，**不需要设置 `VITE_BASE_PATH`**（默认即 `/`）。

#### 1. 创建 Pages 项目

Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**，授权后选择仓库与本项目的 `main` 分支。

| 配置项 | 值 |
| --- | --- |
| Framework preset | `Vue`（或 `None`） |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | 留空 |

#### 2. 环境变量

在 **Settings → Variables and Secrets**（Production 与 Preview 两个环境都加）：

| 变量名 | 值 | 说明 |
| --- | --- | --- |
| `NODE_VERSION` | `22` 或 `24` | 项目要求 Node ≥ 20.19（`vite` 6 要求），不设置可能因旧版 Node 构建失败 |

无需配置 `VITE_FFMPEG_CORE_BASE`（沿用 `.env.production` 中的 npmmirror CDN）。若为了明确而添加，必须填写完整 CDN 地址，**不能留空**。也无需添加 `wrangler.jsonc`，本项目按纯静态站点托管，`dist/` 中单个文件最大约 3.4 MB，远低于 25 MiB 上限。

#### 3. 触发与验证

保存后首次自动部署；之后每次推送 `main` 自动重新构建，其他分支生成预览地址。打开 `https://web-format-conver.pages.dev/`，在 Network 中确认：

- `/assets/*`、`/ffmpeg/worker.js` 返回 200（根路径，没有 `/web-format-conver/` 前缀）；
- 构建日志出现 `[ffmpeg] 核心运行时将从 https://cdn.npmmirror.com/... 加载`；
- 首次音频转码时 `ffmpeg-core.js` / `ffmpeg-core.wasm` 从 npmmirror 返回 200。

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

| 输出           | 编码                   | 码率 / 质量档位               |
| -------------- | ---------------------- | ----------------------------- |
| `MP3`          | `libmp3lame`           | 128 / 192 / 320 kbps 固定码率 |
| `WAV`          | `pcm_s16le`            | 无损，无码率档位              |
| `OGG`          | `libvorbis` VBR        | 标准 q4 / 高品质 q6 / 极高 q8 |
| `AAC` → `.m4a` | 原生 `aac` + faststart | 128 / 192 / 320 kbps          |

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
- 文件不上传；首次音频转码会按需下载公开的 `ffmpeg-core.js` / `ffmpeg-core.wasm` 转码引擎（约 31 MB）：默认从 `.env.production` 配置的 `VITE_FFMPEG_CORE_BASE`（当前为 npmmirror CDN 镜像）加载，未配置时从当前站点同源加载，不会上传任何用户文件。
- 各模块的格式限制与降级策略见上方「模块说明」。
