<script setup lang="ts">
defineProps<{
  label: string
}>()
</script>

<template>
  <div class="setting-item">
    <span class="field-label">{{ label }}</span>
    <slot />
    <p v-if="$slots.help" class="setting-help"><slot name="help" /></p>
  </div>
</template>