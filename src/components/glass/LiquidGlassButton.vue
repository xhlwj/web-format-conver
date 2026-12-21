<script setup lang="ts">
import LiquidGlassBase from './LiquidGlassBase.vue'

defineOptions({ inheritAttrs: false })
</script>

<template>
  <LiquidGlassBase element-type="button" v-bind="$attrs">
    <slot />
  </LiquidGlassBase>
</template>