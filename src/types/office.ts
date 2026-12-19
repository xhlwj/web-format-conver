import type { AddFilesResult, TaskDisplayExtras } from './converter'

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

export type OfficeAddFilesResult = AddFilesResult

export interface OfficeTask extends TaskDisplayExtras {
  id: string
  file: File
  name: string
  size: number
  type: string
  status: 'pending' | 'processing' | 'success' | 'error'
  progress: number
  addedAt: number
  options?: OfficeTaskOptions
  resultBlob?: Blob
  resultSize?: number
  resultUrl?: string
  outputName?: string
  error?: string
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