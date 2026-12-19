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

`dist/` 为纯静态文件，可直接部署到 Vercel、GitHub Pages 或任意静态托管；下文给出 GitHub Pages 与 Cloudflare 两种带自动构建的完整部署流程。

> **音频运行时**：`ffmpeg-core.wasm`（约 31 MB）不纳入版本管理。`dev` / `build` 前会自动通过 `scripts/prepare-ffmpeg-assets.mjs` 从 `node_modules` 同步到 `public/ffmpeg/`；也可手动执行 `npm run prepare:ffmpeg`。首次转码时才按需加载，不占用首屏体积。

---

## 部署

两种方式都从 `main` 分支自动构建发布，按需二选一（也可同时保留）。GitHub Pages 配置简单、单文件上限高，`ffmpeg-core.wasm` 可直接随站点发布；Cloudflare 的静态资源单文件上限为 25 MiB，需要把 ffmpeg 核心运行时单独放到 R2。

### 方式一：GitHub Actions + GitHub Pages

仓库已内置工作流 `.github/workflows/deploy.yml`：推送到 `main` 或手动触发后，执行 `npm ci` → `npm run build`（含 `vue-tsc` 类型检查与 ffmpeg 运行时同步）→ 上传 `dist/` 为 Pages artifact → `actions/deploy-pages` 发布。

#### 1. 开启 Pages

仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**（不是 `Deploy from a branch`）。私有仓库需 GitHub Pro / Team 及以上套餐，或把仓库改为 Public，否则看不到该选项。

#### 2. 确认 base 路径

`vite.config.ts` 中的生产构建前缀：

```ts
const PAGES_BASE = '/'
```

| 访问方式 | `PAGES_BASE` |
| --- | --- |
| 自定义域名根路径（当前仓库：`https://formatconver.us.ci`） | `'/'` |
| 默认项目站点 `https://<用户名>.github.io/web-format-conver/` | `'/web-format-conver/'` |

本地 `npm run dev` 开发服务始终挂在 `'/'`，不受该配置影响。

#### 3. （可选）绑定自定义域名

自定义域名通过 `CNAME` 文件声明。使用 Actions 部署时，**`CNAME` 必须随构建产物一起上传**，因此需要放在 `public/CNAME`（构建时会自动复制到 `dist/CNAME`）；只放在仓库根目录的 `CNAME` 仅对旧版 branch 部署生效。随后在 **Settings → Pages → Custom domain** 填写域名，在域名 DNS 处添加指向 GitHub Pages 的记录，并开启 **Enforce HTTPS**。

#### 4. 触发部署

推送任意提交到 `main`，或在 **Actions → Deploy to GitHub Pages → Run workflow** 手动触发：

```bash
git push origin main
```

#### 5. 验证

工作流中 `build` 与 `deploy` 两个 job 均变绿后，在部署记录或 Actions 运行页可以看到站点地址。打开站点，开发者工具 Network 确认 `/assets/*`、`/ffmpeg/ffmpeg-core.wasm` 返回 200，音频转码正常。

#### 常见问题

- **`Get Pages site failed` / `HttpError: Not Found`**：Pages 未开启，或 Source 不是 `GitHub Actions`。按第 1 步开启后，在 Actions 页点 **Re-run all jobs**。给 `configure-pages` 传 `enablement: true` 无法解决：自动的 `GITHUB_TOKEN` 没有仓库管理权限，不能代你创建 Pages 站点。
- **`Node.js 20 is deprecated` 警告**：工作流已升级到支持 Node 24 的版本：`actions/checkout@v7`、`actions/setup-node@v6`（Node 24）、`actions/configure-pages@v6`、`actions/upload-pages-artifact@v5`、`actions/deploy-pages@v5`。
- **页面白屏、资源 404**：`PAGES_BASE` 与实际访问地址不匹配。项目站点访问 `https://<用户名>.github.io/web-format-conver/` 时必须为 `/web-format-conver/`；自定义域名根路径时为 `/`。

### 方式二：Cloudflare Workers + R2

Cloudflare 静态资源单文件上限为 25 MiB，而 `ffmpeg-core.wasm` 约 30.7 MiB，因此把 `ffmpeg-core.js` / `ffmpeg-core.wasm` 放到 R2，其余静态资源与轻量 worker 文件随 Workers 托管。仓库中的 `wrangler.jsonc` 已配置 `assets.directory = ./dist` 与 SPA 回退。

