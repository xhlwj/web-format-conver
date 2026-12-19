# 项目开发规则

> 本文件是 AI 编码代理与项目贡献者的工作约定。开始任何改动前，请先完整阅读本文件与 `README.md`。
> 如果本文件与用户当次的明确指令冲突，以用户指令为准；如果用户指令触碰第 8 节红线，必须先向用户说明冲突并确认，不得擅自实施。

---

## 1. 项目定位

- **本地格式转换工具**：隐私优先、无服务器、零上传的纯前端文件格式转换应用。
- 四个功能模块：**图片转换 / 压缩**、**PDF 工具**、**办公文档转换**、**音频转换**。全部处理都在浏览器本地内存或 Web Worker 中完成，文件不会上传到任何服务器。

---

## 2. 技术栈

| 分类     | 技术                                                                                                           |
| -------- | -------------------------------------------------------------------------------------------------------------- |
| 核心     | Vue 3（`<script setup>`）· TypeScript 5.7（`strict`）· Vite 6 · Pinia 2 · Naive UI 2 · `@iconify/vue` |
| 测试     | Vitest 3（`environment: node`，用例位于 `src/tests/*.spec.ts`）                                                |
| 图片     | `@jsquash/avif`（按需 WASM）· `gifenc` · `utif` · `heic-to`（按需 WASM）                                       |
| PDF      | `pdf-lib`（生成/合并/拆分）· `pdfjs-dist`（渲染）                                                              |
| 办公文档 | `xlsx` · `mammoth`                                                                                             |
| 音频     | `@ffmpeg/ffmpeg` + `@ffmpeg/core@0.12.10`（ffmpeg.wasm）                                                       |
| 工具     | `jszip` · `file-saver`                                                                                         |

- 无后端、无数据库、无路由（`vue-router` 未引入），四个工作区在同一页面内切换。
- 当前没有 ESLint / Prettier 配置，格式与风格以现有源码为准（见第 6 节）。

---

## 3. 项目结构

```text
web-format-conver/
├── .github/workflows/deploy.yml    # 推送到 main 自动构建并发布到 GitHub Pages
├── .env.example                    # 环境变量模板
├── .env.production                 # 生产构建环境变量（VITE_FFMPEG_CORE_BASE 指向 npmmirror CDN）
├── docs/preview.png                # README 界面预览图
├── public/
│   ├── favicon.svg
│   └── ffmpeg/                     # ffmpeg 运行时同步目录（git 忽略，dev/build 前自动生成）
├── scripts/
│   └── prepare-ffmpeg-assets.mjs   # 同步 ffmpeg 运行时；配置了远端 CDN 时剔除核心大文件
├── src/
│   ├── assets/                     # 构建期静态资源（如 glass-map.png）
│   ├── components/                 # 页面外壳、四个模块工作区 / 设置面板、公共组件
│   ├── composables/                # 组合式逻辑（useTheme、useWorkspaceUpload 等）
│   ├── services/                   # 计算入口封装：image / pdf / office / audio Converter
│   ├── stores/                     # Pinia 任务队列：converter(图片) / pdf / office / audio + taskQueue 公共执行器
│   ├── styles/                     # 样式与业务解耦：tokens / base / glass / transitions 等 + components/*.css
│   ├── types/                      # task.ts 公共基础类型、各模块任务 / 选项 / Worker 消息类型
│   ├── utils/                      # 格式元信息、文件校验、错误归一化、ZIP 打包、编解码辅助、下载工具
│   ├── workers/                    # image / pdf / officeTable / docx 四个 Web Worker（含 PDF 渲染与图片预处理）
│   ├── tests/                      # Vitest 单元测试
│   ├── App.vue                     # 根组件（主题与 Naive UI Provider）
│   ├── main.ts                     # 应用入口与 Naive UI 组件注册
│   └── style.css                   # 全局样式入口
├── index.html
├── vite.config.ts                  # Vite / Vitest 配置
├── tsconfig.json
├── package.json
└── README.md                       # 用户文档与部署说明（单一事实来源）
```

**分层职责**

