<script setup lang="ts">
import { computed } from 'vue'
import { useMessage } from 'naive-ui'
import { storeToRefs } from 'pinia'
import ModuleWorkspace from './ModuleWorkspace.vue'
import OfficeSettingsPanel from './OfficeSettingsPanel.vue'
import { useOfficeStore } from '../stores/office'
import type { UploadZoneConfig, WorkspaceQueueActions, WorkspaceTask } from '../types/workspace'
import { estimateOfficeOutputSize } from '../utils/estimate'
import { DOCX_ACCEPT, TABLE_ACCEPT, getTableSourceFormat } from '../utils/office'

const officeStore = useOfficeStore()
const { operation, currentTasks, isProcessing } = storeToRefs(officeStore)
const message = useMessage()

const NOTICE = '提示：文档转换全部在本地完成。支持 DOCX 与旧版 DOC（仅提取正文文本）；受浏览器能力限制，无法稳定实现 Word、PPT 互转、复杂排版还原，也不支持加密文档。'

const upload = computed<UploadZoneConfig>(() => {
  if (operation.value === 'table') {
    return {
      accept: TABLE_ACCEPT,
      icon: 'lucide:sheet',
      title: '拖拽表格文件到这里',
      activeTitle: '松开添加表格',
      hint: '支持一次添加多个表格文件',
      formats: ['XLSX', 'XLS', 'CSV', 'JSON'],
      ariaLabel: '选择或拖拽表格文件进行格式转换',
    }
  }
  return {
    accept: DOCX_ACCEPT,
    icon: 'lucide:file-text',
    title: '拖拽 Word 文档到这里',
    activeTitle: '松开添加 Word 文档',
    hint: '支持 DOCX 与旧版 DOC，可导出 HTML / TXT / Markdown',
    formats: ['DOCX', 'DOC'],
    ariaLabel: '选择或拖拽 DOCX、DOC 文档导出 HTML、TXT 或 Markdown',
  }
})

const actions: WorkspaceQueueActions = {
  clearTasks: officeStore.clearTasks,
  retryTask: officeStore.retryTask,
  removeTask: officeStore.removeTask,
}

function estimateSize(task: WorkspaceTask): number | undefined {
  if (!('file' in task)) return undefined
  return estimateOfficeOutputSize(task.file, officeStore.getOptions(operation.value))
}

function handleFiles(files: File[]): void {
  if (files.length === 0) return
  const currentOperation = operation.value
  const result = officeStore.addFiles(files)
  if (result.accepted > 0) {
    message.success(currentOperation === 'table'
      ? `已添加 ${result.accepted} 个表格任务`
      : `已添加 ${result.accepted} 个 Word 文档任务`)
  }
  if (result.rejected.length > 0) {
    const preview = result.rejected.slice(0, 2).join('、')
    message.warning(`不支持：${preview}${result.rejected.length > 2 ? ` 等 ${result.rejected.length} 个文件` : ''}`)
  }
  if (result.largeFiles.length > 0) message.warning('检测到大文件，文档处理时可能占用较高内存')
  if (currentOperation === 'table' && result.accepted > 0) {
    const rejectedNames = new Set(result.rejected)
    const sameFormatCount = files.filter(
      (file) => !rejectedNames.has(file.name) && getTableSourceFormat(file) === officeStore.tableFormat,
    ).length
    if (sameFormatCount > 0) message.info('检测到输入与目标格式相同的文件，转换时会提示切换目标格式')
  }
}
</script>

<template>
  <ModuleWorkspace
    variant="office"
    :upload="upload"
    :upload-key="operation"
    :tasks="currentTasks"
    :is-processing="isProcessing"
    empty-description="还没有办公文档任务"
    empty-hint="添加表格或 Word 文档后，可在这里查看进度与下载结果"
    zip-prefix="office-results"
    :note="NOTICE"
    :actions="actions"
    :estimate-size="estimateSize"
    @files="handleFiles"
  >
    <OfficeSettingsPanel @start="officeStore.processQueue" />
  </ModuleWorkspace>
</template>