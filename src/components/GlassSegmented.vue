<script setup lang="ts" generic="T extends string">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { Icon } from '@iconify/vue'
import type { SegmentOption } from '../types/converter'

const props = withDefaults(defineProps<{
  modelValue: T
  options: SegmentOption<T>[]
  variant?: 'tabs' | 'cards' | 'pill'
  ariaLabel?: string
  selectionRole?: 'tab' | 'radio'
  /** 每行排列的选项数，默认单行全部展开；多行时液滴会在二维方向移动 */
  columns?: number
}>(), {
  variant: 'tabs',
  selectionRole: 'tab',
})

const emit = defineEmits<{ 'update:modelValue': [value: T] }>()

const rootRef = ref<HTMLElement>()
const isMoving = ref(false)
const direction = ref<'forward' | 'backward'>('forward')
let movingTimer: ReturnType<typeof setTimeout> | undefined

const activeIndex = computed(() => {
  const index = props.options.findIndex((option) => option.value === props.modelValue)
  return index >= 0 ? index : 0
})

const columnCount = computed(() => {
  const total = props.options.length || 1
  const columns = props.columns ?? total
  return Math.max(1, Math.min(columns, total))
})

const rowCount = computed(() => Math.ceil((props.options.length || 1) / columnCount.value))

const rootStyle = computed<Record<string, string | number>>(() => {
  const total = props.options.length || 1
  const columns = columnCount.value
  return {
    '--segment-count': props.options.length,
    '--segment-columns': columns,
    '--segment-rows': rowCount.value,
    '--segment-col': activeIndex.value % columns,
    '--segment-row': Math.floor(activeIndex.value / columns),
    '--trail-sign': direction.value === 'forward' ? 1 : -1,
  }
})

function select(value: T, index: number): void {
  if (value === props.modelValue) return
  direction.value = index >= activeIndex.value ? 'forward' : 'backward'
  emit('update:modelValue', value)

  if (movingTimer) clearTimeout(movingTimer)
  isMoving.value = false
  requestAnimationFrame(() => {
    isMoving.value = true
  })
  movingTimer = setTimeout(() => {
    isMoving.value = false
    movingTimer = undefined
  }, 780)
}

function moveFocus(delta: number): void {
  const total = props.options.length
  if (total < 2) return
  const nextIndex = (activeIndex.value + delta + total) % total
  const nextOption = props.options[nextIndex]
  select(nextOption.value, nextIndex)
  nextTick(() => {
    rootRef.value
      ?.querySelectorAll<HTMLButtonElement>('.segment-option')
      ?.[nextIndex]
      ?.focus()
  })
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    event.preventDefault()
    moveFocus(1)
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    event.preventDefault()
    moveFocus(-1)
  }
}

onBeforeUnmount(() => {
  if (movingTimer) clearTimeout(movingTimer)
})
</script>

<template>
  <div
    ref="rootRef"
    class="glass-segmented"
    :class="[
      `glass-segmented--${variant}`,
      { 'is-moving': isMoving, 'is-forward': direction === 'forward', 'is-backward': direction === 'backward' },
    ]"
    :style="rootStyle"
    :role="selectionRole === 'radio' ? 'radiogroup' : 'tablist'"
    :aria-label="ariaLabel"
    @keydown="onKeydown"
  >
    <span class="droplet-lane" aria-hidden="true">
      <span class="droplet">
        <span class="droplet-blob glass-droplet">
          <span class="droplet-glint" />
        </span>
        <span class="droplet-trail droplet-trail--1" />
        <span class="droplet-trail droplet-trail--2" />
      </span>
    </span>

    <button
      v-for="(option, index) in options"
      :key="option.value"
      type="button"
      class="segment-option"
      :class="{ 'is-active': option.value === modelValue }"
      :role="selectionRole"
      :aria-selected="selectionRole === 'tab' ? option.value === modelValue : undefined"
      :aria-checked="selectionRole === 'radio' ? option.value === modelValue : undefined"
      :tabindex="option.value === modelValue ? 0 : -1"
      @click="select(option.value, index)"
    >
      <Icon v-if="option.icon" :icon="option.icon" width="18" class="segment-icon" />
      <span class="segment-copy">
        <strong>{{ option.label }}</strong>
        <small v-if="option.description">{{ option.description }}</small>
      </span>
    </button>
  </div>
</template>

<style scoped src="../styles/components/GlassSegmented.css"></style>