- `components/`：只做展示、交互与轻量编排；不直接做大文件编解码。
- `stores/`：管理四个模块各自独立的选项与任务队列（添加 / 串行处理 / 重试 / 移除 / 清空）。
- `services/`：模块计算入口，负责创建和回收 Worker / ffmpeg 引擎；Worker 只回传原始错误或带上下文的中文错误，由 store 统一调用 `utils/` 的 `get*ErrorMessage` 归一化。
- `workers/`：承载图片、PDF、表格、DOCX 的重计算（含 PDF 转图片渲染与图片转 PDF 预处理）；音频由 ffmpeg.wasm 在其自带 Worker 中执行。
- `utils/`：纯函数与格式元信息，可被组件、store、worker 共同引用，也是单元测试的主要对象；`utils/error.ts` 提供统一错误识别与兜底工具。
- `types/`：跨层共享的类型放 `types/task.ts`，Worker 请求 / 响应使用可判别联合类型；任务联合类型通过 `module` 判别字段收窄。

---

## 4. 开发命令与环境

**环境要求**：Node.js ≥ 20.19.0；开发与验证推荐最新版 Chrome / Edge / Firefox。

| 命令                     | 说明                                                             |
| ------------------------ | ---------------------------------------------------------------- |
| `npm install`            | 安装依赖（CI 使用 `npm ci`）                                     |
| `npm run dev`            | 启动 Vite 开发服务（<http://localhost:5173>，`base` 固定为 `/`） |
| `npm run build`          | 执行 `vue-tsc --noEmit` 类型检查 + `vite build`，输出到 `dist/`  |
| `npm run preview`        | 预览已有生产构建（默认 <http://localhost:4173/>）                |
| `npm test`               | 运行全部 Vitest 单元测试（`vitest run`）                         |
| `npm run test:watch`     | 监听模式运行测试                                                 |
| `npm run prepare:ffmpeg` | 手动同步 ffmpeg 运行时（`predev` / `prebuild` 会自动执行）       |

- `npm run build` 包含类型检查，**类型错误必须修复**，不得用跳过类型检查的方式交付。
- 交付前至少运行 `npm test` 与 `npm run build`；改动涉及构建前缀、资源路径或 Worker 加载方式时，需额外验证默认根路径与 `VITE_BASE_PATH=/web-format-conver/` 两种构建。
- `dist/`、`node_modules/`、`public/ffmpeg/`、`.vite/`、`coverage/` 已在 `.gitignore` 中，属于生成物，**不要提交**。
- 本地 `npm run dev` 不读取 `.env.production`，ffmpeg 核心文件由 `prepare:ffmpeg` 同步到 `public/ffmpeg/` 后从本地加载；生产构建只同步四个轻量运行时文件，核心文件由 `VITE_FFMPEG_CORE_BASE` 指向远端 CDN。

---

## 5. 架构约定

1. **纯本地处理**：任何格式转换、解析、压缩都必须在浏览器内完成；不得引入服务端接口或云端转换作为功能依赖。
2. **重计算进 Worker**：图片、PDF（含 PDF 转图片页面渲染、图片转 PDF 解码预处理）、表格、DOCX 的重计算通过 `src/workers/*.worker.ts` 执行；音频通过 `ffmpeg.wasm` 执行。不要在组件或主线程里直接对整文件做同步重计算。
3. **Worker 生命周期**：Worker 实例按任务创建，任务结束（成功或失败）后必须 `terminate()`；消息协议类型定义在 `src/types/` 中；Worker 内不要访问 DOM。
4. **任务队列独立**：图片（`stores/converter.ts`）、PDF（`stores/pdf.ts`）、办公文档（`stores/office.ts`）、音频（`stores/audio.ts`）四条队列相互独立，串行执行与 Object URL 回收统一复用 `stores/taskQueue.ts`；队列操作需符合 `WorkspaceQueueActions`（`clearTasks` / `retryTask` / `removeTask`），不要合并队列或改动对外行为（除非需求明确要求）。`operation` 既是当前功能视图也是任务分区键，功能切换统一走 `setOperation`，处理中锁定；上传入队与提示统一走 `composables/useWorkspaceUpload.ts`。
5. **资源回收**：任务结果使用 `URL.createObjectURL` 时，在重试、移除、清空、覆盖结果前必须 `revokeObjectURL`；ffmpeg 虚拟文件系统中的临时文件在 `finally` 中清理，避免内存泄漏。
6. **格式元信息集中**：模块的输入格式表、输出格式表、质量档位、`*_ACCEPT`、`*_OUTPUT_META`、`*_ORDER` 等常量统一放在 `src/utils/<module>.ts`，组件与 store 通过引用常量渲染，不要在多处散落硬编码格式列表。
7. **错误文案统一**：面向用户的提示与错误信息一律为中文；底层库或 ffmpeg 的英文错误统一在 `utils/error.ts` 与 `utils/<module>.ts` 的 `get*ErrorMessage`、`describe*Failure` 中转换为可读中文，由 store 在 catch 边界归一化一次，不要把英文原始日志直接抛给用户。
8. **输出文件不覆盖原文件**：输出文件名统一走现有工具（如 `getOutputName`、`getAudioOutputName`、各模块的 `get*OutputName`），保持与源文件名区分。
9. **公共 UI 复用**：四个工作区共用 `ModuleWorkspace`、`UploadZone`、`TaskList`、`SettingsPanel` 等组件；新增模块或改版优先复用公共组件，不要复制粘贴再分叉。
10. **新增依赖需谨慎**：优先使用已有依赖或纯函数实现；确需新增时说明理由，体积较大或带 WASM 的依赖必须在 Worker 中**动态 `import()`** 按需加载，避免进入首屏主包。
11. **最小改动范围**：新增或修改功能时，只改动该功能必须涉及的相关代码，不要改动其他无关代码；不做顺手重构、格式化或无关清理。

