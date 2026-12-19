<script setup lang="ts">
import { darkTheme } from 'naive-ui'
import GlassFilterDefs from './components/GlassFilterDefs.vue'
import WorkspaceApp from './components/WorkspaceApp.vue'
import { useTheme } from './composables/useTheme'

const { isDark, themeOverrides } = useTheme()
</script>

<template>
  <n-config-provider :theme="isDark ? darkTheme : null" :theme-overrides="themeOverrides">
    <n-global-style />
    <GlassFilterDefs />
    <n-message-provider placement="top" :max="3">
      <WorkspaceApp v-model:is-dark="isDark" />
    </n-message-provider>
  </n-config-provider>
</template>