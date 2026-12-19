import { defineStore } from 'pinia'
import { convertImage } from '../services/imageConverter'
import type {
  CompressionMode,
  ConversionTask,
  ExportFormat,
  ImageConversionOptions,
  ImageOperation,
} from '../types/converter'
import type { AddFilesResult } from '../types/task'
import { getErrorMessage } from '../utils/error'
import {
  createTaskId,
  getImageFormat,
  getOutputName,
  isSameFile,
  isSupportedImage,
  LARGE_FILE_THRESHOLD,
} from '../utils/file'
import { drainPendingTasks, revokeTaskObjectUrls } from './taskQueue'

interface ConverterState {
  tasks: ConversionTask[]
  operationMode: ImageOperation
  targetFormat: ExportFormat
  compressionMode: CompressionMode
  quality: number
  isProcessing: boolean
}

export const useConverterStore = defineStore('converter', {
  state: (): ConverterState => ({
    tasks: [],
    operationMode: 'convert',
    targetFormat: 'webp',
    compressionMode: 'lossless',
    quality: 80,
    isProcessing: false,
  }),

  getters: {
    pendingCount: (state) => state.tasks.filter((task) => task.status === 'pending').length,
  },

  actions: {
    addFiles(fileList: File[] | FileList): AddFilesResult {
      const files = Array.from(fileList)
      const result: AddFilesResult = { accepted: 0, rejected: [], duplicates: [], largeFiles: [] }
      const seenFiles = this.tasks.map((task) => task.file)

      for (const file of files) {
        if (!isSupportedImage(file)) {
          result.rejected.push(file.name)
          continue
        }
        if (seenFiles.some((item) => isSameFile(item, file))) {
          result.duplicates.push(file.name)
          continue
        }
        seenFiles.push(file)

        this.tasks.push({
          id: createTaskId(),
          module: 'image',
          file,
          name: file.name,
          size: file.size,
          type: file.type,
          status: 'pending',
          progress: 0,
          addedAt: Date.now(),
        })
        result.accepted += 1
        if (file.size >= LARGE_FILE_THRESHOLD) result.largeFiles.push(file.name)
      }
      return result
    },

    async processQueue(): Promise<void> {
      if (this.isProcessing) return
      this.isProcessing = true

      try {
        await drainPendingTasks(() => this.tasks, (id) => this.processTask(id))
      } finally {
        this.isProcessing = false
      }
    },

    async processTask(id: string): Promise<void> {
      const task = this.tasks.find((item) => item.id === id)
      if (!task || task.status === 'processing') return

      revokeTaskObjectUrls(task)
      const options: ImageConversionOptions = {
        operation: this.operationMode,
        // 压缩保留原格式；格式转换才使用用户选择的目标格式。
        targetFormat: this.operationMode === 'convert'
          ? this.targetFormat
          : getImageFormat(task.file) ?? 'png',
        compressionMode: this.operationMode === 'compress' ? this.compressionMode : 'lossless',
        quality: this.operationMode === 'compress' ? this.quality : 100,
      }

      Object.assign(task, {
        status: 'processing',
        progress: 0,
        error: undefined,
        resultBlob: undefined,
        resultSize: undefined,
        resultUrl: undefined,
        outputName: getOutputName(task.name, options),
        losslessGuaranteed: undefined,
        options,
      })

      try {
        const result = await convertImage(task.file, options, (progress) => {
          task.progress = progress
        })
        const resultUrl = URL.createObjectURL(result.blob)
        Object.assign(task, {
          status: 'success',
          progress: 100,
          resultBlob: result.blob,
          resultSize: result.blob.size,
          resultUrl,
          outputName: result.outputName,
          losslessGuaranteed: result.losslessGuaranteed,
        })
      } catch (error) {
        Object.assign(task, {
          status: 'error',
          progress: 0,
          error: getErrorMessage(error, '处理失败，请重试'),
        })
      }
    },

    async retryTask(id: string): Promise<void> {
      const task = this.tasks.find((item) => item.id === id)
      if (!task || task.status !== 'error') return
      task.status = 'pending'
      task.error = undefined
      await this.processQueue()
    },

    removeTask(id: string): void {
      const index = this.tasks.findIndex((task) => task.id === id)
      if (index < 0 || this.tasks[index].status === 'processing') return
      const [task] = this.tasks.splice(index, 1)
      revokeTaskObjectUrls(task)
    },

    clearTasks(): void {
      if (this.isProcessing) return
      for (const task of this.tasks) revokeTaskObjectUrls(task)
      this.tasks = []
    },
  },
})
