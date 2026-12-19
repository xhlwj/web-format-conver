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
  /** 源音频时长（秒），由浏览器元数据探测得到，用于预估输出大小 */
  sourceDuration?: number
  /** 源音频采样率（WAV 输入可直接解析），用于预估 WAV 输出大小 */
  sourceSampleRate?: number
  /** 源音频声道数（WAV 输入可直接解析），用于预估 WAV 输出大小 */
  sourceChannels?: number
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