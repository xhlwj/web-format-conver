import { defineStore } from 'pinia'
import { convertDocx, convertTable } from '../services/officeConverter'
import type {
  OfficeAddFilesResult,
  OfficeDocxFormat,
  OfficeOperation,
  OfficeTableFormat,
  OfficeTask,
  OfficeTaskOptions,
} from '../types/office'
import { createTaskId, splitDuplicateFiles } from '../utils/file'
import {
  OFFICE_LARGE_FILE_THRESHOLD,
  getOfficeErrorMessage,
  planOfficeUpload,
} from '../utils/office'
import { drainPendingTasks, revokeTaskObjectUrls } from './taskQueue'

interface OfficeState {
  operation: OfficeOperation
  tableFormat: OfficeTableFormat
  docxFormat: OfficeDocxFormat
  tasksByOperation: Record<OfficeOperation, OfficeTask[]>
  isProcessing: boolean
}

function createEmptyTaskMap(): Record<OfficeOperation, OfficeTask[]> {
  return {
    table: [],
    docx: [],
  }
}

const DEFAULT_ICON: Record<OfficeOperation, string> = {
  table: 'lucide:sheet',
  docx: 'lucide:file-text',
}

function createOfficeTask(operation: OfficeOperation, file: File): OfficeTask {
  return {
    id: createTaskId(),
    module: 'office',
    file,
    name: file.name,
    size: file.size,
    type: file.type || (operation === 'docx'
      ? (file.name.toLowerCase().endsWith('.doc') ? 'application/msword' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
      : ''),
    status: 'pending',
    progress: 0,
    addedAt: Date.now(),
    icon: DEFAULT_ICON[operation],
  }
}

export const useOfficeStore = defineStore('office', {
  state: (): OfficeState => ({
    operation: 'table',
    tableFormat: 'xlsx',
    docxFormat: 'html',
    tasksByOperation: createEmptyTaskMap(),
    isProcessing: false,
  }),

  getters: {
    currentTasks: (state) => state.tasksByOperation[state.operation],
    /**
     * 当前功能下未完成任务（待处理 / 处理中）锁定的输入类型。
     * 只看当前功能的任务队列：切换功能即进入该功能的初始状态，不会被其他功能里隐藏的任务锁住；
     * 当前功能的任务全部完成或被取消后自动变为 undefined，恢复为可上传任意支持类型的初始状态。
     */
    activeInputKind(state): OfficeOperation | undefined {
      const hasUnfinished = state.tasksByOperation[state.operation].some(
        (task) => task.status === 'pending' || task.status === 'processing',
      )
      return hasUnfinished ? state.operation : undefined
    },
    hasTasks: (state) => state.tasksByOperation.table.length > 0 || state.tasksByOperation.docx.length > 0,
  },

  actions: {
    /**
     * 切换功能视图。operation 既是当前功能页签，也是任务列表的分区键：
     * - 所有切换必须经过本 action，处理中锁定；
     * - 表格与 Word 输入类型不同，切换只切换展示的队列，各自的已上传任务保留在原分区。
     */
    setOperation(next: OfficeOperation): void {
      if (next === this.operation || this.isProcessing) return
      this.operation = next
    },

    getOptions(operation?: OfficeOperation): OfficeTaskOptions {
      return {
        operation: operation ?? this.operation,
        tableFormat: this.tableFormat,
        docxFormat: this.docxFormat,
      }
    },

    addFiles(fileList: File[] | FileList): OfficeAddFilesResult {
      const files = Array.from(fileList)
      // 同一文件已在任意任务中时跳过，避免重复上传
      const existingFiles = Object.values(this.tasksByOperation)
        .flatMap((tasks) => tasks.map((task) => task.file))
      const { fresh, duplicates } = splitDuplicateFiles(files, existingFiles)
      // 统一上传入口：初始状态允许任意支持类型并自动切换功能；同一任务下只接收同类型文件
      const plan = planOfficeUpload(fresh, this.activeInputKind)
      const result: OfficeAddFilesResult = {
        accepted: 0,
        rejected: plan.rejected.map((file) => file.name),
        mismatched: plan.mismatched.map((file) => file.name),
        duplicates: duplicates.map((file) => file.name),
        largeFiles: [],
        tableCount: 0,
        docxCount: 0,
      }

      for (const file of plan.table) {
        if (file.size >= OFFICE_LARGE_FILE_THRESHOLD) result.largeFiles.push(file.name)
        this.tasksByOperation.table.push(createOfficeTask('table', file))
      }
      for (const file of plan.docx) {
        if (file.size >= OFFICE_LARGE_FILE_THRESHOLD) result.largeFiles.push(file.name)
        this.tasksByOperation.docx.push(createOfficeTask('docx', file))
      }

      result.tableCount = plan.table.length
      result.docxCount = plan.docx.length
      result.accepted = result.tableCount + result.docxCount
      if (plan.operation) this.setOperation(plan.operation)
      return result
    },

    async processQueue(): Promise<void> {
      if (this.isProcessing) return
      const operation = this.operation
      this.isProcessing = true
      try {
        await drainPendingTasks(
          () => this.tasksByOperation[operation],
          (id) => this.processTask(operation, id),
        )
      } finally {
        this.isProcessing = false
      }
    },

    async processTask(operation: OfficeOperation, id: string): Promise<void> {
      const task = this.tasksByOperation[operation].find((item) => item.id === id)
      if (!task || task.status === 'processing') return

      revokeTaskObjectUrls(task)
      const options = this.getOptions(operation)
      Object.assign(task, {
        status: 'processing',
        progress: 0,
        error: undefined,
        resultBlob: undefined,
        resultSize: undefined,
        outputName: undefined,
        note: undefined,
        options,
        icon: DEFAULT_ICON[operation],
      })

      const onProgress = (progress: number) => {
        task.progress = Math.min(99, Math.max(task.progress, Math.round(progress)))
      }

      try {
        const result = operation === 'table'
          ? await convertTable(task.file, options, onProgress)
          : await convertDocx(task.file, options, onProgress)
        Object.assign(task, {
          status: 'success',
          progress: 100,
          resultBlob: result.blob,
          resultSize: result.blob.size,
          outputName: result.outputName,
          note: result.note,
          icon: result.icon,
        })
      } catch (error) {
        Object.assign(task, {
          status: 'error',
          progress: 0,
          error: getOfficeErrorMessage(error, '文档处理失败，请重试', operation),
        })
      }
    },

    async retryTask(id: string): Promise<void> {
      const task = this.tasksByOperation[this.operation].find((item) => item.id === id)
      if (!task || task.status !== 'error') return
      task.status = 'pending'
      task.error = undefined
      await this.processQueue()
    },

    removeTask(id: string): void {
      const list = this.tasksByOperation[this.operation]
      const index = list.findIndex((task) => task.id === id)
      if (index < 0 || list[index].status === 'processing') return
      const [task] = list.splice(index, 1)
      revokeTaskObjectUrls(task)
      // 取消任务后若模块内已没有任何任务，恢复到初始功能
      if (!this.hasTasks) this.operation = 'table'
    },

    clearTasks(): void {
      if (this.isProcessing) return
      const list = this.tasksByOperation[this.operation]
      for (const task of list) revokeTaskObjectUrls(task)
      this.tasksByOperation[this.operation] = []
      // 清空后若模块内已没有任何任务，恢复到初始功能
      if (!this.hasTasks) this.operation = 'table'
    },
  },
})