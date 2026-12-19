<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { useMessage } from 'naive-ui'
import GlassSegmented from './GlassSegmented.vue'
import ImageWorkspace from './ImageWorkspace.vue'
import ModulePlaceholder from './ModulePlaceholder.vue'
import OfficeWorkspace from './OfficeWorkspace.vue'
import PdfWorkspace from './PdfWorkspace.vue'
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
const message = useMessage()
let dragDepth = 0
let themeTransitionToken = 0

const moduleOptions: SegmentOption<ModuleKey>[] = [
  { value: 'image', label: '图片转换', icon: 'lucide:image' },
  { value: 'pdf', label: 'PDF 工具', icon: 'lucide:file-text' },
  { value: 'office', label: '办公文档', icon: 'lucide:sheet' },
  { value: 'audio', label: '音频转换', icon: 'lucide:audio-lines' },
]

const placeholderModule: Exclude<ModuleKey, 'image' | 'pdf' | 'office'> = 'audio'

const dropCopy = computed(() => {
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
    return { icon: 'lucide:file-text', title: '松开即可添加 DOCX', sub: '支持导出为 HTML 网页或 TXT 纯文本' }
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
      : `已添加 ${result.accepted} 个 DOCX 任务`)
  }
  if (result.rejected.length > 0) {
    const hasLegacyDoc = currentOperation === 'docx'
      && files.some((file) => result.rejected.includes(file.name) && file.name.toLowerCase().endsWith('.doc'))
    if (hasLegacyDoc) message.warning('旧版 .doc 暂不支持，请在 Word / WPS 中另存为 .docx 后再转换')
    else message.warning(`已过滤 ${result.rejected.length} 个不支持的文件`)
  }
  if (result.largeFiles.length > 0) message.warning('检测到大文件，文档处理时可能占用较高内存')
}

