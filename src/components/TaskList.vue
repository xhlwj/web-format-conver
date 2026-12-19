<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { Icon } from '@iconify/vue'
import type { ConversionTask } from '../types/converter'
import type { TaskStatus } from '../types/task'
import type { WorkspaceTask } from '../types/workspace'
import { canPreviewFormat, formatBytes, getSizeChange } from '../utils/file'

interface TaskRow {
  key: string
  task: WorkspaceTask
  /** 批次任务（图片转 PDF / PDF 合并）中的单个源文件；普通任务为 undefined */
  file?: File
  /** 在当前批次中的序号（从 0 开始）与批次文件总数 */
  batchIndex: number
  batchTotal: number
}

const props = withDefaults(defineProps<{
  tasks: WorkspaceTask[]
  isZipping: boolean
  isProcessing?: boolean
  emptyDescription?: string
  emptyHint?: string
  /** 按当前设置实时估算输出大小（字节）；不传或返回 undefined 时不展示预估 */
  estimateSize?: (task: WorkspaceTask) => number | undefined
}>(), {
  isProcessing: false,
  emptyDescription: '还没有转换任务',
  emptyHint: '添加图片后，可在这里查看进度与下载结果',
  estimateSize: undefined,
})

const emit = defineEmits<{
  download: [task: WorkspaceTask]
  downloadAll: []
  clear: []
  retry: [id: string]
  remove: [id: string, fileIndex?: number]
}>()

const successCount = computed(() => props.tasks.filter((task) => task.status === 'success' && task.resultBlob).length)

const isCollapsed = ref(false)
const bodyId = useId()

/** 清空列表前先播放逐行渐隐动画，动画结束后再真正移除任务 */
const CLEAR_ANIMATION_MS = 400
const isClearing = ref(false)
let clearTimer: number | undefined

function cancelClearTimer(): void {
  if (clearTimer !== undefined) {
    window.clearTimeout(clearTimer)
    clearTimer = undefined
  }
}

function handleClear(): void {
  if (isClearing.value || props.tasks.length === 0) return
  const snapshotIds = props.tasks.map((task) => task.id).join('|')
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  if (reducedMotion) {
    emit('clear')
    return
  }
  isClearing.value = true
  clearTimer = window.setTimeout(() => {
    clearTimer = undefined
    // 动画期间若列表发生新增或移除，则取消本次清空，避免误删新加入的任务
    if (props.tasks.map((task) => task.id).join('|') !== snapshotIds) {
      isClearing.value = false
      return
    }
    isClearing.value = false
    emit('clear')
  }, CLEAR_ANIMATION_MS)
}

onBeforeUnmount(cancelClearTimer)

// 任务清空或从空列表重新添加时恢复展开，避免新任务在用户看不到的情况下处于收起状态
watch(() => props.tasks.length, (length, previousLength) => {
  if (length === 0 || previousLength === 0) isCollapsed.value = false
  if (length === 0) {
    cancelClearTimer()
    isClearing.value = false
  }
})

/**
 * 任务列表按文件逐行展示：批次任务（图片转 PDF / PDF 合并）拆成每个源文件占一行，
 * 与普通单文件任务一样直接并排显示，不再需要点击展开。
 */
const displayRows = computed<TaskRow[]>(() => props.tasks.flatMap((task): TaskRow[] => {
  const files = task.module === 'pdf' ? task.files : []
  if (files.length <= 1) {
    return [{ key: task.id, task, file: undefined, batchIndex: 0, batchTotal: 1 }]
  }
  return files.map((file, index) => ({
    key: `${task.id}-${index}`,
    task,
    file,
    batchIndex: index,
    batchTotal: files.length,
  }))
}))

const completedRowCount = computed(
  () => displayRows.value.filter((row) => row.task.status === 'success' && row.task.resultBlob).length,
)

const statusMeta: Record<TaskStatus, { label: string; type: 'default' | 'info' | 'success' | 'error'; icon: string }> = {
  pending: { label: '待处理', type: 'default', icon: 'lucide:clock-3' },
  processing: { label: '处理中', type: 'info', icon: 'lucide:loader-circle' },
  success: { label: '已完成', type: 'success', icon: 'lucide:check' },
  error: { label: '失败', type: 'error', icon: 'lucide:triangle-alert' },
}

function isImageTask(task: WorkspaceTask): task is ConversionTask {
  return task.module === 'image'
}

function progressStatus(task: WorkspaceTask): 'info' | 'success' | 'error' | 'default' {
  if (task.status === 'success') return 'success'
  if (task.status === 'error') return 'error'
  if (task.status === 'processing') return 'info'
  return 'default'
}

