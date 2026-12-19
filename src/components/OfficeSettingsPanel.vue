<script setup lang="ts">
import { computed } from 'vue'
import { Icon } from '@iconify/vue'
import { storeToRefs } from 'pinia'
import GlassSegmented from './GlassSegmented.vue'
import { useOfficeStore } from '../stores/office'
import type { OfficeOperation } from '../types/office'
import type { SegmentOption } from '../types/converter'

const emit = defineEmits<{ start: [] }>()
const store = useOfficeStore()
const {
  operation,
  tableFormat,
  docxFormat,
  currentTasks,
  isProcessing,
} = storeToRefs(store)

const officeTools: SegmentOption<OfficeOperation>[] = [
  { value: 'table', label: '表格互转', icon: 'lucide:sheet', description: 'XLSX / CSV / JSON' },
  { value: 'docx', label: 'DOCX 转文本', icon: 'lucide:file-text', description: 'HTML / TXT' },
]

const tableFormatOptions = [
  { label: 'XLSX · Excel 工作簿', value: 'xlsx' as const },
  { label: 'CSV · 逗号分隔文本（UTF-8）', value: 'csv' as const },
  { label: 'JSON · 结构化记录', value: 'json' as const },
]

const docxFormatOptions = [
  { label: 'HTML · 带基础样式的网页文档', value: 'html' as const },
  { label: 'TXT · 纯文本内容', value: 'txt' as const },
]

const pendingCount = computed(() => currentTasks.value.filter((task) => task.status === 'pending').length)

const noticeText = computed(() => {
  if (operation.value === 'table') {
    return '表格互转：支持 XLSX、XLS、CSV、JSON 输入，导出 XLSX、CSV 或 JSON；多工作表文件默认只转换第一个工作表。'
  }
  return 'DOCX 转文本：支持导出带基础样式的 HTML 或纯文本 TXT；复杂排版会简化，无法稳定实现 Word、PPT 互转、复杂排版还原。'
})

const actionText = computed(() => {
  if (isProcessing.value) return operation.value === 'table' ? '正在转换表格…' : '正在导出文档…'
  if (pendingCount.value === 0) return operation.value === 'table' ? '转换表格' : '导出文档'
  const verb = operation.value === 'table' ? '转换表格' : '导出文档'
  return `${verb} · ${pendingCount.value} 个文件`
})

const actionIcon = computed(() => (operation.value === 'table' ? 'lucide:arrow-left-right' : 'lucide:file-text'))
</script>

<template>
  <section class="settings-panel office-settings-panel" aria-label="办公文档设置">
    <div class="panel-heading">
      <div><Icon icon="lucide:sliders-horizontal" width="18" /><h2>办公文档设置</h2></div>
      <span>应用到待处理任务</span>
    </div>

    <GlassSegmented
      v-model="operation"
      :options="officeTools"
      :columns="2"
      variant="cards"
      aria-label="选择办公文档功能"
      class="office-tools"
    />

    <div class="setting-content">
      <div class="office-setting-stage">
        <Transition name="liquid-swap" mode="out-in">
          <div v-if="operation === 'table'" key="table" class="setting-pane">
            <div class="setting-item">
              <span class="field-label">目标格式</span>
              <n-select
                v-model:value="tableFormat"
                :options="tableFormatOptions"
                :virtual-scroll="false"
                size="large"
                class="format-select"
              />
            </div>
            <p class="setting-help">默认读取第一个工作表；输入与目标格式相同时会提示切换</p>
          </div>

          <div v-else key="docx" class="setting-pane">
            <div class="setting-item">
              <span class="field-label">导出格式</span>
              <n-select
                v-model:value="docxFormat"
                :options="docxFormatOptions"
                :virtual-scroll="false"
                size="large"
                class="format-select"
              />
            </div>
            <p class="setting-help">提取正文段落与表格文字；复杂版式会自动简化</p>
          </div>
        </Transition>
      </div>
    </div>

    <div class="mode-notice-wrap">
      <Transition name="mist" mode="out-in">
        <n-alert :key="noticeText" class="mode-notice" type="info" :show-icon="false">
          {{ noticeText }}
        </n-alert>
      </Transition>
    </div>

    <n-button
      type="primary"
      size="large"
      block
      strong
      class="start-button"
      :class="{ 'is-ready': pendingCount > 0 }"
      :loading="isProcessing"
      :disabled="pendingCount === 0"
      @click="emit('start')"
    >
      <template #icon><Icon :icon="actionIcon" /></template>
      {{ actionText }}
    </n-button>
    <p class="queue-hint">任务将依次处理，处理期间仍可继续添加文件</p>
  </section>
</template>

<style scoped>
.settings-panel {
  min-height: 356px;
  padding: 2px 0 0;
  display: flex;
  flex-direction: column;
}

.panel-heading,
.panel-heading > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.panel-heading {
  min-height: 24px;
  margin-bottom: 18px;
}

.panel-heading > div {
  gap: 8px;
  justify-content: flex-start;
  color: var(--brand);
}

