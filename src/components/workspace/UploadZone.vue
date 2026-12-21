<script setup lang="ts">
import { computed, ref } from 'vue'
import { Icon } from '@iconify/vue'
import LiquidGlassContainer from '../glass/LiquidGlassContainer.vue'
import { IMAGE_ACCEPT, IMAGE_FORMATS, INPUT_FORMAT_ORDER } from '../../utils/file'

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
  <LiquidGlassContainer
    as="section"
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
  </LiquidGlassContainer>
</template>
