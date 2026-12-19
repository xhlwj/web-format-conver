<script setup lang="ts">
import { Icon } from '@iconify/vue'
import SettingsNotice from './SettingsNotice.vue'
import StartActionButton from './StartActionButton.vue'

withDefaults(defineProps<{
  /** 面板标题，显示在左上角 */
  title: string
  /** 面板无障碍标签 */
  label: string
  /** 附加到根节点的模块专属类名，如 audio-settings-panel */
  panelClass?: string
  /** 底部功能说明文案 */
  notice: string
  /** 说明区预留高度：compact 70/84px，tall 100px */
  noticeSize?: 'compact' | 'tall'
  actionText: string
  actionIcon: string
  pendingCount: number
  isProcessing: boolean
  queueHint?: string
}>(), {
  panelClass: '',
  noticeSize: 'compact',
  queueHint: '任务将依次处理，处理期间仍可继续添加文件',
})

const emit = defineEmits<{ start: [] }>()
</script>

<template>
  <section class="settings-panel" :class="panelClass" :aria-label="label">
    <div class="panel-heading">
      <div><Icon icon="lucide:sliders-horizontal" width="18" /><h2>{{ title }}</h2></div>
      <span>应用到待处理任务</span>
    </div>

    <slot />

    <SettingsNotice :text="notice" :size="noticeSize" />
    <StartActionButton
      :text="actionText"
      :icon="actionIcon"
      :pending-count="pendingCount"
      :loading="isProcessing"
      @click="emit('start')"
    />
    <p class="queue-hint">{{ queueHint }}</p>
  </section>
</template>