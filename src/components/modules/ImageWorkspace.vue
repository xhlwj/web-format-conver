<script setup lang="ts">
import { storeToRefs } from 'pinia'
import ConversionPanel from '../settings/ConversionPanel.vue'
import ModuleWorkspace from '../workspace/ModuleWorkspace.vue'
import { useWorkspaceUpload } from '../../composables/useWorkspaceUpload'
import { useConverterStore } from '../../stores/converter'
import type { ImageConversionOptions } from '../../types/converter'
import type { UploadZoneConfig, WorkspaceQueueActions, WorkspaceTask } from '../../types/workspace'
import { estimateImageOutputSize } from '../../utils/estimate'
import { IMAGE_ACCEPT, IMAGE_FORMATS, INPUT_FORMAT_ORDER, getImageFormat } from '../../utils/file'

const store = useConverterStore()
const { isProcessing } = storeToRefs(store)
const handleWorkspaceFiles = useWorkspaceUpload()

const upload: UploadZoneConfig = {
  accept: IMAGE_ACCEPT,
  icon: 'lucide:image-up',
  title: '拖拽图片到这里',
  activeTitle: '松开添加图片',
  hint: '支持一次添加多张图片',
  formats: INPUT_FORMAT_ORDER.map((format) => IMAGE_FORMATS[format].label),
  ariaLabel: '选择或拖拽图片',
}

const actions: WorkspaceQueueActions = {
  clearTasks: store.clearTasks,
  retryTask: store.retryTask,
  removeTask: store.removeTask,
}

// 在渲染时读取 store 设置，切换目标格式 / 压缩模式 / 质量后任务行的预估大小会同步刷新
function estimateSize(task: WorkspaceTask): number | undefined {
  if (task.module !== 'image') return undefined
  const options: ImageConversionOptions = {
    operation: store.operationMode,
    targetFormat: store.operationMode === 'convert'
      ? store.targetFormat
      : getImageFormat(task.file) ?? 'png',
    compressionMode: store.operationMode === 'compress' ? store.compressionMode : 'lossless',
    quality: store.operationMode === 'compress' ? store.quality : 100,
  }
  return estimateImageOutputSize(task.file, options)
}

function handleFiles(files: File[]): void {
  handleWorkspaceFiles('image', files)
}
</script>

<template>
  <ModuleWorkspace
    variant="image"
    :upload="upload"
    :tasks="store.tasks"
    :is-processing="isProcessing"
    zip-prefix="converted-images"
    :actions="actions"
    :estimate-size="estimateSize"
    @files="handleFiles"
  >
    <ConversionPanel @start="store.processQueue" />
  </ModuleWorkspace>
</template>