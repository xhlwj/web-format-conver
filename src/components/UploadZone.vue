<script setup lang="ts">
import { computed, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { IMAGE_ACCEPT, IMAGE_FORMATS, INPUT_FORMAT_ORDER } from '../utils/file'

const props = withDefaults(defineProps<{
  accept?: string
  multiple?: boolean
  icon?: string
  title?: string
  activeTitle?: string
  hint?: string
  formats?: string[]
  ariaLabel?: string
}>(), {
  accept: IMAGE_ACCEPT,
  multiple: true,
  icon: 'lucide:image-up',
  title: '拖拽图片到这里',
  activeTitle: '松开添加图片',
  hint: '支持一次添加多张图片',
  ariaLabel: '选择或拖拽图片',
})

const emit = defineEmits<{ files: [files: File[]] }>()
const inputRef = ref<HTMLInputElement>()
const isDragging = ref(false)

const displayFormats = computed(() => props.formats ?? INPUT_FORMAT_ORDER.map((format) => IMAGE_FORMATS[format].label))
const formatColumns = computed(() => Math.max(1, Math.min(displayFormats.value.length, 5)))

function openPicker(): void {
  inputRef.value?.click()
}

function onChange(event: Event): void {
  const input = event.target as HTMLInputElement
  emit('files', Array.from(input.files ?? []))
  input.value = ''
}

function onDrop(event: DragEvent): void {
  isDragging.value = false
  emit('files', Array.from(event.dataTransfer?.files ?? []))
}
</script>

<template>
  <section
    class="upload-zone"
    :class="{ 'is-dragging': isDragging }"
    role="button"
    tabindex="0"
    :aria-label="ariaLabel"
    @click="openPicker"
    @keydown.enter.prevent="openPicker"
    @keydown.space.prevent="openPicker"
    @dragenter.prevent.stop="isDragging = true"
    @dragover.prevent.stop
    @dragleave.prevent.stop="isDragging = false"
    @drop.prevent.stop="onDrop"
  >
    <span class="upload-glow upload-glow--a" aria-hidden="true" />
    <span class="upload-glow upload-glow--b" aria-hidden="true" />
    <span class="upload-glow upload-glow--c" aria-hidden="true" />

    <input ref="inputRef" class="file-input" type="file" :multiple="multiple" :accept="accept" @change="onChange" @click.stop>
    <div class="upload-icon"><Icon :icon="icon" width="32" height="32" /></div>
    <h2>{{ isDragging ? activeTitle : title }}</h2>
    <p>或 <span>点击选择文件</span>，{{ hint }}</p>
    <div class="format-list" :class="{ 'format-list--dense': displayFormats.length > 1 }" :style="{ '--format-columns': formatColumns, gridTemplateColumns: `repeat(${formatColumns}, max-content)` }" aria-label="支持的文件格式">
      <span v-for="format in displayFormats" :key="format">{{ format }}</span>
    </div>
    <small><Icon icon="lucide:shield-check" width="13" />文件仅在本地读取，不会上传到任何服务器</small>
  </section>
</template>

<style scoped>
.upload-zone {
  --zone-sheen: linear-gradient(158deg, rgba(255, 255, 255, 0.5) 0%, rgba(255, 255, 255, 0.14) 38%, rgba(255, 255, 255, 0.04) 62%, rgba(120, 226, 194, 0.18) 100%);
  --zone-bg: var(--glass-bg-soft);
  --zone-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.9),
    inset 0 -10px 26px rgba(8, 80, 60, 0.07),
    inset 0 0 0 0 rgba(15, 138, 108, 0);
  position: relative;
  isolation: isolate;
  overflow: hidden;
  min-height: 356px;
  padding: 38px 28px;
  border: 0;
  border-radius: 22px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  cursor: pointer;
  outline: none;
  background: var(--zone-sheen), var(--zone-bg);
  box-shadow: var(--zone-shadow), var(--shadow-xs);
  transition:
    box-shadow 0.38s ease,
    transform 0.5s cubic-bezier(0.22, 1.2, 0.36, 1),
    background 0.38s ease;
}

