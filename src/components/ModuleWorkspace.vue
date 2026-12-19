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
  /** 按当前设置实时估算任务输出大小（字节）；返回 undefined 时不展示预估 */
  estimateSize?: (task: WorkspaceTask) => number | undefined
  actions: WorkspaceQueueActions
}>(), {
  uploadKey: undefined,
  emptyDescription: '还没有转换任务',
  emptyHint: '添加文件后，可在这里查看进度与下载结果',
  note: '',
  estimateSize: undefined,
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
  <div class="module-workspace" :class="[`${variant}-workspace`, `module-workspace--${variant}`, { 'has-tasks': tasks.length > 0 }]">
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

    <!-- 移动端用外层容器做展开 / 收起过渡，任务列表出现时不会让下方设置面板突然跳动 -->
    <div class="workspace-task-reveal" :class="{ 'is-open': tasks.length > 0 }">
      <div class="workspace-task-reveal-inner">
        <TaskList
          :tasks="tasks"
          :is-processing="isProcessing"
          :is-zipping="isZipping"
          :empty-description="emptyDescription"
          :empty-hint="emptyHint"
          :estimate-size="estimateSize"
          @download="handleDownload"
          @download-all="handleDownloadAll"
          @clear="actions.clearTasks"
          @retry="actions.retryTask"
          @remove="actions.removeTask"
        />
      </div>
    </div>

    <slot />

    <p v-if="note" class="memory-note">
      {{ note }}
      <span v-if="isProcessing">处理期间请勿刷新页面。</span>
    </p>
  </div>
</template>

<style scoped src="../styles/components/ModuleWorkspace.css"></style>