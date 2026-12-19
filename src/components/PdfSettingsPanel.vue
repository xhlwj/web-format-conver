<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import GlassSegmented from './GlassSegmented.vue'
import SettingField from './SettingField.vue'
import SettingsPanel from './SettingsPanel.vue'
import SettingsSummaryCard from './SettingsSummaryCard.vue'
import { usePdfStore } from '../stores/pdf'
import type { PdfOperation } from '../types/pdf'
import type { SegmentOption } from '../types/task'

const emit = defineEmits<{ start: [] }>()
const store = usePdfStore()
const {
  pageSize,
  margin,
  imageFormat,
  scale,
  splitMode,
  splitEvery,
  splitRanges,
  currentTasks,
  isProcessing,
} = storeToRefs(store)

// 通过 setOperation 切换功能，使同属 PDF 类型的功能之间切换时沿用已上传的 PDF
const operation = computed<PdfOperation>({
  get: () => store.operation,
  set: (value) => store.setOperation(value),
})

const pdfTools: SegmentOption<PdfOperation>[] = [
  { value: 'images-to-pdf', label: '图片转 PDF', icon: 'lucide:images', description: '多张图片生成 PDF' },
  { value: 'pdf-to-images', label: 'PDF 转图片', icon: 'lucide:image-down', description: '逐页导出为图片' },
  { value: 'merge', label: 'PDF 合并', icon: 'lucide:combine', description: '多个 PDF 合成一个' },
  { value: 'split', label: 'PDF 拆分', icon: 'lucide:scissors', description: '按页数或范围拆分' },
]

const pageSizeOptions = [
  { label: 'A4 纸张 · 自动横竖版', value: 'a4' as const },
  { label: '原始尺寸 · 按图片比例', value: 'original' as const },
]

const marginOptions = [
  { label: '无边距', value: 'none' as const },
  { label: '小边距', value: 'small' as const },
  { label: '中等边距', value: 'medium' as const },
  { label: '大边距', value: 'large' as const },
]

const imageFormatOptions = [
  { label: 'PNG · 无损清晰', value: 'png' as const },
  { label: 'JPG · 体积更小', value: 'jpeg' as const },
  { label: 'WebP · 现代压缩', value: 'webp' as const },
]

const scaleOptions: { label: string; value: 1 | 2 | 3 }[] = [
  { label: '标准 · 1× 清晰度', value: 1 },
  { label: '高清 · 2× 清晰度', value: 2 },
  { label: '超清 · 3× 清晰度', value: 3 },
]

const splitModeOptions = [
  { label: '每 N 页拆分一份', value: 'every' as const },
  { label: '逐页拆分', value: 'each' as const },
  { label: '自定义页码范围', value: 'ranges' as const },
]

const pendingTasks = computed(() => currentTasks.value.filter((task) => task.status === 'pending'))
const pendingCount = computed(() => pendingTasks.value.length)
const pendingFileCount = computed(() => pendingTasks.value.reduce((sum, task) => sum + task.files.length, 0))

const noticeText = computed(() => {
  switch (operation.value) {
    case 'images-to-pdf':
      return '图片转 PDF：按添加顺序每张图片一页，透明区域填充白色，大图自动等比缩放适配页面。'
    case 'pdf-to-images':
      return 'PDF 转图片：每页导出一张图片，多页自动打包为 ZIP；清晰度越高，占用的内存越大。'
    case 'merge':
      return 'PDF 合并：按添加顺序合并为一个 PDF，保留原始页面尺寸与内容；加密 PDF 无法合并。'
    default:
      return 'PDF 拆分：自定义范围示例 1-3, 5, 8-10；输出多个文件时自动打包为 ZIP。'
  }
})

const splitHelp = computed(() => {
  if (splitMode.value === 'each') return '每个页面输出一个独立 PDF；多个文件会自动打包为 ZIP'
  if (splitMode.value === 'every') return '按设定页数依次拆分，最后一份不足时保留剩余页面'
  return '示例 1-3, 5, 8-10；重叠或超出总页数会提示'
})

const actionVerb = computed(() => {
  switch (operation.value) {
    case 'images-to-pdf':
      return '生成 PDF'
    case 'pdf-to-images':
      return '导出图片'
    case 'merge':
      return '合并 PDF'
    default:
      return '拆分 PDF'
  }
})