#### 1. 创建 R2 存储桶并上传核心运行时

控制台：**R2 Object Storage → Create bucket**（如 `web-format-conver-assets`）→ **Objects → Upload**，把 `node_modules/@ffmpeg/core/dist/esm/` 下的两个文件上传到 `ffmpeg/` 前缀：

- `ffmpeg/ffmpeg-core.js`
- `ffmpeg/ffmpeg-core.wasm`

或使用命令行：

```powershell
npx wrangler r2 object put web-format-conver-assets/ffmpeg/ffmpeg-core.js   --file node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js   --content-type text/javascript --remote
npx wrangler r2 object put web-format-conver-assets/ffmpeg/ffmpeg-core.wasm --file node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm --content-type application/wasm --remote
```

#### 2. 开启公共访问并配置 CORS

1. 桶的 **Settings → Public access** 开启 **R2.dev subdomain**，得到 `https://pub-xxxxxxxx.r2.dev`（生产环境建议绑定自定义域名）。
2. 同页 **CORS Policy** 添加规则，允许站点实际域名 `GET` / `HEAD`，把 `docs/r2-cors.json` 里的占位域名替换掉：

```json
{
  "rules": [
    {
      "allowed": {
        "origins": ["https://你的站点域名"],
        "methods": ["GET", "HEAD"],
        "headers": ["*"]
      },
      "exposeHeaders": ["Content-Length", "Content-Type"],
      "maxAgeSeconds": 86400
    }
  ]
}
```

或使用命令行：

```powershell
npx wrangler r2 bucket cors set web-format-conver-assets --file docs/r2-cors.json
npx wrangler r2 bucket cors list web-format-conver-assets   # 核对
```

#### 3. 配置核心运行时地址

在 Cloudflare 项目的**构建环境变量**中配置，或本地在项目根目录新建 `.env.production`：

```env
VITE_FFMPEG_CORE_BASE=https://pub-xxxxxxxx.r2.dev/ffmpeg
```

末尾是否带 `/` 均可。构建时 `scripts/prepare-ffmpeg-assets.mjs` 检测到该变量后，只会同步 `worker.js / const.js / errors.js / utils.js` 到 `public/ffmpeg` 并清理旧的 `ffmpeg-core.*`，不再把 30.7 MB 的 wasm 打进 `dist`；浏览器端 `src/services/audioConverter.ts` 从该地址加载 `coreURL` / `wasmURL`，`classWorkerURL` 仍保持同源。未配置该变量时行为与原来一致，全部从同源 `/ffmpeg/` 加载。

> 若同时保留 GitHub Pages 部署，建议用 Cloudflare 构建环境变量而不是提交 `.env.production`，否则 Pages 的构建也会读取它、改为从 R2 加载。

#### 4. 连接仓库并部署

- **Git 集成（推荐）**：Cloudflare Dashboard → **Workers & Pages → Create → Import a repository**，选择本仓库；构建命令填 `npm run build`，部署命令填 `npx wrangler deploy`，输出目录由 `wrangler.jsonc` 的 `./dist` 决定；Node 版本选 20.19+（推荐 22 或 24）。之后每次推送 `main` 自动构建部署。
- **本地 CLI**：`npx wrangler login` 后，在项目根目录执行：

```powershell
npm run build
npx wrangler deploy
```

> 首次在 Cloudflare 构建平台部署时，平台可能会自动探测 Vite 并生成 `wrangler.jsonc`、注入 `wrangler` 等开发依赖；仓库已提交 `wrangler.jsonc` 后，部署会直接按仓库配置托管 `dist/`，仅构建容器内的临时改动不会回写仓库。

#### 5. 验证

构建日志中应出现 `[ffmpeg] 核心运行时将从 https://... 加载`，随后 `npx wrangler deploy` 成功。打开站点做一次音频转码，Network 中 `ffmpeg-core.wasm` 应来自 R2 地址且返回 200。若页面提示“本地音频转码引擎加载失败”，多为 CORS 的 `origins` 未写成站点实际域名，或 `Public access` 未开启。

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