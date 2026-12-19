import { useMessage } from 'naive-ui'
import { useAudioStore } from '../stores/audio'
import { useConverterStore } from '../stores/converter'
import { useOfficeStore } from '../stores/office'
import { usePdfStore } from '../stores/pdf'
import type { AddFilesResult, ModuleKey } from '../types/task'
import { getOfficeMismatchMessage, getOfficeUploadMessage } from '../utils/office'
import { getPdfMismatchMessage, getPdfUploadMessage } from '../utils/pdf'
import { getDuplicateFilesMessage } from '../utils/file'

interface UploadFeedbackResult extends AddFilesResult {
  mismatched?: string[]
}

interface UploadFeedbackOptions {
  successText?: string
  mismatchText?: string
  largeFileText: string
}

/**
 * 四个模块统一的上传 / 入队入口：负责调用对应 store、汇总 toast 提示。
 * 各工作区的 UploadZone 与全局拖拽都复用这里，避免同一套提示逻辑散落多份。
 */
export function useWorkspaceUpload(): (kind: ModuleKey, files: File[]) => void {
  const message = useMessage()
  const imageStore = useConverterStore()
  const pdfStore = usePdfStore()
  const officeStore = useOfficeStore()
  const audioStore = useAudioStore()

  function notify(result: UploadFeedbackResult, options: UploadFeedbackOptions): void {
    if (options.successText) message.success(options.successText)
    if (result.duplicates.length > 0) message.warning(getDuplicateFilesMessage(result.duplicates))
    if (result.mismatched?.length && options.mismatchText) message.warning(options.mismatchText)
    if (result.rejected.length > 0) {
      const preview = result.rejected.slice(0, 2).join('、')
      message.warning(`不支持：${preview}${result.rejected.length > 2 ? ` 等 ${result.rejected.length} 个文件` : ''}`)
    }
    if (result.largeFiles.length > 0) message.warning(options.largeFileText)
  }

  return function handleWorkspaceFiles(kind, files) {
    if (files.length === 0) return

    if (kind === 'image') {
      const result = imageStore.addFiles(files)
      notify(result, {
        successText: result.accepted > 0 ? `已添加 ${result.accepted} 个图片任务` : undefined,
        largeFileText: '检测到大文件，转换时可能占用较高内存',
      })
      return
    }

    if (kind === 'pdf') {
      const previousOperation = pdfStore.operation
      const result = pdfStore.addFiles(files)
      notify(result, {
        successText: getPdfUploadMessage(result, previousOperation, pdfStore.operation),
        mismatchText: pdfStore.activeInputKind ? getPdfMismatchMessage(pdfStore.activeInputKind) : undefined,
        largeFileText: '检测到大文件，PDF 处理时可能占用较高内存',
      })
      return
    }

    if (kind === 'office') {
      const previousOperation = officeStore.operation
      const result = officeStore.addFiles(files)
      notify(result, {
        successText: getOfficeUploadMessage(result, previousOperation, officeStore.operation),
        mismatchText: officeStore.activeInputKind ? getOfficeMismatchMessage(officeStore.activeInputKind) : undefined,
        largeFileText: '检测到大文件，文档处理时可能占用较高内存',
      })
      return
    }

    const result = audioStore.addFiles(files)
    notify(result, {
      successText: result.accepted > 0 ? `已添加 ${result.accepted} 个音频任务` : undefined,
      largeFileText: '检测到大音频文件，转码时可能占用较高内存，请避免同时处理过多文件',
    })
  }
}