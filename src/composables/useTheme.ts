import { computed, ref, watch } from 'vue'
import type { GlobalThemeOverrides } from 'naive-ui'

const STORAGE_KEY = 'local-convert-theme'

/**
 * 应用主题状态：读取本地偏好 / 系统偏好，同步 html.dark 与 Naive UI 主题覆盖。
 * 供 App.vue 根组件使用，与具体视图解耦。
 */
export function useTheme() {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const stored = localStorage.getItem(STORAGE_KEY)
  const isDark = ref(stored === 'dark' || (!stored && prefersDark))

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
    localStorage.setItem(STORAGE_KEY, value ? 'dark' : 'light')
    document.documentElement.classList.toggle('dark', value)
    document.documentElement.style.colorScheme = value ? 'dark' : 'light'
  }, { immediate: true })

  return { isDark, themeOverrides }
}