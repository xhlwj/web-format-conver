<script setup lang="ts">
import { computed } from 'vue'
import { Icon } from '@iconify/vue'
import { storeToRefs } from 'pinia'
import GlassSegmented from './GlassSegmented.vue'
import { usePdfStore } from '../stores/pdf'
import type { PdfOperation } from '../types/pdf'
import type { SegmentOption } from '../types/converter'

const emit = defineEmits<{ start: [] }>()
const store = usePdfStore()
const {
  operation,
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
  <section class="settings-panel pdf-settings-panel" aria-label="PDF 功能设置">
    <div class="panel-heading">
      <div><Icon icon="lucide:sliders-horizontal" width="18" /><h2>PDF 功能设置</h2></div>
      <span>应用到待处理任务</span>
    </div>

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
              <div class="setting-item">
                <span class="field-label">页面尺寸</span>
                <n-select v-model:value="pageSize" :options="pageSizeOptions" :virtual-scroll="false" size="large" class="format-select" />
              </div>
              <div class="setting-item">
                <span class="field-label">页边距</span>
                <n-select v-model:value="margin" :options="marginOptions" :virtual-scroll="false" size="large" class="format-select" />
              </div>
            </div>
            <p class="setting-help">每张图片一页，自动按图片方向选择横版或竖版</p>
          </div>

          <div v-else-if="operation === 'pdf-to-images'" key="pdf-to-images" class="setting-pane">
            <div class="pdf-field-grid">
              <div class="setting-item">
                <span class="field-label">图片格式</span>
                <n-select v-model:value="imageFormat" :options="imageFormatOptions" :virtual-scroll="false" size="large" class="format-select" />
              </div>
              <div class="setting-item">
                <span class="field-label">导出清晰度</span>
                <n-select v-model:value="scale" :options="scaleOptions" :virtual-scroll="false" size="large" class="format-select" />
              </div>
            </div>
            <p class="setting-help">每页导出一张图片；多页结果自动打包为 ZIP</p>
          </div>

          <div v-else-if="operation === 'merge'" key="merge" class="setting-pane">
            <div class="pdf-info-card">
              <span class="pdf-info-icon"><Icon icon="lucide:list-ordered" width="19" /></span>
              <div>
                <strong>按添加顺序合并</strong>
                <small>保留原始页面尺寸与矢量内容，不额外压缩；支持一次添加多个 PDF。</small>
              </div>
            </div>
          </div>

          <div v-else key="split" class="setting-pane">
            <div class="pdf-field-grid">
              <div class="setting-item">
                <span class="field-label">拆分方式</span>
                <n-select v-model:value="splitMode" :options="splitModeOptions" :virtual-scroll="false" size="large" class="format-select" />
              </div>
              <div class="setting-item">
                <span class="field-label">
                  {{ splitMode === 'ranges' ? '页码范围' : splitMode === 'every' ? '每份页数' : '输出规则' }}
                </span>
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
              </div>
            </div>
            <p class="setting-help">{{ splitHelp }}</p>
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

.pdf-tools {
  margin-bottom: 20px;
}

.pdf-tools :deep(.segment-option) {
  min-height: 54px;
  padding: 7px 10px;
}

.pdf-tools :deep(.segment-copy strong) {
  font-size: 12px;
  line-height: 18px;
}

.pdf-tools :deep(.segment-copy small) {
  font-size: 9px;
  line-height: 14px;
}

.pdf-tools :deep(.segment-icon) {
  width: 16px;
  height: 16px;
}

.setting-content {
  display: flex;
  flex-direction: column;
}

.pdf-setting-stage {
  height: 124px;
  min-width: 0;
}

.setting-pane {
  min-width: 0;
}

.pdf-field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  align-items: start;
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

.pdf-field-grid :deep(.n-input) {
  background: var(--glass-sheen), var(--glass-bg-soft) !important;
  box-shadow: var(--shadow-xs) !important;
  border-radius: 13px;
  transition: box-shadow 0.3s ease;
}

.pdf-field-grid :deep(.n-input:hover) {
  box-shadow: var(--shadow-soft) !important;
}

.pdf-field-grid :deep(.n-input .n-input__border),
.pdf-field-grid :deep(.n-input .n-input__state-border) {
  display: none;
}

.pdf-field-grid :deep(.n-input__input-el),
.pdf-field-grid :deep(.n-input__placeholder) {
  font-size: 13px;
}

.pdf-info-card {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 88px;
  padding: 14px 16px;
  border-radius: 16px;
  background: var(--glass-sheen), var(--glass-bg-soft);
  box-shadow: var(--shadow-xs);
}

.pdf-info-icon {
  flex: 0 0 40px;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 13px;
  color: var(--brand);
  background: var(--glass-sheen), var(--brand-soft);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.7), 0 6px 14px -8px rgba(15, 138, 108, 0.35);
}

.pdf-info-card strong,
.pdf-info-card small {
  display: block;
  text-align: left;
}

.pdf-info-card strong {
  color: var(--text-main);
  font-size: 12px;
  line-height: 18px;
  font-weight: 600;
}

.pdf-info-card small {
  margin-top: 4px;
  color: var(--text-muted);
  font-size: 10.5px;
  line-height: 17px;
}

.mode-notice-wrap {
  margin: auto 0 16px;
  height: 70px;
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

@media (max-width: 480px) {
  .pdf-setting-stage {
    height: 174px;
  }

  .pdf-field-grid {
    grid-template-columns: 1fr;
    gap: 10px;
  }
}

@media (max-width: 420px) {
  .mode-notice-wrap {
    height: 84px;
  }

  .pdf-tools :deep(.segment-option) {
    padding: 6px 8px;
    gap: 7px;
  }

  .pdf-tools :deep(.segment-copy strong) {
    font-size: 11px;
  }

  .pdf-tools :deep(.segment-copy small) {
    font-size: 8.5px;
  }

  .pdf-field-grid {
    gap: 8px;
  }

  .format-select :deep(.n-base-selection-label) {
    padding-left: 12px;
  }
}
</style>