.panel-heading h2 {
  margin: 0;
  color: var(--text-main);
  font-size: 16px;
  font-weight: 650;
  line-height: 24px;
}

.panel-heading > span {
  color: var(--text-muted);
  font-size: 10px;
  line-height: 20px;
}

.office-tools {
  margin-bottom: 20px;
}

.office-tools :deep(.segment-option) {
  min-height: 54px;
  padding: 7px 10px;
}

.office-tools :deep(.segment-copy strong) {
  font-size: 12px;
  line-height: 18px;
}

.office-tools :deep(.segment-copy small) {
  font-size: 9px;
  line-height: 14px;
}

.office-tools :deep(.segment-icon) {
  width: 16px;
  height: 16px;
}

.setting-content {
  display: flex;
  flex-direction: column;
}

.office-setting-stage {
  height: 112px;
  min-width: 0;
}

.setting-pane {
  min-width: 0;
}

.setting-item {
  margin: 0;
  min-width: 0;
}

.field-label {
  display: block;
  min-height: 20px;
  margin-bottom: 8px;
  color: var(--text-main);
  font-size: 12px;
  font-weight: 600;
  line-height: 20px;
  text-align: left;
}

.setting-help {
  margin: 7px 0 0;
  color: var(--text-muted);
  font-size: 11px;
  line-height: 18px;
  text-align: left;
}

.format-select :deep(.n-base-selection) {
  background: var(--glass-sheen), var(--glass-bg-soft) !important;
  box-shadow: var(--shadow-xs) !important;
  border-radius: 13px;
  transition: box-shadow 0.3s ease, transform 0.3s ease;
}

.format-select :deep(.n-base-selection:hover) {
  box-shadow: var(--shadow-soft) !important;
}

.format-select :deep(.n-base-selection-label),
.format-select :deep(.n-base-selection-input) {
  border-radius: 13px;
}

.format-select :deep(.n-base-selection__border),
.format-select :deep(.n-base-selection__state-border) {
  display: none;
}

.mode-notice-wrap {
  margin: auto 0 16px;
  height: 84px;
  display: flex;
  align-items: flex-end;
}

.mode-notice {
  width: 100%;
  position: static;
  min-height: 0;
  margin: 0;
  padding: 0;
  overflow: visible;
  font-size: 11px;
  line-height: 1.7;
  text-align: left;
  white-space: normal;
  word-break: break-word;
  background: var(--glass-sheen), var(--glass-bg-soft) !important;
  box-shadow: var(--shadow-xs) !important;
  --n-padding: 11px 13px !important;
}

.mode-notice :deep(.n-alert-body) {
  min-width: 0;
  font-size: 11px;
  line-height: 1.7;
}

.mode-notice :deep(.n-alert-body__content) {
  font-size: 11px;
  line-height: 1.7;
}

.queue-hint {
  margin: 8px 0 0;
  color: var(--text-muted);
  text-align: center;
  font-size: 10px;
  line-height: 18px;
}

.start-button {
  position: relative;
  overflow: hidden;
  color: var(--text-muted) !important;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0.04)), var(--glass-bg-soft) !important;
  box-shadow: var(--shadow-xs) !important;
  transition:
    transform 0.32s cubic-bezier(0.22, 1.3, 0.36, 1),
    box-shadow 0.32s ease,
    background 0.32s ease !important;
}

.start-button.is-ready {
  color: #fff !important;
  background: linear-gradient(135deg, #24b891 0%, #0f8a6c 54%, #0b7565 100%) !important;
  box-shadow:
    0 16px 30px -12px rgba(15, 138, 108, 0.62),
    inset 0 1px 0 rgba(255, 255, 255, 0.52),
    inset 0 -3px 8px rgba(0, 54, 42, 0.24) !important;
}

.start-button.is-ready::before {
  content: '';
  position: absolute;
  inset: 1px 1px 48% 1px;
  border-radius: 12px 12px 45% 45%;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.34), rgba(255, 255, 255, 0));
  pointer-events: none;
}

.start-button.is-ready:hover:not(.n-button--disabled) {
  transform: translateY(-1px);
  box-shadow:
    0 20px 36px -12px rgba(15, 138, 108, 0.7),
    inset 0 1px 0 rgba(255, 255, 255, 0.58),
    inset 0 -3px 8px rgba(0, 54, 42, 0.24) !important;
}

.start-button.is-ready:active:not(.n-button--disabled) {
  transform: translateY(1px) scale(0.992);
}

.start-button :deep(.n-button__content),
.start-button :deep(.n-button__icon) {
  position: relative;
  z-index: 1;
}

@media (max-width: 420px) {
  .office-tools :deep(.segment-option) {
    padding: 6px 8px;
    gap: 7px;
  }

  .office-tools :deep(.segment-copy strong) {
    font-size: 11px;
  }

  .office-tools :deep(.segment-copy small) {
    font-size: 8.5px;
  }

  .format-select :deep(.n-base-selection-label) {
    padding-left: 12px;
  }
}
</style>