import type { ExportFormat, ImageConversionOptions, ImageFormat } from '../types/converter'

export interface ImageFormatMeta {
  value: ImageFormat
  /** 下拉选项与提示中使用的名称 */
  label: string
  /** 展示用简短说明 */
  hint: string
  extension: string
  mime: string
  /** 是否支持作为格式转换的输出格式 */
  exportable: boolean
  /** 浏览器结果区能否直接预览该格式 */
  previewable: boolean
}

export const IMAGE_FORMATS: Record<ImageFormat, ImageFormatMeta> = {
  webp: {
    value: 'webp',
    label: 'WebP',
    hint: '现代通用，体积小',
    extension: 'webp',
    mime: 'image/webp',
    exportable: true,
    previewable: true,
  },
  avif: {
    value: 'avif',
    label: 'AVIF',
    hint: '下一代高压缩',
    extension: 'avif',
    mime: 'image/avif',
    exportable: true,
    previewable: true,
  },
  jpeg: {
    value: 'jpeg',
    label: 'JPG',
    hint: '照片与通用场景',
    extension: 'jpg',
    mime: 'image/jpeg',
    exportable: true,
    previewable: true,
  },
  png: {
    value: 'png',
    label: 'PNG',
    hint: '透明背景无损',
    extension: 'png',
    mime: 'image/png',
    exportable: true,
    previewable: true,
  },
  gif: {
    value: 'gif',
    label: 'GIF',
    hint: '静态首帧',
    extension: 'gif',
    mime: 'image/gif',
    exportable: true,
    previewable: true,
  },
  bmp: {
    value: 'bmp',
    label: 'BMP',
    hint: '未压缩位图',
    extension: 'bmp',
    mime: 'image/bmp',
    exportable: true,
    previewable: true,
  },
  tiff: {
    value: 'tiff',
    label: 'TIFF',
    hint: '印刷与设计',
    extension: 'tiff',
    mime: 'image/tiff',
    exportable: true,
    previewable: false,
  },
  ico: {
    value: 'ico',
    label: 'ICO',
    hint: '网站与应用图标',
    extension: 'ico',
    mime: 'image/x-icon',
    exportable: true,
    previewable: true,
  },
  svg: {
    value: 'svg',
    label: 'SVG',
    hint: '矢量图输入',
    extension: 'svg',
    mime: 'image/svg+xml',
    exportable: false,
    previewable: true,
  },
  heic: {
    value: 'heic',
    label: 'HEIC',
    hint: '高效图像输入',
    extension: 'heic',
    mime: 'image/heic',
    exportable: false,
    previewable: true,
  },
}

/** 格式转换下拉选项的顺序 */
export const EXPORT_FORMAT_ORDER: ExportFormat[] = ['webp', 'avif', 'jpeg', 'png', 'gif', 'bmp', 'tiff', 'ico']

/** 所有支持的输入格式 */
export const INPUT_FORMAT_ORDER: ImageFormat[] = ['jpeg', 'png', 'webp', 'avif', 'heic', 'gif', 'bmp', 'tiff', 'svg', 'ico']

const extensionFormatMap: Record<string, ImageFormat> = {
  jpg: 'jpeg',
  jpeg: 'jpeg',
  jpe: 'jpeg',
  jfif: 'jpeg',
  pjpeg: 'jpeg',
  png: 'png',
  apng: 'png',
  webp: 'webp',
  avif: 'avif',
  avifs: 'avif',
  gif: 'gif',
  bmp: 'bmp',
  dib: 'bmp',
  tif: 'tiff',
  tiff: 'tiff',
  ico: 'ico',
  svg: 'svg',
  heic: 'heic',
  heif: 'heic',
  hif: 'heic',
}

const mimeFormatMap: Record<string, ImageFormat> = {
  'image/jpeg': 'jpeg',
  'image/jpg': 'jpeg',
  'image/pjpeg': 'jpeg',
  'image/png': 'png',
  'image/apng': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/avif-sequence': 'avif',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/x-bmp': 'bmp',
  'image/x-ms-bmp': 'bmp',
  'image/tiff': 'tiff',
  'image/x-tiff': 'tiff',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
  'image/svg+xml': 'svg',
  'image/heic': 'heic',
  'image/heif': 'heic',
  'image/heic-sequence': 'heic',
  'image/heif-sequence': 'heic',
}

/** input[type=file] 的 accept 值：扩展名 + MIME 双重覆盖，兼容系统未注册 MIME 的情况 */
export const IMAGE_ACCEPT = [
  ...Object.keys(extensionFormatMap).map((extension) => `.${extension}`),
  ...Object.keys(mimeFormatMap),
].join(',')

export const LARGE_FILE_THRESHOLD = 100 * 1024 * 1024

export function getFileExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split('.')
  return parts.length > 1 ? parts.pop() ?? '' : ''
}

export function getImageFormat(file: Pick<File, 'name' | 'type'>): ImageFormat | undefined {
  const mime = (file.type || '').toLowerCase().split(';')[0].trim()
  return mimeFormatMap[mime] ?? extensionFormatMap[getFileExtension(file.name)]
}

export function isSupportedImage(file: Pick<File, 'name' | 'type'>): boolean {
  return getImageFormat(file) !== undefined
}

export function isExportFormat(format: ImageFormat): format is ExportFormat {
  return IMAGE_FORMATS[format].exportable
}

export function getFormatMeta(format: ImageFormat): ImageFormatMeta {
  return IMAGE_FORMATS[format]
}

export function getFormatLabel(format: ImageFormat): string {
  return IMAGE_FORMATS[format].label
}

export function getFormatMime(format: ImageFormat): string {
  return IMAGE_FORMATS[format].mime
}

export function getFormatExtension(format: ImageFormat): string {
  return IMAGE_FORMATS[format].extension
}

export function canPreviewFormat(format: ImageFormat | undefined): boolean {
  return format ? IMAGE_FORMATS[format].previewable : false
}

export function getOutputName(fileName: string, options: ImageConversionOptions): string {
  const extension = getFileExtension(fileName)
  const baseName = extension ? fileName.slice(0, -(extension.length + 1)) : fileName
  const safeBaseName = baseName.trim() || 'image'
  const suffix = options.operation === 'convert'
    ? 'converted'
    : options.compressionMode === 'lossless' ? 'lossless' : `q${options.quality}`
  return `${safeBaseName}-${suffix}.${getFormatExtension(options.targetFormat)}`
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes === 0) return '0 B'

  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** unitIndex
  return `${value.toFixed(unitIndex === 0 ? 0 : decimals)} ${units[unitIndex]}`
}

export function getSizeChange(originalSize: number, resultSize: number): number {
  if (originalSize <= 0) return 0
  return Math.round(((originalSize - resultSize) / originalSize) * 100)
}

export function createTaskId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}