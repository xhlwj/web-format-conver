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

<style scoped>
.glass-segmented {
  --droplet-radius: 999px;
  position: relative;
  display: grid;
  grid-template-columns: repeat(var(--segment-columns, var(--segment-count)), minmax(0, 1fr));
  padding: 4px;
  border-radius: 18px;
  isolation: isolate;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.26), rgba(255, 255, 255, 0.05)), var(--glass-bg-soft);
  box-shadow: inset 0 2px 7px rgba(8, 60, 46, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.48), 0 1px 0 rgba(255, 255, 255, 0.36);
}

:global(html.dark .glass-segmented) {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0.015)), rgba(0, 0, 0, 0.2);
  box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 1px 0 rgba(255, 255, 255, 0.05);
}

.droplet-lane {
  position: absolute;
  inset: 4px;
  z-index: 0;
  pointer-events: none;
}

.droplet {
  position: absolute;
  top: 0;
  left: 0;
  width: calc(100% / var(--segment-columns, var(--segment-count)));
  height: calc(100% / var(--segment-rows, 1));
  transform: translate3d(calc(var(--segment-col, 0) * 100%), calc(var(--segment-row, 0) * 100%), 0);
  transition: transform 0.72s cubic-bezier(0.3, 1.24, 0.42, 1);
  will-change: transform;
}

.droplet-blob {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: var(--droplet-radius);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.74) 0%, rgba(255, 255, 255, 0.3) 42%, rgba(154, 240, 216, 0.2) 100%);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.98),
    inset 0 -3px 6px rgba(8, 80, 60, 0.14),
    inset 0 0 18px rgba(255, 255, 255, 0.32),
    0 10px 20px -8px rgba(8, 68, 53, 0.42),
    0 2px 5px rgba(8, 68, 53, 0.14);
  -webkit-backdrop-filter: blur(10px) saturate(170%);
  backdrop-filter: blur(10px) saturate(170%);
  transform-origin: 50% 50%;
}

@supports (backdrop-filter: url(#glass-droplet)) {
  .droplet-blob {
    backdrop-filter: url(#glass-droplet);
  }
}

:global(html.dark .droplet-blob) {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.26) 0%, rgba(255, 255, 255, 0.08) 46%, rgba(59, 200, 161, 0.14) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.42),
    inset 0 -3px 7px rgba(0, 0, 0, 0.28),
    inset 0 0 18px rgba(255, 255, 255, 0.08),
    0 12px 24px -10px rgba(0, 0, 0, 0.68);
}

.droplet-glint {
  position: absolute;
  top: 3px;
  left: 10%;
  right: 10%;
  height: 40%;
  border-radius: var(--droplet-radius);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.95), rgba(255, 255, 255, 0));
  filter: blur(0.4px);
  opacity: 0.86;
  pointer-events: none;
}

.droplet-blob::after {
  content: '';
  position: absolute;
  left: 13%;
  right: 13%;
  bottom: 2px;
  height: 26%;
  border-radius: 50%;
  background: linear-gradient(90deg, transparent, rgba(164, 255, 231, 0.7), transparent);
  filter: blur(1.2px);
  opacity: 0.75;
  pointer-events: none;
}

.droplet-trail {
  position: absolute;
  border-radius: 50%;
  opacity: 0;
  pointer-events: none;
  background: radial-gradient(circle at 34% 28%, rgba(255, 255, 255, 0.98), rgba(255, 255, 255, 0.42) 48%, rgba(154, 240, 216, 0.22) 100%);
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.95), 0 4px 10px -4px rgba(8, 68, 53, 0.35);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
}

.droplet-trail--1 {
  width: 13px;
  height: 13px;
  top: 58%;
  left: -8px;
}

.droplet-trail--2 {
  width: 8px;
  height: 8px;
  top: 18%;
  left: 0;
}

.glass-segmented.is-moving .droplet-blob {
  animation: droplet-jelly 0.76s cubic-bezier(0.3, 1, 0.4, 1) both;
}

.glass-segmented.is-moving .droplet-trail--1 {
  animation: droplet-trail-a 0.76s cubic-bezier(0.22, 0.8, 0.36, 1) both;
}

.glass-segmented.is-moving .droplet-trail--2 {
  animation: droplet-trail-b 0.76s cubic-bezier(0.22, 0.8, 0.36, 1) both;
}