---

## 6. 代码规范

### 6.1 通用格式与 TypeScript

- 2 空格缩进；源码（`src/`）使用单引号、**不写分号**；多行对象 / 数组 / 参数列表保留尾逗号；`vite.config.ts` 沿用其现有的分号风格，不要在一个文件内混用两种风格。
- 使用相对路径导入（项目未配置 `@` 别名）；仅类型导入使用 `import type`。
- TypeScript `strict` 模式下编写，避免 `any`；无法确定类型时使用 `unknown` + 类型收窄；函数参数与返回值尽量显式标注，事件回调可交给推断。
- 删除未使用的导入与变量；注释使用中文，重点解释“为什么”而非复述代码；保留现有与业务原因相关的注释（如安全、内存、部署说明）。
- 常量使用 `UPPER_SNAKE_CASE`，函数与变量使用 `camelCase`，组件 / 类型 / 接口使用 `PascalCase`。

### 6.2 Vue 与组件

- 单个文件组件使用 `<script setup lang="ts">`，顺序为 `<script setup>` → `<template>`。
- Props / Emits 使用类型声明：`defineProps<{ ... }>()`、`defineEmits<{ start: [] }>()`，不要用运行时对象声明。
- 组件专属样式写在 `src/styles/components/<组件名>.css`，通过 `<style scoped src="../styles/components/<组件名>.css"></style>` 引入；**不要**在 `.vue` 内写 `<style>` 内容，也不要在模板里堆内联 `style`。
- Naive UI 采用按需注册：`src/main.ts` 中 `create({ components: [...] })` 列出所有使用的组件；**新增任何 `n-*` 组件时必须同步注册**。
- 主题：浅色 / 深色通过 `useTheme()` 与 `html.dark` 下的 CSS 变量切换；Naive UI 主题覆盖集中在 `useTheme` / `styles/naive-overrides.css`，不要在组件里硬编码明暗两套颜色。
- 图标统一使用 `@iconify/vue` 的 `<Icon icon="lucide:..." />`。

### 6.3 样式

- 样式统一使用手写 CSS（项目不引入原子化 CSS 框架）；颜色、阴影、圆角、间距优先引用 `src/styles/tokens.css` 中的 CSS 变量（`--brand`、`--glass-*`、`--shadow-*` 等），新颜色如需固定复用先加到 tokens。
- 多模块共用的面板外壳与字段布局放 `src/styles/settings-panel.css`；只被单一组件使用的样式放 `src/styles/components/<组件名>.css` 并通过 scoped 引入，不要写进全局面板样式。
- 公共面板样式在 `src/styles/settings-panel.css`；只在单一组件使用的样式放 `src/styles/components/`。
- 注意移动端与窄屏适配，保留已有响应式断点策略；交互元素保留 `aria-*` 无障碍属性。

### 6.4 状态与工具

- Pinia 使用现有 options 风格：`defineStore('<module>', { state, actions })`；派生状态用 `computed` / `storeToRefs`，不要在组件里直接改写任务内部状态。
- 纯函数与格式规则放 `src/utils/`，组件与 Worker 共用；能在工具层解决的问题不要写进组件。
- 用户输入 / 文件校验先做格式、空文件、大小 / 类型检查，再进入计算流程。

### 6.5 测试

