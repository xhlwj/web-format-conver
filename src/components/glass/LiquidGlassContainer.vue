<script setup lang="ts">
import LiquidGlassBase from './LiquidGlassBase.vue'

defineOptions({ inheritAttrs: false })

withDefaults(defineProps<{
  /** 渲染的语义标签，默认 div（可按需使用 section / header） */
  as?: 'div' | 'section' | 'header'
}>(), {
  as: 'div',
})
</script>

<template>
  <LiquidGlassBase :element-type="as" v-bind="$attrs">
    <slot />
  </LiquidGlassBase>
</template>