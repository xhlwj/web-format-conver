<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import ModuleWorkspace from '../workspace/ModuleWorkspace.vue'
import PdfSettingsPanel from '../settings/PdfSettingsPanel.vue'
import { useWorkspaceUpload } from '../../composables/useWorkspaceUpload'
import { usePdfStore } from '../../stores/pdf'
import type { UploadZoneConfig, WorkspaceQueueActions, WorkspaceTask } from '../../types/workspace'
import { estimatePdfOutputSize } from '../../utils/estimate'
import { IMAGE_FORMATS, INPUT_FORMAT_ORDER } from '../../utils/file'
import { PDF_UPLOAD_ACCEPT } from '../../utils/pdf'

const pdfStore = usePdfStore()
const { operation, currentTasks, isProcessing } = storeToRefs(pdfStore)
const handleWorkspaceFiles = useWorkspaceUpload()

const imageLabels = INPUT_FORMAT_ORDER.map((format) => IMAGE_FORMATS[format].label)

const NOTICE = '提示：PDF 处理全部在本地完成，大文件或高清晰度导出会占用较高内存；不支持扫描版 PDF 文字识别（OCR）与 PDF 高质量转 Word。'

// 上传区统一接收图片与 PDF，添加后由 store 自动识别类型并切换到对应功能；
// 当前功能存在未完成任务时只接收同类型文件，提示文案随锁定状态动态变化
const upload = computed<UploadZoneConfig>(() => {
  const lockedKind = pdfStore.activeInputKind
  let hint = '自动识别并切换功能，同一任务仅限同类型文件'
  if (lockedKind === 'image') hint = '当前任务仅支持继续添加图片'
  else if (lockedKind === 'pdf') hint = '当前任务仅支持继续添加 PDF'
  return {
    accept: PDF_UPLOAD_ACCEPT,
    icon: 'lucide:file-up',
    title: '拖拽图片或 PDF 到这里',
    activeTitle: '松开添加文件',
    hint,
    formats: ['PDF', ...imageLabels],
    ariaLabel: '选择或拖拽图片或 PDF，自动切换到对应功能',
  }
})

const actions: WorkspaceQueueActions = {
  clearTasks: pdfStore.clearTasks,
  retryTask: pdfStore.retryTask,
  removeTask: pdfStore.removeTask,
}

function estimateSize(task: WorkspaceTask): number | undefined {
  // PDF 合并与图片转 PDF 可估算，其余操作返回 undefined
  if (task.module !== 'pdf') return undefined
  return estimatePdfOutputSize(task)
}

function handleFiles(files: File[]): void {
  handleWorkspaceFiles('pdf', files)
}
</script>

<template>
  <ModuleWorkspace
    variant="pdf"
    :upload="upload"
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