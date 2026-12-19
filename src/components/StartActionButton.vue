<script setup lang="ts">
import { Icon } from '@iconify/vue'

withDefaults(defineProps<{
  text: string
  icon: string
  /** 待处理任务数，大于 0 时按钮进入可点击的强调态 */
  pendingCount: number
  loading?: boolean
}>(), {
  loading: false,
})

const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <n-button
    type="primary"
    size="large"
    block
    strong
    class="start-button"
    :class="{ 'is-ready': pendingCount > 0 }"
    :loading="loading"
    :disabled="pendingCount === 0"
    @click="emit('click')"
  >
    <template #icon><Icon :icon="icon" /></template>
    {{ text }}
  </n-button>
</template>

<style scoped src="../styles/components/StartActionButton.css"></style>