function onDragEnter(event: DragEvent): void {
  const supportedModule = activeModule.value === 'image' || activeModule.value === 'pdf' || activeModule.value === 'office'
  if (!hasDraggedFiles(event) || !supportedModule) return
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
    <div class="ambient-scene" aria-hidden="true">
      <span class="ambient-orb ambient-orb--1" />
      <span class="ambient-orb ambient-orb--2" />
      <span class="ambient-orb ambient-orb--3" />
      <span class="ambient-orb ambient-orb--4" />
      <span class="ambient-orb ambient-orb--5" />
      <span class="ambient-orb ambient-orb--6" />
      <span class="ambient-ring ambient-ring--1" />
      <span class="ambient-ring ambient-ring--2" />
      <span class="ambient-ring ambient-ring--3" />
      <span class="ambient-beam ambient-beam--1" />
      <span class="ambient-beam ambient-beam--2" />
      <span class="ambient-beam ambient-beam--3" />
      <span class="ambient-grain" />
    </div>

    <header class="site-header glass-surface">
      <div class="header-inner">
        <a class="brand" href="#" aria-label="本地格式转换首页" @click.prevent="activeModule = 'image'">
          <span class="brand-mark"><Icon icon="lucide:refresh-cw" /></span>
          <span>
            <strong>本地格式转换</strong>
            <small>LOCAL CONVERT</small>
          </span>
        </a>
        <div class="header-actions">
          <span class="privacy-pill"><span class="status-dot" />文件不上传</span>
          <n-button
            quaternary
            circle
            class="theme-toggle"
            :aria-label="isDark ? '切换浅色模式' : '切换深色模式'"
            @click="toggleTheme"
          >
            <template #icon>
              <Transition name="theme-icon" mode="out-in">
                <Icon :key="isDark ? 'sun' : 'moon'" :icon="isDark ? 'lucide:sun' : 'lucide:moon'" width="19" />
              </Transition>
            </template>
          </n-button>
        </div>
      </div>
    </header>

    <main class="main-content">
      <section class="hero-section">
        <div class="hero-copy">
          <div class="eyebrow"><Icon icon="lucide:shield-check" width="16" />隐私优先的浏览器工具</div>
          <h1>文件转换，<span>留在本地。</span></h1>
          <p>无需上传，无需注册。图片、PDF 与办公文档处理直接在你的浏览器中完成，<br class="desktop-break">简单、安全，也足够高效。</p>
        </div>
        <div class="hero-assurance" aria-label="产品特点">
          <div class="glass-chip"><Icon icon="lucide:wifi-off" /><span><strong>0 次上传</strong><small>文件不离开设备</small></span></div>
          <div class="glass-chip"><Icon icon="lucide:layers-3" /><span><strong>批量处理</strong><small>串行队列更稳定</small></span></div>
        </div>
      </section>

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
            <ModulePlaceholder
              v-else
              :key="activeModule"
              :module="placeholderModule"
              @back="activeModule = 'image'"
            />
          </Transition>
        </div>
      </section>

      <section class="trust-row" aria-label="本地处理说明">
        <div><span><Icon icon="lucide:hard-drive" /></span><p><strong>本地计算</strong><small>基于浏览器与 Web Worker</small></p></div>
        <div><span><Icon icon="lucide:lock-keyhole" /></span><p><strong>隐私安全</strong><small>没有服务器，也没有文件上传</small></p></div>
        <div><span><Icon icon="lucide:package-open" /></span><p><strong>灵活下载</strong><small>逐个保存或打包为 ZIP</small></p></div>
      </section>
    </main>

    <footer class="site-footer">
      <span class="footer-pill">所有任务仅保留在当前页面，刷新后自动清空 · V1.0</span>
    </footer>

    <transition name="fade">
      <div v-if="isGlobalDragging" class="global-drop-overlay">
        <div><Icon :icon="dropCopy.icon" width="48" /><strong>{{ dropCopy.title }}</strong><span>{{ dropCopy.sub }}</span></div>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.app-shell {
  position: relative;
  isolation: isolate;
  min-height: 100vh;
  background: transparent;
}

/* ---------- 环境光场景：为玻璃提供真实可折射的背景 ---------- */

.ambient-scene {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  background: linear-gradient(135deg, #e6f3ee 0%, #e9f0fb 42%, #f6f0e6 78%, #e8f5ef 100%);
}

:global(html.dark .ambient-scene) {
  background: radial-gradient(circle at 50% 0%, rgba(28, 96, 78, 0.35), transparent 55%), linear-gradient(135deg, #051310 0%, #071a24 45%, #0a1512 100%);
}

/* 环境光层保持静止：常驻动画会迫使大面积的 backdrop-filter 每帧重算，是页面卡顿的主要来源。 */
.ambient-orb {
  position: absolute;
  border-radius: 50%;
}

.ambient-orb--1 {
  width: 560px;
  height: 560px;
  left: -160px;
  top: -180px;
  background: radial-gradient(circle at 38% 36%, rgba(56, 201, 160, 0.66), rgba(56, 201, 160, 0) 68%);
}

.ambient-orb--2 {
  width: 620px;
  height: 620px;
  right: -220px;
  top: -140px;
  background: radial-gradient(circle at 40% 40%, rgba(94, 162, 245, 0.46), rgba(94, 162, 245, 0) 68%);
}

.ambient-orb--3 {
  width: 540px;
  height: 540px;
  left: 20%;
  bottom: -280px;
  background: radial-gradient(circle at 50% 40%, rgba(255, 194, 108, 0.48), rgba(255, 194, 108, 0) 68%);
}

.ambient-orb--4 {
  width: 480px;
  height: 480px;
  right: 3%;
  bottom: -160px;
  background: radial-gradient(circle at 45% 45%, rgba(150, 130, 245, 0.32), rgba(150, 130, 245, 0) 68%);
}

.ambient-orb--5 {
  width: 440px;
  height: 440px;
  left: 2%;
  top: 44%;
  background: radial-gradient(circle at 44% 42%, rgba(34, 190, 150, 0.5), rgba(34, 190, 150, 0) 68%);
}

.ambient-orb--6 {
  width: 470px;
  height: 470px;
  right: -4%;
  top: 52%;
  background: radial-gradient(circle at 48% 44%, rgba(255, 164, 112, 0.42), rgba(255, 164, 112, 0) 68%);
}

.ambient-ring {
  position: absolute;
  border-radius: 50%;
  background: conic-gradient(from 140deg, rgba(255, 255, 255, 0) 0deg, rgba(255, 255, 255, 0.7) 70deg, rgba(255, 255, 255, 0) 150deg, rgba(88, 214, 180, 0.5) 240deg, rgba(255, 255, 255, 0) 360deg);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 16px), #000 calc(100% - 14px));
  mask: radial-gradient(farthest-side, transparent calc(100% - 16px), #000 calc(100% - 14px));
  opacity: 0.55;
}

.ambient-ring--1 {
  width: 460px;
  height: 460px;
  left: 61%;
  top: 2%;
  transform: rotate(24deg);
}

.ambient-ring--2 {
  width: 320px;
  height: 320px;
  left: -80px;
  bottom: 14%;
  opacity: 0.4;
  transform: rotate(140deg);
}

.ambient-ring--3 {
  width: 560px;
  height: 560px;
  left: 37%;
  top: 25%;
  opacity: 0.4;
  transform: rotate(300deg);
}

.ambient-beam {
  position: absolute;
  border-radius: 999px;
  filter: blur(2px);
  opacity: 0.52;
}

.ambient-beam--1 {
  width: 150px;
  height: 440px;
  left: 57%;
  top: -90px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.9), rgba(88, 214, 180, 0.36));
  transform: rotate(30deg) translate3d(-14px, 18px, 0);
}

.ambient-beam--2 {
  width: 108px;
  height: 330px;
  left: 11%;
  bottom: -90px;
  background: linear-gradient(180deg, rgba(130, 185, 255, 0.52), rgba(255, 255, 255, 0.8));
  transform: rotate(-20deg) translate3d(14px, -14px, 0);
}

.ambient-beam--3 {
  width: 92px;
  height: 560px;
  left: 35%;
  top: 300px;
  opacity: 0.4;
  background: linear-gradient(180deg, rgba(96, 228, 192, 0.6), rgba(255, 255, 255, 0.75));
  transform: rotate(35deg) translate3d(-18px, 14px, 0);
}

.ambient-grain {
  position: absolute;
  inset: 0;
  opacity: 0.3;
  background-image: radial-gradient(rgba(15, 70, 55, 0.16) 1px, transparent 1px);
  background-size: 26px 26px;
  -webkit-mask: radial-gradient(circle at 50% 26%, #000 0%, transparent 68%);
  mask: radial-gradient(circle at 50% 26%, #000 0%, transparent 68%);
}

:global(html.dark .ambient-grain) {
  opacity: 0.22;
  background-image: radial-gradient(rgba(255, 255, 255, 0.16) 1px, transparent 1px);
}

:global(html.dark .ambient-ring) {
  opacity: 0.28;
}

:global(html.dark .ambient-beam) {
  opacity: 0.3;
}

/* ---------- 顶栏 ---------- */

.site-header {
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--glass-sheen), var(--glass-bg-strong);
  box-shadow: var(--shadow-nav);
}

.header-inner {
  max-width: 1180px;
  height: 70px;
  padding: 0 24px;
  margin: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.brand {
  display: flex;
  gap: 11px;
  align-items: center;
  color: var(--text-main);
  text-decoration: none;
}

.brand-mark {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  color: white;
  background: linear-gradient(140deg, #2bc29a 0%, #0f8a6c 55%, #0d7460 100%);
  border-radius: 13px;
  font-size: 21px;
  box-shadow: 0 10px 20px -6px rgba(15, 138, 108, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.55), inset 0 -4px 8px rgba(0, 60, 46, 0.2);
}

.brand strong {
  display: block;
  font-size: 16px;
  line-height: 20px;
  letter-spacing: 0.02em;
}

.brand small {
  display: block;
  margin-top: 2px;
  font-size: 8px;
  line-height: 12px;
  letter-spacing: 0.2em;
  color: var(--text-muted);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.privacy-pill {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 34px;
  padding: 0 13px;
  border-radius: 999px;
  font-size: 12px;
  color: var(--text-muted);
  background: var(--glass-sheen), var(--glass-bg);
  box-shadow: var(--shadow-xs);
}

.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #23b48b;
  box-shadow: 0 0 0 3px rgba(35, 180, 139, 0.16), 0 0 10px rgba(35, 180, 139, 0.6);
}

.theme-toggle {
  background: var(--glass-sheen), var(--glass-bg) !important;
  box-shadow: var(--shadow-xs);
  color: var(--text-main) !important;
  transition: box-shadow 0.3s ease, transform 0.4s cubic-bezier(0.22, 1.3, 0.36, 1);
}

.theme-toggle:hover {
  box-shadow: var(--shadow-soft);
  transform: scale(1.05);
}

.theme-toggle:active {
  transform: scale(0.94);
}

.theme-icon-enter-active,
.theme-icon-leave-active {
  transition: opacity 0.22s ease, transform 0.42s cubic-bezier(0.22, 1.4, 0.36, 1), filter 0.22s ease;
}

.theme-icon-enter-from {
  opacity: 0;
  transform: rotate(-80deg) scale(0.45);
  filter: blur(4px);
}

.theme-icon-leave-to {
  opacity: 0;
  transform: rotate(80deg) scale(0.45);
  filter: blur(4px);
}

/* ---------- 主内容与 Hero ---------- */

.main-content {
  position: relative;
  z-index: 1;
  max-width: 1180px;
  padding: 0 24px;
  margin: auto;
}

.hero-section {
  min-height: 256px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 48px;
  padding: 42px 4px 34px;
}

.eyebrow {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--brand);
  font-size: 13px;
  line-height: 20px;
  font-weight: 600;
  margin-bottom: 14px;
}

.hero-copy h1 {
  margin: 0;
  font-size: clamp(34px, 4.2vw, 50px);
  line-height: 1.16;
  letter-spacing: -0.04em;
  font-weight: 750;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.35);
}

:global(html.dark .hero-copy h1) {
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.3);
}

.hero-copy h1 span {
  background: linear-gradient(120deg, var(--brand) 8%, #27b38d 52%, #1b8fa0 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.hero-copy p {
  margin: 16px 0 0;
  color: var(--text-muted);
  line-height: 1.85;
  font-size: 15px;
}

.hero-assurance {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  min-width: 368px;
}

.glass-chip {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 18px;
  border-radius: 18px;
  background: var(--glass-sheen), var(--glass-bg);
  box-shadow: var(--shadow-xs);
}

.glass-chip svg {
  flex: 0 0 auto;
  width: 25px;
  height: 25px;
  color: var(--brand);
  filter: drop-shadow(0 4px 8px rgba(15, 138, 108, 0.28));
}

.hero-assurance strong,
.hero-assurance small {
  display: block;
}

.hero-assurance strong {
  font-size: 14px;
  line-height: 20px;
  margin-bottom: 3px;
}

.hero-assurance small {
  color: var(--text-muted);
  font-size: 11px;
  line-height: 16px;
  white-space: nowrap;
}

/* ---------- 主玻璃面板 ---------- */

.converter-card {
  position: relative;
  padding: 20px 26px 26px;
  overflow: hidden;
  border-radius: 26px;
  background: var(--glass-sheen), var(--glass-bg);
  box-shadow: var(--shadow-card);
}

/* 表面光带：绘制在玻璃面板内部（不改变背景采样），用轻量 transform 动画保留“流动的玻璃”质感。 */
.converter-card::after {
  content: '';
  position: absolute;
  top: -20%;
  left: 0;
  z-index: 0;
  width: 34%;
  height: 140%;
  background: linear-gradient(
    105deg,
    rgba(255, 255, 255, 0) 0%,
    rgba(255, 255, 255, 0.12) 42%,
    rgba(255, 255, 255, 0.24) 50%,
    rgba(255, 255, 255, 0.12) 58%,
    rgba(255, 255, 255, 0) 100%
  );
  transform: translateX(-160%) skewX(-10deg);
  animation: card-sheen 16s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  pointer-events: none;
}

:global(html.dark .converter-card::after) {
  background: linear-gradient(
    105deg,
    rgba(255, 255, 255, 0) 0%,
    rgba(255, 255, 255, 0.05) 42%,
    rgba(255, 255, 255, 0.11) 50%,
    rgba(255, 255, 255, 0.05) 58%,
    rgba(255, 255, 255, 0) 100%
  );
}

@keyframes card-sheen {
  0%,
  58% {
    transform: translateX(-160%) skewX(-10deg);
  }
  88%,
  100% {
    transform: translateX(380%) skewX(-10deg);
  }
}

.converter-card > * {
  position: relative;
  z-index: 1;
}

.module-tabs {
  margin-bottom: 26px;
}

.module-stage {
  min-height: 356px;
}

.liquid-pane-enter-active {
  transition: opacity 0.46s ease, transform 0.62s cubic-bezier(0.22, 1.18, 0.36, 1), filter 0.46s ease;
}

.liquid-pane-leave-active {
  transition: opacity 0.2s ease, transform 0.26s cubic-bezier(0.4, 0, 0.75, 0.4), filter 0.22s ease;
}

.liquid-pane-enter-from {
  opacity: 0;
  transform: translateY(12px) scale(0.975);
  filter: blur(9px);
}

.liquid-pane-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.985);
  filter: blur(6px);
}

