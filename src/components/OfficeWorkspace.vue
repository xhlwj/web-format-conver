<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMessage } from 'naive-ui'
import { storeToRefs } from 'pinia'
import OfficeSettingsPanel from './OfficeSettingsPanel.vue'
import TaskList from './TaskList.vue'
import UploadZone from './UploadZone.vue'
import { useOfficeStore } from '../stores/office'
import { DOCX_ACCEPT, TABLE_ACCEPT, getTableSourceFormat } from '../utils/office'
import { downloadTask, downloadTasksAsZip, type DownloadableTask } from '../utils/download'

const officeStore = useOfficeStore()
const { operation, currentTasks, isProcessing } = storeToRefs(officeStore)
const message = useMessage()
const isZipping = ref(false)

const zoneConfig = computed(() => {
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
    title: '拖拽 DOCX 文档到这里',
    activeTitle: '松开添加 DOCX',
    hint: '支持一次添加多个 DOCX 文件',
    formats: ['DOCX'],
    ariaLabel: '选择或拖拽 DOCX 文档导出 HTML 或 TXT',
  }
})

const successfulTasks = computed(() => currentTasks.value.filter((task) => task.status === 'success' && task.resultBlob))

function handleFiles(files: File[]): void {
  if (files.length === 0) return
  const currentOperation = operation.value
  const result = officeStore.addFiles(files)
  if (result.accepted > 0) {
    message.success(currentOperation === 'table'
      ? `已添加 ${result.accepted} 个表格任务`
      : `已添加 ${result.accepted} 个 DOCX 任务`)
  }
  if (result.rejected.length > 0) {
    const hasLegacyDoc = currentOperation === 'docx' && files.some((file) => result.rejected.includes(file.name) && file.name.toLowerCase().endsWith('.doc'))
    if (hasLegacyDoc) {
      message.warning('旧版 .doc 暂不支持，请在 Word / WPS 中另存为 .docx 后再转换')
    } else {
      const preview = result.rejected.slice(0, 2).join('、')
      message.warning(`不支持：${preview}${result.rejected.length > 2 ? ` 等 ${result.rejected.length} 个文件` : ''}`)
    }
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

function handleDownload(task: DownloadableTask): void {
  downloadTask(task)
}

async function handleDownloadAll(): Promise<void> {
  if (successfulTasks.value.length === 0 || isZipping.value) return
  isZipping.value = true
  try {
    await downloadTasksAsZip(successfulTasks.value, 'office-results')
    message.success(`已打包 ${successfulTasks.value.length} 个文件`)
  } catch (error) {
    message.error(error instanceof Error ? error.message : 'ZIP 打包失败，请重试')
  } finally {
    isZipping.value = false
  }
}
</script>

<template>
  <div class="office-workspace">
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
      <OfficeSettingsPanel @start="officeStore.processQueue" />
    </div>
    <TaskList
      :tasks="currentTasks"
      :is-processing="isProcessing"
      :is-zipping="isZipping"
      empty-description="还没有办公文档任务"
      empty-hint="添加表格或 DOCX 文件后，可在这里查看进度与下载结果"
      @download="handleDownload"
      @download-all="handleDownloadAll"
      @clear="officeStore.clearTasks"
      @retry="officeStore.retryTask"
      @remove="officeStore.removeTask"
    />
    <p class="memory-note">
      提示：文档转换全部在本地完成。受浏览器能力限制，无法稳定实现 Word、PPT 互转、复杂排版还原，也不支持旧版 .doc 与加密文档。
      <span v-if="isProcessing">处理期间请勿刷新页面。</span>
    </p>
  </div>
</template>

<style scoped>
.workspace-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; align-items: stretch; }
.office-workspace .upload-zone { min-width: 0; }
.memory-note { margin: 16px 4px 0; color: var(--text-muted); font-size: 10px; line-height: 18px; }
.memory-note span { margin-left: 8px; color: var(--brand); }
@media (max-width: 800px) {
  .workspace-grid { grid-template-columns: 1fr; gap: 20px; }

  /* 单列布局下固定上传区高度，切换表格互转与 DOCX 转文本时设置面板不跳动 */
  .office-workspace :deep(.upload-zone) {
    height: 332px;
    min-height: 332px;
  }
}</style>