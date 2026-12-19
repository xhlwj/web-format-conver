<script setup lang="ts">
import { computed } from 'vue'
import { useMessage } from 'naive-ui'
import { storeToRefs } from 'pinia'
import ModuleWorkspace from './ModuleWorkspace.vue'
import PdfSettingsPanel from './PdfSettingsPanel.vue'
import { usePdfStore } from '../stores/pdf'
import type { PdfOperation } from '../types/pdf'
import type { UploadZoneConfig, WorkspaceQueueActions, WorkspaceTask } from '../types/workspace'
import { estimatePdfOutputSize } from '../utils/estimate'
import { IMAGE_ACCEPT, IMAGE_FORMATS, INPUT_FORMAT_ORDER } from '../utils/file'
import { PDF_ACCEPT } from '../utils/pdf'

const pdfStore = usePdfStore()
const { operation, currentTasks, isProcessing } = storeToRefs(pdfStore)
const message = useMessage()

const imageLabels = INPUT_FORMAT_ORDER.map((format) => IMAGE_FORMATS[format].label)

const NOTICE = '提示：PDF 处理全部在本地完成，大文件或高清晰度导出会占用较高内存；不支持扫描版 PDF 文字识别（OCR）与 PDF 高质量转 Word。'

const upload = computed<UploadZoneConfig>(() => {
  if (operation.value === 'images-to-pdf') {
    return {
      accept: IMAGE_ACCEPT,
      icon: 'lucide:images',
      title: '拖拽图片到这里',
      activeTitle: '松开添加图片',
      hint: '支持一次添加多张图片',
      formats: imageLabels,
      ariaLabel: '选择或拖拽图片生成 PDF',
    }
  }
  const copy: Record<Exclude<PdfOperation, 'images-to-pdf'>, { icon: string; hint: string; ariaLabel: string }> = {
    'pdf-to-images': { icon: 'lucide:file-image', hint: '支持一次添加多个 PDF', ariaLabel: '选择或拖拽 PDF 导出图片' },
    merge: { icon: 'lucide:files', hint: '按顺序添加多个 PDF 文件', ariaLabel: '选择或拖拽 PDF 进行合并' },
    split: { icon: 'lucide:file-text', hint: '支持一次添加多个 PDF 文件', ariaLabel: '选择或拖拽 PDF 进行拆分' },
  }
  return {
    accept: PDF_ACCEPT,
    icon: copy[operation.value].icon,
    title: '拖拽 PDF 到这里',
    activeTitle: '松开添加 PDF',
    hint: copy[operation.value].hint,
    formats: ['PDF'],
    ariaLabel: copy[operation.value].ariaLabel,
  }
})

const actions: WorkspaceQueueActions = {
  clearTasks: pdfStore.clearTasks,
  retryTask: pdfStore.retryTask,
  removeTask: pdfStore.removeTask,
}

function estimateSize(task: WorkspaceTask): number | undefined {
  // 仅 PDF 任务带有 files 字段；PDF 合并与图片转 PDF 可估算，其余操作返回 undefined
  if (!('files' in task)) return undefined
  return estimatePdfOutputSize(task)
}

function handleFiles(files: File[]): void {
  if (files.length === 0) return
  const currentOperation = operation.value
  const result = pdfStore.addFiles(files)
  if (result.accepted > 0) {
    if (currentOperation === 'images-to-pdf') message.success(`已添加 ${result.accepted} 张图片到当前 PDF 批次`)
    else if (currentOperation === 'merge') message.success(`已添加 ${result.accepted} 个 PDF 到合并列表`)
    else message.success(`已添加 ${result.accepted} 个 PDF 任务`)
  }
  if (result.rejected.length > 0) {
    const preview = result.rejected.slice(0, 2).join('、')
    message.warning(`不支持：${preview}${result.rejected.length > 2 ? ` 等 ${result.rejected.length} 个文件` : ''}`)
  }
  if (result.largeFiles.length > 0) message.warning('检测到大文件，PDF 处理时可能占用较高内存')
}
</script>

<template>
  <ModuleWorkspace
    variant="pdf"
    :upload="upload"
    :upload-key="operation"
    :tasks="currentTasks"
    :is-processing="isProcessing"
    empty-description="还没有 PDF 任务"
    empty-hint="添加 PDF 或图片后，可在这里查看进度与下载结果"
    zip-prefix="pdf-results"
    :note="NOTICE"
    :actions="actions"
    :estimate-size="estimateSize"
    @files="handleFiles"
  >
    <PdfSettingsPanel @start="pdfStore.processQueue" />
  </ModuleWorkspace>
</template>