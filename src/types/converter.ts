export type ImageFormat =
  | 'jpeg'
  | 'png'
  | 'webp'
  | 'avif'
  | 'gif'
  | 'bmp'
  | 'tiff'
  | 'ico'
  | 'svg'
  | 'heic'

/** 可作为“格式转换”目标输出的格式（SVG、HEIC 仅支持作为输入）。 */
export type ExportFormat = Exclude<ImageFormat, 'svg' | 'heic'>
export type ImageOperation = 'convert' | 'compress'
export type CompressionMode = 'lossless' | 'lossy'
export type TaskStatus = 'pending' | 'processing' | 'success' | 'error'
export type ModuleKey = 'image' | 'pdf' | 'office' | 'audio'

export interface SegmentOption<T extends string = string> {
  value: T
  label: string
  description?: string
  icon?: string
}

export interface ImageConversionOptions {
  operation: ImageOperation
  targetFormat: ImageFormat
  compressionMode: CompressionMode
  quality: number
}

export interface TaskDisplayExtras {
  /** 结果区缩略图（PDF 转图片用首张页面图） */
  previewUrl?: string
  /** 结果 / 待处理行的图标（未设置时图片任务默认使用图片图标） */
  icon?: string
  /** 状态下方的补充说明，如“共 5 页”“高质量重编码” */
  note?: string
}

export interface ConversionTask extends TaskDisplayExtras {
  id: string
  file: File
  name: string
  size: number
  type: string
  status: TaskStatus
  progress: number
  addedAt: number
  options?: ImageConversionOptions
  resultBlob?: Blob
  resultSize?: number
  resultUrl?: string
  outputName?: string
  error?: string
  losslessGuaranteed?: boolean
}

export interface AddFilesResult {
  accepted: number
  rejected: string[]
  largeFiles: string[]
}

export interface ImageWorkerRequest {
  file: File
  options: ImageConversionOptions
}

export type ImageWorkerResponse =
  | { type: 'progress'; progress: number }
  | {
      type: 'result'
      blob: Blob
      outputName: string
      losslessGuaranteed: boolean
    }
  | { type: 'error'; message: string }