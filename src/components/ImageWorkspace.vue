<script setup lang="ts">
import { ref } from 'vue'
import { useMessage } from 'naive-ui'
import { storeToRefs } from 'pinia'
import ConversionPanel from './ConversionPanel.vue'
import TaskList from './TaskList.vue'
import UploadZone from './UploadZone.vue'
import { useConverterStore } from '../stores/converter'
import { downloadTask, downloadTasksAsZip, type DownloadableTask } from '../utils/download'

const store = useConverterStore()
const { successfulTasks, isProcessing } = storeToRefs(store)
const message = useMessage()
const isZipping = ref(false)

function handleFiles(files: File[]): void {
  if (files.length === 0) return
  const result = store.addFiles(files)
  if (result.accepted > 0) message.success(`已添加 ${result.accepted} 个图片任务`)
  if (result.rejected.length > 0) {
    const preview = result.rejected.slice(0, 2).join('、')
    message.warning(`不支持：${preview}${result.rejected.length > 2 ? ` 等 ${result.rejected.length} 个文件` : ''}`)
  }
  if (result.largeFiles.length > 0) {
    message.warning('检测到大文件，转换时可能占用较高内存')
  }
}

function handleDownload(task: DownloadableTask): void {
  downloadTask(task)
}

async function handleDownloadAll(): Promise<void> {
  if (successfulTasks.value.length === 0 || isZipping.value) return
  isZipping.value = true
  try {
    await downloadTasksAsZip(successfulTasks.value)
    message.success(`已打包 ${successfulTasks.value.length} 个文件`)
  } catch (error) {
    message.error(error instanceof Error ? error.message : 'ZIP 打包失败，请重试')
  } finally {
    isZipping.value = false
  }
}
</script>

<template>
  <div class="image-workspace">
    <div class="workspace-grid">
      <UploadZone @files="handleFiles" />
      <ConversionPanel @start="store.processQueue" />
    </div>
    <TaskList
      :tasks="store.tasks"
      :is-processing="isProcessing"
      :is-zipping="isZipping"
      @download="handleDownload"
      @download-all="handleDownloadAll"
      @clear="store.clearTasks"
      @retry="store.retryTask"
      @remove="store.removeTask"
    />
    <p class="memory-note">
      提示：超大图片会占用与像素数量成正比的内存。若浏览器卡顿，请减少批量数量或关闭其他标签页。
      <span v-if="isProcessing">处理期间请勿刷新页面。</span>
    </p>
  </div>
</template>

<style scoped>
.workspace-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; align-items: stretch; }
.memory-note { margin: 16px 4px 0; color: var(--text-muted); font-size: 10px; line-height: 18px; }
.memory-note span { margin-left: 8px; color: var(--brand); }
@media (max-width: 800px) {
  .workspace-grid { grid-template-columns: 1fr; gap: 20px; }
}
</style>
