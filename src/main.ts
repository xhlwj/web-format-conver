import { createApp } from 'vue'
import { createPinia } from 'pinia'
import {
  create,
  NAlert,
  NButton,
  NConfigProvider,
  NEmpty,
  NGlobalStyle,
  NImage,
  NInput,
  NInputNumber,
  NMessageProvider,
  NPopconfirm,
  NProgress,
  NSelect,
  NSlider,
  NTag,
  NTooltip,
} from 'naive-ui'
import App from './App.vue'
import 'virtual:uno.css'
import './style.css'

const naive = create({
  components: [
    NAlert,
    NButton,
    NConfigProvider,
    NEmpty,
    NGlobalStyle,
    NImage,
    NInput,
    NInputNumber,
    NMessageProvider,
    NPopconfirm,
    NProgress,
    NSelect,
    NSlider,
    NTag,
    NTooltip,
  ],
})

createApp(App).use(createPinia()).use(naive).mount('#app')