const actionIcon = computed(() => {
  switch (operation.value) {
    case 'images-to-pdf':
      return 'lucide:file-plus'
    case 'pdf-to-images':
      return 'lucide:image-down'
    case 'merge':
      return 'lucide:combine'
    default:
      return 'lucide:scissors'
  }
})

const actionText = computed(() => {
  if (isProcessing.value) return `正在${actionVerb.value}…`
  if (pendingCount.value === 0) return actionVerb.value
  if (operation.value === 'images-to-pdf') return `${actionVerb.value} · ${pendingFileCount.value} 张图片`
  if (operation.value === 'merge') return `${actionVerb.value} · ${pendingFileCount.value} 个文件`
  if (operation.value === 'pdf-to-images') return `${actionVerb.value} · ${pendingFileCount.value} 个 PDF`
  return `${actionVerb.value} · ${pendingFileCount.value} 个文件`
})
</script>

<template>
  <SettingsPanel
    title="PDF 功能设置"
    label="PDF 功能设置"
    panel-class="pdf-settings-panel"
    :notice="noticeText"
    :action-text="actionText"
    :action-icon="actionIcon"
    :pending-count="pendingCount"
    :is-processing="isProcessing"
    @start="emit('start')"
  >
    <GlassSegmented
      v-model="operation"
      :options="pdfTools"
      :columns="2"
      variant="cards"
      aria-label="选择 PDF 功能"
      class="pdf-tools"
    />

    <div class="setting-content">
      <div class="pdf-setting-stage">
        <Transition name="liquid-swap" mode="out-in">
          <div v-if="operation === 'images-to-pdf'" key="images-to-pdf" class="setting-pane">
            <div class="pdf-field-grid">
              <SettingField label="页面尺寸">
                <n-select v-model:value="pageSize" :options="pageSizeOptions" :virtual-scroll="false" size="large" class="format-select" />
              </SettingField>
              <SettingField label="页边距">
                <n-select v-model:value="margin" :options="marginOptions" :virtual-scroll="false" size="large" class="format-select" />
              </SettingField>
            </div>
            <p class="setting-help">每张图片一页，自动按图片方向选择横版或竖版</p>
          </div>

          <div v-else-if="operation === 'pdf-to-images'" key="pdf-to-images" class="setting-pane">
            <div class="pdf-field-grid">
              <SettingField label="图片格式">
                <n-select v-model:value="imageFormat" :options="imageFormatOptions" :virtual-scroll="false" size="large" class="format-select" />
              </SettingField>
              <SettingField label="导出清晰度">
                <n-select v-model:value="scale" :options="scaleOptions" :virtual-scroll="false" size="large" class="format-select" />
              </SettingField>
            </div>
            <p class="setting-help">每页导出一张图片；多页结果自动打包为 ZIP</p>
          </div>

          <div v-else-if="operation === 'merge'" key="merge" class="setting-pane">
            <SettingsSummaryCard
              class="pdf-info-card"
              variant="comfortable"
              icon="lucide:list-ordered"
              :icon-size="19"
              title="按添加顺序合并"
              description="保留原始页面尺寸与矢量内容，不额外压缩；支持一次添加多个 PDF。"
            />
          </div>

          <div v-else key="split" class="setting-pane">
            <div class="pdf-field-grid">
              <SettingField label="拆分方式">
                <n-select v-model:value="splitMode" :options="splitModeOptions" :virtual-scroll="false" size="large" class="format-select" />
              </SettingField>
              <SettingField :label="splitMode === 'ranges' ? '页码范围' : splitMode === 'every' ? '每份页数' : '输出规则'">
                <n-input
                  v-if="splitMode === 'ranges'"
                  v-model:value="splitRanges"
                  size="large"
                  placeholder="例如 1-3, 5, 8-10"
                  class="pdf-input"
                />
                <n-input-number
                  v-else-if="splitMode === 'every'"
                  v-model:value="splitEvery"
                  size="large"
                  :min="1"
                  :max="999"
                  :precision="0"
                  class="pdf-input"
                />
                <n-input v-else :value="'每页输出一个独立 PDF'" readonly size="large" class="pdf-input" />
              </SettingField>
            </div>
            <p class="setting-help">{{ splitHelp }}</p>
          </div>
        </Transition>
      </div>
    </div>
  </SettingsPanel>
</template>

<style scoped src="../styles/components/PdfSettingsPanel.css"></style>
