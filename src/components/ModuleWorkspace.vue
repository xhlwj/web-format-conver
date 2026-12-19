<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMessage } from 'naive-ui'
import TaskList from './TaskList.vue'
import UploadZone from './UploadZone.vue'
import { downloadTask, downloadTasksAsZip } from '../utils/download'
import type { DownloadableTask } from '../utils/download'
import type { UploadZoneConfig, WorkspaceQueueActions, WorkspaceTask, WorkspaceVariant } from '../types/workspace'

const props = withDefaults(defineProps<{
  /** 模块标识：决定根节点类名（如 pdf-workspace）与上传区固定高度断点 */
  variant: WorkspaceVariant
  upload: UploadZoneConfig
  /** 上传区 key，切换功能时传入 operation 以重置拖拽状态 */
  uploadKey?: string | number
  tasks: WorkspaceTask[]
  isProcessing: boolean
  emptyDescription?: string
  emptyHint?: string
  zipPrefix: string
  /** 底部内存提示，不传则不渲染 */
  note?: string
  actions: WorkspaceQueueActions
}>(), {
  uploadKey: undefined,
  emptyDescription: '还没有转换任务',
  emptyHint: '添加文件后，可在这里查看进度与下载结果',
  note: '',
})

const emit = defineEmits<{ files: [files: File[]] }>()

const message = useMessage()
const isZipping = ref(false)

const successfulTasks = computed(() =>
  props.tasks.filter((task) => task.status === 'success' && task.resultBlob),
)

function handleDownload(task: DownloadableTask): void {
  downloadTask(task)
}

async function handleDownloadAll(): Promise<void> {
  if (successfulTasks.value.length === 0 || isZipping.value) return
  isZipping.value = true
  try {
    await downloadTasksAsZip(successfulTasks.value, props.zipPrefix)
    message.success(`已打包 ${successfulTasks.value.length} 个文件`)
  } catch (error) {
    message.error(error instanceof Error ? error.message : 'ZIP 打包失败，请重试')
  } finally {
    isZipping.value = false
  }
}
</script>

<template>
  <div class="module-workspace" :class="[`${variant}-workspace`, `module-workspace--${variant}`]">
    <div class="workspace-grid">
      <UploadZone
        :key="uploadKey ?? variant"
        :accept="upload.accept"
        :icon="upload.icon"
        :title="upload.title"
        :active-title="upload.activeTitle"
        :hint="upload.hint"
        :formats="upload.formats"
        :aria-label="upload.ariaLabel"
        @files="emit('files', $event)"
      />
      <slot />
    </div>

    <TaskList
      :tasks="tasks"
      :is-processing="isProcessing"
      :is-zipping="isZipping"
      :empty-description="emptyDescription"
      :empty-hint="emptyHint"
      @download="handleDownload"
      @download-all="handleDownloadAll"
      @clear="actions.clearTasks"
      @retry="actions.retryTask"
      @remove="actions.removeTask"
    />

    <p v-if="note" class="memory-note">
      {{ note }}
      <span v-if="isProcessing">处理期间请勿刷新页面。</span>
    </p>
  </div>
</template>

<style scoped src="../styles/components/ModuleWorkspace.css"></style>