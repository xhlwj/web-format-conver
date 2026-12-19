// 将 ffmpeg.wasm 运行时从 node_modules 同步到 public/ffmpeg，供浏览器按需加载。
// 运行时文件体积较大（core.wasm 约 31 MB），不纳入版本管理；执行 npm run dev / build 前会自动运行。
// 若配置了 VITE_FFMPEG_CORE_BASE（R2 公共地址），则 ffmpeg-core.js / ffmpeg-core.wasm 改为从远端加载，不再打进 dist。
import { copyFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const targetDir = join(projectRoot, 'public', 'ffmpeg')

// 同源本地加载的轻量运行时文件（worker.js 内部通过相对路径引用 const.js / errors.js）
const localAssets = [
  ['@ffmpeg/ffmpeg/dist/esm/worker.js', 'worker.js'],
  ['@ffmpeg/ffmpeg/dist/esm/const.js', 'const.js'],
  ['@ffmpeg/ffmpeg/dist/esm/errors.js', 'errors.js'],
  ['@ffmpeg/ffmpeg/dist/esm/utils.js', 'utils.js'],
]

// 体积较大的核心文件（core.wasm 约 30.7 MiB，超过 Cloudflare 单文件 25 MiB 限制）
const coreAssets = [
  ['@ffmpeg/core/dist/esm/ffmpeg-core.js', 'ffmpeg-core.js'],
  ['@ffmpeg/core/dist/esm/ffmpeg-core.wasm', 'ffmpeg-core.wasm'],
]

// 与 vite 的加载规则保持一致：npm run dev / predev 用 development，其余用 production
const mode = process.env.npm_lifecycle_event?.includes('dev') ? 'development' : 'production'
const env = loadEnv(mode, projectRoot, 'VITE_')
const remoteCoreBase = (process.env.VITE_FFMPEG_CORE_BASE ?? env.VITE_FFMPEG_CORE_BASE ?? '').trim()

const assets = remoteCoreBase ? localAssets : [...localAssets, ...coreAssets]

mkdirSync(targetDir, { recursive: true })

let copied = 0
for (const [sourceRelative, targetName] of assets) {
  const source = join(projectRoot, 'node_modules', sourceRelative)
  if (!existsSync(source)) {
    console.error(`[ffmpeg] 缺少依赖文件：${sourceRelative}，请先执行 npm install`)
    process.exit(1)
  }
  const target = join(targetDir, targetName)
  const needsCopy = !existsSync(target) || statSync(target).size !== statSync(source).size
  if (needsCopy) {
    copyFileSync(source, target)
    copied += 1
  }
}

if (remoteCoreBase) {
  // 清理曾经同步到本地的大文件，避免它们被打包进 dist 导致部署超限
  let removed = 0
  for (const [, targetName] of coreAssets) {
    const stale = join(targetDir, targetName)
    if (existsSync(stale)) {
      rmSync(stale, { force: true })
      removed += 1
    }
  }
  console.log(
    `[ffmpeg] 核心运行时将从 ${remoteCoreBase} 加载${copied > 0 ? `，已同步 ${copied} 个本地文件` : ''}${removed > 0 ? `，已移除 ${removed} 个旧的核心文件` : ''}`,
  )
} else {
  console.log(copied > 0 ? `[ffmpeg] 已同步 ${copied} 个运行时文件到 public/ffmpeg` : '[ffmpeg] 运行时文件已就绪')
}