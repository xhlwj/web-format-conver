import { defineStore } from 'pinia'
import { convertDocx, convertTable } from '../services/officeConverter'
import type { AddFilesResult } from '../types/converter'
import type {
  OfficeDocxFormat,
  OfficeOperation,
  OfficeTableFormat,
  OfficeTask,
  OfficeTaskOptions,
} from '../types/office'
import { createTaskId } from '../utils/file'
import {
  OFFICE_LARGE_FILE_THRESHOLD,
  getOfficeErrorMessage,
  isSupportedOfficeFile,
} from '../utils/office'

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

function revokeTaskUrls(task: OfficeTask): void {
  if (task.resultUrl) {
    URL.revokeObjectURL(task.resultUrl)
    task.resultUrl = undefined
  }
  if (task.previewUrl) {
    URL.revokeObjectURL(task.previewUrl)
    task.previewUrl = undefined
  }
}

const DEFAULT_ICON: Record<OfficeOperation, string> = {
  table: 'lucide:sheet',
  docx: 'lucide:file-text',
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
  },

  actions: {
    getOptions(operation?: OfficeOperation): OfficeTaskOptions {
      return {
        operation: operation ?? this.operation,
        tableFormat: this.tableFormat,
        docxFormat: this.docxFormat,
      }
    },

    addFiles(fileList: File[] | FileList): AddFilesResult {
      const files = Array.from(fileList)
      const operation = this.operation
      const result: AddFilesResult = { accepted: 0, rejected: [], largeFiles: [] }
      const list = this.tasksByOperation[operation]

      for (const file of files) {
        if (!isSupportedOfficeFile(operation, file)) {
          result.rejected.push(file.name)
          continue
        }
        if (file.size >= OFFICE_LARGE_FILE_THRESHOLD) result.largeFiles.push(file.name)
        list.push({
          id: createTaskId(),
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
        })
        result.accepted += 1
      }
      return result
    },

    async processQueue(): Promise<void> {
      if (this.isProcessing) return
      const operation = this.operation
      this.isProcessing = true
      try {
        let nextTask = this.tasksByOperation[operation].find((task) => task.status === 'pending')
        while (nextTask) {
          await this.processTask(operation, nextTask.id)
          nextTask = this.tasksByOperation[operation].find((task) => task.status === 'pending')
        }
      } finally {
        this.isProcessing = false
      }
    },

    async processTask(operation: OfficeOperation, id: string): Promise<void> {
      const task = this.tasksByOperation[operation].find((item) => item.id === id)
      if (!task || task.status === 'processing') return

      revokeTaskUrls(task)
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
      revokeTaskUrls(task)
    },

    clearTasks(): void {
      if (this.isProcessing) return
      const list = this.tasksByOperation[this.operation]
      for (const task of list) revokeTaskUrls(task)
      this.tasksByOperation[this.operation] = []
    },
  },
})