function sizeChangeText(task: WorkspaceTask): string {
  if (task.resultSize === undefined) return ''
  const change = getSizeChange(task.size, task.resultSize)
  return change >= 0 ? `减小 ${change}%` : `增大 ${Math.abs(change)}%`
}

const ESTIMATE_HINT = '根据当前格式与设置估算，实际大小以转换结果为准'

/** 仅待处理 / 处理中的任务展示预估大小，完成后以实际 resultSize 为准。 */
function estimateBytes(task: WorkspaceTask): number | undefined {
  if (task.status !== 'pending' && task.status !== 'processing') return undefined
  const value = props.estimateSize?.(task)
  if (value === undefined || !Number.isFinite(value) || value <= 0) return undefined
  return Math.round(value)
}

/** 批次任务按单个源文件估算输出大小，普通任务直接使用原任务 */
function rowEstimateTask(row: TaskRow): WorkspaceTask {
  if (!row.file || row.batchTotal <= 1 || row.task.module !== 'pdf') return row.task
  return { ...row.task, files: [row.file], size: row.file.size }
}

function rowEstimateLabel(row: TaskRow): string {
  const value = estimateBytes(rowEstimateTask(row))
  return value === undefined ? '' : `预估约 ${formatBytes(value)}`
}

function previewSrc(task: WorkspaceTask): string {
  if (task.previewUrl) return task.previewUrl
  if (isImageTask(task) && task.resultUrl && task.options && canPreviewFormat(task.options.targetFormat)) {
    return task.resultUrl
  }
  return ''
}

function taskIcon(task: WorkspaceTask): string {
  return task.icon ?? 'lucide:image'
}

function rowName(row: TaskRow): string {
  return row.file?.name ?? row.task.name
}

function rowSize(row: TaskRow): number {
  return row.file?.size ?? row.task.size
}

