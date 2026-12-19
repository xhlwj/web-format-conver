<script setup lang="ts">
import { computed } from 'vue'
import { Icon } from '@iconify/vue'
import type { ModuleKey } from '../types/converter'

const props = defineProps<{ module: Exclude<ModuleKey, 'image' | 'pdf' | 'office'> }>()
const emit = defineEmits<{ back: [] }>()

const modules = {
  audio: {
    title: '音频转换正在路上',
    description: '第三期将按需加载 ffmpeg.wasm，在浏览器中完成音频转码。',
    icon: 'lucide:audio-lines',
    phase: '第三期',
    features: ['MP3 / WAV / OGG / AAC 互转', '转码组件按需加载', '长音频进度展示', '全程本地处理'],
  },
}

const content = computed(() => modules[props.module])
</script>

<template>
  <section class="module-placeholder">
    <div class="placeholder-icon"><Icon :icon="content.icon" width="36" /></div>
    <n-tag size="small" round :bordered="false">{{ content.phase }}规划</n-tag>
    <h2>{{ content.title }}</h2>
    <p>{{ content.description }}</p>
    <div class="feature-grid">
      <div v-for="feature in content.features" :key="feature"><Icon icon="lucide:check" width="15" />{{ feature }}</div>
    </div>
    <n-button type="primary" secondary @click="emit('back')">
      <template #icon><Icon icon="lucide:arrow-left" /></template>先使用图片转换
    </n-button>
  </section>
</template>

<style scoped>
.module-placeholder { min-height: 490px; padding: 52px 24px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.placeholder-icon { position: relative; width: 80px; height: 80px; display: grid; place-items: center; margin-bottom: 18px; border-radius: 27px; background: radial-gradient(circle at 32% 22%, rgba(255, 255, 255, 0.95), rgba(255, 255, 255, 0.36) 40%, rgba(120, 226, 194, 0.24) 100%), var(--glass-bg-soft); color: var(--brand); box-shadow: inset 0 2px 2px rgba(255, 255, 255, 0.95), inset 0 -9px 16px rgba(8, 90, 68, 0.14), 0 18px 30px -12px rgba(8, 84, 64, 0.36); }
.placeholder-icon::after { content: ''; position: absolute; top: 7px; left: 15%; right: 15%; height: 28%; border-radius: 999px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.9), rgba(255, 255, 255, 0)); pointer-events: none; }
:global(html.dark .placeholder-icon) { background: radial-gradient(circle at 32% 22%, rgba(255, 255, 255, 0.26), rgba(255, 255, 255, 0.05) 42%, rgba(59, 200, 161, 0.14) 100%), var(--glass-bg-soft); box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.3), inset 0 -9px 16px rgba(0, 0, 0, 0.26), 0 18px 30px -12px rgba(0, 0, 0, 0.56); }
h2 { margin: 16px 0 10px; font-size: 22px; }
p { max-width: 520px; margin: 0; color: var(--text-muted); font-size: 13px; line-height: 1.7; }
.feature-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 12px; margin: 28px 0; max-width: 580px; width: 100%; text-align: left; }
.feature-grid > div { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 13px; background: var(--glass-sheen), var(--glass-bg-soft); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), 0 8px 16px -14px rgba(9, 68, 53, 0.42); color: var(--text-muted); font-size: 11px; line-height: 16px; }
:global(html.dark .feature-grid > div) { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 8px 16px -14px rgba(0, 0, 0, 0.55); }
.feature-grid svg { flex-shrink: 0; color: var(--brand); filter: drop-shadow(0 3px 6px rgba(15, 138, 108, 0.25)); }
@media (max-width: 560px) {
  .module-placeholder { min-height: 450px; padding: 38px 8px; }
  .feature-grid { grid-template-columns: 1fr; }
}
</style>
