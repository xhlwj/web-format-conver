import type { AddFilesResult, TaskBase } from './task'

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

export interface PdfTask extends TaskBase {
  module: 'pdf'
  /** 单文件任务只有一项；图片转 PDF / PDF 合并的批次任务包含多个文件 */
  files: File[]
  operation: PdfOperation
  /** 批次任务：多张图片合成一个 PDF，或多个 PDF 合并为一个 PDF */
  isBatch?: boolean
  options?: PdfToolOptions
}

export interface PdfAddFilesResult extends AddFilesResult {
  /** 本次成功加入「图片转 PDF」的图片数量 */
  imageCount: number
  /** 本次成功加入 PDF 相关功能的 PDF 数量 */
  pdfCount: number
  /** 与当前任务类型不同、被忽略的文件名 */
  mismatched: string[]
}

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
  | {
      type: 'pdf-to-images'
      data: ArrayBuffer
      baseName: string
      imageFormat: PdfImageOutputFormat
      scale: PdfRenderScale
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