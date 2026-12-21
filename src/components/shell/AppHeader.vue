<script setup lang="ts">
import { Icon } from '@iconify/vue'
import LiquidGlassButton from '../glass/LiquidGlassButton.vue'
import LiquidGlassContainer from '../glass/LiquidGlassContainer.vue'
import LiquidGlassLink from '../glass/LiquidGlassLink.vue'

defineProps<{
  isDark: boolean
}>()

const emit = defineEmits<{
  toggleTheme: [event: MouseEvent]
  home: []
}>()
</script>

<template>
  <LiquidGlassContainer as="header" class="site-header">
    <div class="header-inner">
      <a class="brand" href="#" aria-label="本地格式转换首页" @click.prevent="emit('home')">
        <span class="brand-mark"><Icon icon="lucide:refresh-cw" /></span>
        <span>
          <strong>格式转换工具</strong>
          <small>LOCAL CONVERT</small>
        </span>
      </a>
      <div class="header-actions">
        <LiquidGlassLink
          class="github-pill"
          href="https://github.com/xhlwj/web-format-conver"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub 项目仓库（新窗口打开）"
          title="https://github.com/xhlwj/web-format-conver"
        >
          <Icon icon="lucide:github" width="15" />
          <span>GitHub</span>
        </LiquidGlassLink>
        <LiquidGlassButton
          type="button"
          class="theme-toggle"
          :aria-label="isDark ? '切换浅色模式' : '切换深色模式'"
          @click="emit('toggleTheme', $event)"
        >
          <Transition name="theme-icon" mode="out-in">
            <Icon :key="isDark ? 'sun' : 'moon'" :icon="isDark ? 'lucide:sun' : 'lucide:moon'" width="19" />
          </Transition>
        </LiquidGlassButton>
      </div>
    </div>
  </LiquidGlassContainer>
</template>