/* ---------- 底部信任说明 ---------- */

.trust-row {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  padding: 18px 0 26px;
}

.trust-row > div {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 12px;
  padding: 16px 20px;
  border-radius: 18px;
  background: var(--glass-sheen), var(--glass-bg);
  box-shadow: var(--shadow-xs);
}

.trust-row > div > span {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 13px;
  color: var(--brand);
  background: var(--glass-sheen), var(--brand-soft);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), 0 6px 14px -8px rgba(15, 138, 108, 0.35);
  font-size: 19px;
}

.trust-row p {
  margin: 0;
  min-width: 0;
}

.trust-row strong,
.trust-row small {
  display: block;
}

.trust-row strong {
  font-size: 13px;
  line-height: 19px;
  font-weight: 600;
  margin-bottom: 2px;
}

.trust-row small {
  color: var(--text-muted);
  font-size: 11px;
  line-height: 16px;
}

/* ---------- 页脚 ---------- */

.site-footer {
  position: relative;
  z-index: 1;
  padding: 4px 24px 34px;
  text-align: center;
}

.footer-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 9px 18px;
  border-radius: 999px;
  color: var(--text-muted);
  font-size: 11px;
  line-height: 18px;
  background: var(--glass-sheen), var(--glass-bg);
  box-shadow: var(--shadow-xs);
}

