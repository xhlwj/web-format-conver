<script setup lang="ts">
import { computed } from 'vue'
import { Icon } from '@iconify/vue'
import type { ConversionTask, TaskStatus } from '../types/converter'
import type { PdfTask } from '../types/pdf'
import type { OfficeTask } from '../types/office'
import { canPreviewFormat, formatBytes, getSizeChange } from '../utils/file'

type TaskItem = ConversionTask | PdfTask | OfficeTask

const props = withDefaults(defineProps<{
  tasks: TaskItem[]
  isZipping: boolean
  isProcessing?: boolean
  emptyDescription?: string
  emptyHint?: string
}>(), {
  isProcessing: false,
  emptyDescription: '还没有转换任务',
  emptyHint: '添加图片后，可在这里查看进度与下载结果',
})

const emit = defineEmits<{
  download: [task: TaskItem]
  downloadAll: []
  clear: []
  retry: [id: string]
  remove: [id: string]
}>()

const successCount = computed(() => props.tasks.filter((task) => task.status === 'success' && task.resultBlob).length)

const statusMeta: Record<TaskStatus, { label: string; type: 'default' | 'info' | 'success' | 'error'; icon: string }> = {
  pending: { label: '待处理', type: 'default', icon: 'lucide:clock-3' },
  processing: { label: '处理中', type: 'info', icon: 'lucide:loader-circle' },
  success: { label: '已完成', type: 'success', icon: 'lucide:check' },
  error: { label: '失败', type: 'error', icon: 'lucide:triangle-alert' },
}

function isImageTask(task: TaskItem): task is ConversionTask {
  const options = task.options as Record<string, unknown> | undefined
  return Boolean(options) && 'targetFormat' in (options ?? {})
}

function progressStatus(task: TaskItem): 'info' | 'success' | 'error' | 'default' {
  if (task.status === 'success') return 'success'
  if (task.status === 'error') return 'error'
  if (task.status === 'processing') return 'info'
  return 'default'
}

function sizeChangeText(task: TaskItem): string {
  if (task.resultSize === undefined) return ''
  const change = getSizeChange(task.size, task.resultSize)
  return change >= 0 ? `减小 ${change}%` : `增大 ${Math.abs(change)}%`
}

function previewSrc(task: TaskItem): string {
  if (task.previewUrl) return task.previewUrl
  if (isImageTask(task) && task.resultUrl && task.options && canPreviewFormat(task.options.targetFormat)) {
    return task.resultUrl
  }
  return ''
}

function taskIcon(task: TaskItem): string {
  return task.icon ?? 'lucide:image'
}

function taskNote(task: TaskItem): string {
  if (task.note) return task.note
  if (
    isImageTask(task)
    && task.status === 'success'
    && task.options?.operation === 'compress'
    && task.options.compressionMode === 'lossless'
    && task.losslessGuaranteed === false
  ) {
    return '高质量重编码'
  }
  return ''
}
</script>