function taskNote(task: WorkspaceTask): string {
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
  <section class="task-section" :class="{ 'is-collapsed': isCollapsed && tasks.length > 0 }" aria-label="任务列表">
    <div class="task-section-header">
      <div class="task-title">
        <span class="title-icon"><Icon icon="lucide:list-checks" width="18" /></span>
        <h2>任务列表</h2>
        <span v-if="tasks.length" class="task-count">{{ displayRows.length }}</span>
        <span v-if="completedRowCount" class="success-summary">{{ completedRowCount }} 个已完成</span>
      </div>
      <div v-if="tasks.length" class="task-header-actions">
        <n-button
          quaternary
          size="small"
          :aria-expanded="!isCollapsed"
          :aria-controls="bodyId"
          :aria-label="isCollapsed ? '展开任务列表' : '收起任务列表'"
          :disabled="isClearing"
          @click="isCollapsed = !isCollapsed"
        >
          <template #icon><Icon :icon="isCollapsed ? 'lucide:chevron-down' : 'lucide:chevron-up'" /></template>
          {{ isCollapsed ? '展开' : '收起' }}
        </n-button>
        <n-button quaternary size="small" :disabled="isProcessing || isClearing" @click="handleClear">
          <template #icon><Icon icon="lucide:trash-2" /></template>清空列表
        </n-button>
      </div>
    </div>

    <div class="task-collapsible" :class="{ 'is-collapsed': isCollapsed }">
      <div :id="bodyId" class="task-collapsible-inner">
        <div v-if="tasks.length" class="task-table" :class="{ 'is-clearing': isClearing }">
          <div class="task-table-head">
            <span>文件名</span><span>文件大小</span><span>进度</span><span>状态</span><span>操作</span>
          </div>
          <transition-group name="task-list" tag="div" class="task-table-body">
            <div v-for="row in displayRows" :key="row.key" class="task-row-wrap">
              <div class="task-row">
                <div class="file-cell">
                  <n-image
                    v-if="row.batchIndex === 0 && previewSrc(row.task)"
                    :src="previewSrc(row.task)"
                    :alt="`${row.task.name} 处理结果预览`"
                    width="44"
                    height="44"
                    object-fit="cover"
                    class="result-preview"
                  />
                  <span v-else class="file-icon"><Icon :icon="taskIcon(row.task)" width="21" /></span>
                  <div class="file-names">
                    <strong :title="rowName(row)">{{ rowName(row) }}</strong>
                    <small class="file-output" :title="row.task.outputName">
                      {{ row.task.outputName ? `→ ${row.task.outputName}` : '等待应用当前功能设置' }}
                    </small>
                    <!-- 窄屏隐藏了“文件大小”列，这里补上原大小、预估与结果体积 -->
                    <small class="file-meta">
                      <template v-if="row.task.resultSize !== undefined">
                        原 {{ formatBytes(rowSize(row)) }}
                        <template v-if="row.batchIndex === 0">
                          →
                          <span
                            class="file-meta-value"
                            :class="{ increased: getSizeChange(row.task.size, row.task.resultSize) < 0 }"
                          >{{ formatBytes(row.task.resultSize) }} · {{ sizeChangeText(row.task) }}</span>
                        </template>
                      </template>
                      <template v-else>
                        原 {{ formatBytes(rowSize(row)) }}<template v-if="rowEstimateLabel(row)"> · <span class="file-meta-value" :title="ESTIMATE_HINT">{{ rowEstimateLabel(row) }}</span></template>
                      </template>
                    </small>
                  </div>
                </div>
                <div class="size-cell">
                  <span>{{ formatBytes(rowSize(row)) }}</span>
                  <small
                    v-if="row.task.resultSize !== undefined && row.batchIndex === 0"
                    :class="{ increased: getSizeChange(row.task.size, row.task.resultSize) < 0 }"
                  >
                    → {{ formatBytes(row.task.resultSize) }} · {{ sizeChangeText(row.task) }}
                  </small>
                  <small v-else-if="rowEstimateLabel(row)" :title="ESTIMATE_HINT">{{ rowEstimateLabel(row) }}</small>
                </div>
                <div class="progress-cell">
                  <n-progress
                    type="line"
                    :percentage="Math.round(row.task.progress)"
                    :status="progressStatus(row.task)"
                    :height="6"
                    :border-radius="4"
                    show-indicator
                  >
                    <span class="progress-percent" :class="`is-${progressStatus(row.task)}`">{{ Math.round(row.task.progress) }}%</span>
                  </n-progress>
                </div>
                <div class="status-cell">
                  <n-tag size="small" round :bordered="false" :type="statusMeta[row.task.status].type">
                    <template #icon><Icon :icon="statusMeta[row.task.status].icon" :class="{ spinning: row.task.status === 'processing' }" /></template>
                    {{ statusMeta[row.task.status].label }}
                  </n-tag>
                  <small v-if="row.task.status === 'success' && row.batchIndex === 0 && taskNote(row.task)">{{ taskNote(row.task) }}</small>
                </div>
                <div class="actions-cell">
                  <n-tooltip v-if="row.task.status === 'success'" trigger="hover">
                    <template #trigger>
                      <n-button quaternary circle size="small" aria-label="下载文件" @click="emit('download', row.task)">
                        <template #icon><Icon icon="lucide:download" width="17" /></template>
                      </n-button>
                    </template>
                    下载
                  </n-tooltip>
                  <n-tooltip v-if="row.task.status === 'error'" trigger="hover">
                    <template #trigger>
                      <n-button quaternary circle size="small" aria-label="重试任务" @click="emit('retry', row.task.id)">
                        <template #icon><Icon icon="lucide:rotate-cw" width="16" /></template>
                      </n-button>
                    </template>
                    使用当前设置重试
                  </n-tooltip>
                  <n-tooltip trigger="hover">
                    <template #trigger>
                      <n-button quaternary circle size="small" :disabled="row.task.status === 'processing'" aria-label="移除任务" @click="emit('remove', row.task.id, row.file ? row.batchIndex : undefined)">
                        <template #icon><Icon icon="lucide:x" width="17" /></template>
                      </n-button>
                    </template>
                    移除
                  </n-tooltip>
                </div>
              </div>

              <div v-if="row.task.error && row.batchIndex === 0" class="error-message"><Icon icon="lucide:circle-alert" width="13" />{{ row.task.error }}</div>
            </div>
          </transition-group>
        </div>

        <n-empty v-else class="empty-state" :description="emptyDescription">
          <template #icon><Icon icon="lucide:inbox" width="38" /></template>
          <template #extra><span>{{ emptyHint }}</span></template>
        </n-empty>

        <div v-if="tasks.length" class="task-footer" :class="{ 'is-clearing': isClearing }">
          <span><Icon icon="lucide:info" width="13" />处理结果只保存在当前浏览器内存中，请及时下载</span>
          <n-button type="primary" secondary :disabled="successCount === 0" :loading="isZipping" @click="emit('downloadAll')">
            <template #icon><Icon icon="lucide:package" /></template>
            全部打包下载{{ successCount ? `（${successCount}）` : '' }}
          </n-button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped src="../styles/components/TaskList.css"></style>
