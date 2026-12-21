<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import GlassSegmented from '../glass/GlassSegmented.vue'
import SettingField from './SettingField.vue'
import SettingsPanel from './SettingsPanel.vue'
import { useOfficeStore } from '../../stores/office'
import type { OfficeOperation } from '../../types/office'
import type { SegmentOption } from '../../types/task'

const emit = defineEmits<{ start: [] }>()
const store = useOfficeStore()
const {
  tableFormat,
  docxFormat,
  currentTasks,
  isProcessing,
} = storeToRefs(store)

// 通过 setOperation 切换功能：处理中锁定，任务按功能分区保留
const operation = computed<OfficeOperation>({
  get: () => store.operation,
  set: (value) => store.setOperation(value),
})

const officeTools: SegmentOption<OfficeOperation>[] = [
  { value: 'table', label: '表格互转', icon: 'lucide:sheet', description: 'XLSX / CSV / JSON' },
  { value: 'docx', label: 'Word 转文本', icon: 'lucide:file-text', description: 'HTML / TXT / MD' },
]

const tableFormatOptions = [
  { label: 'XLSX · Excel 工作簿', value: 'xlsx' as const },
  { label: 'CSV · 逗号分隔文本（UTF-8）', value: 'csv' as const },
  { label: 'JSON · 结构化记录', value: 'json' as const },
]

const docxFormatOptions = [
  { label: 'HTML · 带基础样式的网页文档', value: 'html' as const },
  { label: 'TXT · 纯文本内容', value: 'txt' as const },
  { label: 'Markdown · 适合编辑（.md）', value: 'markdown' as const },
]

const pendingCount = computed(() => currentTasks.value.filter((task) => task.status === 'pending').length)

const noticeText = computed(() => {
  if (operation.value === 'table') {
    return '表格互转：支持 XLSX、XLS、CSV、JSON 输入，导出 XLSX、CSV 或 JSON；多工作表文件默认只转换第一个工作表。'
  }
  return 'Word 转文本：支持 DOCX 与旧版 DOC，导出 HTML、TXT 或 Markdown；旧版 DOC 仅提取正文，复杂排版会简化，无法稳定实现 Word、PPT 互转与排版还原。'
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
  <SettingsPanel
    title="办公文档设置"
    label="办公文档设置"
    panel-class="office-settings-panel"
    :notice="noticeText"
    notice-size="tall"
    :action-text="actionText"
    :action-icon="actionIcon"
    :pending-count="pendingCount"
    :is-processing="isProcessing"
    @start="emit('start')"
  >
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
            <SettingField label="目标格式">
              <n-select
                v-model:value="tableFormat"
                :options="tableFormatOptions"
                :virtual-scroll="false"
                size="large"
                class="format-select"
              />
              <template #help>默认读取第一个工作表；输入与目标格式相同时会提示切换</template>
            </SettingField>
          </div>

          <div v-else key="docx" class="setting-pane">
            <SettingField label="导出格式">
              <n-select
                v-model:value="docxFormat"
                :options="docxFormatOptions"
                :virtual-scroll="false"
                size="large"
                class="format-select"
              />
              <template #help>DOCX 保留标题、列表与表格；旧版 DOC 仅提取正文；复杂版式自动简化</template>
            </SettingField>
          </div>
        </Transition>
      </div>
    </div>
  </SettingsPanel>
</template>
