import { defineConfig, presetAttributify, presetUno } from 'unocss'

export default defineConfig({
  presets: [presetUno(), presetAttributify()],
  theme: {
    colors: {
      brand: {
        50: '#eef8f4',
        100: '#d7efe5',
        500: '#16866b',
        600: '#0e725b',
        700: '#0b5e4c',
      },
    },
  },
  shortcuts: {
    'surface-card': 'rounded-20px border border-black/6 bg-white shadow-[0_12px_40px_rgba(25,50,45,0.06)] dark:border-white/8 dark:bg-[#202624]',
    'muted-text': 'text-[#68756f] dark:text-[#a4b0aa]',
  },
})
