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
import { createTaskId, isSameFile, LARGE_FILE_THRESHOLD, splitDuplicateFiles } from '../utils/file'
import {
  PDF_LARGE_FILE_THRESHOLD,
  getBatchDisplayName,
  getPdfErrorMessage,
  planPdfUpload,
} from '../utils/pdf'
import type { PdfInputKind } from '../utils/pdf'
import { drainPendingTasks, revokeTaskObjectUrls } from './taskQueue'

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

const DEFAULT_ICON: Record<PdfOperation, string> = {
  'images-to-pdf': 'lucide:images',
  'pdf-to-images': 'lucide:file-text',
  merge: 'lucide:files',
  split: 'lucide:file-text',
}

/** 图片转 PDF 与 PDF 合并为批次任务：新文件追加到最后一个待处理的批次中 */
function appendBatchTask(list: PdfTask[], operation: 'images-to-pdf' | 'merge', files: File[]): void {
  const addedSize = files.reduce((sum, file) => sum + file.size, 0)
  const pendingBatch = [...list].reverse().find((task) => task.status === 'pending' && task.isBatch)
  if (pendingBatch) {
    pendingBatch.files.push(...files)
    pendingBatch.size += addedSize
    pendingBatch.name = getBatchDisplayName(operation, pendingBatch.files)
    return
  }
  list.push({
    id: createTaskId(),
    module: 'pdf',
    files: [...files],
    name: getBatchDisplayName(operation, files),
    size: addedSize,
    type: operation === 'merge' ? 'application/pdf' : files[0]?.type || 'image/*',
    status: 'pending',
    progress: 0,
    addedAt: Date.now(),
    operation,
    isBatch: true,
    icon: DEFAULT_ICON[operation],
  })
}

/** 输入类型为 PDF 的功能：这些功能之间切换时已上传的 PDF 直接沿用，无需重新上传 */
const PDF_KIND_OPERATIONS: PdfOperation[] = ['pdf-to-images', 'merge', 'split']

function isPdfKindOperation(operation: PdfOperation): boolean {
  return operation !== 'images-to-pdf'
}

