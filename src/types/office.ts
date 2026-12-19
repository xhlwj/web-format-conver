import type { AddFilesResult, TaskBase } from './task'

export type OfficeOperation = 'table' | 'docx'
export type OfficeTableFormat = 'xlsx' | 'csv' | 'json'
export type OfficeDocxFormat = 'html' | 'txt' | 'markdown'
export type OfficeWordSourceFormat = 'docx' | 'doc'
export type OfficeTableSourceFormat = 'xlsx' | 'xls' | 'csv' | 'json'

export interface OfficeTaskOptions {
  operation: OfficeOperation
  tableFormat: OfficeTableFormat
  docxFormat: OfficeDocxFormat
}

export interface OfficeAddFilesResult extends AddFilesResult {
  /** 本次成功加入「表格互转」的表格文件数量 */
  tableCount: number
  /** 本次成功加入「Word 转文本」的 Word 文档数量 */
  docxCount: number
  /** 与当前任务类型不同、被忽略的文件名 */
  mismatched: string[]
}

export interface OfficeTask extends TaskBase {
  module: 'office'
  file: File
  options?: OfficeTaskOptions
}

export interface OfficeConversionResult {
  blob: Blob
  outputName: string
  note: string
  icon: string
}

export interface OfficeTableWorkerRequest {
  data: ArrayBuffer
  sourceName: string
  sourceFormat: OfficeTableSourceFormat
  target: OfficeTableFormat
}

export type OfficeTableWorkerResponse =
  | { type: 'progress'; progress: number }
  | {
      type: 'result'
      data: ArrayBuffer
      outputName: string
      mime: string
      note: string
      icon: string
    }
  | { type: 'error'; message: string }

export interface DocxWorkerRequest {
  data: ArrayBuffer
  target: OfficeDocxFormat
  sourceName: string
  sourceFormat: OfficeWordSourceFormat
}

export type DocxWorkerResponse =
  | { type: 'progress'; progress: number }
  | {
      type: 'result'
      content: string
      warnings: number
      sourceFormat: OfficeWordSourceFormat
    }
  | { type: 'error'; message: string }