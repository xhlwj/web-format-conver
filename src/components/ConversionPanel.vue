<script setup lang="ts">
import { computed } from 'vue'
import { Icon } from '@iconify/vue'
import { storeToRefs } from 'pinia'
import GlassSegmented from './GlassSegmented.vue'
import { useConverterStore } from '../stores/converter'
import type { CompressionMode, ExportFormat, ImageOperation, SegmentOption } from '../types/converter'
import { EXPORT_FORMAT_ORDER, IMAGE_FORMATS, getFormatLabel } from '../utils/file'

const emit = defineEmits<{ start: [] }>()
const store = useConverterStore()
const {
  operationMode,
  targetFormat,
  compressionMode,
  quality,
  pendingCount,
  isProcessing,
} = storeToRefs(store)

const operations: SegmentOption<ImageOperation>[] = [
  { label: '格式转换', value: 'convert', icon: 'lucide:arrow-left-right', description: '更换图片格式' },
  { label: '图片压缩', value: 'compress', icon: 'lucide:minimize-2', description: '减小文件体积' },
]

const formatOptions: { label: string; value: ExportFormat }[] = EXPORT_FORMAT_ORDER.map((value) => ({
  label: `${IMAGE_FORMATS[value].label} · ${IMAGE_FORMATS[value].hint}`,
  value,
}))

const compressionOptions: SegmentOption<CompressionMode>[] = [
  { label: '无损压缩', value: 'lossless', icon: 'lucide:badge-check', description: '优先保持画质' },
  { label: '有损压缩', value: 'lossy', icon: 'lucide:minimize-2', description: '优先减小体积' },
]

const isQualityOpen = computed(() => operationMode.value === 'compress' && compressionMode.value === 'lossy')

const qualityText = computed(() => {
  if (quality.value >= 85) return '画质优先'
  if (quality.value >= 60) return '均衡模式'
  return '体积优先'
})

const modeNotice = computed(() => {
  if (operationMode.value === 'convert') {
    switch (targetFormat.value) {
      case 'jpeg':
        return '格式转换：使用高质量 JPG 输出；透明区域会填充为白色。'
      case 'avif':
        return '格式转换：AVIF 采用高画质编码，保持原始尺寸，压缩率高但处理稍慢。'
      case 'gif':
        return '格式转换：GIF 输出为静态首帧，透明区域填充为白色，最多 256 色。'
      case 'bmp':
        return '格式转换：BMP 为 24 位未压缩位图，透明区域填充白色，文件通常较大。'
      case 'tiff':
        return '格式转换：TIFF 为未压缩输出，保留透明通道，文件体积较大。'
      case 'ico':
        return '格式转换：ICO 最大 256×256，超出会等比缩小，保留透明背景。'
      default:
        return `格式转换：输出高质量 ${getFormatLabel(targetFormat.value)} 文件，保持原始尺寸，不额外调整压缩参数。`
    }
  }
  if (compressionMode.value === 'lossy') {
    return '有损压缩：保持原图格式，可明显缩小体积，画质随质量降低；PNG、BMP、TIFF、ICO 不受滑块影响。'
  }
  return '无损压缩：保持原图格式。PNG、BMP、TIFF、ICO 无损保存，JPG 清理元数据，AVIF 最高画质，WebP、GIF 高质量重编码。'
})

const actionText = computed(() => {
  const action = operationMode.value === 'convert' ? '转换' : '压缩'
  if (isProcessing.value) return `正在${action}…`
  return pendingCount.value > 0 ? `开始${action} · ${pendingCount.value} 个文件` : `开始${action}`
})
</script>

