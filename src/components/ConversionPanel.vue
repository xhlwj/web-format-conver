<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import GlassSegmented from './GlassSegmented.vue'
import SettingField from './SettingField.vue'
import SettingsPanel from './SettingsPanel.vue'
import { useConverterStore } from '../stores/converter'
import type { CompressionMode, ExportFormat, ImageOperation } from '../types/converter'
import type { SegmentOption } from '../types/task'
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

const actionIcon = computed(() => (operationMode.value === 'convert' ? 'lucide:arrow-left-right' : 'lucide:minimize-2'))

const actionText = computed(() => {
  const action = operationMode.value === 'convert' ? '转换' : '压缩'
  if (isProcessing.value) return `正在${action}…`
  return pendingCount.value > 0 ? `开始${action} · ${pendingCount.value} 个文件` : `开始${action}`
})
</script>

<template>
  <SettingsPanel
    title="功能设置"
    label="图片功能设置"
    :notice="modeNotice"
    :action-text="actionText"
    :action-icon="actionIcon"
    :pending-count="pendingCount"
    :is-processing="isProcessing"
    queue-hint="任务将依次处理，处理期间仍可继续添加图片"
    @start="emit('start')"
  >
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
            <SettingField label="目标格式">
              <n-select v-model:value="targetFormat" :options="formatOptions" :virtual-scroll="false" size="large" class="format-select" />
              <template #help>支持 JPG、PNG、WebP、AVIF、GIF、BMP、TIFF、ICO 输出</template>
            </SettingField>
          </div>

          <div v-else key="compress" class="setting-pane">
            <SettingField label="压缩模式" class="compression-setting">
              <GlassSegmented
                v-model="compressionMode"
                :options="compressionOptions"
                variant="pill"
                selection-role="radio"
                aria-label="压缩模式"
                class="compression-segment"
              />
              <template #help>输出格式与原图一致，SVG、HEIC 暂不支持直接压缩</template>
            </SettingField>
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
  </SettingsPanel>
</template>

<style scoped src="../styles/components/ConversionPanel.css"></style>
