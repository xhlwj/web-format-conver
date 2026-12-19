/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** ffmpeg-core.js / ffmpeg-core.wasm 所在目录（例如 R2 公共地址）；留空则从同源 /ffmpeg/ 加载 */
  readonly VITE_FFMPEG_CORE_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}