/* ---------- 全局拖拽遮罩 ---------- */

.global-drop-overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(4, 26, 20, 0.42);
  -webkit-backdrop-filter: blur(12px) saturate(140%);
  backdrop-filter: blur(12px) saturate(140%);
  pointer-events: none;
}

.global-drop-overlay > div {
  width: min(560px, 100%);
  height: 300px;
  border-radius: 36px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: white;
  background:
    radial-gradient(circle at 30% 18%, rgba(255, 255, 255, 0.42), rgba(255, 255, 255, 0.08) 48%, rgba(22, 134, 107, 0.24)),
    rgba(255, 255, 255, 0.12);
  -webkit-backdrop-filter: blur(22px) saturate(165%);
  backdrop-filter: blur(22px) saturate(165%);
  box-shadow: 0 36px 90px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.6), inset 0 0 60px rgba(255, 255, 255, 0.14);
}

.global-drop-overlay strong {
  font-size: 24px;
  margin: 20px 0 8px;
}

.global-drop-overlay span {
  opacity: 0.85;
  font-size: 14px;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.22s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .converter-card::after {
    animation: none !important;
  }
}

@media (max-width: 850px) {
  .hero-section {
    padding-top: 34px;
    min-height: 0;
  }

  .hero-assurance {
    display: none;
  }

  .converter-card {
    padding: 14px 18px 20px;
    border-radius: 22px;
  }

  .module-tabs {
    margin-bottom: 20px;
  }

  .trust-row {
    gap: 10px;
  }

  .trust-row > div {
    padding: 14px;
  }
}

@media (max-width: 600px) {
  .header-inner,
  .main-content {
    padding-left: 16px;
    padding-right: 16px;
  }

  .privacy-pill {
    display: none;
  }

  .hero-section {
    padding: 30px 2px 24px;
  }

  .hero-copy h1 {
    font-size: 35px;
  }

  .hero-copy p {
    font-size: 13px;
  }

  .desktop-break {
    display: none;
  }

  .converter-card {
    border-radius: 20px;
    padding: 12px 14px 18px;
  }

  .module-tabs {
    margin-bottom: 18px;
  }

  .trust-row {
    grid-template-columns: 1fr;
    padding: 10px 0 20px;
    gap: 10px;
  }

  .trust-row > div {
    justify-content: flex-start;
    padding: 14px 16px;
  }

  .site-footer {
    padding: 4px 16px 28px;
  }

  .footer-pill {
    padding: 8px 14px;
    font-size: 10px;
  }
}
</style>