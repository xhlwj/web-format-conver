import type { AddFilesResult, TaskDisplayExtras, TaskStatus } from './converter'

export type PdfOperation = 'images-to-pdf' | 'pdf-to-images' | 'merge' | 'split'
export type PdfPageSize = 'a4' | 'original'
export type PdfImageMargin = 'none' | 'small' | 'medium' | 'large'
export type PdfImageOutputFormat = 'png' | 'jpeg' | 'webp'
export type PdfRenderScale = 1 | 2 | 3
export type PdfSplitMode = 'each' | 'every' | 'ranges'

export interface PdfToolOptions {
  operation: PdfOperation
  pageSize: PdfPageSize
  margin: PdfImageMargin
  imageFormat: PdfImageOutputFormat
  scale: PdfRenderScale
  splitMode: PdfSplitMode
  splitEvery: number
  splitRanges: string
}

export interface PdfTask extends TaskDisplayExtras {
  id: string
  /** 单文件任务只有一项；图片转 PDF / PDF 合并的批次任务包含多个文件 */
  files: File[]
  name: string
  size: number
  type: string
  status: TaskStatus
  progress: number
  addedAt: number
  operation: PdfOperation
  /** 批次任务：多张图片合成一个 PDF，或多个 PDF 合并为一个 PDF */
  isBatch?: boolean
  options?: PdfToolOptions
  resultBlob?: Blob
  resultSize?: number
  resultUrl?: string
  outputName?: string
  error?: string
}

export interface PdfAddFilesResult extends AddFilesResult {}

export interface PdfImagePayload {
  data: ArrayBuffer
  width: number
  height: number
}

export interface PdfOutputFile {
  name: string
  data: ArrayBuffer
}

export type PdfWorkerRequest =
  | {
      type: 'images-to-pdf'
      images: PdfImagePayload[]
      pageSize: PdfPageSize
      margin: PdfImageMargin
      outputName: string
    }
  | {
      type: 'merge'
      files: { name: string; data: ArrayBuffer }[]
      outputName: string
    }
  | {
      type: 'split'
      data: ArrayBuffer
      baseName: string
      splitMode: PdfSplitMode
      splitEvery: number
      splitRanges: string
    }

export type PdfWorkerResponse =
  | { type: 'progress'; progress: number }
  | {
      type: 'result'
      outputName: string
      files: PdfOutputFile[]
      pageCount: number
      note: string
    }
  | { type: 'error'; message: string }

export interface PdfConversionResult {
  blob: Blob
  outputName: string
  previewBlob?: Blob
  note?: string
  icon?: string
}