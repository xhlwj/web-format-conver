import type { TaskBase } from './task'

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

export interface ImageConversionOptions {
  operation: ImageOperation
  targetFormat: ImageFormat
  compressionMode: CompressionMode
  quality: number
}

export interface ConversionTask extends TaskBase {
  module: 'image'
  file: File
  options?: ImageConversionOptions
  /** 图片结果预览地址（可预览格式时生成，释放见 stores/taskQueue） */
  resultUrl?: string
  losslessGuaranteed?: boolean
}

export interface ImageWorkerRequest {
  type: 'convert'
  file: File
  options: ImageConversionOptions
}

export interface PdfImagePreparationRequest {
  type: 'prepare-pdf-image'
  file: File
}

export type ImageWorkerMessage = ImageWorkerRequest | PdfImagePreparationRequest

/** 图片转 PDF 的预处理结果（已转为 JPEG 字节流）。 */
export interface PdfImagePreparationResult {
  type: 'pdf-image'
  data: ArrayBuffer
  width: number
  height: number
}

export type ImageWorkerResponse =
  | { type: 'progress'; progress: number }
  | {
      type: 'result'
      blob: Blob
      outputName: string
      losslessGuaranteed: boolean
    }
  | PdfImagePreparationResult
  | { type: 'error'; message: string }