// 将 ffmpeg.wasm 运行时从 node_modules 同步到 public/ffmpeg，供浏览器按需加载。
// 运行时文件体积较大（core.wasm 约 31 MB），不纳入版本管理；执行 npm run dev / build 前会自动运行。
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const targetDir = join(projectRoot, 'public', 'ffmpeg')

const assets = [
  ['@ffmpeg/ffmpeg/dist/esm/worker.js', 'worker.js'],
  ['@ffmpeg/ffmpeg/dist/esm/const.js', 'const.js'],
  ['@ffmpeg/ffmpeg/dist/esm/errors.js', 'errors.js'],
  ['@ffmpeg/ffmpeg/dist/esm/utils.js', 'utils.js'],
  ['@ffmpeg/core/dist/esm/ffmpeg-core.js', 'ffmpeg-core.js'],
  ['@ffmpeg/core/dist/esm/ffmpeg-core.wasm', 'ffmpeg-core.wasm'],
]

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

console.log(copied > 0 ? `[ffmpeg] 已同步 ${copied} 个运行时文件到 public/ffmpeg` : '[ffmpeg] 运行时文件已就绪')