<template>
  <section class="task-section" aria-label="任务列表">
    <div class="task-section-header">
      <div class="task-title">
        <span class="title-icon"><Icon icon="lucide:list-checks" width="18" /></span>
        <h2>任务列表</h2>
        <span v-if="tasks.length" class="task-count">{{ tasks.length }}</span>
        <span v-if="successCount" class="success-summary">{{ successCount }} 个已完成</span>
      </div>
      <n-popconfirm v-if="tasks.length" :disabled="isProcessing" @positive-click="emit('clear')">
        <template #trigger>
          <n-button quaternary size="small" :disabled="isProcessing">
            <template #icon><Icon icon="lucide:trash-2" /></template>清空列表
          </n-button>
        </template>
        确定清空全部任务吗？已生成的本地下载链接也会被移除。
      </n-popconfirm>
    </div>

    <div v-if="tasks.length" class="task-table">
      <div class="task-table-head">
        <span>文件名</span><span>文件大小</span><span>进度</span><span>状态</span><span>操作</span>
      </div>
      <transition-group name="task-list" tag="div" class="task-table-body">
        <div v-for="task in tasks" :key="task.id" class="task-row-wrap">
          <div class="task-row">
            <div class="file-cell">
              <n-image
                v-if="previewSrc(task)"
                :src="previewSrc(task)"
                :alt="`${task.name} 处理结果预览`"
                width="44"
                height="44"
                object-fit="cover"
                class="result-preview"
              />
              <span v-else class="file-icon"><Icon :icon="taskIcon(task)" width="21" /></span>
              <div class="file-names">
                <strong :title="task.name">{{ task.name }}</strong>
                <small :title="task.outputName">
                  {{ task.outputName ? `→ ${task.outputName}` : '等待应用当前功能设置' }}
                </small>
              </div>
            </div>
            <div class="size-cell">
              <span>{{ formatBytes(task.size) }}</span>
              <small v-if="task.resultSize !== undefined" :class="{ increased: getSizeChange(task.size, task.resultSize) < 0 }">
                → {{ formatBytes(task.resultSize) }} · {{ sizeChangeText(task) }}
              </small>
            </div>
            <div class="progress-cell">
              <n-progress
                type="line"
                :percentage="Math.round(task.progress)"
                :status="progressStatus(task)"
                :height="6"
                :border-radius="4"
                :show-indicator="task.status !== 'pending'"
              />
            </div>
            <div class="status-cell">
              <n-tag size="small" round :bordered="false" :type="statusMeta[task.status].type">
                <template #icon><Icon :icon="statusMeta[task.status].icon" :class="{ spinning: task.status === 'processing' }" /></template>
                {{ statusMeta[task.status].label }}
              </n-tag>
              <small v-if="task.status === 'success' && taskNote(task)">{{ taskNote(task) }}</small>
            </div>
            <div class="actions-cell">
              <n-tooltip v-if="task.status === 'success'" trigger="hover">
                <template #trigger>
                  <n-button quaternary circle size="small" aria-label="下载文件" @click="emit('download', task)">
                    <template #icon><Icon icon="lucide:download" width="17" /></template>
                  </n-button>
                </template>
                下载
              </n-tooltip>
              <n-tooltip v-if="task.status === 'error'" trigger="hover">
                <template #trigger>
                  <n-button quaternary circle size="small" aria-label="重试任务" @click="emit('retry', task.id)">
                    <template #icon><Icon icon="lucide:rotate-cw" width="16" /></template>
                  </n-button>
                </template>
                使用当前设置重试
              </n-tooltip>
              <n-tooltip trigger="hover">
                <template #trigger>
                  <n-button quaternary circle size="small" :disabled="task.status === 'processing'" aria-label="移除任务" @click="emit('remove', task.id)">
                    <template #icon><Icon icon="lucide:x" width="17" /></template>
                  </n-button>
                </template>
                移除
              </n-tooltip>
            </div>
          </div>
          <div v-if="task.error" class="error-message"><Icon icon="lucide:circle-alert" width="13" />{{ task.error }}</div>
        </div>
      </transition-group>
    </div>

    <n-empty v-else class="empty-state" :description="emptyDescription">
      <template #icon><Icon icon="lucide:inbox" width="38" /></template>
      <template #extra><span>{{ emptyHint }}</span></template>
    </n-empty>

    <div v-if="tasks.length" class="task-footer">
      <span><Icon icon="lucide:info" width="13" />处理结果只保存在当前浏览器内存中，请及时下载</span>
      <n-button type="primary" secondary :disabled="successCount === 0" :loading="isZipping" @click="emit('downloadAll')">
        <template #icon><Icon icon="lucide:package" /></template>
        全部打包下载{{ successCount ? `（${successCount}）` : '' }}
      </n-button>
    </div>
  </section>
</template>