@keyframes droplet-jelly {
  0% {
    transform: scale(1, 1) skewX(0deg);
  }
  26% {
    transform: scale(1.075, 0.895) skewX(calc(var(--trail-sign) * -2.6deg));
  }
  52% {
    transform: scale(0.972, 1.045) skewX(calc(var(--trail-sign) * 1.1deg));
  }
  76% {
    transform: scale(1.02, 0.985) skewX(calc(var(--trail-sign) * -0.4deg));
  }
  100% {
    transform: scale(1, 1) skewX(0deg);
  }
}

@keyframes droplet-trail-a {
  0% {
    opacity: 0;
    transform: translate(calc(var(--trail-sign) * 26px), 4px) scale(0.35);
  }
  22% {
    opacity: 0.85;
    transform: translate(calc(var(--trail-sign) * 7px), 3px) scale(1);
  }
  100% {
    opacity: 0;
    transform: translate(calc(var(--trail-sign) * -38px), 10px) scale(0.3);
  }
}

@keyframes droplet-trail-b {
  0% {
    opacity: 0;
    transform: translate(calc(var(--trail-sign) * 14px), -2px) scale(0.3);
  }
  30% {
    opacity: 0.72;
    transform: translate(calc(var(--trail-sign) * -2px), 0) scale(0.9);
  }
  100% {
    opacity: 0;
    transform: translate(calc(var(--trail-sign) * -26px), 8px) scale(0.25);
  }
}

.segment-option {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 0;
  border: 0;
  border-radius: 14px;
  background: transparent;
  color: var(--text-muted);
  font-weight: 550;
  text-align: left;
  cursor: pointer;
  outline: none;
  transition: color 0.38s ease, transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
}

.segment-option:hover {
  color: var(--text-main);
}

.segment-option:focus-visible {
  box-shadow: var(--shadow-focus);
}

.segment-option.is-active {
  color: var(--text-main);
  font-weight: 650;
}

.segment-icon {
  flex: 0 0 auto;
  transition: color 0.38s ease, transform 0.5s cubic-bezier(0.22, 1.4, 0.36, 1);
}

.segment-option.is-active .segment-icon {
  color: var(--brand);
  transform: scale(1.08);
}

.segment-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.segment-copy strong {
  display: block;
  font-size: inherit;
  line-height: 20px;
  font-weight: inherit;
}

.segment-copy small {
  display: block;
  margin-top: 1px;
  color: var(--text-muted);
  font-size: 10px;
  line-height: 15px;
  font-weight: 450;
  white-space: nowrap;
}

/* 顶部模块标签 */
.glass-segmented--tabs {
  --droplet-radius: 14px;
  border-radius: 18px;
}

.glass-segmented--tabs .segment-option {
  min-height: 42px;
  padding: 0 10px;
  border-radius: 14px;
  font-size: 13px;
}

/* 功能切换卡片 */
.glass-segmented--cards {
  --droplet-radius: 15px;
  border-radius: 19px;
}

.glass-segmented--cards .segment-option {
  min-height: 64px;
  padding: 10px 12px;
  justify-content: flex-start;
  gap: 10px;
  border-radius: 15px;
  font-size: 13px;
}

.glass-segmented--cards .segment-copy small {
  font-size: 10px;
  line-height: 16px;
}

/* 压缩模式胶囊 */
.glass-segmented--pill {
  --droplet-radius: 12px;
  border-radius: 16px;
}

.glass-segmented--pill .segment-option {
  min-height: 56px;
  padding: 8px 10px;
  justify-content: flex-start;
  gap: 9px;
  border-radius: 12px;
  font-size: 12px;
}

.glass-segmented--pill .segment-copy small {
  font-size: 9px;
  line-height: 15px;
}

@media (max-width: 600px) {
  .glass-segmented--tabs .segment-option {
    gap: 4px;
    padding: 0 3px;
    font-size: 12px;
  }

  .glass-segmented--tabs .segment-copy strong {
    white-space: nowrap;
    line-height: 18px;
  }

  .glass-segmented--tabs .segment-icon {
    width: 15px;
    height: 15px;
  }
}

@media (max-width: 360px) {
  .glass-segmented--tabs .segment-option {
    gap: 3px;
    padding: 0 2px;
    font-size: 11px;
  }

  .glass-segmented--tabs .segment-icon {
    width: 14px;
    height: 14px;
  }
}

@media (max-width: 420px) {
  .glass-segmented--cards .segment-option,
  .glass-segmented--pill .segment-option {
    padding: 9px;
    gap: 7px;
  }

  .glass-segmented--cards .segment-copy small,
  .glass-segmented--pill .segment-copy small {
    white-space: normal;
  }
}
</style>