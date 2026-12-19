<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { useMessage } from 'naive-ui'
import AppAmbientBackground from './AppAmbientBackground.vue'
import AppHeader from './AppHeader.vue'
import AudioWorkspace from './AudioWorkspace.vue'
import GlassSegmented from './GlassSegmented.vue'
import HeroSection from './HeroSection.vue'
import ImageWorkspace from './ImageWorkspace.vue'
import OfficeWorkspace from './OfficeWorkspace.vue'
import PdfWorkspace from './PdfWorkspace.vue'
import { useAudioStore } from '../stores/audio'
import { useConverterStore } from '../stores/converter'
import { useOfficeStore } from '../stores/office'
import { usePdfStore } from '../stores/pdf'
import type { ModuleKey, SegmentOption } from '../types/converter'

const isDark = defineModel<boolean>('isDark', { required: true })
const activeModule = ref<ModuleKey>('image')
const isGlobalDragging = ref(false)
const store = useConverterStore()
const officeStore = useOfficeStore()
const pdfStore = usePdfStore()
const audioStore = useAudioStore()
const message = useMessage()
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
    return { icon: 'lucide:audio-lines', title: '松开即可添加音频', sub: '支持 MP3、WAV、OGG、AAC、FLAC 等 10 种格式' }
  }
  if (activeModule.value === 'pdf') {
    if (pdfStore.operation === 'images-to-pdf') {
      return { icon: 'lucide:images', title: '松开即可添加图片', sub: '支持 JPG、PNG、WebP、AVIF、HEIC 等 10 种格式批量导入' }
    }
    if (pdfStore.operation === 'merge') {
      return { icon: 'lucide:files', title: '松开即可添加 PDF', sub: '支持一次添加多个 PDF，按顺序合并' }
    }
    if (pdfStore.operation === 'pdf-to-images') {
      return { icon: 'lucide:file-image', title: '松开即可添加 PDF', sub: '支持一次添加多个 PDF 批量导出图片' }
    }
    return { icon: 'lucide:file-text', title: '松开即可添加 PDF', sub: '支持一次添加多个 PDF 批量拆分' }
  }
  if (activeModule.value === 'office') {
    if (officeStore.operation === 'table') {
      return { icon: 'lucide:sheet', title: '松开即可添加表格', sub: '支持 XLSX、XLS、CSV、JSON 文件批量导入' }
    }
    return { icon: 'lucide:file-text', title: '松开即可添加 Word 文档', sub: '支持 DOCX 与旧版 DOC，可导出为 HTML、TXT 或 Markdown' }
  }
  return { icon: 'lucide:images', title: '松开即可添加图片', sub: '支持 JPG、PNG、WebP、AVIF、HEIC 等 10 种格式批量导入' }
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

function handleFiles(files: File[]): void {
  if (files.length === 0) return
  const result = store.addFiles(files)
  if (result.accepted > 0) message.success(`已添加 ${result.accepted} 个图片任务`)
  if (result.rejected.length > 0) message.warning(`已过滤 ${result.rejected.length} 个不支持的文件`)
  if (result.largeFiles.length > 0) message.warning('大文件转换可能占用较高内存，请避免同时处理过多文件')
}

function handlePdfFiles(files: File[]): void {
  if (files.length === 0) return
  const currentOperation = pdfStore.operation
  const result = pdfStore.addFiles(files)
  if (result.accepted > 0) {
    if (currentOperation === 'images-to-pdf') message.success(`已添加 ${result.accepted} 张图片到当前 PDF 批次`)
    else if (currentOperation === 'merge') message.success(`已添加 ${result.accepted} 个 PDF 到合并列表`)
    else message.success(`已添加 ${result.accepted} 个 PDF 任务`)
  }
  if (result.rejected.length > 0) message.warning(`已过滤 ${result.rejected.length} 个不支持的文件`)
  if (result.largeFiles.length > 0) message.warning('检测到大文件，PDF 处理时可能占用较高内存')
}

function handleOfficeFiles(files: File[]): void {
  if (files.length === 0) return
  const currentOperation = officeStore.operation
  const result = officeStore.addFiles(files)
  if (result.accepted > 0) {
    message.success(currentOperation === 'table'
      ? `已添加 ${result.accepted} 个表格任务`
      : `已添加 ${result.accepted} 个 Word 文档任务`)
  }
  if (result.rejected.length > 0) message.warning(`已过滤 ${result.rejected.length} 个不支持的文件`)
  if (result.largeFiles.length > 0) message.warning('检测到大文件，文档处理时可能占用较高内存')
}

function handleAudioFiles(files: File[]): void {
  if (files.length === 0) return
  const result = audioStore.addFiles(files)
  if (result.accepted > 0) message.success(`已添加 ${result.accepted} 个音频任务`)
  if (result.rejected.length > 0) message.warning(`已过滤 ${result.rejected.length} 个不支持的文件`)
  if (result.largeFiles.length > 0) message.warning('检测到大音频文件，转码时可能占用较高内存')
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
    if (activeModule.value === 'image') handleFiles(droppedFiles)
    else if (activeModule.value === 'pdf') handlePdfFiles(droppedFiles)
    else if (activeModule.value === 'office') handleOfficeFiles(droppedFiles)
    else handleAudioFiles(droppedFiles)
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

      <section class="converter-card glass-surface glass-refract glass-refract--strong">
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
      </section>
    </main>

    <transition name="fade">
      <div v-if="isGlobalDragging" class="global-drop-overlay">
        <div><Icon :icon="dropCopy.icon" width="48" /><strong>{{ dropCopy.title }}</strong><span>{{ dropCopy.sub }}</span></div>
      </div>
    </transition>
  </div>
</template>

<style scoped src="../styles/components/WorkspaceApp.css"></style>