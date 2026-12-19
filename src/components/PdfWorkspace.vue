<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMessage } from 'naive-ui'
import { storeToRefs } from 'pinia'
import PdfSettingsPanel from './PdfSettingsPanel.vue'
import TaskList from './TaskList.vue'
import UploadZone from './UploadZone.vue'
import { usePdfStore } from '../stores/pdf'
import type { PdfOperation } from '../types/pdf'
import { IMAGE_ACCEPT, IMAGE_FORMATS, INPUT_FORMAT_ORDER } from '../utils/file'
import { PDF_ACCEPT } from '../utils/pdf'
import { downloadTask, downloadTasksAsZip, type DownloadableTask } from '../utils/download'

const pdfStore = usePdfStore()
const { operation, currentTasks, isProcessing } = storeToRefs(pdfStore)
const message = useMessage()
const isZipping = ref(false)

const imageLabels = INPUT_FORMAT_ORDER.map((format) => IMAGE_FORMATS[format].label)

const zoneConfig = computed(() => {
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

const successfulTasks = computed(() => currentTasks.value.filter((task) => task.status === 'success' && task.resultBlob))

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

function handleDownload(task: DownloadableTask): void {
  downloadTask(task)
}

async function handleDownloadAll(): Promise<void> {
  if (successfulTasks.value.length === 0 || isZipping.value) return
  isZipping.value = true
  try {
    await downloadTasksAsZip(successfulTasks.value, 'pdf-results')
    message.success(`已打包 ${successfulTasks.value.length} 个文件`)
  } catch (error) {
    message.error(error instanceof Error ? error.message : 'ZIP 打包失败，请重试')
  } finally {
    isZipping.value = false
  }
}
</script>

<template>
  <div class="pdf-workspace">
    <div class="workspace-grid">
      <UploadZone
        :key="operation"
        :accept="zoneConfig.accept"
        :icon="zoneConfig.icon"
        :title="zoneConfig.title"
        :active-title="zoneConfig.activeTitle"
        :hint="zoneConfig.hint"
        :formats="zoneConfig.formats"
        :aria-label="zoneConfig.ariaLabel"
        @files="handleFiles"
      />
      <PdfSettingsPanel @start="pdfStore.processQueue" />
    </div>
    <TaskList
      :tasks="currentTasks"
      :is-processing="isProcessing"
      :is-zipping="isZipping"
      empty-description="还没有 PDF 任务"
      empty-hint="添加 PDF 或图片后，可在这里查看进度与下载结果"
      @download="handleDownload"
      @download-all="handleDownloadAll"
      @clear="pdfStore.clearTasks"
      @retry="pdfStore.retryTask"
      @remove="pdfStore.removeTask"
    />
    <p class="memory-note">
      提示：PDF 处理全部在本地完成，大文件或高清晰度导出会占用较高内存；不支持扫描版 PDF 文字识别（OCR）与 PDF 高质量转 Word。
      <span v-if="isProcessing">处理期间请勿刷新页面。</span>
    </p>
  </div>
</template>

<style scoped>
.workspace-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; align-items: stretch; }
.pdf-workspace .upload-zone { min-width: 0; }
.memory-note { margin: 16px 4px 0; color: var(--text-muted); font-size: 10px; line-height: 18px; }
.memory-note span { margin-left: 8px; color: var(--brand); }
@media (max-width: 800px) {
  .workspace-grid { grid-template-columns: 1fr; gap: 20px; }

  /* 单列布局下按最宽内容固定上传区高度，切换 PDF 工具时下方设置面板不跳动 */
  .pdf-workspace :deep(.upload-zone) {
    height: 364px;
    min-height: 364px;
  }
}
@media (max-width: 420px) {
  .pdf-workspace :deep(.upload-zone) {
    height: 348px;
    min-height: 348px;
  }
}
@media (max-width: 333px) {
  .pdf-workspace :deep(.upload-zone) {
    height: 384px;
    min-height: 384px;
  }
}
</style>