:global(html.dark .upload-zone) {
  --zone-sheen: linear-gradient(158deg, rgba(255, 255, 255, 0.13) 0%, rgba(255, 255, 255, 0.035) 40%, rgba(59, 200, 161, 0.1) 100%);
  --zone-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    inset 0 -10px 26px rgba(0, 0, 0, 0.16);
}

.upload-zone > :not(.upload-glow) {
  position: relative;
  z-index: 2;
}

.upload-zone :deep(svg),
.upload-zone > small,
.upload-zone > h2,
.upload-zone > p {
  position: relative;
  z-index: 2;
}

.upload-glow {
  position: absolute;
  z-index: 1;
  border-radius: 50%;
  pointer-events: none;
  filter: blur(1px);
  transition: opacity 0.45s ease, transform 0.7s cubic-bezier(0.22, 1, 0.36, 1);
}

.upload-glow--a {
  width: 210px;
  height: 210px;
  top: -96px;
  right: -58px;
  background: radial-gradient(circle at 40% 40%, rgba(255, 255, 255, 0.78), rgba(255, 255, 255, 0) 68%);
}

.upload-glow--b {
  width: 190px;
  height: 190px;
  left: -76px;
  bottom: -92px;
  background: radial-gradient(circle at 55% 45%, rgba(74, 208, 168, 0.46), rgba(74, 208, 168, 0) 68%);
}

.upload-glow--c {
  width: 130px;
  height: 130px;
  left: 16%;
  top: 12%;
  opacity: 0.55;
  background: radial-gradient(circle at 45% 40%, rgba(126, 178, 255, 0.4), rgba(126, 178, 255, 0) 68%);
}

:global(html.dark .upload-glow--a) {
  background: radial-gradient(circle at 40% 40%, rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0) 68%);
}

:global(html.dark .upload-glow--c) {
  opacity: 0.4;
}

.upload-zone::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 3;
  border-radius: inherit;
  pointer-events: none;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.85),
    inset 0 0 0 0 rgba(15, 138, 108, 0);
  transition: box-shadow 0.38s ease;
}

:global(html.dark .upload-zone::after) {
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
}

.upload-zone:hover,
.upload-zone:focus-visible {
  transform: translateY(-2px);
  box-shadow: var(--shadow-soft), 0 0 0 3px rgba(15, 138, 108, 0.14);
}

.upload-zone:hover .upload-glow--a,
.upload-zone:focus-visible .upload-glow--a {
  transform: translate(-14px, 10px) scale(1.06);
}

.upload-zone:hover .upload-glow--b,
.upload-zone:focus-visible .upload-glow--b {
  transform: translate(12px, -8px) scale(1.08);
}

.upload-zone.is-dragging {
  transform: scale(1.012);
  box-shadow: var(--shadow-soft), 0 0 0 4px rgba(15, 138, 108, 0.2);
  animation: zone-breathe 1.5s ease-in-out infinite;
}

.upload-zone.is-dragging .upload-glow--b {
  transform: scale(1.22);
  opacity: 1;
}

@keyframes zone-breathe {
  0%, 100% { box-shadow: var(--shadow-soft), 0 0 0 3px rgba(15, 138, 108, 0.16); }
  50% { box-shadow: var(--shadow-soft), 0 0 0 7px rgba(15, 138, 108, 0.1); }
}

.file-input {
  display: none;
}

.upload-icon {
  position: relative;
  width: 76px;
  height: 76px;
  display: grid;
  place-items: center;
  color: var(--brand);
  border-radius: 27px;
  background:
    radial-gradient(circle at 32% 22%, rgba(255, 255, 255, 0.96), rgba(255, 255, 255, 0.36) 40%, rgba(120, 226, 194, 0.24) 100%),
    var(--glass-bg);
  box-shadow:
    inset 0 2px 2px rgba(255, 255, 255, 0.98),
    inset 0 -9px 16px rgba(8, 90, 68, 0.16),
    0 18px 30px -12px rgba(8, 84, 64, 0.42);
  transition:
    background 0.4s ease,
    color 0.3s ease,
    box-shadow 0.42s ease,
    transform 0.6s cubic-bezier(0.22, 1.5, 0.36, 1);
}

