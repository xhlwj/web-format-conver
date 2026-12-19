<script setup lang="ts">
import { computed } from 'vue'
import { Icon } from '@iconify/vue'
import type { ConversionTask, TaskStatus } from '../types/converter'
import type { WorkspaceTask } from '../types/workspace'
import { canPreviewFormat, formatBytes, getSizeChange } from '../utils/file'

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
  remove: [id: string]
}>()

const successCount = computed(() => props.tasks.filter((task) => task.status === 'success' && task.resultBlob).length)

const statusMeta: Record<TaskStatus, { label: string; type: 'default' | 'info' | 'success' | 'error'; icon: string }> = {
  pending: { label: '待处理', type: 'default', icon: 'lucide:clock-3' },
  processing: { label: '处理中', type: 'info', icon: 'lucide:loader-circle' },
  success: { label: '已完成', type: 'success', icon: 'lucide:check' },
  error: { label: '失败', type: 'error', icon: 'lucide:triangle-alert' },
}

function isImageTask(task: WorkspaceTask): task is ConversionTask {
  const options = task.options as Record<string, unknown> | undefined
  return Boolean(options) && 'targetFormat' in (options ?? {})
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

function estimateLabel(task: WorkspaceTask): string {
  const value = estimateBytes(task)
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
                <small class="file-output" :title="task.outputName">
                  {{ task.outputName ? `→ ${task.outputName}` : '等待应用当前功能设置' }}
                </small>
                <!-- 窄屏隐藏了“文件大小”列，这里补上原大小、预估与结果体积 -->
                <small class="file-meta">
                  <template v-if="task.resultSize !== undefined">
                    原 {{ formatBytes(task.size) }} →
                    <span
                      class="file-meta-value"
                      :class="{ increased: getSizeChange(task.size, task.resultSize) < 0 }"
                    >{{ formatBytes(task.resultSize) }} · {{ sizeChangeText(task) }}</span>
                  </template>
                  <template v-else>
                    原 {{ formatBytes(task.size) }}<template v-if="estimateLabel(task)"> · <span class="file-meta-value" :title="ESTIMATE_HINT">{{ estimateLabel(task) }}</span></template>
                  </template>
                </small>
              </div>
            </div>
            <div class="size-cell">
              <span>{{ formatBytes(task.size) }}</span>
              <small v-if="task.resultSize !== undefined" :class="{ increased: getSizeChange(task.size, task.resultSize) < 0 }">
                → {{ formatBytes(task.resultSize) }} · {{ sizeChangeText(task) }}
              </small>
              <small v-else-if="estimateLabel(task)" :title="ESTIMATE_HINT">{{ estimateLabel(task) }}</small>
            </div>
            <div class="progress-cell">
              <n-progress
                type="line"
                :percentage="Math.round(task.progress)"
                :status="progressStatus(task)"
                :height="6"
                :border-radius="4"
                show-indicator
              >
                <span class="progress-percent" :class="`is-${progressStatus(task)}`">{{ Math.round(task.progress) }}%</span>
              </n-progress>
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

<style scoped src="../styles/components/TaskList.css"></style>
