# 项目开发规则

> 开始改动前先读本文件与 `README.md`；用户当次指令优先于本文件规则。涉及第 5 节红线时，先说明冲突并确认再执行。

## 1. 项目定位

- 纯前端本地格式转换工具：图片转换 / 压缩、PDF 工具、办公文档转换、音频转换。
- 无后端、数据库、路由；全部处理在浏览器本地或 Web Worker 中完成，文件不得离开设备。
- 技术栈：Vue 3（`<script setup>`）· TypeScript 5.7（`strict`）· Vite 6 · Pinia 2 · Naive UI 2 · Vitest 3 · `@iconify/vue`；图片 `@jsquash/avif` / `gifenc` / `utif` / `heic-to`，PDF `pdf-lib` / `pdfjs-dist`，办公 `xlsx` / `mammoth`，音频 `@ffmpeg/ffmpeg` + `@ffmpeg/core@0.12.10`，工具 `jszip` / `file-saver`。无 ESLint / Prettier 配置。

## 2. 目录与分层

完整目录见 `README.md`「项目结构」，核心分层：

- `src/components/{shell,modules,workspace,settings,glass}`：展示与交互，不直接做大文件编解码。
- `src/stores/`：图片 / PDF / 办公 / 音频四条独立任务队列 + `taskQueue.ts` 公共执行器。
- `src/services/`：创建和回收 Worker / ffmpeg 引擎的计算入口。
- `src/workers/`：图片、PDF、表格、DOCX 重计算；音频由 ffmpeg.wasm 自带 Worker 执行。
- `src/utils/`：纯函数、格式元信息、校验、错误归一化、解析与下载；`src/types/`：跨层类型。
- `src/styles/`：全局样式按域聚合为 `tokens / base / glass / shell / workspace / settings-panel`，统一由 `src/style.css` 引入。

## 3. 常用命令

环境：Node.js ≥ 20.19.0；验证使用最新版 Chrome / Edge / Firefox。

| 命令                     | 说明                                                             |
| ------------------------ | ---------------------------------------------------------------- |
| `npm install`            | 安装依赖（CI 使用 `npm ci`）                                     |
| `npm run dev`            | 启动开发服务（<http://localhost:5173>，`base` 固定为 `/`）       |
| `npm run build`          | `vue-tsc --noEmit` 类型检查 + 生产构建，输出到 `dist/`            |
| `npm run preview`        | 预览生产构建（默认 <http://localhost:4173/>）                    |
| `npm test`               | 运行全部 Vitest 单元测试                                         |
| `npm run prepare:ffmpeg` | 手动同步 ffmpeg 运行时（`dev` / `build` 前会自动执行）           |

- `npm run build` 包含类型检查，类型错误必须修复；交付前至少通过 `npm test` 与 `npm run build`。
- 改动构建前缀、资源路径或 Worker 加载方式时，额外验证默认 `/` 与 `VITE_BASE_PATH=/web-format-conver/` 两种构建。
- 单测：`npx vitest run src/tests/<name>.spec.ts`。
- 生成物 `dist/`、`node_modules/`、`public/ffmpeg/`、`.vite/`、`coverage/` 不提交。
- 本地 `dev` 从 `public/ffmpeg/` 加载核心文件；生产构建通过 `.env.production` 的 `VITE_FFMPEG_CORE_BASE` 指向 npmmirror CDN（不要设为空值）。

## 4. 架构与编码约定

1. 纯本地处理，不引入服务端接口、云端转换、埋点或错误上报。
2. 重计算只在 Worker / ffmpeg 中执行；Worker 按任务创建并在成功或失败后 `terminate()`；Worker 内不访问 DOM。
3. 四条任务队列保持独立，不合并或改变对外行为；`operation` 是视图与任务分区键，切换统一走 `setOperation` 且处理中锁定；上传与提示统一走 `useWorkspaceUpload`。
4. 资源回收：重试 / 移除 / 清空 / 覆盖结果前 `revokeObjectURL`；ffmpeg 临时文件在 `finally` 中清理。
5. 格式表、质量档位、`*_ACCEPT` / `*_OUTPUT_META` / `*_ORDER` 等集中在 `src/utils/<module>.ts`，组件与 store 引用常量。
6. 用户提示与错误一律中文；底层英文错误在 `utils/error.ts` 与 `get*ErrorMessage` / `describe*Failure` 转中文，由 store 在 catch 边界统一归一化一次。
7. 输出文件名走 `getOutputName` / `getAudioOutputName` / `get*OutputName`，不覆盖源文件。
8. 优先复用公共 UI（`ModuleWorkspace`、`UploadZone`、`TaskList`、`SettingsPanel` 等）与现有依赖；大型或 WASM 依赖在 Worker 内动态 `import()`；不做无关重构或格式化。