.upload-icon::after {
  content: '';
  position: absolute;
  top: 7px;
  left: 14%;
  right: 14%;
  height: 28%;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.92), rgba(255, 255, 255, 0));
  pointer-events: none;
}

:global(html.dark .upload-icon) {
  background:
    radial-gradient(circle at 32% 22%, rgba(255, 255, 255, 0.3), rgba(255, 255, 255, 0.06) 42%, rgba(59, 200, 161, 0.16) 100%),
    var(--glass-bg);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.34),
    inset 0 -9px 16px rgba(0, 0, 0, 0.28),
    0 18px 30px -12px rgba(0, 0, 0, 0.6);
}

.upload-icon :deep(svg) {
  position: relative;
  z-index: 1;
  transition: transform 0.55s cubic-bezier(0.22, 1.5, 0.36, 1);
}

.upload-zone:hover .upload-icon,
.upload-zone:focus-visible .upload-icon {
  color: #fff;
  transform: translateY(-4px) scale(1.06) rotate(-3deg);
  background:
    radial-gradient(circle at 32% 20%, rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0.08) 46%, rgba(11, 117, 101, 0.2) 100%),
    linear-gradient(140deg, #24b891 0%, #0f8a6c 58%, #0b7565 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.62),
    inset 0 -10px 18px rgba(0, 54, 42, 0.24),
    0 22px 34px -12px rgba(15, 138, 108, 0.62);
}

.upload-zone:hover .upload-icon :deep(svg) {
  transform: scale(1.08);
}

.upload-zone.is-dragging .upload-icon {
  color: #fff;
  transform: translateY(-2px) scale(1.1);
  background: linear-gradient(140deg, #24b891 0%, #0f8a6c 58%, #0b7565 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.62),
    0 22px 36px -12px rgba(15, 138, 108, 0.66);
}

h2 {
  margin: 22px 0 8px;
  font-size: 19px;
  line-height: 28px;
  font-weight: 650;
  letter-spacing: -0.02em;
}

p {
  margin: 0;
  color: var(--text-muted);
  font-size: 13px;
  line-height: 22px;
}

p span {
  color: var(--brand);
  font-weight: 600;
}

.format-list {
  display: grid;
  grid-template-columns: repeat(5, max-content);
  justify-content: center;
  align-items: center;
  gap: 7px 6px;
  max-width: 100%;
  margin-top: 18px;
  color: var(--text-main);
  font-size: 10.5px;
  font-weight: 650;
  letter-spacing: 0.04em;
}

.format-list span {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 46px;
  height: 28px;
  padding: 0 8px;
  border: 0;
  border-radius: 9px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.58), rgba(255, 255, 255, 0.14)), var(--glass-bg-soft);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 6px 12px -8px rgba(8, 68, 53, 0.34);
}

:global(html.dark .format-list span) {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.03)), var(--glass-bg-soft);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 6px 12px -8px rgba(0, 0, 0, 0.5);
}

.upload-zone > small {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  margin-top: 16px;
  padding: 6px 12px;
  border-radius: 999px;
  color: var(--text-muted);
  font-size: 10px;
  line-height: 16px;
  background: var(--glass-bg-soft);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 4px 10px -8px rgba(8, 68, 53, 0.3);
}

:global(html.dark .upload-zone > small) {
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 4px 10px -8px rgba(0, 0, 0, 0.5);
}

@media (max-width: 360px) {
  .format-list--dense {
    grid-template-columns: repeat(var(--format-columns, 5), minmax(0, 1fr)) !important;
    width: 100%;
  }

  .format-list--dense span {
    min-width: 0;
    padding: 0 4px;
    font-size: 9.5px;
    letter-spacing: 0.01em;
  }
}

@media (max-width: 420px) {
  .upload-zone {
    padding: 30px 18px;
    min-height: 320px;
  }
}
</style>