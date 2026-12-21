<script setup lang="ts">
import LiquidGlassBase from './LiquidGlassBase.vue'

defineOptions({ inheritAttrs: false })

withDefaults(defineProps<{
  href?: string
  target?: string
  rel?: string
  download?: string | boolean
}>(), {
  href: '#',
  target: '_self',
  rel: '',
  download: false,
})
</script>

<template>
  <LiquidGlassBase
    element-type="a"
    :href="href"
    :target="target"
    :rel="rel"
    :download="download"
    v-bind="$attrs"
  >
    <slot />
  </LiquidGlassBase>
</template>