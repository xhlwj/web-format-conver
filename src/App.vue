<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { darkTheme, type GlobalThemeOverrides } from 'naive-ui'
import WorkspaceApp from './components/WorkspaceApp.vue'
import glassMapUrl from './assets/glass-map.png?url'

const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
const isDark = ref(localStorage.getItem('local-convert-theme') === 'dark' ||
  (!localStorage.getItem('local-convert-theme') && prefersDark))

const themeOverrides = computed<GlobalThemeOverrides>(() => ({
  common: {
    primaryColor: '#0f8a6c',
    primaryColorHover: '#19a985',
    primaryColorPressed: '#0a6f57',
    primaryColorSuppl: '#0f8a6c',
    borderRadius: '12px',
    borderRadiusSmall: '10px',
    fontFamily: 'Inter, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    bodyColor: isDark.value ? '#06110e' : '#e8f2ee',
    borderColor: 'transparent',
    dividerColor: 'transparent',
  },
  Card: {
    borderRadius: '22px',
  },
  Button: {
    heightMedium: '38px',
    heightLarge: '46px',
    borderRadiusMedium: '10px',
    borderRadiusLarge: '13px',
  },
  Alert: {
    border: 'none',
    borderInfo: 'none',
    colorInfo: 'transparent',
    contentTextColorInfo: isDark.value ? '#d5ece4' : '#2f4c43',
  },
  Select: {
    peers: {
      InternalSelection: {
        border: '0 solid transparent',
        borderHover: '0 solid transparent',
        borderActive: '0 solid transparent',
        borderFocus: '0 solid transparent',
        color: isDark.value ? 'rgba(255, 255, 255, 0.07)' : 'rgba(255, 255, 255, 0.36)',
        colorActive: isDark.value ? 'rgba(255, 255, 255, 0.07)' : 'rgba(255, 255, 255, 0.36)',
        boxShadowHover: isDark.value
          ? '0 12px 24px -14px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.14)'
          : '0 12px 24px -14px rgba(9, 68, 53, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.75)',
        boxShadowActive: '0 0 0 3px rgba(15, 138, 108, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.55)',
        boxShadowFocus: '0 0 0 3px rgba(15, 138, 108, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.55)',
      },
    },
  },
  Slider: {
    railColor: isDark.value ? 'rgba(255, 255, 255, 0.12)' : 'rgba(12, 70, 55, 0.14)',
    railColorHover: isDark.value ? 'rgba(255, 255, 255, 0.16)' : 'rgba(12, 70, 55, 0.18)',
    fillColor: '#14a482',
    fillColorHover: '#1db894',
    handleColor: '#ffffff',
    handleBoxShadow: '0 4px 12px rgba(8, 68, 53, 0.32), inset 0 1px 0 #ffffff',
    handleBoxShadowHover: '0 6px 16px rgba(8, 68, 53, 0.4), inset 0 1px 0 #ffffff',
    handleBoxShadowActive: '0 4px 12px rgba(8, 68, 53, 0.36), inset 0 1px 0 #ffffff',
    handleBoxShadowFocus: '0 0 0 3px rgba(15, 138, 108, 0.22), 0 4px 12px rgba(8, 68, 53, 0.32)',
  },
}))

watch(isDark, (value) => {
  localStorage.setItem('local-convert-theme', value ? 'dark' : 'light')
  document.documentElement.classList.toggle('dark', value)
  document.documentElement.style.colorScheme = value ? 'dark' : 'light'
}, { immediate: true })
</script>

<template>
  <n-config-provider :theme="isDark ? darkTheme : null" :theme-overrides="themeOverrides">
    <n-global-style />

    <!-- 真实玻璃折射：位移贴图 + 高斯模糊 + 饱和度增强 -->
    <svg class="glass-filter-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter id="glass-refraction" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">
          <feImage :href="glassMapUrl" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="displacement-map" />
          <feDisplacementMap in="SourceGraphic" in2="displacement-map" scale="34" xChannelSelector="R" yChannelSelector="G" result="refracted" />
          <feGaussianBlur in="refracted" stdDeviation="4" result="blurred" />
          <feColorMatrix in="blurred" type="saturate" values="1.3" />
        </filter>

        <filter id="glass-refraction-soft" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">
          <feImage :href="glassMapUrl" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="displacement-map" />
          <feDisplacementMap in="SourceGraphic" in2="displacement-map" scale="24" xChannelSelector="R" yChannelSelector="G" result="refracted" />
          <feGaussianBlur in="refracted" stdDeviation="4.5" result="blurred" />
          <feColorMatrix in="blurred" type="saturate" values="1.25" />
        </filter>

        <filter id="glass-refraction-strong" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">
          <feImage :href="glassMapUrl" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="displacement-map" />
          <feDisplacementMap in="SourceGraphic" in2="displacement-map" scale="46" xChannelSelector="R" yChannelSelector="G" result="refracted" />
          <feGaussianBlur in="refracted" stdDeviation="3.6" result="blurred" />
          <feColorMatrix in="blurred" type="saturate" values="1.38" />
        </filter>

        <filter id="glass-droplet" x="-20%" y="-30%" width="140%" height="160%" color-interpolation-filters="sRGB">
          <feImage :href="glassMapUrl" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="displacement-map" />
          <feDisplacementMap in="SourceGraphic" in2="displacement-map" scale="18" xChannelSelector="R" yChannelSelector="G" result="refracted" />
          <feGaussianBlur in="refracted" stdDeviation="1.1" result="blurred" />
          <feColorMatrix in="blurred" type="saturate" values="1.25" />
        </filter>
      </defs>
    </svg>

    <n-message-provider placement="top" :max="3">
      <WorkspaceApp v-model:is-dark="isDark" />
    </n-message-provider>
  </n-config-provider>
</template>

<style>
.glass-filter-defs {
  position: absolute;
  width: 0;
  height: 0;
  overflow: hidden;
  pointer-events: none;
}
</style>