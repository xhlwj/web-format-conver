import type { AudioTask } from './audio'
import type { ConversionTask } from './converter'
import type { OfficeTask } from './office'
import type { PdfTask } from './pdf'
import type { ModuleKey } from './task'

/** 任务列表中可展示的任意模块任务。 */
export type WorkspaceTask = ConversionTask | PdfTask | OfficeTask | AudioTask

/** 上传区配置：各模块只负责提供文案与接受格式，渲染由 UploadZone 统一完成。 */
export interface UploadZoneConfig {
  accept: string
  icon: string
  title: string
  activeTitle: string
  hint: string
  formats: string[]
  ariaLabel: string
}

/** 工作区公共队列操作：四个模块的 store 都实现同一组方法。 */
export interface WorkspaceQueueActions {
  clearTasks: () => void
  retryTask: (id: string) => void
  removeTask: (id: string) => void
}

export type WorkspaceVariant = ModuleKey