<template>
  <section class="settings-panel" aria-label="图片功能设置">
    <div class="panel-heading">
      <div><Icon icon="lucide:sliders-horizontal" width="18" /><h2>功能设置</h2></div>
      <span>应用到待处理任务</span>
    </div>

    <GlassSegmented
      v-model="operationMode"
      :options="operations"
      variant="cards"
      aria-label="选择图片功能"
      class="operation-switch"
    />

    <div class="setting-content">
      <!-- 左侧交互区与右侧质量滑块区都预留固定高度：切换无损/有损时面板总高度不变，上传区不会被拉伸。 -->
      <div class="setting-stage">
        <Transition name="liquid-swap" mode="out-in">
          <div v-if="operationMode === 'convert'" key="convert" class="setting-pane">
            <div class="setting-item">
              <span class="field-label">目标格式</span>
              <n-select v-model:value="targetFormat" :options="formatOptions" :virtual-scroll="false" size="large" class="format-select" />
              <p class="setting-help">支持 JPG、PNG、WebP、AVIF、GIF、BMP、TIFF、ICO 输出</p>
            </div>
          </div>

          <div v-else key="compress" class="setting-pane">
            <div class="setting-item compression-setting">
              <span class="field-label">压缩模式</span>
              <GlassSegmented
                v-model="compressionMode"
                :options="compressionOptions"
                variant="pill"
                selection-role="radio"
                aria-label="压缩模式"
                class="compression-segment"
              />
              <p class="setting-help">输出格式与原图一致，SVG、HEIC 暂不支持直接压缩</p>
            </div>
          </div>
        </Transition>
      </div>

      <div
        class="quality-slot"
        :class="{ 'is-visible': isQualityOpen }"
        :inert="!isQualityOpen"
        :aria-hidden="!isQualityOpen"
      >
        <div class="quality-slot-inner">
          <div class="setting-item quality-setting">
            <div class="quality-label">
              <span class="field-label">图片质量</span>
              <span><strong>{{ quality }}</strong>% · {{ qualityText }}</span>
            </div>
            <n-slider
              v-model:value="quality"
              :min="0"
              :max="100"
              :step="1"
              :format-tooltip="(value: number) => `${value}%`"
            />
            <div class="quality-extremes"><span>文件更小</span><span>画质更好</span></div>
          </div>
        </div>
      </div>
    </div>

    <div class="mode-notice-wrap">
      <Transition name="mist" mode="out-in">
        <n-alert :key="modeNotice" class="mode-notice" type="info" :show-icon="false">
          {{ modeNotice }}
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
      <template #icon><Icon :icon="operationMode === 'convert' ? 'lucide:arrow-left-right' : 'lucide:minimize-2'" /></template>
      {{ actionText }}
    </n-button>
    <p class="queue-hint">任务将依次处理，处理期间仍可继续添加图片</p>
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
.panel-heading > div,
.quality-label {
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

.operation-switch {
  margin-bottom: 22px;
}

.compression-segment {
  margin-top: 2px;
}

.setting-content {
  display: flex;
  flex-direction: column;
}

.setting-stage {
  height: 124px;
  min-width: 0;
}

.setting-pane {
  min-width: 0;
}

.setting-pane .setting-item {
  margin: 0;
}

.setting-item {
  margin: 0 0 14px;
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

/* 质量滑块：固定高度槽位内做液态显现，不参与高度计算，避免切换无损/有损时整页跳动。 */
.quality-slot {
  height: 94px;
  min-width: 0;
  pointer-events: none;
}

.quality-slot.is-visible {
  pointer-events: auto;
}

.quality-slot-inner {
  height: 100%;
  opacity: 0;
  transform: translateY(-10px) scale(0.98);
  filter: blur(6px);
  transition:
    opacity 0.34s ease,
    transform 0.62s cubic-bezier(0.22, 1.12, 0.36, 1),
    filter 0.42s ease;
  will-change: transform, opacity;
}

.quality-slot.is-visible .quality-slot-inner {
  opacity: 1;
  transform: translateY(0) scale(1);
  filter: blur(0);
}

.quality-setting {
  padding-top: 2px;
  margin-bottom: 0;
}

.quality-label {
  min-height: 20px;
  margin-bottom: 8px;
}

.quality-label .field-label {
  margin: 0;
}

.quality-label > span:last-child {
  color: var(--text-muted);
  font-size: 11px;
  line-height: 20px;
}

.quality-label strong {
  color: var(--brand);
  font-size: 15px;
}

.quality-setting :deep(.n-slider) {
  display: block;
  margin: 12px 0 10px;
}

.quality-extremes {
  display: flex;
  justify-content: space-between;
  color: var(--text-muted);
  font-size: 10px;
  line-height: 16px;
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

@media (max-width: 420px) {
  .mode-notice-wrap {
    height: 84px;
  }
}
</style>