<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import ModuleWorkspace from '../workspace/ModuleWorkspace.vue'
import OfficeSettingsPanel from '../settings/OfficeSettingsPanel.vue'
import { useWorkspaceUpload } from '../../composables/useWorkspaceUpload'
import { useOfficeStore } from '../../stores/office'
import type { UploadZoneConfig, WorkspaceQueueActions, WorkspaceTask } from '../../types/workspace'
import { estimateOfficeOutputSize } from '../../utils/estimate'
import {
  OFFICE_INPUT_FORMATS,
  OFFICE_UPLOAD_ACCEPT,
} from '../../utils/office'

const officeStore = useOfficeStore()
const { operation, currentTasks, isProcessing } = storeToRefs(officeStore)
const handleWorkspaceFiles = useWorkspaceUpload()

const NOTICE = '提示：文档转换全部在本地完成。支持 DOCX 与旧版 DOC（仅提取正文文本）；受浏览器能力限制，无法稳定实现 Word、PPT 互转、复杂排版还原，也不支持加密文档。'

// 上传区统一接收表格与 Word 文档，添加后由 store 自动识别类型并切换到对应功能；
// 当前功能存在未完成任务时只接收同类型文件，提示文案随锁定状态动态变化
const upload = computed<UploadZoneConfig>(() => {
  const lockedKind = officeStore.activeInputKind
  let hint = '自动识别并切换功能，同一任务仅限同类型文件'
  if (lockedKind === 'table') hint = '当前任务仅支持继续添加表格文件'
  else if (lockedKind === 'docx') hint = '当前任务仅支持继续添加 Word 文档'
  return {
    accept: OFFICE_UPLOAD_ACCEPT,
    icon: 'lucide:file-up',
    title: '拖拽表格或 Word 文档到这里',
    activeTitle: '松开添加文件',
    hint,
    formats: OFFICE_INPUT_FORMATS,
    ariaLabel: '选择或拖拽表格文件或 Word 文档，自动切换到对应功能',
  }
})

const actions: WorkspaceQueueActions = {
  clearTasks: officeStore.clearTasks,
  retryTask: officeStore.retryTask,
  removeTask: officeStore.removeTask,
}

function estimateSize(task: WorkspaceTask): number | undefined {
  if (task.module !== 'office') return undefined
  return estimateOfficeOutputSize(task.file, officeStore.getOptions(operation.value))
}

function handleFiles(files: File[]): void {
  handleWorkspaceFiles('office', files)
}
</script>

<template>
  <ModuleWorkspace
    variant="office"
    :upload="upload"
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