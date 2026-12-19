<script setup lang="ts">
import { Icon } from '@iconify/vue'

withDefaults(defineProps<{
  icon: string
  iconSize?: number
  title: string
  description: string
  /** 右侧胶囊标签文案，如“按需加载引擎” */
  tag?: string
  tagIcon?: string
  /** compact：54px 紧凑摘要（音频）；comfortable：88px 信息卡（PDF 合并） */
  variant?: 'compact' | 'comfortable'
}>(), {
  iconSize: 18,
  tag: '',
  tagIcon: '',
  variant: 'compact',
})
</script>

<template>
  <div class="settings-summary-card" :class="`settings-summary-card--${variant}`">
    <span class="mode-icon"><Icon :icon="icon" :width="iconSize" /></span>
    <div class="mode-copy">
      <strong>{{ title }}</strong>
      <small>{{ description }}</small>
    </div>
    <span v-if="tag" class="mode-tag">
      <Icon v-if="tagIcon" :icon="tagIcon" width="12" />{{ tag }}
    </span>
  </div>
</template>

<style scoped src="../styles/components/SettingsSummaryCard.css"></style>