- 单元测试放在 `src/tests/*.spec.ts`，使用 `describe / it / expect`；测试运行在 node 环境，不依赖 DOM 和真实浏览器。
- 修改 `utils/`、`services/` 的解析、命名、错误文案、格式元信息等行为时，必须同步新增或更新对应测试。
- 测试覆盖正常路径与边界情况（格式不支持、空文件、损坏输入、越界范围、命名冲突等），断言可观察行为，不绑定内部实现细节。
- 提交前 `npm test` 必须全部通过。

### 6.6 文档

- `README.md` 是功能清单、部署步骤与限制说明的单一事实来源。新增 / 调整格式支持、模块能力、限制、环境变量或部署方式时，同步更新 `README.md` 对应章节。
- 面向用户的文案保持简洁中文；不要在页面里暴露“npm”“Worker”“WASM”等实现术语（确有必要说明加载策略时除外）。

---

---

## 8. 安全边界（红线）

### 8.1 用户隐私与数据外发

- **绝不新增上传、云端转换、远程存储或任何会把用户文件内容 / 文件名 / 文件路径 / 元数据发送到服务器的逻辑**，包括但不限于统计埋点、错误上报、会话录制、AI 接口调用。
- 当前允许的外部网络请求仅限：
  - 通过 `VITE_FFMPEG_CORE_BASE` 从 npmmirror CDN 下载公开的 `ffmpeg-core.js` / `ffmpeg-core.wasm`；
  - `@iconify/vue` 按需获取图标数据。
    新增任何外部请求（第三方脚本、远程字体、CDN 资源等）前必须向用户说明理由并同步更新 `README.md` 的隐私说明。
- 不在仓库、源码、文档或日志中写入任何密钥、Token、账号信息或用户本机的敏感路径。
- 不在回复中泄露密钥、Token 或用户的个人敏感信息。

### 8.2 用户文件与数据完整性

- **不得覆盖、修改或删除用户的源文件**；输出必须生成新文件名并经浏览器下载，沿用现有命名工具与测试约定。
- 转换失败、重试或移除任务时，不得留下错误的“成功”状态或残留的 Blob URL；错误必须明确提示给用户。
- 不支持或存在风险的输入（加密 PDF / 文档、DRM 音频、损坏文件、空文件、超大图片等）必须给出清晰中文提示并安全失败，不得静默生成损坏文件；改动相关逻辑需同步测试与 README 限制说明。
- 未经明确需求，不改变现有格式的支持范围、降级策略、元数据处理（如音频移除源元数据）与输出命名规则。

### 8.3 仓库与运行环境

- 未经用户明确要求，**不执行** `git push`、`git push --force`、`git reset --hard`、历史改写、删除分支 / 标签、修改远程地址等操作；不提交 `dist/`、`node_modules/`、`public/ffmpeg/`。
- 只改与任务相关的文件；不删除、不改名、不覆盖用户的未跟踪文件或已有改动；发现工作区已有用户改动时，保留并在其基础上修改。
- 不扩大 GitHub Actions 权限（如新增 `contents: write`）、不添加仓库 Secrets、不修改分支保护或部署环境设置；部署配置变更需同步更新 README。
- 不执行与任务无关的高风险命令（清理全局缓存、批量删除目录、修改系统或全局配置、安装全局工具等）；所有命令保持最小影响范围。
- 发现需求与本节红线冲突时，先停止并说明冲突与影响，取得用户明确确认后再执行，不得自行变通绕过。

---

## 9. 交付前自检清单

- [ ] 功能在浏览器本地完成，没有新增数据外发或第三方脚本。
- [ ] 分层正确：展示在组件，状态在 store，重计算在 Worker / ffmpeg，格式规则与错误文案在 utils / services。
- [ ] 新增的 Naive UI 组件已在 `src/main.ts` 注册；样式放在规定位置并复用 tokens。
- [ ] 错误归一化只在 store 边界做一次，Worker / service 未重复翻译错误。
- [ ] 用户可见提示与报错为中文，未直接暴露英文底层日志。
- [ ] 源文件不被覆盖；Object URL、Worker、ffmpeg 临时文件已正确清理。
- [ ] `npm test` 通过；`npm run build` 通过；如涉及构建前缀或部署，已验证对应站点的资源前缀。
- [ ] `README.md` 与本次改动相关的内容已同步（功能、限制、环境变量、部署步骤）。
- [ ] 未触碰无关文件、未提交生成物、未改写 Git 历史。