### 代码风格

- 2 空格缩进；`src/` 用单引号、不写分号、多行结构保留尾逗号；`vite.config.ts` 沿用分号风格。相对导入；仅类型用 `import type`；避免 `any`，优先 `unknown` + 收窄。
- 常量 `UPPER_SNAKE_CASE`，函数 / 变量 `camelCase`，组件 / 类型 `PascalCase`；注释用中文并解释原因。
- Vue 用 `<script setup lang="ts">`，顺序 `<script setup>` → `<template>`；Props / Emits 用类型声明；组件内不写 `<style>` 或内联 `style`。
- Naive UI 组件按需注册到 `src/main.ts` 的 `create({ components: [...] })`，新增 `n-*` 必须同步注册。
- 主题通过 `useTheme()` 与 `html.dark` CSS 变量切换；Naive UI 覆盖在 `styles/base.css`；图标统一 `<Icon icon="lucide:..." />`。
- 样式优先引用 `src/styles/tokens.css` 变量；全局选择器必须限定作用域（如 `.upload-zone h2`）；不新增独立组件 CSS 文件；液态玻璃统一使用 `src/components/glass/LiquidGlass*` 与 `styles/glass.css`，禁止位图位移贴图与 `backdrop-filter: url(...)`。
- 保留移动端断点与 `aria-*` 属性；改动 `utils/`、`services/` 行为必须同步 `src/tests/*.spec.ts` 测试并覆盖边界情况。
- `README.md` 是功能、限制、环境变量与部署说明的单一事实来源，相关改动需同步更新；面向用户文案保持简洁中文，不暴露 npm / Worker / WASM 等实现术语（必要加载说明除外）。

## 5. 安全红线

### 数据与隐私

- 禁止新增上传、云端转换、远程存储或任何发送用户文件内容 / 文件名 / 路径 / 元数据的逻辑（含埋点、错误上报、会话录制、AI 调用）。
- 当前允许的外部请求仅限：`VITE_FFMPEG_CORE_BASE` 指向的 npmmirror CDN 的 `ffmpeg-core.js` / `ffmpeg-core.wasm`，以及 `@iconify/vue` 获取公开图标数据。新增外部请求前须说明理由并更新 `README.md`。
- 不在仓库、源码、文档、日志或回复中写入 / 泄露密钥、Token、账号信息或本机敏感路径。

### 文件与数据完整性

- 不得覆盖、修改或删除用户源文件；失败、重试、移除任务不得残留“成功”状态或 Blob URL。
- 加密 / 损坏 / 空文件、DRM 音频、超大图片等风险输入必须给出中文提示并安全失败，不静默生成损坏文件。
- 未经明确需求，不改动格式支持范围、降级策略、元数据处理（如移除源元数据）与输出命名规则。

### 仓库与环境

- 未经明确要求，不执行 `git push`、`git push --force`、`git reset --hard`、历史改写、删除分支 / 标签或修改远程地址；不提交生成物。
- 只改任务相关文件，保留工作区已有用户改动；不删除 / 改名 / 覆盖用户未跟踪文件。
- 不扩大 GitHub Actions 权限、不新增 Secrets、不改分支保护或部署环境（部署变更需同步 README）；不执行无关高风险命令。
- 需求与本节冲突时停止并说明影响，取得明确确认后再执行。

## 6. 交付前自检

- [ ] 全程本地处理，无新增外部请求或第三方脚本。
- [ ] 分层与复用符合约定，错误文案为中文且仅在 store 边界归一化。
- [ ] 新增 `n-*` 已注册；样式复用 tokens 且限定作用域。
- [ ] Object URL、Worker、ffmpeg 临时文件已清理，源文件不被覆盖。
- [ ] `npm test` 与 `npm run build` 通过；涉及构建前缀 / 部署时已验证。
- [ ] `README.md` 已同步；未触碰无关文件或生成物，未改写 Git 历史。