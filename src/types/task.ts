/** 跨模块共享的任务 / 工作区基础类型（不依赖任何具体模块）。 */

export type TaskStatus = 'pending' | 'processing' | 'success' | 'error'
export type ModuleKey = 'image' | 'pdf' | 'office' | 'audio'

export interface SegmentOption<T extends string = string> {
  value: T
  label: string
  description?: string
  icon?: string
}

export interface TaskDisplayExtras {
  /** 结果区缩略图（PDF 转图片用首张页面图） */
  previewUrl?: string
  /** 结果 / 待处理行的图标（未设置时图片任务默认使用图片图标） */
  icon?: string
  /** 状态下方的补充说明，如“共 5 页”“高质量重编码” */
  note?: string
}

export interface AddFilesResult {
  accepted: number
  rejected: string[]
  /** 与任务列表中已有文件重复、被跳过的文件名 */
  duplicates: string[]
  largeFiles: string[]
}

/** 任务公共字段；`module` 为判别字段，联合类型可据此安全收窄。 */
export interface TaskBase extends TaskDisplayExtras {
  id: string
  module: ModuleKey
  name: string
  size: number
  type: string
  status: TaskStatus
  progress: number
  addedAt: number
  resultBlob?: Blob
  resultSize?: number
  outputName?: string
  error?: string
}