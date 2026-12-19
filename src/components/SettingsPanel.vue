<script setup lang="ts">
import { ref } from 'vue'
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

const panelRef = ref<HTMLElement>()

function handleStart(): void {
  emit('start')
  // 窄屏下任务列表排在设置面板上方，开始处理后自动滚回任务列表，便于直接看到进度。
  // 使用 window.scrollTo 而不是 scrollIntoView：后者会连带滚动内部带 overflow 的祖先容器，
  // 一旦卡片被滚动出偏移量，移动端触摸无法再把它滑回去，页面看起来就像“卡死”。
  if (!window.matchMedia('(max-width: 800px)').matches) return
  const taskSection = panelRef.value?.closest('.module-workspace')?.querySelector<HTMLElement>('.task-section')
  if (!taskSection) return
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const headerOffset = 66
  const top = Math.max(0, taskSection.getBoundingClientRect().top + window.scrollY - headerOffset)
  window.scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' })
}
</script>

<template>
  <section ref="panelRef" class="settings-panel" :class="panelClass" :aria-label="label">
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
      @click="handleStart"
    />
    <p class="queue-hint">{{ queueHint }}</p>
  </section>
</template>