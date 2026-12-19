import type { AddFilesResult, TaskDisplayExtras } from './converter'

export type AudioOutputFormat = 'mp3' | 'wav' | 'ogg' | 'aac'
export type AudioQuality = 'standard' | 'high' | 'max'
export type AudioInputFormat = 'mp3' | 'wav' | 'ogg' | 'aac' | 'm4a' | 'flac' | 'opus' | 'wma' | 'aiff' | 'amr'

export interface AudioTaskOptions {
  format: AudioOutputFormat
  quality: AudioQuality
}

export interface AudioTask extends TaskDisplayExtras {
  id: string
  file: File
  name: string
  size: number
  type: string
  status: 'pending' | 'processing' | 'success' | 'error'
  progress: number
  addedAt: number
  options?: AudioTaskOptions
  resultBlob?: Blob
  resultSize?: number
  resultUrl?: string
  outputName?: string
  error?: string
}

export interface AudioConversionResult {
  blob: Blob
  outputName: string
  note: string
  icon: string
}

export type AudioAddFilesResult = AddFilesResult