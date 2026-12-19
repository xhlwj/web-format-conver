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
  NProgress,
  NSelect,
  NSlider,
  NTag,
  NTooltip,
} from 'naive-ui'
import App from './App.vue'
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
    NProgress,
    NSelect,
    NSlider,
    NTag,
    NTooltip,
  ],
})

createApp(App).use(createPinia()).use(naive).mount('#app')
