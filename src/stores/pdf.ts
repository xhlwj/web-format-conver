import { defineStore } from 'pinia'
import {
  convertImagesToPdf,
  mergePdfs,
  pdfToImages,
  splitPdf,
} from '../services/pdfConverter'
import type {
  PdfAddFilesResult,
  PdfConversionResult,
  PdfImageMargin,
  PdfImageOutputFormat,
  PdfOperation,
  PdfPageSize,
  PdfRenderScale,
  PdfSplitMode,
  PdfTask,
  PdfToolOptions,
} from '../types/pdf'
import { createTaskId, isSupportedImage, LARGE_FILE_THRESHOLD } from '../utils/file'
import {
  PDF_LARGE_FILE_THRESHOLD,
  getBatchDisplayName,
  getPdfErrorMessage,
  isSupportedPdf,
} from '../utils/pdf'

interface PdfState {
  operation: PdfOperation
  pageSize: PdfPageSize
  margin: PdfImageMargin
  imageFormat: PdfImageOutputFormat
  scale: PdfRenderScale
  splitMode: PdfSplitMode
  splitEvery: number
  splitRanges: string
  tasksByOperation: Record<PdfOperation, PdfTask[]>
  isProcessing: boolean
}

function createEmptyTaskMap(): Record<PdfOperation, PdfTask[]> {
  return {
    'images-to-pdf': [],
    'pdf-to-images': [],
    merge: [],
    split: [],
  }
}

function revokeTaskUrls(task: PdfTask): void {
  if (task.resultUrl) {
    URL.revokeObjectURL(task.resultUrl)
    task.resultUrl = undefined
  }
  if (task.previewUrl) {
    URL.revokeObjectURL(task.previewUrl)
    task.previewUrl = undefined
  }
}

const DEFAULT_ICON: Record<PdfOperation, string> = {
  'images-to-pdf': 'lucide:images',
  'pdf-to-images': 'lucide:file-text',
  merge: 'lucide:files',
  split: 'lucide:file-text',
}

export const usePdfStore = defineStore('pdf', {
  state: (): PdfState => ({
    operation: 'images-to-pdf',
    pageSize: 'a4',
    margin: 'small',
    imageFormat: 'png',
    scale: 2,
    splitMode: 'every',
    splitEvery: 2,
    splitRanges: '',
    tasksByOperation: createEmptyTaskMap(),
    isProcessing: false,
  }),

  getters: {
    currentTasks: (state) => state.tasksByOperation[state.operation],
  },

  actions: {
    getOptions(operation?: PdfOperation): PdfToolOptions {
      return {
        operation: operation ?? this.operation,
        pageSize: this.pageSize,
        margin: this.margin,
        imageFormat: this.imageFormat,
        scale: this.scale,
        splitMode: this.splitMode,
        splitEvery: this.splitEvery,
        splitRanges: this.splitRanges,
      }
    },

    addFiles(fileList: File[] | FileList): PdfAddFilesResult {
      const files = Array.from(fileList)
      const operation = this.operation
      const result: PdfAddFilesResult = { accepted: 0, rejected: [], largeFiles: [] }
      const list = this.tasksByOperation[operation]
      const largeThreshold = operation === 'images-to-pdf' ? LARGE_FILE_THRESHOLD : PDF_LARGE_FILE_THRESHOLD

      const validate = (file: File): boolean => {
        const supported = operation === 'images-to-pdf' ? isSupportedImage(file) : isSupportedPdf(file)
        if (!supported) {
          result.rejected.push(file.name)
          return false
        }
        if (file.size >= largeThreshold) result.largeFiles.push(file.name)
        return true
      }

      if (operation === 'images-to-pdf' || operation === 'merge') {
        const acceptedFiles = files.filter(validate)
        if (acceptedFiles.length > 0) {
          const addedSize = acceptedFiles.reduce((sum, file) => sum + file.size, 0)
          const pendingBatch = [...list].reverse().find((task) => task.status === 'pending' && task.isBatch)
          if (pendingBatch) {
            pendingBatch.files.push(...acceptedFiles)
            pendingBatch.size += addedSize
            pendingBatch.name = getBatchDisplayName(operation, pendingBatch.files)
          } else {
            list.push({
              id: createTaskId(),
              files: acceptedFiles,
              name: getBatchDisplayName(operation, acceptedFiles),
              size: addedSize,
              type: operation === 'merge' ? 'application/pdf' : acceptedFiles[0].type || 'image/*',
              status: 'pending',
              progress: 0,
              addedAt: Date.now(),
              operation,
              isBatch: true,
              icon: DEFAULT_ICON[operation],
            })
          }
          result.accepted = acceptedFiles.length
        }
        return result
      }

      for (const file of files) {
        if (!validate(file)) continue
        list.push({
          id: createTaskId(),
          files: [file],
          name: file.name,
          size: file.size,
          type: file.type || 'application/pdf',
          status: 'pending',
          progress: 0,
          addedAt: Date.now(),
          operation,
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

    async processTask(operation: PdfOperation, id: string): Promise<void> {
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
      })

      const onProgress = (progress: number) => {
        task.progress = Math.min(99, Math.max(task.progress, Math.round(progress)))
      }

      try {
        let result: PdfConversionResult
        if (operation === 'images-to-pdf') {
          result = await convertImagesToPdf(task.files, options, onProgress)
        } else if (operation === 'pdf-to-images') {
          result = await pdfToImages(task.files[0], options, onProgress)
        } else if (operation === 'merge') {
          result = await mergePdfs(task.files, onProgress)
        } else {
          result = await splitPdf(task.files[0], options, onProgress)
        }

        const resultUrl = URL.createObjectURL(result.blob)
        const previewUrl = result.previewBlob ? URL.createObjectURL(result.previewBlob) : undefined
        Object.assign(task, {
          status: 'success',
          progress: 100,
          resultBlob: result.blob,
          resultSize: result.blob.size,
          resultUrl,
          previewUrl,
          outputName: result.outputName,
          note: result.note,
          icon: result.icon ?? DEFAULT_ICON[operation],
        })
      } catch (error) {
        Object.assign(task, {
          status: 'error',
          progress: 0,
          error: getPdfErrorMessage(error, 'PDF 处理失败，请重试'),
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