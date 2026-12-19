<script setup lang="ts">
withDefaults(defineProps<{
  text: string
  /** compact：默认 70px（≤420px 84px）；tall：100px */
  size?: 'compact' | 'tall'
}>(), {
  size: 'compact',
})
</script>

<template>
  <div class="mode-notice-wrap" :class="`mode-notice-wrap--${size}`">
    <Transition name="mist" mode="out-in">
      <n-alert :key="text" class="mode-notice" type="info" :show-icon="false">
        {{ text }}
      </n-alert>
    </Transition>
  </div>
</template>

<style scoped src="../styles/components/SettingsNotice.css"></style>