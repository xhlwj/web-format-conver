<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Icon } from '@iconify/vue'
import AppAmbientBackground from './AppAmbientBackground.vue'
import AppHeader from './AppHeader.vue'
import AudioWorkspace from '../modules/AudioWorkspace.vue'
import LiquidGlassContainer from '../glass/LiquidGlassContainer.vue'
import GlassSegmented from '../glass/GlassSegmented.vue'
import HeroSection from './HeroSection.vue'
import ImageWorkspace from '../modules/ImageWorkspace.vue'
import OfficeWorkspace from '../modules/OfficeWorkspace.vue'
import PdfWorkspace from '../modules/PdfWorkspace.vue'
import { useWorkspaceUpload } from '../../composables/useWorkspaceUpload'
import { useConverterStore } from '../../stores/converter'
import type { ModuleKey, SegmentOption } from '../../types/task'
import { AUDIO_INPUT_FORMATS, AUDIO_INPUT_ORDER, AUDIO_OUTPUT_ORDER, AUDIO_OUTPUT_META } from '../../utils/audio'
import { IMAGE_FORMATS, INPUT_FORMAT_ORDER } from '../../utils/file'

const isDark = defineModel<boolean>('isDark', { required: true })
const activeModule = ref<ModuleKey>('image')
const isGlobalDragging = ref(false)
const store = useConverterStore()
const handleWorkspaceFiles = useWorkspaceUpload()
let dragDepth = 0
let themeTransitionToken = 0

const MEMORY_TIP = '大文件会占用更多内存，若浏览器卡顿，请减少批量数量'
const heroNotice = computed(() => MEMORY_TIP)

const moduleOptions: SegmentOption<ModuleKey>[] = [
  { value: 'image', label: '图片转换', icon: 'lucide:image' },
  { value: 'pdf', label: 'PDF 工具', icon: 'lucide:file-text' },
  { value: 'office', label: '办公文档', icon: 'lucide:sheet' },
  { value: 'audio', label: '音频转换', icon: 'lucide:audio-lines' },
]

const dropCopy = computed(() => {
  if (activeModule.value === 'audio') {
    const labels = AUDIO_INPUT_ORDER.slice(0, 5).map((format) => AUDIO_INPUT_FORMATS[format].label)
    const outputs = AUDIO_OUTPUT_ORDER.map((format) => format.toUpperCase()).join(' / ')
    return {
      icon: 'lucide:audio-lines',
      title: '松开即可添加音频',
      sub: `支持 ${labels.join('、')} 等 ${AUDIO_INPUT_ORDER.length} 种格式，可导出 ${outputs}`,
    }
  }
  if (activeModule.value === 'pdf') {
    return { icon: 'lucide:file-up', title: '松开即可添加图片或 PDF', sub: '自动识别文件类型并切换到对应功能' }
  }
  if (activeModule.value === 'office') {
    return { icon: 'lucide:file-up', title: '松开即可添加表格或 Word 文档', sub: '自动识别文件类型并切换到对应功能' }
  }
  const labels = INPUT_FORMAT_ORDER.slice(0, 5).map((format) => IMAGE_FORMATS[format].label)
  return {
    icon: 'lucide:images',
    title: '松开即可添加图片',
    sub: `支持 ${labels.join('、')} 等 ${INPUT_FORMAT_ORDER.length} 种格式批量导入`,
  }
})

function toggleTheme(event: MouseEvent): void {
  const next = !isDark.value
  const target = event.currentTarget as HTMLElement | null
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!target || typeof document.startViewTransition !== 'function' || reduceMotion) {
    isDark.value = next
    return
  }

  const rect = target.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  )

  const root = document.documentElement
  const token = ++themeTransitionToken
  root.classList.add('theme-switching')

  const transition = document.startViewTransition(() => {
    isDark.value = next
  })
  transition.ready.then(() => {
    root.animate(
      {
        clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`],
      },
      {
        duration: 780,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        pseudoElement: '::view-transition-new(root)',
      },
    )
  }).catch(() => {})
  transition.finished.catch(() => {}).finally(() => {
    if (token === themeTransitionToken) root.classList.remove('theme-switching')
  })
}

function hasDraggedFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files')
}

function onDragEnter(event: DragEvent): void {
  if (!hasDraggedFiles(event)) return
  dragDepth += 1
  isGlobalDragging.value = true
}

function onDragOver(event: DragEvent): void {
  if (!hasDraggedFiles(event)) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
}

function onDragLeave(): void {
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) isGlobalDragging.value = false
}

function onDrop(event: DragEvent): void {
  if (!hasDraggedFiles(event)) return
  event.preventDefault()
  dragDepth = 0
  isGlobalDragging.value = false

  // 上传区会自行接收文件；全局捕获阶段只负责关闭遮罩，避免重复添加。
  const droppedOnUploadZone = event.target instanceof Element && Boolean(event.target.closest('.upload-zone'))
  if (!droppedOnUploadZone) {
    const droppedFiles = Array.from(event.dataTransfer?.files ?? [])
    handleWorkspaceFiles(activeModule.value, droppedFiles)
  }
}

onMounted(() => {
  window.addEventListener('dragenter', onDragEnter)
  window.addEventListener('dragover', onDragOver)
  window.addEventListener('dragleave', onDragLeave)
  window.addEventListener('drop', onDrop, true)
})

onBeforeUnmount(() => {
  window.removeEventListener('dragenter', onDragEnter)
  window.removeEventListener('dragover', onDragOver)
  window.removeEventListener('dragleave', onDragLeave)
  window.removeEventListener('drop', onDrop, true)
})
</script>

<template>
  <div class="app-shell">
    <AppAmbientBackground />
    <AppHeader :is-dark="isDark" @toggle-theme="toggleTheme" @home="activeModule = 'image'" />

    <main class="main-content">
      <HeroSection :notice="heroNotice" :show-processing-hint="store.isProcessing" />

      <LiquidGlassContainer as="section" class="converter-card">
        <span class="converter-sheen" aria-hidden="true" />
        <GlassSegmented
          v-model="activeModule"
          :options="moduleOptions"
          variant="tabs"
          aria-label="转换模块"
          class="module-tabs"
        />
        <div class="module-stage">
          <Transition name="liquid-pane" mode="out-in">
            <ImageWorkspace v-if="activeModule === 'image'" key="image" />
            <PdfWorkspace v-else-if="activeModule === 'pdf'" key="pdf" />
            <OfficeWorkspace v-else-if="activeModule === 'office'" key="office" />
            <AudioWorkspace v-else key="audio" />
          </Transition>
        </div>
      </LiquidGlassContainer>
    </main>

    <transition name="fade">
      <div v-if="isGlobalDragging" class="global-drop-overlay">
        <div><Icon :icon="dropCopy.icon" width="48" /><strong>{{ dropCopy.title }}</strong><span>{{ dropCopy.sub }}</span></div>
      </div>
    </transition>
  </div>
</template>