function createSinglePdfTask(file: File, operation: PdfOperation): PdfTask {
  return {
    id: createTaskId(),
    module: 'pdf',
    files: [file],
    name: file.name,
    size: file.size,
    type: file.type || 'application/pdf',
    status: 'pending',
    progress: 0,
    addedAt: Date.now(),
    operation,
    icon: DEFAULT_ICON[operation],
  }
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
    /**
     * 当前功能下未完成任务（待处理 / 处理中）锁定的输入类型。
     * 只看当前功能的任务队列：切换功能即进入该功能的初始状态，不会被其他功能里隐藏的任务锁住；
     * 当前功能的任务全部完成或被取消后自动变为 undefined，恢复为可上传任意支持类型的初始状态。
     */
    activeInputKind(state): PdfInputKind | undefined {
      const hasUnfinished = state.tasksByOperation[state.operation].some(
        (task) => task.status === 'pending' || task.status === 'processing',
      )
      if (!hasUnfinished) return undefined
      return state.operation === 'images-to-pdf' ? 'image' : 'pdf'
    },
    hasTasks: (state) => Object.values(state.tasksByOperation).some((tasks) => tasks.length > 0),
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
      // 统一上传入口：初始状态允许任意支持类型并自动切换功能；同一任务下只接收同类型文件
      // 先按文件类型确定目标功能并切换（同类型 PDF 功能之间切换会沿用已上传的 PDF）
      let plan = planPdfUpload(files, this.operation, this.activeInputKind)
      if (plan.operation && plan.operation !== this.operation) {
        this.setOperation(plan.operation)
        // 切换功能后当前锁定的输入类型可能变化（如 PDF 任务迁移后重新锁定），需按新状态重新规划
        plan = planPdfUpload(files, this.operation, this.activeInputKind)
      }
      // 同一文件检查仅针对当前输入类型对应的任务，避免被另一类型里隐藏的任务误判为重复
      const existingFiles = (this.operation === 'images-to-pdf'
        ? this.tasksByOperation['images-to-pdf']
        : PDF_KIND_OPERATIONS.flatMap((operation) => this.tasksByOperation[operation])
      ).flatMap((task) => task.files)
      const candidates = [...plan.images, ...plan.pdfs]
      const { fresh, duplicates } = splitDuplicateFiles(candidates, existingFiles)
      const freshFiles = new Set(fresh)
      const images = plan.images.filter((file) => freshFiles.has(file))
      const pdfs = plan.pdfs.filter((file) => freshFiles.has(file))

      const result: PdfAddFilesResult = {
        accepted: 0,
        rejected: plan.rejected.map((file) => file.name),
        mismatched: plan.mismatched.map((file) => file.name),
        duplicates: duplicates.map((file) => file.name),
        largeFiles: [],
        imageCount: 0,
        pdfCount: 0,
      }

      for (const file of images) {
        if (file.size >= LARGE_FILE_THRESHOLD) result.largeFiles.push(file.name)
      }
      for (const file of pdfs) {
        if (file.size >= PDF_LARGE_FILE_THRESHOLD) result.largeFiles.push(file.name)
      }

      if (images.length > 0) {
        appendBatchTask(this.tasksByOperation['images-to-pdf'], 'images-to-pdf', images)
        result.imageCount = images.length
      }

      if (pdfs.length > 0) {
        const list = this.tasksByOperation[plan.pdfOperation]
        if (plan.pdfOperation === 'merge') {
          appendBatchTask(list, 'merge', pdfs)
        } else {
          for (const file of pdfs) list.push(createSinglePdfTask(file, plan.pdfOperation))
        }
        result.pdfCount = pdfs.length
      }

      result.accepted = result.imageCount + result.pdfCount
      return result
    },

    /**
     * 切换功能视图。operation 既是当前功能页签，也是任务列表的分区键：
     * - 所有切换必须经过本 action，处理中锁定（直接返回，保持原功能）；
     * - PDF 相关的三个功能输入类型相同，切换时把已上传的 PDF 重新整理到目标功能并重置为待处理；
     * - 切到图片转 PDF 或从图片功能切回时按文件类型分开保留。
     */
    setOperation(next: PdfOperation): void {
      if (next === this.operation || this.isProcessing) return
      this.operation = next
      if (isPdfKindOperation(next)) this.migratePdfTasks(next)
    },

    migratePdfTasks(target: PdfOperation): void {
      const files: File[] = []
      for (const operation of PDF_KIND_OPERATIONS) {
        for (const task of this.tasksByOperation[operation]) {
          for (const file of task.files) {
            if (!files.some((item) => isSameFile(item, file))) files.push(file)
          }
          revokeTaskObjectUrls(task)
        }
        this.tasksByOperation[operation] = []
      }
      if (files.length === 0) return
      if (target === 'merge') {
        appendBatchTask(this.tasksByOperation.merge, 'merge', files)
        return
      }
      for (const file of files) this.tasksByOperation[target].push(createSinglePdfTask(file, target))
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

    async processTask(operation: PdfOperation, id: string): Promise<void> {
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

        const previewUrl = result.previewBlob ? URL.createObjectURL(result.previewBlob) : undefined
        Object.assign(task, {
          status: 'success',
          progress: 100,
          resultBlob: result.blob,
          resultSize: result.blob.size,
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

    removeTask(id: string, fileIndex?: number): void {
      const list = this.tasksByOperation[this.operation]
      const task = list.find((item) => item.id === id)
      if (!task || task.status === 'processing') return

      // 批次任务按源文件逐行展示：传入 fileIndex 时只移除该文件，任务中仍有其他文件时保留任务
      if (
        fileIndex !== undefined
        && Number.isInteger(fileIndex)
        && fileIndex >= 0
        && fileIndex < task.files.length
        && task.files.length > 1
      ) {
        task.files.splice(fileIndex, 1)
        task.size = task.files.reduce((sum, item) => sum + item.size, 0)
        task.type = task.operation === 'merge' ? 'application/pdf' : task.files[0]?.type || 'image/*'
        if (task.isBatch) task.name = getBatchDisplayName(task.operation, task.files)
        // 源文件已变化，旧结果不再对应当前输入，需要重新处理
        revokeTaskObjectUrls(task)
        Object.assign(task, {
          status: 'pending',
          progress: 0,
          error: undefined,
          resultBlob: undefined,
          resultSize: undefined,
          outputName: undefined,
          note: undefined,
          options: undefined,
          icon: DEFAULT_ICON[task.operation],
        })
        return
      }

      list.splice(list.indexOf(task), 1)
      revokeTaskObjectUrls(task)
      // 取消任务后若模块内已没有任何任务，恢复到初始功能
      if (!this.hasTasks) this.operation = 'images-to-pdf'
    },

    clearTasks(): void {
      if (this.isProcessing) return
      const list = this.tasksByOperation[this.operation]
      for (const task of list) revokeTaskObjectUrls(task)
      this.tasksByOperation[this.operation] = []
      // 清空后若模块内已没有任何任务，恢复到初始功能
      if (!this.hasTasks) this.operation = 'images-to-pdf'
    },
  },
})