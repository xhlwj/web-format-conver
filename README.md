<h1 align="center"> 本地格式转换工具</h1>

> 无服务器、零上传的浏览器端文件格式转换工具。图片、PDF、办公文档与音频全部在本地完成处理，文件不会离开你的设备。

![界面预览](docs/preview.png)

[![Vue](https://img.shields.io/badge/Vue-3-42b883?logo=vue.js&logoColor=white)](https://vuejs.org)
[![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)](https://vite.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)

**在线体验**

- 主站：<https://formatconver.us.ci>
- 备用地址：<https://xhlwj.github.io/web-format-conver/>

---

## 目录

- [功能总览](#功能总览)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [环境变量](#环境变量)
- [部署](#部署)
- [模块说明](#模块说明)
- [项目结构](#项目结构)
- [隐私与限制](#隐私与限制)
- [常见问题](#常见问题)

---

## 功能总览

| 模块         | 能力                                                                                                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **图片转换** | 支持 10 种输入格式：`JPG / PNG / WebP / AVIF / HEIC / GIF / BMP / TIFF / SVG / ICO`，可在 8 种输出格式间互转；另提供独立的图片压缩功能，保留原格式，支持无损 / 有损以及 0–100 质量调节 |
| **PDF 工具** | 图片转 PDF；PDF 转图片（PNG / JPG / WebP，支持 1×–3× 倍率）；PDF 合并；PDF 拆分（每 N 页 / 逐页 / 自定义范围）。上传区自动识别图片 / PDF 并切换到对应功能                                                                         |
| **办公文档** | 表格互转：`XLSX / XLS / CSV / JSON → XLSX / CSV / JSON`；Word 转文本：`DOCX / 旧版 DOC → HTML / TXT / Markdown`。上传区自动识别表格 / Word 文档并切换到对应功能                                        |
| **音频转换** | 支持 10 种输入格式；输出 `MP3 / WAV / OGG / AAC (.m4a)`，可在标准 / 高品质 / 极高码率之间切换                                                                                          |

**通用能力**

- **任务处理**：点击或全局拖拽批量导入 · 自动跳过任务列表中已存在的重复文件并提示 · 串行队列与实时进度（百分比）· 转换前预估输出体积（转换完成后展示实际结果与体积对比）· 失败重试 · 单项移除 · 清空列表无需二次确认 · 任务列表收起 / 展开 · 批次任务（图片转 PDF / PDF 合并）内的每个文件直接按普通任务行并排展示 · 结果预览与体积对比
- **结果导出**：单文件下载 · 多文件 ZIP 打包
- **界面体验**：浅色 / 深色主题 · 玻璃拟态视觉 · 移动端适配 · 大文件内存提示

---

## 技术栈

| 分类       | 技术                                                                          |
| ---------- | ----------------------------------------------------------------------------- |
| 核心框架   | `Vue 3` · `Vite` · `TypeScript` · `Pinia` · `Naive UI` · `Iconify`            |
| 图片处理   | `@jsquash/avif` · `gifenc` · `utif` · `heic-to`                               |
| 文档处理   | `pdf-lib` · `pdfjs-dist` · `xlsx` · `mammoth`                                 |
| 音频与其他 | `ffmpeg.wasm` · `JSZip` · `FileSaver`                                         |

---

## 快速开始

**环境要求**：Node.js 20.19+；推荐使用最新版 Chrome / Edge / Firefox。

| 命令                     | 说明                                                   |
| ------------------------ | ------------------------------------------------------ |
| `npm install`            | 安装依赖                                               |
| `npm run dev`            | 启动开发服务（<http://localhost:5173>）                |
| `npm run build`          | 类型检查（`vue-tsc`）+ 生产构建，输出到 `dist/`        |
| `npm run preview`        | 预览生产构建（默认 <http://localhost:4173/>）          |
| `npm test`               | 运行单元测试（Vitest）                                 |
| `npm run prepare:ffmpeg` | 手动同步 ffmpeg 运行时（`dev` / `build` 前会自动执行） |

`dist/` 是纯静态文件，可直接部署到 GitHub Pages、Cloudflare Pages、Vercel 或任意静态托管服务。下文给出 **GitHub Pages 与 Cloudflare Pages 同时部署**的完整说明：同一份代码、同一个 `main` 分支，两个站点可以同时启用。

> **关于音频运行时**
>
> `ffmpeg-core.wasm`（约 31 MB）不纳入版本管理。每次 `dev` / `build` 前会自动执行 `scripts/prepare-ffmpeg-assets.mjs`：
>
> - **配置了 `VITE_FFMPEG_CORE_BASE`**（生产环境默认如此）：只把 `worker.js / const.js / errors.js / utils.js` 四个轻量文件同步到 `public/ffmpeg/`，核心文件 `ffmpeg-core.js` / `ffmpeg-core.wasm` 改由远端 CDN 加载，不进入 `dist/`；
> - **未配置该变量**（本地开发默认如此）：四个轻量文件与两个核心文件都会同步到 `public/ffmpeg/`，从本地加载。
>
> 无论哪种方式，音频引擎都在首次转码时按需加载，不占用首屏体积。

---

## 环境变量

| 变量名                  | 作用                                                                                 | 默认 / 仓库当前配置                                                          | 设置位置                          |
| ----------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | --------------------------------- |
| `VITE_BASE_PATH`        | 生产构建（含 `npm run preview`）的资源路径前缀；`npm run dev` 始终使用 `/`           | 未设置时为 `/`；GitHub Pages 构建时设为 `/web-format-conver/`                | CI / 部署平台的构建环境变量       |
| `VITE_FFMPEG_CORE_BASE` | `ffmpeg-core.js` / `ffmpeg-core.wasm` 的加载目录；设置后这两个文件不再打包进 `dist/` | `.env.production` 中指向 npmmirror CDN（与 `@ffmpeg/core@0.12.10` 版本一致） | `.env.production`（两个站点共用） |

> **重要**：不要在部署平台的环境变量里把 `VITE_FFMPEG_CORE_BASE` 设为**空值**。空字符串会覆盖 `.env.production` 的配置，导致 30.7 MiB 的 `ffmpeg-core.wasm` 被重新打包进 `dist/`，不仅失去 CDN 加速，还会超过 Cloudflare Pages 单文件 25 MiB 的限制而导致部署失败。

---

## 部署

推送到 `main` 分支后会同时触发两套部署：Cloudflare Pages 的 Git 集成构建发布**主站**，GitHub Actions 发布到 **GitHub Pages**（备用地址）。两者访问路径前缀不同，通过构建环境变量 `VITE_BASE_PATH` 区分：

| 站点                         | 访问地址                                                            | `VITE_BASE_PATH`      | 在哪里设置                                           |
| ---------------------------- | ------------------------------------------------------------------- | --------------------- | ---------------------------------------------------- |
| Cloudflare Pages（主站）     | <https://formatconver.us.ci>（根路径，Cloudflare Pages 自定义域名） | 不设置（默认 `/`）    | 在 Cloudflare Pages 的 Custom domains 中绑定         |
| Cloudflare Pages（默认域名） | `https://<项目名>.pages.dev/`（根路径）                             | 不设置（默认 `/`）    | 无需设置；也可在 Cloudflare 项目环境变量里显式写 `/` |
| GitHub Pages（备用地址）     | `https://<用户名>.github.io/web-format-conver/`（子路径）           | `/web-format-conver/` | `.github/workflows/deploy.yml` 的 `Build` 步骤 `env` |

本地 `npm run dev` 始终挂在 `/`；`npm run preview` 使用当前 `VITE_BASE_PATH`：默认访问 <http://localhost:4173/>，设置为 `/web-format-conver/` 时访问 <http://localhost:4173/web-format-conver/>。

> **关于 ffmpeg 核心运行时（约 31 MB）**
>
> 仓库的 `.env.production` 已将 `VITE_FFMPEG_CORE_BASE` 指向 npmmirror CDN，构建时只把四个轻量运行时文件放进 `dist/ffmpeg/`，两个站点共用同一个 CDN 地址。原因有三点：
>
> 1. GitHub Pages 在大陆网络下下载大文件极慢（实测约 20 KB/s，下载 32 MB 需要约 25–30 分钟），音频转码会长时间卡在“正在转码音频…”；
> 2. npmmirror CDN 实测约 2 MB/s，首次加载约 6–15 秒；
> 3. 30.7 MiB 的 wasm 超过 Cloudflare Pages 单文件 25 MiB 的上限。
>
> 如需更换 CDN 地址，修改 `.env.production` 中的 `VITE_FFMPEG_CORE_BASE` 即可。

### GitHub Pages 自动部署

仓库已内置工作流 `.github/workflows/deploy.yml`：推送到 `main` 或手动触发后，依次执行 `npm ci` → `npm run build`（含 `vue-tsc` 类型检查与 ffmpeg 运行时同步）→ 上传 `dist/` 为 Pages artifact → `actions/deploy-pages` 发布。

#### 1. 开启 Pages

进入仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**（不要选 `Deploy from a branch`）。私有仓库需要 GitHub Pro / Team 及以上套餐，或将仓库设为 Public，否则看不到该选项。

#### 2. 确认构建前缀

`vite.config.ts` 通过 `VITE_BASE_PATH` 决定生产构建前缀，未设置时默认为 `/`：

```ts
const env = loadEnv(mode, '.', 'VITE_');
const pagesBase = env.VITE_BASE_PATH?.trim() || '/';
```

GitHub Pages 默认项目站点 `https://<用户名>.github.io/web-format-conver/` 必须以 `/web-format-conver/` 为前缀构建，工作流已在 `Build` 步骤中配置：

```yaml
- name: Build
  env:
    # GitHub Pages 为项目子路径站点（https://<user>.github.io/web-format-conver/）
    VITE_BASE_PATH: /web-format-conver/
  run: npm run build
```

若 GitHub Pages 改为自定义域名根路径，将该值改为 `/` 或删除这段 `env` 即可。

#### 3. 触发部署

推送任意提交到 `main`，或在 **Actions → Deploy to GitHub Pages → Run workflow** 手动触发：

```bash
git push origin main
```

#### 4. 验证

`build` 与 `deploy` 两个 job 均变绿后，在部署记录或 Actions 运行页可以看到站点地址。打开站点，在开发者工具 Network 中确认：

- `/web-format-conver/assets/*`、`/web-format-conver/ffmpeg/worker.js` 返回 200；
- 首次音频转码时，`ffmpeg-core.js` / `ffmpeg-core.wasm` 从 `.env.production` 配置的 CDN（默认 npmmirror）返回 200，转码正常。

#### 5. （可选）绑定自定义域名

自定义域名通过 `CNAME` 文件声明。使用 Actions 部署时，**`CNAME` 必须随构建产物一起上传**，因此需要放在 `public/CNAME`（构建时会自动复制到 `dist/CNAME`）；只放在仓库根目录的 `CNAME` 仅对旧版 branch 部署生效。随后在 **Settings → Pages → Custom domain** 填写域名，在域名 DNS 处添加指向 GitHub Pages 的记录，并开启 **Enforce HTTPS**。

### Cloudflare Pages 部署

Cloudflare Pages 的 Git 集成与 GitHub Actions 互不影响：推送到 `main` 时两边各自构建、各自发布。Cloudflare Pages 的默认域名是根路径，**不需要设置 `VITE_BASE_PATH`**。

#### 1. 创建 Pages 项目

Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**，授权后选择本仓库与 `main` 分支。

| 配置项                 | 值                 |
| ---------------------- | ------------------ |
| Framework preset       | `Vue`（或 `None`） |
| Build command          | `npm run build`    |
| Build output directory | `dist`             |
| Root directory         | 留空               |

#### 2. 配置环境变量

在 **Settings → Variables and Secrets**（Production 与 Preview 两个环境都加）：

| 变量名         | 值           | 说明                                                                               |
| -------------- | ------------ | ---------------------------------------------------------------------------------- |
| `NODE_VERSION` | `22` 或 `24` | 项目要求 Node ≥ 20.19（Vite 6 的要求）；不设置可能因默认 Node 版本过旧导致构建失败 |

- 无需配置 `VITE_BASE_PATH`（默认即 `/`）；
- 无需配置 `VITE_FFMPEG_CORE_BASE`（沿用 `.env.production` 中的 npmmirror CDN）；若为了明确而添加，必须填写完整 CDN 地址，**不能留空**；
- 无需添加 `wrangler.jsonc`，本项目按纯静态站点托管，`dist/` 中单个文件最大约 3.4 MB，远低于 25 MiB 上限。

#### 3. 触发与验证

保存后首次自动部署；之后每次推送 `main` 自动重新构建，其他分支会生成预览地址。打开站点，在开发者工具 Network 中确认：

- `/assets/*`、`/ffmpeg/worker.js` 返回 200（根路径，没有 `/web-format-conver/` 前缀）；
- 构建日志出现 `[ffmpeg] 核心运行时将从 https://cdn.npmmirror.com/... 加载`；
- 首次音频转码时，`ffmpeg-core.js` / `ffmpeg-core.wasm` 从 npmmirror 返回 200。

#### 4. （可选）绑定自定义域名

在 Pages 项目 → **Custom domains → Set up a custom domain** 中填写域名（当前主站为 `formatconver.us.ci`）。域名托管在 Cloudflare DNS 时会自动添加记录，HTTPS 证书自动签发，`VITE_BASE_PATH` 保持根路径即可，无需改动构建配置。

---

## 模块说明

### 图片

- **格式转换**：独立功能，不提供质量参数，统一高质量输出并保持原始尺寸，不放大图片。
- **图片压缩**：独立功能，保留原图格式，与格式转换分开。
  - **无损压缩**：PNG / BMP / TIFF 无损保存像素；JPG 直接清理 EXIF 等元数据；ICO 无损重封装（超过 256×256 时缩小并提示）；WebP / AVIF / 静态 GIF 为高质量重编码并给出提示；SVG / HEIC 不支持压缩。
  - **有损压缩**：通过质量参数控制 JPG / WebP / AVIF 等输出体积；PNG / BMP / TIFF / ICO 的质量滑块不改变输出。
- **其他规则**：
  - 透明图片转为 JPG / GIF / BMP 时，透明区域填充为白色；
  - GIF 输出静态首帧（最多 256 色）；
  - TIFF 输出未压缩 RGBA，体积较大，不提供页面内预览但可下载；
  - ICO 最大 256×256；SVG 最大边 4096；
  - AVIF / HEIC 编解码依赖按需加载的 WASM。

### PDF

- **全程本地处理**：`pdf-lib` 负责生成、合并、拆分与页面读取，`pdfjs-dist` 负责把页面渲染为图片；页面渲染与编码在 PDF Worker 中借助 OffscreenCanvas 完成，图片转 PDF 的解码与预处理在图片 Worker 中完成，不阻塞主线程。
- **智能上传**：上传区同时接受图片与 PDF，无需预先切换功能。添加图片自动切换到「图片转 PDF」；添加 PDF 时沿用已选中的 PDF 相关功能（当前为「图片转 PDF」时切换到「PDF 转图片」）。当前功能下只要有待处理或处理中的任务，就只允许继续添加同类型文件（图片任务只能加图片、PDF 任务只能加 PDF），混合选择时以首个可识别文件的类型为准，其他类型会被忽略并提示，上传区提示也会显示当前只接收的类型；任务全部完成、清空列表或移除任务后自动恢复初始状态，可再次上传任意支持的类型并自动切换功能。**PDF 相关功能（PDF 转图片 / PDF 合并 / PDF 拆分）之间切换时直接沿用已上传的 PDF，无需重新上传**（合并按一个批次整理，转图片 / 拆分按文件逐个整理，并重置为待处理）；切换到「图片转 PDF」属于不同输入类型，需要重新上传图片，此前上传的 PDF 会在切回 PDF 功能时带回。队列正在处理时功能切换会暂时锁定，完成后再切换。**说明**：`operation` 既是当前功能视图，也是任务列表的分区键，所有切换统一走 `setOperation` 并在处理中锁定。
- **图片转 PDF**：按顺序每图一页；支持 A4 自动横竖版 / 原始尺寸与四档页边距；透明区域填白；支持图片模块全部 10 种输入格式。
- **PDF 转图片**：单页直接输出，多页自动打包为 ZIP；单张 Canvas 超过约 3600 万像素或最长边超过 10000 像素时自动降低倍率以保护内存。
- **PDF 合并**：保留原始页面尺寸、旋转与矢量内容，不做额外压缩。
- **PDF 拆分**：范围为空、格式错误、起止颠倒、越界或重叠均给出中文提示。
- **不支持**：扫描版 PDF 的 OCR、PDF 高质量转 Word；加密 PDF 会提示先解除密码保护。

### 办公文档

- **智能上传**：上传区同时接受表格与 Word 文档，无需预先切换功能。添加表格文件自动切换到「表格互转」，添加 Word 文档自动切换到「Word 转文本」。当前功能下只要有待处理或处理中的任务，就只允许继续添加同类型文件，混合选择时以首个可识别文件的类型为准，其他类型会被忽略并提示，上传区提示也会显示当前只接收的类型；任务全部完成、清空列表或移除任务后自动恢复初始状态，可再次上传任意支持的类型并自动切换功能。两个功能对应不同输入类型（表格 ↔ Word 文档），互相切换时需要重新上传对应类型的文件，此前上传的文件会在切回原功能时保留。队列正在处理时功能切换会暂时锁定，完成后再切换。
- **表格互转**：默认转换第一个工作表，有多个工作表时会在任务备注中提示；旧版 `.xls` 转 XLSX 输出到 `Sheet1`。
  - CSV 输出带 UTF-8 BOM；输入会保留 `00123` 等带前导 0 的原始文本；
  - JSON 支持对象数组、二维数组、单对象与原始值数组，嵌套结构序列化为字符串；表格转 JSON 自动以首行为表头，并补全空 / 重复表头。
- **Word 转文本**：支持 `.docx` 与旧版 `.doc`。
  - HTML：输出带基础排版样式的独立网页；TXT：纯文本正文；
  - Markdown：DOCX 转换标题、段落、强调、链接、列表与 GFM 表格；旧版 DOC 按行转段落并转义 Markdown 语法；
  - 旧版 `.doc` 仅提取正文文本（含域结果与表格行分隔），不还原复杂排版；不支持 Word 95 及更早版本与加密文档。
- **异常与边界**：输入与目标格式相同、空文件、损坏内容、空文档均有中文提示；无法稳定实现 Word / PPT 互转与复杂排版还原。

### 音频

基于 `ffmpeg.wasm` 在独立 Worker 中转码，输出格式与编码如下：

| 输出格式       | 编码                   | 码率 / 质量档位               |
| -------------- | ---------------------- | ----------------------------- |
| `MP3`          | `libmp3lame`           | 128 / 192 / 320 kbps 固定码率 |
| `WAV`          | `pcm_s16le`            | 无损，无码率档位              |
| `OGG`          | `libvorbis` VBR        | 标准 q4 / 高品质 q6 / 极高 q8 |
| `AAC` → `.m4a` | 原生 `aac` + faststart | 128 / 192 / 320 kbps          |

- **输入格式**：`MP3 / WAV / OGG / AAC / M4A / FLAC / OPUS / WMA / AIFF / AMR`（扩展名优先于 MIME 判断）。
- **处理规则**：保留原始采样率与声道，移除源文件元数据，仅转码第一条音轨。
- **不支持**：视频、加密音频、DRM 音频，以及裁剪 / 混音 / 变速等编辑能力；空文件、损坏文件、无音轨、内存不足均有中文提示。

---

## 项目结构

```text
web-format-conver/
├── .github/workflows/deploy.yml    # GitHub Pages 自动部署工作流
├── docs/preview.png                # README 界面预览图
├── public/
│   └── ffmpeg/                     # ffmpeg 运行时同步目录（git 忽略，dev/build 前自动生成）
├── scripts/
│   └── prepare-ffmpeg-assets.mjs   # 同步 ffmpeg 运行时，并按需剔除核心大文件
├── src/
│   ├── assets/                     # 构建期静态资源
│   ├── components/                 # 页面外壳、四个模块工作区 / 设置面板、UploadZone / GlassSegmented / TaskList 等公共组件
│   ├── composables/                # useTheme、useWorkspaceUpload（统一上传入队与提示）等组合式逻辑
│   ├── services/                   # Worker 调用封装与 ffmpeg.wasm 音频转码服务
│   ├── stores/                     # Pinia：四条独立任务队列 + taskQueue 公共执行 / URL 回收工具
│   ├── styles/                     # 样式与业务解耦：tokens / glass / transitions 及各组件独立 CSS
│   ├── types/                      # task.ts 共享基础类型；各模块任务、选项与 Worker 消息类型
│   ├── utils/                      # 格式元信息、文件校验、错误归一化、ZIP 打包、PDF / 表格 / DOC 解析、HTML 转 Markdown
│   ├── workers/                    # image / pdf / officeTable / docx 四个 Web Worker（含 PDF 渲染与图片预处理）
│   ├── tests/                      # Vitest 单元测试
│   ├── App.vue
│   ├── main.ts
│   └── style.css                   # 全局样式入口
├── .env.example                    # 环境变量模板
├── .env.production                 # 生产构建环境变量（npmmirror CDN）
├── index.html
├── vite.config.ts                  # Vite 配置（双站点构建前缀、Worker、测试）
└── package.json
```

---

## 隐私与限制

- **无后端、无上传**：所有处理都在当前页面内存中完成，刷新或关闭页面后任务与结果会清空，请及时下载。
- **大文件提示**：大文件占用内存较高，浏览器卡顿时请减少批量数量；处理期间请勿刷新页面。
- **外部请求说明**（均不会上传任何用户文件）：
  - 首次音频转码会按需下载公开的 `ffmpeg-core.js` / `ffmpeg-core.wasm` 转码引擎（约 31 MB）。默认从 `.env.production` 配置的 `VITE_FFMPEG_CORE_BASE`（当前为 npmmirror CDN 镜像）加载，未配置时从当前站点同源加载；
  - 界面图标由 `@iconify/vue` 按需从 Iconify 图标接口获取，仅请求公开的图标数据，不包含任何文件信息。
- **体积预估说明**：任务列表中的“预估约”基于格式与参数的常见经验值估算，仅作量级参考，实际大小以转换完成后的结果为准；PDF 转图片、PDF 拆分、SVG 输入等无法从文件体积可靠推断输出尺寸的场景不显示预估。
- 各模块的格式限制与降级策略详见上方 [模块说明](#模块说明)。

---

## 常见问题

### 部署相关

- **`Get Pages site failed` / `HttpError: Not Found`**  
  GitHub Pages 未开启，或 Source 不是 `GitHub Actions`。按上文第 1 步开启后，在 Actions 页点击 **Re-run all jobs**。给 `configure-pages` 传 `enablement: true` 无法解决：自动生成的 `GITHUB_TOKEN` 没有仓库管理权限，不能代你创建 Pages 站点。

- **`Node.js 20 is deprecated` 警告**  
  工作流已升级到支持 Node 24 的版本：`actions/checkout@v7`、`actions/setup-node@v6`（Node 24）、`actions/configure-pages@v6`、`actions/upload-pages-artifact@v5`、`actions/deploy-pages@v5`。

- **页面白屏、资源 404**  
  构建前缀与实际访问地址不匹配。访问 `https://<用户名>.github.io/web-format-conver/` 时必须设置 `VITE_BASE_PATH=/web-format-conver/`；访问自定义域名根路径或 Cloudflare Pages 的 `*.pages.dev` 地址时应为 `/`（不设置或设为 `/`）。

- **本地 `npm run preview` 打不开页面 / 资源 404**  
  访问地址需要带上当前 `VITE_BASE_PATH` 前缀：默认是 <http://localhost:4173/>；设置为 `/web-format-conver/` 时是 <http://localhost:4173/web-format-conver/>。

### 使用相关

- **音频转换一直卡在“正在转码音频…”（进度 4% 左右）**  
  通常是引擎 `ffmpeg-core.wasm`（30.7 MB）加载过慢：如果它来自同源静态托管，大陆网络下载会非常慢。请确认 `.env.production` 中已配置 `VITE_FFMPEG_CORE_BASE`（仓库默认已指向 npmmirror CDN），且部署平台没有用空值覆盖它，然后重新推送触发构建后再试。

- **为什么部分操作需要等待引擎下载？**  
  图片的 AVIF / HEIC 编解码与音频转码依赖按需加载的 WASM 运行时，首次使用时会下载对应引擎，之后再次使用会直接复用。加载期间请保持页面打开。
