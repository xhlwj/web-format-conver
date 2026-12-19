<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useAudioStore } from '../stores/audio'
import type { AudioOutputFormat, AudioQuality } from '../types/audio'
import {
  AUDIO_OUTPUT_META,
  AUDIO_OUTPUT_ORDER,
  AUDIO_QUALITY_META,
  AUDIO_QUALITY_ORDER,
} from '../utils/audio'
import SettingField from './SettingField.vue'
import SettingsPanel from './SettingsPanel.vue'
import SettingsSummaryCard from './SettingsSummaryCard.vue'

const PCM_QUALITY = 'pcm'
type QualitySelectValue = AudioQuality | typeof PCM_QUALITY

const emit = defineEmits<{ start: [] }>()
const store = useAudioStore()
const { format, quality, tasks, isProcessing } = storeToRefs(store)

const formatOptions = AUDIO_OUTPUT_ORDER.map((value) => ({
  label: AUDIO_OUTPUT_META[value].optionLabel,
  value,
}))

const qualityOptions = computed(() => {
  if (format.value === 'wav') {
    return [{ label: 'PCM 16-bit · 无损', value: PCM_QUALITY as QualitySelectValue }]
  }
  return AUDIO_QUALITY_ORDER.map((value) => ({
    label: AUDIO_QUALITY_META[value].label,
    value: value as QualitySelectValue,
  }))
})

const qualityValue = computed<QualitySelectValue>(() => (format.value === 'wav' ? PCM_QUALITY : quality.value))

function onQualityChange(value: QualitySelectValue): void {
  if (value !== PCM_QUALITY) quality.value = value
}

const pendingCount = computed(() => tasks.value.filter((task) => task.status === 'pending').length)

const helpText = computed(() => {
  const meta = AUDIO_OUTPUT_META[format.value]
  return `保留原始采样率与声道，${meta.hint}`
})

const noticeText = '音频转码全部在本地完成，首次转换会按需加载约 30 MB 的本地转码引擎,大文件或长音频会占用较高内存，请勿在转换期间刷新页面。不支持视频文件、加密音频与音频编辑。'

const actionText = computed(() => {
  if (isProcessing.value) return '正在转码音频…'
  if (pendingCount.value === 0) return '开始转换'
  return `开始转换 · ${pendingCount.value} 个文件`
})

function onFormatChange(value: AudioOutputFormat): void {
  format.value = value
}
</script>

<template>
  <SettingsPanel
    title="音频转换设置"
    label="音频转换设置"
    panel-class="audio-settings-panel"
    :notice="noticeText"
    notice-size="tall"
    :action-text="actionText"
    action-icon="lucide:audio-lines"
    :pending-count="pendingCount"
    :is-processing="isProcessing"
    @start="emit('start')"
  >
    <SettingsSummaryCard
      class="audio-mode-card"
      variant="compact"
      icon="lucide:audio-lines"
      title="音频格式转码"
      description="MP3 · WAV · OGG · AAC"
      tag="按需加载引擎"
      tag-icon="lucide:cpu"
    />

    <div class="setting-content">
      <div class="audio-setting-stage">
        <div class="audio-field-grid">
          <SettingField label="输出格式">
            <n-select
              :value="format"
              :options="formatOptions"
              :virtual-scroll="false"
              size="large"
              class="format-select"
              @update:value="onFormatChange"
            />
          </SettingField>
          <SettingField :label="format === 'wav' ? '输出编码' : '音质码率'">
            <n-select
              :value="qualityValue"
              :options="qualityOptions"
              :virtual-scroll="false"
              :disabled="format === 'wav'"
              size="large"
              class="format-select"
              @update:value="onQualityChange"
            />
          </SettingField>
        </div>
        <p class="setting-help">{{ helpText }}</p>
      </div>
    </div>
  </SettingsPanel>
</template>

<style scoped src="../styles/components/AudioSettingsPanel.css"></style>