<style scoped>
.task-section { margin-top: 28px; padding-top: 24px; }
.task-section-header, .task-title, .task-footer { display: flex; align-items: center; justify-content: space-between; }
.task-section-header { min-height: 34px; margin-bottom: 16px; }
.task-title { gap: 8px; justify-content: flex-start; }
.title-icon { color: var(--brand); display: grid; place-items: center; width: 30px; height: 30px; border-radius: 10px; background: linear-gradient(160deg, rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0.08)), var(--brand-soft); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.75), 0 6px 12px -8px rgba(15, 138, 108, 0.35); }
.task-title h2 { margin: 0; font-size: 15px; line-height: 22px; font-weight: 650; }
.task-count { display: grid; place-items: center; min-width: 22px; height: 22px; padding: 0 6px; border-radius: 8px; background: var(--glass-sheen), var(--brand-soft); color: var(--brand); font-size: 10px; font-weight: 650; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6); }
.success-summary { margin-left: 4px; color: var(--text-muted); font-size: 10px; line-height: 16px; }
.task-table { overflow: visible; }
.task-table-head, .task-row { display: grid; grid-template-columns: minmax(240px, 2.1fr) minmax(110px, .85fr) minmax(120px, 1fr) minmax(96px, .78fr) 104px; gap: 20px; align-items: center; }
.task-table-head { padding: 0 18px 10px; background: transparent; color: var(--text-muted); font-size: 11px; line-height: 16px; }
.task-table-head span:last-child { text-align: right; padding-right: 12px; }
.task-table-body { position: relative; display: flex; flex-direction: column; gap: 10px; }
.task-row-wrap { background: var(--glass-sheen), var(--row-bg); border-radius: 18px; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), 0 10px 22px -16px rgba(9, 68, 53, 0.42); transition: background .26s ease, box-shadow .26s ease; }
:global(html.dark .task-row-wrap) { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 10px 22px -16px rgba(0, 0, 0, 0.55); }
.task-row-wrap:hover { background: var(--glass-sheen), var(--glass-bg); box-shadow: var(--shadow-soft); }
.task-row { min-height: 76px; padding: 14px 18px; }
.file-cell { display: flex; align-items: center; gap: 12px; min-width: 0; }
.file-icon, .result-preview { flex: 0 0 44px; width: 44px; height: 44px; border-radius: 13px; overflow: hidden; }
.file-icon { display: grid; place-items: center; color: var(--brand); background: linear-gradient(160deg, rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0.08)), var(--brand-soft); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.75), inset 0 -4px 8px rgba(8, 90, 68, 0.08); }
.result-preview { box-shadow: 0 8px 16px -10px rgba(8, 68, 53, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.6); }
.result-preview :deep(img) { border-radius: 12px; }
.file-names { min-width: 0; }
.file-names strong, .file-names small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.file-names strong { font-size: 12px; line-height: 18px; font-weight: 550; }
.file-names small { margin-top: 4px; color: var(--text-muted); font-size: 9px; line-height: 14px; }
.size-cell > span { display: block; font-size: 11px; line-height: 18px; }
.size-cell small { display: block; margin-top: 4px; color: var(--brand); font-size: 9px; line-height: 14px; white-space: nowrap; }
.size-cell small.increased { color: #d69b35; }
.progress-cell { min-width: 0; }
.progress-cell :deep(.n-progress-graph-line-rail) { background: rgba(12, 70, 55, 0.12); box-shadow: inset 0 1px 2px rgba(8, 60, 46, 0.14); }
:global(html.dark .progress-cell .n-progress-graph-line-rail) { background: rgba(255, 255, 255, 0.1); box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.3); }
.progress-cell :deep(.n-progress-graph-line-fill) { box-shadow: 0 0 10px rgba(20, 164, 130, 0.35); transition: width .42s cubic-bezier(.22, 1, .36, 1); }
.status-cell :deep(.n-tag) { font-weight: 600; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5), 0 5px 10px -6px rgba(8, 68, 53, 0.28); }
.status-cell small { display: block; margin-top: 4px; color: #d69b35; font-size: 8px; line-height: 12px; }
.actions-cell { display: flex; align-items: center; justify-content: flex-end; gap: 2px; }
.error-message { display: flex; align-items: center; gap: 5px; margin: -6px 18px 12px 74px; color: #d03050; font-size: 10px; line-height: 16px; }
.task-footer { gap: 20px; margin-top: 18px; padding: 14px 16px; border-radius: 18px; background: var(--glass-sheen), var(--glass-bg-soft); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), 0 10px 22px -18px rgba(9, 68, 53, 0.42); }
:global(html.dark .task-footer) { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 10px 22px -18px rgba(0, 0, 0, 0.55); }
.task-footer > span { display: flex; align-items: center; gap: 6px; color: var(--text-muted); font-size: 10px; line-height: 16px; }
.empty-state { padding: 34px 16px 32px; border-radius: 18px; background: var(--glass-sheen), var(--row-bg); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), 0 10px 22px -18px rgba(9, 68, 53, 0.42); }
:global(html.dark .empty-state) { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 10px 22px -18px rgba(0, 0, 0, 0.55); }
.empty-state :deep(.n-empty__icon) { color: var(--brand); opacity: .7; filter: drop-shadow(0 8px 14px rgba(15, 138, 108, 0.24)); }
.empty-state :deep(.n-empty__description) { margin-top: 10px; font-size: 13px; }
.empty-state :deep(.n-empty__extra) { margin-top: 8px; color: var(--text-muted); font-size: 10px; }
.spinning { animation: spin 1s linear infinite; }
.task-list-move,
.task-list-enter-active,
.task-list-leave-active { transition: opacity .34s ease, transform .48s cubic-bezier(.22, 1.12, .36, 1), filter .34s ease; }
.task-list-enter-from,
.task-list-leave-to { opacity: 0; transform: translateY(-10px) scale(.975); filter: blur(6px); }
.task-list-leave-active { position: absolute; left: 0; width: 100%; pointer-events: none; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (max-width: 850px) {
  .task-table-head { display: none; }
  .task-row { grid-template-columns: minmax(0, 1.8fr) minmax(90px, .7fr) 90px; gap: 12px 16px; }
  .progress-cell { grid-column: 1 / 3; grid-row: 2; }
  .status-cell { grid-column: 3; grid-row: 1; }
  .actions-cell { grid-column: 3; grid-row: 2; }
}
@media (max-width: 560px) {
  .task-row { grid-template-columns: minmax(0, 1fr) auto; padding: 14px; gap: 12px; }
  .size-cell { display: none; }
  .status-cell { grid-column: 2; }
  .progress-cell { grid-column: 1 / 2; }
  .actions-cell { grid-column: 2; }
  .success-summary { display: none; }
  .task-footer { align-items: stretch; flex-direction: column; gap: 12px; padding: 14px; }
  .task-footer > span { line-height: 1.6; }
  .error-message { margin-left: 14px; }
}
</style>